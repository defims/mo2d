---
type: Design Document
title: "mo2d v9.1 系统架构与演进路线图"
description: 从 Lean 4.14.0 形式化内核（formal/Mo2dV9/）到确定性 CPU 预言机 + WebGPU/wgpu 渲染器的端到端运行时架构，涵盖 7 个形式化模块拓扑（5 大公理 + V91Invariants + ExportTrace）、带稀疏 Track<τ> 关键帧的多元宇宙 ActionTimeline 与一级 FrameSelector 线、三域分形语义缩放舞台交互、增量脏区渲染、双层验证门禁、显式非目标与 M0–M6 工程里程碑。
tags: [architecture, roadmap, milestones, v9.1, formal-to-runtime, cpu-oracle, wgpu, damage-rendering, verification, action-timeline, frame-selector, sparse-track, semantic-zoom, zh-CN]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-25T15:11:37Z" }
sources:
  - id: whitepaper-v9
    resource: /whitepaper-v9.zh-CN.md
    title: "本 bundle:技术白皮书 v9.1"
  - id: rfc-001
    resource: /specs/01-curve-complex-and-scene-layout.zh-CN.md
    title: "本 bundle:RFC-001 (v9.0)"
  - id: rfc-002
    resource: /specs/02-diffusion-render-and-warp-gpu.zh-CN.md
    title: "本 bundle:RFC-002 (v9.0)"
  - id: rfc-003
    resource: /specs/03-matter-library-and-blendspace.zh-CN.md
    title: "本 bundle:RFC-003 (v9.1)"
  - id: legal-risks
    resource: /legal-risks.zh-CN.md
    title: "本 bundle:法律风险登记表"
---

[English](architecture.md) | **简体中文**

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# mo2d v9.1 系统架构与演进路线图

mo2d v9.1 采用**“规范先行、双层机证”的运行时架构**[^whitepaper-v9]：所有离散代数、拓扑、协同与封装不变量先在 Lean 4.14.0（`formal/Mo2dV9/`）中完成 100% 构造性机证，运行时再以 1:1 正交模块拓扑落地为“确定性 CPU 预言机 + 像素一致性验证 GPU 加速器”。

*（对应 `crates/mo2d-legacy/` Rust v1 原型的第一代自举 ECS / L0–L4 架构文档已归档至 [`docs/archive/ecs-v1/`](archive/index.zh-CN.md)。）*

---

## 1. 形式化到运行时的 1:1 模块拓扑

| 分层 / 模块 | Lean 4 规格（`formal/Mo2dV9/`） | 工程规范 | 运行时职责 |
|---|---|---|---|
| **M1 —— 几何真值** | `CurveComplex.lean` | [RFC-001](specs/01-curve-complex-and-scene-layout.zh-CN.md) | 纯 2D `(V, E, F)` 内存池、静态 `PosWeight > 0`、`BilateralColor`、共边 `HalfEdge` 面、原子 `splitEdge` |
| **M2 —— 合成场景树** | `SceneTree.lean` | [RFC-001](specs/01-curve-complex-and-scene-layout.zh-CN.md) | 归纳无环 `SceneNode`（零空间变换，原生 `assetRef` 叶子/分支作用域）、正交 `clipFace`、四态 `BlendMode`、`Visualizable` 线条投影 |
| **M3 —— 驱动体与变形** | `MatterLens.lean` | [RFC-003](specs/03-matter-library-and-blendspace.zh-CN.md) | 标准 `Matter` 库（`SphereRig`/`Skeleton`/`Stage3D`/带稀疏 `Track<τ>` 关键帧的多元宇宙 `ActionTimeline` + 多槽位一级 `FrameSelector` 线/`Particle`/`Bitmap` 及解耦的 `PhysicsStep`）、可复合 `LawfulLens`、刚体 $SO(3)$ 载波 $\oplus$ 协变艺术残差、`BlendSpace`、无环 `WarpDAG` |
| **M4 —— 共创与能力隔离** | `CoCreateAndCaps.lean` | [RFC-004](specs/04-cocreate-diff-and-asset-protocol.zh-CN.md) | 三元 `Op`（含关键帧级 `Track<τ>` 编辑）、`Coalesce → SemanticDiff`、不相交自动 Rebase、`human_protected_safety`、MVCC `Branch`、`EncapsulatedAsset`（`Builder`/`Driver`）、三域分形语义缩放舞台模型 |
| **M5 —— 统一世界与渲染** | `WorldMachine.lean` | [RFC-002](specs/02-diffusion-render-and-warp-gpu.zh-CN.md) | 统一 `worldStep`/`worldRun` 状态机、CPU 预言机、WebGPU/wgpu RK4 SVF + 扩散曲线渲染器 |
| **M5.1 —— v9.1 不变量** | `V91Invariants.lean` | [白皮书 v9.1 §6.4](whitepaper-v9.zh-CN.md) | 母线视图绑定（`+c/-c`、`T_L(c)/T_R(c)`）、`timeline_topo_invariant` 与 `single_sink_no_direct_carrier_rgb`（`v91_invariants.{rs,ts}`） |
| **迹一致性预言机** | `ExportTrace.lean` | [白皮书 v9.1 §6.1](whitepaper-v9.zh-CN.md) | Lean 4 导出的可执行 Golden Trace 与 1,000 步差分模糊测试预言机，校验 Rust ↔ TS 一致性 |

---

## 2. 确定性 CPU 预言机 + GPU 一致性加速

1. **CPU 预言机为字节级真值源**：
   - `WorldMachine` 状态机、`WarpDAG` 拓扑求值、定步长 de Casteljau / RK4 数学及规范序列化保持**零外部依赖**与跨平台字节确定性。
2. **GPU 加速路径（`wgpu` / WebGPU WGSL）**：
   - 在 GPU 执行 16 步 RK4 $SE(2)$ SVF 速度场 ODE 流、$16 \times 16$ 瓦片裁剪有理贝塞尔 SDF、双边扩散曲线与 `SceneTree` 合成（见 [RFC-002](specs/02-diffusion-render-and-warp-gpu.zh-CN.md)）。
   - 通过自动化 CPU/GPU 像素一致性门禁持续校准（延续 `crates/mo2d-legacy/` 验证成熟的校验范式）。
3. **净室增量脏区渲染（§3.1 设计思想）**：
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

## 5. 演进路线图（M0–M6）

*（已完成的 Era 1 Rust v1 MVP / Phase B 历史里程碑已归档至 [`docs/archive/ecs-v1/mvp.md`](archive/ecs-v1/mvp.md) 与 [`crates/mo2d-legacy/README.md`](../crates/mo2d-legacy/README.md)。）*

### 里程碑 M0 —— 顶层宪法与构造性形式化内核（**已完成**）

- [x] 在 Lean 4.14.0 中完成 v8.1 SF 实机审计（历史 `WhitepaperAudit.lean` 留存于 Git 历史，检出 9 个结构性反例）。
- [x] 发布《[技术白皮书 v9.0](whitepaper-v9.zh-CN.md)》，确立五条正交公理。
- [x] 完成 `formal/Mo2dV9/` 6 个证明模块（`CurveComplex`、`SceneTree`、`MatterLens`、`CoCreateAndCaps`、`WorldMachine` 及 v9.1 §6.4 `V91Invariants`）与 `ExportTrace.lean` 机证，实证 **0 `sorryAx`、0 `Classical.choice`、0 自定义 `axiom`**。
- [x] 落地 Layer B 连续数值反例门禁（`verify/falsify_continuous.ts`）与跨规格治理门禁（`verify/check_spec_sync.ts`）。
- [x] 完成全库 OKF v0.2 双语知识库收敛与精简（`docs/specs/` RFC-001..004、`architecture`、`file-format`、`overview`、`glossary`、`research/` 与 `archive/`）。

### 里程碑 M1 —— v9.0 确定性核心运行时（`WorldMachine` + `.mo2d/v9.0`）（**已完成**）

- [x] 在 Rust 零第三方依赖内核（`crates/mo2d-core/`）与同构 TypeScript（`packages/mo2d-ts/`）中 1:1 镜像 `formal/Mo2dV9/` 落地五模块 `WorldState` 与 `worldStep` CPU 预言机。
- [x] 落地共享边原子切分（`splitEdge`）、降序多切合流、`Coalesce → SemanticDiff`、`human_protected_safety`、MVCC `Branch` 与 `Capability (Builder | Driver)` 权限守门（`crates/mo2d-core/tests/gate_v9_world_machine.rs`、`verify/test_v9_runtime.ts`）。
- [x] 落地 `.mo2d/v9.0` 目录工程与单文件 `--BLOBS--` 序列化器及加载期不变量校验门（[`file-format.zh-CN.md`](file-format.zh-CN.md)）。

### 里程碑 M2 —— 扩散曲线与 RK4 $SE(2)$ SVF GPU 渲染器（**已完成**）

- [x] 按 [RFC-002](specs/02-diffusion-render-and-warp-gpu.zh-CN.md) 实装 WGSL / `wgpu` 计算与片元管线：16 步 RK4 $SE(2)$ SVF `WarpDAG` 求值（及 $>16$ 控制柄时的 $32 \times 32$ 有界误差位移网格缓存）、$16 \times 16$ 瓦片裁剪有理贝塞尔 SDF（含 $|dr/ds| \ge 1$ 管状包络钳位）、共边零缝隙 `Face` 填色、单遍渐变笔刷、双边 MVC 扩散曲线与逆流 `MatterTexture`（`crates/mo2d-core/src/render_v9.rs`、`crates/mo2d-gpu/src/gpu_v9.rs`、`packages/mo2d-ts/src/{render_v9,wgsl_v9}.ts`）。
- [x] 实装 `SceneTree` 正交 `clipFace`、线性预乘四态 `BlendMode` 与净室 $64 \times 32$ 增量脏区渲染（空闲帧 0% 算力、局部重绘字节全等），通过 CPU/GPU 像素一致性门禁（`crates/mo2d-gpu/tests/gate_v9_render_m2.rs`、`verify/test_v9_render_m2.ts`）。

### 里程碑 M3 —— 标准 `Matter` 库与开箱 `EncapsulatedAsset` 预置包（**已完成**）

- [x] 实装全部 7 个标准 `Matter` 模块（`SphereRig`/`Skeleton`/`Stage3D`/`Timeline`/`Particle`/`Bitmap` 及显式解耦的有状态 `PhysicsStep` 检查点重放）、`Visualizable` 二维控制线投影与 8 套 `@std/*` 开箱 `EncapsulatedAsset` 预置资产（[RFC-003](specs/03-matter-library-and-blendspace.zh-CN.md)），并配套全 8 套资产的 `worldUpgrade_preserves_driver_script` v1 → v2 自动化回归门禁（`crates/mo2d-core/src/std_library.rs`、`packages/mo2d-ts/src/std_library.ts`、`crates/mo2d-core/tests/gate_v9_std_library_m3.rs`、`verify/test_v9_std_library_m3.ts`）。

### 里程碑 M4 —— 人机往复共创舞台与造车/开车工作台（**已完成**）

- [x] 将实时 Web 舞台（`packages/studio-web/public/index.html`、`packages/studio-web/src/app.ts`、`packages/mo2d-ts/src/stage_controller.ts`）升级至原生 v9.0 `CurveComplex` + `SceneTree` + `Matter`（`Visualizable` 2D 引导线）+ MVCC `Branch` 候选预览叠层，支持交互式 GPU 加速 Canvas2D 渲染与 M2 `DamageRenderer64x32` 确定性一致性验证。
- [x] 开放 [RFC-004](specs/04-cocreate-diff-and-asset-protocol.zh-CN.md) 紧凑拓扑摘要、无损 `SemanticDiff` 折叠流、`human_protected_safety` 与 `topoEpoch` 受检合并沙箱、实时 v1 → v2 美术升级、`.mo2d/v9.0` 规范导出与初始 `Builder` / `Driver` 切换（已在 M6 由 `SceneTree` 结构作用域替代：外部引用叶子不可下钻、自有资产仅编辑当前节点），并配套端到端验收门禁（`verify/test_v9_stage_m4.ts`）。

### 里程碑 M5 —— v9.1 多元宇宙动作时间线与双帧选择器 180° 球面融合（**已完成**）

- [x] 扩展 `formal/Mo2dV9/MatterLens.lean` 构造性定义 `ActionTimeline`、`FrameSelector`、`frameSelectorLens`、`evalWeightedDelta` 与 `evalSphereDualSelector`（新增 4 条纯构造性定理：`evalWeightedDelta_zero_weight`、`evalWeightedDelta_full_weight`、`sphereDualSelector_axis_exact`、`sphereDualSelector_commute`）。
- [x] 在 Rust（`crates/mo2d-core/`）与 TypeScript（`packages/mo2d-ts/`）双端 1:1 落地 `ActionTimelineMatter`、`FrameSelectorMatter`、`sphereToDualSelectors`（含 $\cos\phi$ 极点防过冲与 45° 斜角修正权重）、跨时间线无环校验与 `.mo2d` 规范序列化，同时保持对 v9.0 的 100% 向后兼容。
- [x] 重构 `@std/avatar_sphere_head`（零 UI 假骨骼、水平/垂直双 `FrameSelector` 结合 `SphereRigMatter`）、`@std/timeline_clip_rig`（默认主宇宙 + 分叉子动作 + `FrameSelector`）、旗舰 `showcase/live2d_avatar` 与 Web 舞台交互式帧选择器线与多元宇宙面板，并补齐 Rust 与 TS v9.1 验收门禁。

### 里程碑 M6 —— 稀疏 `Track<τ>` 关键帧、关键帧保护与三域分形语义缩放舞台（**已完成**）

- [x] 重构 RFC-003 §2.5、RFC-004 §5、白皮书 v9.1（§1.2、§4.2）、术语表、RFC-001 §4 与 `.mo2d` 文件格式规范，形式化稀疏 `Track<τ>` 关键帧（连续 `.isomorphic` 贝塞尔 vs 离散 `.heteromorphic` 阶跃如 `SceneNode.visible`）、关键帧级 `(timelineId, targetAddress, tick)` 保护、`ActionTimeline` 三级展开与三域分形语义缩放交互。
- [x] 扩展 `formal/Mo2dV9/{MatterLens,CoCreateAndCaps}.lean`，补齐构造性 `SparseTrack` 不变量（`.heteromorphic => Step` 静态锁定、关键帧精确锚点求值与关键帧级 `human_protected_safety` 证明）。
- [x] 在 Rust（`crates/mo2d-core/`）与 TypeScript（`packages/mo2d-ts/`）双端镜像落地 `SparseTrack` 存储/求值、关键帧级 `WorldOp` / `humanProtectedKeyframes` 与确定性 `.mo2d` 序列化。
- [x] 在 `StageControllerV9` 与 `packages/studio-web/` 实装画布优先的三域分形语义缩放（结构作用域即能力：外部引用叶子只读不可下钻、自有资产双击下钻 / `Esc` 退层且仅编辑当前节点，零人工封口按钮）与 `ActionTimeline` 三级展开（Level 0 一维线轨 → Level 1 稀疏轨道摄影表 → Level 2 二维贝塞尔缓动曲线 / 离散阶跃条），并配套全栈运行时与舞台验收门禁（`verify/test_v9_runtime.ts`、`verify/test_v9_stage_m4.ts`、`crates/mo2d-core/tests/gate_v9_world_machine.rs`）。
