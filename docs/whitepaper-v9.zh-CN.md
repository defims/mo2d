---
type: Design Document
title: "mo2d 技术白皮书 v9.0：五公理正交内核与 Lean 4 构造性机证版"
description: mo2d v9.0 独立架构宪法——围绕五条正交公理构建：支持共边零缝隙填色与双边扩散曲线的纯 2D 曲线复形、内禀无环 SceneTree 与正交 Clip/四态 BlendMode、以可复合 LawfulLens 与统一 SimplexWeights BlendSpace 驱动的无形 Matter 与无环 SVF RK4 WarpDAG、支持人机往复共创与造车/开车能力封装的三元平权 Op，以及 100% 构造性零 sorry Lean 4.14.0 形式化内核（formal/Mo2dV9/）与连续数值反例门禁。
tags: [whitepaper, v9.0, orthogonal-core, five-axioms, lean4, formal-verification, curve-complex, shared-edge, diffusion-curves, scene-tree, blend-mode, lawful-lens, blend-space, simplex-weights, warp-dag, se2-ode-flow, stage3d, timeline-matter, human-ai-cocreation, capabilities, builder-driver]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-21T06:55:50Z" }
sources:
  - id: vision-doc
    resource: /overview.zh-CN.md
    title: "本 bundle:产品全景、愿景与核心亮点"
  - id: whitepaper-v8-doc
    resource: /archive/whitepapers/whitepaper-v8.md
    title: "本 bundle:技术白皮书 v8.1（已归档替代，英文原稿）"
---

[English](whitepaper-v9.md) | **简体中文**

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# mo2d 技术白皮书 v9.0
## 五公理正交内核与 Lean 4 构造性机证版

**版本：** `v9.0`（五公理正交底座 · Lean 4 构造性验证定稿版）  
**形式化内核：** `formal/Mo2dV9/`（`0 sorry`、`0 Classical.choice`、`0 自定义 axiom`，Lean 4.14.0 实证通过）  
**连续数值反例门禁：** `verify/falsify_continuous.ts`

---

### 摘要（Abstract）

当代 2D 交互世界——覆盖复杂渐变笔触矢量人物、Live2D 级实时数字人、2D 影视动画管线与 AI 原生游戏——长期受困于两极割裂：传统软件将世界撕碎在互不相通的孤岛中（图层面板、三角网格蒙皮、黑盒时间轴与隐式副作用脚本）；而过度激进的“万物塞进单一结构体”方案又把几何拓扑、合成层级、裁剪遮罩、物理碰撞与 3D 操控器强行耦合在同一个超载记录上，一旦进入形式化证明便暴露出环引用、逆映射不存在与拓扑漂移等结构裂缝。

基于 Lean 4.14.0 对 v8.1 的全量形式化审计（历史 `WhitepaperAudit.lean` 已留存于 Git 历史，共机证 9 个结构性反例）[^vision-doc][^whitepaper-v8-doc]，**mo2d v9.0** 从第一性原理出发，以极简且严格解耦的 **五条正交公理（Five Orthogonal Axioms）** 重新奠基：

1. **公理 1 — 纯粹 2D 曲线复形（`CurveComplex`）**：以 `Vertex` + `CurveEdge` + `Face` 构成纯几何真值，原生支持**共边填色**（定向 `HalfEdge` 零缝隙边界与 T/Y 型分叉）、**静态严格正有理权**（`PosWeight > 0`，对 `Stage3DMatter` 透视单应性闭合且去除冗余二阶动力学）、**无界对数半径**（`rho`，恒保 $r = r_{\text{unit}} e^\rho > 0$）以及统一的逐点 $(u, v)$ 光学纤维与双边扩散曲线 `(leftColor, rightColor, softness)`。
2. **公理 2 — 内禀无环场景树（`SceneTree`）、正交 `Clip` 与四态 `BlendMode`**：以归纳代数树 `SceneNode` 从类型论层面彻底消灭父子环引用；正交挂载 `clipFace : Option FaceId` 与极简四态混合模式 **`Normal | Multiply | Screen | Add`**；通过 `Visualizable` 类型类确立**“视觉一元论，本体正交论”**（万物皆可投影为 2D 线供人与 AI 观察交互，但绝不混淆正交的数学本体）。
3. **公理 3 — 无形载体 `Matter`、`LawfulLens`、统一 `BlendSpace` 与 `WarpDAG`**：以可复合的**合法双向透镜 `LawfulLens M V`**（`GetPut` / `PutGet` / `PutPut`）彻底取代不存在的场逆映射 $\Pi^\dagger$；以 **`SimplexWeights k`（`BlendDomain`）** 将 3D 球头任意转向、翻面自叠、互斥多骨架热切换与 Live2D 离散表情切换大一统于同一套单纯形权重模型，并机证手绘锚点 100% 比特精确复现；所有连续形变沿无环 **`WarpDAG`** 归约至单一的 16 步 RK4 $SE(2)$ 定常速度场（SVF）ODE 流（全局 $\det(J) > 0$）。
4. **公理 4 — 三元平权 `Op`、人机往复共创与造车/开车权限封装**：以正交三类算子（`Deform` 快照标架阿贝尔群、`Edit` 逐实体 `topoEpoch` 与降序多切合流、`Branch` MVCC 零污染三路合并）支撑**“AI 先改 → 人直接手改 → AI 精准理解人的改动并往复讨论修正”**（无损拖拽折叠 `Coalesce` 生成 `SemanticDiff`、不相交改动自动 Rebase 交换律、`human_protected_safety` 严防 AI 静默覆盖人类精修）；并以 **`EncapsulatedAsset` + `PublicInterface` + `Capability`（`builder | driver`）** 机证“一波人造车，另一波人只开车”的严格隔离与内部升级向后兼容。
5. **公理 5 — 两层机证完备性**：A 层（`formal/Mo2dV9/`）在 Lean 4.14.0 内核中以 100% 构造性证明守护全部离散代数、拓扑、协作与封装不变量；B 层（`verify/falsify_continuous.ts`）对连续微分几何雅可比、管状包络域与调和深度执行自动化数值证伪门禁，如实声明有效域与误差上界。

---

### 1. 第一性原理基座

#### 1.1 世界即受控动力系统
一切 2D 动画、实时数字人与交互游戏，本质上都是同一个受控状态演进系统：

$$\mathcal{W}_{t+1} = \mathsf{Step}\big(\mathcal{W}_t,\; \Delta t,\; \mathcal{I}_t\big)$$

其中 $\mathcal{W}_t$ 是唯一规范真值，$\Delta t$ 是时间步长，$\mathcal{I}_t$ 是**三类平权公民**注入的统一操作流[^vision-doc]：
- **人（Human）**：直觉画布拖拽、艺术造型与审美决策；
- **代码（Code）**：120Hz 精确运动学、约束求解、时间轴与游戏规则；
- **AI**：语义构建、异步细节生长、意图理解与迭代修正。

三者共同读写同一套规范真值与操作原语，零双轨翻译表、零隐藏编辑器专有对象树。

#### 1.2 视觉一元论 vs. 本体正交论
v9.0 最关键的架构跃迁，是将**“呈现形态”**与**“代数本体”**彻底解耦：

- **视觉一元论（`class Visualizable`）**：mo2d 中的一切实体——角色笔触、共边填色面、3D 参考球、骨骼关节、3D 相机视锥与时间轴游标——都统一投影为舞台上的 2D 可视化线。人类直接看线改线，AI 直接读写结构化线与端口语义。
- **本体正交论**：在统一的 2D 线投影之下，几何复形（`CurveComplex`）、渲染合成树（`SceneTree`）、高维驱动载体（`Matter`）与事务分支（`Op` / `Branch`）各自保持独立纯净的类型与代数公理，杜绝任何“万能大对象”导致的公理打架。

---

### 2. 公理 1 — 纯粹 2D 曲线复形（`CurveComplex`）

`formal/Mo2dV9/CurveComplex.lean` 定义了全引擎唯一的几何真值——平面 2D 曲线复形 $\mathcal{C} = (V, E, F)$，不包含任何图层层级、裁剪标记或编辑器特权位。

#### 2.1 共边填色与零缝隙边界
- **`Vertex`**：双缓冲 $(x, y, \rho)$ 与 $(x_{\text{prev}}, y_{\text{prev}}, \rho_{\text{prev}})$，以拉格朗日位置差编码动量，天然支持 T 型与 Y 型拓扑分叉。
- **`CurveEdge`**：带内部控制点 `(ctrlX, ctrlY, ctrlRho)`、静态严格正有理权 `PosWeight`（$w = \text{posVal} + 1 > 0$）与逐边拓扑纪元 `topoEpoch` 的二次有理贝塞尔边。
- **`HalfEdge` 与 `Face`**：每个闭合区域（`Face`）由非空循环定向半边链（`edgeId`, `forward`）围成。相邻色块通过相反方向的 `he` 与 `he.flip` 共享同一条 `EdgeId`。拖拽任意共享顶点或边时，两侧区域必然完全同步变形，彻底杜绝缝隙与抗锯齿漏底（`shared_edge_deform_zero_gap`）。

#### 2.2 静态正有理权 `PosWeight > 0` 与无界对数半径 `rho`
- **对数半径参数化**：物理线宽半半径解码为 $r = r_{\text{unit}} e^{\rho} > 0$，无界加法演进彻底消除负半径奇点。
- **静态正有理权**：`PosWeight.always_pos` 保证 $w > 0$ 恒成立，精确表达圆弧/二次曲线并在 3D 相机透视单应投影下严格闭合，同时移除 $w$ 上多余的二阶动力学自由度。

#### 2.3 统一渐变笔触与双边扩散曲线
每条 `CurveEdge` 端点携带双边光学纤维 `BilateralColor = (left, right, softness)`：
- 当 `left = right` 时，退化为**单遍平滑渐变笔触**，支持 $(u, v)$ 连续色彩与不透明度调制；
- 当 `left ≠ right` 时，充当**扩散曲线（Diffusion Curve）**边界，左右色彩在相邻 `Face` 内按调和方程过渡（`FillStyle.diffusionHarmonic`），以单一几何原语统一赛璐璐平涂、厚涂光影与复杂渐变笔触。

#### 2.4 快照标架阿贝尔 `Deform` 群
`Vertex.deform` 严格基于显式快照标架执行，支持协变编辑（`prevOnly = false`）与逆变冲量（`prevOnly = true`），机证单位元（`deform_zero`）、精确可逆（`deform_inv`）、交换律（`deform_comm`）与无损加法折叠（`deform_coalesce`）。

---

### 3. 公理 2 — 内禀无环场景树（`SceneTree`）、正交 `Clip` 与四态 `BlendMode`

`formal/Mo2dV9/SceneTree.lean` 将遮挡顺序、显隐切换、区域裁剪与混合合成从曲线几何中正交剥离。

#### 3.1 构造期绝对无环
`SceneNode` 采用归纳代数树定义（`children : List SceneNode`），父子环在 Lean 类型论层面**根本无法构造**，所有树遍历与修改函数均为结构递归、天然停机。

#### 3.2 正交 `Clip(FaceId)` 与极简四态 `BlendMode`
每个 `SceneNode` 持有 `visible : Bool`、`opacity : Nat`、极简四态混合模式 **`Normal | Multiply | Screen | Add`**、严格引用闭合 `Face` 的 `clipFace : Option FaceId` 及 `payload : DrawPayload`。定理 `setVisible_preserves_clip_blend`、`setBlend_preserves_clip` 与 `invisible_node_emits_empty` 机证三者严格正交。

---

### 4. 公理 3 — 无形载体 `Matter`、`LawfulLens`、统一 `BlendSpace` 与 `WarpDAG`

`formal/Mo2dV9/MatterLens.lean` 解决高维驱动系统与 2D 画布直接拽线之间的双向映射问题。

#### 4.1 可复合合法双向透镜 `LawfulLens M V`（取代不存在的 $\Pi^\dagger$）
因 $\dim(M) > \dim(V)$，数学逆映射 $\Pi^\dagger : V \to M$ 不存在[^whitepaper-v8-doc]。mo2d v9.0 以满足 `GetPut` / `PutGet` / `PutPut` 三律的**合法双向透镜 `LawfulLens M V`** 取代，并由 **`LawfulLens.compose`** 证明层级嵌套透镜复合后依然严格合法。

#### 4.2 统一 `BlendSpace`：连续单纯形与离散独热权重的大一统
3D 球头任意转向、翻面自叠、互斥多骨架热切换与 Live2D 离散表情切换统一收口为 **`SimplexWeights k`**（$\sum w_i = 1000$，$w_i \ge 0$）并由 **`BlendDomain k`** 守卫：
- **`.isomorphic (weights : SimplexWeights k)`**：同构拓扑连续凸组合混合；
- **`.heteromorphic (active : Fin k)`**：异构拓扑静态锁定为 **`oneHotSimplex active`**，杜绝跨异构拓扑非法顶点插值。

`MatterLens.lean` 机证 **`oneHotSimplex`** 为合法单纯形顶点，并机证 **`anchor_reproduction_exact`**（所有手绘锚点姿态 100% 比特精确复现，零混合模糊）。

#### 4.3 无环 `WarpDAG` 上的单一连续形变算子
全部连续空间形变收敛为单一算子：**16 步 RK4 $SE(2)$ 定常速度场（SVF）ODE 流**（全域 $\det(J) > 0$）。驱动依赖构成严格无环的 **`WarpDAG`**（`WarpDagAcyclic`、`warpDag_no_2cycle`），保障单遍确定性求值。

#### 4.4 标准 `Matter` 载体库
- **`SphereRigMatter`**：3D 参考球绑骨（`sphereLens` 双向绑定 `(yaw, pitch)` 并守恒 `roll`）。
- **`SkeletonMatter`**：FK/IK 参考骨骼（`skeletonAnglesLens`、`skeletonVariantLens`），支持 `activeVariant : Fin n` 互斥多骨架热切换与胶囊半径。
- **`Stage3DMatter`**：3D 相机、视差景深与焦点距离参考载体，指导纯 2D 图层并与 `SphereRigMatter` 组合联动；`projectPositiveWeight_exact` 机证近平面守卫（`zNear < layerZ`）下 `PosWeight > 0` 与有理曲线闭合性严格成立。
- **`TimelineMatter`**：参数化关键帧与缓动求值载体（`timelineScrubLens`），动画模式支持 $O(1)$ 随机拖拽，游戏模式驱动确定性动作片段播放。
- **`ParticleMatter`**：固定容量确定性粒子池，运行于 `Op` 日志之外。
- **`BitmapMatter`**：只读外部图像/PSD 纹理，绑定至 `Face`（`FillStyle.matterTexture`）并共享同一套 `WarpDAG` SVF 形变。
- **可选有状态 `PhysicsStep`**：发丝/布料次级惯性与碰撞作为显式有状态模拟步运行，通过关键帧检查点或烘焙与 $O(1)$ 时间轴拖拽诚实解耦。

---

### 5. 公理 4 — 三元平权 `Op`、人机往复共创与造车/开车权限封装

`formal/Mo2dV9/CoCreateAndCaps.lean` 机证协同共创与角色封装保障：

#### 5.1 三类正交 `Op` 算子
1. **`Deform`**：顶点或合法透镜端口的连续阿贝尔群增量；
2. **`Edit`**：逐实体 `topoEpoch` 守卫的离散拓扑变更与降序多切合流（`descending_multi_split_exact`）；
3. **`Branch`**：MVCC 多版本零污染叠层与显式三路冲突检查。

#### 5.2 人机往复共创闭环
1. **无损拖拽折叠（`coalesce_deform_exact`）**：连续人类画布拖拽无损折叠为紧凑 `SemanticDiff`，AI 精准理解且终态比特恒等；
2. **不相交自动 Rebase（`disjoint_human_ai_commute`）**：人类与 AI 对不相交区域的并发改动严格交换，自动无损合入；
3. **人类保护锁与拓扑过期拦截（`human_protected_safety`、`versioned_merge_catches_split`）**：人类精修实体绝不被 AI 静默覆盖，拓扑过期的陈旧分支确定性拦截。

#### 5.3 “一波人造车，另一波人只开车”的权限与封装机制
`EncapsulatedAsset` 与 `Capability`（`builder | driver`）将私有 `CurveComplex` 封装在稳定命名的 **`PublicInterface`（`List PortSpec`）** 透镜端口之后：
- **`driver_preserves_private_rig`**：任意有限长合法 `driver` 脚本绝不可能改动造车人的私有 `CurveComplex` 或端口签名；
- **`upgrade_preserves_driver_script`**：造车人彻底升级内部几何（v1 → v2）而保持 `publicPorts` 不变时，所有既有动画与游戏驱动脚本 100% 保证合法执行、零报错。

---

### 6. 公理 5 — 两层机证完备性

#### 6.1 A 层：Lean 4.14.0 构造性内核（`formal/Mo2dV9/`）
`formal/Mo2dV9/` 共 5 个模块、29+ 条核心定理均通过 `lake -d formal build` 零错误零警告编译，并经 `#print axioms` 实证 **0 `sorryAx`、0 `Classical.choice`、0 自定义 `axiom`**：

| 模块 | 机证定理列表 | 守护的不变量 |
|---|---|---|
| `CurveComplex.lean` | `PosWeight.always_pos`, `HalfEdge.flip_inv`, `Vertex.deform_zero`, `Vertex.deform_inv`, `Vertex.deform_comm`, `Vertex.deform_coalesce`, `shared_edge_deform_zero_gap` | 共边填色零缝隙、正有理权恒正、快照标架阿贝尔无损形变群 |
| `SceneTree.lean` | `SceneNode.setVisible_preserves_clip_blend`, `SceneNode.setBlend_preserves_clip`, `invisible_node_emits_empty` | 构造期无环场景树、显隐/裁剪/混合模式正交隔离、干净视觉投影 |
| `MatterLens.lean` | `LawfulLens.compose`, `oneHotSimplex`, `anchor_reproduction_exact`, `sphereLens`, `skeletonAnglesLens`, `skeletonVariantLens`, `stage3DCamPosLens`, `projectPositiveWeight_exact`, `timelineScrubLens`, `warpDag_no_2cycle` | 可复合合法透镜、连续/离散大一统单纯形与 100% 锚点复现、3D 相机近平面正权闭合、无环 `WarpDAG` |
| `CoCreateAndCaps.lean` | `coalesce_deform_exact`, `disjoint_human_ai_commute`, `human_protected_safety`, `versioned_merge_catches_split`, `descending_multi_split_exact`, `driver_preserves_private_rig_step`, `driver_preserves_private_rig`, `upgrade_preserves_driver_script` | 无损人机 `SemanticDiff` 折叠、不相交自动 Rebase、严防 AI 覆盖人改、降序多切合流、造车/开车严格隔离与跨版本升级兼容 |
| `WorldMachine.lean` | `warpDag_no_cycle`, `splitEdge_preserves_shared_seam`, `splitEdge_preserves_walk`, `worldStep_preserves_wf`, `worldRun_preserves_wf`, `worldStep_human_protected_safety`, `worldBranch_zero_pollution`, `worldBranch_merge_preserves_wf`, `worldDriver_preserves_rig`, `worldUpgrade_preserves_driver_script` | 端到端统一 `World` 状态机：任意长度 $k \ge 1$ `WarpDAG` 无环、共享边切分保持全图面严格闭合（`StrictFaceClosed`）与零缝隙、任意步操作保持 `WorldWellFormed`、全局 MVCC 分支隔离与受检合并、全状态机造车/开车隔离与升级兼容 |

#### 6.2 B 层：连续数值反例门禁（`verify/falsify_continuous.ts`）
自动化数值门禁验证 SVF RK4 ODE 流在 $[-210^\circ, +210^\circ]$ 全局 $\min \det(J) > 0$、管状包络 $|dr/ds| < 1$ 与闭合面 MVC 调和连续性，并显式界定 GPU 位移网格折叠与耗散 XPBD 碰撞的有界误差边界。

#### 6.3 明确的架构非目标
- **拒绝任意隐式副作用宿主脚本**：一切自动化通过纯函数 `Matter` 求值器或 `AssetOp` 端口驱动；
- **重型后处理滤镜归为可选渲染扩展**：辉光、高斯模糊与色差严格位于下游渲染扩展层，不侵入核心几何真值。
