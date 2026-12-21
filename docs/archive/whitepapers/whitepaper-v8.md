---
type: Design Document
title: "mo2d Technical Whitepaper v8.1: Formally Verified & Falsification-Gated Edition"
description: Sealed standalone v8.1 constitutional specification of the Stroke–Field Architecture (SF), unifying Six First Principles, log-parameterized projective double-buffered Stroke s=(Gamma_t, Gamma_{t-dt}, z, c, k) with strictly positive r=exp(rho), w=exp(eta), canal-surface |dr/ds|<1 domain, closed-loop MVC harmonic interior depth, 2 pure geometric flags (IS_CLOSED | IS_CLIP), falsification-verified 120Hz SE(2) stationary velocity-field RK4 ODE flow, unary FieldFn over Read-Only Storage SSA, MVCC Overlay Branches with checked 3-way merge, four formally proven adjoint primitive pairs (Lean 4 formal/Mo2d/), and automated numerical falsification gates (verify/).
tags: [whitepaper, v8.1, stroke-field, sf-architecture, formal-verification, lean4, falsification-gate, projective-geometry, log-radius, se2-ode-flow, mvc-depth, mvcc, epoch-overlay, root-boundary-pins, read-only-storage-ssa, field-fn, reversible-algebra, gpu-resident]
status: deprecated
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-20T13:52:40Z" }
sources:
  - id: vision-doc
    resource: /vision.md
    title: "This bundle: Vision"
  - id: whitepaper-v7-doc
    resource: /whitepaper-v7.md
    title: "This bundle: Whitepaper v7.0 (superseded)"
---

**English** *(archived primary — Chinese twin retired to reduce archive maintenance overhead)*

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# mo2d Technical Whitepaper
## An AI-Native Tri-Isomorphic Bootstrapped Engine Based on the Stroke–Field Architecture (SF)
**Version: v8.1 (Formally Verified & Falsification-Gated Edition)**

---

### Abstract

Traditional authoring tools and game engines have long been mired in heterogeneous concept bloat and spatial fragmentation: representing entities with opaque integer IDs (ECS), managing layers via sidebar panels, painting bone weights on triangle meshes, manipulating high-dimensional spaces through mechanical orthographic views, and driving logic with black-box scripts carrying implicit side effects. This not only erects steep cognitive barriers and blank-canvas anxiety for humans, but also blocks the road to **AI-Native Games**—where humans emit discrete key events, code runs hidden rigid-body matrices, and AI outputs static pixel frames. Trapped in three incompatible media, real-time generative worlds suffer from chronic latency, physical interpenetration, and sluggish controls.

Derived from first principles in cognitive science, projective geometry, ODE-flow diffeomorphisms, Lagrangian mechanics, and dependent type theory, **mo2d** introduces the binary duality of the **Stroke–Field Architecture (SF)**, establishing a homoiconic, edit-equals-runtime universe where **Human (active agency)**, **Code (exact physical laws)**, and **AI (high-dimensional expressive flesh)** coexist as co-equal citizens[^vision-doc][^whitepaper-v7-doc]—guarded by a **zero-`sorry` Lean 4 discrete axiom kernel (`formal/Mo2d/`)** and an **automated numerical falsification suite (`verify/`)**:

1. **Unique Tangible Substance — `Stroke`**: Zero hidden object trees, zero layer panels, zero velocity registers, zero discrete event buses, and zero editor-privilege flags. The sole atomic entity is a **log-parameterized projective double-buffered directed stroke** $s = (\Gamma_t, \Gamma_{t-\Delta t}, z, c, k)$. Dynamics evolve in unbounded additive coordinates $(x, y, \rho=\ln(r/r_{\text{unit}}), \eta=\ln w)$ guaranteeing strictly positive $r > 0, w > 0$ everywhere (eliminating $r \le 0$ and $w \le 0$ singularities), packed for GPU rendering as `vec4` projective homogeneous vectors $\Gamma(u) = (wx, wy, w\rho, w) \in \mathbb{R}\mathbb{P}^3$; an explicit optical fiber $c \in \text{ColorRGBA}$ gives every open and closed stroke well-defined appearance; dual-frame differences encode momentum; **open strokes form bodies, connected strokes form wires, closed strokes form loops**.
2. **Unique Intangible Law — `Field`**: A guide stroke is a tangible control handle; its field is the invisible governing manifold cast across its neighborhood. Dynamic transport uses the falsification-verified **$SE(2)$ Stationary Velocity-Field ODE Flow (Polyrigid RK4 Flow)** with unwrapped rotation angles (replacing pointwise $\exp(\sum w_m\xi_m)$ blending), genuinely guaranteeing $\det(J) > 0$ across $160^\circ\text{–}210^\circ$ sharp folds by Picard–Lindelöf uniqueness; external complex assets and dense algorithms collapse into a single unary stateless pure function field **`FieldFn`**.
3. **Tri-Agent Cross-Rate Flicker-Free Symbiosis**: Peripheral hardware inputs are formalized as exterior boundary pins on the Root World Loop; code physics evolves skeleton guide lines at **120Hz**; AI anchors in intrinsic `(u, n)` frames with zero floating-point mental arithmetic to asynchronously grow expressive flesh strokes, carried smoothly at **120Hz with zero flicker** by the $SE(2)$ ODE velocity flow—while every stroke AI draws becomes a real physical collider on the very next frame.
4. **MVCC Temporal Orthogonality, Explicit Boundaries & Heterogeneous Lowering**: AI ghost candidate branches and Undo history live in a top-level **MVCC Multi-Version Overlay View** (0 privilege bits on substance, 0 envelope pollution on `Committed`, checked 3-way conflict merge); we strictly separate the **bit-exact reversible operation core** from **bounded-error / dissipative continuous runtime stages** (XPBD contact projection and RBF $32\times 32$ grid folding); continuous fields over **Read-Only Storage SSA** compile AOT into GPU-resident **WGSL Compute**, and frame-end commits execute stratified reduction with deterministic total-order conflict arbitration.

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

#### 2.1 Log-Parameterized Projective Double-Buffered Stroke & Optical Fiber
The sole atomic entity in the background manifold $\mathbb{R}^2$ is defined as the piecewise rational spline quintuple:

$$s = (\Gamma_t,\; \Gamma_{t-\Delta t},\; z,\; c,\; k)$$

1. **Log-Parameterized Dynamics & Projective Homogeneous GPU Encoding $\Gamma_t, \Gamma_{t-\Delta t}$**:
   Each stroke consists of $N \ge 1$ end-to-end piecewise quadratic rational Bézier segments. Kernel dynamics evolve in unbounded Abelian coordinates $(x, y, \rho, \eta) \in \mathbb{R}^4$ with $\rho = \ln(r / r_{\text{unit}})$ and $\eta = \ln w$, guaranteeing both physical half-width $r = r_{\text{unit}} e^\rho > 0$ and rational weight $w = e^\eta > 0$ remain **strictly positive under arbitrary Verlet impulses**, and pack into GPU buffers as `vec4<f32>` homogeneous control vertices:
   $$\Gamma(u) = \Big( w(u)\,x(u),\;\; w(u)\,y(u),\;\; w(u)\,\rho(u),\;\; w(u) \Big) \in \mathbb{R}\mathbb{P}^3$$
   * **Canal-Surface Envelope Domain**: Single-projection capsule distance $\|\mathbf{x}-\mathbf{p}(u^*)\|-r(u^*)$ is exact under gentle taper ($|dr/ds| < 1$); steeper tapers ($|dr/ds| \ge 1$) use multi-sample canal-surface minimization.
2. **Decoupled Lifted Occlusion Section $z$ & Closed-Loop MVC Harmonic Interior Depth**:
   A continuous fiber section decoupled from 2D Euclidean arc length $L = \int \sqrt{\dot{x}^2 + \dot{y}^2}\,du$. Open strokes sort by boundary projection $z(u^*)$; filled closed loops $D(l)$ evaluate smooth **Mean-Value-Coordinate (MVC) harmonic interior depth** $z_{\text{MVC}}(\mathbf{x}) \in C^\infty(D(l))$, eliminating medial-axis depth jumps.
3. **Explicit Optical Fiber $c \in \text{ColorRGBA}$, Semantic Stiffness $k \in [0, 1]$ & Minimal 2-Bit Geometric Flags**:
   Every open and closed stroke carries an explicit optical color fiber $c$; flesh/soft bodies use $k \to 0$, guides/membranes/wires use $k \to 1$; the entire struct carries **only 2 pure geometric boolean flags** (`IS_CLOSED` and `IS_CLIP`) with **0 editor-privilege flags**.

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

#### 3.2 $SE(2)$ Stationary Velocity-Field ODE Flow (Falsification-Verified Global Diffeomorphism)
Any directed stroke $s_g$ can act as a field guide casting a continuous reference field:
1. **Rest-Frame Intrinsic Placement ($t = 0$)**: Human strokes, tools, and AI anchor points use zero-arithmetic dimensionless local coordinates `(u, n)` to establish rest position $\mathbf{x}_0$, while the guide's capsule-distance falloff induces normalized weights $w_m(\mathbf{x})$.
2. **120Hz $SE(2)$ Velocity-Field ODE Flow (Polyrigid / SVF RK4 Transport)**: Replacing pointwise Log-Euclidean blending (falsified at $160^\circ$ bends and $\pm\pi$ branch cuts), `mo2d` integrates a smooth stationary velocity field with **unwrapped angular generators $\omega_m \in \mathbb{R}$** over pseudo-time $s \in [0, 1]$ via 16-step RK4:
   $$\frac{d\mathbf{x}}{ds} = \sum_{m} w_m\big(\mathbf{x}(s)\big)\cdot \big(\omega_m\,\mathbf{x}(s)^\perp + \mathbf{u}_m\big), \qquad \mathbf{x}(0) = \mathbf{x}_0,\;\; \mathbf{x}_t = \mathbf{x}(1)$$
   * **Global Diffeomorphism Theorem**: By Picard–Lindelöf uniqueness, $\det(J) > 0$ holds everywhere (verified across 10,000 bends in $[-210^\circ, +210^\circ]$ in `verify/falsify_continuous.ts` Gate 1B). Inverse manipulation disambiguates field inversion $\Pi^\dagger$ (Tikhonov-damped Jacobian pseudoinverse at macro scale / pole handles) from CoW styling $\Delta_{\text{style}}(f_k)$ (micro-scale curve pulls).

#### 3.3 Unary External `FieldFn`, Read-Only Storage SSA & High-Dimensional Fusion
Abolishing media-type enums and the legacy `TensorBuffer` binary split, the kernel recognizes **only one external primitive—the stateless pure function field `FieldFn`**:
1. **Read-Only Storage SSA**: Bans mutable global memory writes and raw-byte pointer punning while natively exposing dual read-only channels: **strongly typed read-only vector arrays (`read_const_vec4(u32)`)** and **continuous sampled fields (`sample_const_lut(u, v, w)`)**.
2. **Universal Projection-to-Strokes & Shell-Crack Soul Inheritance**: Complex typography, audio waveforms, and external 3D models project in real time through `FieldFn` into first-class strokes carrying deterministic `feature_key` IDs; microscopic pulling triggers CoW shell cracking recording $\Delta_{\text{style}}(f_k)$.
3. **Periodic Diffeomorphic Field Folding (Bounded-Error Approximation)**: Single-step `push` edits enforce $\|\mathbf{v}_j\| < \sqrt{e}\sigma_j$; when active kernels reach $M_{\max} = 16$, GPU Compute folds into a persistent $32 \times 32$ bicubic displacement grid ($O(1)$ render cost, bounded $L_\infty \approx 5\times 10^{-3}$ loss; exact undo across folds uses keyframe snapshots).
4. **Deformable Reference-Ring Weight Field**: Multi-view / multi-expression rigs store rest-subtracted deltas $\Delta_i = G_i - G_0$ driven by sculptable Reference Geometry Loop $l_{\mathcal{M}}$ SDF domes deriving conserved weights $\mathcal{W}_i(\mathbf{u})$ and continuous depth lifts $\Delta z$.

---

### 4. Strictly Closed Primitives, MVCC Timeline & Zero-Arithmetic Tri-Agent Creation

At startup, the engine boots directly into the **Genesis Seed Canvas ($\mathcal{U}_0 = S_{\text{genesis}}$)** pre-populated with 10 orthogonal seeds, whose evolutionary history forms a **Prototype Delta DAG**.

1. **Gauge-Covariant Editing vs. Contravariant Slingshot Impulse**: Cloning and clay-like sculpting apply by default to the dual-frame diagonal $(\mathcal{W}(\Gamma_t), \mathcal{W}(\Gamma_{t-\Delta t}))$ to keep momentum invariant (zero spurious physics explosions); only explicitly dragging the translucent afterimage $\Gamma_{t-\Delta t}$ mutates history alone to inject slingshot velocity, depth momentum, or radius pulsation impulse.
2. **MVCC Multi-Version Branch Overlays & Checked 3-Way Merge**: AI heuristic proposals and human experimental drafts execute inside an isolated read-only **`Overlay Branch`**—**proven by Lean 4 Theorem 4.1 to cause zero pollution on `Committed` derived envelopes or `child_lineage_mask`**; `commit_branch(k)` runs checked 3-way merge: surviving targets rebase preserving `WellFormedWorld` (Theorem 4.2), while deleted targets abort cleanly with `MergeConflict::TargetErased`.
3. **AI Zero-Arithmetic Math-Offloading Protocol**: Exports a compact **Textual Spatial Digest**; AI emits single-line streaming virtual stylus commands using symbolic anchors (`quarter / mid / cross($g1, $g2) / mirror(...)`), while human gestures serialize in reverse for few-shot style imitation.

#### 4.1 Full-Stack Unique Four Adjoint Closed Primitive Pairs (Operation-Layer Reversibility vs. Runtime Replay)

| Stratified Reduction Phase | Forward Primitive | Adjoint Inverse | Formally Verified Semantics (`formal/Mo2d/`) & Conflict Rules |
| :--- | :--- | :--- | :--- |
| **Phase 1: Metric Perturbation**<br>*(Snapshot-Basis Abelian Group)* | **`push`** `Δ(x,y,z,ρ,η)` | **`-push`** `-Δ(x,y,z,ρ,η)` | Snapshot-basis exact commutativity & inverse (Theorems 2.1/2.2); cross-frame local-Frenet edits & dissipative XPBD rewind via periodic snapshots + replay |
| **Phase 2: Spline & Loop Reparameterization**<br>*(Lossless Slice & Loop Morphisms)* | **`split`** *(open $1\to 2$)*<br>**`openLoop`** *(closed $1\to 1$)* | **`join`** *(open $2\to 1$)*<br>**`closeLoop`** *(closed $1\to 1$)* | Open `split`/`join` migrates `MembranePin` parameters (Theorems 2.3/2.4); closed-loop seam opening is a $1\to 1$ cyclic rotation + `fieldFn` archive (Theorem 2.5) |
| **Phase 3A: Hypergraph Birth / Death**<br>*(Tombstone Absorbing-Zero Semilattice)* | **`draw` / `fork`** | **`erase`** *(zero absorption)* | Native creation/clone; `erase` obeys $0 \otimes \delta = 0$ (Theorem 3.3) with tombstone archive |
| **Phase 3B: Topological Attachment**<br>*(Total-Order CRDT)* | **`snap`** | **`unsnap`** | Endpoint/pin latch & detach (Theorem 2.6); concurrent conflicts arbitrate deterministically by `(envelopeId, agentId)` (Theorems 3.1/3.2) |

*(Note: Mounting or replacing a unary pure function field uses **`field`**, under Phase-3B total-order arbitration.)*

---

### 5. Heterogeneous Lowering, Determinism Tiers & Formal Verification Gate

1. **Visual Sugar Lowering, Tail-Resumptive Spatial Effects & Edge Debouncing**: $(L \Rightarrow R)$ rewrite rules compile with edge-debouncing latches; spatial algebraic effects are strictly **tail-resumptive (single-shot synchronous resume)**; stateful FSMs/cooldowns persist explicitly as scalar badge stroke arc-lengths.
2. **Lineage-Bucketed Flat SoA & Explicit Determinism Tiers**:
   * **Bit-Exact Core Tier**: Operation log, discrete topology, Phase 1–3 reduction, and MVCC merges maintain cross-platform bit-exact determinism;
   * **Bounded-Tolerance Runtime Tier**: GPU WGSL Compute `f32` `se2_ode_flow_rk4`, XPBD contact projection, RBF grid folding, and SDF rendering are scoped as bounded-error visually consistent approximations.

#### 5.1 Minimal Heterogeneous Four-Core Module Topology
* **`mo2d-stroke`**: Lineage-Bucketed Flat SoA Arena, log-parameterized projective curve pool + $z$ + optical color $c$, 64-bit lineage bitsets, Root Boundary Pins, checked 3-way MVCC merger, and stylus codec.
* **`mo2d-field-gpu`**: GPU-resident Phase-1 (16-step RK4 $SE(2)$ ODE Velocity Flow + Read-Only Storage SSA + Verlet/XPBD), RBF Folder, and $16 \times 16$ tile-culled SDF pipeline with MVC interior depth & Nyquist SDF Atlas fallback.
* **`mo2d-field-wast`**: `(L => R)` compiler, Read-Only Storage SSA dual-target dispatcher, tail-resumptive spatial effect router, and stratified three-phase committer.
* **`mo2d-field-audio`**: Lock-free real-time audio thread tracking playhead cursors along audio guide strokes.

#### 5.2 Formal Verification & Falsification Gate
Every core claim is bound to automated machine checks (`npm run verify`):
* **Discrete Formal Axiom Kernel (`formal/Mo2d/*.lean` + `verify/formal_model_check.ts`)**: 0 `sorry`, 0 extra `axiom`, mirrored by 34,000+ deterministic state-machine checks;
* **Continuous Numerical Falsification Gate (`verify/falsify_continuous.ts`)**: Adversarially validates $SE(2)$ ODE flow $\det(J)>0$, $\pm\pi$ continuity, $(r, w)$ positivity, $|dr/ds|<1$ envelope domain, RBF folding $L_\infty$ error, and MVC interior depth smoothness;
* **Cross-Spec Synchronization Gate (`verify/check_spec_sync.ts`)**: Enforces zero lingering deprecated primitives across whitepaper and `RFC-001..005`.

---

### 6. Conclusion

*mo2d Technical Whitepaper v8.1* replaces absolutist slogans with **falsifiable, machine-checked engineering contracts**: **log-parameterized projective strokes with explicit optical fibers as the sole substance, $SE(2)$ ODE velocity flows and Read-Only Storage SSA pure functions as the governing field, checked MVCC as parallel time, and automated formal + numerical gates guarding every boundary**. Human gives it soul, Code builds its bone, AI clothes it in living flesh—all phenomena coexist, and all return to the Stroke.
