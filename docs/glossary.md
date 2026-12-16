---
type: Reference
title: "Glossary (English–Chinese)"
description: One-sentence definitions of every mo2d term — entity/component/operator first; 3 orthogonal core components (purified 1D manifold `LineCore` with `T ∈ {Vec3, Scalar, Color}`, orthogonal sum-type render-tree `RenderNode` with `transform: Transform`, `RenderContent`, `PaintSource`, and zero-switch `order` pre-order + `DepthFunc::LessEqual` 2.5D contract & non-default `Scope` flattening barrier, orthogonal `Paint` holding L3-sampled `width_profile`/`color_profile`/`FillSource::Gradient` and rest-coord `Media` UV, D16/D27/D30/D34/D36/D37/D41/D42) + 4 computational operators (`Map { target, expr: PureExpr }` with 3 intrinsics `sample`/`box_xform -> Transform`/`lbs_deform(..., falloff, pos)`, D40 L1 lossless algebraic canonicalization & D38/D39 L4 stateless semantic macros / collapsed `Gen { kind: GenKernel }` locked to local 2D XY before `RenderNode.transform` with closed 3 topology kernels `Bool2D`/`Offset2D`/`TextOutline` & compile-time `GenCapMask` AOT tree-shaking / `Solve` / `Fold` partitioned by entity into `CausalStore`/`SigmaSlot` & dual-clock `FoldKernel` with world-transformed 2D `overlap` consuming separated `EventLog`, under D15/D31/D35–D39/D41/D42); Bidirectional Lenses gated by explicit `lens_mask` with D40/D43 Source-Manifold Intrinsic Projection, L4 exact closed-form affine inversion, and Read-Only + Jump Wire(s) (D14/D17/D29/D32/D36/D40/D43); L4 semantic macros & `mo2d/macro/*` / `mo2d/operator/Gen` D19 virtual self-description; global read-only `AssetRef` boundary; GPU scope and commands.
tags: [glossary, terminology, d27, d29, d30, d31, d32, d33, d34, d35, d36, d37, d38, d39, d40, d41, d42, d43]
status: draft
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-16T06:21:21Z" }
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
| Component | 组件 | A typed data table attached to an entity (`LineCore`/`RenderNode`/`Paint`/…); its fields are the addressable, drivable values that operators read and write |
| Line | 线 | A 1D manifold entity (`LineCore` / `Manifold<Domain, T>`), and the unified human-facing 2D visualization/projection layer over every entity's components — the view/edit face of the one truth, never a storage primitive ([vision.md](vision.md) §0, [line-projection.md](line-projection.md) §1) |
| Node | 节点 | A knot on a typed 1D manifold (`Manifold<Domain, T>`, D22/D25/D26): concrete materialized independent integer coordinate `u: i64` (`u = tick` in `Time`) + dependent `payload: T` (zero per-knot handles); the unified abstraction of control points/joints/keyframes/color stops/events |
| Anchor *(retired in D18)* | 锚点实体（D18 废除） | Legacy v1 Promote-on-Address entity (`anchor: "<name>"`); retired in v2/ECS (D18) in favor of direct `(LineId, u)` addressing and explicit `Map`/`Solve` cross-line sharing ([relations.md](relations.md) §0.1, §1) |
| Segment | 段 | The interval between adjacent nodes on a `Manifold<Domain, T>`, carrying a unified `SegmentKernel<T>` (`Step \| Linear \| CubicBezier(out, in)`) under D26; render-only stroke visibility lives on `RenderNode` oriented intervals, not on the manifold segment |
| Brush Stroke | 笔触 | Orthogonal `Paint` component holding L3-sampled `width_profile` / `color_profile` `LineCore` references (D12/D16/D30/D36) |
| Pressure | 压力 | Legacy v1 per-node width multiplier (`width = line width × pressure`, B2); replaced in v2/ECS by topology-invariant `width_profile` on `Paint` sampled at L3 (D16/D36) |
| Shared Paint (`Paint` / legacy `Style`) | 共享画笔（旧称样式模板） | Named reusable `Paint` entity referenced live via `PaintSource::Shared(EntityId)` (`paintRef` / `style.set` in v1; ordinary ECS composition under D30/D34); standalone copy-on-apply `Style` templates (`style.apply`, B2) retire in v2/ECS (D27/D30) |
| Fallback *(retired in D16)* | 回落（D16 废除） | Legacy v1 three-level rule where missing node attributes fell back to line defaults; retired in v2/ECS in favor of orthogonal components (`LineCore` pure geometry + `RenderNode` + orthogonal `Paint` holding L3-sampled profiles/gradients, [line-model.md](line-model.md) §1) |
| Parameter (Channel) | 参数（通道） | A drivable component field addressed by the pure 3-tuple `(EntityId, Component, FieldPath?)` (e.g. `(shape_a, RenderNode, opacity)`, `(elbow, Point, pos)`). Three roles stay distinct: the tuple is its **address**; the field value is the **quantity** being driven; the **mapping** that writes it is a computational operator (`Map`/`Gen`/`Solve`/`Fold` — D1: the track is data, the operator is the wire). "Channel" (the Moho/AE term) survives only as the legacy alias |
| Semantic Tag | 语义标签 | A role annotation attached to a line (bone/skeleton/track/mesh-warp…) |

> **D12/D16 status**: the rows above are the target ECS vocabulary; the landed v1 engine still carries line-level fill/stroke and per-node width/color fallback during v1 → v2/ECS migration ([line-model.md](line-model.md) §1, [relations.md](relations.md) §1.0.1).

## Render tree / paint components & computational operators (D15 / D24 / D30 / D31 / D33–D37 / D39–D43)

| Term | 中文 | Definition |
|---|---|---|
| RenderNode | 渲染节点 | Orthogonal sum-type Render Tree node component (strictly outside DAG; D15/D24/D30/D33/D34/D37/D41): `{ transform: Transform, content: RenderContent, order, clip?, visible, opacity, blend }`, carrying the affine/rigid `Vec3` **`transform: Transform`** monoid ($M_{\text{world}} = M_{\text{parent}} \cdot M_{\text{local}}$, D41) and separating mutually exclusive container vs. drawable roles without wrapper scopes; submits primitives unconditionally in `order` pre-order traversal paired with fixed `DepthFunc::LessEqual` (`<=`) (zero `is_3d`/`depthMode` switches; pure 2D `z ≡ 0` evaluates `0 <= 0` painter's order, coplanar `z₁ == z₂` breaks ties by `order`, translucent `opacity < 1.0` or `blend ≠ Normal` disables `DepthWrite`); v2 `.mo2d` omits identity `"transform"` and serializes `"kind": "scope" \| "intervals" \| "derived"` ([relations.md](relations.md) §1, [kernel-spec.md](kernel-spec.md) §2.1, §2.4) |
| RenderContent *(D34 / D37 / D41)* | 渲染内容枚举 | Mutually exclusive sum-type payload of `RenderNode`: `Scope { children }` (pure container, strictly forbids carrying geometry — default `Scope` (`opacity == 1.0 && blend == Normal && clip == None`) joins global `(z, order)` depth testing while any non-default `Scope` acts as an offscreen flattening isolation barrier under D37; boxed containers compose `Scope` + first child `Intervals` + one `Map { target: (scope_id, RenderNode, transform), expr: BoxXform { rest_box, curr_box } }` under D41), `Intervals { intervals, fill_rule, paint: PaintSource }` (oriented 1D manifold intervals), or `Derived { producer: EntityId, fill_rule, paint: PaintSource }` (whole non-addressable `DerivedPaths` stream consumer, D33) |
| PaintSource *(D34)* | 画笔来源枚举 | Explicit paint-vs-mask binding on `RenderContent::Intervals` and `Derived`: `SelfPaint` (explicitly reads `(self, Paint)` — missing `Paint` errors in `validate` instead of becoming a mask), `Shared(EntityId)` (references `Paint` on a shared entity), or `ClipOnly` (explicit pure geometric clipping mask; wire values `"self" \| {"shared": id} \| "clipOnly"`) |
| Paint | 画笔组件 | Orthogonal 3rd core ECS component (D30/D34/D36/D42 retiring `EntityRef<Paint>`): holds visual `FillSource::Solid \| Gradient(EntityId) \| Media(AssetRef)` and `StrokeSpec { width, color, width_profile: Option<EntityId>, color_profile: Option<EntityId> }` where profiles & gradient ramps are read-only `LineCore` manifolds sampled continuously during L3 rasterization/tessellation with zero L2 DAG execution and pure `LineCore → RenderNode` dirty edges in `inval.rs`, and default `Media` UVs project monotonically via rest coordinates under D42; attach `(self, Paint)` via `PaintSource::SelfPaint`, or share via `PaintSource::Shared(EntityId)` |
| Map *(operator, D36 / D37 / D40 / D41 / D42 / D43)* | 纯函数映射 | Collapsed topology-preserving stateless pure computational operator `Map { target: Addr, expr: PureExpr }` scheduled in the DAG (native `Vec3` arithmetic under D3/D37; D23/D24/D31/D36 abolishing internal domain enum variants and any predefined-vs-custom split): `PureExpr` retains exactly 3 irreducible intrinsics (`sample(manifold_id, u_expr)`, `box_xform(rest_box, curr_box) -> Transform` [D41], `lbs_deform(rest_bones, curr_bones, falloff, pos)` [D42, retiring phantom `weights: EntityId`]) plus optional read-only `self.rest_pos` / `self.u` when targeting a whole `LineCore` column for SIMD/WGSL Compute parallelism; passes through an L1 write/compile-time lossless algebraic canonicalization pass (`1.0 * x -> x`, `x + 0.0 -> x`, `lerp(a, b, 0.0) -> a`, pure constant folding, D40); static traversal yields complete read sets (driving both DAG invalidation and D40/D43 Source-Manifold Intrinsic Lens Projection), and legacy nouns (`track`, `oscillate`, `propagate`, `share`, `bind`, `transformBox`) demote to L4 authoring macros |
| Gen *(operator, D31 / D33 / D37 / D39 / D41)* | 变长拓扑派生 | Collapsed stateless deterministic variable-length 2D topology operator `Gen { kind: GenKernel } → DerivedPaths` scheduled in the DAG (strictly locked to the **local 2D XY plane** before ancestor `RenderNode.transform` under D11/D37/D41, zero 3D CSG; closed 3-variant enum under D39: `Bool2D`, `Offset2D`, and `TextOutline` — sole operator allowed to consume `AssetKind::Font` — with uniform `GeomSource::{Intervals, Derived}` chaining for pipelines like `TextOutline → Offset2D → Bool2D`; emits non-addressable `DerivedPaths` consumed whole by `RenderContent::Derived` or downstream `Gen`, baked to `LineCore` only via L4 `Command`; parametric basic shapes move to L4 `macro.draw_shape` → native `LineCore` and one-shot `visual-hull`/`loft` move to L4 authoring commands; compile-time `GenCapMask ⊆ {BOOL_2D, OFFSET_2D, TEXT_OUTLINE}` enables AOT dead-kernel tree-shaking; D20/D27/D31/D33/D37/D39) |
| DerivedPaths (Geometry Stream) *(D33 / D35 / D39)* | 派生几何流（非寻址） | Ephemeral evaluated variable-length geometry stream `{ producer: EntityId, paths: [DerivedPath { closed, points, kernels }] }` emitted by collapsed `Gen` (`Bool2D`/`Offset2D`/`TextOutline`) or materialized once lazily by `Slice` at target `t` from `Fold(particles)` surviving `SigmaSlot::ParticlePool` dynamics (not a 4th persisted ECS component) — zero sub-path `EntityId` and zero `u: i64` keys, closing static `(EntityId, Component, FieldPath?, u?)` addressing; consumed whole by `RenderContent::Derived` or chained via `GeomSource::Derived` into downstream `Gen`, and baked into editable `LineCore` entities only via explicit L4 `Command` ([kernel-spec.md](kernel-spec.md) §2, [relations.md](relations.md) §0.1) |
| Solve *(operator)* | 几何约束求解 | Topology-preserving iterative intra-step fixed-point geometric projection `x_{k+1} = Proj(x_k)` in native `Vec3` (D3/D37) scheduled in the DAG (strictly iterative undirected Cartesian `constraint` with 3-tier compliance `Pin < Driven < Free` and bidirectional coincident sharing; D23) |
| Fold *(operator, D35 / D37 / D41 / D42)* | 因果状态步进 | Inter-step causal state evolution `(CausalStore_{t+1}, Effects[]) = Fold(CausalStore_t, dt, EventLog)` scheduled in the DAG: consumes the separated `EventLog` stream (D42), partitions causal state per `Fold` entity into `CausalStore = BTreeMap<EntityId, SigmaSlot>`, and splits execution across `FoldKernel::{Discrete, Integrate}` — `Discrete` wakes sparsely (with `overlap(A, B)` & surface hit-testing evaluating geometry transformed by accumulated world `RenderNode.transform` projected strictly onto the **2D XY stage surface** under D11/D37/D41) and is the sole emitter of pure-data `Effects[]` (D21), while `Integrate` advances 240 Hz `simulate` Verlet chains and `particles` numeric SoA (`pos`/`vel`/`age`/`seed`, zero path geometry during `Fold`), with lazy `DerivedPaths` materialization deferred to `Slice` (D33/D35) |
| CausalStore / SigmaSlot *(D35)* | 按实体因果存储 / 因果槽位 | Per-`Fold`-entity partitioned ECS causal store `CausalStore = BTreeMap<EntityId, SigmaSlot>` replacing the monolithic global `Σ` bag (`SigmaSlot::Discrete { channel_value, entered_at, overlapping }`, `VerletChain(VerletChainState)`, or `ParticlePool(ParticleDynamicsSoA)`); enables component-scoped `(tick, σ_e)` checkpoints, `--no-save` Horizon Compaction, and isolated `Cone(Q)` folding ([kernel-spec.md](kernel-spec.md) §2.2) |
| FoldKernel *(D35)* | 折叠双时钟内核 | Dual-clock `Fold` execution enum: `Discrete(RespondSpec)` (sparse event/edge-triggered; sole emitter of `Effects[]`) vs. `Integrate(IntegrateSpec)` (fixed 240 Hz symplectic grid `k · Δ_sim`, pure numeric evolution, zero `Effects[]`; couples to `Discrete` over `Cone({A, B})` only on explicit `overlap(A, B)` subscription, otherwise batching asynchronously or on `--target wgsl` GPU Compute) |
| EventLog *(D28 / D42)* | 事件日志 | Append-only, reversible discrete external interaction stream `[(tick: i64, seq: u32, Event)]` separated from `LineCore` under D42 (supporting multiple same-`tick` events in `(tick, seq)` order with zero interpolation kernels; edited via `event.fire`/`event.delete`/`event.clear`, compacted under `--no-save` Horizon Compaction, and consumed directly by `Fold`) |
| Custom Operator | 自定义算子 | Unified into standard `Map { target, expr: PureExpr }` (D20/D36 — capability-free `PureExpr` authored directly or expanded deterministically from L4 macros, with zero predefined-enum vs. custom-AST split and zero secondary sandbox; roadmap C1) |
| Effect *(Effect-as-Data)* | 副作用意图 | A pure-data struct emitted exclusively by `FoldKernel::Discrete`'s `Effects[]` outbox describing a real-world IO intent (`http.post`, `audio.play`, `gpio.write`, …); executed by an external **Host Effect Handler** under a host whitelist, keeping the engine pure, AOT-compilable, and byte-deterministic (D21/D35) |
| AOT Lowering | AOT 多目标降维编译 | Compile-time validation, D40 L1 lossless algebraic canonicalization of `PureExpr`, DAG unrolling, unified single-path `Map` `PureExpr` (with 3 intrinsics) WGSL/Wasm/SVG inlining, uncoupled `FoldKernel::Integrate` WGSL Compute lowering, and static `GenCapMask ⊆ {BOOL_2D, OFFSET_2D, TEXT_OUTLINE}` dead-kernel tree-shaking from `.mo2d` truth directly to zero-runtime deliverables (`--target wasm` strips unused clippers, offsetters, and TTF/OTF font parsers completely when absent; `--target svg` evaluates `Gen` via CPU Oracle at compile time and bakes directly to `<path d="...">` with 0 runtime footprint; `--target wgsl`; D20/D31/D33/D35/D36/D39/D40) |
| Keyframe | 关键帧 | A knot on a 1D track manifold: time position (`u = tick`) + animation value |
| Particle | 粒子 | Numeric point-mass state (`pos`/`vel`/`age`/`seed`) stepped in `SigmaSlot::ParticlePool` by `FoldKernel::Integrate`, lazily materialized at target `t` by `Slice` into a directed short segment inside a non-addressable `DerivedPaths` Geometry Stream consumed whole via `RenderContent::Derived` (D33/D35; legacy v1 synthetic `<emitter>#p<k>` IDs are non-addressable) |

## 1D Manifolds & Bidirectional Lenses (D14 / D17 / D22 / D26 / D40 / D42 / D43)

| Term | 中文 | Definition |
|---|---|---|
| 1D Manifold (`LineCore` / `Manifold<Domain, T>`) | 1D 流形 | The single unified typed continuous piecewise function `u: i64 ↦ payload: T` (`Domain ∈ {Space(Open), Space(Loop), Time}`, `T ∈ {Vec3, Scalar, Color}` strictly narrowed under D42 after separating discrete `EventLog`, unified `kernels: [SegmentKernel<T>]`, D14/D16/D22/D26/D42 — abolishes "geometry vs control line", three-level fallback, `NodePos::Tick`/`Node.value`, per-knot handles, render-only segment `visible`, and `closed` on `Time`): painted via `RenderNode` or read as an operator input (`Map`/`Gen`/`Solve`/`Fold`); [line-projection.md](line-projection.md) §1 |
| Bidirectional Lens | 双向透镜 | The unified human view/edit protocol deriving transient `LineCore + RenderNode + Paint` 0D/1D/2D primitives through the single render pipeline (`lens_mask`, D17/D29/D32) with D40/D43 **Source-Manifold Intrinsic Projection** (retiring fragile outer-AST pattern matching: unconditionally projecting referenced `Manifold<Time, T>` tracks via static `PureExpr` Read-Set closure of `Sample`, persisted 4-pt `curr_box` via `BoxXform`, and `curr_bones` via `LbsDeform`, invariant under outer algebraic scaling/offsets or D23 composition) and **L4 exact closed-form affine inversion** (`s' = (y' - b)/a` for single writable linear `Sample` with `|a| > ε` → `knot.upsert`), while locking nonlinear, singular (`|a| ≤ ε`), or multi-source-coupled ports as **Read-Only + Jump Wire(s)** pointing to upstream source tracks (retiring Dual-Number tangent stepping and pinning heuristics under D43); all interaction directly dispatches ordinary L4 `Command` / `tx` edits onto the targeted entity/component ([line-projection.md](line-projection.md) §1–§4) |
| Lens Mask (`lens_mask`) | 视图掩码参数 | Explicit pure render argument in `Frame = Render(doc, tick, camera, lens_mask)` (D17): `None` renders document geometry + explicit document controls cleanly for export/playback; `Inspect(...)` projects transient inspection lenses without mutating the document or undo stack ([line-projection.md](line-projection.md) §4) |
| Port | 端口 | Minimal 0D topology anchor exposed by any drivable `(EntityId, Component, FieldPath?)` field; all operator wires attach to ports independently of value-lens visibility ([line-projection.md](line-projection.md) §2) |
| Value Lens | 值透镜 | Dimension-matched Bidirectional Lens bound to a port: 0D toggle point (`strokeOn`/`fillOn`/`closed`), 1D slider/order line (`opacity`/`zOrder`), 2D shape disc (`fillColor` color disc, `gravity`/`dir` polar vector disc), or compact label capsule (`blend`); keyframing any port expands it into a stored 1D track manifold ([line-projection.md](line-projection.md) §2) |
| Order Line | 序线 | Vertical 1D lens: each node = one ordering value, the order along the line = the order (`zOrder`) |
| Continuous Slider Line | 连续滑块线 | 3-node horizontal 1D lens: `(mid−left)/(right−left)` = scalar; mid at left = 0, at right = 1 (`opacity`, scalar parameters) |
| Directed Wire | 有向连线 | Bidirectional Lens of one structural binding or computational operator between 0D ports: source → target; drag endpoints to rebind, delete to remove |
| Sample Line / Prototype Visual | 样本线 / 原型图元 | A short segment rendering a style template / a registry entry projected with port nodes and default value lenses |
| Gesture Lane | 手势泳道 | A read-only step (im=3) time-axis lane `gesture/<target>` — a **deterministic pure-lens view** of the reversible **`EventLog`** (D42; v1: `Document.events`), not a stored line (no dual-write, no reserved namespace) |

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
entities with lenses; payloads are never held directly by `RenderNode` — `Bitmap`/`Video` enter `Paint` via `FillSource::Media(AssetRef)`, `Font` enters strictly `GenKernel::TextOutline` (D39), and `Audio` enters `Fold` (`audio.play`) or `Map`, while logic lives inside `Map`/`Gen`/`Solve`/`Fold` operator bodies ([line-model.md](line-model.md) §4).

| Term | 中文 | Definition |
|---|---|---|
| AssetRef (`AssetKind`) *(D27 / D31 / D39)* | 全局资产引用 | Global read-only handle `{ uri, kind ∈ {Bitmap, Video, Audio, Font} }` outside the entity world (`--BLOBS--` or external URIs), routed strictly by kind: `Bitmap`/`Video` → `Paint` (`FillSource::Media`), `Font` → `GenKernel::TextOutline` (sole `Font` consumer; AOT strips font parsers when `TEXT_OUTLINE ∉ GenCapMask`), `Audio` → `Fold` (`audio.play`) / `Map`; queryable via `query_doc(kind="assets")` and `mo2d/boundary/AssetRef` ([line-model.md](line-model.md) §4) |
| Payload | 载荷 | Non-geometric external binary content (`--BLOBS--` or file URI) referenced strictly through `AssetRef` rather than embedded raw inside ECS components or `RenderNode` |
| Media Field | 媒体场 | Sampling visual `AssetRef` media (`Bitmap` pixels / `Video` frames) inside `Paint` (`FillSource::Media(AssetRef)`), anchored/deformed/driven by lines |
| Logic | 逻辑 | The function body of a relation / operator (`PureExpr` inside `Map` or kernels inside `Gen`/`Solve`/`Fold`, D36), not a boundary item |
| Binary Asset Endpoint | 二进制资产端点 | Legacy phrase for an external / `--BLOBS--` stream normalized in D27 into the typed global read-only `AssetRef { uri, kind }` boundary ([line-model.md](line-model.md) §4) |

## Evaluation & rendering

| Term | 中文 | Definition |
|---|---|---|
| Relation Graph | 关系图 | The directed acyclic graph formed by all relations |
| Evaluation Graph | 求值图 | The executable form of the relation graph after topological layering; parallelizable within each layer |
| CPU Oracle Renderer/Evaluator | CPU oracle | The deterministic ground-truth source; GPU implementations must match its output |
| Structure-of-Arrays | SoA 布局 | A memory layout with one array per attribute kind; GPU-friendly |
| Damage Rendering | 损伤渲染 | Recomposite only the 64×32 tiles touched by changed lines (dirty rectangles); byte-identical to a full re-render (landed in B1) |
| Reverse-Dependency Invalidation | 反向依赖失效 | An edit dirties exactly its transitive downstream through `PureExpr` static read sets in the relation DAG — plus pure `LineCore → RenderNode` render-dirty edges for L3-sampled `Paint` profiles and gradients (D36) |
| Gradient Relation | 渐变关系 | Legacy v1 `gradient` relation (B3); under D36, surface fill gradient ramps become L3-sampled `FillSource::Gradient(EntityId)` on `Paint` (zero L2 DAG execution), while numeric gradient LUTs unify into `PureExpr` `sample(manifold_id, u_expr)` |
| Group Relation (Transform Box) | 群组关系（变换框） | In v2/ECS (D41), `box_xform(rest_box, curr_box) -> Transform` drives `(scope_id, RenderNode, transform)` to scale/rotate/translate a subtree in $O(1)$ without mutating descendant `LineCore` knots; `visible` = layer visibility; nesting composes multiplicatively (landed in v1 B4) |
| Sim Relation | 模拟关系 | A Verlet chain with distance constraints, integrated in fixed 240 Hz substeps; anchored nodes ride their driving tracks (landed in B6) |
| Replay-from-Seed | 种子重放 | The dynamic-relation determinism strategy: canonical baseline re-integrates from tick 0, while component-scoped `(tick, σ_e)` checkpoints under D35 reproduce byte-identical results per causal connected component without cross-component invalidation (landed in B6; D35 checkpoints design decided) |
| Explicit Seed | 显式种子 | Particle scatter angles hash through splitmix64 on a seed parameter carried in the document — same doc + same seed → same output (B6) |
| Texture Anchor | 纹理锚点 | Under D42, default `FillSource::Media(AssetRef)` uses **topology-invariant rest-coordinate affine/box UV projection** relative to rest bounds (preventing texture swimming on knot insert/delete; explicit B5 warp meshes use `Node.uv` / `Manifold<Space, Vec2>`) |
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
| Query ECS | ECS 查询 | The AI's first-class read channel: query the live world by entity/component/relation (virtual static-schema `mo2d/*` views included, e.g. `mo2d/macro/*` & `mo2d/operator/Gen` exposing `GenKernel` schemas & `GenCapMask` tags; D19/D38/D39) — the exact peer of the human's 2D stage view |
| Semantic Macro (L4) *(D38 / D39)* | 语义宏（L4） | A stateless, expand-only compile-time L4 pure function `Macro(intent_args, read_only_snapshot) -> tx { intent, cmds }` across 4 orthogonal families (`draw_shape`/`framed_scope` — owning parametric basic shapes like circles/ellipses, rects/rounded rects, regular polygons, stars, and grids expanded directly to knot-addressable `LineCore` under D39, `rig_chain`, `animate`/`oscillate`/`propagate`, `on_interact`) that derives deterministic `EntityId`s (`<root_id>/box`, etc.), reconciles idempotently via Upsert-by-deterministic-ID, exposes static contracts read-only under `mo2d/macro/*` (D19), and vanishes before L1 with zero persisted macro entities or runtime overhead ([kernel-spec.md](kernel-spec.md) §3.1, [ai-interaction.md](ai-interaction.md) §4.2) |
