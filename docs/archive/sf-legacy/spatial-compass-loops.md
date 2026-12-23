---
type: Reference
title: "Genesis Seed Canvas Blueprint (Part 2): Deformable Reference Geometry, 3D Tensor Lineart & 4D Seeds"
description: Defines the 8 RFC-004 v3.0 seeds in the Genesis Spatial Observatory quadrant [0, -1000]..[1000, 0] — @seed/ref_sphere, @seed/ref_cylinder, @seed/ref_simplex_cage, @seed/ref_volume_squash, @seed/rig_tesseract_4d_rotor, @seed/guide_loomis_head_sphere, @seed/guide_perspective_vanish, and @seed/chip_3d_lineart_projector — unified by ReferenceWeightField.wast and Project3DLineArt.wast.
tags: [genesis-seed-world, seeds, rfc-004, reference-geometry, weight-field, tensor-to-stroke, project3dlineart, cow-styling, manifold, so3, so4, 4d, loomis, perspective]
status: deprecated
generated: { by: zcode-agent/gemini-4-hydrogen, at: "2026-12-18T07:25:00Z" }
sources:
  - id: rfc-004
    resource: ../specs/04-field-manifold-3d-4d.md
    title: RFC-004 (v5.0 SF) 3D Tensor Lineart Projection & Deformable Reference Weight Field
---

**English** *(archived primary — Chinese twin retired to reduce archive maintenance overhead)*

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# Genesis Seed Canvas Blueprint (Part 2): Deformable Reference Geometry & 3D/4D Manifold Seed Set
**Quadrant: Genesis Spatial Observatory `[0, -1000] ~ [1000, 0]` | Normative Spec: [`docs/specs/04-field-manifold-3d-4d.md`](../specs/04-field-manifold-3d-4d.md)**

---

All spatial turnaround, mood-cage, and constant-volume squash controllers below invoke **`ReferenceWeightField.wast`** and **`Project3DLineArt.wast`**[^rfc-004], deriving normalized weights from each closed loop's live boundary SDF $d_{l_{\mathcal{M}}}(\mathbf{x})$ and projecting zero-flag 2D rational Bézier lineart with Frenet-frame CoW Soul Styling.

## 1. `@seed/ref_sphere` (Deformable Spherical Head Turnaround Reference Loop)
* **Built-in Structure**: A deformable circular closed loop ($l_{\mathcal{M}}$) housing four orthogonal pole anchors (`L/R/U/D`), an inertial Verlet cursor, and an exposed `Pin_Profile_Gamma` wire ($\gamma_{\text{profile}} = 0.50$ default), driving a sample head loop with automatic $\pm 22^\circ$ ear `ZOrderDelta` flipping and Jordan-loop facial clipping.
* **Reshape-to-Tune Feel**: Pinch $l_{\mathcal{M}}$ into a tall ellipse for snappy horizontal turns, square it or drop $\gamma_{\text{profile}} \to 0.15$ for anime snap-turn plateaus, or sculpt interior facial strokes at any angle to spawn a cuttable `a_fix` PSD anchor right inside $l_{\mathcal{M}}$.

## 2. `@seed/ref_cylinder` ($360^\circ$ Periodic Cylindrical Turnaround Loop)
* **Built-in Structure**: A closed circular phase ring ($S^1$, $0^\circ \sim 360^\circ$) mounting front and rear topologically distinct vector clusters routed through `ReferenceWeightField.wast` into Hermite SDF interpolation $d(\mathbf{x}, \alpha) = (1 - \alpha)d_A(\mathbf{x}) + \alpha d_B(\mathbf{x})$ across seam zones.

## 3. `@seed/ref_simplex_cage` (Pentagon Geodesic Expression Cage)
* **Built-in Structure**: A closed polygonal mood cage with rest frame 0 at center and mutually normalized emotion/phoneme anchors (`Joy`, `Surp`, `Blink`, `Shy`, `Grump`) evaluated by the geodesic Shepard-Voronoi partition ($\sum w_i \le 1$) and composed in child local space prior to parent spherical warping.

## 4. `@seed/ref_volume_squash` (Constant-Area Coupled Volume Loop)
* **Built-in Structure**: A coupled elastic ellipse loop whose horizontal stretch $a$ automatically enforces $b = 1/a$ vertical squash via `ReferenceWeightField.wast`, driving jelly bounce and breathing loops with strict 2D area conservation.

## 5. `@seed/rig_tesseract_4d_rotor` (4D Hyperspace Dual-Compass Eversion Rig)
* **Built-in Structure**: Side-by-side 2D compass disks driving `Rotor4D.wast` Clifford double-rotation $(\theta_{xy}, \theta_{zw}, \theta_{xz}, \theta_{yw})$ and stereographic projection of a 16-vertex / 32-edge Tesseract cell.

## 6. `@seed/guide_loomis_head_sphere` (Zero-Flag Loomis 3D Head Sphere & Sketch-on-Sphere Rig)
* **Built-in Structure**: Combines a deformable `@seed/ref_sphere` loop (`Pin_Profile_Gamma` + `Pin_Param_FoV` + exposed `guideRadiusScale` wire) with 6 deterministic-feature-keyed quadratic rational Bézier reference strokes projected via `Project3DLineArt.wast` (`AnalyticConicProjector`): outer shell, vertical facial meridian, hairline/brow/nose latitude arcs, and $\pm 0.86R$ temporal cuts.
* **Live Homoiconic Rigging & CoW Styling**: Sliding the guide radius wire to `0` hides reference lines cleanly; sketching new facial strokes inside the sphere binds them to the 3D bundle; and directly `Morph`-pulling any projected meridian or brow arc records Frenet-frame CoW Soul Styling $\Delta_{\text{style}}(f_k)$ that stays attached across 3D rotations.

## 7. `@seed/guide_perspective_vanish` (Dynamic Multi-Vanishing-Point Cross-Ratio Ray Bundle)
* **Built-in Structure**: A horizon line stroke, movable vanishing-point anchor loops (`VP1`, `VP2`), and a cross-ratio projective ray bundle where every perspective ray is an ordinary unwired `Stroke`. Dragging `VP1`/`VP2` updates rays live; long-pressing (`Fork`) any ray promotes standalone thickened architectural geometry.

## 8. `@seed/chip_3d_lineart_projector` (3D Mesh/SDF Hidden-Line Projector & CoW Soul Styling Chip)
* **Built-in Structure**: Houses a compact read-only 3D Winged-Edge mesh `TensorBuffer<1, f32>` (faceted mechanical visor/crest prism) wired to `Project3DLineArt.wast` and a deformable `@seed/ref_sphere` compass (`Circle` ↔ `Tall Ellipse` ↔ `Squircle`), plus exposed `guideRadiusScale` and `xrayAlpha` back-face wires.
* **Live Workflow**: Turning the compass extracts silhouette and hard crease edges with analytic back-face culling (or faded X-ray hidden lines) keyed by deterministic `feature_key` IDs; dragging any projected edge records Frenet-frame CoW hand-drawn styling $\Delta_{\text{style}}(f_k)$ that coherently rotates with the 3D model and sleeps/wakes seamlessly across occlusion transitions.
