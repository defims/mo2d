---
type: Reference
title: "mo2d v9.0 标准 EncapsulatedAsset 与 Matter 预置资产库"
description: 与《技术白皮书 v9.0》严格对齐的开箱即用标准预置库——示范共边扩散曲线、SphereRigMatter、SkeletonMatter 多骨架热切换、Stage3DMatter 2.5D 相机、TimelineMatter、BitmapMatter 及造车/开车 PublicInterface 封装。
tags: [genesis-seed-world, v9.0, standard-library, encapsulated-asset, matter, blend-space, builder-driver, zh-CN]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-20T15:18:13Z" }
sources:
  - id: whitepaper-v9
    resource: /whitepaper-v9.zh-CN.md
    title: "本 bundle:技术白皮书 v9.0"
  - id: rfc-003
    resource: /specs/03-matter-library-and-blendspace.zh-CN.md
    title: "本 bundle:RFC-003 (v9.0)"
  - id: rfc-004
    resource: /specs/04-cocreate-diff-and-asset-protocol.zh-CN.md
    title: "本 bundle:RFC-004 (v9.0)"
---

[English](standard-library.md) | **简体中文**

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# mo2d v9.0 标准 `EncapsulatedAsset` 与 `Matter` 预置资产库

以下每项开箱预置均以标准 **`EncapsulatedAsset`** 封装，严格分离私有 `CurveComplex` + `Matter` 内部图（`Capability::Builder`）与稳定强类型 **`PublicInterface`** 公开端口（`Capability::Driver`）[^whitepaper-v9][^rfc-003][^rfc-004]。

| 预置资产 ID | 底层 `Matter` / 公理 | 公开 `PublicInterface`（`Driver` 端口） | 示范的 v9.0 核心能力 |
|---|---|---|---|
| `@std/portrait_diffusion_canvas` | `CurveComplex`（`HalfEdge` + `BilateralColor`）+ `SceneTree` | `shading.softness`、`shadow.opacity` | 共边零缝隙赛璐璐/厚涂扩散曲线着色、`Multiply` 阴影层与正交 `clipFace` 裁剪 |
| `@std/avatar_sphere_head` | `SphereRigMatter` + `.isomorphic` `SimplexWeights` | `head.yaw`、`head.pitch`、`head.roll`、`mouth.open`、`blink.left`、`blink.right` | 路米斯经纬视觉控制线（`sphereLens`）、100% 比特精确手绘锚点复现（`anchor_reproduction_exact`） |
| `@std/character_multiskeleton` | `SkeletonMatter` + `.heteromorphic` `BlendDomain` + `WarpDAG` | `arm.ik_x`、`arm.ik_y`、`body.pose_variant`（`Fin 3`：正面 / 四分之三 / 侧面） | `.heteromorphic` 互斥多骨架热切换（`oneHotSimplex`）+ 16 步 RK4 $SE(2)$ SVF 零糖果纸弯折 |
| `@std/stage3d_parallax_camera` | `Stage3DMatter` 与 `SphereRigMatter` 级联复合 | `cam.x`、`cam.y`、`cam.z`、`cam.fov`、`cam.focus_dist` | 3D 相机驱动纯 2D 图层，满足近平面保正闭合（`projectPositiveWeight_exact`）与 `LawfulLens.compose` 级联 |
| `@std/timeline_clip_rig` | `TimelineMatter` | `timeline.tick`、`clip.active`（`Fin k`） | 动画创作模式 $O(1)$ 随机拖拽预览；游戏交互模式确定性动作片段切换 |
| `@std/bitmap_warp_card` | `BitmapMatter` + `WarpDAG` | `warp.bend`、`warp.twist`、`opacity` | 绑定至封闭面的只读 PSD/PNG 纹理（`FillStyle.matterTexture`），经统一 RK4 SVF 算子无撕裂变形 |
| `@std/particle_fx_emitter` | `ParticleMatter` | `emit.rate`、`emit.angle`、`emit.seed` | 显式种子定容火花/花瓣粒子池，完全位于 `Op` 撤销日志之外 |
| `@std/hair_ribbon_physics` | `SkeletonMatter` + 可选有状态 `PhysicsStep` | `wind.x`、`wind.y`、`sim.damping`、`sim.bake_checkpoint` | 将有状态发丝/衣摆次级物理与 $O(1)$ 时间轴拖拽诚实解耦，经检查点或烘焙确定性重放 |

---

## 升级与安全契约

造车者（`Capability::Builder`）可随时重绘任一 `@std/*` 资产的内部 `CurveComplex` 画风或升级 `WarpDAG` 发布 `v2`。依据机证定理 `worldUpgrade_preserves_driver_script`，只要上述 `PublicInterface` 端口表保持向后兼容，所有既有开车者（`Driver`）的时间轴、游戏逻辑与 AI 演出指令均保证零报错无缝运行。
