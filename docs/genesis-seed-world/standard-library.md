---
type: Reference
title: "mo2d v9.0 Standard EncapsulatedAsset & Matter Starter Library"
description: Canonical starter presets aligned with Whitepaper v9.0 — demonstrating shared-edge Diffusion Curves, SphereRigMatter, SkeletonMatter variant hot-swap, Stage3DMatter 2.5D camera, TimelineMatter, BitmapMatter, and Builder vs. Driver PublicInterface encapsulation.
tags: [genesis-seed-world, v9.0, standard-library, encapsulated-asset, matter, blend-space, builder-driver]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-20T15:18:13Z" }
sources:
  - id: whitepaper-v9
    resource: /whitepaper-v9.md
    title: "This bundle: Technical Whitepaper v9.0"
  - id: rfc-003
    resource: /specs/03-matter-library-and-blendspace.md
    title: "This bundle: RFC-003 (v9.0)"
  - id: rfc-004
    resource: /specs/04-cocreate-diff-and-asset-protocol.md
    title: "This bundle: RFC-004 (v9.0)"
---

**English** | [简体中文](standard-library.zh-CN.md)

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# mo2d v9.0 Standard `EncapsulatedAsset` & `Matter` Starter Library

Every starter asset below ships as a clean **`EncapsulatedAsset`** separating its sealed internal `CurveComplex` + `Matter` graph (`Capability::Builder`) from its stable typed **`PublicInterface`** (`Capability::Driver`)[^whitepaper-v9][^rfc-003][^rfc-004].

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

---

## Upgrade & Safety Contract

Builders may open any `@std/*` asset with `Capability::Builder`, redesign its `CurveComplex` art style or internal `WarpDAG`, and publish `v2` while preserving the `PublicInterface` port table above. By `worldUpgrade_preserves_driver_script`, every Driver timeline, gameplay script, and AI performance prompt targeting the asset continues executing cleanly with zero errors.
