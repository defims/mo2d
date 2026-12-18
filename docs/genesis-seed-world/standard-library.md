---
type: Reference
title: "mo2d Genesis Seed World Standard Library (v5.0 SF Orthogonal 10-Seed Edition)"
description: Consolidated Genesis Seed World standard library strictly classified under the v5.0 Stroke–Field binary duality (3 Stroke-to-Field Governance Seeds, 3 Spatial Effect Field Loops, and 4 Evolution & Media Field Loops), built purely from double-buffered Stroke entities with zero editor-state flags.
tags: [genesis-seed-world, v5.0, stroke-field, standard-library, wast, sdf, 3d-4d, typography, audio, skinning]
status: draft
generated: { by: zcode-agent/gemini-4-hydrogen, at: "2026-12-18T07:25:00Z" }
sources:
  - id: whitepaper-v5
    resource: /whitepaper-v5.md
    title: "This bundle: mo2d Technical Whitepaper v5.0 (SF)"
  - id: core-physics
    resource: /genesis-seed-world/core-physics-loops.md
    title: "This bundle: Genesis Seed World Part 1 (Core Physics & Media)"
  - id: spatial-compass
    resource: /genesis-seed-world/spatial-compass-loops.md
    title: "This bundle: Genesis Seed World Part 2 (Spatial Compass & 3D/4D)"
---

**English** | [简体中文](standard-library.zh-CN.md)

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# mo2d Genesis Seed World Standard Library (v5.0 SF)

**Edition:** v5.0 SF (Stroke–Field Orthogonal 10-Seed Standard Library) | **Axiomatic Basis:** [Whitepaper v5.0 SF](../whitepaper-v5.md)

Under Whitepaper v5.0's **Stroke–Field Duality** and **Universal Field–Guide Frame Axiom**[^whitepaper-v5], all seeds across [Part 1 (Core Physics & Media)](core-physics-loops.md)[^core-physics] and [Part 2 (Spatial Compass & 3D/4D)](spatial-compass-loops.md)[^spatial-compass] converge into **10 non-overlapping orthogonal Genesis Seeds**, cleanly partitioned by how **Strokes generate Fields** and how **Fields push Strokes**. Every seed consists strictly of double-buffered directed `Stroke` primitives $s = (\gamma_t, \gamma_{t-\Delta t}, r, k)$ with zero editor-state flags.

---

## SF Binary Classification of the 10 Orthogonal Seeds

### Class I: Stroke-to-Field Governance Seeds (`Stroke -> Field`)
*Strokes induce continuous Frenet–SDF control fields or normalized manifold weight domes:*

1. **`@seed/binder_universal_field_guide` (Universal Curve-Bone Skinning & Field Binder)**
   * **Field Mechanism**: High-stiffness bone curves ($k_b = 1.0$) induce smooth capsule SDF attraction weights $w_j(\mathbf{x}_0)$ purely from radius envelope $r_b(u)$ and transport skin strokes via Frenet frames $(\mathbf{T}_b(u), \mathbf{N}_b(u))$, while low-stiffness ribbons ($k < 0.4$) follow via Position Verlet.
   * **Live Gesture**: Drag bone tip for zero-config XPBD+FABRIK IK; pinch bone thickness halo for skinning falloff; drag deformed skin in-pose to capture curvature-indexed CoW residuals $\Delta_{\text{style}}(f_k)$ (supersedes `@seed/chip_curve_skinning`[^core-physics]).
2. **`@seed/guide_3d_projection_armature` (3D Analytic & Tensor Lineart Projection Armature)**
   * **Field Mechanism**: Projects exact 3D conic meridians (`AnalyticConicProjector`) and 3D mesh/SDF silhouettes & creases (`Project3DLineArt`) into zero-flag rational Bézier strokes with Frenet CoW soul delta $\Delta_{\text{style}}(f_k)$ inheritance.
   * **Live Gesture**: **Direct inverse drag on any projected Loomis meridian or crosshair** orbits the 3D head right under the pointer; hold `0.32s` to `Fork` standalone thickened geometry (unifies Loomis sphere, perspective vanishing rays, and 3D tensor projector[^spatial-compass]).
3. **`@seed/rig_deformable_ref_weights` (Deformable Reference Geometry Weight Field)**
   * **Field Mechanism**: Keyframe actions store pure frame-0 differentials $\Delta_i = G_i - G_0$. A freely deformable 2D contour loop $l_{\mathcal{M}}$ exports continuous normalized weights $\mathcal{W}_i$ from its boundary-SDF pseudo-height dome $\mathbf{S}_{\mathcal{M}}$ and geodesic Shepard-Voronoi partition, plus cuttable `a_fix` PSD anchors.
   * **Live Gesture**: Reshape $l_{\mathcal{M}}$ vertices (circle $\leftrightarrow$ tall ellipse $\leftrightarrow$ anime snap squircle) or drag the cursor to blend 3D/4D pose deltas without manual weight tables[^spatial-compass].

---

### Class II: Spatial Effect Field Loops (`Environment Field -> Stroke`)
*Closed Jordan loops acting as local spacetime/algebraic effect containers:*

4. **`@seed/env_force_streamline` (Curved Force Streamline Environment)**
   * **Field Mechanism**: Interior directed guide stroke $s_{\text{force}}$ induces tangential thrust $\alpha(L_g)\mathbf{T}_g(u^*)$ and gentle tube centering $\beta(\gamma_g(u^*) - \mathbf{x})$ scaled by arc length $L_g$: $\alpha(L_g) = \text{clamp}((L_g - 14) \cdot 3.8,\, 0,\, 680)$.
   * **Live Gesture**: Point straight down for gravity; shrink $<14\,\text{px}$ for zero-g space; bend into an S-curve for swirling wind vortices (generalizes `@seed/env_gravity_well`[^core-physics]).
5. **`@seed/env_liquid_fusion` (Corner-Preserving Liquid SDF Fusion Loop)**
   * **Field Mechanism**: Sharp-preserving Smooth-Min (`smin`, $k_b > 0$) activates liquid bridging and premultiplied RGB gradients only inside $|d_A - d_B| < k_b$, preserving distant sharp corners and cross-topology morphs.
   * **Live Gesture**: Drag colored loops or expanded glyphs near each other inside the container and pull the outer `smin` wire to tune viscosity[^core-physics].
6. **`@seed/env_sandbox_shield` (Spatial Algebraic Effect Shield Loop)**
   * **Field Mechanism**: Enforces Membrane Locality by intercepting destructive `Destroy` or `ExternalIO` effects emitted inside the boundary and converting them into harmless ripples or pending outer-wall approval wires.
   * **Live Gesture**: Drop untrusted `(L => R)` rewrite experiments inside the shield loop for safe isolation[^core-physics].

---

### Class III: Evolution, Logic & Media Field Loops (`Field <-> Signal / Media Tensor`)
*Loops unifying kinematics, symbolic rewrites, variable typography, and wave synthesis:*

7. **`@seed/chip_hooke_oscillator` (Hooke Damper & Cyclic Playhead Clock)**
   * **Field Mechanism**: Combines Hooke elastic XPBD springs with a circular orbital track emitting normalized phase `cursorU` $\in [0, 1)$ and $\sin(2\pi u)$ waves.
   * **Live Gesture**: Stretch stiffness/damping ticks or orbit diameter to drive rhythmic wing flaps, breathing, or suspension joints[^core-physics].
8. **`@seed/rule_visual_rewrite` (Visual `(L => R)` Symbolic Rewrite Pair)**
   * **Field Mechanism**: Desugars a visually drawn left trigger loop $L$ and right emitter loop $R$ into pure `WastFn` bytecode triggered by tile-BVH narrow-band collisions.
   * **Live Gesture**: Sketch trigger geometry inside $L$ and spawned/welded outcomes inside $R$ to author gameplay and combat rules with zero code[^core-physics].
9. **`@seed/text_shaper_flow` (Curved Baseline & Topline Variable Typography)**
   * **Field Mechanism**: `TensorBuffer<1, u8>` variable font + HarfBuzz `FontShaper.wast` marches glyphs along curved baseline $\gamma_{\text{base}}(u)$ oriented by $\operatorname{atan2}(T_y, T_x)$, scaling glyph height from $\|\gamma_{\text{top}}(u) - \gamma_{\text{base}}(u)\|_2$ with lazy Copy-on-Write outline expansion.
   * **Live Gesture**: Bend baseline for wave/arc text, drag topline for perspective height gradients, or zoom & nudge any glyph to break its shell into fusable Bézier loops[^core-physics].
10. **`@seed/synth_pitch_envelope` (Pitch & Radius Envelope Audio Synthesizer)**
    * **Field Mechanism**: `TensorBuffer<1, f32>` + audio guide stroke traversed by playhead `cursorU`: vertical deflection modulates pitch $f = f_0 \cdot 2^{\Delta y / 48}$ while capsule radius $r_g(u_{\text{cur}})$ modulates output gain via `mo2d-field-audio`.
    * **Live Gesture**: Bend the waveform/pitch curve up or down for melody and pinch capsule radius $r_g(u)$ thick or thin for live volume dynamics[^core-physics].
