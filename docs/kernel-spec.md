---
type: Reference
title: "mo2d Kernel Spec (One-Page Authoritative Summary, D1–D29)"
description: The single-page normative kernel specification for AI compilers and human contributors — 3 orthogonal components (incl. typed 1D manifold `LineCore` / `Manifold<Domain, T>` with unified `SegmentKernel<T>`, D22/D25/D26; decoupled Render Scope `Group` & pure-visual Drawable Leaf `RenderBind { intervals, paint: Paint | EntityRef<Paint>, order }`, D24/D26/D27), 3 pure computational operators (`Map`/`Solve`/`Fold`, purified under D23/D24), global read-only `AssetRef` boundary (D27), unified addressing, strict Truth-vs-Codec separation (D25), Bidirectional Lenses with lens_mask, AOT multi-target lowering, and Effect-as-Data.
tags: [kernel-spec, reference, ecs, aot, effects, lens, ai-native, manifold, d25, d26, d27, d28]
status: draft
generated: { by: zcode-agent/gemini-3.1-pro, at: "2026-12-14T12:09:52Z" }
sources:
  - id: decisions-doc
    resource: /decisions.md
    title: "This bundle: Architecture Decision Register (D1–D29)"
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
> (consolidated from [decisions.md](decisions.md) D1–D29[^decisions-doc]). For rationale and domain
> mappings see [architecture.md](architecture.md)[^architecture-doc], [relations.md](relations.md)[^relations-doc],
> [line-model.md](line-model.md)[^line-model-doc], and [line-projection.md](line-projection.md)[^line-projection-doc].

## 1. Core Equations & Invariants

```text
Frame   = Render(doc, tick, camera, lens_mask)            # Pure, zero hidden session state (D17)
(Σ_{t+1}, Effects[]) = Fold(Σ_t, dt, InputManifold(u))          # Causal step + pure-data IO intents (D21)
```

- **Time (`Tick`)**: `i64` raw ticks (`254,016,000,000 / s`, D7).
- **1D Coordinate (`u`)**: concrete `i64` monotone independent knot key always materialized in memory (`u = tick` in `Time` domain; `k * 2^32` midpoint subdivision in `Space` domain, D18/D22/D25); uniform-grid `"u"` omission lives strictly in the `.mo2d` wire codec.
- **Single-Writer Rule (zero exceptions, D23)**: every target address `(EntityId, Component, FieldPath?, u?)` has at most one writer; multi-source blending is simply an explicit `Map` operator (e.g. `a + b` or `lerp(a, b, w)`), with no special implicit composition node.
- **Truth Model vs. Wire Codec (D25)**: the in-memory truth layer stores complete canonical typed values only (zero byte-saving `Option` sentinels or lazy normalization passes); wire compactness (`"u"` omission, empty optional arrays, default fields, sparse unknown-key side-tables, and D26 ↔ v1 segment/handle field mapping) lives strictly in the codec.

## 2. Truth Layer (3 Components + 3 Operators + 1 Boundary)

| Category | Primitive | Responsibility & Key Fields |
|---|---|---|
| **Component** | **`LineCore` (`Manifold<Domain, T>`)** *(D14/D16/D18/D22/D25/D26)* | Typed 1D piecewise function `u: i64 ↦ T` (`Domain ∈ {Space(Open\|Loop), Time}`, `T ∈ {Vec3, Scalar, Color, Event}`, concrete `u: i64` always materialized in memory, retiring `NodePos::Tick` & `Node.value`; no paint, no fallback, zero per-knot handles, zero render-only `visible`, zero `closed` on `Time`): `domain`, `knots(u, payload: T)`, `kernels(Step \| Linear \| CubicBezier)` |
| **Component** | **`Group`** *(D15/D24)* | Pure Render Scope (interior node of render tree, strictly outside DAG): `members` (child `Group`s/`RenderBind`s), local `order`, `clip: ShapeRef` (sole clip owner), `visibility`, `opacity`, `blend` |
| **Component** | **`RenderBind`** *(D12/D15/D16/D24/D26/D27)* | Pure-visual Drawable Leaf (`{ intervals, paint: Paint \| EntityRef<Paint>, order }`, leaf node of render tree, strictly outside DAG): oriented manifold intervals `[(curve, from: u, to: u, dir: ±1)]` (absorbing per-segment stroke visibility & compound contour closure), `paint` inline or live `EntityRef<Paint>` (shared `Paint` entity; zero non-visual assets; `FillSource::Solid \| Media(AssetRef)` + `StrokeSpec` + `widthProfile`/`colorProfile` + `fillRule`; retiring standalone copy-on-apply `Style` templates in v2/ECS), local `order` (no `clip`; v1 alias `zOrder` + `paintRef`) |
| **Operator** | **`Map`** *(D15/D20/D23/D24/D27)* | Stateless closed-form per-tick pure function `f(inputs) → target` in DAG (branch-free / parallel-inlinable): `bind` (closed-form skinning), `transformBox` (similarity/affine box transform), tracks (`im = 0\|3\|9`), `oscillate`, `propagate`, `gradient`, `derive` (2D booleans / `Font` `AssetRef` glyph contours / stroke), 1D paint profiles, multi-source blending, and C1 custom `Pure Expr AST` |
| **Operator** | **`Solve`** *(D15/D18/D23)* | Iterative intra-step geometric fixed-point projection `x_{k+1} = Proj(x_k)`: undirected Cartesian `constraint` (`Pin < Driven < Free`, rest-length, angle limits, bidirectional coincident sharing) |
| **Operator** | **`Fold`** *(D15/D21/D27/D28)* | Inter-step causal stepping `(Σ_{t+1}, Effects[]) = Fold(Σ_t, dt, InputManifold(u))`: `simulate` (240 Hz Verlet), seeded `particles`, guarded `respond` + `Effects[]` outbox (incl. `audio.play` consuming `Audio` `AssetRef`) |
| **Boundary** | **`AssetRef { uri, kind }`** *(D27)* | Only non-entity global read-only boundary: external / tail-`--BLOBS--` payloads routed strictly by `AssetKind` — `Bitmap`/`Video` → `FillSource::Media(AssetRef)` inside `Paint`; `Font` → `Map.derive`; `Audio` → `Fold` (`audio.play`) or `Map` (never enters `RenderBind` or Render Tree) |

- **Addressing (D18)**: `(EntityId, Component, FieldPath?, u?)` — zero array-index slots, zero `Anchor` entity promotion. Cross-line sharing uses explicit `Map` (master→slave identity) or `Solve` (bidirectional coincident).

## 3. Dual First-Class User Interfaces

| User | Interface | Primitives & Operations |
|---|---|---|
| **Human** | **2D Stage + `Bidirectional Lens`** *(D8/D14/D17)* | `lens_mask = None` renders document geometry + explicit stage controls cleanly; `lens_mask = Inspect(...)` projects 0D ports/toggles, 1D sliders/order lines, 2D color/vector discs, label capsules, wires, and read-only `gesture/*` phase lanes. **Iron law (D29)**: every lens lowers to transient `LineCore + RenderBind` view entities + a write-back `Map`, never persisted — one primitive pipeline only. **5 operations**: `draw`, `drag`, `connect`, `scrub`, `tap` |
| **AI** | **Command Protocol + `Query ECS`** *(D2/D13/D19)* | Write via versioned JSON commands (`MCP apply/list/screenshot`, atomic `tx { intent, cmds }`); read live entities + compile-time Rust schemas projected as a **virtual read-only `mo2d/*` view** (D19, zero runtime bootstrap replay) |

## 4. Compilation, Execution & Side Effects (AOT + Effect-as-Data)

1. **Authoring & Golden Oracle**: zero-dependency Rust **CPU Oracle** evaluates `Pure Expr AST` + `Solve`/`Fold` directly at zero compile latency (`demo/frozen.json` byte-determinism gate).
2. **AOT Multi-Target Lowering (`mo2d compile`, D20)**: `.mo2d` is a static typed dataflow graph with capability-free `Pure Expr AST`s (no pointers, no IO, no unbounded loops → **no secondary Wasm sandbox**). The AOT compiler lowers directly to zero-runtime deliverables: `--target svg`, `--target wgsl` (inlined compute/vertex shaders + SoA buffers), and `--target wasm` (standalone compiled state machine).
3. **Real-World Side Effects (D21)**: `Fold` emits pure-data `Effects[]` intents; external **Host Effect Handlers** (browser JS, native host, or Mock/Log handler during replay) execute whitelisted IO and feed async results back as knots on the document `Manifold<Time, Event>`.

> **As-built status**: the v1 engine (`engine/src/model.rs`) passes all 47+ tests and frozen gates on flat `Line`/`Node`/`RelationKind`/`Document.events`, with D25 concrete `Node.u: i64` + wire-codec isolation, D26 `ManifoldDomain` / `SegmentKernel` projection, and D27 `AssetRef` / `PaintBinding` / `paintRef` / `style.set` & `query(kind="assets")` already landed; D10 and D12–D27 define the target v2/ECS architecture with deterministic v1 → v2 migration (retiring standalone copy-on-apply `Style` templates in v2/ECS).

[^decisions-doc]: This bundle: decisions.md — Architecture Decision Register (D1–D29).
[^architecture-doc]: This bundle: architecture.md — Layering, AOT lowering, virtual Query ECS, and storage format.
[^relations-doc]: This bundle: relations.md — Addressing, structural bindings, and computational operators.
[^line-model-doc]: This bundle: line-model.md — `LineCore` (`Manifold<Domain, T>`) and orthogonal ECS components.
[^line-projection-doc]: This bundle: line-projection.md — Bidirectional Lenses and explicit `lens_mask`.
