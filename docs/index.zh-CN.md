---
type: Reference
title: "mo2d 知识库目录（docs/index.zh-CN.md）"
description: mo2d v9.0 官方双语知识库总索引——以《技术白皮书 v9.0》五公理正交底座为唯一宪法入口，统领 v9.0 工程规格、架构、文件格式、产品交互、行业调研与历史档案。
tags: [index, v9.0, knowledge-base, zh-CN]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-20T15:18:13Z" }
---

[English](index.md) | **简体中文**

# mo2d 知识库

mo2d 官方文档库。

**mo2d v9.0 是面向人、代码与 AI 三元平权用户的二维引擎——以《技术白皮书 v9.0》五条正交公理（纯 2D `CurveComplex`、内禀无环 `SceneTree`、无形 `Matter`/`LawfulLens`/`WarpDAG`、三元 `Op`/`Capability` 与 `formal/Mo2dV9/` Lean 4 构造性机证）为唯一架构宪法：视觉一元论，本体正交论。**

本目录按 [Open Knowledge Format v0.2](https://github.com/GoogleCloudPlatform/open-knowledge-format) 组织；修改任何 `.md` 前必读 [AGENTS.zh-CN.md](AGENTS.zh-CN.md)，变更历史见 [log.md](log.md)。

# 治理与合规工具

* [AGENTS.zh-CN.md](AGENTS.zh-CN.md) - OKF v0.2 维护规程（frontmatter、双语成对、目录索引、日志与校验要求）
* [check-okf.py](check-okf.py) - 合规校验器（每次修改后必跑 `python3 docs/check-okf.py`，要求 0 errors）
* [legal-risks.zh-CN.md](legal-risks.zh-CN.md) - 法律风险登记表（MIT/Apache-2.0 署名、GPL 隔离、商标与 Moho 语料红线）

# v9.0 顶层宪法与核心工程规格（推荐入口）

* [whitepaper-v9.zh-CN.md](whitepaper-v9.zh-CN.md) - **从这里开始 —— 《mo2d 技术白皮书 v9.0（五公理正交内核与 Lean 4 构造性机证版）》**：纯 2D `CurveComplex`、内禀无环 `SceneTree`、可复合 `LawfulLens` 与统一 `SimplexWeights` `BlendSpace` 驱动的无形 `Matter` + 无环 16 步 RK4 $SE(2)$ SVF `WarpDAG`、三元平权 `Op`（`Deform`/`Edit`/`Branch`）与人机往复共创 / 造车开车 `Capability` 封装，由 Lean 4.14.0（`formal/Mo2dV9/`）构造性机证
* [specs/index.zh-CN.md](specs/index.zh-CN.md) - **v9.0 核心工程规格（`docs/specs/`）**：
  * [RFC-001 (v9.0)：`CurveComplex` 内存布局、归纳 `SceneTree`、`WorldMachine` 与三元 `Op`](specs/01-curve-complex-and-scene-layout.zh-CN.md)
  * [RFC-002 (v9.0)：双边扩散曲线 / SDF 渲染、四态 `BlendMode`、`clipFace` 与 16 步 RK4 $SE(2)$ SVF `WarpDAG` GPU 管线](specs/02-diffusion-render-and-warp-gpu.zh-CN.md)
  * [RFC-003 (v9.0)：标准 `Matter` 库、可复合 `LawfulLens` 与大一统 `BlendSpace`](specs/03-matter-library-and-blendspace.zh-CN.md)
  * [RFC-004 (v9.0)：人机往复共创、`SemanticDiff`、MVCC `Branch` 与造车/开车 `EncapsulatedAsset` 端口协议](specs/04-cocreate-diff-and-asset-protocol.zh-CN.md)
* [architecture.zh-CN.md](architecture.zh-CN.md) - **v9.0 系统架构**：从 `formal/Mo2dV9/` 形式化内核到 Rust/WebGPU 运行时的模块映射、CPU 确定性预言机 + GPU 一致性加速、增量脏区渲染与显式非目标
* [file-format.zh-CN.md](file-format.zh-CN.md) - **v9.0 文件格式（`.mo2d`）**：`CurveComplex`、`SceneTree`、`Matter`、`EncapsulatedAsset`（私有库 + `PublicInterface`）与 `Op` 日志的目录工程 / 单文件包双形态规范
* [genesis-seed-world/index.zh-CN.md](genesis-seed-world/index.zh-CN.md) - **v9.0 标准预置资产库（`docs/genesis-seed-world/`）**：[标准 `EncapsulatedAsset` 与 `Matter` 开箱预置集](genesis-seed-world/standard-library.zh-CN.md)

# 产品愿景、交互范式、术语表与路线图

* [vision.zh-CN.md](vision.zh-CN.md) - **愿景（v9.0）**：视觉一元论、本体正交论，以及人、代码与 AI 共享同一块机证二维画布的第一性原理
* [ai-interaction.zh-CN.md](ai-interaction.zh-CN.md) - **人机往复共创与舞台交互（v9.0）**：直接画布操控、无损 `Coalesce → SemanticDiff`、不相交自动 Rebase、`human_protected_safety` 与造车/开车分工
* [vernacular.zh-CN.md](vernacular.zh-CN.md) - **创作者白话指南（v9.0）**：零术语讲清共边填色、扩散曲线、无形机芯（`Matter`）、单形混合与“造车 vs 开车”
* [glossary.zh-CN.md](glossary.zh-CN.md) - **v9.0 术语表（EN/中文）**：v9.0 权威概念定义与旧代术语映射速查表
* [roadmap.zh-CN.md](roadmap.zh-CN.md) - **v9.0 路线图**：从 Lean 4 机证内核到 v9.0 Rust/WebGPU 运行时、扩散曲线 / RK4 GPU 渲染、标准 `Matter` 库与人机共创工作台的里程碑

# 外部调研、行业对照与参考资料

* [landscape.zh-CN.md](landscape.zh-CN.md) - *（调研）* 传统与 AI 动画工具全景调研与 mo2d v9.0 定位对比
* [renderer-survey.zh-CN.md](renderer-survey.zh-CN.md) - *（调研）* 主流 2D 矢量与 GPU 渲染器对比（Vello、Skia、Rive、GPv3、BUI 思路）与 v9.0 扩散曲线/RK4 管线启示
* [vector-tools.zh-CN.md](vector-tools.zh-CN.md) - *（调研）* 主流矢量编辑工具集对比及向 v9.0 `CurveComplex`/`BilateralColor`/`LawfulLens` 的映射
* [ai-era.zh-CN.md](ai-era.zh-CN.md) - *（战略论证）* AI 时代二维引擎替代审视：为何结构化真值 + v9.0 `SemanticDiff`/`EncapsulatedAsset` 优于纯像素视频生成
* [moho-mapping.zh-CN.md](moho-mapping.zh-CN.md) - *（对照）* 行业二维动画格式事实清单向 mo2d v9.0（`BlendSpace`、`SkeletonMatter`、`WarpDAG`、`CurveComplex`）的映射
* [h2o-decompose-survey.zh-CN.md](h2o-decompose-survey.zh-CN.md) - *（调研）* 视频/图像分层分解（`h2o-video-decompose`）专题调研及与 v9.0 `BitmapMatter`/`CurveComplex` 的接入边界

# 历史架构归档（已替代，非生效规范）

* [archive/index.zh-CN.md](archive/index.zh-CN.md) - **历史架构归档目录（`docs/archive/`）**：已废弃白皮书（`v3`–`v8.1`）、Era 1 自举 ECS（`D1–D46`、`kernel-spec`、`decisions`、`mvp`）与 Era 2 旧 SF 规格（`RFC-003 WAST`、重复 v5 母本草稿）

# 外部关联资源（本目录外）

* **Moho 格式事实**（字段名/默认值/通道码——事实不受版权）：摘要见 [moho-mapping.zh-CN.md](moho-mapping.zh-CN.md)；一手研究不在本仓库分发。
* **Moho 官方教程语料**（Moho Pro 14.4 `.moho` 工程）：**永不进入本仓库**（版权红线见 [legal-risks.zh-CN.md](legal-risks.zh-CN.md) R4 及根目录 `AGENTS.zh-CN.md`）。
