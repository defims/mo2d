**English** | [简体中文](index.zh-CN.md)

# mo2d Historical Archive (`docs/archive/`)

This directory preserves superseded architecture eras and earlier whitepaper drafts for provenance, formal audit reference, and historical continuity (retained in authoritative English primary only; superseded Chinese twins were retired during the v9.0 doc consolidation). **None of the documents below are normative for mo2d v9.0** — the sole active architecture constitution is [`docs/whitepaper-v9.md`](../whitepaper-v9.md) (backed by `formal/Mo2dV9/`).

## Superseded Whitepapers (`whitepapers/`)

* [whitepaper-v8.md](whitepapers/whitepaper-v8.md) - Technical Whitepaper v8.1 (Stroke–Field SF; formally audited in Lean 4 via historical `WhitepaperAudit.lean` in git history, uncovering 9 structural counterexamples resolved by v9.0)
* [whitepaper-v7.md](whitepapers/whitepaper-v7.md) - Technical Whitepaper v7.0 (AI-Native Tri-Equivalence & SF Axiom Fixed-Point Edition)
* [whitepaper-v6.md](whitepapers/whitepaper-v6.md) - Technical Whitepaper v6.0 (Zero-Redundancy SF Ultimate Axiom Edition)
* [whitepaper-v5.md](whitepapers/whitepaper-v5.md) - Technical Whitepaper v5.1 (Stroke–Field Architecture Edition)
* [whitepaper-v4.md](whitepapers/whitepaper-v4.md) - Technical Whitepaper v4.4 (Universal Field-Guide & GPU-Resident Heterogeneous Kernel Edition)
* [whitepaper-v3.md](whitepapers/whitepaper-v3.md) - Technical Whitepaper v3.0 (Multiscale Nested Stroke Hypergraph)

## Era 1 — Bootstrapped ECS & D1–D46 Architecture (`ecs-v1/`)

Archived documents from the first-generation flecs-style bootstrapped ECS & `LineCore`/`RenderNode`/`Paint` architecture (corresponding to the archived Rust v1 prototype in [`crates/mo2d-legacy/`](../../crates/mo2d-legacy/README.md)):

* [kernel-spec.md](ecs-v1/kernel-spec.md) - Era 1 one-page Kernel Spec (D1–D46, 3 ECS components, 4 operators `Map`/`Gen`/`Solve`/`Fold`)
* [decisions.md](ecs-v1/decisions.md) - Era 1 Architecture Decision Register (D1–D46)
* [line-model.md](ecs-v1/line-model.md) - Era 1 `Manifold<Domain, T>` & `Vec3` 1D manifold model
* [line-projection.md](ecs-v1/line-projection.md) - Era 1 1D manifolds, `lens_mask` & Bidirectional Lenses
* [relations.md](ecs-v1/relations.md) - Era 1 `RenderNode`, `Paint` & `Map`/`Gen`/`Solve`/`Fold` operators
* [3d-extension.md](ecs-v1/3d-extension.md) - Era 1 native `Vec3` & 3D depth-buffer renderer extension (superseded by v9.0 pure-2D `CurveComplex` + `Stage3DMatter`)
* [lines.md](ecs-v1/lines.md) - Era 1 topical study of `fold` & `slice` stream operators
* [reference-derive.md](ecs-v1/reference-derive.md) - Era 1 `DerivedPaths` & reference derivation chains
* [mvp.md](ecs-v1/mvp.md) - Phase A (MVP) completed milestone archive for the Rust v1 prototype engine

## Era 2 — Superseded Stroke–Field SF Specs & Seed Drafts (`sf-legacy/`)

* [03-field-wast-abi.md](sf-legacy/03-field-wast-abi.md) - Superseded RFC-003 (WAST `FieldFn`, `(L => R)` rewrite rules & spatial algebraic effects; replaced by v9.0 standard `Matter` library & explicit non-goal against arbitrary host scripting)
* [core-physics-loops.md](sf-legacy/core-physics-loops.md) - Superseded v5.0 SF Genesis Garden Part 1 seed blueprints (redundant with `standard-library.md` and tied to pre-v9 `Stroke`/`WastFn`)
* [spatial-compass-loops.md](sf-legacy/spatial-compass-loops.md) - Superseded v5.0 SF Genesis Spatial Observatory Part 2 seed blueprints (redundant with `standard-library.md` & `RFC-004` and tied to pre-v9 `TensorBuffer`/`ZOrderDelta`)

## Historical Logs (`history/`)

* [log-2026-11-12.md](history/log-2026-11-12.md) - Archived `docs/log.md` entries (`2026-11-11` – `2026-12-25`), retained verbatim for provenance
* [milestones-m0-m6.md](history/milestones-m0-m6.md) - Completed M0–M6 execution milestones archived from `docs/architecture.md`
