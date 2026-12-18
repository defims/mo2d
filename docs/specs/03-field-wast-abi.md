---
type: Reference
title: "RFC-003 (v5.0 SF): Pure WAST Field ABI, Tensor-to-Stroke Projection & Dual-Target Hardware Lowering"
description: Defines the zero-side-effect WastFn sandbox contract (mo2d-field-wast) with unified mo2d_stroke::* read-only queries and mo2d_field::emit_* emissions, Universal Tensor-to-Stroke Projection, Feature-Keyed Copy-on-Write Soul Styling, geometric pin bindings, (L => R) lowering, and Dual-Target Hardware Lowering (Phase-1 WGSL Compute AOT vs Phase-2/3 CPU Wasm SIMD JIT + Lineage Batch Kernel Lifting).
tags: [rfc-003, spec, stroke-field, mo2d-field-wast, wast, wasm, wgsl, abi, dual-target, batch-lifting, tensor-to-stroke, cow-styling, effects]
status: draft
generated: { by: zcode-agent/gemini-4-hydrogen, at: "2026-12-18T07:25:00Z" }
sources:
  - id: whitepaper-v5
    resource: ../whitepaper-v5.md
    title: mo2d Technical Whitepaper v5.0 (Stroke–Field Architecture)
---

**English** | [简体中文](03-field-wast-abi.zh-CN.md)

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# RFC-003: Pure WAST Field ABI, Tensor-to-Stroke Projection & Dual-Target Lowering
**Version: v5.0 SF (`mo2d_stroke::*` / `mo2d_field::emit_*` ABI & Dual-Target Lowering)**
**Module: `mo2d-field-wast` | Status: Draft Standard | Principle: Zero Implicit Side Effects, Everything Projects to Strokes, Zero-Tax Lowering**

---

## 1. Pure Functional Sandbox Contract

Every `WastFn` field chip attached to a closed Jordan Loop must pass static bytecode validation at load/compile time[^whitepaper-v5]:

1. **No Mutable Global Linear Memory**: Cross-frame persistent linear memory writes are forbidden (intra-frame scratch stack frames are zeroed upon every `eval` return), eliminating hidden internal state.
2. **Membrane-Local Access Only (`mo2d_stroke::*`)**: A `WastFn` may read only the **Input Portal Pins** connected to its host loop's outer membrane, bound read-only `TensorBuffer` handles, and local geometric measures of direct child strokes via `mo2d_stroke::*`; global ID lookup outside the membrane is forbidden.
3. **Differential Pulse & Projected Stream Output Only (`mo2d_field::emit_*`)**: Every change to the world exits exclusively via `mo2d_field::emit_*` imports into the Three-Phase Reduction pipeline.

---

## 2. Universal Tensor-to-Stroke Projection Axiom

In `mo2d`, modern variable fonts, audio waveforms, bitmap contours, and complex 3D assets (`.glb` polygonal meshes / NURBS surfaces / 3D SDF voxel grids) are mathematically isomorphic and obey a single **Tensor-to-Stroke Projection Functional**:

$$\Pi_{\text{wast}} : \text{TensorBuffer}\langle D, C \rangle \times \mathbf{u}_{\text{pin}} \longrightarrow \big\{ (f_k,\; \gamma_{\text{base}, k}) \big\}_{k=1}^{N}$$

where $\mathbf{u}_{\text{pin}}$ supplies external control pin inputs (typography baseline arc-length, audio time window, or 3D compass pose $(u, v, \eta)$) and $f_k \in \mathbb{N}_{64}$ is a **Deterministic Topological Feature Key**:

| Read-Only `TensorBuffer` | Projection Chip `WastFn` | Deterministic Feature Key `f_k` | First-Class Canvas `Stroke` $\gamma_{\text{base}, k}$ |
| :--- | :--- | :--- | :--- |
| **Font Asset** (`.ttf/.otf` `1D u8`) | `FontShaper.wast` (HarfBuzz) | `(char_index, contour_id)` | Winding-numbered closed Bézier glyph outline loops |
| **Audio PCM** (`1D f32`) | `WaveEnvelope.wast` | `(channel_id, segment_window)` | Amplitude-encoded radius envelope $r(u)$ ribbon trajectory |
| **Image / Video Frame** (`2D/3D RGBA`) | `IsoContourTrace.wast` | `(color_layer, loop_hash)` | Vectorized iso-contour closed color-region loops |
| **3D Mesh / 3D SDF** (`.glb` / Voxel) | **`Project3DLineArt.wast`** | `(mesh_edge_id / surface_uv_id)` | **Hidden-line-culled 2D silhouettes, creases & parametric UV guides** |

### 2.1 Lazy Evaluation & Feature-Keyed Copy-on-Write Soul Styling ($\Delta_{\text{style}}$)
Strokes projected by $\Pi_{\text{wast}}$ are living, sculptable first-class entities combining dynamic baseline recomputation with persistent hand-drawn style differentials:

1. **Lazy Unforked Baseline**: Until a human sculpts a projected stroke directly, its geometry equals the pure chip baseline ($\Delta_{\text{style}}(f_k) = \mathbf{0}$).
2. **CoW Soul Injection ($\Delta_{\text{style}}(f_k)$)**: When a creator applies `push` nudges, pressure-radius $r(u)$ tapering, or hand-drawn jitter to projected stroke $f_k$, the edit is encoded in the stroke's normalized parameter domain $u \in [0, 1]$ under its local Frenet tangent-normal frame $(\hat{\mathbf{t}}_k, \hat{\mathbf{n}}_k)$:
   $$\gamma_{\text{final}, k}(u) = \gamma_{\text{base}, k}(u) + \delta t_k(u)\cdot \hat{\mathbf{t}}_k(u) + \delta n_k(u)\cdot \hat{\mathbf{n}}_k(u), \qquad r_{\text{final}, k}(u) = r_{\text{base}, k}(u) \oplus \delta r_k(u)$$
3. **Cross-View & Cross-Layout Inheritance**: When $\mathbf{u}_{\text{pin}}$ changes, $\Pi_{\text{wast}}$ recomputes a distortion-free baseline $\gamma'_{\text{base}, k}$, and the hand-drawn inflection/brush-weight differential $\Delta_{\text{style}}(f_k)$ **automatically rides along the new local Frenet frame**.

---

## 3. Geometric-to-WAST Pin Signature Binding Table

| WAST Pin Parameter Type | Extracted Value from Open Curve Wire | Extracted Value from Closed Loop or Cursor Track |
| :--- | :--- | :--- |
| `f32` (Scalar) | Total arc length $L(\gamma_t)$ (stretch the wire to tune!) | Normalized cursor arc-length ratio $u \in [0.0, 1.0]$ on track |
| `(f32, f32)` (2D Vector) | Directed end-to-end vector $\gamma_t(1) - \gamma_t(0)$ | Area centroid coordinates $\mathbf{c}_t = (c_x, c_y)$ of closed loop |
| `(f32, f32, f32, f32)` (Momentum) | Start point + Verlet instantaneous momentum $(\mathbf{x}_t - \mathbf{x}_{t-\Delta t})$ | Loop centroid + centroid Verlet translation momentum |
| `TensorHandle (i32)` | — | Read-only `TensorBuffer<D, C>` handle bound to host or input loop |

---

## 4. Visual Rewrite Rule $(L \Longrightarrow R)$ Lowering & SF Host ABI

1. **Visual Rewrite Lowering (Desugaring)**: Drawing $(l_L \xrightarrow{s_{\Rightarrow}} l_R)$ extracts prototype lineage interface $K = L \cap R$ upon arrow closure, lowering $l_L$ to tile-BVH collision trigger pins and $l_R$ to a pure `WastFn` emitting Phase 1/2/3 deltas.
2. **Standard SF Host ABI (`mo2d_stroke` + `mo2d_field` + `mo2d_tensor`)**:

```wast
(module $mo2d_sf_abi
  ;; Read-only local stroke membrane & tensor queries (zero cross-membrane global reads)
  (import "mo2d_stroke" "read_tensor_bytes"     (func $read_bytes       (param $h i32) (param $off i32) (param $dst i32) (param $len i32)))
  (import "mo2d_stroke" "sample_tensor_nd"      (func $sample_nd        (param $h i32) (param $u f32) (param $v f32) (param $w f32) (result v128)))
  (import "mo2d_stroke" "eval_ref_loop_sdf"     (func $ref_sdf          (param $loop_id i32) (param $x f32) (param $y f32) (result f32)))

  ;; Emit a deterministic-feature-keyed projected Stroke (compositing stored Frenet CoW Delta_style)
  (import "mo2d_field"  "emit_projected_stroke" (func $emit_proj_stroke (param $feature_key i64) (param $seg_ptr i32) (param $seg_count i32) (param $k f32)))

  ;; Bubble spatial algebraic effect request upward to nearest intercepting Handler Loop
  (import "mo2d_field"  "perform_spatial_effect"(func $perform          (param $effect_tag i32) (param $payload v128) (result v128)))
)
```

---

## 5. Heterogeneous Dual-Target Hardware Lowering & Batch Kernel Lifting

Creators and AI author hardware-agnostic pure `WastFn` modules; at load time, `mo2d-field-wast` inspects each module's static import signature table and lowers it to the optimal execution unit[^whitepaper-v5]:

### 5.1 Stratified Signature-Driven CPU / GPU Dispatch

| Static Chip Signature | Lowering Target | Representative Standard Seeds | Data Path & Sync Cost |
| :--- | :--- | :--- | :--- |
| **Pure Phase-1 Continuous Operators**<br>*(imports only `mo2d_field::emit_covariant_offset` / `emit_weighted_delta` / `emit_verlet_impulse`; zero topology create/cut or external IO)* | **AOT-lowered to GPU Compute Shader (`WGSL / SPIR-V`)**<br>`@compute @workgroup_size(64)` | `@seed/binder_universal_field_guide`, `ReferenceWeightField`, `env_force_streamline` | **100% in-VRAM read/write** over `SegmentBuffer`, feeds directly into `mo2d-field-gpu` with **0 PCIe copy** |
| **Phase-2/3 Discrete Topology or Heavy Stateful Chips**<br>*(imports `mo2d_field::emit_fork` / `emit_cut` / `emit_projected_stroke` / `perform_spatial_effect`)* | **JIT-compiled to native CPU (`Wasm SIMD 128-bit`)** | `(L => R)` collision spawn/destroy rules, `FontShaper (HarfBuzz)`, `Project3DLineArt` | Woken on demand by input gestures or GPU narrow-band collision `AtomicAppendBuffer`; uploads `DirtyBufferSlice` only |

*(Because RFC-003 forbids recursion, dynamic heap allocation, and raw pointer aliasing, `WastFn` structured S-expression ASTs map linearly 1-to-1 onto WGSL compute shader ASTs.)*

### 5.2 Lineage Batch Kernel Lifting (Zero Sandbox Call Tax)
Invoking `call_func()` $N$ separate times across $N$ clones of the same prototype is strictly prohibited. At load time, the compiler applies **Loop-Vectorization Lifting** to single-instance `eval_step(self_id)`, synthesizing a vectorized batch kernel `eval_bucket_batch(bucket_ptr, count)` that sweeps the entire contiguous `LineageBucket` slice in one pass. Simultaneously, interior active-badge child loops bind sibling scalar slots automatically via their parent loop's 64-bit `child_lineage_mask`, enabling zero-wire declarative ECS composition.
