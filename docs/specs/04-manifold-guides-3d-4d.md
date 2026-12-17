---
type: Reference
title: "RFC-004: 3D/4D Manifold Unfolding Control Loops & Spherical Fusion Mathematical Specification"
description: Normative engineering and mathematical specification for 2D base-space controllers (SphericalCompassLoop, CyclicOrbitLoop, Manifold4DRig), four-pole RBF ellipsoidal coupling, perspective normal bulge, dynamic Z-order rim occlusion, Hermite 360° SDF relay, and Rotor4D Clifford double-rotation.
tags: [rfc-004, spec, manifold, so3, so4, rbf, sdf, wast]
status: draft
generated: { by: zcode-agent/gemini-4-hydrogen, at: "2026-12-17T07:57:19Z" }
sources:
  - id: whitepaper-v4
    resource: ../whitepaper-v4.md
    title: mo2d Technical Whitepaper v4.2 (2D Fiber-Bundle Atlas Axioms)
---

**English** | [简体中文](04-manifold-guides-3d-4d.zh-CN.md)

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# RFC-004: 3D/4D Manifold Unfolding Control Loops & Spherical Fusion Mathematical Specification
**Module: `genesis-seed-world / manifold-guides` | Status: Draft Standard | Kernel Intrusion: 0 (Standard Library Seeds + `WastFn`)**

---

## 1. Design Goals & Problem Statement

Human creators excel at drawing 2D vector keyframes from canonical perspectives (front face, profile, tilted upward/downward views), yet traditional 2D parametric deformation schemes (such as bilinear Cartesian grid interpolation) exhibit three fundamental mathematical flaws[^whitepaper-v4]:

1. **Diagonal Volume Collapse**: Superimposing horizontal $\Delta_{\text{yaw}}$ and vertical $\Delta_{\text{pitch}}$ linearly produces flattened shear distortion at $45^\circ$ oblique angles, violating the cosine foreshortening law of rigid spherical rotation.
2. **Missing Self-Occlusion & Depth Reversal**: Facial features fail to clip cleanly against the enclosing contour rim, and lateral features (ears, hair crests) fail to flip render order automatically as surface normals cross the silhouette horizon.
3. **Topological Lock-in Across Views**: Large-angle turnarounds beyond $\pm 90^\circ$ (e.g., front face to back head) cannot be expressed continuously on a single fixed-anchor mesh.

Without introducing any 3D vertex buffers or matrix rasterization pipelines into the `mo2d` kernel, this specification defines reusable **3D/4D Manifold Unfolding Control Seed Primitives** strictly in terms of v4.2 primitives: closed Jordan Loops, cursor dots, prototype RBF differential fields, stateless `WastFn` chips, and continuous 2D SDF liquid fields[^whitepaper-v4].

---

## 2. 2D Base Space Controllers ($\mathcal{B}^D$)

A higher-dimensional parameter base space $\mathcal{B}^D$ is materialized on the 2D canvas as three standardized solidified Jordan Loop families:

### 2.1 `SphericalCompassLoop` ($SO(3)$ Hemisphere / Facial Turnaround)
* **Geometric Construction**:
  * **Outer Boundary Ring**: A solidified Jordan Loop ($k = 1.0$) with radius $R_c$ serving as the domain boundary $\mathbb{D}^2 = \{ (u, v) \in [-1, 1]^2 \mid u^2 + v^2 \le 1 \}$.
  * **Orthogonal Cross Geodesics**: Two crossed centerlines (horizontal yaw axis $u \in [-1, 1]$, vertical pitch axis $v \in [-1, 1]$) plus a vertical meridian ellipse inside the disk.
  * **Double-Buffered Verlet Inertia Cursor Dot**: A movable internal cursor $(\gamma_t, \gamma_{t-\Delta t})$ clamped onto the unit disk $u^2 + v^2 \le 1$. Flicking the cursor injects momentum through $\gamma_t - \gamma_{t-\Delta t}$, damped by a soft centering spring/drag so it exhibits natural overshoot and breathing motion without hidden velocity registers.
  * **Membrane Portal Pins ($u^*$)**:
    * `Pin_Out_Yaw` at $0^\circ$ right rim ($u = +1, v = 0$): exports normalized horizontal yaw $u \in [-1, 1]$.
    * `Pin_Out_Pitch` at $90^\circ$ bottom/top rim ($u = 0, v = \pm 1$): exports normalized vertical pitch $v \in [-1, 1]$.
    * `Pin_Param_FoV` at the bottom rim: an external short arc-length wire whose length controls the perspective distortion factor $\eta_{\text{persp}} \in [0, 1]$.

### 2.2 `CyclicOrbitLoop` ($S^1$ Full $360^\circ$ Turnaround)
* **Geometric Construction**:
  * A closed circular track parameterizing angle $\theta \in [0, 2\pi)$ with $N$ topologically distinct keyframe anchor ticks $\{\theta_1, \dots, \theta_N\}$ (e.g., Front $0^\circ$, Right $90^\circ$, Back $180^\circ$, Left $270^\circ$).
  * Dragging the cursor along the ring drives continuous yaw $\theta$ and switches seamlessly across topologically incompatible front and back stroke clusters via Hermite SDF interpolation.

### 2.3 `Manifold4DRig` (3D $\times$ 4th-Dim $w$ Rail & 4D `Rotor4D.wast` Clifford Double-Rotation)
* **Variant A — Compound 3D + 1D Phase Rig**: Combines a `SphericalCompassLoop` $(u, v)$ with an auxiliary $w \in [0, 1]$ phase track (either outer ring or linear rail), performing tensor-product interpolation over 4D keyframe delta fields:
  $$\Delta(u, v, w) = (1 - w)\Delta_0(u, v) + w\Delta_1(u, v)$$
* **Variant B — Dual-Compass `Rotor4D.wast` Tesseract Eversion**: Couples two orthogonal 2D compass disks representing independent plane-rotation angle pairs $(\theta_{xy}, \theta_{zw})$ and $(\theta_{xz}, \theta_{yw})$ in $SO(4)$, driving Clifford double rotation and stereographic projection of a 16-vertex / 32-edge 4D hypercube (Tesseract) onto the 2D canvas.

---

## 3. `SphericalGuide.wast` Mathematical Formulation

Let a child stroke inside an atlas container `l_face` have centroid / rest-pose coordinates $(\tilde{x}, \tilde{y})$ normalized by the enclosing sphere radius $R_{\text{sphere}}$ so $\tilde{x}^2 + \tilde{y}^2 \le 1$ inside the contour.

### 3.1 Ellipsoidal Normal Recovery
Given depth bulge curvature $\rho_{\text{depth}} \in [0.2, 1.0]$ (default $0.85$), the virtual unit normal at rest coordinate $(\tilde{x}, \tilde{y})$ is:
$$\tilde{z} = \sqrt{\max\!\left(0,\; 1 - \rho_{\text{depth}}(\tilde{x}^2 + \tilde{y}^2)\right)}, \qquad \tilde{\mathbf{n}} = (\tilde{x}, \tilde{y}, \tilde{z})^\top$$

### 3.2 Four-Pole RBF Delta Fields & Spherical Coupling Weights
The atlas specifies four canonical pole deformation fields relative to the front rest pose $\mathcal{A}(S_0)$:
* $\Delta_R$: right-turn pole ($u = +1, v = 0$)
* $\Delta_L = \mathcal{M}_x(\Delta_R)$: left-turn mirror pole ($u = -1, v = 0$, symmetric mirror when omitted)
* $\Delta_U$: upward-pitch pole ($u = 0, v = -1$)
* $\Delta_D$: downward-pitch pole ($u = 0, v = +1$)

With maximum deflection angles $\theta_{\max} = \phi_{\max} = \pi / 3$, map disk coordinates $(u, v)$ to spherical angles $\theta = u \cdot \theta_{\max}$ and $\phi = v \cdot \phi_{\max}$. The non-collapsing spherical coupling weights are:
$$w_x = \sin\theta \cos\phi, \qquad w_y = \sin\phi$$
At any $(u, v)$, the horizontal and vertical pole contributions select $(\Delta_R, \Delta_L)$ by $\operatorname{sgn}(w_x)$ and $(\Delta_U, \Delta_D)$ by $\operatorname{sgn}(w_y)$:
$$\Delta_{\text{pole}}(\mathbf{x}_0; u, v) = |w_x| \cdot \Delta_{\operatorname{sgn}(w_x)}(\mathbf{x}_0) + |w_y| \cdot \Delta_{\operatorname{sgn}(w_y)}(\mathbf{x}_0)$$
Because $\cos\phi$ modulates $w_x$ along oblique pitch angles and exact pole coordinates yield $(|w_x|, |w_y|) = (\sin(\pi/3), 0)$ or $(0, \sin(\pi/3))$ (normalized by $\sin(\pi/3)$ so $(u=\pm 1, 0)$ and $(0, v=\pm 1)$ hit $100\%$ exact pole keyframes), diagonal $45^\circ$ motion preserves cranial volume without bilinear flattening.

### 3.3 Perspective Normal Bulge Compensation ($\eta_{\text{persp}}$)
Using the 3D rotation $R(\theta, \phi) = R_x(\phi) R_y(\theta)$ applied to the recovered normal $\tilde{\mathbf{n}}$:
$$\Delta_{\text{persp}}(\mathbf{x}_0; u, v) = \tilde{z} \cdot \eta_{\text{persp}} \cdot R_{\text{sphere}} \cdot \Big(R(\theta, \phi)\tilde{\mathbf{n}} - \tilde{\mathbf{n}}\Big)_{xy}$$
The final displaced 2D coordinate for node $\mathbf{x}_0$ is:
$$\mathbf{x}(u, v) = \mathbf{x}_0 + \Delta_{\text{pole}}(\mathbf{x}_0; u, v) + \Delta_{\text{persp}}(\mathbf{x}_0; u, v)$$

---

## 4. Dynamic Pseudo-Depth Sorting & Membrane Rim Clipping

For each child fiber stroke $l_k$ with rest centroid $(\tilde{x}_k, \tilde{y}_k, \tilde{z}_k)$, its view-space pseudo-depth is:
$$Z(l_k \mid \theta, \phi) = \tilde{x}_k \sin\theta \cos\phi - \tilde{y}_k \sin\phi + \tilde{z}_k \cos\theta \cos\phi$$

* **`ZOrderDelta` Dynamic Partial Order**: Sorting child strokes by ascending $Z(l_k \mid \theta, \phi)$ redistributes their pre-allocated `createdOrder` slots without mutating rest-pose topology. For lateral wings/ears (`ear_l`, `ear_r`) sitting slightly behind the contour plane ($\tilde{z}_{\text{ear}} \approx -0.37$, $\tilde{x}_{\text{ear}} \approx \pm 0.92$), rotating past $|\theta| \approx 22^\circ$ flips the trailing ear behind `l_face` while bringing the leading ear in front of `l_face`.
* **Jordan Loop Membrane Clipping**: Interior facial features (`eye_l`, `eye_r`, `nose`, `mouth`, `visor_crest`) clip cleanly against the deformed enclosing `l_face` contour loop (`ctx.clip('nonzero')` in Core 2) whenever rotation carries them across the silhouette rim.

---

## 5. Cross-Topology $360^\circ$ SDF Transition & 4D `Rotor4D.wast`

### 5.1 `CyclicOrbitLoop` Hermite SDF Relay
When $\theta \in [0, 2\pi)$ crosses the lateral seam into the rear hemisphere ($\cos\theta < 0$), define normalized transition parameter $\tau \in [0, 1]$ across the seam window $[\theta_a, \theta_b]$:
$$\alpha(\theta) = 3\tau^2 - 2\tau^3, \qquad d_{\text{active}}(\mathbf{p}) = (1 - \alpha(\theta))\,d_{\text{front}}(\mathbf{p}) + \alpha(\theta)\,d_{\text{back}}(\mathbf{p})$$
This continuously morphs incompatible front facial features into back hair/emblem SDFs without requiring identical anchor counts.

### 5.2 `Rotor4D.wast` Clifford Double Rotation & Stereographic Projection
For each 4D vertex $\mathbf{v} = (x, y, z, w) \in \{-1, +1\}^4$ of the 16-vertex / 32-edge Tesseract, apply the four planar rotations from $(\theta_{xy}, \theta_{zw})$ (Compass A) and $(\theta_{xz}, \theta_{yw})$ (Compass B):
$$(x', y') = R(\theta_{xy})(x, y), \qquad (z', w') = R(\theta_{zw})(z, w)$$
$$(x'', z'') = R(\theta_{xz})(x', z'), \qquad (y'', w'') = R(\theta_{yw})(y', w')$$
followed by 4D $\to$ 3D stereographic projection with camera distance $d_{\text{cam}} > 1.5$ and orthographic/weak-perspective 2D projection:
$$\mathbf{p}_{3D} = \frac{d_{\text{cam}}}{d_{\text{cam}} - w''}(x'', y'', z''), \qquad \mathbf{p}_{2D} = \frac{s}{1 - \eta_{\text{persp}} \cdot 0.25 \cdot p_z}(p_x, p_y)$$
Every edge connects two 4D vertices differing in Hamming distance $1$, yielding continuous inside-out 4D eversion strictly via 2D ribbon strokes.

---

## 6. Reference `WastFn` ABI Contract

Standard library `SphericalGuide.wast` and `Rotor4D.wast` modules expose pure stateless S-expression / WASM entrypoints:
* `read_base_point(loop_id) -> (u, v)` (or `(theta_xy, theta_zw, theta_xz, theta_yw)` for 4D)
* `read_rbf_delta(pole_id, node_idx) -> (dx, dy)`
* `emit_covariant_offset(stroke_id, node_idx, dx, dy)`
* `emit_z_order_swap(stroke_id, sorted_order)`
* `eval_manifold_step(bundle_state, dt) -> (displaced_nodes, z_orders, sdf_alpha)`
