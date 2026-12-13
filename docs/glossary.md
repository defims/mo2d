---
type: Reference
title: "Glossary (English–Chinese)"
description: One-sentence definitions of every mo2d term — entity/component/relation first; line/node/anchor/segment/three-level attributes; unified 0D ports + dimension-matched 0D/1D/2D projections with user-controlled visibility (no session state); the predefined relation library; the gesture lane as a pure event projection; binary asset endpoints as the sole non-line boundary; GPU scope and commands.
tags: [glossary, terminology]
status: draft
generated: { by: zcode-agent/gemini-3.1-pro, at: 2026-12-13T14:25:53Z }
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
| Entity | 实体 | The single truth primitive: every document thing (geometry/control lines, shapes, events, styles, relation instances, registry entries) is an entity with an EntityId; component definitions and validator rules are entities too ([vision.md](vision.md) §0) |
| Component | 组件 | A typed data table attached to an entity (LineCore/Paint/Shape/events/…); its fields are the addressable, drivable values that relations read and write |
| Line | 线 | A geometry/control entity carrying a geometry component (几何线/控制线), and the unified human-facing 2D visualization/projection layer over every entity's components — the view/edit face of the one truth, never a storage primitive ([vision.md](vision.md) §0, [line-projection.md](line-projection.md) §1) |
| Node | 节点 | A knot on a 1D line manifold (ordered by integer coordinate `u`; `u = tick` on tracks): position + node-level attributes + optional promoted `anchor` entity id; the unified abstraction of joints/keyframes/anchors/color stops |
| Anchor | 锚点实体 | A knot promoted on demand to a first-class entity (`anchor: "<name>"`) when addressed by a relation or shared across ≥ 2 lines; addressed by pure 3-tuple `(anchor, Point, pos)` with zero array-index fragility ([relations.md](relations.md) §0.1) |
| Segment | 段 | The portion between adjacent nodes, straight or curved; holds its own segment-level attributes |
| Line Attribute | 线级属性 | Under D12 a geometry line holds only geometry state (`closed`); all paint (fill/stroke/width/color/opacity and 1D paint profiles `widthProfile`/`colorProfile`) is a field of a shape entity's Paint component, addressed by pure 3-tuple `(EntityId, Component, FieldPath?)` ([relations.md](relations.md) §1.0.1) |
| Node Attribute | 节点级属性 | Per-knot component fields on a 1D `u` manifold (or promoted `(anchor, Point, pos)` via pure 3-tuple `(EntityId, Component, FieldPath?)`): a geometry line carries `position`/`handle`; variable stroke width/color live in 1D paint profile control lines on the shape's Paint (D12); on control lines they are that line's own data ([relations.md](relations.md) §1.0.1) |
| Segment Attribute | 段级属性 | The direct state value held by each segment (segment type/visibility/interpolation/fill participation); not interpolated across segments |
| Brush Stroke | 笔触 | Line-level style + node-level pressure/width variation |
| Pressure | 压力 | Node-level width parameter (stylus input): width = line width × pressure; an explicit node width wins (landed in B2) |
| Style Template | 样式模板 | A named line-attribute template; `style.apply` copies its defined fields onto a line — switching brush strokes = applying another template (B2) |
| Fallback | 回落 | The rule that a missing node attribute takes the line-level default value |
| Parameter (Channel) | 参数（通道） | A drivable component field addressed by the pure 3-tuple `(EntityId, Component, FieldPath?)` (e.g. `(shape_a, Paint, opacity)`, `(elbow, Point, pos)`). Three roles stay distinct: the tuple is its **address**; the field value is the **quantity** being driven; the **mapping** that writes it is a relation (track/respond/oscillate/sim — D1: the track is data, the relation is the wire). "Channel" (the Moho/AE term) survives only as the legacy alias |
| Semantic Tag | 语义标签 | A role annotation attached to a line (bone/skeleton/track/mesh-warp…) |

> **D12 status**: the rows above are the target vocabulary; the landed engine still writes line-level fill/stroke roles — one refactor ([relations.md](relations.md) §1.0.1).

## Relation primitives

| Term | 中文 | Definition |
|---|---|---|
| Relation | 关系 | A directed function between lines (nodes included): input lines and parameters → output derived structure and values |
| Function | 函数 | The essence of a relation (owner: a relation is just a function) |
| Predefined Relation | 预定义关系 | A relation from the standard function library (layer/group/bind/constraint/…); a set is itself a predefined relation |
| Standard Relation Library | 标准关系库 | The full set of predefined relations |
| Custom Relation | 自定义关系 | A function defined by the user/AI, with a logic payload as its body |
| Root Relation | 根关系 | The document-level root; document parameters such as frame rate and color space hang on it |

## Predefined relations

| Term | 中文 | Definition |
|---|---|---|
| Layer | 层 | Organizational relation: a set of lines → an ordered renderable unit (parameters = visibility/opacity/blend mode/transform) |
| Group | 群组 | Organizational relation: a set of lines → a named package; essentially the same as a layer |
| Ownership | 归属/层级映射 | Parent-child nesting = relation mapping; depth/occlusion = its ordering parameters |
| Node Sharing | 节点共享 | Multiple lines share the same node (skeleton polylines, warp/weft mesh intersections) |
| Bind | 绑定 | Nodes move with a bone line/mesh line/control bar (skinning/texture anchoring/gradient mounting) |
| Constraint | 约束 | Undirected Cartesian geometric relation preserving rest segment lengths and optional relative joint-angle bounds via 3-tier compliance (`Pin < Driven < Free`) — eliminates chord shrinkage and unifies bidirectional FK, IK and closed linkages without polar coordinates or parent-child trees (landed) |
| Propagate | 传导 | One control line drives multiple target lines (a generalization of smart bones) |
| Derive | 派生 | The output line is computed from input lines (medial axis/envelope/loft/text→outline); engine-internal relations keep a single `per-tick` schedule — AI analysis is an authoring-time toolchain that emits commands ([line-projection.md](line-projection.md) §6) |
| Track | 轨道 | Temporal relation: a straight line + keyframe nodes, carrying the time series of one parameter |
| Keyframe | 关键帧 | A node on the track line: time position + animation value |
| Simulate | 模拟 | Dynamic relation: springs/damping/gravity/wind/collisions/particles, integrated frame by frame by a solver |
| Spring | 弹簧 | A dynamic constraint acting between two lines |
| Particle | 粒子 | A directed short line segment emitted by an emitter line (position + velocity vector) |
| Solver | 求解器 | The program that integrates dynamic relations (a logic payload) |
| External Asset Reference | 外部资产引用 | Reference relation: an endpoint that is an entity outside the document (a file:// path) |

## Line classes & projection primitives (2026-12-04)

| Term | 中文 | Definition |
|---|---|---|
| Geometry Line | 几何线 | A stored line entity whose geometry is what gets rendered (outline/bone/particle segment); [line-projection.md](line-projection.md) §1 |
| Control Line | 控制线 | A stored line entity that is a relation's **input** — dragging it drives targets (transform box/gradient bar/camera box/track); never a projection of member bounds |
| Projection | 投影 | A live 0D/1D/2D visual primitive derived from an entity's components — read = component → primitive, write = drag → component write; visibility is controlled directly by the user and any visible projection renders ([line-projection.md](line-projection.md) §1–§4) |
| Port | 端口 | Minimal 0D topology anchor exposed by any drivable `(EntityId, Component, FieldPath?)` field; all relation wires attach to ports independently of value-lens visibility ([line-projection.md](line-projection.md) §2) |
| Value Lens | 值透镜 | Dimension-matched mo2d editing primitive bound to a port: 0D toggle point (`strokeOn`/`fillOn`/`closed`), 1D slider/order line (`opacity`/`zOrder`), 2D shape disc (`fillColor` color disc, `gravity`/`dir` polar vector disc), or compact label capsule (`blend`); keyframing any port expands it into a 1D `track` line ([line-projection.md](line-projection.md) §2) |
| Order Line | 序线 | Vertical 1D projection line: each node = one ordering value, the order along the line = the order (`zOrder`) |
| Continuous Slider Line | 连续滑块线 | 3-node horizontal 1D line: `(mid−left)/(right−left)` = scalar; mid at left = 0, at right = 1 (`opacity`, scalar parameters) |
| Directed Wire | 有向连线 | Projection of one relation instance between 0D ports: source → target; drag endpoints to rebind, delete to remove |
| Sample Line / Prototype Line | 样本线 / 原型线 | A short segment rendering a style template / a registry entry with port nodes and default value lenses |
| Gesture Lane | 手势泳道 | A read-only step (im=3) time-axis lane `gesture/<target>` — a **deterministic pure projection** of the reversible input event control line (v1: `Document.events`), not a stored line (no dual-write, no reserved namespace; ECS input-line + pure-projection refactor pending) |

## Domain projections (line-model mapping)

| Term | 中文 | Definition |
|---|---|---|
| Bone | 骨骼 | A line segment of 2 nodes (owner normative statement) |
| Skeleton | 骨架 | One polyline; branching = multiple polylines sharing promoted `Anchor` entities |
| Timeline | 时间轴 | Multiple straight lines containing multiple nodes (= a family of tracks) |
| Bitmap Mesh | 位图网格 | Two interwoven sets of warp/weft lines; the nodes are the texture anchors |
| Gradient | 渐变 | A control bar (2-node line segment) + color-stop nodes |
| Control Bar | 控制棒 | The line segment that defines a gradient's direction and extent |
| Color Stop | 色标 | A node on the control bar: position parameter = stop position, color parameter = stop color |
| Transform Box | 变换方框 | The operation box for layer scaling/rotation = a 4-node closed line |
| Fill Region | 填充域 | The region enclosed by a closed line; interpretation rules (non-zero/even-odd) belong to the logic payload |
| Camera | 摄像机 | A box line; push/pull/pan/truck = its node animation |

## Non-line boundary

Only **external binary asset endpoints** lie outside the document entity world. There is **no
engine-internal session state**: projection visibility is controlled directly by the user so
visible state renders directly (owner, 2026-12-13; [line-projection.md](line-projection.md) §4).
Names/tags/style templates are document entities with projections; payloads, media fields and logic
are relation-bound or relation bodies ([line-model.md](line-model.md) §4).

| Term | 中文 | Definition |
|---|---|---|
| Payload | 载荷 | Non-geometric content bound to structure through relations (media payloads like fill; the loaded file behind an external ref) |
| Media Field | 媒体场 | Sampling payloads (bitmap pixels/audio samples/video frames) — like fill: relation-bound, anchored/deformed/driven by lines and rendered by the relation (statement 12; not a boundary item) |
| Logic | 逻辑 | The function body of a relation — expressions/scripts/solvers/fill rules live inside relations (statement 11), not in the boundary |
| Binary Asset Endpoint | 二进制资产端点 | External bitmap/audio/video/font byte stream referenced by the document (`--BLOBS--` or external refs); the sole non-line boundary in the document model ([line-model.md](line-model.md) §4) |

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
