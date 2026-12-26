---
type: Design Document
title: "mo2d v9.1 System Architecture & Execution Roadmap"
description: End-to-end runtime architecture mapping the Lean 4.14.0 formal kernel (formal/Mo2dV9/) to a deterministic CPU oracle + WebGPU/wgpu renderer, covering all 7 formal modules (5 core axioms + V91Invariants + ExportTrace), multiverse ActionTimeline with sparse Track<τ> keyframes & first-class FrameSelector lines, three-domain Fractal Semantic Zoom stage interaction, incremental damage rendering, verification gates, explicit non-goals, and execution milestones M0–M6.
tags: [architecture, roadmap, milestones, v9.1, formal-to-runtime, cpu-oracle, wgpu, damage-rendering, verification, action-timeline, frame-selector, sparse-track, semantic-zoom]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-25T15:11:37Z" }
sources:
  - id: whitepaper-v9
    resource: /whitepaper-v9.md
    title: "This bundle: Technical Whitepaper v9.1"
  - id: rfc-001
    resource: /specs/01-curve-complex-and-scene-layout.md
    title: "This bundle: RFC-001 (v9.0)"
  - id: rfc-002
    resource: /specs/02-diffusion-render-and-warp-gpu.md
    title: "This bundle: RFC-002 (v9.0)"
  - id: rfc-003
    resource: /specs/03-matter-library-and-blendspace.md
    title: "This bundle: RFC-003 (v9.1)"
  - id: legal-risks
    resource: /legal-risks.md
    title: "This bundle: Legal Risk Register"
---

**English** | [简体中文](architecture.zh-CN.md)

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# mo2d v9.1 System Architecture & Execution Roadmap

mo2d v9.1 adopts a **specification-first, two-tier verified architecture**[^whitepaper-v9]: every discrete algebraic, topological, collaborative, and encapsulation invariant is proven constructively in Lean 4.14.0 (`formal/Mo2dV9/`), while the runtime mirrors those exact orthogonal modules with a deterministic CPU oracle and a parity-verified GPU accelerator.

*(The archived Era 1 bootstrapped-ECS / L0–L4 architecture corresponding to the `crates/mo2d-legacy/` Rust v1 prototype lives in [`docs/archive/ecs-v1/`](archive/index.md).)*

---

## 1. Formal-to-Runtime 1:1 Module Topology

| Layer / Module | Lean 4 Specification (`formal/Mo2dV9/`) | Engineering Spec | Runtime Responsibility |
|---|---|---|---|
| **M1 — Geometry Truth** | `CurveComplex.lean` | [RFC-001](specs/01-curve-complex-and-scene-layout.md) | Planar `(V, E, F)` arena, static `PosWeight > 0`, `BilateralColor`, shared-edge `HalfEdge` faces, atomic `splitEdge` |
| **M2 — Compositing Tree** | `SceneTree.lean` | [RFC-001](specs/01-curve-complex-and-scene-layout.md) | Inductive acyclic `SceneNode` (zero spatial transform, native `assetRef` leaf vs. branch scope), orthogonal `clipFace`, 4-state `BlendMode`, `Visualizable` line projection |
| **M3 — Drivers & Warp** | `MatterLens.lean` | [RFC-003](specs/03-matter-library-and-blendspace.md) | Standard `Matter` library (`SphereRig`, `Skeleton`, `Stage3D`, multiverse `ActionTimeline` with sparse `Track<τ>` + multi-slot `FrameSelector` lines, `Particle`, `Bitmap`, decoupled `PhysicsStep`), composable `LawfulLens`, Rigid $SO(3)$ Carrier $\oplus$ Covariant Residual, `BlendSpace`, acyclic `WarpDAG` |
| **M4 — Co-Creation & Caps** | `CoCreateAndCaps.lean` | [RFC-004](specs/04-cocreate-diff-and-asset-protocol.md) | Tri-equal `Op` (including keyframe-level `Track<τ>` edits), `Coalesce → SemanticDiff`, disjoint auto-rebase, `human_protected_safety`, MVCC `Branch`, `EncapsulatedAsset` (`Builder`/`Driver`), three-domain Fractal Semantic Zoom stage model |
| **M5 — Unified World & Render** | `WorldMachine.lean` | [RFC-002](specs/02-diffusion-render-and-warp-gpu.md) | Single `worldStep`/`worldRun` state machine, CPU oracle, WebGPU/wgpu RK4 SVF + Diffusion Curve renderer |
| **M5.1 — v9.1 Invariants** | `V91Invariants.lean` | [Whitepaper v9.1 §6.4](whitepaper-v9.md) | Mother-curve view bindings (`+c/-c`, `T_L(c)/T_R(c)`), `timeline_topo_invariant`, and `single_sink_no_direct_carrier_rgb` (`v91_invariants.{rs,ts}`) |
| **Trace Oracle** | `ExportTrace.lean` | [Whitepaper v9.1 §6.1](whitepaper-v9.md) | Executable Golden Trace & 1,000-step differential fuzz oracle exported from Lean 4 to verify Rust ↔ TS parity |

---

## 2. Deterministic CPU Oracle + GPU Parity Accelerator

1. **CPU Oracle as Byte-Level Truth**:
   - The core state machine (`WorldMachine`), `WarpDAG` topological sort, fixed-iteration de Casteljau / RK4 math, and canonical serialization remain **zero-external-dependency** and byte-deterministic across platforms.
2. **GPU Acceleration (`wgpu` / WebGPU WGSL)**:
   - Evaluates the 16-step RK4 $SE(2)$ SVF ODE flow, $16 \times 16$ tile-culled rational Bézier SDFs, bilateral Diffusion Curves, and `SceneTree` compositing on GPU ([RFC-002](specs/02-diffusion-render-and-warp-gpu.md)).
   - Verified against the CPU oracle via automated pixel parity gates (carrying forward the proven parity methodology from `crates/mo2d-legacy/`).
3. **Clean-Room Incremental Damage Rendering (§3.1 Design Ideas)**:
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

## 5. Execution Roadmap (M0–M6)

*(The completed Era 1 Rust v1 MVP/Phase B milestones are preserved in [`docs/archive/ecs-v1/mvp.md`](archive/ecs-v1/mvp.md) and [`crates/mo2d-legacy/README.md`](../crates/mo2d-legacy/README.md).)*

### Milestone M0 — Constitutional Spec & Constructive Formal Kernel (**Completed**)

- [x] Audit v8.1 SF in Lean 4.14.0 (historical `WhitepaperAudit.lean` in git history, 9 structural counterexamples).
- [x] Publish [Whitepaper v9.0](whitepaper-v9.md) establishing the Five Orthogonal Axioms.
- [x] Prove all 6 proof modules in `formal/Mo2dV9/` (`CurveComplex`, `SceneTree`, `MatterLens`, `CoCreateAndCaps`, `WorldMachine`, plus v9.1 §6.4 `V91Invariants`) alongside `ExportTrace.lean` with **0 `sorryAx`, 0 `Classical.choice`, 0 custom axioms**.
- [x] Land Layer B continuous numerical falsification gate (`verify/falsify_continuous.ts`) and cross-spec governance gate (`verify/check_spec_sync.ts`).
- [x] Reconcile and consolidate the OKF v0.2 bilingual knowledge base (`docs/specs/` RFC-001..004, `architecture`, `file-format`, `overview`, `glossary`, `research/`, `archive/`).

### Milestone M1 — v9.0 Deterministic Core Runtime (`WorldMachine` + `.mo2d/v9.0`) (**Completed**)

- [x] Implement the 5-module v9.0 `WorldState` & `worldStep` CPU oracle in Rust (zero-dependency core under `crates/mo2d-core/`) and isomorphic TypeScript (`packages/mo2d-ts/`) mirroring `formal/Mo2dV9/` 1:1.
- [x] Implement atomic `splitEdge` shared-edge half-edge rewriting, descending multi-split confluence, `Coalesce → SemanticDiff`, `human_protected_safety`, MVCC `Branch`, and `Capability (Builder | Driver)` enforcement (`crates/mo2d-core/tests/gate_v9_world_machine.rs`, `verify/test_v9_runtime.ts`).
- [x] Implement `.mo2d/v9.0` directory-project & single-file `--BLOBS--` serializer/validator with strict load-time invariant gates ([`file-format.md`](file-format.md)).

### Milestone M2 — Diffusion Curve & RK4 $SE(2)$ SVF GPU Renderer (**Completed**)

- [x] Implement WGSL / `wgpu` Compute+Fragment pipeline per [RFC-002](specs/02-diffusion-render-and-warp-gpu.md): 16-step RK4 $SE(2)$ SVF `WarpDAG` evaluator (plus disclosed $32 \times 32$ bounded-error cache for $>16$ handles), $16 \times 16$ tile-culled rational Bézier SDF with canal-surface $|dr/ds| \ge 1$ clamp, shared-edge zero-gap `Face` fills, single-pass gradient strokes, bilateral MVC Diffusion Curves, and inverse-warped `MatterTexture` (`crates/mo2d-core/src/render_v9.rs`, `crates/mo2d-gpu/src/gpu_v9.rs`, `packages/mo2d-ts/src/{render_v9,wgsl_v9}.ts`).
- [x] Implement `SceneTree` orthogonal `clipFace`, 4-state linear premultiplied `BlendMode`, and clean-room $64 \times 32$ incremental damage rendering (0% idle work, byte-identical to full render) with CPU/GPU pixel parity gates (`crates/mo2d-gpu/tests/gate_v9_render_m2.rs`, `verify/test_v9_render_m2.ts`).

### Milestone M3 — Standard `Matter` Library & Starter `EncapsulatedAsset` Pack (**Completed**)

- [x] Implement all 7 standard `Matter` modules (`SphereRig`, `Skeleton`, `Stage3D`, `Timeline`, `Particle`, `Bitmap`, and decoupled stateful `PhysicsStep` with checkpoint replay) plus `Visualizable` 2D control-line projections and all 8 canonical `@std/*` starter `EncapsulatedAsset` presets ([RFC-003](specs/03-matter-library-and-blendspace.md)) with automated `worldUpgrade_preserves_driver_script` v1 → v2 compatibility gates (`crates/mo2d-core/src/std_library.rs`, `packages/mo2d-ts/src/std_library.ts`, `crates/mo2d-core/tests/gate_v9_std_library_m3.rs`, `verify/test_v9_std_library_m3.ts`).

### Milestone M4 — Human↔AI Co-Creation Stage & Builder/Driver Studio (**Completed**)

- [x] Upgrade the live web stage (`packages/studio-web/public/index.html`, `packages/studio-web/src/app.ts`, `packages/mo2d-ts/src/stage_controller.ts`) to native v9.0 `CurveComplex` + `SceneTree` + `Matter` (`Visualizable` 2D lines) + MVCC `Branch` candidate preview overlays rendered via interactive GPU Canvas2D + M2 `DamageRenderer64x32` parity.
- [x] Expose the [RFC-004](specs/04-cocreate-diff-and-asset-protocol.md) compact topology digest, lossless `SemanticDiff` stream, `human_protected_safety` & `topoEpoch` merge guards, live v1 → v2 asset upgrade, `.mo2d/v9.0` export, and initial `Builder` / `Driver` toggle (superseded in M6 by structural `SceneTree` scope: non-drillable external-reference leaves & current-node-only editing) with end-to-end verification (`verify/test_v9_stage_m4.ts`).

### Milestone M5 — v9.1 Multiverse Action Timelines & Dual FrameSelector 180° Sphere Fusion (**Completed**)

- [x] Extend `formal/Mo2dV9/MatterLens.lean` with constructive `ActionTimeline`, `FrameSelector`, `frameSelectorLens`, `evalWeightedDelta`, and `evalSphereDualSelector` (`evalWeightedDelta_zero_weight`, `evalWeightedDelta_full_weight`, `sphereDualSelector_axis_exact`, `sphereDualSelector_commute`).
- [x] Mirror `ActionTimelineMatter`, `FrameSelectorMatter`, `sphereToDualSelectors` ($\cos\phi$ polar contraction + 45° corner corrective weight), cross-timeline acyclicity validation, and canonical `.mo2d` serialization across Rust (`crates/mo2d-core/`) and TypeScript (`packages/mo2d-ts/`) while maintaining 100% v9.0 backward compatibility.
- [x] Refactor `@std/avatar_sphere_head` (zero dummy UI proxy bones, Horizontal + Vertical `FrameSelector` coupled with `SphereRigMatter`), `@std/timeline_clip_rig` (Main global universe + forked child actions + `FrameSelector`), flagship `showcase/live2d_avatar`, and Studio Web interactive selector lines & multiverse readouts, verified by Rust & TS v9.1 acceptance gates.

### Milestone M6 — Sparse `Track<τ>` Keyframes, Keyframe Protection & Three-Domain Fractal Semantic Zoom Stage (**Completed**)

- [x] Refactor RFC-003 §2.5, RFC-004 §5, Whitepaper v9.1 (§1.2, §4.2), Glossary, RFC-001 §4, and `.mo2d` File Format to formalize sparse `Track<τ>` keyframes (continuous `.isomorphic` Bézier vs. discrete `.heteromorphic` Step switches like `SceneNode.visible`), keyframe-level `(timelineId, targetAddress, tick)` protection, 3-level `ActionTimeline` expansion, and Three-Domain Fractal Semantic Zoom.
- [x] Extend `formal/Mo2dV9/{MatterLens,CoCreateAndCaps}.lean` with constructive `SparseTrack` invariants (`.heteromorphic => Step` lock, exact anchor key evaluation, keyframe-level `human_protected_safety`).
- [x] Mirror `SparseTrack` storage/evaluation, keyframe `WorldOp` / `humanProtectedKeyframes`, and deterministic `.mo2d` serialization across Rust (`crates/mo2d-core/`) and TypeScript (`packages/mo2d-ts/`).
- [x] Implement Canvas-First Three-Domain Fractal Semantic Zoom (Double-Click Dive / `Esc` Collapse + top breadcrumb with structural scope = capability: non-drillable external-reference leaves & current-node-only editing, zero manual seal button) and 3-level `ActionTimeline` expansion (Level 0 1D rail → Level 1 sparse Dope Sheet → Level 2 2D Bézier curve / discrete Step Bar) in `StageControllerV9` and `packages/studio-web/` with end-to-end runtime & stage verification gates (`verify/test_v9_runtime.ts`, `verify/test_v9_stage_m4.ts`, `crates/mo2d-core/tests/gate_v9_world_machine.rs`).
