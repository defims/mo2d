---
type: Design Document
title: "mo2d Technical Whitepaper v6.0: Stroke–Field Architecture (SF) Ultimate Axiom Edition"
description: Authoritative v6.0 zero-redundancy constitutional specification of the Stroke–Field Architecture (SF), establishing continuous lifted stroke depth z, the Elastic Membrane Invariant, unary external FieldFn collapse, O(1) Bicubic UV Diffeomorphic Field Folding (M_max = 16), strictly reversible adjoint operator algebra (push/-push, draw/fork/erase, snap/unsnap, split/join, ?/pick, field), Memoryless Pure-SSA WAST zero-impedance WGSL AOT lowering, and the Four SF Kernels.
tags: [whitepaper, v6.0, stroke-field, sf-architecture, continuous-depth-z, elastic-membrane, field-fn, field-folding, reversible-algebra, pure-ssa-wast, wgsl-aot, stroke-op, lineage-bucket, gpu-resident, nyquist-sdf, hypergraph, sdf, smooth-min, membrane-locality, rbf, typography, 3d-4d-atlas, verlet, xpbd]
status: deprecated
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-18T18:08:17Z" }
sources:
  - id: vision-doc
    resource: /vision.md
    title: "This bundle: Vision"
  - id: whitepaper-v5-doc
    resource: /whitepaper-v5.md
    title: "This bundle: Whitepaper v5.1 (superseded)"
---

**English** *(archived primary — Chinese twin retired to reduce archive maintenance overhead)*

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# mo2d Technical Whitepaper
## A Human–AI Isomorphic Self-Bootstrapping 2D Engine Based on the Stroke–Field Architecture (SF)
**Version: v6.0 (Zero-Redundancy Axioms & Heterogeneous Hardware Final Edition) | Formal Mathematical & System Architecture Specification**

---

### Abstract

Traditional creative software and game engines remain trapped in heterogeneous concept bloat: representing entities with opaque integer IDs (ECS), managing layers with sidebar trees, painting bone weights onto triangle meshes, manipulating 3D via mechanical orthographic tri-views, and driving logic with black-box scripts carrying hidden side effects. This erects steep cognitive barriers and blank-canvas anxiety for humans while severing algebraic isomorphism between artificial intelligence (AI) and visual space.

Derived from first principles in cognitive science, differential geometry, Lagrangian mechanics, and category theory, **mo2d v6.0** establishes a minimal binary duality—the **Stroke–Field Architecture (SF)**[^vision-doc][^whitepaper-v5-doc]—realizing a live homoiconic universe where **humans and AI are co-equal first-class citizens**:

1. **The Sole Tangible Substance — `Stroke`**: There are no hidden objects, layer panels, velocity registers, discrete Z-Order tables, or edit/runtime privilege flags. The unique atomic substance is a **double-buffered directed stroke with a continuous lifted depth component**, $s = (\gamma_t, \gamma_{t-\Delta t}, z, r, k)$: **open strokes form bodies** (the geometric difference to the afterimage losslessly encodes momentum, while continuous $z$ encodes depth occlusion), **connected strokes form relations** (endpoint attachments establish references), and **closed strokes form loops** (the Jordan Curve Theorem yields elastic cell-membrane scopes, clipping boundaries, active interior badge containers, and membrane portal pins).
2. **The Sole Intangible Law — `Field`**: All rendering, deformation, physics, high-dimensional mapping, and external media unify into continuous fields induced by strokes or enclosed by loops—comprising **intrinsic geometric fields** (capsule SDFs, liquid fusion, and reference-guide Frenet–SDF local frames) and a **unary external payload field `FieldFn`** (bitmaps, audio, fonts, and 3D assets all collapse into read-only constant lookup tables packaged inside pure function fields).
3. **Strokes Generate Fields, Fields Shepherd Strokes**: Any stroke acts as a guide generating a continuous control field that drives skin strokes and multimodal payloads without distortion in the forward pass, and inversely solves 2D IK or 3D/4D manifold parameters when dragged directly under the pointer; deformable reference loops automatically derive normalized multi-action blend weights via boundary-SDF domes (surpassing Live2D and Moho).
4. **Strictly Reversible Operators & Heterogeneous Dual-Target Lowering**: Operator algebra closes strictly under forward/adjoint inverse pairs for genuine incremental time rewind; Phase-1 continuous fields use a **Memoryless Pure-SSA WAST subset**, guaranteeing 100% zero-impedance isomorphic translation between CPU SIMD and GPU WGSL, paired with periodic **Diffeomorphic Field Folding** to lock constant $O(1)$ rendering cost.

---

### 1. First Principles & The Stroke–Field Duality

Modern physics reduces the material universe to localized quanta/strings and continuous interaction fields. With corresponding mathematical minimalism, **mo2d** collapses the traditional three-part heterogeneous **ECS (Entity–Component–System)** into the binary isomorphic **SF (Stroke–Field)** duality:

* **Medium & Elastic Membrane Axiom (`Stroke`)**: The native output of a pen, stick, or finger is a 1D trajectory. `Stroke` carries existence, momentum, and continuous depth; at the exact topological phase transition where its ends close ($\gamma(0) = \gamma(1)$), it automatically emerges as an **Elastic Membrane** enclosing child entities—**a loop is not a new primitive, merely a closed stroke**.
* **Unary Field & Dimensional Reduction Axiom (`Field`)**: Humans shepherd complex dynamics through tangible **Field Guide Strokes** embedded in the field. Every dense external asset (fonts, audio waveforms, bitmaps, video volumes, 3D models) is computationally equivalent to a read-only constant lookup function, unifying with dense computation under the sole external pure-function field primitive **`FieldFn`**.
* **Draw–Clone Continuum & Homoiconic Live World Axiom**: Blank-canvas anxiety and mode toggles are abolished. Human touch gestures, AI local-frame stylus lines, and kernel three-phase reductions share one strictly reversible physical primitive set; there is no edit-time versus export-time split—what is seen on canvas is the single truth.

---

### 2. Axioms of the `Stroke`: Ontology, Elastic Membrane & Continuous Depth

#### 2.1 Double-Buffered Directed Stroke with Continuous Lifted Depth
The sole atomic entity in ambient space $\mathbb{R}^2$ is the 5-tuple:
$$s = (\gamma_t,\; \gamma_{t-\Delta t},\; z,\; r,\; k)$$

* **Double-Buffered Spine $\gamma_t, \gamma_{t-\Delta t}: [0, 1] \to \mathbb{R}^2$**: Piecewise $C^1$ quadratic rational Bézier splines (analytically exact for straight lines, circular arcs, and all 3D projective conic sections). At rest, $\gamma_{t-\Delta t} \equiv \gamma_t$; in motion, the inter-frame displacement $\gamma_t(u) - \gamma_{t-\Delta t}(u)$ losslessly encodes linear momentum, angular momentum, and soft-body elasticity.
* **Continuous Lifted Depth $z: [0, 1] \to \mathbb{R}$**: Replaces discrete `z_timestamp` counters and deadlock-prone pairwise `ZOrderDelta` pulses. Created strokes receive monotonically increasing small floating-point base depths; dynamic occlusion changes (such as left/right ear flipping during a 3D head turn) reduce directly to Phase-1 Abelian group addition `push(dz)`, **completely eliminating directed-cycle topological sort deadlocks while naturally supporting smooth depth interpenetration inside liquid fusion fields**.
* **Radius Envelope $r: [0, 1] \to \mathbb{R}_{\ge 0}$**: Induces the signed capsule distance field $d_s(\mathbf{x}) = \min_u (\|\mathbf{x} - \gamma_t(u)\|_2 - r(u))$, granting every stroke strictly positive picking area $\mu(\Omega(s)) > 0$ and continuous field influence radius.
* **Semantic Stiffness $k \in [0, 1]$**: Skin and soft-body strokes tend toward $k \to 0$; skeleton guides, loop walls, and logic wires tend toward $k \to 1$.
* **Pure Topological Flags**: Strictly limited to `IS_CLOSED_LOOP`, `CLIP_CHILDREN`, and `IS_SUPERPOSITION` (AI ghost superposition state), with zero editor-privilege flags.

#### 2.2 Closed Strokes as Loops: Elastic Membrane Invariant & Membrane Locality
Given a finite stroke set $S$:

1. **Elastic Membrane Invariant**: To eliminate the spacetime split between geometric spatial containment and latched topological pointers, as long as a child entity's latched `parent_loop` binding has not been explicitly unbound, **the parent closed loop's physical boundary acts as the child's spatial containment wall (or the parent loop envelope adaptively inflates around its interior children like a soap bubble membrane)**. Whenever an entity belongs topologically to a parent loop, it geometrically resides inside $\mathcal{D}(l)$ at all times (unless it exceeds the membrane stiffness threshold and explicitly emits an escape transaction). Ordinary physics frames perform zero geometric Point-in-Loop tests, while latched pointers and visual containment stay 100% strictly equivalent at every instant.
2. **Outer Loops Define Environment, Inner Loops Mount Badges**: Enclosing parent loops form the fractal forest $\mathcal{T}_{\text{loop}}$ (serving simultaneously as layer tree, algebraic effect scope, and GPU tile-culling BVH). Miniature **Active Badge Loops** dropped inside an entity loop are indexed by the parent header's 64-bit lineage bitset `child_lineage_mask: u64`, delivering $O(1)$ orthogonal multi-trait queries and automatic sibling-slot magnetic empowerment.
3. **Membrane Portal Pins & Scale-Locked Stiffness**: Direct wires leaping across loop walls are forbidden; interior–exterior communication relays strictly through co-located **Portal Pins** at parameter $u^*$ on the enclosing wall. Viewport zoom $z_{\text{view}}$ modulates effective stiffness $k_{\text{eff}}(s \mid z_{\text{view}})$, yielding macroscopic rigid-capsule solidification and microscopic zoom-in Copy-on-Write expansion.

---

### 3. Axioms of the `Field`: Intrinsic Geometry, Unary `FieldFn` & Field Folding

#### 3.1 Liquid Fusion Field & Universal Frenet–SDF Guide Frame
1. **Sharp-Preserving Liquid Fusion Field**: When a closed loop activates blend radius $k_b > 0$, polynomial smooth union `smin` engages strictly inside the intersection neighborhood $|d_A - d_B| < k_b$, preserving 100% crisp distal corners while unlocking resolution-independent metaball fusion and cross-topology SDF morphing.
2. **Universal Field–Guide Frame**: Any stroke $s_g$ spans a continuous neighborhood control field via its unit tangent-normal frame $(\hat{\mathbf{t}}_g(u), \hat{\mathbf{n}}_g(u))$ and pressure radius $r_g(u)$ (**pinching $r_g(u)$ thicker directly widens its gravitational weight domain**). Typography baselines, 2D curve-bone skinning, image warp pins, audio pitch envelopes, wind streamlines, and 3D perspective meridian/latitude guides unify mathematically: governed strokes and payloads follow forward from their frame-0 local coordinates $(u_0, \delta t_0, \delta n_0)$, while dragging any guide directly solves inverse control via XPBD or Jacobian pseudoinverse.

#### 3.2 Unary External Primitive `FieldFn` & Diffeomorphic Field Folding
The binary split between `TensorBuffer` and `WastFn` is abolished. The kernel recognizes **one sole external primitive — the stateless pure function field `FieldFn`** (bitmaps, PCM audio, `.ttf` font tables, and `.glb`/3D SDF assets are all read-only constant lookup tables or texture bindings encapsulated inside `FieldFn`):

* **Dimensional Reduction to Strokes & Copy-on-Write Soul Inheritance**: Fonts, waveforms, and 3D models project live via `FieldFn` into first-class strokes carrying deterministic `feature_key` tags. Direct micro-sculpting triggers Copy-on-Write expansion, encoding hand-drawn nuance as local Frenet style deltas $\Delta_{\text{style}}(f_k)$ that persist seamlessly across 3D rotation or text reflow.
* **Periodic Diffeomorphic Field Folding (Constant $O(1)$ Image Warping)**: For image/video sampling fields, each `push` applies a Gaussian RBF inverse diffeomorphism constrained to $\|\mathbf{v}_j\| < \sqrt{e}\sigma_j$ (guaranteeing $\det(J) > 0$, fold-free). Whenever a loop accumulates more than $M_{\max} = 16$ active RBF kernels (or commits a gesture archive), GPU Compute automatically folds and bakes the composite inverse map into a compact **$32 \times 32$ Bicubic UV Displacement Grid** and clears the history chain—permanently eliminating fragment shader loop explosion and locking constant $O(1)$ render cost across unlimited sculpting strokes.
* **Deformable Reference Loop Weight Field (Beyond Live2D & Moho)**: Multi-view and multi-action libraries store only frame-0 pure deltas $\Delta_i = G_i - G_0$. A freely deformable **Reference Geometry Loop $l_{\mathcal{M}}$** induces a 3D boundary-SDF dome surface that derives normalized conservative blend weights $\mathcal{W}_i(\mathbf{u})$ and continuous depth shifts $\Delta z$—**sculpting the reference loop reshapes global transition curves, while editing any combined pose automatically pins a scattered PSD residual anchor**.

---

### 4. Strictly Reversible Operator Algebra, Covariant Editing & Modeless Co-Creation

Bootstrapping opens directly on the **Genesis Stroke–Field Canvas ($\mathcal{U}_0 = S_{\text{genesis}}$)** populated with 10 orthogonal seed loops; evolution history forms a **Prototype Delta DAG**.

#### 4.1 Covariant Editing vs. Contravariant Slingshot Impulse
Cloning and clay-like shape edits shift both frames identically, $(\mathcal{W}(\gamma_t), \mathcal{W}(\gamma_{t-\Delta t}))$, preserving momentum with zero spurious physical explosions. Only explicitly dragging the translucent afterimage $\gamma_{t-\Delta t}$ mutates the previous buffer alone to inject slingshot launch velocity.

#### 4.2 Full-Stack Strictly Reversible Primitives (`Human Gesture ≡ AI Token ≡ Kernel StrokeOp`)
Zero translation layers and zero vocabulary bloat. Every forward primitive possesses a strictly closed **adjoint inverse $\text{op}^{-1}$**, enabling genuine incremental time rewind ($\mathcal{U}_t = \mathcal{U}_{t+\Delta t} \ominus \delta_t$) without full-world snapshot copies:

| Reduction Phase | Forward Primitive | Adjoint Inverse | Physical & Geometric Meaning (Human Gesture / AI `(u, n)` Intrinsic Stylus) |
| :--- | :--- | :--- | :--- |
| **Phase 1**<br>*(Abelian Group)* | **`push`** `(dt, dn, dz, dr)` | **`-push`** `(-dt, -dn, -dz, -dr)` | Field perturbation: pushing live strokes applies covariant deformation, depth lift `dz`, or radius pinch `dr`; pushing `.prev` injects contravariant Verlet slingshot velocity |
| **Phase 2 / 3**<br>*(Creation/Annihilation Dual)* | **`draw` / `fork`** | **`erase`** *(archives to tombstone slot)* | Direct stroke creation (minimum-curvature spline fit) or zero-copy prototype clone; inverse removes the whole stroke (Phase-3 zero-element absorption) |
| **Phase 2 / 3**<br>*(Graph Attachment Dual)* | **`snap`** | **`unsnap`** | Magnetically latches endpoint attachments, Membrane Portal Pin relays, or parent-loop ownership; inverse cleanly unbinds the attachment |
| **Phase 3 / 2**<br>*(Manifold Surgery Dual)* | **`split`** *(1 → 2)* | **`join`** *(2 → 1)* | Descending-parameter De Casteljau subdivision; inverse losslessly welds co-endpoint adjacent segments back into a single continuous manifold |
| **Superposition Observation** | **`?` prefix** *(project ghost)* | **`pick`** *(collapse to truth)* | Prefixing any op with `?` sets `IS_SUPERPOSITION` to render a breathing ghost; `pick` clears the bit and commits atomically |

*(Note: **`field`** is the sole field-authoring op across the entire stack for mounting a unary pure function field `FieldFn` onto a closed loop; AI agents operate with zero floating-point hallucination via the Textual Spatial Digest and engine-evaluated symbolic anchors such as `cross($g1, $g2)` and `quarter / mid`.)*

---

### 5. Memoryless Pure-SSA Dual Compilation, Spatial Effects & Three-Phase Commit

1. **Visual Rewrite Sugar & Spatial Algebraic Effects**: Visual `(L => R)` rewrite loop pairs compile on pointer release directly into `FieldFn`. Pure functions forbid hidden internal side effects; all environmental requests and external I/O bubble outward along the fractal loop forest to enclosing **Effect Handler Loops** for interception or sandbox suspension.
2. **Memoryless Pure-SSA WAST Dual-Target Isomorphic Lowering**:
   * **Phase-1 continuous field chips** are strictly constrained to a **Memoryless Pure-SSA WAST subset** without raw linear-memory byte addressing—permitting only register locals, SIMD vector arithmetic, constant read-only lookup tables, and membrane pin I/O. This subset eliminates the pointer-model impedance mismatch between WebAssembly linear memory and WebGPU WGSL, allowing lineage-bucketed SoA vector batching and 100% zero-impedance AOT translation into VRAM-resident **GPU Compute Shaders (WGSL)**.
   * **Phase-2/3 discrete topological surgery and stateful chips** (such as collision-triggered forks/splits or HarfBuzz complex shaping) remain on **CPU Wasm SIMD**, woken on demand solely by the GPU narrow-band collision queue and streaming kilobyte-scale dirty slices back to VRAM.
3. **Three-Phase Stratified Algebraic Commit**: End-of-frame execution reduces lock-free and deterministically in strict order: **Phase 1 (Abelian continuous displacements, continuous depth `dz`, and XPBD elastic-membrane relaxation) → Phase 2 (Join-Semilattice monotone growth: `draw / fork / snap / join`) → Phase 3 (`erase` zero-element absorption, `unsnap`, and descending-parameter `split`)**.

---

### 6. Minimal Heterogeneous Four-Core Reference Architecture (The Four SF Kernels)

1. **`mo2d-stroke` (Stroke Storage Kernel)**: Lineage-bucketed flat SoA double-buffered curve pool $(\gamma_t, \gamma_{t-\Delta t}, z, r, k)$, 64-bit `child_lineage_mask`, elastic-membrane latched pin tables, and strictly reversible Prototype Delta DAG (doubling as the AI zero-arithmetic stylus protocol interface).
2. **`mo2d-field-gpu` (Continuous Field & Rendering Kernel)**: VRAM-resident Phase-1 Pure-SSA field/physics Compute, periodic RBF diffeomorphic field folder ($M_{\max}=16 \to 32\times 32$ Bicubic UV grid), and $16 \times 16$ tile-culled single-pass unified SDF / liquid fusion / continuous-depth pipeline with Nyquist sub-pixel SDF atlas fallback.
3. **`mo2d-field-wast` (Pure Field Function & Reduction Kernel)**: `(L => R)` visual sugar compiler, Pure-SSA WAST $\to$ WGSL/SIMD dual-target dispatcher, spatial algebraic effect router, and Three-Phase Stratified atomic committer.
4. **`mo2d-field-audio` (1D Cursor Acoustic Field Kernel)**: Independent lock-free audio thread tracking playhead cursors along audio guide strokes and invoking unary `FieldFn` for arc-length derivative resampling or curvature-envelope native synthesis.

---

### 7. Conclusion

*mo2d Technical Whitepaper v6.0* achieves ultimate convergence from axiomatic minimalism to mathematical completeness and hardware isomorphism: **one tangible substance (double-buffered `Stroke` with continuous depth $z$), one boundary invariant (Elastic Membrane), one external payload (unary pure `FieldFn`), one strictly reversible physical primitive algebra, and one zero-impedance CPU/GPU heterogeneous pipeline**. From the simplest stroke emerge infinite fields—uniting human visceral intuition and AI algebraic rigor on one living canvas.
