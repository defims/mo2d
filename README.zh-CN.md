[English](README.md) | **简体中文**

# mo2d —— 面向人、代码与 AI 的五公理正交二维引擎

> **视觉一元论，本体正交论。**
> mo2d 中的一切都向人类与 AI 投射为二维线条；而在视觉表象之下，几何真值（`CurveComplex`）、合成层级（`SceneTree`）、高维驱动（`Matter` / `LawfulLens`）与协同事务（`Op` / `Capability`）严格正交解耦，并由 Lean 4 构造性机证守护。

**mo2d v9.1** 是面向复杂矢量插画、Live2D 级实时数字人、二维动画管线与 AI 原生游戏的第一性原理二维引擎。架构由**四条正交本体公理**加**双层元理论机证**组成，由零 `sorry`、零 `Classical.choice`、零自定义公理的 Lean 4.14.0 内核（`formal/Mo2dV9/`）守护：

1. **纯二维 `CurveComplex`**（`Vertex`、`CurveEdge`、`HalfEdge`、`Face`）：共边零缝隙填色与 T/Y 节点、静态 `PosWeight > 0`、无界对数半径 `rho`（$r = r_{\text{unit}} e^{\rho} > 0$）、统一渐变笔刷与双边**扩散曲线（`BilateralColor`）**，以及快照标架阿贝尔 `Deform` 群。
2. **内禀无环 `SceneTree`**：归纳代数树 `SceneNode` 构造期根除父子环，正交分离 `clipFace : Option FaceId` 与四态 `BlendMode`（`Normal | Multiply | Screen | Add`），经 `Visualizable` 统一投影为 2D 线。
3. **无形 `Matter`、`LawfulLens` 与无环 `WarpDAG`**：可复合双向 `LawfulLens M V`（`GetPut`/`PutGet`/`PutPut`）与无环 `WarpDAG`，统一降维至 16 步 RK4 $SE(2)$ SVF ODE 流（$\det(J) > 0$）。标准模块涵盖多元宇宙 `ActionTimeline`、`FrameSelector` 线、`SphereRigMatter` 双选择器 180° 融合、`SkeletonMatter`、`Stage3DMatter`、`SimplexWeights` `BlendSpace`、`ParticleMatter`、`BitmapMatter` 与解耦 `PhysicsStep`。
4. **三元平权 `Op` 与 `Capability`**：正交 `Deform`、`Edit`（逐实体 `topoEpoch` 与降序多切合流）与 `Branch`（MVCC 叠层与三路合并），无损 `Coalesce → SemanticDiff`、`human_protected_safety` 及 `EncapsulatedAsset`（`PublicInterface` + `Builder`/`Driver` 隔离）。
5. **双层机证完备性**（*元理论*）：Layer A（`formal/Mo2dV9/` 6 个证明模块 + `ExportTrace.lean`）+ Layer B（`verify/falsify_continuous.ts` 连续数值反例门禁）。

---

## 验证与快速开始

```bash
# 1. Lean 4.14.0 构造性形式化内核编译（Layer A：0 sorry / 0 Classical.choice / 0 自定义 axiom）
lake -d formal build

# 2. 连续数值反例与跨规格同步门禁（Layer B）
npm install
npm run verify

# 3. 交互式 Web 舞台（端口 3000）
npm run dev

# 4. OKF v0.2 双语文档库校验
python3 docs/check-okf.py

# 5. Rust Workspace 全量测试（现役：mo2d-core、mo2d-gpu、mo2d-wasm）
cargo test --workspace
```

---

## 顶层架构宪法与核心规格

* [`docs/whitepaper-v9.zh-CN.md`](docs/whitepaper-v9.zh-CN.md) —— **《mo2d 技术白皮书 v9.1》**：五公理架构总纲与 Lean 4 定理总表。
* [`docs/overview.zh-CN.md`](docs/overview.zh-CN.md) —— **产品全景与愿景**：视觉一元论、14 项核心亮点与生产工作流。
* [`formal/Mo2dV9/`](formal/Mo2dV9/) —— **Lean 4.14.0 内核**：构造性证明模块与 `ExportTrace.lean`。
* [`docs/specs/01-curve-complex-and-scene-layout.zh-CN.md`](docs/specs/01-curve-complex-and-scene-layout.zh-CN.md) —— **RFC-001**：`CurveComplex` 几何真值模型、`SceneTree`、`WorldMachine` 与三元 `Op`。
* [`docs/specs/02-diffusion-render-and-warp-gpu.zh-CN.md`](docs/specs/02-diffusion-render-and-warp-gpu.zh-CN.md) —— **RFC-002**：WGSL 缓冲 ABI、双边扩散曲线、`BlendMode`、`clipFace` 与 RK4 $SE(2)$ SVF GPU 管线。
* [`docs/specs/03-matter-library-and-blendspace.zh-CN.md`](docs/specs/03-matter-library-and-blendspace.zh-CN.md) —— **RFC-003**：标准 `Matter` 库、`ActionTimeline`/`FrameSelector`、`BlendSpace` 与 `@std/*` 预置资产。
* [`docs/specs/04-cocreate-diff-and-asset-protocol.zh-CN.md`](docs/specs/04-cocreate-diff-and-asset-protocol.zh-CN.md) —— **RFC-004**：人机往复共创、`SceneDigest`、`SemanticDiff`、MVCC `Branch` 与 `EncapsulatedAsset` 协议。
* [`docs/architecture.zh-CN.md`](docs/architecture.zh-CN.md) —— **系统架构与数据流**：workspace 依赖拓扑、单帧确定性管线与质量门禁。
* [`docs/index.zh-CN.md`](docs/index.zh-CN.md) —— 完整 OKF v0.2 文档目录（文件格式、术语表、法务、`research/` 与 `archive/`）。
* [`crates/mo2d-core/`](crates/mo2d-core/) —— **Rust 核心运行时与 CPU 预言机**：零外部依赖 `WorldMachine`、`.mo2d/v9.0` 与 CPU 预言机。
* [`crates/mo2d-gpu/`](crates/mo2d-gpu/) —— **WGSL / `wgpu` 加速器**：扩散曲线与 RK4 $SE(2)$ SVF GPU 管线及一致性门禁。
* [`crates/mo2d-wasm/`](crates/mo2d-wasm/) —— **WebAssembly C-ABI 桥接层**：零外部依赖 WASM 绑定，向 `packages/mo2d-ts/` 与浏览器暴露 `mo2d-core`。
* [`packages/mo2d-ts/`](packages/mo2d-ts/) —— **同构 TypeScript 运行时**：零 DOM 内核与 `StageControllerV9`。
* [`packages/studio-web/`](packages/studio-web/) —— **交互式 Web 工作台**：人机共创舞台与造车/开车界面（端口 3000）。
* [`crates/mo2d-legacy/`](crates/mo2d-legacy/README.md) —— 已归档的 Era 1 Rust 原型与冻结哈希门（[`tentacle.gif`](demo/out/tentacle.gif)、[`frozen.json`](crates/mo2d-legacy/demo/frozen.json)；独立执行 `cargo test --manifest-path crates/mo2d-legacy/Cargo.toml`）。

---

## 文档与合规

文档采用中英双语（**英语为主语言** + 简体中文孪生），在 [`docs/`](docs/index.zh-CN.md) 下遵循 [Open Knowledge Format v0.2](https://github.com/GoogleCloudPlatform/open-knowledge-format) 组织。修改前必读 [AGENTS.zh-CN.md](AGENTS.zh-CN.md) 与 [docs/AGENTS.zh-CN.md](docs/AGENTS.zh-CN.md)，每次编辑后必须运行 `python3 docs/check-okf.py`（0 errors）。

## 许可证

采用 **MIT OR Apache-2.0** 双重许可（任选其一），详见 [LICENSE-MIT](LICENSE-MIT) / [LICENSE-APACHE](LICENSE-APACHE)。
**两者均强制署名**：分发本软件（全部或实质部分，含修改）必须保留版权与许可声明，且 Apache-2.0 §4.1(d) 要求原样随附 [NOTICE](NOTICE) 文件。
Copyright © 2026 defims and the mo2d contributors.
