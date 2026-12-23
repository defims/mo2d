---
type: Design Document
title: "mo2d Technical Whitepaper v5.1: Stroke–Field Architecture (SF) Edition"
description: Authoritative v5.1 constitutional specification unifying the entire mo2d universe under the Stroke–Field binary duality (Stroke + FieldPayload { None, TensorBuffer, WastFn }), Universal Field–Guide Frame Axiom, single-primitive StrokeOp reduction (push, draw, fork, snap, cut, ? / pick, wast), Membrane Locality, Three-Phase Stratified Commit, and the GPU-Resident Four-Core SF Topology.
tags: [whitepaper, v5.1, stroke-field, sf-architecture, stroke-op, lineage-bucket, gpu-resident, nyquist-sdf, dual-target, hypergraph, sdf, smooth-min, membrane-locality, rbf, typography, 3d-4d-atlas, wast, verlet, xpbd]
status: deprecated
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-18T16:06:58Z" }
sources:
  - id: vision-doc
    resource: /vision.md
    title: "This bundle: Vision"
  - id: whitepaper-v4-doc
    resource: /whitepaper-v4.md
    title: "This bundle: Whitepaper v4.4 (superseded)"
---

**English** *(archived primary — Chinese twin retired to reduce archive maintenance overhead)*

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# mo2d Technical Whitepaper v5.1: Stroke–Field Architecture (SF)

**Version:** v5.1 (Stroke–Field Binary Duality & Single-Primitive `StrokeOp` Constitution) | **Scope:** Formal Mathematical & System Architecture Specification

---

## Abstract

Traditional creative and simulation engines suffer from a structural fracture across data tables, scene trees, rendering passes, timelines, bone weight painting, and black-box scripting. **mo2d v5.1** completes a decade-class convergence around a single binary duality—the **Stroke–Field Architecture (SF)**[^vision-doc][^whitepaper-v4-doc]:

1. **Stroke (Visible Atomic Substance)**: There are no hidden ECS tables, layer trees, timelines, velocity buffers, or editor-privilege flags (`IS_GUIDE` / `IS_EDITOR_ONLY`). Every entity is a double-buffered stiffened quadratic rational Bézier stroke $s = (\gamma_t, \gamma_{t-\Delta t}, r, k)$ with only 3 topological/superposition flags (`IS_CLOSED_LOOP | CLIP_CHILDREN | IS_SUPERPOSITION`).
2. **Field (Invisible Governing Law)**: Every stroke induces a continuous spatial signed-distance and Frenet control field $\mathcal{F}_s$ through its capsule radius $r(u)$ and tangent-normal frame $(\mathbf{T}(u), \mathbf{N}(u))$. Closed Jordan loops may additionally host a read-only external **`FieldPayload`** collapsed strictly to **`TensorBuffer<D, C>`** or pure stateless **`WastFn`**.
3. **Homoiconic Live World**: Editing and runtime are one continuous canvas. "Pause" is merely top-level clock step $\Delta t = 0$; "Export" is spatial framing by a Viewport Loop; dragging any projected guide curve inversely solves parameter deltas directly at the pointer.

---

## 1. The SF Binary Ontology & Zero Privilege Flags

### 1.1 Everything Is Strokes (`Stroke`)
All geometry, wires, containers, bones, typography paths, and AI ghost proposals share one C-ABI SoA record:

$$s = \big(\gamma_t,\; \gamma_{t-\Delta t},\; r,\; k,\; \text{flags}\big)$$

* **Double-Buffered Momentum**: $\gamma_t - \gamma_{t-\Delta t}$ losslessly encodes instantaneous impulse and velocity without separate velocity registers.
* **Three Topological Modes**:
  * **Open Curve**: Free stroke or directed signal wire connecting pins across siblings or loop membranes.
  * **Closed Jordan Loop (`IS_CLOSED_LOOP`)**: Encloses an interior domain $\mathcal{D}(l)$ with positive winding number, forming the fractal spatial tree $\mathcal{T}_{\text{loop}}$.
  * **Superposition Ghost (`IS_SUPERPOSITION`)**: Translucent AI/predictor candidate (`?` prefix) excluded from deterministic physics until accepted by human tap or AI `pick`.

### 1.2 Everything Governs via Fields (`Field`)
Closed loops obey the **Membrane Locality Axiom**: wires never pierce closed loop boundaries directly; cross-scale communication passes strictly through two-sided **Membrane Portal Pins ($u^* \in [0, 1]$)**. Inside a loop, external high-density payloads collapse to two pure forms (`FieldPayload`):

1. **`TensorBuffer<D, C>`**: Read-only $D$-dimensional sampled fields ($D=1$ variable fonts / PCM audio / 3D Winged-Edge meshes; $D=2$ RGBA textures; $D=3$ video or 3D SDF voxels).
2. **`WastFn`**: Side-effect-free pure WebAssembly functions (plus `(L => R)` visual rewrite pairs compiled into `WastFn`), communicating exclusively via `mo2d_stroke::*` read-only queries and `mo2d_field::emit_*` delta emissions.

---

## 2. Universal Field–Guide Frame Axiom

A single bidirectional operator unifies typography shaping, curve-bone skinning, 3D analytic/tensor projection, deformable reference weight fields, curved physics streamlines, RBF texture warps, and audio synthesis:

$$\text{Forward: } \mathbf{G}(\mathbf{p}) = \mathcal{F}_{s_g}(\mathbf{p}), \qquad \text{Inverse: } \operatorname{Solve}_\theta(\mathbf{s}_{\text{guide}}) = \Delta_{\text{target}}$$

* **Forward Projection**:
  * **Capsule SDF Skinning**: Bone stroke thickness $r_b(u)$ defines smooth SDF weights without meshes or weight-painting brushes; Frenet frames $(\mathbf{T}'_b, \mathbf{N}'_b)$ eliminate joint collapse.
  * **Tensor-to-Stroke Projection ($\Pi_{\text{wast}}$)**: Projects fonts (`FontShaper`), audio (`WaveEnvelope`), contours (`IsoContourTrace`), and 3D meshes/SDFs (`Project3DLineArt`) into deterministic `feature_key`-indexed strokes that preserve hand-drawn **Frenet CoW Soul Styling $\Delta_{\text{style}}(f_k)$** across rotations, layouts, and occlusions.
  * **Deformable Reference Weight Field**: Frame-0 differentials $\Delta_i = G_i - G_0$ blend automatically under any freely reshaped 2D Reference Geometry Loop $l_{\mathcal{M}}$ via its boundary-SDF dome $\mathbf{S}_{\mathcal{M}}(\mathbf{x}) = (\tilde{x}, \tilde{y}, (\delta/\delta_{\max})^{\gamma_{\text{profile}}})$ and geodesic Shepard-Voronoi weights, plus cuttable `a_fix` PSD anchors.
* **Inverse Manipulation**: Pulling any projected 3D meridian, curved text baseline/topline, wind streamline, or audio pitch curve updates its driving parameters live while keeping `fork` (0.32s hold) and `push` CoW styling intact.

---

## 3. Continuous SDF Field, Covariant Editing & Three-Phase Commit

1. **Single-Pass 2D SDF Evaluation**: Quadratic rational Bézier roots via Cardano cubics yield exact capsule distances and winding numbers simultaneously, supporting sharp-preserving **Smooth-Min (`smin`)** liquid bridges and fold-free Gaussian **RBF inverse diffeomorphisms** ($\det J > 0$, $\|\mathbf{v}\| < \sqrt{e}\,\sigma$).
2. **Covariant vs. Contravariant Gauge**: Normal `push` translates $(\gamma_t, \gamma_{t-\Delta t})$ equally (zero spurious velocity explosion); dragging the amber afterimage $\gamma_{t-\Delta t}$ (`push $target.prev`) injects a contravariant slingshot impulse.
3. **Three-Phase Stratified Commit (`commit_frame`)**:
   * **Phase 1 (Abelian Geometry & XPBD)**: Accumulate parallel `StrokeOp::Push` covariant offsets and physical forces, step time-corrected Position Verlet, run 4–8 XPBD arc-length/collision projections, and swap buffers.
   * **Phase 2 (Join-Semilattice Growth)**: Idempotently merge `StrokeOp::Draw`, `StrokeOp::Fork`, `StrokeOp::Snap`, and lazy glyph CoW expansions.
   * **Phase 3 (Ordered Split & Zero Absorption)**: Execute `StrokeOp::Cut` — discard deltas targeting destroyed entities $D^-$ (`at_u: None`, $0 \otimes \delta = 0$) and apply De Casteljau splits (`at_u: Some(u)`) in descending parameter order $u_{(m)} > \dots > u_{(1)}$.

---

## 4. Full-Stack Single Isomorphic Primitives (`Human Gesture ≡ AI Token ≡ Kernel StrokeOp`)

Zero toolbar buttons and zero API translation layers. Human screen gestures, AI local Frenet `(u, n)` virtual stylus lines (**RFC-005**), and the `mo2d-stroke` three-phase reduction queue share **the exact same 5 physical primitives + 1 superposition modifier**:

| Canonical Primitive | Reduction Phase | Human Modeless Gesture (Screen Space) | AI Streaming Stylus Line (Intrinsic Guide Frame) | Algebraic Structure |
| :--- | :--- | :--- | :--- | :--- |
| **`push`** | **Phase 1**<br>*(Continuous)* | Nudge curves / pinch guide radius $r$; drag afterimage $\gamma_{t-\Delta t}$ for slingshot impulse | `push $target[.prev] at($u) vec(dt, dn, dr) rad=0.3` | **Abelian Group**<br>*(Vector addition)* |
| **`draw`** | **Phase 2**<br>*(Monotone)* | Draw a trajectory on canvas (closing ends auto-welds a Jordan loop) | `draw $id [into $loop] on $guide [(u,n,r) -> ...] [closed]` | **Join-Semilattice**<br>*(Idempotent union)* |
| **`fork`** | **Phase 2**<br>*(Monotone)* | Hold & pull out a clone from any character, audio loop, 3D rig, or chip | `fork @seed_or_id as $new_id [into $loop] [at $anchor]` | **Join-Semilattice**<br>*(Zero-copy morphism)* |
| **`snap`** | **Phase 2**<br>*(Monotone)* | Drag an endpoint onto a `MembranePin` or drop a badge into a parent loop | `snap $a[.end] -> $b[.pin_or_loop]` | **Join-Semilattice**<br>*(Edge latching)* |
| **`cut`** | **Phase 3**<br>*(Dissolution)* | Fast transverse slash across wires/curves or slash through an entity to delete it | `cut $target [at($u)]` *(omit `at` to annihilate)* | **Zero Absorption & Descending Split** |
| **`?` / `pick`** | **Superposition** | Pause emits ghost curves; tap or trace a ghost to collapse it into truth | Prefix any op with `?` (e.g. `?push ... #id`); `pick $ghost_id` | **State Collapse**<br>*(Clears `IS_SUPERPOSITION`)* |

*(Note: **`wast`** is the sole field-authoring primitive across the stack, injecting stateless bytecode into `FieldPayload::WastFn`. Under **RFC-005**, the engine exports a `<150 tokens/loop` **Textual Spatial Digest** and offloads 100% of intersection, foreshortening, and spline math to the kernel.)*

---

## 5. Hardware-Coordinated Four-Core SF Topology (`mo2d-*`)

To achieve Archetype-ECS parity at 100k+ dynamic strokes and lock a `120 fps` floor without compromising pure mathematics, the runtime cleanly separates into four SF crates:

1. **`mo2d-stroke` (Arena & Lineage-Bucketed Flat SoA — RFC-001)**:
   * All clones sharing `proto_source` cluster into cache-line-aligned `LineageBucketHeader` slices with a 64-bit `child_lineage_mask` for $O(1)$ bitwise multi-badge filtering.
   * **Topological Latching**: High-frequency Phase-1 frames (`60–240 Hz`) trust latched integer indices (`parent_loop`, `child_lineage_mask`, `MembranePin`) with zero dynamic Point-in-Loop checks.
   * **GPU-Resident Arena**: `SegmentBuffer` stays permanently in VRAM; sparse Phase-2/3 mutations stream `<4 KB` `DirtyBufferSlice` patches.
2. **`mo2d-field-gpu` (Tile-Culled WGSL & Nyquist Fallback — RFC-002)**:
   * $16 \times 16$ Compute tile culling skips entire occluded subtrees via loop BVHs; Stage B evaluates capsules, `smin`, and RBF inverse chains in a single pass.
   * **Nyquist Sub-Pixel SDF Atlas Fallback**: Solidified loops smaller than $\rho_{\text{nyquist}} = 8\,\text{px}$ short-circuit to lazy $32 \times 32$ proxy atlas tiles while enforcing `MAX_SEGS_PER_TILE = 64` Early-Z capping.
3. **`mo2d-field-wast` (Pure ABI & Dual-Target Lowering — RFC-003)**:
   * **Dual-Target Hardware Lowering**: Static import inspection compiles pure Phase-1 continuous operators AOT into `@compute @workgroup_size(64)` WGSL shaders (0 PCIe copies), while Phase-2/3 discrete topology or heavy tensor chips (`FontShaper`, `Project3DLineArt`, `(L => R)`) run via CPU Wasm SIMD JIT woken by narrow-band GPU collisions.
   * **Lineage Batch Kernel Lifting**: Synthesizes vectorized `eval_bucket_batch` sweeps across entire `LineageBucket` slices with zero per-instance sandbox call tax.
4. **`mo2d-field-audio` (Continuous Curve DSP)**:
   * Samples `TensorBuffer<1, f32>` waveform loops and `synth_pitch_envelope` guide strokes at audio sample rate driven by playhead `cursorU`.
