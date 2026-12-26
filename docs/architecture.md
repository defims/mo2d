---
type: Design Document
title: "mo2d System Architecture & Dataflow"
description: End-to-end runtime architecture mapping the Lean 4.14.0 formal kernel (formal/Mo2dV9/) to a deterministic CPU oracle + WebGPU/wgpu renderer, workspace dependency topology, single-frame deterministic dataflow, verification gates, and explicit non-goals.
tags: [architecture, dataflow, topology, formal-to-runtime, cpu-oracle, wgpu, damage-rendering, verification, action-timeline, frame-selector, sparse-track, semantic-zoom]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-26T14:58:58Z" }
sources:
  - id: whitepaper-v9
    resource: /whitepaper-v9.md
    title: "This bundle: Technical Whitepaper v9.1"
  - id: legal-risks
    resource: /legal-risks.md
    title: "This bundle: Legal Risk Register"
---

**English** | [简体中文](architecture.zh-CN.md)

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# mo2d System Architecture & Dataflow

mo2d adopts a **specification-first, two-tier verified architecture**[^whitepaper-v9]: every discrete algebraic, topological, collaborative, and encapsulation invariant is proven constructively in Lean 4.14.0 (`formal/Mo2dV9/`), while the runtime mirrors those exact orthogonal modules with a deterministic CPU oracle and a parity-verified GPU accelerator.

*(The archived Era 1 bootstrapped-ECS / L0–L4 architecture corresponding to the `crates/mo2d-legacy/` Rust v1 prototype lives in [`docs/archive/ecs-v1/`](archive/index.md).)*

---

## 1. Formal-to-Runtime 1:1 Module Topology

| Layer / Module | Lean 4 Specification (`formal/Mo2dV9/`) | Engineering Spec | Runtime Responsibility |
|---|---|---|---|
| **M1 — Geometry Truth** | `CurveComplex.lean` | [RFC-001](specs/01-curve-complex-and-scene-layout.md) | Planar `(V, E, F)` arena, static `PosWeight > 0`, `BilateralColor`, shared-edge `HalfEdge` faces, atomic `splitEdge` |
| **M2 — Compositing Tree** | `SceneTree.lean` | [RFC-001](specs/01-curve-complex-and-scene-layout.md) | Inductive acyclic `SceneNode` (zero spatial transform, native `assetRef` / `assetKind` leaf vs. branch scope), orthogonal `clipFace`, 4-state `BlendMode`, `Visualizable` line projection |
| **M3 — Drivers & Warp** | `MatterLens.lean` | [RFC-003](specs/03-matter-library-and-blendspace.md) | Standard `Matter` library (`SphereRig`, `Skeleton`, `Stage3D`, multiverse `ActionTimeline` with sparse `Track<τ>` + multi-slot `FrameSelector` lines, `Particle`, `Bitmap`, decoupled `PhysicsStep`), composable `LawfulLens`, Rigid $SO(3)$ Carrier $\oplus$ Covariant Residual, `BlendSpace`, acyclic `WarpDAG` |
| **M4 — Co-Creation & Caps** | `CoCreateAndCaps.lean` | [RFC-004](specs/04-cocreate-diff-and-asset-protocol.md) | Tri-equal `Op` (including keyframe-level `Track<τ>` edits), `Coalesce → SemanticDiff`, disjoint auto-rebase, `human_protected_safety`, MVCC `Branch`, `EncapsulatedAsset` (`Builder`/`Driver`), three-domain Fractal Semantic Zoom stage model |
| **M5 — Unified World & Render** | `WorldMachine.lean` | [RFC-002](specs/02-diffusion-render-and-warp-gpu.md) | Single `worldStep`/`worldRun` state machine, CPU oracle, WebGPU/wgpu RK4 SVF + Diffusion Curve renderer |
| **M5.1 — v9.1 Invariants** | `V91Invariants.lean` | [Whitepaper v9.1 §6.1](whitepaper-v9.md) | Mother-curve view bindings (`+c/-c`, `T_L(c)/T_R(c)`), `timeline_topo_invariant`, and `single_sink_no_direct_carrier_rgb` (`v91_invariants.{rs,ts}`) |
| **Trace Oracle** | `ExportTrace.lean` | [Whitepaper v9.1 §6.1](whitepaper-v9.md) | Executable Golden Trace & 1,000-step differential fuzz oracle exported from Lean 4 to verify Rust ↔ TS parity |

---

## 2. Deterministic CPU Oracle + GPU Parity Accelerator

1. **CPU Oracle as Byte-Level Truth**:
   - The core state machine (`WorldMachine`), `WarpDAG` topological sort, fixed-iteration de Casteljau / RK4 math, and canonical serialization remain **zero-external-dependency** and byte-deterministic across platforms.
2. **GPU Acceleration (`wgpu` / WebGPU WGSL)**:
   - Evaluates the 16-step RK4 $SE(2)$ SVF ODE flow, $16 \times 16$ tile-culled rational Bézier SDFs, bilateral Diffusion Curves, and `SceneTree` compositing on GPU ([RFC-002](specs/02-diffusion-render-and-warp-gpu.md)).
   - Verified against the CPU oracle via automated pixel parity gates (carrying forward the proven parity methodology from `crates/mo2d-legacy/`).
3. **Clean-Room Incremental Damage Rendering**:
   - Inspired purely by public design concepts (tile-based damage tracking and single-pipeline instanced GPU evaluation, strictly observing the GPL isolation redline in [`legal-risks.md`](legal-risks.md)[^legal-risks]—zero GPL code copying or derivation), mo2d tracks dirty $64 \times 32$ tiles from `Op` / `SemanticDiff` deltas so idle canvases perform 0% work and partial edits remain byte-identical to full renders.

---

## 3. Two-Tier Verification & Governance Gates

Every architectural or runtime change passes four orthogonal gates:
1. **Layer A — Lean 4.14.0 Constructive Proofs**: `lake -d formal build` (0 errors, 0 warnings, 0 `sorryAx`, 0 `Classical.choice`, 0 custom axioms across `formal/Mo2dV9/`).
2. **Layer B — Continuous Numerical Falsification**: `verify/falsify_continuous.ts` (10,000-pose RK4 SVF Jacobian sweep $\min\det(J) > 0$, $|dr/ds| < 1$ canal-surface check, MVC harmonic smoothness, bounded-error RBF folding disclosure).
3. **Cross-Spec & Parity Gates**: `verify/check_spec_sync.ts` (blocks superseded normative symbols & validates single-source WGSL sync), `verify/test_trace_parity.ts` (Lean 4 ↔ Rust ↔ TS Golden Trace & 1,000-step differential fuzz parity), and `verify/test_cross_runtime_parity.ts` (canonical `.mo2d` SHA-256 byte parity between Rust and TS).
4. **Documentation Compliance**: `python3 docs/check-okf.py` (0 errors, bilingual OKF v0.2 parity).

---

## 4. Explicit Architectural Non-Goals

- **No Arbitrary Side-Effect Host Scripting**: Untrusted imperative plugins with hidden mutable globals are excluded; automation uses pure typed `Matter` modules or `Capability::Driver` `AssetOp` port scripts.
- **No Unbounded Filter Bloat Inside Core Truth**: Heavy post-process shaders (bloom, Gaussian blur, chromatic aberration) remain optional downstream render-pass extensions outside `CurveComplex` and `SceneTree`.
- **No Hidden Editor-Only Object Graphs or Dummy UI Proxy Bones**: All control handles, reference spheres, skeletons, cameras, multiverse timeline rails, and first-class `FrameSelector` lines render through the same `Visualizable` 2D line projection shared by humans and AI—eliminating redundant UI proxy bones used to drive action timelines.

---

## 5. Workspace Dependency Topology & Single-Frame Dataflow

### 5.1 Workspace & Package Dependency Topology

```text
formal/Mo2dV9/  (Lean 4.14.0 constructive spec + ExportTrace oracle)
   ├──> crates/mo2d-core/   (zero-dependency Rust core & CPU oracle; Cargo default-member)
   │       ├──> crates/mo2d-gpu/   (wgpu + pollster WGSL accelerator)
   │       └──> crates/mo2d-wasm/  (zero-dependency C-ABI WebAssembly binding)
   │                └──(WASM C-ABI via wasm_core.ts)──┐
   └──> packages/mo2d-ts/   (zero-DOM isomorphic TS) <─┘
           └──> packages/studio-web/  (interactive co-creation stage & Builder/Driver UI)

shaders/  (single-source WGSL: v9_warp_tile_compute.wgsl, v9_diffusion_fragment.wgsl)
   └──> consumed by crates/mo2d-gpu/ & verified against packages/mo2d-ts/ via check_spec_sync.ts
```

*(The standalone Era 1 crate `crates/mo2d-legacy/` is excluded from the default Cargo workspace; completed M0–M6 milestones are archived in [`docs/archive/history/milestones-m0-m6.md`](archive/history/milestones-m0-m6.md).)*

### 5.2 Single-Frame Deterministic Dataflow

```text
WorldOp (Human / Code / AI)
  → WorldMachine (worldStep: Capability check, human_protected_safety, Coalesce → SemanticDiff)
  → WarpDAG + 16-step RK4 SE(2) SVF ODE flow (Matter evaluation, LawfulLens & BlendSpace weights)
  → 16×16 tile-culled SDF & bilateral Diffusion Curves (zero-gap Face fills + Visualizable 2D lines)
  → SceneTree compositing (clipFace, 4-state linear BlendMode, 64×32 incremental damage tiles)
```
