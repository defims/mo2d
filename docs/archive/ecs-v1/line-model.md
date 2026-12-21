---
type: Design Document
title: "Everything is Lines: The Unified Model of Lines, Nodes, and Relations"
description: mo2d core concept document — typed 1D manifolds (`LineCore` / `Manifold<Domain, T>`: `Domain ∈ {Space(Open), Space(Loop), Time}`, `T ∈ {Vec3, Scalar, Color}` with zero `Vec2` exceptions, independent coordinate `u: i64` ↦ typed payload `T`, domain-orthogonal `CurveKernel`/`ChannelKernel` under D44, retiring `NodePos::Tick`, `Node.value`, per-knot handles, render-only segment `visible`, and legacy three-level fallback under D16/D22/D26/D42/D44); separated discrete reversible `EventLog` input stream (D42); bones/skeletons/timelines/gradients/layers/meshes/simulation as projections of lines; 3 strictly orthogonal ECS components (`LineCore`, orthogonal sum-type `RenderNode` with `transform: Transform`, `RenderContent` & `PaintSource`, orthogonal `Paint` holding L3-sampled `width_profile`/`color_profile` via normalized `t ∈ [0,1]` → `[u_min, u_max]` / `FillSource::Gradient { kind, axis, ramp }` & topology-invariant rest-coord `FillSource::Media` UV, D15/D27/D30/D34/D36/D41/D42/D44) + 4 pure computational operators (`Map { target, expr: PureExpr }` with 3 intrinsics `sample`/`box_xform`/`lbs_deform` & L4 authoring macros / `Gen { kind: GenKernel }` collapsed to 3 irreducible 2D XY topology kernels `Bool2D`/`Offset2D`/`TextOutline` with static `GenCapMask` AOT tree-shaking while parametric shapes move to L4 `macro.draw_shape` under D39 / pure `Solve` sole writer via `Solve.targets` under D45 / `Fold`, with per-entity `CausalStore`/`SigmaSlot` & dual-clock `FoldKernel` consuming `EventLog` under D31/D35/D36/D39/D42/D45); global read-only `AssetRef { uri, kind }` boundary (D27/D31/D39); plus a Moho concept mapping and absorption table.
tags: [line-model, node, segment, attribute, core-concepts, event-log, d16, d22, d25, d26, d27, d30, d31, d33, d34, d35, d36, d39, d41, d42, d44, d45]
status: deprecated
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-16T07:32:19Z" }
sources:
  - id: m-bone
    resource: /moho-mapping.md
    title: "本 bundle:Moho 格式事实汇总(字段名/默认值/通道码——事实不受版权保护)"
  - id: mohoproj-format
    resource: /moho-mapping.md
    title: "本 bundle:Moho 格式事实汇总(字段名/默认值/通道码——事实不受版权保护)"
  - id: relations-doc
    resource: /relations.md
    title: "本 bundle:关系即函数"
---

**English** *(archived primary — Chinese twin retired to reduce archive maintenance overhead)*

# Everything is Lines

> **Canonical position** — mo2d is a 2D engine built for both humans and AI as first-class
> users — a flecs-style bootstrapped ECS as the single truth layer, projected as 2D lines for
> humans (everything is an entity, every entity is visualizable, hence everything is lines).
> Full statement: [vision.md](vision.md) §0.

> **This document's scope**: the 2D line as the human-facing projection of an entity — what a typed
> 1D manifold is (`LineCore` / `Manifold<Domain, T>` under D14/D16/D22), the ten domain mappings
> and the non-line boundary. The truth layer behind it is the ECS in
> [architecture.md](architecture.md); structural bindings and computational operators are in
> [relations.md](relations.md).

## 0. Normative Statements (owner-given, verbatim)

> **骨骼是 2 个节点的线段,骨架是一条折线。**
> *A bone is a segment of 2 nodes; a skeleton is a polyline.*
>
> **时间轴是多条有多个节点的直线,每个节点是一个关键帧。**
> *A timeline is multiple straight lines with multiple nodes, and each node is a keyframe.*
>
> **渐变是控制棒决定的,控制棒就是线段。**
> *Gradients are determined by control bars, and a control bar is a segment.*
>
> **层和群组本质相同,都是线的集合;嵌套层、父子层本质是线与线的关系映射;层的缩放旋转用方框表示。**
> *Layers and groups are essentially the same — both are sets of lines; nested layers and parent-child layers are essentially relation mappings between lines; a layer's scaling and rotation are represented with a box.*
>
> **模拟过程本质是线和线的关系。**
> *A simulation process is, in essence, a relation between lines.*
>
> **集合本质是线和线的关系,只不过是预定义关系;关系就是函数;关系的参数就是集合的参数。**
> *A set is, in essence, a relation between lines — merely a predefined one; a relation is a function; a relation's parameters are the set's parameters.*
>
> **线有属性(比如笔触),节点也有相应的属性。**
> *Lines have attributes (such as brush), and nodes also have corresponding attributes.*
>
> **一条线,每个节点有属性,每条线段也有属性值。**
> *One line: every node has attributes, and every segment also has attribute values.*
>
> **线和线关系可以最大化地利用 GPU,概念契合,提高性能。**
> *Lines and line relations can maximize GPU utilization; the concepts fit, improving performance.*
>
> **交互事件是时间线:一次手势的相位边沿(悬停、按下、抬起、移出)是这条手势时间线上的关键帧,与动画共用同一 tick 轴;手势的时长即这条时间线上按下段的长度。**
> *Interactive events are timelines: the phase edges of a gesture (hover, press, release, leave) are the keyframes of its gesture timeline, sharing the animation's tick axis; the gesture's duration is the length of the pressed segment on that timeline.*
>
> **代码是关系里的,关系即函数。**
> *Code lives inside relations — a relation is a function. (2026-11-17 boundary revision: expressions, custom-relation function bodies, solvers and fill rules are relations — their bodies or parameters, NOT the non-line boundary; event scripts materialize as gesture timelines, mapping 10.)*
>
> **位图像素、音频样本、视频帧和填充类似。**
> *Bitmap pixels, audio samples and video frames are like fill. (2026-11-17 boundary revision: sampling payloads are relation-bound — lines anchor/deform/drive them and the relation renders them, exactly like fill; not a non-line boundary category.)*

## 1. The Typed 1D Manifold Primitive & Orthogonal ECS Components (D14 / D16 / D22 / D26 / D30 / D41 / D42 / D44)

> **D28/D30/D42**: a `LineCore` has zero implicit paint in the kernel (L1–L3) — only `RenderNode` references (paired with `Paint`) paint it; discrete interactive events live outside `LineCore` in the separated reversible **`EventLog = [(tick: i64, seq: u32, Event)]`** input stream consumed directly by `Fold` (D42).

**Typed 1D Manifold (`LineCore` / `Manifold<Domain, T>`) = a piecewise function `f: u ↦ Payload` parameterized by a domain (`Domain ∈ {Space(Open), Space(Loop), Time}`), a strictly monotone unique independent coordinate `u: i64`, a typed dependent payload narrowed strictly to `T ∈ {Vec3, Scalar, Color}` with zero `Vec2` exceptions (D42 / D44), and domain-orthogonal segment interpolation kernels (`CurveKernel` for spatial geometry `Manifold<Space, Vec3>` vs. `ChannelKernel` for `Manifold<Time, T>` and 1D value manifolds `Manifold<Space, Scalar | Color>`, D22 / D26 / D42 / D44).**

- **Independent `u` vs. dependent `payload: T` (D22 / D25 / D42 / D44)**: `u: i64` is always the sole independent
  coordinate (`u = tick` in the `Time` domain; strictly monotone unique `i64` in the `Space` domain) and is
  **always concrete/materialized in memory** (`Node.u: i64`, never `Option<i64>` for JSON wire omission,
  D25), while `payload: T ∈ {Vec3, Scalar, Color}` (zero `Vec2` exceptions under D44 — even explicit B5 bitmap warp grids use `Manifold<Space, Vec3>` with `z = 0`) is always the dependent value — retiring `NodePos::Tick`,
  `Node.value: Option<Value>`, and `Event` in `LineCore`. Control points of vector curves and skeleton joints
  (`Manifold<Space, Vec3>`), keyframes of timelines (`Manifold<Time, T>`), 1D paint profiles
  (`Manifold<Space, Scalar|Color>`), and gradient color stops (`Manifold<Space, Color>`) all share one
  zero-exception schema; discrete interactive events (which naturally allow multiple same-tick occurrences ordered by `(tick, seq)` and require zero interpolation kernels) reside in the separated **`EventLog`** input stream (D42).
- **Domain-orthogonal segment interpolation kernels (`CurveKernel` vs. `ChannelKernel`, D26 / D44)**: each interval between adjacent knots owns a kernel split strictly along its physical domain rather than forcing spatial geometry and scalar/color channels into one polymorphic sum type: spatial geometry `Manifold<Space, Vec3>` uses **`CurveKernel`** (`Linear | CubicBezierSpace(out_ctrl, in_ctrl)` — forbidding discontinuous `Step` jumps on spatial curves), while `Manifold<Time, T>` and 1D value manifolds `Manifold<Space, Scalar | Color>` use **`ChannelKernel`** (`Step | Linear | EaseBezier(handles)`), retiring both knot-stored `handleIn`/`handleOut` + `segType` on `Space` curves and `segs.interp { im = 0 | 3 | 9, b }` on `Time` tracks. Knots carry `(u: i64, payload: T)` only (smooth tangent editing updates adjacent segment handles atomically via commands), and per-segment render visibility (`visible`) moves onto `RenderNode`'s oriented manifold intervals.
- **Intrinsic domain topology (`Space(Open)` vs. `Space(Loop)` vs. `Time`, D26)**: `closed` retires
  as a cross-domain boolean. `Time` manifolds are strictly open intervals (`n - 1` kernels, zero
  `closed`/`visible` fields); `Space(Loop)` manifolds are periodic S¹ (`n` kernels including
  wrap-around `n - 1 → 0`), preserving D5 3-node triangle faces, curved closed Bézier loops without
  duplicate knots, 4-node boxes, and closed 4-bar `Solve` linkages. A closed spatial manifold can
  enclose a **fill region** bound by a `RenderNode` + `Paint` entity (fill rule and multi-curve
  compound contour closure live on `RenderNode`, [relations.md](relations.md) §1.0.1);
  **Generalization note**: a 3-node `Space(Loop)` line = a triangular face — the natural entry into
  3D surface representation ([3d-extension.md](3d-extension.md) §2).

**Orthogonal ECS components retire the legacy three-level attribute fallback (D16 / D30 / D36 / D41 / D42 / D44)**: under D12,
D14 and D30, paint no longer lives on geometry lines, and the historical "line-level default → node-level
interpolated override → segment-level direct state" fallback cascade is **retired** in the target
ECS architecture. Data with distinct lifecycles and interpolation semantics live in **3 strictly
orthogonal components** (with 1D paint profiles sampled via normalized curve-span progress `t ∈ [0, 1]` mapped linearly onto `[u_min, u_max]` and structured gradients `FillSource::Gradient { kind, axis, ramp }` held as read-only `LineCore` references on `Paint` for L3 sampling under D36/D44, `transform: Transform` on `RenderNode` for $O(1)$ affine frame composition under D41, and discrete events separated into `EventLog` under D42):

| Component | Pure responsibility | Contents |
|---|---|---|
| **`LineCore` (`Manifold<Domain, T>`)** *(D14/D16/D22/D25/D26/D42/D44)* | Typed 1D piecewise function `u: i64 ↦ T` (`T ∈ {Vec3, Scalar, Color}`, zero `Vec2`) — concrete strictly monotone `u: i64` in memory, zero `Event` stream mixing, zero paint defaults, zero fallback cascade, zero `NodePos::Tick` / `Node.value` split, zero per-knot handles or render-only `visible`, zero `closed` on `Time` | `domain ∈ {Space(Open\|Loop), Time}`, `knots(u, payload: T)`, `kernels: CurveKernel \| ChannelKernel` |
| **`RenderNode`** *(Orthogonal Sum-Type Render Tree Node, D12/D15/D24/D26/D30/D33/D34/D41)* | Orthogonal recursive Render Tree node (outside DAG): `{ content: RenderContent, transform: Transform, order, clip?, visible, opacity, blend }` with multiplicative affine/rigid `Vec3` frame `transform` ($M_{\text{world}} = M_{\text{parent}} \cdot M_{\text{local}}$, D41), mutually exclusive `RenderContent` ∈ `{ Scope { children }, Intervals { intervals, fill_rule, paint }, Derived { producer, fill_rule, paint } }`, and explicit `PaintSource` ∈ `{ SelfPaint, Shared(EntityId), ClipOnly }` | `Scope { children }` (pure container, zero geometry), `Intervals { intervals[(curve, from: u, to: u, dir: ±1)], fill_rule, paint }` (oriented curve drawables), `Derived { producer: EntityId, fill_rule, paint }` (whole non-addressable `DerivedPaths` consumer, D33), `transform` (default `Transform::IDENTITY`), `order` (v1 alias `zOrder`), `clip`, `visible`, `opacity`, `blend` |
| **`Paint`** *(Orthogonal Appearance Component, D27/D30/D34/D36/D42/D44)* | Pure-visual fill & stroke specification (ordinary ECS component attached on `self` via `PaintSource::SelfPaint` or on a shared entity via `PaintSource::Shared(EntityId)` — retiring `EntityRef<Paint>` sum type and standalone copy-on-apply `Style` templates; holds read-only `LineCore` references for `width_profile`/`color_profile` sampled via normalized `t ∈ [0, 1]` → `[u_min, u_max]` (`u = lerp(u_min, u_max, t)`) and **`FillSource::Gradient { kind, axis, ramp }`** sampled continuously at L3 rasterization/tessellation with zero L2 DAG execution and pure dirty edges from profiles + both `axis` and `ramp` → `RenderNode` in `inval.rs`, D36/D44; default `FillSource::Media(AssetRef)` UVs project via **rest-coordinate affine/box projection** relative to rest bounds without per-knot index arrays `Node.uv`, preventing texture swimming on knot edits, D42) | `stroke?: StrokeSpec(width, color, width_profile: Option<EntityId>, color_profile: Option<EntityId>)`, `fill?: FillSource::Solid \| Gradient { kind, axis, ramp } \| Media(AssetRef)` |

- *Zero-exception payload rule (D22 / D42 / D44)*: because every manifold's knot stores its own typed `payload: T ∈ {Vec3, Scalar, Color}` (zero `Vec2` exceptions),
  there is no special-case exception between "painted boundary manifolds" and "unpainted input
  manifolds" — curve positions, track keyframe values, gradient stops, and paint profile widths are
  all uniformly `payload: T` on their respective `Manifold<Domain, T>`.
- *Engine status (as-built v1)*: the current v1 `model.rs` lands D25 concrete `Node.u: i64` (with
  uniform-grid `"u"` omission isolated strictly inside `format.rs`), D26 `ManifoldDomain` /
  `SegmentKernel` query projection (`query.rs`), D27 `AssetRef` / `paint_ref` / `style.set` live shared paint resolution, D30 unified `RenderNode` + orthogonal `Paint` ECS projection (`Document::{render_nodes, paint_component}`, `query(kind="renderNodes")`, 3-component virtual schema `LineCore`/`RenderNode`/`Paint`, retiring `PaintBinding`), and D33 non-addressable `DerivedPaths` closure (`DerivedPath`/`DerivedPaths`, `RenderNode.derived`, `EvalFrame.derived_streams`, `validate.rs` D33 addressing closure, `query(kind="derivedStreams")`), while **D34** (`RenderContent` sum-type + explicit `PaintSource` decomposition & strict `SelfPaint` validation), **D35** (per-entity `CausalStore` + `FoldKernel`), **D36** (L3-sampled `Paint` profiles/gradients + collapsed `Map { target, expr: PureExpr }`), **D41** (`RenderNode.transform` + `BoxXform -> Transform`), **D42** (`LineCore` `Vec3|Scalar|Color`, separated `EventLog`, deterministic `LbsDeform` falloff, rest-coord `Media` UV), **D44** (`FillSource::Gradient { kind, axis, ramp }`, `CurveKernel`/`ChannelKernel`, normalized `t ∈ [0,1]` profile lookup, zero `Vec2`), and **D45** (pure `Solve` via `Solve.targets`) are design-decided (`model.rs`/`query.rs`/`validate.rs` currently still project flat D30/D33 `RenderNode` and v1 `RelationKind` variants) and v1 still retains `line.closed`,
  `fill_on`/`stroke_on`/`brush`, per-node `width`/`color`/`pressure`/`handle_in`/`handle_out`,
  `segs(seg_type, visible, interp)`, and `NodePos::Geom|Tick` + `Node.value: Option<Value>` during
  the v1 → v2/ECS transition; retiring those fields is part of the D12/D16/D22/D26/D30/D34/D36/D41/D42/D44 ECS refactor
  (with `format.rs` preserving v1 `.mo2d` wire compatibility).
- **`Paint` entities via ordinary ECS composition (D27/D30/D34/D36)** replace copy-on-apply **style
  templates** (`style.apply`, B2) and special `EntityRef<Paint>` wrappers in v2/ECS: a drawable
  `RenderContent::Intervals` or `Derived` declares `PaintSource::SelfPaint` (requiring `(self, Paint)`),
  `PaintSource::Shared(EntityId)` (referencing a standalone entity carrying `Paint`, `paintRef` + `style.set` in v1), or `PaintSource::ClipOnly` (explicit geometric mask) without duplicating paint packs.

**GPU fit (render layer only)**: 1D manifolds and all visible Bidirectional Lenses flatten into one
segment/curve/shape buffer and go through one instanced pipeline ([line-projection.md](line-projection.md)
§5, [architecture.md](architecture.md) §3). Storage and evaluation stay split into orthogonal ECS
component tables (SoA): `LineCore` holds typed 1D manifolds (`Manifold<Domain, T>`), while tree
scopes/bindings and appearance live on `RenderNode` / `Paint` / DAG operators — none of them is
flattened in the truth layer.

## 2. Render Tree & Computational Operators (D15 / D24 / D30 / D31 / D34 / D35 / D36 / D39 / D41 / D42 / D44 / D45)

Under D15/D24/D30/D31/D34/D35/D36/D39/D41/D42/D44/D45 ([relations.md](relations.md) §1), the 16+ legacy domain relations separate along
their first-principles axis into **Render Tree & Appearance components** (strictly outside the DAG
numeric scheduler: orthogonal sum-type **`RenderNode`** carrying multiplicative affine `transform: Transform` under D41 and separating `RenderContent::Scope` containers from `Intervals` / `Derived` leaves with `clip` and
local `order` + explicit `PaintSource`, plus orthogonal **`Paint`** holding normalized `t ∈ [0, 1]` L3-sampled `width_profile`/`color_profile`, **`FillSource::Gradient { kind, axis, ramp }`**, and rest-coord `FillSource::Media` UV) and **4 pure computational operators** (entering the DAG
evaluation scheduler: **`Map { target: Addr, expr: PureExpr }`** — single topology-preserving pure mapping with 3 irreducible intrinsics `sample` / `box_xform(rest_box, curr_box) -> Transform` / `lbs_deform(rest_bones, curr_bones, falloff, pos)` and read-only `self.rest_pos`/`self.u` for whole-column `LineCore` SIMD/WGSL updates, absorbing legacy domain nouns `track`/`oscillate`/`propagate`/`share`/`bind`/`transformBox` as L4 authoring macros, **`Gen { kind: GenKernel }`** collapsed to 3 irreducible local 2D XY topology kernels `Bool2D` / `Offset2D` (with normalized `t ∈ [0, 1]` `width_profile`) / `TextOutline` over `GeomSource::{Intervals, Derived}` with compile-time `GenCapMask` AOT dead-kernel tree-shaking — while parametric basic shapes move to D38 L4 `macro.draw_shape` and one-shot `visual-hull`/`loft` move to L4 authoring commands under D39, **`Solve`** as sole, exclusive writer of constrained `LineCore.pos` via `Solve.targets` under D45, and **`Fold`** for per-entity partitioned `CausalStore`/`SigmaSlot` & dual-clock `FoldKernel::{Discrete, Integrate}` causal stepping directly consuming separated **`EventLog`**).

## 3. The Ten Mappings

Each traditional concept = a projection of lines (or relations). The first four items, items 6/7, and item 10 are owner normative statements; those marked [derived] are extensions of this document, pending owner confirmation.

| # | Traditional concept | mo2d formulation | Basis |
|---|---|---|---|
| 1 | Vector graphics | **Shape (D12)**: a geometry line supplies the boundary (ordered nodes + segments); a separate **shape entity** holds the paint (fill/stroke, node-level width/color) and `zOrder`; one curve may be referenced by N shapes | Normative statement (D12) |
| 2 | Bone | **A segment of 2 nodes**; joints are nodes (pure Cartesian `Vec3` — zero polar angle/length fields or parent-child pointers on the line; rigid bone length and joint limits live in the undirected **`constraint`** relation / **`Solve`**, [relations.md](relations.md) §1) | Normative statement; **landed**: `bind` + `constraint` |
| 3 | Skeleton | **A polyline**; bone chains connect end to end; branching (e.g. two arms) = multiple polylines **sharing nodes**; forward/backward FK, IK and closed linkages emerge from `constraint` / `Solve` 3-tier compliance (`Pin < Driven < Free`) without a hierarchy tree (under **D45**, drivers write `Solve.targets`) | Normative statement; **landed**: `share` + `constraint` |
| 4 | Timeline | **Multiple straight lines containing multiple nodes**; each straight line = a track, **node = keyframe** (position = tick, value = node-level attribute); **interpolation/easing = segment-level attribute** (`ChannelKernel`, D44); the track predefined relation = wiring the track line to the attribute being animated for reference/sampling; the (t,v) easing curve = a derived view of the track | Normative statement + resolved ([decisions.md](decisions.md) D1) |
| 5 | Bitmap mesh | **Default media UV = rest-coordinate affine/box projection (D42); explicit bitmap warp mesh = two interwoven sets of warp and weft lines** (`Manifold<Space, Vec3>` (`z = 0`) grids under D44 — zero `Vec2` exceptions); contour knot edits never swim default `FillSource::Media(AssetRef)` textures, while explicit B5 warp meshes deform with skeletal `lbs_deform` | Derived + **D42/D44** rest-coord default UV & `Vec3(z=0)` warp grids; **landed (B5)**: line `texture` ref + explicit mesh demo |
| 6 | Gradient | **Control bar = segment** (2 nodes, `axis: EntityId`); color stops = nodes on `ramp: EntityId` (`Manifold<Space, Color>`, position parameter = stop position, color parameter = stop color); [derived] nodes are animatable ⇒ gradients are naturally animatable; under **D36 / D44**, surface fill gradients live on `Paint` as **`FillSource::Gradient { kind, axis, ramp }`** sampled continuously at L3 (zero L2 DAG execution), while numeric gradient LUTs unify into `PureExpr` `sample(manifold_id, u_expr)` | Normative statement + derived; **landed (B3)**: v1 `gradient` relation + color tracks; **D36/D44** L3 `FillSource::Gradient { kind, axis, ramp }` & `PureExpr` `sample` design decided |
| 7 | Layer/group | **A `RenderContent::Scope` subtree with orthogonal `RenderNode.transform` (D41)**; nesting/parent-child = tree hierarchy composing affine `Transform` multiplicatively $M_{\text{world}} = M_{\text{parent}} \cdot M_{\text{local}}$ in $O(1)$ without mutating child knots; depth/occlusion = `order` pre-order + `DepthFunc::LessEqual` (D37) | Normative statement; **landed (B4)**: v1 `group` relation; **D34/D37/D41** `Scope` + `RenderNode.transform` design decided |
| 8 | Layer transform | **Box = a 4-node closed line** driving `(scope_or_node_id, RenderNode, transform)` via one `Map(box_xform(rest_box, curr_box))` (D41); dragging the box's nodes updates `transform` orthogonally with zero upstream `Gen` re-runs | Normative statement + derived; **landed (B4)**: v1 `group` + transform box; **D41** `box_xform -> Transform` design decided |
| 9 | Simulation | **Dynamic relations between lines** (springs/forces/collisions/particles); `FoldKernel::Integrate` steps numeric `ParticleDynamicsSoA` inside `SigmaSlot::ParticlePool` (zero path geometry during history folding), and `Slice` lazily materializes surviving particles at target `t` into a non-addressable **`DerivedPaths`** Geometry Stream consumed whole by `RenderContent::Derived` (**D33 / D35**, zero runtime `LineCore` entity spawning; legacy v1 synthetic `<emitter>#p<k>` IDs are non-addressable) | Normative statement; **landed (B6 / D33)**: `sim` (Verlet chain, 240 Hz substeps, replay-from-seed) + seeded `particles` (`EvalFrame.derived_streams`); **D35** lazy `Slice` materialization design decided |
| 10 | Interactive event (a click etc.) | **Separated reversible `EventLog` input stream + pure-projection gesture lane (D42)**: discrete interactive events reside outside `LineCore` in **`EventLog = [(tick: i64, seq: u32, Event)]`** (`event.fire` undoable, editable/clearable via `event.delete`/`event.clear`, `query(kind="events")`) consumed directly by `Fold`; a gesture's phase edges (hover/press/release/leave) project at view time as keyframes on a read-only **step track line (`gesture/<target>`, im=3; broadcast → `gesture/pointer`)**, never dual-written; the gesture's duration = the pressed segment's length; skipped by the offline renderer | Normative statement (2026-11-17); unified as reversible `EventLog` + pure projection ([relations.md](relations.md) §1.2, D42); *reversible events landed; `EventLog` separation pending v2/ECS* |

### 3.1 Things That Don't Look Like Lines but Reduce Naturally

| Concept | Reduction |
|---|---|
| Camera | A box line (4-node closed line); dolly in/out, pan, truck = animation of the box nodes |
| Stage boundary | A box line |
| Playhead | A short vertical line on the time baseline |
| Motion path | A line on the stage (objects travel along it) |
| Volume envelope | A line |
| Brush scattering | Stamping along a line at intervals of a spacing parameter |
| Lipsync/Switch | Nodes carrying discrete values on a track's straight line |

## 4. The Non-Line Boundary

The document world is entities + components + relations, and **every entity has a 2D projection**
([line-projection.md](line-projection.md) §2–§3) whose visibility is controlled directly by the
user — there is **no engine-internal session state** ([line-projection.md](line-projection.md) §4).
Names/IDs, tags, and **`Paint` entities** (`Paint` / v1 `styles` + `paintRef`) are **not**
a boundary category: they are ordinary ECS components/entities with their own projections —
a name is a text label on the entity's line, a tag is an anchor plus membership wires, and a shared
`Paint` is a standalone entity carrying the orthogonal `Paint` component referenced by `PaintSource::Shared(EntityId)` (D27/D30/D34).
Code, solvers and fill rules live inside `Map`/`Gen`/`Solve`/`Fold` operator bodies (statement 11); discrete interactive events sit cleanly in the separated reversible **`EventLog = [(tick: i64, seq: u32, Event)]`** input stream consumed directly by `Fold` (`query(kind="events")`, projected on demand as read-only `gesture/*` Bidirectional Lenses, D42); sampling
visual media (`Bitmap`/`Video`) enters `Paint` cleanly via `FillSource::Media(AssetRef)` (D27 Cut 1),
never directly on `RenderNode` as raw non-visual payloads. Only **one** resource category genuinely lies
outside the document entity world:

| # | Category | Contents | Why it stays outside & how it routes (D27 Cut 1 / D31 / D39) |
|---|---|---|---|
| 1 | **Global read-only `AssetRef { uri, kind }` boundary** | External / `--BLOBS--` payloads classified by `AssetKind ∈ {Bitmap, Video, Audio, Font}` | The bytes are not entities; the read-only boundary keeps binary files outside ECS (`query_doc(kind="assets")`, `mo2d/boundary/AssetRef`) and routes strictly by mathematical kind: `Bitmap`/`Video` → `Paint` (`FillSource::Media(AssetRef)`), `Font` → `GenKernel::TextOutline` (sole `Font` consumer, D31/D39), `Audio` → `Fold` (`Effect-as-Data` `audio.play`) / `Map` ([file-format.md](file-format.md) §2) |

Host-process tooling (OS clipboard, undo/redo history stack, decode/eval caches, AI chat context,
or whether a viewer host writes to disk via `--no-save`) lives outside the engine process and is
not a second state layer inside the document model. Document-level parameters (frame rate, color
space) are component fields of the root entity/root relation ([relations.md](relations.md)).

## 5. Data Model Skeleton (stack-agnostic pseudo-types)

**Current engine v1** — the flat `lines + relations` document of the historical MVP, not the target
truth model:

```ts
Line {
  id: LineId
  nodes: [Node]                 // ordered; a closed line's ends join
  segAttrs: [SegmentAttrs]      // segment-level attributes — parallel one-to-one with the "segments between nodes" (n-1 of them; n for a closed line)
  attrs: LineAttrs              // line-level attributes (pure geometry under D12: closed…; paint lives on shapes)
  tags: [SemanticTag]           // semantic tags (e.g. "bone"/"skeleton"/"track"/"mesh-warp")
}

Node {
  id: NodeId
  position: Vec3 | Tick         // geometric-line node = Vec3 (2D always z=0, per the 3D extension decision); track-line node = Tick (1D time)
  attrs: NodeAttrs              // node-level attributes — same-named ones override the line level, are interpolated between segments, and fall back to line level when absent
  handleIn/handleOut: Offset?   // handles are stored on the node and act on the adjacent segments (out/in)
}

SegmentAttrs {                  // the segment's direct state values, not interpolated between segments
  type: straight | curve        // segment type (straight/curved; the curvature is determined by the handles of the two end nodes)
  visible: bool                 // segment visibility (source: Moho segments_on)
  fillRole?: fillFlag           // how the segment participates in the fill boundary (source: Moho Shape edges flag)
  interp?: InterpSpec           // segments of track lines: interpolation/easing mode (source: Moho InterpSetting outgoing-segment semantics)
}

Relation {                       // relation = function
  id: RelationId
  kind: "predefined" | "custom"
  type: RelationType             // layer/group/bind/constraint/propagate/derive/track/simulate/…
  inputs: [LineRef | NodeRef | RelationRef]
  params: Params                 // the relation's parameters = the set's parameters; animatable parameters (legacy alias: channels)
  body?: LogicPayload            // function body of a custom relation (logical payload)
}

Document {                       // document = all lines + all relations
  lines: [Line]
  relations: [Relation]          // includes the root relation (document-level parameters hang on it)
}
```

**Target ECS skeleton (v2, design)**: one entity world — `Entity { id, components: [Component] }`,
`Component { type, fields }`, `Relation { read/write addresses }` — where `Line`, `Node` and the
flat `Relation` above are only the v1 projection of that world, never a second truth. All reads and
writes use the uniform address tuple of [architecture.md](architecture.md) §2.3; the conversion is
the deterministic v1 → v2/ECS migration of [file-format.md](file-format.md) §2.

## 6. Moho Concept Mapping and Absorption Table

Moho is the most conceptually complete reference frame in the bone-animation domain. **The complete per-concept mapping (31 top-level keys / 10 layer types / Bone's 61 keys /
mesh's three layers / styles' 34 keys / 135 channel-code entries, including the complete mo2d-side vocabulary of attributes and relation parameters) is in
[moho-mapping.md](moho-mapping.md)** — this section keeps only the skeleton-level comparison.
Facts in the table below are taken from first-hand archives of the maohou knowledge base (Moho Pro 14.4 / mohoscripting.com)[^mohoproj-format][^m-bone], with the mappings recorded as absorption/simplification decisions:

| Moho concept | Moho facts | mo2d mapping | Decision |
|---|---|---|---|
| Curve | 5 channels per point (smoothness/offset_in/out/weight_in/out) + trim start/end percentages (animatable) + variable-width profile profile_curve_id[^mohoproj-format] | Line + node handles/width parameters; trim = start/end parameters on a track | Absorb (nearly isomorphic) |
| Point | position/width/color/color_strength channels (all animatable) + parent bone index[^mohoproj-format] | Node + node-level attributes + the input end of a bind relation | Absorb (two-level attributes isomorphic) |
| Bone | fLength/fAngle/fPos (static) + AnimChannel: angle/pos/scale; angle constraints fConstraints/fMin/fMax; dynamics fBoneDynamics + spring/damping/force families; smart bone Action weights[^m-bone] | A 2-node Cartesian segment (`Vec3`, zero polar fields or parent-child tree); motion = Cartesian position tracks; rigid length + angle limits + emergent FK/IK → undirected `constraint` relation; dynamics → dynamic relations; smart bones → propagate relations | Absorb (semantics), simplify (length & angle derived from two Cartesian points; `constraint` eliminates chord shrinkage without polar hierarchy) |
| mesh (vector mesh) | Three layers: points/curves/shapes; a Shape's edges reference curve segments, has_fill/has_outline decide the same curve's line/face role[^mohoproj-format] | A set of lines; closed lines enclose fills; stroke/fill are rendering interpretations of a line | Absorb + simplify (drop the three-layer containers; lines + relations directly) |
| 10 layer types (Vector/Image/Audio/Group/Switch/Bone/Particle/Note/Text/Patch) | Each carries its own key family[^mohoproj-format] | Type templates of predefined relations (a layer's parameter table) | Reference (which ones enter the standard relation library and which degrade into semantic tags — decided during engineering) |
| fileref{path,relativeTo} | External asset reference mechanism[^mohoproj-format] | A reference-type relation (the endpoint is an out-of-document entity) | Absorb |
| Smart bones (Action) | Dial bone angle drives multi-channel lookup tables[^m-bone] | A propagate relation (one control line drives multiple target lines) | Absorb and generalize |

**Engineering red line**: this table is a concept comparison only; mo2d is a clean-room independent implementation and promises no .moho compatibility
(the importer is listed only as a long-term option, see [roadmap.md](roadmap.md)).

## 7. Open Questions

- [ ] Segment-level attributes are now normative; the value semantics of track-segment "interpolation/easing = segment attribute" (the 12 im modes, h/in,
      the relation between Bezier handles and segment geometry) awaits owner confirmation along [moho-mapping.md](moho-mapping.md) §5.2;
- [ ] [derived] bitmap-mesh crossing points = nodes shared by warp and weft lines — whether to adopt;
- [ ] [derived] transform = dragging the box line; interaction details decided during engineering;
- [ ] The initial vocabulary of semantic tags (bone/skeleton/track/mesh-warp/gesture/…) to be decided during engineering.
