---
type: Reference
title: "RFC-002 (v3.1 / v8.1 SF): Unified Field SDF, SE(2) ODE Velocity Flow & Projective GPU Pipeline Spec"
description: Tile-culled single-pass WebGPU (WGSL) pipeline (mo2d-field-gpu) for v8.1 SF: 64-byte ProjectiveRationalSegment log-radius/log-weight decoding (r > 0, w > 0, |dr/ds| < 1 envelope domain), 120Hz RK4 SE(2) Velocity-Field ODE Flow (det(J) > 0 across 210-degree bends with unwrapped angles), Mean-Value-Coordinate (MVC) harmonic interior depth z(x), bounded-error O(1) Periodic RBF Field Folding, MVCC read-only Overlay_k ghost pass, and Nyquist Sub-Pixel SDF Atlas Fallback.
tags: [rfc-002, spec, stroke-field, v8.1, mo2d-field-gpu, wgsl, webgpu, se2-ode-flow, projective-segment, log-radius, mvcc, sdf, smin, rbf, field-folding, continuous-z, mvc-depth, nyquist, atlas, rendering]
status: draft
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-20T07:53:43Z" }
sources:
  - id: whitepaper-v8
    resource: ../whitepaper-v8.md
    title: "mo2d Technical Whitepaper v8.1 (Formally Verified & Falsification-Gated Edition)"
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

**Continuous Depth $z$ Sorting, Envelope Validity & MVC Interior Lifting**:
* **Canal-Surface Envelope Domain ($|dr/ds| < 1$)**: Single-parameter projection $\|\mathbf{x} - \mathbf{p}(u^*)\| - r(u^*)$ is exact under gentle taper ($|dr/ds| < 1$); steeper tapers use multi-sample canal-surface minimization.
* **Hard-Edge Occlusion & Closed-Loop Interior Depth**: Open strokes sort by $z(u^*)$. For filled closed loops $D(l)$, nearest-boundary $z(u^*)$ creates medial-axis depth jumps (falsified in `verify/falsify_continuous.ts` Gate 4A), so interior points evaluate smooth **Mean-Value-Coordinate (MVC) harmonic depth** $z_{\text{MVC}}(\mathbf{x}) \in C^\infty(D(l))$.
* **Smooth Liquid Fusion (`smin_liquid`)** smoothly interpolates both explicit stroke optical color (`ColorRGBA`) and continuous depth $z$ inside the contact bridge $|d_A - d_B| < k_{\text{blend}}$.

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

### 2.2 120Hz $SE(2)$ Velocity-Field ODE Flow (Verified Global Diffeomorphism, Zero Caustics)
**v3.1 Mathematical Fix (Falsification Gate 1A/1B)**: Pointwise Log-Euclidean twist blending $\exp(\sum_m w_m(\mathbf{x}_0)\xi_m)\mathbf{x}_0$ is **not** an ODE flow—its spatial weight gradient $\nabla w_m(\mathbf{x}_0)$ produces $\det(J) < 0$ fold-overs at $160^\circ$ bends and a branch-cut tear at $\pm\pi$. Instead, `mo2d-field-gpu` integrates a smooth **Stationary Velocity Field (Polyrigid) ODE** over pseudo-time $s \in [0, 1]$ with unwrapped angles $\theta_m \in \mathbb{R}$:

$$\frac{d\mathbf{x}}{ds} = \sum_m w_m\big(\mathbf{x}(s)\big)\,\big(\omega_m\,\mathbf{x}(s)^\perp + \mathbf{u}_m\big), \qquad \mathbf{x}(0) = \mathbf{x}_0, \quad \mathbf{x}_t = \mathbf{x}(1)$$

By Picard–Lindelöf uniqueness of smooth ODE flows, $\det(J) > 0$ holds globally (verified across 10,000 adversarial bends in $[-210^\circ, +210^\circ]$ via `verify/falsify_continuous.ts` using 16-step RK4 `se2_ode_flow_rk4` in `src/render/sdf_shader.wgsl.ts`).

### 2.3 Periodic Diffeomorphic RBF Field Folding (Bounded-Error $O(1)$ Inverse UV Sampling)
Whenever a loop's active Gaussian RBF warp count exceeds `MAX_ACTIVE_RBF_OPS = 16`, a GPU Compute pass folds the accumulated inverse warps into a persistent $32 \times 32$ `RG16F` bicubic displacement grid and resets `active_rbf_count = 0`. **Honesty Boundary**: folding is a bounded-error lossy approximation ($L_\infty \approx 5\times 10^{-3}$ in Gate 3B); exact undo across fold boundaries uses keyframe snapshots rather than algebraic inverse `-push`:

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
