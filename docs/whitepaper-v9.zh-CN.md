---
type: Design Document
title: "mo2d 技术白皮书 v9.1：五公理正交内核、多元宇宙动作时间线与 Lean 4 构造性机证版"
description: mo2d v9.1 独立架构宪法——围绕五条正交公理构建：支持共边零缝隙填色与双边扩散曲线的纯 2D 曲线复形、内禀无环 SceneTree 与正交 Clip/四态 BlendMode、以可复合 LawfulLens、多元宇宙动作时间线（主时间线即默认全局动作）、一级帧选择器线与 3D 球形参考双选择器 180° 转头融合、统一 SimplexWeights BlendSpace 驱动的无形 Matter 与无环 SVF RK4 WarpDAG、支持人机往复共创与造车/开车能力封装的三元平权 Op，以及 100% 构造性零 sorry Lean 4.14.0 形式化内核（formal/Mo2dV9/）与连续数值反例门禁。
tags: [whitepaper, v9.1, v9.0, orthogonal-core, five-axioms, lean4, formal-verification, curve-complex, shared-edge, diffusion-curves, scene-tree, blend-mode, lawful-lens, blend-space, simplex-weights, warp-dag, se2-ode-flow, stage3d, timeline-matter, multiverse-timeline, frame-selector, sparse-track, sphere-fusion, human-ai-cocreation, capabilities, builder-driver, semantic-zoom]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-25T15:11:37Z" }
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

# mo2d 技术白皮书 v9.1
## 五公理正交内核、多元宇宙动作时间线与 Lean 4 构造性机证版

**版本：** `v9.1`（五公理正交底座 · 多元宇宙动作时间线与帧选择器重构版 · Lean 4 构造性验证）  
**形式化内核：** `formal/Mo2dV9/`（`0 sorry`、`0 Classical.choice`、`0 自定义 axiom`，Lean 4.14.0）  
**连续数值反例门禁：** `verify/falsify_continuous.ts`

---

### 规范表述（Normative Statements）

> 「时间轴是线，骨架是线，不需要使用多余的骨骼来映射时间线，直接用动作时间线映射一个帧选择器（也是线），选取动作时间线的帧及对应的权重来加权求和，因为帧选择器也是线所以一个左转右的帧选择器加上一个上转下的帧选择器，结合3d球形参考得出具体的帧和权重，融合成一个180度自由转头」

> 「主时间线也是动作，只不过是默认动作，或者说全局动作，实际上是一个时间线分叉出来的多元宇宙。」

---

### 摘要（Abstract）

当代 2D 交互世界——覆盖复杂渐变笔触矢量人物、Live2D 级实时数字人、2D 影视动画管线与 AI 原生游戏——长期受困于两极割裂：传统软件将世界撕碎在互不相通的孤岛中（图层面板、三角网格蒙皮、与动作库割裂的黑盒主时间轴、拿假骨骼充当 UI 滑杆驱动动作的历史包袱与隐式副作用脚本）；而过度激进的“万物塞进单一结构体”方案又把几何拓扑、合成层级、裁剪遮罩、物理碰撞与 3D 操控器强行耦合在同一个超载记录上，一旦进入形式化证明便暴露出环引用、逆映射不存在与拓扑漂移等结构裂缝。

基于 Lean 4.14.0 对 v8.1 的全量形式化审计（历史 `WhitepaperAudit.lean` 已留存于 Git 历史，共机证 9 个结构性反例）[^vision-doc][^whitepaper-v8-doc]，**mo2d v9.1** 以极简且严格解耦的 **五条正交公理（Five Orthogonal Axioms）** 为宪法底座，并将时间演进、动作复用与 2.5D 转头绑定彻底收敛为统一的 **多元宇宙动作时间线 + 一级帧选择器线（`FrameSelector`）** 模型：

1. **公理 1 — 纯粹 2D 曲线复形（`CurveComplex`）**：以 `Vertex` + `CurveEdge` + `Face` 构成纯几何真值，原生支持**共边填色**（定向 `HalfEdge` 零缝隙边界与 T/Y 型分叉）、**静态严格正有理权**（`PosWeight > 0`，对 `Stage3DMatter` 透视单应性闭合且去除冗余二阶动力学）、**无界对数半径**（`rho`，恒保 $r = r_{\text{unit}} e^\rho > 0$）以及统一的逐点 $(u, v)$ 光学纤维与双边扩散曲线 `(leftColor, rightColor, softness)`。
2. **公理 2 — 内禀无环场景树（`SceneTree`）、正交 `Clip` 与四态 `BlendMode`**：以归纳代数树 `SceneNode` 从类型论层面彻底消灭父子环引用；正交挂载 `clipFace : Option FaceId` 与极简四态混合模式 **`Normal | Multiply | Screen | Add`**；通过 `Visualizable` 类型类确立**“视觉一元论，本体正交论”**（角色曲线、骨架、时间轴、帧选择器与 3D 参考球均投影为 2D 线供人与 AI 观察交互，但绝不混淆正交的数学本体）。
3. **公理 3 — 无形载体 `Matter`、`LawfulLens`、多元宇宙 `ActionTimeline` + `FrameSelector` 线、统一 `BlendSpace` 与 `WarpDAG`**：以可复合的**合法双向透镜 `LawfulLens M V`**（`GetPut` / `PutGet` / `PutPut`）彻底取代不存在的场逆映射 $\Pi^\dagger$；将时间升维为从 0 帧（$\mathcal{W}_0$）分叉出的**多元宇宙动作时间线（`ActionTimeline`）**，其中**主时间线只是默认全局动作**；以一级**帧选择器线（`FrameSelector`）**直接映射目标动作时间线的 `(frameTick, weight)`，彻底告别拿多余假骨骼代理动作拨盘的历史包袱；将水平左转右与垂直上转下两条帧选择器线结合 `SphereRigMatter` 3D 球形参考，经加权相对差值叠加与可选斜角修正锚点融合成 **180° 自由转头**；以 **`SimplexWeights k`（`BlendDomain`）** 统一连续混合与异构拓扑离散切换（100% 比特精确锚点复现）；所有连续空间形变沿无环 **`WarpDAG`** 归约至单一 16 步 RK4 $SE(2)$ 定常速度场（SVF）ODE 流（全局 $\det(J) > 0$）。
4. **公理 4 — 三元平权 `Op`、人机往复共创与造车/开车权限封装**：以正交三类算子（`Deform` 快照标架阿贝尔群、`Edit` 逐实体 `topoEpoch` 与降序多切合流、`Branch` MVCC 零污染三路合并——与公理 3 的实时多元宇宙动作叠加构成结构对偶）支撑**“AI 先改 → 人直接手改 → AI 精准理解人的改动并往复讨论修正”**（无损拖拽折叠 `Coalesce` 生成 `SemanticDiff`、不相交改动自动 Rebase 交换律、`human_protected_safety` 严防 AI 静默覆盖人类精修）；并以 **`EncapsulatedAsset` + `PublicInterface` + `Capability`（`builder | driver`）** 机证“一波人造车，另一波人只开车”的严格隔离与内部升级向后兼容。
5. **公理 5 — 两层机证完备性**：A 层（`formal/Mo2dV9/`）在 Lean 4.14.0 内核中以 100% 构造性证明守护全部离散代数、拓扑、时间选择器融合、协作与封装不变量；B 层（`verify/falsify_continuous.ts`）对连续微分几何雅可比、管状包络域与调和深度执行自动化数值证伪门禁，如实声明有效域与误差上界。

---

### 1. 第一性原理基座

#### 1.1 世界即受控动力系统
一切 2D 动画、实时数字人与交互游戏，本质上都是同一个受控状态演进系统：

$$\mathcal{W}_{t+1} = \mathsf{Step}\big(\mathcal{W}_t,\; \Delta t,\; \mathcal{I}_t\big)$$

其中 $\mathcal{W}_t$ 是唯一规范真值，$\Delta t$ 是时间步长，$\mathcal{I}_t$ 是**三类平权公民**注入的统一操作流[^vision-doc]：
- **人（Human）**：直觉画布拖拽、艺术造型与审美决策；
- **代码（Code）**：120Hz 精确运动学、约束求解、多元宇宙动作选择器与游戏规则；
- **AI**：语义构建、异步细节生长、意图理解与迭代修正。

三者共同读写同一套规范真值与操作原语，零双轨翻译表、零隐藏编辑器专有对象树。

#### 1.2 视觉一元论 vs. 本体正交论
v9.x 最关键的架构跃迁，是将**“呈现形态”**与**“代数本体”**彻底解耦：

- **视觉一元论（`class Visualizable`）**：mo2d 中的一切实体——角色笔触、共边填色面、骨架、3D 参考球、3D 相机视锥、**动作时间线**与**帧选择器线（`FrameSelector`）**——都统一投影为舞台上的 2D 可视化线。人类直接看线改线，AI 直接读写结构化线与端口语义。
- **本体正交论**：在统一的 2D 线投影之下，几何复形（`CurveComplex`）、渲染合成树（`SceneTree`）、高维驱动与时间载体（`Matter` / `ActionTimeline` / `FrameSelector`）与事务分支（`Op` / `Branch`）各自保持独立纯净的类型与代数公理。时间轴与帧选择器以“线”的形态在画布交互，却绝不污染 `CurveComplex` 几何拓扑，更绝不需要拿毫无解剖学意义的假骨骼去客串动作滑杆。
- **分形语义缩放（渐进展开 / 收起）**：舞台不再常驻杂乱的多重面板，也不在 `SceneTree` 外另造过渡外壳——每个 `EncapsulatedAsset` 原生即为归纳 `SceneTree` 中的 `SceneNode`（带 `assetRef` 与节点级 `sealed`），创作者沿 `SceneTree`（`World > 角色资产 > 头部 > 眼睛`）逐级下钻至叶子 `CurveComplex` 解剖与三级 `ActionTimeline` / `WarpDAG` 视图，全部收敛为**画布优先的分形「双击下钻 / `Esc` 退层」+ 顶层面包屑**（详见 [RFC-004 §5](specs/04-cocreate-diff-and-asset-protocol.zh-CN.md)）。
- **唯一世界坐标系（无限二维桌面，严禁新造 UI 坐标系）**：绝不为缩放而新造第二套视口/UI 坐标系。角色画稿、3D 参考球、`ActionTimeline` 轨道、`FrameSelector` 胶片底片、操控手柄与 `WarpDAG` 连线全部严格共存于**同一个世界坐标系**（`Visualizable.projectLines` 的纯 `Scalar × Scalar` 平面）。相机平移/缩放对桌面上的所有图元做等比例刚性投影，严禁“X 走世界坐标、Y 走屏幕像素”的混合重排；时间线与底片相对当前聚焦节点的世界包围盒（`bbox`）排布（避免硬编码魔法常量与角色几何重叠），相机缩放仅在原地驱动**语义细节密度（LOD）**（拉远退化为干净细线，拉近原地显露底片缩略图与刻度）。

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
`Vertex.deform` 严格基于显式快照标架执行，支持协变编辑（`prevOnly = false`）与逆变冲量（`prevOnly = true`），机证单位元（`deform_zero`）、精确可逆（`deform_inv`）、交换律（`deform_comm`）与无损加法折叠（`deform_coalesce`）。正是 `Deform` 严格的阿贝尔群性质，使公理 3 的多条平行动作时间线能够基于 0 帧基准记录相对差值并无序叠加。

#### 2.5 单一母线真值、视图绑定与时间线拓扑不变律（`timeline_topo_invariant`）
为在**零新增公理**的前提下统一承载 3D 载波外轮廓、半截穿插裁剪、撕裂分离与动画中途新增线，避免发明彼此割裂的“特殊曲线种类”或脆弱的“数据级孪生线”，`CurveEdge` 沿两个正交维度自然推广：

1. **基线驱动源 + 人类可编辑残差**：外轮廓依然是一条**普通的 `CurveEdge`**，其基线求值可来自纯手绘原稿、3D 载波表观轮廓（`N · V = 0`）或深度交线（`Z_A = Z_B`），美术精修照常叠加为协变残差 `δ`（仅在跨越视角尖点/遮挡奇点等 aspect 边界时做离散重绑）。
2. **零数据孪生的视图绑定（Binding）**：裁剪或分离时绝不复制两套独立顶点真值，而是在同一条母线 `c` 上挂载轻量绑定 `(edgeId, sign ±, interval [t₀, t₁], localTransform T, residual δ, style)`：
   - **半截穿插裁剪**：每帧相对载波深度边界对母线做只读参数区间切片 `[0, t*]` / `[t*, 1]`（或定向半边引用），绝不改写 `CurveComplex` 或推进 `topoEpoch`。
   - **撕裂与分离**：撕裂本身就是一条可编辑母线 `c`。未拉开（缝隙为 0）时两侧面以 `+c / -c` 共享同一几何边界；拉开飞开（缝隙 > 0）时两侧碎片分别绑定 `T_L(c)` 与 `T_R(c)`（携带各自变换、笔触与可选非对称卷边残差 `δ_L / δ_R`）。修改母线 `c` 的锯齿弧度，两侧断口永远严格互补咬合。
3. **时间线拓扑不变律（`timeline_topo_invariant`）与“增删线”三分判据**：在任意 `ActionTimeline` 的 `[0, T]` 区间内，`CurveComplex` 拓扑与 `topoEpoch` 严格恒定，禁止在动画播放与打帧中途变异拓扑：
   - **条件局部特征线（眉眼、折痕、裂纹、第 $t_k$ 帧“新增”描边）**：自第 0 帧起即预埋于母图集，以稀疏 `.heteromorphic` 阶跃轨道控制显隐（`[0, t_k)` 为 `visible = false`，`[t_k, T]` 为 `true`）。若新线需要切开带填色的封闭面，则在母图集按共享边 `c` 预切分，在 `[0, t_k)` 内保持隐藏描边与两侧同色（靠 `shared_edge_deform_zero_gap` 实现视觉无缝），到 `t_k` 再开启描边、变色或分离。
   - **随视角连续滑移的轮廓/交线**：每帧由 3D 载波实时求值（`N · V = 0` 或 `Z_A = Z_B`），不落盘复制持久拓扑。
   - **真正的结构拓扑重构**：原子 `splitEdge` 严格归属**资产构建域（Builder）**，推进 `topoEpoch` 并统一同步整条时间轴 `[0, T]` 的新不变拓扑。

---

### 3. 公理 2 — 内禀无环场景树（`SceneTree`）、正交 `Clip` 与四态 `BlendMode`

`formal/Mo2dV9/SceneTree.lean` 将遮挡顺序、显隐切换、区域裁剪与混合合成从曲线几何中正交剥离。

#### 3.1 构造期绝对无环
`SceneNode` 采用归纳代数树定义（`children : List SceneNode`），父子环在 Lean 类型论层面**根本无法构造**，所有树遍历与修改函数均为结构递归、天然停机。

#### 3.2 正交 `Clip(FaceId)`、四态 `BlendMode` 与节点级资产封口边界
每个 `SceneNode` 持有 `visible : Bool`、`opacity : Nat`、极简四态混合模式 **`Normal | Multiply | Screen | Add`**、严格引用闭合 `Face` 的 `clipFace : Option FaceId`、`payload : DrawPayload`，以及可选的资产边界元数据（`assetRef : Option AssetId`、`sealed : Bool`），使 `EncapsulatedAsset` 直接作为 `SceneTree` 的原生节点存在并支持节点级独立封口。定理 `setVisible_preserves_clip_blend`、`setBlend_preserves_clip` 与 `invisible_node_emits_empty` 机证各合成与边界维度严格正交。

尤为关键的是，**`SceneNode` 不携带任何父子空间变换（`transform`）**：
- **同一 `CurveComplex` 拓扑内部**：相邻色块分属不同合成节点但共享同一条 `CurveEdge`；若赋予节点级局部空间变换，同一条边将得出矛盾坐标，直接撕裂 `shared_edge_deform_zero_gap`，且每次调整遮挡顺序都会导致坐标跳变。
- **跨独立 `EncapsulatedAsset` 实例边界**：持有隔离 `privateComplex` 的独立资产确实需要相对摆放标架（支撑多实例复用、镜像与不触碰私有顶点的 `Driver` 级摆放），但该空间相对关系属于 **`WarpDAG` / 空间挂载锚点（Socket）**，而不绑死在 `SceneTree` 父子边上（物体的空间父级未必等于其渲染遮挡父级）。

#### 3.3 单一风格化渲染出口与共源 2D/3D 光影
为什么“3D 角色直接叠在 2D 背景上”总显得割裂？根源并非角色太立体，而是画面里同时运行着**两套边缘频率、色阶映射与光照坐标系互不相容的渲染管线**。mo2d 通过**单一风格化渲染出口（Single Rendering Sink）**从根源消除割裂：

1. **严禁 3D 载波直出 RGB**：3D 载波（$\Phi_{\text{3D}}$）只允许输出无风格的中间物理事实——轮廓位置 $P$、有效表面法线 $N_{\text{eff}}$（允许美术叠加 2D 偏移覆盖）、相对深度 $Z$ 与统一场景光源 $L$，绝不直接写入最终像素颜色。
2. **收编经典 2D 光影三件套于同一出口**：无需重造轮子，而是将业界成熟方案汇聚进同一套 2D 着色算子：
   - **表面明暗朝向** → **简化球形 / 3D 载波法线转移（Normal Transfer）**（消除碎折痕，获得干净稳定的明暗交界线）；
   - **投射阴影与环境反弹光** → **2D 解析可见性软阴影 / SDF**（后续自然演进接入无噪点 **Radiance Cascades** 全局光）；
   - **最终上色与线条** → **动画色指定色带（Toon Ramp）**（受光偏暖、背光偏冷灰紫，告别线性变暗的塑料感）+ **MVC 调和扩散** + **`canal-surface` 变宽笔触**。
3. **最小 2.5D 背景语义与细粒度遮挡**：2D 背景无需真 3D 建模，只需极简平面/柱体粗法线与遮挡体，即可与角色共享同一光源 $L$ 与同一条色带表；针对超出 `SceneNode` 粗排序的半截穿插，由载波连续深度场 $Z(x, y)$ 驱动动态 `clipFace` 裁剪遮罩或软深度裁决，全程不污染 `CurveComplex` 拓扑。

---

### 4. 公理 3 — 无形载体 `Matter`、`LawfulLens`、多元宇宙 `ActionTimeline`、帧选择器线、`BlendSpace` 与 `WarpDAG`

`formal/Mo2dV9/MatterLens.lean` 同时解决两类核心张力：高维驱动系统与 2D 直接拽线之间的双向映射，以及主时间线、动作库与多轴姿态绑定之间的割裂。

#### 4.1 可复合合法双向透镜 `LawfulLens M V`（取代不存在的 $\Pi^\dagger$）
因 $\dim(M) > \dim(V)$，数学逆映射 $\Pi^\dagger : V \to M$ 不存在[^whitepaper-v8-doc]。mo2d 以满足 `GetPut` / `PutGet` / `PutPut` 三律的**合法双向透镜 `LawfulLens M V`** 取代，并由 **`LawfulLens.compose`** 证明层级嵌套透镜复合后依然严格合法。

#### 4.2 多元宇宙动作时间线（`ActionTimeline`）与一级帧选择器线（`FrameSelector`）
传统 2D 动画软件把“主时间线”和“动作库”硬拆为两套概念，并强迫绑定师借用骨骼角度充当动作拨盘（将骨骼旋转映射为动作当前帧，再把各动作相对 0 帧的差值无权重裸加和 $\sum_i (P_i(t_i) - P_0)$）。mo2d v9.1 以两个极简正交原语取长补短、彻底重构时间观：

1. **时间即分叉的多元宇宙（`ActionTimeline`）**：
   - 0 帧（$\mathcal{W}_0$）是唯一基准原点。所有时间线——左转右、上转下、眨眼、走路、独立镜头，**乃至主时间线本身**——在数据结构与代数本体上 100% 同构，全部是从 0 帧（`parentOrigin = none`）或某条父时间线分叉点（`parentOrigin = some (parentId, forkTick)`）生长出的 **`ActionTimeline`** 分支。
   - **主时间线 = 默认全局动作**：主时间线（`isMainDefault = true`）没有任何特权数据结构，它只是默认绑定在全局播放时钟上的根动作（`frame = t, weight = 1000`）。
   - **无限递归嵌套与影视/游戏大一统**：因为主时间线也是动作，走路动作里可以直接驱动呼吸动作与 180° 转头动作，总片时间线也可以把整段分镜作为子动作变速、倒放或抽帧复用；影视模式由全局时钟驱动默认主动作实现 $O(1)$ 随机拖拽，游戏模式则撤掉固定主时钟，由状态机或玩家手柄直接作为顶层帧选择器驱动同一套多元宇宙动作库。
   - **防时间悖论**：跨时间线的帧选择器引用全部登记为 **`WarpDAG`** 有向边（`warpDag_no_cycle`），静态杜绝 `A → B → A` 循环引用，保障单遍 $O(1)$ 确定性求值。
   - **与公理 4 MVCC `Branch` 的结构对偶**：公理 4 的 `Branch` 执行**持久化三路合并**（把候选平行宇宙落盘进主干）；公理 3 的多元宇宙 `ActionTimeline` 执行**实时非破坏性加权叠加**（渲染瞬间按各分支帧与权重采样合成，各分支自身始终纯净独立）。

2. **一级帧选择器线（`FrameSelector`）——彻底消灭多余假骨骼**：
   - 时间轴是线，骨架是线，**帧选择器（`FrameSelector`）也是一级 2D 控制线**（`Visualizable` + **`frameSelectorLens : LawfulLens FrameSelector (Nat × Nat)`**），直接映射目标 `ActionTimeline` 的采样帧与权重 **`FrameSelection = (frameTick, weight)`**。
   - **告别假骨骼污染**：无需在角色旁插满毫无解剖学意义的 UI 拨盘骨；当且仅当确实需要真实骨架联动（如抬臂带动衣袖褶皱）时，解剖骨骼角度可作为帧选择器的输入源之一接入。
   - **显式加权相对差值求和（`evalWeightedDelta`）**：相较传统无权重裸加和，帧选择器同时给出采样帧 $t_i$ 与显式定点数权重 $w_i \in [0, 1000]$：
     $$P = P_0 + \sum_i \frac{w_i}{1000}\,\Delta_i(t_i), \qquad \Delta_i(t_i) = P_i(t_i) - P_0$$
     `MatterLens.lean` 构造性机证 **`evalWeightedDelta_zero_weight`**（权重为 0 的休眠宇宙对 0 帧零扰动）与 **`evalWeightedDelta_full_weight`**（满权重 $w = 1000$ 时，单动作或默认主时间线 100% 比特精确复现 $P_0 + \Delta$）。

3. **`ActionTimeline` 内的稀疏关键帧轨道（`Track<τ>`）**：
   - 每条 `ActionTimeline` 内部仅以统一泛型稀疏函数 `Track<τ> = (target: Address<τ>, keys: SortedMap<Tick, Key<τ>>)` 记录实际打过帧的增量，零冗余复用公理 1–3 的目标寻址（`CurveComplex` 顶点/边/色彩、`SceneTree` 显隐/透明度/裁剪/混合模式、`Matter` 与 `PublicInterface` 端口），保持 $O(\log K)$ 稀疏存储而不必按属性类别枚举几十种死轨道。
   - **按域分型的插值代数**：连续 `.isomorphic` 轨道支持贝塞尔缓动曲线插值并参与 `evalWeightedDelta` 加权叠加；离散 `.heteromorphic` 轨道（如前后 180° 半球交接时的 `SceneNode.visible`、表情/手势/骨架变体切换）静态锁定为 Step / `oneHotSimplex` 阶跃切换，且连续 `opacity` 与离散 `visible` 严格正交。
   - **三元平权寻址与外部媒体边界**：任一关键帧均由 `(timelineId, targetAddress, tick)` 唯一寻址，人、代码与 AI 通过同一套 `Op` 精细编辑并支持关键帧级 `HumanProtectionSet` 钉选锁定；虽然在数学上同构于随时间采样的函数（类似音频/视频流），但 `Track<τ>` 是 `ActionTimeline` 内部可实时编辑的稀疏世界参数，与只读外部媒体块（`BitmapMatter` / 音频）在本体上严格分离。
   - **三级渐进展开**：舞台上 `ActionTimeline` 默认折叠为 **Level 0** 一维线轨（`Visualizable` + `FrameSelector`），按需展开至 **Level 1**（仅列出当前选中目标已打帧的稀疏轨道列表 / 摄影表），再下钻至 **Level 2**（`.isomorphic` 二维贝塞尔缓动曲线或 `.heteromorphic` 离散阶跃色条；详见 [RFC-003 §2.5](specs/03-matter-library-and-blendspace.zh-CN.md)）。

#### 4.3 双选择器线 + 3D 球形参考融合（`SphereSelectorFusion` → 180° 自由转头）
正因为帧选择器本身也是线，两条正交 1D 帧选择器线可直接与 `SphereRigMatter` 3D 参考球组合，以极低手绘成本融合成平滑且可控的 **180° 自由转头**：

- 从正脸 0 帧（$P_0$）分叉出两条正交动作时间线：
  - **水平转头动作 $A_H(u)$**（左转 $90^\circ$ $\leftrightarrow$ 正面 $0^\circ$ $\leftrightarrow$ 右转 $90^\circ$），映射到水平帧选择器线 $S_H$；
  - **垂直俯仰动作 $A_V(v)$**（低头 $-90^\circ$ $\leftrightarrow$ 正面 $0^\circ$ $\leftrightarrow$ 抬头 $+90^\circ$），映射到垂直帧选择器线 $S_V$。
- 将两条选择器线绑定至 **`SphereRigMatter`** 的 3D 球面经纬度 $(\theta, \phi) \in [-90^\circ, +90^\circ]^2$，由球面几何解析导出耦合的帧与权重 $(t_H(\theta), w_H(\theta, \phi))$ 与 $(t_V(\phi), w_V(\theta, \phi))$：

$$P(\theta, \phi) = P_0 + \frac{w_H(\theta, \phi)}{1000}\,\Delta_H\big(t_H(\theta)\big) + \frac{w_V(\theta, \phi)}{1000}\,\Delta_V\big(t_V(\phi)\big) + \sum_{k} \frac{w_k(\theta, \phi)}{1000}\,\Delta^{\text{corr}}_k$$

该融合律同时规避了传统 2.5D 绑定的两大数学陷阱：
1. **避免凸组合缩水**：基于 0 帧 $P_0$ 对相对差值加权求和（而非直接对绝对坐标做 $w_H + w_V = 1$ 凸平均），确保斜 45° 转头真正转到位，不会向正面缩水。
2. **抑制极点发散 + 零负担斜角手修**：3D 球面高纬度纬圈按 $\cos\phi$ 收缩，抬头/低头趋近极点时水平权重 $w_H \propto \cos\phi$ 自然衰减，彻底消除纯线性相加的过冲炸裂；画师在任意 45° 斜角直接拽线精修的透视细节，自动沉淀为局部球面修正锚点 $\Delta^{\text{corr}}_k$（主轴上恒为 0、仅在精修斜角附近隆起），彻底告别繁琐的手动修正骨骼。
3. **Lean 4 机证保障**：`MatterLens.lean` 构造性机证 **`sphereDualSelector_axis_exact`**（0 帧原点、纯水平赤道线与纯垂直子午线上 100% 比特精确复现画师原稿）与 **`sphereDualSelector_commute`**（水平/垂直双选择器叠加严格满足交换律、与求值顺序无关）。
4. **零新增公理扩展至全 360°**：从 180° 迈向完整 360° 绕转无需引入任何新原语——仅需将水平 `ActionTimeline` 设为首尾闭合的循环圆 $S^1$（`-180° ≡ +180°`），在 `±90°` 侧面轮廓线经 `.heteromorphic` 完成前半球（正脸五官）与后半球（后脑发旋/后颈/后领）的异构接力，并依据 `Stage3DMatter` 的 3D 相机深度（$z_{\text{cam}}$）动态切换 `SceneTree` 前后遮挡序态即可。
5. **精确性边界与已机证刚体 $SO(3)$ 载波 $\oplus$ 协变艺术残差（RFC-003 §2.3.1）**：当 $\Delta^{\text{corr}} = 0$ 时，纯加法 `evalSphereDualSelector` 仅在主轴精确，斜角会缺失非交换 $SO(3)$ 交叉项（精确产生误差 $\Delta_{\text{err}} = (0, \sin\beta(\sin\alpha\,x_0 + (1-\cos\alpha)\,z_0))$）。通过分解出刚体 3D 载波 $\Phi(\theta,\phi)$（配闭式最小二乘深度反解 `estZ` 与 `zRef` 回退）加上协变残差传输 $W_H(\phi)\delta_H + W_V(\theta)\delta_V$，可彻底消除奇异的 `1 / weightCorr` 反填除法、释放 $\Delta_k^{\text{corr}}$ 槽位给画师精修，并同时实现刚体投影零误差还原 3D、非刚体手绘双主轴忠实且斜角有界（`‖P - Φ‖² ≤ 2(‖δ_H‖² + ‖δ_V‖²)`）。全部 7 条核心定理（`rotXYF_isometry`、`dual_angle_lift_exact`、`least_squares_depth_exact`、`carrier_exact_on_rigid_projections`、`carrier_interpolates_artistic_axes`、`carrier_diagonal_residual_bound_sq`、`naive_additive_exact_error`）现已在 **`formal/Mo2dV9/MatterLens.lean`** 中完成 Lean 4.14.0 构造性机证（零 `sorry`、零 `Classical.choice`），并在旗舰示例 **`showcase/exact_3d_proof`** 中通过实时双时间线 `OrthoView_H` / `OrthoView_V` 融合动画与 121 点半球热力图交互实证。

#### 4.4 统一 `BlendSpace`：连续单纯形与离散独热权重的大一统（`BlendDomain` + `topoEpoch`）
3D 球头自由转向、翻面自叠、互斥多骨架热切换与离散表情/遮挡切换统一收口为 **`SimplexWeights k`**（$\sum w_i = 1000$，$w_i \ge 0$），并由 **`BlendDomain k`** 与逐实体 **`topoEpoch`** 联合守卫：
- **`.isomorphic (weights : SimplexWeights k)`**：与 0 帧共享相同 `topoEpoch` 的连续几何通道（顶点、手柄、对数线宽 `rho`、双边色彩），允许在单纯形内连续凸组合或按帧选择器做加权相对差值叠加；
- **`.heteromorphic (active : Fin k)`**：180° 转头中必然出现的异构拓扑与离散切换（远侧耳朵遮挡消失、鼻梁轮廓翻边、头发遮挡层级互换、互斥多骨架热切换、离散手势/口型切换）在类型层面静态锁定为 **`oneHotSimplex active`**，杜绝跨异构拓扑非法顶点插值。

`MatterLens.lean` 机证 **`oneHotSimplex`** 为合法单纯形顶点，并机证 **`anchor_reproduction_exact`**（所有手绘锚点姿态 100% 比特精确复现，零混合模糊）。

#### 4.5 无环 `WarpDAG` 上的单一连续形变算子
全部连续空间形变收敛为单一算子：**16 步 RK4 $SE(2)$ 定常速度场（SVF）ODE 流**（全域 $\det(J) > 0$）。所有 `Matter`、`ActionTimeline` 与 `FrameSelector` 的驱动依赖构成严格无环的 **`WarpDAG`**（`WarpDagAcyclic`、`warpDag_no_2cycle`、`warpDag_no_cycle`），保障单遍确定性求值。

#### 4.6 标准 `Matter` 载体库
- **`TimelineMatter` / `ActionTimeline` 与 `FrameSelector`**：以 0 帧为原点分叉的多元宇宙动作时间线（主时间线即默认全局动作）与一级帧选择器线（`timelineScrubLens`、`frameSelectorLens`），零假骨骼统一动画 $O(1)$ 随机拖拽与游戏实时动作融合。
- **`SphereRigMatter`**：3D 参考球绑骨（`sphereLens` 双向绑定 `(yaw, pitch)` 并守恒 `roll`），融合水平/垂直双帧选择器线（`evalSphereDualSelector`）与可选斜角修正锚点，实现 180°/360° 自由转头。
- **`SkeletonMatter`**：FK/IK 参考骨骼（`skeletonAnglesLens`、`skeletonVariantLens`），支持 `activeVariant : Fin n` 互斥多骨架热切换与胶囊半径；可按需将解剖关节角接入帧选择器，绝不混入 UI 假骨骼。
- **`Stage3DMatter`**：3D 空间相机与透视投影参考载体，核心用于驱动真实的立体 3D 表现（例如与 `SphereRigMatter` 及左↔右、上↔下双轴 `ActionTimeline`/`FrameSelector` 组合联动，将独立转头动画融合成带真实透视缩窄、立体凸起与前后遮挡的 3D 效果，而非局限于平面视差）；`projectPositiveWeight_exact` 机证近平面守卫（`zNear < layerZ`）下 `PosWeight > 0` 与有理曲线闭合性严格成立。
- **`ParticleMatter`**：固定容量确定性粒子池，运行于 `Op` 日志之外。
- **`BitmapMatter`**：只读外部图像/PSD 纹理，绑定至 `Face`（`FillStyle.matterTexture`）并共享同一套 `WarpDAG` SVF 形变。
- **可选有状态 `PhysicsStep`**：发丝/布料次级惯性与碰撞作为显式有状态模拟步运行，通过关键帧检查点或烘焙与 $O(1)$ 时间轴拖拽诚实解耦。

---

### 5. 公理 4 — 三元平权 `Op`、人机往复共创与造车/开车权限封装

`formal/Mo2dV9/CoCreateAndCaps.lean` 机证协同共创与角色封装保障：

#### 5.1 三类正交 `Op` 算子
1. **`Deform`**：顶点或合法透镜端口（含 `FrameSelector` 操控柄）的连续阿贝尔群增量；
2. **`Edit`**：逐实体 `topoEpoch` 守卫的离散拓扑变更与降序多切合流（`descending_multi_split_exact`）；
3. **`Branch`**：MVCC 多版本零污染叠层与显式三路冲突检查——构成公理 3 非破坏性多元宇宙 `ActionTimeline` 实时叠加的持久化事务对偶。

#### 5.2 人机往复共创闭环
1. **无损拖拽折叠（`coalesce_deform_exact`）**：连续人类画布拖拽无损折叠为紧凑 `SemanticDiff`，AI 精准理解且终态比特恒等；
2. **不相交自动 Rebase（`disjoint_human_ai_commute`）**：人类与 AI 对不相交区域的并发改动严格交换，自动无损合入；
3. **人类保护锁与拓扑过期拦截（`human_protected_safety`、`versioned_merge_catches_split`）**：人类精修实体绝不被 AI 静默覆盖，拓扑过期的陈旧分支确定性拦截。

#### 5.3 `EncapsulatedAsset` 即 `SceneNode` 与结构作用域（`Capability`）
`EncapsulatedAsset` 将私有 `CurveComplex` 与内部多元宇宙动作时间线封装在稳定命名的 **`PublicInterface`（`List PortSpec`）** 透镜端口（如 `head.yaw`、`head.pitch` 或命名 `FrameSelector` 端口）之后，并直接作为原生 **`SceneNode`**（带 `assetRef`）挂载于 `SceneTree`。系统既不设全局双模式开关，也不设手动“封口 / 解封”按钮，**权限边界直接由 `SceneTree` 的树形拓扑决定**：外部引用组件在父树中是**带端口控制线的叶子 `SceneNode`**（`assetRef` 且 `children: []`），结构上无法下钻、仅可驱动公开端口控制线（`Capability::Driver`）；自有资产则是**可下钻的分支 `SceneNode`**——站在父节点（`World` 或祖先节点）对其只读驱动，双击下钻进入后仅可编辑**当前所在节点**（`Capability::Builder`），子节点须继续下钻方可编辑（按 `Esc` 逐层退回）。内核能力隔离提供两条硬保障：
- **`driver_preserves_private_rig`**：任意有限长外部/父层 `driver` 脚本绝不可能改动资产的私有 `CurveComplex` 或端口签名；
- **`upgrade_preserves_driver_script`**：彻底升级任意资产的内部几何或内部动作时间线（v1 → v2）而保持 `publicPorts` 不变时，所有以叶子节点引用它的父级组合与既有外部动画/游戏驱动脚本 100% 保证合法执行、零报错。

#### 5.4 两条生产级共创工作流（3D 载波 × 2D 艺术）
将公理 3 已机证的「刚体载波 $\oplus$ 协变残差」、公理 2 的「单一风格化渲染出口」与公理 4 的「保护关键帧共创」串联后，自然解锁两条兼顾效率、零变形与画风统一的生产管线：

1. **工作流 A — 参考 3D 角色 → 叠加 2D 非精确艺术**：将现成 3D 角色或代理网格仅作为隐形刚体载波 $\Phi_{\text{3D}}$，复用其体积、深度排序、3D 摄像机与法线光影；美术直接在之上绘制二次元修型、夸张发梢与手绘轮廓残差 $\delta_H / \delta_V$，最终与 2D 背景共同经过唯一一套扩散笔触出口出片，彻底消除“3D 硬贴 2D 背景”的割裂感。
2. **工作流 B — 设定图 → 草稿 3D / 精确 H·V 时间线 → 人类保护精修**：单张设定图推演 3D 在背面与自遮挡层存在数学欠定性，因此 AI 图生 3D 产物**严禁直接当作终稿像素**，而是仅作为**草稿载波**导出正交 `OrthoView_H` / `OrthoView_V` 时间线与闭式深度 `ẑ`，再由人经 MVCC `Branch` 审阅、叠加手绘残差 $\delta$ 并用 `HumanProtectionSet` 锁定精修关键帧——以 AI 扛下结构底稿、以人类掌握最终画风与审美拍板。

---

### 6. 公理 5 — 两层机证完备性

#### 6.1 A 层：Lean 4.14.0 构造性内核（`formal/Mo2dV9/`）
`formal/Mo2dV9/` 共 6 个模块、50+ 条核心定理均采用 100% 构造性 Lean 4.14.0 编写（**0 `sorryAx`、0 `Classical.choice`、0 自定义 `axiom`**）：

| 模块 | 机证定理列表 | 守护的不变量 |
|---|---|---|
| `CurveComplex.lean` | `PosWeight.always_pos`, `HalfEdge.flip_inv`, `Vertex.deform_zero`, `Vertex.deform_inv`, `Vertex.deform_comm`, `Vertex.deform_coalesce`, `shared_edge_deform_zero_gap` | 共边填色零缝隙、正有理权恒正、快照标架阿贝尔无损形变群 |
| `SceneTree.lean` | `SceneNode.setVisible_preserves_clip_blend`, `SceneNode.setBlend_preserves_clip`, `invisible_node_emits_empty` | 构造期无环场景树、显隐/裁剪/混合模式正交隔离、干净视觉投影 |
| `MatterLens.lean` | `LawfulLens.compose`, `oneHotSimplex`, `anchor_reproduction_exact`, `sphereLens`, `skeletonAnglesLens`, `skeletonVariantLens`, `stage3DCamPosLens`, `projectPositiveWeight_exact`, `timelineScrubLens`, `frameSelectorLens`, `evalWeightedDelta_zero_weight`, `evalWeightedDelta_full_weight`, `sphereDualSelector_axis_exact`, `sphereDualSelector_commute`, `warpDag_no_2cycle`, `rotXYF_isometry`, `dual_angle_lift_exact`, `least_squares_depth_exact`, `carrier_exact_on_rigid_projections`, `carrier_interpolates_artistic_axes`, `carrier_diagonal_residual_bound_sq`, `naive_additive_exact_error`, `heteromorphic_track_forces_step`, `evalStepKeys_before_first`, `evalStepKeys_closed_on_anchors` | 可复合合法透镜、连续/离散大一统单纯形与 100% 锚点复现、3D 相机近平面正权闭合、一级帧选择器合法透镜与多元宇宙加权差值精确性、3D 球形双选择器主轴精确复现与交换律、无环 `WarpDAG`、刚体 $SO(3)$ 载波等距性与闭式 `estZ` 提深、协变残差斜角上界与纯加法失真公式、`.heteromorphic` 稀疏轨道阶跃语义 |
| `CoCreateAndCaps.lean` | `coalesce_deform_exact`, `disjoint_human_ai_commute`, `human_protected_safety`, `versioned_merge_catches_split`, `descending_multi_split_exact`, `driver_preserves_private_rig_step`, `driver_preserves_private_rig`, `upgrade_preserves_driver_script` | 无损人机 `SemanticDiff` 折叠、不相交自动 Rebase、严防 AI 覆盖人改、降序多切合流、造车/开车严格隔离与跨版本升级兼容 |
| `WorldMachine.lean` | `warpDag_no_cycle`, `splitEdge_preserves_shared_seam`, `splitEdge_preserves_walk`, `worldStep_preserves_wf`, `worldRun_preserves_wf`, `worldStep_human_protected_safety`, `worldBranch_zero_pollution`, `worldBranch_merge_preserves_wf`, `worldDriver_preserves_rig`, `worldUpgrade_preserves_driver_script` | 端到端统一 `World` 状态机：任意长度 $k \ge 1$ `WarpDAG` 无环（覆盖跨时间线选择器图）、共享边切分保持全图面严格闭合（`StrictFaceClosed`）与零缝隙、任意步操作保持 `WorldWellFormed`、全局 MVCC 分支隔离与受检合并、全状态机造车/开车隔离与升级兼容 |
| `V91Invariants.lean` | `binding_zero_gap_at_closed_seam`, `binding_shared_edge_single_id`, `binding_single_source_of_truth`, `timeline_step_preserves_topo`, `timeline_topo_invariant`, `timeline_heteromorphic_step_preserves_protected_kf`, `single_sink_no_direct_carrier_rgb` | 单一母线视图绑定与互补撕口零数据孪生漂移、时间线域内 `.heteromorphic` 阶跃显隐不改拓扑与 `topoEpoch`、3D 载波经单一 2D 风格化渲染出口的类型级隔离 |

#### 6.2 B 层：连续数值反例门禁（`verify/falsify_continuous.ts`）
自动化数值门禁验证 SVF RK4 ODE 流在 $[-210^\circ, +210^\circ]$ 全局 $\min \det(J) > 0$、管状包络 $|dr/ds| < 1$ 与闭合面 MVC 调和连续性，并显式界定 GPU 位移网格折叠与耗散 XPBD 碰撞的有界误差边界。

#### 6.3 明确的架构非目标
- **拒绝任意隐式副作用宿主脚本**：一切自动化通过纯函数 `Matter` / `FrameSelector` 求值器或 `AssetOp` 端口驱动；
- **拒绝假骨骼代理动作拨盘**：动作选帧与多轴姿态融合原生由 `ActionTimeline` + `FrameSelector` 线承载，绝不污染解剖学 `SkeletonMatter`；
- **拒绝 3D 载波直出 RGB 混叠**：3D 参考载波严禁绕过单一 2D 风格化渲染出口直接合成最终颜色；
- **重型后处理滤镜归为可选渲染扩展**：辉光、高斯模糊与色差严格位于下游渲染扩展层，不侵入核心几何真值。

#### 6.4 已晋升的 v9.1 机证不变量（*已写入 `formal/Mo2dV9/V91Invariants.lean`*）
§2.5 与 §3.3 提出的以下三条契约现已完成 Lean 4.14.0 构造性机证（**0 `sorryAx`、0 `Classical.choice`、0 自定义 `axiom`**），并与 TS/Rust 运行时门禁（`verify:v91`、`gate_v91_invariants`）一一对应：
- **`binding_single_source_of_truth`**：编辑母线 `c` 后，`+c / -c` 共享绑定保持零缝隙，分离撕口 `T_L(c) / T_R(c)` 保持严格互补咬合（`L + R = 2c`）且无数据孪生漂移；
- **`timeline_topo_invariant`**：在任意 `ActionTimeline` `[0, T]` 内，条件 `.heteromorphic` 显隐切换与端口拖动绝不修改 `CurveComplex`、绝不推进 `topoEpoch`、绝不破坏已保护关键帧；
- **`single_sink_no_direct_carrier_rgb`**：以类型边界保证 3D 载波通道 `(P, N_eff, Z, L)` 不含 `ColorRGBA` 字段，且只能经 `evalSingleStylizedSink` 输出最终颜色（保持线稿透明度不变并将光照量化严格收口于 `celTerminator`）。
