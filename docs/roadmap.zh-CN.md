---
type: Design Document
title: "mo2d v9.0 路线图"
description: mo2d v9.0 工程演进路线图——从已完成的 Lean 4.14.0 构造性机证内核（formal/Mo2dV9/）与数值反例门禁，到 v9.0 Rust/WebGPU 运行时、扩散曲线与 RK4 渲染器、标准 Matter 库与人机共创工作台。
tags: [roadmap, v9.0, milestones, formal-verification, runtime, webgpu, zh-CN]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-20T15:18:13Z" }
sources:
  - id: whitepaper-v9
    resource: /whitepaper-v9.zh-CN.md
    title: "本 bundle:技术白皮书 v9.0"
  - id: architecture
    resource: /architecture.zh-CN.md
    title: "本 bundle:v9.0 系统架构"
---

[English](roadmap.md) | **简体中文**

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# mo2d v9.0 路线图

*（已完成的 Era 1 Rust v1 MVP / Phase B 历史里程碑已归档至 [`docs/archive/ecs-v1/mvp.zh-CN.md`](archive/ecs-v1/mvp.zh-CN.md) 与 [`engine/README.md`](../engine/README.md)。）*

---

## 里程碑 M0 —— 顶层宪法与构造性形式化内核（**已完成**）

- [x] 在 Lean 4.14.0 中完成 v8.1 SF 实机审计（`formal/Mo2d/WhitepaperAudit.lean`，检出 9 个结构性反例）。
- [x] 发布《[技术白皮书 v9.0](whitepaper-v9.zh-CN.md)》，确立五条正交公理。
- [x] 完成 `formal/Mo2dV9/` 五模块（`CurveComplex`、`SceneTree`、`MatterLens`、`CoCreateAndCaps`、`WorldMachine`）机证，实证 **0 `sorryAx`、0 `Classical.choice`、0 自定义 `axiom`**。
- [x] 落地 Layer B 连续数值反例门禁（`verify/falsify_continuous.ts`）与跨规格治理门禁（`verify/check_spec_sync.ts`）。
- [x] 完成全库 OKF v0.2 双语知识库收敛与重构（`docs/specs/` RFC-001..004、`architecture`、`file-format`、`glossary` 与 `archive/`）。

## 里程碑 M1 —— v9.0 确定性核心运行时（`WorldMachine` + `.mo2d/v9.0`）

- [ ] 在 Rust 零第三方依赖内核中 1:1 镜像 `formal/Mo2dV9/` 落地五模块 `WorldState` 与 `worldStep` CPU 预言机。
- [ ] 落地共享边原子切分（`splitEdge`）、降序多切合流、`Coalesce → SemanticDiff`、`human_protected_safety`、MVCC `Branch` 与 `Capability (Builder | Driver)` 权限守门。
- [ ] 落地 `.mo2d/v9.0` 目录工程与单文件 `--BLOBS--` 序列化器及加载期不变量校验门（[`file-format.zh-CN.md`](file-format.zh-CN.md)）。

## 里程碑 M2 —— 扩散曲线与 RK4 $SE(2)$ SVF GPU 渲染器

- [ ] 按 [RFC-002](specs/02-diffusion-render-and-warp-gpu.zh-CN.md) 实装 WGSL / `wgpu` 计算与片元管线：16 步 RK4 $SE(2)$ SVF `WarpDAG` 求值、$16 \times 16$ 瓦片裁剪有理贝塞尔 SDF、共边零缝隙 `Face` 填色、单遍渐变笔刷与双边扩散曲线。
- [ ] 实装 `SceneTree` 正交 `clipFace`、四态 `BlendMode` 与净室 $64 \times 32$ 增量脏区渲染，通过 CPU/GPU 像素一致性门禁。

## 里程碑 M3 —— 标准 `Matter` 库与开箱 `EncapsulatedAsset` 预置包

- [ ] 实装全部 7 个标准 `Matter` 模块（[RFC-003](specs/03-matter-library-and-blendspace.zh-CN.md)）：`SphereRigMatter`、`SkeletonMatter`、`Stage3DMatter`、`TimelineMatter`、`ParticleMatter`、`BitmapMatter` 及带检查点的可选有状态 `PhysicsStep`。
- [ ] 交付 8 套 `@std/*` 开箱 `EncapsulatedAsset` 预置资产（[`standard-library.zh-CN.md`](genesis-seed-world/standard-library.zh-CN.md)）及 `worldUpgrade_preserves_driver_script` 回归测试。

## 里程碑 M4 —— 人机往复共创舞台与造车/开车工作台

- [ ] 将实时 Web 舞台（`src/`）升级至原生 v9.0 `CurveComplex` + `SceneTree` + `Matter` + MVCC `Branch` 预览叠层。
- [ ] 开放 [RFC-004](specs/04-cocreate-diff-and-asset-protocol.zh-CN.md) 紧凑拓扑摘要、无损 `SemanticDiff` 协议与 `Builder` / `Driver` 双模式切换，打通人机往复共创、Live2D 级数字人与游戏资产交付闭环。
