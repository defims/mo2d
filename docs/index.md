---
okf_version: "0.2"
---

**English** | [简体中文](index.zh-CN.md)

# mo2d Knowledge Base

The official documentation library of mo2d.

**mo2d v9.1 is a 2D engine built for humans, code, and AI as co-equal citizens — governed by Whitepaper v9.1's Five Orthogonal Axioms (`CurveComplex`, intrinsically acyclic `SceneTree`, invisible `Matter`/`LawfulLens`/multiverse `ActionTimeline` + first-class `FrameSelector` lines/`WarpDAG`, tri-equal `Op`/`Capability`, and constructive Lean 4 verification in `formal/Mo2dV9/`): Visual Monism, Ontological Orthogonality.**

Organized per
[Open Knowledge Format v0.2](https://github.com/GoogleCloudPlatform/open-knowledge-format);
see [AGENTS.md](AGENTS.md) for maintenance rules (any session must read it before
editing any `.md` here) and [log.md](log.md) for the change journal.

# Governance & Tooling

* [AGENTS.md](AGENTS.md) - OKF v0.2 maintenance rules (frontmatter, bilingual parity, index, log, and validation requirements)
* [check-okf.py](check-okf.py) - Compliance validator (`python3 docs/check-okf.py`, must report 0 errors after every edit)
* [legal-risks.md](legal-risks.md) - Legal risk register (MIT/Apache-2.0 attribution, GPL isolation, trademark & Moho corpus redlines)

# Normative v9.x Constitution & Core Specs (Start Here)

* [whitepaper-v9.md](whitepaper-v9.md) - **Start here — Technical Whitepaper v9.1 (Five-Axiom Orthogonal Core, Multiverse Action Timelines & Constructively Verified Edition)**: Pure 2D `CurveComplex`, intrinsically acyclic `SceneTree`, invisible `Matter` with composable `LawfulLens`, Multiverse `ActionTimeline`s (Main Timeline = default global action), first-class `FrameSelector` lines & 3D sphere dual-selector 180° fusion over unified `SimplexWeights` `BlendSpace` and an acyclic 16-step RK4 $SE(2)$ SVF `WarpDAG`, tri-equal `Op` (`Deform`/`Edit`/`Branch`) with Human↔AI round-trip co-creation & Builder/Driver `Capability` encapsulation, constructively verified in Lean 4.14.0 (`formal/Mo2dV9/`)
* [specs/index.md](specs/index.md) - **v9.x Engineering Specifications (`docs/specs/`)**:
  * [RFC-001 (v9.0): `CurveComplex` SoA Layout, Inductive `SceneTree`, `WorldMachine` & Tri-Equal `Op`](specs/01-curve-complex-and-scene-layout.md)
  * [RFC-002 (v9.0): Bilateral Diffusion Curve / SDF Rendering, 4-State `BlendMode`, `clipFace` & 16-Step RK4 $SE(2)$ SVF `WarpDAG` GPU Pipeline](specs/02-diffusion-render-and-warp-gpu.md)
  * [RFC-003 (v9.1): Standard `Matter` Library, Composable `LawfulLens`, Multiverse `ActionTimeline`s, `FrameSelector` Lines, Unified `BlendSpace` & `@std/*` Starter Assets](specs/03-matter-library-and-blendspace.md)
  * [RFC-004 (v9.0): Human↔AI Round-Trip Co-Creation, Stage Interaction, `SemanticDiff`, MVCC `Branch` & Builder/Driver Protocol](specs/04-cocreate-diff-and-asset-protocol.md)
* [architecture.md](architecture.md) - **v9.1 System Architecture & Execution Roadmap**: Formal-to-runtime mapping (`formal/Mo2dV9/` 7 modules → Rust/WebGPU engine), CPU deterministic oracle + GPU parity, incremental damage rendering, explicit non-goals & M0–M6 milestones
* [file-format.md](file-format.md) - **v9.1 File Format (`.mo2d`)**: Canonical serialization of `CurveComplex`, `SceneTree` (zero spatial transform), `Matter` (`ActionTimeline` sparse `Track<τ>` & multi-slot `FrameSelector`), `EncapsulatedAsset` (`privateComplex` + `PublicInterface`) & `Op` logs in directory-project and single-file package forms

# Product Overview, Creator Guide & Glossary

* [overview.md](overview.md) - **Product Overview, Vision & Flagship Highlights (v9.1)**: Visual Monism & Ontological Orthogonality, 14 flagship selling points & target scenarios traced to `formal/Mo2dV9/`, and honest architectural boundaries
* [glossary.md](glossary.md) - **Creator Guide & Glossary (v9.1, EN/中文)**: Zero-jargon everyday creator guide (vernacular layer + six-step loop), canonical v9.1 definitions & legacy-to-v9.x translation table

# Reference Research & Historical Archive (Non-Normative)

* [research/index.md](research/index.md) - **External Research, Surveys & Industry Mappings (`docs/research/`)**: Consolidated animation software landscape & AI-era replacement audit, renderer survey, vector tools inventory, Moho format-fact mapping, and `h2o-video-decompose` survey
* [archive/index.md](archive/index.md) - **Historical Architecture Archive (`docs/archive/`)**: Superseded whitepapers (`v3`–`v8.1`), Era 1 bootstrapped ECS (`D1–D46`, `kernel-spec`, `decisions`, `mvp`), and Era 2 legacy SF specs (retained in English primary only)

# Related Resources (Outside the Bundle)

* **Moho format facts** (field names / defaults / channel codes — facts are not copyrightable): summarized in [research/moho-mapping.md](research/moho-mapping.md); first-hand research is not distributed with this repository.
* **Moho official tutorial corpus** (Moho Pro 14.4 `.moho` projects): **never enters this repository** (copyright redline — see [legal-risks.md](legal-risks.md) R4 and root `AGENTS.md`).
