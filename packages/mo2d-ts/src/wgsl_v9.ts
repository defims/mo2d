// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * mo2d v9.0 RFC-002 WGSL Compute+Fragment Shaders, 16-Byte-Aligned GPU Buffer Packing,
 * and f32 WGSL-Math Parity Simulator.
 *
 * 1:1 mirror of `engine/src/v9/gpu_v9.rs`:
 * - `V9_WARP_TILE_COMPUTE_WGSL`: `cs_warp_rk4` + `cs_tile_bin_16x16`
 * - `V9_DIFFUSION_FRAGMENT_WGSL`: `vs_fullscreen` + `fs_diffusion_composite` (strictly read-only storage)
 * - `packWorldForGpuV9`: packs `WorldStateV9` into exact 16-byte-aligned `ArrayBuffer`s
 * - `renderWorldGpuSimF32`: runs the exact f32 WGSL arithmetic (`Math.fround`) over packed GPU buffers
 *   for deterministic CI parity verification without requiring hardware WebGPU.
 */

import { type EdgeId, type FaceId } from './curve_complex.ts';
import {
  AA_GRID,
  CULL_TILE_SIZE,
  CURVE_SUBDIV,
  createImageV9,
  evaluateComplex,
  evaluateWarpDag,
  linearToU8,
  setPixelV9,
  type ImageV9,
  type RenderOptsV9,
} from './render_v9.ts';
import { type BlendMode, type SceneNode } from './scene_tree.ts';
import { validateWorldWellFormed, type WorldStateV9 } from './world_machine.ts';

/** Exact 16-byte-aligned WGSL / `#[repr(C)]` struct byte sizes shared with `engine/src/v9/gpu_v9.rs`. */
export const GPU_STRUCT_BYTE_SIZES = Object.freeze({
  uniforms: 64,
  svfHandle: 32,
  curveEdge: 128,
  faceHeader: 48,
  boundarySample: 32,
  sceneCmd: 32,
});

/** Deprecated v8.0 tokens forbidden in v9.0 WGSL shaders (checked by M2 gate). */
export const DEPRECATED_V8_WGSL_TOKENS = Object.freeze([
  'se2_log',
  'se2_exp_apply',
  'TensorBuffer',
  'ZOrderDelta',
  'IS_SUPERPOSITION',
  'StrokeOp::Cut',
  'parent_loop',
]);

/** Stage 1 + Stage 2A WGSL Compute Shader (exact mirror of `engine/src/v9/gpu_v9.rs`). */
export const V9_WARP_TILE_COMPUTE_WGSL = `// SPDX-License-Identifier: MIT OR Apache-2.0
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
`;

/** Stage 2B + Stage 3 WGSL Fragment Shader (strictly read-only storage, default WebGPU limits). */
export const V9_DIFFUSION_FRAGMENT_WGSL = `// SPDX-License-Identifier: MIT OR Apache-2.0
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
`;

export interface PackedGpuFrameV9 {
  readonly uniforms: ArrayBuffer;
  readonly handles: Float32Array;
  readonly edges: Float32Array;
  readonly faces: ArrayBuffer;
  readonly boundarySamples: Float32Array;
  readonly cmds: ArrayBuffer;
  readonly cmdItems: Uint32Array;
  readonly handleCount: number;
  readonly edgeCount: number;
  readonly faceCount: number;
  readonly cmdCount: number;
}

interface RawSceneCmd {
  payloadKind: number;
  itemOffset: number;
  itemCount: number;
  blendMode: number;
  clipFaceIdx: number;
  opacity: number;
}

function blendModeToU32(b: BlendMode): number {
  switch (b) {
    case 'normal':
      return 0;
    case 'multiply':
      return 1;
    case 'screen':
      return 2;
    case 'add':
      return 3;
  }
}

function flattenSceneCmds(
  node: SceneNode,
  parentClipIdx: number,
  edgeIndex: ReadonlyMap<EdgeId, number>,
  faceIndex: ReadonlyMap<FaceId, number>,
  cmds: RawSceneCmd[],
  cmdItems: number[],
): void {
  if (!node.visible || node.opacity === 0) return;
  const clipIdx =
    node.clipFace !== null ? (faceIndex.get(node.clipFace) ?? -1) : parentClipIdx;
  const blendMode = blendModeToU32(node.blend);

  if (node.payload.kind === 'edges' && node.payload.edgeIds.length > 0) {
    const offset = cmdItems.length;
    for (const eid of node.payload.edgeIds) {
      const ei = edgeIndex.get(eid);
      if (ei !== undefined) cmdItems.push(ei);
    }
    const count = cmdItems.length - offset;
    if (count > 0) {
      cmds.push({
        payloadKind: 1,
        itemOffset: offset,
        itemCount: count,
        blendMode,
        clipFaceIdx: clipIdx,
        opacity: node.opacity / 1000.0,
      });
    }
  } else if (node.payload.kind === 'faces' && node.payload.faceIds.length > 0) {
    const offset = cmdItems.length;
    for (const fid of node.payload.faceIds) {
      const fi = faceIndex.get(fid);
      if (fi !== undefined) cmdItems.push(fi);
    }
    const count = cmdItems.length - offset;
    if (count > 0) {
      cmds.push({
        payloadKind: 2,
        itemOffset: offset,
        itemCount: count,
        blendMode,
        clipFaceIdx: clipIdx,
        opacity: node.opacity / 1000.0,
      });
    }
  }

  for (const child of node.children) {
    flattenSceneCmds(child, clipIdx, edgeIndex, faceIndex, cmds, cmdItems);
  }
}

/** Pack a validated v9.0 `WorldStateV9` into exact 16-byte-aligned WebGPU storage buffers. */
export function packWorldForGpuV9(world: WorldStateV9, opts: RenderOptsV9): PackedGpuFrameV9 {
  validateWorldWellFormed(world);
  const { field } = evaluateWarpDag(world, opts);
  const evalC = evaluateComplex(world, opts);

  const handleCount = field.handles.length;
  const handles = new Float32Array(Math.max(1, handleCount) * 8);
  for (let i = 0; i < handleCount; i++) {
    const h = field.handles[i];
    const base = i * 8;
    handles[base + 0] = h.center[0];
    handles[base + 1] = h.center[1];
    handles[base + 2] = h.sigma;
    handles[base + 3] = h.omega;
    handles[base + 4] = h.trans[0];
    handles[base + 5] = h.trans[1];
    handles[base + 6] = h.weightScale;
    handles[base + 7] = 0;
  }

  const edgeCount = evalC.edges.length;
  const edges = new Float32Array(Math.max(1, edgeCount) * 32);
  for (let i = 0; i < edgeCount; i++) {
    const e = evalC.edges[i];
    const b = i * 32;
    edges[b + 0] = e.p0[0];
    edges[b + 1] = e.p0[1];
    edges[b + 2] = e.p1[0];
    edges[b + 3] = e.p1[1];
    edges[b + 4] = e.p2[0];
    edges[b + 5] = e.p2[1];
    edges[b + 6] = e.w;
    edges[b + 7] = e.rho0;
    edges[b + 8] = e.rho1;
    edges[b + 9] = e.rho2;
    edges[b + 10] = e.colorStart.softness;
    edges[b + 11] = e.colorEnd.softness;
    edges[b + 12] = e.colorStart.left[0];
    edges[b + 13] = e.colorStart.left[1];
    edges[b + 14] = e.colorStart.left[2];
    edges[b + 15] = e.colorStart.left[3];
    edges[b + 16] = e.colorStart.right[0];
    edges[b + 17] = e.colorStart.right[1];
    edges[b + 18] = e.colorStart.right[2];
    edges[b + 19] = e.colorStart.right[3];
    edges[b + 20] = e.colorEnd.left[0];
    edges[b + 21] = e.colorEnd.left[1];
    edges[b + 22] = e.colorEnd.left[2];
    edges[b + 23] = e.colorEnd.left[3];
    edges[b + 24] = e.colorEnd.right[0];
    edges[b + 25] = e.colorEnd.right[1];
    edges[b + 26] = e.colorEnd.right[2];
    edges[b + 27] = e.colorEnd.right[3];
    edges[b + 28] = e.bbox.minX;
    edges[b + 29] = e.bbox.minY;
    edges[b + 30] = e.bbox.maxX;
    edges[b + 31] = e.bbox.maxY;
  }

  const totalSamples = evalC.faces.reduce((acc, f) => acc + f.boundaryPts.length, 0);
  const boundarySamples = new Float32Array(Math.max(1, totalSamples) * 8);
  const faceCount = evalC.faces.length;
  const faces = new ArrayBuffer(Math.max(1, faceCount) * GPU_STRUCT_BYTE_SIZES.faceHeader);
  const facesView = new DataView(faces);

  let sampleCursor = 0;
  for (let fi = 0; fi < faceCount; fi++) {
    const f = evalC.faces[fi];
    const polyOffset = sampleCursor;
    for (let si = 0; si < f.boundaryPts.length; si++) {
      const sb = sampleCursor * 8;
      boundarySamples[sb + 0] = f.boundaryPts[si][0];
      boundarySamples[sb + 1] = f.boundaryPts[si][1];
      boundarySamples[sb + 2] = f.boundarySoftness[si];
      boundarySamples[sb + 3] = 0;
      boundarySamples[sb + 4] = f.boundaryColors[si][0];
      boundarySamples[sb + 5] = f.boundaryColors[si][1];
      boundarySamples[sb + 6] = f.boundaryColors[si][2];
      boundarySamples[sb + 7] = f.boundaryColors[si][3];
      sampleCursor += 1;
    }

    const fillKind = f.fill.kind === 'solid' ? 0 : f.fill.kind === 'diffusionHarmonic' ? 1 : 2;
    const solid = f.fill.kind === 'solid' ? f.fill.color : [0, 0, 0, 0];
    const byteOff = fi * GPU_STRUCT_BYTE_SIZES.faceHeader;
    facesView.setUint32(byteOff + 0, polyOffset, true);
    facesView.setUint32(byteOff + 4, f.boundaryPts.length, true);
    facesView.setUint32(byteOff + 8, fillKind, true);
    facesView.setUint32(byteOff + 12, 0, true);
    facesView.setFloat32(byteOff + 16, solid[0], true);
    facesView.setFloat32(byteOff + 20, solid[1], true);
    facesView.setFloat32(byteOff + 24, solid[2], true);
    facesView.setFloat32(byteOff + 28, solid[3], true);
    facesView.setFloat32(byteOff + 32, f.screenBBox.minX, true);
    facesView.setFloat32(byteOff + 36, f.screenBBox.minY, true);
    facesView.setFloat32(byteOff + 40, f.screenBBox.maxX, true);
    facesView.setFloat32(byteOff + 44, f.screenBBox.maxY, true);
  }

  const rawCmds: RawSceneCmd[] = [];
  const rawItems: number[] = [];
  flattenSceneCmds(world.scene, -1, evalC.edgeIndex, evalC.faceIndex, rawCmds, rawItems);

  const cmdCount = rawCmds.length;
  const cmds = new ArrayBuffer(Math.max(1, cmdCount) * GPU_STRUCT_BYTE_SIZES.sceneCmd);
  const cmdsView = new DataView(cmds);
  for (let ci = 0; ci < cmdCount; ci++) {
    const c = rawCmds[ci];
    const byteOff = ci * GPU_STRUCT_BYTE_SIZES.sceneCmd;
    cmdsView.setUint32(byteOff + 0, c.payloadKind, true);
    cmdsView.setUint32(byteOff + 4, c.itemOffset, true);
    cmdsView.setUint32(byteOff + 8, c.itemCount, true);
    cmdsView.setUint32(byteOff + 12, c.blendMode, true);
    cmdsView.setInt32(byteOff + 16, c.clipFaceIdx, true);
    cmdsView.setFloat32(byteOff + 20, c.opacity, true);
    cmdsView.setUint32(byteOff + 24, 0, true);
    cmdsView.setUint32(byteOff + 28, 0, true);
  }

  const cmdItems = new Uint32Array(Math.max(1, rawItems.length));
  for (let i = 0; i < rawItems.length; i++) cmdItems[i] = rawItems[i];

  const uniforms = new ArrayBuffer(GPU_STRUCT_BYTE_SIZES.uniforms);
  const uView = new DataView(uniforms);
  const bgA = Math.max(0, Math.min(1, opts.background[3]));
  const tilesX = Math.max(1, Math.ceil(opts.width / CULL_TILE_SIZE));
  uView.setFloat32(0, opts.width, true);
  uView.setFloat32(4, opts.height, true);
  uView.setFloat32(8, opts.originX, true);
  uView.setFloat32(12, opts.originY, true);
  uView.setFloat32(16, opts.pxPerUnit, true);
  uView.setFloat32(20, opts.rUnitPx, true);
  uView.setFloat32(24, opts.svfBackgroundWeight, true);
  uView.setFloat32(28, tilesX, true);
  uView.setFloat32(32, opts.background[0] * bgA, true);
  uView.setFloat32(36, opts.background[1] * bgA, true);
  uView.setFloat32(40, opts.background[2] * bgA, true);
  uView.setFloat32(44, bgA, true);
  uView.setUint32(48, handleCount, true);
  uView.setUint32(52, edgeCount, true);
  uView.setUint32(56, faceCount, true);
  uView.setUint32(60, cmdCount, true);

  return {
    uniforms,
    handles,
    edges,
    faces,
    boundarySamples,
    cmds,
    cmdItems,
    handleCount,
    edgeCount,
    faceCount,
    cmdCount,
  };
}

// ---------------------------------------------------------------------------
// Deterministic f32 WGSL-Math Parity Simulator over Packed GPU Buffers
// ---------------------------------------------------------------------------

const f32 = Math.fround;
const clampF32 = (v: number, lo: number, hi: number): number =>
  f32(v < lo ? lo : v > hi ? hi : v);

function premulF32(c0: number, c1: number, c2: number, c3: number): [number, number, number, number] {
  const a = clampF32(c3, 0, 1);
  return [
    f32(clampF32(c0, 0, 1) * a),
    f32(clampF32(c1, 0, 1) * a),
    f32(clampF32(c2, 0, 1) * a),
    a,
  ];
}

function blendPremulF32(
  src: readonly [number, number, number, number],
  dst: readonly [number, number, number, number],
  alpha: number,
  mode: number,
): [number, number, number, number] {
  const a = clampF32(alpha, 0, 1);
  if (a <= 0 || (src[0] === 0 && src[1] === 0 && src[2] === 0 && src[3] === 0)) {
    return [dst[0], dst[1], dst[2], dst[3]];
  }
  const sa = f32(src[3] * a);
  const da = dst[3];
  if (mode === 0) {
    const inv = f32(1 - sa);
    return [
      clampF32(f32(src[0] * a + dst[0] * inv), 0, 1),
      clampF32(f32(src[1] * a + dst[1] * inv), 0, 1),
      clampF32(f32(src[2] * a + dst[2] * inv), 0, 1),
      clampF32(f32(sa + da * inv), 0, 1),
    ];
  }
  if (mode === 1) {
    const invSa = f32(1 - sa);
    const invDa = f32(1 - da);
    return [
      clampF32(f32(f32(src[0] * dst[0]) * a + src[0] * a * invDa + dst[0] * invSa), 0, 1),
      clampF32(f32(f32(src[1] * dst[1]) * a + src[1] * a * invDa + dst[1] * invSa), 0, 1),
      clampF32(f32(f32(src[2] * dst[2]) * a + src[2] * a * invDa + dst[2] * invSa), 0, 1),
      clampF32(f32(sa + da * invSa), 0, 1),
    ];
  }
  if (mode === 2) {
    const oma = f32(1 - a);
    return [
      clampF32(f32(f32(src[0] + dst[0] - src[0] * dst[0]) * a + dst[0] * oma), 0, 1),
      clampF32(f32(f32(src[1] + dst[1] - src[1] * dst[1]) * a + dst[1] * oma), 0, 1),
      clampF32(f32(f32(src[2] + dst[2] - src[2] * dst[2]) * a + dst[2] * oma), 0, 1),
      clampF32(f32(f32(src[3] + da - src[3] * da) * a + da * oma), 0, 1),
    ];
  }
  return [
    clampF32(f32(src[0] * a + dst[0]), 0, 1),
    clampF32(f32(src[1] * a + dst[1]), 0, 1),
    clampF32(f32(src[2] * a + dst[2]), 0, 1),
    clampF32(f32(sa + da), 0, 1),
  ];
}

/**
 * Execute the exact `f32` WGSL fragment shader (`fs_diffusion_composite`) over the
 * binary packed `PackedGpuFrameV9` buffers (`Float32Array` / `DataView`), matching GPU precision.
 */
export function renderWorldGpuSimF32(world: WorldStateV9, opts: RenderOptsV9): ImageV9 {
  const frame = packWorldForGpuV9(world, opts);
  const uView = new DataView(frame.uniforms);
  const rUnit = uView.getFloat32(20, true);
  const bg: [number, number, number, number] = [
    uView.getFloat32(32, true),
    uView.getFloat32(36, true),
    uView.getFloat32(40, true),
    uView.getFloat32(44, true),
  ];

  const facesView = new DataView(frame.faces);
  const cmdsView = new DataView(frame.cmds);
  const bs = frame.boundarySamples;
  const edges = frame.edges;

  const pointInFaceF32 = (px: number, py: number, offset: number, n: number): boolean => {
    if (n < 3) return false;
    let winding = 0;
    for (let i = 0; i < n; i++) {
      const ia = (offset + i) * 8;
      const ib = (offset + ((i + 1) % n)) * 8;
      const ax = bs[ia];
      const ay = bs[ia + 1];
      const bx = bs[ib];
      const by = bs[ib + 1];
      if (ay <= py) {
        if (by > py) {
          const cross = f32(f32(bx - ax) * f32(py - ay) - f32(px - ax) * f32(by - ay));
          if (cross > 0) winding += 1;
        }
      } else if (by <= py) {
        const cross = f32(f32(bx - ax) * f32(py - ay) - f32(px - ax) * f32(by - ay));
        if (cross <= 0) winding -= 1;
      }
    }
    return winding !== 0;
  };

  const readFace = (fi: number) => {
    const off = fi * GPU_STRUCT_BYTE_SIZES.faceHeader;
    return {
      polyOffset: facesView.getUint32(off + 0, true),
      polyLen: facesView.getUint32(off + 4, true),
      fillKind: facesView.getUint32(off + 8, true),
      solid: [
        facesView.getFloat32(off + 16, true),
        facesView.getFloat32(off + 20, true),
        facesView.getFloat32(off + 24, true),
        facesView.getFloat32(off + 28, true),
      ] as const,
      bbox: [
        facesView.getFloat32(off + 32, true),
        facesView.getFloat32(off + 36, true),
        facesView.getFloat32(off + 40, true),
        facesView.getFloat32(off + 44, true),
      ] as const,
    };
  };

  const evalMvcF32 = (px: number, py: number, polyOffset: number, n: number): [number, number, number, number] => {
    if (n === 0) return [0, 0, 0, 0];
    let wSum = 0;
    let a0 = 0;
    let a1 = 0;
    let a2 = 0;
    let a3 = 0;
    for (let i = 0; i < n; i++) {
      const iPrev = (polyOffset + ((i + n - 1) % n)) * 8;
      const iCurr = (polyOffset + i) * 8;
      const iNext = (polyOffset + ((i + 1) % n)) * 8;
      const dpx = f32(bs[iPrev] - px);
      const dpy = f32(bs[iPrev + 1] - py);
      const dcx = f32(bs[iCurr] - px);
      const dcy = f32(bs[iCurr + 1] - py);
      const dnx = f32(bs[iNext] - px);
      const dny = f32(bs[iNext + 1] - py);
      const rCurr = f32(Math.sqrt(f32(dcx * dcx + dcy * dcy)));
      if (rCurr < 1e-5) {
        return [bs[iCurr + 4], bs[iCurr + 5], bs[iCurr + 6], bs[iCurr + 7]];
      }
      const ang1 = f32(Math.atan2(f32(dpx * dcy - dpy * dcx), f32(dpx * dcx + dpy * dcy)));
      const ang2 = f32(Math.atan2(f32(dcx * dny - dcy * dnx), f32(dcx * dnx + dcy * dny)));
      const h1 = f32(Math.min(Math.abs(ang1) * 0.5, 1.55));
      const h2 = f32(Math.min(Math.abs(ang2) * 0.5, 1.55));
      const w = f32(f32(Math.tan(h1) + Math.tan(h2)) / rCurr);
      a0 = f32(a0 + w * bs[iCurr + 4]);
      a1 = f32(a1 + w * bs[iCurr + 5]);
      a2 = f32(a2 + w * bs[iCurr + 6]);
      a3 = f32(a3 + w * bs[iCurr + 7]);
      wSum = f32(wSum + w);
    }
    if (wSum <= 1e-12) {
      const i0 = polyOffset * 8;
      return [bs[i0 + 4], bs[i0 + 5], bs[i0 + 6], bs[i0 + 7]];
    }
    return [
      clampF32(f32(a0 / wSum), 0, 1),
      clampF32(f32(a1 / wSum), 0, 1),
      clampF32(f32(a2 / wSum), 0, 1),
      clampF32(f32(a3 / wSum), 0, 1),
    ];
  };

  const evalEdgeStrokeF32 = (px: number, py: number, ei: number): [number, number, number, number] => {
    const b = ei * 32;
    if (px < edges[b + 28] || px > edges[b + 30] || py < edges[b + 29] || py > edges[b + 31]) {
      return [0, 0, 0, 0];
    }
    const p0x = edges[b + 0];
    const p0y = edges[b + 1];
    const p1x = edges[b + 2];
    const p1y = edges[b + 3];
    const p2x = edges[b + 4];
    const p2y = edges[b + 5];
    const w = edges[b + 6];
    const r0 = edges[b + 7];
    const r1 = edges[b + 8];
    const r2 = edges[b + 9];

    let bestD = 1e9;
    let bestU = 0;
    let bestV = 0;
    let prevX = p0x;
    let prevY = p0y;
    let prevR = clampF32(f32(rUnit * Math.exp(r0)), 0.5, 256.0);

    for (let i = 1; i <= CURVE_SUBDIV; i++) {
      const t = f32(i / 16.0);
      const om = f32(1.0 - t);
      const b0 = f32(om * om);
      const b1 = f32(2.0 * om * t * w);
      const b2 = f32(t * t);
      const denom = f32(b0 + b1 + b2);
      const curX = f32(f32(b0 * p0x + b1 * p1x + b2 * p2x) / denom);
      const curY = f32(f32(b0 * p0y + b1 * p1y + b2 * p2y) / denom);
      const rho = f32(f32(b0 * r0 + b1 * r1 + b2 * r2) / denom);
      const curR = clampF32(f32(rUnit * Math.exp(rho)), 0.5, 256.0);

      const bax = f32(curX - prevX);
      const bay = f32(curY - prevY);
      const pax = f32(px - prevX);
      const pay = f32(py - prevY);
      const lenSq = f32(bax * bax + bay * bay);
      const segLen = f32(Math.sqrt(lenSq));
      const h = lenSq > 1e-10 ? clampF32(f32(f32(pax * bax + pay * bay) / lenSq), 0, 1) : 0;
      const qx = f32(prevX + bax * h);
      const qy = f32(prevY + bay * h);
      const dvx = f32(px - qx);
      const dvy = f32(py - qy);
      const cDist = f32(Math.sqrt(f32(dvx * dvx + dvy * dvy)));
      const rInt = f32(prevR + (curR - prevR) * h);
      let dSeg = f32(cDist - rInt);
      if (segLen > 1e-5 && Math.abs(curR - prevR) >= segLen) {
        const da = f32(Math.sqrt(f32(pax * pax + pay * pay)) - prevR);
        const dbx = f32(px - curX);
        const dby = f32(py - curY);
        const db = f32(Math.sqrt(f32(dbx * dbx + dby * dby)) - curR);
        dSeg = Math.min(da, db);
      }
      if (dSeg < bestD) {
        bestD = dSeg;
        bestU = f32((i - 1 + h) / 16.0);
        const sgn = f32(bax * dvy - bay * dvx) >= 0 ? 1.0 : -1.0;
        bestV = f32(f32(sgn * cDist) / Math.max(rInt, 1e-5));
      }
      prevX = curX;
      prevY = curY;
      prevR = curR;
    }

    const cov = clampF32(f32(0.5 - bestD), 0, 1);
    if (cov <= 0) return [0, 0, 0, 0];
    const soft = Math.max(f32(edges[b + 10] + (edges[b + 11] - edges[b + 10]) * bestU), 0.5);
    const tSide = clampF32(f32(f32(bestV * 0.5) / Math.max(f32(soft / 4.0), 0.25) + 0.5), 0, 1);
    const col: [number, number, number, number] = [0, 0, 0, 0];
    for (let ch = 0; ch < 4; ch++) {
      const cLeft = f32(edges[b + 12 + ch] + (edges[b + 20 + ch] - edges[b + 12 + ch]) * bestU);
      const cRight = f32(edges[b + 16 + ch] + (edges[b + 24 + ch] - edges[b + 16 + ch]) * bestU);
      col[ch] = f32(cRight + (cLeft - cRight) * tSide);
    }
    const pm = premulF32(col[0], col[1], col[2], col[3]);
    return [f32(pm[0] * cov), f32(pm[1] * cov), f32(pm[2] * cov), f32(pm[3] * cov)];
  };

  const img = createImageV9(opts.width, opts.height);
  for (let y = 0; y < opts.height; y++) {
    for (let x = 0; x < opts.width; x++) {
      const cx = f32(x + 0.5);
      const cy = f32(y + 0.5);
      let dst: [number, number, number, number] = [bg[0], bg[1], bg[2], bg[3]];

      for (let ci = 0; ci < frame.cmdCount; ci++) {
        const cOff = ci * GPU_STRUCT_BYTE_SIZES.sceneCmd;
        const payloadKind = cmdsView.getUint32(cOff + 0, true);
        const itemOffset = cmdsView.getUint32(cOff + 4, true);
        const itemCount = cmdsView.getUint32(cOff + 8, true);
        const blendMode = cmdsView.getUint32(cOff + 12, true);
        const clipFaceIdx = cmdsView.getInt32(cOff + 16, true);
        const opacity = cmdsView.getFloat32(cOff + 20, true);

        let clipCov = 1.0;
        if (clipFaceIdx >= 0) {
          const cf = readFace(clipFaceIdx);
          if (x + 1 < cf.bbox[0] || x > cf.bbox[2] || y + 1 < cf.bbox[1] || y > cf.bbox[3]) {
            clipCov = 0;
          } else {
            let hits = 0;
            for (let sy = 0; sy < AA_GRID; sy++) {
              const py = f32(y + (sy + 0.5) / 4.0);
              for (let sx = 0; sx < AA_GRID; sx++) {
                const px = f32(x + (sx + 0.5) / 4.0);
                if (pointInFaceF32(px, py, cf.polyOffset, cf.polyLen)) hits += 1;
              }
            }
            clipCov = f32(hits / 16.0);
          }
        }
        const effAlpha = f32(opacity * clipCov);
        if (effAlpha <= 0) continue;

        let src: [number, number, number, number] = [0, 0, 0, 0];
        if (payloadKind === 2) {
          let acc0 = 0;
          let acc1 = 0;
          let acc2 = 0;
          let acc3 = 0;
          for (let sy = 0; sy < AA_GRID; sy++) {
            const py = f32(y + (sy + 0.5) / 4.0);
            for (let sx = 0; sx < AA_GRID; sx++) {
              const px = f32(x + (sx + 0.5) / 4.0);
              let winner = -1;
              for (let k = 0; k < itemCount; k++) {
                const fi = frame.cmdItems[itemOffset + k];
                const f = readFace(fi);
                if (px >= f.bbox[0] && px <= f.bbox[2] && py >= f.bbox[1] && py <= f.bbox[3]) {
                  if (pointInFaceF32(px, py, f.polyOffset, f.polyLen)) {
                    winner = fi;
                  }
                }
              }
              if (winner >= 0) {
                const wf = readFace(winner);
                const pm =
                  wf.fillKind === 0
                    ? premulF32(wf.solid[0], wf.solid[1], wf.solid[2], wf.solid[3])
                    : (() => {
                        const c = evalMvcF32(cx, cy, wf.polyOffset, wf.polyLen);
                        return premulF32(c[0], c[1], c[2], c[3]);
                      })();
                acc0 = f32(acc0 + pm[0]);
                acc1 = f32(acc1 + pm[1]);
                acc2 = f32(acc2 + pm[2]);
                acc3 = f32(acc3 + pm[3]);
              }
            }
          }
          src = [f32(acc0 / 16.0), f32(acc1 / 16.0), f32(acc2 / 16.0), f32(acc3 / 16.0)];
        } else if (payloadKind === 1) {
          for (let k = 0; k < itemCount; k++) {
            const ei = frame.cmdItems[itemOffset + k];
            const scol = evalEdgeStrokeF32(cx, cy, ei);
            src = blendPremulF32(scol, src, 1.0, 0);
          }
        }
        dst = blendPremulF32(src, dst, effAlpha, blendMode);
      }
      setPixelV9(img, x, y, [
        linearToU8(dst[0]),
        linearToU8(dst[1]),
        linearToU8(dst[2]),
        linearToU8(dst[3]),
      ]);
    }
  }
  return img;
}
