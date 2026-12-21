---
type: Design Document
title: "mo2d Technical Whitepaper v9.0: Five-Axiom Orthogonal Core & Constructively Verified Edition"
description: Constitutional v9.0 specification of mo2d built around Five Orthogonal Axioms — Pure 2D Curve Complex with shared-edge zero-gap coloring & bilateral Diffusion Curves, intrinsically acyclic SceneTree with orthogonal Clip & 4-state BlendMode, invisible Matter with composable LawfulLens & unified SimplexWeights BlendSpace over an acyclic SVF RK4 WarpDAG, tri-equal Op with Human-AI round-trip co-creation & Builder/Driver capability encapsulation, and a 100% constructive zero-sorry Lean 4.14.0 formal kernel (formal/Mo2dV9/) paired with numerical falsification gates.
tags: [whitepaper, v9.0, orthogonal-core, five-axioms, lean4, formal-verification, curve-complex, shared-edge, diffusion-curves, scene-tree, blend-mode, lawful-lens, blend-space, simplex-weights, warp-dag, se2-ode-flow, stage3d, timeline-matter, human-ai-cocreation, capabilities, builder-driver]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-21T06:55:50Z" }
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

# mo2d Technical Whitepaper v9.0
## Five-Axiom Orthogonal Core & Constructively Verified Architecture

**Version:** `v9.0` (Orthogonal Core · Lean 4 Constructively Verified Edition)  
**Formal Kernel:** `formal/Mo2dV9/` (`0 sorry`, `0 Classical.choice`, `0 custom axioms`, Lean 4.14.0)  
**Continuous Falsification Gate:** `verify/falsify_continuous.ts`

---

### Abstract

Modern 2D interactive worlds—spanning complex vector illustration, real-time Live2D-class digital avatars, 2D animation pipelines, and AI-native games—suffer from a structural split. Legacy tools fragment state across incompatible silos (layer panels, triangle-mesh bone cages, black-box timelines, and opaque scripts), while overly monolithic "everything-is-one-struct" architectures collapse orthogonal concerns (geometry, compositing hierarchy, clipping, physics walls, and 3D control rigs) into a single overloaded record that breaks under formal verification.

Following a machine-checked Lean 4.14.0 audit of v8.1 (historical `WhitepaperAudit.lean` in git history, uncovering 9 structural counterexamples across cyclic pointers, non-existent field inverses $\Pi^\dagger$, unbounded weight singularities, and Phase-2 multi-split drift)[^vision-doc][^whitepaper-v8-doc], **mo2d v9.0** rebuilds the entire engine from first principles around **Five Orthogonal Axioms**:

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

where $\mathcal{W}_t$ is the canonical world truth, $\Delta t$ is the time step, and $\mathcal{I}_t$ is the unified input stream from **three co-equal citizens**[^vision-doc]:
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
- **`HalfEdge` & `Face`**: Every closed region (`Face`) references a non-empty cyclic chain of oriented `HalfEdge`s (`edgeId`, `forward`). Adjacent regions share the exact same `EdgeId` with opposite orientation (`he` and `he.flip`). Deforming any vertex or edge automatically moves both adjacent boundaries identically—guaranteeing **zero gaps and zero double-blended seams** (`shared_edge_deform_zero_gap`).

#### 2.2 Static `PosWeight > 0` & Unbounded Log-Radius `rho`
- **Log-Radius Parameterization**: Physical stroke half-width is decoded via $r = r_{\text{unit}} e^{\rho} > 0$. Because $\rho \in \mathbb{R}$ (fixed-point `Int` in the discrete kernel) is additive and unbounded, arbitrary Verlet impulses or drags can never produce a negative or zero-radius singularity.
- **Static Positive Rational Weight**: Rational weight $w > 0$ (`PosWeight.always_pos`) represents exact circular arcs/conics and remains strictly closed under perspective camera homographies (`Stage3DMatter`) without introducing spurious 2nd-order dynamics on $w$.

#### 2.3 Unified Gradient Brushstrokes & Bilateral Diffusion Curves
Every `CurveEdge` carries endpoint `BilateralColor` fibers `(left, right, softness)`:
- When `left = right`, the edge renders as a **single-pass smooth gradient brushstroke** with continuous $(u, v)$ longitudinal and transverse color/opacity modulation.
- When `left ≠ right`, the edge acts as a **Diffusion Curve** whose left and right colors diffuse harmonically across adjacent `Face` interiors (`FillStyle.diffusionHarmonic`), unifying cel-shading, painterly gradients, and crisp ink outlines inside one geometric primitive.

#### 2.4 Snapshot-Basis Abelian `Deform` Group
Vertex deformations operate relative to an explicit snapshot basis (`Vertex.deform`), supporting both gauge-covariant edits (`prevOnly = false`) and contravariant impulse edits (`prevOnly = true`). `CurveComplex.lean` proves exact identity (`deform_zero`), invertibility (`deform_inv`), commutativity (`deform_comm`), and lossless additive coalescing (`deform_coalesce`).

---

### 3. Axiom 2 — Intrinsically Acyclic `SceneTree`, `Clip` & `BlendMode`

`formal/Mo2dV9/SceneTree.lean` separates rendering order, visibility, clipping, and compositing from curve geometry.

#### 3.1 Acyclicity by Construction
`SceneNode` is an inductive algebraic tree (`children : List SceneNode`). Unlike flat `parentId` tables, parent cycles are **unrepresentable in the type system**—every traversal (`size`, `contains`, `setVisible`, `setBlend`, `setClip`, `collectSceneVisuals`) terminates structurally with zero runtime cycle-detection guards or recursion-fuel hacks.

#### 3.2 Orthogonal `Clip(FaceId)` & Minimal 4-State `BlendMode`
Each `SceneNode` carries `visible : Bool`, `opacity : Nat`, minimal 4-state `blend : BlendMode` (**`Normal | Multiply | Screen | Add`**), orthogonal `clipFace : Option FaceId` referencing strictly a closed `Face`, and `payload : DrawPayload` (`empty | edges | faces | matterVisual`). Toggling visibility, swapping blend modes, or updating clip masks are formally proven strictly orthogonal (`setVisible_preserves_clip_blend`, `setBlend_preserves_clip`, `invisible_node_emits_empty`).

---

### 4. Axiom 3 — Invisible `Matter`, `LawfulLens`, Unified `BlendSpace` & `WarpDAG`

`formal/Mo2dV9/MatterLens.lean` resolves the fundamental tension between high-dimensional driving systems and direct 2D line manipulation.

#### 4.1 Composable `LawfulLens M V` (Replacing Non-Existent $\Pi^\dagger$)
When an invisible high-dimensional `Matter` state $M$ projects onto a lower-dimensional 2D visual control line $V$, no mathematical inverse $\Pi^\dagger : V \to M$ exists because $\dim(M) > \dim(V)$[^whitepaper-v8-doc]. mo2d v9.0 replaces $\Pi^\dagger$ with a **Bidirectional `LawfulLens M V`** obeying `GetPut` ($\mathsf{put}(m, \mathsf{get}(m)) = m$), `PutGet` ($\mathsf{get}(\mathsf{put}(m, v)) = v$), and `PutPut` ($\mathsf{put}(\mathsf{put}(m, v_1), v_2) = \mathsf{put}(m, v_2)$), preserving unprojected orthogonal degrees of freedom cleanly. **`LawfulLens.compose`** proves hierarchical lenses compose into strictly lawful lenses.

#### 4.2 Unified `BlendSpace`: Continuous Simplex & Discrete One-Hot
3D rotating sphere heads, cloth/page flips, mutually exclusive skeleton hot-swaps, and Live2D discrete expression switching unify under **`SimplexWeights k`** ($\sum w_i = 1000$, $w_i \ge 0$) gated by **`BlendDomain k`**:
- **`.isomorphic (weights : SimplexWeights k)`**: Continuous convex blending across topologically identical poses.
- **`.heteromorphic (active : Fin k)`**: Disjoint topologies statically restricted to **`oneHotSimplex active`**, preventing illegal vertex blending across incompatible topologies.

`MatterLens.lean` proves **`oneHotSimplex`** is always a valid simplex vertex and proves **`anchor_reproduction_exact`**: every hand-drawn anchor pose reproduces **100% bit-identically** with zero blending blur.

#### 4.3 Single Continuous Deformation Operator on Acyclic `WarpDAG`
All continuous spatial deformation lowers into one operator: a **16-step RK4 $SE(2)$ Stationary Velocity Field (SVF) ODE flow** with unwrapped angles ($\det(J) > 0$ globally across $[-210^\circ, +210^\circ]$). Dependencies form an acyclic **`WarpDAG`** (`WarpDagAcyclic`, `warpDag_no_2cycle`), ensuring single-pass deterministic evaluation.

#### 4.4 Standard `Matter` Library
- **`SphereRigMatter`**: Reference 3D sphere rig (`sphereLens` projecting `(yaw, pitch)` while preserving `roll`).
- **`SkeletonMatter`**: FK/IK reference skeleton (`skeletonAnglesLens`, `skeletonVariantLens`) with mutually exclusive bone variants (`activeVariant : Fin n`) and capsule radii.
- **`Stage3DMatter`**: Reference 3D camera, parallax depth planes, and depth-of-field guiding pure-2D layers, composably linked with `SphereRigMatter`. `projectPositiveWeight_exact` proves near-plane clipping (`zNear < layerZ`) preserves `PosWeight > 0` and rational Bézier closure.
- **`TimelineMatter`**: Parametric keyframe & easing evaluator (`timelineScrubLens`) providing $O(1)$ scrubbing in animation mode and deterministic clip playback in game mode.
- **`ParticleMatter`**: Deterministic fixed-capacity particle pool outside `Op` logs.
- **`BitmapMatter`**: Read-only external image/PSD texture bound to a `Face` (`FillStyle.matterTexture`) deformed by the same `WarpDAG` SVF flow.
- **Optional Stateful `PhysicsStep`**: Secondary hair/cloth inertia and collision run in an explicit stateful simulation pass, honestly decoupled from $O(1)$ scrubbing via keyframe checkpoints or baking.

---

### 5. Axiom 4 — Tri-Equal `Op`, Human↔AI Co-Creation & Builder/Driver Capabilities

`formal/Mo2dV9/CoCreateAndCaps.lean` formalizes collaborative editing and role isolation:

#### 5.1 Three Orthogonal `Op` Classes
1. **`Deform`**: Continuous Abelian deltas on vertices or lawful lens ports.
2. **`Edit`**: Discrete topological edits guarded by per-entity **`topoEpoch`** and **descending multi-split confluence** (`descending_multi_split_exact`).
3. **`Branch`**: MVCC isolated candidate overlays (`Committed` + `Overlay_k`) with 3-way checked merge.

#### 5.2 Iterative Human↔AI Round-Trip Co-Creation
1. **Lossless Drag Coalescing (`coalesce_deform_exact`)**: Continuous human drag frames fold losslessly into a compact net `VertexDelta` (`SemanticDiff`) for AI understanding with bit-identical final state.
2. **Disjoint Automatic Rebase (`disjoint_human_ai_commute`)**: Disjoint human and AI edits strictly commute for zero-friction automatic rebase.
3. **Human-Protected Merge & Topology Guards (`human_protected_safety`, `versioned_merge_catches_split`)**: Human-protected entities can never be silently overwritten by AI merges; stale overlays targeting topology-mutated entities are deterministically rejected.

#### 5.3 Builder vs. Driver ("Build the Car vs. Drive the Car") Encapsulation
`EncapsulatedAsset` and `Capability` (`builder | driver`) decouple private `CurveComplex` geometry from stable named **`PublicInterface` (`List PortSpec`)** lens ports:
- **`driver_preserves_private_rig`**: No finite sequence of legal `driver` operations can ever mutate the Builder's private `CurveComplex` or `publicPorts`.
- **`upgrade_preserves_driver_script`**: Upgrading an asset's internal geometry (`v1 → v2`) while preserving `publicPorts` guarantees every existing Driver animation and gameplay script continues succeeding with zero errors.

---

### 6. Axiom 5 — Two-Tier Machine-Checked Completeness

#### 6.1 Layer A — Constructive Lean 4.14.0 Kernel (`formal/Mo2dV9/`)
All 29+ core theorems across 5 modules in `formal/Mo2dV9/` compile cleanly with Lean 4.14.0 (`lake -d formal build`: 0 errors, 0 warnings) and verify via `#print axioms` with **0 `sorryAx`, 0 `Classical.choice`, and 0 custom axioms**:

| Module | Machine-Checked Theorems | Guarantee |
|---|---|---|
| `CurveComplex.lean` | `PosWeight.always_pos`, `HalfEdge.flip_inv`, `Vertex.deform_zero`, `Vertex.deform_inv`, `Vertex.deform_comm`, `Vertex.deform_coalesce`, `shared_edge_deform_zero_gap` | Zero-gap shared-edge seams, strictly positive rational weights, Abelian lossless deform group |
| `SceneTree.lean` | `SceneNode.setVisible_preserves_clip_blend`, `SceneNode.setBlend_preserves_clip`, `invisible_node_emits_empty` | Intrinsically acyclic tree, orthogonal clip/blend/visibility, clean visual projection |
| `MatterLens.lean` | `LawfulLens.compose`, `oneHotSimplex`, `anchor_reproduction_exact`, `sphereLens`, `skeletonAnglesLens`, `skeletonVariantLens`, `stage3DCamPosLens`, `projectPositiveWeight_exact`, `timelineScrubLens`, `warpDag_no_2cycle` | Composable lawful lenses, unified continuous/discrete simplex with 100% anchor fidelity, near-plane projective closure, acyclic `WarpDAG` |
| `CoCreateAndCaps.lean` | `coalesce_deform_exact`, `disjoint_human_ai_commute`, `human_protected_safety`, `versioned_merge_catches_split`, `descending_multi_split_exact`, `driver_preserves_private_rig_step`, `driver_preserves_private_rig`, `upgrade_preserves_driver_script` | Lossless Human↔AI `SemanticDiff`, disjoint rebase, zero silent AI overwrite, descending split confluence, Builder/Driver isolation & upgrade safety |
| `WorldMachine.lean` | `warpDag_no_cycle`, `splitEdge_preserves_shared_seam`, `splitEdge_preserves_walk`, `worldStep_preserves_wf`, `worldRun_preserves_wf`, `worldStep_human_protected_safety`, `worldBranch_zero_pollution`, `worldBranch_merge_preserves_wf`, `worldDriver_preserves_rig`, `worldUpgrade_preserves_driver_script` | End-to-end unified `World` state machine: arbitrary-length $k \ge 1$ `WarpDAG` acyclicity, shared-edge split preserving `StrictFaceClosed` & zero-gap seams, multi-step `WorldWellFormed` preservation, MVCC branch isolation & checked merge, full-world Builder/Driver isolation & upgrade safety |

#### 6.2 Layer B — Continuous Numerical Falsification Gate (`verify/falsify_continuous.ts`)
Automated numerical verification guards SVF RK4 ODE flow ($\min \det(J) > 0$ across $[-210^\circ, +210^\circ]$), canal-surface validity ($|dr/ds| < 1$), MVC harmonic interior smoothness, and explicitly documents bounded-error GPU folding / dissipative XPBD runtime stages.

#### 6.3 Explicit Architectural Non-Goals
- **No Arbitrary Side-Effect Host Scripting**: All automation uses pure typed `Matter` evaluators or `AssetOp` ports.
- **Heavy Post-Process Filters as Optional Render Extensions**: Bloom, Gaussian blur, and chromatic aberration live strictly outside the core geometric truth layer.
