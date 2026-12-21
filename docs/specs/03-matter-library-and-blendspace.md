---
type: Design Document
title: "RFC-003 (v9.0): Standard Matter Library, Composable LawfulLens, Unified BlendSpace & Starter Assets"
description: Normative specification for mo2d v9.0 Axiom 3 — invisible high-dimensional Matter modules (SphereRig, Skeleton, Stage3D, Timeline, Particle, Bitmap, decoupled PhysicsStep), bidirectional LawfulLens composition, unified SimplexWeights BlendSpace, acyclic WarpDAG, and the 8 canonical @std/* EncapsulatedAsset starter presets.
tags: [rfc-003, v9.0, matter, lawful-lens, blend-space, simplex-weights, sphere-rig, skeleton, stage3d, timeline, physics-step, standard-library, encapsulated-asset]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-21T06:55:50Z" }
sources:
  - id: whitepaper-v9
    resource: /whitepaper-v9.md
    title: "This bundle: Technical Whitepaper v9.0"
  - id: rfc-001
    resource: /specs/01-curve-complex-and-scene-layout.md
    title: "This bundle: RFC-001 (v9.0)"
  - id: rfc-004
    resource: /specs/04-cocreate-diff-and-asset-protocol.md
    title: "This bundle: RFC-004 (v9.0)"
---

**English** | [简体中文](03-matter-library-and-blendspace.zh-CN.md)

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# RFC-003 (v9.0): Standard `Matter` Library, Composable `LawfulLens` & Unified `BlendSpace`

**Status:** Normative (`v9.0`) | **Formal Mirror:** `formal/Mo2dV9/{MatterLens,WorldMachine}.lean`[^whitepaper-v9][^rfc-001]

---

## 1. Bidirectional `LawfulLens M V` (Replacing Non-Existent $\Pi^\dagger$)

Because an invisible high-dimensional `Matter` state $M$ has strictly more degrees of freedom than its 2D visual control lines $V$ ($\dim(M) > \dim(V)$), no general inverse $\Pi^\dagger : V \to M$ exists. Instead, every interactive projection in mo2d v9.0 implements a **`LawfulLens M V`**:

- `get : M → V` projects `Matter` state into 2D visual handles (`Visualizable`).
- `put : M → V → M` writes dragged 2D handle values back into $M$ while strictly preserving unprojected orthogonal dimensions.
- **Three Putback Laws** (proven in `MatterLens.lean`):
  1. `GetPut`: $\mathsf{put}(m, \mathsf{get}(m)) = m$
  2. `PutGet`: $\mathsf{get}(\mathsf{put}(m, v)) = v$
  3. `PutPut`: $\mathsf{put}(\mathsf{put}(m, v_1), v_2) = \mathsf{put}(m, v_2)$
- **Hierarchical Composition (`LawfulLens.compose`)**: `Stage3DMatter → CharacterRig → SphereRigMatter` composes into a single lawful lens with zero drift.

---

## 2. Unified `BlendSpace`: `SimplexWeights k` & `BlendDomain k`

Continuous pose interpolation and discrete topological switching share one type-safe simplex algebra:

- **`SimplexWeights k`**: Fixed-point weights $w_i \in \mathbb{N}$ satisfying $\sum_{i=0}^{k-1} w_i = 1000$.
- **`BlendDomain k`**:
  - **`.isomorphic (weights : SimplexWeights k)`**: Smooth convex blending across topologically identical key poses (e.g., 3D head yaw/pitch anchors, facial expression morphs, PSD corrective deltas).
  - **`.heteromorphic (active : Fin k)`**: Disjoint topologies (front/back flips, mutually exclusive skeleton variants, discrete hand/mouth swaps) are statically restricted to **`oneHotSimplex active`**, forbidding nonsensical vertex interpolation across mismatched graphs.
- **100% Exact Anchor Fidelity (`anchor_reproduction_exact`)**: At every artist-drawn anchor pose (`oneHotSimplex active`), evaluation reproduces the anchor bit-identically with zero smoothing blur.

---

## 3. Acyclic `WarpDAG`

All `Matter` drivers register explicit directed dependency edges `(src_matter -> dst_target)` in `WarpDAG`:
- Acyclicity is enforced for **arbitrary cycle lengths $k \ge 1$** (`warpDag_no_cycle` in `WorldMachine.lean`).
- Evaluation executes in a single deterministic topological pass, lowering every spatial deformation into the unified 16-step RK4 $SE(2)$ SVF ODE flow (RFC-002).

---

## 4. Standard `Matter` Library

mo2d v9.0 provides seven orthogonal standard `Matter` modules (explicitly excluding arbitrary stateful host scripting):

| Matter | State & `LawfulLens` | Visual Projection (`Visualizable`) | Core Invariants |
|---|---|---|---|
| **`SphereRigMatter`** | `(yaw, pitch, roll)` + `BlendDomain` key poses; `sphereLens` projects `(yaw, pitch)` preserving `roll` | Loomis head meridians/equator & 2D compass ring | 360°/omni-directional head & torso turn; 100% exact anchor poses |
| **`SkeletonMatter`** | Joint angles, bone lengths, capsule falloff radii, `activeVariant : Fin n`; `skeletonAnglesLens`, `skeletonVariantLens` | Bone sticks + capsule influence rings | Mutually exclusive multi-skeleton hot-swap via `.heteromorphic`; zero candy-wrapper collapse via RK4 SVF |
| **`Stage3DMatter`** | 3D camera `(pos, target, fovY, zNear, focusDist)` + pure-2D layer depths `layerZ`; `stage3DCamPosLens` | Camera frustum & parallax depth rail lines | **`projectPositiveWeight_exact`**: when `zNear < layerZ`, perspective homography strictly preserves `PosWeight > 0` and rational Bézier closure; composes with `SphereRigMatter` |
| **`TimelineMatter`** | Parametric keyframes & easing curves over canonical `Tick`; `timelineScrubLens` | On-canvas timeline rail & playhead line | **$O(1)$ random-access scrubbing** in authoring mode; deterministic action-clip playback in game mode |
| **`ParticleMatter`** | Deterministic seeded fixed-capacity particle pool | Emitter vector & spread cone lines | Lives strictly outside `Op` undo/history logs (zero transaction bloat) |
| **`BitmapMatter`** | Read-only immutable external image/PSD blob bound to `Face` (`FillStyle.matterTexture`) | UV anchor frame lines | Deforms seamlessly through `WarpDAG` SVF flow; pixel output is a pure function of the blob |
| **Stateful `PhysicsStep`** *(optional)* | Secondary hair/cloth Verlet inertia & collision state | Force streamline & pin handles | **Honestly decoupled from $O(1)$ scrubbing**: scrubbing replays deterministically from keyframe checkpoints or baked caches rather than claiming invertible dissipative physics |

---

## 5. Standard `EncapsulatedAsset` Starter Library (`@std/*`)

Every canonical starter asset below ships as a clean **`EncapsulatedAsset`** separating its sealed internal `CurveComplex` + `Matter` graph (`Capability::Builder`) from its stable typed **`PublicInterface`** (`Capability::Driver`)[^rfc-004]:

| Starter Asset ID | Underlying `Matter` / Axiom | Exposed `PublicInterface` (`Driver` Ports) | Demonstrated v9.0 Capability |
|---|---|---|---|
| `@std/portrait_diffusion_canvas` | `CurveComplex` (`HalfEdge` + `BilateralColor`) + `SceneTree` | `shading.softness`, `shadow.opacity` | Shared-edge zero-gap cel & painterly Diffusion Curve coloring with `Multiply` shadow layer & orthogonal `clipFace` |
| `@std/avatar_sphere_head` | `SphereRigMatter` + `.isomorphic` `SimplexWeights` | `head.yaw`, `head.pitch`, `head.roll`, `mouth.open`, `blink.left`, `blink.right` | Loomis 2D meridian visual lines (`sphereLens`), 100% bit-exact artist anchors (`anchor_reproduction_exact`), zero blending blur |
| `@std/character_multiskeleton` | `SkeletonMatter` + `.heteromorphic` `BlendDomain` + `WarpDAG` | `arm.ik_x`, `arm.ik_y`, `body.pose_variant` (`Fin 3`: Front / 3-4 / Side) | Mutually exclusive multi-skeleton hot-swap (`oneHotSimplex`) + 16-step RK4 $SE(2)$ SVF joint bending with zero candy-wrapper collapse |
| `@std/stage3d_parallax_camera` | `Stage3DMatter` composed with `SphereRigMatter` | `cam.x`, `cam.y`, `cam.z`, `cam.fov`, `cam.focus_dist` | 3D camera guiding pure-2D layers with `projectPositiveWeight_exact` (`zNear < layerZ`) & composable `LawfulLens.compose` |
| `@std/timeline_clip_rig` | `TimelineMatter` | `timeline.tick`, `clip.active` (`Fin k`) | $O(1)$ random-access scrubbing in animation mode; deterministic action-clip triggering in interactive/game mode |
| `@std/bitmap_warp_card` | `BitmapMatter` + `WarpDAG` | `warp.bend`, `warp.twist`, `opacity` | Read-only PSD/PNG face texture (`FillStyle.matterTexture`) deformed seamlessly by the unified RK4 SVF operator |
| `@std/particle_fx_emitter` | `ParticleMatter` | `emit.rate`, `emit.angle`, `emit.seed` | Deterministic fixed-capacity sparks/petals evaluated completely outside the `Op` undo log |
| `@std/hair_ribbon_physics` | `SkeletonMatter` + optional stateful `PhysicsStep` | `wind.x`, `wind.y`, `sim.damping`, `sim.bake_checkpoint` | Honest separation between stateful secondary hair/cloth inertia and $O(1)$ timeline scrubbing via deterministic checkpoints |

### Upgrade & Safety Contract
Builders may open any `@std/*` asset with `Capability::Builder`, redesign its `CurveComplex` art style or internal `WarpDAG`, and publish `v2` while preserving the `PublicInterface` port table above. By `worldUpgrade_preserves_driver_script`, every Driver timeline, gameplay script, and AI performance prompt targeting the asset continues executing cleanly with zero errors.
