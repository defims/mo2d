---
type: Reference
title: "mo2d v9.1 Creator Guide & Glossary (EN / 中文)"
description: Everyday zero-jargon creator guide (vernacular layer + six-step loop), canonical v9.1 terminology covering all Five Orthogonal Axioms, single world coordinate system, and a legacy-to-v9.x translation table.
tags: [glossary, vernacular, creator-guide, ux, v9.1, v9.0, terminology, reference, sparse-track, semantic-zoom]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-26T08:27:31Z" }
sources:
  - id: whitepaper-v9
    resource: /whitepaper-v9.md
    title: "This bundle: Technical Whitepaper v9.1"
---

**English** | [简体中文](glossary.zh-CN.md)

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# mo2d v9.1 Creator Guide & Glossary

Canonical concepts and everyday studio vocabulary aligned with [Technical Whitepaper v9.1](whitepaper-v9.md) and `formal/Mo2dV9/`[^whitepaper-v9].

## Part I — Everyday Creator Guide (Zero-Jargon Vernacular Layer)

mo2d's math is proven in Lean 4 so creators **never have to think about the math**. Here is how every v9.x concept feels in plain studio terms:

| What You Want to Do | Everyday Concept | Canonical Term |
|---|---|---|
| Color adjacent regions (skin + shadow) with zero white gap when animated | **Shared Line** | `CurveEdge` / `HalfEdge` |
| Paint soft gradients or crisp anime cel-shading without messy layers | **Two-Sided Color Line** | `BilateralColor` Diffusion Curve |
| Clip eyes inside the face or add glowing highlights / multiply shadows | **Group & Mask** | `SceneTree`, `clipFace`, `BlendMode` |
| Turn a 2D head freely in 180°/360° using two simple turn actions | **Frame Selector Lines & 3D Sphere** | `ActionTimeline` + `FrameSelector` + `SphereRigMatter` |
| Reuse actions, nest shots, or blend turn/expression/lip-sync timelines concurrently | **Multiverse Timelines** | Parallel `ActionTimeline` + `WarpDAG` |
| Fine-tune exact keyframe timing, easing curves, or front/back visibility flips | **Sparse Keyframe Tracks** | `Track<τ>` (`.isomorphic` / `.heteromorphic`) |
| Keep the canvas clean and drill into any rig, group, curve, or timeline on demand | **Double-Click Dive / `Esc` Collapse** | Three-domain Fractal Semantic Zoom |
| Drag a 3D reference ball, timeline, selector, or bone directly on the drawing | **Live Control Line** | `Visualizable` + `LawfulLens` |
| Bend an elbow 180° without pinching or collapsing the sleeve | **Smooth Bend** | 16-step RK4 $SE(2)$ SVF on `WarpDAG` |
| Let AI draft, tweak it by hand, and have AI respect your hand-drawn edits | **Safe Co-Drawing** | `SemanticDiff`, MVCC `Branch`, `human_protected_safety` |
| Share a finished character or sub-rig without exposing internal geometry edits | **External Reference & Drill-In Scope** | `EncapsulatedAsset` (`assetKind: external | owned`) |

### Six-Step Creator Loop

1. **Sketch**: Draw curves; drop endpoints onto existing lines to form T/Y-junctions and closed color regions with zero gaps.
2. **Shade**: Set left/right colors and softness along any dividing line for instant cel-shading or painterly diffusion.
3. **Group & Clip**: Organize regions cleanly in the tree, attach a face mask (`clipFace`), and pick `Multiply` for shadows or `Add` for glow.
4. **Rig & Animate**: Branch actions from Frame 0 (Left↔Right, Down↔Up, blinks, walks) and bind them directly to `FrameSelector` lines or a 3D `SphereRig`—every hand-drawn anchor pose stays 100% crisp.
5. **Co-Create with AI**: Ask AI to propose variations on a safe `Branch`; tweak any curve yourself knowing your hand edits are locked against silent AI overwrite.
6. **Package & Drive**: Publish your finished character behind clean control dials (`PublicInterface`) so downstream scenes mount it with `assetKind: external` (`Capability::Driver`)—and upgrade your v2 artwork later without breaking any existing animation.

### Timeline Planning Rules (Single vs. Parallel)

* **Co-occurrence test**: Can two states happen simultaneously (e.g., head turn + pitch, smile + blink)? Split them onto separate parallel timelines.
* **Scrub-path test**: Is every intermediate frame between A and B a valid path (e.g., Left 90° → Front 0° → Right 90°)? Share one timeline (`[-1, 1]` or `S^1`).
* **Anti-patterns**: Do not bundle concurrent moods into one `Expression_Set`, flatten 2D vowels (`M/A/I/U/E/O`) onto one 1D track (use `Jaw_Open` + `Lip_Shape`), bake 45° diagonal fixes into Frame 0, or bake velocity-dependent hair/cloth inertia into pose tracks (use `PhysicsStep`).

---

## Part II — Canonical v9.1 Glossary

### 1. Axiom 1 — `CurveComplex` (Pure 2D Geometry)

- **`CurveComplex`**: Sole 2D geometric truth store $\mathcal{C} = (V, E, F)$ of `Vertex`, `CurveEdge`, `HalfEdge`, and `Face` ([RFC-001](specs/01-curve-complex-and-scene-layout.md)).
- **`Vertex`**: Dual-buffered `(x, y, rho)` + `(prevX, prevY, prevRho)` with per-vertex `topoEpoch`, supporting T/Y-junctions.
- **`PosWeight`**: Static strictly positive rational Bézier weight ($w > 0$), closed under `Stage3DMatter` homographies.
- **Log-Radius `rho`**: Unbounded additive width parameter ($r = r_{\text{unit}} e^{\rho} > 0$).
- **`BilateralColor`**: `(left, right, softness)` edge color fiber; equal sides yield gradient strokes, unequal sides yield harmonic Diffusion Curves.
- **`HalfEdge` & `Face`**: Opposite-orientation shared edges guaranteeing zero-gap adjacent regions (`shared_edge_deform_zero_gap`).
- **Mother-Curve View Binding**: Non-duplicating bindings (`+c/-c`, `T_L(c)/T_R(c)`) over a canonical mother curve `c` ([Whitepaper §2.5](whitepaper-v9.md)).
- **Timeline Topology Invariance**: Invariant keeping `CurveComplex` and `topoEpoch` unchanged inside any `ActionTimeline` interval `[0, T]`.

### 2. Axiom 2 — `SceneTree` (Compositing, Projection & Single World Space)

- **`SceneTree` / `SceneNode`**: Inductive acyclic tree (`children : List SceneNode`) with optional `assetRef` and explicit `assetKind` (`owned | external`; [RFC-004 §4](specs/04-cocreate-diff-and-asset-protocol.md)).
- **Zero Spatial Transform**: `SceneNode` omits local transforms so shared edges never crack; cross-asset placement belongs to `WarpDAG` sockets.
- **Single World Coordinate System**: Shared `Scalar × Scalar` plane transforming artwork, spheres, rails, and links rigidly together; zoom drives semantic LOD in place.
- **`clipFace`**: `Option FaceId` referencing a closed `Face`.
- **`BlendMode`**: Minimal 4-state compositing enum: `Normal | Multiply | Screen | Add`.
- **`Visualizable`**: Typeclass projecting geometry and drivers into uniform 2D visual lines.
- **Single Stylized Rendering Sink**: Boundary ensuring 3D carriers emit only `(P, N_eff, Z, L)`, never raw RGB ([Whitepaper §3.3](whitepaper-v9.md)).

### 3. Axiom 3 — `Matter`, `LawfulLens` & `WarpDAG`

- **`Matter`**: Invisible high-dimensional driver module (`ActionTimeline`/`FrameSelector`, `SphereRig`, `Skeleton`, `Stage3D`, `Particle`, `Bitmap`, decoupled `PhysicsStep`; [RFC-003](specs/03-matter-library-and-blendspace.md)).
- **`ActionTimeline`**: Parallel timeline branching from Frame 0 ($\mathcal{W}_0$) or a parent fork point; Main Timeline is simply `isMainDefault = true`.
- **`Track<τ>`**: Sparse per-target keyframe map `(target: Address<τ>, keys: SortedMap<Tick, Key<τ>>)` — continuous `.isomorphic` Bézier vs. discrete `.heteromorphic` Step.
- **`FrameSelector`**: First-class 2D control line sampling `(frameTick, weight)` across one or more non-owned `ActionTimeline` slots.
- **Rigid $SO(3)$ Carrier $\oplus$ Covariant Residual**: Closed-form depth lifting `estZ` plus covariantly transported artist residuals $\delta_H, \delta_V$ and diagonal fixes $\Delta_k^{\text{corr}}$ ([RFC-003 §2.3.1](specs/03-matter-library-and-blendspace.md)).
- **`LawfulLens M V`**: Bidirectional `(get, put)` pair obeying `GetPut`, `PutGet`, and `PutPut`, closed under `compose`.
- **`SimplexWeights k` / `BlendDomain k`**: Unifies continuous `.isomorphic` blending and discrete `.heteromorphic` `oneHotSimplex` switching with exact anchors.
- **`WarpDAG` & RK4 $SE(2)$ SVF Flow**: Acyclic dependency graph lowering deformations to a single 16-step RK4 ODE flow ($\det(J) > 0$).

### 4. Axiom 4 — `Op`, Co-Creation & Capabilities

- **Tri-Equal `Op`**: `Deform` (Abelian deltas), `Edit` (`topoEpoch` + descending multi-split confluence), and `Branch` (MVCC 3-way merge).
- **`Coalesce → SemanticDiff`**: Lossless folding of continuous drags into one exact net delta for AI comprehension.
- **`human_protected_safety`**: Guard preventing AI merges from silently overwriting protected vertices or keyframes.
- **`EncapsulatedAsset` & Structural Scope**: Native `SceneNode` boundary (`assetRef` + `assetKind: owned | external`) separating private internals from stable `PublicInterface` ports ([RFC-004 §4](specs/04-cocreate-diff-and-asset-protocol.md)).
- **Three-Domain Fractal Semantic Zoom**: Progressive **Double-Click Dive / `Esc` Collapse** + breadcrumb across `SceneTree`, `CurveComplex`, and `ActionTimeline`/`WarpDAG` ([RFC-004 §5](specs/04-cocreate-diff-and-asset-protocol.md)).

## 5. Legacy-to-v9.x Translation Table (For Reading Archived Docs & `log.md`)

| Legacy Term (Era 1 ECS / Era 2 SF) | v9.x Replacement |
|---|---|
| `LineCore` / `Manifold<Domain, T>` / `RibbonStroke` | `CurveComplex` (`Vertex`, `CurveEdge`, `HalfEdge`, `Face`) |
| Flat `parent_loop` / `RenderNode` *(deprecated)* | Inductive `SceneTree` (`SceneNode`) |
| `IS_CLIP` flag on `Stroke` | Orthogonal `SceneNode.clipFace : Option FaceId` |
| Field inverse $\Pi^\dagger$ | Composable `LawfulLens M V` |
| `se2_log` / `se2_exp_apply` pointwise blend *(deprecated)* | 16-step RK4 $SE(2)$ SVF ODE flow on `WarpDAG` |
| `StrokeOp` / `WastFn` / `FieldFn` / `(L => R)` | Tri-equal `Op` (`Deform`/`Edit`/`Branch`) + standard `Matter` library |
| `ZOrderDelta` / `TensorBuffer` / `IS_SUPERPOSITION` | Abolished (`SceneTree` order, `BitmapMatter`/`Stage3DMatter`, MVCC `Branch`) |
| Era 1 `Vec3` vertices & `3d-extension` | Pure 2D `CurveComplex` + `Stage3DMatter` (`projectPositiveWeight_exact`) |
