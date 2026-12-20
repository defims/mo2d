---
type: Reference
title: "RFC-005 (v8.1 SF): Human–AI Isomorphic Virtual Stylus Protocol & Zero-Arithmetic Math Offloading"
description: Defines the v8.1 SF AI Math-Offloading Principle, Textual Spatial Digest exported by mo2d-stroke (<150 tokens/loop), dimensionless intrinsic coordinates (u, n) with engine-evaluated anchors, direct zero-translation TransactionEnvelope streaming ops aligned with the four reversible primitive pairs (push/-push, split/join + openLoop/closeLoop, draw|fork/erase, snap/unsnap, field) and MVCC branch_id (? / pick), plus the Reverse Stylus Serializer.
tags: [rfc-005, spec, stroke-field, v8.1, stroke-op, ai-stylus, math-offloading, frenet, spatial-digest, mvcc, streaming, few-shot]
status: draft
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-20T07:53:43Z" }
sources:
  - id: whitepaper-v8
    resource: ../whitepaper-v8.md
    title: "mo2d Technical Whitepaper v8.1 (Formally Verified & Falsification-Gated Edition)"
  - id: rfc-001
    resource: ./01-stroke-arena-layout.md
    title: RFC-001 (v3.0 / v8.1 SF) Stroke Arena Layout, MVCC Overlays & Reversible StrokeOp
  - id: rfc-003
    resource: ./03-field-wast-abi.md
    title: RFC-003 (v3.1 / v8.1 SF) Unary FieldFn ABI & Read-Only Storage SSA Projection
---

**English** | [简体中文](05-ai-stylus-protocol.zh-CN.md)

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# RFC-005: Human–AI Isomorphic Virtual Stylus Protocol & Zero-Arithmetic Math Offloading
**Version: v5.1 SF / v1.1 (`mo2d-stroke / ai-stylus`) | Status: Draft Standard | Principles: 100% `StrokeOp` Isomorphism, Zero Translation Layer, Line-by-Line Idempotent Streaming**

---

## 1. First Principles: LLM Geometric Blind Spots & Math Offloading

Autoregressive language models excel at topological reasoning, seed composition, and symbolic algebra, yet struggle with absolute Cartesian pixel arithmetic, trigonometric rotations, and Bézier tangent handles. Meanwhile, inventing dozens of AI-only semantic verbs (e.g., `bulge`, `smile`, `align_grid`) causes vocabulary bloat and breaks human–AI isomorphism[^whitepaper-v8].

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
| **`push` / `-push`** | `StrokeOp::Push` *(Phase 1)* | `push $target[.prev] at($u) vec(dt, dn, [dz], [drho]) [rad=0.3]`<br>Snapshot-anchored 4D metric push (strictly reversible via `-push`), continuous depth lift `dz`, log-radius pinch `drho`, or targeting `$target.prev` to inject contravariant slingshot momentum. |
| **`split` / `join`** | `StrokeOp::Split` / `Join` *(Phase 2)* | `split $target at($u) as $right_id` / `join $first $second` (and `1->1` closed-loop seam `open` / `close`)<br>Lossless segment-slice reparameterization with functorial `MembranePin` migration (replacing legacy `StrokeOp::Cut`). |
| **`draw` / `fork` / `erase`** | `StrokeOp::Draw` / `Fork` / `Erase` *(Phase 3A)* | `draw $id [into $loop] on $guide [...] [closed]`, `fork @proto as $new_id [...]`, `erase $target`<br>Creates/clones strokes or archives into an MVCC tombstone slot (`0 ⊗ δ = 0` zero absorption). |
| **`snap` / `unsnap`** | `StrokeOp::Snap` / `Unsnap` *(Phase 3B)* | `snap $a[.end] -> $b[.pin_or_loop]` / `unsnap $a[.end]`<br>Magnetically latches/detaches endpoints onto `MembranePin` / Root Boundary Pins with deterministic `(envelopeId, agentId)` conflict arbitration. |
| **`?` / `pick`** | `TransactionEnvelope.branch_id` *(MVCC Overlay)* | `?push ... #branch_k` \| `?draw ...` \| `?fork ...` and `pick #branch_k`<br>`?` routes ops into an isolated read-only MVCC `Overlay_k` branch (abolishing legacy `IS_SUPERPOSITION` flag); human tap or `pick` runs 3-way checked `commit_branch(k)`. |

*(When mounting or replacing unary Read-Only Storage SSA pure function fields, AI uses `field $host_loop "(module ...)"` obeying `RFC-003` sandbox rules[^rfc-003], automatically dual-targeted to GPU WGSL or CPU SIMD.)*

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
