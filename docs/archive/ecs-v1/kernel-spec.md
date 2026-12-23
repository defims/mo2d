---
type: Reference
title: "mo2d Kernel Spec (One-Page Authoritative Summary, D1–D46)"
description: The single-page normative kernel specification for AI compilers and human contributors — 3 strictly orthogonal ECS components (`LineCore` / `Manifold<Domain, T>` with `T ∈ {Vec3, Scalar, Color}` and domain-orthogonal `CurveKernel` / `ChannelKernel`, D22/D25/D26/D42/D44; orthogonal sum-type Render Tree component `RenderNode` decomposed into common compositing fields incl. affine `transform: Transform` + mutually exclusive `RenderContent` (`Scope` / `Intervals` / `Derived`) + explicit `PaintSource` (`SelfPaint` / `Shared` / `ClipOnly`) + `order` pre-order / `DepthFunc::LessEqual` 2.5D contract & non-default `Scope` flattening barrier with zero `is_3d`/`depthMode` switches, D24/D26/D30/D33/D34/D37/D41; orthogonal `Paint` owning read-only L3-sampled `width_profile`/`color_profile` via normalized `t ∈ [0,1]` → `[u_min, u_max]`, `FillSource::Gradient { kind, axis, ramp }`, and topology-invariant rest-coord `FillSource::Media(AssetRef)` UVs replacing `EntityRef<Paint>`, D27/D30/D36/D42/D44), 4 pure computational operators (`Map { target, expr: PureExpr }` collapsed to a single `PureExpr` + 3 mathematical intrinsics `sample`/`box_xform`/`lbs_deform` in native `Vec3` with L1 write/compile-time lossless algebraic canonicalization, `BoxXform { rest_box, curr_box } -> Transform`, and deterministic `LbsDeform { rest_bones, curr_bones, falloff, pos }` / `Gen { kind: GenKernel }` collapsed to 3 irreducible local 2D XY topology kernels `Bool2D`/`Offset2D`/`TextOutline` over `GeomSource::{Intervals, Derived}` with compile-time `GenCapMask` AOT dead-kernel tree-shaking while parametric shapes move to L4 `macro.draw_shape` and `visual-hull`/`loft` move to L4 authoring commands / pure `Solve` in native `Vec3` as sole writer of constrained `LineCore.pos` via explicit `Solve.targets` / `Fold` partitioned by entity into `CausalStore` with dual-clock `FoldKernel::{Discrete, Integrate}` consuming separated `EventLog` with `overlap`/surface hit-testing locked to 2D projected plane under accumulated `RenderNode.transform`, purified under D23/D24/D31/D33/D35–D37/D39–D45), global read-only `AssetRef` boundary (D27/D31/D39), separated `EventLog` discrete input stream (D42), static `EntityId` addressing closure + non-addressable `DerivedPaths` Geometry Stream (D18/D33/D35), strict Truth-vs-Codec separation (D25/D34), render-isomorphic Bidirectional Lenses with direct L4 `Command` dispatch, `lens_mask`, and D40/D43/D46 semantic invariance (Source-Manifold Intrinsic Projection from `PureExpr` Read-Set & `Sample`/`BoxXform`/`LbsDeform` references + L4 exact closed-form affine inverse write-back restricted strictly to a finite canonical affine normal form & Read-Only + Jump Wire(s) locks preventing CAS creep, D17/D29/D32/D36/D40/D43/D46), L4 stateless declarative semantic macros (`Macro -> tx { intent, cmds }`, 4 minimal orthogonal families, `mo2d/macro/*` D19 virtual view, zero truth footprint, D38), AOT single-IR multi-target lowering with `GenCapMask` tree-shaking, and Effect-as-Data.
tags: [kernel-spec, reference, ecs, aot, effects, lens, ai-native, manifold, event-log, d25, d26, d27, d28, d29, d30, d31, d32, d33, d34, d35, d36, d37, d38, d39, d40, d41, d42, d43, d44, d45, d46]
status: deprecated
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-16T07:32:19Z" }
sources:
  - id: decisions-doc
    resource: /decisions.md
    title: "This bundle: Architecture Decision Register (D1–D46)"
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

**English** *(archived primary — Chinese twin retired to reduce archive maintenance overhead)*

# mo2d Kernel Spec (One-Page Summary)

> **This page is the minimal compilation target for AI and the fast-start reference for humans**
> (consolidated from [decisions.md](decisions.md) D1–D46[^decisions-doc]). For rationale and domain
> mappings see [architecture.md](architecture.md)[^architecture-doc], [relations.md](relations.md)[^relations-doc],
> [line-model.md](line-model.md)[^line-model-doc], and [line-projection.md](line-projection.md)[^line-projection-doc].

## 1. Core Equations & Invariants

```text
Frame   = Render(doc, tick, camera, lens_mask)                          # Pure, zero hidden session state (D17)
(CausalStore', Effects[]) = Fold(CausalStore, dt, EventLog)             # Per-entity causal step + pure-data IO intents (D21/D35/D42)
DerivedPaths              = Gen(inputs) | Slice.project(ParticlePool)   # Ephemeral non-addressable Geometry Stream (D31/D33/D35)
```

- **Time (`Tick`)**: `i64` raw ticks (`254,016,000,000 / s`, D7).
- **1D Coordinate (`u`)**: concrete `i64` monotone independent knot key always materialized in memory (`u = tick` in `Time` domain; `k * 2^32` midpoint subdivision in `Space` domain, D18/D22/D25); uniform-grid `"u"` omission lives strictly in the `.mo2d` wire codec.
- **Single-Writer Rule (zero exceptions, D23/D45)**: every target address `(EntityId, Component, FieldPath?, u?)` has at most one writer; multi-source blending is simply an explicit `Map` operator (e.g. `a + b` or `lerp(a, b, w)`), with no special implicit composition node. Under **D45**, `Solve` never performs implicit post-driver RMW mutation on constrained `LineCore.pos` — upstream position drivers target explicit **`Solve.targets`** slots while `Solve` is the sole exclusive writer of constrained `LineCore.pos` (making Single-Writer 100% zero-exception).
- **Static `EntityId` Closure & Non-Addressable `DerivedPaths` (D18/D33/D35)**: all `EntityId`s are created/deleted exclusively by L4 `Command`s (L2 evaluation never spawns runtime entities). Variable-length outputs (`Gen` and `Slice`-projected `Fold(particles)`) emit an ephemeral **`DerivedPaths`** Geometry Stream `{ producer: EntityId, paths: [DerivedPath { closed, points, kernels }] }` (**not** a 4th persisted ECS component) with zero sub-path `EntityId` and zero `u: i64` keys, keeping static addressing, DAG scheduling, `inval.rs`, SoA buffers, and AOT lowering closed; under **D35**, `Fold(0 → t)` steps pure numeric `ParticlePool(ParticleDynamicsSoA)` state only and `Slice` materializes `particles` `DerivedPaths` once lazily at target `t`. `RenderContent::Derived { producer, .. }` or downstream `Gen` consumes the whole stream, and L4 `Command`s bake snapshots into editable `LineCore` entities.
- **Truth Model vs. Wire Codec (D25/D34)**: the in-memory truth layer stores complete canonical typed values only (zero byte-saving `Option` sentinels, lazy normalization passes, or ambiguous all-optional polymorphic structs); wire compactness (`"u"` omission, empty optional arrays, default fields, sparse unknown-key side-tables, `"kind"`/`"paint"` discriminant serialization, and legacy v1/pre-D34 compatibility mapping) lives strictly in the codec.

## 2. Truth Layer (3 Components + 4 Operators + 1 Boundary + EventLog)

| Category | Primitive | Responsibility & Key Fields |
|---|---|---|
| **Component** | **`LineCore` (`Manifold<Domain, T>`)** *(D14/D16/D18/D22/D25/D26/D42/D44)* | Typed 1D piecewise function `u: i64 ↦ T` (`Domain ∈ {Space(Open\|Loop), Time}`, strictly `T ∈ {Vec3, Scalar, Color}` with **zero `Vec2` exceptions** under D42/D44 — explicit B5 warp grids use `Manifold<Space, Vec3> (z=0)`; concrete strictly monotone unique `u: i64` always materialized in memory, retiring `NodePos::Tick` & `Node.value`; no paint, no fallback, zero per-knot handles, zero render-only `visible`, zero `closed` on `Time`): `domain`, `knots(u, payload: T)`, and domain-orthogonal interpolation kernels (**`CurveKernel`**: `Linear \| CubicBezierSpace` for `Manifold<Space, Vec3>`, forbidding `Step` jumps on spatial curves; **`ChannelKernel`**: `Step \| Linear \| EaseBezier` for `Manifold<Time, T>` and `Manifold<Space, Scalar \| Color>`, D44) |
| **Component** | **`RenderNode`** *(D12/D15/D24/D26/D28/D30/D33/D34/D37/D41)* | Orthogonal recursive Render Tree node (strictly outside DAG): `{ content: RenderContent, transform: Transform, order: i64, clip: Option<EntityId>, visible: bool, opacity: f32, blend: BlendMode }` where `transform: Transform` (default `Transform::IDENTITY`, D41) is an affine/rigid `Vec3` coordinate frame composing multiplicatively ($M_{\text{world}} = M_{\text{parent}} \cdot M_{\text{local}}$) in $O(1)$ without mutating descendant `LineCore` knots or re-running upstream `Gen`; mutually exclusive `RenderContent` ∈ `{ Scope { children }, Intervals { intervals, fill_rule, paint }, Derived { producer, fill_rule, paint } }` and `PaintSource` ∈ `{ SelfPaint, Shared(EntityId), ClipOnly }`. `Scope` is a pure container (forbids carrying geometry; a boxed container composes `Scope` + first child background `Intervals` + `Map` targeting `(scope_id, RenderNode, transform)` via `BoxXform`); `Intervals` draws oriented curve intervals `[(curve, from: u, to: u, dir: ±1)]`; `Derived` consumes a whole `DerivedPaths` stream (D33); local `order` (v1 alias `zOrder`) defines deterministic pre-order submission paired with fixed `DepthFunc::LessEqual` (`<=`) (zero `is_3d`/`depthMode` switches; non-default `Scope` acts as an offscreen flattening barrier, §2.4) |
| **Component** | **`Paint`** *(D27/D30/D34/D36/D42/D44)* | Orthogonal pure-visual appearance component (retiring `EntityRef<Paint>` sum type and standalone copy-on-apply `Style` templates in v2/ECS): `{ stroke?: StrokeSpec(width, color, width_profile: Option<EntityId>, color_profile: Option<EntityId>), fill?: FillSource::Solid \| Gradient { kind: GradientKind /* Linear \| Radial */, axis: EntityId /* 2-knot Manifold<Space, Vec3> */, ramp: EntityId /* Manifold<Space, Color> */ } \| Media(AssetRef) }` — attached on `self` (`PaintSource::SelfPaint`) or on a shared entity (`PaintSource::Shared(EntityId)`, v1 `paintRef`); `width_profile`, `color_profile`, and `FillSource::Gradient { axis, ramp }` hold **read-only `LineCore` manifold references sampled continuously during L3 rasterization/stroke tessellation** with **zero L2 DAG execution** (`width_profile`/`color_profile` sample via normalized curve-span progress `t ∈ [0, 1]` mapped linearly onto `[u_min, u_max]` so knot insertion/subdivision never distorts profiles; `inval.rs` tracks `LineCore → RenderNode` render-dirty invalidation edges from **both** `axis` and `ramp` as well as profiles, D36/D44); under **D42/D44**, default `FillSource::Media(AssetRef)` UVs project topology-invariantly via rest-coordinate affine/box projection relative to rest bounds (explicit B5 warp grids use `Manifold<Space, Vec3> (z=0)`, zero `Vec2`); zero non-visual assets |
| **Operator** | **`Map`** *(D15/D20/D23/D24/D31/D36/D37/D41/D42/D45)* | Single topology-preserving stateless pure mapping **`Map { target: Addr, expr: PureExpr }`** in DAG (native `Vec3` arithmetic under D3/D37; strict D23/D45 Single-Writer — targets unconstrained `LineCore.pos`, `Solve.targets` for constrained lines, or properties/`RenderNode.transform`; handles non-rigid vertex deformation and target-port mapping orthogonally to ancestor `RenderNode.transform`; `target` may target a whole `LineCore` column using read-only implicit `self.rest_pos` / `self.u` for per-knot SIMD and WGSL Compute parallelism, or target `(id, RenderNode, transform)` directly via `BoxXform`; read sets extract statically from `PureExpr`). Abolishes domain-named enum branches and the predefined-enum vs. C1-custom AST split: `PureExpr` retains only **3 irreducible mathematical intrinsics** — `sample(manifold_id, u_expr)` (`track` with `u = tick`, numeric LUTs, 1D LUTs), `box_xform(rest_box, curr_box)` (returns `Transform` directly, D41), and `lbs_deform(rest_bones, curr_bones, falloff, pos)` (deterministic falloff replacing phantom `weights`, D42); legacy domain nouns (`track`, `oscillate`, `propagate`, `share`, `bind`, `transformBox`) demote to L4 authoring macros (§2.3) |
| **Operator** | **`Gen`** *(D20/D27/D31/D33/D37/D39/D41/D44)* | Collapsed stateless deterministic variable-length topology derivation **`Gen { kind: GenKernel } → DerivedPaths`** in DAG (locked strictly to the **local 2D XY plane** before `RenderNode.transform`, projecting inputs to XY and ignoring `z`, zero 3D CSG under D11/D37/D41). Contains **only 3 irreducible 2D topology kernels**: **`Bool2D`** (2D boolean clipping), **`Offset2D`** (2D contour offset & stroke expansion with optional `width_profile` manifold sampled via normalized `t ∈ [0, 1]` → `[u_min, u_max]`, D44), and **`TextOutline`** (sole operator allowed to consume `AssetKind::Font` `AssetRef`), uniformly accepting `GeomSource::{Intervals, Derived}` for chained `Gen` pipelines and emitting ephemeral non-addressable `DerivedPaths` consumed whole by `RenderContent::Derived` or baked via L4 `bake` commands. Parametric basic shapes (circles/ellipses, rects/rounded rects, regular polygons, stars, grids) are **forbidden in `Gen`** and move to D38 L4 `macro.draw_shape`; one-shot `visual-hull` / `loft` move to L4 authoring commands. Enables compile-time `GenCapMask` AOT dead-kernel tree-shaking (§2.5) |
| **Operator** | **`Solve`** *(D15/D18/D23/D37/D45)* | Pure topology-preserving iterative intra-step geometric fixed-point projection in native `Vec3` (D3/D37/D45): `LineCore.pos = Solve(rest_geometry, targets, pins, limits)` (`reads: [rest_geometry, targets] -> writes: [LineCore.pos]`) for undirected Cartesian `constraint` (`Pin < Driven < Free`, rest-length, angle limits, bidirectional coincident sharing). Upstream drivers target explicit **`Solve.targets`** slots, making **`Solve` the sole exclusive writer of constrained `LineCore.pos`** with zero RMW exceptions to D23 Single-Writer |
| **Operator** | **`Fold`** *(D15/D21/D27/D28/D33/D35/D37/D41/D42)* | Inter-step causal stepping partitioned by entity into `CausalStore = BTreeMap<EntityId, SigmaSlot>` (`Discrete` / `VerletChain` / `ParticlePool`) via dual-clock `FoldKernel::{Discrete(RespondSpec), Integrate(IntegrateSpec)}`, directly consuming the separated **`EventLog`** discrete input stream (D42): `Discrete` (sparse event/edge-triggered `respond`, with `overlap(A, B)` & surface hit-testing locked to **2D projected-plane / stage-surface intersection** evaluated after accumulated world `RenderNode.transform` under D11/D37/D41) is the sole emitter of pure-data `Effects[]` (incl. `audio.play` consuming `Audio` `AssetRef`), while `Integrate` (240 Hz symplectic grid `k · Δ_sim` for `simulate` Verlet chains & seeded `particles` numeric `ParticleDynamicsSoA`) evolves pure numeric dynamics with zero `Effects[]` and zero intermediate `DerivedPaths` construction — `Slice` lazily materializes `particles` `DerivedPaths` once at target `t` (§2.2) |
| **Input Stream** | **`EventLog`** *(D10/D28/D35/D42)* | Dedicated append-only, reversible discrete event log `[(tick: i64, seq: u32, Event)]` separated out of `LineCore` (D42): allows multiple same-`tick` events ordered deterministically by `(tick, seq)` with zero interpolation kernels; edited via reversible L4 commands (`event.fire`, `event.delete`, `event.clear`), pruned per causal component by D35 `--no-save` Horizon Compaction, queried via `query(kind="events")`, and projected read-only as `gesture/<target>` step (`im=3`) phase lanes |
| **Boundary** | **`AssetRef { uri, kind }`** *(D27/D31/D39)* | Only non-entity global read-only boundary: external / tail-`--BLOBS--` payloads routed strictly by `AssetKind` — `Bitmap`/`Video` → `FillSource::Media(AssetRef)` inside `Paint`; `Font` → `GenKernel::TextOutline` (sole `Font` consumer, D39); `Audio` → `Fold` (`audio.play`) or `Map` (never enters `RenderNode` or Render Tree) |

- **Addressing (D18/D33/D34)**: `(EntityId, Component, FieldPath?, u?)` — zero array-index slots, zero `Anchor` entity promotion, and static `EntityId` closure (non-addressable `DerivedPaths` interiors cannot be targeted by `Map`, `Solve`, or `RenderContent::Intervals`). Cross-line sharing uses explicit `Map` (master→slave identity) or `Solve` (bidirectional coincident).

### 2.1 `RenderNode` Orthogonal Sum-Type, Validation & v2 Wire Schema (D34 / D41)

```rust
pub struct RenderNode {
    pub content: RenderContent,
    pub transform: Transform, // Affine/rigid Vec3 frame (default Transform::IDENTITY; composes M_world = M_parent * M_local, D41)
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

- **Three boundary axioms (D34 / D41)**: ① **Container vs. self-drawing separation**: `Scope` never carries `intervals` or `derived` — a boxed container composes `Scope` + first child background `Intervals` + **one** `Map` driving `(scope_id, RenderNode, transform)` via `BoxXform { rest_box, curr_box }`. ② **Affine coordinate frames vs. non-rigid topology deformation (D41)**: `RenderNode.transform` handles affine/similarity coordinate composition only ($O(1)$ subtree transforms with zero `LineCore` knot mutation and zero `Gen` re-runs), while non-rigid deformations (`LbsDeform`, per-knot waves) stay inside `Map`, composing cleanly orthogonal to ancestor `RenderNode.transform` with zero D23 single-writer collision. ③ **Explicit validation (no silent mask fallback)**: `validate` rejects missing `(self, Paint)` on `PaintSource::SelfPaint` as an explicit error, checks target `Paint` integrity on `Shared(id)`, enforces acyclic `Scope.children` references, and checks `Derived.producer` outputs `DerivedPaths` (while `ClipOnly` explicitly marks pure geometric masks).
- **v2 `.mo2d` JSON Wire Schema**: uses explicit discriminant `"kind": "scope" | "intervals" | "derived"`, optional `"transform"` (defaults to identity in memory, D25/D41), and explicit `"paint": "self" | { "shared": "<EntityId>" } | "clipOnly"`, while the codec preserves backward compatibility with legacy v1 / pre-D34 layouts:

```jsonc
{ "kind": "scope",     "children": ["bg_rect", "arm"], "transform": { "t": [0, 0, 0] }, "order": 0, "clip": "mask_a", "visible": true, "opacity": 1.0, "blend": "normal" }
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

### 2.3 Collapsed `Map` (`PureExpr`), L1 Canonicalization & L3 `Paint` Sampling Boundary (D36 / D40 / D41 / D42 / D44 / D46)

```rust
pub struct Map {
    pub target: Addr,    // D23/D45 single writer; targets unconstrained `LineCore.pos`, `Solve.targets`, field, `RenderNode.transform`, or whole column via `self.rest_pos`/`self.u`
    pub expr: PureExpr,  // Capability-free expression; L1 lossless canonicalization runs on write/compile; static traversal extracts Read-Set
}

/// Only 3 irreducible mathematical intrinsics inside `PureExpr` (alongside arithmetic/trig/vector/lerp/select + `self.rest_pos` / `self.u`):
pub enum Intrinsic {
    Sample { manifold_id: EntityId, u_expr: Box<PureExpr> },                   // `track` (`u = tick`), numeric LUTs, 1D manifold LUTs
    BoxXform { rest_box: EntityId, curr_box: EntityId },                       // 4-point similarity/affine `transformBox` -> `Transform` (D41)
    LbsDeform { rest_bones: EntityId, curr_bones: EntityId, falloff: f32, pos: Box<PureExpr> }, // Deterministic-falloff `bind` skinning (D42)
}
```

- **First-principles cuts (D36 / D40 / D41 / D42 / D44 / D46)**:
  1. **L3 render-time sampling & topology-invariant media UV move to `Paint` (D36 / D42 / D44)**: `width_profile: Option<EntityId>`, `color_profile: Option<EntityId>`, and surface fill gradient ramps `FillSource::Gradient { kind, axis, ramp }` (`kind ∈ {Linear, Radial}`, `axis`: 2-knot `Manifold<Space, Vec3>`, `ramp`: `Manifold<Space, Color>`) leave DAG `Map` and live as read-only `LineCore` references on `Paint`, sampled continuously during L3 rasterization/stroke tessellation (`width_profile`/`color_profile` evaluate at normalized curve-span progress `t ∈ [0, 1]` mapped linearly onto `[u_min, u_max]` so geometric knot insertion/subdivision never distorts profiles; `inval.rs` tracks `LineCore → RenderNode` render-dirty edges from **both** `axis` and `ramp` as well as profiles). Under **D42/D44**, default `FillSource::Media(AssetRef)` UVs project monotonically from rest coordinates relative to rest bounds (zero `Node.uv` knot-index fragility; explicit B5 bitmap warp meshes unify onto `Manifold<Space, Vec3> (z=0)` with zero `Vec2` exceptions).
  2. **`Map` collapses to `PureExpr` + 3 purified intrinsics + L1 canonicalization (D36 / D40 / D41 / D42)**: abolishes internal domain-named enum branches (`share`/`propagate`/`oscillate`/`track`/`gradient`/`bind`/`transformBox`) and parallel predefined-enum vs. C1-custom AST AOT codepaths. Under **D41**, `BoxXform { rest_box, curr_box }` drops `pos` and returns `Transform` directly to target `(scope_or_node_id, RenderNode, transform)` in $O(1)$ without mutating descendant `LineCore` knots. Under **D42**, `LbsDeform` removes the phantom `weights: EntityId` reference and computes skinning weights deterministically from `(rest_bones, pos, falloff)` (matching CPU Oracle `eval.rs` smooth falloff, reserving optional sparse per-knot override arrays strictly inside the `LbsDeform` spec if manually painted). Before persisting/validating `Map { target, expr }` or lowering for evaluation/AOT, **L1 runs a deterministic lossless algebraic canonicalization pass** (`1.0 * x -> x`, `x + 0.0 -> x`, `lerp(a, b, 0.0) -> a`, pure constant folding); read sets extract statically from `PureExpr`, and whole-column targets bind read-only `self.rest_pos` / `self.u` for per-knot SIMD and WGSL Compute execution.
  3. **Legacy domain nouns demote to L4 authoring macros & D40/D43/D46 Lens semantic invariance**: `track`, `oscillate`, `propagate`, `share`, `bind`, and `transformBox` expand deterministically at the L4 command layer (`tx { intent, cmds }`) and AI vocabulary into standard `Map { target, expr }` entities; Bidirectional Lenses **retire fragile outer-AST pattern matching**, project directly from `PureExpr`'s **static Read-Set & `Sample`/`BoxXform`/`LbsDeform` intrinsic references** (D40), and resolve direct stage drags strictly on the **finite canonical affine structural normal form** under **D43/D46** (never growing L1/L4 into a CAS, §3).

### 2.4 `order`, `transform` & `z` Orthogonal Contract & L2 Dimensionality Lock (D37 / D41)

Without adding any mode switches (`is_3d` / `depthMode`) to the pipeline, **D37** + **D41** fix the 2.5D interaction among `RenderNode.order`, `RenderNode.transform`, and `Vec3.z`, plus the dimensionality floor of L2 operators:

1. **Single-rule hardware primitive (`RenderNode.order` pre-order submission + `DepthFunc::LessEqual` (`<=`) + `RenderNode.transform`)**:
   - The render pipeline has **no** "2D mode vs. 3D mode" split and **zero `is_3d` / `depthMode` switches**. Primitives inherit accumulated world affine frames $M_{\text{world}} = M_{\text{parent}} \cdot M_{\text{local}}$ (D41) and are unconditionally submitted in deterministic `RenderNode.order` pre-order traversal order using fixed **`DepthFunc::LessEqual` (`<=`)**:
     - *Pure 2D (`z ≡ 0`)*: `0 <= 0` is always true, so later-submitted (higher `order`) primitives overwrite earlier ones — 100% classical 2D painter's order.
     - *2.5D coplanar (`z₁ == z₂`)*: `LessEqual` breaks depth ties deterministically by `RenderNode.order`, eliminating coplanar Z-fighting with zero extra sort keys.
     - *True 3D occlusion (`z₁ ≠ z₂`)*: nearer pixels write smaller depth and occlude farther ones — 100% compatible with D6 and `a1_scene3d_static_frozen`.
   - **Translucent / blended primitives (`opacity < 1.0` or `blend ≠ Normal`)**: disable `DepthWrite`, keep `DepthTest = LessEqual` (still culled by nearer opaque `z`), and blend strictly in `RenderNode.order` pre-order traversal — never introducing non-deterministic OIT or dynamic polygon splitting.
2. **`Scope` compositing isolation barrier (aligned with W3C Stacking Context)**:
   - **Default `Scope`** (`opacity == 1.0 && blend == Normal && clip == None`): pure logical grouping (while still propagating `RenderNode.transform` multiplicatively down the tree, D41); children participate directly in global `(z, order)` depth testing and submission.
   - **Non-default `Scope`** (`opacity < 1.0`, `blend ≠ Normal`, or `clip.is_some()`): automatically becomes an **offscreen flattening barrier (Isolation Barrier)** — its subtree resolves `(z, order)` inside an isolated buffer, flattens into a single 2D layer, and composites back into its parent at the `Scope`'s own `order`, eliminating cross-container 3D interpenetration ambiguity.
3. **L2 operator dimensionality lock (preserving D11 pure-2D floor)**:
   - **`Map` & `Solve`**: remain native `Vec3` arithmetic (preserving D3/D6 perspective cards, chord-shrinkage-free bones, `RenderNode.transform`, `box_xform`, and `lbs_deform`).
   - **`Gen`** (2D booleans / stroke expand / contour derivation): evaluation domain strictly locked to the **local 2D XY plane before `RenderNode.transform`** (inputs project onto XY before evaluation, ignoring `z` differences); never introduces 3D CSG, and parent `Scope.transform` moves generated `Derived` subtrees in $O(1)$ without re-running `Gen` (D41).
   - **`Fold`** (`overlap(A, B)` collision & surface hit-testing): strictly defined as **2D projected-plane / stage-surface intersection** evaluated on geometry transformed by accumulated world `RenderNode.transform` (closed-region 2D even-odd containment + stroke radius checks, D37/D41), never 3D volumetric collision.

### 2.5 Collapsed `Gen` (3 Irreducible 2D Topology Kernels) & AOT Static Tree-Shaking (D39)

Paralleling D36's 3-intrinsic collapse of `Map`, **D39** preserves the exact `3 components + 4 operators + 1 boundary` count and collapses `Gen` into a closed 3-variant local-2D-XY topology enum:

```rust
pub struct Gen {
    pub kind: GenKernel, // Outputs ephemeral non-addressable DerivedPaths { producer: self_id, paths } (D33)
}

pub enum GenKernel {
    /// 1. 2D boolean clipping kernel: intersection/clipping dynamically creates vertices & closed loops
    Bool2D {
        op: BoolOp,
        subjects: Vec<GeomSource>,
        clips: Vec<GeomSource>,
        fill_rule: FillRule,
    },
    /// 2. 2D contour offset & stroke expansion kernel: miter clipping, self-intersection cleanup, inner/outer splits
    Offset2D {
        source: GeomSource,
        distance: f32,
        width_profile: Option<EntityId>, // Optional read-only 1D Manifold<Space, Scalar> sampled by normalized t ∈ [0, 1] -> [u_min, u_max] (D44)
        join: LineJoin,
        cap: LineCap,
        miter_limit: f32,
    },
    /// 3. Glyph outline extraction kernel: sole operator allowed to consume AssetKind::Font (AssetRef)
    TextOutline {
        font: AssetRef,
        text: TextSource,
        size: f32,
        tracking: f32,
        align: TextAlign,
    },
}

pub enum GeomSource {
    Intervals(Vec<ManifoldInterval>), // Oriented static intervals from LineCore
    Derived(EntityId),                // Whole DerivedPaths stream from an upstream Gen producer (chained Gen)
}
```

- **Three first-principles cuts (D39)**:
  1. **Intra-frame topological mutability boundary (evict parametric shapes & one-shot retopology)**: `Gen` is reserved strictly for evaluations where continuously varying inputs dynamically add/remove closed subpaths or knot topology (non-mappable to fixed `(LineId, u)` keys). Parametric basic shapes (4-segment kappa circles/ellipses, 4/8-knot rects/rounded rects, regular polygons, stars, grids) have deterministic topology at construction time — **strictly forbidden inside `Gen`** — and live exclusively in **D38 L4 `macro.draw_shape`** (expanding via idempotent `Upsert-by-deterministic-ID` directly to knot-addressable `LineCore + Paint + RenderNode`, optionally wired with `Map { target, expr: PureExpr }` for live parameter animation, so dragging a single star corner needs zero bake step and gets `Map` SIMD/`--target wgsl` for free). One-shot authoring retopology (`visual-hull` silhouette hulls and static `loft`) likewise moves to **L4 authoring-time commands/toolchains** emitting ordinary `LineCore` entities.
  2. **Closed 3 irreducible 2D XY kernels + chained `GeomSource`**: strictly locked to the local 2D XY plane (D11/D37, zero 3D CSG); `GeomSource` allows chaining `TextOutline → Offset2D → Bool2D`, feeding `RenderContent::Derived { producer, fill_rule, paint }` directly or baking to ordinary `LineCore` via an explicit L4 `bake` command.
  3. **Compile-time `GenCapMask` & AOT dead-kernel tree-shaking**: because `GenKernel` is a closed 3-variant enum with zero dynamic scripting/reflection, the AOT compiler statically scans the DAG to compute **`GenCapMask ⊆ {BOOL_2D, OFFSET_2D, TEXT_OUTLINE}`** — `--target wasm` completely eliminates polygon clippers, offset expanders, and TTF/OTF font parsers whenever `GenCapMask == ∅` (typical rigged/keyframed/physics animations) and strips font parsing whenever `TEXT_OUTLINE` is absent; `--target svg` evaluates via CPU Oracle at compile time and bakes directly to `<path d="...">` (0 runtime size). `Query ECS` virtual view `mo2d/operator/Gen` (D19) exposes all 3 `GenKernel` schemas and their `GenCapMask` static-linking tags with zero drift.

## 3. Dual First-Class User Interfaces

| User | Interface | Primitives & Operations |
|---|---|---|
| **Human** | **2D Stage + `Bidirectional Lens`** *(D8/D14/D17/D36/D40/D43/D46)* | `lens_mask = None` renders document geometry + explicit stage controls cleanly; `lens_mask = Inspect(...)` projects 0D ports/toggles, 1D sliders/order lines, 2D color/vector discs, label capsules, wires, and read-only `gesture/*` phase lanes (from `EventLog`, D42). **Render isomorphism + direct Command dispatch (D29/D30/D32)**: rendering lowers transient lenses strictly to transient `LineCore + RenderNode + Paint` primitives (+ read-only `LensTarget`) on the single pipeline, never persisted; interaction emits ordinary L4 `Command`s / `tx` batches directly with zero write-back `Map`. **Semantic invariance & Finite Canonical Affine Inversion (D40/D43/D46)**: stage lenses retire fragile outer-AST shape matching and project strictly from `PureExpr`'s static Read-Set & intrinsic references (`Sample` time-domain `Manifold<Time, T>` → unconditional timeline/keyframe-knot sub-track lenses even under outer scaling/offsets or D23 multi-source composition; `BoxXform { curr_box: B }` → direct `node.set(B)` transform-box handles; `LbsDeform { curr_bones: S }` → direct `node.set(S)` skeleton handles); direct drags on `Map`-driven targets resolve inverse keyframing (`node.set { atTick }` / `knot.upsert`) by canonicalizing via L1, freezing non-writable subexpressions at `tick`, and matching strictly against the **finite canonical affine structural normal form** over a single writable `Sample { manifold_id: M, u_expr }` (`sample(M, u)` or top-level `a * sample(M, u) + b` / `sample(M, u) * a + b` with $|a| > \varepsilon$ and zero other syntactic writable `Sample` nodes in `a, b`, emitting exact closed-form `knot.upsert(M, u = u_eval, val = (y' - b)/a)`); anything outside that finite normal form (nonlinear, singular, multi-source, or unexpanded forms — avoiding CAS creep, D46) locks honestly as **Read-Only + Jump Wire(s)** to upstream source-track lenses. **5 operations**: `draw`, `drag`, `connect`, `scrub`, `tap` |
| **AI** | **Command Protocol + `Query ECS`** *(D2/D13/D19/D38/D39)* | Write via versioned JSON commands (`MCP apply/list/screenshot`, atomic `tx { intent, cmds }` expanding L4 stateless declarative semantic macros — §3.1 — deterministically into standard `LineCore`/`RenderNode`/`Paint`/`Map`/`Solve`/`Fold` & `EventLog` commands, D36/D38/D39/D42); read live entities, `EventLog` (`query(kind="events")`), + compile-time Rust schemas (including `mo2d/macro/*` and `mo2d/operator/Gen` with its 3 closed `GenKernel` schemas & `GenCapMask` static-linking tags, D19/D39) projected as a **virtual read-only `mo2d/*` view** (zero runtime bootstrap replay) |

### 3.1 L4 Stateless Declarative Semantic Macros & Protocol Boundary (D38)

The truth layer strictly enforces **zero primitive growth** (`3 components + 4 operators + 1 boundary` unchanged). **L4 Semantic Macros** live exclusively at L4 as stateless compile-time pure expansion functions:

```text
Macro(intent_args, read_only_snapshot) -> tx { intent, cmds: [Atomic_L1_Cmds] }
```

1. **Zero truth footprint ("expand-only, never persisted")**: a macro expands deterministically into atomic L1 commands and vanishes before L1 — L1 (`LineCore`/`RenderNode`/`Paint`), L2 (`Map`/`Gen`/`Solve`/`Fold`), L3 rendering, AOT (`--target svg/wgsl/wasm`), and `.mo2d` files contain **zero** macro entities, macro components, or hidden macro tags. Each invocation expands into one atomic `tx` envelope (`validate` all-or-nothing, single `tx` Undo/Redo), derives deterministic auxiliary `EntityId`s from an explicit root (`<root_id>/box`, `<root_id>/bg`, `<target_id>/track_<field>` per C5, zero randomness), pairs with **D40/D43 Source-Manifold Intrinsic Lens Projection** (`PureExpr` Read-Set & `Sample`/`BoxXform`/`LbsDeform` references + exact closed-form affine inversion / Read-Only + Jump Wire locks) so human stage widgets never depend on fragile outer AST templates, and shares the identical L4 expander between human stage compound gestures and AI MCP calls (100% A6/D8/D32 isomorphism).
2. **4 minimal orthogonal macro families (scoped by AI error-prone invariants)**: defined only where a single intent spans `≥ 3` entity/component wirings or LLM-error-prone trig geometry and big-integer `u = k * 2^32` / `Tick` (`254,016,000,000 / s`) math:
   - `macro.draw_shape` / `macro.framed_scope`: owns all parametric basic shapes (4-segment kappa circles/ellipses, 4/8-knot rects/rounded rects, regular polygons, stars, grids — never routed through `Gen`, D39) with exact fixed-point `u = k * 2^32` knots & Bézier tangents, expanding via idempotent Upsert directly into knot-addressable `LineCore + Paint + RenderNode` (plus optional `Map { target, expr }` parametric linkage) or `Scope + bg Intervals + 4-pt box + one Map { target: (scope_id, RenderNode, transform), expr: BoxXform { rest_box, curr_box } }` (D34/D41).
   - `macro.rig_chain`: polar `(root_pos, [(len, angle_deg, limits?)])` → Cartesian `LineCore` + `Solve(constraint)` rigid length / angle limits / fork coincidence + `Map(lbs_deform)` with deterministic `falloff` (D42).
   - `macro.animate` / `macro.oscillate` / `macro.propagate`: seconds/beats → D7 `Tick`, vernacular feel words (`bounce`/`crisp`/`heavy`, etc.) → `CubicBezier`, building `Manifold<Time, T>` + `Map { target, expr }` (supporting explicit `Add | Lerp` expression merge when `target` already has a writer, preserving D23 Single-Writer).
   - `macro.on_interact`: `trigger(tap|hold|overlap) + guard + motion_keys + effect` → `FoldKernel::Discrete` + left-limit causal guard + local relative `tick - entered_at` track + pure-data `Effects[]` (D35).
3. **D19 self-description, idempotent Upsert & transparent receipts**: static macro schemas & expansion contracts expose read-only under `Query ECS` `mo2d/macro/*` (zero runtime entities or drift); repeated macro calls reconcile via **Upsert-by-deterministic-ID** (macro owns topology existence & wiring; users/follow-up commands edit values without destructive delete-recreate); MCP `apply` returns the expanded `tx` summary + deterministic derived `EntityId` map (e.g. `{ scope, box, bg }`) for immediate surgical follow-up edits.

## 4. Compilation, Execution & Side Effects (AOT + Effect-as-Data)

1. **Authoring & Golden Oracle**: zero-dependency Rust **CPU Oracle** evaluates unified `PureExpr` (`Map` + 3 intrinsics `sample`/`box_xform`/`lbs_deform`), `Gen` 2D topology kernels (`Bool2D`/`Offset2D`/`TextOutline`), `RenderNode.transform` hierarchy, and `Solve`/`Fold(EventLog)` directly at zero compile latency (`demo/frozen.json` byte-determinism gate).
2. **AOT Multi-Target Lowering (`mo2d compile`, D20/D31/D33/D35/D36/D39)**: `.mo2d` is a static typed dataflow graph with capability-free **`PureExpr`** for every `Map` (no pointers, no IO, no unbounded loops → **no secondary Wasm sandbox** and **one unified lowering path**) and a closed 3-variant **`GenKernel`** deriving a static **`GenCapMask ⊆ {BOOL_2D, OFFSET_2D, TEXT_OUTLINE}`** (D39). The AOT compiler lowers directly to zero-runtime deliverables: `--target svg` (evaluates `Gen` via CPU Oracle at compile time and bakes directly to `<path d="...">` with 0 runtime footprint), `--target wgsl` (`Map` `PureExpr` over `self.rest_pos`/`self.u` and uncoupled `FoldKernel::Integrate` physics/particle dynamics lower into compute/vertex shaders over static SoA buffers while `Paint` samples read-only profile/gradient `LineCore`s & rest-coord `Media` UVs at L3, and `Gen` / `Slice` project `DerivedPaths` on CPU Oracle, `--target wasm`/`--target svg`, or GPU pre-pass), and `--target wasm` (standalone compiled `FoldKernel` state/integrator kernels + **only** the `Gen` kernels present in `GenCapMask` — 100% tree-shaking clippers, offset expanders, and TTF/OTF font parsers whenever `GenCapMask == ∅`).
3. **Real-World Side Effects (D21/D35/D42)**: only `FoldKernel::Discrete` emits pure-data `Effects[]` intents (`FoldKernel::Integrate` emits zero `Effects[]`); external **Host Effect Handlers** (browser JS, native host, or Mock/Log handler during replay) execute whitelisted IO and feed async results back as entries on the document **`EventLog`** (`[(tick, seq, Event)]`).

> **As-built status**: the v1 engine (`engine/src/model.rs`) passes all 47+ tests and frozen gates on flat `Line`/`Node`/`RelationKind`/`Document.events`, with D25 concrete `Node.u: i64` + wire-codec isolation, D26 `ManifoldDomain` / `SegmentKernel` projection, D27 `AssetRef` / `paintRef` / `style.set` & `query(kind="assets")`, D28 `StrictRenderBindOnly`, D30 unified `RenderNode` + orthogonal `Paint` ECS projection (`Document::{render_nodes, paint_component}`, `D15Role::StructuralRenderNode`, `query(kind="renderNodes")`, and 3-component virtual schema `LineCore`/`RenderNode`/`Paint`, retiring `PaintBinding`), D31 `Map`/`Gen` split (`D15Role::OperatorGen`, `D15Role::{is_aot_inlinable, preserves_topology}`, `AssetKind::primary_consumer`, `query(kind="relations")` inlinability flags, and 4-operator virtual schema `Map`/`Gen`/`Solve`/`Fold`), D32 render-side lens isomorphism + direct L4 `Command` dispatch (`LensOverlay`/`LensTarget` in `render.rs`, `LensGesture`/`command_from_lens_gesture` in `command.rs`), and D33 non-addressable `DerivedPaths` closure (`DerivedPath`/`DerivedPaths`, `RenderNode.derived`, `D15Role::{can_emit_derived_paths, output_kind}`, `EvalFrame.derived_streams`, `validate.rs` D33 addressing closure, `query(kind="derivedStreams")`, and `mo2d/stream/DerivedPaths` + `mo2d/validator/static-addressing` virtual schema) already landed; **D34** (`RenderContent` sum-type + explicit `PaintSource` decomposition & strict `SelfPaint` validation), **D35** (`CausalStore`/`SigmaSlot`/`FoldKernel` per-entity causal partitioning, component-scoped checkpoints, on-demand `overlap` lockstep, and lazy `Slice` materialization of `particles` `DerivedPaths`), **D36** (L3-sampled `width_profile`/`color_profile` & `FillSource::Gradient` inside `Paint`, `Map` collapsed to `PureExpr` + 3 intrinsics `sample`/`box_xform`/`lbs_deform`, and L4 authoring macros), **D37** (`RenderNode.order` pre-order + `DepthFunc::LessEqual` with zero `is_3d`/`depthMode` switches, non-default `Scope` offscreen flattening barrier, and `Gen`/`Fold` 2D lock vs. `Map`/`Solve` `Vec3`), **D38** (`Macro -> tx { intent, cmds }` L4 stateless declarative semantic macros with zero truth footprint, 4 minimal orthogonal families, `mo2d/macro/*` D19 virtual view, and idempotent Upsert reconciliation), **D39** (`Gen` collapsed to 3 irreducible 2D XY topology kernels `Bool2D`/`Offset2D`/`TextOutline` over `GeomSource::{Intervals, Derived}`, parametric shapes evicted to L4 `macro.draw_shape`, `visual-hull`/`loft` moved to L4 authoring commands, and static `GenCapMask` AOT dead-kernel tree-shaking), **D40/D43/D46** (Bidirectional Lens semantic invariance — Source-Manifold Intrinsic Projection from `PureExpr` static Read-Set & `Sample`/`BoxXform`/`LbsDeform` references retiring fragile outer-AST matching, L4 exact closed-form affine inversion `s' = (y' - b)/a` restricted strictly to a finite canonical affine structural normal form over a single writable `Sample` track & Read-Only + Jump Wire(s) locks preventing CAS creep, and L1 write/compile-time lossless algebraic canonicalization), **D41** (orthogonal `RenderNode.transform: Transform` affine coordinate frames vs. `Map`/`LbsDeform` non-rigid deformation, with `BoxXform { rest_box, curr_box } -> Transform`), **D42** (`EventLog` separated out of `LineCore`, `LbsDeform` deterministic `falloff: f32` replacing phantom `weights`, and topology-invariant rest-coord `Media` UV), **D44** (`FillSource::Gradient { kind, axis, ramp }`, orthogonal `CurveKernel`/`ChannelKernel` + normalized `t ∈ [0,1]` → `[u_min, u_max]` profile lookup, and unifying B5 warp grids onto `Manifold<Space, Vec3> (z=0)` with zero `Vec2`), and **D45** (explicit `Solve.targets` read/write topology making `Solve` sole writer of constrained `LineCore.pos` with zero RMW exceptions to D23 Single-Writer) are design-decided (`tx { intent, cmds }` envelope, vernacular feel mappings, and `Document.events` list model are ready, while `mo2d/macro/*`, `mo2d/operator/Gen` 3-kernel schema upgrade, `GenCapMask` AOT tree-shaking, `RenderNode.transform`, L1 `PureExpr` canonicalization, L4 macro expander, pure `Solve.targets`, and D40/D43/D46 lens engine land with the Phase C AI interface and v2/ECS & AOT backends; current CPU Oracle & wgpu `z-buffer` basic 3D gate `a1_scene3d_static_frozen` stay compatible, while `LessEqual` coplanar tie-breaking, non-default `Scope` flattening, v1 `RelationKind`, legacy `constraint` post-driver RMW, flat D30/D33 `RenderNode`, and single `CausalState` converge during v1 → v2/ECS refactors); D10 and D12–D46 define the target v2/ECS architecture with deterministic v1 → v2 migration (retiring standalone copy-on-apply `Style` templates in v2/ECS).

[^decisions-doc]: This bundle: decisions.md — Architecture Decision Register (D1–D46).
[^architecture-doc]: This bundle: architecture.md — Layering, AOT lowering, virtual Query ECS, and storage format.
[^relations-doc]: This bundle: relations.md — Addressing, structural bindings, and computational operators.
[^line-model-doc]: This bundle: line-model.md — `LineCore` (`Manifold<Domain, T>`) and orthogonal ECS components.
[^line-projection-doc]: This bundle: line-projection.md — Bidirectional Lenses and explicit `lens_mask`.
