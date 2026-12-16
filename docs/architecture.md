---
type: Design Document
title: "Architecture Draft: Layering, Document Model, GPU Strategy, and Format Principles"
description: The truth layer's engineering — ECS as the single truth layer with 3 strictly orthogonal core components (purified `LineCore` strictly `T ∈ {Vec3, Scalar, Color}` with domain-orthogonal `CurveKernel` / `ChannelKernel` under D42/D44, orthogonal sum-type `RenderNode` with `transform: Transform` under D41 + `RenderContent` & `PaintSource`, orthogonal `Paint` holding L3-sampled normalized-`[0,1]` `width_profile`/`color_profile` & `FillSource::Gradient { kind, axis, ramp }` + topology-invariant rest-coord `Media` UV under D30/D34/D36/D42/D44) + 4 pure operators (`Map` with L1 lossless algebraic canonicalization, `box_xform(rest_box, curr_box) -> Transform`, `lbs_deform(..., falloff, pos)` & sole constrained-`pos` writer `Solve` via `Solve.targets` in native `Vec3` under D45, collapsed `Gen { kind: GenKernel }` locked to local 2D XY before `RenderNode.transform` with 3 irreducible topology kernels `Bool2D`/`Offset2D`/`TextOutline` & compile-time `GenCapMask` AOT dead-kernel tree-shaking under D39/D41/D44, `Fold` with per-entity `CausalStore`/`SigmaSlot`, dual-clock `FoldKernel` & 2D projected world-transformed `overlap`/hit-testing consuming separated `EventLog`, D31/D35–D42) + static-schema virtual `mo2d/*` Query ECS metadata views (incl. `mo2d/macro/*` and `mo2d/operator/Gen` `GenCapMask` tags, D13/D19/D30/D38/D39, zero runtime bootstrap script replay), L0–L4 layering (with D38 L4 stateless expand-only semantic macros expanding to `tx { intent, cmds }` and vanishing before L1, plus D40/D43/D46 Source-Manifold Intrinsic Lens Projection with L4 finite canonical affine inversion over `sample` / `a * sample + b` & Read-Only + Jump Wire(s) leaving L2 forward signatures untouched), the AI Query ECS channel, a render-layer GPU strategy (CPU oracle + wgpu using D37's single `RenderNode.order` pre-order + `DepthFunc::LessEqual` pipeline, zero `is_3d`/`depthMode` switches, and non-default `Scope` offscreen flattening barriers), and storage-format principles.
tags: [architecture, gpu, damage-rendering, storage-format, layering, events, d25, d26, d27, d30, d31, d33, d34, d35, d36, d37, d38, d39, d40, d41, d42, d43, d44, d45, d46]
status: draft
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-16T07:32:19Z" }
sources:
  - id: line-model-doc
    resource: /line-model.md
    title: "本 bundle:万物皆线"
  - id: relations-doc
    resource: /relations.md
    title: "本 bundle:关系即函数"
  - id: bui
    resource: https://github.com/ppmpreetham/BUI
    title: "BUI(Blender UI 解耦库)——损伤渲染/实例化 uber-shader/双渲染器奇偶校验的工程参照(GPL,净室借鉴)"
---

**English** | [简体中文](architecture.zh-CN.md)

# Architecture Draft

> **Canonical position** — mo2d is a 2D engine built for both humans and AI as first-class
> users — a flecs-style bootstrapped ECS as the single truth layer, projected as 2D lines for
> humans (everything is an entity, every entity is visualizable, hence everything is lines).
> Full statement: [vision.md](vision.md) §0.

> **This document's scope**: the engineering of the truth layer — layering, ECS storage, the
> bootstrap and its persistence boundary, the AI Query ECS channel, GPU strategy and format
> principles. The human-facing line projections are specified in
> [line-projection.md](line-projection.md).

> Status: **draft**. This document fixes only layering and principles, not crate-level design.

## 1. Document model

**A flat entity/component store (purified `LineCore` with `T ∈ {Vec3, Scalar, Color}`, orthogonal sum-type `RenderNode` with `transform: Transform`, `RenderContent` & `PaintSource`, and orthogonal `Paint` component; D27/D30/D34/D41/D42) + computational operator graph (`Map`/`Gen`/`Solve`/`Fold`; D31) + separated discrete `EventLog` input stream (D42) + global read-only `AssetRef { uri, kind }` boundary (D27/D31).**

- No vectorcraft-style rigid Node tree: layers/groups/shapes are unified into recursive
  **`RenderNode`** components outside the DAG, and nesting is recursive `RenderContent::Scope { children }`
  composition (strictly separated from geometry leaves under D24/D34; [relations.md](relations.md));
- Document-level parameters (frame rate, color space, stage size) = component fields on the **root entity**;
- For the data skeleton see [line-model.md](line-model.md) §5.

Key differences from the existing projects:

| | vectorcraft / AniCraft | mo2d |
|---|---|---|
| Organization | rigid Node tree (Layer/Group container types) | flat ECS + recursive Render Tree (`RenderNode`) + orthogonal `Paint` + operator graph |
| Domain concepts | separate data types per concept (Path/Bone/Text/…) | 3 orthogonal ECS components (`LineCore`/`RenderNode`/`Paint`) + 2D Bidirectional Lenses |
| Behavior | feature code written separately per feature | 4 pure computational operators (`Map`/`Gen`/`Solve`/`Fold`) |

## 2. Layering (L0–L4)

| Layer | Responsibility | Notes |
|---|---|---|
| L0 geometry | line/node evaluation, Bézier flattening, hit testing | pure functions, no document concepts |
| L1 document | entity/component tables (purified `LineCore` strictly `T ∈ {Vec3, Scalar, Color}` with domain-orthogonal `CurveKernel`/`ChannelKernel` under D42/D44, orthogonal sum-type `RenderNode` with `transform: Transform` under D41 + `RenderContent` & `PaintSource`, orthogonal `Paint` via ordinary ECS composition, D16/D27/D30/D34/D41/D42/D44), operator graph (`Map`/`Gen`/`Solve`/`Fold`, D31; with D40 write/compile-time lossless algebraic canonicalization on `Map` `PureExpr` and D45 `Solve.targets`), separated discrete `EventLog` (D42), global read-only `AssetRef { uri, kind }` boundary (routed to `Paint`, `Gen`, `Fold`) | the document model proper |
| L2 evaluation engine | topological-order evaluation of the computational operator DAG, time sampling, dynamics integration (`Gen` in local 2D XY before `RenderNode.transform`, `Solve` as sole writer of constrained `LineCore.pos` via `Solve.targets` under D45, `Fold` `overlap`/hit-testing on world-`RenderNode.transform`-evaluated geometry projected to 2D XY under D41) | deterministic core; layered parallelism (pure forward evaluation signatures untouched by L4 inverse-drag resolution, D40/D43/D46) |
| L3 rendering and compute | CPU oracle reference renderer + GPU (wgpu/WebGPU), `Frame = Render(doc, tick, camera, lens_mask)` (D17), multiplicative `RenderNode.transform` ($M_{\text{world}} = M_{\text{parent}} \cdot M_{\text{local}}$, D41), rest-coordinate `Media` UV projection (D42), single `RenderNode.order` pre-order + `DepthFunc::LessEqual` (`<=`) pipeline & non-default `Scope` offscreen flattening barriers (D37, zero `is_3d`/`depthMode` switches) | variable-width-line triangle strips, closed-line fill tessellation, binding vertex blending, compute simulation / parallel evaluation |
| L4 interaction | command registry, stateless declarative semantic macros (D38: 4 orthogonal macro families expanding deterministically to `tx { intent, cmds }` with zero L1/L2/L3/AOT/`.mo2d` footprint), D40/D43/D46 Source-Manifold Intrinsic Lens Projection + L4 finite canonical affine inversion (only `sample(M, u)` or `a * sample(M, u) + b`, `|a| > ε`, `s' = (y' - b)/a` with zero other writable `Sample`s) and Read-Only + Jump Wire(s) locking (never a CAS), JSON command stream, MCP server, AI host | every operation is a command ([ai-interaction.md](ai-interaction.md)) |

### 2.1 The division of labor made concrete: AOT multi-target compilation + unified `PureExpr` & `GenKernel` (D20 / D31 / D36 / D39)

The boundary of "more capability to AI, engine focused on performance" lands in engineering as three items:

1. **A slimmer built-in hot-path kernel**: the engine keeps built-in implementations only for the
   **per-frame hot loop** — iterative constraints (`Solve`, the sole exclusive writer of constrained `LineCore.pos` via explicit `Solve.targets` under D45), causal stepping (`Fold`), unified `PureExpr`
   topology-preserving `Map` evaluation (with only 3 mathematical intrinsics `sample`, `box_xform`,
   `lbs_deform` plus `self.rest_pos`/`self.u`), collapsed 3-kernel local-2D-XY `Gen` (`Bool2D`,
   `Offset2D` with normalized `t ∈ [0, 1]` → `[u_min, u_max]` `width_profile`, `TextOutline` over `GeomSource::{Intervals, Derived}`, D39/D44), and L3
   rendering (including multiplicative `RenderNode.transform` under D41, rest-coordinate `Media` UV projection under D42, and continuous L3 sampling of `Paint` normalized-`[0, 1]` `width_profile`/`color_profile` and
   `FillSource::Gradient { kind, axis, ramp }` with zero L2 DAG execution, D36/D44); domain "features" (parametric
   basic shapes — circles/ellipses, rects/rounded rects, regular polygons, stars, grids — `track`,
   `oscillate`, `propagate`, `share`, `bind`, `transformBox`, framed scopes, polar rigs, auto-rigging,
   lip sync, and one-shot authoring retopology `visual-hull`/`loft`) are not separate kernel branches —
   they expand strictly at L4 through D38/D39 stateless declarative semantic macros (`Macro(intent_args, read_only_snapshot) -> tx { intent, cmds }` across
   the 4 minimal orthogonal families, reconciling idempotently via Upsert-by-deterministic-ID and
   vanishing before L1) or L4 authoring commands into standard `LineCore`/`RenderNode`/`Paint` + `Map`/`Solve`/`Fold` graphs
   stored as data (zero macro entities, zero macro components, zero AOT macro branches);
2. **Single `PureExpr` IR & L1 lossless algebraic canonicalization (zero predefined-enum vs. custom-AST split, zero secondary sandbox, D20 / D31 / D36 / D40–D43)**:
   instead of maintaining a three-layer stack (`JSON → Relation IR → Wasm sandbox cache`) or dual AOT
   lowering codepaths ("hardcoded enum branches + custom AST"), every `Map` operator body in `.mo2d`
   lives as a single capability-free **`PureExpr`** (arithmetic, trig, vector/color ops, `lerp`, `select`,
   read-only `self.rest_pos`/`self.u`, and only 3 mathematical intrinsics: `sample(manifold_id, u_expr)`,
   `box_xform(rest_box, curr_box) -> Transform` [D41], `lbs_deform(rest_bones, curr_bones, falloff, pos)` [D42]; zero pointers, zero IO, zero unbounded loops, zero dynamic allocation). Before
   persisting/validating `Map { target, expr }` or lowering for evaluation/AOT, **L1 runs a
   deterministic lossless algebraic canonicalization pass** (`1.0 * x -> x`, `x + 0.0 -> x`,
   `lerp(a, b, 0.0) -> a`, pure constant folding; D40 Cut 3) keeping `.mo2d` storage, `Query ECS`
   reads, and AOT deliverables minimal. `PureExpr` *is* the IR: complete read sets are extracted
   statically by AST traversal for DAG scheduling, `inval.rs`, and D40/D43/D46 Source-Manifold Intrinsic Lens
   Projection (while L4 resolves strictly the finite canonical affine normal form `sample(M, u)` or `a * sample(M, u) + b`, `|a| > ε` after L1 normalization, and locks everything outside that normal form as Read-Only + Jump Wire(s) under D43/D46 without ever expanding into a CAS or altering L2 forward-evaluation signatures), syntax itself guarantees
   safety (no secondary Wasm sandbox needed), and AI/humans can diff it directly; **AI generates →
   passes the determinism gate (byte-equal command replay) → only then stored**;
3. **The runtime never calls AI** (a veto, see [vision.md](vision.md) §6); offline playback and
   exported artifacts run with zero AI dependency.

### 2.1.1 AOT multi-target lowering, `GenCapMask` tree-shaking & Effect-as-Data (D20 / D21 / D31 / D33 / D35 / D36 / D39 / D40 / D41 / D42)

Because a `.mo2d` document is a **static typed dataflow graph** (`LineCore` + `RenderNode`/`Paint` +
`Map`/`Gen`/`Solve`/`Fold` + separated `EventLog`) with statically known `EntityId`s, DAG dependencies extracted statically from `Map` `PureExpr`s, capability-free single-IR `PureExpr` bodies (eliminating parallel enum-vs-AST lowering codepaths, D36; canonicalized losslessly at write/compile time under D40), a closed 3-variant `GenKernel` (`Bool2D`/`Offset2D`/`TextOutline`, zero dynamic reflection) yielding a compile-time capability mask **`GenCapMask ⊆ {BOOL_2D, OFFSET_2D, TEXT_OUTLINE}`** (D31/D33/D39), and dual-clock `FoldKernel::{Discrete, Integrate}` causal partitioning (D35), complexity
moves to **compile time (AOT)** rather than shipping a generic runtime + sandbox:

1. **Truth layer = `.mo2d` JSON** (1D manifolds + `RenderNode`/`Paint` + operators + `PureExpr` bodies + `EventLog`) —
   AI-readable, diffable, schema-validatable, byte-deterministic. Never replaced by binary Wasm
   (storing binary Wasm as the source format would destroy AI readability, canonical diff/hashing,
   DAG visibility, and field-level editing);
2. **AOT multi-target lowering & static dead-kernel tree-shaking (zero generic runtime in deliverables, D20 / D31 / D33 / D35 / D36 / D39 / D40 / D41 / D42)**: the AOT compiler
   statically validates, runs the D40 lossless algebraic canonicalization pass on `PureExpr`, unrolls the DAG, derives **`GenCapMask ⊆ {BOOL_2D, OFFSET_2D, TEXT_OUTLINE}`** by scanning all `Gen { kind: GenKernel }` nodes, lowers every `Map { target, expr: PureExpr }` through **one unified path** (inlining `PureExpr` + `sample`/`box_xform`/`lbs_deform` over closed static `EntityId` / SoA layouts and `self.rest_pos`/`self.u`), isolates variable-length `Gen` geometry kernels emitting non-addressable `DerivedPaths`, separates `FoldKernel::Discrete` from uncoupled 240 Hz `FoldKernel::Integrate` loops, and lowers directly to target
   artifacts:
   - **`--target svg`**: evaluates at a given `tick` via the CPU Oracle (or lowers canonicalized single-track `sample(track_id, tick)` `Map`s to declarative SVG/CSS
     animation) and bakes the `RenderNode` tree (incl. composited `RenderNode.transform`) + `Paint` (incl. normalized `t ∈ [0, 1]` `width_profile`/`color_profile`, rest-coord `Media` UV, and `FillSource::Gradient { kind, axis, ramp }`) + all `Gen` / `Slice`-materialized `DerivedPaths` directly into standard `<path d="...">` inside `.svg` (zero JS,
     zero runtime footprint);
   - **`--target wgsl`**: translates and inlines unified `Map` `PureExpr`s (incl. whole-column updates via `self.rest_pos`/`self.u`) and uncoupled `FoldKernel::Integrate` 240 Hz Verlet/particle numeric SoA loops directly into WGSL Compute/Vertex
     shaders and packs `LineCore` / `SigmaSlot` into static SoA storage buffers while L3 vertex/fragment shaders compose `RenderNode.transform` ($O(1)$ per subtree) and sample `Paint` profile/gradient `LineCore`s & rest-coord `Media` UVs directly (pure GPU execution with zero dynamic allocation and zero runtime entity minting; variable-length `Gen` and `Slice`-time `particles` `DerivedPaths` materialization run on CPU Oracle, `--target wasm`, or a dedicated GPU pre-pass);
   - **`--target wasm`**: specializes the document's `FoldKernel::{Discrete, Integrate}` causal slots, `Solve` iterations, `Slice` `DerivedPaths` materializers, and
     unified `Map` `PureExpr` expressions into a standalone `.wasm` module exporting minimal `step(dt, event)` /
     `render()`, and performs **static dead-kernel tree-shaking guided by `GenCapMask`** (D39): pure keyframe/rigged/physics animations (`GenCapMask == ∅`) **100% strip** 2D polygon clippers, offset expanders, and TTF/OTF font parsers for ultra-minimal `.wasm` size; documents using only `Bool2D`/`Offset2D` link zero font table parser — pure compiled math with **no embedded mo2d parser or secondary sandbox**;
3. **Authoring preview = zero-dependency CPU Oracle**: during live editing/dragging, the native
   Rust CPU Oracle evaluates unified `PureExpr`, `Gen` 2D topology kernels (`Bool2D`/`Offset2D`/`TextOutline`), and `Solve`/`Fold` directly with zero compile latency
   and serves as the byte-determinism golden reference (`demo/frozen.json`) for all AOT backends;
4. **Real-world side effects = Effect-as-Data (`Functional Core, Imperative Shell`, D21 / D35 / D42)**:
   executing IO is impure, but **describing a side-effect intent as pure data is 100% pure**.
   `Fold` upgrades to:

   ```text
   Fold: (CausalStore_t, dt, EventLog) → (CausalStore_{t+1}, Effects[])
   ```

   Under **D35 / D42**, `FoldKernel::Discrete` is the **sole operator variant allowed to emit `Effects[]`** (`FoldKernel::Integrate` emits zero `Effects[]`). Operators never perform IO directly; they only emit structured pure-data intents (e.g.,
   `Effect { kind: "http.post" | "audio.play" | "gpio.write", ... }`). External **Host Effect
   Handlers** (browser JS, native host, or a Mock/Log Handler during authoring & frozen-gate tests)
   execute whitelisted real-world effects and feed async responses back as `(tick, seq, Event)` entries appended to the document's **`EventLog`** input stream. Both rendered pixels and the emitted `Effects[]` sequence remain 100%
   byte-deterministic, undoable, and sandbox-free.

The optional s-expr writing sugar (KiCad-style tagged nodes, version+generator header, per-key
tolerant parsing, comments live in the sugar only) compiles to the same `.mo2d` JSON truth.

### 2.2 Component storage and declarative scheduling (ECS as the single truth layer)

**Target architecture**: the bootstrapped ECS is the **single truth layer** — entities + components
+ relations — with a component projector producing the human 2D line view ([vision.md](vision.md)
§0, [line-projection.md](line-projection.md) §2). The current engine v1 is a historical MVP: a flat
`lines + relations` document with relation-specific fields. It is not a competing model: convergence
is an explicit format migration v1 → v2/ECS ([file-format.md](file-format.md) §2), after which the
command protocol, relation graph and document all address the same entity/component truth; old v1
documents stay readable forever through the MIGRATIONS chain.

- **Component columns (SoA)**: width/color/zOrder/transform/velocity become per-type column tables — retiring the
  fat-AoS `Node` (~96 B/evaluated node) debt flagged in the WASM assessment, and making GPU uploads naturally SoA;
- **Relation = declared access set + pure function**: `relation bind { read: Bone.WorldXform, write: Node.Position }`
  — the scheduler derives topological order, intra-layer parallelism, and invalidation from declarations
  (Bevy-style scheduling; relations.md §2.1's "declared effects" is this);
- **Change detection replaces reverse-dependency bookkeeping (D36 / D44)**: per-column version counters; operators subscribe to
  columns statically extracted from `PureExpr` / `Gen` / `Solve` / `Fold` (`inval.rs` keeps its behavior, gains a simpler model); for L3-sampled `Paint` profiles (`width_profile`, `color_profile`) and `FillSource::Gradient { kind, axis, ramp }`, `inval.rs` establishes pure invalidation edges (*profile `LineCore` or either gradient `axis`/`ramp` `LineCore` change → mark referencing `RenderNode` render-dirty*) with **zero L2 DAG execution**;
- **Dynamic-relation state becomes explicit partitioned ECS slots (`CausalStore = BTreeMap<EntityId, SigmaSlot>`, D35)**: velocity/Verlet/particle SoA (`ParticlePool`) and discrete channels (`Discrete`) live in per-`Fold`-entity `SigmaSlot` columns; checkpoints `(tick, σ_e)` settle per causal connected component;
- **Zero dependencies, hand-rolled**: no bevy/flecs — at 10–100k rows, sorted SoA tables + version counters suffice
  (AGENTS CPU-oracle rule); deterministic iteration (sorted entity ids), deterministic merge order — all
  frozen-gate-tested;
- **Unknown-key passthrough decoupled from SoA truth columns (D25)**: in v2/ECS, foreign
  unknown keys live in a sparse wire-codec side-table keyed by `(EntityId, Component, u?)` rather
  than bloating hot SoA truth components; similarly, compact wire omissions (`"u"` omission, empty
  optional arrays, default values) live strictly inside `format.rs` (zero `Option` sentinels or lazy
  normalization passes in `LineCore` / ECS components);
- **Rollout (each step passes 47+ tests and the frozen gate)**: ①scalar columns first (zOrder/width/opacity);
  ②bind/track rewritten as query+function templates; ③inval.rs re-implemented as change detection; ④fat Node retired.

**`LineCore` (`Manifold<Domain, T>`) is the single unified typed continuous 1D manifold component (D14 / D22 / D25 / D26 / D42 / D44)** (owner 2026-11-23 + 2026-12-04 GPU
scope + 2026-12-14 D14/D22/D25/D26 + D42 + D44): there is no ontological split between "geometry lines" and "control lines",
and no conflation of independent coordinate `u: i64` with dependent knot payload, nor any wire byte-saving
leak into the truth model. Every continuous ordered knot
sequence (outlines/bones/transform boxes/B5 explicit warp grids as `Manifold<Space(Open|Loop), Vec3>` with `z = 0` for 2D planar grids, tracks as `Manifold<Time, T>` with `T ∈ {Vec3, Scalar, Color}`,
gradient axes as 2-knot `Manifold<Space(Open), Vec3>`, gradient color ramps as `Manifold<Space(Open), Color>`, and 1D paint profiles as `Manifold<Space(Open), Scalar|Color>`) is an entity carrying the same typed `LineCore` /
`Manifold<Domain, T>` component `{domain ∈ {Space(Open), Space(Loop), Time}, knots(strictly monotone unique u: i64 ↦ payload: T), kernels(CurveKernel | ChannelKernel)}` with `T ∈ {Vec3, Scalar, Color}` strictly narrowed under D42/D44 (zero `Vec2` exceptions; domain-orthogonal `CurveKernel::{Linear, CubicBezierSpace}` on `Manifold<Space, Vec3>` forbidding `Step` on spatial curves, and `ChannelKernel::{Step, Linear, EaseBezier}` on `Manifold<Time, T>` / `Manifold<Space, Scalar|Color>`; retiring
`NodePos::Tick`, `Node.value`, per-knot handles, render-only `segs.visible`, `closed` on `Time`, and separating discrete same-`tick`-capable **`EventLog = [(tick: i64, seq: u32, Event)]`** out of `LineCore` under D22/D26/D42; `u: i64` is always concrete in memory under D25); whether it renders
as painted geometry (`RenderNode` oriented intervals + `Paint`), is sampled continuously at L3 by `Paint` (`width_profile`/`color_profile` over normalized `t ∈ [0, 1]` → `[u_min, u_max]` / `FillSource::Gradient { kind, axis, ramp }`, D36/D44), or acts as a DAG operator input (`Map`/`Gen`/`Solve`/`Fold`, with `Solve` acting as sole writer of constrained `LineCore.pos` via `Solve.targets` under D45) is determined
purely by attached components and operators, never by entity subclasses. Consequences:

- **Universal manifold functions apply to all `LineCore` entities**: hit test, bounds, spatial
  index, tessellation, export, upload — systems querying `LineCore` only, no per-type dispatch;
- **Domain tags are mandatory precision** (stage / time / UV): track manifolds live in the time
  domain, mesh manifolds in UV; functions apply per matching domain (hit-testing is a stage-domain
  function);
- **Set geometry is derived**: a scope `RenderNode`'s bounds = a read-only **Bidirectional Lens** over members
  transformed by accumulated `RenderNode.transform` (lazy/cached, not stored, outside the canonical hash) — it is not the transform box,
  which is a stored 1D manifold driving `(scope_id, RenderNode, transform)` via `box_xform(rest_box, curr_box) -> Transform` in $O(1)$ without mutating descendant `LineCore` knots (D24/D30/D41; v1: `group` relation;
  dragging the box drives the subtree's frame, whereas deriving the box from member bounds would be a cycle;
  `RenderNode` itself remains non-DAG unless its `transform` is a `Map` write target); see [line-projection.md](line-projection.md) §1;
- **Every other entity reaches the stage through Bidirectional Lenses**: render nodes (`RenderNode`, D12/D24/D27/D30/D33/D34/D37/D41
  orthogonal sum-type Render Tree node: `{ transform: Transform, content: RenderContent, order, clip?, visible, opacity, blend }`, where `transform: Transform` is the affine/rigid `Vec3` frame monoid composing $M_{\text{world}} = M_{\text{parent}} \cdot M_{\text{local}}$ down the Render Tree, mutually exclusive `RenderContent` ∈ `{ Scope { children }, Intervals { intervals, fill_rule, paint: PaintSource }, Derived { producer, fill_rule, paint: PaintSource } }`, and explicit `PaintSource` ∈ `{ SelfPaint, Shared(EntityId), ClipOnly }` — pure `Scope` forbids geometry, default `Scope` joins global `(z, order)` while non-default `Scope` flattens offscreen as an isolation barrier under D37, `SelfPaint` requires `(self, Paint)` in `validate` without silent mask fallback, `Derived` consumes a whole non-addressable `DerivedPaths` stream emitted by `Gen`/`Fold(particles)`, v1 aliases `zOrder` + `paintRef`, zero non-visual assets), separated `EventLog` entries (timestamped discrete facts), orthogonal `Paint`
  components/shared entities (D30/D34/D42: `(self, Paint)` via `PaintSource::SelfPaint` or shared entity via `PaintSource::Shared(EntityId)`, with topology-invariant rest-coordinate `Media` UV projection;
  replacing copy-on-apply style templates in v2/ECS) and bootstrapped registry entries (metadata, incl. virtual `mo2d/boundary/AssetRef`, `mo2d/stream/DerivedPaths`, `mo2d/validator/static-addressing`
  & `query_doc(kind="assets"|"derivedStreams")` for out-of-document payloads and derived geometry streams) have their own shapes; the
  **Bidirectional Lens** protocol maps any component shape to a 2D mo2d primitive
  ([line-projection.md](line-projection.md) §2–3). The stage therefore never "reads LineCore only":
  it reads the component world through lenses. The unified-geometry dividend belongs to the
  **render layer** (§3), where 1D manifolds and visible Bidirectional Lenses flatten into one
  segment/curve/shape buffer; `LineCore` must not be forced onto non-manifold entities.

Owner-validated via an independent ComfyUI re-derivation (2026-11-28 — entities = lines/groups/payloads,
components = parameters, systems = relation evaluation; see [log.md](log.md)).


### 2.2.1 Static-Schema Virtual Query View (D13 / D19; design only, not implemented)

**Status: design only — not implemented.** The engine today has no `LineCore` ECS bundle or
full `Query ECS` metadata channel yet (verified: no such identifiers in `engine/src` or
`engine/tests`). Originally drafted as an imperative startup command-script replay under D13
(2026-12-01), **D19 (2026-12-14)** simplifies the mechanism to a **static-schema virtual `Query ECS`
view** while preserving 100% of the flecs "internals are queryable" payoff. The read channel lands
before C1 in two steps (§2.3) — a C1 prerequisite.

**Why static-schema virtual projection beats imperative bootstrap replay**: flecs needs a C
runtime `bootstrap.c` because C lacks compile-time self-describing schemas. In Rust, mo2d's core
components (`LineCore`/`RenderNode`/`Paint`), computational operators (`Map`/`Gen`/`Solve`/`Fold`),
built-in fill kinds, and validator rules are already completely fixed at compile time — and D13
already requires that built-in `mo2d/*` metadata be read-only, never persisted to `.mo2d`, and
never drift from native Rust execution. Materializing them via a startup command script would add
four layers of accidental defense code (bootstrap script maintenance, read-only write guards,
persistence filters, and default stage-hide filters) to simulate static reflection.

Instead, **the `Query ECS` interface projects Rust's compile-time static registry directly as a
virtual read-only `mo2d/*` view**:

| Layer | What it covers | Lifecycle & mutability |
|---|---|---|
| **Engine built-in static schema (`mo2d/*` virtual view)** | component schemas (`LineCore`, `RenderNode` / `RenderContent` / `PaintSource`, `Paint`), asset boundary (`mo2d/boundary/AssetRef`), non-addressable stream (`mo2d/stream/DerivedPaths`), validator rule (`mo2d/validator/static-addressing`), operator signatures (`Map`/`Gen`/`Solve`/`Fold`, with `mo2d/operator/Gen` exposing the closed 3-variant `GenKernel::{Bool2D, Offset2D, TextOutline}` schemas & AOT `GenCapMask` static-linking tags, D39), L4 macro parameter schemas & expansion contracts (`mo2d/macro/*`, D38), core validator rules, built-in fill kinds, core namespaces | **compile-time static Rust registry exposed on demand as a virtual read-only `mo2d/*` view via `Query ECS` (D19/D27/D30/D31/D33/D34/D38/D39)** — zero startup script replay, zero runtime ECS memory, zero L1/L2 DAG or AOT footprint for L4 macros, impossible to mutate or leak into `.mo2d` or the default stage, and 100% immune to metadata-vs-execution drift |
| **User/AI extension entities** | custom `Map { target, expr: PureExpr }` operators (authored directly or expanded from L4 macros, C1/D36), shared `Paint` entities (v1 `styles` + `style.set`, D27), scene content, parametric intent controllers, user-defined fill kinds | **mutable & persisted with the document** as ordinary ECS entities; composite multi-step edits group under a generic atomic transaction envelope `tx { intent, cmds }` (single undo boundary, retiring ad-hoc `@undo` hacks) |
| **Native seed (never self-hosts)** | Tick clock, SoA storage, DAG scheduler, command dispatch, JSON parse, tessellation/rasterizer, skinning math, GPU backend | pure native Rust; external media, fonts, and audio stay outside ECS behind the global read-only `AssetRef { uri, kind }` boundary (`query_doc(kind="assets")`) |

**The structural guarantee behind 查改一体**: the stage view is a **Bidirectional Lens projection,
not shadow state** — every frame projects document entities through lenses gated by `lens_mask`
(D17); edits dispatch commands (component writes); view = data read, edit = data write, so no
sync divergence can exist.

**The anti-抽卡 chain** (why the AI never re-rolls): AI edits are component writes via commands
(small, structured, reviewable) → deterministic → gates verify → humans fine-tune through the
stage view. Only the AI's *initial proposal* is generative; render, replay, and edits are
deterministic.

**Payoff (the C1 prerequisite)**: the static-schema virtual view is **self-describing** — every
built-in component, operator signature (declared read/write sets + parameter schema), L4 macro schema
and expansion contract (`mo2d/macro/*`, D38), fill kind,
and validator rule is readable under `mo2d/*` through **one `Query ECS` call**, alongside mutable
user/AI extensions in the same query namespace. This delivers the exact flecs payoff ("internals
are queryable") as the safety precondition for C1 with zero runtime bootstrap overhead.

### 2.3 Query ECS — the AI's first-class read channel

`apply` / `list` / `screenshot` make the AI a writer and a renderer; a first-class reader needs
**direct queries over the live ECS world** — by entity, by component, by operator — seamlessly
unifying document entities with the **virtual static-schema `mo2d/*` metadata view** (component
schemas, operator registry, L4 `mo2d/macro/*` schemas, validator rules, fill kinds; D19/D38). The AI's stage view is exactly the
human's 2D stage view: both read the same world through their native interface (2D lenses for the
human, structured queries for the AI). Nothing extra is stored: queries read the same truth the
render pipeline reads plus compile-time Rust schemas.

**Sequencing — the read channel lands before C1, in two steps** (§2.2.1's payoff is C1's safety
precondition, so a channel that only exists *after* C1 would be circular):

1. **Near term, on the v1 model**: add read-only MCP document-query tools — entities / lines /
   relations / node states — so the AI closes the read–edit–view loop without waiting for ECS;
2. **With ECS and the static-schema virtual registry**: the same channel upgrades naturally to full
   **Query ECS** (including the virtual `mo2d/*` metadata view), the complete form of C1's
   prerequisite.

C1 therefore depends on step ①, never on a read channel that only appears after C1
([roadmap.md](roadmap.md) Phase C).

```text
query  { entities: by-component / by-relation / by-id / by-namespace }
       → component values, declared read/write sets, relation wiring, registry entries
```

**Unified attribute addressing (target architecture, D18 / D33)**: `Map`, `Gen`, `Solve`, `Fold`,
the command protocol and Query ECS all address a value with the pure tuple
**`(EntityId, Component, FieldPath?, u?)`** — e.g. `(shape_a, RenderNode, opacity)`,
`(shape_a, Paint, fillColor.h)`, `(arm_line, LineCore, pos, 4294967296)`. Knots stay dense in
`LineCore` SoA arrays indexed by their 1D monotone integer coordinate `u: i64` (zero per-knot
entity overhead, zero dual-state `Anchor` promotion), so array slots never leak into protocol or
operator addresses. Under **D33**, `EntityId`s are strictly static (created and deleted exclusively by L4 `Command`s); variable-length `Gen` and `Fold(particles)` outputs are non-addressable **`DerivedPaths`** Geometry Streams whose interiors cannot be targeted by `(EntityId, Component, FieldPath?, u?)` (`validate.rs` enforces this static closure via `mo2d/validator/static-addressing`). Every operator declares its read/write addresses in one syntax, so any
component field or manifold knot — including non-spatial attributes — can be a linkage endpoint,
keyframed on a track line, or read by a query ([relations.md](relations.md) §0.1,
[line-projection.md](line-projection.md) §2). The v1 command vocabulary accepts legacy `anchor`
names and integer slots during the v1 → v2/ECS transition (§2.2).

## 3. GPU strategy (dedicated section)

owner: "线和线关系其实就可以最大化地利用 GPU,概念契合,提高性能。"

*("Lines and line relations can in fact maximize GPU utilization — the concepts fit, and performance improves.")*

**Core argument: conceptual unification ⇒ isomorphic data ⇒ maximized GPU throughput.**

**Scope (2026-12-04, owner: "GPU 论证缩范围")**: this argument holds for the **render layer** —
geometry lines, control lines, and the projection lines currently displayed on the stage flatten
into one segment/curve buffer and go through one instanced pipeline. It does **not** apply to
storage or evaluation: under "everything is an entity" the document splits into component tables
(archetype/SoA), and shapes/events/styles/registry entries have their own component shapes;
nothing forces them into a single `LineCore` struct. See [line-projection.md](line-projection.md) §5.

1. **Unified data layout**: node-level attributes = SoA arrays (one array each for positions/widths/colors/values),
   directly mapped to vertex attributes/storage buffers, uploading the whole scene at once;
2. **Rendering (`RenderNode.transform` + `order` pre-order + `DepthFunc::LessEqual` + `Scope` flattening barrier, D37 / D41)**: variable-width lines → unified triangle-strip expansion; closed lines → fill tessellation;
   isomorphic data = very few draw calls, zero pipeline-state switching (versus traditional software toggling
   back and forth among heterogeneous bitmap/vector/text objects). Under **D41**, ancestor `RenderNode.transform` composes multiplicatively ($M_{\text{world}} = M_{\text{parent}} \cdot M_{\text{local}}$) in GPU vertex/matrix uniforms, shifting entire subtrees in $O(1)$ without dirtying descendant `LineCore` vertex buffers. Under **D37**, the single render pipeline has **zero `is_3d` / `depthMode` mode switches**: primitives are always submitted in deterministic `RenderNode.order` pre-order traversal with fixed **`DepthFunc::LessEqual` (`<=`)** (`z ≡ 0` evaluates `0 <= 0` as classical 2D painter's order; coplanar `z₁ == z₂` breaks ties deterministically by `order` with zero extra sort keys and zero Z-fighting; true 3D `z₁ ≠ z₂` preserves D6 occlusion), translucent/blended primitives (`opacity < 1.0` or `blend ≠ Normal`) disable `DepthWrite` while keeping `DepthTest = LessEqual` and blend strictly in `order` pre-order (no OIT or dynamic polygon splitting), and any non-default `Scope` (`opacity < 1.0 || blend ≠ Normal || clip.is_some()`) acts as an **offscreen flattening isolation barrier** (aligned with W3C Stacking Context) before compositing back at its own `order`;
3. **Evaluation**: the DAG is evaluated in parallel by layers — independent `Map { target, expr: PureExpr }` operators within the same
   layer run in parallel (`Map` & `Solve` in native `Vec3`, with upstream drivers writing `Solve.targets` so `Solve` stays the sole writer of constrained `LineCore.pos` under D45, while `Gen` executes strictly in local 2D XY before ancestor `RenderNode.transform`, and `Fold` `overlap`/hit-testing evaluates geometry transformed by accumulated world `RenderNode.transform` projected strictly onto 2D XY under D11/D37/D41); whole-column `Map` updates (`self.rest_pos` / `self.u`) execute as parallel per-knot SIMD / WGSL Compute passes (D36);
4. **Simulation**: particles = numeric SoA (`SigmaSlot::ParticlePool`) integrated on 240 Hz WGSL Compute via `FoldKernel::Integrate` (when uncoupled from cross-clock `overlap`), then lazily projected by `Slice` into directed-segment `DerivedPaths` for instanced rendering; springs/constraints = PBD-style parallel solving;
5. **Skinning/mesh deformation**: binding = vertex blending (`lbs_deform(rest_bones, curr_bones, falloff, pos)` inside `PureExpr`, D42), which the GPU vertex/compute stage is naturally good at.

**Dual-track discipline** (CPU oracle as deterministic truth + wgpu accelerator):
the CPU oracle renderer/evaluator is the **deterministic source of truth**, and the GPU implementation =
an accelerator; the two outputs must be identical (a per-pixel/per-value gate, including `RenderNode.order` pre-order + `DepthFunc::LessEqual` tie-breaking and non-default `Scope` offscreen flattening under D37). In the MVP phase we start on
CPU while the SoA layout keeps the GPU path open (see [mvp.md](mvp.md) §3, key boundaries and trade-offs).

### 3.1 External reference: BUI's performance design (assessed 2026-11-11 after the owner asked)

The high-performance design of [BUI](https://github.com/ppmpretham/BUI) (a C library decoupled from Blender's
UI, GPL-3.0) is highly isomorphic to mo2d's; five points of **clean-room borrowing**[^bui]:

1. **Damage rendering**: a change marks only its own rectangle dirty (merge cap of 24);
   sleeps when nothing is dirty (0% CPU when idle); the CPU rasterizer compares 64×32 tiles against the
   previous frame, and only damaged tiles go to screen — mo2d's editing-viewport presentation layer follows
   this; **the evaluation-side analogue = reverse-dependency invalidation of the DAG**:
   a parameter change recomputes only the dependent subgraph (BUI's single-node signal update is the same idea,
   "parameter = signal"), while a `Paint` profile or `FillSource::Gradient { kind, axis, ramp }` (`axis`/`ramp`) `LineCore` edit marks only referencing `RenderNode`s render-dirty in `inval.rs` with zero L2 DAG work (D36/D44);
2. **Instanced uber-shader**: each primitive = one 128-byte instance of a single shader, and a whole frame
   needs only a few instanced draw calls — the **concrete implementation shape** of "everything is lines ⇒
   isomorphic data ⇒ few draw calls": segment/node patches = instances, fitting the SoA layout exactly;
3. **Same pixels from two renderers**: the CPU rasterizer and the GPU shader evaluate the **same formula**;
   parity gate (out of 172,800 pixels only 10 differ by >3/255) — proof of feasibility for the dual-track
   discipline and the acceptance-gate form (a pixel-threshold parity gate);
4. **Zero rendering when idle + animations run only while something moves (paced by the display) + a headless
   virtual clock stepping animation precisely** — the primitive for mo2d's deterministic playback / regression
   testing (headless, reproducible frame by frame);
5. **Images decoded at drawn size, decoded off-thread, cached under a memory budget (default 256 MiB), decoding
   cancelled when off-screen** — a management reference for mo2d's media payloads (bitmap mesh textures).

**Limitations**: GPL-3.0 (Blender-derived code) — borrow the design ideas only, **do not reference the
implementation** (avoiding license contagion, keeping the MIT/Apache lean); GPU backends are only D3D11/GL3.3
(no Metal/WebGPU) — the instancing pattern can be carried over to wgpu/WebGPU but the code cannot; BUI is a
widget-level UI toolkit, and mo2d's "stage as interface" has no use for its widget tree/layout/CSS bulk.

### 3.2 Streaming rendering

Streaming rendering is not a new feature — it **monetizes a property the engine already has**:
evaluation is a pure function `tick → frame`, i.e. a sequence that can be exposed as a **lazy
frame stream** (pull-based iterator). Benefits:

1. **Experience**: first frame without waiting (open huge projects progressively); **AI iteration
   loop gets cheaper verification** (stream back a coarse frame of the affected region first —
   generation-expensive / verification-cheap, exactly the division-of-labor iron law); export as a
   background stream (progress = frames emitted; pausable/resumable — determinism guarantees the
   resume point);
2. **Architecture fit**: complements damage rendering orthogonally — damage = **spatial** increment
   (dirty regions only), streaming = **temporal** increment (next frame only) ⇒ space-time
   incremental rendering; playback / scrub / export share **one frame stream**, consumed at
   different rates — the same stream replayed is the same output (determinism reinforced);
3. **Remote clients of "display = edit" (§1.5)**: a frame stream over WebSocket lets the stage run
   in a browser while the engine stays local (or vice versa) — the natural precursor of C6 (wasm
   stage); MCP `screenshot` generalizes into "pull a frame from the stream";
4. **Engineering**: O(1) memory for export (14,400-frame 4K jobs don't accumulate); pure-function
   frames allow partitioned parallel rendering across tick ranges **without locks — except dynamic
   relations (simulation) whose integrated state makes their segment order-dependent (sequential,
   or checkpointed)**; two stream kinds, each in its place — **pixel streams** for export/recording,
   **display-list streams** (vector draw commands — lines again! an order of magnitude lighter,
   client-side scalable) for remote stages.

**Format impact: zero — three existing choices have already
paid for it**: integer Ticks (any frame re-evaluates independently; scrub/seek without drift),
byte-level determinism (resuming a stream = replaying it), and the JSON-head + tail-BLOB
offset/length layout (a static server + HTTP Range requests fetch the head first and BLOBs on
demand — progressive open); the project-directory form (B7) adds file-granularity lazy loading.
The runtime keeps a **component-scoped incremental evaluation cursor `EvalCursor { component_id, tick, σ_e, docHash }` + periodic
per-component causal-state checkpoints `(tick, σ_e)` (D35)** as a standard mechanism: forward playback folds
incrementally in O(Δt), while seeking backward or undoing an event at `t_e` invalidates only
checkpoints at `tick ≥ t_e` within affected causal components (never evicting unrelated physics/particle snapshots) and resumes from the nearest prior snapshot (byte-identical to
`Fold(0 → t)`). Any optional serialized checkpoint cache section stays derived, regenerable,
ignorable by readers, and **excluded from the canonical hash** (same class as preview).

**Principle & flow**: on open, parse only the
JSON head (BLOBs fetched lazily) → **the frame stream = a lazy iterator (pull-based)**:
(1) causal fold `CausalStore(t) = Fold(0 → t)` over the dual-clock hybrid schedule (0 steps on pure static/keyframe
docs; discrete event/`timePoint` ticks in `FoldKernel::Discrete`, 240 Hz substeps in `FoldKernel::Integrate`, and 240 Hz lockstep over minimal `Cone({A, B})` only when a `Discrete` kernel subscribes to `overlap(A, B)` over an `Integrate` upstream — uncoupled `Integrate` batches asynchronously or on WGSL Compute) → (2) full-frame slice `Slice(doc, CausalStore(t), t, All)` in topological order, lazily materializing surviving `ParticlePool` slots into `DerivedPaths`
(invalidation check: diff against the last frame, emit the cached frame when unchanged) →
(3) this frame's geometry → (4) render encoding (SoA instance stream; double buffering:
encode frame n+1 while the GPU draws frame n) → (5) output adaptation (pixel stream →
export/recording/AI frame checks; display-list stream → remote stage over WebSocket,
downstream). **Five principles**: pull model (nothing pulled, nothing evaluated — idle at
0% CPU); one stream of truth (playback/scrub/export/AI verification/remote stage all drink
the same stream); space-time increment (temporal × spatial — `inval.rs` + the stage render
cache are exactly the stream's cache layer); double-buffered pipeline; two seek paths
(pure static/keyframe docs slice any tick in O(1), stateful docs fold affected causal components from tick 0 or a
`(tick, σ_e)` checkpoint).
The remote variant is bidirectional: commands upstream, frames downstream.

Placement: Phase A untouched; it lands at the B2 × C6 junction (B2 supplies spatial increment,
C6 the transport; streaming is the third, temporal piece).

### 3.3 Event-driven & dynamic causal evaluation (`Slice ∘ Fold`, D35)

The landscape survey's minimal interactive model (`pose = f(params)`,
`params = g(inputs, time, physics)`; landscape F11) plus the owner's novice vision make
in-file interactivity essential. The engine unifies event folding and dynamic simulation under a
single pull-based composition `Frame(t) = Slice(doc, Fold(0 → t), t, All)`:

- **Evaluation decomposes cleanly into per-entity partitioned `Fold` + lazy `Slice` (D35)** — `Fold(0 → tick)`
  advances the per-`Fold`-entity partitioned ECS store `CausalStore = BTreeMap<EntityId, SigmaSlot>`
  (`Discrete`, `VerletChain`, `ParticlePool` numeric SoA only) via `FoldKernel::{Discrete, Integrate}`
  (keeping `Discrete` sparse and sole emitter of `Effects[]`, and `Integrate` pure 240 Hz numeric
  with zero path geometry), and `Slice(doc, CausalStore(tick), tick, All)` projects `CausalStore(tick)`
  through the stateless topological DAG while lazily materializing surviving `ParticlePool` slots into
  non-addressable `DerivedPaths` once at `tick` ([relations.md](relations.md) §4, §1.2). Partial queries
  during substeps or hit tests fold only `Fold` slots inside `Cone(Q)` and slice only the minimal upstream
  dependency cone `Cone(Q)`, so arbitrary chains (`track`/`oscillate`/`respond` → `constraint` →
  `bind`/`group` → `sim` → `bind` → `sim` → `particles`) and moving colliders compose at every substep
  without touching unrelated meshes or components. An empty `EventLog` reduces identically to pure
  time-driven `f(doc, tick)` — **every existing gate and frozen hash is untouched**;
- **One evaluation schedule (respecified 2026-12-05)**: every engine-internal relation is a
  pure function inside `f(doc, tick, EventLog_{≤t})` — deterministic, no AI, no neighbouring-frame
  reads (the one-vote veto). AI analysis such as reference-video → white-model is an
  **authoring-time toolchain / command producer**: it emits commands into the document; it is
  not a relation ([reference-derive.md](reference-derive.md) §3);
- **Events are reversible commands on a separated `EventLog` stream (D42)**: `event.fire` enters the registry
  and the command history (appending deterministic `(tick: i64, seq: u32, Event)` entries to `EventLog = [(tick, seq, Event)]`, rather than forcing discrete multi-same-`tick` events into continuous `LineCore`) —
  replay includes behavior, and because `f(doc, tick, EventLog_{≤t})` is pure, `event.fire` carries
  an exact inverse command (a mis-tap undoes cleanly; `event.delete` / `event.clear` edit or clear
  `EventLog` to reset interaction history with no modal reset button);
- **State machines & causal surface hit-testing**: a state machine is a discrete parameter (step
  interpolation, im=3 — the Moho `INTERP_STEP` code) + guarded respond relations; a listener is a
  respond relation on a target line. At each event `e` (in `(tick, seq)` order), surface hit tests
  (on geometry transformed by accumulated world `RenderNode.transform` projected onto 2D XY under D41: closed filled polygons `closed && fillOn` via 2D even-odd interior containment; flattened Bézier
  and straight strokes within `max(radius, halfStrokeWidth)`) and guards (reading `gesture/*`,
  arbitrary track lines, or evaluated geometric widths) evaluate against the **strictly prior
  causal state `CausalStore(e⁻)`** before transitioning `σ_e(e⁻) → σ_e(e⁺)` — cycle-free with zero
  one-frame lag. `overlap(A, B)` tests 2D surface intersection on world-`RenderNode.transform`-evaluated geometry projected onto 2D XY (D41), joining the 240 Hz
  causal lockstep over minimal `Cone({A, B})` **only** when a `FoldKernel::Discrete` explicitly subscribes
  to an `overlap(A, B)` whose upstream contains an `Integrate` (or continuous position) entity;
- **Single-writer discipline holds**: a respond relation is a *conditional* writer; its action
  target (line+attr) must not be claimed by any unconditional writer (validator-enforced);
  the composition pattern is "respond writes a dedicated control channel, time-driven
  relations consume it";
- **Component-scoped cursor, checkpoints & local state clock (D35; *engine
  implementation pending*)**: the runtime maintains a derived per-component incremental cursor
  `EvalCursor { component_id, tick, σ_e, docHash }` + periodic `(tick, σ_e)` checkpoints (excluded
  from the canonical hash), turning forward playback into `O(Δt)` incremental folding and bounding
  rewind/undo at `t_e` to invalidating only `tick ≥ t_e` snapshots in affected causal connected
  components (never invalidating unrelated physics/particle snapshots; byte-identical to `Fold(0 → tick)`).
  Each `SigmaSlot::Discrete` also records its channel's last transition tick `entered_at`, so `track` /
  `oscillate` can select `clock: global | state(channel)` and sample at `t_local = tick - slot.entered_at`
  inside pure `Slice ∘ Fold`;
- **Stage & player host**: the tap gesture joins draw/drag/connect/scrub as the **fifth operation**
  (MVP D8 — still zero buttons, zero panels, every gesture a command), disambiguated by playhead
  motion: paused tap selects for inspection (zero document write), playing tap fires
  `event.fire` at the current tick. Authoring/debugging (default save) retains the full reversible
  `EventLog`; a long-running viewer-only player (`--no-save`) runs the identical single truth
  and `Slice ∘ Fold` evaluator in memory with optional **component-scoped rolling horizon compaction**
  (folding settled events `t < t_horizon` per causal component into base snapshots `σ_base` and
  trimming old `EventLog` records while keeping unpaired `press` entries for hold detection) for `O(1)`
  memory, never splitting a shadow `session.event` state → the N3 gate ("tap it and it jumps" with
  no AI, no code) replays through the same command stream;
- **Gesture timelines are projections of `EventLog` (C8 — line-model §0 statement,
  relations §1.2, [decisions.md](decisions.md) D10, D42; respecified 2026-12-05 / D42)**: the separated `EventLog`
  (v1: `Document.events`) is the single event truth; the phase lane `gesture/<target>`
  (broadcast → `gesture/pointer`, step im=3) is **derived from it at view time**, never stored —
  no atomic dual-write, no reserved-namespace patch (both superseded, [log.md](log.md) 2026-12-05).
  Containment uses the same causal surface hit test against `Cone({target})` at `(tick, EventLog_{≤e})`,
  and the fold's hold lookback pairs `release` with the latest unpaired `press` on the same target.
  Rendering: the stage draws the derived lane as a **read-only reference lane on the time axis**
  (projection lane, tags `track` + `gesture`); the offline renderer skips it like `track` lines
  (the same convention that keeps Tick nodes "never rendered") → **frozen PNG hashes untouched**.
  *Engine status*: reversible `event.fire`, `event.delete`/`event.clear`, causal surface containment
  rebuilds, stage pause-vs-play disambiguation and `--no-save` are landed; v1 still serializes
  `Document.events` + C8 `gesture/*`, pending the v1 → v2/ECS & D10/D42 refactor
  ([line-projection.md](line-projection.md) §3).

Placement: roadmap C7; the `oscillate` periodic driver and step interpolation land first
(pure `f(tick)`), respond + the event stream second. C8 (gesture timelines) materializes at
the command layer on top of both — the fold gains only the hold lookback.

### 3.4 External references: ComfyUI & Bevy — ECS and dataflow

**ComfyUI wires carry typed intermediate objects** (MODEL / CLIP / VAE / CONDITIONING / LATENT /
IMAGE buffers) between typed sockets; execution = lazy topological order with object sharing and
partial recompute; node parameters stay local widgets. **Widget ↔ input conversion** gives every
parameter slot two forms — locally set, or upstream-driven (the value's ownership moves). One-shot
batch semantics: the workflow is a program, run once per Queue.

**The fourth dimension**: entity-to-entity edges are **absent from classic E/C/S** (components
attach to single entities; systems iterate) — ComfyUI wires, Bevy 0.16 relationships, and mo2d
relations are three communities adding the same missing piece. Three implementations converge:
flecs pairs / Bevy mirrored components on both endpoints (`ChildOf` forward pointer + `Children`
reverse adjacency, hooks keep them consistent) / mo2d first-class relation entities.

**Two kinds of dependency**:

- **emergent** — systems reading/writing the same components: ordering, invalidation and
  parallelism form automatically, no declaration;
- **declared** — concrete pairing ("this feeds that"): stated via relationship components or
  wires. Declaring the pairing once makes the mechanical dependencies (order/invalidation/cascade)
  emerge from it.

**Bevy's toolbox for suppressing emergent dependencies**:

1. `ambiguous_with` / `ambiguous_with_all` — suppress the emergent order, buy parallelism;
   execution order becomes nondeterministic — conflicts with byte determinism unless the merge
   is provably order-independent or uses a deterministic tie-break (the frozen gate treats
   undeclared nondeterministic parallelism as FAIL);
2. component granularity design — split columns so accesses do not overlap (the primary,
   deterministic lever; Bevy lacks per-field access, so granularity is the knob);
3. narrow declared access (`Local<T>` private state, `Commands` deferred writes, events instead
   of shared columns);
4. schedule separation;
5. reverse: `.chain()` / `.before()` / `.after()` — force order that does not emerge
   (deferred spawns etc.).

**Bevy first-class concepts beyond E/C/S** (inventory): relationships (0.16, mirrored components,
hooks), observers (`OnAdd/OnInsert/OnRemove` — immediate reactive), required components
(spawn-time composition sugar), states (first-class FSM **in the engine**), resources, events
(two-frame lifetime), reflection/scenes, plugins, exclusive systems, run_if, SystemSets.

**Adopt shortlist**: socket type contracts (misconnection physically impossible in the stage/
relation editor); observer-style per-entity subscription granularity (inval refinement);
required-components syntax (spawn sugar for LineCore + paint). **Not adopted**: immediate
observers and transient events (conflict with byte determinism / capability-as-data — mo2d folds
events into the command stream and derives gesture lanes as read-only projections).

## 4. Storage-format principles

**For the details and envelope draft see [file-format.md](file-format.md)** (established 2026-11-11; this
section keeps a summary of the principles):

- JSON envelope + optional trailing BLOB area (large payloads not base64); **a single .mo2d file is itself the
  deliverable package** (delivery equals project); an optional project-directory (unpacked) form
  (document.mo2d.json + assets/) is equivalent to the package;
- **Time = bare Tick integers** (254,016,000,000 per second, empirically verified by maop); fps is only a
  display parameter;
- **Byte-level determinism & Truth-vs-Codec separation (D25 / D34 / D41 / D42)**: stable field order, no timestamps in
  the body, atomic writes; all wire byte-saving omissions (uniform `"u"`, empty optional arrays, default
  fields, identity `"transform"` omission), explicit v2 `RenderNode` `"kind"` / `"paint"` discriminant encoding + pre-D34 backward compatibility, separated `EventLog` encoding, and sparse foreign unknown-key side-tables stay isolated inside `format.rs` rather than
  leaking into in-memory truth components;
- **Unknown-key passthrough + extension namespaces** (glTF-style; a promise not to strip foreign keys — the
  Moho lesson);
- **Command history embedded but separate**: document is the truth, history is only for audit/replay;
- **Assets as external references**: file:// + a relative base; preview optional and excluded from the
  canonical hash;
- JSON Schema + validator; FORMAT_VERSION with per-version reader migration (vectorcraft/AniCraft practice);
- Extension: `.mo2d` (to be decided).

## 5. Tech stack (landed)

**Rust; the CPU deterministic reference path is dependency-free, the GPU accelerator path is
wgpu + pollster (owner-approved 2026-11-12)**, because:
- engineering experience from the existing ecosystem (vectorcraft/maohou) is directly reusable: layering
  discipline, command registry, MCP protocol, deterministic-evaluation
  culture (an in-bundle design summary, explained here rather than cited in `sources` — a document
  cannot cite itself);
- the wasm target = runs directly in the browser; cheapest for distribution and AI-host integration;
- `unsafe` discipline and clean-room processes can continue.

The concept documents ([line-model.md](line-model.md)/[relations.md](relations.md)) stay stack-agnostic;
if the stack changes, only §2-§4 of this document need rewriting.

## 6. Open Questions

- [ ] Crate division (to be decided when MVP work starts; the first version may begin as a single crate);
- [ ] The evaluation order of track lines (timelines) and where they converge with geometric evaluation;
- [ ] A deterministic integration scheme for dynamic relations (simulation) on the GPU (compute floating-point consistency).
