<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

**English** | [简体中文](WHITEPAPER.zh-CN.md)

# mo2d Technical Whitepaper v9.0
## Five-Axiom Orthogonal Core & Constructively Verified Architecture

**Version:** `v9.0` (Orthogonal Core · Lean 4 Constructively Verified Edition)  
**Formal Kernel:** `formal/Mo2dV9/` (`0 sorry`, `0 Classical.choice`, `0 custom axioms`, Lean 4.14.0)  
**Continuous Falsification Gate:** `verify/falsify_continuous.ts`  
**OKF Knowledge-Base Twin:** [`docs/whitepaper-v9.md`](docs/whitepaper-v9.md) *(keep root and OKF twin strictly synchronized)*

---

### Abstract

Modern 2D interactive worlds—spanning complex vector illustration, real-time Live2D-class digital avatars, 2D animation pipelines, and AI-native games—suffer from a structural split. Legacy tools fragment state across incompatible silos (layer panels, triangle-mesh bone cages, black-box timelines, and opaque scripts), while overly monolithic "everything-is-one-struct" architectures collapse orthogonal concerns (geometry, compositing hierarchy, clipping, physics walls, and 3D control rigs) into a single overloaded record that breaks under formal verification.

Following a machine-checked Lean 4.14.0 audit of v8.1 (`formal/Mo2d/WhitepaperAudit.lean`, uncovering 9 structural counterexamples across cyclic pointers, non-existent field inverses $\Pi^\dagger$, unbounded weight singularities, and Phase-2 multi-split drift), **mo2d v9.0** rebuilds the entire engine from first principles around **Five Orthogonal Axioms**:

1. **Axiom 1 — Pure 2D Curve Complex (`CurveComplex`)**: `Vertex` + `CurveEdge` + `Face` with oriented `HalfEdge` shared-edge coloring (zero-gap seams, T/Y-junctions), static strictly positive rational weights (`PosWeight > 0` closed under perspective homographies), unbounded additive log-radius (`rho`, guaranteeing $r = r_{\text{unit}} e^\rho > 0$), and unified per-point $(u, v)$ color fibers & bilateral Diffusion Curves `(leftColor, rightColor, softness)`.
2. **Axiom 2 — Intrinsically Acyclic `SceneTree`, `Clip` & `BlendMode`**: Inductive `SceneNode` making parent cycles unrepresentable by construction, orthogonal `clipFace : Option FaceId`, minimal 4-state `BlendMode` (`Normal | Multiply | Screen | Add`), and **Visual Monism without Ontological Conflation** via the `Visualizable` typeclass (everything projects to 2D lines for humans and AI without conflating distinct algebraic domains).
3. **Axiom 3 — Invisible `Matter`, `LawfulLens`, Unified `BlendSpace` & `WarpDAG`**: Replacing non-existent field inverses with composable **`LawfulLens M V`** (`GetPut`, `PutGet`, `PutPut`), unifying continuous 3D head-turn blending, page/cloth flips, mutually exclusive skeleton hot-swaps, and Live2D discrete expression switching under **`SimplexWeights k` (`BlendDomain`)** with 100% bit-exact anchor reproduction, driven by a single continuous 16-step RK4 $SE(2)$ Stationary Velocity Field (SVF) ODE flow ($\det(J) > 0$) along an acyclic **`WarpDAG`**.
4. **Axiom 4 — Tri-Equal `Op`, MVCC Co-Creation & Builder/Driver Capabilities**: Orthogonal `Deform` (Abelian snapshot-basis group), `Edit` (per-entity `topoEpoch`, descending multi-split confluence), and `Branch` (MVCC zero-pollution + 3-way checked merge) enabling lossless Human↔AI round-trip co-creation (`Coalesce` into `SemanticDiff`, disjoint rebase commutativity, `human_protected_safety`) and strict **Builder vs. Driver ("Build the Car vs. Drive the Car")** asset encapsulation (`PublicInterface` + `Capability` gate with backward-compatible internal rig upgrades).
5. **Axiom 5 — Two-Tier Machine-Checked Completeness**: Layer A proves discrete algebraic, topological, collaborative, and encapsulation invariants constructively in Lean 4.14.0 (`formal/Mo2dV9/`); Layer B falsifies continuous geometry, ODE Jacobians, canal-surface bounds, and harmonic depth numerically (`verify/falsify_continuous.ts`), stating exact validity domains and error bounds with full mathematical honesty.

---

### 1. First-Principles Foundation

#### 1.1 World as a Controlled Dynamical System
Every 2D animation, interactive avatar, and real-time game is a controlled state-transition system:

$$\mathcal{W}_{t+1} = \mathsf{Step}\big(\mathcal{W}_t,\; \Delta t,\; \mathcal{I}_t\big)$$

where $\mathcal{W}_t$ is the canonical world truth, $\Delta t$ is the time step, and $\mathcal{I}_t$ is the unified input stream from **three co-equal citizens**:
- **Human**: Direct canvas manipulation, expressive line sculpting, and artistic direction.
- **Code**: Deterministic 120Hz kinematics, constraints, timelines, and gameplay rules.
- **AI**: Semantic layout, asynchronous artistic detail growth, iterative refinement, and direction.

All three emit operations against the exact same canonical truth layer—zero translation tables, zero hidden editor-only object graphs.

#### 1.2 Visual Monism vs. Ontological Orthogonality
A central architectural insight of v9.0 is separating **how entities appear** from **what algebraic laws they obey**:

- **Visual Monism (`class Visualizable`)**: Everything in mo2d—character strokes, shared-edge color regions, 3D reference spheres, skeleton bones, 3D camera frustums, and timeline scrubbers—projects cleanly into 2D visual lines on the stage. Humans see and manipulate lines directly; AI reads and writes structured line/port semantics directly.
- **Ontological Orthogonality**: Underneath the unified visual projection, geometry (`CurveComplex`), compositing hierarchy (`SceneTree`), high-dimensional driving systems (`Matter`), and transactional history (`Op` / `Branch`) remain strictly decoupled types. No single struct is overloaded with conflicting invariants.

---

### 2. Axiom 1 — Pure 2D Curve Complex (`CurveComplex`)

`formal/Mo2dV9/CurveComplex.lean` defines the sole geometric substrate as a planar 2D Curve Complex $\mathcal{C} = (V, E, F)$ free of layer trees, clipping flags, or editor privileges.

#### 2.1 Shared-Edge Coloring & Zero-Gap Seams
- **`Vertex`**: Dual-buffered $(x, y, \rho)$ and $(x_{\text{prev}}, y_{\text{prev}}, \rho_{\text{prev}})$ encoding Lagrangian momentum while naturally supporting T-junctions and Y-junctions.
- **`CurveEdge`**: Quadratic rational Bézier curve connecting `vStart → vEnd` through an interior control point `(ctrlX, ctrlY, ctrlRho)` with a static strictly positive rational weight `PosWeight` ($w = \text{posVal} + 1 > 0$) and per-edge `topoEpoch`.
- **`HalfEdge` & `Face`**: Every closed region (`Face`) references a non-empty cyclic chain of oriented `HalfEdge`s (`edgeId`, `forward`). Adjacent regions (e.g., face skin vs. cheek shadow, hair strands, cel-shaded garments) share the exact same `EdgeId` with opposite orientation (`he` and `he.flip`). Deforming any vertex or edge automatically moves both adjacent boundaries identically—guaranteeing **zero gaps and zero double-blended seams** (`shared_edge_deform_zero_gap`).

#### 2.2 Static `PosWeight > 0` & Unbounded Log-Radius `rho`
- **Log-Radius Parameterization**: Physical stroke half-width is decoded via $r = r_{\text{unit}} e^{\rho} > 0$. Because $\rho \in \mathbb{R}$ (fixed-point `Int` in the discrete kernel) is additive and unbounded, arbitrary Verlet impulses or drags can never produce a negative or zero-radius singularity.
- **Static Positive Rational Weight**: Rational weight $w > 0$ (`PosWeight.always_pos`) represents exact circular arcs/conics and remains strictly closed under perspective camera homographies (`Stage3DMatter`) without introducing spurious 2nd-order dynamics on $w$.

#### 2.3 Unified Gradient Brushstrokes & Bilateral Diffusion Curves
Every `CurveEdge` carries endpoint `BilateralColor` fibers `(left, right, softness)`:
- When `left = right`, the edge renders as a **single-pass smooth gradient brushstroke** with continuous $(u, v)$ longitudinal and transverse color/opacity modulation (zero overlapping-stamp alpha double-blending).
- When `left ≠ right`, the edge acts as a **Diffusion Curve** whose left and right colors diffuse harmonically across adjacent `Face` interiors (`FillStyle.diffusionHarmonic`), enabling painterly soft shading, cel-shading, and crisp ink outlines inside one unified geometric primitive.

#### 2.4 Snapshot-Basis Abelian `Deform` Group
Vertex deformations operate relative to an explicit snapshot basis (`Vertex.deform`), supporting both gauge-covariant edits (`prevOnly = false`, moving current and previous state together with zero artificial kick) and contravariant impulse edits (`prevOnly = true`). `CurveComplex.lean` proves exact identity (`deform_zero`), invertibility (`deform_inv`), commutativity (`deform_comm`), and lossless additive coalescing (`deform_coalesce`).

---

### 3. Axiom 2 — Intrinsically Acyclic `SceneTree`, `Clip` & `BlendMode`

`formal/Mo2dV9/SceneTree.lean` separates rendering order, visibility, clipping, and compositing from curve geometry.

#### 3.1 Acyclicity by Construction
`SceneNode` is an inductive algebraic tree (`children : List SceneNode`). Unlike flat `parentId` tables, parent cycles are **unrepresentable in the type system**—every traversal (`size`, `contains`, `setVisible`, `setBlend`, `setClip`, `collectSceneVisuals`) terminates structurally with zero runtime cycle-detection guards or recursion-fuel hacks.

#### 3.2 Orthogonal `Clip(FaceId)` & Minimal 4-State `BlendMode`
Each `SceneNode` carries:
- `visible : Bool` and `opacity : Nat` (fixed-point $0\text{..}1000$);
- `blend : BlendMode` restricted to the minimal orthogonal basis **`Normal | Multiply | Screen | Add`**, covering standard alpha compositing, anime/Live2D shadow multiplication, atmospheric haze, and glowing highlights;
- `clipFace : Option FaceId`, referencing strictly a closed `Face` from `CurveComplex` (never an open edge and never conflated with physics collision walls);
- `payload : DrawPayload` (`empty | edges | faces | matterVisual`).

Toggling visibility, swapping blend modes, or updating clip masks are formally proven strictly orthogonal (`setVisible_preserves_clip_blend`, `setBlend_preserves_clip`, `invisible_node_emits_empty`).

---

### 4. Axiom 3 — Invisible `Matter`, `LawfulLens`, Unified `BlendSpace` & `WarpDAG`

`formal/Mo2dV9/MatterLens.lean` resolves the fundamental tension between high-dimensional driving systems (3D head rigs, multi-bone skeletons, 3D cameras, timelines, bitmaps) and direct 2D line manipulation.

#### 4.1 Composable `LawfulLens M V` (Replacing Non-Existent $\Pi^\dagger$)
When an invisible high-dimensional `Matter` state $M$ (e.g., a 3D head rig with `(yaw, pitch, roll, anchor poses)` or a skeleton with joint angles, bone lengths, and bend signs) projects onto a lower-dimensional 2D visual control line $V$, no mathematical inverse $\Pi^\dagger : V \to M$ exists because $\dim(M) > \dim(V)$.

mo2d v9.0 replaces $\Pi^\dagger$ with a **Bidirectional `LawfulLens M V`** consisting of `get : M → V` and `put : M → V → M` obeying the three Putback Laws:
1. **`GetPut`**: $\mathsf{put}(m, \mathsf{get}(m)) = m$ (viewing without editing changes nothing).
2. **`PutGet`**: $\mathsf{get}(\mathsf{put}(m, v)) = v$ (dragging a control handle immediately reflects the dragged state).
3. **`PutPut`**: $\mathsf{put}(\mathsf{put}(m, v_1), v_2) = \mathsf{put}(m, v_2)$ (consecutive drags leave no history leak, while preserving all unprojected null-space degrees of freedom such as `roll` or bone lengths).

Moreover, **`LawfulLens.compose`** proves that hierarchical lenses (e.g., `Stage3D → CharacterRig → HeadSphere`) compose into a strictly lawful lens.

#### 4.2 Unified `BlendSpace`: Continuous Simplex & Discrete One-Hot
Multiple seemingly unrelated 2D animation problems—3D rotating sphere heads, cloth/page flips, mutually exclusive skeleton hot-swaps, and Live2D discrete expression switching—are mathematically unified into **`SimplexWeights k`** ($\mathbf{w} \in \Delta^{k-1}$, $\sum_{i=0}^{k-1} w_i = 1000$, $w_i \ge 0$) gated by a type-safe **`BlendDomain k`**:
- **`.isomorphic (weights : SimplexWeights k)`**: Smooth convex blending across topologically identical key poses (e.g., 3D head yaw/pitch anchors, facial expression morphs).
- **`.heteromorphic (active : Fin k)`**: Disjoint topologies (front vs. back page flip, mutually exclusive front/side skeleton rigs, discrete hand/mouth switches) are statically restricted to **`oneHotSimplex active`**, preventing illegal vertex interpolation across incompatible topologies.

`MatterLens.lean` proves **`oneHotSimplex`** is always a valid simplex vertex and proves **`anchor_reproduction_exact`**: at every hand-drawn anchor pose, evaluating `blendScalars (oneHotSimplex active) anchors` reproduces the artist's anchor **100% bit-identically** with zero blending blur.

#### 4.3 Single Continuous Deformation Operator on Acyclic `WarpDAG`
All continuous spatial deformation—whether driven by `SkeletonMatter`, `SphereRigMatter`, or curve cages—lowers into a single continuous deformation operator: a **16-step RK4 $SE(2)$ Stationary Velocity Field (SVF) ODE flow** with unwrapped angles, guaranteeing $\det(J) > 0$ globally across severe bends ($[-210^\circ, +210^\circ]$) with zero candy-wrapper collapse. Dependencies between `Matter` drivers form an acyclic **`WarpDAG`** (`WarpDagAcyclic`, `warpDag_no_2cycle`), guaranteeing single-pass deterministic evaluation.

#### 4.4 Standard `Matter` Library
All complex capabilities compose cleanly as orthogonal `Matter` modules without bloating Axioms 1 or 2:
- **`SphereRigMatter`**: Reference 3D sphere head/torso rig (`sphereLens` projecting `(yaw, pitch)` while preserving `roll`, plus `BlendDomain` key poses for seamless 360°/omni-directional 2.5D head turns).
- **`SkeletonMatter`**: Reference FK/IK bone rig (`skeletonAnglesLens`, `skeletonVariantLens`) with mutually exclusive bone variants (`activeVariant : Fin n`) and per-bone capsule influence radii.
- **`Stage3DMatter`**: Reference 3D camera, parallax depth planes, and depth-of-field (`focusDist`) guiding pure-2D layers. Composes orthogonally with `SphereRigMatter` (e.g., camera orbit automatically feeds head-sphere relative view angle). `projectPositiveWeight_exact` proves that for any layer strictly in front of the near plane (`zNear < layerZ`), perspective projection preserves `PosWeight > 0` and exact rational Bézier closure.
- **`TimelineMatter`**: Parametric keyframe & easing-curve evaluator (`timelineScrubLens`) providing **$O(1)$ random-access scrubbing** in animation authoring mode and deterministic action-clip playback in interactive/game mode.
- **`ParticleMatter`**: Deterministic fixed-capacity particle pool evaluated outside the `Op` transaction log (zero undo/history bloat).
- **`BitmapMatter`**: Read-only external image/PSD texture bound to a `Face` via `FillStyle.matterTexture` and deformed cleanly by the same `WarpDAG` SVF flow.
- **Optional Stateful `PhysicsStep`**: Secondary hair/cloth inertia and collision run in an explicit stateful simulation pass; v9.0 honestly decouples stateful simulation from $O(1)$ timeline scrubbing (scrubbing replays from deterministic keyframe checkpoints or baked caches rather than falsely claiming invertible dissipative physics).

---

### 5. Axiom 4 — Tri-Equal `Op`, Human↔AI Co-Creation & Builder/Driver Capabilities

`formal/Mo2dV9/CoCreateAndCaps.lean` formalizes how humans, code, and AI share one living world safely—both during iterative co-creation and across production handoffs.

#### 5.1 Three Orthogonal `Op` Classes
1. **`Deform`**: Continuous Abelian deltas on vertices or lawful lens ports (`Vertex.deform`, `LawfulLens.put`).
2. **`Edit`**: Discrete topological mutations (edge split/join, face bind, tree splice) guarded by per-entity **`topoEpoch`** and **descending multi-split confluence** (`descending_multi_split_exact`: applying concurrent cut indices in descending order partitions any segment list losslessly with zero index drift).
3. **`Branch`**: MVCC isolated candidate overlays (`Committed` + `Overlay_k`) with zero pollution of the main scene and explicit 3-way conflict checking.

#### 5.2 Iterative Human↔AI Round-Trip Co-Creation
Supporting *"AI drafts → Human directly refines on canvas → AI understands Human's exact edits and continues collaborating"* requires three formally proven pillars:
1. **Lossless Drag Coalescing (`coalesce_deform_exact`)**: 240 frames of continuous human stylus dragging fold into a single exact net `VertexDelta` (forming a compact, token-efficient **`SemanticDiff`** for AI) with bit-identical final state.
2. **Disjoint Automatic Rebase (`disjoint_human_ai_commute`)**: When Human refines vertex/region $A$ while AI refines a disjoint vertex/region $B$, their edits strictly commute—yielding lossless automatic rebase with zero manual merge friction.
3. **Human-Protected Merge & Topology Guards (`human_protected_safety`, `versioned_merge_catches_split`)**: Any entity edited or pinned by a human (`isHumanProtected = true`) can **never** be silently overwritten by an AI branch merge; any stale overlay targeting an edge/vertex whose `topoEpoch` advanced due to a split or edit is deterministically rejected with `.rejectedStaleTopology`.

#### 5.3 Builder vs. Driver ("Build the Car vs. Drive the Car") Encapsulation
Production studios, VTuber riggers, and game teams require two cleanly separated roles: **Builders** who construct complex curve topology and rigs, and **Drivers** (animators, performers, gameplay scripts, or director AIs) who animate or pilot finished assets without ever breaking internal rigging.

mo2d v9.0 formalizes this via **`EncapsulatedAsset`** and **`Capability` (`builder | driver`)**:
- A Builder wraps private `CurveComplex` geometry and internal `Matter` graphs behind a stable, typed **`PublicInterface` (`List PortSpec`)**—exposing only named lawful lens ports (e.g., `head.yaw`, `head.pitch`, `mouth.open`, `arm.ik_target`, `expression.variant`).
- **`driver_preserves_private_rig`** (proven by induction over arbitrary finite scripts): No sequence of legal `driver` operations can ever mutate a single vertex, edge, face, or public port signature of the Builder's private rig.
- **`upgrade_preserves_driver_script`**: If a Builder completely redraws or upgrades an asset's internal `privateComplex` (e.g., v1 → v2 artwork overhaul) while preserving its `publicPorts` interface, **every existing Driver animation clip and gameplay script is formally guaranteed to continue executing with zero breakage**.

---

### 6. Axiom 5 — Two-Tier Machine-Checked Completeness

mo2d v9.0 draws an uncompromising line between what is **algebraically proven** and what is **numerically bounded**.

#### 6.1 Layer A — Constructive Lean 4.14.0 Kernel (`formal/Mo2dV9/`)
Every core theorem below is machine-checked by Lean 4.14.0 (`lake -d formal build` passes with 0 errors, 0 warnings), and verified via `#print axioms` to depend on **0 `sorryAx`, 0 `Classical.choice`, and 0 custom axioms**:

| Module | Machine-Checked Theorems | Guarantee |
|---|---|---|
| `CurveComplex.lean` | `PosWeight.always_pos`, `HalfEdge.flip_inv`, `Vertex.deform_zero`, `Vertex.deform_inv`, `Vertex.deform_comm`, `Vertex.deform_coalesce`, `shared_edge_deform_zero_gap` | Zero-gap shared-edge seams, strictly positive rational weights, Abelian lossless deform group |
| `SceneTree.lean` | `SceneNode.setVisible_preserves_clip_blend`, `SceneNode.setBlend_preserves_clip`, `invisible_node_emits_empty` | Intrinsically acyclic tree, orthogonal clip/blend/visibility, clean visual projection |
| `MatterLens.lean` | `LawfulLens.compose`, `oneHotSimplex`, `anchor_reproduction_exact`, `sphereLens`, `skeletonAnglesLens`, `skeletonVariantLens`, `stage3DCamPosLens`, `projectPositiveWeight_exact`, `timelineScrubLens`, `warpDag_no_2cycle` | Composable lawful lenses, unified continuous/discrete simplex with 100% anchor fidelity, near-plane projective closure, acyclic `WarpDAG` |
| `CoCreateAndCaps.lean` | `coalesce_deform_exact`, `disjoint_human_ai_commute`, `human_protected_safety`, `versioned_merge_catches_split`, `descending_multi_split_exact`, `driver_preserves_private_rig_step`, `driver_preserves_private_rig`, `upgrade_preserves_driver_script` | Lossless Human↔AI `SemanticDiff`, disjoint rebase, zero silent AI overwrite, descending split confluence, Builder/Driver isolation & upgrade safety |
| `WorldMachine.lean` | `warpDag_no_cycle`, `splitEdge_preserves_shared_seam`, `splitEdge_preserves_walk`, `worldStep_preserves_wf`, `worldRun_preserves_wf`, `worldStep_human_protected_safety`, `worldBranch_zero_pollution`, `worldBranch_merge_preserves_wf`, `worldDriver_preserves_rig`, `worldUpgrade_preserves_driver_script` | End-to-end unified `World` state machine: arbitrary-length $k \ge 1$ `WarpDAG` acyclicity, shared-edge split preserving `StrictFaceClosed` & zero-gap seams, multi-step `WorldWellFormed` preservation, MVCC branch isolation & checked merge, full-world Builder/Driver isolation & upgrade safety |

#### 6.2 Layer B — Continuous Numerical Falsification Gate (`verify/falsify_continuous.ts`)
Continuous differential geometry and GPU runtime approximations are guarded by automated falsification tests:
- **SVF RK4 ODE Flow**: Sweeps 10,000 bend configurations across $[-210^\circ, +210^\circ]$ verifying $\min \det(J) > 0$ globally (while reproducing the exact negative-Jacobian fold counterexample for naive pointwise $SE(2)$ blending).
- **Canal-Surface Validity Domain**: Enforces $|dr/ds| < 1$ envelope non-degeneracy for capsule strokes.
- **Harmonic MVC Interior Continuity**: Verifies $C^\infty$ smooth interior interpolation inside closed faces.
- **Bounded-Error Disclosure**: GPU displacement grid folding ($32\times 32$ bicubic UV cache) and iterative XPBD collision resolution are explicitly classified as bounded-error / dissipative runtime stages rather than bit-exact reversible ops.

#### 6.3 Explicit Architectural Non-Goals
To keep the 5-axiom core permanently lean and verifiable:
- **No Arbitrary Side-Effect Host Scripting**: Untrusted imperative plugins with hidden global mutation are excluded; all runtime automation uses pure typed `Matter` evaluators or `AssetOp` ports.
- **Heavy Post-Process Filters as Optional Render Extensions**: Bloom, Gaussian blur, and chromatic aberration live strictly as optional downstream render-pass extensions outside the core geometric truth layer.
