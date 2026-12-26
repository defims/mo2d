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

* [whitepaper-v9.md](whitepaper-v9.md) - **Technical Whitepaper v9.1**: Five-axiom orthogonal architecture, multiverse `ActionTimeline` / `FrameSelector` theory, and constructive Lean 4 theorem ledger (`formal/Mo2dV9/`).
* [specs/index.md](specs/index.md) - **Engineering Specifications (`docs/specs/`)**:
  * [RFC-001](specs/01-curve-complex-and-scene-layout.md) - `CurveComplex` truth model, inductive `SceneTree`, `WorldMachine` & tri-equal `Op`.
  * [RFC-002](specs/02-diffusion-render-and-warp-gpu.md) - WGSL buffer ABI, bilateral Diffusion Curves, `BlendMode`, `clipFace` & RK4 $SE(2)$ SVF GPU pipeline.
  * [RFC-003](specs/03-matter-library-and-blendspace.md) - Standard `Matter` library, `ActionTimeline`/`FrameSelector`, `BlendSpace` & `@std/*` starter assets.
  * [RFC-004](specs/04-cocreate-diff-and-asset-protocol.md) - Human↔AI co-creation, `SceneDigest`, `SemanticDiff`, MVCC `Branch` & Builder/Driver protocol.
* [architecture.md](architecture.md) - **System Architecture & Dataflow**: Workspace dependency topology (`mo2d-core`/`mo2d-gpu`/`mo2d-wasm`), single-frame pipeline & gates.
* [file-format.md](file-format.md) - **File Format (`.mo2d`)**: Byte-deterministic directory-project and single-file serialization compatible with `"schema": "mo2d/v9.0"`.

# Product Overview, Creator Guide & Glossary

* [overview.md](overview.md) - **Product Overview & Vision**: Visual Monism, 14 flagship highlights, two production workflows & honest boundaries.
* [glossary.md](glossary.md) - **Creator Guide & Glossary**: Zero-jargon creator guide, six-step loop, canonical v9.1 definitions & legacy translation table.

# Reference Research & Historical Archive (Non-Normative)

* [research/index.md](research/index.md) - **External Research (`docs/research/`)**: Landscape & AI-era audit, renderer survey, vector tools, Moho mapping & `h2o-video-decompose`.
* [archive/index.md](archive/index.md) - **Historical Archive (`docs/archive/`)**: Superseded whitepapers (`v3`–`v8.1`), Era 1 ECS, Era 2 SF specs & archived logs/milestones.

# Related Resources (Outside the Bundle)

* **Moho format facts** (field names / defaults / channel codes — facts are not copyrightable): summarized in [research/moho-mapping.md](research/moho-mapping.md); first-hand research is not distributed with this repository.
* **Moho official tutorial corpus** (Moho Pro 14.4 `.moho` projects): **never enters this repository** (copyright redline — see [legal-risks.md](legal-risks.md) R4 and root `AGENTS.md`).
