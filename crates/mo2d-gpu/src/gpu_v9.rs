// SPDX-License-Identifier: MIT OR Apache-2.0
//! mo2d v9.0 RFC-002 GPU Accelerator — WGSL Compute+Fragment Pipeline over `wgpu` 30.0.1.
//!
//! Parity-verified GPU counterpart to `render_v9.rs` (CPU oracle remains byte-level truth):
//! - Compute WGSL (`V9_WARP_TILE_COMPUTE_WGSL`):
//!   - `cs_warp_rk4` (`@workgroup_size(64)`): 16-step RK4 `SE(2)` SVF ODE flow over acyclic `WarpDAG` handles.
//!   - `cs_tile_bin_16x16` (`@workgroup_size(8, 8)`): 16×16 screen-space tile culling for edges & faces.
//! - Fragment WGSL (`V9_DIFFUSION_FRAGMENT_WGSL`, strictly read-only storage for default WebGPU limits):
//!   - `vs_fullscreen` + `fs_diffusion_composite`:
//!     - Quadratic rational Bézier evaluation (`PosWeight > 0`) & canal-surface `|dr/ds| >= 1` clamp;
//!     - Shared-edge zero-gap `Face` fills (`Solid` & bilateral MVC `DiffusionHarmonic`);
//!     - Single-pass gradient brushstrokes (`left == right`);
//!     - Structural `SceneTree` orthogonal `clipFace` & RFC-002 §5 4-state `BlendMode`;
//!     - Clean-room 64×32 damage-tile scissor dispatch (`set_scissor_rect`).

use pollster::block_on;

use mo2d_core::curve_complex::{EdgeId, FaceId, FillStyle};
use mo2d_core::render_v9::{
    evaluate_complex, evaluate_warp_dag, ImageV9, RenderOptsV9, CURVE_SUBDIV, CULL_TILE_SIZE,
    DAMAGE_TILE_H, DAMAGE_TILE_W,
};
use mo2d_core::scene_tree::{BlendMode, DrawPayload, SceneNode};
use mo2d_core::world_machine::WorldState;

/// Uniform parameters shared by compute & fragment passes (64 bytes, 16-byte aligned).
#[repr(C)]
#[derive(Debug, Clone, Copy)]
pub struct GpuUniformsV9 {
    pub viewport: [f32; 4], // width, height, origin_x, origin_y
    pub params: [f32; 4],   // px_per_unit, r_unit_px, svf_bg_weight, tiles_x
    pub bg: [f32; 4],       // linear premultiplied background RGBA
    pub counts: [u32; 4],   // handle_count, edge_count, face_count, cmd_count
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
    pub bbox: [f32; 4],      // screen min_x, min_y, max_x, max_y
}

/// GPU closed face header pointing into the flat boundary polyline buffer (48 bytes).
#[repr(C)]
#[derive(Debug, Clone, Copy)]
pub struct GpuFaceHeader {
    pub poly_offset: u32,
    pub poly_len: u32,
    pub fill_kind: u32, // 0 = solid, 1 = diffusionHarmonic, 2 = matterTexture
    pub _pad: u32,
    pub solid_color: [f32; 4],
    pub bbox: [f32; 4],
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

/// Stage 1 + Stage 2A WGSL Compute Shader:
/// - `cs_warp_rk4`: 16-step RK4 `SE(2)` SVF `WarpDAG` vertex/control-point deformation
/// - `cs_tile_bin_16x16`: 16×16 screen-space tile culling for edges and faces
pub const V9_WARP_TILE_COMPUTE_WGSL: &str = r##"
// SPDX-License-Identifier: MIT OR Apache-2.0
// mo2d v9.0 RFC-002 Compute Stage: 16-step RK4 SE(2) SVF WarpDAG + 16x16 Tile Culling

struct Uniforms {
    viewport: vec4<f32>,
    params: vec4<f32>,
    bg: vec4<f32>,
    counts: vec4<u32>,
};

struct SvfHandle {
    center_sigma_omega: vec4<f32>,
    trans_weight_pad: vec4<f32>,
};

struct CurveEdgeGpu {
    p0_p1: vec4<f32>,
    p2_w_r0: vec4<f32>,
    r1_r2_pad: vec4<f32>,
    left_start: vec4<f32>,
    right_start: vec4<f32>,
    left_end: vec4<f32>,
    right_end: vec4<f32>,
    bbox: vec4<f32>,
};

struct FaceHeaderGpu {
    poly_offset: u32,
    poly_len: u32,
    fill_kind: u32,
    _pad: u32,
    solid_color: vec4<f32>,
    bbox: vec4<f32>,
};

@group(0) @binding(0) var<uniform> u: Uniforms;
@group(0) @binding(1) var<storage, read> svf_handles: array<SvfHandle>;
@group(0) @binding(2) var<storage, read_write> edges: array<CurveEdgeGpu>;
@group(0) @binding(3) var<storage, read> faces: array<FaceHeaderGpu>;
@group(0) @binding(4) var<storage, read_write> tile_bitmasks: array<u32>;

const RK4_STEPS: u32 = 16u;
const CULL_TILE_SIZE: f32 = 16.0;

fn eval_svf_velocity(p: vec2<f32>, handle_count: u32) -> vec2<f32> {
    if (handle_count == 0u) {
        return vec2<f32>(0.0, 0.0);
    }
    var sum_w = max(u.params.z, 0.0);
    var vel = vec2<f32>(0.0, 0.0);
    for (var i: u32 = 0u; i < handle_count; i = i + 1u) {
        let h = svf_handles[i];
        let d = p - h.center_sigma_omega.xy;
        let sigma = max(h.center_sigma_omega.z, 1e-4);
        let inv2s2 = 1.0 / (2.0 * sigma * sigma);
        let w = max(h.trans_weight_pad.z, 0.0) * exp(-dot(d, d) * inv2s2);
        let omega = h.center_sigma_omega.w;
        let rigid_v = vec2<f32>(-omega * d.y, omega * d.x) + h.trans_weight_pad.xy;
        vel = vel + w * rigid_v;
        sum_w = sum_w + w;
    }
    return vel / (sum_w + 1e-12);
}

fn se2_ode_flow_rk4(p0: vec2<f32>, handle_count: u32) -> vec2<f32> {
    if (handle_count == 0u) {
        return p0;
    }
    var p = p0;
    let h = 1.0 / 16.0;
    for (var step: u32 = 0u; step < RK4_STEPS; step = step + 1u) {
        let k1 = eval_svf_velocity(p, handle_count);
        let k2 = eval_svf_velocity(p + 0.5 * h * k1, handle_count);
        let k3 = eval_svf_velocity(p + 0.5 * h * k2, handle_count);
        let k4 = eval_svf_velocity(p + h * k3, handle_count);
        p = p + (h / 6.0) * (k1 + 2.0 * k2 + 2.0 * k3 + k4);
    }
    return p;
}

@compute @workgroup_size(64)
fn cs_warp_rk4(@builtin(global_invocation_id) gid: vec3<u32>) {
    let idx = gid.x;
    if (idx >= u.counts.y) {
        return;
    }
    var e = edges[idx];
    let hc = u.counts.x;
    let w0 = se2_ode_flow_rk4(e.p0_p1.xy, hc);
    let w1 = se2_ode_flow_rk4(e.p0_p1.zw, hc);
    let w2 = se2_ode_flow_rk4(e.p2_w_r0.xy, hc);
    let origin = u.viewport.zw;
    let scale = u.params.x;
    e.p0_p1 = vec4<f32>((w0 - origin) * scale, (w1 - origin) * scale);
    e.p2_w_r0 = vec4<f32>((w2 - origin) * scale, e.p2_w_r0.z, e.p2_w_r0.w);
    edges[idx] = e;
}

@compute @workgroup_size(8, 8)
fn cs_tile_bin_16x16(@builtin(global_invocation_id) gid: vec3<u32>) {
    let tiles_x = max(u32(u.params.w), 1u);
    let tiles_y = max(u32(ceil(u.viewport.y / CULL_TILE_SIZE)), 1u);
    if (gid.x >= tiles_x || gid.y >= tiles_y) {
        return;
    }
    let tile_min = vec2<f32>(f32(gid.x) * CULL_TILE_SIZE, f32(gid.y) * CULL_TILE_SIZE);
    let tile_max = tile_min + vec2<f32>(CULL_TILE_SIZE, CULL_TILE_SIZE);
    var active_mask: u32 = 0u;
    let edge_cap = min(u.counts.y, 16u);
    for (var ei: u32 = 0u; ei < edge_cap; ei = ei + 1u) {
        let bb = edges[ei].bbox;
        if (bb.z >= tile_min.x && bb.x <= tile_max.x && bb.w >= tile_min.y && bb.y <= tile_max.y) {
            active_mask = active_mask | (1u << ei);
        }
    }
    let face_cap = min(u.counts.z, 16u);
    for (var fi: u32 = 0u; fi < face_cap; fi = fi + 1u) {
        let bb = faces[fi].bbox;
        if (bb.z >= tile_min.x && bb.x <= tile_max.x && bb.w >= tile_min.y && bb.y <= tile_max.y) {
            active_mask = active_mask | (1u << (16u + fi));
        }
    }
    tile_bitmasks[gid.y * tiles_x + gid.x] = active_mask;
}
"##;

/// Stage 2B + Stage 3 WGSL Vertex/Fragment Shader (100% read-only storage buffers,
/// valid under strict default WebGPU / `wgpu` 30.0.1 limits):
/// - Rational quadratic Bézier SDF + canal-surface `|dr/ds| >= 1` clamp
/// - Zero-gap shared-edge `Face` fills + bilateral MVC Diffusion Curves
/// - Single-pass gradient strokes + orthogonal `clipFace` + 4-state `BlendMode`
pub const V9_DIFFUSION_FRAGMENT_WGSL: &str = r##"
// SPDX-License-Identifier: MIT OR Apache-2.0
// mo2d v9.0 RFC-002 Fragment Stage: Diffusion Curves, Gradient Strokes, clipFace & BlendMode

struct Uniforms {
    viewport: vec4<f32>,
    params: vec4<f32>,
    bg: vec4<f32>,
    counts: vec4<u32>,
};

struct CurveEdgeGpu {
    p0_p1: vec4<f32>,
    p2_w_r0: vec4<f32>,
    r1_r2_pad: vec4<f32>,
    left_start: vec4<f32>,
    right_start: vec4<f32>,
    left_end: vec4<f32>,
    right_end: vec4<f32>,
    bbox: vec4<f32>,
};

struct FaceHeaderGpu {
    poly_offset: u32,
    poly_len: u32,
    fill_kind: u32,
    _pad: u32,
    solid_color: vec4<f32>,
    bbox: vec4<f32>,
};

struct BoundarySampleGpu {
    pos_soft_pad: vec4<f32>,
    color: vec4<f32>,
};

struct SceneCmdGpu {
    payload_kind: u32,
    item_offset: u32,
    item_count: u32,
    blend_mode: u32,
    clip_face_idx: i32,
    opacity: f32,
    _pad0: u32,
    _pad1: u32,
};

@group(0) @binding(0) var<uniform> u: Uniforms;
@group(0) @binding(1) var<storage, read> edges: array<CurveEdgeGpu>;
@group(0) @binding(2) var<storage, read> faces: array<FaceHeaderGpu>;
@group(0) @binding(3) var<storage, read> boundary_samples: array<BoundarySampleGpu>;
@group(0) @binding(4) var<storage, read> cmds: array<SceneCmdGpu>;
@group(0) @binding(5) var<storage, read> cmd_items: array<u32>;

const CURVE_SUBDIV: u32 = 16u;
const AA_GRID: u32 = 4u;

fn eval_rational_bezier(p0: vec2<f32>, p1: vec2<f32>, p2: vec2<f32>, w: f32, t: f32) -> vec2<f32> {
    let om = 1.0 - t;
    let b0 = om * om;
    let b1 = 2.0 * om * t * w;
    let b2 = t * t;
    return (b0 * p0 + b1 * p1 + b2 * p2) / (b0 + b1 + b2);
}

fn eval_rational_scalar(v0: f32, v1: f32, v2: f32, w: f32, t: f32) -> f32 {
    let om = 1.0 - t;
    let b0 = om * om;
    let b1 = 2.0 * om * t * w;
    let b2 = t * t;
    return (b0 * v0 + b1 * v1 + b2 * v2) / (b0 + b1 + b2);
}

fn premul(c: vec4<f32>) -> vec4<f32> {
    let a = clamp(c.a, 0.0, 1.0);
    return vec4<f32>(clamp(c.rgb, vec3<f32>(0.0), vec3<f32>(1.0)) * a, a);
}

fn blend_premul(src: vec4<f32>, dst: vec4<f32>, alpha: f32, mode: u32) -> vec4<f32> {
    let a = clamp(alpha, 0.0, 1.0);
    if (a <= 0.0 || (src.r == 0.0 && src.g == 0.0 && src.b == 0.0 && src.a == 0.0)) {
        return dst;
    }
    let sa = src.a * a;
    let da = dst.a;
    if (mode == 0u) {
        let inv = 1.0 - sa;
        return clamp(vec4<f32>(src.rgb * a + dst.rgb * inv, sa + da * inv), vec4<f32>(0.0), vec4<f32>(1.0));
    } else if (mode == 1u) {
        let inv_sa = 1.0 - sa;
        let inv_da = 1.0 - da;
        return clamp(
            vec4<f32>((src.rgb * dst.rgb) * a + src.rgb * a * inv_da + dst.rgb * inv_sa, sa + da * inv_sa),
            vec4<f32>(0.0),
            vec4<f32>(1.0)
        );
    } else if (mode == 2u) {
        let oma = 1.0 - a;
        return clamp((src + dst - src * dst) * a + dst * oma, vec4<f32>(0.0), vec4<f32>(1.0));
    }
    return min(vec4<f32>(1.0), src * a + dst);
}

fn point_in_face(px: f32, py: f32, offset: u32, n: u32) -> bool {
    if (n < 3u) {
        return false;
    }
    var winding: i32 = 0;
    for (var i: u32 = 0u; i < n; i = i + 1u) {
        let a = boundary_samples[offset + i].pos_soft_pad.xy;
        let b = boundary_samples[offset + ((i + 1u) % n)].pos_soft_pad.xy;
        if (a.y <= py) {
            if (b.y > py) {
                let cross = (b.x - a.x) * (py - a.y) - (px - a.x) * (b.y - a.y);
                if (cross > 0.0) {
                    winding = winding + 1;
                }
            }
        } else if (b.y <= py) {
            let cross = (b.x - a.x) * (py - a.y) - (px - a.x) * (b.y - a.y);
            if (cross <= 0.0) {
                winding = winding - 1;
            }
        }
    }
    return winding != 0;
}

fn eval_face_cov_4x4(px_x: f32, px_y: f32, f: FaceHeaderGpu) -> f32 {
    if (px_x + 1.0 < f.bbox.x || px_x > f.bbox.z || px_y + 1.0 < f.bbox.y || px_y > f.bbox.w) {
        return 0.0;
    }
    var hits: u32 = 0u;
    for (var sy: u32 = 0u; sy < AA_GRID; sy = sy + 1u) {
        let py = px_y + (f32(sy) + 0.5) / 4.0;
        for (var sx: u32 = 0u; sx < AA_GRID; sx = sx + 1u) {
            let px = px_x + (f32(sx) + 0.5) / 4.0;
            if (point_in_face(px, py, f.poly_offset, f.poly_len)) {
                hits = hits + 1u;
            }
        }
    }
    return f32(hits) / 16.0;
}

fn eval_mvc_diffusion(p: vec2<f32>, f: FaceHeaderGpu) -> vec4<f32> {
    let n = f.poly_len;
    if (n == 0u) {
        return vec4<f32>(0.0);
    }
    var w_sum = 0.0;
    var acc = vec4<f32>(0.0);
    for (var i: u32 = 0u; i < n; i = i + 1u) {
        let prev = boundary_samples[f.poly_offset + ((i + n - 1u) % n)].pos_soft_pad.xy;
        let curr_s = boundary_samples[f.poly_offset + i];
        let curr = curr_s.pos_soft_pad.xy;
        let next = boundary_samples[f.poly_offset + ((i + 1u) % n)].pos_soft_pad.xy;
        let dp = prev - p;
        let dc = curr - p;
        let dn = next - p;
        let r_curr = length(dc);
        if (r_curr < 1e-5) {
            return curr_s.color;
        }
        let ang1 = atan2(dp.x * dc.y - dp.y * dc.x, dot(dp, dc));
        let ang2 = atan2(dc.x * dn.y - dc.y * dn.x, dot(dc, dn));
        let h1 = min(abs(ang1) * 0.5, 1.55);
        let h2 = min(abs(ang2) * 0.5, 1.55);
        let w = (tan(h1) + tan(h2)) / r_curr;
        acc = acc + w * curr_s.color;
        w_sum = w_sum + w;
    }
    if (w_sum <= 1e-12) {
        return boundary_samples[f.poly_offset].color;
    }
    return clamp(acc / w_sum, vec4<f32>(0.0), vec4<f32>(1.0));
}

fn eval_edge_stroke(p: vec2<f32>, e: CurveEdgeGpu) -> vec4<f32> {
    if (p.x < e.bbox.x || p.x > e.bbox.z || p.y < e.bbox.y || p.y > e.bbox.w) {
        return vec4<f32>(0.0);
    }
    let p0 = e.p0_p1.xy;
    let p1 = e.p0_p1.zw;
    let p2 = e.p2_w_r0.xy;
    let w = e.p2_w_r0.z;
    let r0 = e.p2_w_r0.w;
    let r1 = e.r1_r2_pad.x;
    let r2 = e.r1_r2_pad.y;
    let r_unit = u.params.y;

    var best_d = 1e9;
    var best_u = 0.0;
    var best_v = 0.0;
    var prev_p = p0;
    var prev_r = clamp(r_unit * exp(r0), 0.5, 256.0);
    for (var i: u32 = 1u; i <= CURVE_SUBDIV; i = i + 1u) {
        let t = f32(i) / 16.0;
        let cur_p = eval_rational_bezier(p0, p1, p2, w, t);
        let cur_r = clamp(r_unit * exp(eval_rational_scalar(r0, r1, r2, w, t)), 0.5, 256.0);
        let ba = cur_p - prev_p;
        let pa = p - prev_p;
        let len_sq = dot(ba, ba);
        let seg_len = sqrt(len_sq);
        var h = 0.0;
        if (len_sq > 1e-10) {
            h = clamp(dot(pa, ba) / len_sq, 0.0, 1.0);
        }
        let q = prev_p + ba * h;
        let d_vec = p - q;
        let c_dist = length(d_vec);
        let r_int = mix(prev_r, cur_r, h);
        var d_seg = c_dist - r_int;
        if (seg_len > 1e-5 && abs(cur_r - prev_r) >= seg_len) {
            d_seg = min(length(pa) - prev_r, length(p - cur_p) - cur_r);
        }
        if (d_seg < best_d) {
            best_d = d_seg;
            best_u = (f32(i - 1u) + h) / 16.0;
            let sgn = select(-1.0, 1.0, (ba.x * d_vec.y - ba.y * d_vec.x) >= 0.0);
            best_v = (sgn * c_dist) / max(r_int, 1e-5);
        }
        prev_p = cur_p;
        prev_r = cur_r;
    }
    let cov = clamp(0.5 - best_d, 0.0, 1.0);
    if (cov <= 0.0) {
        return vec4<f32>(0.0);
    }
    let c_left = mix(e.left_start, e.left_end, best_u);
    let c_right = mix(e.right_start, e.right_end, best_u);
    let soft = max(mix(e.r1_r2_pad.z, e.r1_r2_pad.w, best_u), 0.5);
    let t_side = clamp((best_v * 0.5 / max(soft / 4.0, 0.25)) + 0.5, 0.0, 1.0);
    let col = mix(c_right, c_left, t_side);
    return premul(col) * cov;
}

struct VsOut {
    @builtin(position) pos: vec4<f32>,
};

@vertex
fn vs_fullscreen(@builtin(vertex_index) vid: u32) -> VsOut {
    var positions = array<vec2<f32>, 3>(
        vec2<f32>(-1.0, -1.0),
        vec2<f32>(3.0, -1.0),
        vec2<f32>(-1.0, 3.0)
    );
    var out: VsOut;
    out.pos = vec4<f32>(positions[vid], 0.0, 1.0);
    return out;
}

@fragment
fn fs_diffusion_composite(@builtin(position) frag_coord: vec4<f32>) -> @location(0) vec4<f32> {
    let px_x = floor(frag_coord.x);
    let px_y = floor(frag_coord.y);
    let center = vec2<f32>(px_x + 0.5, px_y + 0.5);
    var dst = u.bg;

    for (var ci: u32 = 0u; ci < u.counts.w; ci = ci + 1u) {
        let cmd = cmds[ci];
        var clip_cov = 1.0;
        if (cmd.clip_face_idx >= 0) {
            clip_cov = eval_face_cov_4x4(px_x, px_y, faces[u32(cmd.clip_face_idx)]);
        }
        let eff_alpha = cmd.opacity * clip_cov;
        if (eff_alpha <= 0.0) {
            continue;
        }
        var src = vec4<f32>(0.0);
        if (cmd.payload_kind == 2u) {
            var acc = vec4<f32>(0.0);
            for (var sy: u32 = 0u; sy < AA_GRID; sy = sy + 1u) {
                let py = px_y + (f32(sy) + 0.5) / 4.0;
                for (var sx: u32 = 0u; sx < AA_GRID; sx = sx + 1u) {
                    let px = px_x + (f32(sx) + 0.5) / 4.0;
                    var winner: i32 = -1;
                    for (var k: u32 = 0u; k < cmd.item_count; k = k + 1u) {
                        let fi = cmd_items[cmd.item_offset + k];
                        let f = faces[fi];
                        if (px >= f.bbox.x && px <= f.bbox.z && py >= f.bbox.y && py <= f.bbox.w) {
                            if (point_in_face(px, py, f.poly_offset, f.poly_len)) {
                                winner = i32(fi);
                            }
                        }
                    }
                    if (winner >= 0) {
                        let wf = faces[u32(winner)];
                        if (wf.fill_kind == 0u) {
                            acc = acc + premul(wf.solid_color);
                        } else {
                            acc = acc + premul(eval_mvc_diffusion(center, wf));
                        }
                    }
                }
            }
            src = acc / 16.0;
        } else if (cmd.payload_kind == 1u) {
            for (var k: u32 = 0u; k < cmd.item_count; k = k + 1u) {
                let ei = cmd_items[cmd.item_offset + k];
                let scol = eval_edge_stroke(center, edges[ei]);
                src = blend_premul(scol, src, 1.0, 0u);
            }
        }
        dst = blend_premul(src, dst, eff_alpha, cmd.blend_mode);
    }
    return dst;
}
"##;

/// Packed GPU frame buffers ready for upload to `wgpu` 30.0.1.
pub struct PackedGpuFrameV9 {
    pub uniforms: GpuUniformsV9,
    pub handles: Vec<GpuSvfHandle>,
    pub edges: Vec<GpuCurveEdge>,
    pub faces: Vec<GpuFaceHeader>,
    pub boundary_samples: Vec<GpuBoundarySample>,
    pub cmds: Vec<GpuSceneCmd>,
    pub cmd_items: Vec<u32>,
}

fn flatten_scene_cmds(
    node: &SceneNode,
    parent_clip_idx: i32,
    edge_index: &std::collections::BTreeMap<EdgeId, usize>,
    face_index: &std::collections::BTreeMap<FaceId, usize>,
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

/// Pack a validated v9.0 `WorldState` into 16-byte-aligned GPU storage buffers.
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

    let edges: Vec<GpuCurveEdge> = eval
        .edges
        .iter()
        .map(|e| GpuCurveEdge {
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
        })
        .collect();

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
        let (fill_kind, solid_color) = match f.fill {
            FillStyle::Solid(c) => (0u32, c.map(|v| v as f32)),
            FillStyle::DiffusionHarmonic => (1u32, [0.0; 4]),
            FillStyle::MatterTexture(_) => (2u32, [0.0; 4]),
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
        });
    }

    let mut cmds = Vec::new();
    let mut cmd_items = Vec::new();
    flatten_scene_cmds(&world.scene, -1, &eval.edge_index, &eval.face_index, &mut cmds, &mut cmd_items);

    let bg_a = opts.background[3].clamp(0.0, 1.0) as f32;
    let tiles_x = opts.width.div_ceil(CULL_TILE_SIZE).max(1) as f32;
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
            tiles_x,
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
    };

    let _ = (CURVE_SUBDIV, DAMAGE_TILE_W, DAMAGE_TILE_H);

    Ok(PackedGpuFrameV9 {
        uniforms,
        handles,
        edges,
        faces,
        boundary_samples,
        cmds,
        cmd_items,
    })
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

/// Headless `wgpu` 30.0.1 v9.0 Diffusion Curve & RK4 SVF GPU Renderer.
pub struct WgpuV9Renderer {
    device: wgpu::Device,
    queue: wgpu::Queue,
    compute_tile_pipeline: wgpu::ComputePipeline,
    compute_bind_group_layout: wgpu::BindGroupLayout,
    render_pipeline: wgpu::RenderPipeline,
    render_bind_group_layout: wgpu::BindGroupLayout,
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
        .map_err(|e| format!("no compatible v9.0 GPU adapter: {e}"))?;
        let device_name = adapter.get_info().name;
        let (device, queue) = block_on(adapter.request_device(&wgpu::DeviceDescriptor {
            label: Some("mo2d-v9-gpu"),
            required_features: wgpu::Features::empty(),
            required_limits: wgpu::Limits::default(),
            memory_hints: wgpu::MemoryHints::default(),
            trace: wgpu::Trace::Off,
            ..Default::default()
        }))
        .map_err(|e| format!("v9.0 device request failed: {e}"))?;

        let compute_shader = device.create_shader_module(wgpu::ShaderModuleDescriptor {
            label: Some("mo2d v9.0 warp+tile compute shader"),
            source: wgpu::ShaderSource::Wgsl(V9_WARP_TILE_COMPUTE_WGSL.into()),
        });

        let compute_bind_group_layout = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: Some("mo2d v9.0 compute bind layout"),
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
            label: Some("mo2d v9.0 compute layout"),
            bind_group_layouts: &[Some(&compute_bind_group_layout)],
            immediate_size: 0,
        });

        let compute_tile_pipeline = device.create_compute_pipeline(&wgpu::ComputePipelineDescriptor {
            label: Some("mo2d v9.0 tile bin pipeline"),
            layout: Some(&compute_layout),
            module: &compute_shader,
            entry_point: Some("cs_tile_bin_16x16"),
            compilation_options: wgpu::PipelineCompilationOptions::default(),
            cache: None,
        });

        let frag_shader = device.create_shader_module(wgpu::ShaderModuleDescriptor {
            label: Some("mo2d v9.0 diffusion fragment shader"),
            source: wgpu::ShaderSource::Wgsl(V9_DIFFUSION_FRAGMENT_WGSL.into()),
        });

        let render_bind_group_layout = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: Some("mo2d v9.0 render bind layout"),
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
                wgpu::BindGroupLayoutEntry {
                    binding: 1,
                    visibility: wgpu::ShaderStages::FRAGMENT,
                    ty: wgpu::BindingType::Buffer {
                        ty: wgpu::BufferBindingType::Storage { read_only: true },
                        has_dynamic_offset: false,
                        min_binding_size: None,
                    },
                    count: None,
                },
                wgpu::BindGroupLayoutEntry {
                    binding: 2,
                    visibility: wgpu::ShaderStages::FRAGMENT,
                    ty: wgpu::BindingType::Buffer {
                        ty: wgpu::BufferBindingType::Storage { read_only: true },
                        has_dynamic_offset: false,
                        min_binding_size: None,
                    },
                    count: None,
                },
                wgpu::BindGroupLayoutEntry {
                    binding: 3,
                    visibility: wgpu::ShaderStages::FRAGMENT,
                    ty: wgpu::BindingType::Buffer {
                        ty: wgpu::BufferBindingType::Storage { read_only: true },
                        has_dynamic_offset: false,
                        min_binding_size: None,
                    },
                    count: None,
                },
                wgpu::BindGroupLayoutEntry {
                    binding: 4,
                    visibility: wgpu::ShaderStages::FRAGMENT,
                    ty: wgpu::BindingType::Buffer {
                        ty: wgpu::BufferBindingType::Storage { read_only: true },
                        has_dynamic_offset: false,
                        min_binding_size: None,
                    },
                    count: None,
                },
                wgpu::BindGroupLayoutEntry {
                    binding: 5,
                    visibility: wgpu::ShaderStages::FRAGMENT,
                    ty: wgpu::BindingType::Buffer {
                        ty: wgpu::BufferBindingType::Storage { read_only: true },
                        has_dynamic_offset: false,
                        min_binding_size: None,
                    },
                    count: None,
                },
            ],
        });

        let render_layout = device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor {
            label: Some("mo2d v9.0 render layout"),
            bind_group_layouts: &[Some(&render_bind_group_layout)],
            immediate_size: 0,
        });

        let render_pipeline = device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
            label: Some("mo2d v9.0 diffusion pipeline"),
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

        Ok(Self {
            device,
            queue,
            compute_tile_pipeline,
            compute_bind_group_layout,
            render_pipeline,
            render_bind_group_layout,
            device_name,
        })
    }

    /// Render one v9.0 `WorldState` offscreen on the GPU (compute 16×16 tile binning +
    /// diffusion/composite fragment pass, optional 64×32 damage scissor rects) and read back RGBA8.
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
        let make_storage = |label: &str, data: &[u8]| -> wgpu::Buffer {
            let buf = self.device.create_buffer(&wgpu::BufferDescriptor {
                label: Some(label),
                size: data.len().max(16) as u64,
                usage: wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::COPY_DST,
                mapped_at_creation: false,
            });
            self.queue.write_buffer(&buf, 0, data);
            buf
        };

        let uniform_buf = self.device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("v9 uniforms"),
            size: std::mem::size_of::<GpuUniformsV9>() as u64,
            usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        self.queue.write_buffer(&uniform_buf, 0, bytes_of(&frame.uniforms));

        let handle_buf = make_storage("v9 handles", &slice_as_bytes(&frame.handles));
        let edge_buf = make_storage("v9 edges", &slice_as_bytes(&frame.edges));
        let face_buf = make_storage("v9 faces", &slice_as_bytes(&frame.faces));
        let boundary_buf = make_storage("v9 boundaries", &slice_as_bytes(&frame.boundary_samples));
        let cmd_buf = make_storage("v9 cmds", &slice_as_bytes(&frame.cmds));
        let item_buf = make_storage("v9 items", &slice_as_bytes(&frame.cmd_items));

        let tiles_x = opts.width.div_ceil(CULL_TILE_SIZE).max(1);
        let tiles_y = opts.height.div_ceil(CULL_TILE_SIZE).max(1);
        let tile_buf = self.device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("v9 tile bitmasks"),
            size: ((tiles_x * tiles_y) as u64 * 4).max(16),
            usage: wgpu::BufferUsages::STORAGE,
            mapped_at_creation: false,
        });

        let compute_bg = self.device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("mo2d v9.0 compute bind group"),
            layout: &self.compute_bind_group_layout,
            entries: &[
                wgpu::BindGroupEntry { binding: 0, resource: uniform_buf.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 1, resource: handle_buf.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 2, resource: edge_buf.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 3, resource: face_buf.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 4, resource: tile_buf.as_entire_binding() },
            ],
        });

        let render_bg = self.device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("mo2d v9.0 render bind group"),
            layout: &self.render_bind_group_layout,
            entries: &[
                wgpu::BindGroupEntry { binding: 0, resource: uniform_buf.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 1, resource: edge_buf.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 2, resource: face_buf.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 3, resource: boundary_buf.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 4, resource: cmd_buf.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 5, resource: item_buf.as_entire_binding() },
            ],
        });

        let texture = self.device.create_texture(&wgpu::TextureDescriptor {
            label: Some("mo2d v9 frame"),
            size: wgpu::Extent3d {
                width: opts.width,
                height: opts.height,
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

        let bytes_per_row = ((opts.width * 4) as usize).div_ceil(256) * 256;
        let readback = self.device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("mo2d v9 readback"),
            size: (bytes_per_row * opts.height as usize) as u64,
            usage: wgpu::BufferUsages::MAP_READ | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });

        let mut encoder = self.device.create_command_encoder(&wgpu::CommandEncoderDescriptor {
            label: Some("mo2d v9 frame encoder"),
        });
        {
            let mut cpass = encoder.begin_compute_pass(&wgpu::ComputePassDescriptor {
                label: Some("mo2d v9 16x16 tile bin pass"),
                timestamp_writes: None,
            });
            cpass.set_pipeline(&self.compute_tile_pipeline);
            cpass.set_bind_group(0, &compute_bg, &[]);
            cpass.dispatch_workgroups(tiles_x.div_ceil(8), tiles_y.div_ceil(8), 1);
        }
        {
            let mut pass = encoder.begin_render_pass(&wgpu::RenderPassDescriptor {
                label: Some("mo2d v9 diffusion pass"),
                multiview_mask: None,
                color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                    view: &view,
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
            pass.set_bind_group(0, &render_bg, &[]);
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
                buffer: &readback,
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
            .map_err(|e| format!("v9 map channel closed: {e}"))?
            .map_err(|e| format!("v9 map failed: {e}"))?;

        let mut px = vec![0u8; (opts.width * opts.height * 4) as usize];
        {
            let data = slice
                .get_mapped_range()
                .map_err(|e| format!("v9 mapped range failed: {e}"))?;
            let row_bytes = (opts.width * 4) as usize;
            for y in 0..opts.height as usize {
                let src = y * bytes_per_row;
                let dst = y * row_bytes;
                px[dst..dst + row_bytes].copy_from_slice(&data[src..src + row_bytes]);
            }
        }
        readback.unmap();

        Ok(ImageV9 {
            width: opts.width,
            height: opts.height,
            px,
        })
    }
}
