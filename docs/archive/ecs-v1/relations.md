---
type: Design Document
title: "Relations & Operators: Render Tree Components and Four Computational Operators (D15 / D30 / D31 / D33 / D34 / D35 / D36 / D37 / D39 / D40 / D41 / D42 / D43 / D44 / D45 / D46)"
description: mo2d's organization and behavior model (D15/D18/D30/D31/D33/D34/D35/D36/D37/D39/D40/D41/D42/D43/D44/D45/D46) — separates 1 orthogonal sum-type Render Tree component (`RenderNode` decomposed into common compositing fields incl. affine `transform: Transform` under D41 + mutually exclusive `RenderContent { Scope | Intervals | Derived }` + explicit `PaintSource { SelfPaint | Shared | ClipOnly }`, with `order` pre-order + `DepthFunc::LessEqual` (`<=`) & non-default `Scope` offscreen flattening barrier under D37, outside DAG) + orthogonal `Paint` component (retiring `EntityRef<Paint>` and owning read-only L3-sampled `width_profile`/`color_profile` via normalized `t ∈ [0,1]` → `[u_min, u_max]` + `FillSource::Gradient { kind, axis, ramp }` + topology-invariant rest-coord `FillSource::Media` UV under D36/D42/D44) from 4 pure computational operators (`Map` collapsed to `PureExpr` + 3 intrinsics `sample`/`box_xform(rest_box, curr_box) -> Transform`/`lbs_deform(rest_bones, curr_bones, falloff, pos)` with L1 lossless algebraic canonicalization & D40/D43/D46 Read-Set + finite canonical affine normal-form inversion + `Solve` sole writer of constrained `LineCore.pos` via `Solve.targets` in native `Vec3` under D45, `Gen { kind: GenKernel }` collapsed to 3 irreducible local 2D XY topology kernels `Bool2D`/`Offset2D`/`TextOutline` over `GeomSource::{Intervals, Derived}` before `RenderNode.transform` with static `GenCapMask` AOT dead-kernel tree-shaking while parametric shapes move to L4 `macro.draw_shape` and `visual-hull`/`loft` move to L4 authoring commands under D39, `Fold` per-entity `CausalStore`/`SigmaSlot` & dual-clock `FoldKernel` directly consuming separated `EventLog` with world-transformed 2D projected-plane `overlap`/hit-testing — scheduled in the DAG); cross-line sharing via explicit `Map`/`Solve` operators; unified addressing `(EntityId, Component, FieldPath?, u?)` directly over `LineCore` `u: i64` (`T ∈ {Vec3, Scalar, Color}`, domain-orthogonal `CurveKernel`/`ChannelKernel`, zero `Vec2` exceptions under D44) without `Anchor` entity promotion and closed via non-addressable `DerivedPaths` (§0.1); unified `PureExpr` `Map` operators, DAG evaluation, component-scoped checkpoints, event-prefix folding and conflict handling.
tags: [relation, operator, function, linkage, evaluation, interaction, events, event-log, d15, d18, d24, d25, d26, d27, d30, d31, d33, d34, d35, d36, d37, d39, d40, d41, d42, d43, d44, d45, d46]
status: deprecated
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-16T07:32:19Z" }
sources:
  - id: m-bone
    resource: /moho-mapping.md
    title: "本 bundle:Moho 格式事实汇总(字段名/默认值/通道码——事实不受版权保护)"
  - id: mohoproj-format
    resource: /moho-mapping.md
    title: "本 bundle:Moho 格式事实汇总(字段名/默认值/通道码——事实不受版权保护)"
  - id: line-model-doc
    resource: /line-model.md
    title: "本 bundle:万物皆线"
---

**English** *(archived primary — Chinese twin retired to reduce archive maintenance overhead)*

# Relations & Operators

> **Canonical position** — mo2d is a 2D engine built for both humans and AI as first-class
> users — a flecs-style bootstrapped ECS as the single truth layer, projected as 2D lines for
> humans (everything is an entity, every entity is visualizable, hence everything is lines).
> Full statement: [vision.md](vision.md) §0.

> **This document's scope**: the organization & behavior half of the truth layer — **1 recursive
> orthogonal sum-type Render Tree component (`RenderNode`, carrying multiplicative affine `transform: Transform` under D41 and separating `Scope` / `Intervals` / `Derived` with D37's `order` pre-order + `DepthFunc::LessEqual` & non-default `Scope` flattening barrier) + orthogonal `Paint`
> component (holding read-only L3-sampled profile/gradient `LineCore` refs with `FillSource::Gradient { kind, axis, ramp }` & normalized `t ∈ [0,1]` lookup + topology-invariant rest-coord `FillSource::Media` UV under D36/D42/D44)** (D15/D30/D33/D34/D36/D37/D41/D42/D44) and **4 pure computational operators** (`Map` & zero-RMW pure `Solve` via `Solve.targets` in native `Vec3`, `Gen { kind: GenKernel }` collapsed to 3 irreducible local 2D XY topology kernels `Bool2D`/`Offset2D`/`TextOutline` before `RenderNode.transform` with static `GenCapMask` AOT tree-shaking, `Fold` directly consuming separated `EventLog` with world-transformed 2D projected-plane `overlap`/hit-testing,
> D15/D31/D33/D35/D36/D37/D39/D40/D41/D42/D43/D44/D45/D46), unified `PureExpr` `Map` operators (with L1 lossless algebraic canonicalization and D40/D43/D46 Bidirectional Lens semantic invariance + finite canonical affine normal-form inversion), DAG evaluation, component-scoped causal partitioning and `EventLog` prefix folding. Every structural
> binding or operator instance is an entity projected onto the stage via a Bidirectional Lens
> ([line-projection.md](line-projection.md) §3).

**Data organization vs. computation**: Render Tree & appearance components (`RenderNode`, `Paint`)
declare *what belongs together and how it renders* without running per-tick numeric solving;
computational operators (`Map`, `Gen`, `Solve`, `Fold`) are pure functions taking entities, manifolds and
parameters as input and outputting derived topology and values. The document is the entity/operator
graph; animation is its frame-by-frame evaluation over time.

## 0. Normative Statements (owner-given, verbatim)

> **集合本质是线和线的关系,只不过是预定义关系;关系就是函数;关系的参数就是集合的参数。**
> *A set is, in essence, a relation between lines — merely a predefined one; a relation is a function; a relation's parameters are the set's parameters.*
>
> **模拟过程本质是线和线的关系。**
> *A simulation process is, in essence, a relation between lines.*
>
> **嵌套层、父子层本质是线与线的关系映射。**
>
> **就像ae有合成层一样,视频、图形、群组其实是中间结果当作整体来处理的,相当于中间变量。**
> *Like AE's precompositions: video, shapes and groups are intermediate results treated as wholes — intermediate variables.*
> *Nested layers and parent-child layers are essentially relation mappings between lines.*
>
> **既然一切皆实体，线是实体的可视化，所以一切皆线。**
> *Since everything is an entity and a line is the visualization of an entity, everything is lines.*
> (Owner, 2026-12-03 — the first clause of a longer sentence that goes on "排查下文档整体逻辑不严密的地方"; a claim about viewing/editing, not about storage; see [line-projection.md](line-projection.md) §1.)
>
> **投影线和控制线要分开。**
> *Projection lines and control lines must be separated.* (Owner, 2026-12-04.)
>
> **纯色图形的 zOrder可以用竖直线来表达，每个节点表示一个zOrder，在线上的顺序来表示；opacity用3节点的横线表达，中间点和左边点重合表示0，和右边点重合表示1。**
> *A solid shape's zOrder can be expressed as a vertical line — each node represents one zOrder and their order along the line is the stacking order; opacity is a 3-node horizontal line, with the middle node coinciding with the left endpoint for 0 and the right endpoint for 1.* (Owner, 2026-12-04; the full primitive set is in [line-projection.md](line-projection.md) §2.)
>
> **GPU 论证缩范围。**
> *Narrow the scope of the GPU argument.* (Owner, 2026-12-04; [line-projection.md](line-projection.md) §5.)

Hence: layers/groups are not rigid container classes but recursive **`RenderNode`** components
(organizing mutually exclusive `RenderContent::Scope` containers and `RenderContent::Intervals` / `Derived` leaves under D30/D34); "a layer's opacity/blend mode" is a
component field on `RenderNode`; document-level parameters such as "frame rate/color space" live on
the **root entity**.

## 0.1 Unified attribute addressing

**One pure address syntax for every read and write (D18)**: in the target ECS architecture, `Map`,
`Gen`, `Solve`, `Fold`, the command protocol and Query ECS all address a value with the pure tuple
**`(EntityId, Component, FieldPath?, u?)`** — e.g. `(node_a, RenderNode, opacity)`,
`(node_a, Paint, fillColor.h)`, `(arm_line, LineCore, pos, 4294967296)`. There is **no
array-index slot** and **no dual-state `Anchor` promotion** in any protocol or operator address:

- **Space-time isomorphic 1D manifold coordinate `u: i64` as the sole knot key (D18 / D25)**: every
  line is a 1D ordered manifold (`LineCore`) — time tracks use `u = tick`, geometric curves use a
  strictly ascending integer coordinate `u` (initialized on the uniform grid `k * 2^32`, integer
  midpoint subdivision on insert; surviving knots' `u` never change). In memory `u: i64` is always
  materialized directly (`Node.u: i64`, zero `Option` sentinels or lazy normalization passes); omitting
  `"u"` in JSON when uniform is strictly a wire-codec optimization inside `format.rs` (D25). Curves
  and tracks share the exact same `knot.upsert {line, at: u, ...}` and `knot.delete {line, at: u}`
  operations. Because `(LineId, u)` is already globally unique and insertion-stable, knots stay
  densely in `LineCore` SoA arrays with zero per-knot entity overhead and zero array-vs-entity state
  transitions; the SoA array slot is purely an internal runtime cache looked up by `u`.
- **Static `EntityId` closure & non-addressable `DerivedPaths` Geometry Stream (D33 / D34 / D35)**: `EntityId`s are created/deleted exclusively by L4 `Command`s (L2 evaluation never mints runtime entity IDs). Variable-length outputs from `Gen` (and `Slice` materializing surviving `SigmaSlot::ParticlePool` dynamics from `Fold(particles)`) emit an ephemeral, non-addressable **`DerivedPaths`** Geometry Stream `{ producer: EntityId, paths: [DerivedPath { closed, points, kernels }] }` (**not** a 4th persisted ECS component) with zero sub-path `EntityId` and zero `u: i64` keys. `Map`, `Solve`, and `RenderContent::Intervals` cannot address inside `DerivedPaths`; consumers read it whole via `RenderContent::Derived { producer, fill_rule, paint }` or downstream `Gen`, and knot-level direct editing requires an explicit L4 `Command` bake/snapshot into ordinary `LineCore` entities. Under **D35**, `Fold(0 → t)` steps numeric `ParticleDynamicsSoA` (`pos`/`vel`/`age`/`seed`) only and never constructs intermediate `DerivedPaths` across unobserved substeps.

Every computational operator declares its read and write sets as lists of addresses, so any
component field or manifold knot — including non-spatial attributes — can be a linkage endpoint,
keyframed by a track manifold, or queried, without per-operator field inventions
([architecture.md](architecture.md) §2.3, [line-projection.md](line-projection.md) §2). The v1
engine's `target{line, node?, attr}` / `write{line, attr}` / `trigger` / `anchor` fields are the
historical MVP form (§1.1); old v1 documents stay readable through the MIGRATIONS chain
([file-format.md](file-format.md) §2).

## 1. Render Tree Components + Four Computational Operators (D15 / D18 / D30 / D31 / D33 / D34 / D35 / D36 / D37 / D39 / D40 / D41 / D42 / D43 / D44 / D45 / D46)

Rather than lumping static organization and dynamic evaluation together under 16+ domain-named
"relations", D15/D30/D31/D33–D37/D39–D46 separate the vocabulary along its true first-principles axis into **Render Tree
& Appearance components (`RenderNode`, `Paint`)** (pure data/binding + read-only L3-sampled profile/gradient manifold refs, outside the DAG numeric
scheduler) and **4 pure computational operators** (`Map { target, expr: PureExpr }`, `Gen { kind: GenKernel }`, `Solve`, `Fold` — scheduled in the DAG
with declared/extracted read/write sets), with discrete external interaction inputs separated out of `LineCore` into **`EventLog`** (D42). Cross-line knot sharing (skeleton branching, shared seams) is
expressed explicitly via **`Map`** (master→slave identity `PureExpr`) or **`Solve`** (bidirectional coincident
constraint) rather than implicit `anchor` string matching (D18).

### 1A. Structural & visual components (Render Tree `RenderNode` + orthogonal `Paint`, outside DAG)

| # | Component | Absorbs (v1 / domain spellings) | Structural role & fields |
|---|---|---|---|
| **S1** | **`RenderNode`** *(Orthogonal Sum-Type Render Tree Node, D12/D15/D24/D26/D30/D33/D34/D37/D41)* | `layer`, `group`, `ownership`, `shape` (`Group` + `RenderBind`) | **Orthogonal recursive Render Tree node** (strictly outside DAG numeric solving): `{ transform: Transform, content: RenderContent, order: i64, clip: Option<EntityId>, visible: bool, opacity: f32, blend: BlendMode }`. Under **D41**, every `RenderNode` carries common compositing field **`transform: Transform`** (strictly an affine/rigid `Vec3` frame monoid composing multiplicatively $M_{\text{world}} = M_{\text{parent}} \cdot M_{\text{local}}$ down the tree, default `Transform::IDENTITY`), enabling $O(1)$ rigid/affine subtree placement (`box_xform(rest_box, curr_box)`) without mutating descendant `LineCore` knots or re-evaluating upstream `Gen`. **`RenderContent`** is a mutually exclusive sum type: ① **`Scope { children: Vec<EntityId> }`** (pure scope container; strictly forbids carrying `intervals` or `derived` — a container with a background box composes `Scope` + first child background `Intervals` + `Map { target: (scope_id, RenderNode, transform), expr: BoxXform { rest_box, curr_box } }`, preserving D24 Scope vs. Leaf separation; under **D37**, default `Scope` with `opacity == 1.0 && blend == Normal && clip == None` lets children participate directly in global `(z, order)` depth testing, whereas any non-default `Scope` automatically becomes an **offscreen flattening isolation barrier**); ② **`Intervals { intervals, fill_rule, paint: PaintSource }`** draws oriented 1D manifold intervals `[(curve, from: u, to: u, dir: ±1), …]` (D12/D26); ③ **`Derived { producer: EntityId, fill_rule, paint: PaintSource }`** consumes a whole non-addressable `DerivedPaths` stream emitted by `Gen` or `Fold(particles)` (D33). **`PaintSource`** ∈ `{ SelfPaint, Shared(EntityId), ClipOnly }` makes paint vs. mask intent explicit. Any `RenderNode` carries `transform`, `clip`, `opacity`, `blend`, `visible`, and animatable local `order` (submitted pre-order paired with fixed `DepthFunc::LessEqual` (`<=`) and zero `is_3d`/`depthMode` switches under **D37**); v2 `.mo2d` omits `"transform"` when identity (D25/D41) and serializes explicit `"kind": "scope" \| "intervals" \| "derived"` + `"paint"` tags while keeping codec-level backward compatibility ([kernel-spec.md](kernel-spec.md) §2.1, §2.4) |
| **S2** | **`Paint`** *(Orthogonal Pure-Visual Appearance Component, D27/D30/D34/D36/D42/D44)* | inline shape paint, `styles` (`Style` templates), 1D paint profiles, surface fill `gradient` ramps | **Orthogonal pure-visual ECS component** (retiring standalone copy-on-apply `Style` templates and `EntityRef<Paint>`): `{ stroke?: StrokeSpec(width, color, width_profile: Option<EntityId>, color_profile: Option<EntityId>), fill?: FillSource::Solid \| Gradient { kind: GradientKind, axis: EntityId, ramp: EntityId } \| Media(AssetRef) }`. Under **D36 / D44**, 1D paint profiles (`width_profile`, `color_profile` sampled via normalized curve-span progress `t ∈ [0, 1]` mapped linearly onto `[u_min, u_max]` via `u = lerp(u_min, u_max, t)`) and structured surface fill gradients (`FillSource::Gradient { kind /* Linear | Radial */, axis: EntityId /* 2-knot Manifold<Space, Vec3> */, ramp: EntityId /* Manifold<Space, Color> */ }`) are **read-only `LineCore` manifold references sampled continuously during L3 rasterization / stroke tessellation** — **L2 DAG performs zero execution** for them (`inval.rs` establishes pure invalidation edges from **both** `axis` and `ramp`, plus profiles, to referencing `RenderNode` render-dirty state). Under **D42 / D44**, `FillSource::Media(AssetRef)` uses **topology-invariant rest-coordinate affine/box UV projection** by default (preventing texture swimming across knot edits; explicit B5 bitmap warp grids unify onto **`Manifold<Space, Vec3>` (`z = 0`)**, preserving zero `Vec2` exceptions). Dedicated paint binds via `PaintSource::SelfPaint`; shared paint binds via `PaintSource::Shared(EntityId)`. Zero non-visual assets (`Font` routes exclusively to `GenKernel::TextOutline`, `Audio` to `Fold` `audio.play` / `Map`) |

### 1B. Computational operators (4 — pure evaluation, scheduled in the DAG)

| # | Operator | Absorbs (v1 / domain spellings) | Mathematical essence & parameters |
|---|---|---|---|
| **C1** | **`Map`** *(collapsed `PureExpr` + 3 mathematical intrinsics + L1 canonicalization, D20/D23/D24/D31/D36/D37/D40/D41/D42/D43/D45/D46)* | **L4 authoring macros** (`bind`, `transformBox`, `track`, `oscillate`, `propagate`, `share`), numeric `gradient` LUTs, multi-source blending, and user/AI `PureExpr` | **Single topology-preserving stateless per-tick pure mapping `Map { target: Addr, expr: PureExpr }`** (native `Vec3` arithmetic under D3/D37; strict zero-exception D23 Single-Writer — writing `(solve_id, Solve, targets[k])` for constrained geometry under D45, or directly to `(line_id, LineCore, pos, u)` for unconstrained geometry; fixed output shape, branch-free & compile-time inlinable into AOT `--target wgsl` shaders with zero dynamic allocation). Under **D36/D41/D42**, kernel `Map` abolishes internal domain enum branches and retains **only 3 irreducible mathematical intrinsics**: ① **`sample(manifold_id, u_expr)`** (unifies `track` with `u = tick` and 1D piecewise LUTs), ② **`box_xform(rest_box, curr_box) -> Transform`** (D41: outputs `Transform` directly to `(RenderNode, transform)` — dropping per-knot `pos`), and ③ **`lbs_deform(rest_bones, curr_bones, falloff, pos)`** (D42: computes weights deterministically from `(rest_bones, pos, falloff)`, retiring phantom `weights: EntityId` manifolds). Under **D40/D43/D46**, L1 executes a **write/compile-time lossless algebraic canonicalization pass** (`1.0 * x -> x`, `x + 0.0 -> x`, `lerp(a, b, 0.0) -> a`, pure constant folding), Bidirectional Lenses project source manifolds from `PureExpr`'s static Read-Set & `Sample`/`BoxXform`/`LbsDeform` references, and L4 inverse write-back matches **strictly a finite canonical affine structural normal form** (`sample(M, u)` or top-level `a * sample(M, u) + b` / `sample(M, u) * a + b` after freezing non-writable subexpressions at current `tick`, $|a| > \varepsilon$, with zero other writable `Sample` nodes in `a, b`) to solve $s' = (y' - b)/a$ while locking everything outside this normal form as **Read-Only + Jump Wire(s)** — guaranteeing L1/L4 never becomes a CAS (D43/D46). Legacy nouns (`track`, `oscillate`, `propagate`, `share`, `bind`, `transformBox`) are **L4 authoring macros** expanding deterministically on write into standard `Map { target, expr }` |
| **C2** | **`Gen`** *(collapsed 3 irreducible 2D XY topology kernels + static `GenCapMask`, D31/D33/D37/D39/D41/D44)* | `derive` (2D booleans, 2D offset / stroke expansion, `Font` `AssetRef` text→glyph contours) | **Collapsed stateless deterministic variable-length topology derivation `Gen { kind: GenKernel } → DerivedPaths`** (D20/D27/D31/D33/D37/D39): **evaluation domain strictly locked to the local 2D XY plane** before ancestor `RenderNode.transform` (D41) is applied in compositing (inputs project onto XY; zero 3D CSG). Reserved **only** for evaluations whose continuously varying inputs dynamically add/remove closed subpaths or knot topology — collapsing to a closed 3-variant enum: ① **`GenKernel::Bool2D`**, ② **`GenKernel::Offset2D`** (whose `width_profile: Option<EntityId>` samples via normalized curve-span progress `t ∈ [0, 1]` mapped linearly onto `[u_min, u_max]` under D44), and ③ **`GenKernel::TextOutline`** (sole consumer of `AssetKind::Font`). Uniform input **`GeomSource = Intervals(Vec<ManifoldInterval>) \| Derived(EntityId)`** supports chained `Gen` pipelines (`TextOutline → Offset2D → Bool2D`), emitting ephemeral non-addressable **`DerivedPaths`** consumed whole by `RenderContent::Derived` or baked into editable `LineCore` via explicit L4 `bake` commands. Parametric basic shapes move to **D38 L4 `macro.draw_shape`**, one-shot authoring retopology moves to **L4 authoring commands**, and AOT statically computes **`GenCapMask ⊆ {BOOL_2D, OFFSET_2D, TEXT_OUTLINE}`** ([kernel-spec.md](kernel-spec.md) §2.5) |
| **C3** | **`Solve`** *(zero-RMW pure geometric projection via `Solve.targets`, D37 / D45)* | `constraint` | **Topology-preserving iterative intra-step fixed-point projection `LineCore.pos = Solve(rest_geometry, targets, pins, limits)` (`reads: [rest_geometry, targets] -> writes: [LineCore.pos]`, D23 / D37 / D45)**: native `Vec3` arithmetic under D3/D37 with undirected Cartesian rest-length / relative joint-angle projection (`pins[]`, 3-tier compliance `Pin (0) < Driven (ε) < Free (1)`, `angleStiffness`, `minAngle`/`maxAngle`, `iterations`) and bidirectional coincident sharing — unifying anti-chord-shrinkage, bidirectional FK, IK, and closed linkages. Under **D45**, upstream position drivers (`Map` / `Fold` conditional writes) write explicit **`Solve.targets`** driver target slots instead of writing constrained `LineCore.pos` directly, making **`Solve` the sole, exclusive writer of constrained `LineCore.pos`** (zero read-modify-write exceptions in D23 Single-Writer) |
| **C4** | **`Fold`** *(per-entity partitioned dual-clock causal stepping over `EventLog`, D21/D33/D35/D37/D41/D42/D45)* | `simulate`, `particles`, `respond` | **Inter-step causal state evolution `(CausalStore_{t+1}, Effects[]) = Fold(CausalStore_t, dt, EventLog)` (D21 / D33 / D35 / D37 / D42)**: abolishes any monolithic global state bag `Σ` in favor of a per-`Fold`-entity partitioned ECS store **`CausalStore = BTreeMap<EntityId, SigmaSlot>`** (`SigmaSlot::{ Discrete { channel_value, entered_at, overlapping }, VerletChain(VerletChainState), ParticlePool(ParticleDynamicsSoA) }`) and a dual-clock kernel enum **`FoldKernel::{ Discrete(RespondSpec), Integrate(IntegrateSpec) }`** consuming the separated reversible discrete **`EventLog = [(tick: i64, seq: u32, Event)]`** stream (D42, no longer stored in `LineCore`): ① **`Discrete(RespondSpec)`** wakes sparsely on event/edge transitions (with **`overlap(A, B)` and stage hit-testing evaluated on geometry transformed by accumulated world `RenderNode.transform` projected onto the 2D XY stage** under D11/D37/D41 — never 3D volumetric collision) and is the **sole emitter of pure-data `Effects[]`** executed by Host Effect Handlers (D21); ② **`Integrate(IntegrateSpec)`** steps 240 Hz symplectic physics (`simulate`) and explicit-seed particle numeric SoA (`particles`: `pos`/`vel`/`age`/`seed` only — zero `DerivedPaths` path geometry during `Fold`, and zero `Effects[]`). Checkpoints `(tick, σ_e)` and `--no-save` Horizon Compaction settle independently per causal connected component; `Slice` lazily materializes surviving `ParticlePool` slots into a non-addressable **`DerivedPaths`** stream consumed by `RenderContent::Derived` ([kernel-spec.md](kernel-spec.md) §2.2, §2.4) |

*Engine status (v1 → v2/ECS)*: the as-built v1 engine preserves the concrete relation-type spellings
(`group`, `bind`, `constraint`, `track`, `gradient`, `oscillate`, `sim`, `particles`, `respond`)
and passes all frozen gates while projecting onto `RenderNode` + `Paint` (`Document::{render_nodes, paint_component}`, `D15Role::StructuralRenderNode`, `query(kind="renderNodes")`), D31's `Map`/`Gen`/`Solve`/`Fold` split (`D15Role::OperatorGen`, `D15Role::{is_aot_inlinable, preserves_topology}`, `query(kind="relations")` inlinability flags, `AssetKind::primary_consumer`), and D33's non-addressable `DerivedPaths` closure (`DerivedPath`/`DerivedPaths`, `RenderNode.derived`, `D15Role::{can_emit_derived_paths, output_kind}`, `EvalFrame.derived_streams`, `validate.rs` D33 static addressing closure, `query(kind="derivedStreams")` and `mo2d/stream/DerivedPaths` + `mo2d/validator/static-addressing`); **D34** (`RenderContent` + `PaintSource`), **D35** (`CausalStore`/`SigmaSlot` + `FoldKernel`), **D36** (`Paint` L3-sampled profiles/gradients + `Map` `PureExpr` & 3 intrinsics + L4 macros), **D37** (`RenderNode.order` + `DepthFunc::LessEqual` + `Scope` offscreen barrier), **D39** (3-kernel `Gen` + `GenCapMask`), **D40** (Bidirectional Lens semantic invariance + L1 canonicalization), **D41** (`RenderNode.transform` + `box_xform -> Transform` + world-transformed 2D XY `overlap`), **D42** (`LineCore` purified to `Vec3 | Scalar | Color`, separated `EventLog`, deterministic `LbsDeform` `falloff`, rest-coord `Media` UV), **D43** (closed-form affine inversion + Read-Only + Jump Wire(s)), **D44** (`FillSource::Gradient { kind, axis, ramp }`, domain-orthogonal `CurveKernel`/`ChannelKernel`, normalized `t ∈ [0,1]` profile lookup, zero `Vec2` exceptions), **D45** (pure `Solve` sole writer of constrained `LineCore.pos` via `Solve.targets`), and **D46** (L4 inverse write-back finite canonical affine normal form preventing CAS) are design-decided (`model.rs`/`query.rs`/`validate.rs`/`eval.rs` currently still retain v1 `RelationKind` enum variants, flat D30/D33 `RenderNode`, legacy post-driver `constraint` projection, and v1 global `Fold` state for frozen-gate compatibility, while `a1_scene3d_static_frozen` stays compatible with D37's `z-buffer` pipeline); v2/ECS unifies storage and scheduling onto **3 orthogonal components (`LineCore`, `RenderNode`, `Paint`) + 4 computational operators (`Map`, `Gen`, `Solve`, `Fold`) + separated `EventLog`** with a deterministic v1 → v2 migration
([file-format.md](file-format.md) §2).

**Multi-source composition = an ordinary `Map` (zero-exception single-writer, D23 / D36)**: when several
upstream sources drive the same target attribute, there is **no special implicit "composition node"**
or fourth operator class. Their outputs simply feed into one explicit **`Map`** operator (whose
`PureExpr` is e.g. `a + b`, `a * b`, `lerp(a, b, w)`, or `select(...)`), and that `Map` is the
**single writer** of the target address (§0.1). The validator enforces single-writer with zero
exceptions, keeping determinism and frozen hashes airtight; on the 2D stage the multi-input `Map`
projects through the standard Bidirectional Lens ([line-projection.md](line-projection.md) §3).

### 1.0.1 Line/shape split — option A: paint lives in orthogonal `Paint` referenced by `RenderNode`

**The essence of "one closed curve, multiple shapes": one 1D manifold + N `RenderNode`s (composed with `Paint`), structurally unified with scopes.**

- **Line = typed 1D manifold (`LineCore` / `Manifold<Domain, T>`, D22 / D26 / D42 / D44)**: a piecewise function
  `u: i64 ↦ payload: T` (`Domain ∈ {Space(Open), Space(Loop), Time}`, narrowed strictly to `T ∈ {Vec3, Scalar, Color}` under D42/D44 with zero `Vec2` types and discrete events separated into `EventLog`; domain-orthogonal segment interpolation kernels under D44: **`CurveKernel`** `Linear | CubicBezierSpace(out_ctrl, in_ctrl)` for `Manifold<Space, Vec3>`, and **`ChannelKernel`** `Step | Linear | EaseBezier(handles)` for `Manifold<Time, T>` and 1D value manifolds `Manifold<Space, Scalar | Color>`) carrying
  **no fill/stroke semantics, per-knot handles, or render-only segment `visible`**, and zero `closed` on `Time`;
- **Variable stroke width / color & structured gradients = read-only `LineCore` refs on `Paint` sampled at L3 (D36 / D44)** (`width_profile: Option<EntityId>`, `color_profile: Option<EntityId>`, `FillSource::Gradient { kind, axis, ramp }`): rather than indexing stroke width/color by knot count or scheduling DAG `Map` work for every profile/gradient stop, variable paint profiles (sampled via normalized curve-span progress `t ∈ [0, 1]` mapped linearly onto `[u_min, u_max]` via `u = lerp(u_min, u_max, t)`) and structured surface fill gradients (`kind: GradientKind` `Linear | Radial`, `axis: EntityId` 2-knot `Manifold<Space, Vec3>`, `ramp: EntityId` `Manifold<Space, Color>`) are ordinary 1D `LineCore` manifolds referenced read-only by `Paint` and **sampled continuously during L3 rasterization / stroke tessellation** — so two shapes sharing one curve carry independent widths/colors, adding/deleting geometric knots never distorts stroke paint (the per-node color family `colorStrength`/`colored` travels with `color` as a corollary), and **L2 DAG performs zero execution** for them (`inval.rs` establishes pure invalidation edges from **both** `axis` and `ramp`, plus `width_profile`/`color_profile`, to mark associated `RenderNode` render-dirty);
- **Zero-exception knot payload (D22)**: because every manifold stores its own typed `payload: T`
  keyed by independent `u: i64`, there is no special-case split between "painted boundary
  manifolds" and "unpainted input manifolds" — curve positions (`Vec3`), gradient stops (`Color`),
  keyframe values (`T`), and paint profile widths (`Scalar`) are all uniformly `payload: T`
  ([line-projection.md](line-projection.md) §1);
- **Drawable (`RenderNode` + `Paint`, D12/D26/D30/D34/D36)**: boundary reference as oriented 1D curve intervals
  `(curve, from: u, to: u, dir: ±1)` (whole curve / De Casteljau-trimmed sub-interval / absorbing
  per-segment stroke visibility / multi-curve compound closure & holes — topology-invariant upgrade of
  Moho's `edges {curve, segment, flag}` [^mohoproj-format], D12/D26) + **`Paint` (solid/gradient/media fill + stroke + read-only L3-sampled `width_profile`/`color_profile`, resolved via `PaintSource::SelfPaint` on `self` or `PaintSource::Shared(EntityId)` on a shared entity, or `PaintSource::ClipOnly` for pure masks) + `clip` + local `order`** (v1 alias `zOrder`);
- **One curve, N drawables** = the curve referenced by N `RenderNode` entities (edit the curve
  once, all N drawables change, and inserting knots on a shared seam keeps 0 gap across all N);
  the curve no longer carries fillOn/strokeOn — strokes live in `Paint` too (Moho's
  "one curve, two roles" returns in a more thorough form);
- **No bare-line implicit shape (D28)**: the kernel (L1–L3) never auto-materializes or
  strokes an un-bound `LineCore` — no `RenderNode` reference means not painted. The
  "draw a line, see it now" convenience lives at the L4 command layer: the atomic `tx`
  command creates a `LineCore` plus a default `RenderNode` + `Paint` explicitly;
- Isomorphism principle: **geometry (lines/nodes) and render/visual organization
  (`RenderNode`/`Paint`/skeletons) are orthogonal** — `RenderNode` organizes mutually exclusive scopes vs. boundaries/derived drawables,
  clipping and order, `Paint` organizes visual appearance, and skeletons organize nodes.

**Stacking order & `z` orthogonal contract (unified local `order` + `DepthFunc::LessEqual`, D24/D30/D34/D37)**:
- Every **`RenderNode`** (whether `RenderContent::Scope` or drawable `Intervals` / `Derived`)
  carries a single animatable **`order`** field (Moho's `shape_order` is itself animatable[^mohoproj-format];
  v1/Slice-2 `zOrder` is retained as a compatibility alias) ⇒ **stacking can be keyframed** (card flips, occlusion reversals);
- three layers of convenience: a component-write command addressing `(node_a, RenderNode, order)`
  (or `(node_a, Paint, fillColor)`, §0.1); AI natural language; direct stage manipulation (the AI
  generates a temporary depth slider on the spot — a control bar is a line); semantic commands
  bringForward/sendBackward/toFront/toBack (= deterministic `order` arithmetic);
- **unified single-pipeline `order` + `DepthFunc::LessEqual` (`<=`) & `Scope` barrier (D24/D30/D37)**: with zero `is_3d` / `depthMode` switches and zero new fields, primitives are submitted in deterministic `RenderNode.order` pre-order traversal paired with fixed `DepthFunc::LessEqual` (`<=`) (pure 2D `z ≡ 0` naturally evaluates `0 <= 0` as classical painter's order; coplanar `z₁ == z₂` breaks ties deterministically by `order` with zero Z-fighting; true 3D `z₁ ≠ z₂` keeps D6 occlusion; translucent/blended primitives `opacity < 1.0 || blend != Normal` disable `DepthWrite`, keep `DepthTest = LessEqual`, and blend strictly in `order` pre-order). Default `Scope` (`opacity == 1.0 && blend == Normal && clip == None`) lets children participate directly in global `(z, order)`, while any non-default `Scope` (`opacity < 1.0 || blend != Normal || clip.is_some()`) forms an offscreen flattening isolation barrier resolving `(z, order)` in an isolated buffer before compositing back at the `Scope`'s own `order` (retiring the dual `(layerOrder, zOrder)` tuple);
- two overlapping fill regions over the same curve both render, ordered by `order`
  (well-defined); `fill_rule` (`fillRule`) is a field on `RenderContent::Intervals` and `RenderContent::Derived`.

**Consequences for the vocabulary**: the line-level paint family
(fillOn/strokeOn/fillColor/strokeColor/lineWidth) and node-level width/color **belong to `Paint`**
([moho-mapping.md](moho-mapping.md) §7.1); the gradient relation's target and the track
relation's node-level `width`/`color` targets move accordingly. *Engine status*: the
as-built engine still targets line fill/stroke roles — one refactor. Deleting a curve leaves
referencing `RenderNode`s boundary-less → validator reports "missing boundary".

Grounding in Moho semantics:
- Angle constraints: Bone `fConstraints`/`fMinConstraint`/`fMaxConstraint`[^m-bone];
- Smart bones (Action dials driving multi-channel lookup tables[^m-bone]) → a special case of the propagate relation, generalized;
- Bone dynamics (`fBoneDynamics` + the spring/damping/force parameter families[^m-bone]) → parameters of the simulate relation;
- Point's `parent` bone index[^mohoproj-format] → the bind relation;
- `fileref{path,relativeTo}`[^mohoproj-format] → the external asset reference.

### 1.0.2 Intermediate values: relation outputs as first-class entities

Like AE's precompositions: video, shapes and groups are intermediate results treated as wholes —
intermediate variables. Every relation's output is a first-class addressable entity — video layers, shapes,
groups, white models, gradient compositions are intermediate results treated as wholes
(AE precomps). For variable-length `Gen` / `Fold(particles)` operators under **D33**, the
**producer entity** itself remains a statically-named whole intermediate (`RenderContent::Derived`,
downstream whole-stream `Gen`, cache boundary), while its variable-length **`DerivedPaths` interior
is non-addressable** (zero runtime `EntityId` minting or internal `u: i64` targeting until
explicitly baked into `LineCore` entities via an L4 `Command`):

- **Whole-level operations**: transform/effects/time-mapping act on the intermediate
  itself; composition transforms **never write into members** (live);
- **Member-level operations**: query-modify unified over `LineCore` / statically addressed
  entities — members remain their own entities, openable and editable; for non-addressable
  `DerivedPaths` streams (`Gen` / `Fold(particles)`), knot-level editing applies only after an
  explicit L4 `Command` snapshot/bake into ordinary `LineCore` entities (D33);
- **Snapshot** (an explicit L4 bake/snapshot operation, see
  [reference-derive.md](reference-derive.md) §4): freeze the composed or derived result into
  independent `LineCore` content, decoupled afterwards;
- **Naming**: intermediates can be named — AI natural-language reference, debugging and
  export all use the name as the interface (h2o's named semantic points, same technique);
- **Cache boundaries**: invalidation is cut at intermediates (inputs unchanged →
  whole-block cache hit) — the natural cache hierarchy for B1's change detection;
- **Composition freedom**: intermediates keep participating in any relation
  (re-transform / re-clip / re-nest / downstream `Gen`) — the relation graph IS the dataflow; AE
  precomp-in-precomp freedom with zero special mechanisms.

### 1.1 Landed forms in the engine

The first engine slice of the library is live (command `relation.create`):
`bind {target, skeleton, falloff?, stretch?}`, `share {driver, driven}`,
`track {trackLine, target{line, node?, attr: position|width|color}}` — plus
the geometric constraint and Phase B vocabulary:

| Relation | Signature as implemented | Notes |
|---|---|---|
| **constraint** | (line, `pins?`, `angleStiffness?`, `minAngle?`, `maxAngle?`, `iterations?`) → projected rigid polyline | Historical v1 form: scheduled post-driver over `line` (`track`/`share`/`oscillate`/`respond`) and before downstream readers (`bind`/…); preserves exact rest segment lengths (`\|P_{k+1} − P_k\| = L_k`) and optional relative joint turn bounds via 3-tier compliance `Pin (0) < Driven (ε) < Free (1)`. Under **D45**, v2/ECS removes this post-driver RMW carve-out: upstream drivers write **`Solve.targets`**, and **`Solve` is the sole, exclusive writer of constrained `LineCore.pos`** (`[rest_geometry, targets] -> LineCore.pos`) |
| **gradient** | (bar line, target line, role `fill`\|`stroke`) → per-node colors | The bar's nodes are the color stops (node color = stop color, projection on the bar chord = stop position); target nodes sample the ramp by the same projection. Stops animate through **color tracks** (track attr `color`) — this is the "color-changing tentacle" acceptance (roadmap B3). Under **D36 / D44**, surface fill gradients migrate onto `Paint` as read-only **`FillSource::Gradient { kind, axis, ramp }`** sampled continuously at L3, while numeric LUTs unify into `PureExpr` `sample(manifold_id, u_expr)` (v1 retains `RelationKind::Gradient` for frozen-gate compatibility) |
| **group** | (box line, members[], `visible`) → transformed member lines | The box's rest→current similarity (anchor = first node, reference = last; 2D rotation + uniform scale, z scaled, widths scaled) applies to every member node; `visible` is the layer-visibility parameter; nested groups compose (an inner group's box may be an outer group's member) — roadmap B4. Under **D41**, v2/ECS replaces subtree member transforms with `(scope_or_node_id, RenderNode, transform)` driven by `Map(box_xform(rest_box, curr_box))` |
| **sim** | (line, anchors[{node, driver}], gravity, damping, iterations, collideWith?, radius?, selfCollide?) → integrated line | Verlet + distance constraints stepped on the canonical 240 Hz grid (`FoldKernel::Integrate` into `SigmaSlot::VerletChain`) and projected in `Slice` (with 1-step read-only lookahead `C⁰` interpolation on sub-substep remainder ticks); anchors and colliders slice their minimal upstream dependency cone per substep (`track`/`oscillate`/`respond` → `constraint` → `bind`/`group` → `sim` → `bind` → `sim` all compose); **replay-from-seed** determinism (§4); collisions: free nodes keep clearance from evaluated collider segments and (optionally) non-adjacent chain pairs keep separation — roadmap B6 |
| **particles** | (emitter line/node, rate, speed, dir, spread, life, gravity, damping, size, color, len, **seed**, collideWith?, bounce?, radius?) → generated segment lines | Each particle = numeric point-mass kinetics (`pos`/`vel`/`age`/`seed`) stepped in `SigmaSlot::ParticlePool(ParticleDynamicsSoA)` during `FoldKernel::Integrate` with zero intermediate path geometry; `Slice` lazily materializes surviving particles at target `t` into a non-addressable `EvalFrame.derived_streams` `DerivedPaths` stream (legacy v1 synthetic `<emitter>#p<k>` IDs are non-addressable under **D33**) consumed whole by `RenderContent::Derived`; spawns from the emitter's evaluated upstream cone at `t_spawn` and steps ballistically against evaluated moving colliders; scatter angles hash through splitmix64 on the explicit seed — same doc + same seed → byte-identical output; collider segments reflect the inward velocity with restitution `bounce` — roadmap B6 |

One writer per output governs with **zero exceptions in v2/ECS (D23 / D45)**: in the historical v1 engine, `constraint` briefly functioned as a post-driver RMW projection composing on top of per-node `track`/`share`/`oscillate`/`respond` drivers while rejecting duplicate `constraint` or `bind`/`group`/`sim` writers; under **D45**, that RMW exception is eliminated — upstream `Map` / `Fold` drivers targeting constrained geometry write **`Solve.targets`**, and **`Solve`** is the sole, exclusive writer of constrained `LineCore.pos`. Multiple drivers of one target feed into one explicit `Map` operator (§1, D23) instead.
The interaction slice (**oscillate**, **step interpolation im=3**, **respond** +
the event stream) lands at roadmap **C7** — the contract is §1.2 below.

### 1.2 Interaction relations (respond)

The landscape survey (F11: perceive → decide → respond is the minimal interactive
model; the bool·number·trigger input triad recurs across Rive/Unity/Godot) plus the
owner's novice vision ("交互动画" is in the goal sentence) make in-file interactivity
an essential capability. It lands entirely inside "relations are functions":

- **Events are reversible commands on the separated `EventLog` input stream (D42)**: an interaction enters the
  document history as `event.fire {name, tick, target?, x?, y?}` (v2/ECS: appended directly to the dedicated reversible discrete input stream **`EventLog = [(tick: i64, seq: u32, Event)]`** rather than `LineCore`, allowing multiple same-`tick` events ordered by `(tick, seq)` with zero interpolation kernels, D42) —
  the replayed command stream includes behavior, so determinism (same doc + same stream +
  same events → byte-identical output) extends to event handling unchanged. Because
  `f(doc, tick, EventLog_{≤t})` is a pure function with zero external side effects, **events are
  fully reversible and editable**: `event.fire` produces an exact inverse command (a mis-tap
  undoes cleanly), individual events can be deleted (`event.delete`), and clearing
  `EventLog` (`event.clear`, queryable via `query(kind="events")`) resets interaction history with no modal "record switch" or
  "one-click reset" button. On the stage, static selection and dynamic triggering split naturally
  by playhead motion (paused tap = selection for inspection, zero document write; playing tap =
  `event.fire`), while a read-only player host runs the exact same document truth in memory
  with disk persistence disabled (`--no-save`), never introducing a shadow `session.event` state;
- **Event vocabulary v1**: `tap` / `press` / `release` / `hoverIn` / `hoverOut`
  (pointer against an evaluated target's **surface geometry transformed by world `RenderNode.transform`**: closed filled regions
  `closed && fillOn` contain their entire 2D interior via the even-odd rule, while flattened
  cubic Bézier / straight stroke and contour segments hit within `max(radius, halfStrokeWidth)` —
  matching the stage's live picking), `overlap(lineB)` (strictly locked under **D37 / D41** to **2D projected-plane / stage-surface intersection** on evaluated geometry after accumulating world `RenderNode.transform`, including 2D even-odd filled-polygon interior containment — never 3D volumetric collision), `timePoint(t)` (a moment arrived);
- **Guards**: a respond relation may carry a condition on a parameter
  `{channel, op, value}` — guarded transitions, exactly the Rive/Unity/Godot
  convergence (F11);
- **Actions** (ordered list): `write {target line+attr, value | add}` (a state
  machine = a **discrete parameter** written by guarded respond relations — the
  discrete values ride **step interpolation, im=3**, and are the Switch-layer
  equivalent) and `fire {name}` (chain reactions: one event triggering another);
- **Single-writer discipline holds**: a respond is a *conditional* writer — the
  validator rejects an action target (line+attr) that any unconditional writer
  (track/oscillate/bind/…) already claims. Composition pattern: respond writes
  a dedicated control parameter, time-driven relations consume it;
- **Plain-player interactivity (N3)**: respond relations evaluate
  deterministically in any offline player, no AI, no scripts (capability as
  data, vision rule 3) — evaluation semantics in §4;
- **Causal left-limit evaluation (`Slice ∘ Fold`)**: every event `e` (in `(tick, seq)` order,
  including FIFO synthetic `fire` chain reactions) is an atomic causal transition
  `σ_e(e⁻) → σ_e(e⁺)` inside `CausalStore` (isolated to that entity's causal connected component under **D35**).
  Trigger hit tests and guards evaluate `Slice(doc, CausalStore(e⁻), m, Cone)` against the
  **strictly prior causal state `CausalStore(e⁻)`** before committing writes into `CausalStore(e⁺)` — keeping
  `"tap on X moves X, second tap at new X hits X"` and guarded toggle state machines completely
  cycle-free with zero one-frame lag (works at `tick = 0` and across multiple `seq` events on the
  same `tick`). `overlap(A, B)` monitors `Cone({A, B})`: when a `FoldKernel::Discrete` explicitly
  subscribes to `overlap(A, B)` over an upstream containing continuous `Integrate` (`sim`/`particles`) or
  continuous position drivers (`track`/`oscillate`), 240 Hz cross-clock lockstep samples rising edges over
  the minimal `Cone({A, B})` (re-firing on separation and re-entry with zero user clicks); uncoupled
  `Integrate` entities never trigger cross-clock lockstep, and static/discrete-only pairs sample only at
  discrete event/`timePoint` moments. Multiple guarded responds may compose **one** channel: the fold sequences
  their writes by `(moment, document order)`, and the first claimant applies the composed state exactly once per frame.

#### Gesture timelines (line-model §0 statement; **pure projection of the event stream**)

**Interactive events are timelines**: a gesture's phase edges (`hoverIn` / `press` /
`release` / `hoverOut`) are keyframes on a **gesture line** — a **step track line
(im=3)** named `gesture/<target>` (targetless broadcast events → `gesture/pointer`),
node value = the phase code (0 out / 1 hover / 2 pressed):

- **Single truth, derived view (D42 separation)**: the separated **`EventLog`** (v1: `Document.events`) is the only stored event truth. `event.fire` appends a reversible
  single-tick event occurrence ordered by `(tick, seq)` (no duration, no phase field; undoable and editable via
  `event.delete` / `event.clear`, queryable via `query(kind="events")`) — and nothing else. The gesture phase line is a
  **deterministic pure projection** of that `EventLog` stream, derived at view time: phase keys land
  only on phase changes (same-value upserts skipped), so the derived line is byte-stable and
  grows only with events. It is read-only by construction — the stage refuses to drag/delete its
  nodes directly (editing happens on `EventLog`), and no relation may write
  it. **No shadow state, no reserved-namespace patch**: the earlier "atomic dual-write" design
  and the `gesture/` namespace reservation are superseded ([log.md](log.md) 2026-12-05).
  *Engine status*: reversible `event.fire`, `event.delete`/`event.clear`, causal surface
  containment rebuilds, stage pause-vs-play disambiguation and `--no-save` player policy are
  landed; v1 still serializes `Document.events` + C8 `gesture/*`, which collapse cleanly into
  separated `EventLog` + pure phase-lane projection in the pending v1 → v2/ECS & D10/D42 refactor
  ([line-projection.md](line-projection.md) §3);
- **Phase semantics follow the browser's hover/click split** — the line tracks
  *physical containment* against the target's evaluated surface geometry at `(tick, eventPrefix)`
  (hover semantics), while hold discrimination uses the *event pair*
  (click semantics: down + up on the same target completes regardless of path; the
  release hit test uses the same surface hit criterion):

  | Physical state (inside surface/radius? × button?) | Browser counterpart | Phase | Key lands when |
  |---|---|---|---|
  | outside · up | `pointerout` / no hover | 0 | leaving the surface/radius |
  | inside · up | `pointerover` / `:hover` | 1 | entering the surface/radius |
  | inside · down | `pointerdown` | 2 | pressing inside |
  | outside · down (wandered off mid-hold) | physically out — `pointerout` already fired | 0 | leaving the surface/radius (re-entry restores 2) |
  | inside · release | click completes, still hovering | 1 | releasing inside |
  | outside · release | click does not complete | 0 | (already 0 — no key) |

  In the common no-wander case the pressed segment's length **is**
  `release.tick − press.tick` — the duration is a length on the timeline, not a
  metadata field; when the pointer wanders the two quantities split, exactly as the
  browser splits hover from click;
- **Hold-aware responds**: a release-class respond may carry `minHold` / `maxHold`
  (ticks) — "long-press vs short-tap" is a **length predicate on the gesture
  timeline**. The fold evaluates it by a deterministic lookback: pair the release
  with the latest unpaired press on the same target in the prefix (sorted by
  `(tick, seq)`; per-target pairing stack) — hold = `release.tick − press.tick`,
  pure arithmetic on recorded facts. `tap` stays as-is (recorder-synthesized
  "press + release without drag", `tap_jump` frozen demo untouched); conceptually
  it is the shorthand for a short, unmoved press→release pair;
- **Reads stay cycle-free**: guards evaluate against the strictly prior causal state `CausalStore(m⁻)` —
  they may read `gesture/*` lanes, arbitrary scalar/component track lines, or any geometric
  line's evaluated width via `Slice(doc, CausalStore(m⁻), m, Cone({guard.line}))` while keeping `Slice`
  itself strictly DAG-acyclic;
- **Rendering = read-only reference lane**: the stage draws gesture lines as faint
  lanes on the time axis (projection lane; tags `track` + `gesture` — the offline
  renderer and the scene snapshot skip them exactly like `track` lines), the pressed
  segment's drawn length being the duration. Offline frames and frozen PNG hashes
  are untouched; picking (hit tests) ignores gesture lines.

## 2. Dynamic Relations (Simulation)

Owner normative statement: **a simulation process is, in essence, a relation between lines** — not a concept outside lines, just relations
**computed frame by frame by a solver**, rather than laid out directly by the author:

- **Springs/damping**: act between bone lines and bone lines — "dynamic constraints";
- **Gravity/wind**: fields acting on lines, expressed as relations between lines and (virtual) lines;
- **Collision** *(landed, B6)*: distance relations between lines — sim nodes keep a clearance radius from collider segments, chains can self-separate, and particles bounce off colliders with explicit restitution;
- **Particles**: the emitter is a line; each particle is a short **directed segment** (position + velocity vector);
  attraction/repulsion/attachment are also relations between lines.

The solver code is the **function body of the simulate relation** — inside the relation
(owner, 2026-11-17: "代码是关系里的,关系即函数"; the non-line boundary no longer lists code,
see the revised [line-model.md](line-model.md) §4), and the **structure** of the simulation
lives entirely in relations between lines. Determinism requirement: the random seed must be made an explicit parameter;
same document, same input → same output (verifiable by the CPU oracle).

## 3. Custom Operators (`Map` `PureExpr` Unification, D20 / D31 / D36 / D40 / D41 / D42 / D43 / D46)

Functions authored by users or AI are expressed as **standard `Map { target: Addr, expr: PureExpr }` operators** — there is **no separate "predefined enum vs. custom AST" split** (D36) and **no new kernel primitives**.
The function body lives *inside* the `Map` operator (`expr: PureExpr`, preserving owner's 2026-11-17 principle: "代码是关系里的,关系即函数" —
code is excluded from the non-line boundary in [line-model.md](line-model.md) §4).

- Authoring convenience & L4 macros: legacy domain nouns (`track`, `oscillate`, `propagate`, `share`, `bind`, `transformBox`) act as declarative **L4 authoring macros** (`tx { intent, cmds }`) that expand deterministically on write into standard `Map { target, expr }` using `PureExpr` arithmetic/trig/vector/lerp/`select`, `self.rest_pos`/`self.u`, and the **3 mathematical intrinsics** (`sample(manifold_id, u_expr)`, `box_xform(rest_box, curr_box) -> Transform` under D41, and `lbs_deform(rest_bones, curr_bones, falloff, pos)` under D42);
- AI generation, D40/D43/D46 Lens semantic invariance & reverse explanation: AI compiles natural-language intent (e.g., "make the tentacle tip follow the cursor") directly into a `PureExpr` `Map` operator (or macro expansion) plus `Fold`/`Solve`/`Gen` wiring; under **D40 / D43 / D46**, stage Bidirectional Lenses **never rely on fragile outer-AST template matching** — instead, static Read-Set & `Sample`/`BoxXform`/`LbsDeform` intrinsic references unconditionally project source-manifold timeline/box/skeleton lenses regardless of outer scaling, offsets, or D23 multi-source composition, while direct drags trigger L4 inverse write-back **strictly on the finite canonical affine structural normal form** (`sample(M, u)` or top-level `a * sample(M, u) + b` / `sample(M, u) * a + b` after L1 canonicalization & freezing non-writable subexpressions at current `tick`, with syntactic zero-other-writable-`Sample` in `a, b` and $|a| > \varepsilon$) to solve $s' = (y' - b)/a$ (retiring Dual-Number tangent stepping) while everything outside this finite canonical normal form deterministically locks as **Read-Only + Jump Wire(s)** to upstream source-track lenses so L1/L4 never becomes a CAS (D43/D46), and AI can explain any `PureExpr` back into natural language;
- **Representation boundary & L1 canonicalization (D20 / D31 / D36 / D40 / D42)**: every `Map` body lives directly in `.mo2d` as a capability-free **`PureExpr`** (zero pointers, zero IO, zero unbounded loops → **no secondary Wasm sandbox**). Before persisting/validating or lowering for evaluation/AOT, **L1 runs a deterministic lossless algebraic canonicalization pass** (`1.0 * x -> x`, `x + 0.0 -> x`, `lerp(a, b, 0.0) -> a`, pure constant folding) keeping `.mo2d`, `Query ECS`, and AOT targets minimal. Static traversal of `PureExpr` extracts read sets for DAG scheduling and `inval.rs`, and the AOT compiler lowers all `Map` operators through **one unified path** (`--target wgsl` / `--target wasm` / `--target svg`), completely eliminating parallel hardcoded-enum vs. custom-AST lowering logic. External host discrete events arrive via the separated **`EventLog`** stream (D42); determinism = document + `EventLog` replay. Full resolution:
  [architecture.md](architecture.md) §2.1 & §2.1.1; component-column storage & `LineCore`: §2.2.

## 4. Evaluation Model (`Slice ∘ Fold`, D35 / D36 / D42)

- **Canonical decomposition over per-entity partitioned `CausalStore` (D35 / D42)**: per-frame evaluation
  `f(doc, tick, EventLog)` decomposes into two orthogonal pure operators over a per-`Fold`-entity
  partitioned ECS store **`CausalStore = BTreeMap<EntityId, SigmaSlot>`** (replacing the former
  monolithic global bag `Σ`, [lines.md](lines.md) §3; [kernel-spec.md](kernel-spec.md) §2.2), where
  each slot is typed to one of `SigmaSlot::Discrete { channel_value, entered_at, overlapping }`,
  `SigmaSlot::VerletChain(VerletChainState)`, or `SigmaSlot::ParticlePool(ParticleDynamicsSoA)`
  (numeric point-mass SoA `pos`/`vel`/`age`/`seed` only — zero render paths inside `Fold`):
  `CausalStore(t) = Fold(0 → t, doc, EventLog_{≤t}, Cone(Q))` and `Frame(t) = Slice(doc, CausalStore(t), t, All)`;
- **`Slice(doc, CausalStore, t, Cone(Q))` — pure instantaneous algebra & lazy geometry materialization**:
  projects `CausalStore` onto the working copy, evaluates the topological DAG (`Map` `PureExpr` over `PureExpr`-extracted dependencies → `Solve` constraints reading `Solve.targets` as sole writer of constrained `LineCore.pos` under D45 → `sim` projection → `Gen` / `particles` projection, while L3 `Paint` profiles and `FillSource::Gradient { kind, axis, ramp }` execute **zero L2 DAG steps**, D36/D44) restricted to the **minimal upstream dependency cone `Cone(Q)`** (`All` for final frame
  output), and **lazily materializes surviving `SigmaSlot::ParticlePool` slots into non-addressable
  `DerivedPaths` once at target `t`** for `RenderContent::Derived`. Relations within the same DAG
  layer remain embarrassingly parallel (isomorphic to GPU execution, including `Map` whole-column updates over `self.rest_pos`/`self.u`), while partial cones during
  substeps or hit tests never clone or deform unrelated heavy meshes and never fold `Fold` slots outside `Cone(Q)`;
- **`Fold(0 → t)` — dual-clock causal transitions (`FoldKernel::{Discrete, Integrate}`)**:
  `Fold` decomposes into two clock domains with **on-demand cross-clock coupling**:
  1. **`FoldKernel::Discrete(RespondSpec)`**: wakes strictly on sparse moments — exact integer ticks
     of recorded `event.fire` occurrences (`e.tick ≤ t`, preserving D7 tick precision and `(tick, seq)`
     total order without 240 Hz quantization), declared `timePoint(at ≤ t)` triggers, and subscribed
     `overlap` edges — and is the **sole operator variant allowed to emit external pure-data `Effects[]`**;
  2. **`FoldKernel::Integrate(IntegrateSpec)`**: steps exclusively on the canonical 240 Hz symplectic
     grid `k · Δ_sim` (`Δ_sim = 254,016,000,000 / 240 = 1,058,400,000` ticks) to advance
     `VerletChain` and `ParticlePool` numeric SoA state (pure numeric evolution, zero `Effects[]`, and
     zero intermediate `DerivedPaths` path construction during `Fold`);
  3. **On-demand `overlap` lockstep & async/WGSL offload**: 240 Hz lockstep sampling over minimal
     `Cone({A, B})` runs **only** when a `FoldKernel::Discrete` explicitly subscribes to `overlap(A, B)`
     whose upstream contains an `Integrate` entity (or continuous position driver). Uncoupled
     `Integrate` kernels execute asynchronously by component or lower via AOT `--target wgsl` to GPU
     Compute; pure static/keyframe documents run 0 fold steps and a single `O(1)` `Slice`. At each
     active moment `m ∈ M`: (a) deliver stored events at `m` (`CausalStore(e⁻) → CausalStore(e⁺)`)
     and FIFO `fire` chain reactions, (b) fire `timePoint(m)` responds, (c) step coupled/cone-active
     `Integrate` chains in topological order on `m mod Δ_sim == 0` against evaluated upstream cones,
     and (d) sample subscribed `overlap` rising edges on evaluated surface geometry;
- **Replay-from-seed & sub-substep `C⁰` continuity**: `Integrate` steps strictly on the canonical
  `k · Δ_sim` symplectic grid from tick 0 (bit-identical scrub/replay/offline export at every
  24/30/60/120/240 fps frame where `rem = t mod Δ_sim == 0`); when queried at an arbitrary off-grid
  tick `t = k · Δ_sim + rem` (`rem > 0`), `Slice` computes one non-mutating lookahead step to
  `(k + 1) · Δ_sim` and interpolates free nodes by `rem / Δ_sim` while welding anchored nodes to
  their exact `Slice` driver positions at `t`. The empty event prefix reduces identically to pure
  time-driven `f(doc, t)` — every existing gate and frozen hash is untouched;
- **Runtime execution & component-scoped checkpoints (D35; *engine implementation pending*)**:
  1. **Component-scoped incremental cursor + `(tick, σ_e)` checkpoints**: the runtime maintains a
     derived `EvalCursor { component_id, tick, σ_e, docHash }` and per-component `(tick, σ_e)`
     checkpoints (excluded from the canonical hash) settled independently per `Fold` entity's Causal
     Connected Component — forward playback folds incrementally in `O(Δt)`, while editing or undoing
     an event at `t_e` invalidates **only** snapshots at `tick ≥ t_e` inside affected causal components
     and never evicts unrelated physics/particle checkpoints, remaining byte-identical to `Fold(0 → t)`;
  2. **Authoring/recording vs. long-running interactive player (`--no-save`)**: authoring/debugging
     (default save) keeps the full reversible **`EventLog`** for gesture-lane projection,
     `event.delete`, and full-history undo/replay; a long-running `--no-save` player host runs
     **component-scoped rolling horizon compaction** — periodically folding settled events (`t < t_horizon`)
     independently per causal component into base snapshots `σ_base` and trimming old `EventLog` records
     (retaining only unpaired `press` entries for `minHold`/`maxHold`) so live interactive sessions run
     in `O(1)` memory on the same `Slice ∘ Fold` evaluator;
  3. **Local relative clock (`tick - entered_at`)**: each `SigmaSlot::Discrete` slot stores its channel's
     last transition tick `entered_at` (set to `e.tick` when `respond` writes that channel), and
     `track` / `oscillate` accept an optional `clock: global | state(channel)` — when
     `state(channel)` is selected, sampling evaluates at `t_local = tick - slot.entered_at`
     inside pure `Slice ∘ Fold`, letting hand-keyed animations play from frame 0 on any trigger
     tick with full byte determinism;
- **One evaluation schedule (respecified 2026-12-05)**: every engine-internal relation is a
  pure function inside `f(doc, tick, eventPrefix)` — deterministic, no AI, no
  neighbouring-frame reads (the one-vote veto). AI analysis such as reference-video →
  white-model is an **authoring-time toolchain / command producer**: it emits commands into
  the document; it is not a relation ([reference-derive.md](reference-derive.md) §3);
- **Cycles and conflicts**: cycles are forbidden in the relation DAG (detected → error); causal
  feedback flows strictly across `Fold` transitions `CausalStore(m⁻) → CausalStore(m⁺)` rather than
  same-instant DAG self-edges; multiple upstream drivers on the same node converge through an explicit
  `Map` operator (§1, D23);
- **Reverse-dependency invalidation (landed, B1 / D36 / D44)**: the DAG (derived directly by statically traversing `Map` `PureExpr` read sets plus `Gen`/`Solve`/`Fold` dependencies) doubles as the change-propagation index — an edit to a line dirties exactly its
  transitive downstream (parameters = signals; `engine/src/inval.rs`); for L3-sampled `Paint` profiles (`width_profile`, `color_profile`) and `FillSource::Gradient { kind, axis, ramp }`, `inval.rs` establishes pure invalidation edges from **both** `axis` and `ramp` (and profiles) → mark referencing `RenderNode` render-dirty without scheduling any L2 DAG execution (D36 / D44).

## 5. Open Questions

- [ ] Refining the parameter tables of each predefined relation (the first version takes the minimal set used by [mvp.md](mvp.md) §1 as authoritative); — the landed Phase B forms are recorded in §1.1, fuller tables still pending;
- [ ] Whether the propagate relation supports a "lookup table" form (the smart-bone equivalent) in the first version, or is deferred;
- [x] ~~The playback/scrub-back consistency strategy for dynamic relations~~ — **resolved 2026-11-12 (B6): replay-from-seed** (§4); if interactive cost ever demands incremental state, the replacement strategy must reproduce byte-identical results against this baseline;
- [x] ~~Whether track-guards generalize beyond gesture lines~~ — **resolved 2026-12-09 (`Slice ∘ Fold`)**: evaluating guards against the strictly prior causal state `CausalStore(m⁻)` lets `respond` guards read `gesture/*`, arbitrary track lines, and evaluated geometric widths without introducing an instant DAG cycle (§1.2, §4);
- [ ] Whether touch-style implicit capture (hold preserved when the pointer is dragged off) joins the desktop physical hover/click semantics — awaits owner confirmation.
