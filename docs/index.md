---
okf_version: "0.2"
---

**English** | [简体中文](index.zh-CN.md)

# mo2d Knowledge Base

The official documentation library of mo2d.

**mo2d is a 2D engine built for both humans and AI as first-class users — a flecs-style
bootstrapped ECS as the single truth layer, projected as 2D lines for humans (everything is an
entity, every entity is visualizable, hence everything is lines).**

Organized per
[Open Knowledge Format v0.2](https://github.com/GoogleCloudPlatform/open-knowledge-format);
see [AGENTS.md](AGENTS.md) for maintenance rules (any session must read it before
editing any .md here) and [log.md](log.md) for the change journal.

# Governance & tooling

* [AGENTS.md](AGENTS.md) - OKF maintenance rules (frontmatter/index/log/validation requirements)
* [check-okf.py](check-okf.py) - compliance validator (`python3 docs/check-okf.py`, must run after every edit)

# Normative Kernel & Design Specs (suggested reading order)

* [kernel-spec.md](kernel-spec.md) - **Start here (one-page Kernel Spec, D1–D37)**: minimal compilation target for AI and fast-start reference for humans — 3 orthogonal core components (typed 1D manifold `Manifold<Domain, T>` with unified `SegmentKernel<T>`, D22/D25/D26; orthogonal sum-type `RenderNode` decomposing common compositing fields + mutually exclusive `RenderContent { Scope, Intervals, Derived }` + explicit `PaintSource { SelfPaint, Shared(EntityId), ClipOnly }` + D37 `order` pre-order / `DepthFunc::LessEqual` 2.5D contract & non-default `Scope` flattening barrier with zero `is_3d`/`depthMode` switches, D24/D26/D30/D33/D34/D37; orthogonal `Paint` via ordinary ECS composition holding L3-sampled `width_profile`/`color_profile`/`FillSource::Gradient(EntityId)`, D27/D30/D36), 4 operators (`Map { target, expr: PureExpr }` collapsed to single `PureExpr` + 3 irreducible intrinsics `sample`/`box_xform`/`lbs_deform`, whole-column `self.rest_pos`/`self.u`, and L4 authoring macros in native `Vec3` under D23/D24/D31/D36/D37; `Gen` emitting non-addressable `DerivedPaths` locked to local 2D XY under D31/D33/D37; `Solve` in native `Vec3`; and `Fold` partitioned per entity into `CausalStore`/`SigmaSlot` + dual-clock `FoldKernel::{Discrete, Integrate}` with component-scoped checkpoints, on-demand `overlap` lockstep locked to 2D projected plane, and lazy `Slice` particle geometry materialization under D35/D37), global `AssetRef` boundary (D27), static `EntityId` addressing closure + non-addressable `DerivedPaths` Geometry Stream (D18/D33), strict Truth-vs-Codec separation (D25/D34), render-isomorphic Bidirectional Lenses with direct L4 `Command` dispatch, `lens_mask`, and lossless canonical `PureExpr` recognition (D29/D32/D36), single-IR AOT multi-target lowering, and Effect-as-Data
* [decisions.md](decisions.md) - Architecture decision register (D1–D37): the sole project-wide frozen-decision index, grouped by theme with each decision's landing status (incl. D14 1D manifold + Bidirectional Lens, D15 render tree + operators (4 after D31), D16 orthogonal ECS components, D17 explicit `lens_mask`, D18 `(LineId, u)` addressing retiring `Anchor` promotion, D19 static-schema virtual `Query ECS` view, D20 AOT multi-target compilation + `PureExpr`, D21 Effect-as-Data, D22 typed 1D manifold `Manifold<Domain, T>`, D23 purified `Map`/`Solve` boundary, D24 Render Scope vs Drawable Leaf semantics & `Map` transform box, D25 Truth Model vs Wire Codec separation, D26 unified `SegmentKernel<T>` + decoupling render-only segment visibility & cross-domain `closed`, D27 global `AssetRef` boundary & pure-visual paint, D28 zero bare-line implicit shape + `Fold` `InputManifold`, D29 Lens isomorphism iron law, D30 unified recursive `RenderNode` + orthogonal `Paint` component, D31 compile-time-inlinable `Map` vs variable-length `Gen` split, D32 render-side lens isomorphism + L4 direct `Command` interaction retiring write-back `Map`, D33 non-addressable `DerivedPaths` Geometry Stream closing static `EntityId` addressing, D34 orthogonal sum-type decomposition of `RenderNode` into `RenderContent` + explicit `PaintSource`, D35 per-entity `CausalStore`/`SigmaSlot` partitioning + dual-clock `FoldKernel::{Discrete, Integrate}` + component-scoped checkpoints & lazy `Slice` materialization, D36 collapse of `Map` into L3-sampled `Paint` profiles/gradients + single `PureExpr` with 3 intrinsics `sample`/`box_xform`/`lbs_deform` & L4 authoring macros, D37 orthogonal `order` & `z` 2.5D contract via `order` pre-order + `DepthFunc::LessEqual`, non-default `Scope` offscreen flattening barrier, zero `is_3d`/`depthMode` switches, and `Gen`/`Fold` 2D lock)
* [vision.md](vision.md) - Vision: A 2D engine for humans and AI as first-class users (bootstrapped ECS truth, 2D line visualization) — the first principle, the AI-era engine's six components (unified `PureExpr` single IR without sandbox under D20/D36), division of labor
* [line-model.md](line-model.md) - **Everything is lines** (core): typed 1D manifolds (`LineCore` / `Manifold<Domain, T>` with unified `SegmentKernel<T>`, D22/D26), orthogonal ECS components retiring three-level fallback (D16), orthogonal sum-type `RenderNode` + `Paint` component holding L3-sampled profiles/gradients via `PaintSource` (D27/D30/D34/D36), 4 operators incl. D36 collapsed `Map { target, expr: PureExpr }` & D35 `Fold` dual-clock partitioning, the ten mappings, and the global read-only `AssetRef` boundary (D27)
* [line-projection.md](line-projection.md) - 1D Manifolds & Bidirectional Lenses (D14/D17/D29/D32/D36): unified 1D manifold truth, Bidirectional Lenses gated by explicit `lens_mask` (`Frame = Render(doc, tick, camera, lens_mask)`, single-pipeline render isomorphism + direct L4 `Command` dispatch retiring write-back `Map`, zero hidden session state, lossless canonical `PureExpr` recognition e.g. `sample(track_id, tick)`), scoped GPU argument, one per-tick schedule
* [relations.md](relations.md) - RenderNode, Paint & computational operators (D15/D30/D31/D33/D34/D35/D36/D37): orthogonal sum-type `RenderNode` (`RenderContent` + explicit `PaintSource` + D37 `order` pre-order & `DepthFunc::LessEqual` with zero `is_3d`/`depthMode` switches and non-default `Scope` flattening barrier) + orthogonal `Paint` (owning L3-sampled `width_profile`/`color_profile`/`FillSource::Gradient(EntityId)` with pure `LineCore → RenderNode` invalidation) + 4 pure computational operators (`Map` & `Solve` in `Vec3`; `Gen` & `Fold` `overlap`/hit-testing locked to 2D projected plane under D11/D37), per-entity `CausalStore`/`SigmaSlot` & dual-clock `FoldKernel` (`Slice ∘ Fold`), non-addressable `DerivedPaths` Geometry Stream closing static `EntityId` addressing, and unified `PureExpr` `Map` operators
* [ai-interaction.md](ai-interaction.md) - AI-native interaction: the stage is the interface; controls are lines; MCP apply/list/screenshot + first-class Query ECS read; unified capability-free `PureExpr` `Map` security (D20/D36)
* [vernacular.md](vernacular.md) - The everyday-concept layer: zero-jargon authoring — dictionary, six-step novice loop, ten design rules, gates N1–N5
* [architecture.md](architecture.md) - Architecture draft: layering, document model, single `PureExpr` IR & L4 macro expansion (D20/D36), global `AssetRef` boundary (`mo2d/boundary/AssetRef`, D27), GPU strategy (incl. D37 `order` pre-order + `DepthFunc::LessEqual` & non-default `Scope` offscreen flattening with zero `is_3d`/`depthMode` switches, D36 whole-column `PureExpr` SIMD/WGSL Compute & `inval.rs` `Paint` dirty edge, D35 uncoupled `FoldKernel::Integrate` WGSL offload & component-scoped checkpoints)
* [file-format.md](file-format.md) - File format: `.mo2d` single-file deliverable, Tick time, strict Truth-vs-Codec separation (D25/D34 explicit `"kind"` / `"paint"` tags, D36 `PureExpr` `Map` & `Paint` L3 profile/gradient refs), `paintRef`/`style.set` & `--BLOBS--` `AssetRef` boundary (D27/D30/D34), reference table
* [roadmap.md](roadmap.md) - Roadmap (v4): phase A/B/C (Phase D dissolved by D11 — 3D converts into 2D support)
* [glossary.md](glossary.md) - Glossary (EN/中文)

# Surveys, Mappings & Archives (reference only)

* [mvp.md](mvp.md) - *(Archive)* Phase A (MVP) completed milestone archive: A1–A6 deliverables and eight achieved completion criteria; the frozen decisions D1–D13 moved to [decisions.md](decisions.md)
* [landscape.md](landscape.md) - *(Survey)* Landscape survey: traditional & AI animation software — concept inventories, essential vs incidental, learning-cost evidence, AI control verdict (F1–F13)
* [ai-era.md](ai-era.md) - *(Audit)* The AI-era replacement audit: every animation concept & stage judged against the SVML pattern (word-anchored source, timeline as projection); replace/semi/keep verdicts + proposals P1-P5 (pending owner)
* [vector-tools.md](vector-tools.md) - *(Survey)* Mainstream vector editors: tool inventory comparison and the minimal tool set (six tools + four panels + undo; in mo2d the four panels are four on-demand projection-line groups; mo2d mapping with landed/pending)
* [moho-mapping.md](moho-mapping.md) - *(Mapping)* Moho concept mapping: complete attribute/relation value inventories
* [3d-extension.md](3d-extension.md) - *(Reference)* 3D extension path + preemptive decisions (Vec3 from day one); D11 & D37: single `order`+`LessEqual` 3D-capable renderer with zero `is_3d`/`depthMode` switches & non-default `Scope` offscreen flattening (`Map`/`Solve` in `Vec3`, `Gen`/`Fold` locked to 2D), no 3D authoring UI or Phase D, mo2d is 2D in name and in fact
* [lines.md](lines.md) - *(Study)* A topical study of time/stream operators (fold & slice) under vision §0 — the two universal operators and their grounding in shipped gates; grounds a candidate generation-relation slice (numbering open)
* [legal-risks.md](legal-risks.md) - *(Governance)* Legal risk register (GPL isolation, trademark, corpus redlines)
* [h2o-decompose-survey.md](h2o-decompose-survey.md) - *(Survey)* Survey: h2o-video-decompose (measurement + dispatch + acceptance; the canvas2d+js contract)
* [reference-derive.md](reference-derive.md) - *(Reference)* Reference objects & derivation chains (video layer, white-model pipeline, fill reconciliation)
* [renderer-survey.md](renderer-survey.md) - *(Survey)* Renderer survey: Rive pipeline & GPv3 comparison (reference division of labor, borrow list)

# Related resources (outside the bundle)

* **Moho format facts** (field names / defaults / channel codes — facts are not copyrightable): summarized in this bundle in [moho-mapping.md](moho-mapping.md) and [file-format.md](file-format.md); the first-hand research lives in a private external knowledge base and is not distributed with this repository.
* **Engineering patterns** (layering / command registry / versioned JSON / MCP): summarized in this bundle in [architecture.md](architecture.md) and [ai-interaction.md](ai-interaction.md).
* **Moho official tutorial corpus** (Moho Pro 14.4 .moho projects): **never enters this repository** (copyright redline — see [legal-risks.md](legal-risks.md) R4 and the root `AGENTS.md`).
