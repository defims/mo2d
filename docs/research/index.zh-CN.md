---
type: Reference
title: "外部调研、行业对照与参考资料目录（docs/research/）"
description: 收录 mo2d v9.0 背景调研、竞品分析与行业格式映射参考文档（非生效规范），与顶层核心规格隔离。
tags: [index, research, surveys, reference, zh-CN]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-21T06:55:50Z" }
---

[English](index.md) | **简体中文**

# 外部调研、行业对照与参考资料（`docs/research/`）

本目录集中收纳非规范性的背景调研、竞品全景与行业格式对照资料，与顶层 v9.0 生效规范隔离。现行架构宪法请直接查阅 [`docs/whitepaper-v9.zh-CN.md`](../whitepaper-v9.zh-CN.md) 与 [`docs/overview.zh-CN.md`](../overview.zh-CN.md)。

* [landscape-and-ai-era.zh-CN.md](landscape-and-ai-era.zh-CN.md) - *（调研与审视）* 传统与 AI 动画工具全景调研 + SVML 范式 AI 时代替代审视（合并原 `landscape` 与 `ai-era`）
* [renderer-survey.zh-CN.md](renderer-survey.zh-CN.md) - *（调研）* 主流 2D 矢量与 GPU 渲染器对比（Vello、Skia、Rive、GPv3、BUI 思路）与 v9.0 扩散曲线/RK4 管线启示
* [vector-tools.zh-CN.md](vector-tools.zh-CN.md) - *（调研）* 主流矢量编辑工具集对比及向 v9.0 `CurveComplex`/`BilateralColor`/`LawfulLens` 的映射
* [moho-mapping.zh-CN.md](moho-mapping.zh-CN.md) - *（对照）* 行业二维动画格式事实清单向 mo2d v9.0（`BlendSpace`、`SkeletonMatter`、`WarpDAG`、`CurveComplex`）的映射
* [h2o-decompose-survey.zh-CN.md](h2o-decompose-survey.zh-CN.md) - *（调研）* 视频/图像分层分解（`h2o-video-decompose`）专题调研及与 v9.0 `BitmapMatter`/`CurveComplex` 的接入边界
