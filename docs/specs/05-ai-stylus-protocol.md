---
type: Reference
title: "RFC-005 (v5.1 SF): Human–AI Isomorphic Virtual Stylus Protocol & Zero-Arithmetic Math Offloading"
description: Defines the AI Math-Offloading Principle, Textual Spatial Digest exported by mo2d-stroke (<150 tokens/loop), dimensionless intrinsic Frenet coordinates (u, n) with engine-evaluated anchors (cross, mirror, center_of, canvas), direct zero-translation StrokeOp/TransactionEnvelope streaming ops (push, draw, fork, snap, cut, ? / pick, wast), and the Reverse Stylus Serializer for few-shot human imitation.
tags: [rfc-005, spec, stroke-field, stroke-op, ai-stylus, math-offloading, frenet, spatial-digest, streaming, few-shot]
status: draft
generated: { by: zcode-agent/gemini-4-hydrogen, at: "2026-12-18T09:26:00Z" }
sources:
  - id: whitepaper-v5
    resource: ../whitepaper-v5.md
    title: mo2d Technical Whitepaper v5.1 (Stroke–Field Architecture)
  - id: rfc-001
    resource: ./01-stroke-arena-layout.md
    title: RFC-001 (v5.1 SF) Stroke Arena Layout & StrokeOp Reduction
  - id: rfc-003
    resource: ./03-field-wast-abi.md
    title: RFC-003 (v5.0 SF) Pure WAST Field ABI & Tensor-to-Stroke Projection
---

**English** | [简体中文](05-ai-stylus-protocol.zh-CN.md)

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# RFC-005: Human–AI Isomorphic Virtual Stylus Protocol & Zero-Arithmetic Math Offloading
**Version: v5.1 SF / v1.1 (`mo2d-stroke / ai-stylus`) | Status: Draft Standard | Principles: 100% `StrokeOp` Isomorphism, Zero Translation Layer, Line-by-Line Idempotent Streaming**

---

## 1. First Principles: LLM Geometric Blind Spots & Math Offloading

Autoregressive language models excel at topological reasoning, seed composition, and symbolic algebra, yet struggle with absolute Cartesian pixel arithmetic, trigonometric rotations, and Bézier tangent handles. Meanwhile, inventing dozens of AI-only semantic verbs (e.g., `bulge`, `smile`, `align_grid`) causes vocabulary bloat and breaks human–AI isomorphism[^whitepaper-v5].

**The Parametric Virtual Stylus & Math-Offloading Axiom**:
> **Abolish AI-only semantic verb APIs.** AI wields a *Parametric Virtual Stylus* strictly isomorphic to a human finger: humans draw in screen space while AI draws in the local Frenet frame `(u, n)` of reference guide strokes. AI emits qualitative fractions and topological intent; exact ray/curve intersections, 3D perspective foreshortening, $C^1$ spline fitting, and overlap avoidance are **100% offloaded to the Stroke–Field kernel**.

---

## 2. Input Side: Textual Spatial Digest (Blind-Eye Geometric Awareness)

To let text-only LLMs reason accurately over canvas geometry without costly raster screenshots (reserving vision strictly for initial freehand doodle cold-starts or final aesthetic review), `mo2d-stroke`[^rfc-001] exports a compact **Textual Spatial Digest** per focused loop (typically `< 150 tokens`):

```text
# Focus: loop $head (fork @seed/guide_3d_head, compass=(yaw:+0.35, pitch:-0.10))
# Field Guides (Intrinsic Basis - Math Pre-computed by Engine):
  guide $center : arc_len=180.0, bend=+0.22, foreshorten(left=1.18x, right=0.74x)
  guide $brow   : crosses $center at cross($center, $brow) [u=0.42]
# Children (projected onto nearest guide's (u, n) frame, n in units of guide radius r):
  loop   $eye_l : at $brow(u=quarter, n=-0.05), scale=0.22, z=front
  loop   $eye_r : at $brow(u=three_quarter, n=-0.05), scale=0.16 (auto_foreshortened)
  loop   $jaw   : encloses [$eye_l, $eye_r], min_clearance=0.18r [SAFE]
# Active Warnings: NONE (or e.g. [OVERLAP: $mouth breaches $jaw at u=0.82])
```

* **Pre-Offloaded Computation**: Perspective compression ratios (`1.18x` vs. `0.74x`), guide crossings, enclosure clearances (`min_clearance`), and boundary breach alerts (`[OVERLAP: ...]`) are pre-computed by the geometric kernel and presented symbolically so AI carries zero floating-point reading burden.

---

## 3. Zero-Arithmetic Intrinsic Coordinates & Symbolic Anchor Sugar

AI is forbidden from emitting raw absolute `(x, y)` screen pixels. Every target or trajectory uses dimensionless coordinates `$g(u, n)` anchored to any curve or guide `$g`:

* **`u` (Tangential Arc-Length Ratio in `[0, 1]`)**: Built-in fraction keywords require zero decimals:
  * `start` (`0.0`), `quarter` (`0.25`), `mid` (`0.5`), `three_quarter` (`0.75`), `end` (`1.0`).
* **`n` (Normal Offset Multiplier)**: Measured in multiples of the guide's local capsule radius $r_g(u)$ (or parent loop radius), scaling covariantly across zoom, rotation, and 3D perspective warps.
* **Engine-Evaluated Symbolic Anchors**:
  * `cross($g1, $g2)`: Exact analytical intersection of two curves computed by the kernel.
  * `mirror($target, across=$guide)`: Exact perspective-aware reflection computed along `$guide`'s live 3D curvature and foreshortening ratio.
  * `center_of($loop)`: Maximum inscribed circle center (pole) of a closed Jordan loop.

---

## 4. Output Side: Zero-Translation Direct Syntax (`Direct FromStr to TransactionEnvelope`)

AI emits a flat, line-by-line plain-text stream with **no intermediate AST or translation table**—whitespace-tokenized lines map 1:1 directly into `mo2d-stroke::TransactionEnvelope` (`StrokeOp`, `RFC-001`)[^rfc-001]:

| Stylus Op | Kernel `StrokeOp` & Phase | Signature & Offloaded Kernel Work |
| :--- | :--- | :--- |
| **`push`** | `StrokeOp::Push` *(Phase 1)* | `push $target[.prev] at($u) vec(dt, dn, [dr]) [rad=0.3]`<br>Covariant RBF push (`dn`), guide radius pinch (`dr`), or targeting `$target.prev` to inject contravariant slingshot momentum. |
| **`draw`** | `StrokeOp::Draw` *(Phase 2)* | `draw $id [into $loop] on $guide [(u0,n0,r0) -> (u1,n1,r1) ...] [closed]`<br>Minimum-curvature-energy spline fitter synthesizes smooth $C^1$ quadratic rational Bézier arcs; `closed` welds endpoints into a Jordan loop. |
| **`fork`** | `StrokeOp::Fork` *(Phase 2)* | `fork @seed_or_id as $new_id [into $loop] [at $anchor]`<br>Zero-copy lineage clone (supports `canvas(mid, mid)` and `mirror(...)`); multiple unpinned clones forked to the same anchor separate via Phase-1 XPBD capsule repulsion. |
| **`snap`** | `StrokeOp::Snap` *(Phase 2)* | `snap $a[.end] -> $b[.pin_or_loop]`<br>Magnetically latches endpoints onto the nearest compatible `MembranePin` or drops a child into a target parent loop. |
| **`cut`** | `StrokeOp::Cut` *(Phase 3)* | `cut $target [at($u)]`<br>Omitting `at($u)` enters the zero-element annihilation set $D^-$; specifying `at($u)` applies descending-parameter De Casteljau subdivision (`RFC-001`). |
| **`?` / `pick`** | `TransactionEnvelope.is_ghost` | `?push ... #ghost_id` \| `?draw ...` \| `?fork ...` \| `?snap ...` \| `?cut ...` and `pick #ghost_id`<br>`?` sets `is_ghost = true` (`IS_SUPERPOSITION`); human tap or `pick` collapses it atomically into deterministic truth. |

*(When authoring new physical or generative laws, AI uses the sole field-authoring op `wast $host_loop "(module ...)"` obeying `RFC-003` sandbox rules[^rfc-003], automatically dual-targeted to GPU WGSL or CPU SIMD.)*

---

## 5. Bidirectional Closed Loop: Reverse Stylus Serializer

Because all five `StrokeOp` primitives are strictly bijective with physical touch gestures, `mo2d-stroke` includes a **Reverse Stylus Serializer**:

* Every human canvas stroke, jaw push, pin snap, or slash cut is projected onto the nearest reference guide's `(u, n)` frame and appended as a `draw` / `push` / `snap` / `cut` line in the session history.
* **Zero-Finetuning Few-Shot Style Transfer**: After a human sculpts two sample strokes on the left cheek, the AI reads the exact `(u, n)` gesture lines in context and mirrors both brush taper and exaggeration style naturally across the rest of the character.

---

## 6. End-to-End Streaming Interaction Example (`Direct FromStr`)

Human intent: *"Instantiate a 3D head guide, sketch symmetric eyes, add a scar across the right brow, sharpen the chin slightly, wire collision audio, suggest two launch arcs, and adopt the high arc."*

```text
# Syntax: [?] <push | draw | fork | snap | cut | pick | wast> <args...>

fork @seed/guide_3d_head as $head at canvas(mid, mid)
fork @seed/anime_eye as $eye_l into $head at $head.brow(quarter, 0.0)
fork $eye_l as $eye_r into $head at mirror($eye_l, across=$head.center)
draw $scar into $head on $head.brow [(0.68, +0.25, 2.2) -> (three_quarter, -0.15, 0.4)]
push $head.jaw at(mid) vec(0.0, +0.22, 0.0) rad=0.35
snap $head.on_collide -> $head.synth_clang.trigger

# Project two slingshot ghost trajectories (? sets envelope.is_ghost = true)
?push $head.prev at(mid) vec(-3.5, +1.8, 0.0) rad=1.0 #ghost_low_arc
?push $head.prev at(mid) vec(-2.0, +4.2, 0.0) rad=1.0 #ghost_high_arc

# Human tap or AI pick collapses the chosen ghost into live truth:
pick #ghost_high_arc
```
