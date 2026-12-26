---
type: Reference
title: "mo2d v9.1 Product Overview, Vision & Flagship Highlights"
description: Unified product vision, positioning, 14 flagship selling points & target scenarios (including v9.1 multiverse ActionTimelines, first-class FrameSelector lines, and 3D sphere dual-selector 180° head turns), formal Lean 4 traceability (formal/Mo2dV9/), and honest architectural boundaries of mo2d v9.1.
tags: [overview, vision, highlights, scenarios, positioning, v9.1, visual-monism, ontological-orthogonality, live2d, cocreation, video-retargeting, builder-driver, gpu-isomorphism, 2d-raytracing, action-timeline, frame-selector, sparse-track, semantic-zoom]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-26T08:27:31Z" }
sources:
  - id: whitepaper-v9
    resource: /whitepaper-v9.md
    title: "This bundle: Technical Whitepaper v9.1"
  - id: architecture-doc
    resource: /architecture.md
    title: "This bundle: System Architecture & Dataflow"
  - id: legal-risks-doc
    resource: /legal-risks.md
    title: "This bundle: Legal Risk Register"
---

**English** | [简体中文](overview.zh-CN.md)

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# mo2d v9.1 Product Overview, Vision & Flagship Highlights

> **One-Sentence Positioning**: mo2d does not compete with 3D engines on photorealistic 3D modeling/path tracing, nor with pixel-video models on raw photography; it owns the high-leverage space of **controllable, directly editable, zero-flicker, high-frame-rate 2D/2.5D living vector worlds built jointly by humans, code, and AI**.

---

## Part I — Vision: Visual Monism, Ontological Orthogonality

### 1. The Split We End

Modern 2D creation—complex vector illustration, Live2D-class interactive avatars, studio 2D animation, and AI-native games—is trapped between two failed extremes:
1. **Fragmented Legacy Silos**: Layers, triangle mesh cages, timelines, bone weights, and black-box scripts live in separate panels with incompatible rules. Humans drown in UI overhead, and AI cannot reason over or safely edit the underlying structure.
2. **Overloaded Monoliths**: Collapsing geometry, compositing trees, clipping, physics walls, and 3D rigs into one single struct looks simple on paper but breaks under formal scrutiny (cycles, shared-edge seams, non-existent inverses, and accidental rig destruction).

### 2. The v9.1 Principle & Three Co-Equal Citizens

mo2d v9.1 resolves this tension with one guiding law[^whitepaper-v9]:
- **Visual Monism (`Visualizable`) & Three-Domain Fractal Semantic Zoom**: Everything on the canvas—ink outlines, shared-edge color fills, Diffusion Curves, 3D head-turn reference spheres, skeletons, 3D camera frustums, multiverse `ActionTimeline` rails, and first-class `FrameSelector` lines—projects cleanly into **2D lines**. Creators progressively drill into `SceneTree` (where `assetKind: external` references are non-drillable port-only nodes and `assetKind: owned` assets are editable only at the active dived node), `CurveComplex`, and `ActionTimeline` / `WarpDAG` via one uniform **Double-Click Dive / `Esc` Collapse** + breadcrumb model.
- **Ontological Orthogonality (Five Axioms)**: Beneath the unified visual surface, geometry (`CurveComplex`), compositing hierarchy (`SceneTree`), invisible high-dimensional drivers (`Matter` / `LawfulLens` / `BlendSpace` / `WarpDAG`), and collaboration (`Op` / `Capability`) remain strictly decoupled types—each constructively proven in Lean 4.14.0 (`formal/Mo2dV9/`).

On this single truth layer, **three co-equal citizens** collaborate seamlessly:
- **Humans** bring artistic taste, direct stroke sculpting, and creative direction—protected by `human_protected_safety` so AI never silently overwrites hand-refined art.
- **Code** provides rock-solid 120Hz determinism, RK4 $SE(2)$ SVF deformation, multiverse `ActionTimeline` / `FrameSelector` evaluation, and `Capability::Driver` safety.
- **AI** drafts scenes, expands detail, and iterates with humans through lossless `Coalesce → SemanticDiff`, disjoint auto-rebase, isolated MVCC `Branch` previews, and typed `EncapsulatedAsset` ports.

By separating **Builders** ("build the car": sculpting private `CurveComplex` topology and `Matter` rigs behind a stable `PublicInterface`) from **Drivers** ("drive the car": animating, performing, or scripting solely through public ports), mo2d scales from a solo artist sketching with an AI partner to a studio upgrading character artwork v1 → v2 without breaking a single animation clip or game script.

---

## Part II — Eight Primary Showcase Highlights

Every claim below traces directly to the Five Orthogonal Axioms and machine-checked Lean 4 kernel (`formal/Mo2dV9/`)[^whitepaper-v9][^architecture-doc].

### 1. Complex Gradient-Brushstroke Vector Characters
* **Capability**: Draw richly shaded anime, painterly, and ink-wash characters purely with curves—combining smooth longitudinal/transverse $(u, v)$ single-pass gradient brushstrokes, zero-gap shared-edge cel coloring, and soft harmonic color transitions via bilateral **Diffusion Curves** (`BilateralColor`)[^whitepaper-v9].
* **Why It Matters**: Eliminates overlapping-stamp alpha blotches and anti-aliasing cracks between adjacent color regions (`shared_edge_deform_zero_gap`).

### 2. Live2D-Class Real-Time Digital Avatars
* **Capability**: Drive 120Hz interactive 2.5D avatars using resolution-independent vector curves (or imported PSD textures via `BitmapMatter`), coupling Horizontal (Left↔Right) + Vertical (Down↔Up) `FrameSelector` lines with `SphereRigMatter` ($\cos\phi$ polar contraction + relative-delta summation for a zero-dummy-bone 180° free head turn), `BlendMode` (`Normal | Multiply | Screen | Add`) shading, discrete expression/hand hot-swaps (`oneHotSimplex`), and optional secondary hair/cloth physics (`PhysicsStep`).
* **Why It Matters**: Stays razor-sharp at 4K/8K, eliminates redundant UI proxy bones and triangle-mesh tearing, and exposes clean named ports for both human performers and AI agents.

### 3. Reference Dance Video → 2D Vector Character Retargeting
* **Capability**: Feed pose, head orientation, expression, and camera trajectories extracted by upstream CV/AI models directly into `TimelineMatter` and public `EncapsulatedAsset` ports—driving `SkeletonMatter` (16-step RK4 SVF flow), `SphereRigMatter` (omni-directional turns & flips), and `Stage3DMatter` (synchronized camera motion).
* **Why It Matters**: Unlike pixel-to-pixel video diffusion (which melts fingers, loses identity, and flickers), mo2d outputs living, zero-flicker vector truth where any silhouette or beat can be refined by dragging a curve in one second.
* **Honest Boundary**: Near-frontal dances ($\approx \pm 35^\circ$) work directly from a single rigged frontal view; full $360^\circ$ turns require multi-view anchor artwork (side/back views authored by an artist or AI on `SphereRigMatter` / `SkeletonMatter`) before driving.

### 4. Iterative Human↔AI Round-Trip Co-Creation Loop
* **Capability**: True back-and-forth co-creation on one shared canvas: **AI drafts → Human directly refines curves on stage → AI understands Human's exact edits via lossless `SemanticDiff` (`coalesce_deform_exact`) and continues collaborating**—with automatic disjoint rebase (`disjoint_human_ai_commute`) and hard protection against AI silently overwriting human-refined entities (`human_protected_safety`)[^whitepaper-v9].

### 5. "Build the Car vs. Drive the Car" Production Encapsulation
* **Capability**: Strict role separation via `EncapsulatedAsset`, `PublicInterface` (`List PortSpec`), and `Capability` (`builder | driver`). Riggers/artists (`builder`) encapsulate private `CurveComplex` topology and internal rigs behind stable named lens ports; animators, VTubers, gameplay code, and AI directors (`driver`) pilot finished assets with a formal proof that no driver script can ever corrupt private geometry (`worldDriver_preserves_rig`)[^whitepaper-v9].

### 6. Code-Defined Custom Line-to-Line Linkages
* **Capability**: Two clean, safe programming channels for custom line couplings without black-box side-effect scripts:
  1. **Continuous 120Hz Coupling**: Pure functional `Matter` evaluators mounted onto the acyclic `WarpDAG` (e.g., line length/curvature driving another line's width, color, or `SimplexWeights`), statically guaranteed cycle-free for arbitrary cycle lengths $k \ge 1$ (`warpDag_no_cycle`);
  2. **Event & Procedural Coupling**: Gameplay or procedural code acting as a first-class citizen (`AgentKind.code`) emitting typed `WorldOp`s through `worldStep` / `worldRun`.

### 7. High Performance & CPU/GPU Isomorphism
* **Capability**: Orthogonal separation between low-frequency control/topology on CPU (`< 0.2ms/frame` for `Op` reduction, `LawfulLens`, `WarpDAG` topological sort, and `SceneTree` flattening) and high-frequency data-parallel computation (`SimplexWeights`, 16-step RK4 SVF ODE flow, `Stage3D` projective weights, `ParticleMatter`, curve rasterization) sharing the exact same pure-function kernel semantics across **CPU SIMD Oracle** (deterministic headless tests/fallback) and **GPU WGSL Compute** (`wgpu`, 120Hz+ real-time rendering)[^architecture-doc].
* **Why No Generic Core ECS Is Needed**: The kernel uses typed flat SoA arenas, fixed pools, and explicit `WarpDAG` scheduling—achieving full data-oriented cache locality and zero-copy GPU `StorageBuffer` parity without archetype churn or pointer-cycle regressions. Large games remain free to run an external Gameplay ECS that simply calls `drivePort` on encapsulated mo2d assets.

### 8. 2D Real-Time Ray Tracing & Global Illumination (plus 2.5D Lighting)
* **Capability**: Because `CurveComplex` resides on the GPU as flat analytic quadratic rational Bézier edges and closed faces, optional downstream GPU render extensions can execute **2D Sphere Tracing / Radiance Cascades GI** (noise-free soft shadows, emissive neon strokes, colored multi-bounce diffuse lighting at ~1ms in 1080p) and **2.5D character shading** (cel terminators, rim lights, inter-layer shadows via `Stage3DMatter` depth + MVC pseudo-normal domes), composited through Axiom 2's `Multiply` / `Add` / `Screen` modes with zero core pollution.
* **Honest Boundary**: Public copy must state **2D Real-Time Ray Tracing / 2D GI & 2.5D Lighting**—not photorealistic 3D physical path tracing, as the geometric truth is pure 2D curves rather than 3D volume meshes.

---

## Part III — Six Additional Structural Differentiators

| # | Differentiator | Core Value | Formal / Architectural Backing |
|---|---|---|---|
| **9** | **Edit-Equals-Runtime, Multiverse Timelines & Sparse Tracks** | The Main Timeline is itself a default global `ActionTimeline`, and all actions fork as a multiverse from Frame 0 ($\mathcal{W}_0$) with sparse per-target `Track<τ>` keyframes (continuous `.isomorphic` Bézier curves vs. discrete `.heteromorphic` Step switches like `SceneNode.visible`) sampled non-destructively via `FrameSelector` lines—unifying $O(1)$ authoring and 120Hz gameplay with zero export loss. | Axiom 3 (`ActionTimeline`, `Track<τ>`, `FrameSelector`, `WarpDAG`), Axiom 4 (`WorldOp`) |
| **10** | **2D Intuition Controlling 3D Expression** | Manipulate 3D reference spheres coupled with Dual `FrameSelector` lines (180° free head turn), 3D cameras, depth of field, and page/body flips directly as 2D lines—zero 3D modeling viewport and zero dummy UI proxy bones required. | Axiom 2 (`Visualizable`), Axiom 3 (`SphereRigMatter`, `FrameSelector`, `Stage3DMatter`, `projectPositiveWeight_exact`) |
| **11** | **Zero Candy-Wrapper Collapse & Zero-Gap Seams** | Severe limb bends ($\pm 210^\circ$) never invert or self-fold ($\min \det(J) > 0$), and shared-edge faces never crack apart during deformation. | Axiom 1 (`shared_edge_deform_zero_gap`), Layer B (`verify/falsify_continuous.ts` SVF RK4 gate) |
| **12** | **Non-Breaking Visual Upgrades for Assets** | Artists can completely redraw a character from v1 to v2; as long as `publicPorts` match, all existing timelines, dances, and game scripts run with zero breakage. | Axiom 4 (`upgrade_preserves_driver_script`), `WorldMachine.lean` (`worldUpgrade_preserves_driver_script`) |
| **13** | **Git-Style Zero-Pollution Branching (MVCC)** | Explore multiple AI styles or animation drafts in isolated candidate branches with zero canvas pollution and 3-way checked merge (`topoEpoch` + human lock). | Axiom 4 (`worldBranch_zero_pollution`, `worldBranch_merge_preserves_wf`, `versioned_merge_catches_split`) |
| **14** | **Tiny Vector Footprint, Infinite Resolution & Verified Open Core** | Compact vector assets scale crisply to 4K/8K (with optional PSD bitmap mixing), backed by a **0-`sorry`, 0-`Classical.choice` Lean 4.14.0 kernel** and permissive **MIT OR Apache-2.0** dual licensing. | Axiom 5 (`formal/Mo2dV9/` 6 proof modules + `ExportTrace.lean`, 50+ theorems), `legal-risks.md` R8[^legal-risks-doc] |

---

## Part IV — Two Production Co-Creation Workflows (3D Carrier × 2D Artistry)

Combining Axiom 3's verified `Carrier ⊕ Residual` decomposition with Axiom 2's Single Stylized Rendering Sink and Axiom 4's protected-keyframe co-creation unlocks two high-efficiency authoring pipelines with zero style seam[^whitepaper-v9]:

1. **Workflow A — Reference 3D Character → Covariant 2D Artistic Overlay**: Existing 3D characters or proxy meshes serve purely as invisible rigid carriers $\Phi_{\text{3D}}$ supplying volume, depth ordering, 3D camera projection, and surface normals. Artists sculpt stylized 2D profiles, exaggerated silhouettes, and painterly strokes as covariant residuals $\delta_H / \delta_V$, rendered through the exact same 2D diffusion/brush sink as the background.
2. **Workflow B — Concept Sheet → Draft 3D / Exact H·V Timelines → Human-Protected Refinement**: Single-image-to-3D inference is mathematically under-constrained on occluded rear geometry and hair layers. Rather than treating generated 3D meshes as final pixels, AI-generated assets act strictly as **draft carriers** that bootstrap orthogonal `OrthoView_H` / `OrthoView_V` timelines and closed-form depth `ẑ`. Humans then refine linework, residuals $\delta$, and `.heteromorphic` handoffs through MVCC `Branch` previews and `HumanProtectionSet` keyframe pinning—giving AI structural leverage while keeping final artistic judgment firmly human-owned.

---

## Part V — Naming & Scope Discipline

* **`2d` ("2D in Name and in Fact")**: Geometric truth (`CurveComplex`) and human/AI interaction (`Visualizable`) are strictly 2D; 3D reference rigs (`SphereRigMatter`, `Stage3DMatter`) exist solely to guide 2D output[^whitepaper-v9].
* **`mo` (Engineering Codename)**: Per the Legal Risk Register (`R2`), `mo2d` is positioned as the engine engineering codename (product branding to be selected separately outside `mo-` root collisions), while semantically echoing **Motion** (controlled dynamical system $\mathcal{W}_{t+1} = \mathsf{Step}(\mathcal{W}_t, \Delta t, \mathcal{I}_t)$) and **Morph** (continuous `Deform` & `BlendSpace`)[^legal-risks-doc].
