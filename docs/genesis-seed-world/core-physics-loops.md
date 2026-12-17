---
type: Reference
title: "Genesis Seed Canvas Blueprint (Part 1): Core Physics, Media & Effect Seed Set"
description: Defines the 8 minimal-complete physics, liquid SDF, sandbox, kinematic, audio synth, and variable-typography seed loops pre-populated in the Genesis Garden quadrant [-1000, -1000]..[0, 0] for zero-code Fork-and-Wire authoring.
tags: [genesis-seed-world, seeds, physics, smin, wast, audio, typography]
status: draft
generated: { by: zcode-agent/gemini-4-hydrogen, at: "2026-12-17T08:01:16Z" }
sources:
  - id: whitepaper-v4
    resource: ../whitepaper-v4.md
    title: mo2d Technical Whitepaper v4.2
  - id: rfc-003
    resource: ../specs/03-wast-effect-abi.md
    title: RFC-003 Pure WAST Sandbox ABI & Spatial Algebraic Effect Protocol
---

**English** | [简体中文](core-physics-loops.zh-CN.md)

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# Genesis Seed Canvas Blueprint (Part 1): Core Physics, Media & Effect Seed Set
**Quadrant: Genesis Garden `[-1000, -1000] ~ [0, 0]` | Design Rule: Self-Explaining at Sight, Live on Fork, Tune by Pulling Short Wires**

---

## 1. Spatial Effect Handler Loops

Drag any hand-drawn doodle or character inside these large loops to endow them with the corresponding physical laws[^whitepaper-v4][^rfc-003]:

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

---

## 3. Native Sound & Modern Typography Seeds

7. **`@seed/synth_curve_voice` (Draw-to-Sound Synthesizer Loop)**
   * **Visual Form**: Horizontal flat-capsule audio channel loop enclosing a sculptable waveform stroke and a waiting start-point stylus dot.
   * **Usage**: Zero external MP3s! Push the inner curve into a smooth sine wave for soft marimba tones, scribble dense high-frequency sawteeth for retro arcade chiptune, or thicken the front stroke radius for punchy attack; send a collision pulse to its left trigger pin to fire immediately.
8. **`@seed/text_shaper_paragraph` (Multilingual Variable-Font Baseline Loop)**
   * **Visual Form**: Gentle horizontal baseline curve supporting floating `"Aa 永"` text (backed by embedded variable-font byte tensor + HarfBuzz `WastFn` shaper), with exposed weight `wght` and slant `slnt` wires on the wall.
   * **Usage**: Fork and enter arbitrary multilingual text or Emoji; bend the baseline curve to flow text along any path; pinch-zoom into a glyph and nudge it to trigger Copy-on-Write outline expansion into physically cuttable, liquid-fusable Bézier loops.
