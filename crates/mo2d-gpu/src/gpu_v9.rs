// SPDX-License-Identifier: MIT OR Apache-2.0
//! mo2d v9.1 RFC-002 GPU Accelerator — Single-Source WGSL Compute+Fragment Pipeline over `wgpu` 30.0.1.
//!
//! Parity-verified GPU counterpart to `render_v9.rs` (CPU oracle remains byte-level truth):
//! - Single-source WGSL shaders loaded via `include_str!` from top-level `shaders/*.wgsl`:
//!   - `V9_WARP_TILE_COMPUTE_WGSL` (`shaders/v9_warp_tile_compute.wgsl`):
//!     - `cs_warp_rk4` (`@workgroup_size(64)`): 16-step RK4 `SE(2)` SVF ODE flow over acyclic `WarpDAG`
//!       handles + exact screen-space rational Bézier bounding-box computation;
//!     - `cs_tile_bin_16x16` (`@workgroup_size(8, 8)`): scalable multi-word 16×16 screen-space tile
//!       bitset culling for arbitrary edge & face counts (no 16-item cap, zero atomics).
//!   - `V9_DIFFUSION_FRAGMENT_WGSL` (`shaders/v9_diffusion_fragment.wgsl`, strictly read-only storage,
//!     exact count = 8 storage buffers per stage, valid under default WebGPU limits):
//!     - `vs_fullscreen` + `fs_diffusion_composite`:
//!       - Consumes scalable multi-word `tile_bitmasks` to cull edges, faces, and clip masks;
//!       - Quadratic rational Bézier evaluation (`PosWeight > 0`) & canal-surface `|dr/ds| >= 1` clamp;
//!       - Shared-edge zero-gap `Face` fills (`Solid`, bilateral MVC `DiffusionHarmonic`, and
//!         inverse-RK4 bilinear `MatterTexture`);
//!       - Single-pass gradient brushstrokes (`left == right`);
//!       - Structural `SceneTree` orthogonal `clipFace` & RFC-002 §5 4-state `BlendMode`;
//!       - Clean-room 64×32 damage-tile scissor dispatch (`set_scissor_rect`);
//! - Persistent grow-only GPU buffers, cached offscreen render target/readback buffer, and cached
//!   compute/render bind groups for zero steady-state per-frame reallocations.

use std::collections::BTreeMap;

use pollster::block_on;

use mo2d_core::curve_complex::{EdgeId, FaceId, FillStyle, MatterId, VertexId};
use mo2d_core::render_v9::{
    evaluate_complex, evaluate_warp_dag, ImageV9, RenderOptsV9, CURVE_SUBDIV, CULL_TILE_SIZE,
    DAMAGE_TILE_H, DAMAGE_TILE_W, MAX_DIRECT_SVF_HANDLES, SCALAR_UNIT,
};
use mo2d_core::scene_tree::{BlendMode, DrawPayload, SceneNode};
use mo2d_core::world_machine::WorldState;

/// Uniform parameters shared by compute & fragment passes (80 bytes, 16-byte aligned).
#[repr(C)]
#[derive(Debug, Clone, Copy)]
pub struct GpuUniformsV9 {
    pub viewport: [f32; 4],  // width, height, origin_x, origin_y
    pub params: [f32; 4],    // px_per_unit, r_unit_px, svf_bg_weight, tiles_x_f32
    pub bg: [f32; 4],        // linear premultiplied background RGBA
    pub counts: [u32; 4],    // handle_count, edge_count, face_count, cmd_count
    pub tile_meta: [u32; 4], // tiles_x, tiles_y, edge_words, face_words
}

/// GPU SVF velocity-field handle (32 bytes, 16-byte aligned).
#[repr(C)]
#[derive(Debug, Clone, Copy)]
pub struct GpuSvfHandle {
    pub center_sigma_omega: [f32; 4], // center.x, center.y, sigma, omega
    pub trans_weight_pad: [f32; 4],   // trans.x, trans.y, weight_scale, 0.0
}

/// GPU rational quadratic Bézier edge record (128 bytes, 16-byte aligned).
#[repr(C)]
#[derive(Debug, Clone, Copy)]
pub struct GpuCurveEdge {
    pub p0_p1: [f32; 4],     // p0.x, p0.y, p1.x, p1.y (rest world -> warped screen)
    pub p2_w_r0: [f32; 4],   // p2.x, p2.y, pos_weight, rho0
    pub r1_r2_pad: [f32; 4], // rho1, rho2, softness_start, softness_end
    pub left_start: [f32; 4],
    pub right_start: [f32; 4],
    pub left_end: [f32; 4],
    pub right_end: [f32; 4],
    pub bbox: [f32; 4], // screen min_x, min_y, max_x, max_y
}

/// GPU closed face header pointing into flat boundary polyline & packed texture atlas (80 bytes).
#[repr(C)]
#[derive(Debug, Clone, Copy)]
pub struct GpuFaceHeader {
    pub poly_offset: u32,
    pub poly_len: u32,
    pub fill_kind: u32, // 0 = solid, 1 = diffusionHarmonic, 2 = matterTexture
    pub _pad: u32,
    pub solid_color: [f32; 4],
    pub bbox: [f32; 4],      // screen min_x, min_y, max_x, max_y
    pub rest_bbox: [f32; 4], // rest world min_x, min_y, max_x, max_y (MatterTexture UV)
    pub tex_info: [u32; 4],  // tex_offset_px, tex_width, tex_height, has_tex (0 or 1)
}

/// GPU boundary sample for exact shared-edge winding + MVC bilateral diffusion (32 bytes).
#[repr(C)]
#[derive(Debug, Clone, Copy)]
pub struct GpuBoundarySample {
    pub pos_soft_pad: [f32; 4], // screen x, y, softness, 0
    pub color: [f32; 4],        // interior-side RGBA
}

/// GPU flattened pre-order `SceneTree` draw command (32 bytes).
#[repr(C)]
#[derive(Debug, Clone, Copy)]
pub struct GpuSceneCmd {
    pub payload_kind: u32,  // 0 = empty, 1 = edges, 2 = faces
    pub item_offset: u32,
    pub item_count: u32,
    pub blend_mode: u32,    // 0 = Normal, 1 = Multiply, 2 = Screen, 3 = Add
    pub clip_face_idx: i32, // -1 = none, >= 0 = index into GpuFaceHeader
    pub opacity: f32,       // 0..=1
    pub _pad0: u32,
    pub _pad1: u32,
}

/// Stage 1 + Stage 2A single-source WGSL Compute Shader (`shaders/v9_warp_tile_compute.wgsl`).
pub const V9_WARP_TILE_COMPUTE_WGSL: &str =
    include_str!("../../../shaders/v9_warp_tile_compute.wgsl");

/// Stage 2B + Stage 3 single-source WGSL Fragment Shader (`shaders/v9_diffusion_fragment.wgsl`).
pub const V9_DIFFUSION_FRAGMENT_WGSL: &str =
    include_str!("../../../shaders/v9_diffusion_fragment.wgsl");

/// Packed GPU frame buffers ready for upload to `wgpu` 30.0.1.
pub struct PackedGpuFrameV9 {
    pub uniforms: GpuUniformsV9,
    pub handles: Vec<GpuSvfHandle>,
    /// Pre-evaluated screen-space edges (used when handle count > 16 32×32 cache fallback or CPU inspection).
    pub edges: Vec<GpuCurveEdge>,
    /// Rest-space world-coordinate edges consumed directly by `cs_warp_rk4` compute shader.
    pub edges_rest: Vec<GpuCurveEdge>,
    pub faces: Vec<GpuFaceHeader>,
    pub boundary_samples: Vec<GpuBoundarySample>,
    pub cmds: Vec<GpuSceneCmd>,
    pub cmd_items: Vec<u32>,
    /// Packed RGBA8 texture pixels (`r | (g << 8) | (b << 16) | (a << 24)`) for `MatterTexture` faces.
    pub tex_pixels: Vec<u32>,
    pub tiles_x: u32,
    pub tiles_y: u32,
    pub edge_words: u32,
    pub face_words: u32,
    /// True when `handles.len() <= MAX_DIRECT_SVF_HANDLES` so `cs_warp_rk4` runs directly on GPU.
    pub use_gpu_rk4_warp: bool,
}

fn flatten_scene_cmds(
    node: &SceneNode,
    parent_clip_idx: i32,
    edge_index: &BTreeMap<EdgeId, usize>,
    face_index: &BTreeMap<FaceId, usize>,
    cmds: &mut Vec<GpuSceneCmd>,
    cmd_items: &mut Vec<u32>,
) {
    if !node.visible || node.opacity == 0 {
        return;
    }
    let clip_idx = match node.clip_face {
        Some(fid) => face_index.get(&fid).map(|&i| i as i32).unwrap_or(-1),
        None => parent_clip_idx,
    };
    let blend_mode = match node.blend {
        BlendMode::Normal => 0,
        BlendMode::Multiply => 1,
        BlendMode::Screen => 2,
        BlendMode::Add => 3,
    };
    match &node.payload {
        DrawPayload::Edges(eids) if !eids.is_empty() => {
            let offset = cmd_items.len() as u32;
            for eid in eids {
                if let Some(&ei) = edge_index.get(eid) {
                    cmd_items.push(ei as u32);
                }
            }
            let count = cmd_items.len() as u32 - offset;
            if count > 0 {
                cmds.push(GpuSceneCmd {
                    payload_kind: 1,
                    item_offset: offset,
                    item_count: count,
                    blend_mode,
                    clip_face_idx: clip_idx,
                    opacity: node.opacity as f32 / 1000.0,
                    _pad0: 0,
                    _pad1: 0,
                });
            }
        }
        DrawPayload::Faces(fids) if !fids.is_empty() => {
            let offset = cmd_items.len() as u32;
            for fid in fids {
                if let Some(&fi) = face_index.get(fid) {
                    cmd_items.push(fi as u32);
                }
            }
            let count = cmd_items.len() as u32 - offset;
            if count > 0 {
                cmds.push(GpuSceneCmd {
                    payload_kind: 2,
                    item_offset: offset,
                    item_count: count,
                    blend_mode,
                    clip_face_idx: clip_idx,
                    opacity: node.opacity as f32 / 1000.0,
                    _pad0: 0,
                    _pad1: 0,
                });
            }
        }
        _ => {}
    }
    for child in &node.children {
        flatten_scene_cmds(child, clip_idx, edge_index, face_index, cmds, cmd_items);
    }
}

/// Pack a validated v9.1 `WorldState` into 16-byte-aligned GPU storage buffers.
pub fn pack_world_for_gpu(world: &WorldState, opts: &RenderOptsV9) -> Result<PackedGpuFrameV9, String> {
    world.validate_well_formed()?;
    let (_topo, field) = evaluate_warp_dag(world, opts)?;
    let eval = evaluate_complex(world, opts)?;

    let handles: Vec<GpuSvfHandle> = field
        .handles
        .iter()
        .map(|h| GpuSvfHandle {
            center_sigma_omega: [h.center[0] as f32, h.center[1] as f32, h.sigma as f32, h.omega as f32],
            trans_weight_pad: [h.trans[0] as f32, h.trans[1] as f32, h.weight_scale as f32, 0.0],
        })
        .collect();

    // Map rest-pose world vertex coordinates for `cs_warp_rk4` compute input.
    let mut v_rest: BTreeMap<VertexId, [f32; 2]> = BTreeMap::new();
    for v in &world.complex.vertices {
        v_rest.insert(
            v.id,
            [(v.x as f64 / SCALAR_UNIT) as f32, (v.y as f64 / SCALAR_UNIT) as f32],
        );
    }

    let mut edges = Vec::with_capacity(eval.edges.len());
    let mut edges_rest = Vec::with_capacity(eval.edges.len());
    for (idx, e) in eval.edges.iter().enumerate() {
        let screen_edge = GpuCurveEdge {
            p0_p1: [e.p0[0] as f32, e.p0[1] as f32, e.p1[0] as f32, e.p1[1] as f32],
            p2_w_r0: [e.p2[0] as f32, e.p2[1] as f32, e.w as f32, e.rho0 as f32],
            r1_r2_pad: [
                e.rho1 as f32,
                e.rho2 as f32,
                e.color_start.softness as f32,
                e.color_end.softness as f32,
            ],
            left_start: e.color_start.left.map(|v| v as f32),
            right_start: e.color_start.right.map(|v| v as f32),
            left_end: e.color_end.left.map(|v| v as f32),
            right_end: e.color_end.right.map(|v| v as f32),
            bbox: [e.bbox.min_x as f32, e.bbox.min_y as f32, e.bbox.max_x as f32, e.bbox.max_y as f32],
        };
        let raw_e = &world.complex.edges[idx];
        let r0 = v_rest.get(&raw_e.v_start).copied().unwrap_or([0.0, 0.0]);
        let r2 = v_rest.get(&raw_e.v_end).copied().unwrap_or([0.0, 0.0]);
        let r1 = [
            (raw_e.ctrl_x as f64 / SCALAR_UNIT) as f32,
            (raw_e.ctrl_y as f64 / SCALAR_UNIT) as f32,
        ];
        let mut rest_edge = screen_edge;
        rest_edge.p0_p1 = [r0[0], r0[1], r1[0], r1[1]];
        rest_edge.p2_w_r0 = [r2[0], r2[1], e.w as f32, e.rho0 as f32];
        rest_edge.bbox = [0.0, 0.0, 0.0, 0.0];

        edges.push(screen_edge);
        edges_rest.push(rest_edge);
    }

    // Deduplicated deterministic texture atlas packing for `FillStyle::MatterTexture(mid)`.
    let mut tex_pixels: Vec<u32> = Vec::new();
    let mut packed_tex_map: BTreeMap<MatterId, [u32; 4]> = BTreeMap::new();

    let mut faces = Vec::with_capacity(eval.faces.len());
    let mut boundary_samples = Vec::new();
    for f in &eval.faces {
        let poly_offset = boundary_samples.len() as u32;
        for i in 0..f.boundary_pts.len() {
            boundary_samples.push(GpuBoundarySample {
                pos_soft_pad: [
                    f.boundary_pts[i][0] as f32,
                    f.boundary_pts[i][1] as f32,
                    f.boundary_softness[i] as f32,
                    0.0,
                ],
                color: f.boundary_colors[i].map(|v| v as f32),
            });
        }
        let (fill_kind, solid_color, tex_info) = match f.fill {
            FillStyle::Solid(c) => (0u32, c.map(|v| v as f32), [0u32; 4]),
            FillStyle::DiffusionHarmonic => (1u32, [0.0; 4], [0u32; 4]),
            FillStyle::MatterTexture(mid) => {
                let info = if let Some(&existing) = packed_tex_map.get(&mid) {
                    existing
                } else if let Some(tex) = opts.textures.get(&mid) {
                    let expected_len = (tex.width as usize) * (tex.height as usize) * 4;
                    if tex.width > 0 && tex.height > 0 && tex.rgba.len() >= expected_len {
                        let offset = tex_pixels.len() as u32;
                        let px_count = (tex.width * tex.height) as usize;
                        tex_pixels.reserve(px_count);
                        for pi in 0..px_count {
                            let b = pi * 4;
                            let packed = (tex.rgba[b] as u32)
                                | ((tex.rgba[b + 1] as u32) << 8)
                                | ((tex.rgba[b + 2] as u32) << 16)
                                | ((tex.rgba[b + 3] as u32) << 24);
                            tex_pixels.push(packed);
                        }
                        let meta = [offset, tex.width, tex.height, 1u32];
                        packed_tex_map.insert(mid, meta);
                        meta
                    } else {
                        [0u32; 4]
                    }
                } else {
                    [0u32; 4]
                };
                (2u32, [0.0; 4], info)
            }
        };
        faces.push(GpuFaceHeader {
            poly_offset,
            poly_len: f.boundary_pts.len() as u32,
            fill_kind,
            _pad: 0,
            solid_color,
            bbox: [
                f.screen_bbox.min_x as f32,
                f.screen_bbox.min_y as f32,
                f.screen_bbox.max_x as f32,
                f.screen_bbox.max_y as f32,
            ],
            rest_bbox: [
                f.rest_bbox.min_x as f32,
                f.rest_bbox.min_y as f32,
                f.rest_bbox.max_x as f32,
                f.rest_bbox.max_y as f32,
            ],
            tex_info,
        });
    }

    let mut cmds = Vec::new();
    let mut cmd_items = Vec::new();
    flatten_scene_cmds(&world.scene, -1, &eval.edge_index, &eval.face_index, &mut cmds, &mut cmd_items);

    let bg_a = opts.background[3].clamp(0.0, 1.0) as f32;
    let tiles_x = opts.width.div_ceil(CULL_TILE_SIZE).max(1);
    let tiles_y = opts.height.div_ceil(CULL_TILE_SIZE).max(1);
    let edge_words = (edges.len() as u32).div_ceil(32).max(1);
    let face_words = (faces.len() as u32).div_ceil(32).max(1);
    let use_gpu_rk4_warp = handles.len() <= MAX_DIRECT_SVF_HANDLES;

    let uniforms = GpuUniformsV9 {
        viewport: [
            opts.width as f32,
            opts.height as f32,
            opts.origin_x as f32,
            opts.origin_y as f32,
        ],
        params: [
            opts.px_per_unit as f32,
            opts.r_unit_px as f32,
            opts.svf_background_weight as f32,
            tiles_x as f32,
        ],
        bg: [
            opts.background[0] as f32 * bg_a,
            opts.background[1] as f32 * bg_a,
            opts.background[2] as f32 * bg_a,
            bg_a,
        ],
        counts: [
            handles.len() as u32,
            edges.len() as u32,
            faces.len() as u32,
            cmds.len() as u32,
        ],
        tile_meta: [tiles_x, tiles_y, edge_words, face_words],
    };

    let _ = (CURVE_SUBDIV, DAMAGE_TILE_W, DAMAGE_TILE_H);

    Ok(PackedGpuFrameV9 {
        uniforms,
        handles,
        edges,
        edges_rest,
        faces,
        boundary_samples,
        cmds,
        cmd_items,
        tex_pixels,
        tiles_x,
        tiles_y,
        edge_words,
        face_words,
        use_gpu_rk4_warp,
    })
}

/// CPU reference mirror of `cs_tile_bin_16x16` multi-word bitset computation for unit/parity tests.
pub fn compute_tile_bitmasks_cpu(frame: &PackedGpuFrameV9) -> Vec<u32> {
    let tiles_x = frame.tiles_x.max(1);
    let tiles_y = frame.tiles_y.max(1);
    let edge_words = frame.edge_words.max(1);
    let face_words = frame.face_words.max(1);
    let stride = edge_words + face_words;
    let mut out = vec![0u32; (tiles_x * tiles_y * stride) as usize];

    for ty in 0..tiles_y {
        let tile_min_y = (ty * CULL_TILE_SIZE) as f32;
        let tile_max_y = tile_min_y + CULL_TILE_SIZE as f32;
        for tx in 0..tiles_x {
            let tile_min_x = (tx * CULL_TILE_SIZE) as f32;
            let tile_max_x = tile_min_x + CULL_TILE_SIZE as f32;
            let tile_base = ((ty * tiles_x + tx) * stride) as usize;

            for ew in 0..edge_words {
                let mut mask = 0u32;
                let base_ei = ew * 32;
                for bit in 0..32u32 {
                    let ei = (base_ei + bit) as usize;
                    if ei >= frame.edges.len() {
                        break;
                    }
                    let bb = frame.edges[ei].bbox;
                    if bb[0] <= bb[2]
                        && bb[1] <= bb[3]
                        && bb[2] >= tile_min_x
                        && bb[0] <= tile_max_x
                        && bb[3] >= tile_min_y
                        && bb[1] <= tile_max_y
                    {
                        mask |= 1u32 << bit;
                    }
                }
                out[tile_base + ew as usize] = mask;
            }

            for fw in 0..face_words {
                let mut mask = 0u32;
                let base_fi = fw * 32;
                for bit in 0..32u32 {
                    let fi = (base_fi + bit) as usize;
                    if fi >= frame.faces.len() {
                        break;
                    }
                    let bb = frame.faces[fi].bbox;
                    if bb[0] <= bb[2]
                        && bb[1] <= bb[3]
                        && bb[2] >= tile_min_x
                        && bb[0] <= tile_max_x
                        && bb[3] >= tile_min_y
                        && bb[1] <= tile_max_y
                    {
                        mask |= 1u32 << bit;
                    }
                }
                out[tile_base + (edge_words + fw) as usize] = mask;
            }
        }
    }
    out
}

/// Deterministic grow-only buffer capacity policy (16-byte aligned, 2× geometric growth).
pub fn next_grow_capacity(current: u64, required: u64) -> u64 {
    let min_req = required.max(16).div_ceil(16) * 16;
    if current >= min_req && current > 0 {
        return current;
    }
    let doubled = current.saturating_mul(2).max(64);
    let target = min_req.max(doubled);
    target.div_ceil(16) * 16
}

fn bytes_of<T>(val: &T) -> &[u8] {
    unsafe { std::slice::from_raw_parts(val as *const T as *const u8, std::mem::size_of::<T>()) }
}

fn slice_as_bytes<T>(slice: &[T]) -> Vec<u8> {
    if slice.is_empty() {
        return vec![0u8; std::mem::size_of::<T>().max(16)];
    }
    let mut out = Vec::with_capacity(slice.len() * std::mem::size_of::<T>());
    for item in slice {
        out.extend_from_slice(bytes_of(item));
    }
    out
}

/// Runtime allocation & dispatch counters for persistent `WgpuV9Renderer` verification.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct GpuResourceStats {
    pub frames_rendered: u64,
    pub warp_dispatches: u64,
    pub tile_dispatches: u64,
    pub buffer_allocs: u64,
    pub texture_allocs: u64,
    pub bind_group_rebuilds: u64,
}

struct GpuBufferSlot {
    label: &'static str,
    usage: wgpu::BufferUsages,
    buffer: Option<wgpu::Buffer>,
    capacity: u64,
}

impl GpuBufferSlot {
    fn new(label: &'static str, usage: wgpu::BufferUsages) -> Self {
        Self {
            label,
            usage,
            buffer: None,
            capacity: 0,
        }
    }

    /// Ensures the backing buffer has at least `required` bytes. Returns `true` if reallocated.
    fn ensure_capacity(&mut self, device: &wgpu::Device, required: u64, allocs: &mut u64) -> bool {
        let new_cap = next_grow_capacity(self.capacity, required);
        if self.buffer.is_some() && new_cap == self.capacity {
            return false;
        }
        let buf = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some(self.label),
            size: new_cap,
            usage: self.usage,
            mapped_at_creation: false,
        });
        self.buffer = Some(buf);
        self.capacity = new_cap;
        *allocs += 1;
        true
    }

    fn write(&mut self, device: &wgpu::Device, queue: &wgpu::Queue, data: &[u8], allocs: &mut u64) -> bool {
        let realloc = self.ensure_capacity(device, data.len() as u64, allocs);
        if let Some(ref buf) = self.buffer {
            queue.write_buffer(buf, 0, data);
        }
        realloc
    }

    fn buffer(&self) -> &wgpu::Buffer {
        self.buffer.as_ref().expect("GpuBufferSlot initialized before binding")
    }
}

/// Headless `wgpu` 30.0.1 v9.1 Diffusion Curve & RK4 SVF GPU Renderer with persistent buffers.
pub struct WgpuV9Renderer {
    device: wgpu::Device,
    queue: wgpu::Queue,
    compute_warp_pipeline: wgpu::ComputePipeline,
    compute_tile_pipeline: wgpu::ComputePipeline,
    compute_bind_group_layout: wgpu::BindGroupLayout,
    render_pipeline: wgpu::RenderPipeline,
    render_bind_group_layout: wgpu::BindGroupLayout,

    // Persistent grow-only GPU buffers & cached bind groups (zero steady-state churn)
    uniform_buf: wgpu::Buffer,
    handle_slot: GpuBufferSlot,
    edge_slot: GpuBufferSlot,
    face_slot: GpuBufferSlot,
    boundary_slot: GpuBufferSlot,
    cmd_slot: GpuBufferSlot,
    item_slot: GpuBufferSlot,
    tile_slot: GpuBufferSlot,
    tex_slot: GpuBufferSlot,
    compute_bg: Option<wgpu::BindGroup>,
    render_bg: Option<wgpu::BindGroup>,

    // Persistent offscreen render target & aligned readback buffer
    target_size: (u32, u32),
    target_texture: Option<wgpu::Texture>,
    target_view: Option<wgpu::TextureView>,
    readback_buf: Option<wgpu::Buffer>,
    readback_bytes_per_row: usize,

    stats: GpuResourceStats,
    pub device_name: String,
}

impl WgpuV9Renderer {
    pub fn new() -> Result<Self, String> {
        let instance = wgpu::Instance::default();
        let adapter = block_on(instance.request_adapter(&wgpu::RequestAdapterOptions {
            power_preference: wgpu::PowerPreference::HighPerformance,
            compatible_surface: None,
            force_fallback_adapter: false,
            ..Default::default()
        }))
        .map_err(|e| format!("no compatible v9.1 GPU adapter: {e}"))?;
        let device_name = adapter.get_info().name;
        let (device, queue) = block_on(adapter.request_device(&wgpu::DeviceDescriptor {
            label: Some("mo2d-v9-gpu"),
            required_features: wgpu::Features::empty(),
            required_limits: wgpu::Limits::default(),
            memory_hints: wgpu::MemoryHints::default(),
            trace: wgpu::Trace::Off,
            ..Default::default()
        }))
        .map_err(|e| format!("v9.1 device request failed: {e}"))?;

        let compute_shader = device.create_shader_module(wgpu::ShaderModuleDescriptor {
            label: Some("mo2d v9.1 warp+tile compute shader"),
            source: wgpu::ShaderSource::Wgsl(V9_WARP_TILE_COMPUTE_WGSL.into()),
        });

        let compute_bind_group_layout = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: Some("mo2d v9.1 compute bind layout"),
            entries: &[
                wgpu::BindGroupLayoutEntry {
                    binding: 0,
                    visibility: wgpu::ShaderStages::COMPUTE,
                    ty: wgpu::BindingType::Buffer {
                        ty: wgpu::BufferBindingType::Uniform,
                        has_dynamic_offset: false,
                        min_binding_size: None,
                    },
                    count: None,
                },
                wgpu::BindGroupLayoutEntry {
                    binding: 1,
                    visibility: wgpu::ShaderStages::COMPUTE,
                    ty: wgpu::BindingType::Buffer {
                        ty: wgpu::BufferBindingType::Storage { read_only: true },
                        has_dynamic_offset: false,
                        min_binding_size: None,
                    },
                    count: None,
                },
                wgpu::BindGroupLayoutEntry {
                    binding: 2,
                    visibility: wgpu::ShaderStages::COMPUTE,
                    ty: wgpu::BindingType::Buffer {
                        ty: wgpu::BufferBindingType::Storage { read_only: false },
                        has_dynamic_offset: false,
                        min_binding_size: None,
                    },
                    count: None,
                },
                wgpu::BindGroupLayoutEntry {
                    binding: 3,
                    visibility: wgpu::ShaderStages::COMPUTE,
                    ty: wgpu::BindingType::Buffer {
                        ty: wgpu::BufferBindingType::Storage { read_only: true },
                        has_dynamic_offset: false,
                        min_binding_size: None,
                    },
                    count: None,
                },
                wgpu::BindGroupLayoutEntry {
                    binding: 4,
                    visibility: wgpu::ShaderStages::COMPUTE,
                    ty: wgpu::BindingType::Buffer {
                        ty: wgpu::BufferBindingType::Storage { read_only: false },
                        has_dynamic_offset: false,
                        min_binding_size: None,
                    },
                    count: None,
                },
            ],
        });

        let compute_layout = device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor {
            label: Some("mo2d v9.1 compute layout"),
            bind_group_layouts: &[Some(&compute_bind_group_layout)],
            immediate_size: 0,
        });

        let compute_warp_pipeline = device.create_compute_pipeline(&wgpu::ComputePipelineDescriptor {
            label: Some("mo2d v9.1 rk4 warp pipeline"),
            layout: Some(&compute_layout),
            module: &compute_shader,
            entry_point: Some("cs_warp_rk4"),
            compilation_options: wgpu::PipelineCompilationOptions::default(),
            cache: None,
        });

        let compute_tile_pipeline = device.create_compute_pipeline(&wgpu::ComputePipelineDescriptor {
            label: Some("mo2d v9.1 tile bin pipeline"),
            layout: Some(&compute_layout),
            module: &compute_shader,
            entry_point: Some("cs_tile_bin_16x16"),
            compilation_options: wgpu::PipelineCompilationOptions::default(),
            cache: None,
        });

        let frag_shader = device.create_shader_module(wgpu::ShaderModuleDescriptor {
            label: Some("mo2d v9.1 diffusion fragment shader"),
            source: wgpu::ShaderSource::Wgsl(V9_DIFFUSION_FRAGMENT_WGSL.into()),
        });

        // Exactly 1 uniform + 8 read-only storage buffers (strictly within default WebGPU limits).
        let storage_ro = |binding: u32| wgpu::BindGroupLayoutEntry {
            binding,
            visibility: wgpu::ShaderStages::FRAGMENT,
            ty: wgpu::BindingType::Buffer {
                ty: wgpu::BufferBindingType::Storage { read_only: true },
                has_dynamic_offset: false,
                min_binding_size: None,
            },
            count: None,
        };

        let render_bind_group_layout = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: Some("mo2d v9.1 render bind layout"),
            entries: &[
                wgpu::BindGroupLayoutEntry {
                    binding: 0,
                    visibility: wgpu::ShaderStages::FRAGMENT,
                    ty: wgpu::BindingType::Buffer {
                        ty: wgpu::BufferBindingType::Uniform,
                        has_dynamic_offset: false,
                        min_binding_size: None,
                    },
                    count: None,
                },
                storage_ro(1), // edges
                storage_ro(2), // faces
                storage_ro(3), // boundary_samples
                storage_ro(4), // cmds
                storage_ro(5), // cmd_items
                storage_ro(6), // tile_bitmasks
                storage_ro(7), // svf_handles
                storage_ro(8), // tex_pixels
            ],
        });

        let render_layout = device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor {
            label: Some("mo2d v9.1 render layout"),
            bind_group_layouts: &[Some(&render_bind_group_layout)],
            immediate_size: 0,
        });

        let render_pipeline = device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
            label: Some("mo2d v9.1 diffusion pipeline"),
            layout: Some(&render_layout),
            vertex: wgpu::VertexState {
                module: &frag_shader,
                entry_point: Some("vs_fullscreen"),
                compilation_options: wgpu::PipelineCompilationOptions::default(),
                buffers: &[],
            },
            fragment: Some(wgpu::FragmentState {
                module: &frag_shader,
                entry_point: Some("fs_diffusion_composite"),
                compilation_options: wgpu::PipelineCompilationOptions::default(),
                targets: &[Some(wgpu::ColorTargetState {
                    format: wgpu::TextureFormat::Rgba8Unorm,
                    blend: None,
                    write_mask: wgpu::ColorWrites::ALL,
                })],
            }),
            primitive: wgpu::PrimitiveState::default(),
            depth_stencil: None,
            multisample: wgpu::MultisampleState::default(),
            multiview_mask: None,
            cache: None,
        });

        let uniform_buf = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("v9 uniforms"),
            size: std::mem::size_of::<GpuUniformsV9>() as u64,
            usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });

        let rw_storage = wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::COPY_DST;

        Ok(Self {
            device,
            queue,
            compute_warp_pipeline,
            compute_tile_pipeline,
            compute_bind_group_layout,
            render_pipeline,
            render_bind_group_layout,
            uniform_buf,
            handle_slot: GpuBufferSlot::new("v9 handles", rw_storage),
            edge_slot: GpuBufferSlot::new("v9 edges", rw_storage),
            face_slot: GpuBufferSlot::new("v9 faces", rw_storage),
            boundary_slot: GpuBufferSlot::new("v9 boundaries", rw_storage),
            cmd_slot: GpuBufferSlot::new("v9 cmds", rw_storage),
            item_slot: GpuBufferSlot::new("v9 items", rw_storage),
            tile_slot: GpuBufferSlot::new("v9 tile bitmasks", wgpu::BufferUsages::STORAGE),
            tex_slot: GpuBufferSlot::new("v9 tex pixels", rw_storage),
            compute_bg: None,
            render_bg: None,
            target_size: (0, 0),
            target_texture: None,
            target_view: None,
            readback_buf: None,
            readback_bytes_per_row: 0,
            stats: GpuResourceStats {
                buffer_allocs: 1, // persistent uniform_buf
                ..GpuResourceStats::default()
            },
            device_name,
        })
    }

    /// Inspect persistent buffer/texture allocation and compute dispatch counters.
    pub fn resource_stats(&self) -> GpuResourceStats {
        self.stats
    }

    fn ensure_target(&mut self, width: u32, height: u32) {
        if self.target_size == (width, height) && self.target_texture.is_some() {
            return;
        }
        let texture = self.device.create_texture(&wgpu::TextureDescriptor {
            label: Some("mo2d v9.1 frame"),
            size: wgpu::Extent3d {
                width,
                height,
                depth_or_array_layers: 1,
            },
            mip_level_count: 1,
            sample_count: 1,
            dimension: wgpu::TextureDimension::D2,
            format: wgpu::TextureFormat::Rgba8Unorm,
            usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::COPY_SRC,
            view_formats: &[],
        });
        let view = texture.create_view(&wgpu::TextureViewDescriptor::default());
        let bytes_per_row = ((width * 4) as usize).div_ceil(256) * 256;
        let readback = self.device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("mo2d v9.1 readback"),
            size: (bytes_per_row * height as usize) as u64,
            usage: wgpu::BufferUsages::MAP_READ | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        self.target_size = (width, height);
        self.target_texture = Some(texture);
        self.target_view = Some(view);
        self.readback_buf = Some(readback);
        self.readback_bytes_per_row = bytes_per_row;
        self.stats.texture_allocs += 1;
        self.stats.buffer_allocs += 1;
    }

    /// Render one v9.1 `WorldState` offscreen on the GPU (`cs_warp_rk4` + `cs_tile_bin_16x16` +
    /// `fs_diffusion_composite`, optional 64×32 damage scissor rects) and read back RGBA8.
    pub fn render_world_gpu(&mut self, world: &WorldState, opts: &RenderOptsV9) -> Result<ImageV9, String> {
        self.render_world_gpu_rects(world, opts, &[(0, 0, opts.width, opts.height)])
    }

    /// Render only the specified scissor rects `[ (x, y, w, h) ]` (e.g. dirty 64×32 damage tiles).
    pub fn render_world_gpu_rects(
        &mut self,
        world: &WorldState,
        opts: &RenderOptsV9,
        rects: &[(u32, u32, u32, u32)],
    ) -> Result<ImageV9, String> {
        let frame = pack_world_for_gpu(world, opts)?;
        self.queue.write_buffer(&self.uniform_buf, 0, bytes_of(&frame.uniforms));

        let edge_upload = if frame.use_gpu_rk4_warp {
            slice_as_bytes(&frame.edges_rest)
        } else {
            slice_as_bytes(&frame.edges)
        };
        let tile_bytes = (frame.tiles_x as u64)
            * (frame.tiles_y as u64)
            * ((frame.edge_words + frame.face_words) as u64)
            * 4;

        let mut any_realloc = false;
        any_realloc |= self.handle_slot.write(
            &self.device,
            &self.queue,
            &slice_as_bytes(&frame.handles),
            &mut self.stats.buffer_allocs,
        );
        any_realloc |= self.edge_slot.write(
            &self.device,
            &self.queue,
            &edge_upload,
            &mut self.stats.buffer_allocs,
        );
        any_realloc |= self.face_slot.write(
            &self.device,
            &self.queue,
            &slice_as_bytes(&frame.faces),
            &mut self.stats.buffer_allocs,
        );
        any_realloc |= self.boundary_slot.write(
            &self.device,
            &self.queue,
            &slice_as_bytes(&frame.boundary_samples),
            &mut self.stats.buffer_allocs,
        );
        any_realloc |= self.cmd_slot.write(
            &self.device,
            &self.queue,
            &slice_as_bytes(&frame.cmds),
            &mut self.stats.buffer_allocs,
        );
        any_realloc |= self.item_slot.write(
            &self.device,
            &self.queue,
            &slice_as_bytes(&frame.cmd_items),
            &mut self.stats.buffer_allocs,
        );
        any_realloc |= self.tile_slot.ensure_capacity(
            &self.device,
            tile_bytes.max(16),
            &mut self.stats.buffer_allocs,
        );
        any_realloc |= self.tex_slot.write(
            &self.device,
            &self.queue,
            &slice_as_bytes(&frame.tex_pixels),
            &mut self.stats.buffer_allocs,
        );

        if any_realloc || self.compute_bg.is_none() || self.render_bg.is_none() {
            self.compute_bg = Some(self.device.create_bind_group(&wgpu::BindGroupDescriptor {
                label: Some("mo2d v9.1 compute bind group"),
                layout: &self.compute_bind_group_layout,
                entries: &[
                    wgpu::BindGroupEntry { binding: 0, resource: self.uniform_buf.as_entire_binding() },
                    wgpu::BindGroupEntry { binding: 1, resource: self.handle_slot.buffer().as_entire_binding() },
                    wgpu::BindGroupEntry { binding: 2, resource: self.edge_slot.buffer().as_entire_binding() },
                    wgpu::BindGroupEntry { binding: 3, resource: self.face_slot.buffer().as_entire_binding() },
                    wgpu::BindGroupEntry { binding: 4, resource: self.tile_slot.buffer().as_entire_binding() },
                ],
            }));
            self.render_bg = Some(self.device.create_bind_group(&wgpu::BindGroupDescriptor {
                label: Some("mo2d v9.1 render bind group"),
                layout: &self.render_bind_group_layout,
                entries: &[
                    wgpu::BindGroupEntry { binding: 0, resource: self.uniform_buf.as_entire_binding() },
                    wgpu::BindGroupEntry { binding: 1, resource: self.edge_slot.buffer().as_entire_binding() },
                    wgpu::BindGroupEntry { binding: 2, resource: self.face_slot.buffer().as_entire_binding() },
                    wgpu::BindGroupEntry { binding: 3, resource: self.boundary_slot.buffer().as_entire_binding() },
                    wgpu::BindGroupEntry { binding: 4, resource: self.cmd_slot.buffer().as_entire_binding() },
                    wgpu::BindGroupEntry { binding: 5, resource: self.item_slot.buffer().as_entire_binding() },
                    wgpu::BindGroupEntry { binding: 6, resource: self.tile_slot.buffer().as_entire_binding() },
                    wgpu::BindGroupEntry { binding: 7, resource: self.handle_slot.buffer().as_entire_binding() },
                    wgpu::BindGroupEntry { binding: 8, resource: self.tex_slot.buffer().as_entire_binding() },
                ],
            }));
            self.stats.bind_group_rebuilds += 1;
        }

        self.ensure_target(opts.width, opts.height);
        let compute_bg = self.compute_bg.as_ref().unwrap();
        let render_bg = self.render_bg.as_ref().unwrap();
        let texture = self.target_texture.as_ref().unwrap();
        let view = self.target_view.as_ref().unwrap();
        let readback = self.readback_buf.as_ref().unwrap();
        let bytes_per_row = self.readback_bytes_per_row;

        let mut encoder = self.device.create_command_encoder(&wgpu::CommandEncoderDescriptor {
            label: Some("mo2d v9.1 frame encoder"),
        });

        if frame.use_gpu_rk4_warp && !frame.edges_rest.is_empty() {
            let mut cpass = encoder.begin_compute_pass(&wgpu::ComputePassDescriptor {
                label: Some("mo2d v9.1 rk4 warp pass"),
                timestamp_writes: None,
            });
            cpass.set_pipeline(&self.compute_warp_pipeline);
            cpass.set_bind_group(0, compute_bg, &[]);
            cpass.dispatch_workgroups((frame.edges_rest.len() as u32).div_ceil(64), 1, 1);
            self.stats.warp_dispatches += 1;
        }

        {
            let mut cpass = encoder.begin_compute_pass(&wgpu::ComputePassDescriptor {
                label: Some("mo2d v9.1 16x16 tile bin pass"),
                timestamp_writes: None,
            });
            cpass.set_pipeline(&self.compute_tile_pipeline);
            cpass.set_bind_group(0, compute_bg, &[]);
            cpass.dispatch_workgroups(frame.tiles_x.div_ceil(8), frame.tiles_y.div_ceil(8), 1);
            self.stats.tile_dispatches += 1;
        }

        {
            let mut pass = encoder.begin_render_pass(&wgpu::RenderPassDescriptor {
                label: Some("mo2d v9.1 diffusion pass"),
                multiview_mask: None,
                color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                    view,
                    resolve_target: None,
                    ops: wgpu::Operations {
                        load: wgpu::LoadOp::Clear(wgpu::Color::TRANSPARENT),
                        store: wgpu::StoreOp::Store,
                    },
                    depth_slice: None,
                })],
                depth_stencil_attachment: None,
                timestamp_writes: None,
                occlusion_query_set: None,
            });
            pass.set_pipeline(&self.render_pipeline);
            pass.set_bind_group(0, render_bg, &[]);
            for &(rx, ry, rw, rh) in rects {
                if rw > 0 && rh > 0 {
                    pass.set_scissor_rect(rx, ry, rw, rh);
                    pass.draw(0..3, 0..1);
                }
            }
        }

        encoder.copy_texture_to_buffer(
            texture.as_image_copy(),
            wgpu::TexelCopyBufferInfo {
                buffer: readback,
                layout: wgpu::TexelCopyBufferLayout {
                    offset: 0,
                    bytes_per_row: Some(bytes_per_row as u32),
                    rows_per_image: Some(opts.height),
                },
            },
            wgpu::Extent3d {
                width: opts.width,
                height: opts.height,
                depth_or_array_layers: 1,
            },
        );
        self.queue.submit(Some(encoder.finish()));

        let (tx, rx) = std::sync::mpsc::channel();
        let slice = readback.slice(..);
        slice.map_async(wgpu::MapMode::Read, move |res| {
            let _ = tx.send(res);
        });
        let _ = self.device.poll(wgpu::PollType::Wait {
            submission_index: None,
            timeout: None,
        });
        rx.recv()
            .map_err(|e| format!("v9.1 map channel closed: {e}"))?
            .map_err(|e| format!("v9.1 map failed: {e}"))?;

        let mut px = vec![0u8; (opts.width * opts.height * 4) as usize];
        {
            let data = slice
                .get_mapped_range()
                .map_err(|e| format!("v9.1 mapped range failed: {e}"))?;
            let row_bytes = (opts.width * 4) as usize;
            for y in 0..opts.height as usize {
                let src = y * bytes_per_row;
                let dst = y * row_bytes;
                px[dst..dst + row_bytes].copy_from_slice(&data[src..src + row_bytes]);
            }
        }
        readback.unmap();
        self.stats.frames_rendered += 1;

        Ok(ImageV9 {
            width: opts.width,
            height: opts.height,
            px,
        })
    }
}
