---
type: Design Document
title: "Mathematical Foundations: Five Axioms from Parametric 1-Manifolds, Operator Coalgebras, and Bidirectional Lenses"
description: First-principles mathematical derivation of the mo2d architecture as a parametric 1-manifold + pure-morphism DAG / coalgebra kernel — five axioms covering bootstrapped ECS ontology, orthogonal spatial/render decomposition, closed operator algebra (`Map`/`Gen`/`Solve`/`Fold` + `Slice` observation functor), Human-AI bidirectional lens duality (bridging general differential Jacobians to D43/D46 canonical affine closure), and four-layer strict reduction.
tags: [mathematics, first-principles, manifold, coalgebra, category-theory, bidirectional-lens, ecs, d14, d15, d19, d30, d34, d35, d36, d37, d38, d39, d40, d41, d42, d43, d44, d45, d46]
status: draft
generated: { by: zcode-agent/gemini-4-hydrogen, at: "2026-12-16T08:02:38Z" }
sources:
  - id: decisions-doc
    resource: /decisions.md
    title: "This bundle: Architecture Decision Register (D1–D46)"
  - id: kernel-spec-doc
    resource: /kernel-spec.md
    title: "This bundle: mo2d Kernel Spec (D1–D46)"
  - id: vision-doc
    resource: /vision.md
    title: "This bundle: Vision (Bootstrapped ECS Truth, 2D Line Visualization)"
  - id: line-model-doc
    resource: /line-model.md
    title: "This bundle: Everything is Lines"
  - id: line-projection-doc
    resource: /line-projection.md
    title: "This bundle: 1D Manifolds & Bidirectional Lenses"
  - id: relations-doc
    resource: /relations.md
    title: "This bundle: RenderNode, Paint & Computational Operators"
  - id: ai-interaction-doc
    resource: /ai-interaction.md
    title: "This bundle: AI-Native Interaction"
  - id: architecture-doc
    resource: /architecture.md
    title: "This bundle: Architecture Draft"
  - id: lines-doc
    resource: /lines.md
    title: "This bundle: Lines All the Way (Space, Time, Generation, Stream)"
---

**English** | [简体中文](math-foundations.zh-CN.md)

# Mathematical Foundations: Five Axioms from Parametric 1-Manifolds, Operator Coalgebras, and Bidirectional Lenses

> **Role of this document**: A first-principles mathematical synthesis showing why mo2d's frozen kernel ([kernel-spec.md](kernel-spec.md)[^kernel-spec-doc], [decisions.md](decisions.md) D1–D46[^decisions-doc]) takes its exact minimal form. Where intuitive differential-geometric constructions were tightened during engineering stabilization (specifically D37 depth/order equivalence, D42 separated `EventLog`, D45 pure `Solve.targets`, and D43/D46 canonical affine lens bounds), this document derives both the general mathematical idea and its exact normative D1–D46 realization so there is only one single truth across the bundle.

Traditional 2D engines struggle with AI co-editing and architectural evolution because they hardcode **view-layer domain artifacts** (layers, bones, timeline widgets, gizmos) as incompatible storage classes. Starting from first principles, mo2d uses a single mathematical kernel — **Parametric 1-Manifolds + a Pure-Morphism DAG / State Coalgebra**:

- The **truth layer** converges to a minimal orthogonal ECS relational algebra (serving AI's discrete symbolic reasoning).
- The **human interface** is defined as a holomorphic slice projection of that algebra into 1D parameter curve space $\gamma: I \to \mathcal{M}$ (serving human continuous spatial intuition).
- **Bidirectional Lenses** close the read/write isomorphism between both faces.

The entire engine derives layer by layer from **five mathematical axioms**.

---

## 1. Axiom I — Ontology: Bootstrapped ECS & "Everything is a 1-Manifold"

If *"everything is an entity, every entity is visualizable, hence everything is lines"*[^vision-doc], then mathematically the system must contain **zero invisible black-box configuration** and **zero privileged UI objects**.

### 1.1 Bootstrapped Relational Algebra (Bootstrapped ECS)

- **State space**: The universe's sole truth state is a sparse component tensor over a finite entity set $E$:
  $$\mathcal{W} = \prod_{k} \bigl(E \rightharpoonup C_k\bigr)$$
- **Bootstrapping (D13 / D19)**: Component schemas, operator contracts (`mo2d/component/*`, `mo2d/operator/*`, `mo2d/macro/*`), and even the editor's viewport camera and guide lines live inside the same queryable entity universe $E$ (`Query ECS`, D19 static-schema read-only views for built-ins plus mutable document entities)[^architecture-doc][^decisions-doc]. Only the minimal native seed (tick clock, SoA storage, DAG scheduler, command dispatch, codec, rasterizer) never self-hosts. Reading a project requires no class-hierarchy walker — AI queries flat relational tables.

### 1.2 Geometry Axiom: Everything is a Parametric 1-Manifold

- **What is a "line"?** Mathematically, a compact piecewise-smooth 1-dimensional manifold:
  $$\gamma : I \longrightarrow \mathcal{M}$$
  In the normalized unit parameterization $t \in [0, 1]$, every manifold parameterizes over a concrete strictly monotone integer coordinate `u: i64` stored in truth (`u = tick` in `Time`, $k \cdot 2^{32}$ midpoint subdivision in `Space`, D7/D18/D22/D25)[^line-model-doc], with L3 continuous profile lookup linearly normalizing $t \in [0, 1] \mapsto u = \operatorname{lerp}(u_{\min}, u_{\max}, t)$ (D44).
- **Lines in space**: When the target manifold is $\mathcal{M} = \mathbb{R}^3$ (representing planar $\mathbb{R}^2$ and depth-ordered 2.5D $\mathbb{R}^2 \times \mathbb{R}_z$ with zero `Vec2` exceptions under D42/D44), $\gamma(s)$ gives contours, brush spines, warp lattices (`z = 0`), and rig bones. **Regions (faces)** are not a fourth geometry primitive: they are closed 1-cycles ($\partial \Gamma = 0$, or oriented manifold intervals `RenderContent::Intervals`) filled via topological winding rules (`even-odd` / `non-zero`, D12/D34).
- **Lines in time and control**: When the domain is $t \in \mathbb{R}$ (`Time`), animation keyframe tracks $f: \mathbb{R}_t \to T$ ($T \in \{\text{Vec3}, \text{Scalar}, \text{Color}\}$) are equally 1-manifolds (`ChannelKernel::{Step, Linear, EaseBezier}`, whereas `Manifold<Space, Vec3>` restricts to `CurveKernel::{Linear, CubicBezierSpace}` forbidding `Step` jumps under D44). Easing curves, stroke width envelopes (`width_profile`), color profiles (`color_profile`), and gradient color ramps (`ramp`) are all 1-manifolds over different codomains.
- **Boundary on discrete occurrences (D42)**: Purely discrete point occurrences (host input triggers, taps, external async signals) have no continuous interpolation kernel (`CurveKernel`/`ChannelKernel`) and are separated out of `LineCore` into an append-only, reversible **`EventLog = [(tick: i64, seq: u32, Event)]`**, which projects read-only into step lanes (`gesture/<target>`) at view time[^kernel-spec-doc].
- **Corollary**: Once an engine possesses one unified mechanism to render and edit parametric 1-manifolds $\gamma$, geometric paths, motion trajectories, timeline tracks, gradients, profiles, and control lattices naturally share the **exact same** 2D line visualization and editing primitives.

---

## 2. Axiom II — Space & Rendering: Orthogonal Decomposition of Geometry, Material, and Topological Order

To prevent component bloat and polymorphic branching, spatial existence decomposes along three **strictly orthogonal mathematical axes** (preserving the exact 3 core components of `LineCore`, `Paint`, and `RenderNode` under D16/D30/D34/D41/D44)[^relations-doc][^kernel-spec-doc]:

| Orthogonal Dimension | Mathematical Essence | Normative ECS Realization & Boundary | Rationale |
|---|---|---|---|
| **1. Source Manifold (`LineCore`)** | Piecewise continuous map $\Gamma: \bigsqcup I_i \to T$, $T \in \{\text{Vec3}, \text{Scalar}, \text{Color}\}$ | Expresses pure geometry topology & knot parameters (`CurveKernel` on `Space/Vec3`; `ChannelKernel` on `Time` or `Space/(Scalar\|Color)`) with zero paint, visibility, or hierarchy state (D22/D26/D42/D44). | One manifold can be shared by multiple renderers as stroke geometry, clip mask, motion track, profile envelope, or constraint target. |
| **2. Field-Sampled Material (`Paint`)** | Fiber-bundle section / arc-length & spatial field $P: [0,1]_s \times \mathbb{R}^2 \to \text{Color} \times \mathbb{R}_w$ | Holds solid/media fills, L3-sampled 1D envelopes (`width_profile`, `color_profile` via $t \in [0, 1] \to [u_{\min}, u_{\max}]$), `FillSource::Gradient { kind, axis, ramp }` (`axis`: 2-knot `Manifold<Space, Vec3>`, `ramp`: `Manifold<Space, Color>`), and topology-invariant rest-coordinate `Media` UV projection; attached via `PaintSource ∈ {SelfPaint, Shared(EntityId), ClipOnly}` and evaluated strictly at L3 rasterization (D27/D30/D34/D36/D42/D44). | Strips render-time visual decoration completely out of the logical evaluation DAG (`inval.rs` tracks only `LineCore → RenderNode` render-dirty edges). |
| **3. Compositing Topology (`RenderNode`)** | Affine frame + partial-order tree & blending algebra $(z, \text{order}) \in \mathbb{R} \times \mathbb{Z}$ | Orthogonal sum type carrying affine frame `transform: Transform` ($M_{\text{world}} = M_{\text{parent}} \cdot M_{\text{local}}$, D41), common compositing fields (`order`, `clip`, `visible`, `opacity`, `blend`), and mutually exclusive `RenderContent ∈ {Scope, Intervals, Derived}` (D34). | Decouples $O(1)$ rigid/affine subtree framing from topology; cleanly orthogonally separates physical depth ($z$) from 2D painter's order ($\text{order}$). |

> **Normative Realization of Lexicographic $(z, \text{order})$ (D37)**: On opaque geometry, hardware pre-order traversal sorted by local `RenderNode.order` paired with fixed **`DepthFunc::LessEqual` (`<=`)** realizes lexicographic $(z, \text{order})$ occlusion **with zero extra runtime sort keys and zero `is_3d`/`depthMode` switches**: when $z_1 \neq z_2$, smaller/closer $z$ wins; when $z_1 = z_2$ (pure 2D or coplanar 2.5D), `<=` lets the later pre-order `order` overwrite cleanly (breaking coplanar Z-fighting deterministically). Non-default `Scope` nodes (`opacity < 1.0`, `blend ≠ Normal`, or `clip.is_some()`) form offscreen flattening barriers aligned with CSS Stacking Contexts[^decisions-doc][^kernel-spec-doc].

---

## 3. Axiom III — Dynamics: Minimal Complete Operator Algebra + Observation Functor

Dynamic behaviors (time tracks, bounding-box transforms, skeletal skinning, booleans, constraints, physics, interaction) never invent isolated ad-hoc engines. All state and geometry computation converges into a **minimal closed 4-operator algebra** over the entity relation graph $G = (E, R)$, paired with a **pure observation functor (`Slice`)** (D15/D23/D31/D35/D36/D39/D45)[^relations-doc][^lines-doc]:

1. **Stateless Functor in the DAG — `Map { target, expr: PureExpr }`** (D20/D36/D41/D42):
   - *Form*: $y = F(x_1, \dots, x_n)$, memoryless, topology-preserving, statically analyzable DAG morphism.
   - *Coverage*: Collapses into one capability-free `PureExpr` AST with **3 irreducible intrinsics**: temporal/LUT sampling `sample(M, u)`, affine box frame `box_xform(rest_box, curr_box) -> Transform`, and deterministic skeletal skinning `lbs_deform(rest_bones, curr_bones, falloff, pos)` (inlinable to SIMD and AOT `--target wgsl`). Same inputs at tick $t$ yield identical output.
2. **1-Chain Topological Constructor — `Gen { kind: GenKernel }`** (D31/D33/D37/D39/D44):
   - *Form*: $\Gamma_{\text{out}} = \mathcal{G}(\Gamma_1, \Gamma_2, \dots) \to \text{DerivedPaths}$ (locked to the local 2D XY plane before `RenderNode.transform`, emitting ephemeral non-addressable streams).
   - *Coverage*: Closed over **3 irreducible 2D topology kernels**: `Bool2D` (planar arrangement & 2D booleans), `Offset2D` (stroke/contour expansion), and `TextOutline` (sole `Font` consumer), admitting compile-time `GenCapMask` dead-kernel tree-shaking in AOT. Parametric basic shapes stay outside `Gen` as L4 `macro.draw_shape` macros expanding directly into addressable `LineCore` (D38/D39).
3. **Intra-Step Geometric Fixed-Point Projection — `Solve`** (D15/D23/D37/D45):
   - *Form*: $x_{k+1} = \operatorname{Proj}(x_k)$, iterative fixed-point solver `LineCore.pos = Solve(rest_geometry, targets, pins, limits)`.
   - *Coverage*: Maintains rest segment lengths, angle limits, `Pin < Driven < Free` compliance, and bidirectional coincident seams in native `Vec3`. Upstream drivers write explicit `Solve.targets` slots so **`Solve` is the sole exclusive writer of constrained `LineCore.pos`** (zero-exception D23 Single-Writer, D45).
4. **Causal State Coalgebra — `Fold`** (D21/D35/D42):
   - *Form*: $(\sigma_{t+\Delta t}, \text{Effects}[]) = \Phi(\sigma_t, u_t, \Delta t)$. Introduces per-entity causal slots (`CausalStore = BTreeMap<EntityId, SigmaSlot>`), quarantining memory and external side-effect intents (`Effects[]`) strictly inside a deterministic causal step phase consuming `EventLog`.
   - *Coverage*: Orthogonally splits into **`FoldKernel::Discrete`** (sparse event/edge-triggered interaction state machines, sole emitter of `Effects[]`, and 2D projected-plane `overlap` triggers) and **`FoldKernel::Integrate`** (fixed 240 Hz symplectic physics / Verlet chains / point-mass `ParticlePool` dynamics).
5. **Pure Observation Functor — `Slice`** (D35, [lines.md](lines.md)[^lines-doc]):
   - *Form*: $\pi_t : (\text{Doc}, \text{CausalStore}_t, t, \text{Cone}(Q)) \to \text{Scene}_{2D}$, realizing $\text{Frame}(t) = \text{Slice}(\text{doc}, \text{Fold}(0 \to t), t, \text{All})$.
   - *Role*: Composes downstream of `Fold` (`Slice ∘ Fold`), evaluating the DAG over dependency cone $\text{Cone}(Q)$ at observation tick $t$ and lazily materializing numeric `ParticlePool` dynamics into `DerivedPaths` for rendering without allocating intermediate frames during stepping.

**Architectural payoff**: The 4 computational operators (`Map`, `Gen`, `Solve`, `Fold`) plus the observation functor `Slice` form a mathematically complete orthogonal basis — stateless value mapping + variable-length 2D topology + intra-step constraints + stateful causal evolution + frame projection — requiring **zero 5th subsystem**.

---

## 4. Axiom IV — Human-AI Duality: Bidirectional Lenses & Algebraic Canonicalization

This axiom is the mathematical bridge making *"humans and AI equal first-class users"* work over one shared truth[^ai-interaction-doc][^line-projection-doc]:

- **AI face (algebraic side)**: Prefers discrete, unambiguous declarative transactions, `PureExpr` DAG compositions, and compile-time macros.
- **Human face (geometric side)**: Prefers dragging a line, control knot, or trajectory directly on the 2D canvas.

To preserve **Lens laws (`Get-Put` / `Put-Get` round-trip consistency)** without corrupting AI-authored expressions when a human drags a shape on screen:

### 4.1 Forward Projection (`Get` / Source-Manifold Intrinsic Projection, D40 / D43 / D46)

Instead of brittle pattern matching on outer AST shapes, the lens projector statically inspects the `PureExpr` **Read-Set and Intrinsic References** (`Sample`, `BoxXform`, `LbsDeform`). Whenever an entity reads a time manifold $M_t$, bounding box `curr_box`, or skeleton `curr_bones`, the lens unconditionally projects **the source manifold itself** onto the 2D stage (motion path, transform frame, keyframe track, skeleton wire). No matter how many layers of outer algebraic composition AI wraps around it, human control lines never vanish.

### 4.2 Inverse Write-Back (`Put`): Differential Jacobian Foundation & Canonical Affine Closure

- **General Differential Formulation (D40 insight)**: Given screen displacement $\Delta \mathbf{p} \in \mathbb{R}^2$ on a driven target, seeding source parameters $\theta$ with Forward Dual Numbers ($\theta + \epsilon I$) computes the exact local Jacobian $J = \frac{\partial \mathbf{p}}{\partial \theta}$ in one forward pass, yielding a pseudoinverse / damped least-squares (Levenberg-Marquardt) update $\Delta \theta = J^\dagger \Delta \mathbf{p}$ ($\theta \leftarrow \theta + \Delta \theta$) and locking cleanly when $\det(J^T J) \to 0$.
- **Normative Engineering Closure (D43 / D46)**: Arbitrary runtime nonlinear stepping and multi-source pinning heuristics risk step-by-step inversion drift and growing L1/L4 into a full Computer Algebra System (CAS). Therefore, mo2d's frozen normative contract (D43/D46) tightens D40's `Put` path strictly to an **exact closed-form affine inversion over a finite canonical affine structural normal form**: after L1 normalization and freezing non-writable subexpressions at current `tick`, L4 accepts direct write-back **only** when the expression structurally matches $y = s$ or top-level $y = a \cdot s + b$ ($|a| > \varepsilon$, single writable `sample(M, u)` with zero other writable `Sample` nodes in $a$ or $b$), immediately solving $s' = (y' - b)/a$ with zero drift via ordinary L4 `Command`s (`knot.upsert`, D32). Every nonlinear, coupled, or singular ($|a| \le \varepsilon$) port deterministically enters **Read-Only + Jump Wire(s)** pointing directly to the upstream source manifold's intrinsic lens[^kernel-spec-doc][^line-projection-doc].

### 4.3 Algebraic Canonicalization (D40)

Whether edits arrive from human drags or AI semantic macros, `Map { target, expr }` expressions pass through a deterministic, lossless L1 algebraic canonicalization and constant-folding pass ($1.0 \cdot x \to x$, $x + 0.0 \to x$, $\operatorname{lerp}(a, b, 0.0) \to a$) prior to storage and AOT lowering, preventing dead-node accumulation across alternating Human-AI edits.

---

## 5. Axiom V — Overall Closed-Loop Layering: Four-Layer Strict Reduction

Translating the axioms above into software layers produces a strictly acyclic compilation path paired with an isomorphic bidirectional view projection (D17/D32/D38/D40/D46)[^architecture-doc]:

$$\text{L4 Semantic Intent / Expand-Only Macros (AI-Friendly)} \xrightarrow{\text{Pure Expansion (tx)}} \text{L1 Transaction Algebra} \Longleftrightarrow \text{L0 Bootstrapped ECS Truth} \xLeftrightarrow[\text{Put: Canonical Affine } / \text{ Read-Only + Jump Wires}]{\text{Get: Manifold Slice } \pi_t \text{ (`lens\_mask`)}} \text{2D Line Canvas (Human-Friendly)}$$

- **Zero dual truth (D17 / D32 / D38)**: L4 macros are pure compile-time expanders that vanish before L1 (`Macro -> tx { intent, cmds }`, zero persisted macro entities); stage gizmos and inspection wires are transient view projections gated by explicit `lens_mask` (zero persisted UI state). Only normalized L0 ECS truth (`LineCore`, `RenderNode`, `Paint`, operators), `EventLog`, and `AssetRef` persist in `.mo2d`.
- **Deterministic AI self-verification (D19 / D33)**: Because $\pi_t$ from L0 to canvas is a pure mathematical function, AI not only mutates ECS state via `tx`, it also inspects `Query ECS` and `Slice` topological invariants (bounding boxes, intersections, winding coverage, curve samples) directly and deterministically — closing the verification loop without guessing from raster screenshots alone.

---

## 6. Key Concepts Summary

- **Parametric 1-Manifold**: Abstracts contours, motion paths, timeline tracks, brush envelopes, and color ramps under $\gamma: I \to \mathcal{M}$, giving *"everything is lines"* a unified topological and differential foundation.
- **Orthogonal Spatial/Render Basis (`LineCore` / `Paint` / `RenderNode`)**: Separates pure geometry, L3 field-sampled styling, and affine/z-order compositing so DAG evaluation stays free of raster-style noise.
- **Closed Operator Algebra + `Slice` Coalgebra**: Isolates memoryless functors (`Map`), 2D 1-chain construction (`Gen`), geometric fixed-point projection (`Solve`), causal history stepping (`Fold`), and frame slicing ($\pi_t$), reconciling deterministic scrubbing with interactive physics.
- **Bidirectional Lens (Intrinsic Projection & Canonical Affine Write-Back)**: Combines Read-Set intrinsic `Get` projection with exact `Put` inversion (`s' = (y' - b)/a`) and Read-Only + Jump Wire(s) locking so human direct manipulation never breaks AI-authored expressions.

---

### Candidate Mathematical Deep-Dives (Open Technical Notes)

Topics naturally extending this synthesis without altering the frozen kernel invariants:
1. *1-Chain topology & 2D boolean algebra*: formal winding-number and planar-arrangement invariants underlying `GenKernel::Bool2D` / `Offset2D`.
2. *Dual-number & constrained Jacobian geometry*: mathematical relationship between damped least-squares $\Delta \theta = J^\dagger \Delta \mathbf{p}$, `Solve.targets` fixed-point constraints, and D46's canonical affine safety boundary.
3. *Minimal axiomatic bootstrapped schema*: smallest core Rust/ECS reflection basis generating `mo2d/component/*`, `mo2d/operator/*`, and `mo2d/macro/*`.
