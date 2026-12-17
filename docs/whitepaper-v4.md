---
type: Design Document
title: "mo2d Technical Whitepaper v4.2: 2D Fiber-Bundle Atlas & Full-Ecosystem Axiom Edition"
description: Authoritative v4.2 formal specification unifying mo2d around double-buffered stiffened ribbon strokes, 2D SDF Smooth-Min liquid fusion & cross-topology morphing, Membrane Locality & Portal Pins, binary collapse (TensorBuffer + WastFn), lossless two-state modern typography, singularity-free RBF inverse diffeomorphism, 2D Fiber-Bundle unfolding for 3D/4D manifolds, covariant editing, and 3-phase stratified commit.
tags: [whitepaper, v4.2, hypergraph, sdf, smooth-min, membrane-locality, rbf, typography, fiber-bundle, 3d-4d-atlas, wast, verlet, xpbd]
status: draft
generated: { by: zcode-agent/gemini-4-hydrogen, at: "2026-12-17T07:37:30Z" }
sources:
  - id: vision-doc
    resource: /vision.md
    title: "This bundle: Vision"
  - id: whitepaper-v3-doc
    resource: /whitepaper-v3.md
    title: "This bundle: Whitepaper v3.0 (superseded)"
---

**English** | [简体中文](whitepaper-v4.zh-CN.md)

# mo2d Technical Whitepaper v4.2: 2D Fiber-Bundle Atlas & Full-Ecosystem Axiom Edition

**Version:** v4.2 (2D Fiber-Bundle Unfolding Final Axiom Edition) | **Scope:** Formal Mathematical & System Architecture Specification

## Abstract

Traditional 2D and 3D creative engines remain trapped in a structural fracture separating data truth, visual rendering, imperative logic, physics state, and high-dimensional projection. Heavy property panels, layer trees, timelines, and mechanical orthographic tri-views erect high cognitive barriers for humans while opaque binary assets, hidden velocity registers, and pixel-level gaps block structured AI reasoning.

Building upon cognitive ergonomics, classical mechanics, diffeomorphic geometry, and category theory, **mo2d v4.2** establishes a zero-redundancy, singularity-free axiomatic closure that scales cleanly to 3D/4D manifold manipulation without leaving 2D[^vision-doc][^whitepaper-v3-doc]:

1. **Unique Substance**: No hidden scene graphs, 3D triangle meshes, layer panels, timelines, velocity registers, or stateful script VMs exist; the sole atomic entity is the double-buffered stiffened directed ribbon stroke $s = (\gamma_t, \gamma_{t-\Delta t}, r, k)$.
2. **Topology = Architecture, Membrane = Boundary**: Spatial containment, attachment, and geometric measures in $\mathbb{R}^2$ bijectively define the bootstrapped ECS hypergraph. Closed loop boundaries obey the **Membrane Locality Axiom**, forbidding scale-piercing long-range flying wires and eliminating ZUI spatial disorientation.
3. **Binary Primitive Collapse, Modern Typography & RBF Inverse Manifolds**: All high-density external resources collapse strictly into multi-dimensional sampling buffers (**`TensorBuffer<D, C>`**) and stateless pure functions (**`WastFn`**). Industrial typography (TTF/OTF/variable fonts/ligatures/Emoji) is handled losslessly via `TensorBuffer<1, u8>` + pure `WastFn` shaping + Copy-on-Write outline expansion. Image warping reuses edit-state Gaussian **RBF diffeomorphic inverse maps** that remain 100% smooth and fold-free inside strongly concave or holed loops.
4. **Native Vector Liquid Fusion & Higher-Dimensional Fiber-Bundle Unfolding**: Powered by continuous 2D SDFs, Smooth-Min boolean union (`smin`) and cross-topology distance field interpolation act as native loop operators. Without introducing 3D mesh primitives, **"2D cursor manipulation on base space + multi-view prototype-delta fibers + Lie-group manifold guide chips"** enables lossless full-turn 3D and 4D spatiotemporal morphing right inside the 2D canvas.
5. **Orthogonal Separation of Covariant Editing & Physics Momentum**: Under Position Verlet, the geometric difference $\gamma_t - \gamma_{t-\Delta t}$ losslessly encodes linear velocity, angular momentum, and jelly elasticity; **Covariant Editing** translates $(\gamma_t, \gamma_{t-\Delta t})$ symmetrically (zero false impulse), whereas **Contravariant Impulse** drags the translucent afterimage $\gamma_{t-\Delta t}$ directly to inject launch momentum.
6. **Unified WAST Kernel & Three-Phase Stratified Algebraic Reduction**: Visual rewrite rules $(L \Rightarrow R)$ compile directly into `WastFn` chips, and frame updates commit deterministically through an Abelian geometric phase, a join-semilattice growth phase, and an ordered manifold slicing + zero-element annihilation phase.

---

## 1. First Principles

1. **Medium Intuition (Lines & Continuous Fields)**: Directed curves with radius envelopes and their induced 2D signed distance fields unify human sketching directness, infinite vector sharpness, and liquid fusion.
2. **Cognitive Evolution (Draw–Copy Continuum & Observer Atlas)**: Non-empty **Genesis Seed World** ($\mathcal{U}_0 \neq \emptyset$) removes blank-canvas anxiety. Humans understand higher-dimensional objects not via Cartesian tri-views, but through **a sparse atlas of familiar 2D silhouette views + rotational kinematic intuition**.
3. **Human–AI Symmetry (Topology = Truth)**: 2D planar geometry itself is the single truth layer; human spatial gestures and AI symbolic diffs are algebraically isomorphic.
4. **Expressive Density Dualism (Visual Rules $\cong$ S-Expressions)**: Macroscopic rewrite pairs $(L \Rightarrow R)$ and dense S-expressions (`WastFn`)—including排版 shaping and Lie-group manifold guidance—are categorically equivalent and compile to one pure execution kernel.
5. **Lagrangian Gauge Invariance (Covariant Editing & Afterimage Momentum)**: Static sculpting is a reference-frame gauge transformation preserving $(\gamma_t - \gamma_{t-\Delta t})$; physics momentum lives exclusively in the double-buffer difference.
6. **Physical Locality (Membrane Relay & Stratified Algebra)**: Cross-scale interaction must relay explicitly through boundary membrane pins; continuous displacements and discrete cuts belong to distinct algebraic phases.

---

## 2. Ontology: Unique Substance Axiom

In $\mathbb{R}^2$, 3D meshes, sprites, DOM controls, timelines, and hidden buffers are abolished. The universe $\mathcal{U}$ consists solely of **Double-Buffered Stiffened Ribbon Strokes**:

$$s = (\gamma_t,\; \gamma_{t-\Delta t},\; r,\; k)$$

- **Current Trajectory $\gamma_t: [0,1] \to \mathbb{R}^2$**: Piecewise $C^1$ quadratic rational Bézier spline encoding lines, arcs, and conics analytically with causal orientation $u \in [0,1]$.
- **Afterimage Trajectory $\gamma_{t-\Delta t}: [0,1] \to \mathbb{R}^2$**: Prior-step snapshot ($\gamma_{t-\Delta t} \equiv \gamma_t$ when stationary).
- **Radius Envelope $r: [0,1] \to \mathbb{R}_{\ge 0}$**: Non-negative pressure half-width ($r > 0$ for standard strokes; $r \to \epsilon^+$ for pure fill-mold loops). Capsule SDF:

$$d_s(\mathbf{x}) = \min_{u \in [0,1]} \Big(\|\mathbf{x} - \gamma_t(u)\|_2 - r(u)\Big)$$

- **Semantic Stiffness $k \in [0,1]$**: Soft scribble/jelly ($k \to 0$) vs. structural wire/membrane ($k \to 1$, severed only by high-speed cross-cut).

---

## 3. Planar Arrangement, Liquid SDF Fusion & Membrane Locality

### 3.1 Topological Predicates & Smooth-Min Liquid Blend

1. **Jordan Loop**: $\|\gamma_t(1) - \gamma_t(0)\|_2 \le \max(\epsilon, \min(r(0), r(1)))$.
2. **Winding Domain ($W_L(\mathbf{x}) \in \mathbb{Z}$)**: Clockwise ($+1$) outer loops and counter-clockwise ($-1$) inner loops form exact hard-edge boolean unions and cutout holes ($W_L(\mathbf{x}) > 0$).
3. **Local Smooth-Min Liquid Boolean Fusion ($k_b \ge 0$)**: When an enclosing loop sets blend radius $k_b > 0$, child distance fields switch smoothly within $|d_A(\mathbf{x}) - d_B(\mathbf{x})| < k_b$ via:

$$d_{\text{blend}}(\mathbf{x}) = \min(d_A, d_B) - \frac{\max\big(0,\; k_b - |d_A(\mathbf{x}) - d_B(\mathbf{x})|\big)^2}{4k_b}$$

  Sharp corners outside the $k_b$ neighborhood keep 100% Bézier sharpness while contact zones form infinite-resolution liquid metaball bridges, smooth color blending, and unified collision boundaries. Arbitrary topologically distinct shapes morph seamlessly via $d(\mathbf{x}, \alpha) = (1 - \alpha) d_1(\mathbf{x}) + \alpha d_2(\mathbf{x})$.
4. **Endpoint Attachment ($\vdash$) & Direct Nesting ($\sqsubset_1$)**: Attachment $d_{s_b}(\gamma_{a,t}(\tau)) \le 0$ ($\tau \in \{0,1\}$) and direct containment without intermediate loops build the strict fractal forest $\mathcal{T}_{\text{loop}}$.

### 3.2 Membrane Locality Axiom

- **No Cross-Membrane Long-Range Wires**: A connecting wire's endpoints may only attach to sibling strokes inside the same immediate parent loop $l_p$, or to $l_p$'s inner wall.
- **Membrane Portal Pins ($u^* \in [0,1]$)**: Attaching an internal child wire to enclosing loop $l$'s inner wall at parameter $u^*$ automatically materializes an exterior **Membrane Portal Pin** on $l$'s outer boundary at $u^*$, relaying cross-scale signals cleanly without visual spaghetti.

---

## 4. Fractal Solidification, Binary Primitives, Typography, RBF & 2D Atlas for 3D/4D Manifolds

### 4.1 Scale-Dependent Stiffness Lock

At viewport zoom $z$ and screen scale $\rho(l, z) = z\sqrt{\mu(\mathcal{D}(l))}$:

$$k_{\text{eff}}(s \mid z) = 1 - (1 - k_s)\,\sigma\!\left(\frac{\rho(l, z) - \rho_{\text{th}}}{\epsilon}\right)$$

### 4.2 Binary External Primitives

Hardcoded media variants collapse into two external primitives:
1. **`TensorBuffer<D, C>`** ($\mathcal{F}: [0,1]^D \to \mathbb{R}^C$): `D=1` (Audio PCM wave / raw `.ttf`/`.otf` font tables), `D=2` (RGBA bitmap textures), `D=3` (video spatiotemporal volumes).
2. **`WastFn`**: Stateless pure S-expression / Wasm function encapsulating arithmetic, OpenType shaping, higher-dimensional Lie-group manifold guidance, `(L => R)` rewrite rules, and `EffectDelta` emission.

### 4.3 Lossless Two-State Modern Typography

- **Macro Shaping / MSDF State**: Binary font tables (`TensorBuffer<1, u8>`) feed a pure `WastFn` shaper driven by a baseline stroke and variable-font axis parameter wires (`wght`, `slnt`), rendering crisp MSDF text inside the loop.
- **On-Demand Copy-on-Write Outline Expansion**: Zooming into or slicing/morphing individual glyphs expands them lazily into standard quadratic Bézier Jordan loops $\mathcal{D}(L)$.

### 4.4 Singularity-Free RBF Inverse Diffeomorphism Image Warp

For `TensorBuffer<2, RGBA>` image loops, edit-state Gaussian RBF displacements $\mathcal{W}_j(\mathbf{x}) = \mathbf{x} + \mathbf{v}_j \exp(-\|\mathbf{x} - \mathbf{p}_j\|^2 / 2\sigma_j^2)$ enforce $\|\mathbf{v}_j\| < \sqrt{e}\,\sigma_j$ so $\det(J_{\mathcal{W}_j}) > 0$ everywhere, yielding fold-free inverse texture sampling inside arbitrary concave or holed loops.

### 4.5 2D Fiber-Bundle Unfolding for 3D/4D Manifolds (2D Atlas for 3D/4D Manifolds)

mo2d proves that **continuous $2+D$-dimensional manifolds require zero 3D vertex meshes or projection matrices in the kernel**. By differential geometry's **Fiber Bundle & Local Atlas** construction:

$$\mathcal{M}^{2+D} \cong \mathcal{B}^D \times_{\mathfrak{g}} \mathcal{A}(S_0)$$

- **2D Unfolded Base Space $\mathcal{B}^D$**: Higher-dimensional degrees of freedom unfold onto the canvas as directly graspable **manipulation track loops** — e.g., an orthogonal cross-arc **spherical compass ring** $(u_{\text{yaw}}, u_{\text{pitch}}) \in [-1, 1]^2$ plus an outer fourth-dimensional **time/morph phase arc** $u_w \in [0, 1]$.
- **Multi-View Prototype-Delta Fibers $\mathcal{A}(S_0) \oplus \Delta_k$**: Humans or AI sculpt only a small set of intuitive 2D keyframe views (canonical front view $S_0$, right-profile delta $\Delta_{\text{right}}$, upward-tilt delta $\Delta_{\text{up}}$) at key compass anchors via `Fork + Morph`.
- **Lie-Group Manifold Guide Kernel (`WastFn`)**: Built-in `SO(3)` spherical geodesic or `SO(4)` spinor `WastFn` guide chips read the compass cursor, nonlinearly couple each view's RBF diffeomorphic vector field along spherical geodesics (eliminating bilinear collapse at $45^\circ$ oblique angles), flip z-depth occlusion dynamically via creation-order partial order $\prec$ and loop membrane clipping, and smoothly cross into SDF distance-field interpolation when traversing topological singularities (front-to-back head turn).

---

## 5. Covariant Editing, Contravariant Impulse & Five Modeless Operators

Starting from a non-empty **Genesis Seed World** ($\mathcal{U}_0 \neq \emptyset$):
- **Covariant Edit**: Translating or sculpting solid strokes $(\gamma_t, \gamma_{t-\Delta t}) \mapsto (\mathcal{W}(\gamma_t), \mathcal{W}(\gamma_{t-\Delta t}))$ preserves $\gamma_t - \gamma_{t-\Delta t}$ with zero false momentum explosion.
- **Contravariant Impulse**: Dragging the translucent afterimage $\gamma_{t-\Delta t}$ directly injects slingshot linear velocity and angular momentum.
- **Five Orthogonal Operators**: `Inject`, `Fork`, `Morph`, `Splice`, and `Collapse`.

---

## 6. Visual Rewrite Rules, Verlet/XPBD & Three-Phase Stratified Commit

- **Visual Rewrite Rules $(l_L \xrightarrow{s_{\Rightarrow}} l_R)$**: Compile directly into pure `WastFn` trigger/emission chips.
- **Time-Corrected Position Verlet & XPBD**:

$$\tilde{\gamma}_{t+\Delta t_i}(u) = \gamma_t(u) + \big(\gamma_t(u) - \gamma_{t-\Delta t_{i-1}}(u)\big)\frac{\Delta t_i}{\Delta t_{i-1}} + \mathbf{a}_t(u)\cdot\frac{\Delta t_i + \Delta t_{i-1}}{2}\Delta t_i$$

- **Three-Phase Stratified Commit**:
  1. **Phase 1 (Abelian Group Geometry)**: Force impulses, covariant/contravariant deltas, Verlet integration, and XPBD relaxation.
  2. **Phase 2 (Join-Semilattice Growth)**: ACI union of `Inject`, `Fork`, welds, portal pins, and on-demand glyph shell expansion.
  3. **Phase 3 (Ordered Manifold Slicing & Zero-Element Annihilation)**: Deletions absorb local pending edits ($0 \otimes \delta = 0$); multi-cut splits execute strictly in descending parameter order $1 > u_{(m)} > \dots > u_{(1)} > 0$.

---

## 7. Minimal Four-Core Reference Architecture

1. **Core 1 — Verlet-Delta Arrangement Store**: Double-buffered spline pool, $\mathcal{T}_{\text{loop}}$ Membrane Portal Pins, fiber-bundle base space descriptors, BVH, and Prototype Delta DAG.
2. **Core 2 — Unified SDF, Smooth-Blend & RBF GPU Pipeline**: Single-pass 16×16 tile-culled shader (WGSL / analytical Canvas2D fallback) evaluating quadratic Bézier capsule SDFs, corner-preserving `smin` liquid fusion, winding cutouts, MSDF text, RBF inverse warps, `SO(3)`/`SO(4)` atlas compasses, afterimage streaks, and AI ghost proposals.
3. **Core 3 — Unified WAST Effect & Stratified Reducer**: `(L => R)` compiler, font shaper, `SO(3)`/`SO(4)` Lie-group manifold guide evaluation, flattened `WastFn` evaluation, spatial Algebraic Effect routing, XPBD relaxation, and 3-Phase Stratified Commit.
4. **Core 4 — 1D-Tensor Cursor Audio DSP**: Lock-free arc-length cursor resampling over `TensorBuffer<1, f32>` and curvature-driven oscillators.
