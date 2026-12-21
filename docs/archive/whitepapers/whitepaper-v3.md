---
type: Design Document
title: "mo2d Technical Whitepaper v3.0: Human-AI Isomorphic Self-Bootstrapping 2D Engine Based on Multiscale Nested Stroke Hypergraph"
description: Formal v3.0 whitepaper unifying mo2d around double-buffered stiffened ribbon strokes, 2D planar-arrangement ECS isomorphism, scale-dependent fractal solidification, five immutable loop payloads, modeless kinematic operators, Position Verlet/XPBD momentum-as-afterimage, and spatial Algebraic Effect Handlers.
tags: [whitepaper, v3, hypergraph, sdf, verlet, xpbd, algebraic-effects, wast, zui, genesis-world]
status: deprecated
generated: { by: zcode-agent/gemini-4-hydrogen, at: "2026-12-17T07:06:43Z" }
sources:
  - id: vision-doc
    resource: /vision.md
    title: "This bundle: Vision"
  - id: kernel-spec-doc
    resource: /kernel-spec.md
    title: "This bundle: Kernel Spec"
---

**English** *(archived primary — Chinese twin retired to reduce archive maintenance overhead)*

# mo2d Technical Whitepaper v3.0: Human-AI Isomorphic 2D Engine Based on Multiscale Nested Stroke Hypergraph

**Version:** v3.0 (Side-Effect Algebra & Stateless Physical Integration Unified Edition) | **Scope:** Architecture & Formal Mathematical Specification

## Abstract

Traditional 2D engines and creative tools remain trapped in a structural fracture separating data truth, visual rendering, imperative logic, and hidden physical state. For humans, dense property inspectors, layer hierarchies, and scripting consoles create steep cognitive barriers, while the blank canvas induces creative paralysis. For AI agents, heterogeneous binary assets, side-effectful black-box scripts, hidden registers (such as velocity buffers), and pixel-level visual gaps obstruct high-precision structural reasoning and incremental co-editing. Conversely, classical node-and-wire visual programming inevitably collapses into "visual spaghetti" under dense algebraic computation.

Starting from cognitive ergonomics, classical mechanics, and category theory, **mo2d v3.0** establishes a minimal, human-AI isomorphic self-bootstrapping 2D architecture—the **Multiscale Nested Stroke Hypergraph**[^vision-doc][^kernel-spec-doc]:

1. **Unique Substance**: The entire universe has no hidden scene graphs, layer panels, velocity registers, or stateful script VMs; the sole atomic entity is the double-buffered stiffened directed ribbon stroke.
2. **Topology = Truth**: Spatial containment, endpoint attachment, and geometric measures in $\mathbb{R}^2$ bijectively define the bootstrapped ECS hypergraph without shadow projections.
3. **Modeless Draw-Copy Continuum**: Through Prototype Delta DAGs and pointer kinematics in phase space, five intuitive gestures (*Inject, Fork, Morph, Splice, Collapse* Ghost Strokes) collapse into a single closed operator algebra.
4. **Unification of Five Payloads & Pure Effects**: Text, Image/Puppet Warp, Audio, Video, and Pure Compute (WAST / S-expressions) are unified as nested Jordan-loop payloads that freeze or unfreeze across zoom scales. All side effects exit pure functions solely as explicit `EffectDelta` monoid pulses intercepted by enclosing spatial Algebraic Effect Handler loops.
5. **Afterimage = Momentum (Zero Hidden Physics State)**: Using Time-Corrected Position Verlet and XPBD, the engine stores only the current stroke $\gamma_t$ and the previous-step afterimage stroke $\gamma_{t-\Delta t}$. Their spatial difference losslessly encodes linear velocity, angular momentum, and deformation inertia.

---

## 1. Design Philosophy & First Principles

Every formal deduction in mo2d v3.0 anchors strictly to five indivisible first principles:

1. **Medium Intuition Principle (Everything is a Ribbon Stroke)**: Pens, twigs, and fingers share one native 2D output—a continuous directed trajectory. A directed ribbon curve with positive width and stiffness is the unique primitive maximizing both human directness and geometric parsimony.
2. **Cognitive Evolution Principle (Draw–Copy Continuum)**: Human creativity spans local clarity (sketching an idea directly) and local uncertainty (forking, reshaping, or choosing from existing prototypes). The engine eliminates blank-canvas anxiety via a non-empty **Genesis Seed World** ($\mathcal{U}_0 \neq \emptyset$) and seamless mode-free cloning/morphing.
3. **Human–AI Symmetry Principle (Zero Truth–View Gap)**: When visualization is merely a lossy projection of hidden tables, humans hit inverse-mapping ambiguity; when state hides in opaque memory, AI and humans cannot co-author on equal footing. Making 2D planar topology itself the single truth puts human spatial intuition and AI symbolic reasoning in exact isomorphism.
4. **Expressive Density Dualism (String Diagrams $\cong$ S-Expressions)**: Planar string diagrams excel at macroscopic topology, spatial containment, and concurrent signal routing, whereas pure S-expressions (WAST) densely encode microscopic arithmetic without visual entropy explosion. Because pure DAG S-expressions are categorically isomorphic to planar acyclic string diagrams, code loops live on the canvas as zoom-foldable chips alongside media loops.
5. **Lagrangian Spacetime Principle (Afterimage = Momentum, Space = Scope)**: Nature holds no invisible register named "velocity"; second-order dynamics are uniquely encoded by two adjacent configurations $(\gamma_t, \gamma_{t-\Delta t})$. Likewise, side-effect interception scopes in software correspond naturally to nested spatial containment in $\mathbb{R}^2$.

---

## 2. Ontology: The Unique Substance Axiom

In background plane $\mathbb{R}^2$, meshes, sprites, DOM widgets, and class hierarchies are abolished. The entire universe is generated by a single atomic geometric primitive—the **Double-Buffered Stiffened Ribbon Stroke**:

$$s = (\gamma_t,\; \gamma_{t-\Delta t},\; r,\; k)$$

- **Current Skeleton Trajectory $\gamma_t: [0, 1] \to \mathbb{R}^2$**: Piecewise $C^1$-continuous **Quadratic Rational Bézier Spline**, representing lines, circular arcs, and conic sections analytically while assigning causal orientation ($u: 0 \to 1$) and winding direction (clockwise / counter-clockwise).
- **Previous Afterimage Trajectory $\gamma_{t-\Delta t}: [0, 1] \to \mathbb{R}^2$**: Spatial snapshot from the prior simulation step (stationary strokes satisfy $\gamma_{t-\Delta t} \equiv \gamma_t$).
- **Radius Envelope $r: [0, 1] \to \mathbb{R}_{>0}$**: Strictly positive pressure-sensitive half-width function. The signed capsule distance field of stroke $s$ at $\mathbf{x} \in \mathbb{R}^2$ is:

$$d_s(\mathbf{x}) = \min_{u \in [0, 1]} \Big( \|\mathbf{x} - \gamma_t(u)\|_2 - r(u) \Big)$$

  Every stroke therefore occupies a strictly positive-measure 2D physical region $\Omega(s) = \{\mathbf{x} \mid d_s(\mathbf{x}) \le 0\}$ ($\mu(\Omega(s)) > 0$), eliminating the zero-area picking paradox of mathematical 1D lines.
- **Semantic Stiffness $k \in [0, 1]$**: Deformation impedance constant. Expressive scribble lines satisfy $k \to 0$ (yielding fluidly to pushes and pulls); structural boundaries and logic wires satisfy $k \to 1$ (holding topological connectivity under normal dragging, severed only by high-speed cross-cut gestures).

---

## 3. Topology = Architecture: Bootstrapped ECS & Planar Arrangement Isomorphism

Let the world be a finite stroke set $S = \{s_1, s_2, \dots, s_n\}$ equipped with creation total order $\prec$. $S$ induces a **2D Planar Arrangement** $\mathcal{A}(S)$ in $\mathbb{R}^2$. Without external projection tables, mo2d bijectively extracts its bootstrapped ECS hypergraph $\mathcal{H}_{\text{ECS}}$ directly from four axiomatic geometric predicates.

### 3.1 Axiomatic Topological Predicates (Zero Magic Thresholds)

1. **Jordan Loop**: A stroke closes into a Jordan loop $l \in \mathcal{L}(S)$ iff $\|\gamma_t(1) - \gamma_t(0)\|_2 \le \min(r(0), r(1))$.
2. **Winding Number & Boolean Cutout Domain**: For loop family $L \subset \mathcal{L}(S)$, path integration defines integer winding number $W_L(\mathbf{x}) \in \mathbb{Z}$, with active filled manifold domain $\mathcal{D}(L) = \{\mathbf{x} \mid W_L(\mathbf{x}) > 0\}$. Clockwise outer loops ($+1$) and counter-clockwise inner loops ($-1$) organically produce boolean unions and cutouts.
3. **Endpoint Attachment**: If $\exists \tau \in \{0, 1\}$ such that $d_{s_b}(\gamma_{a,t}(\tau)) \le 0$, stroke $a$ is attached to stroke $b$, written $\gamma_a(\tau) \vdash s_b$.
4. **Spatial Containment**: If $\Omega(s_a) \subset \mathcal{D}(l)$, stroke $s_a$ belongs to loop $l$, written $s_a \sqsubset l$.

### 3.2 Strict Geometry–ECS Bijection

| Traditional Software / ECS | mo2d Planar Arrangement Invariant |
|---|---|
| Entity | Individual ribbon stroke $s$ or endpoint-welded connected subgraph |
| Component / Effect Handler | Jordan Loop $l \in \mathcal{L}(S)$ |
| Has-Component (`AddComponent`) | Spatial containment $s \sqsubset l$ |
| Groups / Scene Tree / BVH | Containment nesting depth + creation partial order $\prec$ |
| Morphism / Function Edge | Directed attachment wire ($\gamma_c(0) \vdash A$, $\gamma_c(1) \vdash B$) |
| 0th / 1st-Order Scalar Fields | Arc-length $L(s)$, curvature $\kappa(u)$, pressure envelope $r(u)$ |
| 2nd-Order Velocity / Momentum | Double-buffer geometric delta $(\gamma_t - \gamma_{t-\Delta t})$ |

---

## 4. Multiscale Fractal Solidification & Five Unified Loop Payloads

### 4.1 Scale-Dependent Stiffness Lock (Zoom-Driven ZUI)

At viewport zoom $z$, let $\rho(l, z)$ denote the screen-space projected area/diameter of loop $l$. Each contained child $s \sqsubset l$ acquires an effective stiffness:

$$k_{\text{eff}}(s \mid z) = 1 - (1 - k_s)\,\sigma\!\left(\frac{\rho(l, z) - \rho_{\text{th}}}{\epsilon}\right)$$

where $\sigma$ is a smooth logistic transition around threshold $\rho_{\text{th}}$. Zooming out shrinks $\rho(l, z) \ll \rho_{\text{th}}$, driving $k_{\text{eff}} \to 1$: internal nodes solidify into an atomic capsule/chip that can be dragged or wired wholesale without accidental internal distortion. Zooming in pushes $\rho(l, z) > \rho_{\text{th}}$, restoring $k_{\text{eff}} \to k_s$ and smoothly unfreezing internal strokes and S-expression expressions for direct inspection and sculpting.

### 4.2 Five Immutable Loop Payloads $\mathcal{F}_{\text{ext}}$

Every Jordan loop may bind an immutable external/structured payload $\mathcal{F}_{\text{ext}}$ while obeying identical containment, winding, and wire-attachment rules:

1. **Text Loop**: Unicode string / typographic glyph strokes rendered inside $\mathcal{D}(l)$ and clipped by its winding holes.
2. **Image / Puppet-Warp Loop**: Raster texture bound to $\mathcal{D}(l)$ whose internal bone/cage strokes deform the mesh via rest-to-current ribbon interpolation.
3. **Audio Loop**: PCM waveform envelope rendered along the loop's span with a sweeping radial/arc-length playhead needle ($\gamma_{\text{needle}}$) synthesized by the Arc-Length DSP kernel.
4. **Video Loop**: Time-indexed frame stream controlled by playhead position or attached time wires.
5. **Pure Compute Loop (WAST / S-Expression)**: Stateless pure functional evaluator taking attached incoming wires (`in0`, `in1`, $\dots$) and environmental bindings (`t`, `len`, `speed`), computing a scalar/vector value and emitting explicit `EffectDelta` pulses.

---

## 5. Prototype Delta DAG & Modeless Co-Creation

To eliminate mode switching and blank-canvas paralysis:

- **Genesis Seed World ($\mathcal{U}_0 \neq \emptyset$)**: Every fresh session starts inside a living, running seed universe containing pre-wired physics chambers, audio needles, compute chips, and visual media loops ready to fork and remix.
- **Five Orthogonal Operators**:
  1. **Inject**: Freehand draw new double-buffered ribbon strokes ($d_0 > r_{\text{hit}}$). Fast straight strokes gain higher structural stiffness $k$; slow curved gestures keep low malleable stiffness; closing near the origin snaps into a Jordan loop.
  2. **Fork**: Press-and-hold ($\tau_{\text{hold}} \ge \tau_{\text{long}}$) on any prototype stroke or loop and drag outward to spawn a linked clone connected by a **Prototype Delta DAG** edge, preserving structural inheritance while permitting local divergence.
  3. **Morph**: Immediate hit-drag ($d_0 \le r_{\text{hit}}$, $\tau_{\text{hold}} < \tau_{\text{long}}$) sculpts control knots or shifts loops continuously under stiffness $k_{\text{eff}}(s \mid z)$.
  4. **Splice**: High-velocity cross-cut gesture ($v_{\text{peak}} \ge v_{\text{cut}}$) cleanly severs wires or splits strokes across the intersection; dragging endpoints onto another stroke welds an attachment ($\vdash$).
  5. **Collapse**: Deterministic AI-proposed **Ghost Strokes** (suggested closing loops, mirrored forks, attachment wires, or compute links rendered as translucent dashes) collapse from superposition into concrete strokes upon tap/click.

Because these five operators occupy disjoint regions of pointer kinematic phase space $(d_0, \tau_{\text{hold}}, v_{\text{peak}}, d_F)$, no toolbar mode switches are ever required.

---

## 6. Pure Functions, Algebraic Effects & Time-Corrected Position Verlet

### 6.1 Time-Corrected Position Verlet & XPBD (Zero Hidden Velocity)

Every dynamic stroke evolves solely from its two buffers $(\gamma_t, \gamma_{t-\Delta t})$:

$$\gamma_{t+\Delta t} = \gamma_t + (1 - d_{\text{env}})(\gamma_t - \gamma_{t-\Delta t})\frac{\Delta t}{\Delta t_{\text{prev}}} + \mathbf{a}_{\text{env}}\,\Delta t^2$$

followed by Extended Position-Based Dynamics (XPBD) projection passes enforcing segment rest lengths, bending stiffness scaled by $k_{\text{eff}}$, and attachment pins ($\gamma_a(\tau) \vdash s_b$). Because $\Delta \gamma = \gamma_t - \gamma_{t-\Delta t}$ is simultaneously the physical momentum and the rendered motion afterimage, physics and visualization are strictly identical.

### 6.2 Effect Monoid & Spatial Algebraic Effect Handlers

Pure compute loops never mutate global state directly. Instead, evaluation returns a value paired with commutative **`EffectDelta` monoid pulses**:

$$\mathcal{U}_{t+\Delta t} = \mathcal{U}_t \oplus \sum_i \delta_i$$

where $\delta_i \in \{\text{Impulse}, \text{SoundTrigger}, \text{ColorShift}, \text{FieldOverride}, \text{SpawnGhost}\}$. Each emitted $\delta_i$ bubbles outward along the containment tree $s \sqsubset l_1 \sqsubset l_2 \sqsubset \dots$:

- **Physics Environment Handlers** (*Gravity*, *Underwater Drag*, *Zero-G*): Supply $\mathbf{a}_{\text{env}}$ and damping $d_{\text{env}}$ to all enclosed strokes.
- **Audio Synthesizer Handlers**: Route `SoundTrigger` pulses and arc-length sweeps to the Web Audio DSP kernel.
- **Visual Sandbox Interceptor Handlers**: Catch sandbox-tagged deltas on the enclosing loop's boundary membrane as visible pulsing port knots—halted safely until a human taps the membrane to **Approve** or cross-cuts to **Reject**.

---

## 7. Minimal 5-Kernel Reference Architecture

mo2d v3.0 cleanly factors into five minimal deterministic kernels:

1. **Kernel 1 — Verlet-Delta Arrangement Store**: Stores double-buffered strokes, Prototype Delta DAG edges, winding domains, containment hierarchy, and attachment graph.
2. **Kernel 2 — Unified SDF Render Pipeline**: Single instanced/analytic capsule-SDF & quadratic Bézier pass rendering strokes, winding cutouts, afterimage streaks, containment halos, ghost strokes, and scale-modulated loop payloads.
3. **Kernel 3 — Pure WAST / S-Expr & Effect Monoid Reducer**: Parses and evaluates pure S-expressions attached to compute loops, reducing and routing `EffectDelta` pulses through enclosing spatial handler loops.
4. **Kernel 4 — XPBD Position-Based Curve Solver**: Deterministic sub-stepped Time-Corrected Position Verlet + stiffness-weighted distance, bending, and pin-attachment constraints.
5. **Kernel 5 — Arc-Length Audio DSP**: Translates stroke arc-length sweep coordinates and `SoundTrigger` monoid deltas into deterministic Web Audio synthesis.
