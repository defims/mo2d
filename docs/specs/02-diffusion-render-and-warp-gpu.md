---
type: Design Document
title: "RFC-002: Bilateral Diffusion Curve Rendering, SceneTree Compositing & 16-Step RK4 SE(2) SVF WarpDAG GPU Pipeline"
description: GPU and CPU-oracle rendering specification — single-pass gradient brushstrokes, bilateral Diffusion Curves across shared-edge Faces, orthogonal clipFace & 4-state BlendMode compositing, and 16-step RK4 SE(2) SVF ODE flow over an acyclic WarpDAG.
tags: [rfc-002, v9.1, gpu, wgsl, diffusion-curves, sdf, blend-mode, clip-face, rk4, se2-ode-flow, warp-dag]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-26T14:58:58Z" }
sources:
  - id: whitepaper-v9
    resource: /whitepaper-v9.md
    title: "This bundle: Technical Whitepaper v9.1"
  - id: rfc-001
    resource: /specs/01-curve-complex-and-scene-layout.md
    title: "This bundle: RFC-001"
---

**English** | [简体中文](02-diffusion-render-and-warp-gpu.zh-CN.md)

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# RFC-002: Bilateral Diffusion Curve Rendering, `SceneTree` Compositing & 16-Step RK4 $SE(2)$ SVF `WarpDAG` GPU Pipeline

**Status:** Normative | **Continuous Gate:** `verify/falsify_continuous.ts`[^whitepaper-v9][^rfc-001]

---

## 1. End-to-End Frame Pipeline

Every frame executes in **three deterministic stages** with a CPU reference oracle matching GPU output within parity tolerances:

1. **Stage 1 — `WarpDAG` Deformation Evaluation (Compute)**: Traverse the acyclic `WarpDAG` in topological order; evaluate each `Matter` driver (`SphereRig`, `Skeleton`, `Stage3D`, `Timeline`, `Bitmap`) into velocity-field controls and integrate deformed `CurveComplex` vertices/control points via the **16-step RK4 $SE(2)$ SVF ODE flow**.
2. **Stage 2 — `CurveComplex` Tile-Culled Geometry & Diffusion Evaluation (Compute/Fragment)**: Bin active `CurveEdge`s and closed `Face`s into $16 \times 16$ screen tiles, render shared-edge `Face` fills (`Solid`, `DiffusionHarmonic`, or `MatterTexture`) with zero-gap boundary parity, and evaluate single-pass smooth gradient brushstrokes (`left == right`) or bilateral diffusion boundaries (`left != right`).
3. **Stage 3 — `SceneTree` Pre-Order Compositing**: Traverse `SceneNode`s structurally, applying orthogonal `clipFace` masks (`FaceId` winding/SDF coverage) and the 4-state `BlendMode` (`Normal | Multiply | Screen | Add`) with `opacity`. Heavy post-process filters (bloom, Gaussian blur, chromatic aberration) live strictly outside this core pipeline as optional downstream render extensions.

### 1.1 Single-Source WGSL Buffer ABI (`shaders/*.wgsl` / `crates/mo2d-gpu`)

Packed `#[repr(C)]` buffers in `crates/mo2d-gpu/src/gpu_v9.rs` mirror `shaders/{v9_warp_tile_compute,v9_diffusion_fragment}.wgsl` verbatim (CPU-only `topo_epoch` is **never** uploaded to GPU):

| WGSL / Rust Struct | Size | Role |
|---|---|---|
| `Uniforms` / `GpuUniformsV9` | 80 B | `viewport`, `params`, `bg`, `counts`, `tile_meta` |
| `SvfHandle` / `GpuSvfHandle` | 32 B | `center_sigma_omega`, `trans_weight_pad` |
| `CurveEdgeGpu` / `GpuCurveEdge` | 128 B | Inline `p0_p1`, `p2_w_r0`, `r1_r2_pad`, endpoint `left/right` RGBA, screen `bbox` |
| `FaceHeaderGpu` / `GpuFaceHeader` | 80 B | `poly_offset/len`, `fill_kind`, `solid_color`, `bbox`, `rest_bbox`, `tex_info` |
| `BoundarySampleGpu` / `GpuBoundarySample` | 32 B | Flattened `pos_soft_pad` and interior `color` for winding & MVC diffusion |
| `SceneCmdGpu` / `GpuSceneCmd` | 32 B | Pre-order `payload_kind`, `item_offset/count`, `blend_mode`, `clip_face_idx`, `opacity` |

Compute pass `cs_tile_bin_16x16` populates scalable multi-word `tile_bitmasks` (no 16-item cap); the fragment pass binds strictly 8 read-only storage buffers to stay within default WebGPU limits.

---

## 2. Single Continuous Deformation Operator: 16-Step RK4 $SE(2)$ SVF ODE Flow

Pointwise $SE(2)$ twist exponential blending (`se2_log` / `se2_exp_apply`, used in superseded v8.0) was mathematically falsified in `verify/falsify_continuous.ts` ($\det(J) = -2.0946 < 0$ fold at $160^\circ$ bends plus $\pm\pi$ branch cuts). mo2d standardizes **one continuous deformation operator** across skeletons, rigs, and bitmap cages:

- Each control bone/handle contributes a smooth spatial weight $w_i(\mathbf{x})$ and unwrapped angular/linear velocity $\mathbf{v}_i(\mathbf{x}) = \omega_i (\mathbf{x} - \mathbf{c}_i)^\perp + \mathbf{t}_i$.
- Integrating the autonomous Stationary Velocity Field $\dot{\mathbf{x}} = \sum_i \hat{w}_i(\mathbf{x})\mathbf{v}_i(\mathbf{x})$ over $\tau \in [0, 1]$ with **16-step classical RK4** (`h = 1/16`) yields a smooth diffeomorphism verified across 10,000 bend configurations in $[-210^\circ, +210^\circ]$ with $\min \det(J) > 0$ globally (`verify/falsify_continuous.ts`).

```wgsl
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
```

The fragment shader (`shaders/v9_diffusion_fragment.wgsl`) provides the exact inverse integrator `se2_ode_flow_rk4_inv` (`h = -1.0 / 16.0`) for inverse-warped `MatterTexture` sampling.

### Bounded-Error GPU Displacement Cache Disclosure
When a `WarpDAG` chain exceeds 16 active local influence handles per tile, the GPU may bake accumulated warp displacements into a $32 \times 32$ `RG16F` bicubic UV grid. Per Axiom 5, this cache is **explicitly disclosed as a bounded-error runtime acceleration stage** (`L_∞` error monitored in `verify/falsify_continuous.ts`), never a bit-exact reversible truth mutation.

---

## 3. Quadratic Rational Bézier Evaluation & Canal-Surface Validity

Given `CurveEdgeGpu` endpoints $\mathbf{P}_0, \mathbf{P}_2$, control point $\mathbf{P}_1$, and static `pos_weight` $w > 0$:

$$\mathbf{B}(u) = \frac{(1-u)^2 \mathbf{P}_0 + 2u(1-u) w \mathbf{P}_1 + u^2 \mathbf{P}_2}{(1-u)^2 + 2u(1-u) w + u^2}$$

- Because $w > 0$ statically (`PosWeight.always_pos`), the denominator is strictly positive on $[0, 1]$ and closed under `Stage3DMatter` perspective homographies (`projectPositiveWeight_exact`).
- **Canal-Surface Validity Domain**: For variable-width capsule strokes with physical radius $r(u) = r_{\text{unit}} e^{\rho(u)}$, non-degenerate envelope rendering holds whenever $|dr/ds| < 1$ (verified in `verify/falsify_continuous.ts`). Where $|dr/ds| \ge 1$, the renderer clamps to the convex hull of endpoint disks cleanly without cusp artifacts.

---

## 4. Shared-Edge `Face` Fill, Bilateral Diffusion Curves & Gradient Strokes

1. **Zero-Gap Shared-Edge Coverage**: Adjacent `Face`s evaluate coverage against the exact same deformed rational curve segment `edge_id` using opposite winding sign (`forward` vs `!forward`). Boundary pixel alpha sums cleanly to $1.0$ with zero background bleed.
2. **Single-Pass Gradient Brushstroke (`left_rgba == right_rgba`)**: Evaluates closest curve parameter $u^* \in [0, 1]$ and signed transverse ratio $v = d / r(u^*) \in [-1, 1]$ in a single fragment pass—producing smooth longitudinal and transverse color/opacity modulation with zero overlapping-stamp double-blending.
3. **Bilateral Diffusion Curve (`left_rgba != right_rgba`)**: Each `Face` with `FillStyle::DiffusionHarmonic` solves the boundary-value Laplace equation $\Delta C = 0$ inside the closed half-edge contour (evaluated via Mean Value Coordinates (MVC) for simple contours or multigrid Poisson/Jacobi relaxation in screen space), smoothly diffusing `left_rgba`/`right_rgba` across the face interior with controllable `softness`.
4. **Deformed Bitmap Fill (`FillStyle::MatterTexture`)**: Samples read-only `BitmapMatter` texture coordinates mapped from rest-pose `CurveComplex` coordinates through the inverse/cached `WarpDAG` displacement field.

---

## 5. `SceneTree` Compositing, Orthogonal `clipFace` & 4-State `BlendMode`

- **`clipFace : Option FaceId`**: Evaluated purely from the target closed `Face`'s interior coverage mask (never open edges, never physics colliders).
- **Minimal 4-State `BlendMode`** (linear premultiplied RGBA, source $S$, destination $D$, node opacity $\alpha \in [0, 1]$):
  - `Normal`: $S\alpha + D(1 - S_a \alpha)$
  - `Multiply`: $(S \cdot D)\alpha + S\alpha(1 - D_a) + D(1 - S_a\alpha)$
  - `Screen`: $(S + D - S \cdot D)\alpha + D(1 - \alpha)$
  - `Add`: $\min(1,\, S\alpha + D)$
- **Incremental Damage Rendering**: Following clean-room damage-tile design principles (see `docs/architecture.md`), $64 \times 32$ screen tiles track dirty bounding boxes from `Op` diffs so idle frames consume 0% GPU work and partial edits re-rasterize only affected tiles with byte-identical output to full renders.
