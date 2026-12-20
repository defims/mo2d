---
type: Reference
title: "mo2d v9.0 Glossary (EN / 中文)"
description: Canonical v9.0 terminology covering all Five Orthogonal Axioms (CurveComplex, SceneTree, Matter/LawfulLens/BlendSpace/WarpDAG, Op/SemanticDiff/EncapsulatedAsset, Lean 4 / Falsification Gates) plus a legacy-to-v9.0 translation table.
tags: [glossary, v9.0, terminology, reference]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-20T15:18:13Z" }
sources:
  - id: whitepaper-v9
    resource: /whitepaper-v9.md
    title: "This bundle: Technical Whitepaper v9.0"
---

**English** | [简体中文](glossary.zh-CN.md)

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# mo2d v9.0 Glossary

Canonical terms defined by [Technical Whitepaper v9.0](whitepaper-v9.md) and `formal/Mo2dV9/`[^whitepaper-v9].

## 1. Axiom 1 — `CurveComplex` (Pure 2D Geometry)

- **`CurveComplex`** (*曲线复形*): The sole geometric truth store $\mathcal{C} = (V, E, F)$ of `Vertex`, `CurveEdge`, `HalfEdge`, and `Face`—free of layer trees, clip flags, or privilege bits.
- **`Vertex`** (*双缓冲顶点*): Dual-buffered `(x, y, rho)` + `(prevX, prevY, prevRho)` with per-vertex `topoEpoch`; supports T-junctions and Y-junctions natively.
- **`PosWeight`** (*静态严格正有理权*): Static rational Bézier weight $w > 0$ (`PosWeight.always_pos`), exact for circular arcs/conics and closed under `Stage3DMatter` near-plane homographies.
- **Log-Radius `rho`** (*对数半径*): Unbounded additive parameter decoding physical stroke half-width via $r = r_{\text{unit}} e^{\rho} > 0$, preventing $r \le 0$ singularities.
- **`BilateralColor`** (*双边色 / 扩散曲线颜色*): `(left, right, softness)` color fiber on a `CurveEdge`. `left == right` yields a single-pass smooth gradient brushstroke; `left != right` acts as a harmonic **Diffusion Curve**.
- **`HalfEdge` & `Face`** (*有向半边与封闭面*): Adjacent regions share the exact same `CurveEdge` with opposite orientations (`he` and `he.flip`), guaranteeing zero-gap shared-edge coloring (`shared_edge_deform_zero_gap`).

## 2. Axiom 2 — `SceneTree` (Compositing & Projection)

- **`SceneTree` / `SceneNode`** (*归纳无环场景树*): Algebraic tree (`children : List SceneNode`) making parent cycles unrepresentable in the type system.
- **`clipFace`** (*正交裁剪面*): `Option FaceId` referencing strictly a closed `Face` (never open edges, never physics colliders).
- **`BlendMode`** (*极简四态混合模式*): `Normal | Multiply | Screen | Add`.
- **`Visualizable`** (*视觉一元论投影*): Typeclass projecting geometry, rigs, cameras, and timelines uniformly into 2D visual lines without conflating their underlying algebraic types.

## 3. Axiom 3 — `Matter`, `LawfulLens`, `BlendSpace` & `WarpDAG`

- **`Matter`** (*无形高维驱动体*): Invisible high-dimensional driving systems (`SphereRigMatter`, `SkeletonMatter`, `Stage3DMatter`, `TimelineMatter`, `ParticleMatter`, `BitmapMatter`, plus decoupled stateful `PhysicsStep`).
- **`LawfulLens M V`** (*可复合双向透镜*): `(get, put)` pair obeying `GetPut`, `PutGet`, and `PutPut` (replacing non-existent field inverses $\Pi^\dagger$); composes cleanly via `LawfulLens.compose`.
- **`SimplexWeights k` / `BlendDomain k`** (*大一统单形混合空间*): Unifies smooth `.isomorphic` convex pose blending and discrete `.heteromorphic` topological switching (`oneHotSimplex`) with 100% bit-exact anchor reproduction (`anchor_reproduction_exact`).
- **`WarpDAG` & RK4 $SE(2)$ SVF Flow** (*无环变形图与定常速度场流*): Acyclic dependency graph (`warpDag_no_cycle`) lowering continuous deformations to a single 16-step RK4 $SE(2)$ ODE flow ($\det(J) > 0$).

## 4. Axiom 4 — `Op`, Co-Creation & Capabilities

- **Tri-Equal `Op`** (*三元平权操作集*): `Deform` (Abelian snapshot deltas), `Edit` (per-entity `topoEpoch` & descending multi-split confluence), and `Branch` (MVCC isolated overlays + checked 3-way merge).
- **`Coalesce → SemanticDiff`** (*无损折叠语义差分*): Algebraic folding of hundreds of drag frames into one exact net delta for AI understanding (`coalesce_deform_exact`).
- **`human_protected_safety`** (*人类精修防覆盖保护*): Formal invariant ensuring AI merges can never silently overwrite human-edited or pinned entities.
- **`EncapsulatedAsset` & `Capability`** (*封装资产与造车/开车权限*): Separates sealed `privateComplex`/`privateMatters` (`Capability::Builder`) from stable typed `PublicInterface` ports (`Capability::Driver`), guaranteeing `worldDriver_preserves_rig` and `worldUpgrade_preserves_driver_script`.

## 5. Legacy-to-v9.0 Translation Table (For Reading Archived Docs & `log.md`)

| Legacy Term (Era 1 ECS / Era 2 SF) | v9.0 Replacement |
|---|---|
| `LineCore` / `Manifold<Domain, T>` / `RibbonStroke` | `CurveComplex` (`Vertex`, `CurveEdge`, `HalfEdge`, `Face`) |
| Flat `parent_loop` / `RenderNode` | Inductive `SceneTree` (`SceneNode`) |
| `IS_CLIP` flag on `Stroke` | Orthogonal `SceneNode.clipFace : Option FaceId` |
| Field inverse $\Pi^\dagger$ | Composable `LawfulLens M V` |
| `se2_log` / `se2_exp_apply` pointwise blend | 16-step RK4 $SE(2)$ SVF ODE flow on `WarpDAG` |
| `StrokeOp` / `WastFn` / `FieldFn` / `(L => R)` | Tri-equal `Op` (`Deform`/`Edit`/`Branch`) + standard `Matter` library |
| `ZOrderDelta` / `TensorBuffer` / `IS_SUPERPOSITION` | Abolished (`SceneTree` order, `BitmapMatter`/`Stage3DMatter`, MVCC `Branch`) |
| Era 1 `Vec3` vertices & `3d-extension` | Pure 2D `CurveComplex` + `Stage3DMatter` (`projectPositiveWeight_exact`) |
