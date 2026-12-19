---
type: Reference
title: "RFC-002 (v3.0 / v8.0 SF): Unified Field SDF, SE(2) Lie-Algebra Twist Field & Projective GPU Pipeline Spec"
description: Tile-culled single-pass WebGPU (WGSL) pipeline (mo2d-field-gpu) for v8.0 SF: 64-byte ProjectiveRationalSegment RP^3 log-radius decoding (r = r_unit * exp(rho) > 0), 120Hz SE(2) Lie-algebra twist exponential field kernels (se2_log & se2_exp_apply with abs(theta) < 1e-3 Taylor guards eliminating 160-degree caustic collapse), continuous lifted depth z(u*) liquid fusion, O(1) Periodic RBF Field Folding (MAX_ACTIVE_RBF_OPS = 16 -> 32x32 RG16F bicubic grid), MVCC read-only Overlay_k ghost pass, and Nyquist Sub-Pixel SDF Atlas Fallback.
tags: [rfc-002, spec, stroke-field, v8.0, mo2d-field-gpu, wgsl, webgpu, se2-lie-algebra, twist-field, projective-segment, log-radius, mvcc, sdf, smin, rbf, field-folding, continuous-z, nyquist, atlas, rendering]
status: draft
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-19T08:37:35Z" }
sources:
  - id: whitepaper-v8
    resource: ../whitepaper-v8.md
    title: "mo2d Technical Whitepaper v8.0 (Projective Geometry, Lie-Algebra Twist Field & MVCC Complete Edition)"
---

**English** | [简体中文](02-field-sdf-gpu-pipeline.zh-CN.md)

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# RFC-002: Unified Field SDF, $SE(2)$ Lie-Algebra Twist Field & Projective GPU Pipeline Spec
**Version: v3.0 (Aligned with Whitepaper v8.0 SF — `ProjectiveRationalSegment` $\mathbb{R}\mathbb{P}^3$ Log-Radius Decoding, `se2_log`/`se2_exp_apply` 120Hz Twist Field & MVCC Ghost Pass)**
**Module: `mo2d-field-gpu` | Status: Draft Standard | Architecture: Tile-Culled Single-Pass SDF Evaluator**

---

## 1. Two-Stage Tile-Culled Pipeline Topology (Compute + Fullscreen Pass)

Completely eliminates vertex tessellation and multi-pass offscreen render-target switching[^whitepaper-v8]:

1. **Stage A ($16 \times 16$ Screen-Tile Culling & 120Hz $SE(2)$ Twist Compute Pass)**:
   * **Twist Transport Sub-Pass**: Evaluates `se2_log` / `se2_exp_apply` in parallel on GPU Compute to transport guide-bound AI flesh control vertices smoothly at 120Hz without normal caustic self-intersection (`det(J) > 0` even at $160^\circ$ sharp folds).
   * **Tile Culling Sub-Pass**: Each workgroup covers a $16 \times 16$ pixel screen tile. Using the natural BVH bounding boxes of the `Committed` closed-loop forest $\mathcal{T}_{\text{loop}}$ (inflated by blend radius $k_b$ and afterimage bounds), top-down culling skips entire subtrees in one step, emitting compact per-tile active segment lists `tile_active_strokes` (typically 2–12 segments per tile).
2. **Stage B (Single-Pass Fullscreen Unified Field Evaluator + MVCC Read-Only Overlay Pass)**:
   For every pixel coordinate $\mathbf{x} \in \mathbb{R}^2$ inside a tile, decodes 64-byte `ProjectiveRationalSegment` curves ($r = r_{\text{unit}} e^\rho > 0$), continuous lifted depth $z(u^*)$, boolean cutout fills, smooth 2.5D liquid fusion, $O(1)$ folded RBF UV texture warps, MSDF glyphs, and an orthogonal read-only **MVCC `Overlay_k` ghost pass** (zero `IS_SUPERPOSITION` bit on `Stroke`).

---

## 2. Core Analytical Math Kernels & WGSL Reference

### 2.1 Projective $\mathbb{R}\mathbb{P}^3$ Log-Radius Evaluation, Winding Number & Continuous Depth $z(u^*)$
Each 64-byte `ProjectiveRationalSegment` stores homogeneous control points $\mathbf{P}_i^{\text{hom}} = (w_i x_i,\, w_i y_i,\, w_i \rho_i,\, w_i) \in \mathbb{R}\mathbb{P}^3$ and decoupled depth `z_profile = (z0, z1, z2)`:

$$\Gamma(u) = (1-u)^2 \mathbf{P}_0^{\text{hom}} + 2u(1-u)\mathbf{P}_1^{\text{hom}} + u^2 \mathbf{P}_2^{\text{hom}} = \big(X(u),\, Y(u),\, R_{\log}(u),\, W(u)\big)$$
$$\mathbf{p}(u) = \frac{(X(u), Y(u))}{W(u)}, \qquad r(u) = r_{\text{unit}} \cdot \exp\!\left(\frac{R_{\log}(u)}{W(u)}\right) > 0$$
$$z(u^*) = (1 - u^*)^2 z_0 + 2u^*(1 - u^*) z_1 + (u^*)^2 z_2$$

**Continuous Depth $z$ Sorting & Liquid Interpenetration**:
* **Hard-edge occlusion** resolves front-to-back strictly by floating-point comparison of $z(u^*)$ (larger $z$ sits in front);
* **Smooth liquid fusion (`smin_liquid`)** smoothly interpolates both color and continuous depth $z$ by blend weight $h$ inside the contact bridge $|d_A - d_B| < k_{\text{blend}}$, producing natural 2.5D depth interpenetration while leaving distant geometric corners razor-sharp.

```wgsl
// Strictly 64 Bytes (1 CPU Cache Line / 4 x vec4<f32>), 1:1 with RFC-001 v3.0
struct ProjectiveRationalSegment {
    p0_hom: vec4<f32>,    // (w0*x0, w0*y0, w0*rho0, w0)
    p1_hom: vec4<f32>,    // (w1*x1, w1*y1, w1*rho1, w1)
    p2_hom: vec4<f32>,    // (w2*x2, w2*y2, w2*rho2, w2)
    z_profile: vec3<f32>, // Decoupled continuous lifted depth (z0, z1, z2)
    rest_arc_len: f32,    // Planar Euclidean rest arc length
};

// Dehomogenize RP^3 control curve -> vec3(x, y, physical_radius > 0)
fn eval_projective_segment(seg: ProjectiveRationalSegment, u: f32, r_unit: f32) -> vec3<f32> {
    let om = 1.0 - u;
    let hom = (om * om) * seg.p0_hom + (2.0 * om * u) * seg.p1_hom + (u * u) * seg.p2_hom;
    let inv_w = 1.0 / max(1e-6, hom.w);
    let pos = hom.xy * inv_w;
    let rho = hom.z * inv_w;
    let radius = r_unit * exp(rho); // Strictly positive everywhere for all rho in (-inf, +inf)
    return vec3<f32>(pos, radius);
}

struct SdfHit {
    dist: f32,          // Signed capsule distance d_s(x) = ||x - p(u*)|| - r(u*)
    raw_dist: f32,      // Skeleton distance ||x - p(u*)||
    param_u: f32,       // Closest projection parameter u* in [0.0, 1.0]
    depth_z: f32,       // Continuous lifted depth z(u*) = (1-u*)^2*z0 + 2u*(1-u*)*z1 + u*^2*z2
    winding_delta: i32, // Horizontal ray intersection winding contribution (+1 / -1 / 0)
};

struct LiquidSample {
    dist: f32,
    depth_z: f32,
    color: vec4<f32>,
};

// Sharp-Preserving Smooth Minimum for 2.5D liquid boolean fusion
fn smin_liquid(
    dA: f32, zA: f32, colA: vec4<f32>,
    dB: f32, zB: f32, colB: vec4<f32>,
    k_blend: f32
) -> LiquidSample {
    if (k_blend <= 1e-4 || abs(dA - dB) >= k_blend) {
        let a_wins = (dA < dB) || (abs(dA - dB) < 1e-4 && zA >= zB);
        return select(LiquidSample(dB, zB, colB), LiquidSample(dA, zA, colA), a_wins);
    }
    let h = clamp(0.5 + 0.5 * (dB - dA) / k_blend, 0.0, 1.0);
    let d_merged = mix(dB, dA, h) - k_blend * h * (1.0 - h);
    let z_merged = mix(zB, zA, h);       // Smooth 2.5D continuous-z depth interpenetration
    let col_merged = mix(colB, colA, h); // Premultiplied linear RGB smooth color blend
    return LiquidSample(d_merged, z_merged, col_merged);
}
```

### 2.2 120Hz $SE(2)$ Lie-Algebra Twist Exponential Field (Zero Caustic Self-Intersection)
**v3.0 Core Addition**: Replaces naive Frenet normal offsetting (which collapses into caustics whenever $n > 1/\kappa$) with closed-form planar Lie-algebra twist blending in $\mathfrak{se}(2)$:

$$\bar{\xi}(\mathbf{x}_0) = \sum_m w_m(\mathbf{x}_0)\,\log_{SE(2)}\!\big(T_t(u_m)\,T_0^{-1}(u_m)\big), \qquad \mathbf{x}_t = \exp_{\mathfrak{se}(2)}\!\big(\bar{\xi}(\mathbf{x}_0)\big)\,\mathbf{x}_0$$

Both `se2_log` and `se2_exp_apply` include smooth second-order Taylor guards for $|\theta| < 10^{-3}$ and remain numerically exact across the full $[-\pi, +\pi]$ domain (including $160^\circ$ and $180^\circ$ sharp folds):

```wgsl
// Map relative planar rigid transform T = (rot_angle in [-pi, pi], trans) in SE(2)
// into Lie algebra twist xi = (omega, vx, vy) in se(2).
fn se2_log(rot_angle: f32, trans: vec2<f32>) -> vec3<f32> {
    let half_th = 0.5 * rot_angle;
    var c: f32;
    if (abs(rot_angle) < 1e-3) {
        // Second-order Taylor expansion of (theta / 2) * cot(theta / 2)
        c = 1.0 - (rot_angle * rot_angle) / 12.0;
    } else {
        // Using cos(half_th) / sin(half_th) avoids tan(pi/2) overflow at +/-180 deg
        c = half_th * (cos(half_th) / sin(half_th));
    }
    let vx = c * trans.x + half_th * trans.y;
    let vy = -half_th * trans.x + c * trans.y;
    return vec3<f32>(rot_angle, vx, vy);
}

// Exponentiate blended Lie algebra twist xi = (th, vx, vy) in se(2) and apply to rest point x0:
// x_t = R(th) * x0 + V(th) * v, guaranteeing global det(J) > 0 diffeomorphism at 160-degree bends.
fn se2_exp_apply(twist: vec3<f32>, x0: vec2<f32>) -> vec2<f32> {
    let th = twist.x;
    let v = twist.yz;
    let s = sin(th);
    let c = cos(th);
    var a: f32;
    var b: f32;
    if (abs(th) < 1e-3) {
        // Second-order Taylor expansion of sin(th)/th and (1 - cos(th))/th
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
```

### 2.3 Periodic Diffeomorphic RBF Field Folding ($O(1)$ Constant-Time Inverse UV Sampling)
Whenever a loop's active Gaussian RBF warp count exceeds `MAX_ACTIVE_RBF_OPS = 16`, a GPU Compute pass folds the accumulated inverse warps into a persistent $32 \times 32$ `RG16F` bicubic displacement grid (preserving $\det(J) > 0$) and resets `active_rbf_count = 0`:

```wgsl
const MAX_ACTIVE_RBF_OPS: u32 = 16u;

struct FoldedDisplacementGrid {
    uv_rect: vec4<f32>,      // Initial prototype bounding box [min_x, min_y, width, height]
    grid_atlas_offset: u32,  // Slot offset into global 32x32 RG16F bicubic displacement grid atlas
    active_rbf_offset: u32,  // Start offset of unarchived active RBF kernels since last fold (count <= 16)
    active_rbf_count: u32,
};

fn invert_single_rbf(y: vec2<f32>, center: vec2<f32>, v: vec2<f32>, sigma: f32) -> vec2<f32> {
    var x = y - v * exp(-dot(y - center, y - center) / (2.0 * sigma * sigma));
    let inv_2sig2 = 1.0 / (2.0 * sigma * sigma);
    for (var i = 0u; i < 2u; i = i + 1u) {
        let diff = x - center;
        x = y - v * exp(-dot(diff, diff) * inv_2sig2);
    }
    return x;
}

fn sample_folded_field_uv(world_pos: vec2<f32>, grid: FoldedDisplacementGrid) -> vec2<f32> {
    var p = world_pos;
    for (var k = grid.active_rbf_count; k > 0u; k = k - 1u) {
        let op = rbf_ops[grid.active_rbf_offset + k - 1u];
        p = invert_single_rbf(p, op.center, op.displacement, op.sigma);
    }
    let local_uv = (p - grid.uv_rect.xy) / grid.uv_rect.zw;
    let folded_offset = sample_bicubic_displacement(grid.grid_atlas_offset, local_uv);
    return local_uv + folded_offset;
}
```

### 2.4 Verlet Afterimage Motion Blur & MVCC Read-Only `Overlay_k` Ghost Pass
* **Runtime Speedlines / Motion Blur**: Whenever $\|\mathbf{p}_t(u^*) - \mathbf{p}_{t-\Delta t}(u^*)\| > r(u^*)$ (or log-radius momentum $|\rho_t - \rho_{t-\Delta t}| > \epsilon_\rho$), integrate pixel distance against the swept spacetime quad to emit translucent speedline trails; when Root Boundary Pin `ClockDt.x == 0`, render $\Gamma_{t-\Delta t}$ as a draggable amber slingshot dashed curve.
* **MVCC Read-Only `Overlay_k` Ghost Pass**: Because `Stroke.flags` carries zero `IS_SUPERPOSITION` bit in v8.0, active AI draft branches (`MvccBranchOverlay`) are bound as a separate read-only GPU storage buffer (`overlay_segments`) and composited on top of the `Committed` color buffer using arc-length breathing-dash modulation $\sin(\text{arc\_len} \cdot \text{freq} - \text{time} \cdot \text{phase})$—guaranteed zero interference with `Committed` physics, derived envelopes, or `child_lineage_mask`.

---

## 3. Extreme-Density Frame-Budget Protection: Nyquist SDF Atlas Fallback

When massive numbers of intricate closed loops zoom out and pile inside the same $16 \times 16$ screen-pixel tile (detail scale falls below the screen Nyquist sampling limit $\rho(l, z) < \rho_{\text{nyquist}} = 8\,\text{px}$), Stage A Tile Culling enforces two-tier hardware protection to prevent cubic root-finding explosions and lock a `120 fps` floor[^whitepaper-v8]:

1. **Macro-Loop SDF Proxy**:
   For any solidified loop ($k_{\text{eff}} \to 1$) whose screen projection drops below $\rho_{\text{nyquist}}$ (or whose interior exceeds `32` segments), Stage A **short-circuits the entire child subtree**, sampling its lazy-baked $32 \times 32$ bilinear signed distance tile in `global_sdf_proxy_atlas` ($O(1)$ single texture tap, preserving inter-loop `smin_liquid` liquid fusion and continuous-depth blending). Zooming back in past $\rho_{\text{nyquist}}$ seamlessly returns to exact projective quadratic Bézier roots.
2. **Hard Tile Budget Cap**:
   Each $16 \times 16$ tile active segment list enforces a hard limit `MAX_SEGS_PER_TILE = 64`; excess occluded segments undergo front-to-back **Early-Z Opacity Culling** sorted by continuous segment depth `max(z_profile.x, z_profile.y, z_profile.z)`, strictly bounding worst-case per-frame GPU latency.
