---
type: Reference
title: "mo2d v9.0 术语表（EN / 中文）"
description: mo2d v9.0 权威中英术语表，覆盖五条正交公理全部核心概念（CurveComplex、SceneTree、Matter/LawfulLens/BlendSpace/WarpDAG、Op/SemanticDiff/EncapsulatedAsset、双层机证），并附旧代术语速查对照表。
tags: [glossary, v9.0, terminology, reference, zh-CN]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-20T15:18:13Z" }
sources:
  - id: whitepaper-v9
    resource: /whitepaper-v9.zh-CN.md
    title: "本 bundle:技术白皮书 v9.0"
---

[English](glossary.md) | **简体中文**

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# mo2d v9.0 术语表

本表以《[技术白皮书 v9.0](whitepaper-v9.zh-CN.md)》与 `formal/Mo2dV9/` 为唯一定义基准[^whitepaper-v9]。

## 1. 公理一 —— `CurveComplex`（纯二维几何真值）

- **`CurveComplex`（曲线复形）**：唯一几何真值容器 $\mathcal{C} = (V, E, F)$，由 `Vertex`、`CurveEdge`、`HalfEdge` 与 `Face` 构成，不含图层树、裁剪位或特权位。
- **`Vertex`（双缓冲顶点）**：存储 `(x, y, rho)` 与 `(prevX, prevY, prevRho)` 及逐顶点 `topoEpoch`，原生支持 T/Y 节点。
- **`PosWeight`（静态严格正有理权）**：严格恒正的静态有理权重 $w > 0$（`PosWeight.always_pos`），精确表达圆弧/圆锥曲线并在 `Stage3DMatter` 近平面透视单应下闭合。
- **对数半径 `rho`**：无界加性标量，通过 $r = r_{\text{unit}} e^{\rho} > 0$ 解码物理半宽，杜绝 $r \le 0$ 奇点。
- **`BilateralColor`（双边色 / 扩散曲线颜色）**：边端点的 `(left, right, softness)` 纤维；`left == right` 时为单遍渐变笔刷，`left != right` 时为调和**扩散曲线**。
- **`HalfEdge` 与 `Face`（有向半边与封闭面）**：相邻面以相反方向（`he` 与 `he.flip`）共享同一 `CurveEdge`，保证共边零缝隙填色（`shared_edge_deform_zero_gap`）。

## 2. 公理二 —— `SceneTree`（合成树与视觉投影）

- **`SceneTree` / `SceneNode`（归纳无环场景树）**：代数归纳树结构，在类型系统层面令父子环不可表达。
- **`clipFace`（正交裁剪面）**：`Option FaceId`，严格引用封闭 `Face`，不与开放边或物理碰撞墙耦合。
- **`BlendMode`（极简四态混合模式）**：`Normal | Multiply | Screen | Add`。
- **`Visualizable`（视觉一元论投影）**：将几何、骨骼、参考球、3D 相机与时间轴统一投射为二维线条的类型类，同时保持底层本体严格正交。

## 3. 公理三 —— `Matter`、`LawfulLens`、`BlendSpace` 与 `WarpDAG`

- **`Matter`（无形高维驱动体）**：`SphereRigMatter`、`SkeletonMatter`、`Stage3DMatter`、`TimelineMatter`、`ParticleMatter`、`BitmapMatter` 及诚实解耦的有状态 `PhysicsStep`。
- **`LawfulLens M V`（可复合双向透镜）**：满足 `GetPut`/`PutGet`/`PutPut` 三大回写律的 `(get, put)` 对（取代不存在的场伪逆 $\Pi^\dagger$），支持 `LawfulLens.compose` 层级复合。
- **`SimplexWeights k` / `BlendDomain k`（大一统单形混合空间）**：统一连续 `.isomorphic` 姿态混合与离散 `.heteromorphic` 拓扑切换（`oneHotSimplex`），确保 100% 比特精确锚点复现（`anchor_reproduction_exact`）。
- **`WarpDAG` 与 RK4 $SE(2)$ SVF 流**：严格无环依赖图（`warpDag_no_cycle`），将连续空间变形统一降维为 16 步 RK4 $SE(2)$ 定常速度场 ODE 流（$\det(J) > 0$）。

## 4. 公理四 —— `Op`、人机共创与能力隔离

- **三元平权 `Op`**：`Deform`（快照标架阿贝尔群）、`Edit`（逐实体 `topoEpoch` 与降序多切合流）与 `Branch`（MVCC 隔离叠层与受检三路合并）。
- **`Coalesce → SemanticDiff`（无损折叠语义差分）**：将数百帧手绘拖拽无损折叠为单条精确净增量供 AI 理解（`coalesce_deform_exact`）。
- **`human_protected_safety`（人类精修防覆盖保护）**：形式化保证 AI 分支合并绝不能静默覆盖人类编辑或钉选实体。
- **`EncapsulatedAsset` 与 `Capability`（封装资产与造车/开车隔离）**：隔离私有 `privateComplex`/`privateMatters`（`Capability::Builder`）与稳定公开端口 `PublicInterface`（`Capability::Driver`），机证 `worldDriver_preserves_rig` 与 `worldUpgrade_preserves_driver_script`。

## 5. 旧代术语 → v9.0 映射对照表（查阅历史档案与 `log.md` 用）

| 旧代术语（Era 1 ECS / Era 2 SF） | v9.0 对应概念 |
|---|---|
| `LineCore` / `Manifold<Domain, T>` / `RibbonStroke` | `CurveComplex`（`Vertex`、`CurveEdge`、`HalfEdge`、`Face`） |
| 平坦 `parent_loop` / `RenderNode` | 归纳无环 `SceneTree`（`SceneNode`） |
| `Stroke` 上的 `IS_CLIP` 标志 | 正交 `SceneNode.clipFace : Option FaceId` |
| 场伪逆 $\Pi^\dagger$ | 可复合双向 `LawfulLens M V` |
| `se2_log` / `se2_exp_apply` 逐点混合 | 无环 `WarpDAG` 上的 16 步 RK4 $SE(2)$ SVF ODE 流 |
| `StrokeOp` / `WastFn` / `FieldFn` / `(L => R)` | 三元 `Op`（`Deform`/`Edit`/`Branch`）+ 标准 `Matter` 库 |
| `ZOrderDelta` / `TensorBuffer` / `IS_SUPERPOSITION` | 已废除（改由 `SceneTree` 顺序、`BitmapMatter`/`Stage3DMatter`、MVCC `Branch` 承担） |
| Era 1 原生 `Vec3` 与 `3d-extension` | 纯 2D `CurveComplex` + `Stage3DMatter`（`projectPositiveWeight_exact`） |
