---
type: Reference
title: "mo2d Kernel Spec (One-Page Authoritative Summary, D1–D38)"
description: The single-page normative kernel specification for AI compilers and human contributors — 3 strictly orthogonal ECS components (`LineCore` / `Manifold<Domain, T>` with unified `SegmentKernel<T>`, D22/D25/D26; orthogonal sum-type Render Tree component `RenderNode` decomposed into common compositing fields + mutually exclusive `RenderContent` (`Scope` / `Intervals` / `Derived`) + explicit `PaintSource` (`SelfPaint` / `Shared` / `ClipOnly`) + `order` pre-order / `DepthFunc::LessEqual` 2.5D contract & non-default `Scope` flattening barrier with zero `is_3d`/`depthMode` switches, D24/D26/D30/D33/D34/D37; orthogonal `Paint` owning read-only L3-sampled `width_profile`/`color_profile` and `FillSource::Gradient(EntityId)` replacing `EntityRef<Paint>`, D27/D30/D36), 4 pure computational operators (`Map { target, expr: PureExpr }` collapsed to a single `PureExpr` + 3 mathematical intrinsics `sample`/`box_xform`/`lbs_deform` in native `Vec3` / `Gen` variable-length `DerivedPaths` derivation locked to local 2D XY / `Solve` in native `Vec3` / `Fold` partitioned by entity into `CausalStore` with dual-clock `FoldKernel::{Discrete, Integrate}` and `overlap`/surface hit-testing locked to 2D projected plane, purified under D23/D24/D31/D33/D35/D36/D37), global read-only `AssetRef` boundary (D27/D31), static `EntityId` addressing closure + non-addressable `DerivedPaths` Geometry Stream (D18/D33/D35), strict Truth-vs-Codec separation (D25/D34), render-isomorphic Bidirectional Lenses with direct L4 `Command` dispatch, canonical `PureExpr` pattern recognition, and `lens_mask` (D17/D29/D32/D36), L4 stateless declarative semantic macros (`Macro -> tx { intent, cmds }`, 4 minimal orthogonal families, `mo2d/macro/*` D19 virtual view, zero truth footprint, D38), AOT single-IR multi-target lowering, and Effect-as-Data.
tags: [kernel-spec, reference, ecs, aot, effects, lens, ai-native, manifold, d25, d26, d27, d28, d29, d30, d31, d32, d33, d34, d35, d36, d37, d38]
status: draft
generated: { by: zcode-agent/gemini-4-hydrogen, at: "2026-12-15T15:26:36Z" }
sources:
  - id: decisions-doc
    resource: /decisions.md
    title: "This bundle: Architecture Decision Register (D1–D38)"
  - id: architecture-doc
    resource: /architecture.md
    title: "This bundle: Architecture Draft"
  - id: relations-doc
    resource: /relations.md
    title: "This bundle: Relations & Operators"
  - id: line-model-doc
    resource: /line-model.md
    title: "This bundle: Everything is Lines"
  - id: line-projection-doc
    resource: /line-projection.md
    title: "This bundle: 1D Manifolds & Bidirectional Lenses"
---

**English** | [简体中文](kernel-spec.zh-CN.md)

# mo2d Kernel Spec (One-Page Summary)

> **This page is the minimal compilation target for AI and the fast-start reference for humans**
> (consolidated from [decisions.md](decisions.md) D1–D38[^decisions-doc]). For rationale and domain
> mappings see [architecture.md](architecture.md)[^architecture-doc], [relations.md](relations.md)[^relations-doc],
> [line-model.md](line-model.md)[^line-model-doc], and [line-projection.md](line-projection.md)[^line-projection-doc].

## 1. Core Equations & Invariants

```text
Frame   = Render(doc, tick, camera, lens_mask)                          # Pure, zero hidden session state (D17)
(CausalStore', Effects[]) = Fold(CausalStore, dt, InputManifold(u))     # Per-entity causal step + pure-data IO intents (D21/D35)
DerivedPaths              = Gen(inputs) | Slice.project(ParticlePool)   # Ephemeral non-addressable Geometry Stream (D31/D33/D35)
```

- **Time (`Tick`)**: `i64` raw ticks (`254,016,000,000 / s`, D7).
- **1D Coordinate (`u`)**: concrete `i64` monotone independent knot key always materialized in memory (`u = tick` in `Time` domain; `k * 2^32` midpoint subdivision in `Space` domain, D18/D22/D25); uniform-grid `"u"` omission lives strictly in the `.mo2d` wire codec.
- **Single-Writer Rule (zero exceptions, D23)**: every target address `(EntityId, Component, FieldPath?, u?)` has at most one writer; multi-source blending is simply an explicit `Map` operator (e.g. `a + b` or `lerp(a, b, w)`), with no special implicit composition node.
- **Static `EntityId` Closure & Non-Addressable `DerivedPaths` (D18/D33/D35)**: all `EntityId`s are created/deleted exclusively by L4 `Command`s (L2 evaluation never spawns runtime entities). Variable-length outputs (`Gen` and `Slice`-projected `Fold(particles)`) emit an ephemeral **`DerivedPaths`** Geometry Stream `{ producer: EntityId, paths: [DerivedPath { closed, points, kernels }] }` (**not** a 4th persisted ECS component) with zero sub-path `EntityId` and zero `u: i64` keys, keeping static addressing, DAG scheduling, `inval.rs`, SoA buffers, and AOT lowering closed; under **D35**, `Fold(0 → t)` steps pure numeric `ParticlePool(ParticleDynamicsSoA)` state only and `Slice` materializes `particles` `DerivedPaths` once lazily at target `t`. `RenderContent::Derived { producer, .. }` or downstream `Gen` consumes the whole stream, and L4 `Command`s bake snapshots into editable `LineCore` entities.
- **Truth Model vs. Wire Codec (D25/D34)**: the in-memory truth layer stores complete canonical typed values only (zero byte-saving `Option` sentinels, lazy normalization passes, or ambiguous all-optional polymorphic structs); wire compactness (`"u"` omission, empty optional arrays, default fields, sparse unknown-key side-tables, `"kind"`/`"paint"` discriminant serialization, and legacy v1/pre-D34 compatibility mapping) lives strictly in the codec.

## 2. Truth Layer (3 Components + 4 Operators + 1 Boundary)

| Category | Primitive | Responsibility & Key Fields |
|---|---|---|
| **Component** | **`LineCore` (`Manifold<Domain, T>`)** *(D14/D16/D18/D22/D25/D26)* | Typed 1D piecewise function `u: i64 ↦ T` (`Domain ∈ {Space(Open\|Loop), Time}`, `T ∈ {Vec3, Scalar, Color, Event}`, concrete `u: i64` always materialized in memory, retiring `NodePos::Tick` & `Node.value`; no paint, no fallback, zero per-knot handles, zero render-only `visible`, zero `closed` on `Time`): `domain`, `knots(u, payload: T)`, `kernels(Step \| Linear \| CubicBezier)` |
| **Component** | **`RenderNode`** *(D12/D15/D24/D26/D28/D30/D33/D34/D37)* | Orthogonal recursive Render Tree node (strictly outside DAG): `{ content: RenderContent, order: i64, clip: Option<EntityId>, visible: bool, opacity: f32, blend: BlendMode }` where mutually exclusive `RenderContent` ∈ `{ Scope { children }, Intervals { intervals, fill_rule, paint }, Derived { producer, fill_rule, paint } }` and `PaintSource` ∈ `{ SelfPaint, Shared(EntityId), ClipOnly }`. `Scope` is a pure container (forbids carrying geometry; a boxed container composes `Scope` + first child background `Intervals` + `Map(transformBox)`); `Intervals` draws oriented curve intervals `[(curve, from: u, to: u, dir: ±1)]`; `Derived` consumes a whole `DerivedPaths` stream (D33); local `order` (v1 alias `zOrder`) defines deterministic pre-order submission paired with fixed `DepthFunc::LessEqual` (`<=`) (zero `is_3d`/`depthMode` switches; non-default `Scope` acts as an offscreen flattening barrier, §2.4) |
| **Component** | **`Paint`** *(D27/D30/D34/D36)* | Orthogonal pure-visual appearance component (retiring `EntityRef<Paint>` sum type and standalone copy-on-apply `Style` templates in v2/ECS): `{ stroke?: StrokeSpec(width, color, width_profile: Option<EntityId>, color_profile: Option<EntityId>), fill?: FillSource::Solid \| Gradient(EntityId) \| Media(AssetRef) }` — attached on `self` (`PaintSource::SelfPaint`) or on a shared entity (`PaintSource::Shared(EntityId)`, v1 `paintRef`); `width_profile`, `color_profile`, and `FillSource::Gradient(EntityId)` hold **read-only `LineCore` manifold references sampled continuously during L3 rasterization/stroke tessellation** with **zero L2 DAG execution** (`inval.rs` tracks only `LineCore → RenderNode` render-dirty invalidation edges, D36); zero non-visual assets |
| **Operator** | **`Map`** *(D15/D20/D23/D24/D31/D36/D37)* | Single topology-preserving stateless pure mapping **`Map { target: Addr, expr: PureExpr }`** in DAG (native `Vec3` arithmetic under D3/D37; strict D23 Single-Writer; `target` may target a whole `LineCore` column using read-only implicit `self.rest_pos` / `self.u` for per-knot SIMD and WGSL Compute parallelism; read sets extracted statically from `PureExpr`). Abolishes domain-named enum branches and the predefined-enum vs. C1-custom AST split: `PureExpr` retains only **3 irreducible mathematical intrinsics** — `sample(manifold_id, u_expr)` (`track` with `u = tick`, numeric LUTs, 1D LUTs), `box_xform(rest_box, curr_box, pos)` (`transformBox`), and `lbs_deform(rest_bones, curr_bones, weights, pos)` (`bind`); legacy domain nouns (`track`, `oscillate`, `propagate`, `share`, `bind`, `transformBox`) demote to L4 authoring macros (§2.3) |
| **Operator** | **`Gen`** *(D20/D27/D31/D33/D37)* | Stateless deterministic variable-length topology derivation `Gen(inputs) → DerivedPaths` in DAG (evaluation domain locked to the **local 2D XY plane**, projecting inputs to XY and ignoring `z` differences with zero 3D CSG under D11/D37; output path/vertex count depends on runtime inputs — explicit DAG allocation & geometry-kernel boundary executed on CPU Oracle, AOT `--target wasm`/`--target svg`, or GPU pre-pass rather than branch-free shader inlining; emits non-addressable Geometry Stream `DerivedPaths` with zero runtime `EntityId`/`u`, consumed whole by `RenderContent::Derived` or downstream `Gen`, baked to `LineCore` only via L4 `Command`): `derive` (parametric shapes, 2D booleans, `Font` `AssetRef` text→glyph contours, stroke expand, loft, visual-hull derivation) |
| **Operator** | **`Solve`** *(D15/D18/D23/D37)* | Topology-preserving iterative intra-step geometric fixed-point projection `x_{k+1} = Proj(x_k)` in native `Vec3` (D3/D37): undirected Cartesian `constraint` (`Pin < Driven < Free`, rest-length, angle limits, bidirectional coincident sharing) |
| **Operator** | **`Fold`** *(D15/D21/D27/D28/D33/D35/D37)* | Inter-step causal stepping partitioned by entity into `CausalStore = BTreeMap<EntityId, SigmaSlot>` (`Discrete` / `VerletChain` / `ParticlePool`) via dual-clock `FoldKernel::{Discrete(RespondSpec), Integrate(IntegrateSpec)}`: `Discrete` (sparse event/edge-triggered `respond`, with `overlap(A, B)` & surface hit-testing locked to **2D projected-plane / stage-surface intersection** under D11/D37) is the sole emitter of pure-data `Effects[]` (incl. `audio.play` consuming `Audio` `AssetRef`), while `Integrate` (240 Hz symplectic grid `k · Δ_sim` for `simulate` Verlet chains & seeded `particles` numeric `ParticleDynamicsSoA`) evolves pure numeric dynamics with zero `Effects[]` and zero intermediate `DerivedPaths` construction — `Slice` lazily materializes `particles` `DerivedPaths` once at target `t` (§2.2) |
| **Boundary** | **`AssetRef { uri, kind }`** *(D27/D31)* | Only non-entity global read-only boundary: external / tail-`--BLOBS--` payloads routed strictly by `AssetKind` — `Bitmap`/`Video` → `FillSource::Media(AssetRef)` inside `Paint`; `Font` → `Gen` variable-length glyph contour derivation; `Audio` → `Fold` (`audio.play`) or `Map` (never enters `RenderNode` or Render Tree) |

- **Addressing (D18/D33/D34)**: `(EntityId, Component, FieldPath?, u?)` — zero array-index slots, zero `Anchor` entity promotion, and static `EntityId` closure (non-addressable `DerivedPaths` interiors cannot be targeted by `Map`, `Solve`, or `RenderContent::Intervals`). Cross-line sharing uses explicit `Map` (master→slave identity) or `Solve` (bidirectional coincident).

### 2.1 `RenderNode` Orthogonal Sum-Type, Validation & v2 Wire Schema (D34)

```rust
pub struct RenderNode {
    pub content: RenderContent,
    pub order: i64,
    pub clip: Option<EntityId>,
    pub visible: bool,
    pub opacity: f32,
    pub blend: BlendMode,
}

pub enum RenderContent {
    Scope     { children: Vec<EntityId> }, // Pure container; strictly forbids carrying geometry
    Intervals { intervals: Vec<CurveInterval>, fill_rule: FillRule, paint: PaintSource },
    Derived   { producer: EntityId, fill_rule: FillRule, paint: PaintSource },
}

pub enum PaintSource {
    SelfPaint,        // Reads (self, Paint); missing Paint fails explicitly in `validate`
    Shared(EntityId), // References a Paint component on a shared entity
    ClipOnly,         // Explicitly declares a pure geometric clipping mask
}
```

- **Two boundary axioms (D34)**: ① **Container vs. self-drawing separation**: `Scope` never carries `intervals` or `derived` — a boxed container composes `Scope` + first child background `Intervals` + `Map(transformBox)`. ② **Explicit validation (no silent mask fallback)**: `validate` rejects missing `(self, Paint)` on `PaintSource::SelfPaint` as an explicit error, checks target `Paint` integrity on `Shared(id)`, enforces acyclic `Scope.children` references, and checks `Derived.producer` outputs `DerivedPaths` (while `ClipOnly` explicitly marks pure geometric masks).
- **v2 `.mo2d` JSON Wire Schema**: uses explicit discriminant `"kind": "scope" | "intervals" | "derived"` and explicit `"paint": "self" | { "shared": "<EntityId>" } | "clipOnly"`, while the codec preserves backward compatibility with legacy v1 / pre-D34 layouts:

```jsonc
{ "kind": "scope",     "children": ["bg_rect", "arm"], "order": 0, "clip": "mask_a", "visible": true, "opacity": 1.0, "blend": "normal" }
{ "kind": "intervals", "intervals": [{"curve": "c1", "from": 0, "to": 4294967296, "dir": 1}], "fillRule": "evenOdd", "paint": "self", "order": 1 }
{ "kind": "derived",   "producer": "bool_gen", "fillRule": "nonZero", "paint": {"shared": "ink_paint"}, "order": 2 }
{ "kind": "intervals", "intervals": [{"curve": "mask_c", "from": 0, "to": 4294967296, "dir": 1}], "fillRule": "evenOdd", "paint": "clipOnly", "order": 0 }
```

### 2.2 `Fold` Causal Partitioning & Dual-Clock Kernel (D35)

```rust
pub type CausalStore = BTreeMap<EntityId, SigmaSlot>;

pub enum SigmaSlot {
    /// Discrete state slot (tiny footprint; snapshotted on event/edge transitions, near-O(1) rewind)
    Discrete {
        channel_value: Scalar,
        entered_at: Tick,
        overlapping: BTreeSet<(EntityId, EntityId)>,
    },
    /// 240 Hz Verlet chain physics slot (fixed-length positions / previous positions)
    VerletChain(VerletChainState),
    /// 240 Hz pure point-mass particle dynamics pool (pos/vel/age/seed numeric SoA only; zero render geometry)
    ParticlePool(ParticleDynamicsSoA),
}

pub enum FoldKernel {
    /// Sparse event/edge-triggered (formerly `respond`): sole emitter of external pure-data Effects[]
    Discrete(RespondSpec),
    /// Fixed 240 Hz symplectic grid (k * Delta_sim) stepping (formerly `simulate` / `particles`): pure numeric, zero Effects[]
    Integrate(IntegrateSpec),
}
```

- **Three boundary axioms (D35)**:
  1. **Component-scoped checkpoints & Horizon Compaction**: `EvalCursor` `(tick, σ_e)` checkpoints, event-undo invalidation (`tick ≥ t_e`), and `--no-save` rolling Horizon Compaction settle independently per `Fold` entity's Causal Connected Component — editing UI events never invalidates unrelated physics/particle snapshots, and `Slice(doc, CausalStore, t, Cone(Q))` folds only `Fold` slots inside `Cone(Q)`.
  2. **On-demand `overlap` cross-clock lockstep coupling**: 240 Hz lockstep sampling over minimal `Cone({A, B})` activates **only** when a `FoldKernel::Discrete` subscribes to `overlap(A, B)` whose upstream contains an `Integrate` entity; uncoupled `Integrate` kernels batch asynchronously or lower via AOT `--target wgsl` to GPU Compute.
  3. **Fold steps state, Slice materializes geometry**: `Fold(0 → t)` steps numeric `ParticleDynamicsSoA` state only (zero `DerivedPaths` assembly across unobserved substeps); non-addressable `particles` `DerivedPaths` geometry is materialized once lazily at target `t` during `Slice` from surviving `SigmaSlot::ParticlePool` slots into `RenderContent::Derived`.

### 2.3 Collapsed `Map` (`PureExpr`) & L3 `Paint` Sampling Boundary (D36)

```rust
pub struct Map {
    pub target: Addr,    // D23 single writer; may target a whole `LineCore` column via `self.rest_pos` / `self.u`
    pub expr: PureExpr,  // Capability-free expression; static traversal extracts the complete read set
}

/// Only 3 irreducible mathematical intrinsics inside `PureExpr` (alongside arithmetic/trig/vector/lerp/select + `self.rest_pos` / `self.u`):
pub enum Intrinsic {
    Sample { manifold_id: EntityId, u_expr: Box<PureExpr> },                  // `track` (`u = tick`), numeric LUTs, 1D manifold LUTs
    BoxXform { rest_box: EntityId, curr_box: EntityId, pos: Box<PureExpr> }, // 4-point similarity/affine `transformBox`
    LbsDeform { rest_bones: EntityId, curr_bones: EntityId, weights: EntityId, pos: Box<PureExpr> }, // `bind` skinning
}
```

- **Three first-principles cuts (D36)**:
  1. **L3 render-time sampling moves to `Paint`**: `width_profile: Option<EntityId>`, `color_profile: Option<EntityId>`, and surface fill gradient ramps `FillSource::Gradient(EntityId)` leave DAG `Map` and live as read-only `LineCore` references on `Paint`, sampled continuously during L3 rasterization/stroke tessellation. L2 DAG performs zero execution for them; `inval.rs` establishes pure invalidation edges (*profile/gradient `LineCore` edit → mark referencing `RenderNode` render-dirty*).
  2. **`Map` collapses to `PureExpr` + 3 intrinsics**: abolishes internal domain-named enum branches (`share`/`propagate`/`oscillate`/`track`/`gradient`/`bind`/`transformBox`) and eliminates the parallel predefined-enum vs. C1-custom AST lowering paths in AOT (`--target wgsl`/`wasm`/`svg`). Read sets extract statically from `PureExpr`; whole-column targets bind read-only `self.rest_pos` / `self.u` for per-knot SIMD and WGSL Compute execution.
  3. **Legacy domain nouns demote to L4 authoring macros**: `track`, `oscillate`, `propagate`, `share`, `bind`, and `transformBox` expand deterministically at the L4 command layer (`tx { intent, cmds }`) and AI vocabulary into standard `Map { target, expr }` entities; Bidirectional Lenses recognize canonical `PureExpr` patterns (e.g. top-level `sample(track_id, tick)`) losslessly to project timeline/slider widgets.

### 2.4 `order` & `z` Orthogonal Contract & L2 Dimensionality Lock (D37)

Without adding any fields to `RenderNode` or any mode switches (`is_3d` / `depthMode`) to the pipeline, **D37** fixes the 2.5D interaction between `RenderNode.order` and `Vec3.z`, plus the dimensionality floor of L2 operators:

1. **Single-rule hardware primitive (`RenderNode.order` pre-order submission + `DepthFunc::LessEqual` (`<=`))**:
   - The render pipeline has **no** "2D mode vs. 3D mode" split and **zero `is_3d` / `depthMode` switches**. Primitives are unconditionally submitted in deterministic `RenderNode.order` pre-order traversal order using fixed **`DepthFunc::LessEqual` (`<=`)**:
     - *Pure 2D (`z ≡ 0`)*: `0 <= 0` is always true, so later-submitted (higher `order`) primitives overwrite earlier ones — 100% classical 2D painter's order.
     - *2.5D coplanar (`z₁ == z₂`)*: `LessEqual` breaks depth ties deterministically by `RenderNode.order`, eliminating coplanar Z-fighting with zero extra sort keys.
     - *True 3D occlusion (`z₁ ≠ z₂`)*: nearer pixels write smaller depth and occlude farther ones — 100% compatible with D6 and `a1_scene3d_static_frozen`.
   - **Translucent / blended primitives (`opacity < 1.0` or `blend ≠ Normal`)**: disable `DepthWrite`, keep `DepthTest = LessEqual` (still culled by nearer opaque `z`), and blend strictly in `RenderNode.order` pre-order traversal — never introducing non-deterministic OIT or dynamic polygon splitting.
2. **`Scope` compositing isolation barrier (aligned with W3C Stacking Context, zero new fields)**:
   - **Default `Scope`** (`opacity == 1.0 && blend == Normal && clip == None`): pure logical grouping; children participate directly in global `(z, order)` depth testing and submission.
   - **Non-default `Scope`** (`opacity < 1.0`, `blend ≠ Normal`, or `clip.is_some()`): automatically becomes an **offscreen flattening barrier (Isolation Barrier)** — its subtree resolves `(z, order)` inside an isolated buffer, flattens into a single 2D layer, and composites back into its parent at the `Scope`'s own `order`, eliminating cross-container 3D interpenetration ambiguity.
3. **L2 operator dimensionality lock (preserving D11 pure-2D floor)**:
   - **`Map` & `Solve`**: remain native `Vec3` arithmetic (preserving D3/D6 perspective cards, chord-shrinkage-free bones, `box_xform`, and `lbs_deform`).
   - **`Gen`** (2D booleans / stroke expand / contour derivation): evaluation domain strictly locked to the **local 2D XY plane** (inputs project onto XY before evaluation, ignoring `z` differences); never introduces 3D CSG.
   - **`Fold`** (`overlap(A, B)` collision & surface hit-testing): strictly defined as **2D projected-plane / stage-surface intersection** (closed-region 2D even-odd containment + stroke radius checks), never 3D volumetric collision.

## 3. Dual First-Class User Interfaces

| User | Interface | Primitives & Operations |
|---|---|---|
| **Human** | **2D Stage + `Bidirectional Lens`** *(D8/D14/D17/D36)* | `lens_mask = None` renders document geometry + explicit stage controls cleanly; `lens_mask = Inspect(...)` projects 0D ports/toggles, 1D sliders/order lines, 2D color/vector discs, label capsules, wires, and read-only `gesture/*` phase lanes (recognizing canonical `PureExpr` patterns such as top-level `sample(track_id, tick)` losslessly as timeline/slider widgets, D36). **Render isomorphism + direct Command dispatch (D29/D30/D32)**: rendering lowers transient lenses strictly to transient `LineCore + RenderNode + Paint` primitives (+ read-only `LensTarget`) on the single pipeline, never persisted; interaction emits ordinary L4 `Command`s / `tx` batches directly with zero write-back `Map`. **5 operations**: `draw`, `drag`, `connect`, `scrub`, `tap` |
| **AI** | **Command Protocol + `Query ECS`** *(D2/D13/D19/D38)* | Write via versioned JSON commands (`MCP apply/list/screenshot`, atomic `tx { intent, cmds }` expanding L4 stateless declarative semantic macros — §3.1 — deterministically into standard `LineCore`/`RenderNode`/`Paint`/`Map`/`Solve`/`Fold` commands, D36/D38); read live entities + compile-time Rust schemas (including `mo2d/macro/*`) projected as a **virtual read-only `mo2d/*` view** (D19, zero runtime bootstrap replay) |

### 3.1 L4 Stateless Declarative Semantic Macros & Protocol Boundary (D38)

The truth layer strictly enforces **zero primitive growth** (`3 components + 4 operators + 1 boundary` unchanged). **L4 Semantic Macros** live exclusively at L4 as stateless compile-time pure expansion functions:

```text
Macro(intent_args, read_only_snapshot) -> tx { intent, cmds: [Atomic_L1_Cmds] }
```

1. **Zero truth footprint ("expand-only, never persisted")**: a macro expands deterministically into atomic L1 commands and vanishes before L1 — L1 (`LineCore`/`RenderNode`/`Paint`), L2 (`Map`/`Gen`/`Solve`/`Fold`), L3 rendering, AOT (`--target svg/wgsl/wasm`), and `.mo2d` files contain **zero** macro entities, macro components, or hidden macro tags. Each invocation expands into one atomic `tx` envelope (`validate` all-or-nothing, single `tx` Undo/Redo), derives deterministic auxiliary `EntityId`s from an explicit root (`<root_id>/box`, `<root_id>/bg`, `<target_id>/track_<field>` per C5, zero randomness), relies on structural pattern recognition (`Scope + box_xform`, top-level `sample(track_id, tick)`) for Bidirectional Lenses, and shares the identical L4 expander between human stage compound gestures and AI MCP calls (100% A6/D8/D32 isomorphism).
2. **4 minimal orthogonal macro families (scoped by AI error-prone invariants)**: defined only where a single intent spans `≥ 3` entity/component wirings or LLM-error-prone trig geometry and big-integer `u = k * 2^32` / `Tick` (`254,016,000,000 / s`) math:
   - `macro.draw_shape` / `macro.framed_scope`: exact fixed-point `u = k * 2^32` knots & Bézier arc/rect tangents + `LineCore + Paint + RenderNode` or `Scope + bg Intervals + 4-pt box + box_xform` (eliminating D28/D34 wiring tax).
   - `macro.rig_chain`: polar `(root_pos, [(len, angle_deg, limits?)])` → Cartesian `LineCore` + `Solve(constraint)` rigid length / angle limits / fork coincidence + `Map(lbs_deform)`.
   - `macro.animate` / `macro.oscillate` / `macro.propagate`: seconds/beats → D7 `Tick`, vernacular feel words (`bounce`/`crisp`/`heavy`, etc.) → `CubicBezier` kernels, building `Manifold<Time, T>` + `Map { target, expr }` (supporting explicit `Add | Lerp` expression merge when `target` already has a writer, preserving D23 Single-Writer).
   - `macro.on_interact`: `trigger(tap|hold|overlap) + guard + motion_keys + effect` → `FoldKernel::Discrete` + left-limit causal guard + local relative `tick - entered_at` track + pure-data `Effects[]` (D35).
3. **D19 self-description, idempotent Upsert & transparent receipts**: static macro schemas & expansion contracts expose read-only under `Query ECS` `mo2d/macro/*` (zero runtime entities or drift); repeated macro calls reconcile via **Upsert-by-deterministic-ID** (macro owns topology existence & wiring; users/follow-up commands edit values without destructive delete-recreate); MCP `apply` returns the expanded `tx` summary + deterministic derived `EntityId` map (e.g. `{ scope, box, bg }`) for immediate surgical follow-up edits.

## 4. Compilation, Execution & Side Effects (AOT + Effect-as-Data)

1. **Authoring & Golden Oracle**: zero-dependency Rust **CPU Oracle** evaluates unified `PureExpr` (`Map` + 3 intrinsics `sample`/`box_xform`/`lbs_deform`), `Gen` geometry kernels, and `Solve`/`Fold` directly at zero compile latency (`demo/frozen.json` byte-determinism gate).
2. **AOT Multi-Target Lowering (`mo2d compile`, D20/D31/D33/D35/D36)**: `.mo2d` is a static typed dataflow graph with capability-free **`PureExpr`** for every `Map` (no pointers, no IO, no unbounded loops → **no secondary Wasm sandbox** and **one unified lowering path**, eliminating parallel hardcoded-enum vs. custom-AST codepaths). The AOT compiler lowers directly to zero-runtime deliverables: `--target svg`, `--target wgsl` (`Map` `PureExpr` over `self.rest_pos`/`self.u` and uncoupled `FoldKernel::Integrate` physics/particle dynamics lower into compute/vertex shaders over static SoA buffers while `Paint` samples read-only profile/gradient `LineCore`s at L3, and `Gen` / `Slice` project `DerivedPaths` on CPU Oracle, `--target wasm`/`--target svg`, or GPU pre-pass), and `--target wasm` (standalone compiled `FoldKernel` state/integrator kernels + `Gen` geometry kernels).
3. **Real-World Side Effects (D21/D35)**: only `FoldKernel::Discrete` emits pure-data `Effects[]` intents (`FoldKernel::Integrate` emits zero `Effects[]`); external **Host Effect Handlers** (browser JS, native host, or Mock/Log handler during replay) execute whitelisted IO and feed async results back as knots on the document `Manifold<Time, Event>`.

> **As-built status**: the v1 engine (`engine/src/model.rs`) passes all 47+ tests and frozen gates on flat `Line`/`Node`/`RelationKind`/`Document.events`, with D25 concrete `Node.u: i64` + wire-codec isolation, D26 `ManifoldDomain` / `SegmentKernel` projection, D27 `AssetRef` / `paintRef` / `style.set` & `query(kind="assets")`, D28 `StrictRenderBindOnly` & `InputManifold`, D30 unified `RenderNode` + orthogonal `Paint` ECS projection (`Document::{render_nodes, paint_component}`, `D15Role::StructuralRenderNode`, `query(kind="renderNodes")`, and 3-component virtual schema `LineCore`/`RenderNode`/`Paint`, retiring `PaintBinding`), D31 `Map`/`Gen` split (`D15Role::OperatorGen`, `D15Role::{is_aot_inlinable, preserves_topology}`, `AssetKind::primary_consumer`, `query(kind="relations")` inlinability flags, and 4-operator virtual schema `Map`/`Gen`/`Solve`/`Fold`), D32 render-side lens isomorphism + direct L4 `Command` dispatch (`LensOverlay`/`LensTarget` in `render.rs`, `LensGesture`/`command_from_lens_gesture` in `command.rs`), and D33 non-addressable `DerivedPaths` closure (`DerivedPath`/`DerivedPaths`, `RenderNode.derived`, `D15Role::{can_emit_derived_paths, output_kind}`, `EvalFrame.derived_streams`, `validate.rs` D33 addressing closure, `query(kind="derivedStreams")`, and `mo2d/stream/DerivedPaths` + `mo2d/validator/static-addressing` virtual schema) already landed; **D34** (`RenderContent` sum-type + explicit `PaintSource` decomposition & strict `SelfPaint` validation), **D35** (`CausalStore`/`SigmaSlot`/`FoldKernel` per-entity causal partitioning, component-scoped checkpoints, on-demand `overlap` lockstep, and lazy `Slice` materialization of `particles` `DerivedPaths`), **D36** (L3-sampled `width_profile`/`color_profile` & `FillSource::Gradient(EntityId)` inside `Paint`, `Map` collapsed to `PureExpr` + 3 intrinsics `sample`/`box_xform`/`lbs_deform`, and L4 authoring macros), **D37** (`RenderNode.order` pre-order + `DepthFunc::LessEqual` with zero `is_3d`/`depthMode` switches, non-default `Scope` offscreen flattening barrier, and `Gen`/`Fold` 2D lock vs. `Map`/`Solve` `Vec3`), and **D38** (`Macro -> tx { intent, cmds }` L4 stateless declarative semantic macros with zero truth footprint, 4 minimal orthogonal families, `mo2d/macro/*` D19 virtual view, and idempotent Upsert reconciliation) are design-decided (`tx { intent, cmds }` envelope and vernacular feel mappings are ready, while `mo2d/macro/*` virtual view & L4 macro expander land with the Phase C AI interface and v2/ECS command entry; current CPU Oracle & wgpu `z-buffer` basic 3D gate `a1_scene3d_static_frozen` stay compatible, while `LessEqual` coplanar tie-breaking, non-default `Scope` flattening, v1 `RelationKind`, flat D30/D33 `RenderNode`, and single `CausalState` converge during v1 → v2/ECS refactors); D10 and D12–D38 define the target v2/ECS architecture with deterministic v1 → v2 migration (retiring standalone copy-on-apply `Style` templates in v2/ECS).

[^decisions-doc]: This bundle: decisions.md — Architecture Decision Register (D1–D38).
[^architecture-doc]: This bundle: architecture.md — Layering, AOT lowering, virtual Query ECS, and storage format.
[^relations-doc]: This bundle: relations.md — Addressing, structural bindings, and computational operators.
[^line-model-doc]: This bundle: line-model.md — `LineCore` (`Manifold<Domain, T>`) and orthogonal ECS components.
[^line-projection-doc]: This bundle: line-projection.md — Bidirectional Lenses and explicit `lens_mask`.
