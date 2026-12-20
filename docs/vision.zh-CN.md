---
type: Design Document
title: "mo2d 愿景（v9.0）：视觉一元论，本体正交论"
description: mo2d v9.0 的产品与架构愿景——面向人、代码与 AI 三元平权用户的单一机证二维画布，兼得视觉极简（万物投射为二维线条）与数学正交（五条公理 + Lean 4 构造性证明）。
tags: [vision, v9.0, visual-monism, ontological-orthogonality, human-ai-cocreation, zh-CN]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-20T15:18:13Z" }
sources:
  - id: whitepaper-v9
    resource: /whitepaper-v9.zh-CN.md
    title: "本 bundle:技术白皮书 v9.0"
---

[English](vision.md) | **简体中文**

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# mo2d 愿景（v9.0）：视觉一元论，本体正交论

## 1. 我们要终结的割裂

当代二维创作——复杂矢量插画、Live2D 级实时数字人、二维动画工业管线与 AI 原生游戏——长期困在两个失败极端之间：
1. **传统工具的孤岛割裂**：图层面板、三角网格蒙皮笼、时间轴、权重刷与黑盒脚本彼此割裂，人类淹没在繁杂控件中，AI 也无法结构化理解或安全协同。
2. **过度坍缩的过载单结构体**：把几何、图层树、裁剪、物理碰撞墙与 3D 控制器硬塞进同一个结构体，纸面上看似极简，一经形式化审视就会在成环、共边裂缝、逆映射不存在与破坏绑定等问题上全面崩塌。

## 2. v9.0 第一性原理：视觉一元论，本体正交论

mo2d v9.0 用一条核心法则破局[^whitepaper-v9]：
- **视觉一元论（`Visualizable`）**：画布上的一切——描边、共边填色、扩散曲线、3D 转头参考球、骨骼、3D 相机视锥与时间轴导轨——都干净地投射为**二维线条**。人类直接在画布上绘线与推拉，AI 直接读写紧凑的线条与端口语义差分。
- **本体正交论（五条公理）**：在统一的视觉投影之下，几何真值（`CurveComplex`）、合成层级（`SceneTree`）、无形高维驱动体（`Matter` / `LawfulLens` / `BlendSpace` / `WarpDAG`）与协同事务（`Op` / `Capability`）严格解耦，每一条离散不变量均在 Lean 4.14.0（`formal/Mo2dV9/`）中完成构造性机证。

## 3. 共享同一真值层的三元平权公民

- **人类**贡献审美判断、直接落笔精修与导演意图——由 `human_protected_safety` 守护，AI 永不静默覆盖手绘精修。
- **代码**提供 120Hz 确定性求值、RK4 $SE(2)$ SVF 连续变形、`TimelineMatter` 播放与 `Capability::Driver` 边界隔离。
- **AI**通过无损 `Coalesce → SemanticDiff`、不相交自动 Rebase、MVCC 隔离 `Branch` 预览与强类型 `EncapsulatedAsset` 端口，与人类往复共创。

## 4. 从个人创作者到工业团队的自然延伸

通过严格分离 **Builder（造车者）**（在稳定 `PublicInterface` 之后构建私有 `CurveComplex` 拓扑与 `Matter` 绑定）与 **Driver（开车者）**（仅通过公开端口做动画、驱动演出或编写游戏逻辑），mo2d 既能让独立创作者与 AI 并肩作画，也能让动画与游戏团队在美术 v1 → v2 彻底改版时，保证所有既有动画片段与演出脚本零报错继续运行。
