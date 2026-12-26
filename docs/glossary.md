---
type: Reference
title: "mo2d v9.1 Creator Guide & Glossary (EN / 中文)"
description: Everyday zero-jargon creator guide (vernacular layer + six-step loop), canonical v9.1 terminology covering all Five Orthogonal Axioms, single world coordinate system, and a legacy-to-v9.x translation table.
tags: [glossary, vernacular, creator-guide, ux, v9.1, v9.0, terminology, reference, sparse-track, semantic-zoom]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-26T03:38:04Z" }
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
| Turn a 2D head freely in 180°/360° using two simple turn actions without dummy UI proxy bones | **Frame Selector Lines & 3D Sphere** | `ActionTimeline` (Left↔Right + Down↔Up) + `FrameSelector` lines + `SphereRigMatter` (`evalSphereDualSelector` / Rigid $SO(3)$ Carrier $\oplus$ Covariant Residual) |
| Reuse actions, nest shots, or blend turn/expression/lip-sync timelines concurrently on stage | **Multiverse Timelines** | Parallel `ActionTimeline`s forked from Frame 0 coupled via non-owning `FrameSelector` reference slots & `WarpDAG` (stage layout & visibility live natively in `SceneTree`; reusable rigs seal in `EncapsulatedAsset`) |
| Fine-tune exact keyframe timing, easing curves, or instant front/back visibility flips inside an action | **Sparse Keyframe Tracks** | `Track<τ>` inside `ActionTimeline` (continuous `.isomorphic` Bézier curves vs. discrete `.heteromorphic` Step switches like `SceneNode.visible`, orthogonal to `opacity`) |
| Keep the canvas clean and drill into any rig, group, curve, or timeline only when needed | **Double-Click Dive / `Esc` Collapse** | Three-domain **Fractal Semantic Zoom** (`SceneTree` [incl. native `EncapsulatedAsset`], `CurveComplex`, `ActionTimeline`/`WarpDAG`) + breadcrumb bar |
| Drag a 3D reference ball, timeline, selector, or bone directly on the drawing | **Live Control Line** | `Visualizable` 2D line + composable bidirectional `LawfulLens` (`frameSelectorLens`, `sphereLens`) |
| Bend an elbow 180° without pinching or collapsing the sleeve | **Smooth Bend** | 16-step RK4 $SE(2)$ SVF flow on acyclic `WarpDAG` |
| Let AI draft, tweak it by hand, and have AI respect your hand-drawn edits | **Safe Co-Drawing** | `Coalesce → SemanticDiff`, MVCC `Branch`, `human_protected_safety` |
| Hand a finished character or nested sub-rig to an animator or game without letting them break internals | **External Reference Leaf & Drill-In Scope** | External reference = port-bearing leaf `SceneNode` (`assetRef`, no inline children → non-drillable, ports only); owned asset = branch `SceneNode` (outside = read-only port drive `Driver`; double-click = enter node for current-node-only `Builder` edits; child nodes require drilling in) |

### Six-Step Creator Loop

1. **Sketch**: Draw curves; drop endpoints onto existing lines to form T/Y-junctions and closed color regions with zero gaps.
2. **Shade**: Set left/right colors and softness along any dividing line for instant cel-shading or painterly diffusion.
3. **Group & Clip**: Organize regions cleanly in the tree, attach a face mask (`clipFace`), and pick `Multiply` for shadows or `Add` for glow.
4. **Rig & Animate**: Branch actions from Frame 0 (Left↔Right, Down↔Up, blinks, walks) and bind them directly to `FrameSelector` lines or a 3D `SphereRig`—zero dummy UI proxy bones, and every hand-drawn anchor pose stays 100% crisp.
5. **Co-Create with AI**: Ask AI to propose variations on a safe `Branch`; tweak any curve yourself knowing your hand edits are locked against silent AI overwrite.
6. **Package & Drive**: Publish your finished character behind clean control dials (`PublicInterface`) so downstream scenes mount it as a port-bearing external reference leaf (`Capability::Driver`)—and upgrade your v2 artwork later without breaking any existing animation.

### Timeline Planning Rules (Single vs. Parallel)

* **Co-occurrence test**: Can two states happen simultaneously (e.g., head turn + pitch, smile + blink)? Split them onto separate parallel timelines.
* **Scrub-path test**: Is every intermediate frame between A and B a valid path (e.g., Left 90° → Front 0° → Right 90°)? Share one timeline (`[-1, 1]` or `S^1`).
* **Anti-patterns**: Do not bundle concurrent moods into one `Expression_Set`, flatten 2D vowels (`M/A/I/U/E/O`) onto one 1D track (use `Jaw_Open` + `Lip_Shape`), bake 45° diagonal fixes into Frame 0, or bake velocity-dependent hair/cloth inertia into pose tracks (use `PhysicsStep`).

---

## Part II — Canonical v9.1 Glossary

### 1. Axiom 1 — `CurveComplex` (Pure 2D Geometry)

- **`CurveComplex`** (*曲线复形*): The sole geometric truth store $\mathcal{C} = (V, E, F)$ of `Vertex`, `CurveEdge`, `HalfEdge`, and `Face`—free of layer trees, clip flags, or privilege bits.
- **`Vertex`** (*双缓冲顶点*): Dual-buffered `(x, y, rho)` + `(prevX, prevY, prevRho)` with per-vertex `topoEpoch`; supports T-junctions and Y-junctions natively.
- **`PosWeight`** (*静态严格正有理权*): Static rational Bézier weight $w > 0$ (`PosWeight.always_pos`), exact for circular arcs/conics and closed under `Stage3DMatter` near-plane homographies.
- **Log-Radius `rho`** (*对数半径*): Unbounded additive parameter decoding physical stroke half-width via $r = r_{\text{unit}} e^{\rho} > 0$, preventing $r \le 0$ singularities.
- **`BilateralColor`** (*双边色 / 扩散曲线颜色*): `(left, right, softness)` color fiber on a `CurveEdge`. `left == right` yields a single-pass smooth gradient brushstroke; `left != right` acts as a harmonic **Diffusion Curve**.
- **`HalfEdge` & `Face`** (*有向半边与封闭面*): Adjacent regions share the exact same `CurveEdge` with opposite orientations (`he` and `he.flip`), guaranteeing zero-gap shared-edge coloring (`shared_edge_deform_zero_gap`).
- **Mother-Curve View Binding** (*母线视图绑定*): Lightweight non-duplicating bindings over a single canonical mother curve `c`—`+c/-c` for shared zero-gap seams/clipping intervals and `T_L(c)/T_R(c)` for complementary separating tear lips (`L + R = 2c`, proven in `V91Invariants.lean` as `binding_single_source_of_truth`).
- **Timeline Topology Invariance (`timeline_topo_invariant`)** (*时间线拓扑不变律*): Formal invariant (`V91Invariants.lean`) guaranteeing that within any `ActionTimeline` interval `[0, T]`, port drives and `.heteromorphic` step visibility switches never alter `CurveComplex`, `topoEpoch`, or protected keyframes.

## 2. Axiom 2 — `SceneTree` (Compositing, Projection & Single World Space)

- **`SceneTree` / `SceneNode`** (*归纳无环场景树*): Algebraic tree (`children : List SceneNode`) making parent cycles unrepresentable in the type system; optionally carries `assetRef` so external reference assets live as non-drillable port-bearing leaves (`children = []`) and owned assets live as drillable branch nodes.
- **`SceneNode` Zero Spatial Transform** (*场景树零空间变换*): `SceneNode` intentionally omits any `transform`/`offset` field so adjacent nodes sharing a `CurveComplex` edge never break `shared_edge_deform_zero_gap` or shift when draw order changes; cross-asset placement frames belong strictly to `WarpDAG` spatial mounting anchors / sockets.
- **Single World Coordinate System** (*唯一世界坐标系*): Infinite 2D desk (`Scalar × Scalar` in `Visualizable.projectLines`) uniting artwork, 3D reference spheres, `ActionTimeline` rails, `FrameSelector` filmstrips, handles, and `WarpDAG` links under one rigid camera projection—forbidding separate UI/viewport coordinate remapping and using camera zoom strictly for in-place semantic LOD. Intrinsic mathematical operator frames (curve `(u*, v)` tubular fiber, Frame-0 snapshot delta basis, `SE(2)` `SvfHandle` pivot, 3D rigid carrier pivot, inverse-warped `Face.rest_bbox` UV) remain local solely inside their pure evaluators.
- **`clipFace`** (*正交裁剪面*): `Option FaceId` referencing strictly a closed `Face` (never open edges, never physics colliders).
- **`BlendMode`** (*极简四态混合模式*): `Normal | Multiply | Screen | Add`.
- **`Visualizable`** (*视觉一元论投影*): Typeclass projecting geometry, skeletons, reference spheres, 3D cameras, action timelines, and frame selectors uniformly into 2D visual lines without conflating their underlying algebraic types.
- **Single Stylized Rendering Sink (`single_sink_no_direct_carrier_rgb`)** (*单一风格化渲染出口*): Type-level boundary (`V91Invariants.lean`) ensuring 3D carriers emit only unstyled geometry/normal/depth/light facts (`P, N_eff, Z, L`), never raw RGB—routing all pixels through one unified 2D stylized sink (`evalSingleStylizedSink`).

## 3. Axiom 3 — `Matter`, `LawfulLens`, Multiverse `ActionTimeline`, `FrameSelector`, `BlendSpace` & `WarpDAG`

- **`Matter`** (*无形高维驱动体*): Invisible high-dimensional driving systems (`TimelineMatter`/`ActionTimeline` + `FrameSelector`, `SphereRigMatter`, `SkeletonMatter`, `Stage3DMatter`, `ParticleMatter`, `BitmapMatter`, plus decoupled stateful `PhysicsStep`).
- **`ActionTimeline`** (*多元宇宙动作时间线*): An atomic parallel timeline rooted at Frame 0 ($\mathcal{W}_0$) or a parent fork point—one timeline is one universe. The **Main Timeline** is simply the default global action (`isMainDefault = true`) driven by the playback clock; all other timelines superpose non-destructively along `WarpDAG`, project as 2D lines inside `SceneTree` (`matterVisual`), and seal into `EncapsulatedAsset` when packaged for reuse.
- **`Track<τ>`** (*稀疏关键帧轨道*): Generic sparse per-target keyframe function `(target: Address<τ>, keys: SortedMap<Tick, Key<τ>>)` inside an `ActionTimeline`. Continuous `.isomorphic` tracks interpolate via Bézier easing curves; discrete `.heteromorphic` tracks (such as `SceneNode.visible` for front/back 180° switches, orthogonal to continuous `opacity`) lock to Step / `oneHotSimplex` transitions. Addressable as `(timelineId, targetAddress, tick)` for `Op` edits and `HumanProtectionSet` pinning, and ontologically distinct from read-only external media blobs (`BitmapMatter` / audio).
- **`FrameSelector`** (*一级帧选择器线*): First-class 2D control line and non-owning reference container (`frameSelectorLens : LawfulLens FrameSelector (Nat × Nat)` on its primary slot, plus optional multi-timeline `FrameSelectorEntry` slots `(timelineId, frameTick, weight, minTick?, maxTick?)`) enabling many-to-many sampling of `ActionTimeline`s with zero dummy UI proxy bones. Composing Horizontal + Vertical selectors with `SphereRigMatter` (`evalSphereDualSelector`) fuses a 180° free head turn (`sphereDualSelector_axis_exact`, `sphereDualSelector_commute`).
- **Rigid $SO(3)$ Carrier $\oplus$ Covariant Artistic Residual** (*刚体 $SO(3)$ 载波 $\oplus$ 协变艺术残差*): Singularity-free decomposition (`MatterLens.lean`) lifting orthogonal H/V timelines via closed-form least-squares depth `estZ` (falling back to prior `zRef`) onto a rigid 3D carrier $\Phi(\theta, \phi)$, then adding covariantly transported artist residuals $W_H(\phi)\delta_H + W_V(\theta)\delta_V$ plus artist-owned $\Delta_k^{\text{corr}}$ fixes—zero `1 / weightCorr` singularity, exact on rigid 3D inputs, exact on principal axes, and bounded on diagonals.
- **`LawfulLens M V`** (*可复合合法双向透镜*): `(get, put)` pair obeying `GetPut`, `PutGet`, and `PutPut` (replacing non-existent field inverses $\Pi^\dagger$); composes cleanly via `LawfulLens.compose`.
- **`SimplexWeights k` / `BlendDomain k`** (*统一单纯形混合空间*): Unifies smooth `.isomorphic` convex/weighted-delta pose blending and discrete `.heteromorphic` topological switching (`oneHotSimplex`) with 100% bit-exact anchor reproduction (`anchor_reproduction_exact`).
- **`WarpDAG` & RK4 $SE(2)$ SVF Flow** (*无环变形图与定常速度场流*): Acyclic dependency graph (`warpDag_no_cycle`, covering cross-timeline selectors) lowering continuous deformations to a single 16-step RK4 $SE(2)$ ODE flow ($\det(J) > 0$).

## 4. Axiom 4 — `Op`, Co-Creation & Capabilities

- **Tri-Equal `Op`** (*三元平权操作集*): `Deform` (Abelian snapshot deltas), `Edit` (per-entity `topoEpoch` & descending multi-split confluence), and `Branch` (MVCC isolated overlays + checked 3-way merge).
- **`Coalesce → SemanticDiff`** (*无损折叠语义差分*): Algebraic folding of hundreds of drag frames into one exact net delta for AI understanding (`coalesce_deform_exact`).
- **`human_protected_safety`** (*人类精修防覆盖保护*): Formal invariant ensuring AI merges can never silently overwrite human-edited or pinned entities (vertices and keyframes).
- **`EncapsulatedAsset` & Structural Scope (`Capability`)** (*资产节点与结构作用域*): Native `SceneNode` boundary (`assetRef`) separating private `privateComplex`/`privateMatters` from stable typed `PublicInterface` ports with zero manual lock button. An **external reference asset** is a port-bearing leaf `SceneNode` (`children = []`)—non-drillable and strictly `Capability::Driver`. An **owned asset** is a drillable branch `SceneNode`: standing outside drives ports read-only (`Driver`), while double-clicking enters the node for **current-node-only** `Builder` edits (child nodes remain read-only until drilled into; `worldDriver_preserves_rig`, `worldUpgrade_preserves_driver_script`).
- **Three-Domain Fractal Semantic Zoom (Expand / Collapse)** (*三域分形语义缩放展开/收起*): Canvas-first progressive disclosure across the three orthogonal domains—(1) `SceneTree` (hosting owned drillable assets and non-drillable external-reference leaf nodes), (2) `CurveComplex`, and (3) `ActionTimeline`/`WarpDAG` (paired with MVCC `Branch` diff review)—using one uniform **Double-Click Dive / `Esc` Collapse** + top breadcrumb interaction.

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
