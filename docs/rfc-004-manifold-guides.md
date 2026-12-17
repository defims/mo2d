---
type: Reference
title: "RFC-004: 3D/4D Manifold Unfolding Control Loops & Spherical Fusion Spec"
description: Formal engineering and mathematical specification for 2D base-space controllers (SphericalCompassLoop, CyclicOrbitLoop, Manifold4DRig), four-pole RBF ellipsoidal coupling, dynamic Z-order rim occlusion, Hermite SDF 360 turnaround, and Rotor4D Clifford double-rotation.
tags: [rfc-004, manifold, so3, so4, rbf, sdf, wast]
status: draft
generated: { by: zcode-agent/gemini-4-hydrogen, at: "2026-12-17T07:58:06Z" }
sources:
  - id: rfc-004-spec
    resource: specs/04-manifold-guides-3d-4d.md
    title: RFC-004 Engineering & Mathematical Specification (docs/specs/04-manifold-guides-3d-4d.md)
  - id: whitepaper-v4
    resource: whitepaper-v4.md
    title: mo2d Technical Whitepaper v4.2
---

**English** | [简体中文](rfc-004-manifold-guides.zh-CN.md)

# RFC-004 Summary: 3D/4D Manifold Unfolding Control Loops & Spherical Fusion

> Full normative engineering specification: [`docs/specs/04-manifold-guides-3d-4d.md`](specs/04-manifold-guides-3d-4d.md)[^rfc-004-spec]. Kernel intrusion is **0** — implemented strictly with v4.2 standard seed loops, `WastFn` chips, Membrane Portal Pins, and 2D SDF fields[^whitepaper-v4].

## 1. Three 2D Base-Space Controllers ($\mathcal{B}^D$)

1. **`SphericalCompassLoop` ($SO(3)$)**: Rigid outer loop ($k=1.0$), orthogonal cross geodesics mapping $(u, v) \in [-1, 1]^2$ ($u^2+v^2 \le 1$), **double-buffered Verlet inertia cursor dot** $(\gamma_t, \gamma_{t-\Delta t})$ with soft centering spring damping for natural overshoot/breathing, and Membrane Portal Pins (`Pin_Out_Yaw` at $0^\circ$, `Pin_Out_Pitch` at $90^\circ$, and `Pin_Param_FoV` bottom arc-length wire tuning perspective factor $\eta_{\text{persp}} \in [0, 1]$).
2. **`CyclicOrbitLoop` ($S^1$ $360^\circ$ Turnaround)**: Closed circular angle track $\theta \in [0, 2\pi)$ with keyframe anchors and Hermite smoothstep $\alpha(\theta) = 3\tau^2 - 2\tau^3$ cross-topology SDF relay $d_{\text{active}} = (1-\alpha)d_{\text{front}} + \alpha d_{\text{back}}$.
3. **`Manifold4DRig` (3D $\times$ $w$ & `Rotor4D.wast`)**: Supports both compound 3D + 1D $w \in [0, 1]$ tensor-product phase interpolation $\Delta(u,v,w) = (1-w)\Delta_0(u,v) + w\Delta_1(u,v)$ and dual-compass 4-angle $(\theta_{xy}, \theta_{zw}, \theta_{xz}, \theta_{yw})$ $SO(4)$ Clifford double-rotation + stereographic projection of a 16-vertex / 32-edge 4D Tesseract.

## 2. Ellipsoidal Normal Recovery, 4-Pole RBF & Z-Order Flip

* **Ellipsoidal Normal**: $\tilde{z} = \sqrt{\max(0, 1 - \rho_{\text{depth}}(\tilde{x}^2 + \tilde{y}^2))}$ with spherical weights $w_x = \sin\theta\cos\phi / \sin\theta_{\max}$, $w_y = \sin\phi / \sin\phi_{\max}$ ($\theta_{\max}=\phi_{\max}=\pi/3$) over four poles ($\Delta_R, \Delta_L = \mathcal{M}_x(\Delta_R), \Delta_U, \Delta_D$), plus perspective bulge $\tilde{z}\cdot\eta_{\text{persp}}\cdot (R(\theta,\phi)\tilde{\mathbf{n}} - \tilde{\mathbf{n}})_{xy}$.
* **Dynamic `ZOrderDelta` & Membrane Clipping**: $Z(l_k \mid \theta, \phi) = \tilde{x}_k\sin\theta\cos\phi - \tilde{y}_k\sin\phi + \tilde{z}_k\cos\theta\cos\phi$ dynamically swaps `createdOrder` (flipping lateral ears behind/in front of `l_face` past $\sim 22^\circ$) while facial features clip inside the enclosing `l_face` Jordan Loop membrane.
* **Pure ABI Contract**: `SphericalGuide.wast` and `Rotor4D.wast` operate solely via `read_base_point`, `read_rbf_delta`, `emit_covariant_offset`, `emit_z_order_swap`, and `eval_manifold_step`.
