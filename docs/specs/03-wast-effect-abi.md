---
type: Reference
title: "RFC-003: Pure WAST Sandbox ABI, Visual Rule Lowering & Spatial Algebraic Effect Protocol"
description: Defines the zero-side-effect WastFn bytecode sandbox contract, geometric-to-WAST pin signature bindings, 3-step (L => R) visual rewrite compilation pipeline, and spatial algebraic effect bubbling across nested Jordan loop membranes.
tags: [rfc-003, spec, wast, wasm, abi, effects, rewrite-rules]
status: draft
generated: { by: zcode-agent/gemini-4-hydrogen, at: "2026-12-17T08:01:16Z" }
sources:
  - id: whitepaper-v4
    resource: ../whitepaper-v4.md
    title: mo2d Technical Whitepaper v4.2
---

**English** | [简体中文](03-wast-effect-abi.zh-CN.md)

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# RFC-003: Pure WAST Sandbox ABI, Visual Rule Lowering & Spatial Algebraic Effect Protocol
**Module: `mo2d-compute / wasm-abi` | Status: Draft Standard | Principle: Zero Implicit Side Effects, Spatial Containment = Effect Capture**

---

## 1. Pure Functional Sandbox Contract

Every `WastFn` module attached to a closed Jordan Loop must pass static bytecode validation at load/compile time[^whitepaper-v4]:

1. **No Mutable Global Linear Memory**: Cross-frame persistent linear memory writes are forbidden (intra-frame scratch stack frames are zeroed upon every `eval` return), eliminating hidden internal state.
2. **No Out-of-Scope Topological Access**: A `WastFn` may read only the **Input Portal Pins** connected to its host loop's outer membrane and the current geometric measures of its direct child strokes; global ID lookup outside the membrane is forbidden.
3. **Differential Pulse Output Only**: Every mutation to the world exits exclusively via standard `mo2d_effect::emit_*` imports toward output membrane portal pins.

---

## 2. Geometric-to-WAST Pin Signature Binding Table

When a canvas wire welds into a `WastFn` loop-wall pin, the kernel extracts the lossless geometric invariant matching the target pin's type:

| WAST Pin Parameter Type | Extracted Value from Open Curve Wire | Extracted Value from Closed Loop or Cursor Track |
| :--- | :--- | :--- |
| `f32` (Scalar) | Total arc length $L(\gamma_t)$ (stretch the wire to tune!) | Normalized cursor arc-length ratio $u \in [0.0, 1.0]$ on track |
| `(f32, f32)` (2D Vector) | Directed end-to-end vector $\gamma_t(1) - \gamma_t(0)$ | Area centroid coordinates $\mathbf{c}_t = (c_x, c_y)$ of closed loop |
| `(f32, f32, f32, f32)` (Momentum) | Start point $(x_t, y_t)$ + Verlet momentum $(x_t - x_{t-\Delta t}, y_t - y_{t-\Delta t})$ | Loop centroid + centroid Verlet translation momentum |
| `StrokeSliceHandle (i32)` | Read-only control-point slice handle (curvature / font shaping) | Read-only iterator handle over direct child strokes inside the loop |

---

## 3. Visual Rewrite Rule $(L \Longrightarrow R)$ Lowering Pipeline

A hand-drawn rewrite rule "left match loop $l_L \xrightarrow{s_{\Rightarrow}} $ right result loop $l_R$" needs no separate rule interpreter; the moment the arrow stroke closes, it compiles immediately into a `WastFn` in three steps:

1. **Lineage Interface Extraction ($K = L \cap R$)**:
   Scan subgraphs inside $l_L$ and $l_R$: strokes in $l_R$ forked from elements in $l_L$ (carrying prototype morphism $\pi(s_R) = s_L$) become **preserved interface anchors $k \in K$**; strokes only in $l_L \setminus K$ become **matched removals**; new strokes only in $l_R \setminus K$ become **instantiation templates**.
2. **Lower Left Loop to Spatial Collision Predicate Pins**:
   Register topological predicates inside $l_L$ (e.g., SDF contact $d \le 0$ between an `@seed/arrow` stroke and an `@seed/slime` loop) with the store's tile BVH contact listener, generating trigger stream `(match_tuple_a: i32, match_tuple_b: i32, contact_pt: v2f)`.
3. **Lower Right Loop to Three-Phase Differential Emit Sequence**:
   Synthesize a minimal `WastFn` body:
   * For each anchor $k \in K$ with relative displacement or afterimage stretch in $l_R$: emit `emit_covariant_offset` or `emit_verlet_impulse` (Phase 1);
   * For each new template $s^+ \in R \setminus K$: emit `emit_fork_template` transformed into the contact frame (Phase 2);
   * For each removed item $s^- \in L \setminus K$: emit `emit_destroy_entity` or `emit_cut_at_contact` (Phase 3).

---

## 4. Spatial Algebraic Effect Routing Protocol

```wast
;; Standard algebraic effect request: queries enclosing loops for environment or external IO services
(import "mo2d_effect" "perform_spatial_effect"
  (func $perform
    (param $effect_tag i32)    ;; e.g. TAG_GRAVITY=1, TAG_RANDOM=2, TAG_AUDIO_OUT=3, TAG_HTTP_GET=4
    (param $payload_vec v128)  ;; Effect request payload packet
    (result v128)              ;; Synchronous response from nearest intercepting Handler Loop (e.g. local buoyancy)
  )
)
```

* **Spatial Bubbling Resolution Law**: When entity $s$ invokes `perform(TAG, payload)`, the kernel walks upward along its direct containment ancestor chain $l_1 \sqsubset_1 l_2 \sqsubset_1 \dots \sqsubset_1 \mathcal{U}_{\text{root}}$ in $\mathcal{T}_{\text{loop}}$:
  1. If an enclosing loop $l_k$ carries an interceptor pin matching `TAG`, immediately transfer handling to $l_k$ and return its overridden response (e.g., an underwater loop intercepts `TAG_GRAVITY` and returns upward buoyancy + viscous drag).
  2. If an enclosing loop is a **Sandbox Loop**, all external network/file effects (`TAG_HTTP_*`) are suspended and surfaced on the sandbox outer wall as a blinking ghost approval wire; only when a human manually welds that ghost wire to the top-level environment interface does the effect execute.
