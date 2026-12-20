---
type: Reference
title: "RFC-004 (v5.1 / v8.1 SF): 2D Manifold Field Controls — 3D FieldFn Lineart Projection & Deformable Reference Weight Field"
description: Unified v8.1 SF engineering specification combining forward 3D Read-Only Storage SSA FieldFn-to-Stroke projection (Project3DLineArt.wast with silhouette/crease extraction, analytic hidden-line removal, and Frenet Feature-Keyed CoW Soul Styling) with reverse deformable Reference Geometry Loop automatic weight distribution (ReferenceWeightField.wast) and continuous depth lifting push(dz).
tags: [rfc-004, spec, stroke-field, v8.1, mo2d-seeds, reference-geometry, weight-field, field-fn, project3dlineart, cow-styling, manifold, so3, so4, psd, sdf, wast]
status: draft
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-20T07:53:43Z" }
sources:
  - id: rfc-003
    resource: ./03-field-wast-abi.md
    title: RFC-003 (v3.1 / v8.1 SF) Unary FieldFn ABI & Read-Only Storage SSA Projection
---

**English** | [简体中文](04-field-manifold-3d-4d.zh-CN.md)

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# RFC-004: High-Dimensional Manifold Field Controls — 3D Tensor Lineart Projection & Deformable Reference Weight Field
**Version: v5.0 SF (Unified Forward 3D Tensor-to-Stroke Lineart + Reverse Deformable Reference Weight Field)**
**Module: `mo2d-seeds` | Depends on: `RFC-003 v5.0 SF` | Kernel Intrusion: 0**

---

## 1. Architectural Overview: Two Symmetric SF Paths to Command 3D/4D

Creators authoring 3D/4D motion on a 2D canvas face two fundamental challenges: **perspective distortion while roughing poses**, and **weight explosion / corrective-bone hell when blending multiple expressions and angles**.

Built directly on `RFC-003 v5.0 SF` Tensor-to-Stroke projection and zero-privilege-flag homoiconicity (zero `IS_GUIDE` bits), a single 2D manifold compass unifies two symmetric Stroke–Field pathways[^rfc-003]:

1. **Forward Dimensional-Reduction Path (3D Tensor $\to$ 2D Live `Stroke`s — Distortion-Free Guides & Stylized Lineart)**:
   Projects analytic 3D manifolds (Loomis head spheres, vanishing-point rays) or imported 3D model tensors (`.glb` meshes / 3D SDF grids) through `Project3DLineArt.wast` into first-class quadratic rational Bézier `Stroke`s. Creators may use them as distortion-free perspective guides OR directly **Copy-on-Write sculpt (`push` / `fork`)** hand-drawn brush accents onto them that rotate coherently in 3D.
2. **Reverse Dimensional-Lifting Path (2D Keyframe Diffs $\to$ Reference Weight Field $\to$ 3D/4D Motion — Beyond Live2D & Moho)**:
   Stores only minimal frame-0 differentials $\Delta_i = G_i - G_0$ for pure 2D hand-drawn views/expressions, while a **deformable closed Reference Geometry Loop $l_{\mathcal{M}}$** automatically derives normalized global blending weights $\mathbf{w}(\mathbf{u})$ from its boundary-SDF pseudo-height dome — eliminating manual weight tables, diagonal collapse, and layer-order conflicts.

---

## 2. Path A: 3D Tensor-to-Stroke Projection & Homoiconic Guides (`Project3DLineArt.wast`)

### 2.1 Two Standard 3D Geometric Sources
* **Intrinsic Analytic Manifolds (Zero External Bytes)**: Parameterized spherical latitude/longitude cages (Loomis head spheres), cylindrical shells, and multi-vanishing-point perspective ray bundles. Every 3D circle maps under 2D perspective projection to an exact **conic section** encoded as quadratic rational Bézier arcs ($w_1 = \cos(\Delta\varphi / 2)$).
* **External 3D Assets Encapsulated in Unary `FieldFn` (Read-Only Storage SSA, replacing legacy `TensorBuffer`)**:
  * Compact polygonal mesh streams (strongly typed `u32`-indexed read-only `vec4` arrays via `read_const_vec4` storing vertices, face normals, and Winged-Edge topology);
  * Continuous implicit 3D SDF voxel scalar fields (continuous `uvw` read-only sampling via `sample_const_lut`).

### 2.2 Pure Functional Feature Extraction & Hidden-Line Removal Pipeline
Given compass orientation $(u_{\text{yaw}}, v_{\text{pitch}}, w_{\text{roll}})$ and perspective wire $\eta_{\text{fov}}$, `Project3DLineArt.wast` executes three pure stages:

1. **Visual Feature Edge Filtering**:
   * **Silhouette Edges**: Adjacent faces whose normal-to-view dot products flip sign, $(\mathbf{n}_a \cdot \mathbf{v})(\mathbf{n}_b \cdot \mathbf{v}) \le 0$ (or 3D SDF zero-contour ridge $\{ \mathbf{X} \in \mathbb{R}^3 \mid F(\mathbf{X}) = 0 \land \nabla F(\mathbf{X}) \cdot \mathbf{v} = 0 \}$);
   * **Structural Crease & UV Parametric Guides**: Hard edges exceeding exposed threshold wire $\theta_{\text{crease}}$ plus marked surface principal curvature curves (cranial median, brow/nose latitudes, temporal cuts).
2. **Analytic Hidden-Line Removal**:
   Tests visibility along view rays to split/cull occluded back-side edges cleanly; when an optional exposed **X-ray back-face thickness wire** is extended, back-facing structure edges emit at low radius and reduced opacity instead of disappearing.
3. **Deterministic Feature-Key Binding & CoW Soul Composite**:
   Invokes `mo2d_field::emit_projected_stroke` with a stable edge/conic ID `feature_key: i64`.
   * **Zero-Flag Live Homoiconicity**: Projected strokes are ordinary `Stroke`s (`stroke_flags` stays strictly locked to the 2 pure geometry bits `IS_CLOSED | IS_CLIP`, with zero editor-privilege flags). They neither carry physics collision pins nor block real strokes; sliding `guideRadiusScale` to `0.0` vanishes guides cleanly for camera export, long-pressing `fork` promotes standalone thickened geometry, and dragging (`push`) directly on a projected curve injects Frenet-frame **CoW Soul Styling $\Delta_{\text{style}}(f_k)$** that rotates coherently across 3D angles and survives temporary back-face occlusion!

---

## 3. Path B: Deformable Reference Geometry Automatic Weight Field (`ReferenceWeightField.wast`)

When creators author rest pose $G_0$ and $M$ single-pose/single-expression differentials $\{\Delta_1, \dots, \Delta_M\}$ ($\Delta_i = G_i - G_0$), global blending is governed exclusively by deformable Reference Geometry Loop $l_{\mathcal{M}}$:

$$G(\mathbf{u}) = G_0 \oplus \sum_{i=1}^{M} \mathcal{W}_i\!\big(\mathbf{u} \;\big|\; l_{\mathcal{M}}, \{\mathbf{a}_k\}\big) \cdot \Delta_i$$

### 3.1 Boundary-SDF Pseudo-Height Dome (Reshape the Loop = Reshape Global Transition Law)
From interior clearance $\delta(\mathbf{x}) = -d_{l_{\mathcal{M}}}(\mathbf{x}) \ge 0$ and inscribed max radius $\delta_{\max}$, construct the 3D Reference Dome $\mathbf{S}_{\mathcal{M}}(\mathbf{x}) = \big(\tilde{x},\; \tilde{y},\; (\delta(\mathbf{x})/\delta_{\max})^{\gamma_{\text{profile}}}\big)$:
* **Round Circle ($l_{\mathcal{M}}$ round, $\gamma_{\text{profile}} = 0.5$)**: Recovers the upper hemisphere $S^2$, yielding exact $SO(3)$ cosine weights ($45^\circ$ oblique deflection converges to $(0.707, 0.707)$ with zero volume collapse).
* **Tall Ellipse (`push` circle narrower horizontally)**: Sharpens horizontal turn velocity while keeping pitch smooth.
* **Squircle / Rounded Square or Low $\gamma_{\text{profile}} \to 0.15$**: Flattens the interior front plateau and steepens the rim cliff, producing **anime snap turns** with zero code changes.

### 3.2 Geodesic Shepard-Voronoi Kernels & Conservation Laws
Projecting cursor $\mathbf{u}$, rest origin $\mathbf{a}_0 = \mathbf{o}$, and anchors $\mathbf{a}_i$ (whose stroke radii $r(\mathbf{a}_i)$ tune blend half-angles $\vartheta_i$) onto $\hat{\mathbf{s}}(\mathbf{x})$ gives:
1. **Competitive Simplex Domain (Pentagon Mood/Mouth Cages)**: Natural-neighbor partition $\mathcal{W}_i^{\text{simplex}} = \frac{\phi_i(\mathbf{u})}{\phi_0(\mathbf{u}) + \sum_{k=1}^M \phi_k(\mathbf{u})}$ guaranteeing $\sum_{i=1}^M \mathcal{W}_i \le 1$.
2. **Orthogonal Pole Domain (Yaw $\perp$ Pitch)**: Tangent projection guaranteeing 100% cardinal pole match and $\mathcal{W}_{\text{yaw}}^2 + \mathcal{W}_{\text{pitch}}^2 \le 1$.

### 3.3 Fractal Local-Before-Manifold Cascading, Direct `a_fix` PSD & Pairwise Z-Order
* **Local-Before-Manifold Composite**: Child expression differentials sum in local rest space ($\mathbf{x}_0 + \sum \mathcal{W}_m \Delta_{\text{expr}, m}$) before parent spherical diffeomorphism $\Phi_{\text{sphere}}$ warps and clips features against $\mathcal{D}(l_{\text{face}})$.
* **Direct Pose Sculpting (`a_fix`)**: Sculpting facial lines at any oblique angle spawns a cuttable miniature PSD residual anchor `a_fix` inside $l_{\mathcal{M}}$ with Gram-matrix exact solve across scattered poses (thickening widens reach; slashing splices it away).
* **Continuous Depth Lifting `push(dz)` (Replacing Legacy Pairwise `ZOrderDelta`)**: Surface normal inclination continuously emits Phase-1 Abelian depth shifts $\Delta z$ (e.g., smooth $\pm 22^\circ$ ear front/back swap with MVC harmonic interior lifting) without directed-cycle deadlocks, while `CyclicOrbitLoop` ($S^1$) and `Rotor4D.wast` ($SO(4)$ Clifford Tesseract eversion) handle $360^\circ$ cross-topology SDF interpolation and 4D hyperspace rotation.

---

## 4. Seamless Path A + Path B Co-Creation Workflow

1. **Stage 1 (Distortion-Free 3D Drafting & CoW Styling)**: Pull `@seed/guide_3d_projection_armature` (Loomis sphere or faceted mecha `.glb` tensor), orbit the compass, and either sketch features directly onto the sphere or CoW-sculpt stylized curves onto projected edges.
2. **Stage 2 (Extreme-Angle Snapshots)**: Rotate the same compass to profile/up poses to capture 2–3 differential snapshots $\Delta_i$ guided by exact 3D projection lines.
3. **Stage 3 (Pure-2D Hyper-Expressive Takeover)**: Keep the 3D lineart spine for crisp hard-surface rigs, or splice away the heavy 3D tensor and drive pure hand-drawn differentials through deformable `ReferenceWeightField.wast` loops — unlocking cartoon volume squash ($b = 1/a$), smooth-min SDF liquid morphs, and 4D eversions!

```wast
;; mo2d Standard Library (RFC-004 v5.0 SF): 3D Tensor Lineart & Analytic Conic Projector
(module $mo2d_project_3d_lineart
  (import "mo2d_stroke" "read_tensor_bytes"     (func $read_bytes       (param $h i32) (param $off i32) (param $dst i32) (param $len i32)))
  (import "mo2d_stroke" "read_sphere_pose"      (func $read_pose        (param $ref_loop_id i32) (result f32 f32 f32))) ;; yaw, pitch, fov
  (import "mo2d_field"  "emit_projected_stroke" (func $emit_proj_stroke (param $feature_key i64) (param $seg_ptr i32) (param $seg_count i32) (param $k f32)))

  (func (export "project_3d_lineart")
    (param $ref_loop_id i32)
    (param $tensor_handle i32)
    (param $guide_radius_scale f32)
    (param $xray_back_scale f32)
    ;; 1. Analytic conic cage OR Winged-Edge silhouette + crease filtering from tensor_handle
    ;; 2. Hidden-line visibility segmentation (or faded xray back-face strokes when xray_back_scale > 0)
    ;; 3. Emit deterministic feature_key strokes; kernel composites stored Frenet CoW Delta_style
  )
)
```
