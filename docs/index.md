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

* [kernel-spec.md](kernel-spec.md) - **Start here (one-page Kernel Spec, D1–D29)**: minimal compilation target for AI and fast-start reference for humans — 3 components (incl. typed 1D manifold `Manifold<Domain, T>` with unified `SegmentKernel<T>`, D22/D25/D26; decoupled Render Scope `Group` & pure-visual Drawable Leaf `RenderBind { intervals, paint: Paint | EntityRef<Paint>, order }`, D24/D26/D27), 3 operators (`Map`/`Solve`/`Fold`, purified under D23/D24), global `AssetRef` boundary (D27), unified addressing, strict Truth-vs-Codec separation (D25), Bidirectional Lenses + `lens_mask`, AOT multi-target lowering, and Effect-as-Data
* [decisions.md](decisions.md) - Architecture decision register (D1–D29): the sole project-wide frozen-decision index, grouped by theme with each decision's landing status (incl. D14 1D manifold + Bidirectional Lens, D15 2 structural components + 3 operators, D16 orthogonal ECS components, D17 explicit `lens_mask`, D18 `(LineId, u)` addressing retiring `Anchor` promotion, D19 static-schema virtual `Query ECS` view, D20 AOT multi-target compilation + Pure Expr AST, D21 Effect-as-Data, D22 typed 1D manifold `Manifold<Domain, T>`, D23 purified `Map`/`Solve` boundary, D24 Render Scope `Group` vs Drawable Leaf `RenderBind`, D25 Truth Model vs Wire Codec separation, D26 unified `SegmentKernel<T>` + decoupling render-only segment visibility & cross-domain `closed`, D27 global `AssetRef` boundary + pure-visual `RenderBind` with `Paint | EntityRef<Paint>`)
* [vision.md](vision.md) - Vision: A 2D engine for humans and AI as first-class users (bootstrapped ECS truth, 2D line visualization) — the first principle, the AI-era engine's six components, division of labor
* [line-model.md](line-model.md) - **Everything is lines** (core): typed 1D manifolds (`LineCore` / `Manifold<Domain, T>` with unified `SegmentKernel<T>`, D22/D26), orthogonal ECS components retiring three-level fallback (D16), shared `Paint` entities (`EntityRef<Paint>`, D27), the ten mappings, and the global read-only `AssetRef` boundary (D27)
* [line-projection.md](line-projection.md) - 1D Manifolds & Bidirectional Lenses (D14/D17): unified 1D manifold truth, Bidirectional Lenses gated by explicit `lens_mask` (`Frame = Render(doc, tick, camera, lens_mask)`, separating explicit document controls from transient inspection lenses with zero hidden session state), scoped GPU argument, one per-tick schedule
* [relations.md](relations.md) - Structural bindings & computational operators (D15): 2 structural binding components (`Group` / `RenderBind`) + 3 pure computational operators (`Map` / `Solve` / `Fold`) and custom `Map` operators
* [ai-interaction.md](ai-interaction.md) - AI-native interaction: the stage is the interface; controls are lines; MCP apply/list/screenshot + first-class Query ECS read
* [vernacular.md](vernacular.md) - The everyday-concept layer: zero-jargon authoring — dictionary, six-step novice loop, ten design rules, gates N1–N5
* [architecture.md](architecture.md) - Architecture draft: layering, document model, global `AssetRef` boundary (`mo2d/boundary/AssetRef`, D27), GPU strategy
* [file-format.md](file-format.md) - File format: `.mo2d` single-file deliverable, Tick time, strict Truth-vs-Codec separation (D25), `paintRef`/`style.set` & `--BLOBS--` `AssetRef` boundary (D27), reference table
* [roadmap.md](roadmap.md) - Roadmap (v4): phase A/B/C (Phase D dissolved by D11 — 3D converts into 2D support)
* [glossary.md](glossary.md) - Glossary (EN/中文)

# Surveys, Mappings & Archives (reference only)

* [mvp.md](mvp.md) - *(Archive)* Phase A (MVP) completed milestone archive: A1–A6 deliverables and eight achieved completion criteria; the frozen decisions D1–D13 moved to [decisions.md](decisions.md)
* [landscape.md](landscape.md) - *(Survey)* Landscape survey: traditional & AI animation software — concept inventories, essential vs incidental, learning-cost evidence, AI control verdict (F1–F13)
* [ai-era.md](ai-era.md) - *(Audit)* The AI-era replacement audit: every animation concept & stage judged against the SVML pattern (word-anchored source, timeline as projection); replace/semi/keep verdicts + proposals P1-P5 (pending owner)
* [vector-tools.md](vector-tools.md) - *(Survey)* Mainstream vector editors: tool inventory comparison and the minimal tool set (six tools + four panels + undo; in mo2d the four panels are four on-demand projection-line groups; mo2d mapping with landed/pending)
* [moho-mapping.md](moho-mapping.md) - *(Mapping)* Moho concept mapping: complete attribute/relation value inventories
* [3d-extension.md](3d-extension.md) - *(Reference)* 3D extension path + preemptive decisions (Vec3 from day one); D11: renderer stays 3D, no 3D authoring UI or Phase D, mo2d is 2D in name and in fact
* [lines.md](lines.md) - *(Study)* A topical study of time/stream operators (fold & slice) under vision §0 — the two universal operators and their grounding in shipped gates; grounds a candidate generation-relation slice (numbering open)
* [legal-risks.md](legal-risks.md) - *(Governance)* Legal risk register (GPL isolation, trademark, corpus redlines)
* [h2o-decompose-survey.md](h2o-decompose-survey.md) - *(Survey)* Survey: h2o-video-decompose (measurement + dispatch + acceptance; the canvas2d+js contract)
* [reference-derive.md](reference-derive.md) - *(Reference)* Reference objects & derivation chains (video layer, white-model pipeline, fill reconciliation)
* [renderer-survey.md](renderer-survey.md) - *(Survey)* Renderer survey: Rive pipeline & GPv3 comparison (reference division of labor, borrow list)

# Related resources (outside the bundle)

* **Moho format facts** (field names / defaults / channel codes — facts are not copyrightable): summarized in this bundle in [moho-mapping.md](moho-mapping.md) and [file-format.md](file-format.md); the first-hand research lives in a private external knowledge base and is not distributed with this repository.
* **Engineering patterns** (layering / command registry / versioned JSON / MCP): summarized in this bundle in [architecture.md](architecture.md) and [ai-interaction.md](ai-interaction.md).
* **Moho official tutorial corpus** (Moho Pro 14.4 .moho projects): **never enters this repository** (copyright redline — see [legal-risks.md](legal-risks.md) R4 and the root `AGENTS.md`).
