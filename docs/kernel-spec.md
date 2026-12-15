---
type: Reference
title: "mo2d Kernel Spec (One-Page Authoritative Summary, D1–D34)"
description: The single-page normative kernel specification for AI compilers and human contributors — 3 strictly orthogonal ECS components (`LineCore` / `Manifold<Domain, T>` with unified `SegmentKernel<T>`, D22/D25/D26; unified recursive Render Tree component `RenderNode` collapsing `Group` + `RenderBind` + whole `DerivedPaths` consumption, D24/D26/D30/D33; orthogonal `Paint` component replacing `EntityRef<Paint>`, D27/D30), 4 pure computational operators (`Map` unified via capability-free `Pure Expr AST` absorbing all built-in Map templates under D34 / `Gen` variable-length `DerivedPaths` derivation / `Solve` / `Fold`, D23/D24/D31/D33/D34), global read-only `AssetRef` boundary (D27/D31), static `EntityId` addressing closure + non-addressable `DerivedPaths` Geometry Stream (D18/D33), strict Truth-vs-Codec separation (D25), render-isomorphic Bidirectional Lenses with direct L4 `Command` dispatch and `lens_mask` (D17/D29/D32), AOT multi-target lowering, and Effect-as-Data.
tags: [kernel-spec, reference, ecs, aot, effects, lens, ai-native, manifold, d25, d26, d27, d28, d29, d30, d31, d32, d33, d34]
status: draft
generated: { by: zcode-agent/gemini-3.1-pro, at: "2026-12-15T06:15:32Z" }
sources:
  - id: decisions-doc
    resource: /decisions.md
    title: "This bundle: Architecture Decision Register (D1–D34)"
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
> (consolidated from [decisions.md](decisions.md) D1–D34[^decisions-doc]). For rationale and domain
> mappings see [architecture.md](architecture.md)[^architecture-doc], [relations.md](relations.md)[^relations-doc],
> [line-model.md](line-model.md)[^line-model-doc], and [line-projection.md](line-projection.md)[^line-projection-doc].

## 1. Core Equations & Invariants

```text
Frame   = Render(doc, tick, camera, lens_mask)            # Pure, zero hidden session state (D17)
target  = Map(PureExpr, inputs)                           # Capability-free Pure Expr AST (D20/D34)
(Σ_{t+1}, Effects[]) = Fold(Σ_t, dt, InputManifold(u))          # Causal step + pure-data IO intents (D21)
DerivedPaths         = Gen(inputs)                              # Ephemeral non-addressable Geometry Stream (D31/D33)
```

- **Time (`Tick`)**: `i64` raw ticks (`254,016,000,000 / s`, D7).
- **1D Coordinate (`u`)**: concrete `i64` monotone independent knot key always materialized in memory (`u = tick` in `Time` domain; `k * 2^32` midpoint subdivision in `Space` domain, D18/D22/D25); uniform-grid `"u"` omission lives strictly in the `.mo2d` wire codec.
- **Single-Writer Rule (zero exceptions, D23)**: every target address `(EntityId, Component, FieldPath?, u?)` has at most one writer; multi-source blending is simply an explicit `Map` operator (e.g. `a + b` or `lerp(a, b, w)`), with no special implicit composition node.
- **Static `EntityId` Closure & Non-Addressable `DerivedPaths` (D18/D33)**: all `EntityId`s are created/deleted exclusively by L4 `Command`s (L2 evaluation never spawns runtime entities). Variable-length outputs (`Gen` and `Fold(particles)`) emit an ephemeral **`DerivedPaths`** Geometry Stream `{ producer: EntityId, paths: [DerivedPath { closed, points, kernels }] }` (**not** a 4th persisted ECS component) with zero sub-path `EntityId` and zero `u: i64` keys, keeping static addressing, DAG scheduling, `inval.rs`, SoA buffers, and AOT lowering closed; `RenderNode.derived` or downstream `Gen` consumes the whole stream, and L4 `Command`s bake snapshots into editable `LineCore` entities.
- **Truth Model vs. Wire Codec (D25)**: the in-memory truth layer stores complete canonical typed values only (zero byte-saving `Option` sentinels or lazy normalization passes); wire compactness (`"u"` omission, empty optional arrays, default fields, sparse unknown-key side-tables, and D26 ↔ v1 segment/handle field mapping) lives strictly in the codec.

## 2. Truth Layer (3 Components + 4 Operators + 1 Boundary)

| Category | Primitive | Responsibility & Key Fields |
|---|---|---|
| **Component** | **`LineCore` (`Manifold<Domain, T>`)** *(D14/D16/D18/D22/D25/D26)* | Typed 1D piecewise function `u: i64 ↦ T` (`Domain ∈ {Space(Open\|Loop), Time}`, `T ∈ {Vec3, Scalar, Color, Event}`, concrete `u: i64` always materialized in memory, retiring `NodePos::Tick` & `Node.value`; no paint, no fallback, zero per-knot handles, zero render-only `visible`, zero `closed` on `Time`): `domain`, `knots(u, payload: T)`, `kernels(Step \| Linear \| CubicBezier)` |
| **Component** | **`RenderNode`** *(D12/D15/D24/D26/D28/D30/D33)* | Unified recursive Render Tree node (strictly outside DAG, collapsing `Group` + `RenderBind`): `{ children, intervals, derived?, fillRule, paint?, order, clip?, visible, opacity, blend }` — pure scope when `children` non-empty, drawable when `intervals` `[(curve, from: u, to: u, dir: ±1)]` non-empty (absorbing per-segment stroke visibility & compound contour closure) or when `derived: Option<EntityId>` consumes a whole non-addressable `DerivedPaths` stream (D33), clip-only mask when boundary set without `Paint`; any node carries `clip`/`opacity`/`blend` directly with zero wrapper scope; local `order` (v1 alias `zOrder`) defines deterministic pre-order draw order; `paint: Option<EntityId>` resolves ordinary ECS `(paint.unwrap_or(self), Paint)` |
| **Component** | **`Paint`** *(D27/D30)* | Orthogonal pure-visual appearance component (retiring `EntityRef<Paint>` sum type and standalone copy-on-apply `Style` templates in v2/ECS): `{ stroke?: StrokeSpec(width, color, widthProfile, colorProfile), fill?: FillSource::Solid \| Media(AssetRef) }` — attached directly on a drawable entity (`RenderNode + Paint`) or placed on a standalone shared entity referenced by `RenderNode.paint` (`paintRef` in v1); zero non-visual assets |
| **Operator** | **`Map`** *(D15/D20/D23/D24/D31/D34)* | Single unified topology-preserving stateless closed-form pure function `f(inputs) → target` in DAG whose body is a capability-free **`Pure Expr AST`** `{ reads, writes, body: PureExpr }` (fixed knot/buffer shape, branch-free & compile-time inlinable into AOT `--target wgsl` shaders with zero dynamic allocation; zero built-in Map sub-primitives in the kernel): former built-in variants (`bind` skinning, `transformBox`, `track`, `oscillate`, `propagate`, `gradient`, `share`, 1D paint profiles, multi-source blending) are named standard-library `Pure Expr AST` templates/sugar unified on one path with C1 custom `Map` operators |
| **Operator** | **`Gen`** *(D20/D27/D31/D33)* | Stateless deterministic variable-length topology derivation `Gen(inputs) → DerivedPaths` in DAG (output path/vertex count depends on runtime inputs — explicit DAG allocation & geometry-kernel boundary executed on CPU Oracle, AOT `--target wasm`/`--target svg`, or GPU pre-pass rather than branch-free shader inlining; emits non-addressable Geometry Stream `DerivedPaths` with zero runtime `EntityId`/`u`, consumed whole by `RenderNode.derived` or downstream `Gen`, baked to `LineCore` only via L4 `Command`): `derive` (parametric shapes, 2D booleans, `Font` `AssetRef` text→glyph contours, stroke expand, loft, visual-hull derivation) |
| **Operator** | **`Solve`** *(D15/D18/D23)* | Topology-preserving iterative intra-step geometric fixed-point projection `x_{k+1} = Proj(x_k)`: undirected Cartesian `constraint` (`Pin < Driven < Free`, rest-length, angle limits, bidirectional coincident sharing) |
| **Operator** | **`Fold`** *(D15/D21/D27/D28/D33)* | Inter-step causal stepping `(Σ_{t+1}, Effects[]) = Fold(Σ_t, dt, InputManifold(u))`: `simulate` (240 Hz Verlet), seeded `particles` (spawner mode emitting non-addressable `DerivedPaths` Geometry Streams alongside causal state), guarded `respond` + `Effects[]` outbox (incl. `audio.play` consuming `Audio` `AssetRef`) |
| **Boundary** | **`AssetRef { uri, kind }`** *(D27/D31)* | Only non-entity global read-only boundary: external / tail-`--BLOBS--` payloads routed strictly by `AssetKind` — `Bitmap`/`Video` → `FillSource::Media(AssetRef)` inside `Paint`; `Font` → `Gen` variable-length glyph contour derivation; `Audio` → `Fold` (`audio.play`) or `Map` (never enters `RenderNode` or Render Tree) |

- **Addressing (D18/D33)**: `(EntityId, Component, FieldPath?, u?)` — zero array-index slots, zero `Anchor` entity promotion, and static `EntityId` closure (non-addressable `DerivedPaths` interiors cannot be targeted by `Map`, `Solve`, or `RenderNode.intervals`). Cross-line sharing uses explicit `Map` (master→slave identity) or `Solve` (bidirectional coincident).

## 3. Dual First-Class User Interfaces

| User | Interface | Primitives & Operations |
|---|---|---|
| **Human** | **2D Stage + `Bidirectional Lens`** *(D8/D14/D17)* | `lens_mask = None` renders document geometry + explicit stage controls cleanly; `lens_mask = Inspect(...)` projects 0D ports/toggles, 1D sliders/order lines, 2D color/vector discs, label capsules, wires, and read-only `gesture/*` phase lanes. **Render isomorphism + direct Command dispatch (D29/D30/D32)**: rendering lowers transient lenses strictly to transient `LineCore + RenderNode + Paint` primitives (+ read-only `LensTarget`) on the single pipeline, never persisted; interaction emits ordinary L4 `Command`s / `tx` batches directly with zero write-back `Map`. **5 operations**: `draw`, `drag`, `connect`, `scrub`, `tap` |
| **AI** | **Command Protocol + `Query ECS`** *(D2/D13/D19)* | Write via versioned JSON commands (`MCP apply/list/screenshot`, atomic `tx { intent, cmds }`); read live entities + compile-time Rust schemas projected as a **virtual read-only `mo2d/*` view** (D19, zero runtime bootstrap replay) |

## 4. Compilation, Execution & Side Effects (AOT + Effect-as-Data)

1. **Authoring & Golden Oracle**: zero-dependency Rust **CPU Oracle** evaluates `Pure Expr AST` (`Map`), `Gen` geometry kernels, and `Solve`/`Fold` directly at zero compile latency (`demo/frozen.json` byte-determinism gate).
2. **AOT Multi-Target Lowering (`mo2d compile`, D20/D31/D33/D34)**: `.mo2d` is a static typed dataflow graph with capability-free `Pure Expr AST`s unifying all `Map` operators (standard-library templates + C1 custom `Map` alike; zero pointers, zero IO, zero unbounded loops → **no secondary Wasm sandbox**). The AOT compiler lowers directly to zero-runtime deliverables: `--target svg`, `--target wgsl` (`Map` `Pure Expr AST`s inlined directly into compute/vertex shaders over static SoA buffers; `Gen` stays on CPU Oracle, `--target wasm`/`--target svg`, or GPU pre-pass emitting `DerivedPaths`), and `--target wasm` (standalone compiled state machine + geometry kernels).
3. **Real-World Side Effects (D21)**: `Fold` emits pure-data `Effects[]` intents; external **Host Effect Handlers** (browser JS, native host, or Mock/Log handler during replay) execute whitelisted IO and feed async results back as knots on the document `Manifold<Time, Event>`.

> **As-built status**: the v1 engine (`engine/src/model.rs`) passes all 47+ tests and frozen gates on flat `Line`/`Node`/`RelationKind`/`Document.events`, with D25 concrete `Node.u: i64` + wire-codec isolation, D26 `ManifoldDomain` / `SegmentKernel` projection, D27 `AssetRef` / `paintRef` / `style.set` & `query(kind="assets")`, D28 `StrictRenderBindOnly` & `InputManifold`, D30 unified `RenderNode` + orthogonal `Paint` ECS projection (`Document::{render_nodes, paint_component}`, `D15Role::StructuralRenderNode`, `query(kind="renderNodes")`, and 3-component virtual schema `LineCore`/`RenderNode`/`Paint`, retiring `PaintBinding`), D31 `Map`/`Gen` split (`D15Role::OperatorGen`, `D15Role::{is_aot_inlinable, preserves_topology}`, `AssetKind::primary_consumer`, `query(kind="relations")` inlinability flags, and 4-operator virtual schema `Map`/`Gen`/`Solve`/`Fold`), D32 render-side lens isomorphism + direct L4 `Command` dispatch (`LensOverlay`/`LensTarget` in `render.rs`, `LensGesture`/`command_from_lens_gesture` in `command.rs`), D33 non-addressable `DerivedPaths` closure (`DerivedPath`/`DerivedPaths`, `RenderNode.derived`, `D15Role::{can_emit_derived_paths, output_kind}`, `EvalFrame.derived_streams`, `validate.rs` D33 addressing closure, `query(kind="derivedStreams")`, and `mo2d/stream/DerivedPaths` + `mo2d/validator/static-addressing` virtual schema), and D34 `Pure Expr AST` unification (`engine/src/expr.rs` lowering `bind`/`share`/`track`/`gradient`/`oscillate`/`transformBox` into `MapProgram`/`PureExpr` with exact parity vs `eval::evaluate`, `RelationKind::{map_template, lowers_to_pure_expr}`, `D15Role::body_kind`, `query(kind="mapPrograms")`, and `mo2d/ast/PureExpr` virtual schema) already landed; D10 and D12–D34 define the target v2/ECS architecture with deterministic v1 → v2 migration (retiring standalone copy-on-apply `Style` templates in v2/ECS).

[^decisions-doc]: This bundle: decisions.md — Architecture Decision Register (D1–D34).
[^architecture-doc]: This bundle: architecture.md — Layering, AOT lowering, virtual Query ECS, and storage format.
[^relations-doc]: This bundle: relations.md — Addressing, structural bindings, and computational operators.
[^line-model-doc]: This bundle: line-model.md — `LineCore` (`Manifold<Domain, T>`) and orthogonal ECS components.
[^line-projection-doc]: This bundle: line-projection.md — Bidirectional Lenses and explicit `lens_mask`.
