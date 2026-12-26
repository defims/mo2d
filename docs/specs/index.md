**English** | [简体中文](index.zh-CN.md)

# mo2d v9.x Engineering Specifications (`docs/specs/`)

Normative low-level engineering RFCs implementing the Five Orthogonal Axioms of [`docs/whitepaper-v9.md`](../whitepaper-v9.md) and mirroring the constructively verified Lean 4.14.0 kernel in `formal/Mo2dV9/`:

* [01-curve-complex-and-scene-layout.md](01-curve-complex-and-scene-layout.md) - **RFC-001**: `CurveComplex` truth model, inductive `SceneTree`, `WorldMachine` & tri-equal `Op`.
* [02-diffusion-render-and-warp-gpu.md](02-diffusion-render-and-warp-gpu.md) - **RFC-002**: WGSL buffer ABI, bilateral Diffusion Curves, `BlendMode`, `clipFace` & 16-step RK4 $SE(2)$ SVF GPU pipeline.
* [03-matter-library-and-blendspace.md](03-matter-library-and-blendspace.md) - **RFC-003**: Standard `Matter` library, `ActionTimeline`/`FrameSelector`, `BlendSpace` & `@std/*` starter assets.
* [04-cocreate-diff-and-asset-protocol.md](04-cocreate-diff-and-asset-protocol.md) - **RFC-004**: Human↔AI co-creation, `SceneDigest`, `SemanticDiff`, MVCC `Branch`, Semantic Zoom & Builder/Driver protocol.

*(Superseded SF-era RFC-003 WAST spatial-effect spec is archived at [`docs/archive/sf-legacy/03-field-wast-abi.md`](../archive/sf-legacy/03-field-wast-abi.md).)*
