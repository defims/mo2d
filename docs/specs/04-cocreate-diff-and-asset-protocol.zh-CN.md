---
type: Design Document
title: "RFC-004 (v9.0)：人机往复共创、舞台交互、SemanticDiff、MVCC 分支与造车/开车端口协议"
description: mo2d v9.0 公理四的人机协同、舞台交互与 AI 协议规范——紧凑拓扑摘要、Visualizable 直接画布操控、无损拖拽折叠 SemanticDiff、不相交自动 Rebase、human_protected_safety、topoEpoch 过期拦截、MVCC Branch 叠层及造车/开车 PublicInterface 能力隔离。
tags: [rfc-004, v9.0, ai-protocol, ai-interaction, cocreation, semantic-diff, mvcc, capabilities, builder-driver, encapsulated-asset, ux, zh-CN]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-21T06:55:50Z" }
sources:
  - id: whitepaper-v9
    resource: /whitepaper-v9.zh-CN.md
    title: "本 bundle:技术白皮书 v9.0"
  - id: rfc-001
    resource: /specs/01-curve-complex-and-scene-layout.zh-CN.md
    title: "本 bundle:RFC-001 (v9.0)"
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

## 4. 造车 vs 开车（Builder vs. Driver）`EncapsulatedAsset` 封装协议

工业动画团队、数字人绑定师与游戏管线必须清晰隔离资产建造者（**Builder / 造车者**）与动画师/中之人/游戏代码/导演 AI（**Driver / 开车者**）：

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

## 5. 舞台交互模型与双角色工作模式

mo2d v9.0 以二维画布本身作为人与 AI 共享的主界面，上述底层协议直接呈现为极简的舞台交互工作流：

1. **端到端舞台共创闭环**：
   - **AI 在隔离 `Branch` 起草提案**：AI 读取紧凑的 v9.0 场景摘要，在 MVCC 隔离分支中生成草图或局部精修（`worldBranch_zero_pollution`），人类直接在舞台预览而绝不污染已提交画稿。
   - **人类在画布直接推拉精修**：合入所需部分后，人类直接推拉曲线、调节共边扩散曲线色彩，或拖拽 `Visualizable` `LawfulLens` 控制线（`SphereRigMatter` 经纬球、`SkeletonMatter` IK 骨尖、`TimelineMatter` 时间导轨）。
   - **无损回传与安全续写**：连续拖拽帧经 `Coalesce → SemanticDiff` 折叠回传 AI；不相交编辑自动 Rebase，人类精修实体受 `human_protected_safety` 保护，拓扑切分递增 `topoEpoch` 拦截过期提案并引导重锚。
2. **双角色工作模式（造车 vs 开车）**：
   - **造车模式（`Capability::Builder`）**：开放全部 `CurveComplex` 拓扑、`BilateralColor` 扩散边界、`SceneTree` 裁剪与混合模式、内部 `Matter` 绑定与 `WarpDAG` 连线，用于构建并封装 `EncapsulatedAsset`。
   - **开车模式（`Capability::Driver`）**：极简演出与动画舞台，仅暴露命名 `PublicInterface` 端口（`head.yaw`、`mouth.open`、`body.pose_variant`、`timeline.tick`），让动画师、中之人、游戏代码与导演 AI 放心驱动资产。
3. **零脚本膨胀的内生安全**：
   - 显式排除通用有状态宿主脚本语言，AI 与外部工具只能经由强类型 `Op`（`Deform`/`Edit`/`Branch`）与 `AssetOp` 端口流操作世界，天然杜绝脚本注入与隐式副作用，确保 100% 可撤销与确定性重放。
