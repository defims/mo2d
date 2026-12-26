---
type: Design Document
title: "mo2d Technical Whitepaper v9.1: Five-Axiom Orthogonal Core, Multiverse Action Timelines & Constructively Verified Edition"
description: Constitutional v9.1 specification of mo2d built around Five Orthogonal Axioms — Pure 2D Curve Complex with shared-edge zero-gap coloring & bilateral Diffusion Curves, intrinsically acyclic SceneTree with orthogonal Clip & 4-state BlendMode, invisible Matter with composable LawfulLens, Multiverse ActionTimelines, first-class FrameSelector lines & 3D sphere dual-selector 180° fusion over unified SimplexWeights BlendSpace and acyclic SVF RK4 WarpDAG, tri-equal Op with Human-AI round-trip co-creation & Builder/Driver capability encapsulation, and a 100% constructive zero-sorry Lean 4.14.0 formal kernel (formal/Mo2dV9/) paired with numerical falsification gates.
tags: [whitepaper, v9.1, v9.0, orthogonal-core, five-axioms, lean4, formal-verification, curve-complex, shared-edge, diffusion-curves, scene-tree, blend-mode, lawful-lens, blend-space, simplex-weights, warp-dag, se2-ode-flow, stage3d, timeline-matter, multiverse-timeline, frame-selector, sparse-track, sphere-fusion, human-ai-cocreation, capabilities, builder-driver, semantic-zoom]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-25T15:11:37Z" }
sources:
  - id: vision-doc
    resource: /overview.md
    title: "This bundle: Product Overview, Vision & Highlights"
  - id: whitepaper-v8-doc
    resource: /archive/whitepapers/whitepaper-v8.md
    title: "This bundle: Whitepaper v8.1 (archived, superseded)"
---

**English** | [简体中文](whitepaper-v9.zh-CN.md)

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# mo2d Technical Whitepaper v9.1
## Five-Axiom Orthogonal Core, Multiverse Action Timelines & Constructively Verified Architecture

**Version:** `v9.1` (Five-Axiom Orthogonal Core · Multiverse Action Timeline & FrameSelector Revision · Lean 4 Constructively Verified Edition)  
**Formal Kernel:** `formal/Mo2dV9/` (`0 sorry`, `0 Classical.choice`, `0 custom axioms`, Lean 4.14.0)  
**Continuous Falsification Gate:** `verify/falsify_continuous.ts`

---

### Normative Statements (Owner Principles)

> 「时间轴是线，骨架是线，不需要使用多余的骨骼来映射时间线，直接用动作时间线映射一个帧选择器（也是线），选取动作时间线的帧及对应的权重来加权求和，因为帧选择器也是线所以一个左转右的帧选择器加上一个上转下的帧选择器，结合3d球形参考得出具体的帧和权重，融合成一个180度自由转头」  
> *English translation:* "Timelines are lines, skeletons are lines; there is no need to use redundant proxy bones to map timelines—map an action timeline directly to a frame selector (which is also a line) that selects frames and their corresponding weights for weighted summation. Because a frame selector is also a line, combining a left-to-right frame selector with a down-to-up frame selector alongside a 3D sphere reference derives exact frames and weights, fusing into a 180° free head turn."

> 「主时间线也是动作，只不过是默认动作，或者说全局动作，实际上是一个时间线分叉出来的多元宇宙。」  
> *English translation:* "The main timeline is also an action—merely the default or global action; in reality, it is a multiverse branching out from a single timeline."

---

### Abstract

Modern 2D interactive worlds—spanning complex vector illustration, real-time Live2D-class digital avatars, 2D animation pipelines, and AI-native games—suffer from a structural split. Legacy tools fragment state across incompatible silos (layer panels, triangle-mesh bone cages, black-box main timelines separated from action libraries, dummy proxy bones masquerading as UI sliders, and opaque scripts), while overly monolithic "everything-is-one-struct" architectures collapse orthogonal concerns (geometry, compositing hierarchy, clipping, physics walls, and 3D control rigs) into a single overloaded record that breaks under formal verification.

Following a machine-checked Lean 4.14.0 audit of v8.1 (historical `WhitepaperAudit.lean` in git history, uncovering 9 structural counterexamples across cyclic pointers, non-existent field inverses $\Pi^\dagger$, unbounded weight singularities, and Phase-2 multi-split drift)[^vision-doc][^whitepaper-v8-doc], **mo2d v9.1** anchors the entire engine around **Five Orthogonal Axioms**, unifying temporal animation, action blending, and 2.5D head-turn rigging into a single **Multiverse Action Timeline + First-Class `FrameSelector` Line** model:

1. **Axiom 1 — Pure 2D Curve Complex (`CurveComplex`)**: `Vertex` + `CurveEdge` + `Face` with oriented `HalfEdge` shared-edge coloring (zero-gap seams, T/Y-junctions), static strictly positive rational weights (`PosWeight > 0` closed under perspective homographies), unbounded additive log-radius (`rho`, guaranteeing $r = r_{\text{unit}} e^\rho > 0$), and unified per-point $(u, v)$ color fibers & bilateral Diffusion Curves `(leftColor, rightColor, softness)`.
2. **Axiom 2 — Intrinsically Acyclic `SceneTree`, `Clip` & `BlendMode`**: Inductive `SceneNode` making parent cycles unrepresentable by construction, orthogonal `clipFace : Option FaceId`, minimal 4-state `BlendMode` (`Normal | Multiply | Screen | Add`), and **Visual Monism without Ontological Conflation** via the `Visualizable` typeclass (curves, skeletons, timelines, frame selectors, and 3D reference spheres all project to 2D lines for humans and AI without conflating distinct algebraic domains).
3. **Axiom 3 — Invisible `Matter`, `LawfulLens`, Multiverse `ActionTimeline` + `FrameSelector` Lines, Unified `BlendSpace` & `WarpDAG`**: Replacing non-existent field inverses with composable **`LawfulLens M V`** (`GetPut`, `PutGet`, `PutPut`); elevating time into a **branching multiverse of `ActionTimeline`s** rooted at Frame 0 ($\mathcal{W}_0$) where the **Main Timeline is simply the default global action**; replacing legacy dummy proxy-bone action dials with first-class **`FrameSelector` lines** outputting `(frameTick, weight)` directly; composing orthogonal Horizontal + Vertical `FrameSelector` lines with `SphereRigMatter` into **180° free head turns** via weighted relative-delta superposition plus optional diagonal corrective anchors; unifying continuous pose blending and discrete topological switching under **`SimplexWeights k` (`BlendDomain`)** with 100% bit-exact anchor reproduction; and lowering all spatial deformation to a single 16-step RK4 $SE(2)$ Stationary Velocity Field (SVF) ODE flow ($\det(J) > 0$) along an acyclic **`WarpDAG`**.
4. **Axiom 4 — Tri-Equal `Op`, MVCC Co-Creation & Builder/Driver Capabilities**: Orthogonal `Deform` (Abelian snapshot-basis group), `Edit` (per-entity `topoEpoch`, descending multi-split confluence), and `Branch` (MVCC zero-pollution + 3-way checked merge, forming a structural dual to Axiom 3's live multiverse action superposition) enabling lossless Human↔AI round-trip co-creation (`Coalesce` into `SemanticDiff`, disjoint rebase commutativity, `human_protected_safety`) and strict **Builder vs. Driver ("Build the Car vs. Drive the Car")** asset encapsulation (`PublicInterface` + `Capability` gate with backward-compatible internal rig upgrades).
5. **Axiom 5 — Two-Tier Machine-Checked Completeness**: Layer A proves discrete algebraic, topological, temporal-selector, collaborative, and encapsulation invariants constructively in Lean 4.14.0 (`formal/Mo2dV9/`); Layer B falsifies continuous geometry, ODE Jacobians, canal-surface bounds, and harmonic depth numerically (`verify/falsify_continuous.ts`), stating exact validity domains and error bounds with full mathematical honesty.

---

### 1. First-Principles Foundation

#### 1.1 World as a Controlled Dynamical System
Every 2D animation, interactive avatar, and real-time game is a controlled state-transition system:

$$\mathcal{W}_{t+1} = \mathsf{Step}\big(\mathcal{W}_t,\; \Delta t,\; \mathcal{I}_t\big)$$

where $\mathcal{W}_t$ is the canonical world truth, $\Delta t$ is the time step, and $\mathcal{I}_t$ is the unified input stream from **three co-equal citizens**[^vision-doc]:
- **Human**: Direct canvas manipulation, expressive line sculpting, and artistic direction.
- **Code**: Deterministic 120Hz kinematics, constraints, multiverse action selectors, and gameplay rules.
- **AI**: Semantic layout, asynchronous artistic detail growth, iterative refinement, and direction.

All three emit operations against the exact same canonical truth layer—zero translation tables, zero hidden editor-only object graphs.

#### 1.2 Visual Monism vs. Ontological Orthogonality
A central architectural insight of v9.x is separating **how entities appear** from **what algebraic laws they obey**:

- **Visual Monism (`class Visualizable`)**: Everything in mo2d—character strokes, shared-edge color regions, skeletons, 3D reference spheres, 3D camera frustums, **action timelines**, and **`FrameSelector` lines**—projects cleanly into 2D visual lines on the stage. Humans see and manipulate lines directly; AI reads and writes structured line/port semantics directly.
- **Ontological Orthogonality**: Underneath the unified visual projection, geometry (`CurveComplex`), compositing hierarchy (`SceneTree`), high-dimensional driving & temporal systems (`Matter` / `ActionTimeline` / `FrameSelector`), and transactional history (`Op` / `Branch`) remain strictly decoupled types. Timelines and frame selectors appear as lines without polluting `CurveComplex` topology or overloading anatomical skeletons with dummy UI proxy bones.
- **Fractal Semantic Zoom (Progressive Expand / Collapse)**: Rather than exposing permanent multi-panel clutter—or a separate wrapper shell outside `SceneTree`—every `EncapsulatedAsset` lives natively as a `SceneNode` (`assetRef` + per-node `sealed`), and the stage expands/collapses along the inductive `SceneTree` (`World > Character > Head > Eye`) down to leaf `CurveComplex` anatomy and 3-level `ActionTimeline` / `WarpDAG` views via one uniform **Canvas-First "Double-Click Dive / `Esc` Collapse" + breadcrumb** interaction (see [RFC-004 §5](specs/04-cocreate-diff-and-asset-protocol.md)).
- **Single World Coordinate System (Infinite 2D Desk, Zero Separate UI Space)**: Do **not** invent a separate viewport/UI coordinate system for zooming. Artwork, 3D reference spheres, `ActionTimeline` rails, `FrameSelector` filmstrips, handles, and `WarpDAG` links all live in the **same world coordinate space** (`Scalar × Scalar` in `Visualizable.projectLines`). Camera pan/zoom transforms every element rigidly together with zero hybrid screen-pixel axis remapping; timelines are laid out relative to the focused node's world bounding box (never magic constants colliding with character geometry), and zoom strictly drives **semantic LOD** in place (collapsing to a clean 1D rail when zoomed far out, revealing filmstrip thumbnails and ticks when zoomed in).

---

### 2. Axiom 1 — Pure 2D Curve Complex (`CurveComplex`)

`formal/Mo2dV9/CurveComplex.lean` defines the sole geometric substrate as a planar 2D Curve Complex $\mathcal{C} = (V, E, F)$ free of layer trees, clipping flags, or editor privileges.

#### 2.1 Shared-Edge Coloring & Zero-Gap Seams
- **`Vertex`**: Dual-buffered $(x, y, \rho)$ and $(x_{\text{prev}}, y_{\text{prev}}, \rho_{\text{prev}})$ encoding Lagrangian momentum while naturally supporting T-junctions and Y-junctions.
- **`CurveEdge`**: Quadratic rational Bézier curve connecting `vStart → vEnd` through an interior control point `(ctrlX, ctrlY, ctrlRho)` with a static strictly positive rational weight `PosWeight` ($w = \text{posVal} + 1 > 0$) and per-edge `topoEpoch`.
- **`HalfEdge` & `Face`**: Every closed region (`Face`) references a non-empty cyclic chain of oriented `HalfEdge`s (`edgeId`, `forward`). Adjacent regions share the exact same `EdgeId` with opposite orientation (`he` and `he.flip`). Deforming any vertex or edge automatically moves both adjacent boundaries identically—guaranteeing **zero gaps and zero double-blended seams** (`shared_edge_deform_zero_gap`).

#### 2.2 Static `PosWeight > 0` & Unbounded Log-Radius `rho`
- **Log-Radius Parameterization**: Physical stroke half-width is decoded via $r = r_{\text{unit}} e^{\rho} > 0$. Because $\rho \in \mathbb{R}$ (fixed-point `Int` in the discrete kernel) is additive and unbounded, arbitrary Verlet impulses or drags can never produce a negative or zero-radius singularity.
- **Static Positive Rational Weight**: Rational weight $w > 0$ (`PosWeight.always_pos`) represents exact circular arcs/conics and remains strictly closed under perspective camera homographies (`Stage3DMatter`) without introducing spurious 2nd-order dynamics on $w$.

#### 2.3 Unified Gradient Brushstrokes & Bilateral Diffusion Curves
Every `CurveEdge` carries endpoint `BilateralColor` fibers `(left, right, softness)`:
- When `left = right`, the edge renders as a **single-pass smooth gradient brushstroke** with continuous $(u, v)$ longitudinal and transverse color/opacity modulation.
- When `left ≠ right`, the edge acts as a **Diffusion Curve** whose left and right colors diffuse harmonically across adjacent `Face` interiors (`FillStyle.diffusionHarmonic`), unifying cel-shading, painterly gradients, and crisp ink outlines inside one geometric primitive.

#### 2.4 Snapshot-Basis Abelian `Deform` Group
Vertex deformations operate relative to an explicit snapshot basis (`Vertex.deform`), supporting both gauge-covariant edits (`prevOnly = false`) and contravariant impulse edits (`prevOnly = true`). `CurveComplex.lean` proves exact identity (`deform_zero`), invertibility (`deform_inv`), commutativity (`deform_comm`), and lossless additive coalescing (`deform_coalesce`). Because `Deform` forms an exact Abelian group, parallel action timelines in Axiom 3 can record relative deltas from Frame 0 and superpose them cleanly without order artifacts.

#### 2.5 Single Mother-Curve Truth, View Bindings & `timeline_topo_invariant`
To support 3D-carrier apparent contours, partial interpenetration clipping, tearing, and mid-animation line appearances without introducing redundant curve species or fragile duplicate ("data-twin") curves, `CurveEdge` generalizes conceptually along two orthogonal axes (zero new axioms):

1. **Base Evaluator + Editable Residual**: Every contour remains an ordinary editable `CurveEdge`. Its base position may come from pure hand-drawn rest geometry, a 3D-carrier apparent contour (`N · V = 0`), or a surface-intersection seam (`Z_A = Z_B`), while artist sculpting layers on top as a covariant residual `δ` (with discrete re-binding only across aspect-graph cusp/occlusion singularities).
2. **Zero-Data-Twin Bindings**: Instead of duplicating vertices/control points when a curve is clipped or separated, a single canonical mother curve `c` serves multiple lightweight view bindings `(edgeId, sign ±, interval [t₀, t₁], localTransform T, residual δ, style)`:
   - **Partial interpenetration clipping**: Evaluates read-only parameter intervals `[0, t*]` and `[t*, 1]` (or directed half-edge references) against the carrier depth boundary—never mutating `CurveComplex` or bumping `topoEpoch`.
   - **Tearing & separation**: A tear itself is an editable mother curve `c`. While closed (`gap = 0`), adjacent faces bind `+c` and `-c` identically; once torn apart (`gap > 0`), separating pieces bind `T_L(c)` and `T_R(c)` with independent transforms, strokes, and optional asymmetric lip residuals `δ_L` / `δ_R`. Editing `c` updates both opposing tear lips simultaneously so jagged seams stay strictly complementary.
3. **Timeline Topology Invariance (`timeline_topo_invariant`) & Three-Way Line Classification**: Inside any `ActionTimeline` interval `[0, T]`, `CurveComplex` topology and `topoEpoch` remain strictly invariant—no mid-animation edge creation destroys $O(1)$ scrubbing or keyframe identity:
   - **Conditional feature lines** (nasal bridge, crease, mid-shot crack, "added" stroke at frame $t_k$): Stored in the canonical superset from Frame 0 and gated by a sparse `.heteromorphic` step track (`visible = false` on `[0, t_k)`, `true` on `[t_k, T]`). For a mid-animation cut across a filled `Face`, the region is pre-partitioned along shared edge `c` with matching fill and hidden stroke on `[0, t_k)` (visually seamless via `shared_edge_deform_zero_gap`) before revealing or separating at $t_k$.
   - **View-dependent contour/intersection curves**: Re-evaluated per frame from the 3D carrier (`N · V = 0` or `Z_A = Z_B`) without persisting duplicate topology.
   - **True structural edits**: Atomic `splitEdge` mutations belong strictly to the **Builder authoring domain** (advancing `topoEpoch` and updating the shared fixed topology across all timelines uniformly).

---

### 3. Axiom 2 — Intrinsically Acyclic `SceneTree`, `Clip` & `BlendMode`

`formal/Mo2dV9/SceneTree.lean` separates rendering order, visibility, clipping, and compositing from curve geometry.

#### 3.1 Acyclicity by Construction
`SceneNode` is an inductive algebraic tree (`children : List SceneNode`). Unlike flat `parentId` tables, parent cycles are **unrepresentable in the type system**—every traversal (`size`, `contains`, `setVisible`, `setBlend`, `setClip`, `collectSceneVisuals`) terminates structurally with zero runtime cycle-detection guards or recursion-fuel hacks.

#### 3.2 Orthogonal `Clip(FaceId)`, 4-State `BlendMode` & Per-Node Asset Boundary
Each `SceneNode` carries `visible : Bool`, `opacity : Nat`, minimal 4-state `blend : BlendMode` (**`Normal | Multiply | Screen | Add`**), orthogonal `clipFace : Option FaceId` referencing strictly a closed `Face`, `payload : DrawPayload` (`empty | edges | faces | matterVisual`), plus optional asset boundary metadata (`assetRef : Option AssetId`, `sealed : Bool`) enabling any `EncapsulatedAsset` to sit natively inside `SceneTree` with per-node read-only sealing. Toggling visibility, swapping blend modes, updating clip masks, or sealing a subtree are formally orthogonal (`setVisible_preserves_clip_blend`, `setBlend_preserves_clip`, `invisible_node_emits_empty`).

Crucially, `SceneNode` carries **zero parent-child spatial transform**:
- **Inside a shared `CurveComplex`**: adding per-node local transforms would assign conflicting coordinates to the same shared `CurveEdge` across adjacent `SceneNode`s—directly breaking `shared_edge_deform_zero_gap`—and would cause coordinate jumps whenever occlusion draw order changes.
- **Across independent `EncapsulatedAsset` boundaries**: relative placement frames (instancing, mirroring, and `Driver`-safe world positioning of sealed assets with isolated `privateComplex`) are genuinely required, but belong to **`WarpDAG` / spatial mounting anchors (Sockets)** rather than being baked into `SceneTree` parent-child edges (since an object's spatial parent need not match its compositing parent).

#### 3.3 Single Stylized Rendering Sink & Co-Sourced 2D/3D Lighting
Why does compositing a 3D character onto a painted 2D background look visibly pasted-on? Not because of 3D volume itself, but because two incompatible rendering pipelines emit mismatched edge frequencies, color ramps, and lighting coordinate frames. mo2d enforces a strict **Single Rendering Sink**:

1. **No Direct Carrier RGB**: A 3D carrier ($\Phi_{\text{3D}}$) may only emit unstyled geometric and lighting facts—projected contours $P$, effective surface normals $N_{\text{eff}}$ (artist-overridable in 2D), relative depth $Z$, and shared scene light vectors $L$—never final shaded RGB pixels.
2. **Classic 2D Lighting Trio Unified in One 2D Sink**: Rather than reinventing lighting from scratch, mo2d routes both 3D-carrier-assisted characters and hand-drawn 2D backgrounds through the same three proven building blocks inside one stylized sink:
   - **Surface orientation** → Simplified **proxy-sphere / 3D-carrier Normal Transfer** (eliminating high-frequency mesh creases for crisp, stable terminators);
   - **Cast shadows & bounce light** → **Analytic 2D visibility soft shadows / SDF** (with **Radiance Cascades** as the natural noise-free 2D global illumination extension);
   - **Final color & linework** → **Animation color-key Toon Ramp** (warm-lit / cool-shadow chromatic shifts instead of linear black darkening) unified with **MVC harmonic diffusion** and **`canal-surface` variable-width strokes**.
3. **Minimal 2.5D Background Semantics & Fine-Grained Occlusion**: Painted 2D backgrounds require only lightweight coarse planes/cylinders and normal hints to share the exact same light $L$ and ramp table with hero characters (no full 3D environment rebuild needed). For partial limb/cloth interpenetration beyond coarse `SceneNode` sorting, continuous carrier depth fields $Z(x, y)$ feed dynamic `clipFace` masks or soft fragment-depth arbitration without mutating `CurveComplex`.

---

### 4. Axiom 3 — Invisible `Matter`, `LawfulLens`, Multiverse `ActionTimeline`s, `FrameSelector` Lines, `BlendSpace` & `WarpDAG`

`formal/Mo2dV9/MatterLens.lean` resolves both the tension between high-dimensional driving systems and direct 2D line manipulation, and the fragmentation between main timelines, reusable actions, and multi-axis pose rigging.

#### 4.1 Composable `LawfulLens M V` (Replacing Non-Existent $\Pi^\dagger$)
When an invisible high-dimensional `Matter` state $M$ projects onto a lower-dimensional 2D visual control line $V$, no mathematical inverse $\Pi^\dagger : V \to M$ exists because $\dim(M) > \dim(V)$[^whitepaper-v8-doc]. mo2d replaces $\Pi^\dagger$ with a **Bidirectional `LawfulLens M V`** obeying `GetPut` ($\mathsf{put}(m, \mathsf{get}(m)) = m$), `PutGet` ($\mathsf{get}(\mathsf{put}(m, v)) = v$), and `PutPut` ($\mathsf{put}(\mathsf{put}(m, v_1), v_2) = \mathsf{put}(m, v_2)$), preserving unprojected orthogonal degrees of freedom cleanly. **`LawfulLens.compose`** proves hierarchical lenses compose into strictly lawful lenses.

#### 4.2 Multiverse Action Timelines (`ActionTimeline`) & First-Class `FrameSelector` Lines
Traditional 2D animation pipelines separate a single privileged "Main Timeline" from auxiliary "Actions", and force riggers to hijack skeleton bones as dummy UI dials that map bone angles to action frames and blindly sum unweighted Frame-0 deltas ($\sum_i (P_i(t_i) - P_0)$). mo2d v9.1 replaces this indirection with two unified primitives:

1. **Time as a Branching Multiverse (`ActionTimeline`)**:
   - Frame 0 ($\mathcal{W}_0$) is the canonical Rest Origin. Every timeline—left-to-right head turn, down-to-up tilt, blink, walk cycle, shot, **and the Main Timeline itself**—is the exact same ontological type: an **`ActionTimeline`** branching from Frame 0 (`parentOrigin = none`) or forking from a parent timeline point (`parentOrigin = some (parentId, forkTick)`).
   - **Main Timeline = Default Global Action**: The Main Timeline (`isMainDefault = true`) has zero privileged data structures; it is simply the default entry action whose selector binds to the global playback clock (`frame = t, weight = 1000`).
   - **Recursive Composition & Animation/Game Unification**: Because every timeline is an action, a walk action can drive breathing and head-turn actions, and a master sequence can scrub, retime, or reverse an entire shot as a child action. In animation mode, the global clock drives the default root action with $O(1)$ scrubbing; in game mode, state machines or player controllers act directly as top-level frame selectors over the exact same multiverse of actions.
   - **Temporal Paradox Guard**: Cross-timeline selector links are edges in **`WarpDAG`** (`warpDag_no_cycle`), statically forbidding circular timeline dependencies ($A \to B \to A$) and guaranteeing deterministic single-pass $O(1)$ evaluation.
   - **Duality with Axiom 4 MVCC `Branch`**: Axiom 4's `Branch` performs a **persistent 3-way merge** into committed history; Axiom 3's multiverse `ActionTimeline` performs **non-destructive live weighted superposition** across parallel timeline branches at evaluation time without mutating any branch.

2. **First-Class `FrameSelector` Lines (Zero Dummy Proxy Bones)**:
   - Timelines are lines, skeletons are lines, and **`FrameSelector`** is a first-class 2D control line (`Visualizable` + **`frameSelectorLens : LawfulLens FrameSelector (Nat × Nat)`**) mapping directly onto a target `ActionTimeline`'s **`FrameSelection = (frameTick, weight)`**.
   - **No Dummy Bones**: Riggers never pollute anatomical skeletons with fake slider bones merely to scrub an action. Anatomical skeleton angles remain free to drive a `FrameSelector` when physically meaningful (e.g., shoulder raise driving sleeve folds), but as one input source among many rather than a mandatory proxy.
   - **Explicit Weighting (`evalWeightedDelta`)**: Unlike unweighted raw delta summation, every `FrameSelector` outputs both the sampled frame $t_i$ and an explicit fixed-point weight $w_i \in [0, 1000]$:
     $$P = P_0 + \sum_i \frac{w_i}{1000}\,\Delta_i(t_i), \qquad \Delta_i(t_i) = P_i(t_i) - P_0$$
     `MatterLens.lean` constructively proves **`evalWeightedDelta_zero_weight`** (an inactive branch at $w = 0$ leaves Frame 0 bit-identically untouched) and **`evalWeightedDelta_full_weight`** (at $w = 1000$, a solo or default Main Timeline reproduces $P_0 + \Delta$ 100% bit-identically).

3. **Sparse Keyframe Tracks (`Track<τ>`) Inside `ActionTimeline`**:
   - Internally, an `ActionTimeline` stores only sparse delta functions `Track<τ> = (target: Address<τ>, keys: SortedMap<Tick, Key<τ>>)` addressing existing Axiom 1–3 targets (`CurveComplex` vertices/edges/colors, `SceneTree` visibility/opacity/clip/blend, and `Matter`/`PublicInterface` ports)—zero redundant track hierarchies and $O(\log K)$ storage over keyed channels only.
   - **Domain-Typed Algebra**: Continuous `.isomorphic` tracks interpolate smoothly via Bézier easing curves and superpose via `evalWeightedDelta`; discrete `.heteromorphic` tracks (such as `SceneNode.visible` for front/back 180° hemisphere handoffs, discrete expression/gesture swaps, and skeleton variant switches) are statically locked to Step / `oneHotSimplex` transitions, keeping continuous `opacity` strictly orthogonal to discrete `visible`.
   - **Tri-Equal Addressability & Media Boundary**: Every keyframe is directly addressable as `(timelineId, targetAddress, tick)` for canonical `Op` edits and per-key `HumanProtectionSet` pinning. While mathematically analogous to sampled functions like audio or video streams, `Track<τ>` represents live editable sparse world parameters inside `ActionTimeline`, strictly distinct from read-only external media blobs (`BitmapMatter` / audio).
   - **Three-Level Progressive Expansion**: On stage, an `ActionTimeline` defaults to a folded **Level 0** 1D rail (`Visualizable` + `FrameSelector`), expands on demand to **Level 1** (sparse keyed track list / Dope Sheet filtered to the current selection), and drills into **Level 2** (2D Bézier easing curve for `.isomorphic` tracks or discrete Step Bar for `.heteromorphic` tracks; see [RFC-003 §2.5](specs/03-matter-library-and-blendspace.md)).

#### 4.3 Dual-Selector + 3D Sphere Reference Fusion (`SphereSelectorFusion` → 180° Free Head Turn)
Because `FrameSelector`s are composable lines, orthogonal 1D action selectors fuse naturally with a 3D reference sphere (`SphereRigMatter`) to synthesize a full **180° free head turn** from minimal hand-drawn artwork:

- Author two orthogonal `ActionTimeline` branches from Frame 0 ($P_0$):
  - **Horizontal turn action $A_H(u)$** (`Left 90° ↔ Front 0° ↔ Right 90°`) mapped to Horizontal `FrameSelector` line $S_H$;
  - **Vertical tilt action $A_V(v)$** (`Down 90° ↔ Front 0° ↔ Up 90°`) mapped to Vertical `FrameSelector` line $S_V$.
- Couple both selectors to **`SphereRigMatter`** spherical angles $(\theta, \phi) \in [-90^\circ, +90^\circ]^2$, which projects spherical coordinates into coupled frame selections $(t_H(\theta), w_H(\theta, \phi))$ and $(t_V(\phi), w_V(\theta, \phi))$:

$$P(\theta, \phi) = P_0 + \frac{w_H(\theta, \phi)}{1000}\,\Delta_H\big(t_H(\theta)\big) + \frac{w_V(\theta, \phi)}{1000}\,\Delta_V\big(t_V(\phi)\big) + \sum_{k} \frac{w_k(\theta, \phi)}{1000}\,\Delta^{\text{corr}}_k$$

This formulation eliminates both classical failure modes simultaneously:
1. **No Convex-Blend Shrinkage**: Summing weighted relative deltas from $P_0$ rather than convexly averaging absolute coordinates avoids pulling 45° diagonal turns back toward the frontal pose.
2. **No Polar Overshoot + Exact Sculpted Diagonals**: On a 3D sphere, latitude circles contract by $\cos\phi$ toward the poles, so modulating horizontal delta weight via spherical geometry ($w_H \propto \cos\phi$) prevents high-pitch blow-up automatically. Whenever an artist sculpts a 45° diagonal pose directly on the canvas, the adjustment records cleanly as a local spherical corrective anchor $\Delta^{\text{corr}}_k$ (zero along the principal axes, peaking at the sculpted diagonal) with zero manual corrective bones.
3. **Machine-Checked Guarantees**: `MatterLens.lean` proves **`sphereDualSelector_axis_exact`** (100% bit-exact reproduction at rest Frame 0, along the pure horizontal equator, and along the pure vertical meridian) and **`sphereDualSelector_commute`** (order-independent Horizontal/Vertical superposition).
4. **Zero-New-Axiom Extension to Full 360°**: Extending from 180° to a full 360° turnaround requires no new primitives—simply close the horizontal `ActionTimeline` into a looping $S^1$ circle (`-180° ≡ +180°`), perform a `.heteromorphic` Front↔Back hemisphere handoff at the `±90°` profile seam (hiding inverted front features and exposing sculpted rear hair/nape/collar anatomy), and dynamically reorder `SceneTree` draw order by `Stage3DMatter` 3D camera depth ($z_{\text{cam}}$).
5. **Exactness Boundary & Verified Rigid $SO(3)$ Carrier $\oplus$ Covariant Artistic Residual (RFC-003 §2.3.1)**: Pure additive `evalSphereDualSelector` (`Δ_corr = 0`) reproduces exact principal axes but omits the non-commutative $SO(3)$ cross-term at oblique diagonal views (producing the exact error $\Delta_{\text{err}} = (0, \sin\beta(\sin\alpha\,x_0 + (1-\cos\alpha)\,z_0))$). Factoring out a rigid 3D carrier $\Phi(\theta,\phi)$ with closed-form least-squares depth lifting (`estZ`, falling back to `zRef`) and covariant residual transport $W_H(\phi)\delta_H + W_V(\theta)\delta_V$ eliminates singular `1 / weightCorr` back-solving, frees $\Delta_k^{\text{corr}}$ for artist diagonal sculpting, achieves zero error on rigid projections, and keeps non-rigid hand-drawn artwork exact on the axes and strictly bounded at diagonals (`‖P - Φ‖² ≤ 2(‖δ_H‖² + ‖δ_V‖²)`). All seven core theorems (`rotXYF_isometry`, `dual_angle_lift_exact`, `least_squares_depth_exact`, `carrier_exact_on_rigid_projections`, `carrier_interpolates_artistic_axes`, `carrier_diagonal_residual_bound_sq`, `naive_additive_exact_error`) are now **constructively proven in `formal/Mo2dV9/MatterLens.lean`** (`0 sorry`, `0 Classical.choice`) and interactively verified across live dual-timeline `OrthoView_H`/`OrthoView_V` fusion and a 121-point hemisphere sweep in **`showcase/exact_3d_proof`**.

#### 4.4 Unified `BlendSpace`: Continuous Simplex & Discrete One-Hot (`BlendDomain` + `topoEpoch`)
3D sphere head turns, cloth/page flips, mutually exclusive skeleton hot-swaps, and discrete expression/occlusion switches unify under **`SimplexWeights k`** ($\sum w_i = 1000$, $w_i \ge 0$) gated by **`BlendDomain k`** and per-entity **`topoEpoch`**:
- **`.isomorphic (weights : SimplexWeights k)`**: Smooth convex blending and weighted relative-delta superposition across parallel timelines sharing the same Frame-0 `topoEpoch` (vertices, Bézier handles, log-radius `rho`, bilateral colors).
- **`.heteromorphic (active : Fin k)`**: Disjoint topologies or structural transitions during a 180° turn (far-ear occlusion, nose silhouette flip, hair z-order swap, mutually exclusive skeleton hot-swaps, discrete hand/mouth swaps) statically restrict to **`oneHotSimplex active`**, preventing nonsensical vertex interpolation across mismatched graphs.

`MatterLens.lean` proves **`oneHotSimplex`** is always a valid simplex vertex and proves **`anchor_reproduction_exact`**: every hand-drawn anchor pose reproduces **100% bit-identically** with zero blending blur.

#### 4.5 Single Continuous Deformation Operator on Acyclic `WarpDAG`
All continuous spatial deformation lowers into one operator: a **16-step RK4 $SE(2)$ Stationary Velocity Field (SVF) ODE flow** with unwrapped angles ($\det(J) > 0$ globally across $[-210^\circ, +210^\circ]$). All `Matter`, `ActionTimeline`, and `FrameSelector` dependencies form an acyclic **`WarpDAG`** (`WarpDagAcyclic`, `warpDag_no_2cycle`, `warpDag_no_cycle`), ensuring single-pass deterministic evaluation.

#### 4.6 Standard `Matter` Library
- **`TimelineMatter` / `ActionTimeline` & `FrameSelector`**: Multiverse timeline branches rooted at Frame 0 (`timelineScrubLens`, `frameSelectorLens`) where the Main Timeline is the default global action; drives both $O(1)$ animation scrubbing and live game-mode action superposition with zero dummy proxy bones.
- **`SphereRigMatter`**: Reference 3D sphere rig (`sphereLens` projecting `(yaw, pitch)` while preserving `roll`), fusing orthogonal Horizontal + Vertical `FrameSelector` lines (`evalSphereDualSelector`) plus optional spherical diagonal corrective anchors into 180°/360° free turns.
- **`SkeletonMatter`**: FK/IK reference skeleton (`skeletonAnglesLens`, `skeletonVariantLens`) with mutually exclusive bone variants (`activeVariant : Fin n`) and capsule radii; may optionally feed joint angles into a `FrameSelector` without ever hosting dummy UI slider bones.
- **`Stage3DMatter`**: Reference 3D spatial camera and perspective projection stage driving true volumetric 3D effects (e.g., composing with `SphereRigMatter` and orthogonal Left↔Right + Down↔Up `ActionTimeline`s/`FrameSelector`s to synthesize genuine 3D head turns with perspective foreshortening, 3D relief protrusion, and depth occlusion, beyond flat 2.5D card parallax). `projectPositiveWeight_exact` proves near-plane clipping (`zNear < layerZ`) preserves `PosWeight > 0` and rational Bézier closure.
- **`ParticleMatter`**: Deterministic fixed-capacity particle pool outside `Op` logs.
- **`BitmapMatter`**: Read-only external image/PSD texture bound to a `Face` (`FillStyle.matterTexture`) deformed by the same `WarpDAG` SVF flow.
- **Optional Stateful `PhysicsStep`**: Secondary hair/cloth inertia and collision run in an explicit stateful simulation pass, honestly decoupled from $O(1)$ scrubbing via keyframe checkpoints or baking.

---

### 5. Axiom 4 — Tri-Equal `Op`, Human↔AI Co-Creation & Builder/Driver Capabilities

`formal/Mo2dV9/CoCreateAndCaps.lean` formalizes collaborative editing and role isolation:

#### 5.1 Three Orthogonal `Op` Classes
1. **`Deform`**: Continuous Abelian deltas on vertices or lawful lens ports (including `FrameSelector` handles).
2. **`Edit`**: Discrete topological edits guarded by per-entity **`topoEpoch`** and **descending multi-split confluence** (`descending_multi_split_exact`).
3. **`Branch`**: MVCC isolated candidate overlays (`Committed` + `Overlay_k`) with 3-way checked merge—the persistent transactional counterpart to Axiom 3's non-destructive live multiverse `ActionTimeline` superposition.

#### 5.2 Iterative Human↔AI Round-Trip Co-Creation
1. **Lossless Drag Coalescing (`coalesce_deform_exact`)**: Continuous human drag frames fold losslessly into a compact net `VertexDelta` (`SemanticDiff`) for AI understanding with bit-identical final state.
2. **Disjoint Automatic Rebase (`disjoint_human_ai_commute`)**: Disjoint human and AI edits strictly commute for zero-friction automatic rebase.
3. **Human-Protected Merge & Topology Guards (`human_protected_safety`, `versioned_merge_catches_split`)**: Human-protected entities can never be silently overwritten by AI merges; stale overlays targeting topology-mutated entities are deterministically rejected.

#### 5.3 `EncapsulatedAsset` as a `SceneNode` & Structural Scope (`Capability`)
`EncapsulatedAsset` separates private `CurveComplex` geometry and internal multiverse action timelines from stable named **`PublicInterface` (`List PortSpec`)** lens ports (such as `head.yaw`, `head.pitch`, or named `FrameSelector` ports), and attaches natively to `SceneTree` as a **`SceneNode`** (`assetRef`). Rather than imposing global UI mode toggles or manual "seal/unseal" switches, **permission boundaries emerge directly from `SceneTree` topology**: an externally referenced asset sits in the parent tree as a **port-bearing leaf `SceneNode`** (`assetRef` + empty `children: []`) that structurally cannot be dived into and exposes only its port control lines (`Capability::Driver`), whereas an owned asset is a **drillable branch `SceneNode`**—read-only port-driven from its parent (`World` or ancestor), editable strictly on the active current node once dived into (`Capability::Builder`), with child nodes requiring further diving (`Esc` pops back out one level at a time). Kernel capability isolation guarantees:
- **`driver_preserves_private_rig`**: No finite sequence of external/parent `driver` operations can ever mutate an asset's private `CurveComplex` or `publicPorts`.
- **`upgrade_preserves_driver_script`**: Upgrading any asset's internal geometry or internal action timelines (`v1 → v2`) while preserving `publicPorts` guarantees every parent composition (referencing it as a leaf) and external animation/gameplay script continues succeeding with zero errors.

#### 5.4 Two Production Co-Creation Workflows (3D Carrier × 2D Artistry)
Combining Axiom 3's verified `Carrier ⊕ Residual` decomposition with Axiom 2's Single Stylized Rendering Sink and Axiom 4's protected-keyframe co-creation unlocks two high-efficiency authoring pipelines with zero style seam:

1. **Workflow A — Reference 3D Character → Covariant 2D Artistic Overlay**: Existing 3D characters or proxy meshes serve purely as invisible rigid carriers $\Phi_{\text{3D}}$ supplying volume, depth ordering, 3D camera projection, and surface normals. Artists sculpt stylized 2D profiles, exaggerated silhouettes, and painterly strokes as covariant residuals $\delta_H / \delta_V$, rendered through the exact same 2D diffusion/brush sink as the background.
2. **Workflow B — Concept Sheet → Draft 3D / Exact H·V Timelines → Human-Protected Refinement**: Single-image-to-3D inference is mathematically under-constrained on occluded rear geometry and hair layers. Rather than treating generated 3D meshes as final pixels, AI-generated assets act strictly as **draft carriers** that bootstrap orthogonal `OrthoView_H` / `OrthoView_V` timelines and closed-form depth `ẑ`. Humans then refine linework, residuals $\delta$, and `.heteromorphic` handoffs through MVCC `Branch` previews and `HumanProtectionSet` keyframe pinning—giving AI structural leverage while keeping final artistic judgment firmly human-owned.

---

### 6. Axiom 5 — Two-Tier Machine-Checked Completeness

#### 6.1 Layer A — Constructive Lean 4.14.0 Kernel (`formal/Mo2dV9/`)
All 50+ core theorems across 6 modules in `formal/Mo2dV9/` are written in pure constructive Lean 4.14.0 (`0 sorryAx`, `0 Classical.choice`, `0 custom axioms`):

| Module | Machine-Checked Theorems | Guarantee |
|---|---|---|
| `CurveComplex.lean` | `PosWeight.always_pos`, `HalfEdge.flip_inv`, `Vertex.deform_zero`, `Vertex.deform_inv`, `Vertex.deform_comm`, `Vertex.deform_coalesce`, `shared_edge_deform_zero_gap` | Zero-gap shared-edge seams, strictly positive rational weights, Abelian lossless deform group |
| `SceneTree.lean` | `SceneNode.setVisible_preserves_clip_blend`, `SceneNode.setBlend_preserves_clip`, `invisible_node_emits_empty` | Intrinsically acyclic tree, orthogonal clip/blend/visibility, clean visual projection |
| `MatterLens.lean` | `LawfulLens.compose`, `oneHotSimplex`, `anchor_reproduction_exact`, `sphereLens`, `skeletonAnglesLens`, `skeletonVariantLens`, `stage3DCamPosLens`, `projectPositiveWeight_exact`, `timelineScrubLens`, `frameSelectorLens`, `evalWeightedDelta_zero_weight`, `evalWeightedDelta_full_weight`, `sphereDualSelector_axis_exact`, `sphereDualSelector_commute`, `warpDag_no_2cycle`, `rotXYF_isometry`, `dual_angle_lift_exact`, `least_squares_depth_exact`, `carrier_exact_on_rigid_projections`, `carrier_interpolates_artistic_axes`, `carrier_diagonal_residual_bound_sq`, `naive_additive_exact_error`, `heteromorphic_track_forces_step`, `evalStepKeys_before_first`, `evalStepKeys_closed_on_anchors` | Composable lawful lenses, unified continuous/discrete simplex with 100% anchor fidelity, near-plane projective closure, first-class `FrameSelector` lens & multiverse weighted-delta exactness, 3D sphere dual-selector axis fidelity & commutativity, acyclic `WarpDAG`, exact $SO(3)$ rigid carrier + closed-form `estZ` depth lifting + covariant residual bound + naive-additive error formula, discrete `.heteromorphic` sparse-track step semantics |
| `CoCreateAndCaps.lean` | `coalesce_deform_exact`, `disjoint_human_ai_commute`, `human_protected_safety`, `versioned_merge_catches_split`, `descending_multi_split_exact`, `driver_preserves_private_rig_step`, `driver_preserves_private_rig`, `upgrade_preserves_driver_script` | Lossless Human↔AI `SemanticDiff`, disjoint rebase, zero silent AI overwrite, descending split confluence, Builder/Driver isolation & upgrade safety |
| `WorldMachine.lean` | `warpDag_no_cycle`, `splitEdge_preserves_shared_seam`, `splitEdge_preserves_walk`, `worldStep_preserves_wf`, `worldRun_preserves_wf`, `worldStep_human_protected_safety`, `worldBranch_zero_pollution`, `worldBranch_merge_preserves_wf`, `worldDriver_preserves_rig`, `worldUpgrade_preserves_driver_script` | End-to-end unified `World` state machine: arbitrary-length $k \ge 1$ `WarpDAG` acyclicity (including cross-timeline selector graphs), shared-edge split preserving `StrictFaceClosed` & zero-gap seams, multi-step `WorldWellFormed` preservation, MVCC branch isolation & checked merge, full-world Builder/Driver isolation & upgrade safety |
| `V91Invariants.lean` | `binding_zero_gap_at_closed_seam`, `binding_shared_edge_single_id`, `binding_single_source_of_truth`, `timeline_step_preserves_topo`, `timeline_topo_invariant`, `timeline_heteromorphic_step_preserves_protected_kf`, `single_sink_no_direct_carrier_rgb` | Single mother-curve view bindings & complementary tear lips with zero data-twin drift, timeline-domain topology & `topoEpoch` invariance across `.heteromorphic` step visibility switches, type-level carrier isolation through the unified 2D stylized sink |

#### 6.2 Layer B — Continuous Numerical Falsification Gate (`verify/falsify_continuous.ts`)
Automated numerical verification guards SVF RK4 ODE flow ($\min \det(J) > 0$ across $[-210^\circ, +210^\circ]$), canal-surface validity ($|dr/ds| < 1$), MVC harmonic interior smoothness, and explicitly documents bounded-error GPU folding / dissipative XPBD runtime stages.

#### 6.3 Explicit Architectural Non-Goals
- **No Arbitrary Side-Effect Host Scripting**: All automation uses pure typed `Matter` / `FrameSelector` evaluators or `AssetOp` ports.
- **No Dummy Proxy Bones for Action Control**: Action scrubbing and multi-axis pose fusion are modeled natively via `ActionTimeline` + `FrameSelector` lines, never by polluting anatomical `SkeletonMatter` hierarchies.
- **No Direct 3D-Carrier RGB Compositing**: 3D reference carriers never bypass the unified 2D stylized rendering sink.
- **Heavy Post-Process Filters as Optional Render Extensions**: Bloom, Gaussian blur, and chromatic aberration live strictly outside the core geometric truth layer.

#### 6.4 Promoted v9.1 Formal Invariants (*Machine-Checked in `formal/Mo2dV9/V91Invariants.lean`*)
The three architectural invariants introduced by §2.5 and §3.3 are now constructively machine-checked in Lean 4.14.0 (`0 sorryAx`, `0 Classical.choice`, `0 custom axioms`) and mirrored by TS/Rust runtime gates (`verify:v91`, `gate_v91_invariants`):
- **`binding_single_source_of_truth`**: Editing a canonical mother curve `c` preserves zero gap across `+c / -c` shared bindings and keeps opposing separated tear lips `T_L(c) / T_R(c)` strictly complementary (`L + R = 2c`) without data-twin drift.
- **`timeline_topo_invariant`**: Inside any `ActionTimeline` `[0, T]`, conditional `.heteromorphic` visibility toggles and port scrubs never alter `CurveComplex`, advance `topoEpoch`, or invalidate protected keyframes.
- **`single_sink_no_direct_carrier_rgb`**: Type-level isolation guaranteeing that carrier channels `(P, N_eff, Z, L)` carry no `ColorRGBA` fields and can only reach final output through `evalSingleStylizedSink` (preserving ink alpha and quantizing lighting strictly through `celTerminator`).
