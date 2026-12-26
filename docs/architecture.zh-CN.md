---
type: Design Document
title: "mo2d 系统架构与数据流"
description: 从 Lean 4.14.0 形式化内核（formal/Mo2dV9/）到确定性 CPU 预言机 + WebGPU/wgpu 渲染器的端到端运行时架构，涵盖 workspace 依赖拓扑、单帧确定性数据流、双层验证门禁与显式非目标。
tags: [architecture, dataflow, topology, formal-to-runtime, cpu-oracle, wgpu, damage-rendering, verification, action-timeline, frame-selector, sparse-track, semantic-zoom, zh-CN]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-26T14:58:58Z" }
sources:
  - id: whitepaper-v9
    resource: /whitepaper-v9.zh-CN.md
    title: "本 bundle:技术白皮书 v9.1"
  - id: legal-risks
    resource: /legal-risks.zh-CN.md
    title: "本 bundle:法律风险登记表"
---

[English](architecture.md) | **简体中文**

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# mo2d 系统架构与数据流

mo2d 采用**“规范先行、双层机证”的运行时架构**[^whitepaper-v9]：所有离散代数、拓扑、协同与封装不变量先在 Lean 4.14.0（`formal/Mo2dV9/`）中完成 100% 构造性机证，运行时再以 1:1 正交模块拓扑落地为“确定性 CPU 预言机 + 像素一致性验证 GPU 加速器”。

*（对应 `crates/mo2d-legacy/` Rust v1 原型的第一代自举 ECS / L0–L4 架构文档已归档至 [`docs/archive/ecs-v1/`](archive/index.zh-CN.md)。）*

---

## 1. 形式化到运行时的 1:1 模块拓扑

| 分层 / 模块 | Lean 4 规格（`formal/Mo2dV9/`） | 工程规范 | 运行时职责 |
|---|---|---|---|
| **M1 —— 几何真值** | `CurveComplex.lean` | [RFC-001](specs/01-curve-complex-and-scene-layout.zh-CN.md) | 纯 2D `(V, E, F)` 内存池、静态 `PosWeight > 0`、`BilateralColor`、共边 `HalfEdge` 面、原子 `splitEdge` |
| **M2 —— 合成场景树** | `SceneTree.lean` | [RFC-001](specs/01-curve-complex-and-scene-layout.zh-CN.md) | 归纳无环 `SceneNode`（零空间变换，原生 `assetRef` / `assetKind` 叶子/分支作用域）、正交 `clipFace`、四态 `BlendMode`、`Visualizable` 线条投影 |
| **M3 —— 驱动体与变形** | `MatterLens.lean` | [RFC-003](specs/03-matter-library-and-blendspace.zh-CN.md) | 标准 `Matter` 库（`SphereRig`/`Skeleton`/`Stage3D`/带稀疏 `Track<τ>` 关键帧的多元宇宙 `ActionTimeline` + 多槽位一级 `FrameSelector` 线/`Particle`/`Bitmap` 及解耦的 `PhysicsStep`）、可复合 `LawfulLens`、刚体 $SO(3)$ 载波 $\oplus$ 协变艺术残差、`BlendSpace`、无环 `WarpDAG` |
| **M4 —— 共创与能力隔离** | `CoCreateAndCaps.lean` | [RFC-004](specs/04-cocreate-diff-and-asset-protocol.zh-CN.md) | 三元 `Op`（含关键帧级 `Track<τ>` 编辑）、`Coalesce → SemanticDiff`、不相交自动 Rebase、`human_protected_safety`、MVCC `Branch`、`EncapsulatedAsset`（`Builder`/`Driver`）、三域分形语义缩放舞台模型 |
| **M5 —— 统一世界与渲染** | `WorldMachine.lean` | [RFC-002](specs/02-diffusion-render-and-warp-gpu.zh-CN.md) | 统一 `worldStep`/`worldRun` 状态机、CPU 预言机、WebGPU/wgpu RK4 SVF + 扩散曲线渲染器 |
| **M5.1 —— v9.1 不变量** | `V91Invariants.lean` | [白皮书 v9.1 §6.1](whitepaper-v9.zh-CN.md) | 母线视图绑定（`+c/-c`、`T_L(c)/T_R(c)`）、`timeline_topo_invariant` 与 `single_sink_no_direct_carrier_rgb`（`v91_invariants.{rs,ts}`） |
| **迹一致性预言机** | `ExportTrace.lean` | [白皮书 v9.1 §6.1](whitepaper-v9.zh-CN.md) | Lean 4 导出的可执行 Golden Trace 与 1,000 步差分模糊测试预言机，校验 Rust ↔ TS 一致性 |

---

## 2. 确定性 CPU 预言机 + GPU 一致性加速

1. **CPU 预言机为字节级真值源**：
   - `WorldMachine` 状态机、`WarpDAG` 拓扑求值、定步长 de Casteljau / RK4 数学及规范序列化保持**零外部依赖**与跨平台字节确定性。
2. **GPU 加速路径（`wgpu` / WebGPU WGSL）**：
   - 在 GPU 执行 16 步 RK4 $SE(2)$ SVF 速度场 ODE 流、$16 \times 16$ 瓦片裁剪有理贝塞尔 SDF、双边扩散曲线与 `SceneTree` 合成（见 [RFC-002](specs/02-diffusion-render-and-warp-gpu.zh-CN.md)）。
   - 通过自动化 CPU/GPU 像素一致性门禁持续校准（延续 `crates/mo2d-legacy/` 验证成熟的校验范式）。
3. **净室增量脏区渲染**：
   - 仅借鉴公开文档描述的设计思想（瓦片级损伤追踪与单管线实例化 GPU 求值，严守 [`legal-risks.zh-CN.md`](legal-risks.zh-CN.md) GPL 隔离红线[^legal-risks]，零代码复制/衍生），通过 $64 \times 32$ 脏区瓦片追踪 `Op` / `SemanticDiff` 增量，实现空闲帧 0% 算力占用且局部重绘与全量渲染字节一致。

---

## 3. 双层验证与治理门禁

所有架构或运行时变更须通过四道正交门禁：
1. **Layer A —— Lean 4.14.0 构造性证明**：`lake -d formal build`（0 错误、0 警告、0 `sorryAx`、0 `Classical.choice`、0 自定义 `axiom`）。
2. **Layer B —— 连续数值反例门禁**：`verify/falsify_continuous.ts`（10,000 组弯折 RK4 SVF $\min\det(J) > 0$、$|dr/ds| < 1$ 管状包络校验、MVC 调和光滑性、有界误差 RBF 场折叠披露）。
3. **跨规格与一致性门禁**：`verify/check_spec_sync.ts`（拦截已废弃旧原语回流并校验单一真值 WGSL 同步）、`verify/test_trace_parity.ts`（Lean 4 ↔ Rust ↔ TS Golden Trace 与 1,000 步差分模糊测试）以及 `verify/test_cross_runtime_parity.ts`（Rust ↔ TS 规范 `.mo2d` SHA-256 逐字节一致性）。
4. **文档合规校验**：`python3 docs/check-okf.py`（0 errors、OKF v0.2 双语成对）。

---

## 4. 显式架构非目标

- **不包含通用有状态宿主脚本语言**：拒绝带隐藏全局副作用的命令式脚本插件；一切自动化走纯类型 `Matter` 模块或 `Capability::Driver` 的 `AssetOp` 端口脚本。
- **核心真值不吸纳重型后期滤镜**：辉光、高斯模糊、色散等滤镜严格作为核心几何与场景树之外的可选下游渲染扩展。
- **不存在隐藏的编辑器专用对象图与 UI 假骨骼**：所有控制柄、参考球、骨骼、相机视锥、多元宇宙时间轴轨道与一级 `FrameSelector` 帧选择器线均经由人机共享的 `Visualizable` 二维线条统一投影，彻底废除用 UI 假骨骼映射动作时间线的冗余设计。

---

## 5. Workspace 依赖拓扑与单帧确定性数据流

### 5.1 Workspace 与包依赖拓扑

```text
formal/Mo2dV9/  （Lean 4.14.0 构造性规范 + ExportTrace 预言机）
   ├──> crates/mo2d-core/   （零外部依赖 Rust 内核与 CPU 预言机；Cargo default-member）
   │       ├──> crates/mo2d-gpu/   （wgpu + pollster WGSL GPU 加速器）
   │       └──> crates/mo2d-wasm/  （零外部依赖 C-ABI WebAssembly 绑定）
   │                └──（经 wasm_core.ts 桥接 WASM C-ABI）──┐
   └──> packages/mo2d-ts/   （零 DOM 同构 TS 运行时）   <──┘
           └──> packages/studio-web/  （交互式共创舞台与造车/开车 UI）

shaders/  （单一真值 WGSL：v9_warp_tile_compute.wgsl、v9_diffusion_fragment.wgsl）
   └──> 由 crates/mo2d-gpu/ 消费，并经 check_spec_sync.ts 与 packages/mo2d-ts/ 对齐校验
```

*（独立归档的 Era 1 `crates/mo2d-legacy/` 已移出默认 Cargo workspace；已完成的 M0–M6 历史里程碑归档于 [`docs/archive/history/milestones-m0-m6.md`](archive/history/milestones-m0-m6.md)。）*

### 5.2 单帧确定性数据流

```text
WorldOp（人 / 代码 / AI）
  → WorldMachine（worldStep：Capability 鉴权、human_protected_safety、Coalesce → SemanticDiff）
  → WarpDAG + 16 步 RK4 SE(2) SVF ODE 流（Matter 求值、LawfulLens 与 BlendSpace 权重）
  → 16×16 瓦片裁剪 SDF 与双边扩散曲线（共边零缝隙 Face 填充 + Visualizable 二维控制线）
  → SceneTree 合成（clipFace、四态线性 BlendMode、64×32 增量脏区瓦片）
```
