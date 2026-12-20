---
type: Design Document
title: "mo2d Technical Whitepaper v8.0: Mathematical Axiom Fixed-Point & Heterogeneous System Final Edition"
description: Sealed standalone v8.0 constitutional specification of the Stroke–Field Architecture (SF), unifying Six First Principles, projective log-radius double-buffered Stroke Gamma(u) = (wx, wy, w*ln(r), w) in RP^3 with decoupled lifted depth z and 2 pure geometric flags (IS_CLOSED | IS_CLIP), fractal loop forest with orthogonal IS_CLIP clipping vs. derived smooth envelopes and Root Boundary Pins, sharp-preserving smin, 120Hz SE(2) Lie-algebra twist exponential reference field, unary FieldFn over Read-Only Storage SSA with Field Folding and Deformable Reference Ring Weight Field, MVCC Overlay Branches, four closed adjoint primitive pairs, and the Four GPU-Resident SF Kernels.
tags: [whitepaper, v8.0, stroke-field, sf-architecture, tri-equivalence, projective-geometry, log-radius, se2-lie-algebra, twist-field, mvcc, epoch-overlay, root-boundary-pins, piecewise-spline, read-only-storage-ssa, field-fn, field-folding, reversible-algebra, gpu-resident]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-19T13:07:03Z" }
sources:
  - id: vision-doc
    resource: /vision.md
    title: "This bundle: Vision"
  - id: whitepaper-v7-doc
    resource: /whitepaper-v7.md
    title: "This bundle: Whitepaper v7.0 (superseded)"
---

**English** | [简体中文](whitepaper-v8.zh-CN.md)

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# mo2d Technical Whitepaper
## An AI-Native Tri-Isomorphic Bootstrapped Engine Based on the Stroke–Field Architecture (SF)
**Version: v8.0 (Mathematical Axiom Fixed-Point & Heterogeneous System Final Edition)**

---

### Abstract

Traditional authoring tools and game engines have long been mired in heterogeneous concept bloat and spatial fragmentation: representing entities with opaque integer IDs (ECS), managing layers via sidebar panels, painting bone weights on triangle meshes, manipulating high-dimensional spaces through mechanical orthographic views, and driving logic with black-box scripts carrying implicit side effects. This not only erects steep cognitive barriers and blank-canvas anxiety for humans, but also blocks the road to **AI-Native Games**—where humans emit discrete key events, code runs hidden rigid-body matrices, and AI outputs static pixel frames. Trapped in three incompatible media, real-time generative worlds suffer from chronic latency, physical interpenetration, and sluggish controls.

Derived from first principles in cognitive science, projective geometry, Lie-group diffeomorphisms, Lagrangian mechanics, and category theory, **mo2d** strips away legacy software-engineering baggage and introduces the binary duality of the **Stroke–Field Architecture (SF)**, establishing a homoiconic, edit-equals-runtime universe where **Human (active agency)**, **Code (exact physical laws)**, and **AI (high-dimensional expressive flesh)** coexist as co-equal citizens[^vision-doc][^whitepaper-v7-doc]:

1. **Unique Tangible Substance — `Stroke`**: Zero hidden object trees, zero layer panels, zero velocity registers, zero discrete event buses, and zero editor-privilege flags. The sole atomic entity is a **true projective log-radius homogeneous double-buffered directed stroke** $s = (\Gamma_t, \Gamma_{t-\Delta t}, z, k)$. Its skeleton uses $\Gamma(u) = (w x, w y, w \ln r, w) \in \mathbb{R}\mathbb{P}^3$ (natively `vec4`-aligned, analytically exact for conics, with log-radius undergoing unbounded second-order Verlet oscillation while strictly preserving $r > 0$); the dual-frame geometric difference losslessly encodes all momentum; **open strokes form bodies, connected strokes form wires, closed strokes form loops**.
2. **Unique Intangible Law — `Field`**: A guide stroke is a tangible control handle; its field is the invisible governing manifold cast across its neighborhood. Dynamic transport uses the **$SE(2)$ Lie-Algebra Twist Exponential Field**, eliminating normal caustic self-intersection and joint candy-wrapper collapse at sharp bends ($n > 1/\kappa$) by mathematical theorem; external complex assets (fonts, audio, bitmaps, video, 3D meshes) and dense algorithms collapse into a single unary stateless pure function field **`FieldFn`**.
3. **Tri-Agent Cross-Rate Flicker-Free Symbiosis**: Peripheral hardware inputs are formalized as exterior boundary pins on the Root World Loop; code physics evolves rigid skeleton guide lines at **120Hz**; AI anchors in intrinsic `(u, n)` frames with zero floating-point mental arithmetic to asynchronously grow expressive flesh strokes, carried smoothly at **120Hz with zero latency and zero flicker** by the $SE(2)$ reference field—while every stroke AI draws becomes a real physical collider on the very next frame.
4. **MVCC Temporal Orthogonality & Heterogeneous Hardware Lowering**: AI ghost candidate branches and Undo history live in a top-level **MVCC Multi-Version Overlay View** (0 privilege bits on the substance layer, 0 envelope pollution on the `Committed` world); continuous fields over **Read-Only Storage SSA** compile AOT with zero impedance into GPU-resident **WGSL Compute**, and frame-end commits execute lock-free reordered three-phase stratified reduction over four strictly closed adjoint reversible primitive pairs.

---

### 1. Design Philosophy & Six First Principles

1. **Medium Intuition & Tri-Agent Mother Tongue (Everything Is Strokes)**: The sole native output of a pen, twig, or finger on a plane is a continuous 1D trajectory. A directed curve with a width envelope is both humanity's most instinctive medium and the unique universal equivalent connecting human intent lines, code physics skeletons, and AI expressive flesh strokes.
2. **Field-Control Dimensional Reduction (Strokes Generate Fields; Fields Shepherd Everything)**: Neither humans nor AI can directly grasp invisible high-dimensional continuous fields (3D rotation fields, elastic deformation fields, fluid force fields, time-frequency audio fields); the canonical way to tame any field is placing tangible **Field Guide Strokes** inside it—locking perspective proportions against drift while allowing bidirectional sculpting of the entire field by pulling its guides.
3. **Cognitive Evolution (The Draw–Clone Continuum)**: Eliminates blank-canvas paralysis and toolbar mode-switching, allowing freehand drawing when a form is clear (`draw`) to flow seamlessly under one modeless tip into tearing/cloning living seeds (`fork`), soft sculpting (`push`), and selecting AI candidate branches when ideation is fluid.
4. **Homoiconicity & Edit-Equals-Runtime**: 2D geometric topology is the sole ground truth, with zero chasm between "edit mode" and "runtime/export mode" (pause is simply top-level clock step $\Delta t = 0$; export is simply spatial framing by a camera Viewport Loop).
5. **Lagrangian Gauge Invariance**: Nature has no "velocity register"; second-order dynamical state is carried completely by adjacent spatial configurations $(\Gamma_t, \Gamma_{t-\Delta t})$. Static shape editing acts as a gauge-covariant simultaneous shift of both frames, strictly orthogonal to physical time evolution.
6. **Physical Locality & Spatiotemporal Orthogonality**: Cross-scope signals never teleport through boundaries—they relay explicitly through closed-loop membrane portal pins; speculative candidate branches (`Draft`) and deterministic reality (`Committed`) remain orthogonally separated along the MVCC time axis; continuous metric perturbations, spline knot refinement, and hypergraph birth/death reduce deterministically in stratified phases according to their algebraic group structures.

---

### 2. Axioms of the `Stroke`: Projective Log-Radius Homogeneous Curves & Fractal Membranes

#### 2.1 True Projective Log-Radius Homogeneous Double-Buffered Stroke
The sole atomic entity in the background manifold $\mathbb{R}^2$ is defined as the piecewise rational spline quadruple:

$$s = (\Gamma_t,\; \Gamma_{t-\Delta t},\; z,\; k)$$

1. **Projective Homogeneous Skeleton & Log-Radius Envelope $\Gamma_t, \Gamma_{t-\Delta t}: [0, 1] \to \mathbb{R}\mathbb{P}^3$**:
   Each stroke consists of $N \ge 1$ end-to-end piecewise quadratic rational Bézier segments, with every control vertex encoded natively as a `vec4<f32>` true projective homogeneous vector:
   $$\Gamma(u) = \Big( w(u)\,x(u),\;\; w(u)\,y(u),\;\; w(u)\,\rho(u),\;\; w(u) \Big), \qquad \rho(u) = \ln\!\left(\frac{r(u)}{r_{\text{unit}}}\right) \in \mathbb{R}$$
   * **Zero-Error Conic Representation**: The fourth lane explicitly carries the rational weight $w(u) > 0$ (e.g., $w_1 = \cos(\Delta\varphi/2)$), so dehomogenized $(x, y)$ analytically represents straight lines, circular arcs, 3D spherical meridians/parallels, and all perspective projective conics without polygonal approximation.
   * **Strictly Positive Second-Order Verlet Inertia**: Log-radius $\rho \in (-\infty, +\infty)$ forms an unbounded Abelian group sharing the double-buffered Position Verlet equation with planar coordinates (satisfying $\Gamma_{t-\Delta t} \equiv \Gamma_t$ at rest). Decoded physical half-width $r(u) = r_{\text{unit}} e^{\rho(u)} > 0$ remains **strictly positive everywhere** under arbitrary jelly impacts or acoustic overshoot oscillations, permanently eliminating negative-radius SDF inversion singularities while endowing every curve with non-zero Lebesgue picking area $\mu(\Omega(s)) > 0$.
2. **Decoupled Lifted Occlusion Section $z: [0, 1] \to \mathbb{R}$**:
   A continuous fiber section strictly decoupled from 2D Euclidean arc length $L = \int \sqrt{\dot{x}^2 + \dot{y}^2}\,du$ and viewport similarity zoom. Changing front/back occlusion order (such as ears swapping depth during a 3D head turn) collapses into Phase-1 Abelian addition `push(dz)`, permanently eliminating directed-cycle deadlocks from discrete `z_timestamp` or pairwise ordering pulses while natively enabling smooth 2.5D depth interpenetration inside liquid fusion fields.
3. **Semantic Stiffness $k \in [0, 1]$ & Minimal 2-Bit Geometric Flags**:
   Flesh and soft bodies use $k \to 0$; physical skeleton guides, loop membranes, and signal wires use $k \to 1$. The entire struct carries **only 2 pure geometric boolean flags**: `IS_CLOSED` (end-to-end Jordan loop) and `IS_CLIP` (interior winding-number clipping domain), with **0 editor-privilege flags**.

#### 2.2 Closed Strokes Form Loops: Fractal Forest, Intrinsic Clipping & Membrane Locality
Whenever endpoint distance satisfies $\|\gamma_t(1)-\gamma_t(0)\|_2 \le \max(\epsilon, \min(r_0, r_1))$, a stroke undergoes topological phase transition into a Jordan loop $l \in \mathcal{L}(S)$—**a loop is not a new primitive; it is simply a closed stroke**.
1. **Fractal Nested Forest & Orthogonal Envelope Decoupling**: Direct ownership pointers `parent_loop` (latched silently during ordinary physics frames with zero per-frame geometric point-in-loop tests) form a fractal tree forest $\mathcal{T}_{\text{loop}}$ that simultaneously serves as component scopes, layer hierarchy, algebraic effect handlers, and GPU tile-culling BVH:
   * **`IS_CLIP = true` (Clipping Mask Loop, e.g., face silhouette clipping eyes)**: Allows child coordinates to slide past the wall and vanish cleanly outside the winding-number domain $W_L(\mathbf{x}) > 0$ (supporting 3D head-turn edge self-occlusion with zero physical bounce conflict);
   * **`IS_CLIP = false` (Group / Environment Envelope Loop)**: The parent boundary is defined as a **unidirectional derived smooth outer envelope** of its `Committed` child capsule fields, keeping latched ownership and visual containment 100% identical.
2. **Outer Loops Define Environments; Inner Loops Mount Badges**: Enclosing outer loops define physical ambient effects; miniature **Active Badge child loops** dropped inside an entity loop enable $O(1)$ multi-component orthogonal composition via the parent header's 64-bit `child_lineage_mask: u64` and magnetic slot empowerment across sibling loops.
3. **Membrane Locality & Root Peripheral Boundary Pins**:
   * Cross-loop piercing wires are strictly forbidden; cross-scale signals relay explicitly on both sides of the parent wall at a shared arc-length parameter $u^*$ via **Membrane Portal Pins**. Viewport zoom $z_{\text{view}}$ dynamically modulates effective stiffness $k_{\text{eff}}(s \mid z_{\text{view}})$, yielding macroscopic rigid capsule solidification and microscopic pinch-zoom shell cracking.
   * **Peripherals as World Boundaries**: Keyboards, analog sticks, microphones, and the system clock are mounted uniformly as **hardware boundary pins on the exterior wall of the Root World Loop**, materialized in the off-frame dashboard region as genuine directional vector and pulse strokes explicitly wired to target entities—abolishing implicit `InputEvent` routing tables and guaranteeing 100% pure exported frames.

---

### 3. Axioms of the `Field`: The Reference–Control Bidirectional Duality Law (The `Field`)

> **"Field projects into Stroke to reveal its law (Reference); Stroke inverts into Field to sculpt all forms (Control) — contours are marionette strings; what you see is what you steer."**
> *(Field projects into Stroke for Reference; Stroke inverts into Field for Control.)*

In traditional authoring software, **Reference** and **Control** are split across incompatible interfaces: audio waveforms, 3D helper grids, and motion paths serve solely as read-only visual guides, while true control stays locked inside abstract property inspectors, curve panels, and bone-weight brushes.

In mo2d's **Stroke–Field Architecture (SF)**, every complex payload (audio, video, modern fonts, 3D models, physical flow fields, and vector groups) is encapsulated as a unary pure function field `FieldFn` and achieves adjoint closure of perception and manipulation on **one and the same directed stroke**:

1. **Forward Projection as "Reference" ($\Pi: \text{Field} \longrightarrow \text{Stroke}$ — Dimensional Revelation, Zero Blind Guesswork)**  
   An invisible high-dimensional field continuously projects its intrinsic structure into visible 1D characteristic strokes on the canvas (perspective meridians and hidden-line silhouettes of a 3D field, amplitude beat ripples of an audio field, typographic baselines, and historical afterimage trails of a dynamical field). Under passive observation, these strokes act as exact geometric ground truth for anti-drift human sketching, audio-visual beat alignment, and AI intrinsic `(u, n)` anchoring.
2. **Adjoint Inversion as "Control" ($\Pi^\dagger: \text{Stroke} \longrightarrow \text{Field}$ — Pull the Line to Shepherd the Field, Edit Equals Runtime)**  
   A projected reference stroke is never a dead read-only preview—it is itself the sole handle of the field. The instant a human finger, peripheral vector, or AI `push` primitive acts on that stroke (bending curvature, stretching arc length, thickening log-radius $\Delta\rho$, or pinching an enclosing reference ring), causality reverses immediately: via forward $SE(2)$ Lie-algebra twist broadcast or Jacobian pseudoinverse inversion, it directly drives 3D camera rotation, fold-free pixel-grid warping, audio time-stretch/pitch-shift, and normalized multi-pose weight reshaping.

#### 3.1 Sharp-Preserving Liquid Fusion Field
When a closed loop exposes a non-zero blend radius $k_b > 0$, polynomial smooth union `smin` activates strictly within the child contact neighborhood $|d_A(\mathbf{x}) - d_B(\mathbf{x})| < k_b$, generating infinite-resolution vector metaball bridging, smooth color transitions, and synchronized physical collisions while keeping distant geometric corners 100% razor-sharp—and supporting arbitrary cross-topology signed-distance morphing.

#### 3.2 $SE(2)$ Lie-Algebra Twist Exponential Reference Field (Eliminating Caustics & AI Flicker)
Any directed stroke $s_g$ can act as a field guide casting a continuous reference field—unifying typography baselines, 2D curve-bone skinning, image warp pins, audio pitch envelopes, fluid wind streamlines, and 3D perspective meridian skeletons:
1. **Rest-Frame Intrinsic Placement ($t = 0$)**: Human strokes, tools, and AI anchor points are placed using zero-arithmetic dimensionless local coordinates `(u, n)` to establish rest position $\mathbf{x}_0$, while the guide's capsule-distance falloff automatically induces normalized sample weights $w_m(\mathbf{x}_0)$ (**thickening the guide's log-radius $\Delta \rho_g$ directly expands its gravitational weight domain, abolishing triangle meshing and bone weight painting**).
2. **120Hz Log-Euclidean $SE(2)$ Twist Field Transport**: As the guide bends sharply from rest $\gamma_0$ to live $\gamma_t$, bound points never use naive Euclidean normal offsets (which inevitably cross and tear whenever $n > 1/\kappa$). Instead, relative rigid transforms are mapped into the planar rigid-motion Lie algebra $\mathfrak{se}(2)$ (angular and linear twist $\xi_m = \log_{SE(2)}(T_t(u_m)T_0^{-1}(u_m))$), blended linearly, and exponentiated back onto the plane:
   $$\mathbf{x}_t = \exp_{\mathfrak{se}(2)}\!\left( \sum_{m} w_m(\mathbf{x}_0) \cdot \xi_m \right) \mathbf{x}_0$$
   * **Global Diffeomorphism Guarantee**: By the uniqueness theorem for ODE flows, $\det(J) > 0$ holds everywhere—even when an arm skeleton folds to an extreme **$160^\circ$ acute angle**, elbow streamlines curve smoothly like incompressible potential flow with **zero caustic self-intersection and zero candy-wrapper collapse**. Meanwhile, it carries asynchronously refreshed AI flesh strokes at 120Hz with zero flicker; inversely pushing or pulling the guide directly solves 2D IK (via XPBD arc-length constraints) or 3D orientation (via Jacobian pseudoinverse).

#### 3.3 Unary External `FieldFn`, Read-Only Storage SSA & High-Dimensional Fusion
Abolishing media-type enums and the `TensorBuffer` binary split, the kernel recognizes **only one external primitive—the stateless pure function field `FieldFn`**:
1. **Read-Only Storage SSA**: Bans mutable global memory writes and raw-byte pointer punning while natively exposing dual read-only channels encapsulated inside `FieldFn`: **strongly typed read-only vector arrays (`u32` random indexing for `.ttf` glyph tables and `.glb` 3D winged-edge topology meshes)** and **continuous sampled fields (floating-point `uvw` interpolation for bitmaps, PCM audio, and video volumes)**—enabling 100% zero-impedance translation to **GPU WGSL** and **CPU SIMD**.
2. **Universal Projection-to-Strokes & Shell-Crack Soul Inheritance**: Complex typography (HarfBuzz shaping), audio waveforms, and external 3D models project in real time through `FieldFn` into first-class strokes carrying deterministic `feature_key` IDs; microscopic pulling triggers Copy-on-Write shell cracking, recording local-frame stylistic deltas $\Delta_{\text{style}}(f_k)$ that ride effortlessly across 3D rotations or curved baselines.
3. **Periodic Diffeomorphic Field Folding**: Single-step `push` edits on image/video loops apply fold-free Gaussian RBF inverse warps enforcing $\|\mathbf{v}_j\| < \sqrt{e}\sigma_j$; when active kernels reach $M_{\max} = 16$, GPU Compute folds the chain into a persistent $32 \times 32$ bicubic displacement grid and resets the active chain, locking **$O(1)$** rendering cost across unlimited kneading edits.
4. **Deformable Reference-Ring Weight Field (Beyond Live2D & Moho)**: Multi-view / multi-expression rigs store only rest-subtracted pure deltas $\Delta_i = G_i - G_0$. A directly sculptable **Reference Geometry Loop $l_{\mathcal{M}}$** induces a 3D dome via its boundary SDF, automatically deriving normalized conserved weights $\mathcal{W}_i(\mathbf{u})$ and continuous depth lifts $\Delta z$—**pinching a circular reference ring into a superellipse square shifts smooth spherical head turns into crisp comic snap-cuts, while sculpting any combined pose pins a PSD residual anchor directly at the corresponding coordinate inside the ring**.

---

### 4. Strictly Closed Primitives, MVCC Timeline & Zero-Arithmetic Tri-Agent Creation

At startup, the engine boots directly into the **Genesis Seed Canvas ($\mathcal{U}_0 = S_{\text{genesis}}$)** pre-populated with 10 orthogonal seeds, whose evolutionary history forms a **Prototype Delta DAG**.

1. **Gauge-Covariant Editing vs. Contravariant Slingshot Impulse**: Cloning and clay-like sculpting apply by default to the dual-frame diagonal $(\mathcal{W}(\Gamma_t), \mathcal{W}(\Gamma_{t-\Delta t}))$ to keep momentum invariant (zero spurious physics explosions); only explicitly dragging the translucent afterimage $\Gamma_{t-\Delta t}$ mutates history alone to inject slingshot velocity, depth momentum, or radius pulsation impulse.
2. **MVCC Multi-Version Branch Overlays (Zero-Pollution Candidate Preview)**: AI heuristic proposals and human experimental drafts execute inside an isolated read-only **`Overlay Branch`**, rendered at the end of the pipeline as breathing dashes—**never inflating `Committed` parent derived envelopes or polluting `child_lineage_mask` component counts**; one tap atomically commits the branch.
3. **AI Zero-Arithmetic Math-Offloading Protocol**: The storage kernel exports a compact **Textual Spatial Digest** including 3D foreshortening ratios and boundary safety margins; AI emits single-line streaming virtual stylus commands using symbolic fractional anchors (`quarter / mid / cross($g1, $g2) / mirror(...)`), offloading 100% of root-finding, spline curvature fitting, and capsule separation to the kernel—while human gestures serialize in reverse into isomorphic stylus streams for few-shot AI style imitation.

#### 4.1 Full-Stack Unique Four Adjoint Closed Primitive Pairs (Human Gesture $\equiv$ AI Stylus $\equiv$ Kernel `StrokeOp`)

| Stratified Reduction Phase | Forward Primitive | Adjoint Inverse | Exact Geometric, Manifold & Hypergraph Closure Semantics |
| :--- | :--- | :--- | :--- |
| **Phase 1: 4D Metric Perturbation**<br>*(Abelian Commutative Group)* | **`push`** `Δ(t,n,z,ρ)` | **`-push`** `-Δ(t,n,z,ρ)` | Continuous field perturbation: covariant shape sculpting, occlusion lift `dz`, log-radius shift `dρ` (expanding guide weights), or afterimage impulse |
| **Phase 2: Spline Knot Reparameterization**<br>*(Piecewise Spline Knot Lattice)* | **`split`** *(knot insertion)* | **`join`** *(boundary weld)* | `split` inserts a lossless De Casteljau knot splitting one spline into two; `join` concatenates shared-endpoint segment slices into one multi-segment spline (**zero lossy degree reduction; 100% exact arc-length & curvature inverse**) |
| **Phase 3A: Hypergraph Birth / Death**<br>*(Tombstone Poset Semilattice)* | **`draw` / `fork`** | **`erase`** *(zero absorption)* | Native stroke creation or zero-copy lineage clone; `erase` acts as absorbing zero swallowing same-frame edits and archiving into an MVCC tombstone slot |
| **Phase 3B: Topological Attachment**<br>*(Pointer Binding Duality)* | **`snap`** | **`unsnap`** | Latch / detach endpoint attachments, two-sided membrane portal pins (including Root Boundary Pins), or cross-loop scope migration |

*(Note: Mounting or replacing a unary pure function field on a closed loop uses the declarative primitive **`field`**.)*

---

### 5. Heterogeneous Hardware Dual-Target Lowering, Spatial Algebraic Effects & Four-Core Architecture

1. **Visual Sugar Lowering & Spatial Algebraic Effects**: On-canvas $(L \Rightarrow R)$ visual rewrite loop pairs compile on release directly into `FieldFn`; pure functions ban hidden side effects—ambient queries (e.g., local gravity/buoyancy) and sensitive external I/O (network requests / cross-loop destruction) bubble outward along the fractal loop tree to enclosing **Effect Handler Loops** or pause inside security sandbox loops awaiting approval.
2. **Lineage-Bucketed Flat SoA & Dual-Target Compilation Pipeline**:
   * Logically a fractal loop tree, physically clustered by prototype lineage into 64-byte cache-line-aligned **Lineage-Bucketed SoA** slices; the compiler automatically lifts single-instance `FieldFn` code into vectorized batch kernels matching top native ECS throughput.
   * **Pure Phase-1 continuous field operators** compile AOT into **GPU WGSL Compute Shaders**, running zero-copy in VRAM alongside time-corrected Position Verlet and XPBD; **Phase-2/3 discrete topological surgery and stateful reducers** run on **CPU Wasm SIMD**, woken on demand by input or GPU narrow-band collision queues and syncing kilobyte-scale dirty slices back to VRAM.

#### 5.1 Minimal Heterogeneous Four-Core Module Topology (The Four GPU-Resident SF Kernels)
* **`mo2d-stroke` (Stroke Storage & MVCC Core)**: Lineage-Bucketed Flat SoA Arena, true projective log-radius curve pool $(wx, wy, w\rho, w)$ + depth section $z$, 64-bit lineage bitsets, Root Boundary Pin table, MVCC Branch Overlay engine, and tri-isomorphic stylus codec.
* **`mo2d-field-gpu` (Continuous Field & Rendering Core)**: GPU-resident Phase-1 ($SE(2)$ twist reference field transport + Read-Only Storage SSA field operators + Verlet/XPBD Compute), periodic RBF Field Folder, and $16 \times 16$ tile-culled (with sub-pixel Nyquist SDF Atlas fallback) single-pass unified SDF / sharp-preserving liquid fusion rendering pipeline.
* **`mo2d-field-wast` (Pure Function Field & Reduction Core)**: `(L => R)` visual syntax compiler, WGSL/SIMD dual-target dispatcher, spatial algebraic effect bubbling router, and reordered three-phase lock-free atomic committer.
* **`mo2d-field-audio` (1D Cursor Audio Field Core)**: Dedicated lock-free real-time audio thread tracking playhead cursors along audio guide strokes, driving unary `FieldFn` for arc-length-derivative resampling or native log-radius pulsation synthesis.

---

### 6. Conclusion

*mo2d Technical Whitepaper v8.0* establishes an exception-free, singularity-free, self-closed axiom system for modern interactive computing: **true projective directed strokes as the sole substance, Lie-algebra twists and pure functions as the governing field, MVCC as parallel time, and four reversible primitive pairs as the tri-agent tongue**. Human gives it soul, Code builds its bone, AI clothes it in living flesh—all phenomena coexist, and all return to the Stroke.
