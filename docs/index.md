---
okf_version: "0.2"
---

**English** | [简体中文](index.zh-CN.md)

# mo2d Knowledge Base

The official documentation library of mo2d.

**mo2d v9.0 is a 2D engine built for humans, code, and AI as co-equal citizens — governed by Five Orthogonal Axioms (`CurveComplex`, intrinsically acyclic `SceneTree`, invisible `Matter`/`LawfulLens`/`WarpDAG`, tri-equal `Op`/`Capability`, and constructive Lean 4 verification in `formal/Mo2dV9/`): Visual Monism, Ontological Orthogonality.**

Organized per
[Open Knowledge Format v0.2](https://github.com/GoogleCloudPlatform/open-knowledge-format);
see [AGENTS.md](AGENTS.md) for maintenance rules (any session must read it before
editing any `.md` here) and [log.md](log.md) for the change journal.

# Governance & Tooling

* [AGENTS.md](AGENTS.md) - OKF v0.2 maintenance rules (frontmatter, bilingual parity, index, log, and validation requirements)
* [check-okf.py](check-okf.py) - Compliance validator (`python3 docs/check-okf.py`, must report 0 errors after every edit)
* [legal-risks.md](legal-risks.md) - Legal risk register (MIT/Apache-2.0 attribution, GPL isolation, trademark & Moho corpus redlines)

# Normative v9.0 Constitution & Core Specs (Start Here)

* [whitepaper-v9.md](whitepaper-v9.md) - **Start here — Technical Whitepaper v9.0 (Five-Axiom Orthogonal Core & Constructively Verified Edition)**: Pure 2D `CurveComplex`, intrinsically acyclic `SceneTree`, invisible `Matter` with composable `LawfulLens` & unified `SimplexWeights` `BlendSpace` over an acyclic 16-step RK4 $SE(2)$ SVF `WarpDAG`, tri-equal `Op` (`Deform`/`Edit`/`Branch`) with Human↔AI round-trip co-creation & Builder/Driver `Capability` encapsulation, constructively verified in Lean 4.14.0 (`formal/Mo2dV9/`)
* [specs/index.md](specs/index.md) - **v9.0 Engineering Specifications (`docs/specs/`)**:
  * [RFC-001 (v9.0): `CurveComplex` SoA Layout, Inductive `SceneTree`, `WorldMachine` & Tri-Equal `Op`](specs/01-curve-complex-and-scene-layout.md)
  * [RFC-002 (v9.0): Bilateral Diffusion Curve / SDF Rendering, 4-State `BlendMode`, `clipFace` & 16-Step RK4 $SE(2)$ SVF `WarpDAG` GPU Pipeline](specs/02-diffusion-render-and-warp-gpu.md)
  * [RFC-003 (v9.0): Standard `Matter` Library, Composable `LawfulLens` & Unified `BlendSpace`](specs/03-matter-library-and-blendspace.md)
  * [RFC-004 (v9.0): Human↔AI Round-Trip Co-Creation, `SemanticDiff`, MVCC `Branch` & Builder/Driver `EncapsulatedAsset` Protocol](specs/04-cocreate-diff-and-asset-protocol.md)
* [architecture.md](architecture.md) - **v9.0 System Architecture**: Formal-to-runtime mapping (`formal/Mo2dV9/` → Rust/WebGPU engine), 5-module runtime topology, deterministic CPU oracle + GPU parity, incremental damage rendering & explicit non-goals
* [file-format.md](file-format.md) - **v9.0 File Format (`.mo2d`)**: Canonical serialization of `CurveComplex`, `SceneTree`, `Matter`, `EncapsulatedAsset` (`privateComplex` + `PublicInterface`) & `Op` logs in directory-project and single-file package forms
* [genesis-seed-world/index.md](genesis-seed-world/index.md) - **v9.0 Standard Starter Assets (`docs/genesis-seed-world/`)**: [Standard `EncapsulatedAsset` & `Matter` Library](genesis-seed-world/standard-library.md)

# Product Narrative, Interaction, Glossary & Roadmap

* [vision.md](vision.md) - **Vision (v9.0)**: Visual Monism, Ontological Orthogonality, and why humans, code, and AI share one formally verified 2D canvas
* [ai-interaction.md](ai-interaction.md) - **Human↔AI Co-Creation & Stage Interaction (v9.0)**: Direct manipulation, lossless `Coalesce → SemanticDiff`, disjoint auto-rebase, `human_protected_safety`, and Builder vs. Driver workflows
* [vernacular.md](vernacular.md) - **Everyday Creator Guide (v9.0)**: Zero-jargon explanation of shared-edge coloring, Diffusion Curves, invisible rigs (`Matter`), single-slider/simplex blending, and "Build the Car vs. Drive the Car"
* [glossary.md](glossary.md) - **v9.0 Glossary (EN/中文)**: Canonical definitions of v9.0 concepts plus a legacy-to-v9.0 translation table
* [roadmap.md](roadmap.md) - **v9.0 Roadmap**: Milestones from Lean 4 formal kernel (`formal/Mo2dV9/`) to v9.0 Rust/WebGPU core, Diffusion Curve/RK4 renderer, standard `Matter` library & Human↔AI co-creation stage

# External Research, Surveys & Industry Mappings (Reference)

* [landscape.md](landscape.md) - *(Survey)* Competitive landscape across traditional & AI 2D animation tools, positioned against mo2d v9.0
* [renderer-survey.md](renderer-survey.md) - *(Survey)* 2D vector & GPU renderer comparison (Vello, Skia, Rive, GPv3, BUI design ideas) with v9.0 Diffusion Curve & RK4 warp takeaways
* [vector-tools.md](vector-tools.md) - *(Survey)* Mainstream vector editor tool inventory mapped to v9.0 `CurveComplex`, `BilateralColor` & `LawfulLens`
* [ai-era.md](ai-era.md) - *(Audit)* AI-era animation audit explaining why structured 2D truth + v9.0 `SemanticDiff` / `EncapsulatedAsset` beats pure pixel video generation
* [moho-mapping.md](moho-mapping.md) - *(Mapping)* Industry 2D animation format-fact inventory mapped to mo2d v9.0 (`BlendSpace`, `SkeletonMatter`, `WarpDAG`, `CurveComplex`)
* [h2o-decompose-survey.md](h2o-decompose-survey.md) - *(Survey)* Survey of video/image layer decomposition (`h2o-video-decompose`) and ingestion boundaries for v9.0 `BitmapMatter` / `CurveComplex`

# Historical Archive (Superseded, Non-Normative)

* [archive/index.md](archive/index.md) - **Historical Architecture Archive (`docs/archive/`)**: Superseded whitepapers (`v3`–`v8.1`), Era 1 bootstrapped ECS (`D1–D46`, `kernel-spec`, `decisions`, `mvp`), and Era 2 legacy SF specs (`RFC-003 WAST`, duplicate v5 seed drafts)

# Related Resources (Outside the Bundle)

* **Moho format facts** (field names / defaults / channel codes — facts are not copyrightable): summarized in [moho-mapping.md](moho-mapping.md); first-hand research is not distributed with this repository.
* **Moho official tutorial corpus** (Moho Pro 14.4 `.moho` projects): **never enters this repository** (copyright redline — see [legal-risks.md](legal-risks.md) R4 and root `AGENTS.md`).
