---
type: Reference
title: "Genesis Seed Canvas Blueprint (Part 1): Core Physics, Media & Effect Seed Set"
description: Defines the 9 minimal-complete physics, liquid SDF, sandbox, kinematic, curve-bone skinning, audio synth, and variable-typography seed loops pre-populated in the Genesis Garden quadrant [-1000, -1000]..[0, 0] for zero-code Fork-and-Wire authoring.
tags: [genesis-seed-world, seeds, physics, smin, wast, audio, typography, skinning]
status: deprecated
generated: { by: zcode-agent/gemini-4-hydrogen, at: "2026-12-18T07:25:00Z" }
sources:
  - id: whitepaper-v5
    resource: ../whitepaper-v5.md
    title: mo2d Technical Whitepaper v5.0 (Stroke–Field Architecture)
  - id: rfc-003
    resource: ../specs/03-field-wast-abi.md
    title: RFC-003 (v5.0 SF) Pure WAST Field ABI & Tensor-to-Stroke Projection
---

**English** *(archived primary — Chinese twin retired to reduce archive maintenance overhead)*

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# Genesis Seed Canvas Blueprint (Part 1): Core Physics, Media & Effect Seed Set
**Quadrant: Genesis Garden `[-1000, -1000] ~ [0, 0]` | Design Rule: Self-Explaining at Sight, Live on Fork, Tune by Pulling Short Wires**

---

## 1. Spatial Effect Handler Loops

Drag any hand-drawn doodle or character inside these large loops to endow them with the corresponding physical laws[^whitepaper-v5][^rfc-003]:

1. **`@seed/env_gravity_well` (Gravity Field Environment Loop)**
   * **Visual Form**: Large pale-blue rounded rectangle loop with a weighted plumb-bob wire $s_g$ hanging from its bottom wall center.
   * **Interaction Intuition**: Any non-pinned stroke dropped inside falls under gravity; **stretching $s_g$ increases gravity, tilting $s_g$ by $45^\circ$ creates diagonal wind gravity, and shrinking $s_g$ to a point creates zero-gravity space**.
2. **`@seed/env_liquid_fusion` (Liquid Fusion Field Loop)**
   * **Visual Form**: Cyan-violet soft-glow loop with a droplet-tipped tension wire $s_{kb}$ protruding from its left wall (controlling `smin` blend radius $k_b$).
   * **Interaction Intuition**: Drop several colored shapes or expanded glyph contours inside and pull out $s_{kb}$ — all shapes immediately form razor-sharp Dynamic-Island-style liquid vector bridges and smooth color gradients.
3. **`@seed/env_sandbox_shield` (AI Safety Sandbox Isolation Loop)**
   * **Visual Form**: Double-ring dashed/solid amber warning loop that intercepts all internal `Destroy` (cross-loop destruction) and `ExternalIO` (network) effects, converting them into pending ghost approval wires on the outer wall.

---

## 2. Kinematic & Stateless Compute Chips (Pure `WastFn` Chips)

4. **`@seed/chip_hooke_spring` (Hooke Elastic Damper)**
   * **Visual Form**: Wavy spring capsule loop with magnetic clasp endpoints and two short calibration ticks on its belly: stiffness wire $s_k$ and damping wire $s_d$.
   * **Usage**: Weld its two ends to any pair of strokes (e.g., chassis & wheel, or torso & limb) to form a live Verlet-oscillating suspension joint.
5. **`@seed/chip_oscillator_clock` (Periodic Stylus Pulse Loop)**
   * **Visual Form**: Standard circular track with a glowing stylus cursor orbiting at constant speed; outer wall pins export normalized phase $u(\tau) \in [0, 1)$ and sine wave $\sin(2\pi u)$.
   * **Usage**: Enlarge the circle diameter to slow the period; weld its output wire to wing angles or liquid blend radii so characters flap or breathe rhythmically.
6. **`@seed/rule_collision_template` (Generic Collision Rewrite Seed `L => R`)**
   * **Visual Form**: Left loop depicts two colliding balls, connected by a thick rewrite arrow wire to a right loop (depicting rebounding balls plus a spark impulse pin).
   * **Usage**: `Fork` a copy, replace ball A inside the left loop with a hand-drawn flying sword, replace ball B with a monster, and weld the right loop's spark pin to an explosion audio seed — bespoke combat logic with zero code.
9. **`@seed/chip_curve_skinning` (Brushless Curve-Bone Skinning Chip — Hand-Drawn Character "Auto-Line Machine")**
   * **Mathematical Isomorphism**: Upgrades any static hand-drawn character loop into a **parametric dynamic container** strictly isomorphic to 3D projection and typography shaping loops—treating the frame-0 hand-drawn stroke set $G_0$ as the immutable rest baseline and high-stiffness bone curves $S_{\text{bone}}$ ($k=1.0$) as live control drivers to re-project skin and cloth strokes via differential curve frames.
   * **Visual Form**: Translucent amber spine-capsule loop with a "Frame-0 Skin Lock Pin" on the left wall, a "Bone-Chain Binding Pin" on the right wall, and an exposed "Joint Smoothness Blend Wire $s_{\text{smooth}}$" protruding from its belly.
   * **Four Zero-Threshold Mechanisms**:
     1. **Pinch Bone Thickness = Brush Skin Weights (SDF Capsule Skinning)**: No triangle meshing or weight-painting brushes! Each bone stroke $s_b = (\gamma_b, r_b, k_b=1.0)$ defines its gravitational field directly via its pressure-width envelope $r_b(u)$. For any frame-0 skin sample $\mathbf{x}_0$, bone $j$'s normalized weight derives from smooth capsule SDF falloff:
        $$w_j(\mathbf{x}_0) = \frac{\max\big(0,\; 1 - d_{s_{b,j}}(\mathbf{x}_0) / R_{\text{falloff}}\big)^2}{\sum_m \max\big(0,\; 1 - d_{s_{b,m}}(\mathbf{x}_0) / R_{\text{falloff}}\big)^2 + \epsilon}$$
        *Want the shoulder bone to drive more chest lines? Pinch that shoulder segment wider with two fingers.*
     2. **Frenet Curve Frame (Zero Candy-Wrapper Collapse)**: Bones themselves are smooth quadratic rational Bézier curves rather than rigid stick hinges. Each skin point records its closest arc parameter $u_{0,j}$ and local tangent/normal offsets $(\delta t_{0,j}, \delta n_{0,j})$ at frame 0, then re-synthesizes along the deformed bone's live Frenet frame $(\hat{\mathbf{t}}'_j(u_{0,j}), \hat{\mathbf{n}}'_j(u_{0,j}))$:
        $$\mathbf{x}' = \sum_{j} w_j(\mathbf{x}_0) \Big( \gamma'_{b,j}(u_{0,j}) + \delta t_{0,j}\hat{\mathbf{t}}'_j(u_{0,j}) + \delta n_{0,j}\hat{\mathbf{n}}'_j(u_{0,j}) \Big)$$
        Elbows and knees retain rounded volume even under extreme bending.
     3. **Zero-Config XPBD IK + Verlet Secondary Follow-Through**: Bone curves run Phase-1 XPBD arc-length constraints ($k=1.0$), so dragging a wrist tip bends forearm and upper arm naturally (zero-config IK), while low-stiffness hair or skirt ribbons ($k \in [0.1, 0.3]$) attach only at their roots and trail automatically via double-buffered Verlet inertia.
     4. **CoW Pose Residuals (`RFC-003 / RFC-004` Unified Soul Styling)**: Direct `Morph` or `Inject` edits made at an extreme bent pose are captured as curvature-indexed Copy-on-Write residuals $\Delta_{\text{style}}(f_k)$ on top of the skinned output.

   **Companion `CurveSkinning.wast` Standard ABI (RFC-003 v5.0 SF)**:

   ```wast
   ;; mo2d Standard Seed: Curve-to-Curve SDF Frenet Skinning Machine
   (module $mo2d_curve_skinning
     (import "mo2d_stroke" "read_rest_pose_stroke" (func $read_rest (param $stroke_idx i32) (param $dst_ptr i32) (result i32)))
     (import "mo2d_stroke" "read_bone_curve_curr"  (func $read_bone (param $bone_idx i32) (param $dst_ptr i32) (result i32)))
     (import "mo2d_field"  "emit_projected_stroke" (func $emit_proj (param $feature_key i64) (param $seg_ptr i32) (param $seg_cnt i32) (param $k f32)))

     (func (export "eval_curve_skinning")
       (param $skin_group_id i32)
       (param $bone_count i32)
       (param $joint_smoothness f32) ;; arc length of exposed belly wire s_smooth
       ;; 1. Compute frame-0 capsule-SDF weights w_j & rest Frenet coords (u_0, dt_0, dn_0)
       ;; 2. Evaluate live XPBD-deformed bone Frenet frames (t', n') -> deformed skin knots
       ;; 3. Emit deterministic feature_key strokes via $emit_proj (auto-applying CoW Delta_style)
     )
   )
   ```

---

## 3. Native Sound & Modern Typography Seeds

7. **`@seed/synth_curve_voice` (Draw-to-Sound Synthesizer Loop)**
   * **Visual Form**: Horizontal flat-capsule audio channel loop enclosing a sculptable waveform stroke and a waiting start-point stylus dot.
   * **Usage**: Zero external MP3s! Push the inner curve into a smooth sine wave for soft marimba tones, scribble dense high-frequency sawteeth for retro arcade chiptune, or thicken the front stroke radius for punchy attack; send a collision pulse to its left trigger pin to fire immediately.
8. **`@seed/text_shaper_paragraph` (Multilingual Variable-Font Baseline Loop)**
   * **Visual Form**: Gentle horizontal baseline curve supporting floating `"Aa 永"` text (backed by embedded variable-font byte tensor + HarfBuzz `WastFn` shaper), with exposed weight `wght` and slant `slnt` wires on the wall.
   * **Usage**: Fork and enter arbitrary multilingual text or Emoji; bend the baseline curve to flow text along any path; pinch-zoom into a glyph and nudge it to trigger Copy-on-Write outline expansion into physically cuttable, liquid-fusable Bézier loops.
