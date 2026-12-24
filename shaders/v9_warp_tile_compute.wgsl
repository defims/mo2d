// SPDX-License-Identifier: MIT OR Apache-2.0
// mo2d v9.1 RFC-002 Compute Stage (Single Source of Truth):
// - cs_warp_rk4: 16-step RK4 SE(2) SVF WarpDAG edge warp + exact screen-space bbox computation
// - cs_tile_bin_16x16: Scalable multi-word 16x16 screen-space tile bitset culling (no 16-item cap)

struct Uniforms {
    viewport: vec4<f32>,   // width, height, origin_x, origin_y
    params: vec4<f32>,     // px_per_unit, r_unit_px, svf_bg_weight, tiles_x_f32
    bg: vec4<f32>,         // linear premultiplied background RGBA
    counts: vec4<u32>,     // handle_count, edge_count, face_count, cmd_count
    tile_meta: vec4<u32>,  // tiles_x, tiles_y, edge_words, face_words
};

struct SvfHandle {
    center_sigma_omega: vec4<f32>, // center.x, center.y, sigma, omega
    trans_weight_pad: vec4<f32>,   // trans.x, trans.y, weight_scale, 0.0
};

struct CurveEdgeGpu {
    p0_p1: vec4<f32>,     // p0.x, p0.y, p1.x, p1.y (rest world -> warped screen)
    p2_w_r0: vec4<f32>,   // p2.x, p2.y, pos_weight, rho0
    r1_r2_pad: vec4<f32>, // rho1, rho2, softness_start, softness_end
    left_start: vec4<f32>,
    right_start: vec4<f32>,
    left_end: vec4<f32>,
    right_end: vec4<f32>,
    bbox: vec4<f32>,      // screen min_x, min_y, max_x, max_y
};

struct FaceHeaderGpu {
    poly_offset: u32,
    poly_len: u32,
    fill_kind: u32,
    _pad: u32,
    solid_color: vec4<f32>,
    bbox: vec4<f32>,
    rest_bbox: vec4<f32>,
    tex_info: vec4<u32>,  // tex_offset_px, tex_width, tex_height, has_tex
};

@group(0) @binding(0) var<uniform> u: Uniforms;
@group(0) @binding(1) var<storage, read> svf_handles: array<SvfHandle>;
@group(0) @binding(2) var<storage, read_write> edges: array<CurveEdgeGpu>;
@group(0) @binding(3) var<storage, read> faces: array<FaceHeaderGpu>;
@group(0) @binding(4) var<storage, read_write> tile_bitmasks: array<u32>;

const RK4_STEPS: u32 = 16u;
const CURVE_SUBDIV: u32 = 16u;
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
    let sp0 = (w0 - origin) * scale;
    let sp1 = (w1 - origin) * scale;
    let sp2 = (w2 - origin) * scale;

    let pos_w = e.p2_w_r0.z;
    let r0 = e.p2_w_r0.w;
    let r1 = e.r1_r2_pad.x;
    let r2 = e.r1_r2_pad.y;
    let r_unit = u.params.y;

    var min_x = 1e30;
    var min_y = 1e30;
    var max_x = -1e30;
    var max_y = -1e30;
    for (var s: u32 = 0u; s <= CURVE_SUBDIV; s = s + 1u) {
        let t = f32(s) / 16.0;
        let pt = eval_rational_bezier(sp0, sp1, sp2, pos_w, t);
        let rho = eval_rational_scalar(r0, r1, r2, pos_w, t);
        let pad = clamp(r_unit * exp(rho), 0.5, 256.0) + 2.0;
        min_x = min(min_x, pt.x - pad);
        min_y = min(min_y, pt.y - pad);
        max_x = max(max_x, pt.x + pad);
        max_y = max(max_y, pt.y + pad);
    }

    e.p0_p1 = vec4<f32>(sp0, sp1);
    e.p2_w_r0 = vec4<f32>(sp2, pos_w, r0);
    e.bbox = vec4<f32>(min_x, min_y, max_x, max_y);
    edges[idx] = e;
}

@compute @workgroup_size(8, 8)
fn cs_tile_bin_16x16(@builtin(global_invocation_id) gid: vec3<u32>) {
    let tiles_x = max(u.tile_meta.x, 1u);
    let tiles_y = max(u.tile_meta.y, 1u);
    if (gid.x >= tiles_x || gid.y >= tiles_y) {
        return;
    }
    let edge_words = max(u.tile_meta.z, 1u);
    let face_words = max(u.tile_meta.w, 1u);
    let tile_stride = edge_words + face_words;
    let tile_base = (gid.y * tiles_x + gid.x) * tile_stride;

    let tile_min = vec2<f32>(f32(gid.x) * CULL_TILE_SIZE, f32(gid.y) * CULL_TILE_SIZE);
    let tile_max = tile_min + vec2<f32>(CULL_TILE_SIZE, CULL_TILE_SIZE);

    for (var ew: u32 = 0u; ew < edge_words; ew = ew + 1u) {
        var mask: u32 = 0u;
        let base_ei = ew * 32u;
        for (var bit: u32 = 0u; bit < 32u; bit = bit + 1u) {
            let ei = base_ei + bit;
            if (ei >= u.counts.y) {
                break;
            }
            let bb = edges[ei].bbox;
            if (bb.x <= bb.z && bb.y <= bb.w &&
                bb.z >= tile_min.x && bb.x <= tile_max.x &&
                bb.w >= tile_min.y && bb.y <= tile_max.y) {
                mask = mask | (1u << bit);
            }
        }
        tile_bitmasks[tile_base + ew] = mask;
    }

    for (var fw: u32 = 0u; fw < face_words; fw = fw + 1u) {
        var mask: u32 = 0u;
        let base_fi = fw * 32u;
        for (var bit: u32 = 0u; bit < 32u; bit = bit + 1u) {
            let fi = base_fi + bit;
            if (fi >= u.counts.z) {
                break;
            }
            let bb = faces[fi].bbox;
            if (bb.x <= bb.z && bb.y <= bb.w &&
                bb.z >= tile_min.x && bb.x <= tile_max.x &&
                bb.w >= tile_min.y && bb.y <= tile_max.y) {
                mask = mask | (1u << bit);
            }
        }
        tile_bitmasks[tile_base + edge_words + fw] = mask;
    }
}
