---
type: Design Document
title: "RFC-004 (v9.0)：人机往复共创、舞台交互、SemanticDiff、MVCC 分支与造车/开车端口协议"
description: mo2d v9.1 公理四的人机协同、舞台交互、语义缩放展开与 AI 协议规范——紧凑拓扑摘要、Visualizable 直接画布操控、三域分形语义缩放（SceneTree〔含原生 EncapsulatedAsset 节点〕/CurveComplex/ActionTimeline+WarpDAG）、无损拖拽折叠 SemanticDiff、不相交自动 Rebase、human_protected_safety、topoEpoch 过期拦截、MVCC Branch 叠层及造车/开车 PublicInterface 能力隔离。
tags: [rfc-004, v9.1, v9.0, ai-protocol, ai-interaction, cocreation, semantic-diff, semantic-zoom, mvcc, capabilities, builder-driver, encapsulated-asset, ux, zh-CN]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-25T15:45:40Z" }
sources:
  - id: whitepaper-v9
    resource: /whitepaper-v9.zh-CN.md
    title: "本 bundle:技术白皮书 v9.1"
  - id: rfc-001
    resource: /specs/01-curve-complex-and-scene-layout.zh-CN.md
    title: "本 bundle:RFC-001 (v9.0)"
  - id: rfc-003
    resource: /specs/03-matter-library-and-blendspace.zh-CN.md
    title: "本 bundle:RFC-003 (v9.1)"
---

[English](04-cocreate-diff-and-asset-protocol.md) | **简体中文**

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# RFC-004 (v9.0)：人机往复共创、`SemanticDiff`、MVCC `Branch` 与造车/开车 `EncapsulatedAsset` 端口协议

**状态：** 生效规范（`v9.0`） | **形式化镜像：** `formal/Mo2dV9/{CoCreateAndCaps,WorldMachine}.lean`[^whitepaper-v9][^rfc-001]

---

## 1. AI 零心算卸载与紧凑拓扑摘要

AI 代理无需心算密集贝塞尔细分、屏幕像素或矩阵求逆；运行时直接围绕五条公理输出极简 **v9.0 场景摘要**：
- `SceneTree` 摘要（`nodeId`、`blend`、`clipFace`、`visible`、`payload` 引用）。
- `CurveComplex` 拓扑摘要（`Face` 语义标签、共享 `EdgeId`、`topoEpoch`、`humanProtected` 标记及相对包围度量）。
- `Matter` 与 `EncapsulatedAsset` 的 **`PublicInterface`**（`PortSpec` 名称、值域与 `BlendDomain` 当前激活变体）。

---

## 2. 无损人机往复共创（Human↔AI Round-Trip Co-Creation）

面向“AI 起草 → 人类直接在画布上推拉精修 → AI 精确理解人类修改并继续协同”的闭环，mo2d 提供四条机证守护：

1. **无损拖拽折叠（`coalesce_deform_exact`）**：
   - 人类连续数百帧的笔触拖拽（`Op::Deform` 序列）在代数上无损折叠为一条紧凑净增量 **`SemanticDiff`**（`VertexDelta` / `PortDelta` + 受影响 `Face`/`Node` 语义标签），既保持终态比特级一致，又将 AI 上下文消耗压缩数个量级。
2. **不相交自动 Rebase（`disjoint_human_ai_commute`）**：
   - 当人类精修实体集 $A$、同时 AI 分支修改不相交实体集 $B$（$A \cap B = \emptyset$）时，二者严格可交换，自动无冲突 Rebase。
3. **防 AI 静默覆盖人类修改（`human_protected_safety`、`worldStep_human_protected_safety`）**：
   - 任何经人类编辑或钉选的顶点、边、面或端口自动置位 `isHumanProtected = true`。任何 AI 操作或分支合并均**绝不可静默覆盖**人类保护实体，违规写入确定性返回 `.rejectedHumanProtected`，仅保留在隔离 `Branch` 叠层中供人类显式审阅。
4. **逐实体 `topoEpoch` 与降序多切校验（`versioned_merge_catches_split`）**：
   - AI 发出的每条操作均携带 `expectedTopoEpoch`。若 AI 推理期间人类切分或重连了该边，过期操作会被确定性拦截并返回 `.rejectedStaleTopology`，杜绝破坏共边半边环。

---

## 3. MVCC `Branch` 协议

探索性 AI 提案全部在隔离 MVCC 分支中执行（`Op::Branch`）：
- `ForkBranch(branch_id)` 在主 `WorldState` 上创建零拷贝叠层。
- `StepBranch(branch_id, op)` 在叠层内执行 `Deform`/`Edit`，对主世界**绝对零污染**（`worldBranch_zero_pollution`）。
- `CheckMergeBranch(branch_id)` 联合检验 `topoEpoch`、`human_protected_safety`、`StrictFaceClosed` 与 `WarpDagAcyclic`，通过则原子合入（`worldBranch_merge_preserves_wf`），否则返回结构化冲突诊断以供 Rebase 或人工裁决。

---

## 4. `EncapsulatedAsset` 即 `SceneNode` 与结构作用域（`Capability`）协议

mo2d 既不在交互层割裂出两套“造车模式 / 开车模式”，也不在 `SceneTree` 之外另造过渡外壳或手动“封口 / 解封”开关——权限边界直接由 **`SceneTree` 的树形拓扑结构**唯一决定：

- **外部引用组件 = 带端口控制线的叶子 `SceneNode`**（携带 `assetRef` 且 `children: []`）：外部引用组件在父级 `SceneTree` 中结构上就是**叶子节点**，仅暴露强类型的 `PublicInterface` 端口控制线。由于不存在可展开的内联子树，它天然无法下钻，父层只能驱动其端口控制线（`Capability::Driver`）。若需修改其内部，只能回到源资产编辑，或显式解包/内联为当前场景的自有分支子树。
- **自有资产 / 容器 = 可下钻的分支 `SceneNode`**：站在父节点（`World` 或祖先 `SceneNode`）看，所有子节点均为只读驱动态（`Capability::Driver`）。编辑作用域**严格限定于当前所在节点**；要编辑子节点，必须双击**下钻**进入该子节点（`Capability::Builder`），按 `Esc` 逐层退回外部。内核层面通过 `Capability::Driver` 为外部父层、脚本、运行时与受限导演 AI 提供数学隔离：

```rust
pub enum Capability { Builder, Driver }

pub struct PortSpec {
    pub name: String,               // 如 "head.yaw"、"mouth.open"、"expression.variant"
    pub min_val: i32,
    pub max_val: i32,
    pub domain: PortDomain,         // Continuous | DiscreteFin(k)
}

pub struct EncapsulatedAsset {
    pub asset_id: u32,
    pub private_complex: CurveComplexArena,   // 对 Driver 严格封存
    pub private_matters: MatterStore,         // 私有骨架、参考球与 WarpDAG
    pub public_ports: Vec<PortSpec>,          // 稳定的 LawfulLens / BlendDomain 公开端口
}
```

### 形式化机证的能力保障
- **`driver_preserves_private_rig` / `worldDriver_preserves_rig`**：任何持有 `Capability::Driver` 权限的有限脚本仅允许通过 `public_ports` 发送强类型 `AssetOp::SetPort(port_name, value)`。从数学上杜绝 Driver（动画师、游戏逻辑或导演 AI）篡改私有顶点、撕裂共边面或破坏 `public_ports`。
- **`upgrade_preserves_driver_script` / `worldUpgrade_preserves_driver_script`**：Builder（`Capability::Builder`）可彻底重绘或升级 `private_complex` 与 `private_matters`（例如美术 v1 → v2 大改版）。只要 `public_ports` 保持向后兼容，所有既有 Driver 动画片段、游戏脚本与 AI 演出指令均保证零报错无缝运行。

---

## 5. 舞台交互模型与结构化语义缩放

mo2d 以二维画布本身作为人与 AI 共享的主界面。系统中的“展开 / 收起”既不是四面常驻的面板堆砌，也不需要独立的全局“造车 / 开车”模式切换或手动封口锁，而是覆盖三个正交域（`SceneTree`〔含自有分支节点与外部引用叶子节点〕、`CurveComplex`、`ActionTimeline`/`WarpDAG`，并辅以 MVCC `Branch` 差分审阅）的统一**三域分形语义缩放（Semantic Zoom）**[^rfc-003]：

### 5.1 分形场景树展开与正交细节域（零场景树外过渡壳）
舞台中每一类可展开结构均直接落于归纳 `SceneTree`（原生承载 `EncapsulatedAsset` 节点）及其正交叶子细节域：

1. **原生承载 `EncapsulatedAsset` 的 `SceneTree`（叶子 vs 分支结构化展开）**：
   - **站在节点外部（父节点作用域）**：无论从 `World` 看顶层自有资产，还是在父节点内部看子节点，站在节点 `N` 外部时均仅呈现干净轮廓与 `PublicInterface` 端口控制线，天然处于只读驱动态（`Capability::Driver`），零顶点噪音。
   - **外部引用组件（带端口控制线的叶子 `SceneNode`）**：引用自外部库的资产（`assetRef` + `children: []`）在当前 `SceneTree` 中结构上就是叶子节点。因无内联子树可下钻，父层只能编辑/驱动其端口控制线（`driver_preserves_private_rig`），天然保障上游资产独立 v1 → v2 升级零报错（`upgrade_preserves_driver_script`）。
   - **自有资产 / 分支节点（当前节点下钻编辑）**：双击自有节点 `N` 将焦点沿分形树推入 `N`（如 `World > 角色资产 > 头部`），获得严格限定于**当前节点 `N`** 的 `Capability::Builder` 编辑权限；其子节点仍为外部只读驱动态，需继续下钻才能编辑；按 `Esc` 逐层退回父节点直至 `World`。
   - **职责红线**：`SceneTree` 只管层次、遮挡顺序、裁剪、混合、显隐与叶子/分支资产结构，绝不混入骨骼驱动关系、时间线轨道或父子空间变换（跨独立资产的相对摆放标架归口于 `WarpDAG` 空间挂载锚点 / Socket）。
2. **`CurveComplex`（曲线复形 —— 几何精度展开）**：
   - **收起**：干净的画面轮廓与着色面，零锚点手柄噪音。
   - **展开**：在当前自有节点作用域内显露共享半边 `HalfEdge`、顶点、二次有理贝塞尔手柄、对数线宽包络 `rho` 与 `BilateralColor` 双边扩散边界。
3. **`ActionTimeline` 与 `WarpDAG`（时间与因果展开）** *（辅以公理 4 的 `Branch` 叠层审阅）*：
   - **`ActionTimeline`**：按三级渐进展开（RFC-003 §2.5）——**第 0 层**折叠 1D 时间线 + `FrameSelector` → **第 1 层**稀疏已 K 帧轨道列表（按 `Matter`/端口、`SceneTree`、`CurveComplex` 分组）→ **第 2 层**可直拽的 2D 贝塞尔缓动曲线（`.isomorphic`）或离散阶跃色条（`.heteromorphic`，如 `visible`）。
   - **`WarpDAG`**：默认折叠为顶层操控柄；展开时直接在画布叠加轻量有向驱动连线（`Main → SphereRig → Selectors → Timelines → Stage3D/Physics`），点中任意中游节点再显露对应 `Matter` 参考线。
   - **MVCC `Branch`**：默认收起为主干真值；展开时在画布并排或半透明叠影对比 AI/实验分支 Diff，确认后原子合入或丢弃。

### 5.2 第一性交互准则
1. **画布优先，按需渐进揭露（Canvas-First）**：二维画布占据绝对主视口，90% 的创作与表演通过直接拖拽画布上的 `Visualizable` `LawfulLens` 二维线完成；场景树与稀疏轨道区默认收起，仅在需要调遮挡、切显隐或拉时间错峰时按需唤出，摒弃四面常驻的臃肿停靠面板。
2. **全系统统一分形「双击下钻 / `Esc` 退层」+ 顶层面包屑**：自有节点与叶子细节域共享同一套肌肉记忆——单击选中当前层并浮现直控 `LawfulLens` 线；双击沿 `SceneTree` 递归深入下一层（如 `World > 穹顶人偶 > 头部 > HeadTurn_360`）；按 `Esc` 或点击面包屑任意祖先节点（含 `World`）一键逐层退回。无论嵌套多深，画师当下直面的认知复杂度恒为 $O(1)$。
3. **「所选即所展」的稀疏双向联动（画布 ↔ `SceneTree` ↔ `Track<τ>`）**：场景树默认仅展开通往当前选中对象的路径，`ActionTimeline` 仅展开实际 K 过帧的稀疏轨道。在画布点中左眼，场景树自动定位并高亮左眼节点、底部轨道自动过滤出左眼的稀疏轨（如 `Blink`、`visible`）；反之在轨道点中某个关键帧，画布自动跳帧并高亮对应元素。
4. **无全局双模式、无手动封口开关、无全局控制线开关 —— 结构作用域即能力与预览**：
   - **仅编辑当前节点**：站在节点 `A` 内部时仅可编辑 `A` 本身（`Builder`），`A` 下的所有子节点 `B` 均处于外部只读端口驱动态（`Driver`），需下钻进入 `B` 后方可编辑 `B`；按 `Esc` 逐层退回。
   - **外部引用即端口叶子节点**：外部资产库引用在树中天然是叶子（`assetRef`、`children: []`），由拓扑结构决定不可下钻而非依赖手动锁开关，天然保障 `driver_preserves_private_rig` 与上游 v1 → v2 升级零报废（`upgrade_preserves_driver_script`）。
   - **退至 `World` 即纯净预览 & 原生 `SceneNode.visible`**：不需要顶栏全局“控制线”开关。在 `World` 取消选中（点击空白处或按 `Esc`）即呈现零辅助线的纯净成片预览；选中某个资产时再亮出其公开端口控制线；若不想展示某条具体 `MatterVisual` 控制线，直接在 `SceneTree` 隐藏对应节点的 `visible` 即可。
   - 无论画师在画布直接拽线还是在展开的稀疏轨道里修改关键帧，底层均发射同一套强类型 `Op`（`Deform`/`Edit`/`Branch`）与 `AssetOp` 端口流——彻底排除宿主脚本注入风险，确保 100% 可撤销、无损 `Coalesce → SemanticDiff` 回传 AI 与确定性重放。
5. **唯一世界坐标系（严禁新造第二套 UI 坐标系）**：绝不为缩放时间线或 `FrameSelector` 底片条而新造第二套视口/UI 坐标系。所有轨道、底片格、游标、分叉线与 `WarpDAG` 连线均严格处于世界坐标平面（`Scalar × Scalar`）并随相机等比例刚性投影，严禁“X 走世界坐标、Y 走屏幕像素”的混合重排。排布位置应相对当前聚焦节点的世界包围盒（`bbox.maxY + gap`）派生，而非硬编码魔法常量（如 `±840, y = 800`）；相机缩放仅在原地驱动**语义细节密度（LOD）**（拉远退化为干净一维细线，拉近原地显露底片缩略图与刻度）。

### 5.3 端到端舞台共创闭环
1. **AI 在隔离 `Branch` 起草提案**：AI 读取紧凑的场景摘要，在 MVCC 隔离分支中生成草图或局部精修（`worldBranch_zero_pollution`），人类直接在舞台预览而绝不污染已提交画稿。
2. **人类在画布或展开的稀疏轨道中精修**：合入所需部分后，人类直接推拉曲线、调节 `BilateralColor` 扩散色、拖拽 `Visualizable` `LawfulLens` 控制线，或展开某条 `ActionTimeline` 的稀疏轨道微调时间错峰与 `visible` 显隐切点。
3. **无损回传与安全续写**：连续拖拽帧经 `Coalesce → SemanticDiff` 折叠回传 AI；不相交编辑自动 Rebase，人类精修实体与钉选关键帧受 `human_protected_safety` 保护，拓扑切分递增 `topoEpoch` 拦截过期提案并引导重锚。
