<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

[English](WHITEPAPER.md) | **简体中文**

# mo2d 技术白皮书 v9.0
## 五公理正交内核与 Lean 4 构造性机证版

**版本：** `v9.0`（五公理正交底座 · Lean 4 构造性验证定稿版）  
**形式化内核：** `formal/Mo2dV9/`（`0 sorry`、`0 Classical.choice`、`0 自定义 axiom`，Lean 4.14.0 实证通过）  
**连续数值反例门禁：** `verify/falsify_continuous.ts`  
**OKF 知识库孪生：** [`docs/whitepaper-v9.zh-CN.md`](docs/whitepaper-v9.zh-CN.md) *（与根目录保持严格同步）*

---

### 摘要（Abstract）

当代 2D 交互世界——覆盖复杂渐变笔触矢量人物、Live2D 级实时数字人、2D 影视动画管线与 AI 原生游戏——长期受困于两极割裂：传统软件将世界撕碎在互不相通的孤岛中（图层面板、三角网格蒙皮、黑盒时间轴与隐式副作用脚本）；而过度激进的“万物塞进单一结构体”方案又把几何拓扑、合成层级、裁剪遮罩、物理碰撞与 3D 操控器强行耦合在同一个超载记录上，一旦进入形式化证明便暴露出环引用、逆映射不存在与拓扑漂移等结构裂缝。

基于 Lean 4.14.0 对 v8.1 的全量形式化审计（`formal/Mo2d/WhitepaperAudit.lean` 共机证 9 个结构性反例），**mo2d v9.0** 从第一性原理出发，以极简且严格解耦的 **五条正交公理（Five Orthogonal Axioms）** 重新奠基：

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

其中 $\mathcal{W}_t$ 是唯一规范真值，$\Delta t$ 是时间步长，$\mathcal{I}_t$ 是**三类平权公民**注入的统一操作流：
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
- **`HalfEdge` 与 `Face`**：每个闭合区域（`Face`）由非空循环定向半边链（`edgeId`, `forward`）围成。相邻色块（如面部肤色与腮红阴影、层叠发丝、赛璐璐衣褶）通过相反方向的 `he` 与 `he.flip` 共享同一条 `EdgeId`。拖拽任意共享顶点或边时，两侧区域必然完全同步变形，从拓扑层彻底杜绝缝隙与抗锯齿漏底（机证定理 `shared_edge_deform_zero_gap`）。

#### 2.2 静态正有理权 `PosWeight > 0` 与无界对数半径 `rho`
- **对数半径参数化**：物理线宽半半径解码为 $r = r_{\text{unit}} e^{\rho} > 0$。由于 $\rho$ 在无界加法空间中演进，任意韦尔莱冲量或手势拖拽永远不会产生负半径或零半径奇点。
- **静态正有理权**：`PosWeight.always_pos` 保证 $w > 0$ 恒成立，既可精确表达圆弧与二次曲线，又在 3D 相机透视单应投影（`Stage3DMatter`）下保持严格闭合，同时彻底剔除在 $w$ 上施加无意义二阶韦尔莱动力学的冗余自由度。

#### 2.3 统一渐变笔触与双边扩散曲线
每条 `CurveEdge` 端点携带双边光学纤维 `BilateralColor = (left, right, softness)`：
- 当 `left = right` 时，退化为标准**单遍（Single-Pass）平滑渐变笔触**，支持沿线长度 $u$ 与法向剖面 $v$ 的连续色彩/不透明度调制，彻底告别传统印章叠画造成的半透明交叠黑斑；
- 当 `left ≠ right` 时，自动充当**扩散曲线（Diffusion Curve）**边界，左右两侧色彩在相邻 `Face` 内部按调和方程平滑过渡（`FillStyle.diffusionHarmonic`），以单一几何原语同时覆盖平涂赛璐璐、厚涂柔和光影与复杂渐变水墨笔触。

#### 2.4 快照标架阿贝尔 `Deform` 群
顶点形变 `Vertex.deform` 严格基于显式快照标架执行，区分协变编辑（`prevOnly = false`，同步平移现帧与前帧，零多余动量反弹）与逆变冲量（`prevOnly = true`）。`CurveComplex.lean` 机证了单位元（`deform_zero`）、精确可逆（`deform_inv`）、交换律（`deform_comm`）与无损加法折叠（`deform_coalesce`）。

---

### 3. 公理 2 — 内禀无环场景树（`SceneTree`）、正交 `Clip` 与四态 `BlendMode`

`formal/Mo2dV9/SceneTree.lean` 将遮挡顺序、显隐切换、区域裁剪与混合合成从曲线几何中正交剥离。

#### 3.1 构造期绝对无环
`SceneNode` 采用归纳代数树定义（`children : List SceneNode`）。相比扁平 `parentId` 指针表，父子环在 Lean 类型论层面**根本无法构造**，所有树遍历与修改函数（`size`、`contains`、`setVisible`、`setBlend`、`setClip`、`collectSceneVisuals`）均为结构递归，天然停机，无需任何运行时环检测或递归燃料兜底。

#### 3.2 正交 `Clip(FaceId)` 与极简四态 `BlendMode`
每个 `SceneNode` 持有正交的合成属性：
- `visible : Bool` 与 `opacity : Nat`（定点 $0\text{..}1000$）；
- `blend : BlendMode` 严格收敛为四态最小正交基：**`Normal | Multiply | Screen | Add`**，完整覆盖常规叠画、赛璐璐/Live2D 阴影正片叠底、空气滤色与高光发光叠加；
- `clipFace : Option FaceId`，仅允许引用 `CurveComplex` 中的闭合 `Face`（永不引用开放边，永不与物理碰撞墙混为一谈）；
- `payload : DrawPayload`（`empty | edges | faces | matterVisual`）。

定理 `setVisible_preserves_clip_blend`、`setBlend_preserves_clip` 与 `invisible_node_emits_empty` 机证了显隐切换、混合模式切换与裁剪遮罩之间 100% 互不干扰。

---

### 4. 公理 3 — 无形载体 `Matter`、`LawfulLens`、统一 `BlendSpace` 与 `WarpDAG`

`formal/Mo2dV9/MatterLens.lean` 从数学根源解决了高维驱动系统（3D 球头、多段骨骼、3D 相机、时间轴、位图贴图）与 2D 画布直接拽线之间的双向映射难题。

#### 4.1 可复合合法双向透镜 `LawfulLens M V`（取代不存在的 $\Pi^\dagger$）
当无形高维载体 $M$（如含 `yaw / pitch / roll / 关键帧集` 的 3D 球头，或含关节角、骨长与弯折符号的骨骼）向低维 2D 控制线 $V$ 投影时，因 $\dim(M) > \dim(V)$，数学逆映射 $\Pi^\dagger : V \to M$ 根本不存在。

mo2d v9.0 以**合法双向透镜 `LawfulLens M V`**（`get : M → V` 与 `put : M → V → M`）取而代之，并强制满足三条透镜律：
1. **`GetPut`**：$\mathsf{put}(m, \mathsf{get}(m)) = m$（只观察不修改，状态零漂移）；
2. **`PutGet`**：$\mathsf{get}(\mathsf{put}(m, v)) = v$（拖拽控制柄后，投影立即精确落到目标值）；
3. **`PutPut`**：$\mathsf{put}(\mathsf{put}(m, v_1), v_2) = \mathsf{put}(m, v_2)$（连续拖拽无历史污染，且所有未投影的正交自由度如 `roll` 或骨骼长度原封不动保留）。

定理 **`LawfulLens.compose`** 进一步证明：任意层级嵌套的合法透镜（如 `Stage3D → 角色总控 → 头部球体`）复合后依然严格合法。

#### 4.2 统一 `BlendSpace`：连续单纯形与离散独热权重的大一统
2D 动画中诸多看似割裂的高级能力——**3D 参考球任意转头、翻面自叠、互斥多骨架热切换、Live2D 离散表情/手势切换**——在 v9.0 中完全统一为同一数学对象：**单纯形权重 `SimplexWeights k`**（$\mathbf{w} \in \Delta^{k-1}$，$\sum_{i=0}^{k-1} w_i = 1000$，$w_i \ge 0$），并由类型安全的 **`BlendDomain k`** 守卫拓扑合法性：
- **`.isomorphic (weights : SimplexWeights k)`**：同构拓扑之间的连续凸组合权重混合（3D 球头转向、表情融合、姿态渐变）；
- **`.heteromorphic (active : Fin k)`**：异构拓扑（正反面翻折、互斥前/侧身骨架、离散手型口型）静态锁定为 **`oneHotSimplex active`** 单纯形顶点，彻底禁止跨异构拓扑非法插值导致几何撕裂。

`MatterLens.lean` 机证了 **`oneHotSimplex`** 恒为合法单纯形权重，并机证 **`anchor_reproduction_exact`**：在每一个手绘锚点姿态处，权重求值结果与画师原始手绘 **100% 比特精确一致**，零混合模糊。

#### 4.3 无环 `WarpDAG` 上的单一连续形变算子
一切连续空间形变（无论来自骨骼、参考球还是形变笼）在底层统一收敛为单一算子：**无分支跳变展开角的 16 步 RK4 $SE(2)$ 定常速度场（SVF）ODE 流**，保证大弯折下全域 $\det(J) > 0$ 且永不出现“糖果纸坍缩”。`Matter` 之间的驱动依赖构成严格无环的 **`WarpDAG`**（`WarpDagAcyclic`、`warpDag_no_2cycle`），保证每帧单遍确定性求值、永不震荡死循环。

#### 4.4 标准 `Matter` 载体库
所有复杂动画与游戏能力均以正交 `Matter` 模块插拔组合，零污染公理 1 与公理 2：
- **`SphereRigMatter`**：3D 参考球头部/躯干绑骨（`sphereLens` 双向绑定 `(yaw, pitch)` 并守恒 `roll`，结合 `BlendDomain` 实现任意方向 2.5D 丝滑转头与正反翻面）。
- **`SkeletonMatter`**：FK/IK 参考骨骼载体（`skeletonAnglesLens`、`skeletonVariantLens`），原生支持 `activeVariant : Fin n` 互斥多骨架热切换与胶囊半径自动影响域。
- **`Stage3DMatter`**：3D 相机、多层视差景深与焦点距离（`focusDist`）参考载体，以 3D 参考指导纯 2D 图层，并可与 `SphereRigMatter` 组合联动（相机绕拍自动驱动角色球头相对视角）。`projectPositiveWeight_exact` 机证：只要 2D 图层位于相机近平面之前（`zNear < layerZ`），透视投影后的有理权重恒为严格正值 `PosWeight > 0`，二次有理贝塞尔曲线闭合性永不破坏。
- **`TimelineMatter`**：参数化关键帧与缓动曲线求值载体（`timelineScrubLens`）——动画制作模式下支持 **$O(1)$ 任意帧随机拖拽（Scrubbing）**，游戏/交互模式下作为确定性动作片段（Action Clip）播放器运行。
- **`ParticleMatter`**：固定容量的确定性粒子池，运行于 `Op` 事务日志之外（零 Undo 与历史记录膨胀）。
- **`BitmapMatter`**：只读外部图像/PSD 纹理，通过 `FillStyle.matterTexture` 绑定至 `Face` 并共享同一套 `WarpDAG` SVF 丝滑形变。
- **可选有状态 `PhysicsStep`**：发丝/布料次级惯性与碰撞作为显式有状态模拟步独立运行；v9.0 诚实解耦有状态物理与 $O(1)$ 时间轴拖拽（拖拽回放依赖关键帧快照检查点或烘焙缓存，不伪称耗散物理严格可逆）。

---

### 5. 公理 4 — 三元平权 `Op`、人机往复共创与造车/开车权限封装

`formal/Mo2dV9/CoCreateAndCaps.lean` 为“人机反复协作”与“专业分工生态”提供强形式化护栏。

#### 5.1 三类正交 `Op` 算子
1. **`Deform`**：作用于顶点或合法透镜端口的连续阿贝尔群微扰（`Vertex.deform`、`LawfulLens.put`）。
2. **`Edit`**：由逐实体 **`topoEpoch`** 守卫的离散拓扑编辑（切分/合并边、绑定面、树节点调整），并发多点切分采用**降序归约**（`descending_multi_split_exact` 机证任意并发切点按降序切分后列表拼接与原表 100% 恒等，彻底消除索引漂移）。
3. **`Branch`**：MVCC 多版本隔离叠层（`Committed` + `Overlay_k`），候选试错对主世界零污染，合入时执行显式三路冲突检查。

#### 5.2 人机往复共创闭环（AI 先改 → 人直接手改 → AI 理解并继续共创）
要让人与 AI 像两位坐在同一张画桌前的创作者一样反复拉锯精修，内核机证了三大支柱：
1. **无损拖拽折叠（`coalesce_deform_exact`）**：人类在画布上连续拖拽 240 帧的细碎 `VertexDelta` 流，可无损折叠为单条精确净增量，生成高语义、极低 Token 消耗的 **`SemanticDiff`** 喂给 AI 精准理解，且结果与逐帧执行比特一致。
2. **不相交改动的无损自动 Rebase（`disjoint_human_ai_commute`）**：当人类精修区域 $A$ 而 AI 并发润色不相交区域 $B$ 时，两人操作严格满足交换律，自动 Rebase 零冲突、零丢改。
3. **人类保护锁与拓扑过期拦截（`human_protected_safety`、`versioned_merge_catches_split`）**：凡人类亲手修改或钉住的实体（`isHumanProtected = true`），AI 分支合入绝不可能将其静默覆盖；凡底层拓扑已因切分或删除而推进 `topoEpoch` 的陈旧叠层，合并器确定性拦截并返回 `.rejectedStaleTopology`。

#### 5.3 “一波人造车，另一波人只开车”的权限与封装机制
在动画制作、Live2D 虚拟主播与游戏团队中，模型/绑定师（**Builder 造车人**）与动画师/中之人/游戏玩法/导演 AI（**Driver 开车人**）必须职责隔离、互不误伤。

v9.0 引入 **`EncapsulatedAsset`** 与 **`Capability`（`builder | driver`）**：
- **造车人（`builder`）** 将私有 `CurveComplex` 拓扑与内部 `Matter` 绑定图封装在资产内部，仅向外暴露一组命名稳定、带范围约束的 **`PublicInterface`（`List PortSpec`）** 透镜端口（如 `head.yaw`、`head.pitch`、`mouth.open`、`arm.ik_target`、`expression.variant`）。
- **开车人绝不破坏车体（`driver_preserves_private_rig`）**：对任意长度的合法 `driver` 脚本归纳证明，开车人无论如何操控端口，都不可能篡改造车人私有 `CurveComplex` 中的哪怕一个顶点、一条边或一个面。
- **造车人升级发动机，开车人脚本零失效（`upgrade_preserves_driver_script`）**：只要造车人在将资产从 v1 彻底重绘/升级到 v2 时保持 `publicPorts` 接口签名不变，所有既有的动画时间轴、直播驱动与游戏脚本在 v2 资产上 **100% 保证合法运行、零报错**。

---

### 6. 公理 5 — 两层机证完备性

mo2d v9.0 严守数学诚实性，清晰划分**构造性代数证明**与**连续数值界定**两层边界。

#### 6.1 A 层：Lean 4.14.0 构造性内核（`formal/Mo2dV9/`）
下表全部定理均通过 `lake -d formal build` 零错误零警告编译，并经 `#print axioms` 实证 **0 `sorryAx`、0 `Classical.choice`、0 自定义 `axiom`**：

| 模块 | 机证定理列表 | 守护的不变量 |
|---|---|---|
| `CurveComplex.lean` | `PosWeight.always_pos`, `HalfEdge.flip_inv`, `Vertex.deform_zero`, `Vertex.deform_inv`, `Vertex.deform_comm`, `Vertex.deform_coalesce`, `shared_edge_deform_zero_gap` | 共边填色零缝隙、正有理权恒正、快照标架阿贝尔无损形变群 |
| `SceneTree.lean` | `SceneNode.setVisible_preserves_clip_blend`, `SceneNode.setBlend_preserves_clip`, `invisible_node_emits_empty` | 构造期无环场景树、显隐/裁剪/混合模式正交隔离、干净视觉投影 |
| `MatterLens.lean` | `LawfulLens.compose`, `oneHotSimplex`, `anchor_reproduction_exact`, `sphereLens`, `skeletonAnglesLens`, `skeletonVariantLens`, `stage3DCamPosLens`, `projectPositiveWeight_exact`, `timelineScrubLens`, `warpDag_no_2cycle` | 可复合合法透镜、连续/离散大一统单纯形与 100% 锚点复现、3D 相机近平面正权闭合、无环 `WarpDAG` |
| `CoCreateAndCaps.lean` | `coalesce_deform_exact`, `disjoint_human_ai_commute`, `human_protected_safety`, `versioned_merge_catches_split`, `descending_multi_split_exact`, `driver_preserves_private_rig_step`, `driver_preserves_private_rig`, `upgrade_preserves_driver_script` | 无损人机 `SemanticDiff` 折叠、不相交自动 Rebase、严防 AI 覆盖人改、降序多切合流、造车/开车严格隔离与跨版本升级兼容 |
| `WorldMachine.lean` | `warpDag_no_cycle`, `splitEdge_preserves_shared_seam`, `splitEdge_preserves_walk`, `worldStep_preserves_wf`, `worldRun_preserves_wf`, `worldStep_human_protected_safety`, `worldBranch_zero_pollution`, `worldBranch_merge_preserves_wf`, `worldDriver_preserves_rig`, `worldUpgrade_preserves_driver_script` | 端到端统一 `World` 状态机：任意长度 $k \ge 1$ `WarpDAG` 无环、共享边切分保持全图面严格闭合（`StrictFaceClosed`）与零缝隙、任意步操作保持 `WorldWellFormed`、全局 MVCC 分支隔离与受检合并、全状态机造车/开车隔离与升级兼容 |

#### 6.2 B 层：连续数值反例门禁（`verify/falsify_continuous.ts`）
对连续微分几何与 GPU 运行时近似执行自动化数值证伪检验：
- **SVF RK4 ODE 流**：覆盖 $[-210^\circ, +210^\circ]$ 区间 10,000 组弯折姿态，验证全局 $\min \det(J) > 0$（同时复现朴素逐点 $SE(2)$ 混合在 $160^\circ$ 处的负雅可比折叠反例）；
- **管状包络有效域**：守卫 $|dr/ds| < 1$ 胶囊笔画非退化条件；
- **闭合面 MVC 调和连续性**：验证面内插值的 $C^\infty$ 光滑性；
- **有界近似显式披露**：GPU $32\times 32$ 双三次位移网格折叠与迭代式 XPBD 碰撞归类为有界误差/耗散运行时阶段，与 A 层精确可逆原语严格区分。

#### 6.3 明确的架构非目标
为保证五公理底座长期精简与可验证：
- **拒绝任意隐式副作用宿主脚本**：不引入可任意篡改全局状态的黑盒脚本引擎，一切自动化均通过纯函数 `Matter` 求值器或标准 `AssetOp` 端口驱动；
- **重型后处理滤镜归为可选渲染扩展**：辉光（Bloom）、高斯模糊与色差等像素后处理作为下游可选渲染通道扩展存在，不侵入核心几何真值层。
