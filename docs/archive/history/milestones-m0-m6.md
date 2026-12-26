---
type: Reference
title: "Completed Execution Milestones (M0–M6)"
description: Archived execution roadmap recording the completed M0–M6 implementation milestones for mo2d v9.0/v9.1, moved out of docs/architecture.md.
tags: [archive, milestones, roadmap, history]
status: deprecated
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-26T08:27:31Z" }
---

# Completed Execution Milestones (M0–M6)

> Archived verbatim from [`docs/architecture.md`](../../architecture.md) §5 on `2026-12-26` so the active architecture document stays focused on live module topology and single-frame dataflow.

*(The completed Era 1 Rust v1 MVP/Phase B milestones are preserved in [`docs/archive/ecs-v1/mvp.md`](../ecs-v1/mvp.md) and [`crates/mo2d-legacy/README.md`](../../../crates/mo2d-legacy/README.md).)*

## Milestone M0 — Constitutional Spec & Constructive Formal Kernel (**Completed**)

- [x] Audit v8.1 SF in Lean 4.14.0 (historical `WhitepaperAudit.lean` in git history, 9 structural counterexamples).
- [x] Publish [Whitepaper v9.0](../../whitepaper-v9.md) establishing the Five Orthogonal Axioms.
- [x] Prove all 6 proof modules in `formal/Mo2dV9/` (`CurveComplex`, `SceneTree`, `MatterLens`, `CoCreateAndCaps`, `WorldMachine`, plus v9.1 §6.4 `V91Invariants`) alongside `ExportTrace.lean` with **0 `sorryAx`, 0 `Classical.choice`, 0 custom axioms**.
- [x] Land Layer B continuous numerical falsification gate (`verify/falsify_continuous.ts`) and cross-spec governance gate (`verify/check_spec_sync.ts`).
- [x] Reconcile and consolidate the OKF v0.2 bilingual knowledge base (`docs/specs/` RFC-001..004, `architecture`, `file-format`, `overview`, `glossary`, `research/`, `archive/`).

## Milestone M1 — v9.0 Deterministic Core Runtime (`WorldMachine` + `.mo2d/v9.0`) (**Completed**)

- [x] Implement the 5-module v9.0 `WorldState` & `worldStep` CPU oracle in Rust (zero-dependency core under `crates/mo2d-core/`) and isomorphic TypeScript (`packages/mo2d-ts/`) mirroring `formal/Mo2dV9/` 1:1.
- [x] Implement atomic `splitEdge` shared-edge half-edge rewriting, descending multi-split confluence, `Coalesce → SemanticDiff`, `human_protected_safety`, MVCC `Branch`, and `Capability (Builder | Driver)` enforcement (`crates/mo2d-core/tests/gate_v9_world_machine.rs`, `verify/test_v9_runtime.ts`).
- [x] Implement `.mo2d/v9.0` directory-project & single-file `--BLOBS--` serializer/validator with strict load-time invariant gates ([`file-format.md`](../../file-format.md)).

## Milestone M2 — Diffusion Curve & RK4 $SE(2)$ SVF GPU Renderer (**Completed**)

- [x] Implement WGSL / `wgpu` Compute+Fragment pipeline per [RFC-002](../../specs/02-diffusion-render-and-warp-gpu.md): 16-step RK4 $SE(2)$ SVF `WarpDAG` evaluator (plus disclosed $32 \times 32$ bounded-error cache for $>16$ handles), $16 \times 16$ tile-culled rational Bézier SDF with canal-surface $|dr/ds| \ge 1$ clamp, shared-edge zero-gap `Face` fills, single-pass gradient strokes, bilateral MVC Diffusion Curves, and inverse-warped `MatterTexture` (`crates/mo2d-core/src/render_v9.rs`, `crates/mo2d-gpu/src/gpu_v9.rs`, `packages/mo2d-ts/src/{render_v9,wgsl_v9}.ts`).
- [x] Implement `SceneTree` orthogonal `clipFace`, 4-state linear premultiplied `BlendMode`, and clean-room $64 \times 32$ incremental damage rendering (0% idle work, byte-identical to full render) with CPU/GPU pixel parity gates (`crates/mo2d-gpu/tests/gate_v9_render_m2.rs`, `verify/test_v9_render_m2.ts`).

## Milestone M3 — Standard `Matter` Library & Starter `EncapsulatedAsset` Pack (**Completed**)

- [x] Implement all 7 standard `Matter` modules (`SphereRig`, `Skeleton`, `Stage3D`, `Timeline`, `Particle`, `Bitmap`, and decoupled stateful `PhysicsStep` with checkpoint replay) plus `Visualizable` 2D control-line projections and all 8 canonical `@std/*` starter `EncapsulatedAsset` presets ([RFC-003](../../specs/03-matter-library-and-blendspace.md)) with automated `worldUpgrade_preserves_driver_script` v1 → v2 compatibility gates (`crates/mo2d-core/src/std_library.rs`, `packages/mo2d-ts/src/std_library.ts`, `crates/mo2d-core/tests/gate_v9_std_library_m3.rs`, `verify/test_v9_std_library_m3.ts`).

## Milestone M4 — Human↔AI Co-Creation Stage & Builder/Driver Studio (**Completed**)

- [x] Upgrade the live web stage (`packages/studio-web/public/index.html`, `packages/studio-web/src/app.ts`, `packages/mo2d-ts/src/stage_controller.ts`) to native v9.0 `CurveComplex` + `SceneTree` + `Matter` (`Visualizable` 2D lines) + MVCC `Branch` candidate preview overlays rendered via interactive GPU Canvas2D + M2 `DamageRenderer64x32` parity.
- [x] Expose the [RFC-004](../../specs/04-cocreate-diff-and-asset-protocol.md) compact topology digest, lossless `SemanticDiff` stream, `human_protected_safety` & `topoEpoch` merge guards, live v1 → v2 asset upgrade, `.mo2d/v9.0` export, and initial `Builder` / `Driver` toggle (superseded in M6 by structural `SceneTree` scope: non-drillable external-reference leaves & current-node-only editing) with end-to-end verification (`verify/test_v9_stage_m4.ts`).

## Milestone M5 — v9.1 Multiverse Action Timelines & Dual FrameSelector 180° Sphere Fusion (**Completed**)

- [x] Extend `formal/Mo2dV9/MatterLens.lean` with constructive `ActionTimeline`, `FrameSelector`, `frameSelectorLens`, `evalWeightedDelta`, and `evalSphereDualSelector` (`evalWeightedDelta_zero_weight`, `evalWeightedDelta_full_weight`, `sphereDualSelector_axis_exact`, `sphereDualSelector_commute`).
- [x] Mirror `ActionTimelineMatter`, `FrameSelectorMatter`, `sphereToDualSelectors` ($\cos\phi$ polar contraction + 45° corner corrective weight), cross-timeline acyclicity validation, and canonical `.mo2d` serialization across Rust (`crates/mo2d-core/`) and TypeScript (`packages/mo2d-ts/`) while maintaining 100% v9.0 backward compatibility.
- [x] Refactor `@std/avatar_sphere_head` (zero dummy UI proxy bones, Horizontal + Vertical `FrameSelector` coupled with `SphereRigMatter`), `@std/timeline_clip_rig` (Main global universe + forked child actions + `FrameSelector`), flagship `showcase/live2d_avatar`, and Studio Web interactive selector lines & multiverse readouts, verified by Rust & TS v9.1 acceptance gates.

## Milestone M6 — Sparse `Track<τ>` Keyframes, Keyframe Protection & Three-Domain Fractal Semantic Zoom Stage (**Completed**)

- [x] Refactor RFC-003 §2.5, RFC-004 §5, Whitepaper v9.1 (§1.2, §4.2), Glossary, RFC-001 §4, and `.mo2d` File Format to formalize sparse `Track<τ>` keyframes (continuous `.isomorphic` Bézier vs. discrete `.heteromorphic` Step switches like `SceneNode.visible`), keyframe-level `(timelineId, targetAddress, tick)` protection, 3-level `ActionTimeline` expansion, and Three-Domain Fractal Semantic Zoom.
- [x] Extend `formal/Mo2dV9/{MatterLens,CoCreateAndCaps}.lean` with constructive `SparseTrack` invariants (`.heteromorphic => Step` lock, exact anchor key evaluation, keyframe-level `human_protected_safety`).
- [x] Mirror `SparseTrack` storage/evaluation, keyframe `WorldOp` / `humanProtectedKeyframes`, and deterministic `.mo2d` serialization across Rust (`crates/mo2d-core/`) and TypeScript (`packages/mo2d-ts/`).
- [x] Implement Canvas-First Three-Domain Fractal Semantic Zoom (Double-Click Dive / `Esc` Collapse + top breadcrumb with structural scope = capability: non-drillable external-reference leaves & current-node-only editing, zero manual seal button) and 3-level `ActionTimeline` expansion (Level 0 1D rail → Level 1 sparse Dope Sheet → Level 2 2D Bézier curve / discrete Step Bar) in `StageControllerV9` and `packages/studio-web/` with end-to-end runtime & stage verification gates (`verify/test_v9_runtime.ts`, `verify/test_v9_stage_m4.ts`, `crates/mo2d-core/tests/gate_v9_world_machine.rs`).
