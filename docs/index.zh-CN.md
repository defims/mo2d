---
okf_version: "0.2"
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

* [whitepaper-v9.zh-CN.md](whitepaper-v9.zh-CN.md) - **《技术白皮书 v9.1》**：五公理正交架构、多元宇宙 `ActionTimeline`/`FrameSelector` 理论与 Lean 4 定理总表（`formal/Mo2dV9/`）。
* [specs/index.zh-CN.md](specs/index.zh-CN.md) - **核心工程规格（`docs/specs/`）**：
  * [RFC-001](specs/01-curve-complex-and-scene-layout.zh-CN.md) - `CurveComplex` 几何真值模型、归纳 `SceneTree`、`WorldMachine` 与三元 `Op`。
  * [RFC-002](specs/02-diffusion-render-and-warp-gpu.zh-CN.md) - WGSL 缓冲 ABI、双边扩散曲线、`BlendMode`、`clipFace` 与 RK4 $SE(2)$ SVF GPU 管线。
  * [RFC-003](specs/03-matter-library-and-blendspace.zh-CN.md) - 标准 `Matter` 库、`ActionTimeline`/`FrameSelector`、`BlendSpace` 与 `@std/*` 预置资产。
  * [RFC-004](specs/04-cocreate-diff-and-asset-protocol.zh-CN.md) - 人机共创、`SceneDigest`、`SemanticDiff`、MVCC `Branch` 与造车/开车协议。
* [architecture.zh-CN.md](architecture.zh-CN.md) - **系统架构与数据流**：workspace 依赖拓扑（`mo2d-core`/`mo2d-gpu`/`mo2d-wasm`）、单帧管线与质量门禁。
* [file-format.zh-CN.md](file-format.zh-CN.md) - **文件格式（`.mo2d`）**：兼容 `"schema": "mo2d/v9.0"` 的字节确定性目录工程与单文件包格式。

# 产品全景、创作者指南与术语表

* [overview.zh-CN.md](overview.zh-CN.md) - **产品全景与愿景**：视觉一元论、14 项核心亮点、两条生产工作流与诚实边界。
* [glossary.zh-CN.md](glossary.zh-CN.md) - **创作者白话指南与术语表**：零术语指南、六步创作循环、v9.1 权威定义与旧术语对照表。

# 背景调研与历史归档（非生效规范）

* [research/index.zh-CN.md](research/index.zh-CN.md) - **外部调研（`docs/research/`）**：全景与 AI 时代审计、渲染器调研、矢量工具集、Moho 映射与 `h2o-video-decompose`。
* [archive/index.zh-CN.md](archive/index.zh-CN.md) - **历史归档（`docs/archive/`）**：旧白皮书（`v3`–`v8.1`）、Era 1 ECS、Era 2 SF 规格与归档日志/里程碑。

# 外部关联资源（本目录外）

* **Moho 格式事实**（字段名/默认值/通道码——事实不受版权）：摘要见 [research/moho-mapping.zh-CN.md](research/moho-mapping.zh-CN.md)；一手研究不在本仓库分发。
* **Moho 官方教程语料**（Moho Pro 14.4 `.moho` 工程）：**永不进入本仓库**（版权红线见 [legal-risks.zh-CN.md](legal-risks.zh-CN.md) R4 及根目录 `AGENTS.zh-CN.md`）。
