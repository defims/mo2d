---
type: Design Document
title: "mo2d Technical Whitepaper v4.4: Universal Field-Guide & GPU-Resident Heterogeneous Kernel Edition"
description: Authoritative v4.4 formal specification unifying mo2d around double-buffered stiffened ribbon strokes, the Universal Field-Guide Frame Axiom, 2D SDF Smooth-Min liquid fusion, Membrane Locality, binary collapse (TensorBuffer + WastFn), singularity-free RBF inverse diffeomorphism, covariant editing, 3-phase stratified commit, and the v4.4 CPU Lineage-Bucketed Flat SoA + GPU-Resident Compute/Nyquist SDF Four-Core Pipeline.
tags: [whitepaper, v4.4, field-guide, lineage-bucket, gpu-resident, nyquist-sdf, dual-target, hypergraph, sdf, smooth-min, membrane-locality, rbf, typography, fiber-bundle, 3d-4d-atlas, wast, verlet, xpbd]
status: deprecated
generated: { by: zcode-agent/gemini-4-hydrogen, at: "2026-12-18T07:25:00Z" }
sources:
  - id: vision-doc
    resource: /vision.md
    title: "This bundle: Vision"
  - id: whitepaper-v3-doc
    resource: /whitepaper-v3.md
    title: "This bundle: Whitepaper v3.0 (superseded)"
---

**English** *(archived primary — Chinese twin retired to reduce archive maintenance overhead)*

# mo2d Technical Whitepaper v4.4: Universal Field-Guide & GPU-Resident Heterogeneous Kernel Edition

**Version:** v4.4 (Hardware-Coordinated Heterogeneous Four-Core Edition) | **Scope:** Formal Mathematical & System Architecture Specification

## Abstract

Traditional 2D and 3D creative engines remain trapped in a structural fracture separating data truth, visual rendering, imperative logic, physics state, and high-dimensional projection. Heavy property panels, layer trees, timelines, and mechanical orthographic tri-views erect high cognitive barriers for humans while opaque binary assets, hidden velocity registers, and pixel-level gaps block structured AI reasoning.

Building upon cognitive ergonomics, classical mechanics, differential geometry, and category theory, **mo2d v4.3** achieves grand mathematical convergence through the **Universal Field-Guide Frame Axiom**—unifying typography baselines, 2D curve-bone skinning, 3D projection armatures, deformable reference weight loops, curved physics force streamlines, RBF image warp handles, and audio pitch/amplitude envelopes under a single mechanism[^vision-doc][^whitepaper-v3-doc]:

1. **Unique Substance & Zero Privilege Flags**: No hidden scene graphs, 3D triangle meshes, layer panels, timelines, velocity registers, or editor-only state bits (`IS_GUIDE` / `IS_EDITOR_ONLY`) exist; the sole atomic entity is the double-buffered stiffened directed ribbon stroke $s = (\gamma_t, \gamma_{t-\Delta t}, r, k)$ with only 3 pure topological flags (`IS_CLOSED_LOOP | CLIP_CHILDREN | IS_SUPERPOSITION`).
2. **Universal Field-Guide Frame Axiom**: Every directed stroke $s_g = (\gamma_g, r_g, k_g)$ induces a continuous Frenet-SDF control field $\mathcal{F}_{s_g}$ via its capsule radius $r_g(u)$ and tangent-normal frame $(\mathbf{T}_g(u), \mathbf{N}_g(u))$. Forwardly, $\mathcal{F}_{s_g}$ drives ribbon skinning, curved MSDF glyph flow, 3D projection lineart, curved wind/gravity streamlines, and audio pitch/gain synthesis; inversely, directly dragging any projected guide line solves parameter deltas right under the fingertip (Homoiconic Live World).
3. **Topology = Architecture, Membrane = Boundary**: Spatial containment, attachment, and geometric measures in $\mathbb{R}^2$ bijectively define the bootstrapped ECS hypergraph. Closed loop boundaries obey the **Membrane Locality Axiom**, relaying cross-scale signals explicitly through **Membrane Portal Pins ($u^*$)**.
4. **Binary Primitive Collapse, Two-State Typography & CoW Style Inheritance**: High-density media collapse into **`TensorBuffer<D, C>`** and stateless pure **`WastFn`**. Modern fonts shape losslessly along curved baseline/topline guides with lazy Copy-on-Write outline expansion; 3D/tensor projections preserve hand-drawn **Frenet CoW soul deltas $\Delta_{\text{style}}(f_k)$** across rotations and occlusions.
5. **Native Vector Liquid Fusion & 2D Atlas Unfolding**: Continuous 2D SDFs power corner-preserving Smooth-Min (`smin`) liquid fusion, singularity-free Gaussian **RBF inverse diffeomorphisms** ($\det J > 0$), and **deformable reference-geometry weight fields** ($\mathcal{M}^{2+D} \cong \mathcal{B}^D \times_{\mathfrak{g}} \mathcal{A}(S_0)$) for full-turn 3D and 4D manifolds in 2D.
6. **Orthogonal Separation of Covariant Editing & Physics Momentum + Three-Phase Commit**: Covariant edits translate $(\gamma_t, \gamma_{t-\Delta t})$ symmetrically; dragging $\gamma_{t-\Delta t}$ injects contravariant slingshot impulse; frame updates commit deterministically via Abelian geometry, join-semilattice growth, and ordered manifold slicing + zero-element annihilation.

---

## 1. First Principles

1. **Medium Intuition (Lines & Continuous Fields)**: Directed curves with radius envelopes and their induced 2D signed distance fields unify human sketching directness, vector sharpness, liquid fusion, and continuous control fields.
2. **Cognitive Evolution (Draw–Copy Continuum & Observer Atlas)**: Non-empty **Genesis Seed World** ($\mathcal{U}_0 \neq \emptyset$) removes blank-canvas anxiety. Humans perceive higher dimensions through **a sparse atlas of familiar 2D silhouette views + direct manipulation on projected guide arcs**.
3. **Human–AI Symmetry (Topology = Truth)**: 2D planar geometry itself is the single truth layer; human spatial gestures and AI symbolic diffs are algebraically isomorphic.
4. **Expressive Density Dualism (Visual Rules $\cong$ S-Expressions)**: Macroscopic rewrite pairs $(L \Rightarrow R)$ and dense S-expressions (`WastFn`) compile to one pure functional execution kernel.
5. **Lagrangian Gauge Invariance (Covariant Editing & Afterimage Momentum)**: Static sculpting is a reference-frame gauge transformation preserving $(\gamma_t - \gamma_{t-\Delta t})$; physics momentum lives exclusively in the double-buffer difference.
6. **Physical Locality (Membrane Relay & Stratified Algebra)**: Cross-scale interaction relays explicitly through boundary membrane pins; continuous displacements and discrete cuts belong to distinct algebraic phases.

---

## 2. Ontology: Unique Substance Axiom

In $\mathbb{R}^2$, 3D meshes, sprites, DOM controls, timelines, editor-state flags, and hidden buffers are abolished. The universe $\mathcal{U}$ consists solely of **Double-Buffered Stiffened Ribbon Strokes**:

$$s = (\gamma_t,\; \gamma_{t-\Delta t},\; r,\; k)$$

- **Current Trajectory $\gamma_t: [0,1] \to \mathbb{R}^2$**: Piecewise $C^1$ quadratic rational Bézier spline encoding lines, arcs, and conics analytically with causal orientation $u \in [0,1]$.
- **Afterimage Trajectory $\gamma_{t-\Delta t}: [0,1] \to \mathbb{R}^2$**: Prior-step snapshot ($\gamma_{t-\Delta t} \equiv \gamma_t$ when stationary).
- **Radius Envelope $r: [0,1] \to \mathbb{R}_{\ge 0}$**: Non-negative pressure half-width ($r > 0$ for standard strokes; $r \to \epsilon^+$ for pure contour molds). Capsule SDF:

$$d_s(\mathbf{x}) = \min_{u \in [0,1]} \Big(\|\mathbf{x} - \gamma_t(u)\|_2 - r(u)\Big)$$

- **Semantic Stiffness $k \in [0,1]$**: Soft scribble/jelly/ribbon ($k \to 0$) vs. structural wire/bone/membrane ($k \to 1$, severed only by high-speed cross-cut).
- **Topological Flags**: Locked strictly to `IS_CLOSED_LOOP | CLIP_CHILDREN | IS_SUPERPOSITION`; zero editor privilege bits.

---

## 3. Universal Field-Guide Frame Axiom

Previously separate rigging and media mechanisms—typography baselines, 2D curve-bone skinning, 3D analytic conic crosshairs, deformable reference loops, RBF image pins, audio envelopes, and physical wind/gravity vectors—collapse into a single bidirectional operator:

$$\mathcal{F}_{s_g}(\mathbf{x}) = \Big(u^*,\; d_{s_g}(\mathbf{x}),\; \mathbf{T}_g(u^*),\; \mathbf{N}_g(u^*),\; r_g(u^*)\Big), \qquad u^* = \arg\min_{u \in [0,1]} \|\mathbf{x} - \gamma_g(u)\|_2$$

### 3.1 Forward Field Transport (One Mechanism, Six Modalities)

1. **Curve-Bone Skinning (`@seed/binder_universal_field_guide`)**: High-stiffness guide strokes ($k_g \to 1$) act as curved bones; pinching `r_g(u)` adjusts capsule attraction weights $w_j(\mathbf{x}_0) \propto \max(0, 1 - d_{s_{g,j}}(\mathbf{x}_0)/R_{\text{eff}})$ with zero mesh painting, and Frenet frames $(\mathbf{T}_g, \mathbf{N}_g)$ deform attached child strokes without candy-wrapper collapse while low-stiffness siblings ($k < 0.4$) follow via Verlet inertia.
2. **Curved Force Streamlines (`@seed/env_force_streamline`)**: An interior directed stroke $s_{\text{force}}$ inside an environment loop induces a continuous tangent-aligned acceleration field $\mathbf{a}(\mathbf{x}) = \alpha(L_g)\,\mathbf{T}_g(u^*) + \beta\,(\gamma_g(u^*) - \mathbf{x})$: straight downward gives gravity, shrinking to a point ($L_g < 14\,\text{px}$) yields zero-g, and bending into an S-curve creates a live swirling wind tunnel.
3. **Curved Baseline & Topline Typography (`@seed/text_shaper_flow`)**: A `TensorBuffer<1, u8>` font loop maps each glyph along $\gamma_{\text{base}}(u)$ rotated to $\mathbf{T}_{\text{base}}(u)$ and vertically scaled by the distance to an optional topline guide $\gamma_{\text{top}}(u)$, supporting lazy Copy-on-Write outline expansion.
4. **Pitch & Amplitude Envelope Synthesis (`@seed/synth_pitch_envelope`)**: A `TensorBuffer<1, f32>` audio loop reads frequency from guide elevation $(y_c - \gamma_{g,y}(u_{\text{cur}}))$ and oscillator gain from capsule width $r_g(u_{\text{cur}})$.
5. **3D Analytic Conic & Lineart Projection (`@seed/guide_3d_projection_armature`)**: Projected 3D meridians, Loomis crosshairs, and perspective horizon/vanishing rays are ordinary strokes driven by `AnalyticConicProjector.wast` and `Project3DLineArt.wast`, preserving hand-drawn **Frenet CoW soul deltas $\Delta_{\text{style}}(f_k)$** under arbitrary rotation.
6. **Singularity-Free RBF Texture Warp**: Dragging guide strokes inside `TensorBuffer<2, RGBA>` loops accumulates bounded Gaussian RBF displacements ($\|\mathbf{v}_j\| < \sqrt{e}\,\sigma_j \implies \det J > 0$) for fold-free inverse sampling.

### 3.2 Inverse Direct Guide Manipulation (Zero-Widget Live World)

Every field-generating guide stroke is simultaneously a live direct-manipulation handle:
- Grabbing and dragging a 3D projected meridian or Loomis brow arc directly solves inverse spherical increments $(\Delta u_{\text{yaw}}, \Delta u_{\text{pitch}})$ under the fingertip, rotating the entire 3D head and its bound facial lines smoothly.
- Bending a wind streamline, text baseline/topline, bone spine, or audio envelope stroke updates the live field instantaneously without toggling between "Edit Mode" and "Play Mode" (holding stationary for $0.32\,\text{s}$ still triggers `Hold-to-Fork` branch cloning).

---

## 4. Planar Arrangement, Liquid SDF Fusion & Membrane Locality

1. **Jordan Loop & Winding Domain ($W_L(\mathbf{x}) \in \mathbb{Z}$)**: Closed loops ($\|\gamma_t(1) - \gamma_t(0)\| \le \max(\epsilon, \min(r(0), r(1)))$) produce exact hard-edge boolean unions and cutout holes via winding parity.
2. **Corner-Preserving Smooth-Min Liquid Fusion ($k_b \ge 0$)**: Within $|d_A(\mathbf{x}) - d_B(\mathbf{x})| < k_b$, child SDFs blend smoothly via:

$$d_{\text{blend}}(\mathbf{x}) = \min(d_A, d_B) - \frac{\max\big(0,\; k_b - |d_A(\mathbf{x}) - d_B(\mathbf{x})|\big)^2}{4k_b}$$

3. **Membrane Locality & Portal Pins ($u^* \in [0,1]$)**: Wires never cross loop walls unchecked; welding a child wire to enclosing loop $l$'s inner wall at $u^*$ materializes an exterior **Membrane Portal Pin** at $u^*$ for cross-scale signal routing.
4. **Scale-Dependent Stiffness Lock**: $k_{\text{eff}}(s \mid z) = 1 - (1 - k_s)\,\sigma((\rho(l, z) - \rho_{\text{th}})/\epsilon)$ locks tiny macro components rigidly while keeping zoomed-in details malleable.

---

## 5. Binary Collapse, Deformable Reference Manifolds & Five Operators

1. **Binary Primitive Collapse**: External assets reduce strictly to `TensorBuffer<D, C>` (`D=1` audio/TTF, `D=2` RGBA, `D=3` video) and pure stateless `WastFn` chips (`SO(3)`, `SO(4)`, `ReferenceWeightField`, `CurveSkinning`, `AnalyticConicProjector`, `Project3DLineArt`).
2. **Deformable Reference-Geometry Weight Fields (`@seed/rig_deformable_ref_weights`)**: Instead of blind linear additive Smart Bones, any deformable 2D reference contour $l_{\mathcal{M}}$ (sphere, cylinder, polygonal simplex cage, or comic superellipse) induces a normalized geodesic Shepard-Voronoi weight field $w_i$ over prototype deltas $\Delta_i = G_i - G_0$ with automatic `a_fix` PSD residual pinning.
3. **Covariant Edit vs. Contravariant Impulse & Five Orthogonal Operators**: Static sculpting preserves $(\gamma_t - \gamma_{t-\Delta t})$; dragging $\gamma_{t-\Delta t}$ injects slingshot momentum; `Inject`, `Fork`, `Morph`, `Splice`, and `Collapse` span all human and AI authoring gestures.

---

## 6. Visual Rewrite Rules, Verlet/XPBD & Three-Phase Stratified Commit

- **Visual Rewrite Rules $(l_L \xrightarrow{s_{\Rightarrow}} l_R)$**: Compile directly into pure `WastFn` trigger/emission chips (`@seed/rule_visual_rewrite`).
- **Time-Corrected Position Verlet & XPBD**:

$$\tilde{\gamma}_{t+\Delta t_i}(u) = \gamma_t(u) + \big(\gamma_t(u) - \gamma_{t-\Delta t_{i-1}}(u)\big)\frac{\Delta t_i}{\Delta t_{i-1}} + \mathbf{a}_t(u)\cdot\frac{\Delta t_i + \Delta t_{i-1}}{2}\Delta t_i$$

- **Three-Phase Stratified Commit**:
  1. **Phase 1 (Abelian Group Geometry)**: Streamline forces, covariant/contravariant deltas, Verlet integration, and XPBD arc-length/contact relaxation.
  2. **Phase 2 (Join-Semilattice Growth)**: ACI union of `Inject`, `Fork`, welds, portal pins, and on-demand glyph shell expansion.
  3. **Phase 3 (Ordered Manifold Slicing & Zero-Element Annihilation)**: Deletions absorb local pending edits ($0 \otimes \delta = 0$); multi-cut splits execute strictly in descending parameter order $1 > u_{(m)} > \dots > u_{(1)} > 0$.

---

## 7. Minimal Heterogeneous Four-Core Reference Architecture (GPU-Resident Four-Core Kernel)

Convergence of the axiomatic layer and pure side-effect-free `WastFn` constraints maps `mo2d` directly onto a modern **CPU + GPU heterogeneous zero-copy pipeline** ("CPU Lineage-Bucketed Flat SoA + GPU-Resident Continuous Field Pipeline") composed of four lock-free cooperative kernels:

1. **Core 1 — Lineage-Bucketed Verlet-Delta Store**:
   Logically maintains the fractal loop forest $\mathcal{T}_{\text{loop}}$ and latched topological pointers (zero floating-point containment checks during normal frames); physically clusters forked instances by prototype lineage into cache-line-aligned flat SoA buckets with 64-bit `child_lineage_mask` bitsets for native-ECS $O(1)$ multi-component queries. The double-buffered spline pool $(\gamma_t, \gamma_{t-\Delta t})$ stays GPU-resident, with CPU topological edits streaming sub-4KB `DirtyBufferSlice` updates.
2. **Core 2 — Dual-Target WAST Compiler & Stratified Reducer**:
   Embeds a lineage batch kernel lifter (`eval_bucket_batch`) eliminating per-instance FFI overhead: automatically lowers **Phase-1 continuous field/skinning/manifold `WastFn` chips AOT into GPU Compute Shaders** running in-VRAM alongside Position Verlet XPBD, while waking CPU Wasm SIMD 128-bit workers on demand via GPU narrow-band collision queues for **Phase-2 (join-semilattice `Fork` growth)** and **Phase-3 (zero-element absorption & descending-parameter slicing)**.
3. **Core 3 — Tile-Culled SDF, Nyquist Atlas & RBF GPU Pipeline**:
   Enforces a `120 fps` frame budget through $16 \times 16$ screen-tile BVH culling, `MAX_SEGS_PER_TILE = 64` Early-Z opacity capping, and sub-pixel **Nyquist SDF Proxy Atlas fallback** ($\rho < 8\,\text{px}$); evaluates quadratic rational Bézier capsule SDFs, corner-preserving `smin` liquid fusion, winding-number cutouts, fold-free RBF inverse textures, curved MSDF glyphs, and AI superposition dashes in a single unified shader pass.
4. **Core 4 — 1D-Tensor Cursor Audio DSP**:
   Lock-free real-time audio thread tracks playhead cursors on audio guide strokes, resampling `TensorBuffer<1, C>` by arc-length derivative or synthesizing native waveforms directly from guide elevation (pitch) and capsule radius (amplitude).

