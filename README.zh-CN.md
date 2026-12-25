[English](README.md) | **简体中文**

# mo2d —— 面向人、代码与 AI 的五公理正交二维引擎

> **视觉一元论，本体正交论。**
> mo2d 中的一切都向人类与 AI 投射为二维线条；而在视觉表象之下，几何真值（`CurveComplex`）、合成层级（`SceneTree`）、高维驱动（`Matter` / `LawfulLens`）与协同事务（`Op` / `Capability`）严格正交解耦，并由 Lean 4 构造性机证守护。

**mo2d v9.1** 是面向复杂矢量插画、Live2D 级实时数字人、二维动画工业管线与 AI 原生游戏的第一性原理二维引擎。它既终结了传统工具的孤岛割裂（图层面板、三角网格蒙皮笼、黑盒时间轴与命令式脚本），也修正了“万物硬塞进单结构体”引发的形式化缺陷，围绕 **五条正交公理** 重建内核，并由零 `sorry`、零 `Classical.choice` 的 Lean 4.14.0 形式化内核（`formal/Mo2dV9/`）实机验证：

1. **公理一 —— 纯二维曲线复形（`CurveComplex`）**：由 `Vertex`、`CurveEdge`、`HalfEdge` 与 `Face` 构成，原生支持共边零缝隙填色与 T/Y 节点、静态严格正有理权 `PosWeight > 0`、无界对数半径 `rho`（$r = r_{\text{unit}} e^{\rho} > 0$）、统一单遍渐变笔刷与双边**扩散曲线（`BilateralColor`）**，以及快照标架阿贝尔 `Deform` 群。
2. **公理二 —— 内禀无环场景树（`SceneTree`）**：以归纳代数树 `SceneNode` 从类型层面根除父子环，正交分离 `clipFace : Option FaceId` 与极简四态 `BlendMode`（`Normal | Multiply | Screen | Add`），通过 `Visualizable` 类型类实现视觉一元投影。
3. **公理三 —— 无形 `Matter`、可复合 `LawfulLens`、多元宇宙 `ActionTimeline` 与一级 `FrameSelector` 线、统一 `BlendSpace` 与无环 `WarpDAG`**：以双向 `LawfulLens M V`（`GetPut`/`PutGet`/`PutPut`）替代不存在的场伪逆；主时间线本身即默认全局 `ActionTimeline`，所有动作皆从 0 帧分叉构成多元宇宙，由一级 2D 线 `FrameSelector` 直接映射 `(frame, weight)` 加权差值求和（左↔右 + 下↔上双帧选择器结合 3D 参考球 $\cos\phi$ 极点收敛融合 180° 自由转头，零 UI 假骨骼）；用 `SimplexWeights`（`BlendDomain`）统一连续插值与异构热切；统一降维至无环 `WarpDAG` 上的 16 步 RK4 $SE(2)$ SVF 速度场 ODE 流（$\det(J) > 0$）。
4. **公理四 —— 三元平权 `Op`、人机往复共创与造车/开车能力隔离**：正交 `Deform`、`Edit`（逐实体 `topoEpoch` 与降序多切合流）与 `Branch`（MVCC 隔离叠层与受检三路合并）；支持无损拖拽折叠（`Coalesce → SemanticDiff`）、不相交自动 Rebase、防 AI 静默覆盖（`human_protected_safety`）及 `EncapsulatedAsset`（`PublicInterface` + `Capability (builder | driver)` 隔离与内部升级向后兼容）。
5. **公理五 —— 双层机证完备性**：Layer A（`formal/Mo2dV9/` 6 个证明模块〔含端到端 `WorldMachine.lean` 与 `V91Invariants.lean`〕+ `ExportTrace.lean` Lean 4.14.0 构造性证明）+ Layer B（`verify/falsify_continuous.ts` 自动化连续数值反例门禁）。

![mo2d tentacle demo](crates/mo2d-legacy/demo/out/tentacle.gif)

*来自已归档 `crates/mo2d-legacy/` Era 1 原型命令流的确定性渲染演示（PNG 序列 + GIF）。*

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

# 5. Rust Workspace 全量测试（现役 v9.0：mo2d-core、mo2d-gpu）
cargo test --workspace
```

---

## 顶层架构宪法与核心规格

* [`docs/whitepaper-v9.zh-CN.md`](docs/whitepaper-v9.zh-CN.md) —— **《mo2d 技术白皮书 v9.1》**：五公理正交架构总纲、多元宇宙 `ActionTimeline`、一级 `FrameSelector` 线与完整 Lean 4 定理总表（50+ 定理）
* [`docs/overview.zh-CN.md`](docs/overview.zh-CN.md) —— **产品全景、愿景与核心亮点（v9.1）**：视觉一元论/本体正交论原则及 14 项旗舰卖点（复杂矢量渐变笔触人物、Live2D 双帧选择器 180° 数字人、跳舞视频动作迁移、人机往复共创、造车/开车分工、代码自定义线联动、CPU/GPU 同构加速、2D 实时光追与全局光照等），逐项溯源至定理并明晰技术边界
* [`formal/Mo2dV9/`](formal/Mo2dV9/) —— **Lean 4.14.0 构造性形式化内核**：`CurveComplex.lean`、`SceneTree.lean`、`MatterLens.lean`、`CoCreateAndCaps.lean`、`WorldMachine.lean`、`V91Invariants.lean`、`ExportTrace.lean`
* [`docs/specs/01-curve-complex-and-scene-layout.zh-CN.md`](docs/specs/01-curve-complex-and-scene-layout.zh-CN.md) —— **RFC-001 (v9.0)**：`CurveComplex` 内存布局、`SceneTree`、`WorldMachine` 与三元 `Op`
* [`docs/specs/02-diffusion-render-and-warp-gpu.zh-CN.md`](docs/specs/02-diffusion-render-and-warp-gpu.zh-CN.md) —— **RFC-002 (v9.0)**：双边扩散曲线 / SDF 渲染、四态 `BlendMode`、`clipFace` 与 16 步 RK4 $SE(2)$ SVF `WarpDAG` GPU 管线
* [`docs/specs/03-matter-library-and-blendspace.zh-CN.md`](docs/specs/03-matter-library-and-blendspace.zh-CN.md) —— **RFC-003 (v9.1)**：标准 `Matter` 库（`SphereRig`/`Skeleton`/`Stage3D`/多元宇宙 `ActionTimeline` + `FrameSelector` 线/`Particle`/`Bitmap`/`PhysicsStep`）、可复合 `LawfulLens`、统一 `BlendSpace` 与 `@std/*` 开箱预置资产
* [`docs/specs/04-cocreate-diff-and-asset-protocol.zh-CN.md`](docs/specs/04-cocreate-diff-and-asset-protocol.zh-CN.md) —— **RFC-004 (v9.0)**：人机往复共创、舞台交互、`SemanticDiff`、MVCC `Branch` 与造车/开车 `EncapsulatedAsset` 端口协议
* [`docs/architecture.zh-CN.md`](docs/architecture.zh-CN.md) —— **v9.1 系统架构与演进路线图**（M0–M6 里程碑）
* [`docs/index.zh-CN.md`](docs/index.zh-CN.md) —— 完整 OKF v0.2 文档目录（文件格式、创作者白话指南与术语表、法务风险、`research/` 调研与 `archive/` 历史归档）
* [`crates/mo2d-core/`](crates/mo2d-core/) —— **v9.0 Rust 核心运行时与 CPU 预言机**：零外部依赖、1:1 镜像 `formal/Mo2dV9/`（`WorldMachine`、`.mo2d/v9.0`、标准 `Matter` 库、RFC-002 CPU 预言机）
* [`crates/mo2d-gpu/`](crates/mo2d-gpu/) —— **v9.0 WGSL / `wgpu` GPU 加速器**：扩散曲线与 RK4 $SE(2)$ SVF GPU 管线及像素一致性门禁
* [`packages/mo2d-ts/`](packages/mo2d-ts/) —— **v9.0 同构 TypeScript 运行时**：零 DOM 依赖纯 TS 内核与 `StageControllerV9`
* [`packages/studio-web/`](packages/studio-web/) —— **交互式 Web 共创舞台**：原生 v9.0 人机共创与造车/开车工作台（端口 3000）
* [`crates/mo2d-legacy/`](crates/mo2d-legacy/README.md) —— 已归档的 Era 1 Rust 无头确定性原型引擎与冻结哈希门（已移出默认 Cargo workspace，可独立执行 `cargo test --manifest-path crates/mo2d-legacy/Cargo.toml`，[`crates/mo2d-legacy/demo/frozen.json`](crates/mo2d-legacy/demo/frozen.json)）

---

## 文档与合规

文档采用中英双语（**英语为主语言** + 简体中文孪生），在 [`docs/`](docs/index.zh-CN.md) 下遵循 [Open Knowledge Format v0.2](https://github.com/GoogleCloudPlatform/open-knowledge-format) 组织。修改前必读 [AGENTS.zh-CN.md](AGENTS.zh-CN.md) 与 [docs/AGENTS.zh-CN.md](docs/AGENTS.zh-CN.md)，每次编辑后必须运行 `python3 docs/check-okf.py`（0 errors）。

## 许可证

采用 **MIT OR Apache-2.0** 双重许可（任选其一），详见 [LICENSE-MIT](LICENSE-MIT) / [LICENSE-APACHE](LICENSE-APACHE)。
**两者均强制署名**：分发本软件（全部或实质部分，含修改）必须保留版权与许可声明，且 Apache-2.0 §4.1(d) 要求原样随附 [NOTICE](NOTICE) 文件。
Copyright © 2026 defims and the mo2d contributors.
