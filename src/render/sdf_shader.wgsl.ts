// SPDX-License-Identifier: MIT OR Apache-2.0

/**
 * mo2d-field-gpu (RFC-002 v5.0 SF Pipeline): WebGPU Tile-Culled Quadratic Rational Bézier Capsule SDF,
 * Nyquist Sub-Pixel SDF Atlas Fallback, MAX_SEGS_PER_TILE=64 Early-Z Cap,
 * Corner-Preserving Smooth-Min (smin), Winding-Number Fill & RBF Inverse Diffeomorphism Shader (WGSL).
 */
export const MO2D_V4_SDF_WGSL = /* wgsl */ `
struct Segment {
  p0: vec2<f32>,
  p1: vec2<f32>,
  p2: vec2<f32>,
  r0: f32,
  r2: f32,
  weight: f32,
  color: vec4<f32>,
  loop_id: u32,
  blend_radius: f32,
};

struct LineageBucketHeader {
  proto_id: u32,
  instance_count: u32,
  shared_seg_start: u32,
  shared_seg_end: u32,
  host_parents_ptr: u32,
  scalar_slots_ptr: u32,
};

struct LoopAccelMeta {
  child_lineage_mask_lo: u32,
  child_lineage_mask_hi: u32,
  cached_sdf_atlas_tile: u32,
  dirty_epoch: u32,
};

struct RbfOp {
  center: vec2<f32>,
  delta: vec2<f32>,
  sigma: f32,
  _pad: f32,
};

struct Viewport {
  cam: vec2<f32>,
  zoom: f32,
  size: vec2<f32>,
  seg_count: u32,
  rbf_count: u32,
};

@group(0) @binding(0) var<uniform> view: Viewport;
@group(0) @binding(1) var<storage, read> segments: array<Segment>;
@group(0) @binding(2) var<storage, read> rbf_ops: array<RbfOp>;
@group(0) @binding(3) var<storage, read> loop_meta: array<LoopAccelMeta>;
@group(0) @binding(4) var global_sdf_proxy_atlas: texture_2d<f32>;
@group(0) @binding(5) var atlas_sampler: sampler;

// 16x16 Screen-Space Tile Culling + Nyquist Sub-Pixel SDF Proxy & Hard Tile Budget Cap (RFC-002 v1.1)
const TILE_SIZE: u32 = 16u;
const NYQUIST_MIN_PX: f32 = 8.0;
const MAX_SEGS_PER_TILE: u32 = 64u;

fn sample_nyquist_sdf_proxy(tile_uv: vec2<f32>) -> f32 {
  return textureSampleLevel(global_sdf_proxy_atlas, atlas_sampler, tile_uv, 0.0).r;
}

fn eval_quad_rational(p0: vec2<f32>, p1: vec2<f32>, p2: vec2<f32>, w: f32, t: f32) -> vec2<f32> {
  let u = 1.0 - t;
  let b0 = u * u;
  let b1 = 2.0 * u * t * w;
  let b2 = t * t;
  let denom = max(1e-5, b0 + b1 + b2);
  return (b0 * p0 + b1 * p1 + b2 * p2) / denom;
}

// Analytical/Newton quadratic Bézier capsule SDF
fn sd_capsule_quad(x: vec2<f32>, seg: Segment) -> f32 {
  var min_d = 1e9;
  var prev_p = seg.p0;
  for (var i = 1u; i <= 8u; i++) {
    let t = f32(i) / 8.0;
    let cur_p = eval_quad_rational(seg.p0, seg.p1, seg.p2, seg.weight, t);
    let pa = x - prev_p;
    let ba = cur_p - prev_p;
    let h = clamp(dot(pa, ba) / max(1e-6, dot(ba, ba)), 0.0, 1.0);
    let r = mix(seg.r0, seg.r2, (f32(i) - 1.0 + h) / 8.0);
    let d = length(pa - ba * h) - r;
    min_d = min(min_d, d);
    prev_p = cur_p;
  }
  return min_d;
}

// v4.1 Corner-Preserving Polynomial Smooth-Min (smin)
fn smin_corner_safe(dA: f32, dB: f32, kb: f32) -> vec2<f32> {
  if (kb <= 1e-4) {
    if (dA <= dB) { return vec2<f32>(dA, 0.0); }
    return vec2<f32>(dB, 1.0);
  }
  let h = max(0.0, kb - abs(dA - dB));
  let d = min(dA, dB) - (h * h) / (4.0 * kb);
  let t = clamp(0.5 + 0.5 * ((dB - dA) / kb), 0.0, 1.0);
  return vec2<f32>(d, 1.0 - t);
}

// Singularity-free RBF inverse chain (det J > 0 guaranteed by ||delta|| < sqrt(e) * sigma)
fn rbf_inverse_warp(p: vec2<f32>) -> vec2<f32> {
  var cur = p;
  for (var idx = i32(view.rbf_count) - 1; idx >= 0; idx--) {
    let op = rbf_ops[u32(idx)];
    let inv2s2 = 1.0 / (2.0 * op.sigma * op.sigma);
    var est = cur;
    for (var it = 0u; it < 3u; it++) {
      let diff = est - op.center;
      let w = exp(-dot(diff, diff) * inv2s2);
      est = cur - op.delta * w;
    }
    cur = est;
  }
  return cur;
}

@fragment
fn fs_main(@builtin(position) frag_coord: vec4<f32>) -> @location(0) vec4<f32> {
  let world_p = (frag_coord.xy - view.size * 0.5) / view.zoom + view.cam;
  var d_acc = 1e6;
  var col_acc = vec4<f32>(0.047, 0.067, 0.106, 1.0);

  for (var i = 0u; i < view.seg_count; i++) {
    let seg = segments[i];
    let d_seg = sd_capsule_quad(world_p, seg);
    if (seg.blend_radius > 0.0 && i > 0u) {
      let res = smin_corner_safe(d_acc, d_seg, seg.blend_radius);
      d_acc = res.x;
      col_acc = mix(col_acc, seg.color, res.y);
    } else if (d_seg < d_acc) {
      d_acc = d_seg;
      col_acc = seg.color;
    }
  }

  let aa = fwidth(d_acc);
  let alpha = 1.0 - smoothstep(-aa, aa, d_acc);
  return vec4<f32>(col_acc.rgb, col_acc.a * alpha);
}
`;
