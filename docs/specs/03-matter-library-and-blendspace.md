---
type: Design Document
title: "RFC-003 (v9.1): Standard Matter Library, Composable LawfulLens, Multiverse ActionTimelines, FrameSelector Lines, Unified BlendSpace & Starter Assets"
description: Normative specification for mo2d v9.1 Axiom 3 — invisible high-dimensional Matter modules (Multiverse ActionTimeline & FrameSelector lines, SphereRig dual-selector 180° fusion, Skeleton, Stage3D, Particle, Bitmap, decoupled PhysicsStep), bidirectional LawfulLens composition, unified SimplexWeights BlendSpace, acyclic WarpDAG, and the 8 canonical @std/* EncapsulatedAsset starter presets.
tags: [rfc-003, v9.1, v9.0, matter, lawful-lens, blend-space, simplex-weights, sphere-rig, sphere-fusion, skeleton, stage3d, timeline, multiverse-timeline, frame-selector, physics-step, standard-library, encapsulated-asset]
status: stable
generated: { by: zcode-agent/gemini-helium, at: "2026-12-25T09:27:47Z" }
sources:
  - id: whitepaper-v9
    resource: /whitepaper-v9.md
    title: "This bundle: Technical Whitepaper v9.1"
  - id: rfc-001
    resource: /specs/01-curve-complex-and-scene-layout.md
    title: "This bundle: RFC-001 (v9.0)"
  - id: rfc-004
    resource: /specs/04-cocreate-diff-and-asset-protocol.md
    title: "This bundle: RFC-004 (v9.0)"
---

**English** | [简体中文](03-matter-library-and-blendspace.zh-CN.md)

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# RFC-003 (v9.1): Standard `Matter` Library, Multiverse `ActionTimeline`s, `FrameSelector` Lines & Unified `BlendSpace`

**Status:** Normative (`v9.1`) | **Formal Mirror:** `formal/Mo2dV9/{MatterLens,WorldMachine}.lean`[^whitepaper-v9][^rfc-001]

---

## 1. Bidirectional `LawfulLens M V` (Replacing Non-Existent $\Pi^\dagger$)

Because an invisible high-dimensional `Matter` state $M$ has strictly more degrees of freedom than its 2D visual control lines $V$ ($\dim(M) > \dim(V)$), no general inverse $\Pi^\dagger : V \to M$ exists. Instead, every interactive projection in mo2d implements a **`LawfulLens M V`**:

- `get : M → V` projects `Matter` state into 2D visual handles (`Visualizable`).
- `put : M → V → M` writes dragged 2D handle values back into $M$ while strictly preserving unprojected orthogonal dimensions.
- **Three Putback Laws** (proven in `MatterLens.lean`):
  1. `GetPut`: $\mathsf{put}(m, \mathsf{get}(m)) = m$
  2. `PutGet`: $\mathsf{get}(\mathsf{put}(m, v)) = v$
  3. `PutPut`: $\mathsf{put}(\mathsf{put}(m, v_1), v_2) = \mathsf{put}(m, v_2)$
- **Hierarchical Composition (`LawfulLens.compose`)**: `Stage3DMatter → CharacterRig → SphereRigMatter → FrameSelector` composes into a single lawful lens with zero drift.

---

## 2. Multiverse `ActionTimeline`s, First-Class `FrameSelector` Lines & 3D Sphere Dual-Selector Fusion

### 2.1 Time as a Branching Multiverse (`ActionTimeline`)
- **Single Temporal Primitive**: Every animation clip, pose sweep, shot, and the **Main Timeline** itself share the exact same type `ActionTimeline` (`id`, `parentOrigin : Option (TimelineId × Nat)`, `isMainDefault : Bool`, `duration`, `looping`, `topoEpoch`), branching from the shared Frame-0 rest universe ($\mathcal{W}_0$) or a parent branch point.
- **Main Timeline = Default Global Action**: The Main Timeline (`isMainDefault = true`) has zero special-case data structures—it is simply the default root action whose frame selector binds to the global playback clock (`frameTick = t`, `weight = 1000`).
- **Recursive Nesting & Acyclicity**: Any `ActionTimeline` may keyframe `FrameSelector`s targeting other `ActionTimeline`s (actions driving actions, shots embedded in master sequences). Every cross-timeline link registers in `WarpDAG` (`warpDag_no_cycle`), statically preventing temporal cycles.
- **Duality with Axiom 4 MVCC `Branch`**: MVCC `Branch` commits persistent 3-way merges into history; multiverse `ActionTimeline`s perform **non-destructive live weighted superposition** at evaluation time.

### 2.2 First-Class `FrameSelector` Lines (Zero Dummy UI Proxy Bones)
- **`FrameSelector`**: A first-class 2D control line and non-owning reference container (`Visualizable` + **`frameSelectorLens : LawfulLens FrameSelector (Nat × Nat)`**) directly projecting and updating the primary `(frameTick, weight)` pair while preserving `[minTick, maxTick]` and `targetTimeline`. A single `FrameSelector` can hold one or more parallel **`FrameSelectorEntry`** reference slots `(timelineId, frameTick, weight, minTick?, maxTick?)`—supporting many-to-many sampling across autonomous `ActionTimeline`s without seizing timeline ownership, with every slot edge registered in `WarpDAG` acyclicity checks (`warpDag_no_cycle`).
- **No Dummy UI Proxy Bones**: Riggers never insert fake UI slider bones into anatomical `SkeletonMatter` rigs to scrub actions. Anatomical joint angles may optionally feed a `FrameSelector`, on equal footing with 2D handle lines, 3D spheres, and gameplay state machines.
- **Weighted Relative-Delta Evaluation (`evalWeightedDelta`)**:
  $$P = P_0 + \sum_i \frac{w_i}{1000}\,\Delta_i(t_i), \qquad \Delta_i(t_i) = P_i(t_i) - P_0$$
  Proven invariants in `MatterLens.lean`: `evalWeightedDelta_zero_weight` (inactive branch $w = 0$ leaves Frame 0 untouched) and `evalWeightedDelta_full_weight` ($w = 1000$ reproduces `restVal + delta` 100% bit-identically).

### 2.3 Composing Orthogonal Selectors + `SphereRigMatter` → 180° Free Head Turn
- Pair two orthogonal `ActionTimeline`s branching from Frame 0 ($P_0$): Horizontal turn $A_H$ (`Left ↔ Front ↔ Right`) mapped to `FrameSelector` $S_H$, and Vertical tilt $A_V$ (`Down ↔ Front ↔ Up`) mapped to `FrameSelector` $S_V$.
- Bind $S_H$ and $S_V$ to `SphereRigMatter` $(\theta, \phi)$ to evaluate **`evalSphereDualSelector`**:
  $$P(\theta, \phi) = P_0 + \frac{w_H(\theta,\phi)}{1000}\,\Delta_H\big(t_H(\theta)\big) + \frac{w_V(\theta,\phi)}{1000}\,\Delta_V\big(t_V(\phi)\big) + \sum_k \frac{w_k(\theta,\phi)}{1000}\,\Delta_k^{\text{corr}}$$
  where spherical latitude contraction ($w_H \propto \cos\phi$) prevents high-pitch polar overshoot, relative-delta summation prevents 45° frontal shrinkage, and artist-sculpted diagonal adjustments record automatically as local corrective deltas $\Delta_k^{\text{corr}}$ (zero on the principal axes).
- **Proven Invariants**: `sphereDualSelector_axis_exact` (100% bit-exact rest Frame 0, horizontal equator, and vertical meridian reproduction) and `sphereDualSelector_commute` (order-independent Horizontal/Vertical fusion).
- **Full 360° Extension**: Setting $A_H$ to `looping = true` ($S^1$: `-180° ≡ +180°`), switching Front/Back complexes across the `±90°` profile seam via `.heteromorphic`, and sorting `SceneTree` layers by `Stage3DMatter` 3D depth $z_{\text{cam}}$ yields seamless 360° turnarounds with zero new primitives.

#### 2.3.1 Exactness Boundary: Rigid $SO(3)$ Carrier $\oplus$ Covariant Artistic Residual
- **Limitation of Pure 2D Additive Fusion**: With `Δ_corr = 0`, `evalSphereDualSelector` (`w_H = cos φ, w_V = 1`) is a modulated 2D additive blend—even when $A_H$ and $A_V$ are exact 3D projections, diagonal views $(\theta, \phi)$ omit the non-commutative $SO(3)$ cross-term $X_0\sin\theta\sin\phi$. Back-solving `dCorr` via division by `weightCorr` would consume the artist's 45° fix slot and amplify rounding noise near the principal axes.
- **Singularity-Free Orthogonal Decomposition**: Factor each vertex into a **rigid 3D carrier** $\Phi(\theta, \phi)$ plus **covariantly transported artistic residuals**, keeping the artist's $\Delta_k^{\text{corr}}$ slot free:
  $$P(\theta, \phi) = \Phi(\theta, \phi) + W_H(\phi)\,\delta_H(\theta) + W_V(\theta)\,\delta_V(\phi) + \sum_k \frac{w_k(\theta,\phi)}{1000}\,\Delta_k^{\text{corr}}$$
  where $\delta_H(\theta) = P_H(\theta) - \Phi(\theta, 0)$, $\delta_V(\phi) = P_V(\phi) - \Phi(0, \phi)$, $W_H(\phi) = \operatorname{diag}(1, \cos\phi)$, and $W_V(\theta) = \operatorname{diag}(\cos\theta, 1)$.
  1. **Closed-form depth lifting (`estZ`)**: From non-degenerate H/V timeline samples (orthographic case shown; perspective `Stage3DMatter` with camera distance $d$ remains linear in $Z_0$), recover the unique least-squares depth:
     $$\hat{z} = \frac{\sum_k \sin\alpha_k \bigl(x_H(\alpha_k) - x_0\cos\alpha_k\bigr) - \sum_m \sin\beta_m \bigl(y_V(\beta_m) - y_0\cos\beta_m\bigr)}{\sum_k \sin^2\alpha_k + \sum_m \sin^2\beta_m}$$
     falling back deterministically to the reference sphere prior `zRef` when the denominator is `0`.
  2. **Key properties**: (a) **Exact 3D on rigid inputs** ($\delta_H = \delta_V = 0 \implies P \equiv \Phi$ at all $(\theta, \phi)$); (b) **Exact axis fidelity on non-rigid art** ($P(\theta, 0) = P_H(\theta)$, $P(0, \phi) = P_V(\phi)$); (c) **Bounded diagonal deviation** ($\|P - \Phi\|^2 \le 2(\|\delta_H\|^2 + \|\delta_V\|^2)$, independent of object radius $\|P_0\|$); (d) **Full backward compatibility** (degenerates identically to `evalSphereDualSelector` when $\Phi \equiv P_0, W_H = W_V = I$); (e) **No `1 / weightCorr` singularity**.
  3. **Pure-2D custom 3D references & cross-proportion retargeting**: Artists define custom `zRef` frames strictly in 2D via dual-view sketching (front `0°` + side `90°`), axis + profile revolution, or multi-angle hull blockouts. Adapting an adult motion reference to a child/chibi rig transfers dimensionless unit directions/angles onto the target's own bone lengths, scales root translation by lower-limb ratio $\kappa_{\text{leg}}$, and enforces contact frames (feet, clap, face touch) as high-priority constraints.
  4. **Formalization & runtime status**: `formal/Mo2dV9/MatterLens.lean` constructively proves both `sphereDualSelector_axis_exact`/`sphereDualSelector_commute` and the carrier + covariant residual theorems (`rotXYF_isometry`, `dual_angle_lift_exact`, `least_squares_depth_exact`, `carrier_exact_on_rigid_projections`, `carrier_interpolates_artistic_axes`, `carrier_diagonal_residual_bound_sq`, `naive_additive_exact_error`) on **Lean 4.14.0** with zero `sorry`, zero `Classical.choice`, and zero custom axioms, mirrored in `crates/mo2d-core/src/matter_lens.rs`, `packages/mo2d-ts/src/{matter_lens,unified_stage}.ts`, and the interactive `showcase/exact_3d_proof` stage.

### 2.4 Timeline Planning Guidelines: Single Timeline vs. Parallel Timelines
Because each `FrameSelector` samples exactly one continuous cursor `(frameTick, weight)` per `ActionTimeline`, while multiple timelines combine through abelian weighted-delta superposition (`evalWeightedDelta`), deciding what belongs on one timeline versus separate parallel timelines follows one rule of thumb: **opposites share one line, concurrent degrees of freedom split into parallel lines, continuous spaces stay manifolds, heteromorphic swaps use one-hot switches, composite acts drive selectors, and inertia belongs in physics.**

1. **Two Litmus Tests (Merge vs. Split)**:
   - **Co-occurrence Test**: *Can these two states happen simultaneously (even at 50% each)?* If yes (e.g., head turn + pitch, smile + blink, breathing + speaking), they **must** live on separate parallel timelines.
   - **Scrub-Path Test**: *When scrubbing linearly from pose A to pose B, is every intermediate frame a valid physical/anatomical path?* If yes (e.g., left 90° → front 0° → right 90°), they belong on the same timeline. If not (e.g., closed mouth `M` → rounded `O` passing through spread `I`), the states are either a higher-dimensional manifold or a discrete set—do not pack them onto one 1D track.
2. **Belongs on ONE Timeline (3 Patterns)**:
   - **Opposing poles or closed circle of one degree of freedom (`[-1, 1]` or `S^1`)**: e.g., `Left ↔ Front(0) ↔ Right` (or looping `HeadTurn_360`), `Down ↔ Neutral ↔ Up`, `Frown ↔ Neutral ↔ Smile`, `Round(U) ↔ Neutral ↔ Spread(I)`. Splitting opposing poles into separate timelines risks simultaneous activation cancelling or tearing geometry and breaks tangent continuity across neutral.
   - **Causal phase chains**: ordered time cycles whose sequence cannot be reversed (e.g., `anticipation → jump → apex → landing`, `Walk_Cycle`, or a storyboard shot).
   - **Co-axial heteromorphic handoffs**: front and back hemispheres during a 360° head turn share one continuous azimuth parameter $\theta \in S^1$, switching visibility/topology via `.heteromorphic` at `±90°` along that same looping timeline.
3. **MUST NOT Share One Timeline (4 Anti-Patterns)**:
   - **Bundling concurrent organs/moods**: packing `Smile / Surprise / Tsundere / Blink` into one `Expression_Set` forces mutual exclusion (cannot smile while blinking) and triggers $N \times M$ pose blowup instead of $N + M$ orthogonal bases.
   - **Flattening 2D/multi-D spaces into a 1D sprite-sheet**: placing `M / A / I / U / E / O` sequentially at ticks `0..1000` causes non-adjacent transitions (`A → O`) to sweep through unrelated visemes. Decompose continuous vowel spaces into **2 orthogonal lines** (`Jaw_Open` + `Lip_Shape`), or use `.heteromorphic` (`oneHotSimplex`) for genuinely discrete topology swaps (hand gestures, multi-skeleton rigs).
   - **Mixing diagonal cross-coupling fixes into principal-axis lines**: sculpting a 45° oblique fix into Frame 0 or a horizontal-turn line violates `sphereDualSelector_axis_exact`; store diagonal residuals strictly in local corrective anchors $\Delta_k^{\text{corr}}$ (zero on principal axes).
   - **Baking velocity-dependent secondary motion into pose lines**: a pose timeline only knows position $\theta$, never velocity $\dot{\theta}$. Hair/cloth drag drawn into a head-turn timeline bends the wrong way when reversing direction; delegate inertia and rebound to `PhysicsStepMatter`.
4. **Five-Step Asset Planning Checklist**:
   1. **Anchor Frame 0 ($\mathcal{W}_0$)**: choose a strictly neutral, symmetric rest pose as the shared `CurveComplex` origin.
   2. **Decompose atomic base lines**: create 1D continuous `ActionTimeline`s per orthogonal anatomical/physical DOF (`parentOrigin: [Main, 0]`).
   3. **Mark heteromorphic seams & oblique fixes**: declare `.heteromorphic` switches across `topoEpoch`/visibility boundaries and isolate 45° residuals in $\Delta_k^{\text{corr}}$.
   4. **Layer composite & `Main` timelines**: build higher-level clips and the single root `Main` (`isMainDefault = true`) that keyframe lower `FrameSelector`s over acyclic `WarpDAG` edges without duplicating vertex edits.
   5. **Decouple physics & seal `PublicInterface`**: route inertia through `PhysicsStepMatter`, and expose ergonomic preset ports (e.g., viseme or mood selectors) on `EncapsulatedAsset` mapped internally to the orthogonal base selectors.

### 2.5 Sparse Keyframe Tracks (`Track<τ>`) & Three-Level `ActionTimeline` Expansion
While an `ActionTimeline` defines *which* parallel action or degree of freedom is evaluated, human artists and AI still require per-target keyframe editing for temporal overlap (follow-through staggering across body parts), bespoke easing curves, discrete visibility switches, and fine-grained `HumanProtectionSet` locks. Rather than adding a new axiom or hard-coding dozens of bespoke track types, mo2d defines **one generic sparse keyframe function** inside every `ActionTimeline`:

$$\text{Track}\langle\tau\rangle = \bigl(\text{target}: \text{Address}\langle\tau\rangle,\; \text{keys}: \text{SortedMap}\langle\text{Tick},\; \text{Key}\langle\tau\rangle\rangle\bigr)$$

1. **Zero-Redundancy Target Addressing (Reusing Axioms 1–3)**:
   - **Axiom 1 (`CurveComplex`)**: relative deltas on vertices `(dx, dy, drho)`, Bézier handles, and bilateral edge colors (strictly guarded by `topoEpoch`).
   - **Axiom 2 (`SceneTree`)**: `visible : Bool`, `opacity : 0..1000`, `blend : BlendMode`, `clipFace`, and sibling draw order.
   - **Axiom 3 (`Matter` / `PublicInterface`)**: downstream `FrameSelector(frameTick, weight)`, `SphereRig(yaw, pitch, roll)`, `Skeleton` joint angles/variants, `Stage3D` camera parameters, and named `EncapsulatedAsset` ports.
   - Tracks are **strictly sparse**: only targets actually keyed by human or AI materialize entries; unkeyed targets remain at zero delta relative to Frame 0 ($\mathcal{W}_0$) with $O(\log K)$ lookup and exact `(timelineId, targetAddress, tick)` addressability for undoable `Op` and `HumanProtectionSet` locks.
2. **Domain-Typed Algebra (Continuous `.isomorphic` vs. Discrete `.heteromorphic`)**:
   - **Continuous tracks** (`Δpos`, `rho`, bilateral color, `SceneNode.opacity`, `FrameSelector`, continuous ports): interpolate smoothly via linear or 2D Bézier easing curves and combine across parallel `ActionTimeline`s via abelian weighted relative-delta superposition (`evalWeightedDelta`).
   - **Discrete tracks** (`SceneNode.visible`, Front↔Back hemisphere handoffs, discrete hand/viseme swaps, mutually exclusive skeleton variants, `Fin k` ports): statically locked to **Step** transitions (`.heteromorphic` / `oneHotSimplex`), forbidding interpolation or cross-timeline linear mixing. Smooth fade-in/out uses `SceneNode.opacity`, staying strictly orthogonal to `SceneNode.visible` (`invisible_node_emits_empty`).
3. **Homology & Boundary vs. External Media (`BitmapMatter` / Audio)**:
   - Mathematically, a track ($u \mapsto \text{Value}$) is homologous to a 1D lookup table (LUT) or audio signal ($t \mapsto \text{Sample}$) and a 2D image ($(u,v) \mapsto \text{RGBA}$).
   - Ontologically, however, external images (`BitmapMatter`) and audio are **read-only densely sampled blobs** outside the `Op` history, whereas `Track<τ>` is **editable, `Op`-versioned, `topoEpoch`-guarded sparse delta truth over $\mathcal{W}_0$** sampled by arbitrary 1D parameters (clock, `FrameSelector`, `SphereRig`, skeleton angle, or game state).
4. **Three-Level Progressive Expansion of an `ActionTimeline`** (see RFC-004 §5):
   - **Level 0 (Folded / Canvas-First)**: a single 1D rail + playhead + `FrameSelector` line on canvas; dragging geometry or handles automatically keys `(activeTimeline, targetAddress, tick)` through `LawfulLens` with zero track-panel clutter.
   - **Level 1 (Sparse Track List / Dope Sheet)**: expands only targets keyed inside that timeline, grouped by **Drivers (`Matter`/Ports)**, **Compositing (`SceneTree`)**, and **Geometry (`CurveComplex`)**, enabling temporal staggering (overlap), keyframe copy/delete, and per-key `HumanProtectionSet` pinning.
   - **Level 2 (Per-Track Value View)**: expands a continuous `.isomorphic` track into a draggable **2D Bézier easing curve** (`tick → value`, itself `Visualizable` as a 2D line), or expands a discrete `.heteromorphic` track (such as `visible`) into a **Step Bar** exposing only switch ticks and discrete states.

---

## 3. Unified `BlendSpace`: `SimplexWeights k` & `BlendDomain k`

Continuous pose interpolation and discrete topological switching share one type-safe simplex algebra gated by per-entity `topoEpoch`:

- **`SimplexWeights k`**: Fixed-point weights $w_i \in \mathbb{N}$ satisfying $\sum_{i=0}^{k-1} w_i = 1000$.
- **`BlendDomain k`**:
  - **`.isomorphic (weights : SimplexWeights k)`**: Smooth convex blending and weighted relative-delta superposition across topologically identical poses/timelines sharing Frame-0 `topoEpoch` (3D head yaw/pitch actions, facial expression morphs, diagonal corrective deltas).
  - **`.heteromorphic (active : Fin k)`**: Disjoint topologies and structural switches during a 180° turn (far-ear occlusion, nose silhouette flip, hair z-order swap, front/back flips, mutually exclusive skeleton variants, discrete hand/mouth swaps) are statically restricted to **`oneHotSimplex active`**, forbidding nonsensical vertex interpolation across mismatched graphs.
- **100% Exact Anchor Fidelity (`anchor_reproduction_exact`)**: At every artist-drawn anchor pose (`oneHotSimplex active`), evaluation reproduces the anchor bit-identically with zero smoothing blur.

---

## 4. Acyclic `WarpDAG`

All `Matter`, `ActionTimeline`, and `FrameSelector` drivers register explicit directed dependency edges `(src_matter -> dst_target)` in `WarpDAG`:
- Acyclicity is enforced for **arbitrary cycle lengths $k \ge 1$** (`warpDag_no_cycle` in `WorldMachine.lean`).
- Evaluation executes in a single deterministic topological pass, lowering every spatial deformation into the unified 16-step RK4 $SE(2)$ SVF ODE flow (RFC-002).

---

## 5. Standard `Matter` Library

mo2d v9.1 provides seven orthogonal standard `Matter` modules (explicitly excluding arbitrary stateful host scripting and dummy proxy-bone action dials):

| Matter | State & `LawfulLens` | Visual Projection (`Visualizable`) | Core Invariants |
|---|---|---|---|
| **`TimelineMatter` / `ActionTimeline` & `FrameSelector`** | Multiverse timeline branches from Frame 0 (Main Timeline = default global action) + first-class `FrameSelector` lines (`timelineScrubLens`, `frameSelectorLens`) | On-canvas timeline tracks, playhead lines & direct `FrameSelector` rail/dial lines | **$O(1)$ random-access scrubbing** in animation mode; live weighted superposition (`evalWeightedDelta_zero_weight`, `evalWeightedDelta_full_weight`) in game & rig modes; `WarpDAG` cycle-free nesting |
| **`SphereRigMatter`** | `(yaw, pitch, roll)` + dual Horizontal/Vertical `FrameSelector` fusion (`evalSphereDualSelector`) + `BlendDomain` anchors; `sphereLens` projects `(yaw, pitch)` preserving `roll` | Loomis head meridians/equator & 2D compass ring | 180°/360° free head & torso turn; `sphereDualSelector_axis_exact`, `sphereDualSelector_commute`, 100% exact anchor poses |
| **`SkeletonMatter`** | Joint angles, bone lengths, capsule falloff radii, `activeVariant : Fin n`; `skeletonAnglesLens`, `skeletonVariantLens` | Bone sticks + capsule influence rings | Mutually exclusive multi-skeleton hot-swap via `.heteromorphic`; zero candy-wrapper collapse via RK4 SVF; pure anatomical rigs free of dummy slider bones |
| **`Stage3DMatter`** | 3D spatial camera `(pos, target, fovY, zNear, focusDist)` + 3D reference depth field `layerZ`; `stage3DCamPosLens` | 3D camera frustum & spatial perspective reference lines | **`projectPositiveWeight_exact`**: when `zNear < layerZ`, perspective homography strictly preserves `PosWeight > 0` and rational Bézier closure; composes with `SphereRigMatter` + dual H/V `ActionTimeline`s for true 3D volumetric head/rig synthesis |
| **`ParticleMatter`** | Deterministic seeded fixed-capacity particle pool | Emitter vector & spread cone lines | Lives strictly outside `Op` undo/history logs (zero transaction bloat) |
| **`BitmapMatter`** | Read-only immutable external image/PSD blob bound to `Face` (`FillStyle.matterTexture`) | UV anchor frame lines | Deforms seamlessly through `WarpDAG` SVF flow; pixel output is a pure function of the blob |
| **Stateful `PhysicsStep`** *(optional)* | Secondary hair/cloth Verlet inertia & collision state | Force streamline & pin handles | **Honestly decoupled from $O(1)$ scrubbing**: scrubbing replays deterministically from keyframe checkpoints or baked caches rather than claiming invertible dissipative physics |

---

## 6. Standard `EncapsulatedAsset` Starter Library (`@std/*`)

Every canonical starter asset below ships as a clean **`EncapsulatedAsset`** separating its sealed internal `CurveComplex` + `Matter` / `ActionTimeline` graph (`Capability::Builder`) from its stable typed **`PublicInterface`** (`Capability::Driver`)[^rfc-004]:

| Starter Asset ID | Underlying `Matter` / Axiom | Exposed `PublicInterface` (`Driver` Ports) | Demonstrated v9.1 Capability |
|---|---|---|---|
| `@std/portrait_diffusion_canvas` | `CurveComplex` (`HalfEdge` + `BilateralColor`) + `SceneTree` | `shading.softness`, `shadow.opacity` | Shared-edge zero-gap cel & painterly Diffusion Curve coloring with `Multiply` shadow layer & orthogonal `clipFace` |
| `@std/avatar_sphere_head` | `SphereRigMatter` + Dual Horizontal/Vertical `FrameSelector`s + `ActionTimeline`s + `BlendDomain` | `head.yaw`, `head.pitch`, `head.roll`, `mouth.open`, `blink.left`, `blink.right` | Loomis 2D meridian visual lines (`sphereLens`), dual-selector 180° free turn (`sphereDualSelector_axis_exact`), zero dummy bones, 100% bit-exact artist anchors |
| `@std/character_multiskeleton` | `SkeletonMatter` + `.heteromorphic` `BlendDomain` + `WarpDAG` | `arm.ik_x`, `arm.ik_y`, `body.pose_variant` (`Fin 3`: Front / 3-4 / Side) | Mutually exclusive multi-skeleton hot-swap (`oneHotSimplex`) + 16-step RK4 $SE(2)$ SVF joint bending with zero candy-wrapper collapse |
| `@std/stage3d_parallax_camera` | `Stage3DMatter` composed with `SphereRigMatter` | `cam.x`, `cam.y`, `cam.z`, `cam.fov`, `cam.focus_dist` | 3D perspective camera driving true 3D spatial projection & `SphereRigMatter` fusion with `projectPositiveWeight_exact` (`zNear < layerZ`) & `LawfulLens.compose` |
| `@std/timeline_clip_rig` | Multiverse `ActionTimeline` + `FrameSelector` | `timeline.tick`, `clip.active` (`Fin k`), `selector.weight` | Main Timeline as default global action with $O(1)$ scrubbing; live weighted action superposition for interactive/game mode |
| `@std/bitmap_warp_card` | `BitmapMatter` + `WarpDAG` | `warp.bend`, `warp.twist`, `opacity` | Read-only PSD/PNG face texture (`FillStyle.matterTexture`) deformed seamlessly by the unified RK4 SVF operator |
| `@std/particle_fx_emitter` | `ParticleMatter` | `emit.rate`, `emit.angle`, `emit.seed` | Deterministic fixed-capacity sparks/petals evaluated completely outside the `Op` undo log |
| `@std/hair_ribbon_physics` | `SkeletonMatter` + optional stateful `PhysicsStep` | `wind.x`, `wind.y`, `sim.damping`, `sim.bake_checkpoint` | Honest separation between stateful secondary hair/cloth inertia and $O(1)$ timeline scrubbing via deterministic checkpoints |

### Upgrade & Safety Contract
Builders may open any `@std/*` asset with `Capability::Builder`, redesign its `CurveComplex` art style, internal `ActionTimeline` branches, or `WarpDAG`, and publish `v2` while preserving the `PublicInterface` port table above. By `worldUpgrade_preserves_driver_script`, every Driver timeline, gameplay script, and AI performance prompt targeting the asset continues executing cleanly with zero errors.
