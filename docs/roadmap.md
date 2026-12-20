---
type: Design Document
title: "mo2d v9.0 Roadmap"
description: Execution roadmap for mo2d v9.0 — from the completed Lean 4.14.0 formal kernel (formal/Mo2dV9/) and falsification gates to the v9.0 Rust/WebGPU runtime, Diffusion Curve & RK4 renderer, standard Matter library, and Human-AI co-creation studio.
tags: [roadmap, v9.0, milestones, formal-verification, runtime, webgpu]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-20T15:18:13Z" }
sources:
  - id: whitepaper-v9
    resource: /whitepaper-v9.md
    title: "This bundle: Technical Whitepaper v9.0"
  - id: architecture
    resource: /architecture.md
    title: "This bundle: v9.0 System Architecture"
---

**English** | [简体中文](roadmap.zh-CN.md)

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# mo2d v9.0 Roadmap

*(The completed Era 1 Rust v1 MVP/Phase B milestones are preserved in [`docs/archive/ecs-v1/mvp.md`](archive/ecs-v1/mvp.md) and [`engine/README.md`](../engine/README.md).)*

---

## Milestone M0 — Constitutional Spec & Constructive Formal Kernel (**Completed**)

- [x] Audit v8.1 SF in Lean 4.14.0 (`formal/Mo2d/WhitepaperAudit.lean`, 9 structural counterexamples).
- [x] Publish [Whitepaper v9.0](whitepaper-v9.md) establishing the Five Orthogonal Axioms.
- [x] Prove all 5 modules in `formal/Mo2dV9/` (`CurveComplex`, `SceneTree`, `MatterLens`, `CoCreateAndCaps`, `WorldMachine`) with **0 `sorryAx`, 0 `Classical.choice`, 0 custom axioms**.
- [x] Land Layer B continuous numerical falsification gate (`verify/falsify_continuous.ts`) and cross-spec governance gate (`verify/check_spec_sync.ts`).
- [x] Reconcile entire OKF v0.2 bilingual knowledge base (`docs/specs/` RFC-001..004, `architecture`, `file-format`, `glossary`, `archive/`).

## Milestone M1 — v9.0 Deterministic Core Runtime (`WorldMachine` + `.mo2d/v9.0`)

- [ ] Implement the 5-module v9.0 `WorldState` & `worldStep` CPU oracle in Rust (zero-dependency core) mirroring `formal/Mo2dV9/` 1:1.
- [ ] Implement atomic `splitEdge` shared-edge half-edge rewriting, descending multi-split confluence, `Coalesce → SemanticDiff`, `human_protected_safety`, MVCC `Branch`, and `Capability (Builder | Driver)` enforcement.
- [ ] Implement `.mo2d/v9.0` directory-project & single-file `--BLOBS--` serializer/validator with strict load-time invariant gates ([`file-format.md`](file-format.md)).

## Milestone M2 — Diffusion Curve & RK4 $SE(2)$ SVF GPU Renderer

- [ ] Implement WGSL / `wgpu` Compute+Fragment pipeline per [RFC-002](specs/02-diffusion-render-and-warp-gpu.md): 16-step RK4 $SE(2)$ SVF `WarpDAG` evaluator, $16 \times 16$ tile-culled rational Bézier SDF, shared-edge zero-gap `Face` fills, single-pass gradient strokes, and bilateral Diffusion Curves.
- [ ] Implement `SceneTree` orthogonal `clipFace`, 4-state `BlendMode`, and clean-room $64 \times 32$ incremental damage rendering with CPU/GPU pixel parity gates.

## Milestone M3 — Standard `Matter` Library & Starter `EncapsulatedAsset` Pack

- [ ] Implement all 7 standard `Matter` modules ([RFC-003](specs/03-matter-library-and-blendspace.md)): `SphereRigMatter`, `SkeletonMatter`, `Stage3DMatter`, `TimelineMatter`, `ParticleMatter`, `BitmapMatter`, and optional checkpointed stateful `PhysicsStep`.
- [ ] Ship the 8 `@std/*` starter `EncapsulatedAsset` presets ([`standard-library.md`](genesis-seed-world/standard-library.md)) with automated `worldUpgrade_preserves_driver_script` compatibility tests.

## Milestone M4 — Human↔AI Co-Creation Stage & Builder/Driver Studio

- [ ] Upgrade the live web stage (`src/`) to native v9.0 `CurveComplex` + `SceneTree` + `Matter` + MVCC `Branch` preview overlays.
- [ ] Expose the [RFC-004](specs/04-cocreate-diff-and-asset-protocol.md) compact topology digest, lossless `SemanticDiff` stream, and `Builder` / `Driver` workspace toggle for Human↔AI round-trip co-creation and Live2D-class / game production handoffs.
