---
type: Reference
title: "mo2d v9.1 产品全景、愿景与核心亮点"
description: mo2d v9.1 统一产品愿景、定位与场景矩阵——涵盖视觉一元论/本体正交论原则、v9.1 多元宇宙动作时间线与双帧选择器 180° 球面转头、14 项核心宣传卖点、formal/Mo2dV9/ Lean 4 定理溯源与诚实技术边界。
tags: [overview, vision, highlights, scenarios, positioning, v9.1, visual-monism, ontological-orthogonality, live2d, cocreation, video-retargeting, builder-driver, gpu-isomorphism, 2d-raytracing, action-timeline, frame-selector, sparse-track, semantic-zoom, zh-CN]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-26T08:27:31Z" }
sources:
  - id: whitepaper-v9
    resource: /whitepaper-v9.zh-CN.md
    title: "本 bundle:技术白皮书 v9.1"
  - id: architecture-doc
    resource: /architecture.zh-CN.md
    title: "本 bundle:系统架构与数据流"
  - id: legal-risks-doc
    resource: /legal-risks.zh-CN.md
    title: "本 bundle:法律风险登记表"
---

[English](overview.md) | **简体中文**

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# mo2d v9.1 产品全景、愿景与核心亮点

> **一句话定位**：mo2d 不和 3D 引擎拼写实三维建模/路径追踪，也不和像素视频大模型拼写实摄影；它专攻**“可控、可直接精修、零闪烁、高帧率、人/码/AI 真正同台共创的 2D/2.5D 活矢量世界”**。

---

## 一、愿景：视觉一元论，本体正交论

### 1. 我们要终结的割裂

当代二维创作——复杂矢量插画、Live2D 级实时数字人、二维动画工业管线与 AI 原生游戏——长期困在两个失败极端之间：
1. **传统工具的孤岛割裂**：图层面板、三角网格蒙皮笼、时间轴、权重刷与黑盒脚本彼此割裂，人类淹没在繁杂控件中，AI 也无法结构化理解或安全协同。
2. **过度坍缩的过载单结构体**：把几何、图层树、裁剪、物理碰撞墙与 3D 控制器硬塞进同一个结构体，纸面上看似极简，一经形式化审视就会在成环、共边裂缝、逆映射不存在与破坏绑定等问题上全面崩塌。

### 2. v9.1 第一性原理与三元平权公民

mo2d v9.1 用一条核心法则破局[^whitepaper-v9]：
- **视觉一元论（`Visualizable`）与三域分形语义缩放**：画布上的一切——描边、共边填色、扩散曲线、3D 转头参考球、骨骼、3D 相机视锥、多元宇宙 `ActionTimeline` 线轨与一级 `FrameSelector` 帧选择器线——都干净地投射为**二维线条**。创作者仅凭统一的**双击下钻 / `Esc` 退层 + 顶层面包屑**，按需展开 `SceneTree`（`assetKind: external` 外部引用为不可下钻端口节点，`assetKind: owned` 自有资产仅编辑当前所在节点）、`CurveComplex` 与 `ActionTimeline` / `WarpDAG`。
- **本体正交论（五条公理）**：在统一的视觉投影之下，几何真值（`CurveComplex`）、合成层级（`SceneTree`）、无形高维驱动体（`Matter` / `LawfulLens` / `BlendSpace` / `WarpDAG`）与协同事务（`Op` / `Capability`）严格解耦，每一条离散不变量均在 Lean 4.14.0（`formal/Mo2dV9/`）中完成构造性机证。

在这套统一真值层上，**三元平权公民**各司其职：
- **人类**贡献审美判断、直接落笔精修与导演意图——由 `human_protected_safety` 守护，AI 永不静默覆盖手绘精修。
- **代码**提供 120Hz 确定性求值、RK4 $SE(2)$ SVF 连续变形、多元宇宙 `ActionTimeline` / `FrameSelector` 求值与 `Capability::Driver` 边界隔离。
- **AI**通过无损 `Coalesce → SemanticDiff`、不相交自动 Rebase、MVCC 隔离 `Branch` 预览与强类型 `EncapsulatedAsset` 端口，与人类往复共创。

通过严格分离 **Builder（造车者）**（在稳定 `PublicInterface` 之后构建私有 `CurveComplex` 拓扑与 `Matter` 绑定）与 **Driver（开车者）**（仅通过公开端口做动画、驱动演出或编写游戏逻辑），mo2d 既能让独立创作者与 AI 并肩作画，也能让动画与游戏团队在美术 v1 → v2 彻底改版时，保证所有既有动画片段与演出脚本零报错继续运行。

---

## 二、8 项主推核心宣传点

以下每一项卖点均一一溯源至五条正交公理与 Lean 4 形式化内核（`formal/Mo2dV9/`），确保对外表述有据可查、零夸大[^whitepaper-v9][^architecture-doc]。

### 1. 复杂矢量渐变笔触人物
* **核心能力**：完全用线绘制高完成度赛璐璐、厚涂与水墨人物——统一融合沿线 $(u, v)$ 单遍平滑渐变笔触、零缝隙共边填色，以及双边**扩散曲线（`BilateralColor`）**柔和光影过渡[^whitepaper-v9]。
* **核心价值**：根除传统印章叠画的半透明黑斑，并由拓扑共边从根上杜绝变形后相邻色块裂出白缝（`shared_edge_deform_zero_gap`）。

### 2. Live2D 式实时数字人
* **核心能力**：以无限清晰度矢量曲线（同时兼容外部 PSD 位图 `BitmapMatter`）驱动 120Hz 实时 2.5D 数字人，直接以左↔右与下↔上两条一级 `FrameSelector` 帧选择器线结合 `SphereRigMatter` 3D 参考球（$\cos\phi$ 极点防过冲与相对差值加权求和）融合 180° 自由转头（零 UI 假骨骼），无缝整合四态混合模式光影、离散表情/手势热切换（`oneHotSimplex`）与可选发丝/衣摆次级物理（`PhysicsStep`）。
* **核心价值**：4K/8K 放大永不发糊、大角度转身不露馅且无 UI 假骨骼负担，并向中之人与 AI 大模型同时暴露标准化实时驱动端口。

### 3. 参考跳舞视频 → 2D 矢量人物动画迁移
* **核心能力**：上游视觉/AI 模型从参考跳舞视频提取的姿态、头部朝向、表情与镜头轨迹，直接落入 `TimelineMatter` 并驱动 `EncapsulatedAsset` 公开端口——由 `SkeletonMatter`（16 步 RK4 SVF 流）、`SphereRigMatter`（大转身与翻面）和 `Stage3DMatter`（同步运镜）高保真复现。
* **核心价值**：相比像素视频 AI 常见的融手、糊脸与帧间闪烁，mo2d 产出的是活的、零闪烁的矢量真值，任何一帧卡点剪影不满意，一秒就能直接在画布上拽线精修。
* **诚实边界**：近正面（约 $\pm 35^\circ$）舞蹈可直接由单面绑定矢量图驱动；含 360° 完全转背的大转身舞蹈，需先由画师或 AI 在 `SphereRigMatter` / `SkeletonMatter` 上补齐侧面/背面关键锚点，之后即可一键复用任意跳舞视频。

### 4. 人机往复共创闭环
* **核心能力**：在一张活画布上实现真正的人机反复协作——**AI 先改 → 人直接手改 → AI 通过无损拖拽折叠生成的 `SemanticDiff`（`coalesce_deform_exact`）精准理解人的意图并继续讨论修正**；配合不相交改动自动 Rebase（`disjoint_human_ai_commute`）与人类保护锁（`human_protected_safety`），系统级杜绝 AI 静默覆盖人类亲手改过的线条[^whitepaper-v9]。

### 5. “造车 vs 开车”生产分工
* **核心能力**：通过 `EncapsulatedAsset`、`PublicInterface`（`List PortSpec`）与 `Capability`（`builder | driver`）实现严格角色隔离。专业模型/绑定师（`builder`）将复杂私有拓扑与内部绑定封装为标准资产，仅对外暴露稳定命名端口；动画师、中之人、游戏程序与 AI 导演（`driver`）只管“开车”，且 Lean 4 已机证任意长度的 `driver` 脚本绝不可能破坏私有几何（`worldDriver_preserves_rig`）[^whitepaper-v9]。

### 6. 代码自定义线与线的联动
* **核心能力**：无需危险的黑盒副作用脚本，提供两条正交、安全的代码联动通道：
  1. **120Hz 连续实时联动**：将自定义数学公式写成无副作用纯函数 `Matter` 挂入无环 `WarpDAG`（如线 A 的长度/曲率实时驱动线 B 的粗细、色彩或 `SimplexWeights`），由 `warpDag_no_cycle` 保证任意长度 $k \ge 1$ 的循环依赖永不发生；
  2. **事件与程序化联动**：游戏玩法或程序化生成代码以一等公民（`AgentKind.code`）身份向 `worldStep` / `worldRun` 发射标准 `WorldOp`。

### 7. 高性能与 CPU/GPU 同构加速
* **核心能力**：按公理将低频强逻辑（`Op` 归约、`LawfulLens`、`WarpDAG` 排序、`SceneTree` 前序拍平，CPU `< 0.2ms/帧`）与高频纯并行计算（`SimplexWeights` 混合、16 步 RK4 SVF ODE 流、`Stage3D` 齐次投影、`ParticleMatter` 固定池与曲线光栅化）彻底分离；后者以同一份纯函数算子语义同时编译到 **CPU SIMD 确定性预言机** 与 **GPU WGSL Compute（`wgpu`，120Hz+ 实时渲染）**[^architecture-doc]。
* **内核不强绑通用 ECS 的性能优势**：内核直接采用强类型平坦 SoA Arena、定长池与显式 `WarpDAG`，拿满 CPU 缓存命中率与 GPU `StorageBuffer` 零拷贝亲和性，同时避开通用 ECS 的 Archetype 迁移与环路退化；大型游戏完全可以在外围自由使用 Gameplay ECS，按帧调用 `drivePort`“开车”。

### 8. 2D 实时光追与全局光照（含 2.5D 实时打光）
* **核心能力**：由于 `CurveComplex` 在显存中天然是平坦解析的二次有理贝塞尔边表与闭合面表，下游可选 GPU 渲染扩展可直接执行 **2D Sphere Tracing / Radiance Cascades 全局光照**（1080p 下约 ~1ms 实现零噪点软阴影、发光霓虹线与多次彩色漫反射弹射）以及 **2.5D 角色立体打光**（结合 `Stage3DMatter` 层深与 MVC 调和伪法线穹顶输出赛璐璐明暗交界线、边缘光与层间投射阴影），经公理 2 的 `Multiply` / `Add` / `Screen` 正交合成、零内核污染。
* **对外措辞边界**：对外宣传应精准表述为**“2D 实时光追 / 2D 全局光照与 2.5D 实时打光”**，明确区分于面向三维体积网格的 3D 物理路径追踪。

---

## 三、6 项延伸结构性壁垒卖点

| # | 宣传卖点 | 核心用户价值 | 对应公理与机证支撑 |
|---|---|---|---|
| **9** | **编辑态即运行态、多元宇宙时间线与稀疏轨道** | 主时间线本身即默认全局 `ActionTimeline`，所有动作皆从 0 帧（$\mathcal{W}_0$）分叉构成多元宇宙，内部仅存稀疏 `Track<τ>` 关键帧（连续 `.isomorphic` 贝塞尔缓动 vs 离散 `.heteromorphic` 如 `SceneNode.visible` 阶跃切换）并经 `FrameSelector` 线非破坏性采样叠加，动画制作与 120Hz 互动运行零损耗合一。 | 公理 3（`ActionTimeline`、`Track<τ>`、`FrameSelector`、`WarpDAG`）、公理 4（`WorldOp`） |
| **10** | **用 2D 直觉驾驭 3D 表现（零 3D 建模门槛）** | 不学复杂 3D 建模软件、无需 UI 假骨骼，直接在纯 2D 画布上拽 3D 参考球与双帧选择器线、3D 相机视锥与景深焦面，做出 180°/360° 自由转头与电影景深运镜。 | 公理 2（`Visualizable`）、公理 3（`SphereRigMatter`、`FrameSelector`、`Stage3DMatter`、`projectPositiveWeight_exact`） |
| **11** | **大弯折永不拧断 & 共边零裂口** | 肢体 $\pm 210^\circ$ 剧烈弯折永不出现“糖果纸拧断/自交破面”（$\min \det(J) > 0$），相邻色块无论如何拉扯绝无白缝。 | 公理 1（`shared_edge_deform_zero_gap`）、B 层门禁（`verify/falsify_continuous.ts` SVF RK4 验证） |
| **12** | **美术重绘升级，旧动画与游戏脚本零报废** | 画师把角色从草图/v1 彻底重绘升级到 v2，只要 `publicPorts` 端口不变，既有时间轴动画、舞蹈与游戏逻辑一键继承、零报错。 | 公理 4（`upgrade_preserves_driver_script`）、`WorldMachine.lean`（`worldUpgrade_preserves_driver_script`） |
| **13** | **Git 级多分支零污染试错（MVCC 创作分支）** | 告别线性 Ctrl+Z：可在隔离分支里让 AI 并行试多种画风与动作，对主画布零污染，选中后经三路冲突检查原子合入。 | 公理 4（`worldBranch_zero_pollution`、`worldBranch_merge_preserves_wf`、`versioned_merge_catches_split`） |
| **14** | **极致轻量、无限分辨率 & 数学机证开源内核** | 矢量文件极小、4K/8K 任意放大锐利（并兼容 PSD 位图混排）；底层 5 公理状态机经 **Lean 4.14.0 零 `sorry` / 零 `Classical.choice` 构造性机证**，采用 **MIT OR Apache-2.0** 宽松开源。 | 公理 5（`formal/Mo2dV9/` 6 个证明模块 + `ExportTrace.lean`，50+ 定理）、`legal-risks.zh-CN.md` R8[^legal-risks-doc] |

---

## 四、两条生产级共创工作流（3D 载波 × 2D 艺术）

将公理 3 已机证的「刚体载波 $\oplus$ 协变残差」、公理 2 的「单一风格化渲染出口」与公理 4 的「保护关键帧共创」串联后，自然解锁两条兼顾效率、零变形与画风统一的生产管线[^whitepaper-v9]：

1. **工作流 A — 参考 3D 角色 → 叠加 2D 非精确艺术**：将现成 3D 角色或代理网格仅作为隐形刚体载波 $\Phi_{\text{3D}}$，复用其体积、深度排序、3D 摄像机与法线光影；美术直接在之上绘制二次元修型、夸张发梢与手绘轮廓残差 $\delta_H / \delta_V$，最终与 2D 背景共同经过唯一一套扩散笔触出口出片，彻底消除“3D 硬贴 2D 背景”的割裂感。
2. **工作流 B — 设定图 → 草稿 3D / 精确 H·V 时间线 → 人类保护精修**：单张设定图推演 3D 在背面与自遮挡层存在数学欠定性，因此 AI 图生 3D 产物**严禁直接当作终稿像素**，而是仅作为**草稿载波**导出正交 `OrthoView_H` / `OrthoView_V` 时间线与闭式深度 `ẑ`，再由人经 MVCC `Branch` 审阅、叠加手绘残差 $\delta$ 并用 `HumanProtectionSet` 锁定精修关键帧——以 AI 扛下结构底稿、以人类掌握最终画风与审美拍板。

---

## 五、命名与边界口径备忘

* **`2d`（名实俱为 2D）**：几何本体（`CurveComplex`）与人机交互投影（`Visualizable`）永远是纯 2D；3D 参考球与 3D 相机仅作为驱动纯 2D 内容的无形参考[^whitepaper-v9]。
* **`mo`（工程代号）**：按《法律风险登记表》R2，`mo2d` 定位为引擎工程代号（正式商业品牌后续另定，避开 `mo-` 词根商标风险）；在技术语义上自然呼应 **Motion**（受控动力系统 $\mathcal{W}_{t+1} = \mathsf{Step}(\mathcal{W}_t, \Delta t, \mathcal{I}_t)$）与 **Morph**（连续 `Deform` 与 `BlendSpace`）[^legal-risks-doc]。
