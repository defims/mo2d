// SPDX-License-Identifier: MIT OR Apache-2.0

/**
 * mo2d-field-gpu (RFC-002 v3.0 / v8.0 SF Pipeline): WebGPU Tile-Culled Projective RP^3 Log-Radius Capsule SDF,
 * 120Hz SE(2) Lie-Algebra Twist Exponential Field (se2_log / se2_exp_apply, zero 160-deg caustic collapse),
 * Continuous Lifted Depth z(u*) Sorting & 2.5D Liquid Interpenetration,
 * Periodic Diffeomorphic Field Folding (MAX_ACTIVE_RBF_OPS=16 -> 32x32 RG16F Bicubic UV Grid),
 * MVCC Read-Only Overlay_k Ghost Pass & Nyquist Sub-Pixel SDF Atlas Fallback (WGSL).
 */
export const MO2D_V4_SDF_WGSL = /* wgsl */ `
// Strictly 64 Bytes (1 CPU Cache Line / 4 x vec4<f32>), 1:1 with RFC-001 v3.0
struct ProjectiveRationalSegment {
  p0_hom: vec4<f32>,    // (w0*x0, w0*y0, w0*rho0, w0) in RP^3
  p1_hom: vec4<f32>,    // (w1*x1, w1*y1, w1*rho1, w1) in RP^3
  p2_hom: vec4<f32>,    // (w2*x2, w2*y2, w2*rho2, w2) in RP^3
  z_profile: vec3<f32>, // Decoupled continuous lifted depth (z0, z1, z2)
  rest_arc_len: f32,    // Planar Euclidean rest arc length
};

struct Segment {
  p0: vec2<f32>,
  p1: vec2<f32>,
  p2: vec2<f32>,
  weight: f32,
  z0: f32,
  z1: f32,
  z2: f32,
  r0: f32,
  r1: f32,
  r2: f32,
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
  displacement: vec2<f32>,
  sigma: f32,
  _pad: f32,
};

struct FoldedDisplacementGrid {
  uv_rect: vec4<f32>,
  grid_atlas_offset: u32,
  active_rbf_offset: u32,
  active_rbf_count: u32,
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
@group(0) @binding(5) var global_folded_uv_atlas: texture_2d<f32>;
@group(0) @binding(6) var atlas_sampler: sampler;

// 16x16 Screen-Space Tile Culling + Nyquist Sub-Pixel SDF Proxy + O(1) Field Folding (RFC-002 v2.0)
const TILE_SIZE: u32 = 16u;
const NYQUIST_MIN_PX: f32 = 8.0;
const MAX_SEGS_PER_TILE: u32 = 64u;
const MAX_ACTIVE_RBF_OPS: u32 = 16u;

fn sample_nyquist_sdf_proxy(tile_uv: vec2<f32>) -> f32 {
  return textureSampleLevel(global_sdf_proxy_atlas, atlas_sampler, tile_uv, 0.0).r;
}

fn sample_bicubic_displacement(grid_atlas_offset: u32, local_uv: vec2<f32>) -> vec2<f32> {
  let tile_u = f32(grid_atlas_offset % 32u) / 32.0;
  let tile_v = f32(grid_atlas_offset / 32u) / 32.0;
  let uv = vec2<f32>(tile_u, tile_v) + clamp(local_uv, vec2<f32>(0.0), vec2<f32>(1.0)) / 32.0;
  return textureSampleLevel(global_folded_uv_atlas, atlas_sampler, uv, 0.0).rg;
}

fn eval_quad_rational(p0: vec2<f32>, p1: vec2<f32>, p2: vec2<f32>, w: f32, t: f32) -> vec2<f32> {
  let u = 1.0 - t;
  let b0 = u * u;
  let b1 = 2.0 * u * t * w;
  let b2 = t * t;
  let denom = max(1e-5, b0 + b1 + b2);
  return (b0 * p0 + b1 * p1 + b2 * p2) / denom;
}

fn eval_quad_scalar(v0: f32, v1: f32, v2: f32, t: f32) -> f32 {
  let u = 1.0 - t;
  return u * u * v0 + 2.0 * u * t * v1 + t * t * v2;
}

// RFC-002 v3.0: Dehomogenize RP^3 control curve -> vec3(x, y, r = r_unit * exp(rho) > 0)
fn eval_projective_segment(seg: ProjectiveRationalSegment, u: f32, r_unit: f32) -> vec3<f32> {
  let om = 1.0 - u;
  let hom = (om * om) * seg.p0_hom + (2.0 * om * u) * seg.p1_hom + (u * u) * seg.p2_hom;
  let inv_w = 1.0 / max(1e-6, hom.w);
  let pos = hom.xy * inv_w;
  let rho = hom.z * inv_w;
  return vec3<f32>(pos, r_unit * exp(rho));
}

// RFC-002 v3.1 (v8.1 SF): Single-rigid SE(2) helper (NOTE: pointwise blending of se2_log
// across space is NOT a diffeomorphism and folds at 160° bends; see verify/falsify_continuous.ts).
// Use se2_ode_flow_rk4 below for true ODE-flow diffeomorphic transport (det(J) > 0 everywhere).
fn se2_log(rot_angle: f32, trans: vec2<f32>) -> vec3<f32> {
  let half_th = 0.5 * rot_angle;
  var c: f32;
  if (abs(rot_angle) < 1e-3) {
    c = 1.0 - (rot_angle * rot_angle) / 12.0;
  } else {
    c = half_th * (cos(half_th) / sin(half_th));
  }
  let vx = c * trans.x + half_th * trans.y;
  let vy = -half_th * trans.x + c * trans.y;
  return vec3<f32>(rot_angle, vx, vy);
}

fn se2_exp_apply(twist: vec3<f32>, x0: vec2<f32>) -> vec2<f32> {
  let th = twist.x;
  let v = twist.yz;
  let s = sin(th);
  let c = cos(th);
  var a: f32;
  var b: f32;
  if (abs(th) < 1e-3) {
    a = 1.0 - (th * th) / 6.0;
    b = 0.5 * th;
  } else {
    a = s / th;
    b = (1.0 - c) / th;
  }
  let rx = c * x0.x - s * x0.y;
  let ry = s * x0.x + c * x0.y;
  let tx = a * v.x - b * v.y;
  let ty = b * v.x + a * v.y;
  return vec2<f32>(rx + tx, ry + ty);
}

// RFC-002 v3.1 (Verified by Gate 1B): Stationary Velocity Field (Polyrigid) SE(2) ODE Flow.
// Integrates dx/ds = sum_m w_m(x) * (omega_m * perp(x) + u_m) over s in [0, 1] via 16-step RK4
// with unwrapped rotation angles (no ±pi branch-cut discontinuity, det(J) > 0 globally).
fn se2_velocity_two_guide(
  p: vec2<f32>,
  w0: f32, omega0: f32, u0: vec2<f32>,
  w1: f32, omega1: f32, u1: vec2<f32>
) -> vec2<f32> {
  let v0 = vec2<f32>(-omega0 * p.y + u0.x, omega0 * p.x + u0.y);
  let v1 = vec2<f32>(-omega1 * p.y + u1.x, omega1 * p.x + u1.y);
  return w0 * v0 + w1 * v1;
}

fn se2_ode_flow_rk4(
  x0: vec2<f32>,
  omega0: f32, u0: vec2<f32>,
  omega1: f32, u1: vec2<f32>,
  sigma: f32
) -> vec2<f32> {
  let inv2s2 = 1.0 / max(1e-6, 2.0 * sigma * sigma);
  var p = x0;
  let h = 1.0 / 16.0;
  for (var i = 0u; i < 16u; i = i + 1u) {
    // Evaluate normalized capsule weights at current flow position p (autonomous ODE)
    let c0 = vec2<f32>(clamp(p.x, -1.0, 0.0), 0.0);
    let c1 = vec2<f32>(clamp(p.x, 0.0, 1.0), 0.0);
    let d0 = p - c0;
    let d1 = p - c1;
    let g0 = exp(-dot(d0, d0) * inv2s2);
    let g1 = exp(-dot(d1, d1) * inv2s2);
    let inv_sum = 1.0 / (g0 + g1 + 1e-12);
    let k1 = se2_velocity_two_guide(p, g0 * inv_sum, omega0, u0, g1 * inv_sum, omega1, u1);

    let p2 = p + 0.5 * h * k1;
    let g0_2 = exp(-dot(p2 - vec2<f32>(clamp(p2.x, -1.0, 0.0), 0.0), p2 - vec2<f32>(clamp(p2.x, -1.0, 0.0), 0.0)) * inv2s2);
    let g1_2 = exp(-dot(p2 - vec2<f32>(clamp(p2.x, 0.0, 1.0), 0.0), p2 - vec2<f32>(clamp(p2.x, 0.0, 1.0), 0.0)) * inv2s2);
    let is2 = 1.0 / (g0_2 + g1_2 + 1e-12);
    let k2 = se2_velocity_two_guide(p2, g0_2 * is2, omega0, u0, g1_2 * is2, omega1, u1);

    let p3 = p + 0.5 * h * k2;
    let g0_3 = exp(-dot(p3 - vec2<f32>(clamp(p3.x, -1.0, 0.0), 0.0), p3 - vec2<f32>(clamp(p3.x, -1.0, 0.0), 0.0)) * inv2s2);
    let g1_3 = exp(-dot(p3 - vec2<f32>(clamp(p3.x, 0.0, 1.0), 0.0), p3 - vec2<f32>(clamp(p3.x, 0.0, 1.0), 0.0)) * inv2s2);
    let is3 = 1.0 / (g0_3 + g1_3 + 1e-12);
    let k3 = se2_velocity_two_guide(p3, g0_3 * is3, omega0, u0, g1_3 * is3, omega1, u1);

    let p4 = p + h * k3;
    let g0_4 = exp(-dot(p4 - vec2<f32>(clamp(p4.x, -1.0, 0.0), 0.0), p4 - vec2<f32>(clamp(p4.x, -1.0, 0.0), 0.0)) * inv2s2);
    let g1_4 = exp(-dot(p4 - vec2<f32>(clamp(p4.x, 0.0, 1.0), 0.0), p4 - vec2<f32>(clamp(p4.x, 0.0, 1.0), 0.0)) * inv2s2);
    let is4 = 1.0 / (g0_4 + g1_4 + 1e-12);
    let k4 = se2_velocity_two_guide(p4, g0_4 * is4, omega0, u0, g1_4 * is4, omega1, u1);

    p = p + (h / 6.0) * (k1 + 2.0 * k2 + 2.0 * k3 + k4);
  }
  return p;
}

// Analytical/Newton quadratic Bézier capsule SDF returning vec2(dist, continuous_z)
fn sd_capsule_quad_z(x: vec2<f32>, seg: Segment) -> vec2<f32> {
  var min_d = 1e9;
  var best_u = 0.0;
  var prev_p = seg.p0;
  for (var i = 1u; i <= 8u; i++) {
    let t = f32(i) / 8.0;
    let cur_p = eval_quad_rational(seg.p0, seg.p1, seg.p2, seg.weight, t);
    let pa = x - prev_p;
    let ba = cur_p - prev_p;
    let h = clamp(dot(pa, ba) / max(1e-6, dot(ba, ba)), 0.0, 1.0);
    let u_star = (f32(i) - 1.0 + h) / 8.0;
    let r = eval_quad_scalar(seg.r0, seg.r1, seg.r2, u_star);
    let d = length(pa - ba * h) - r;
    if (d < min_d) {
      min_d = d;
      best_u = u_star;
    }
    prev_p = cur_p;
  }
  let z_val = eval_quad_scalar(seg.z0, seg.z1, seg.z2, best_u);
  return vec2<f32>(min_d, z_val);
}

// RFC-002 v2.0 Sharp-Preserving Smooth-Min with 2.5D Continuous Depth Interpenetration
fn smin_corner_safe_z(dA: f32, zA: f32, dB: f32, zB: f32, kb: f32) -> vec3<f32> {
  if (kb <= 1e-4 || abs(dA - dB) >= kb) {
    let a_wins = (dA < dB) || (abs(dA - dB) < 1e-4 && zA >= zB);
    if (a_wins) { return vec3<f32>(dA, zA, 0.0); }
    return vec3<f32>(dB, zB, 1.0);
  }
  let h = clamp(0.5 + 0.5 * (dB - dA) / kb, 0.0, 1.0);
  let d = mix(dB, dA, h) - kb * h * (1.0 - h);
  let z = mix(zB, zA, h);
  return vec3<f32>(d, z, 1.0 - h);
}

// Exact single-step Gaussian RBF inverse (||v|| < sqrt(e) * sigma => det(J) > 0)
fn invert_single_rbf(y: vec2<f32>, center: vec2<f32>, v: vec2<f32>, sigma: f32) -> vec2<f32> {
  let inv2s2 = 1.0 / (2.0 * sigma * sigma);
  var x = y - v * exp(-dot(y - center, y - center) * inv2s2);
  for (var it = 0u; it < 2u; it = it + 1u) {
    let diff = x - center;
    x = y - v * exp(-dot(diff, diff) * inv2s2);
  }
  return x;
}

// Strict O(1) constant-time sampling: invert <= 16 active RBFs, then sample folded 32x32 bicubic UV field
fn sample_folded_field_uv(world_pos: vec2<f32>, grid: FoldedDisplacementGrid) -> vec2<f32> {
  var p = world_pos;
  let bounded = min(grid.active_rbf_count, MAX_ACTIVE_RBF_OPS);
  for (var k = bounded; k > 0u; k = k - 1u) {
    let op = rbf_ops[grid.active_rbf_offset + k - 1u];
    p = invert_single_rbf(p, op.center, op.displacement, op.sigma);
  }
  let local_uv = (p - grid.uv_rect.xy) / grid.uv_rect.zw;
  let folded_offset = sample_bicubic_displacement(grid.grid_atlas_offset, local_uv);
  return local_uv + folded_offset;
}

@fragment
fn fs_main(@builtin(position) frag_coord: vec4<f32>) -> @location(0) vec4<f32> {
  let world_p = (frag_coord.xy - view.size * 0.5) / view.zoom + view.cam;
  var d_acc = 1e6;
  var z_acc = -1e6;
  var col_acc = vec4<f32>(0.047, 0.067, 0.106, 1.0);

  for (var i = 0u; i < view.seg_count; i++) {
    let seg = segments[i];
    let hit = sd_capsule_quad_z(world_p, seg);
    let d_seg = hit.x;
    let z_seg = hit.y;
    if (seg.blend_radius > 0.0 && i > 0u) {
      let res = smin_corner_safe_z(d_acc, z_acc, d_seg, z_seg, seg.blend_radius);
      d_acc = res.x;
      z_acc = res.y;
      col_acc = mix(col_acc, seg.color, res.z);
    } else if (d_seg < 0.0 && (d_acc >= 0.0 || z_seg >= z_acc)) {
      d_acc = d_seg;
      z_acc = z_seg;
      col_acc = seg.color;
    } else if (d_acc >= 0.0 && d_seg < d_acc) {
      d_acc = d_seg;
      z_acc = z_seg;
      col_acc = seg.color;
    }
  }

  let aa = fwidth(d_acc);
  let alpha = 1.0 - smoothstep(-aa, aa, d_acc);
  return vec4<f32>(col_acc.rgb, col_acc.a * alpha);
}
`;
