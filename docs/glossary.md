---
type: Reference
title: "Glossary (English–Chinese)"
description: One-sentence definitions of every mo2d term — entity/component/operator first; pure-geometry 1D manifold `LineCore` + orthogonal ECS components (D16); 2 structural binding components (`Group`/pure-visual `RenderBind { intervals, paint: Paint | EntityRef<Paint>, order }`) + 3 computational operators (`Map`/`Solve`/`Fold`, D15/D27); Bidirectional Lenses gated by explicit `lens_mask` (D14/D17, zero hidden session state); global read-only `AssetRef` boundary replacing raw non-visual asset refs; GPU scope and commands.
tags: [glossary, terminology, d27]
status: draft
generated: { by: zcode-agent/gemini-3.1-pro, at: "2026-12-14T12:02:16Z" }
sources:
  - id: line-model-doc
    resource: /line-model.md
    title: "本 bundle:万物皆线"
  - id: relations-doc
    resource: /relations.md
    title: "本 bundle:关系即函数"
---

**English** | [简体中文](glossary.zh-CN.md)

# Glossary (English–Chinese)

## Structural primitives

| Term | 中文 | Definition |
|---|---|---|
| Entity | 实体 | The single truth primitive: every document thing (geometry/control lines, shapes, events, styles, operator instances, registry entries) is an entity with an EntityId; component definitions and validator rules are entities too ([vision.md](vision.md) §0) |
| Component | 组件 | A typed data table attached to an entity (`LineCore`/`Group`/`RenderBind`/events/…); its fields are the addressable, drivable values that operators read and write |
| Line | 线 | A 1D manifold entity (`LineCore` / `Manifold<Domain, T>`), and the unified human-facing 2D visualization/projection layer over every entity's components — the view/edit face of the one truth, never a storage primitive ([vision.md](vision.md) §0, [line-projection.md](line-projection.md) §1) |
| Node | 节点 | A knot on a typed 1D manifold (`Manifold<Domain, T>`, D22/D25/D26): concrete materialized independent integer coordinate `u: i64` (`u = tick` in `Time`) + dependent `payload: T` (zero per-knot handles); the unified abstraction of control points/joints/keyframes/color stops/events |
| Anchor *(retired in D18)* | 锚点实体（D18 废除） | Legacy v1 Promote-on-Address entity (`anchor: "<name>"`); retired in v2/ECS (D18) in favor of direct `(LineId, u)` addressing and explicit `Map`/`Solve` cross-line sharing ([relations.md](relations.md) §0.1, §1) |
| Segment | 段 | The interval between adjacent nodes on a `Manifold<Domain, T>`, carrying a unified `SegmentKernel<T>` (`Step \| Linear \| CubicBezier(out, in)`) under D26; render-only stroke visibility lives on `RenderBind` oriented intervals, not on the manifold segment |
| Brush Stroke | 笔触 | `RenderBind` paint style + 1D `Map` paint profiles (`widthProfile`/`colorProfile`, D12/D16) |
| Pressure | 压力 | Legacy v1 per-node width multiplier (`width = line width × pressure`, B2); replaced in v2/ECS by topology-invariant `widthProfile: u ↦ width` (D16) |
| Shared Paint (`Paint` / legacy `Style`) | 共享画笔（旧称样式模板） | Named reusable `Paint` entity referenced live via `RenderBind.paint: EntityRef<Paint>` (`paintRef` / `style.set` in v1); standalone copy-on-apply `Style` templates (`style.apply`, B2) retire in v2/ECS (D27 Option A) |
| Fallback *(retired in D16)* | 回落（D16 废除） | Legacy v1 three-level rule where missing node attributes fell back to line defaults; retired in v2/ECS in favor of orthogonal components (`LineCore` pure geometry + `RenderBind` paint + 1D `Map` profiles, [line-model.md](line-model.md) §1) |
| Parameter (Channel) | 参数（通道） | A drivable component field addressed by the pure 3-tuple `(EntityId, Component, FieldPath?)` (e.g. `(shape_a, Paint, opacity)`, `(elbow, Point, pos)`). Three roles stay distinct: the tuple is its **address**; the field value is the **quantity** being driven; the **mapping** that writes it is a computational operator (`Map`/`Solve`/`Fold` — D1: the track is data, the operator is the wire). "Channel" (the Moho/AE term) survives only as the legacy alias |
| Semantic Tag | 语义标签 | A role annotation attached to a line (bone/skeleton/track/mesh-warp…) |

> **D12/D16 status**: the rows above are the target ECS vocabulary; the landed v1 engine still carries line-level fill/stroke and per-node width/color fallback during v1 → v2/ECS migration ([line-model.md](line-model.md) §1, [relations.md](relations.md) §1.0.1).

## Structural binding components & computational operators (D15 / D24)

| Term | 中文 | Definition |
|---|---|---|
| Group *(Render Scope)* | 群组 / 渲染作用域 | Pure Render Scope (interior node of render tree, strictly outside DAG; absorbs `layer`, `group`, `ownership`; D15/D24): ordered child `Group`/`RenderBind` set, unified local `order`, sole-owner `clip: ShapeRef`, `visibility`, `opacity`, and `blend` ([relations.md](relations.md) §1) |
| RenderBind *(Drawable Leaf)* | 渲染绑定 / 叶子图元 | Pure-visual Drawable Leaf (leaf node of render tree, strictly outside DAG; D12/D15/D24/D26/D27): `{ intervals, paint: Paint \| EntityRef<Paint>, order }` — binds oriented 1D manifold intervals (absorbing per-segment stroke visibility & compound contour closure) with inline `Paint` (incl. visual `FillSource::Media(AssetRef)` for bitmaps/video) or live `EntityRef<Paint>`, 1D paint profiles, and local `order` (v1 alias `zOrder` + `paintRef`; no `clip`, no non-visual assets) |
| Map *(operator)* | 纯函数映射 | Stateless closed-form per-tick computational operator `f(inputs) → target` scheduled in the DAG (absorbs closed-form `bind` skinning, `transformBox` box coordinate mapping, `track`, `oscillate`, `propagate`, `gradient`, `derive`, 1D paint profiles, multi-source blending, and C1 custom operators; D23/D24) |
| Solve *(operator)* | 几何约束求解 | Iterative intra-step fixed-point geometric projection `x_{k+1} = Proj(x_k)` scheduled in the DAG (strictly iterative undirected Cartesian `constraint` with 3-tier compliance `Pin < Driven < Free` and bidirectional coincident sharing; D23) |
| Fold *(operator)* | 因果状态步进 | Inter-step causal state evolution `(Σ_{t+1}, Effects[]) = Fold(Σ_t, dt, InputManifold(u))` scheduled in the DAG (absorbs `simulate`, `particles`, and guarded event `respond`; emits pure-data `Effects[]` under D21) |
| InputManifold *(D28)* | 输入流形 | The document's `Manifold<Time, Event>`: `InputEvent` is not an external black-box stream but knots on this manifold along the sparse hybrid clock; `Fold` consumes only these knots. Host/async events enter it via commands first. |
| Custom Operator | 自定义算子 | A user/AI-authored `Map` operator whose body is a capability-free **Pure Expr AST** lowered at compile time by the AOT compiler with zero secondary sandbox (D20; roadmap C1) |
| Effect *(Effect-as-Data)* | 副作用意图 | A pure-data struct emitted in `Fold`'s `Effects[]` outbox describing a real-world IO intent (`http.post`, `audio.play`, `gpio.write`, …); executed by an external **Host Effect Handler** under a host whitelist, keeping the engine pure, AOT-compilable, and byte-deterministic (D21) |
| AOT Lowering | AOT 多目标降维编译 | Compile-time validation, DAG unrolling, and Expr AST inlining from `.mo2d` truth directly to zero-runtime deliverables (`--target svg`, `--target wgsl`, `--target wasm`; D20) |
| Keyframe | 关键帧 | A knot on a 1D track manifold: time position (`u = tick`) + animation value |
| Particle | 粒子 | A directed short line segment emitted by a `Fold`/particles emitter (position + velocity vector) |

## 1D Manifolds & Bidirectional Lenses (D14 / D17 / D22 / D26)

| Term | 中文 | Definition |
|---|---|---|
| 1D Manifold (`LineCore` / `Manifold<Domain, T>`) | 1D 流形 | The single unified typed piecewise function `u: i64 ↦ payload: T` (`Domain ∈ {Space(Open), Space(Loop), Time}`, `T ∈ {Vec3, Scalar, Color, Event}`, unified `kernels: [SegmentKernel<T>]`, D14/D16/D22/D26 — abolishes "geometry vs control line", three-level fallback, `NodePos::Tick`/`Node.value`, per-knot handles, render-only segment `visible`, and `closed` on `Time`): painted via `RenderBind` or read as an operator input (`Map`/`Solve`/`Fold`); [line-projection.md](line-projection.md) §1 |
| Bidirectional Lens | 双向透镜 | The unified human view/edit protocol deriving 0D/1D/2D mo2d primitives from any entity's components — read = component → primitive, write = drag → component write command; gated by explicit `lens_mask` ([line-projection.md](line-projection.md) §1–§4) |
| Lens Mask (`lens_mask`) | 视图掩码参数 | Explicit pure render argument in `Frame = Render(doc, tick, camera, lens_mask)` (D17): `None` renders document geometry + explicit document controls cleanly for export/playback; `Inspect(...)` projects transient inspection lenses without mutating the document or undo stack ([line-projection.md](line-projection.md) §4) |
| Port | 端口 | Minimal 0D topology anchor exposed by any drivable `(EntityId, Component, FieldPath?)` field; all operator wires attach to ports independently of value-lens visibility ([line-projection.md](line-projection.md) §2) |
| Value Lens | 值透镜 | Dimension-matched Bidirectional Lens bound to a port: 0D toggle point (`strokeOn`/`fillOn`/`closed`), 1D slider/order line (`opacity`/`zOrder`), 2D shape disc (`fillColor` color disc, `gravity`/`dir` polar vector disc), or compact label capsule (`blend`); keyframing any port expands it into a stored 1D track manifold ([line-projection.md](line-projection.md) §2) |
| Order Line | 序线 | Vertical 1D lens: each node = one ordering value, the order along the line = the order (`zOrder`) |
| Continuous Slider Line | 连续滑块线 | 3-node horizontal 1D lens: `(mid−left)/(right−left)` = scalar; mid at left = 0, at right = 1 (`opacity`, scalar parameters) |
| Directed Wire | 有向连线 | Bidirectional Lens of one structural binding or computational operator between 0D ports: source → target; drag endpoints to rebind, delete to remove |
| Sample Line / Prototype Visual | 样本线 / 原型图元 | A short segment rendering a style template / a registry entry projected with port nodes and default value lenses |
| Gesture Lane | 手势泳道 | A read-only step (im=3) time-axis lane `gesture/<target>` — a **deterministic pure-lens view** of the reversible 1D input event manifold (v1: `Document.events`), not a stored line (no dual-write, no reserved namespace; ECS input-manifold + pure-lens refactor pending) |

## Domain projections (line-model mapping)

| Term | 中文 | Definition |
|---|---|---|
| Bone | 骨骼 | A line segment of 2 nodes (owner normative statement) |
| Skeleton | 骨架 | One polyline; branching = multiple polylines linked via explicit `Map`/`Solve` coincident wiring |
| Timeline | 时间轴 | Multiple straight lines containing multiple nodes (= a family of tracks) |
| Bitmap Mesh | 位图网格 | Two interwoven sets of warp/weft lines; the nodes are the texture anchors |
| Gradient | 渐变 | A control bar (2-node line segment) + color-stop nodes |
| Control Bar | 控制棒 | The line segment that defines a gradient's direction and extent |
| Color Stop | 色标 | A node on the control bar: position parameter = stop position, color parameter = stop color |
| Transform Box | 变换方框 | The operation box for layer scaling/rotation = a 4-node closed line |
| Fill Region | 填充域 | The region enclosed by a closed line; interpretation rules (non-zero/even-odd) belong to the logic payload |
| Camera | 摄像机 | A box line; push/pull/pan/truck = its node animation |

## Non-line boundary

Only the global read-only **`AssetRef`** boundary (external / `--BLOBS--` media & font/audio files) lies outside the document entity world. There is **no
hidden engine-internal session state**: rendering is a pure function
`Frame = Render(doc, tick, camera, lens_mask)` where `lens_mask = None` renders document truth and
explicit document controls cleanly while `lens_mask = Inspect(...)` projects transient lenses on
demand (D17; [line-projection.md](line-projection.md) §4). Names/tags/shared `Paint` entities are document
entities with lenses; payloads are never held directly by `RenderBind` — `Bitmap`/`Video` enter `Paint` via `FillSource::Media(AssetRef)`, `Font` enters `Map.derive`, and `Audio` enters `Fold` (`audio.play`) or `Map`, while logic lives inside `Map`/`Solve`/`Fold` operator bodies ([line-model.md](line-model.md) §4).

| Term | 中文 | Definition |
|---|---|---|
| AssetRef (`AssetKind`) *(D27)* | 全局资产引用 | Global read-only handle `{ uri, kind ∈ {Bitmap, Video, Audio, Font} }` outside the entity world (`--BLOBS--` or external URIs), routed strictly by kind: `Bitmap`/`Video` → `Paint` (`FillSource::Media`), `Font` → `Map.derive`, `Audio` → `Fold` (`audio.play`) / `Map`; queryable via `query_doc(kind="assets")` and `mo2d/boundary/AssetRef` ([line-model.md](line-model.md) §4) |
| Payload | 载荷 | Non-geometric external binary content (`--BLOBS--` or file URI) referenced strictly through `AssetRef` rather than embedded raw inside ECS components or `RenderBind` |
| Media Field | 媒体场 | Sampling visual `AssetRef` media (`Bitmap` pixels / `Video` frames) inside `Paint` (`FillSource::Media(AssetRef)`), anchored/deformed/driven by lines |
| Logic | 逻辑 | The function body of a relation / operator (`Pure Expr AST` inside `Map`/`Solve`/`Fold`), not a boundary item |
| Binary Asset Endpoint | 二进制资产端点 | Legacy phrase for an external / `--BLOBS--` stream normalized in D27 into the typed global read-only `AssetRef { uri, kind }` boundary ([line-model.md](line-model.md) §4) |

## Evaluation & rendering

| Term | 中文 | Definition |
|---|---|---|
| Relation Graph | 关系图 | The directed acyclic graph formed by all relations |
| Evaluation Graph | 求值图 | The executable form of the relation graph after topological layering; parallelizable within each layer |
| CPU Oracle Renderer/Evaluator | CPU oracle | The deterministic ground-truth source; GPU implementations must match its output |
| Structure-of-Arrays | SoA 布局 | A memory layout with one array per attribute kind; GPU-friendly |
| Damage Rendering | 损伤渲染 | Recomposite only the 64×32 tiles touched by changed lines (dirty rectangles); byte-identical to a full re-render (landed in B1) |
| Reverse-Dependency Invalidation | 反向依赖失效 | An edit dirties exactly its transitive downstream through the relation DAG — parameters are signals (landed in B1) |
| Gradient Relation | 渐变关系 | Recolors a target line by projecting its nodes onto the control bar and sampling the color stops (fill or stroke role); stops are animatable via color tracks (landed in B3) |
| Group Relation (Transform Box) | 群组关系（变换框） | The box line's rest→current similarity (anchor + diagonal) scales/rotates its member lines; `visible` = the layer visibility parameter; nesting composes (landed in B4) |
| Sim Relation | 模拟关系 | A Verlet chain with distance constraints, integrated in fixed 240 Hz substeps; anchored nodes ride their driving tracks (landed in B6) |
| Replay-from-Seed | 种子重放 | The dynamic-relation determinism strategy: every evaluation re-integrates from tick 0, so scrub-back/replay/offline export match by construction (landed in B6) |
| Explicit Seed | 显式种子 | Particle scatter angles hash through splitmix64 on a seed parameter carried in the document — same doc + same seed → same output (B6) |
| Texture Anchor | 纹理锚点 | A node's `uv` (0..1) within its line's texture; the textured fill interpolates anchors across the surface (landed in B5) |
| Decode-on-Demand | 按需解码 | Textures decode the first time a render asks, through a budgeted cache (256 MiB default); cache state never affects output pixels (B5) |
| Package (.mo2d) | 包(.mo2d) | The single-file deliverable: canonical JSON header + a `--BLOBS--` marker + sorted, length-delimited blob records (landed in B7) |
| Blob | 二进制区条目 | One named byte region in a package's tail area (e.g. an embedded texture); references resolve against blobs first, then the filesystem (B7) |
| Project Directory | 工程目录 | The unpacked container form: `document.mo2d.json` + `assets/`; equivalent to the package — pack ∘ unpack ∘ pack is byte-identical (B7) |
| Migration Chain | 迁移链 | The reader's per-version upgrade table: bumping FORMAT_VERSION pushes exactly one migration; newer documents are refused, never guessed (B7) |
| Wire Codec | 线编解码层 | The serialization boundary (`format.rs`) that owns all compact `.mo2d` encodings (uniform-grid `"u"` omission/hydration, empty optional arrays, default scalar omissions, sparse unknown-key side-tables in v2/ECS) strictly isolated from the in-memory truth model (D25) |
| Collision Clearance | 碰撞间隙 | A sim/particles parameter: points keep a radius from collider segments (sim chains may also self-separate); restitution `bounce` reflects particle velocity (landed in B6) |

## Interaction & protocol

| Term | 中文 | Definition |
|---|---|---|
| Stage | 舞台 | The world of lines; the only permanent interface |
| Command | 命令 | The operation unit at the engine's single entry point (JSON); every operation is a command |
| Command Stream | 命令流 | The time-ordered record of commands; replayability = undo/collaboration/AI context |
| Controls-as-Lines | 控件即线 | Ephemeral controls (sliders/gradient bars/boxes) generated by the AI as lines, discarded after use |
| Model Context Protocol | MCP | The server-mode protocol by which an AI host connects to the engine |
| Query ECS | ECS 查询 | The AI's first-class read channel: query the live world by entity/component/relation (registry entities included) — the exact peer of the human's 2D stage view |
