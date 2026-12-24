---
type: Reference
title: "mo2d v9.0 Creator Guide & Glossary (EN / 中文)"
description: Everyday zero-jargon creator guide (vernacular layer + six-step loop), canonical v9.0 terminology covering all Five Orthogonal Axioms, and a legacy-to-v9.0 translation table.
tags: [glossary, vernacular, creator-guide, ux, v9.1, v9.0, terminology, reference, sparse-track, semantic-zoom]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-23T16:28:00Z" }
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

| What You Want to Do | Everyday Concept | Under the Hood (v9.1) |
|---|---|---|
| Color adjacent regions (skin + shadow) with zero white gap when animated | **Shared Line** | Adjacent `Face`s share one `CurveEdge` (`HalfEdge` / `flip`) |
| Paint soft gradients or crisp anime cel-shading without messy layers | **Two-Sided Color Line** | `BilateralColor` (`left`, `right`, `softness`) Diffusion Curve |
| Clip eyes inside the face or add glowing highlights / multiply shadows | **Group & Mask** | Acyclic `SceneTree`, `clipFace`, 4-state `BlendMode` (`Normal`/`Multiply`/`Screen`/`Add`) |
| Turn a 2D head freely in 180°/360° using two simple turn actions without dummy bones | **Frame Selector Lines & 3D Sphere** | `ActionTimeline` (Left↔Right + Down↔Up) + `FrameSelector` lines + `SphereRigMatter` (`evalSphereDualSelector`) |
| Reuse actions, nest shots, or blend turn/expression/lip-sync timelines concurrently on stage | **Multiverse Timelines** | Parallel `ActionTimeline`s forked from Frame 0 coupled via `FrameSelector` & `WarpDAG` (stage layout & visibility live natively in `SceneTree`; reusable rigs seal in `EncapsulatedAsset`) |
| Fine-tune exact keyframe timing, easing curves, or instant front/back visibility flips inside an action | **Sparse Keyframe Tracks** | `Track<τ>` inside `ActionTimeline` (continuous `.isomorphic` Bézier curves vs. discrete `.heteromorphic` Step switches like `SceneNode.visible`, orthogonal to `opacity`) |
| Keep the canvas clean and drill into any rig, group, curve, or timeline only when needed | **Double-Click Dive / `Esc` Collapse** | Four-domain **Semantic Zoom** (`EncapsulatedAsset`, `SceneTree`, `CurveComplex`, `ActionTimeline`/`WarpDAG`) + breadcrumb bar |
| Drag a 3D reference ball, timeline, selector, or bone directly on the drawing | **Live Control Line** | `Visualizable` 2D line + bidirectional `LawfulLens` (`frameSelectorLens`, `sphereLens`) |
| Bend an elbow 180° without pinching or collapsing the sleeve | **Smooth Bend** | 16-step RK4 $SE(2)$ SVF flow on acyclic `WarpDAG` |
| Let AI draft, tweak it by hand, and have AI respect your hand-drawn edits | **Safe Co-Drawing** | `Coalesce → SemanticDiff`, MVCC `Branch`, `human_protected_safety` |
| Hand a finished character or nested sub-rig to an animator or game without letting them break internals | **Asset Node & Per-Node Seal** | `EncapsulatedAsset` as a native `SceneNode` (`assetRef` + per-node `sealed`): outside = drive ports, double-click = enter node (`Builder`), per-node seal = read-only `Capability::Driver` |

### Six-Step Creator Loop

1. **Sketch**: Draw curves; drop endpoints onto existing lines to form T/Y-junctions and closed color regions with zero gaps.
2. **Shade**: Set left/right colors and softness along any dividing line for instant cel-shading or painterly diffusion.
3. **Group & Clip**: Organize regions cleanly in the tree, attach a face mask (`clipFace`), and pick `Multiply` for shadows or `Add` for glow.
4. **Rig & Animate**: Branch actions from Frame 0 (Left↔Right, Down↔Up, blinks, walks) and bind them directly to `FrameSelector` lines or a 3D `SphereRig`—zero dummy slider bones, and every hand-drawn anchor pose stays 100% crisp.
5. **Co-Create with AI**: Ask AI to propose variations on a safe `Branch`; tweak any curve yourself knowing your hand edits are locked against silent AI overwrite.
6. **Package & Drive**: Seal your finished character behind clean control dials (`PublicInterface`) so animators, performers, and games can drive it safely—and upgrade your v2 artwork later without breaking any existing animation.

---

## Part II — Canonical v9.1 Glossary

### 1. Axiom 1 — `CurveComplex` (Pure 2D Geometry)

- **`CurveComplex`** (*曲线复形*): The sole geometric truth store $\mathcal{C} = (V, E, F)$ of `Vertex`, `CurveEdge`, `HalfEdge`, and `Face`—free of layer trees, clip flags, or privilege bits.
- **`Vertex`** (*双缓冲顶点*): Dual-buffered `(x, y, rho)` + `(prevX, prevY, prevRho)` with per-vertex `topoEpoch`; supports T-junctions and Y-junctions natively.
- **`PosWeight`** (*静态严格正有理权*): Static rational Bézier weight $w > 0$ (`PosWeight.always_pos`), exact for circular arcs/conics and closed under `Stage3DMatter` near-plane homographies.
- **Log-Radius `rho`** (*对数半径*): Unbounded additive parameter decoding physical stroke half-width via $r = r_{\text{unit}} e^{\rho} > 0$, preventing $r \le 0$ singularities.
- **`BilateralColor`** (*双边色 / 扩散曲线颜色*): `(left, right, softness)` color fiber on a `CurveEdge`. `left == right` yields a single-pass smooth gradient brushstroke; `left != right` acts as a harmonic **Diffusion Curve**.
- **`HalfEdge` & `Face`** (*有向半边与封闭面*): Adjacent regions share the exact same `CurveEdge` with opposite orientations (`he` and `he.flip`), guaranteeing zero-gap shared-edge coloring (`shared_edge_deform_zero_gap`).

## 2. Axiom 2 — `SceneTree` (Compositing & Projection)

- **`SceneTree` / `SceneNode`** (*归纳无环场景树*): Algebraic tree (`children : List SceneNode`) making parent cycles unrepresentable in the type system; optionally carries `assetRef` and per-node `sealed` so `EncapsulatedAsset`s live natively inside the tree.
- **`clipFace`** (*正交裁剪面*): `Option FaceId` referencing strictly a closed `Face` (never open edges, never physics colliders).
- **`BlendMode`** (*极简四态混合模式*): `Normal | Multiply | Screen | Add`.
- **`Visualizable`** (*视觉一元论投影*): Typeclass projecting geometry, skeletons, reference spheres, 3D cameras, action timelines, and frame selectors uniformly into 2D visual lines without conflating their underlying algebraic types.

## 3. Axiom 3 — `Matter`, `LawfulLens`, Multiverse `ActionTimeline`, `FrameSelector`, `BlendSpace` & `WarpDAG`

- **`Matter`** (*无形高维驱动体*): Invisible high-dimensional driving systems (`TimelineMatter`/`ActionTimeline` + `FrameSelector`, `SphereRigMatter`, `SkeletonMatter`, `Stage3DMatter`, `ParticleMatter`, `BitmapMatter`, plus decoupled stateful `PhysicsStep`).
- **`ActionTimeline`** (*多元宇宙动作时间线*): An atomic parallel timeline rooted at Frame 0 ($\mathcal{W}_0$) or a parent fork point—one timeline is one universe. The **Main Timeline** is simply the default global action (`isMainDefault = true`) driven by the playback clock; all other timelines superpose non-destructively along `WarpDAG`, project as 2D lines inside `SceneTree` (`matterVisual`), and seal into `EncapsulatedAsset` when packaged for reuse.
- **`Track<τ>`** (*稀疏关键帧轨道*): Generic sparse per-target keyframe function `(target: Address<τ>, keys: SortedMap<Tick, Key<τ>>)` inside an `ActionTimeline`. Continuous `.isomorphic` tracks interpolate via Bézier easing curves; discrete `.heteromorphic` tracks (such as `SceneNode.visible` for front/back 180° switches, orthogonal to continuous `opacity`) lock to Step / `oneHotSimplex` transitions. Addressable as `(timelineId, targetAddress, tick)` for `Op` edits and `HumanProtectionSet` pinning, and ontologically distinct from read-only external media blobs (`BitmapMatter` / audio).
- **`FrameSelector`** (*一级帧选择器线*): First-class 2D control line (`frameSelectorLens : LawfulLens FrameSelector (Nat × Nat)`) directly selecting `(frameTick, weight)` on a target `ActionTimeline` with zero dummy proxy bones. Composing Horizontal + Vertical selectors with `SphereRigMatter` (`evalSphereDualSelector`) fuses a 180° free head turn (`sphereDualSelector_axis_exact`, `sphereDualSelector_commute`).
- **`LawfulLens M V`** (*可复合双向透镜*): `(get, put)` pair obeying `GetPut`, `PutGet`, and `PutPut` (replacing non-existent field inverses $\Pi^\dagger$); composes cleanly via `LawfulLens.compose`.
- **`SimplexWeights k` / `BlendDomain k`** (*大一统单形混合空间*): Unifies smooth `.isomorphic` convex/weighted-delta pose blending and discrete `.heteromorphic` topological switching (`oneHotSimplex`) with 100% bit-exact anchor reproduction (`anchor_reproduction_exact`).
- **`WarpDAG` & RK4 $SE(2)$ SVF Flow** (*无环变形图与定常速度场流*): Acyclic dependency graph (`warpDag_no_cycle`, covering cross-timeline selectors) lowering continuous deformations to a single 16-step RK4 $SE(2)$ ODE flow ($\det(J) > 0$).

## 4. Axiom 4 — `Op`, Co-Creation & Capabilities

- **Tri-Equal `Op`** (*三元平权操作集*): `Deform` (Abelian snapshot deltas), `Edit` (per-entity `topoEpoch` & descending multi-split confluence), and `Branch` (MVCC isolated overlays + checked 3-way merge).
- **`Coalesce → SemanticDiff`** (*无损折叠语义差分*): Algebraic folding of hundreds of drag frames into one exact net delta for AI understanding (`coalesce_deform_exact`).
- **`human_protected_safety`** (*人类精修防覆盖保护*): Formal invariant ensuring AI merges can never silently overwrite human-edited or pinned entities.
- **`EncapsulatedAsset` & Per-Node Seal (`Capability`)** (*资产节点与节点级封口*): Native `SceneNode` boundary (`assetRef` + `sealed`) separating private `privateComplex`/`privateMatters` from stable typed `PublicInterface` ports. Standing outside a node drives ports (`Driver`); double-clicking an unsealed node enters its interior (`Builder`, while nested child assets remain `Driver` until entered); sealing any node locks its subtree to read-only `Capability::Driver` (`worldDriver_preserves_rig`, `worldUpgrade_preserves_driver_script`).
- **Fractal Semantic Zoom (Expand / Collapse)** (*分形语义缩放展开/收起*): Canvas-first progressive disclosure walking recursively down `SceneTree` (hosting native `EncapsulatedAsset` nodes) into leaf `CurveComplex` anatomy and 3-level `ActionTimeline` / `WarpDAG` views using one uniform **Double-Click Dive / `Esc` Collapse** + top breadcrumb interaction.

## 5. Legacy-to-v9.0 Translation Table (For Reading Archived Docs & `log.md`)

| Legacy Term (Era 1 ECS / Era 2 SF) | v9.0 Replacement |
|---|---|
| `LineCore` / `Manifold<Domain, T>` / `RibbonStroke` | `CurveComplex` (`Vertex`, `CurveEdge`, `HalfEdge`, `Face`) |
| Flat `parent_loop` / `RenderNode` *(deprecated)* | Inductive `SceneTree` (`SceneNode`) |
| `IS_CLIP` flag on `Stroke` | Orthogonal `SceneNode.clipFace : Option FaceId` |
| Field inverse $\Pi^\dagger$ | Composable `LawfulLens M V` |
| `se2_log` / `se2_exp_apply` pointwise blend *(deprecated)* | 16-step RK4 $SE(2)$ SVF ODE flow on `WarpDAG` |
| `StrokeOp` / `WastFn` / `FieldFn` / `(L => R)` | Tri-equal `Op` (`Deform`/`Edit`/`Branch`) + standard `Matter` library |
| `ZOrderDelta` / `TensorBuffer` / `IS_SUPERPOSITION` | Abolished (`SceneTree` order, `BitmapMatter`/`Stage3DMatter`, MVCC `Branch`) |
| Era 1 `Vec3` vertices & `3d-extension` | Pure 2D `CurveComplex` + `Stage3DMatter` (`projectPositiveWeight_exact`) |
