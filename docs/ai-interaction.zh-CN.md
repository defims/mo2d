---
type: Design Document
title: "人机往复共创与舞台交互（v9.0）"
description: mo2d v9.0 的产品级交互模型——基于 Visualizable 二维线条的直接画布操控、依托 SemanticDiff 的无损人机往复共创、MVCC Branch 预览、human_protected_safety 与造车/开车双工作模式。
tags: [ai-interaction, v9.0, cocreation, semantic-diff, mvcc, builder-driver, ux, zh-CN]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-20T15:18:13Z" }
sources:
  - id: whitepaper-v9
    resource: /whitepaper-v9.zh-CN.md
    title: "本 bundle:技术白皮书 v9.0"
  - id: rfc-004
    resource: /specs/04-cocreate-diff-and-asset-protocol.zh-CN.md
    title: "本 bundle:RFC-004 (v9.0)"
---

[English](ai-interaction.md) | **简体中文**

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# 人机往复共创与舞台交互（v9.0）

mo2d v9.0 以二维画布本身作为人与 AI 共享的主界面，底层严格遵循 [RFC-004](specs/04-cocreate-diff-and-asset-protocol.zh-CN.md) 机证协同协议[^whitepaper-v9][^rfc-004]。

---

## 1. 人机往复共创闭环

1. **AI 在隔离 `Branch` 起草提案**：AI 读取极简 v9.0 拓扑摘要，在 MVCC 隔离分支中生成草图或局部精修（`worldBranch_zero_pollution`），人类直接在舞台上预览效果而绝不污染已提交画稿。
2. **人类在画布直接推拉精修**：人类合入所需部分后，直接拿笔推拉曲线、调整共边扩散曲线色彩，或拖拽 `LawfulLens` 控制线（`SphereRigMatter` 经纬球、`SkeletonMatter` IK 骨尖、`TimelineMatter` 时间导轨）。
3. **无损折叠为 `SemanticDiff` 回传 AI**：连续数百帧手绘拖拽自动无损折叠（`coalesce_deform_exact`）为一条紧凑净增量 `SemanticDiff`，精确告知 AI 人类刚刚微调了哪块区域与哪些端口，使 AI 真正“看懂”人类修改。
4. **安全并发续写**：
   - 人与 AI 编辑不相交区域时自动无冲突 Rebase（`disjoint_human_ai_commute`）。
   - 经人类精修或钉选的实体自动带有 `isHumanProtected = true`，AI 永不能静默覆盖（`human_protected_safety`）。
   - 人类切分曲线后递增逐实体 `topoEpoch`，任何基于旧拓扑的 AI 提案都会被确定性拦截并重新锚定（`versioned_merge_catches_split`）。

---

## 2. 双角色工作模式：造车（Builder）vs 开车（Driver）

- **造车模式（`Capability::Builder`）**：开放全部 `CurveComplex` 顶点/边/共边面、`BilateralColor` 扩散边界、`SceneTree` 裁剪与混合模式、内部 `Matter` 绑定与 `WarpDAG` 连线；完成后封装为带稳定 `PublicInterface` 的 `EncapsulatedAsset`。
- **开车模式（`Capability::Driver`）**：极简演出与动画舞台，仅暴露命名 `PublicInterface` 端口（`head.yaw`、`mouth.open`、`body.pose_variant`、`timeline.tick`）。动画师、游戏代码与导演 AI 可放心驱动角色，形式化定理 `worldDriver_preserves_rig` 保证永远不会误伤内部绑定。

---

## 3. 零脚本膨胀的内生安全

由于 v9.0 明确不包含通用有状态宿主脚本语言，AI 与外部工具只能通过强类型 `Op`（`Deform`/`Edit`/`Branch`）与 `AssetOp` 端口流操作世界，天然杜绝脚本注入与隐式副作用，同时确保 100% 可撤销与确定性重放。
