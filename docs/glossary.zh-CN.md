---
type: Reference
title: "mo2d v9.1 创作者白话指南与术语表（EN / 中文）"
description: 融合零术语创作者白话指南（日常画室语言 + 新手六步循环）、五条正交公理权威中英术语表、唯一世界坐标系说明与旧代术语映射速查表。
tags: [glossary, vernacular, creator-guide, ux, v9.1, v9.0, terminology, reference, sparse-track, semantic-zoom, zh-CN]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-26T03:38:04Z" }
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

| 你想做什么 | 画室白话 | 底层机制（v9.1） |
|---|---|---|
| 给相邻色块（皮肤与阴影）上色，动起来绝不裂开白缝 | **共线分色** | 相邻封闭面 `Face` 共享同一条 `CurveEdge`（正反 `HalfEdge`） |
| 一笔画出柔边厚涂渐变，或利落赛璐璐明暗交界 | **双面色线** | `BilateralColor`（左色、右色、柔和度）扩散曲线 |
| 把眼睛裁剪在脸框内，或叠正片叠底阴影 / 发光高光 | **分组与遮罩** | 无环 `SceneTree`、`clipFace` 遮罩、四态混合（正常/正片叠底/滤色/叠加发光） |
| 只画左右、上下两条简单转头动作，零 UI 假骨骼融合出 180°/360° 自由转头 | **帧选择器线与 3D 球参考** | `ActionTimeline`（左转右 + 上转下）+ `FrameSelector` 线 + `SphereRigMatter`（`evalSphereDualSelector` / 刚体 $SO(3)$ 载波 $\oplus$ 协变艺术残差） |
| 复用动作、把转头/表情/口型多路并发融合，并在舞台上归类操控整套角色 | **多元宇宙时间线** | 从 0 帧分叉的多条 `ActionTimeline` 经非所有权 `FrameSelector` 引用槽位与无环 `WarpDAG` 并发融合；舞台上的控制线归类与显隐原生归入 `SceneTree`（`matterVisual`），整包复用归入 `EncapsulatedAsset` |
| 在某段动作里精修具体某一帧的时机、缓动速度，或前后 180° 瞬间显隐切换 | **稀疏关键帧轨道** | `ActionTimeline` 内部的 `Track<τ>`（连续 `.isomorphic` 贝塞尔曲线 vs 离散 `.heteromorphic` 阶跃开关如 `SceneNode.visible`，与连续 `opacity` 正交） |
| 保持画布清爽，仅在需要深挖绑定、分组、锚点或曲线时按需展开 | **双击下钻 / `Esc` 退层** | 三域**分形语义缩放**（`SceneTree`〔含原生 `EncapsulatedAsset`〕、`CurveComplex`、`ActionTimeline`/`WarpDAG`）+ 顶层面包屑导航 |
| 直接在画布上拖拉 3D 参考球、时间线、帧选择器或骨骼调姿势 | **活的参考线** | `Visualizable` 二维控制线 + 可复合合法双向 `LawfulLens`（`frameSelectorLens`、`sphereLens`） |
| 手肘弯曲 180° 依然圆润饱满，不折瘪、不拧糖果纸 | **柔顺弯折** | 无环 `WarpDAG` 上的 16 步 RK4 $SE(2)$ SVF 流动变形 |
| 让 AI 打草稿、你亲手修几笔，再让 AI 顺着你的手笔继续画 | **安全往复共绘** | `Coalesce → SemanticDiff`、MVCC 隔离预览、`human_protected_safety` 防覆盖 |
| 把绑好的角色或子部件交给动画师/游戏程序复用，或保证父层绝不误改子部件内部 | **外部引用叶子与下钻作用域** | 外部引用组件 = 带端口控制线的场景树叶子（`assetRef` 且无内联子树，天然不可下钻、只编辑端口控制线）；自有资产 = 可下钻分支节点（站在外部父节点只读驱动端口 `Driver`，双击进入后**仅编辑当前节点** `Builder`，子节点须继续下钻编辑） |

### 新手六步创作循环

1. **勾线分面**：落笔画线，把端点接到已有线条上即可自然形成 T/Y 节点与零缝隙封闭色块。
2. **一线上色**：调整分割线左右两侧颜色与柔和度，瞬间切换锐利赛璐璐或柔滑厚涂扩散渐变。
3. **分组裁剪**：在层树中整理前后顺序、指定一个封闭面做裁剪框，并用“正片叠底”铺阴影、“叠加发光”点高光。
4. **装上机芯与动作**：从 0 帧分叉出左右转、上下抬、眨眼、走路等动作时间线，直接挂到帧选择器线或 3D 参考球上——零 UI 假骨骼，你亲手画的每个锚点姿态永远 100% 锐利原样复现。
5. **人机共创**：让 AI 在隔离预览分支中出方案，满意就合入；你亲手修过的线条自动上锁，AI 绝不会悄悄盖掉你的笔触。
6. **打包交付**：把做好的角色发布为带干净端口控制线（`PublicInterface`）的标准资产，下游场景以只读外部引用叶子挂载“开车”；以后美术重绘 v2 外观，旧动画照常零报错播放。

### 时间线拆分经验（同线 vs. 平行线）

* **并发测试**：两个状态可能同时出现（如转头与抬头、微笑与眨眼）？拆成平行时间线叠加。
* **滑动测试**：从 A 匀速滑到 B，中间每帧都是合法必经路径（如左转 90° → 正面 0° → 右转 90°）？归入同一条线（`[-1, 1]` 或 $S^1$）。
* **常见反模式**：不要把可并发情绪绑进同一条 `Expression_Set`；不要把二维元音（`M/A/I/U/E/O`）拍扁在单条 1D 轨（拆为 `Jaw_Open` + `Lip_Shape`）；不要把 45° 斜角修正写进 0 帧；不要把发丝/衣摆速度惯性画死在姿态线（交给 `PhysicsStep`）。

---

## 二、v9.1 权威术语表

### 1. 公理一 —— `CurveComplex`（纯二维几何真值）

- **`CurveComplex`（曲线复形）**：唯一几何真值容器 $\mathcal{C} = (V, E, F)$，由 `Vertex`、`CurveEdge`、`HalfEdge` 与 `Face` 构成，不含图层树、裁剪位或特权位。
- **`Vertex`（双缓冲顶点）**：存储 `(x, y, rho)` 与 `(prevX, prevY, prevRho)` 及逐顶点 `topoEpoch`，原生支持 T/Y 节点。
- **`PosWeight`（静态严格正有理权）**：严格恒正的静态有理权重 $w > 0$（`PosWeight.always_pos`），精确表达圆弧/圆锥曲线并在 `Stage3DMatter` 近平面透视单应下闭合。
- **对数半径 `rho`**：无界加性标量，通过 $r = r_{\text{unit}} e^{\rho} > 0$ 解码物理半宽，杜绝 $r \le 0$ 奇点。
- **`BilateralColor`（双边色 / 扩散曲线颜色）**：边端点的 `(left, right, softness)` 纤维；`left == right` 时为单遍渐变笔刷，`left != right` 时为调和**扩散曲线**。
- **`HalfEdge` 与 `Face`（有向半边与封闭面）**：相邻面以相反方向（`he` 与 `he.flip`）共享同一 `CurveEdge`，保证共边零缝隙填色（`shared_edge_deform_zero_gap`）。
- **母线视图绑定（Mother-Curve View Binding）**：挂载于单一规范母线 `c` 上的轻量零孪生绑定——闭合缝/裁剪区间使用 `+c/-c`，分离撕口使用互补偏移 `T_L(c)/T_R(c)`（满足 `L + R = 2c`，在 `V91Invariants.lean` 中机证为 `binding_single_source_of_truth`）。
- **时间线拓扑不变律（`timeline_topo_invariant`）**：形式化不变量（`V91Invariants.lean`），保证在任意 `ActionTimeline` 的 `[0, T]` 区间内，端口驱动与 `.heteromorphic` 阶跃显隐切换绝不改变 `CurveComplex`、`topoEpoch` 或已保护关键帧。

## 2. 公理二 —— `SceneTree`（合成树、视觉投影与唯一世界坐标系）

- **`SceneTree` / `SceneNode`（归纳无环场景树）**：代数归纳树结构，在类型系统层面令父子环不可表达；可选携带 `assetRef` 与显式 `assetKind`（`owned | external`）以原生承载资产边界（详见 [RFC-004 §4](specs/04-cocreate-diff-and-asset-protocol.zh-CN.md)）。
- **场景树零空间变换（`SceneNode` Zero Spatial Transform）**：`SceneNode` 有意不携带任何 `transform`/`offset` 字段，以防共享同一 `CurveComplex` 边的相邻节点撕裂 `shared_edge_deform_zero_gap` 或在调整遮挡序时发生跳变；跨独立资产的相对摆放标架严格归口 `WarpDAG` 空间挂载锚点（Socket）。
- **唯一世界坐标系（Single World Coordinate System）**：无限二维桌面（`Visualizable.projectLines` 的纯 `Scalar × Scalar` 平面），画稿、3D 参考球、`ActionTimeline` 轨道、`FrameSelector` 底片、操控柄与 `WarpDAG` 连线共存于同一相机刚性投影下，禁止另造 UI/视口坐标系或混用“X 世界 / Y 屏幕”重排，缩放仅驱动原地语义 LOD。各纯数学算子内部的内禀局部标架（曲线 `(u*, v)` 管状纤维、0 帧快照增量基准、`SE(2)` `SvfHandle` 枢轴、3D 刚体载波枢轴、逆流 `Face.rest_bbox` UV）仅存在于算子求值内部。
- **`clipFace`（正交裁剪面）**：`Option FaceId`，严格引用封闭 `Face`，不与开放边或物理碰撞墙耦合。
- **`BlendMode`（极简四态混合模式）**：`Normal | Multiply | Screen | Add`。
- **`Visualizable`（视觉一元论投影）**：将几何、骨骼、参考球、3D 相机、动作时间线与帧选择器统一投射为二维线条的类型类，同时保持底层本体严格正交。
- **单一风格化渲染出口（`single_sink_no_direct_carrier_rgb`）**：类型级边界（`V91Invariants.lean`），保证 3D 载波仅输出无风格几何/法线/深度/光照事实（`P, N_eff, Z, L`），绝不直出 RGB，一切像素统一经过唯一的 2D 风格化渲染出口（`evalSingleStylizedSink`）。

## 3. 公理三 —— `Matter`、`LawfulLens`、多元宇宙 `ActionTimeline`、一级帧选择器线、`BlendSpace` 与 `WarpDAG`

- **`Matter`（无形高维驱动体）**：`TimelineMatter`/`ActionTimeline` + `FrameSelector`、`SphereRigMatter`、`SkeletonMatter`、`Stage3DMatter`、`ParticleMatter`、`BitmapMatter` 及诚实解耦的有状态 `PhysicsStep`。
- **`ActionTimeline`（多元宇宙动作时间线）**：以 0 帧（$\mathcal{W}_0$）或父时间线分叉点为原点生长的原子平行时间线——一条时间线即一个宇宙。**主时间线**只是默认绑定在全局时钟上的主动作（`isMainDefault = true`）；其余时间线沿 `WarpDAG` 非破坏性实时加权叠加，其舞台控制线投影直接挂入 `SceneTree`（`matterVisual`）统一排布与显隐，整包复用则由 `EncapsulatedAsset` 封装，无需额外新增中间概念。
- **`Track<τ>`（稀疏关键帧轨道）**：`ActionTimeline` 内部面向单一目标的泛型稀疏关键帧函数 `(target: Address<τ>, keys: SortedMap<Tick, Key<τ>>)`。连续 `.isomorphic` 轨道以贝塞尔缓动曲线插值；离散 `.heteromorphic` 轨道（如前后 180° 切换用的 `SceneNode.visible`，与连续 `opacity` 正交）静态锁定为 Step / `oneHotSimplex` 阶跃切换。以 `(timelineId, targetAddress, tick)` 唯一寻址支持 `Op` 编辑与 `HumanProtectionSet` 钉选，本体上与只读外部媒体块（`BitmapMatter` / 音频）严格分离。
- **`FrameSelector`（一级帧选择器线）**：一级二维控制线与非所有权引用容器（主槽位具备 `frameSelectorLens : LawfulLens FrameSelector (Nat × Nat)`，并支持可选的多时间线 `FrameSelectorEntry` 槽位 `(timelineId, frameTick, weight, minTick?, maxTick?)`），支持多对多复用采样 `ActionTimeline`，零 UI 假骨骼；将水平/垂直双选择器线结合 `SphereRigMatter`（`evalSphereDualSelector`）即可融合 180° 自由转头（`sphereDualSelector_axis_exact`、`sphereDualSelector_commute`）。
- **刚体 $SO(3)$ 载波 $\oplus$ 协变艺术残差（Rigid $SO(3)$ Carrier $\oplus$ Covariant Artistic Residual）**：无奇点正交分解（`MatterLens.lean`）——由正交 H/V 时间线采样经闭式最小二乘深度 `estZ`（退化时回退至先验 `zRef`）提升至刚体 3D 载波 $\Phi(\theta, \phi)$，再叠加协变传输的艺术残差 $W_H(\phi)\delta_H + W_V(\theta)\delta_V$ 与画师专属 $\Delta_k^{\text{corr}}$ 斜角修正，彻底消除 `1 / weightCorr` 除零奇点，兼顾刚体零误差、主轴原画忠实与斜角有界。
- **`LawfulLens M V`（可复合合法双向透镜）**：满足 `GetPut`/`PutGet`/`PutPut` 三大回写律的 `(get, put)` 对（取代不存在的场伪逆 $\Pi^\dagger$），支持 `LawfulLens.compose` 层级复合。
- **`SimplexWeights k` / `BlendDomain k`（统一单纯形混合空间）**：统一连续 `.isomorphic` 姿态/加权差值混合与离散 `.heteromorphic` 拓扑切换（`oneHotSimplex`），确保 100% 比特精确锚点复现（`anchor_reproduction_exact`）。
- **`WarpDAG` 与 RK4 $SE(2)$ SVF 流**：严格无环依赖图（`warpDag_no_cycle`，覆盖跨时间线选择器图），将连续空间变形统一降维为 16 步 RK4 $SE(2)$ 定常速度场 ODE 流（$\det(J) > 0$）。

## 4. 公理四 —— `Op`、人机共创与能力隔离

- **三元平权 `Op`**：`Deform`（快照标架阿贝尔群）、`Edit`（逐实体 `topoEpoch` 与降序多切合流）与 `Branch`（MVCC 隔离叠层与受检三路合并）。
- **`Coalesce → SemanticDiff`（无损折叠语义差分）**：将数百帧手绘拖拽无损折叠为单条精确净增量供 AI 理解（`coalesce_deform_exact`）。
- **`human_protected_safety`（人类精修防覆盖保护）**：形式化保证 AI 分支合并绝不能静默覆盖人类编辑或钉选实体（涵盖顶点与关键帧）。
- **`EncapsulatedAsset` 与结构作用域（`Capability`）**：原生 `SceneNode` 边界（`assetRef` + 可选 `assetKind: owned | external`），将私有 `privateComplex`/`privateMatters` 封装在稳定 `PublicInterface` 端口之后。`external` 引用不可下钻、仅可驱动端口（`Capability::Driver`）；`owned` 自有资产即使为空仍可下钻，父层只读驱动，进入后仅编辑当前节点（`Capability::Builder`；机证 `worldDriver_preserves_rig` 与 `worldUpgrade_preserves_driver_script`）。
- **三域分形语义缩放（Three-Domain Fractal Semantic Zoom 展开/收起）**：画布优先的渐进式展开/收起交互，覆盖三个正交域——①`SceneTree`（原生承载自有可下钻资产与不可下钻的外部引用叶子）、②`CurveComplex`、③`ActionTimeline`/`WarpDAG`（辅以 MVCC `Branch` 差分审阅）——统一由**双击下钻 / `Esc` 退层**与顶层面包屑导航驱动。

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
