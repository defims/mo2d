---
type: Design Document
title: "mo2d v9.0 System Architecture"
description: End-to-end runtime architecture mapping the Lean 4.14.0 formal kernel (formal/Mo2dV9/) to a deterministic CPU oracle + WebGPU/wgpu renderer, covering the 5-module runtime layout, incremental damage rendering, verification gates, and explicit non-goals.
tags: [architecture, v9.0, formal-to-runtime, cpu-oracle, wgpu, damage-rendering, verification]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-20T15:18:13Z" }
sources:
  - id: whitepaper-v9
    resource: /whitepaper-v9.md
    title: "This bundle: Technical Whitepaper v9.0"
  - id: rfc-001
    resource: /specs/01-curve-complex-and-scene-layout.md
    title: "This bundle: RFC-001 (v9.0)"
  - id: rfc-002
    resource: /specs/02-diffusion-render-and-warp-gpu.md
    title: "This bundle: RFC-002 (v9.0)"
  - id: legal-risks
    resource: /legal-risks.md
    title: "This bundle: Legal Risk Register"
---

**English** | [简体中文](architecture.zh-CN.md)

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# mo2d v9.0 System Architecture

mo2d v9.0 adopts a **specification-first, two-tier verified architecture**[^whitepaper-v9]: every discrete algebraic, topological, collaborative, and encapsulation invariant is proven constructively in Lean 4.14.0 (`formal/Mo2dV9/`), while the runtime mirrors those exact 5 orthogonal modules with a deterministic CPU oracle and a parity-verified GPU accelerator.

*(The archived Era 1 bootstrapped-ECS / L0–L4 architecture corresponding to the `engine/` Rust v1 prototype lives in [`docs/archive/ecs-v1/`](archive/index.md).)*

---

## 1. Formal-to-Runtime 1:1 Module Topology

| Layer / Module | Lean 4 Specification (`formal/Mo2dV9/`) | Engineering Spec | Runtime Responsibility |
|---|---|---|---|
| **M1 — Geometry Truth** | `CurveComplex.lean` | [RFC-001](specs/01-curve-complex-and-scene-layout.md) | Planar `(V, E, F)` arena, static `PosWeight > 0`, `BilateralColor`, shared-edge `HalfEdge` faces, atomic `splitEdge` |
| **M2 — Compositing Tree** | `SceneTree.lean` | [RFC-001](specs/01-curve-complex-and-scene-layout.md) | Inductive acyclic `SceneNode`, orthogonal `clipFace`, 4-state `BlendMode`, `Visualizable` line projection |
| **M3 — Drivers & Warp** | `MatterLens.lean` | [RFC-003](specs/03-matter-library-and-blendspace.md) | Standard `Matter` library (`SphereRig`, `Skeleton`, `Stage3D`, `Timeline`, `Particle`, `Bitmap`, decoupled `PhysicsStep`), composable `LawfulLens`, `BlendSpace`, acyclic `WarpDAG` |
| **M4 — Co-Creation & Caps** | `CoCreateAndCaps.lean` | [RFC-004](specs/04-cocreate-diff-and-asset-protocol.md) | Tri-equal `Op`, `Coalesce → SemanticDiff`, disjoint auto-rebase, `human_protected_safety`, MVCC `Branch`, `EncapsulatedAsset` (`Builder`/`Driver`) |
| **M5 — Unified World & Render** | `WorldMachine.lean` | [RFC-002](specs/02-diffusion-render-and-warp-gpu.md) | Single `worldStep`/`worldRun` state machine, CPU oracle, WebGPU/wgpu RK4 SVF + Diffusion Curve renderer |

---

## 2. Deterministic CPU Oracle + GPU Parity Accelerator

1. **CPU Oracle as Byte-Level Truth**:
   - The core state machine (`WorldMachine`), `WarpDAG` topological sort, fixed-iteration de Casteljau / RK4 math, and canonical serialization remain **zero-external-dependency** and byte-deterministic across platforms.
2. **GPU Acceleration (`wgpu` / WebGPU WGSL)**:
   - Evaluates the 16-step RK4 $SE(2)$ SVF ODE flow, $16 \times 16$ tile-culled rational Bézier SDFs, bilateral Diffusion Curves, and `SceneTree` compositing on GPU ([RFC-002](specs/02-diffusion-render-and-warp-gpu.md)).
   - Verified against the CPU oracle via automated pixel parity gates (carrying forward the proven parity methodology from `engine/`).
3. **Clean-Room Incremental Damage Rendering (§3.1 Design Ideas)**:
   - Inspired purely by public design concepts (tile-based damage tracking and single-pipeline instanced GPU evaluation, strictly observing the GPL isolation redline in [`legal-risks.md`](legal-risks.md)[^legal-risks]—zero GPL code copying or derivation), mo2d tracks dirty $64 \times 32$ tiles from `Op` / `SemanticDiff` deltas so idle canvases perform 0% work and partial edits remain byte-identical to full renders.

---

## 3. Two-Tier Verification & Governance Gates

Every architectural or runtime change passes four orthogonal gates:
1. **Layer A — Lean 4.14.0 Constructive Proofs**: `lake -d formal build` (0 errors, 0 warnings, 0 `sorryAx`, 0 `Classical.choice`, 0 custom axioms across `formal/Mo2dV9/`).
2. **Layer B — Continuous Numerical Falsification**: `verify/falsify_continuous.ts` (10,000-pose RK4 SVF Jacobian sweep $\min\det(J) > 0$, $|dr/ds| < 1$ canal-surface check, MVC harmonic smoothness, bounded-error RBF folding disclosure).
3. **Cross-Spec Governance Gate**: `verify/check_spec_sync.ts` ensuring active specs stay free of superseded normative symbols.
4. **Documentation Compliance**: `python3 docs/check-okf.py` (0 errors, bilingual OKF v0.2 parity).

---

## 4. Explicit Architectural Non-Goals

- **No Arbitrary Side-Effect Host Scripting**: Untrusted imperative plugins with hidden mutable globals are excluded; automation uses pure typed `Matter` modules or `Capability::Driver` `AssetOp` port scripts.
- **No Unbounded Filter Bloat Inside Core Truth**: Heavy post-process shaders (bloom, Gaussian blur, chromatic aberration) remain optional downstream render-pass extensions outside `CurveComplex` and `SceneTree`.
- **No Hidden Editor-Only Object Graphs**: All control handles, reference spheres, skeletons, cameras, and timeline rails render through the same `Visualizable` 2D line projection shared by humans and AI.
