---
type: Design Document
title: "Mathematical Foundations: Five Atomic Axioms from Parametric 1-Manifolds, Operator Coalgebras, and Bidirectional Lenses"
description: First-principles mathematical derivation of the mo2d architecture as a parametric 1-manifold + pure-morphism DAG / coalgebra kernel — five non-overlapping atomic axioms (bootstrapped ECS reflexive truth, 1-manifold "everything is a line", orthogonal `LineCore`/`Paint`/`RenderNode` decomposition, closed operator algebra `Map`/`Gen`/`Solve`/`Fold` + `Slice`, and Human-AI conjugate bidirectional lens duality) plus the derived `L0`–`L4` layered mathematical stack (`L0` truth store, merged `L1/L2` compute & evolution, `L3` raster compositing, `L4` Human-AI conjugate interface).
tags: [mathematics, first-principles, manifold, coalgebra, category-theory, bidirectional-lens, ecs, d14, d15, d19, d30, d34, d35, d36, d37, d38, d39, d40, d41, d42, d43, d44, d45, d46]
status: draft
generated: { by: zcode-agent/gemini-4-hydrogen, at: "2026-12-16T12:05:57Z" }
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

# Mathematical Foundations: Five Atomic Axioms from Parametric 1-Manifolds, Operator Coalgebras, and Bidirectional Lenses

> **Role of this document**: A first-principles mathematical synthesis showing why mo2d's frozen kernel ([kernel-spec.md](kernel-spec.md)[^kernel-spec-doc], [decisions.md](decisions.md) D1–D46[^decisions-doc]) takes its exact minimal form. Where intuitive differential-geometric constructions were tightened during engineering stabilization (specifically D37 depth/order equivalence, D42 separated `EventLog`, D45 pure `Solve.targets`, and D43/D46 canonical affine lens bounds), this document derives both the general mathematical idea and its exact normative D1–D46 realization so there is only one single truth across the bundle.

Traditional 2D engines struggle with AI co-editing and architectural evolution because they hardcode **view-layer domain artifacts** (layers, bones, timeline widgets, gizmos) as incompatible storage classes. Starting from first principles, mo2d uses a single mathematical kernel — **Parametric 1-Manifolds + a Pure-Morphism DAG / State Coalgebra**:

- The **truth layer** converges to a minimal orthogonal ECS relational algebra (serving AI's discrete symbolic reasoning).
- The **human interface** is defined as a projection of that algebra into 1D parameter curve space $\gamma: I \to T$ (serving human continuous spatial intuition).
- **Bidirectional Lenses** close the read/write isomorphism between both faces.

The entire engine derives cleanly from **five non-overlapping atomic mathematical axioms** (Axioms I–V), from which the **`L0`–`L4` closed-loop layered architecture** follows directly as a derived engineering corollary (§6).

---

## 1. Axiom I — Bootstrapped Truth (Bootstrapped ECS as a Reflexive Graph)

If *"everything is an entity, every entity is visualizable, hence everything is lines"*[^vision-doc], the engine forbids ad-hoc domain object types, invisible black-box configuration, and privileged UI objects:

- **Closed truth state space ($\mathcal{W}$)**: At any instant, the document's sole persistent truth state is a single finite directed hypergraph / sparse component tensor over a statically closed entity set $E \subset \mathbb{N}$ (`EntityId`, containing a distinguished root entity $e_{\text{root}} \in E$):
  $$\mathcal{W} = \bigl(E,\; C_{\text{core}},\; C_{\text{op}},\; C_{\text{root}}\bigr) = \Bigl(\prod_{k \in \mathcal{K}_{\text{core}}} (E \rightharpoonup V_k)\Bigr) \times \Bigl(\prod_{m \in \mathcal{K}_{\text{op}}} (E \rightharpoonup O_m)\Bigr) \times \Bigl(\{e_{\text{root}}\} \rightharpoonup C_{\text{root}}\Bigr)$$
  where:
  - $C_{\text{core}}$ spans the **3 orthogonal core components** $\mathcal{K}_{\text{core}} = \{\text{LineCore}, \text{RenderNode}, \text{Paint}\}$;
  - $C_{\text{op}}$ spans the **4 computational operator components** $\mathcal{K}_{\text{op}} = \{\text{Map}, \text{Gen}, \text{Solve}, \text{Fold}\}$ attached to operator entities in $E$;
  - $C_{\text{root}} : \{e_{\text{root}}\} \rightharpoonup (\text{DocMeta} \times \text{EventLog})$ anchors document-level metadata and D42's append-only, reversible discrete event monoid $\text{EventLog} = [(\text{tick}: \mathbb{Z}, \text{seq}: \mathbb{N}, \text{Event})]$ **inside $\mathcal{W}$** as a specialized root-singleton algebraic component on $e_{\text{root}} \in E$ (separated out of `LineCore` so `LineCore` retains strict uniqueness of $u$ and continuous interpolation kernels, never floating outside $\mathcal{W}$).
- **Ontological closure of external boundaries & runtime fibers**: No ad-hoc global arrays exist outside $\mathcal{W}$:
  1. **Immutable external oracle ($\mathcal{B}$ for `AssetRef`)**: External / `--BLOBS--` media, font, and audio payloads form a **stateless, read-only constant environment oracle** $\mathcal{B} : \text{AssetRef} \rightharpoonup \text{Payload}_{\text{kind}}$. Inside $\mathcal{W}$, `AssetRef { uri, kind }` is strictly a typed immutable handle value inside $V_k$ / $O_m$ (`Paint`, `GenKernel::TextOutline`, `Fold`/`Map`), never a separate mutable store.
  2. **Derived runtime causal fiber & ephemeral output image ($\mathcal{C}_t, \mathcal{D}_t$)**: At observation tick $t$, runtime evaluation closes strictly as a pure function of $(\mathcal{W}, \mathcal{B}, t)$:
     $$\mathcal{S}_{\text{eval}}(t) = (\mathcal{W},\; \mathcal{C}_t,\; \mathcal{D}_t), \qquad \mathcal{C}_t = \operatorname{Fold}(0 \to t)(\mathcal{W}, \mathcal{B}), \qquad \mathcal{D}_t = \operatorname{Slice}(\mathcal{W}, \mathcal{C}_t, \mathcal{B}, t)$$
     where **`CausalStore`** $\mathcal{C}_t : E_{\text{Fold}} \to \text{SigmaSlot}$ is a **derived per-entity runtime causal fiber** indexed strictly over existing `Fold` entities $E_{\text{Fold}} \subseteq E$ (consuming $C_{\text{EventLog}}(e_{\text{root}})$), and **`DerivedPaths`** $\mathcal{D}_t : E_{\text{prod}} \to \text{DerivedPaths}$ is an **ephemeral, non-addressable evaluation output image** indexed over producer entities $E_{\text{prod}} \subseteq E$ (discarded after frame rasterization unless explicitly baked into $\mathcal{W}$ via an L4 `Command`).
- **Virtual reflexive embedding (D13 / D19)**: Bootstrapping requires component schemas, operator contracts (`mo2d/component/*`, `mo2d/operator/*`, `mo2d/macro/*`, `mo2d/boundary/AssetRef`, `mo2d/stream/DerivedPaths`), and even the editor's viewport cameras and guides to remain queryable in the same universe $E$ rather than buried inside class inheritance trees. Under **D19**, built-in `mo2d/*` definitions embed into $\mathcal{W}$ as a **read-only virtual static-schema view** $\text{Schema}(\mathcal{W}) \hookrightarrow \mathcal{W}$ projected on demand via `Query ECS` (zero startup script replay, zero runtime mutable slots, zero `.mo2d` persistence leak), while user/AI extensions (`Map`, shared `Paint`, scene controls) live as ordinary mutable persisted entities in $E$[^architecture-doc][^decisions-doc]. Only the minimal native seed (tick clock, SoA storage, DAG scheduler, command dispatch, codec, rasterizer) never self-hosts. Reading a project requires no class-hierarchy walker — AI queries flat relational tables.

---

## 2. Axiom II — 1-Manifold ("Everything is a Line")

Every visible or continuous structural primitive across space, time, and control is unified as a piecewise-smooth compact 1-dimensional parametric manifold:

- **Unified continuous curve**:
  $$\gamma : I \longrightarrow T, \qquad T \in \{\text{Vec3}, \text{Scalar}, \text{Color}\}$$
  Two normative precision bounds from **D16/D30/D42/D44** keep the manifold minimal and strictly typed[^kernel-spec-doc]: first, accompanied rendering attributes (stroke width envelopes, color fills/ramps) stay cleanly off $\gamma$ inside L3-sampled `Paint` rather than forming a product codomain $\mathbb{R}^2 \times \mathcal{A}$; second, `LineCore` (`Manifold<Domain, T>`) strictly narrows $T \in \{\text{Vec3}, \text{Scalar}, \text{Color}\}$ with **zero `Vec2` exceptions** (planar 2D curves and warp grids live at `z = 0` inside `Vec3`, alongside 2.5D depth $\mathbb{R}^2 \times \mathbb{R}_z$). Each manifold holds strictly monotone concrete integer keys `u: i64` in truth (`u = tick` in `Time`, $k \cdot 2^{32}$ midpoint subdivision in `Space`, D7/D18/D22/D25)[^line-model-doc], normalized linearly via $t \in [0, 1] \mapsto u = \operatorname{lerp}(u_{\min}, u_{\max}, t)$ during L3 profile lookup (D44).
- **Points, regions, and cross-domain isomorphism**:
  - A **point** is the degenerate zero-length interval $\gamma([0, 0])$ (a single-knot `LineCore`);
  - A **closed region / fill** is not a separate primitive, but a closed 1-cycle boundary loop ($\partial\Omega$, i.e. $\gamma(0) = \gamma(1)$ / `Space(Loop)` / oriented `RenderContent::Intervals`) whose interior arises naturally from topological winding rules (`even-odd` / `non-zero`, D12/D34);
  - **Lines across space, time, and control**: Spatial contours, brush spines, rig bones, and warp grids (`z = 0`) instantiate `Manifold<Space, Vec3>` with `CurveKernel::{Linear, CubicBezierSpace}` (forbidding `Step` jumps on spatial curves, D44); animation keyframe tracks, easing curves, `width_profile`, `color_profile`, and gradient `ramp` instantiate `Manifold<Time, T>` or `Manifold<Space, Scalar|Color>` with `ChannelKernel::{Step, Linear, EaseBezier}`.
- **Discrete occurrence boundary (D42)**: Purely discrete point triggers (clicks, host inputs, async signals) carry no continuous interpolation kernel and permit multiple occurrences on the same `tick`. D42 therefore separates them **out of `LineCore`** (not out of $\mathcal{W}$), anchoring them on the root entity $e_{\text{root}} \in E$ as the append-only, reversible algebraic monoid component **`EventLog = [(tick: i64, seq: u32, Event)]`** inside $C_{\text{root}}(e_{\text{root}})$ (external host events enter via L4 `Command`s first, with zero side-channel input), which projects read-only into `gesture/<target>` step lanes at view time[^kernel-spec-doc].
- **Corollary**: Once an engine provides one unified mechanism to render and edit parametric 1-manifolds $\gamma$, geometric paths, motion trajectories, timeline tracks, gradients, profiles, and control lattices naturally share the **exact same** 2D line visualization and editing primitives.

---

## 3. Axiom III — Space & Rendering: Orthogonal Decomposition of Geometry, Material, and Topological Order

To prevent component bloat and polymorphic branching, spatial existence decomposes along three **strictly orthogonal mathematical axes** (preserving the exact 3 core components of `LineCore`, `Paint`, and `RenderNode` under D16/D30/D34/D41/D44)[^relations-doc][^kernel-spec-doc]:

| Orthogonal Dimension | Mathematical Essence | Normative ECS Realization & Boundary | Rationale |
|---|---|---|---|
| **1. Source Manifold (`LineCore`)** | Piecewise continuous map $\Gamma: \bigsqcup I_i \to T$, $T \in \{\text{Vec3}, \text{Scalar}, \text{Color}\}$ | Expresses pure geometry topology & knot parameters (`CurveKernel` on `Space/Vec3`; `ChannelKernel` on `Time` or `Space/(Scalar\|Color)`) with zero paint, visibility, or hierarchy state (D22/D26/D42/D44). | One manifold can be shared by multiple renderers as stroke geometry, clip mask, motion track, profile envelope, or constraint target. |
| **2. Field-Sampled Material (`Paint`)** | Fiber-bundle section / arc-length & spatial field $P: [0,1]_s \times \mathbb{R}^2 \to \text{Color} \times \mathbb{R}_w$ | Holds solid/media fills, L3-sampled 1D envelopes (`width_profile`, `color_profile` via $t \in [0, 1] \to [u_{\min}, u_{\max}]$), `FillSource::Gradient { kind, axis, ramp }` (`axis`: 2-knot `Manifold<Space, Vec3>`, `ramp`: `Manifold<Space, Color>`), and topology-invariant rest-coordinate `Media` UV projection; attached via `PaintSource ∈ {SelfPaint, Shared(EntityId), ClipOnly}` and evaluated strictly at L3 rasterization (D27/D30/D34/D36/D42/D44). | Strips render-time visual decoration completely out of the logical evaluation DAG (`inval.rs` tracks only `LineCore → RenderNode` render-dirty edges). |
| **3. Compositing Topology (`RenderNode`)** | Affine frame + partial-order tree & blending algebra $(z, \text{order}) \in \mathbb{R} \times \mathbb{Z}$ | Orthogonal sum type carrying affine frame `transform: Transform` ($M_{\text{world}} = M_{\text{parent}} \cdot M_{\text{local}}$, D41), common compositing fields (`order`, `clip`, `visible`, `opacity`, `blend`), and mutually exclusive `RenderContent ∈ {Scope, Intervals, Derived}` (D34). | Decouples $O(1)$ rigid/affine subtree framing from topology; cleanly orthogonally separates physical depth ($z$) from 2D painter's order ($\text{order}$). |

> **Normative Realization of Lexicographic $(z, \text{order})$ (D37)**: On opaque geometry, hardware pre-order traversal sorted by local `RenderNode.order` paired with fixed **`DepthFunc::LessEqual` (`<=`)** realizes lexicographic $(z, \text{order})$ occlusion **with zero extra runtime sort keys and zero `is_3d`/`depthMode` switches**: when $z_1 \neq z_2$, smaller/closer $z$ wins; when $z_1 = z_2$ (pure 2D or coplanar 2.5D), `<=` lets the later pre-order `order` overwrite cleanly (breaking coplanar Z-fighting deterministically). Non-default `Scope` nodes (`opacity < 1.0`, `blend ≠ Normal`, or `clip.is_some()`) form offscreen flattening barriers aligned with CSS Stacking Contexts[^decisions-doc][^kernel-spec-doc].

---

## 4. Axiom IV — Dynamics: Minimal Complete Operator Algebra + Observation Functor

Dynamic behaviors (time tracks, bounding-box transforms, skeletal skinning, booleans, constraints, physics, interaction) never invent isolated ad-hoc engines. All state and geometry computation converges into a **minimal closed 4-operator algebra** over the entity relation graph $G = (E, R)$, paired with a **pure observation functor (`Slice`)** (D15/D23/D31/D35/D36/D39/D45)[^relations-doc][^lines-doc]:

1. **Stateless Functor in the DAG — `Map { target, expr: PureExpr }`** (D20/D36/D41/D42):
   - *Form*: $y = F(x_1, \dots, x_n)$, memoryless, topology-preserving, statically analyzable DAG morphism.
   - *Coverage*: Collapses into one capability-free `PureExpr` AST with **3 irreducible intrinsics**: temporal/LUT sampling `sample(M, u)`, affine box frame `box_xform(rest_box, curr_box) -> Transform`, and deterministic skeletal skinning `lbs_deform(rest_bones, curr_bones, falloff, pos)` (inlinable to SIMD and AOT `--target wgsl`). Same inputs at tick $t$ yield identical output.
2. **1-Chain Topological Constructor — `Gen { kind: GenKernel }`** (D31/D33/D37/D39/D44):
   - *Form*: $\Gamma_{\text{out}} = \mathcal{G}(\Gamma_1, \Gamma_2, \dots) \in \mathcal{D}_t$ (locked to the local 2D XY plane before `RenderNode.transform`, emitting ephemeral non-addressable `DerivedPaths` streams indexed by $E_{\text{prod}} \subseteq E$ rather than persisting a 4th component in $\mathcal{W}$).
   - *Coverage*: Closed over **3 irreducible 2D topology kernels**: `Bool2D` (planar arrangement & 2D booleans), `Offset2D` (stroke/contour expansion), and `TextOutline` (sole `Font` consumer reading $\mathcal{B}$), admitting compile-time `GenCapMask` dead-kernel tree-shaking in AOT. Parametric basic shapes stay outside `Gen` as L4 `macro.draw_shape` macros expanding directly into addressable `LineCore` (D38/D39).
3. **Intra-Step Geometric Fixed-Point Projection — `Solve`** (D15/D23/D37/D45):
   - *Form*: $x_{k+1} = \operatorname{Proj}(x_k)$, iterative fixed-point solver `LineCore.pos = Solve(rest_geometry, targets, pins, limits)`.
   - *Coverage*: Maintains rest segment lengths, angle limits, `Pin < Driven < Free` compliance, and bidirectional coincident seams in native `Vec3`. Upstream drivers write explicit `Solve.targets` slots so **`Solve` is the sole exclusive writer of constrained `LineCore.pos`** (zero-exception D23 Single-Writer, D45).
4. **Causal State Coalgebra — `Fold`** (D21/D35/D42):
   - *Form*: $(\sigma_{t+\Delta t}, \text{Effects}[]) = \Phi(\sigma_t, u_t, \Delta t)$. Evolves the derived per-entity runtime causal fiber $\mathcal{C}_t = \text{CausalStore}: E_{\text{Fold}} \to \text{SigmaSlot}$ indexed over $E_{\text{Fold}} \subseteq E$, quarantining memory and external side-effect intents (`Effects[]`) strictly inside a deterministic causal step phase consuming $C_{\text{EventLog}}(e_{\text{root}}) \subset \mathcal{W}$.
   - *Coverage*: Orthogonally splits into **`FoldKernel::Discrete`** (sparse event/edge-triggered interaction state machines, sole emitter of `Effects[]`, and 2D projected-plane `overlap` triggers) and **`FoldKernel::Integrate`** (fixed 240 Hz symplectic physics / Verlet chains / point-mass `ParticlePool` dynamics).
5. **Pure Observation Functor — `Slice`** (D35, [lines.md](lines.md)[^lines-doc]):
   - *Form*: $\pi_t : (\mathcal{W}, \mathcal{C}_t, \mathcal{B}, t, \text{Cone}(Q)) \to (\mathcal{D}_t, \text{Scene}_{2D})$, realizing $\text{Frame}(t) = \text{Slice}(\mathcal{W}, \operatorname{Fold}(0 \to t)(\mathcal{W}, \mathcal{B}), \mathcal{B}, t, \text{All})$.
   - *Role*: Composes downstream of `Fold` (`Slice ∘ Fold`), evaluating the DAG over dependency cone $\text{Cone}(Q)$ at observation tick $t$ and lazily materializing numeric `ParticlePool` dynamics from $\mathcal{C}_t$ into ephemeral `DerivedPaths` $\mathcal{D}_t$ for rendering without allocating intermediate frames during stepping.

**Architectural payoff**: The 4 computational operators (`Map`, `Gen`, `Solve`, `Fold`) plus the observation functor `Slice` form a mathematically complete orthogonal basis — stateless value mapping + variable-length 2D topology + intra-step constraints + stateful causal evolution + frame projection — requiring **zero 5th subsystem**.

---

## 5. Axiom V — Human-AI Conjugate Duality & Bidirectional Lenses

Making *"humans and AI equal first-class users"* work without dual truth rests on **Human-AI Conjugate Duality** closed algebraically by **Bidirectional Lenses**[^ai-interaction-doc][^line-projection-doc]:

- **Two lossless conjugate views over $\mathcal{W}$**: Humans excel at continuous spatial topology intuition and local direct adjustment ($O(1)$ parallel visual perception); AI excels at discrete symbolic global composition and algebraic rewriting (`Query ECS`, `PureExpr` ASTs, compile-time macros). Neither is subordinate, and neither owns a private shadow copy of the scene: both operate as **two lossless conjugate views** over the exact same truth state $\mathcal{W}$.
- **AI face (algebraic side)**: Prefers discrete, unambiguous declarative transactions (`tx { intent, cmds }`), `PureExpr` DAG compositions, and compile-time macros.
- **Human face (geometric side)**: Prefers dragging a line, control knot, or trajectory directly on the 2D canvas.

To preserve **Lens laws (`Get-Put` / `Put-Get` round-trip consistency)** without corrupting AI-authored expressions when a human drags a shape on screen:

### 5.1 Forward Projection (`Get` / Source-Manifold Intrinsic Projection, D40 / D43 / D46)

Instead of brittle pattern matching on outer AST shapes, the lens projector statically inspects the `PureExpr` **Read-Set and Intrinsic References** (`Sample`, `BoxXform`, `LbsDeform`). Whenever an entity reads a time manifold $M_t$, bounding box `curr_box`, or skeleton `curr_bones`, the lens unconditionally projects **the source manifold itself** onto the 2D stage (motion path, transform frame, keyframe track, skeleton wire). No matter how many layers of outer algebraic composition AI wraps around it, human control lines never vanish.

### 5.2 Inverse Write-Back (`Put`): Differential Jacobian Foundation & Canonical Affine Closure

- **General Differential Formulation (D40 insight)**: Given screen displacement $\Delta \mathbf{p} \in \mathbb{R}^2$ on a driven target, seeding source parameters $\theta$ with Forward Dual Numbers ($\theta + \epsilon I$) computes the exact local Jacobian $J = \frac{\partial \mathbf{p}}{\partial \theta}$ in one forward pass, yielding a pseudoinverse / damped least-squares (Levenberg-Marquardt) update $\Delta \theta = J^\dagger \Delta \mathbf{p}$ ($\theta \leftarrow \theta + \Delta \theta$) and locking cleanly when $\det(J^T J) \to 0$.
- **Normative Engineering Closure (D43 / D46)**: Arbitrary runtime nonlinear stepping and multi-source pinning heuristics risk step-by-step inversion drift and growing L1/L4 into a full Computer Algebra System (CAS). Therefore, mo2d's frozen normative contract (D43/D46) tightens D40's `Put` path strictly to an **exact closed-form affine inversion over a finite canonical affine structural normal form**: after L1 normalization and freezing non-writable subexpressions at current `tick`, L4 accepts direct write-back **only** when the expression structurally matches $y = s$ or top-level $y = a \cdot s + b$ ($|a| > \varepsilon$, single writable `sample(M, u)` with zero other writable `Sample` nodes in $a$ or $b$), immediately solving $s' = (y' - b)/a$ with zero drift via ordinary L4 `Command`s (`knot.upsert`, D32). Every nonlinear, coupled, or singular ($|a| \le \varepsilon$) port deterministically enters **Read-Only + Jump Wire(s)** pointing directly to the upstream source manifold's intrinsic lens[^kernel-spec-doc][^line-projection-doc].

### 5.3 Algebraic Canonicalization (D40)

Whether edits arrive from human drags or AI semantic macros, `Map { target, expr }` expressions pass through a deterministic, lossless L1 algebraic canonicalization and constant-folding pass ($1.0 \cdot x \to x$, $x + 0.0 \to x$, $\operatorname{lerp}(a, b, 0.0) \to a$) prior to storage and AOT lowering, preventing dead-node accumulation across alternating Human-AI edits.

---

## 6. Derived Architecture — `L0`–`L4` Closed-Loop Stack

Synthesizing Axioms I–V into an orthogonal dataflow and interaction stack yields **four derived architectural layers**—explicitly separating persistent truth (`L0`), operator computation and causal evolution (`L1/L2` merged strictly along mathematical operator semantics rather than split by whether curves are emitted), raster compositing (`L3`), and the conjugate Human-AI interface (`L4`) where *"projecting everything as 1D lines"* belongs (D17/D32/D38/D40/D46)[^architecture-doc]:

| Layer | Core Responsibility | Mathematical Abstraction | Key Invariants |
|---|---|---|---|
| **`L0`: Truth Store** | Three orthogonal data bases (`LineCore`, `Paint`, `RenderNode`) + 4 operator components (`Map`, `Gen`, `Solve`, `Fold`) + root-entity `C_root(e_root)` (`DocMeta` & `EventLog`), referencing read-only external oracle $\mathcal{B}$ via typed `AssetRef` values | Closed world tensor $\mathcal{W} = (E, C_{\text{core}}, C_{\text{op}}, C_{\text{root}})$ with $\text{Schema}(\mathcal{W}) \hookrightarrow \mathcal{W}$ and constant oracle $\mathcal{B} : \text{AssetRef} \rightharpoonup \text{Payload}$ | Zero dangling refs; static self-describing schemas (D19); strict Truth-vs-Codec separation (D25); full-state serializability & deterministic diff |
| **`L1/L2`: Pure Computation & Causal Evolution** | Unified evaluation & evolution over $(\mathcal{W}, \mathcal{B})$ partitioned strictly by mathematical character: acyclic pure `Map`, local-XY 1-chain `Gen`, intra-step fixed-point `Solve` (`Solve.targets`), inter-frame causal `Fold` (`Discrete` / `Integrate` consuming `C_EventLog(e_root)`), plus pure `Slice` ($\pi_t$) yielding derived runtime fiber $\mathcal{C}_t$ (`CausalStore`) and ephemeral image $\mathcal{D}_t$ (`DerivedPaths`) | Acyclic DAG morphisms + iterative projection + state coalgebra $\Phi$ ($\to \mathcal{C}_t$) + observation functor $\pi_t$ ($\to \mathcal{D}_t$) | Intra-frame `Map`/`Gen`/`Solve` stay side-effect-free; history & `Effects[]` quarantined inside derived fiber $\mathcal{C}_t$; zero-exception D23 Single-Writer (D45) & D33 static addressing closure |
| **`L3`: Raster & Compositing** | Lexicographic order $(z, \text{order})$ (`order` pre-order + `DepthFunc::LessEqual` and non-default `Scope` flattening barriers, D37), multiplicative `RenderNode.transform` (D41), and render-time `Paint` field sampling (`width_profile`, `color_profile`, `Gradient`, rest-coord `Media` UV via $\mathcal{B}$) | Affine monoid + partial order $(z, \text{order})$ + fiber-bundle field sampling | Geometry topology completely decoupled from `Paint` shading; zero `is_3d`/`depthMode` switches; CPU Oracle vs. GPU pixel parity |
| **`L4`: Human-AI Conjugate Interface** | AI declarative expand-only semantic macros (`Macro -> tx { intent, cmds }`, D38/D39) + human 1D manifold Bidirectional Lens projection (housing *"projecting everything as lines"* under explicit `lens_mask`, `Get` intrinsic read-set projection + `Put` canonical affine inversion / Read-Only + Jump Wire(s)) | Pure macro expansion + forward lens projection $\pi$ & exact affine inversion / Read-Only lock | Zero persisted macro residue and zero UI pollution in `L0` (transient `lens_mask` only); strict Human-AI `Get-Put` semantic invariance |

$$\text{L4 Semantic Intent / Expand-Only Macros (AI-Friendly)} \xrightarrow{\text{Pure Expansion (tx)}} \text{L0 Truth Store } (\mathcal{W}) \xrightarrow[\text{via } \mathcal{B}]{\text{L1/L2 Eval } (\mathcal{C}_t, \mathcal{D}_t = (\text{Slice} \circ \text{Fold})(\mathcal{W}, \mathcal{B}, t))} \text{L3 Raster Compositing} \xLeftrightarrow[\text{Put: Canonical Affine } / \text{ Read-Only + Jump Wires}]{\text{Get: L4 1D Lens Projection } (\text{`lens\_mask`})} \text{2D Line Canvas (Human-Friendly)}$$

- **Zero dual truth (D17 / D32 / D38)**: `L4` macros vanish before entering `L0` (`Macro -> tx { intent, cmds }`, zero persisted macro entities); stage gizmos and inspection wires exist only transiently under explicit `lens_mask` in `L4` (zero persisted UI state). Only normalized `L0` ECS truth $\mathcal{W} = (E, C_{\text{core}}, C_{\text{op}}, C_{\text{root}})$ — including root-entity `EventLog` and typed `AssetRef` handles pointing to immutable `--BLOBS--` / external oracle $\mathcal{B}$ — persists in `.mo2d`.
- **Deterministic AI self-verification (D19 / D33)**: Because `L1/L2` evaluation ($\mathcal{C}_t, \mathcal{D}_t$ via $\pi_t$) from $(\mathcal{W}, \mathcal{B})$ is deterministic and pure, AI both mutates $\mathcal{W}$ via `tx` and verifies geometric/topological invariants directly through `Query ECS` and `Slice` outputs (bounds, intersections, winding coverage, curve samples) without guessing from raster screenshots alone.
- **Mapping to engineering layers ([architecture.md](architecture.md) §2)**: In runtime crate layering, stateless low-level geometry primitives (Bézier flattening, hit testing) sit below the truth layer as engineering `L0`, so engineering `L1 Document` corresponds to mathematical `L0 Truth Store`, engineering `L2 Evaluation Engine` corresponds to mathematical `L1/L2 Pure Computation & Causal Evolution`, and `L3`/`L4` align 1:1.

---

## 7. Key Concepts Summary

- **Bootstrapped Reflexive Truth (Closed Signature)**: Closed world state $\mathcal{W} = (E, C_{\text{core}}, C_{\text{op}}, C_{\text{root}})$ (anchoring `EventLog` on $e_{\text{root}} \in E$), immutable external oracle $\mathcal{B} : \text{AssetRef} \rightharpoonup \text{Payload}$, derived runtime fibers $(\mathcal{C}_t, \mathcal{D}_t)$, and read-only virtual `mo2d/*` schema embedding ($\text{Schema}(\mathcal{W}) \hookrightarrow \mathcal{W}$) eliminate hidden engine state, extra-ontological arrays, and class hierarchies.
- **Parametric 1-Manifold**: Abstracts contours, motion paths, timeline tracks, brush envelopes, and color ramps under $\gamma: I \to T$ ($T \in \{\text{Vec3}, \text{Scalar}, \text{Color}\}$), giving *"everything is lines"* a unified topological and differential foundation.
- **Orthogonal Spatial/Render Basis (`LineCore` / `Paint` / `RenderNode`)**: Separates pure geometry, L3 field-sampled styling, and affine/z-order compositing so DAG evaluation stays free of raster-style noise.
- **Closed Operator Algebra + `Slice` Coalgebra**: Isolates memoryless functors (`Map`), 2D 1-chain construction (`Gen`), geometric fixed-point projection (`Solve`), causal history stepping (`Fold`), and frame slicing ($\pi_t$), reconciling deterministic scrubbing with interactive physics.
- **Bidirectional Lens (Conjugate Duality & Canonical Affine Write-Back)**: Realizes Human-AI conjugate views over $\mathcal{W}$ via Read-Set intrinsic `Get` projection, exact `Put` inversion (`s' = (y' - b)/a`), and Read-Only + Jump Wire(s) locking.

---

### Candidate Mathematical Deep-Dives (Open Technical Notes)

Topics naturally extending this synthesis without altering the frozen kernel invariants:
1. *1-Chain topology & 2D boolean algebra*: formal winding-number and planar-arrangement invariants underlying `GenKernel::Bool2D` / `Offset2D`.
2. *Dual-number & constrained Jacobian geometry*: mathematical relationship between damped least-squares $\Delta \theta = J^\dagger \Delta \mathbf{p}$, `Solve.targets` fixed-point constraints, and D46's canonical affine safety boundary.
3. *Minimal axiomatic bootstrapped schema*: smallest core Rust/ECS reflection basis generating `mo2d/component/*`, `mo2d/operator/*`, and `mo2d/macro/*`.
