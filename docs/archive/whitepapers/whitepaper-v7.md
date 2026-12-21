---
type: Design Document
title: "mo2d Technical Whitepaper v7.0: AI-Native Tri-Equivalence & SF Axiom Fixed-Point Edition"
description: Authoritative v7.0 constitutional specification of the Stroke–Field Architecture (SF), unifying Human (intent guides), Code/FieldFn (120Hz deterministic physics bones), and AI (async 5–15Hz flesh in intrinsic (u, n) frames) on a single 4D homogeneous double-buffered Stroke Gamma(u) = (x, y, z, r), two pure geometric flags (IS_CLOSED | IS_CLIP), orthogonal intrinsic clipping vs. derived smooth envelopes, Read-Only Storage SSA unary FieldFn with O(1) RBF field folding, four closed adjoint primitive pairs, and reordered three-phase stratified reduction.
tags: [whitepaper, v7.0, stroke-field, sf-architecture, tri-equivalence, ai-native-game, homogeneous-4d-stroke, zero-privilege-flags, derived-envelope, read-only-storage-ssa, field-fn, field-folding, reversible-algebra, reparameterization, wgsl-aot, gpu-resident]
status: deprecated
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-19T08:37:35Z" }
sources:
  - id: vision-doc
    resource: /vision.md
    title: "This bundle: Vision"
  - id: whitepaper-v6-doc
    resource: /whitepaper-v6.md
    title: "This bundle: Whitepaper v6.0 (superseded)"
---

**English** *(archived primary — Chinese twin retired to reduce archive maintenance overhead)*

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# mo2d Technical Whitepaper
## An AI-Native Tri-Isomorphic Engine Based on the Stroke–Field Architecture (SF)
**Version: v7.0 (Human · Code · AI Tri-Symbiosis & Mathematical Axiom Fixed-Point Edition) | Formal Mathematical & System Architecture Specification**

---

### Abstract

Traditional game engines and authoring suites are not only weighed down by heterogeneous concept bloat (opaque ECS integer IDs, layer panels, triangle-mesh skinning brushes, and black-box scripts)—they are structurally incapable of supporting true **AI-Native Games**. In legacy paradigms, humans emit discrete key events, code steps hidden rigid-body matrices, and AI models output static raster pixel frames. Locked in three incompatible spaces, pure video world models suffer from chronic latency, physical interpenetration, and unresponsive controls.

Derived from first principles in cognitive science, differential geometry, Lagrangian mechanics, and category theory, **mo2d** introduces the minimal binary duality of the **Stroke–Field Architecture (SF)**, unifying **Human (active agency)**, **Code (exact physical laws)**, and **AI (high-dimensional expressive flesh)** in one geometric mother tongue[^vision-doc][^whitepaper-v6-doc]:

1. **Tri-Equivalence & Unique Atomic Substance — `Stroke`**: Zero hidden objects, zero discrete event callback pipelines, zero layer trees, zero velocity registers, and zero editor-privilege flags. The sole atomic entity is a **4D homogeneous double-buffered directed stroke** $s = (\Gamma_t, \Gamma_{t-\Delta t}, k)$, where $\Gamma(u) = (x, y, z, r) \in \mathbb{R}^4$ unifies planar trajectory, continuous occlusion depth, and pressure radius, and the dual-frame difference losslessly encodes full 4D Verlet momentum. Human directional input (intent thrust lines), code physics skeletons, and AI-generated organic flesh strokes are **100% isomorphic at the kernel level**.
2. **Strokes Generate Fields; Fields Shepherd Everything — `Field`**: A guide stroke is a tangible control handle; its field is the invisible attraction manifold cast around it. All three agents serve reciprocally as **Field Guides** for one another—code drives physical guide lines at **120Hz** to cast a continuous **Frenet–SDF Reference Field**, carrying expressive AI flesh lines refreshed asynchronously at **5–15Hz** in intrinsic `(u, n)` coordinates with zero latency and zero flicker; conversely, cracks or vines drawn by AI immediately become real physical colliders for code and climbable footholds for the human player.
3. **Zero-Singularity Mathematical Fixed Point**: External payloads collapse into a single unary pure function field **`FieldFn`** backed by **Read-Only Storage SSA** (100% zero-impedance dual-target compilation to GPU WGSL and CPU SIMD, paired with **Periodic Diffeomorphic Field Folding** locking $O(1)$ warp cost); AI ghost proposals carry zero privilege bits and live inside ordinary translucent sandbox child loops; frame commits execute lock-free via **Phase 1 4D Metric Perturbation $\to$ Phase 2 Manifold Arc-Length Spectrum Reparameterization (`split/join` unified) $\to$ Phase 3 Hypergraph Birth/Death & Rewiring**.

---

### 1. First Principles & The Tri-Agent SF Principle

#### 1.1 The Tri-Agent Complementarity Axiom for AI-Native Games
A true AI-native interactive world emerges from three co-equal, mutually complementary operators; omitting any one breaks completeness:
* **Human (Active Consciousness & Soul)**: Possesses free will, instant tactical intent, and aesthetic judgment, yet cannot hand-draw high-frequency organic detail at 120Hz or mentally solve coupled physics. Humans inject **Intent Field Guides** directly onto the canvas (freehand sketches, or directional thrust vector lines extruded in real time from a character's centroid when holding directional keys/joysticks—eliminating legacy `KeyCode` event-callback systems).
* **Code (`FieldFn` — Exact Physics & Skeleton)**: Enforces energy-conserving Verlet mechanics, penetration-free SDF collisions, and exact analytic 3D conic projections, yet pure procedural output feels sterile and mechanical. Code reads human intent lines and evolves distortion-free **kinematic bones and perspective guides at 120Hz**.
* **AI (Foundation Model — Aesthetic Emergence & Living Flesh)**: Commands boundless visual texture imagination, expressive brushwork, lighting intuition, and narrative improvisation, yet lacks strict physical invariants and runs at lower inference rates. Anchored to code's physical skeleton and human intent guides, AI asynchronously grows **flowing drapery, battle-worn cracks, flame streamlines, and multimodal textures** in local intrinsic `(u, n)` coordinates—while every new environment stroke drawn by AI immediately acts as a real physical boundary on the very next code frame.

#### 1.2 Stroke–Field Binary Duality
* **Tangible Stroke (`Stroke`)**: Open strokes form bodies and signal wires; closed strokes ($\Gamma(0) = \Gamma(1)$) form fractal loop membranes (unifying `Component`, clipping masks, active badge containers, and algebraic effect isolation scopes)—**a loop is not a new primitive; it is simply a closed stroke**.
* **Intangible Field (`Field`)**: The stroke is the cause (1D geometric source); the field is the effect (2D/3D spatial transport law cast by the stroke and unary pure function `FieldFn`). Sculpt one guide stroke and the entire field reshapes smoothly.

---

### 2. Axioms of the `Stroke`: Homogeneous 4D Double Buffering & Fractal Membranes

#### 2.1 Homogeneous 4D Double-Buffered Directed Stroke (Native `vec4` Alignment)
The sole atomic substance in the universe is the minimal triple:
$$s = (\Gamma_t,\; \Gamma_{t-\Delta t},\; k)$$
* **Homogeneous 4D Skeleton Trajectory $\Gamma_t, \Gamma_{t-\Delta t}: [0, 1] \to \mathbb{R}^3 \times \mathbb{R}_{\ge 0}$**:
  $$\Gamma(u) = \big(x(u),\; y(u),\; z(u),\; r(u)\big)$$
  Represented as piecewise $C^1$ quadratic rational Bézier splines (rational weight $w_1 \in \mathbb{R}_{>0}$, analytically exact for lines, circular arcs, and arbitrary 3D projective conics).
  * **Full-Component 4D Verlet Second-Order Inertia**: Planar position $(x, y)$, continuous lifted occlusion depth $z$, and pressure-radius envelope $r$ **share a single `vec4<f32>` SIMD register and dual-frame snapshot**. The frame difference $\Gamma_t(u) - \Gamma_{t-\Delta t}(u)$ losslessly encodes planar linear/angular momentum, 2.5D depth-flip inertia ($\Delta z$), and soft-body jelly / acoustic radius-pulsation inertia ($\Delta r$), permanently eliminating discrete `z_timestamp` ordering deadlocks.
  * **Positive-Measure Capsule Field**: Induces signed capsule distance $d_s(\mathbf{x}) = \min_u (\|\mathbf{x} - \Gamma_{t,xy}(u)\|_2 - r_t(u))$, guaranteeing strictly positive hit area $\mu(\Omega(s)) > 0$.
* **Semantic Stiffness $k \in [0, 1]$**: Organic flesh and soft bodies $k \to 0$; physical bone guides, loop membranes, and logic wires $k \to 1$.
* **Minimal 2-Bit Geometric Flags (Zero Privilege Bits)**: The entire struct retains only **2 pure geometric boolean bits**—`IS_CLOSED` (closed Jordan loop predicate) and `IS_CLIP` (enables interior winding-number clipping domain). **Privileged flags such as `IS_GUIDE` and `IS_SUPERPOSITION` are completely abolished**: 3D guides are simply thin strokes without collision handlers; AI ghost proposals are ordinary strokes placed inside translucent non-colliding candidate sandbox loops, adopted via standard `snap` (into the main loop) and `erase` (clearing the candidate loop).

#### 2.2 Fractal Nesting Forest, Intrinsic Clipping & Unidirectional Derived Envelopes
1. **Strict Orthogonality of Clipping Loops vs. Group Envelopes (Dissolving the Membrane Mechanics Paradox)**:
   Direct containment `parent_loop` forms the fractal forest $\mathcal{T}_{\text{loop}}$ (simultaneously serving as lexical scope, layer tree, and tile-culling BVH).
   * **When `IS_CLIP = true` (Clipping Mask Loop, e.g., a face contour clipping eyes)**: Child entities live in the parent loop's local frame coordinates and are allowed to slide past parameter bounds $[0, 1]$, clipped seamlessly by the renderer's winding-number domain $W_L(\mathbf{x}) > 0$ (supporting 3D head-turn edge self-occlusion with zero spurious physics bounce-back).
   * **When `IS_CLIP = false` (Group / Environment Envelope Loop)**: The parent wall is defined as the **Unidirectional Derived Smooth Envelope** over the union of its children's capsule SDFs—eliminating bidirectional collision deadlocks while guaranteeing 100% equivalence between visual containment and latched `parent_loop` pointers.
2. **Outer Loops Set Environment, Inner Loops Mount Badges, Walls Host Portals**: Enclosing parent loops define physical/effect scopes; miniature interior **Active Badges** compose declaratively via the parent's 64-bit `child_lineage_mask: u64` in $O(1)$ bitwise time; cross-loop piercing wires are forbidden—cross-scale signals and player intent vectors relay strictly through two-sided **Membrane Portal Pins**.

---

### 3. Axioms of the `Field`: Async Frame Transport, Unary `FieldFn` & Field Folding

#### 3.1 Guide Strokes Cast Reference Fields: Solving AI Frame-Rate & Physics Desync
Any guide stroke $s_g$ casts a continuous **Frenet–SDF Reference Field** across its neighborhood via tangent-normal frame $(\hat{\mathbf{t}}_g(u), \hat{\mathbf{n}}_g(u))$ and radius $r_g(u)$ (thickening $r_g$ directly expands its influence basin).
* **Cross-Rate Flicker-Free Confluence (120Hz Code Bone + Async AI Flesh)**: Code physics evolves rigid guide skeletons at 120Hz; AI-generated expressive flesh strokes and textures anchor inside the guide's dimensionless intrinsic `(u, n)` coordinates. Across the tens of milliseconds between async AI inference steps, the underlying reference field automatically transports all AI flesh lines via smooth 120Hz diffeomorphic motion and `smin` liquid fusion—fusing **esports-grade zero-latency responsiveness with foundation-model visual richness**.
* **Bidirectional Forward/Inverse Governance**: Unifies curved typography baselines, 2D curve-bone skinning, audio pitch envelopes, fluid wind streamlines, and 3D perspective meridian/latitude guides; dragging any guide directly inverts the underlying high-dimensional field via XPBD or Jacobian pseudoinverse.

#### 3.2 Unary External `FieldFn`, Read-Only Storage SSA & Periodic Field Folding
The kernel abolishes all media type enums and `TensorBuffer` splits, admitting **one external primitive — the stateless pure function field `FieldFn`**:
1. **Read-Only Storage SSA**: Bans mutable global linear memory writes and raw pointer casts, while natively opening two read-only channels into data encapsulated inside `FieldFn`: **strongly-typed read-only storage arrays** (`u32` indexed random access for `.ttf` glyph tables and `.glb` 3D winged-edge topology meshes) and **continuous interpolated sampling fields** (floating-point `uvw` reads for bitmaps, PCM audio, and video frames). This subset translates 1:1 with zero impedance to **GPU WGSL (`var<storage, read>` / `texture`)** and **CPU SIMD**.
2. **Universal Projection-to-Strokes & CoW Soul Inheritance**: Fonts, audio waveforms, and 3D models project through `FieldFn` into first-class strokes tagged with deterministic `feature_key`s; human or AI sculpting triggers Copy-on-Write break-out, storing local Frenet style differentials $\Delta_{\text{style}}(f_k)$ that ride effortlessly across 3D rotations and relayouts.
3. **Periodic Diffeomorphic Field Folding**: Each `push` injects a fold-free Gaussian RBF inverse warp ($\det(J) > 0$); whenever active RBF kernels on a loop reach $M_{\max} = 16$, a GPU Compute pass folds them into a persistent $32 \times 32$ bicubic UV displacement grid and resets the chain, locking $O(1)$ sampling cost across arbitrary sculpting histories.
4. **Deformable Reference Loop Weight Fields**: Multi-view / multi-pose libraries store pure pose-0 differentials $\Delta_i = G_i - G_0$; a sculptable closed reference loop $l_{\mathcal{M}}$ induces a boundary-SDF 3D dome that assigns normalized conservative weights $\mathcal{W}_i(\mathbf{u})$ and continuous depth offsets $\Delta z$.

---

### 4. Four Closed Reversible Primitive Pairs & Reordered Three-Phase Reduction

On boot, `mo2d` runs the live **Genesis Seed World ($\mathcal{U}_0 = S_{\text{genesis}}$)** pre-populated with 10 orthogonal seeds. Cloning and clay sculpting default to **covariant edits** shifting both buffers identically (preserving $\Gamma_t - \Gamma_{t-\Delta t}$ momentum); only dragging the afterimage $\Gamma_{t-\Delta t}$ injects **contravariant slingshot impulses**.

#### 4.1 Four Orthogonal Reversible Primitive Pairs (Zero Special-Case Modifiers)
Human gestures, peripheral directional vectors, AI zero-arithmetic `(u, n)` stylus streams, and the kernel commit queue share **4 closed adjoint primitive pairs** (plus unary `field` mounting):

| Reordered Reduction Phase | Forward Primitive | Adjoint Inverse | Tri-Isomorphic Physical Semantics (Human / Code / AI Equal) |
| :--- | :--- | :--- | :--- |
| **Phase 1: 4D Metric Perturbation**<br>*(Abelian Commutative Group)* | **`push`** `Δ(t,n,z,r)` | **`-push`** `-Δ(t,n,z,r)` | Continuous field nudge: sculpt shape, lift continuous depth `dz`, pinch guide radius `dr`, inject directional thrust, or pull afterimage impulse |
| **Phase 2: Manifold Reparameterization**<br>*(Arc-Length Spectrum Lattice)* | **`split`** *(1 → 2)* | **`join`** *(2 → 1)* | **Same-phase unification eliminates races**: sorts and resamples concurrent subdivision cuts and co-endpoint welds in one pass over arc-length `[0, 1]` without altering total material length |
| **Phase 3A: Hypergraph Birth/Death**<br>*(Tombstone Partial Semilattice)* | **`draw` / `fork`** | **`erase`** *(zero absorption)* | Direct stroke creation or zero-copy lineage clone; `erase` acts as absorbing zero element archiving state into a tombstone slot for incremental rewind |
| **Phase 3B: Topological Rewiring**<br>*(Pointer Attachment Duality)* | **`snap`** | **`unsnap`** | Latches/detaches endpoint attachments, `MembranePin` portal relays, or parent-loop membership (adopting an AI sandbox candidate is simply `snap` into the main loop) |

---

### 5. Minimal Heterogeneous Four-Core Reference Architecture (The Four GPU-Resident SF Kernels)

1. **`mo2d-stroke` (Stroke Storage Kernel)**: 64-byte cache-line-aligned Lineage-Bucketed Flat SoA, `vec4` double-buffered homogeneous curve pool $(\Gamma_t, \Gamma_{t-\Delta t})$, 64-bit `child_lineage_mask`, and Tri-Isomorphic stylus stream parser.
2. **`mo2d-field-gpu` (Continuous Field & Render Kernel)**: VRAM-resident Phase-1 (Read-Only Storage SSA field operators + 4D time-corrected Verlet XPBD Compute), periodic RBF Field Folder, and $16 \times 16$ tile-culled (with Nyquist Sub-Pixel SDF Atlas Fallback) single-pass unified SDF / liquid fusion / continuous-depth pipeline.
3. **`mo2d-field-wast` (Pure Field & Reduction Kernel)**: `(L => R)` visual rewrite compiler, WGSL / CPU SIMD dual-target dispatcher, spatial algebraic effect router, and reordered Three-Phase atomic committer.
4. **`mo2d-field-audio` (1D Cursor Acoustic Field Kernel)**: Lock-free audio thread tracking acoustic guide cursors, invoking `FieldFn` for arc-length resampling or 4D radius-pulsation native synthesis.

---

### 6. Conclusion

*mo2d Technical Whitepaper v7.0* reaches the first-principles fixed point of 2D and higher-dimensional interactive computing: **a single homogeneous 4D `Stroke`, a single unary pure `FieldFn`, four strictly reversible physical primitive pairs, and an equal tri-symbiosis where Human, Code, and AI serve reciprocally as each other's Field Guides**. Human gives it soul, Code builds its bone, AI clothes it in living flesh—and all phenomena converge into the line.
