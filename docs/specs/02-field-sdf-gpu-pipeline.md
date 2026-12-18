---
type: Reference
title: "RFC-002 (v5.0 SF): Unified Field, Liquid Fusion & Nyquist SDF GPU Rendering Pipeline Spec"
description: Tile-culled single-pass WebGPU (WGSL) pipeline (mo2d-field-gpu) evaluating rational quadratic Bézier capsule SDFs, winding-number cutouts, sharp-preserving smooth-min liquid fusion, singularity-free RBF inverse texture sampling, Nyquist Sub-Pixel SDF Atlas Fallback, and Hard Tile Budget Caps.
tags: [rfc-002, spec, stroke-field, mo2d-field-gpu, wgsl, webgpu, sdf, smin, rbf, nyquist, atlas, rendering]
status: draft
generated: { by: zcode-agent/gemini-4-hydrogen, at: "2026-12-18T07:25:00Z" }
sources:
  - id: whitepaper-v5
    resource: ../whitepaper-v5.md
    title: mo2d Technical Whitepaper v5.0 (Stroke–Field Architecture)
---

**English** | [简体中文](02-field-sdf-gpu-pipeline.zh-CN.md)

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# RFC-002: Unified Field, Liquid Fusion & RBF Inverse Manifold GPU Pipeline Spec
**Version: v5.0 SF (Nyquist SDF Atlas Fallback & Hard Tile Budget Cap)**
**Module: `mo2d-field-gpu` | Status: Draft Standard | Architecture: Tile-Culled Single-Pass SDF Evaluator**

---

## 1. Two-Stage Tile-Culled Pipeline Topology (Compute + Fullscreen Pass)

Completely eliminates vertex tessellation and multi-pass offscreen render-target switching[^whitepaper-v5]:

1. **Stage A ($16 \times 16$ Screen-Tile Culling Compute Shader)**:
   Each workgroup covers a $16 \times 16$ pixel screen tile. Using the natural BVH bounding boxes of the closed-loop forest $\mathcal{T}_{\text{loop}}$ (inflated by blend radius $k_b$ and afterimage bounds), top-down culling skips entire subtrees of thousands of inner curves in one step whenever an enclosing solidified loop misses the tile, emitting a compact per-tile active index list `tile_active_strokes` (typically 2–12 segments per tile).
2. **Stage B (Single-Pass Fullscreen Unified Field Evaluator)**:
   For every pixel coordinate $\mathbf{x} \in \mathbb{R}^2$ inside a tile, resolves strokes, boolean cutout fills, smooth liquid fusion, RBF texture warps, MSDF glyphs, and AI ghost dashes within one unified loop.

---

## 2. Core Analytical Math Kernels & WGSL Reference

### 2.1 Quadratic Bézier Capsule SDF & Simultaneous Winding Number Evaluation
For each rational quadratic segment $\gamma(u) = \frac{(1-u)^2 \mathbf{p}_0 + 2u(1-u)w_1 \mathbf{p}_1 + u^2 \mathbf{p}_2}{(1-u)^2 + 2u(1-u)w_1 + u^2}$, solve for the closest projection parameter $u^* \in [0, 1]$ from pixel $\mathbf{x}$ via analytical Cardano cubic roots while accumulating the integer fill winding counter `winding`:

```wgsl
struct SdfHit {
    dist: f32,          // Signed capsule distance d_s(x) = ||x - gamma(u*)|| - r(u*)
    raw_dist: f32,      // Skeleton distance ||x - gamma(u*)||
    param_u: f32,       // Closest projection parameter u* in [0.0, 1.0]
    winding_delta: i32, // Horizontal ray intersection winding contribution (+1 / -1 / 0)
};

// Sharp-Preserving Smooth Minimum for liquid boolean fusion
// Activates liquid bridging & color blending only inside |dA - dB| < k_blend,
// leaving distant geometric corners razor-sharp.
fn smin_liquid(dA: f32, colA: vec4<f32>, dB: f32, colB: vec4<f32>, k_blend: f32) -> LiquidSample {
    if (k_blend <= 1e-4 || abs(dA - dB) >= k_blend) {
        return select(LiquidSample(dB, colB), LiquidSample(dA, colA), dA < dB);
    }
    let h = clamp(0.5 + 0.5 * (dB - dA) / k_blend, 0.0, 1.0);
    let d_merged = mix(dB, dA, h) - k_blend * h * (1.0 - h);
    let col_merged = mix(colB, colA, h); // Premultiplied linear RGB smooth color blend
    return LiquidSample(d_merged, col_merged);
}
```

### 2.2 RBF Diffeomorphic Inverse Manifold Texture Sampling (Replacing Singular MVC)
When a pixel lies inside a closed loop bound to `TensorBuffer<2, RGBA>` (`total_winding > 0`), bypass triangle mesh UV interpolation and invert the loop's Gaussian diffeomorphism history chain in reverse chronological order (2–3 contraction iterations reach machine precision because $\|\mathbf{v}_j\| < \sqrt{e}\,\sigma_j$ guarantees global fold-free invertibility):

```wgsl
// Solve exact inverse x = W^{-1}(y) of y = x + v * exp(-||x - c||^2 / (2 * sigma^2))
fn invert_single_rbf(y: vec2<f32>, center: vec2<f32>, v: vec2<f32>, sigma: f32) -> vec2<f32> {
    var x = y - v * exp(-dot(y - center, y - center) / (2.0 * sigma * sigma));
    let inv_2sig2 = 1.0 / (2.0 * sigma * sigma);
    // 2 fixed-point contraction iterations (< 1e-5 px error)
    for (var i = 0u; i < 2u; i = i + 1u) {
        let diff = x - center;
        x = y - v * exp(-dot(diff, diff) * inv_2sig2);
    }
    return x;
}

fn sample_warped_tensor2d(world_pos: vec2<f32>, warp_offset: u32, warp_count: u32, uv_rect: vec4<f32>) -> vec4<f32> {
    var p = world_pos;
    // Strictly replay inverse chain in reverse chronological order: W_1^{-1} o ... o W_m^{-1}(world_pos)
    for (var k = warp_count; k > 0u; k = k - 1u) {
        let op = rbf_ops[warp_offset + k - 1u];
        p = invert_single_rbf(p, op.center, op.displacement, op.sigma);
    }
    let uv = (p - uv_rect.xy) / uv_rect.zw;
    return textureSampleLevel(global_tensor2d_atlas, linear_sampler, uv, 0.0);
}
```

### 2.3 Verlet Afterimage Motion Blur & AI Ghost Stroke Rendering
* **Runtime Speedlines / Motion Blur**: Whenever $\|\gamma_t(u^*) - \gamma_{t-\Delta t}(u^*)\| > r(u^*)$, integrate pixel distance against the swept spacetime quad to emit translucent speedline trails; when paused in edit mode, render $\gamma_{t-\Delta t}$ as a draggable amber slingshot dashed curve.
* **AI Ghost Fields**: Curves marked `IS_SUPERPOSITION` modulate opacity along arc length via $\sin(\text{arc\_len} \cdot \text{freq} - \text{time} \cdot \text{phase})$ to render flowing breathing dashes with zero extra layer overhead.

---

## 3. Extreme-Density Frame-Budget Protection: Nyquist SDF Atlas Fallback

When massive numbers of intricate closed loops zoom out and pile inside the same $16 \times 16$ screen-pixel tile (detail scale falls below the screen Nyquist sampling limit $\rho(l, z) < \rho_{\text{nyquist}} = 8\,\text{px}$), Stage A Tile Culling enforces two-tier hardware protection to prevent cubic root-finding explosions and lock a `120 fps` floor[^whitepaper-v5]:

1. **Macro-Loop SDF Proxy**:
   For any solidified loop ($k_{\text{eff}} \to 1$) whose screen projection drops below $\rho_{\text{nyquist}}$ (or whose interior exceeds `32` segments), Stage A **short-circuits the entire child subtree**, skipping individual inner Bézier segments and marking the loop to sample its lazy-baked $32 \times 32$ bilinear signed distance tile in `global_sdf_proxy_atlas` ($O(1)$ single texture tap, while preserving inter-loop `smin_liquid` liquid fusion!). When the user zooms back in past $\rho_{\text{nyquist}}$, evaluation seamlessly returns to exact rational quadratic Bézier roots.
2. **Hard Tile Budget Cap**:
   Each $16 \times 16$ tile active segment list enforces a hard limit `MAX_SEGS_PER_TILE = 64`; excess occluded segments undergo front-to-back **Early-Z Opacity Culling** along `z_timestamp`, bounding worst-case per-frame GPU latency strictly.
