---
type: Design Document
title: "1D Manifolds & Bidirectional Lenses (D14 / D17)"
description: The human-facing half of the first principle (D14/D17/D29/D30/D32/D34/D36/D40/D41/D42/D43/D44/D46) — truth stores a single unified 1D manifold component (`LineCore` / `Manifold<Domain, T>` narrowed to `T ∈ {Vec3, Scalar, Color}` with zero `Vec2` exceptions and domain-orthogonal `CurveKernel`/`ChannelKernel`, separating discrete events into `EventLog`, D42/D44), while all derived 2D inspection/editing visuals unify under Bidirectional Lenses gated by the explicit pure render parameter `lens_mask` (`Frame = Render(doc, tick, camera, lens_mask)`, single primitive render pipeline + direct L4 `Command` dispatch on interaction, zero write-back `Map`, zero hidden session state, and D40/D43/D46 semantic invariance via Source-Manifold Intrinsic Projection from `PureExpr` Read-Set & `Sample`/`BoxXform`/`LbsDeform` references + L4 exact closed-form affine inversion `s' = (y' - b)/a` strictly restricted to the finite canonical affine structural normal form and Read-Only Lock + Jump Wire(s) outside it + L1 lossless algebraic canonicalization); complete entity-to-lens mapping (using orthogonal sum-type `RenderNode` with `transform: Transform` & `PaintSource` + orthogonal `Paint` with normalized `t ∈ [0,1]` L3-sampled profiles, `FillSource::Gradient { kind, axis, ramp }`, & rest-coord `Media` UV), render-layer GPU scope, and one per-tick schedule.
tags: [line, manifold, lens, entity, projection, gpu, port, query-modify, event-log, d17, d26, d27, d29, d30, d31, d32, d33, d34, d36, d40, d41, d42, d43, d44, d46]
status: deprecated
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-16T07:32:19Z" }
sources:
  - id: line-model-doc
    resource: /line-model.md
    title: "本 bundle:万物皆线"
  - id: relations-doc
    resource: /relations.md
    title: "本 bundle:关系即函数"
  - id: arch-doc
    resource: /architecture.md
    title: "本 bundle:架构草案(§2.2 组件存储、§2.2.1 自举与持久化边界、§2.3 Query ECS、§3 GPU 策略)"
  - id: reference-derive-doc
    resource: /reference-derive.md
    title: "本 bundle:可参考对象与派生链(§3 白模工具链、§4 对齐)"
  - id: vision-doc
    resource: /vision.md
    title: "本 bundle:愿景(§0 第一性原理、§6 一票否决)"
---

**English** *(archived primary — Chinese twin retired to reduce archive maintenance overhead)*

# 1D Manifolds & Bidirectional Lenses (D14 / D17)

> **Canonical position** — mo2d is a 2D engine built for both humans and AI as first-class
> users — a flecs-style bootstrapped ECS as the single truth layer, projected as 2D lines for
> humans (everything is an entity, every entity is visualizable, hence everything is lines).
> Full statement: [vision.md](vision.md) §0.

> **This document's scope**: relieving "line" of ontological overload (D14) — one unified **1D
> manifold** component in truth, **Bidirectional Lenses (Lens)** in the human view/edit layer,
> explicit `lens_mask` visibility control (`Frame = Render(doc, tick, camera, lens_mask)`, D17),
> the complete entity mapping, and the render-layer GPU scope.

## 0. Normative Statements (owner-given, verbatim)

Punctuation convention: the owner's messages carry no sentence-final period; following the
practice of the rest of this bundle ([relations.md](relations.md) §0, [line-model.md](line-model.md) §0),
a full stop is added at the end of each quoted statement. All other characters are the owner's own.

> **既然一切皆实体，线是实体的可视化，所以一切皆线。**
> *Since everything is an entity and a line is the visualization of an entity, everything is lines.*
>
> (The first clause of the owner's 2026-12-03 message, which goes on "排查下文档整体逻辑不严密的地方";
> a claim about viewing/editing, not about storage.)
>
> **纯色图形的 zOrder可以用竖直线来表达，每个节点表示一个zOrder，在线上的顺序来表示；opacity用3节点的横线表达，中间点和左边点重合表示0，和右边点重合表示1。**
> *A solid shape's zOrder can be expressed as a vertical line — each node represents one zOrder and
> their order along the line is the stacking order; opacity is a 3-node horizontal line, with the
> middle node coinciding with the left endpoint for 0 and the right endpoint for 1.*
>
> **投影线和控制线要分开。**
> *Projection lines and control lines must be separated.*
>
> **GPU 论证缩范围。**
> *Narrow the scope of the GPU argument.*
>
> **参考视频是payload，有时间轴，作为创作期导入的话，就没法动态调节了。**
> *A reference video is a payload with its own timeline; treating it as a creation-time import
> would remove dynamic adjustment.*
>
> **参考视频生成白膜时可能会读取前后帧。**
> *Generating a white model from a reference video may read frames before and after the current
> one.* (The owner wrote 白膜; elsewhere in this bundle the term is 白模 / white model. Verbatim
> preserved.)
>
> **用户自行处理显影，也就是用户可能就是需要渲染出的显示的状态，也就是没有所谓会话态。**
> *The user handles visibility themselves — meaning the user may actually want the displayed state rendered, so there is no so-called session state.* (Owner, 2026-12-13.)

The owner's follow-up questions of the 2026-12-03/04 sessions and the agent-drafted resolutions
adopted with "落" — including superseded experiments — are archived in [log.md](log.md); this
body carries only the current truth.

## 1. Two clean layers: 1D Manifold (truth) vs. Bidirectional Lens (view) (D14 / D22 / D26 / D42 / D44)

D14 relieves "line" of ontological overload by separating **data storage** from **view/edit
projection** into exactly two concepts (retiring the earlier three-class "geometry / control /
projection line" split):

| Layer | Stored in the document? | Data flow | Examples |
|---|---|---|---|
| **Typed 1D Manifold (`LineCore` / `Manifold<Domain, T>`)** | **Yes** — truth entity | Piecewise function `u: i64 ↦ payload: T` (`Domain ∈ {Space(Open), Space(Loop), Time}`, narrowed strictly to `T ∈ {Vec3, Scalar, Color}` under D42/D44 with zero `Vec2` exceptions and separated `EventLog` handling discrete events, domain-orthogonal `CurveKernel` (`Linear \| CubicBezierSpace`) on spatial geometry and `ChannelKernel` (`Step \| Linear \| EaseBezier`) on time/value manifolds, D22/D26/D42/D44). Referenced by `RenderNode` + `Paint` to render oriented intervals (absorbing segment visibility), referenced read-only by `Paint` (`width_profile`/`color_profile` sampled via normalized `t ∈ [0, 1]` → `[u_min, u_max]` / `FillSource::Gradient { kind, axis, ramp }`) for L3 continuous sampling (D36/D44), or read as an operator input (`Map`/`Gen`/`Solve`/`Fold`) — **no separate "geometry line" vs. "control line" entity class** | Outlines/bones/transform boxes/gradient axes/B5 warp grids (`Manifold<Space, Vec3>`), gradient color ramps (`Manifold<Space, Color>`), tracks (`Manifold<Time, T>`), 1D paint profiles (`Manifold<Space, Scalar\|Color>`) |
| **Bidirectional Lens (Lens)** | **Derived from components / streams** (gated by explicit `lens_mask`, D17) | Read: entity component or `EventLog` → render as mo2d 0D/1D/2D primitive; write: drag → dispatch component / `EventLog` write command → re-project; transient when projected via `lens_mask = Inspect(...)` | 0D ports & toggles, zOrder order line, opacity slider line, 2D color/vector discs, label capsules, directed operator wires, `gesture/*` phase lanes, sample/prototype visuals |

Two consequences (preserving the 2026-12-04 non-cyclic invariant):

- **A group transform box is a stored `Manifold<Space, Vec3>` input to `Map { target: (scope_or_node_id, RenderNode, transform), expr: BoxXform { rest_box, curr_box } }` (L4 macro `transformBox`, D24/D36/D41; v1: `group` relation), not a lens over member bounds.**
  If it were a lens derived from member bounds, dragging the box → members move → bounds change →
  box changes would be a cycle. `architecture.md` §2.2's "a group's bounds = a derived line over
  members" is a read-only **lens**, never the transform box[^arch-doc].
- **Every knot payload is uniformly `payload: T ∈ {Vec3, Scalar, Color}` on `Manifold<Domain, T>` (D22 / D42).** Because `u: i64`
  is always the independent coordinate and `payload: T` is always the dependent value, curve
  positions (`Vec3`), gradient stops (`Color`), keyframe values (`T`), and L3-sampled 1D paint profiles
  (`Scalar`/`Color`) follow one zero-exception schema ([relations.md](relations.md) §1.0.1), while discrete interactive events reside cleanly outside `LineCore` in **`EventLog = [(tick: i64, seq: u32, Event)]`** (D42).

Everything-is-entities is the substrate; **Bidirectional Lenses** are the human **query-modify
protocol**. Stored point sequences are unified 1D manifolds; every derived visual on the stage is a
lens controlled through explicit `lens_mask` render arguments (§4).

## 2. Unified 0D ports + dimension-matched Bidirectional Lenses (no 1D dogma)

Connectability and editing geometry are **two orthogonal concerns**[^line-model-doc][^relations-doc]:

1. **Unified 0D topology ports (Port)**: every drivable field addressed by the pure 3-tuple
   `(EntityId, Component, FieldPath?)` exposes a minimal **0D port** on the stage. Computational
   operator wires (`Map` / `Gen` / `Solve` / `Fold`) always attach to ports — independently of whether a
   value lens is currently visible.
2. **Dimension-matched Bidirectional Lenses using mo2d's own primitives**: instead of forcing every
   data type into a 1D line segment, each field projects onto the native mo2d primitive matching
   its intrinsic 2D/1D/0D dimension (staying strictly 2D per D11 — no 3D authoring widgets):

   | Data dimension | Native mo2d lens primitive | Examples |
   |---|---|---|
   | **0D boolean / port** | **Point (Node / Port / Toggle chip)** | Port anchor; 1-bit switches (`strokeOn`, `fillOn`, `closed`) |
   | **1D scalar / total order** | **Line (1D slider line / vertical order line)** | `opacity` 3-node slider line, `zOrder` vertical order line, `width`, `z` depth |
   | **2D coupled quantity** | **Shape (closed boundary + fill + cursor node)** | `fillColor` 2D color disc/square (gradient-filled shape + cursor, with sub-ports like `fillColor.h`), `gravity` / `dir` 2D polar vector disc (circle shape + centre-to-cursor segment), transform box |
   | **Discrete enum / label** | **Compact anchored label capsule** | `blend`, `cap`, `fillRule`, `tags` (readable labels without sprawling detent lines) |
    | **Time evolution (any dimension)** | **1D `track` manifold** | Keyframing any port expands via L4 `macro.animate` into a stored `Manifold<Time, T>` wired to `Map { target, expr: PureExpr }`; under **D40 / D43 / D46**, whenever `PureExpr`'s static Read-Set references `Sample { manifold_id: M, .. }` on a time manifold `M`, the stage unconditionally projects `M`'s timeline & keyframe-knot lens regardless of outer arithmetic scaling, offsets, or D23 multi-source composition (with exact closed-form affine inversion `s' = (y' - b)/a` strictly within D46's finite canonical affine structural normal form and Read-Only + Jump Wire(s) outside it under D43/D46); deleting all keys collapses it back |

   The owner's two verbatim forms in §0 (`zOrder` vertical order line, `opacity` 3-node horizontal
   slider line) are exact instances of the 1D row. Because 0D points, 1D lines and 2D shapes are
   all mo2d's own primitives, every Bidirectional Lens still flattens into the single 2D render
   pipeline (§5) without inventing an alien widget toolkit.
3. **Explicit visibility & `lens_mask` separation (D17)**: document entities that the user
   explicitly places and keeps visible on stage (e.g., an interactive control bar or slider meant
   to appear in the exported app) render directly even when `lens_mask = None`; transient
   inspection overlays (ports, value lenses, operator wires, `gesture/*` lanes) are requested via
   the explicit pure render argument `lens_mask = Inspect(...)` without mutating the document or
   polluting exports (§4).

### 2.1 Render-side lens isomorphism, direct `Command` dispatch & Semantic Invariance (D29 / D30 / D32 / D40 / D41 / D43 / D46)

Bidirectional Lenses keep **single-pipeline isomorphism strictly on the render side**, translate interaction directly in L4 (D32), and enforce **algebraic-equivalence semantic invariance** over `Map { target, expr: PureExpr }` (D40 / D43 / D46):

- **Render side (single primitive pipeline)**: every Bidirectional Lens — 0D port, switch chip, 1D slider line, order line, 2D color disc, polar vector disc, label capsule, directed wire, gesture lane, sample line, tag — lowers strictly to transient `LineCore + RenderNode + Paint` primitives (paired with lightweight read-only `LensTarget` metadata). These primitives are generated only inside `Render(doc, tick, camera, lens_mask)`, never enter `.mo2d`, never enter the undo stack, and never create a bespoke per-lens Rust/WGSL render path or a second GUI widget framework behind `lens_mask = Inspect(...)`.
- **Source-Manifold Intrinsic Lens Projection (D40 Cut 1 — retiring fragile outer-AST pattern matching)**: the stage never relies on matching fragile outer `PureExpr` syntax templates (such as a bare top-level `sample(track_id, tick)`) to decide whether widgets appear. Instead, lens projection is determined strictly by the **static Read-Set closure and Intrinsic References** extracted from `PureExpr`, making stage controls invariant under arbitrary outer arithmetic scaling, offsets, or D23 multi-source compositions:
  - **`Sample { manifold_id: M, u_expr }`** (where `M` is a time-domain `Manifold<Time, T>`): unconditionally projects `M`'s own **timeline & keyframe-knot lens** on stage. Under D23 multi-source expressions (e.g. `sample(track_a, tick) + oscillate_b` or `lerp(sample(track_a, tick), sample(track_b, tick), w)`), every upstream source manifold sub-track projects side-by-side/overlaid and never vanishes because of outer expression wrapping.
  - **`BoxXform { curr_box: B, .. }`**: drives `(scope_or_node_id, RenderNode, transform)` orthogonally under **D41**, and directly projects the persisted 4-point closed `LineCore` `B` as the **transform-box handle lens**; dragging handles directly emits `node.set(B)` with zero `PureExpr` inversion.
  - **`LbsDeform { curr_bones: S, .. }`**: directly projects `S` as the **skeleton/bone handle lens**; dragging bones directly emits `node.set(S)`.
- **Interaction side (direct L4 `Command` dispatch + Finite Canonical Affine Normal Form, D32 / D43 / D46)**: interacting with a rendered inspection lens never allocates or wires any write-back `Map` binding in the document DAG. Instead, L4 translates user gestures on a `LensTarget` directly into ordinary protocol `Command`s or atomic `tx { intent, cmds }` batches (`node.set`, `shape.set`, `style.set`, `knot.upsert`, `relation.create`/`delete`), preserving 100% hand-vs-AI command equivalence (D8/A6). When dragging a stage primitive driven by `Map { target, expr: PureExpr }` to trigger inverse keyframing (`node.set { atTick }` / `knot.upsert`), L4 first runs L1's lossless algebraic canonicalization & constant-folding pass and freezes non-writable subexpressions (constants, `sin`/`oscillate`, time expressions, and already-folded `select`) at the current `tick`, leaving L2 forward-evaluation pure signatures untouched:
  - **Finite canonical affine structural normal form (D43 Cut 1 + D46)**: inverse write-back accepts **strictly the finite syntactic normal form** over a single writable `Sample { manifold_id: M, u_expr }` (`|a| > ε`): **only `sample(M, u)` or top-level `a * sample(M, u) + b` / `sample(M, u) * a + b`** (plus scalar negation/division canonicalized into `a`), where `a` and `b` syntactically contain **zero** other writable `Sample` nodes. Within this finite normal form, L4 computes exact closed-form $s' = (y' - b)/a$ in one step and emits `knot.upsert(M, u = u_eval, val = s')` — zero Dual Numbers, zero tangent stepping, and zero symbolic-algebra creep.
  - **Deterministic Read-Only Lock + Jump Wire(s) outside the normal form (D43 Cut 2 + D46)**: everything outside this finite canonical structural normal form — unexpanded distributive factoring (e.g. `2 * (sample(M, u) + 3)`), repeated occurrences of `sample(M, u)` (e.g. `sample(M, u) + 0.5 * sample(M, u)`), composition, nonlinear terms ($s^2$, $\sin(s)$), singular points ($|a| \le \varepsilon$), or coupling **$\ge 2$ writable `Sample` tracks** simultaneously (e.g. `sample(a, t) + sample(b, t)`) — **deterministically degrades to Read-Only + Jump Wire(s)** pointing directly to every upstream source track's always-visible timeline/knot lens (unconditionally projected by D40 Cut 1). Neither L1 nor L4 ever expands into a general symbolic algebra system (CAS).
- **L1 lossless algebraic canonicalization (D40 Cut 3)**: before persisting/validating `Map { target, expr }` or lowering for evaluation/AOT, L1 runs a deterministic lossless algebraic simplification pass (`1.0 * x -> x`, `x + 0.0 -> x`, `lerp(a, b, 0.0) -> a`, pure constant folding) so `.mo2d` storage, `Query ECS`, and AOT targets remain minimal without making lenses brittle. Persisted in-document controls rendered under `lens_mask = None` remain ordinary document entities wired with standard `Map { target, expr: PureExpr }` / `Fold` operators.

## 3. Complete entity → 2D primitive mapping

| Entity | 2D visual primitive | Layer |
|---|---|---|
| Curve / outline / bone / skeleton / collider / particle | The curve, segment, or polyline itself (cross-line branching via explicit `Map`/`Solve` coincident wiring) | 1D Manifold (truth) |
| Group transform box, gradient axis/ramp, camera box | Unpainted 4-node box / 2-node axis (`Manifold<Space, Vec3>`) / color ramp (`Manifold<Space, Color>`) read as operator input (`box_xform(rest_box, curr_box) -> Transform`, D41) or by `Paint` (`FillSource::Gradient { kind, axis, ramp }`) at L3 (D36 / D44) | 1D Manifold (truth) |
| Track (keyframes), time-remap track, L3-sampled 1D paint profiles | Unpainted straight manifold with knot stops on 1D `u` (referenced by `Map` `sample(...)` or `Paint` `width_profile`/`color_profile` sampled via normalized `t ∈ [0, 1]` → `[u_min, u_max]`) | 1D Manifold (truth) |
| Render Tree node (`RenderNode`, D12/D15/D24/D30/D33/D34/D41: `content: RenderContent(Scope \| Intervals \| Derived)` + `transform` + `order`/`clip?`/`visible`/`opacity`/`blend` + `PaintSource`) | Boundary = `RenderContent::Intervals` manifold intervals or whole non-addressable `DerivedPaths` stream via `RenderContent::Derived` (while `Scope` is a pure container); `RenderNode` / `Paint` expose 0D ports + lenses: `transform` / box handle, `order` (v1 alias `zOrder`) vertical order line / `opacity` 3-node slider line / `fillColor` 2D color-disc shape (with sub-ports) or `axis`+`ramp` gradient handles / `blend` label capsule / `fillOn`/`strokeOn` 0D toggle points | Bidirectional Lens (view) |
| Render Tree / operator instance (`RenderNode` / `Map { target, expr: PureExpr }` / `Gen` / `Solve` / `Fold`) | Directed wire between 0D ports (source → target); static Read-Set & intrinsic traversal of `PureExpr` unconditionally projects upstream `Sample` time-track sub-tracks, `BoxXform` 4-point handles, and `LbsDeform` skeleton handles with algebraic-equivalence invariance, while **D43 / D46** solve exact closed-form $s' = (y' - b)/a$ strictly inside D46's finite canonical affine normal form and deterministically lock anything outside it as **Read-Only + Jump Wire(s)** | Bidirectional Lens (view) |
| Derived geometry stream (`DerivedPaths` from `Gen` / `Fold(particles)`, D33) | Non-addressable evaluated stream rendered whole via `RenderContent::Derived` — **zero internal knot ports or lenses** on generated sub-paths (the producer entity exposes its operator parameter ports on stage; knot-level direct editing happens only after an explicit L4 `Command` bake/snapshot into ordinary `LineCore` entities) | Ephemeral Geometry Stream (no knot lens) |
| Parameter (static bool / scalar / enum / 2D vec / color) | 0D port + dimension-matched value lens; keyframed → stored 1D track manifold | Lens → 1D Manifold |
| Input / event stream (`EventLog`, D42; v1: `Document.events`) | Separated discrete reversible `EventLog = [(tick: i64, seq: u32, Event)]`: displayed along the horizontal time axis, each record = one reversible event occurrence (position = tick, `(tick, seq)` ordered, payload = event type/target/coords; undoable, deletable, clearable, `query(kind="events")`); wire to target = `Fold`/`respond`; step (`im=3`) phase lane `gesture/<target>` is a pure read-only lens | `EventLog` input stream + Lens (phase lane) |
| Shared `Paint` entity (v1 `Style`) | Sample line / shared `Paint` component preview | Bidirectional Lens (view) |
| Tag | Tag anchor + membership directed wires | Bidirectional Lens (view) |
| Name / ID | Text label on the entity; bulk view = an order line of names | Bidirectional Lens (view) |
| Registry entry (D13 / D19) | Prototype visual + namespace order line — **engine built-ins are exposed as a virtual read-only `mo2d/*` view over Rust's static schema registry (D19, zero runtime materialization, never persisted into `.mo2d`); user/AI extensions persist with the document** ([architecture.md](architecture.md) §2.2.1) | Bidirectional Lens (view) |
| Global `AssetRef` media payload *(D27 / D31 / D42)* | External byte stream outside the entity world (`Bitmap`/`Video` enters `Paint` via `FillSource::Media` with rest-coord default UV; `Font` → `Gen`; `Audio` → `Fold`/`Map`); its frame box is a 1D manifold referenced by `RenderNode` + `Paint` | — |

**Multi-source composition on the stage (D23 / D40 / D43 / D46)**: there is no special implicit "composition node"
lens. When several sources drive one target port, they simply wire into one explicit multi-input
**`Map`** operator (e.g. `sample(track_a, tick) + oscillate_b` or `lerp(a, b, w)`), which projects
through the standard operator lens and remains the **single writer** of the target
([relations.md](relations.md) §1). Under **D40 / D43 / D46**, every upstream `Sample` time manifold in the
expression's Read-Set projects its own timeline/knot sub-track side-by-side/overlaid; direct drags write back cleanly via exact closed-form $s' = (y' - b)/a$ strictly when the expression lies in D46's finite canonical affine normal form over a single writable `Sample` track (with other terms being constants or frozen non-writable terms), whereas anything outside that normal form (e.g. coupling $\ge 2$ writable `Sample` tracks, unexpanded distributive factoring, repeated `Sample`, nonlinear, or singular expressions) retires pinning/CAS heuristics and deterministically locks the composed target port as **Read-Only + Jump Wire(s)** pointing directly to every upstream source sub-track's timeline/knot lens. The validator enforces single-writer with zero exceptions.

**`EventLog` input stream vs. pure-lens gesture phase lanes (D42)**: the discrete event stream resides outside `LineCore` in a dedicated append-only, reversible **`EventLog = [(tick: i64, seq: u32, Event)]`** input stream (v1: `Document.events`, editable via `event.fire` undo,
`event.delete`, and `event.clear`, plus `query(kind="events")` and D35 component-scoped `--no-save` Horizon Compaction — clearing `EventLog` resets interaction history with
no modal reset button), whereas the step-interpolated phase lane `gesture/<target>` is **derived
from it at view time** as a read-only lens and never stored (no dual-write, no reserved-namespace
patch; v1's `Document.events` + materialized `gesture/*` collapse cleanly into separated `EventLog` + pure-lens projection in v2/ECS, [relations.md](relations.md) §1.2).

## 4. Single truth & explicit `lens_mask` (D17 — zero hidden session state)

mo2d keeps **zero hidden engine-internal session state** while cleanly separating **explicit
document controls** from **on-demand inspection lenses** via an explicit pure render argument
**`lens_mask`** (D17):

```text
Frame = Render(doc, tick, camera, lens_mask)
```

- **`lens_mask = None` (default export / player mode)**: renders document geometry plus any
  **explicit document controls** (e.g., an interactive slider or control bar the user deliberately
  built as a visible `RenderNode` + `Paint` entity in the document). Final exports, offline players, and
  frozen hashes (`demo/frozen.json`) stay 100% clean.
- **`lens_mask = Inspect(...)` (human stage / AI inspection)**: projects transient Bidirectional
  Lenses on demand — 0D ports, 1D `zOrder`/`opacity` sliders, 2D color/vector discs, operator
  wires, `gesture/*` phase lanes — **without mutating the document, polluting the undo stack, or
  leaking into exports**. Dragging a visible inspection lens still dispatches a normal component
  write command to the document truth.
- **Determinism stays 100% pure**: just like `tick` and `camera`, `lens_mask` is an explicit input
  argument to `Render` — there is no hidden view state inside the engine affecting pixels behind
  the scenes, and both the human stage and AI `Query ECS` observe the exact same document truth.
- **Host-process tooling stays outside the engine**: OS clipboard, undo/redo history stack,
  decoding/evaluation caches, AI chat context, and whether a viewer host writes to disk
  (`mo2d stage --no-save`) are ordinary host-process mechanics, not a second state layer inside the
  engine model.

## 5. The GPU argument, scoped

The owner's original claim (lines and line relations maximize GPU utilization; the concepts fit)
holds, but only in one layer[^vision-doc]:

- **Holds — the render layer**: 1D manifolds and all visible 0D/1D/2D Bidirectional Lenses flatten
  into one segment/curve/shape buffer and go through one instanced pipeline. The "one data shape ⇒
  few draw calls ⇒ zero state switching" dividend is real here.
- **Does not hold — the storage/evaluation layer**: under "everything is an entity" the document
  splits into component tables (archetype / SoA). A `RenderNode` holds orthogonal
  `content: RenderContent(Scope | Intervals | Derived)` plus compositing fields (`transform`/`order`/`clip`/`visible`/`opacity`/`blend`), `EventLog` holds timestamped discrete interactive events outside `LineCore`, a `Paint`
  component holds stroke/fill appearance (plus rest-coord default `Media` UV), a registry entry is metadata. They do **not** have one shape of data, they do not enter the geometry buffer, and
  they must not be forced into a single `LineCore` struct. `architecture.md` §2.2 states the
  current truth: `LineCore` belongs to `T ∈ {Vec3, Scalar, Color}` 1D-manifold entities only, and every other entity reaches
  the stage through Bidirectional Lenses; `architecture.md` §3 and `vision.md` §3/§4 carry the same
  scope note[^arch-doc].

In short: **the unified data shape is a property of renderable geometry, not a property of all
entities.**

## 6. One truth, one schedule

The engine keeps exactly **one evaluation schedule**: every engine-internal relation is a pure
`per-tick` function inside `f(doc, tick, eventPrefix)` — deterministic, no AI, no
neighbouring-frame reads (the one-vote veto, [vision.md](vision.md) §6). There is no `on-command`
relation class: an earlier two-schedule experiment is superseded ([log.md](log.md) 2026-12-05).

- **AI analysis is an authoring-time toolchain / command producer**, not a relation. The
  reference-video → white-model conversion reads the whole clip (including frames before and
  after — the owner's constraint) at the user's explicit request, and **emits a batch of commands
  into the document**: closed lines, a skeleton polyline, bind relations, pose tracks indexed by
  `videoTick`. After that the document is ordinary content, and per-tick evaluation takes over
  ([reference-derive.md](reference-derive.md) §3).
- **The reference payload's timeline stays dynamic**: slow-motion / reverse / loop / offset edit
  only the time-remap track's keyframe nodes; the pose table (indexed by `videoTick`) is
  re-sampled by the ordinary deterministic relation `docTick → videoTick → pose / reference
  frame`. Re-running the AI toolchain is a user-triggered action, needed only when the whole-clip
  input changes.
- **Gesture lanes are pure projections of the same single truth** (§3 above).

## 7. Open questions

- [x] **Panels (settled 2026-12-05; refined 2026-12-13)**: `vector-tools.md`'s "four panels" are
  industry inventory shorthand, not mo2d UI — the stage stays permanently panel-free. They
  correspond to **four groups of user-controlled projections**: ① shape paint (`zOrder` order line /
  `opacity` slider line / `fillColor` 2D color-disc shape or control bar / `blend` label capsule /
  `fillOn`/`strokeOn` 0D toggles); ② layers & ownership (directed wires + order lines); ③
  align/transform (control boxes + constraint wires); ④ time & history (track lines, event/gesture
  lanes, command-stream undo). Visibility of every projection is controlled directly by the user
  ([vector-tools.md](vector-tools.md) §4, §2 & §4 above).
- [x] **Non-line boundary (settled 2026-12-05; refined 2026-12-14 D27/D30/D31)**: names/tags/`Paint`
  components & entities (`Paint` / v1 `styles`) are ordinary document entities/components with their
  own projections, and there is no engine-internal session state (§4); the sole non-line boundary in
  the document model is the **global read-only `AssetRef { uri, kind }` boundary** (routed by kind
  to `Paint` / `Gen` / `Fold`, no longer attached directly to `RenderNode`;
  [line-model.md](line-model.md) §4).
- [ ] The mechanical sweep of counts/statuses/notation flagged by the 2026-12-03 logic audit
  (single-writer sentence, `events` in the format envelope; the 3d-extension header/body mismatch
  is settled 2026-12-05) — a separate batch.
