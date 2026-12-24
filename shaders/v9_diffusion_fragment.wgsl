// SPDX-License-Identifier: MIT OR Apache-2.0
// mo2d v9.1 RFC-002 Fragment Stage (Single Source of Truth):
// - Strictly read-only storage buffers (exact count = 8, valid under default WebGPU limits)
// - Consumes scalable multi-word 16x16 tile_bitmasks from cs_tile_bin_16x16
// - Supports Solid, bilateral MVC DiffusionHarmonic, and inverse-RK4 bilinear MatterTexture fills
// - Rational quadratic Bézier SDF with canal-surface |dr/ds| >= 1 clamp, clipFace & 4-state BlendMode

struct Uniforms {
    viewport: vec4<f32>,   // width, height, origin_x, origin_y
    params: vec4<f32>,     // px_per_unit, r_unit_px, svf_bg_weight, tiles_x_f32
    bg: vec4<f32>,         // linear premultiplied background RGBA
    counts: vec4<u32>,     // handle_count, edge_count, face_count, cmd_count
    tile_meta: vec4<u32>,  // tiles_x, tiles_y, edge_words, face_words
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
    rest_bbox: vec4<f32>,
    tex_info: vec4<u32>,  // tex_offset_px, tex_width, tex_height, has_tex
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
@group(0) @binding(6) var<storage, read> tile_bitmasks: array<u32>;
@group(0) @binding(7) var<storage, read> svf_handles: array<SvfHandle>;
@group(0) @binding(8) var<storage, read> tex_pixels: array<u32>;

const RK4_STEPS: u32 = 16u;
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

fn se2_ode_flow_rk4_inv(p0: vec2<f32>, handle_count: u32) -> vec2<f32> {
    if (handle_count == 0u) {
        return p0;
    }
    var p = p0;
    let h = -1.0 / 16.0;
    for (var step: u32 = 0u; step < RK4_STEPS; step = step + 1u) {
        let k1 = eval_svf_velocity(p, handle_count);
        let k2 = eval_svf_velocity(p + 0.5 * h * k1, handle_count);
        let k3 = eval_svf_velocity(p + 0.5 * h * k2, handle_count);
        let k4 = eval_svf_velocity(p + h * k3, handle_count);
        p = p + (h / 6.0) * (k1 + 2.0 * k2 + 2.0 * k3 + k4);
    }
    return p;
}

fn premul(c: vec4<f32>) -> vec4<f32> {
    let a = clamp(c.a, 0.0, 1.0);
    return vec4<f32>(clamp(c.rgb, vec3<f32>(0.0), vec3<f32>(1.0)) * a, a);
}

fn unpack_rgba8(p: u32) -> vec4<f32> {
    let r = f32(p & 255u) / 255.0;
    let g = f32((p >> 8u) & 255u) / 255.0;
    let b = f32((p >> 16u) & 255u) / 255.0;
    let a = f32((p >> 24u) & 255u) / 255.0;
    return vec4<f32>(r, g, b, a);
}

fn tile_has_edge(tile_base: u32, ei: u32) -> bool {
    let word = tile_bitmasks[tile_base + (ei >> 5u)];
    return (word & (1u << (ei & 31u))) != 0u;
}

fn tile_has_face(tile_base: u32, edge_words: u32, fi: u32) -> bool {
    let word = tile_bitmasks[tile_base + edge_words + (fi >> 5u)];
    return (word & (1u << (fi & 31u))) != 0u;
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

fn sample_matter_texture(center_px: vec2<f32>, f: FaceHeaderGpu) -> vec4<f32> {
    if (f.tex_info.w == 0u || f.tex_info.y == 0u || f.tex_info.z == 0u) {
        return vec4<f32>(0.0);
    }
    let w_pt = center_px / max(u.params.x, 1e-6) + u.viewport.zw;
    let rest_pt = se2_ode_flow_rk4_inv(w_pt, u.counts.x);
    let span_x = max(f.rest_bbox.z - f.rest_bbox.x, 1e-6);
    let span_y = max(f.rest_bbox.w - f.rest_bbox.y, 1e-6);
    let uc = clamp((rest_pt.x - f.rest_bbox.x) / span_x, 0.0, 1.0);
    let vc = clamp((rest_pt.y - f.rest_bbox.y) / span_y, 0.0, 1.0);

    let tw = f.tex_info.y;
    let th = f.tex_info.z;
    let fx = uc * f32(tw - 1u);
    let fy = vc * f32(th - 1u);
    let x0 = u32(floor(fx));
    let y0 = u32(floor(fy));
    let x1 = min(x0 + 1u, tw - 1u);
    let y1 = min(y0 + 1u, th - 1u);
    let tx = fx - f32(x0);
    let ty = fy - f32(y0);

    let base = f.tex_info.x;
    let c00 = unpack_rgba8(tex_pixels[base + y0 * tw + x0]);
    let c10 = unpack_rgba8(tex_pixels[base + y0 * tw + x1]);
    let c01 = unpack_rgba8(tex_pixels[base + y1 * tw + x0]);
    let c11 = unpack_rgba8(tex_pixels[base + y1 * tw + x1]);
    let top = mix(c00, c10, tx);
    let bot = mix(c01, c11, tx);
    return premul(mix(top, bot, ty));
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

    let tiles_x = max(u.tile_meta.x, 1u);
    let tiles_y = max(u.tile_meta.y, 1u);
    let edge_words = max(u.tile_meta.z, 1u);
    let face_words = max(u.tile_meta.w, 1u);
    let tx = min(u32(max(px_x, 0.0)) / 16u, tiles_x - 1u);
    let ty = min(u32(max(px_y, 0.0)) / 16u, tiles_y - 1u);
    let tile_base = (ty * tiles_x + tx) * (edge_words + face_words);

    var dst = u.bg;

    for (var ci: u32 = 0u; ci < u.counts.w; ci = ci + 1u) {
        let cmd = cmds[ci];
        var clip_cov = 1.0;
        if (cmd.clip_face_idx >= 0) {
            let cfi = u32(cmd.clip_face_idx);
            if (!tile_has_face(tile_base, edge_words, cfi)) {
                clip_cov = 0.0;
            } else {
                clip_cov = eval_face_cov_4x4(px_x, px_y, faces[cfi]);
            }
        }
        let eff_alpha = cmd.opacity * clip_cov;
        if (eff_alpha <= 0.0) {
            continue;
        }
        var src = vec4<f32>(0.0);
        if (cmd.payload_kind == 2u) {
            var any_candidate = false;
            for (var k: u32 = 0u; k < cmd.item_count; k = k + 1u) {
                let fi = cmd_items[cmd.item_offset + k];
                if (!tile_has_face(tile_base, edge_words, fi)) {
                    continue;
                }
                let f = faces[fi];
                if (px_x + 1.0 >= f.bbox.x && px_x <= f.bbox.z && px_y + 1.0 >= f.bbox.y && px_y <= f.bbox.w) {
                    any_candidate = true;
                    break;
                }
            }
            if (any_candidate) {
                var acc = vec4<f32>(0.0);
                for (var sy: u32 = 0u; sy < AA_GRID; sy = sy + 1u) {
                    let py = px_y + (f32(sy) + 0.5) / 4.0;
                    for (var sx: u32 = 0u; sx < AA_GRID; sx = sx + 1u) {
                        let px = px_x + (f32(sx) + 0.5) / 4.0;
                        var winner: i32 = -1;
                        for (var k: u32 = 0u; k < cmd.item_count; k = k + 1u) {
                            let fi = cmd_items[cmd.item_offset + k];
                            if (!tile_has_face(tile_base, edge_words, fi)) {
                                continue;
                            }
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
                            } else if (wf.fill_kind == 1u) {
                                acc = acc + premul(eval_mvc_diffusion(center, wf));
                            } else {
                                acc = acc + sample_matter_texture(center, wf);
                            }
                        }
                    }
                }
                src = acc / 16.0;
            }
        } else if (cmd.payload_kind == 1u) {
            for (var k: u32 = 0u; k < cmd.item_count; k = k + 1u) {
                let ei = cmd_items[cmd.item_offset + k];
                if (!tile_has_edge(tile_base, ei)) {
                    continue;
                }
                let scol = eval_edge_stroke(center, edges[ei]);
                src = blend_premul(scol, src, 1.0, 0u);
            }
        }
        dst = blend_premul(src, dst, eff_alpha, cmd.blend_mode);
    }
    return dst;
}
