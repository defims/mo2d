**English** | [简体中文](README.zh-CN.md)

# mo2d — Five-Axiom Orthogonal 2D Engine for Humans, Code & AI

> **Visual Monism, Ontological Orthogonality.**
> Everything in mo2d projects into 2D lines for humans and AI—while geometry (`CurveComplex`), compositing (`SceneTree`), high-dimensional drivers (`Matter` / `LawfulLens`), and collaboration (`Op` / `Capability`) stay strictly decoupled and constructively verified in Lean 4.

**mo2d v9.1** is a first-principles 2D engine designed for complex vector illustration, Live2D-class interactive avatars, 2D animation pipelines, and AI-native games. Instead of tangling layer trees, mesh cages, timelines, and opaque scripts—or collapsing incompatible invariants into one overloaded struct—mo2d builds on **Five Orthogonal Axioms** backed by a zero-`sorry`, zero-`Classical.choice` Lean 4.14.0 formal kernel (`formal/Mo2dV9/`):

1. **Pure 2D `CurveComplex`** (`Vertex`, `CurveEdge`, `HalfEdge`, `Face`): Shared-edge zero-gap coloring (T/Y-junctions), static strictly positive rational weights (`PosWeight > 0`), unbounded log-radius `rho` ($r = r_{\text{unit}} e^{\rho} > 0$), unified single-pass gradient brushstrokes & bilateral **Diffusion Curves**, and an Abelian snapshot-basis `Deform` group.
2. **Intrinsically Acyclic `SceneTree`**: Inductive `SceneNode` eliminating parent cycles by construction, orthogonal `clipFace : Option FaceId`, minimal 4-state `BlendMode` (`Normal | Multiply | Screen | Add`), and the `Visualizable` typeclass.
3. **Invisible `Matter`, Composable `LawfulLens`, Multiverse `ActionTimeline` & `FrameSelector` Lines, Unified `BlendSpace` & `WarpDAG`**: Composable bidirectional `LawfulLens M V` (`GetPut`/`PutGet`/`PutPut`), multiverse `ActionTimeline`s (where the Main Timeline is the default global action branching from Frame 0), first-class `FrameSelector` 2D lines coupling Horizontal + Vertical selectors with `SphereRigMatter` ($\cos\phi$ polar contraction, zero dummy proxy bones) for 180° free head turns, unified `SimplexWeights` (`BlendDomain`), a single 16-step RK4 $SE(2)$ SVF ODE deformation operator ($\det(J) > 0$) on an acyclic `WarpDAG`, and the standard `Matter` library (`SphereRigMatter`, `SkeletonMatter`, `Stage3DMatter`, `ActionTimeline`/`FrameSelector`, `ParticleMatter`, `BitmapMatter`, plus honestly decoupled stateful `PhysicsStep`).
4. **Tri-Equal `Op`, Human↔AI Round-Trip Co-Creation & Builder/Driver Capabilities**: Orthogonal `Deform`, `Edit` (per-entity `topoEpoch` & descending multi-split confluence), and `Branch` (MVCC overlays + 3-way merge), lossless drag coalescing (`Coalesce → SemanticDiff`), disjoint auto-rebase, `human_protected_safety`, and `EncapsulatedAsset` (`PublicInterface` + `Capability (builder | driver)` with backward-compatible internal rig upgrades).
5. **Two-Tier Machine-Checked Completeness**: Layer A constructive Lean 4.14.0 proofs (`formal/Mo2dV9/`, 6 proof modules incl. end-to-end `WorldMachine.lean` and `V91Invariants.lean`, plus `ExportTrace.lean`) + Layer B automated continuous numerical falsification gates (`verify/falsify_continuous.ts`).

![mo2d tentacle demo](crates/mo2d-legacy/demo/out/tentacle.gif)

*Deterministic render showcase from the archived `crates/mo2d-legacy/` Era 1 prototype command stream (PNG sequence + GIF).*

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

# 5. Rust Workspace (active v9.0 crates: mo2d-core, mo2d-gpu)
cargo test --workspace
```

---

## Architecture Constitution & Core Specs

* [`docs/whitepaper-v9.md`](docs/whitepaper-v9.md) — **Technical Whitepaper v9.1**: Constitutional five-axiom architecture, multiverse `ActionTimeline`, first-class `FrameSelector` lines & complete Lean 4 theorem ledger (50+ theorems)
* [`docs/overview.md`](docs/overview.md) — **Product Overview, Vision & Flagship Highlights (v9.1)**: Visual Monism & Ontological Orthogonality plus 14 flagship selling points & target scenarios (gradient-brushstroke vector characters, Live2D dual-selector 180° avatars, dance video retargeting, Human↔AI co-creation, Builder vs. Driver encapsulation, code-defined line linkages, CPU/GPU isomorphism, 2D real-time GI/2.5D lighting) with formal theorem traceability & honest boundaries
* [`formal/Mo2dV9/`](formal/Mo2dV9/) — **Constructive Lean 4.14.0 Formal Kernel**: `CurveComplex.lean`, `SceneTree.lean`, `MatterLens.lean`, `CoCreateAndCaps.lean`, `WorldMachine.lean`, `V91Invariants.lean`, `ExportTrace.lean`
* [`docs/specs/01-curve-complex-and-scene-layout.md`](docs/specs/01-curve-complex-and-scene-layout.md) — **RFC-001 (v9.0)**: `CurveComplex` SoA/arena layout, `SceneTree`, `WorldMachine` & tri-equal `Op`
* [`docs/specs/02-diffusion-render-and-warp-gpu.md`](docs/specs/02-diffusion-render-and-warp-gpu.md) — **RFC-002 (v9.0)**: Bilateral Diffusion Curve / SDF rendering, 4-state `BlendMode`, `clipFace` & 16-step RK4 $SE(2)$ SVF `WarpDAG` GPU pipeline
* [`docs/specs/03-matter-library-and-blendspace.md`](docs/specs/03-matter-library-and-blendspace.md) — **RFC-003 (v9.1)**: Standard `Matter` library (`SphereRig`, `Skeleton`, `Stage3D`, multiverse `ActionTimeline` + `FrameSelector` lines, `Particle`, `Bitmap`, `PhysicsStep`), composable `LawfulLens`, unified `BlendSpace` & `@std/*` starter `EncapsulatedAsset` presets
* [`docs/specs/04-cocreate-diff-and-asset-protocol.md`](docs/specs/04-cocreate-diff-and-asset-protocol.md) — **RFC-004 (v9.0)**: Human↔AI round-trip co-creation, stage interaction, `SemanticDiff`, MVCC `Branch` & Builder/Driver `EncapsulatedAsset` port protocol
* [`docs/architecture.md`](docs/architecture.md) — **v9.1 System Architecture & Execution Roadmap** (M0–M6 milestones)
* [`docs/index.md`](docs/index.md) — Full OKF v0.2 knowledge base (file format, creator guide & glossary, legal register, `research/` surveys & `archive/`)
* [`crates/mo2d-core/`](crates/mo2d-core/) — **v9.0 Rust Core Runtime & CPU Oracle**: Zero-dependency 1:1 mirror of `formal/Mo2dV9/` (`WorldMachine`, `.mo2d/v9.0`, standard `Matter` library, RFC-002 CPU oracle)
* [`crates/mo2d-gpu/`](crates/mo2d-gpu/) — **v9.0 WGSL / `wgpu` Accelerator**: Compute+Fragment Diffusion Curve & RK4 $SE(2)$ SVF GPU renderer with CPU parity gate
* [`packages/mo2d-ts/`](packages/mo2d-ts/) — **v9.0 Isomorphic TypeScript Runtime**: Pure zero-DOM TypeScript runtime & `StageControllerV9`
* [`packages/studio-web/`](packages/studio-web/) — **Interactive Web Studio**: Native v9.0 Co-Creation Stage & Builder/Driver Studio (port 3000)
* [`crates/mo2d-legacy/`](crates/mo2d-legacy/README.md) — Archived Era 1 Rust headless deterministic prototype & frozen hash fixtures (excluded from default Cargo workspace; runnable standalone via `cargo test --manifest-path crates/mo2d-legacy/Cargo.toml`, [`crates/mo2d-legacy/demo/frozen.json`](crates/mo2d-legacy/demo/frozen.json))

---

## Documentation & Governance

Docs are bilingual (**English** primary + 简体中文 twins), organized per [Open Knowledge Format v0.2](https://github.com/GoogleCloudPlatform/open-knowledge-format) under [`docs/`](docs/index.md). Read [AGENTS.md](AGENTS.md) and [docs/AGENTS.md](docs/AGENTS.md) before contributing, and run `python3 docs/check-okf.py` after every documentation edit (0 errors required).

## License

Dual-licensed under **MIT OR Apache-2.0** at your option — see [LICENSE-MIT](LICENSE-MIT) / [LICENSE-APACHE](LICENSE-APACHE).
**Both require attribution**: distributing this software (in whole or substantial part, with modifications) MUST retain the copyright and license notices, and Apache-2.0 §4.1(d) additionally requires the [NOTICE](NOTICE) file to be carried verbatim.
Copyright © 2026 defims and the mo2d contributors. Contributions are accepted under this dual license (see [AGENTS.md](AGENTS.md)).
