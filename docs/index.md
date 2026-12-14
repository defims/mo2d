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

# Concept documents (suggested reading order)

* [vision.md](vision.md) - Vision: A 2D engine for humans and AI as first-class users (bootstrapped ECS truth, 2D line visualization) — the first principle, the AI-era engine's six components, division of labor
* [landscape.md](landscape.md) - Landscape survey: traditional & AI animation software — concept inventories, essential vs incidental, learning-cost evidence, AI control verdict (F1–F13)
* [ai-era.md](ai-era.md) - The AI-era replacement audit: every animation concept & stage judged against the SVML pattern (word-anchored source, timeline as projection); replace/semi/keep verdicts + proposals P1-P5 (pending owner)
* [vector-tools.md](vector-tools.md) - Mainstream vector editors: tool inventory comparison and the minimal tool set (six tools + four panels + undo; in mo2d the four panels are four on-demand projection-line groups; mo2d mapping with landed/pending)
* [line-model.md](line-model.md) - **Everything is lines** (core): pure-geometry 1D manifolds (`LineCore`), orthogonal ECS components retiring three-level fallback (D16), the ten mappings, binary asset endpoints as the sole non-line boundary
* [line-projection.md](line-projection.md) - 1D Manifolds & Bidirectional Lenses (D14/D17): unified 1D manifold truth, Bidirectional Lenses gated by explicit `lens_mask` (`Frame = Render(doc, tick, camera, lens_mask)`, separating explicit document controls from transient inspection lenses with zero hidden session state), scoped GPU argument, one per-tick schedule
* [moho-mapping.md](moho-mapping.md) - Moho concept mapping: complete attribute/relation value inventories
* [relations.md](relations.md) - Structural bindings & computational operators (D15): 2 structural binding components (`Group` / `RenderBind`) + 3 pure computational operators (`Map` / `Solve` / `Fold`) and custom `Map` operators
* [ai-interaction.md](ai-interaction.md) - AI-native interaction: the stage is the interface; controls are lines; MCP apply/list/screenshot + first-class Query ECS read
* [vernacular.md](vernacular.md) - The everyday-concept layer: zero-jargon authoring — dictionary, six-step novice loop, ten design rules, gates N1–N5
* [architecture.md](architecture.md) - Architecture draft: layering, document model, GPU strategy
* [decisions.md](decisions.md) - Architecture decision register (D1–D17): the sole project-wide frozen-decision index, grouped by theme with each decision's landing status (incl. D14 1D manifold + Bidirectional Lens, D15 2 structural components + 3 operators, D16 orthogonal ECS components, D17 explicit `lens_mask`)
* [file-format.md](file-format.md) - File format: `.mo2d` single-file deliverable, Tick time, reference table
* [mvp.md](mvp.md) - Phase A (MVP) completed milestone archive: A1–A6 deliverables and eight achieved completion criteria; the frozen decisions D1–D13 moved to [decisions.md](decisions.md)
* [roadmap.md](roadmap.md) - Roadmap (v4): phase A/B/C (Phase D dissolved by D11 — 3D converts into 2D support)
* [glossary.md](glossary.md) - Glossary (EN/中文)
* [3d-extension.md](3d-extension.md) - 3D extension path + preemptive decisions (Vec3 from day one); D11: renderer stays 3D, no 3D authoring UI or Phase D, mo2d is 2D in name and in fact
* [lines.md](lines.md) - A topical study of time/stream operators (fold & slice) under vision §0 — the two universal operators and their grounding in shipped gates; grounds a candidate generation-relation slice (numbering open)
* [legal-risks.md](legal-risks.md) - Legal risk register (GPL isolation, trademark, corpus redlines)
* [h2o-decompose-survey.md](h2o-decompose-survey.md) - Survey: h2o-video-decompose (measurement + dispatch + acceptance; the canvas2d+js contract)
* [reference-derive.md](reference-derive.md) - Reference objects & derivation chains (video layer, white-model pipeline, fill reconciliation)
* [renderer-survey.md](renderer-survey.md) - Renderer survey: Rive pipeline & GPv3 comparison (reference division of labor, borrow list)

# Related resources (outside the bundle)

* **Moho format facts** (field names / defaults / channel codes — facts are not copyrightable): summarized in this bundle in [moho-mapping.md](moho-mapping.md) and [file-format.md](file-format.md); the first-hand research lives in a private external knowledge base and is not distributed with this repository.
* **Engineering patterns** (layering / command registry / versioned JSON / MCP): summarized in this bundle in [architecture.md](architecture.md) and [ai-interaction.md](ai-interaction.md).
* **Moho official tutorial corpus** (Moho Pro 14.4 .moho projects): **never enters this repository** (copyright redline — see [legal-risks.md](legal-risks.md) R4 and the root `AGENTS.md`).
