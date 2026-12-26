---
type: Reference
title: "mo2d v9.1 创作者白话指南与术语表（EN / 中文）"
description: 融合零术语创作者白话指南（日常画室语言 + 新手六步循环）、五条正交公理权威中英术语表、唯一世界坐标系说明与旧代术语映射速查表。
tags: [glossary, vernacular, creator-guide, ux, v9.1, v9.0, terminology, reference, sparse-track, semantic-zoom, zh-CN]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-26T08:27:31Z" }
sources:
  - id: whitepaper-v9
    resource: /whitepaper-v9.zh-CN.md
    title: "本 bundle:技术白皮书 v9.1"
---

[English](glossary.md) | **简体中文**

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# mo2d v9.1 创作者白话指南与术语表

本文以《[技术白皮书 v9.1](whitepaper-v9.zh-CN.md)》与 `formal/Mo2dV9/` 为唯一定义基准，前半部分提供零术语画室白话对照，后半部分给出权威规范术语与旧代概念映射[^whitepaper-v9]。

## 一、创作者白话指南（零术语层）

mo2d 把复杂数学锁进了 Lean 4 证明里，为的就是让创作者**完全不必操心数学**。以下是每个 v9.x 能力在画室里的直觉手感：

| 你想做什么 | 画室白话 | 规范术语 |
|---|---|---|
| 给相邻色块（皮肤与阴影）上色，动起来绝不裂开白缝 | **共线分色** | `CurveEdge` / `HalfEdge` |
| 一笔画出柔边厚涂渐变，或利落赛璐璐明暗交界 | **双面色线** | `BilateralColor` 扩散曲线 |
| 把眼睛裁剪在脸框内，或叠正片叠底阴影 / 发光高光 | **分组与遮罩** | `SceneTree`、`clipFace`、`BlendMode` |
| 只画左右、上下两条简单转头动作，融合出 180°/360° 自由转头 | **帧选择器线与 3D 球参考** | `ActionTimeline` + `FrameSelector` + `SphereRigMatter` |
| 复用动作、把转头/表情/口型多路并发融合 | **多元宇宙时间线** | 平行 `ActionTimeline` + `WarpDAG` |
| 在某段动作里精修某一帧的时机、缓动速度，或前后 180° 显隐切换 | **稀疏关键帧轨道** | `Track<τ>`（`.isomorphic` / `.heteromorphic`） |
| 保持画布清爽，仅在需要深挖绑定、分组、锚点或曲线时按需展开 | **双击下钻 / `Esc` 退层** | 三域分形语义缩放 |
| 直接在画布上拖拉 3D 参考球、时间线、帧选择器或骨骼调姿势 | **活的参考线** | `Visualizable` + `LawfulLens` |
| 手肘弯曲 180° 依然圆润饱满，不折瘪、不拧糖果纸 | **柔顺弯折** | `WarpDAG` 16 步 RK4 $SE(2)$ SVF |
| 让 AI 打草稿、你亲手修几笔，再让 AI 顺着你的手笔继续画 | **安全往复共绘** | `SemanticDiff`、MVCC `Branch`、`human_protected_safety` |
| 复用绑好的角色或子部件，不暴露内部几何写入 | **外部引用与下钻作用域** | `EncapsulatedAsset`（`assetKind: external | owned`） |

### 新手六步创作循环

1. **勾线分面**：落笔画线，把端点接到已有线条上即可自然形成 T/Y 节点与零缝隙封闭色块。
2. **一线上色**：调整分割线左右两侧颜色与柔和度，瞬间切换锐利赛璐璐或柔滑厚涂扩散渐变。
3. **分组裁剪**：在层树中整理前后顺序、指定一个封闭面做裁剪框，并用“正片叠底”铺阴影、“叠加发光”点高光。
4. **装上机芯与动作**：从 0 帧分叉出左右转、上下抬、眨眼、走路等动作时间线，直接挂到帧选择器线或 3D 参考球上——亲手画的每个锚点姿态 100% 锐利原样复现。
5. **人机共创**：让 AI 在隔离预览分支中出方案，满意就合入；你亲手修过的线条自动上锁，AI 绝不会悄悄盖掉你的笔触。
6. **打包交付**：把做好的角色发布为带干净端口控制线（`PublicInterface`）的标准资产，下游场景以 `assetKind: external`（`Capability::Driver`）挂载；以后美术重绘 v2 外观，旧动画照常零报错播放。

### 时间线拆分经验（同线 vs. 平行线）

* **并发测试**：两个状态可能同时出现（如转头与抬头、微笑与眨眼）？拆成平行时间线叠加。
* **滑动测试**：从 A 匀速滑到 B，中间每帧都是合法必经路径（如左转 90° → 正面 0° → 右转 90°）？归入同一条线（`[-1, 1]` 或 $S^1$）。
* **常见反模式**：不要把可并发情绪绑进同一条 `Expression_Set`；不要把二维元音（`M/A/I/U/E/O`）拍扁在单条 1D 轨（拆为 `Jaw_Open` + `Lip_Shape`）；不要把 45° 斜角修正写进 0 帧；不要把发丝/衣摆速度惯性画死在姿态线（交给 `PhysicsStep`）。

---

## 二、v9.1 权威术语表

### 1. 公理一 —— `CurveComplex`（纯二维几何真值）

- **`CurveComplex`**：唯一二维几何真值容器 $\mathcal{C} = (V, E, F)$，由 `Vertex`、`CurveEdge`、`HalfEdge` 与 `Face` 构成（[RFC-001](specs/01-curve-complex-and-scene-layout.zh-CN.md)）。
- **`Vertex`**：双缓冲 `(x, y, rho)` + `(prevX, prevY, prevRho)` 与逐顶点 `topoEpoch`，原生支持 T/Y 节点。
- **`PosWeight`**：静态严格正有理贝塞尔权（$w > 0$），在 `Stage3DMatter` 透视单应下闭合。
- **对数半径 `rho`**：无界加法线宽参数（$r = r_{\text{unit}} e^{\rho} > 0$）。
- **`BilateralColor`**：边端 `(left, right, softness)` 双边色纤维；同色为渐变笔触，异色为调和扩散曲线。
- **`HalfEdge` & `Face`**：正反方向共享同一条边，保障相邻色块零缝隙变形（`shared_edge_deform_zero_gap`）。
- **母线视图绑定**：在同一母线 `c` 上挂载的非复制绑定（`+c/-c`、`T_L(c)/T_R(c)`；[白皮书 §2.5](whitepaper-v9.zh-CN.md)）。
- **时间线拓扑不变律**：保证任意 `ActionTimeline` `[0, T]` 内 `CurveComplex` 与 `topoEpoch` 恒定不变。

### 2. 公理二 —— `SceneTree`（合成树、视觉投影与唯一世界坐标系）

- **`SceneTree` / `SceneNode`**：归纳无环树（`children : List SceneNode`），可选携带 `assetRef` 与显式 `assetKind`（`owned | external`；[RFC-004 §4](specs/04-cocreate-diff-and-asset-protocol.zh-CN.md)）。
- **零空间变换**：`SceneNode` 不携带局部变换以守护共享边零缝隙；跨资产摆放归口 `WarpDAG` 锚点。
- **唯一世界坐标系**：共用 `Scalar × Scalar` 平面将画稿、参考球、时间线与连线刚性投影，缩放仅原地驱动语义 LOD。
- **`clipFace`**：`Option FaceId`，严格引用封闭 `Face`。
- **`BlendMode`**：极简四态混合枚举：`Normal | Multiply | Screen | Add`。
- **`Visualizable`**：将几何与驱动体统一投影为二维线条的类型类。
- **单一风格化渲染出口**：保证 3D 载波仅输出 `(P, N_eff, Z, L)` 而绝不直出 RGB（[白皮书 §3.3](whitepaper-v9.zh-CN.md)）。

### 3. 公理三 —— `Matter`、`LawfulLens` 与 `WarpDAG`

- **`Matter`**：无形高维驱动模块（`ActionTimeline`/`FrameSelector`、`SphereRig`、`Skeleton`、`Stage3D`、`Particle`、`Bitmap` 与解耦 `PhysicsStep`；[RFC-003](specs/03-matter-library-and-blendspace.zh-CN.md)）。
- **`ActionTimeline`**：从 0 帧（$\mathcal{W}_0$）或父分叉点生长的平行时间线；主时间线即 `isMainDefault = true`。
- **`Track<τ>`**：按目标稀疏存储的关键帧映射 `(target: Address<τ>, keys: SortedMap<Tick, Key<τ>>)`——连续 `.isomorphic` 走贝塞尔，离散 `.heteromorphic` 锁阶跃。
- **`FrameSelector`**：一级二维控制线，采样一个或多个非所有权 `ActionTimeline` 槽位的 `(frameTick, weight)`。
- **刚体 $SO(3)$ 载波 $\oplus$ 协变残差**：闭式深度提升 `estZ` 叠加协变传输艺术残差 $\delta_H, \delta_V$ 与斜角修正 $\Delta_k^{\text{corr}}$（[RFC-003 §2.3.1](specs/03-matter-library-and-blendspace.zh-CN.md)）。
- **`LawfulLens M V`**：满足 `GetPut`/`PutGet`/`PutPut` 的双向 `(get, put)` 对，对 `compose` 闭合。
- **`SimplexWeights k` / `BlendDomain k`**：统一连续 `.isomorphic` 混合与离散 `.heteromorphic` `oneHotSimplex` 切换，100% 精确复现锚点。
- **`WarpDAG` 与 RK4 $SE(2)$ SVF 流**：无环依赖图，将空间形变统一归约为 16 步 RK4 ODE 流（$\det(J) > 0$）。

### 4. 公理四 —— `Op`、人机共创与能力隔离

- **三元平权 `Op`**：`Deform`（阿贝尔增量）、`Edit`（`topoEpoch` 与降序多切合流）与 `Branch`（MVCC 三路合并）。
- **`Coalesce → SemanticDiff`**：将连续拖拽无损折叠为单条精确净增量供 AI 理解。
- **`human_protected_safety`**：防止 AI 合并静默覆盖受保护的顶点或关键帧。
- **`EncapsulatedAsset` 与结构作用域**：原生 `SceneNode` 边界（`assetRef` + `assetKind: owned | external`），分离私有内部与稳定 `PublicInterface` 端口（[RFC-004 §4](specs/04-cocreate-diff-and-asset-protocol.zh-CN.md)）。
- **三域分形语义缩放**：跨 `SceneTree`、`CurveComplex` 与 `ActionTimeline`/`WarpDAG` 的统一**双击下钻 / `Esc` 退层**与面包屑导航（[RFC-004 §5](specs/04-cocreate-diff-and-asset-protocol.zh-CN.md)）。

## 5. 旧代术语 → v9.x 映射对照表（查阅历史档案与 `log.md` 用）

| 旧代术语（Era 1 ECS / Era 2 SF） | v9.x 对应概念 |
|---|---|
| `LineCore` / `Manifold<Domain, T>` / `RibbonStroke` | `CurveComplex`（`Vertex`、`CurveEdge`、`HalfEdge`、`Face`） |
| 平坦 `parent_loop` / `RenderNode`（已替代） | 归纳无环 `SceneTree`（`SceneNode`） |
| `Stroke` 上的 `IS_CLIP` 标志 | 正交 `SceneNode.clipFace : Option FaceId` |
| 场伪逆 $\Pi^\dagger$ | 可复合合法双向 `LawfulLens M V` |
| `se2_log` / `se2_exp_apply` 逐点混合（已替代） | 无环 `WarpDAG` 上的 16 步 RK4 $SE(2)$ SVF ODE 流 |
| `StrokeOp` / `WastFn` / `FieldFn` / `(L => R)` | 三元 `Op`（`Deform`/`Edit`/`Branch`）+ 标准 `Matter` 库 |
| `ZOrderDelta` / `TensorBuffer` / `IS_SUPERPOSITION` | 已废除（改由 `SceneTree` 顺序、`BitmapMatter`/`Stage3DMatter`、MVCC `Branch` 承担） |
| Era 1 原生 `Vec3` 与 `3d-extension` | 纯 2D `CurveComplex` + `Stage3DMatter`（`projectPositiveWeight_exact`） |
