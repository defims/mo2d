---
type: Design Document
title: "mo2d Technical Whitepaper v8.0: Projective Geometry, Lie-Algebra Twist Field & MVCC Complete Edition"
description: Authoritative v8.0 constitutional specification of the Stroke–Field Architecture (SF), unifying Human · Code · AI tri-symbiosis with true projective log-radius homogeneous coordinates Gamma(u) = (wx, wy, w*rho, w) in RP^3 (r = r_unit * exp(rho) > 0 everywhere) & decoupled lifted depth z, 120Hz SE(2) Lie-algebra twist exponential field eliminating normal caustics at 160-degree sharp folds, Root Boundary Pins for peripherals, orthogonal MVCC Epoch Overlay time branches (Committed + Overlay_k with zero Stroke privilege bits), piecewise C^0/C^1 rational spline exact split/join closure, Read-Only Storage SSA unary FieldFn, and O(1) RBF field folding.
tags: [whitepaper, v8.0, stroke-field, sf-architecture, tri-equivalence, projective-geometry, log-radius, se2-lie-algebra, twist-field, mvcc, epoch-overlay, root-boundary-pins, piecewise-spline, read-only-storage-ssa, field-folding, reversible-algebra, gpu-resident]
status: draft
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-19T08:37:35Z" }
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
## An AI-Native Tri-Isomorphic Engine Based on the Stroke–Field Architecture (SF)
**Version: v8.0 (Projective Geometry, Lie-Algebra Twist Field & MVCC Complete Edition) | Formal Mathematical & System Architecture Specification**

---

### Abstract

Traditional game engines and authoring tools are not only trapped in heterogeneous concept bloat—they are fundamentally incapable of hosting true **AI-Native Games**, where humans emit discrete key events, code steps hidden matrices, and AI outputs static pixel frames. Locked in three incompatible representations, pure pixel world models suffer from latency, physical interpenetration, and sluggish controls.

Building on the Stroke–Field Architecture (SF)[^vision-doc][^whitepaper-v7-doc], **v8.0** closes every remaining differential-geometric, physical, and transactional singularity with five rigorous completions:

1. **True Projective Log-Radius Homogeneous Coordinates (`RP^3`) & Decoupled Depth `z`**: The sole atomic entity is a double-buffered piecewise $C^0/C^1$ quadratic rational Bézier spline $s = (\Gamma_t, \Gamma_{t-\Delta t}, z, k)$ whose control points reside natively in **real projective 3-space $\mathbb{R}\mathbb{P}^3$** as `vec4<f32>` tuples $\Gamma(u) = (w x,\, w y,\, w \rho,\, w)$. Encoding log-radius $\rho(u) = \ln(r(u) / r_{\text{unit}}) \in (-\infty, +\infty)$ allows unbounded second-order Verlet oscillation ($\rho_{t+\Delta t} = 2\rho_t - \rho_{t-\Delta t} + a_\rho \Delta t^2$) while strictly guaranteeing positive physical stroke thickness $r(u) = r_{\text{unit}} e^{\rho(u)} > 0$ everywhere—eliminating $r \le 0$ inversion singularities forever. Continuous lifted depth $z: [0, 1] \to \mathbb{R}$ is decoupled from planar Euclidean arc length $L = \int \sqrt{\dot{x}^2 + \dot{y}^2}\,du$.
2. **$SE(2)$ Lie-Algebra Twist Exponential Field (Zero Caustic Self-Intersection)**: AI authors expressive flesh strokes once in static dimensionless intrinsic `(u, n)` coordinates at rest; during **120Hz** motion, code's physical skeleton drives flesh via a **Log-Euclidean $SE(2)$ Lie-Algebra Twist Exponential Field**:
   $$\mathbf{x}_t = \exp_{\mathfrak{se}(2)}\!\left(\sum_m w_m(\mathbf{x}_0) \cdot \log_{SE(2)}\!\big(T_t(u_m)\,T_0^{-1}(u_m)\big)\right)\mathbf{x}_0$$
   guaranteeing a global orientation-preserving diffeomorphism ($\det(J) > 0$) that completely eliminates normal caustic overlap ($n > 1/\kappa$) and elbow/joint candy-wrapper collapse even under extreme **$160^\circ$ sharp folds**.
3. **Root Boundary Pins (Pure Peripheral & Viewport Closure)**: Hardware inputs (keyboards, joysticks, styluses, hardware clocks) are formalized as **exterior Root World Loop boundary pins** explicitly wired through Membrane Portal Pins into target loops—eliminating hidden `InputEvent` dispatch tables while keeping viewport export 100% pure and homoiconic.
4. **MVCC Time Branch Layer (Epoch Overlay)**: AI draft proposals and speculative physics previews live on orthogonal read-only **MVCC Time Branches (`Overlay_k`)** layered over the single deterministic **`Committed`** world—atomically merged via `commit_branch(k)`. `Stroke.flags` remains locked at **2 pure geometric bits (`IS_CLOSED | IS_CLIP`, zero privilege flags)** with zero pollution of physics envelopes or `child_lineage_mask`.
5. **Piecewise Rational Spline Exact Closure**: Every `Stroke` is an explicit piecewise $C^0/C^1$ quadratic rational Bézier spline backed by cache-line-aligned 64-byte `ProjectiveRationalSegment` records. `split` (De Casteljau knot insertion) and `join` (lossless segment-slice concatenation with zero degree reduction) are **100% arc-length and curvature exact inverses**, closing all four reversible adjoint primitive pairs alongside Read-Only Storage SSA unary `FieldFn` and $O(1)$ Periodic RBF Field Folding.

---

### 1. First Principles & Tri-Agent Symbiosis (The Tri-Agent SF Principle)

#### 1.1 Tri-Agent Complementarity Axiom for AI-Native Games
A living AI-native interactive world emerges from three co-equal operators speaking one geometric language:
* **Human (Active Consciousness & Soul)**: Provides free will, tactical intent, and aesthetic judgment. Human input is never a hidden `KeyCode` event—it is either a direct freehand stroke or a directed **Intent Field Guide** extruded from a character loop wired to **Root Boundary Pins**.
* **Code (`FieldFn` — Exact Physics & Skeleton)**: Enforces energy-conserving Verlet dynamics, penetration-free SDF collisions, and exact projective conics at **120Hz** on GPU, sculpting rock-solid **Kinematic Bone Field Guides**.
* **AI (Foundation Model — Aesthetic Emergence & Living Flesh)**: Anchors onto code's skeleton and human intent guides in dimensionless `(u, n)` coordinates at **5–15Hz**, growing flowing drapery, cracks, VFX streamlines, and narrative terrain. Carried by the **120Hz $SE(2)$ Twist Exponential Field**, AI flesh tracks every sharp bend smoothly with zero flicker, while every new stroke AI draws immediately enters the physical collision manifold on the next frame.

#### 1.2 Root Boundary Pins (Zero Hidden Event Bus)
Every external hardware peripheral (keyboard vector, analog stick, stylus pressure, wall-clock step $\Delta t$, audio microphone) is represented strictly as a **Boundary Pin mounted on the interior wall of the Root World Loop** (`World_0`):
* Connecting a character's thruster guide stroke to `RootPin::StickL` via standard Membrane Portal Pins (`snap`) grants player control with **zero hidden input listener registries**;
* Disconnecting (`unsnap`) or setting `RootPin::Clock_dt = 0` cleanly pauses time without introducing any `IS_PAUSED` or `IS_EDITOR_MODE` privilege flag;
* Framing any sub-region with a Viewport Loop exports the exact visible geometry with zero hidden debug widgets.

#### 1.3 Stroke–Field Binary Duality
* **Tangible Stroke (`Stroke`)**: Open strokes represent bodies, bones, trajectories, and signal wires; closed strokes ($\Gamma(0) = \Gamma(1)$) form fractal loop membranes (unifying components, clipping masks, badge containers, and algebraic effect scopes)—**a loop is not a separate entity; it is simply a closed stroke**.
* **Intangible Field (`Field`)**: The stroke is the 1D geometric cause; the field is the 2D/3D continuous transport law cast by the stroke and unary pure function `FieldFn`.

---

### 2. Axioms of the `Stroke`: Projective $\mathbb{R}\mathbb{P}^3$ Log-Radius & Piecewise Spline Closure

#### 2.1 True Projective Log-Radius Homogeneous Coordinates ($\mathbb{R}\mathbb{P}^3$)
The sole atomic substance in the universe is the minimal quadruple:
$$s = (\Gamma_t,\; \Gamma_{t-\Delta t},\; z,\; k)$$
where each control vertex of the quadratic rational Bézier spline is stored in **true projective homogeneous coordinates** natively aligned to `vec4<f32>`:
$$\mathbf{P}_i^{\text{hom}} = \big(w_i x_i,\; w_i y_i,\; w_i \rho_i,\; w_i\big) \in \mathbb{R}\mathbb{P}^3, \qquad w_i > 0$$
Evaluating the homogeneous curve $\Gamma(u) = (1-u)^2 \mathbf{P}_0^{\text{hom}} + 2u(1-u)\mathbf{P}_1^{\text{hom}} + u^2 \mathbf{P}_2^{\text{hom}} = (X(u), Y(u), R_{\log}(u), W(u))$ and dehomogenizing yields:
$$x(u) = \frac{X(u)}{W(u)}, \qquad y(u) = \frac{Y(u)}{W(u)}, \qquad \rho(u) = \frac{R_{\log}(u)}{W(u)}$$
with **strictly positive physical capsule radius**:
$$r(u) = r_{\text{unit}} \cdot \exp\big(\rho(u)\big) > 0, \qquad \forall\,\rho(u) \in (-\infty, +\infty)$$

* **Why Log-Radius $\rho(u)$ Solves Verlet Singularity**: In linear radius space $r(u)$, second-order Verlet momentum ($r_{t+\Delta t} = 2r_t - r_{t-\Delta t} + a_r \Delta t^2$) easily overshoots into $r \le 0$, inverting capsule normals and crashing SDF evaluation. In log-radius space $\rho(u) = \ln(r(u) / r_{\text{unit}})$, the domain is unconstrained $(-\infty, +\infty)$: multiplicative scale ratios become linear additions ($\Delta \rho$), energetic jelly/sound-wave pulsation never hits a boundary clamp, and $r(u) = r_{\text{unit}} e^{\rho(u)}$ remains strictly positive everywhere.
* **True Projective Conic Precision**: Storing $w_i$ directly in the fourth lane of `vec4<f32>` means lines, exact circular arcs ($w_1 = \cos(\theta/2)$), ellipses, and 3D projective conic projections share one SIMD-native projective interpolation kernel without separate weight unpacking.
* **Decoupled Continuous Lifted Depth $z(u)$**: Continuous depth $z: [0, 1] \to \mathbb{R}$ is stored as a separate quadratic profile `(z0, z1, z2)` per segment (packed into the same 64-byte cache line with `rest_arc_len`). Planar arc length $L = \int_0^1 \sqrt{\dot{x}^2 + \dot{y}^2}\,du$ and XPBD stretch constraints remain strictly invariant under 2.5D depth lifts `push(dz)`, preventing accidental rubber-band stretching when sorting strokes in front/behind one another.

#### 2.2 Piecewise $C^0/C^1$ Rational Quadratic Spline Closure
A `Stroke` is explicitly defined as a contiguous slice of **piecewise $C^0/C^1$ quadratic rational Bézier segments** (`curr_seg_range: (u32, u32)`):
* **`split` (Exact Knot Insertion)**: Applying De Casteljau subdivision in homogeneous $\mathbb{R}\mathbb{P}^3$ coordinates splits one segment at $u^*$ into two exact rational quadratic segments whose union is bit-for-bit geometrically identical to the original curve.
* **`join` (Lossless Segment-Slice Concatenation)**: Joining two endpoint-adjacent strokes concatenates their segment slices in the arena (preserving internal knot positions and $C^0/C^1$ continuity) with **zero lossy degree-reduction fitting**. Consequently, `join(split(s, u*)) ≡ s` with **0.0 arc-length and curvature drift**.

#### 2.3 Minimal 2-Bit Geometric Flags & Orthogonal Clipping vs. Derived Envelopes
* **`Stroke.flags` (Zero Privilege Bits)**: Locked strictly to **2 pure geometric predicates**:
  * `IS_CLOSED = 1 << 0`: Geometric Jordan loop predicate ($\|\gamma(1) - \gamma(0)\| \le \min(r(0), r(1))$);
  * `IS_CLIP = 1 << 1`: Intrinsic winding-number clipping switch (clips children escaping $D(l)$ via SDF).
  * All editor-mode or AI-branch privilege flags (`IS_GUIDE`, `IS_EDITOR_ONLY`, `IS_SUPERPOSITION`) are permanently abolished.
* **Intrinsic Clipping vs. Unidirectional Derived Smooth Envelope**: A loop's true geometric boundary $l$ governs winding clipping and exact collision; smooth liquid outer envelopes (e.g., `smin_liquid` metaball skinning or inflated aura contours) are **purely unidirectional GPU-derived read-only views** over the committed child set—never mutating `parent_loop` topology or feeding back into Phase-1 containment loops.

---

### 3. Axioms of the `Field`: $SE(2)$ Lie-Algebra Twist Field & Read-Only Storage SSA

#### 3.1 Static Intrinsic `(u, n)` Authoring + 120Hz $SE(2)$ Lie-Algebra Twist Transport
Naive Frenet-frame normal extrusion $\mathbf{x}_t = \gamma_t(u) + n\,\mathbf{N}_t(u)$ suffers from a classic differential-geometry singularity: whenever a physical guide bends tightly so that local curvature exceeds offset distance ($n > 1/\kappa(u)$), offset normals cross, forming **caustic self-intersections** and collapsing character elbows or flowing robes inside out.

**mo2d v8.0** resolves this cleanly by separating **static placement** from **dynamic transport**:
1. **Static Intrinsic Authoring (Rest Pose $t = 0$)**: AI and humans specify stroke anchors in dimensionless local Frenet coordinates `(u, n)` relative to a rest guide stroke $\gamma_0$ (zero absolute coordinate mental arithmetic for LLMs). At binding time, the kernel caches each vertex's rest world position $\mathbf{x}_0$ and compact guide-sample weights $w_m(\mathbf{x}_0) \ge 0$ ($\sum_m w_m = 1$, derived automatically from capsule SDF falloff).
2. **120Hz Dynamic Transport via $SE(2)$ Lie-Algebra Twist Exponential**: At each physics frame $t$, every guide sample $u_m$ has a rest rigid frame $T_0(u_m) \in SE(2)$ and a live frame $T_t(u_m) \in SE(2)$ determined by the guide's tangent and position. The relative rigid motion $\Delta T_m = T_t(u_m) T_0^{-1}(u_m) \in SE(2)$ is mapped into the planar Lie algebra $\mathfrak{se}(2)$ via the exact closed-form logarithm $\xi_m = (\omega_m, v_{x,m}, v_{y,m}) = \log_{SE(2)}(\Delta T_m)$, blended linearly in the vector space $\mathfrak{se}(2)$, and exponentiated back onto $\mathbf{x}_0$:
   $$\bar{\xi}(\mathbf{x}_0) = \sum_m w_m(\mathbf{x}_0)\,\log_{SE(2)}\!\big(T_t(u_m)\,T_0^{-1}(u_m)\big) \in \mathfrak{se}(2)$$
   $$\mathbf{x}_t = \exp_{\mathfrak{se}(2)}\!\big(\bar{\xi}(\mathbf{x}_0)\big)\,\mathbf{x}_0$$
   * **Exact Closed-Form GPU Math**: Both `se2_log` and `se2_exp_apply` require only one `sin`/`cos` pair and $O(1)$ flops per vertex, with smooth second-order Taylor guards (`abs(theta) < 1e-3`) eliminating $0/0$ division noise near pure translation.
   * **Global Diffeomorphism Guarantee ($\det(J) > 0$)**: Because blending occurs in the Lie algebra $\mathfrak{se}(2)$ rather than linearly interpolating matrices (which shrinks volumes in LBS) or projecting along raw normals (which creates caustics at $n > 1/\kappa$), volume is preserved across **$160^\circ$ sharp bends** with zero elbow pinching, zero normal flip, and zero flicker between 120Hz code bones and 5–15Hz async AI flesh.

#### 3.2 Unary `FieldFn` (Read-Only Storage SSA) & $O(1)$ Periodic RBF Field Folding
* **Unary `FieldFn` over Read-Only Storage SSA**: External media (textures, PCM audio buffers, `.ttf` glyph tables, `.glb` 3D meshes) and procedural laws are unified as a single unary stateless function handle `FieldFnHandle`. Its WAST body uses **Read-Only Storage SSA**—banning mutable linear memory (`memory.grow`, `*.store`) while permitting indexed read-only constant storage lookups (`sample_const_lut`)—compiling with zero impedance to both **GPU WGSL Compute** and **CPU Wasm SIMD**.
* **Periodic Diffeomorphic RBF Field Folding**: Interactive freehand elastic warps (`push` Gaussian RBF kernels enforcing $\|\mathbf{v}\| < \sqrt{e}\,\sigma \implies \det(J) > 0$) are capped at **`MAX_ACTIVE_RBF_OPS = 16`** per loop. Exceeding 16 active kernels triggers a GPU Compute pass that folds the accumulated inverse displacement chain into a persistent $32 \times 32$ `RG16F` bicubic UV grid (`FoldedDisplacementGrid`), locking fragment-shader warp cost strictly to **$O(1)$** regardless of editing session length.

---

### 4. MVCC Time Branch Layer & Four Closed Reversible Primitive Pairs

#### 4.1 Orthogonal MVCC Time Branch Layer (`Committed` + `Overlay_k`)
Instead of tagging speculative strokes with a mutable `IS_SUPERPOSITION` flag inside the main arena (which risked leaking ghost strokes into physics colliders, derived envelopes, or 64-bit `child_lineage_mask` bitsets), v8.0 elevates concurrency and AI suggestion staging into an orthogonal **Multi-Version Concurrency Control (MVCC) Epoch Overlay**:
* **`Committed` World**: The single authoritative epoch consumed by 120Hz Verlet/XPBD physics, `FieldFn` collision queries, derived smooth envelopes, and `child_lineage_mask`.
* **Read-Only Draft Branches (`Overlay_k`)**: Each AI agent or speculative tool writes `?` proposals into an isolated lightweight delta overlay `Overlay_k` referencing a base `Committed` epoch. The GPU renderer renders `Overlay_k` in a dedicated read-only breathing-dash ghost pass with zero impact on deterministic physics.
* **Atomic Collapse (`commit_branch(k)` / `pick`)**: Accepting proposal branch `k` atomically merges `Overlay_k`'s `StrokeOp` records into the next `Committed` frame commit; discarding branch `k` drops `Overlay_k` in $O(1)$ with zero tombstone residue.

#### 4.2 Four Closed Reversible Adjoint Primitive Pairs (Plus Unary `field`)
Human gestures, Root Boundary Pin inputs, AI streaming stylus tokens (`RFC-005`), and the kernel reducer share **one zero-translation, strictly reversible algebra** ($\mathcal{U}_t = \mathcal{U}_{t+\Delta t} \ominus \delta_t$):

| Primitive Pair | Reduction Phase | Forward Semantics | Exact Adjoint Inverse |
| :--- | :--- | :--- | :--- |
| **`push` / `-push`** | Phase 1 (Metric) | Abelian 4D perturbation $\Delta(t, n, z, \rho)$ in Frenet + depth + log-radius space (`prev_only` toggles covariant edit vs. contravariant Verlet impulse) | Negated perturbation $-\Delta(t, n, z, \rho)$ |
| **`split` / `join`** | Phase 2 (Spline Knot) | Homogeneous $\mathbb{R}\mathbb{P}^3$ De Casteljau knot insertion at descending $u^*$ ($1 \to 2$) | Lossless segment-slice concatenation at shared endpoint ($2 \to 1$, exact curvature/arc-length inverse) |
| **`draw\|fork` / `erase`** | Phase 3A (Birth/Death) | Create new spline (`draw`) or lineage-bucketed CoW prototype clone (`fork`) | Zero-absorption removal archiving pre-state in `tombstone_slot` (`erase`) |
| **`snap` / `unsnap`** | Phase 3B (Topology) | Latch endpoint, Membrane Portal Pin (incl. Root Boundary Pins), or `parent_loop` containment | Detach endpoint, portal pin, or parent latch (`unsnap`) |
| **`field`** *(declarative)* | Phase 3B (Binding) | Mount or swap unary Read-Only Storage SSA `FieldFnHandle` on a closed loop | Restore previous `Option<FieldFnHandle>` |

---

### 5. Reordered Lock-Free Three-Phase Stratified Reduction

At frame boundary `commit_frame(dt_curr, dt_prev)`, all committed `StrokeOp` deltas reduce deterministically with zero global locks:

1. **Phase 1 — Continuous Projective Metric & Verlet/XPBD Phase (`Push` / `-Push`)**:
   * Accumulate all 4-component perturbations $\sum (\Delta t, \Delta n, \Delta z, \Delta \rho)$ in parallel inside the Abelian group.
   * Execute time-corrected Position Verlet on `(x, y)` and unbounded log-radius `rho` (plus optional `z` lift inertia), computing physical radius $r = r_{\text{unit}} e^\rho > 0$ strictly everywhere.
   * Run 4–8 local XPBD iterations preserving planar Euclidean arc length `rest_arc_len` (decoupled from `z`), sibling SDF separation, and the **Elastic Membrane Invariant** (keeping latched `parent_loop` visually and topologically synchronized without Point-in-Loop re-inference).
   * Evaluate 120Hz $SE(2)$ Lie-algebra twist transport (`se2_log` / `se2_exp_apply`) for all guide-bound flesh strokes, then swap double-buffer snapshots.
2. **Phase 2 — Piecewise Spline Knot Reparameterization Phase (`Split` / `Join`)**:
   * Execute descending-parameter homogeneous De Casteljau `Split` subdivisions ($1.0 > u_{(m)} > \dots > u_{(1)} > 0.0$) and lossless segment-slice `Join` concatenations, updating `curr_seg_range` / `prev_seg_range` while preserving exact geometry and momentum continuity.
3. **Phase 3 — Hypergraph Birth/Death & Topological Rewiring (`Phase 3A` + `Phase 3B`)**:
   * **Phase 3A (`Draw` / `Fork` / `Erase`)**: Allocate new strokes or lineage-bucketed CoW clones; apply absorbing-zero `Erase` (archiving snapshots in `tombstone_slot` and absorbing any ops targeting erased IDs).
   * **Phase 3B (`Snap` / `Unsnap` / `Field`)**: Update `MembranePin` relays (including Root Boundary Pins), `parent_loop` pointers, 64-bit `child_lineage_mask` bitsets, and unary `FieldFnHandle` mounts. Package sparse CPU mutations into `< 4 KB` `DirtyBufferSlice` uploads to the GPU-resident arena.

---

### 6. GPU-Resident Heterogeneous Four-Core Reference Architecture

| Core Module | Role in v8.0 SF | Normative Spec |
| :--- | :--- | :--- |
| **`mo2d-stroke`** | 64-byte cache-line `ProjectiveRationalSegment` SoA arena, Lineage-Bucketed Flat SoA, 2-bit `IS_CLOSED \| IS_CLIP` flags, MVCC `Overlay_k`, Root Boundary Pins, and 3-phase reducer | [`RFC-001 (v3.0)`](specs/01-stroke-arena-layout.md) |
| **`mo2d-field-gpu`** | $16 \times 16$ tile-culled single-pass WGSL SDF evaluator, projective log-radius decoding ($r = r_{\text{unit}} e^\rho$), `se2_log` / `se2_exp_apply` 120Hz twist field, continuous-$z$ `smin_liquid`, $O(1)$ `FoldedDisplacementGrid`, MVCC ghost pass & Nyquist SDF Atlas fallback | [`RFC-002 (v3.0)`](specs/02-field-sdf-gpu-pipeline.md) |
| **`mo2d-field-wast`** | Read-Only Storage / Pure-SSA unary `FieldFn` validator, dual-target WGSL Compute + CPU Wasm SIMD lowering, universal projection-to-strokes CoW styling & Lineage Batch Lifting | [`RFC-003 (v3.0)`](specs/03-field-wast-abi.md) |
| **`mo2d-field-audio`** | Phase-1 continuous stroke envelope sampling directly to real-time lock-free PCM audio buffers via `FieldFn` const LUTs | [`Genesis Seeds`](genesis-seed-world/standard-library.md) |

---

### Appendix: Engineering Validation Readiness (Stage 1 Target)

With v8.0 achieving full mathematical and transactional closure, the architecture is ready for **Stage 1 interactive verification**: a zero-dependency single-file browser prototype demonstrating live $SE(2)$ Lie-algebra twist field $160^\circ$ sharp-fold stability (contrasted directly against naive Frenet normal collapse), double-buffered Verlet log-radius afterimages, and 2.5D liquid SDF fusion at 120Hz.
