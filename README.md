**English** | [简体中文](README.zh-CN.md)

# mo2d — Five-Axiom Orthogonal 2D Engine for Humans, Code & AI

> **Visual Monism, Ontological Orthogonality.**
> Everything in mo2d projects into 2D lines for humans and AI—while geometry (`CurveComplex`), compositing (`SceneTree`), high-dimensional drivers (`Matter` / `LawfulLens`), and collaboration (`Op` / `Capability`) stay strictly decoupled and constructively verified in Lean 4.

**mo2d v9.1** is a first-principles 2D engine for complex vector illustration, Live2D-class interactive avatars, 2D animation pipelines, and AI-native games. Its architecture rests on **Four Orthogonal Ontological Axioms** plus a **Two-Tier Metatheory Guarantee**, backed by a constructive Lean 4.14.0 formal kernel (`formal/Mo2dV9/`, 0 `sorry`, 0 `Classical.choice`, 0 custom axioms):

1. **Pure 2D `CurveComplex`** (`Vertex`, `CurveEdge`, `HalfEdge`, `Face`): Shared-edge zero-gap coloring (T/Y-junctions), static `PosWeight > 0`, unbounded log-radius `rho` ($r = r_{\text{unit}} e^{\rho} > 0$), unified gradient brushstrokes & bilateral **Diffusion Curves**, and an Abelian snapshot-basis `Deform` group.
2. **Intrinsically Acyclic `SceneTree`**: Inductive `SceneNode` eliminating parent cycles by construction, orthogonal `clipFace : Option FaceId`, 4-state `BlendMode` (`Normal | Multiply | Screen | Add`), and the `Visualizable` 2D line projection.
3. **Invisible `Matter`, `LawfulLens` & Acyclic `WarpDAG`**: Composable bidirectional `LawfulLens M V` (`GetPut`/`PutGet`/`PutPut`) over an acyclic `WarpDAG` lowering deformations to a single 16-step RK4 $SE(2)$ SVF ODE flow ($\det(J) > 0$). Standard modules include multiverse `ActionTimeline`s, `FrameSelector` lines, `SphereRigMatter` dual-selector 180° fusion, `SkeletonMatter`, `Stage3DMatter`, `SimplexWeights` `BlendSpace`, `ParticleMatter`, `BitmapMatter`, and decoupled `PhysicsStep`.
4. **Tri-Equal `Op` & `Capability`**: Orthogonal `Deform`, `Edit` (per-entity `topoEpoch`, descending multi-split confluence), and `Branch` (MVCC overlays + 3-way merge), lossless `Coalesce → SemanticDiff`, `human_protected_safety`, and `EncapsulatedAsset` (`PublicInterface` + `Builder`/`Driver` isolation).
5. **Two-Tier Machine-Checked Completeness** *(metatheory)*: Layer A constructive Lean 4.14.0 proofs (`formal/Mo2dV9/`, 6 proof modules + `ExportTrace.lean`) + Layer B continuous numerical falsification gates (`verify/falsify_continuous.ts`).

---

## Verification & Quickstart

```bash
# 1. Constructive Lean 4.14.0 Formal Kernel (Layer A: 0 sorry, 0 Classical.choice, 0 custom axioms)
lake -d formal build

# 2. Continuous Numerical Falsification & Spec-Sync Gates (Layer B)
npm install
npm run verify

# 3. Interactive Web Stage (Port 3000)
npm run dev

# 4. OKF v0.2 Bilingual Documentation Compliance
python3 docs/check-okf.py

# 5. Rust Workspace (active crates: mo2d-core, mo2d-gpu, mo2d-wasm)
cargo test --workspace
```

---

## Architecture Constitution & Core Specs

* [`docs/whitepaper-v9.md`](docs/whitepaper-v9.md) — **Technical Whitepaper v9.1**: Five-axiom architecture & Lean 4 theorem ledger.
* [`docs/overview.md`](docs/overview.md) — **Product Overview & Vision**: Visual Monism, 14 flagship highlights & production workflows.
* [`formal/Mo2dV9/`](formal/Mo2dV9/) — **Lean 4.14.0 Kernel**: Constructive proof modules + `ExportTrace.lean`.
* [`docs/specs/01-curve-complex-and-scene-layout.md`](docs/specs/01-curve-complex-and-scene-layout.md) — **RFC-001**: `CurveComplex` truth model, `SceneTree`, `WorldMachine` & tri-equal `Op`.
* [`docs/specs/02-diffusion-render-and-warp-gpu.md`](docs/specs/02-diffusion-render-and-warp-gpu.md) — **RFC-002**: WGSL buffer ABI, bilateral Diffusion Curves, `BlendMode`, `clipFace` & RK4 $SE(2)$ SVF GPU pipeline.
* [`docs/specs/03-matter-library-and-blendspace.md`](docs/specs/03-matter-library-and-blendspace.md) — **RFC-003**: Standard `Matter` library, `ActionTimeline`/`FrameSelector`, `BlendSpace` & `@std/*` assets.
* [`docs/specs/04-cocreate-diff-and-asset-protocol.md`](docs/specs/04-cocreate-diff-and-asset-protocol.md) — **RFC-004**: Human↔AI co-creation, `SceneDigest`, `SemanticDiff`, MVCC `Branch` & `EncapsulatedAsset` protocol.
* [`docs/architecture.md`](docs/architecture.md) — **System Architecture & Dataflow**: Workspace dependency topology, single-frame pipeline & gates.
* [`docs/index.md`](docs/index.md) — Full OKF v0.2 knowledge base (file format, glossary, legal, `research/` & `archive/`).
* [`crates/mo2d-core/`](crates/mo2d-core/) — **Rust Core Runtime & CPU Oracle**: Zero-dependency `WorldMachine`, `.mo2d/v9.0` & CPU oracle.
* [`crates/mo2d-gpu/`](crates/mo2d-gpu/) — **WGSL / `wgpu` Accelerator**: Diffusion Curve & RK4 $SE(2)$ SVF GPU renderer with parity gate.
* [`crates/mo2d-wasm/`](crates/mo2d-wasm/) — **WebAssembly C-ABI Bridge**: Zero-dependency WASM binding exposing `mo2d-core` to `packages/mo2d-ts/` & browsers.
* [`packages/mo2d-ts/`](packages/mo2d-ts/) — **Isomorphic TypeScript Runtime**: Zero-DOM runtime & `StageControllerV9`.
* [`packages/studio-web/`](packages/studio-web/) — **Interactive Web Studio**: Co-creation stage & Builder/Driver workspace (port 3000).
* [`crates/mo2d-legacy/`](crates/mo2d-legacy/README.md) — Archived Era 1 Rust prototype & frozen hash fixtures ([`tentacle.gif`](demo/out/tentacle.gif), [`frozen.json`](crates/mo2d-legacy/demo/frozen.json); standalone `cargo test --manifest-path crates/mo2d-legacy/Cargo.toml`).

---

## Documentation & Governance

Docs are bilingual (**English** primary + 简体中文 twins), organized per [Open Knowledge Format v0.2](https://github.com/GoogleCloudPlatform/open-knowledge-format) under [`docs/`](docs/index.md). Read [AGENTS.md](AGENTS.md) and [docs/AGENTS.md](docs/AGENTS.md) before contributing, and run `python3 docs/check-okf.py` after every documentation edit (0 errors required).

## License

Dual-licensed under **MIT OR Apache-2.0** at your option — see [LICENSE-MIT](LICENSE-MIT) / [LICENSE-APACHE](LICENSE-APACHE).
**Both require attribution**: distributing this software (in whole or substantial part, with modifications) MUST retain the copyright and license notices, and Apache-2.0 §4.1(d) additionally requires the [NOTICE](NOTICE) file to be carried verbatim.
Copyright © 2026 defims and the mo2d contributors. Contributions are accepted under this dual license (see [AGENTS.md](AGENTS.md)).
