---
type: Reference
title: "RFC-003 (v3.1 / v8.1 SF): Unary FieldFn ABI, Read-Only Storage SSA WAST & Dual-Target Lowering"
description: Defines the v3.1 unified unary FieldFn ABI (mo2d-field-wast) for v8.1 SF: Read-Only Storage SSA static validation (supporting strongly typed u32-indexed read-only arrays read_const_vec4 and continuous uvw sampling sample_const_lut for zero-impedance WGSL/SIMD translation), automatic CPU Wasm SIMD fallback, Feature-Keyed CoW Soul Styling, (L => R) lowering, and Lineage Batch Kernel Lifting.
tags: [rfc-003, spec, stroke-field, v8.1, mo2d-field-wast, field-fn, read-only-storage-ssa, wast, wasm, wgsl, abi, dual-target, batch-lifting, cow-styling, effects]
status: deprecated
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-20T07:53:43Z" }
sources:
  - id: whitepaper-v8
    resource: ../whitepaper-v8.md
    title: "mo2d Technical Whitepaper v8.1 (Formally Verified & Falsification-Gated Edition)"
---

**English** *(archived primary — Chinese twin retired to reduce archive maintenance overhead)*

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# RFC-003: Unary `FieldFn` ABI, Memoryless Pure-SSA WAST & Dual-Target Lowering
**Version: v3.0 (Aligned with Whitepaper v6.0 SF — Memoryless Pure-SSA Validator & Unified Unary `FieldFn` ABI)**
**Module: `mo2d-field-wast` | Status: Draft Standard | Principle: Zero Implicit Side Effects, Pure-SSA GPU Lowering, Everything Projects to Strokes**

---

## 1. Memoryless Pure-SSA WAST Validation Rules (Phase-1 GPU Lowering Iron Law)

Any Phase-1 `FieldFn` module requesting automatic VRAM-resident AOT lowering to a GPU Compute Shader (`WGSL`) must pass the static **Read-Only Storage SSA Validator** at load time[^whitepaper-v8]:

1. **Mutable Linear Memory Forbidden**: Bytecode must contain zero `memory.size`, `memory.grow`, or `*.store` instructions; raw byte-pointer punning is forbidden.
2. **Dual Read-Only Storage Channels**: Permits pure value registers (`local.get / local.set / local.tee`), structured non-recursive control flow, `f32 / i32 / v128` arithmetic, **strongly typed `u32`-indexed read-only vector arrays** (`mo2d_field::read_const_vec4`, carrying `.ttf` glyph tables and `.glb` 3D winged-edge topology), and **continuous `uvw`-sampled fields** (`mo2d_field::sample_const_lut`, carrying bitmaps, PCM audio, and video volumes).
3. **Zero-Error Automatic CPU Fallback**: Any `FieldFn` that uses mutable linear memory / dynamic heap buffers (such as HarfBuzz complex glyph shaping state machines) or emits Phase-2/3 discrete topology mutations (`emit_fork / emit_split / emit_erase / emit_projected_stroke`) is automatically routed by the validator to the **CPU Wasm SIMD 128-bit** queue — zero errors, zero manual annotations.
4. **Membrane-Local Isolation**: Regardless of lowering target, a `FieldFn` may read only its host loop's **Membrane Portal Pins** and direct child geometric measures via `mo2d_stroke::*`; global out-of-membrane ID lookups and cross-frame hidden mutable globals remain strictly prohibited.

---

## 2. Unified Unary `FieldFn` Import ABI (`$mo2d_field_fn_v4`)

Unifies all external assets inside `FieldFnHandle` via dual Read-Only Storage SSA imports (`read_const_vec4` for structured arrays and `sample_const_lut` for continuous fields):

```wast
(module $mo2d_field_fn_v4
  ;; 1A. Random-index strongly typed read-only vector array (.ttf glyph tables, .glb winged-edge topology)
  (import "mo2d_field"  "read_const_vec4"       (func $read_vec4  (param $idx i32) (result v128)))

  ;; 1B. Sample continuous read-only field (RGBA bitmaps, PCM audio waveforms, 3D video/SDF volumes)
  (import "mo2d_field"  "sample_const_lut"      (func $sample_lut (param $u f32) (param $v f32) (param $w f32) (result v128)))

  ;; 2. Read direct host-loop membrane portal pins and local geometry (strictly membrane-local)
  (import "mo2d_stroke" "read_pin_vec4"         (func $read_pin   (param $pin_idx i32) (result v128)))

  ;; 3. Emit Phase-1 continuous perturbation (dx, dy, dz, drho) (directly AOT-lowered to GPU WGSL)
  (import "mo2d_field"  "emit_push_tnzr"        (func $emit_push  (param $stroke_id i32) (param $u f32) (param $tnzr v128) (param $sigma f32)))

  ;; 4. Emit Phase-2/3 discrete topology & projected strokes (automatically routed to CPU Wasm SIMD)
  (import "mo2d_field"  "emit_projected_stroke" (func $emit_proj  (param $feature_key i64) (param $seg_ptr i32) (param $seg_cnt i32)))

  ;; 5. Bubble spatial algebraic effect request upward to nearest intercepting Handler Loop (tail-resumptive)
  (import "mo2d_field"  "perform_spatial_effect"(func $perform    (param $effect_tag i32) (param $payload v128) (result v128)))
)
```

---

## 3. Universal Const-LUT-to-Stroke Projection & Feature-Keyed CoW Soul Styling

Modern variable fonts, PCM audio waveforms, bitmap contours, and complex 3D assets (`.glb` polygonal meshes / NURBS surfaces / 3D SDF voxel grids) are unified as read-only Const LUTs inside unary `FieldFn` modules obeying one **Projection Functional**:

$$\Pi_{\text{field}} : \text{FieldFn}\langle \text{ConstLUT} \rangle \times \mathbf{u}_{\text{pin}} \longrightarrow \big\{ (f_k,\; \gamma_{\text{base}, k}) \big\}_{k=1}^{N}$$

where $\mathbf{u}_{\text{pin}}$ supplies external control pin inputs (typography baseline arc-length, audio time window, or 3D compass pose $(u, v, \eta)$) and $f_k \in \mathbb{N}_{64}$ is a **Deterministic Topological Feature Key**:

| Encapsulated `ConstLUT` | Unary `FieldFn` Module | Deterministic Feature Key `f_k` | First-Class Canvas `Stroke` $\gamma_{\text{base}, k}$ |
| :--- | :--- | :--- | :--- |
| **Font Asset** (`.ttf/.otf` `1D u8`) | `FontShaper.wast` (HarfBuzz) | `(char_index, contour_id)` | Winding-numbered closed Bézier glyph outline loops |
| **Audio PCM** (`1D f32`) | `WaveEnvelope.wast` | `(channel_id, segment_window)` | Amplitude-encoded radius envelope $r(u)$ ribbon trajectory |
| **Image / Video Frame** (`2D/3D RGBA`) | `IsoContourTrace.wast` | `(color_layer, loop_hash)` | Vectorized iso-contour closed color-region loops |
| **3D Mesh / 3D SDF** (`.glb` / Voxel) | **`Project3DLineArt.wast`** | `(mesh_edge_id / surface_uv_id)` | **Hidden-line-culled 2D silhouettes, creases & parametric UV guides** |

### 3.1 Lazy Evaluation & Feature-Keyed Copy-on-Write Soul Styling ($\Delta_{\text{style}}$)
1. **Lazy Unforked Baseline**: Until sculpted directly, a projected stroke equals the pure chip baseline ($\Delta_{\text{style}}(f_k) = \mathbf{0}$).
2. **CoW Soul Injection ($\Delta_{\text{style}}(f_k)$)**: When a creator applies 4-component `push` nudges $(dt, dn, dz, dr)$ or hand-drawn jitter to projected stroke $f_k$, the edit is encoded in normalized parameter domain $u \in [0, 1]$ under its local Frenet frame $(\hat{\mathbf{t}}_k, \hat{\mathbf{n}}_k)$:
   $$\gamma_{\text{final}, k}(u) = \gamma_{\text{base}, k}(u) + \delta t_k(u)\cdot \hat{\mathbf{t}}_k(u) + \delta n_k(u)\cdot \hat{\mathbf{n}}_k(u), \qquad z_{\text{final}, k}(u) = z_{\text{base}, k}(u) + \delta z_k(u), \qquad r_{\text{final}, k}(u) = r_{\text{base}, k}(u) \oplus \delta r_k(u)$$
3. **Cross-View & Cross-Layout Inheritance**: When $\mathbf{u}_{\text{pin}}$ changes, $\Pi_{\text{field}}$ recomputes a distortion-free baseline $\gamma'_{\text{base}, k}$, and $\Delta_{\text{style}}(f_k)$ automatically rides along the updated local Frenet frame.

---

## 4. Geometric-to-FieldFn Pin Signature Binding & `(L => R)` Lowering

| `FieldFn` Pin Parameter Type | Extracted Value from Open Curve Wire | Extracted Value from Closed Loop or Cursor Track |
| :--- | :--- | :--- |
| `f32` (Scalar) | Total arc length $L(\gamma_t)$ (stretch the wire to tune!) | Normalized cursor arc-length ratio $u \in [0.0, 1.0]$ on track |
| `(f32, f32)` (2D Vector) | Directed end-to-end vector $\gamma_t(1) - \gamma_t(0)$ | Area centroid coordinates $\mathbf{c}_t = (c_x, c_y)$ of closed loop |
| `v128` (`read_pin_vec4`) | Start point + Verlet instantaneous momentum $(\mathbf{x}_t - \mathbf{x}_{t-\Delta t})$ | Loop centroid + centroid Verlet translation momentum |
| `ConstLUT` (`sample_const_lut`) | — | Encapsulated read-only LUT / GPU Texture bound in `FieldFnHandle` |

**Visual Rewrite Rule $(L \Longrightarrow R)$ Lowering (Desugaring)**: Drawing $(l_L \xrightarrow{s_{\Rightarrow}} l_R)$ extracts prototype lineage interface $K = L \cap R$ upon arrow closure, lowering $l_L$ to tile-BVH collision trigger pins and $l_R$ to a pure `FieldFn` emitting Phase 1/2/3 reversible `StrokeOp` deltas.

---

## 5. Heterogeneous Dual-Target Hardware Lowering & Batch Kernel Lifting

Creators and AI author hardware-agnostic pure `FieldFn` modules; at load time, `mo2d-field-wast` runs the **Read-Only Storage SSA Validator** and lowers each module to the optimal execution unit[^whitepaper-v8]:

### 5.1 Pure-SSA Signature-Driven CPU / GPU Dispatch

| Static Module Validation Result | Lowering Target | Representative Standard Seeds | Data Path & Sync Cost |
| :--- | :--- | :--- | :--- |
| **Memoryless Pure-SSA Phase-1**<br>*(zero `memory.*`/`*.load`/`*.store`, no recursion; imports only `sample_const_lut`, `read_pin_vec4`, `emit_push_tnzr`)* | **AOT-lowered to GPU Compute Shader (`WGSL / SPIR-V`)**<br>`@compute @workgroup_size(64)` | `@seed/binder_universal_field_guide`, `ReferenceWeightField`, `env_force_streamline` | **100% in-VRAM read/write** over `SegmentBuffer`, feeds directly into `mo2d-field-gpu` with **0 PCIe copy** |
| **Linear-Memory or Phase-2/3 Discrete Topology**<br>*(uses linear memory or imports `emit_fork` / `emit_split` / `emit_erase` / `emit_projected_stroke` / `perform_spatial_effect`)* | **JIT-compiled to native CPU (`Wasm SIMD 128-bit`)** | `(L => R)` collision spawn/erase rules, `FontShaper (HarfBuzz)`, `Project3DLineArt` | Woken on demand by input gestures or GPU narrow-band collision `AtomicAppendBuffer`; uploads `DirtyBufferSlice` only |

### 5.2 Lineage Batch Kernel Lifting (Zero Sandbox Call Tax)
Invoking `call_func()` $N$ separate times across $N$ clones of the same prototype is strictly prohibited. At load time, the compiler applies **Loop-Vectorization Lifting** to single-instance `eval_step(self_id)`, synthesizing a vectorized batch kernel `eval_bucket_batch(bucket_ptr, count)` that sweeps the entire contiguous `LineageBucket` slice in one pass. Simultaneously, interior active-badge child loops bind sibling scalar slots automatically via their parent loop's 64-bit `child_lineage_mask`, enabling zero-wire declarative ECS composition.
