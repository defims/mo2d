---
type: Reference
title: "mo2d 知识库目录（docs/index.zh-CN.md）"
description: mo2d v9.1 官方双语知识库总索引——以《技术白皮书 v9.1》五公理正交底座为唯一宪法入口，统领精简后的 v9.x 工程规格、架构与路线图、文件格式、产品全景与白话术语表、独立调研目录与历史档案。
tags: [index, v9.1, knowledge-base, zh-CN]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-26T03:28:36Z" }
---

[English](index.md) | **简体中文**

# mo2d 知识库

mo2d 官方文档库。

**mo2d v9.1 是面向人、代码与 AI 三元平权用户的二维引擎——以《技术白皮书 v9.1》五条正交公理（纯 2D `CurveComplex`、内禀无环 `SceneTree`、无形 `Matter`/`LawfulLens`/多元宇宙 `ActionTimeline` + 一级 `FrameSelector` 线/`WarpDAG`、三元 `Op`/`Capability` 与 `formal/Mo2dV9/` Lean 4 构造性机证）为唯一架构宪法：视觉一元论，本体正交论。**

本目录按 [Open Knowledge Format v0.2](https://github.com/GoogleCloudPlatform/open-knowledge-format) 组织；修改任何 `.md` 前必读 [AGENTS.zh-CN.md](AGENTS.zh-CN.md)，变更历史见 [log.md](log.md)。

# 治理与合规工具

* [AGENTS.zh-CN.md](AGENTS.zh-CN.md) - OKF v0.2 维护规程（frontmatter、双语成对、目录索引、日志与校验要求）
* [check-okf.py](check-okf.py) - 合规校验器（每次修改后必跑 `python3 docs/check-okf.py`，要求 0 errors）
* [legal-risks.zh-CN.md](legal-risks.zh-CN.md) - 法律风险登记表（MIT/Apache-2.0 署名、GPL 隔离、商标与 Moho 语料红线）

# v9.x 顶层宪法与核心工程规格（推荐入口）

* [whitepaper-v9.zh-CN.md](whitepaper-v9.zh-CN.md) - **从这里开始 —— 《mo2d 技术白皮书 v9.1（五公理正交内核、多元宇宙动作时间线与 Lean 4 构造性机证版）》**：纯 2D `CurveComplex`、内禀无环 `SceneTree`、可复合 `LawfulLens`、多元宇宙 `ActionTimeline`（主时间线即默认全局动作）、一级 `FrameSelector` 线与 3D 球形双选择器 180° 转头融合、统一 `SimplexWeights` `BlendSpace` 驱动的无形 `Matter` + 无环 16 步 RK4 $SE(2)$ SVF `WarpDAG`、三元平权 `Op`（`Deform`/`Edit`/`Branch`）与人机往复共创 / 造车开车 `Capability` 封装，由 Lean 4.14.0（`formal/Mo2dV9/`）构造性机证
* [specs/index.zh-CN.md](specs/index.zh-CN.md) - **v9.x 核心工程规格（`docs/specs/`）**：
  * [RFC-001 (v9.0)：`CurveComplex` 内存布局、归纳 `SceneTree`、`WorldMachine` 与三元 `Op`](specs/01-curve-complex-and-scene-layout.zh-CN.md)
  * [RFC-002 (v9.0)：双边扩散曲线 / SDF 渲染、四态 `BlendMode`、`clipFace` 与 16 步 RK4 $SE(2)$ SVF `WarpDAG` GPU 管线](specs/02-diffusion-render-and-warp-gpu.zh-CN.md)
  * [RFC-003 (v9.1)：标准 `Matter` 库、可复合 `LawfulLens`、多元宇宙 `ActionTimeline`、帧选择器线、统一 `BlendSpace` 与 `@std/*` 开箱预置资产](specs/03-matter-library-and-blendspace.zh-CN.md)
  * [RFC-004 (v9.0)：人机往复共创、舞台交互、`SemanticDiff`、MVCC `Branch` 与造车/开车端口协议](specs/04-cocreate-diff-and-asset-protocol.zh-CN.md)
* [architecture.zh-CN.md](architecture.zh-CN.md) - **v9.1 系统架构与演进路线图**：从 `formal/Mo2dV9/`（7 模块）形式化内核到 Rust/WebGPU 运行时的模块映射、CPU 确定性预言机 + GPU 一致性加速、增量脏区渲染、显式非目标与 M0–M6 里程碑
* [file-format.zh-CN.md](file-format.zh-CN.md) - **v9.1 文件格式（`.mo2d`）**：`CurveComplex`、`SceneTree`（零空间变换）、`Matter`（含稀疏 `Track<τ>` 与多槽位 `FrameSelector`）、`EncapsulatedAsset`（私有库 + `PublicInterface`）与 `Op` 日志的目录工程 / 单文件包双形态规范

# 产品全景、创作者指南与术语表

* [overview.zh-CN.md](overview.zh-CN.md) - **产品全景、愿景与核心亮点（v9.1）**：视觉一元论与本体正交论原则、14 项旗舰卖点与目标场景（逐项溯源至 `formal/Mo2dV9/`）及诚实技术边界
* [glossary.zh-CN.md](glossary.zh-CN.md) - **创作者白话指南与术语表（v9.1，EN/中文）**：零术语日常画室对照 + 新手六步创作循环、五公理权威术语定义与旧代术语映射速查表

# 背景调研与历史归档（非生效规范）

* [research/index.zh-CN.md](research/index.zh-CN.md) - **外部调研、行业对照与参考资料（`docs/research/`）**：合并后的动画软件全景与 AI 时代替代审视、渲染器调研、矢量编辑工具集对比、Moho 格式事实映射及 `h2o-video-decompose` 调研
* [archive/index.zh-CN.md](archive/index.zh-CN.md) - **历史架构归档目录（`docs/archive/`）**：已废弃白皮书（`v3`–`v8.1`）、Era 1 自举 ECS（`D1–D46`、`kernel-spec`、`decisions`、`mvp`）与 Era 2 旧 SF 规格（仅保留权威英文原稿）

# 外部关联资源（本目录外）

* **Moho 格式事实**（字段名/默认值/通道码——事实不受版权）：摘要见 [research/moho-mapping.zh-CN.md](research/moho-mapping.zh-CN.md)；一手研究不在本仓库分发。
* **Moho 官方教程语料**（Moho Pro 14.4 `.moho` 工程）：**永不进入本仓库**（版权红线见 [legal-risks.zh-CN.md](legal-risks.zh-CN.md) R4 及根目录 `AGENTS.zh-CN.md`）。
