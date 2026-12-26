**English** | [简体中文](index.zh-CN.md)

# mo2d v9.x Engineering Specifications (`docs/specs/`)

Normative low-level engineering RFCs implementing the Five Orthogonal Axioms of [`docs/whitepaper-v9.md`](../whitepaper-v9.md) and mirroring the constructively verified Lean 4.14.0 kernel in `formal/Mo2dV9/`:

* [01-curve-complex-and-scene-layout.md](01-curve-complex-and-scene-layout.md) - **RFC-001 (v9.0)**: `CurveComplex` SoA/arena layout (`Vertex`, `CurveEdge`, `PosWeight > 0`, `BilateralColor`, `HalfEdge`, `Face`), intrinsically acyclic `SceneTree`, `WorldMachine` & tri-equal `Op` (`Deform`, `Edit`, `Branch`)
* [02-diffusion-render-and-warp-gpu.md](02-diffusion-render-and-warp-gpu.md) - **RFC-002 (v9.0)**: Bilateral Diffusion Curve & gradient brushstroke rendering, shared-edge zero-gap `Face` fills, 4-state `BlendMode`, orthogonal `clipFace` & 16-step RK4 $SE(2)$ SVF `WarpDAG` GPU pipeline
* [03-matter-library-and-blendspace.md](03-matter-library-and-blendspace.md) - **RFC-003 (v9.1)**: Standard `Matter` library (Multiverse `ActionTimeline` & first-class `FrameSelector` lines, `SphereRigMatter` dual-selector 180° fusion, `SkeletonMatter`, `Stage3DMatter`, `ParticleMatter`, `BitmapMatter`, decoupled `PhysicsStep`), composable `LawfulLens`, unified `SimplexWeights` `BlendSpace` & `@std/*` starter `EncapsulatedAsset` presets
* [04-cocreate-diff-and-asset-protocol.md](04-cocreate-diff-and-asset-protocol.md) - **RFC-004 (v9.0)**: Human↔AI round-trip co-creation, three-domain Fractal Semantic Zoom, structural scope = capability (external-reference leaves & current-node-only editing) & single world coordinate space, lossless `Coalesce → SemanticDiff`, disjoint auto-rebase, `human_protected_safety`, MVCC `Branch` & Builder/Driver `EncapsulatedAsset` `PublicInterface` protocol

*(Superseded SF-era RFC-003 WAST spatial-effect spec is archived at [`docs/archive/sf-legacy/03-field-wast-abi.md`](../archive/sf-legacy/03-field-wast-abi.md).)*
