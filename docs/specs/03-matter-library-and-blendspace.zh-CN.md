---
type: Design Document
title: "RFC-003 (v9.0)：标准 Matter 库、可复合 LawfulLens、大一统 BlendSpace 与开箱预置资产"
description: mo2d v9.0 公理三的底层规范——无形高维 Matter 标准库（SphereRig、Skeleton、Stage3D、Timeline、Particle、Bitmap 与诚实解耦的 PhysicsStep）、可复合双向 LawfulLens、统一 SimplexWeights BlendSpace、无环 WarpDAG 及 8 套 @std/* 标准 EncapsulatedAsset 预置资产。
tags: [rfc-003, v9.0, matter, lawful-lens, blend-space, simplex-weights, sphere-rig, skeleton, stage3d, timeline, physics-step, standard-library, encapsulated-asset, zh-CN]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-21T06:55:50Z" }
sources:
  - id: whitepaper-v9
    resource: /whitepaper-v9.zh-CN.md
    title: "本 bundle:技术白皮书 v9.0"
  - id: rfc-001
    resource: /specs/01-curve-complex-and-scene-layout.zh-CN.md
    title: "本 bundle:RFC-001 (v9.0)"
  - id: rfc-004
    resource: /specs/04-cocreate-diff-and-asset-protocol.zh-CN.md
    title: "本 bundle:RFC-004 (v9.0)"
---

[English](03-matter-library-and-blendspace.md) | **简体中文**

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# RFC-003 (v9.0)：标准 `Matter` 库、可复合 `LawfulLens` 与大一统 `BlendSpace`

**状态：** 生效规范（`v9.0`） | **形式化镜像：** `formal/Mo2dV9/{MatterLens,WorldMachine}.lean`[^whitepaper-v9][^rfc-001]

---

## 1. 可复合双向 `LawfulLens M V`（取代不存在的 $\Pi^\dagger$）

由于无形高维 `Matter` 状态 $M$ 的自由度严格高于其二维视觉控制线 $V$（$\dim(M) > \dim(V)$），数学上不存在通用逆映射 $\Pi^\dagger : V \to M$。mo2d v9.0 规定一切交互投影均通过 **`LawfulLens M V`** 建模：

- `get : M → V` 将 `Matter` 投射为画布上的二维控制线（`Visualizable`）。
- `put : M → V → M` 将拖拽后的二维控制值写回 $M$，并严格保留未被投射的正交自由度（如滚转角 `roll` 或骨长）。
- **三大回写律**（已在 `MatterLens.lean` 机证）：
  1. `GetPut`：$\mathsf{put}(m, \mathsf{get}(m)) = m$（只看不改零漂移）
  2. `PutGet`：$\mathsf{get}(\mathsf{put}(m, v)) = v$（拖到哪即看到哪）
  3. `PutPut`：$\mathsf{put}(\mathsf{put}(m, v_1), v_2) = \mathsf{put}(m, v_2)$（连续拖拽无历史残留）
- **层级复合（`LawfulLens.compose`）**：`Stage3DMatter → 角色绑定 → SphereRigMatter` 级联复合后依然严格满足三大回写律。

---

## 2. 大一统 `BlendSpace`：`SimplexWeights k` 与 `BlendDomain k`

连续姿态混合与离散拓扑切换统一收口于同一套类型安全的单纯形代数：

- **`SimplexWeights k`**：定点数权重 $w_i \in \mathbb{N}$，满足 $\sum_{i=0}^{k-1} w_i = 1000$。
- **`BlendDomain k`**：
  - **`.isomorphic (weights : SimplexWeights k)`**：拓扑相同的关键姿态（3D 头部转向锚点、表情渐变、PSD 姿态修正）允许在单纯形内连续凸组合。
  - **`.heteromorphic (active : Fin k)`**：拓扑迥异的资产（正反翻面、互斥多套骨架热切、Live2D 离散手势/口型切换）在类型层面锁定为 **`oneHotSimplex active`**，杜绝跨拓扑非法插值。
- **100% 精确锚点复现（`anchor_reproduction_exact`）**：在任意手绘锚点处，求值结果与原稿比特级完全一致，零平滑模糊。

---

## 3. 无环 `WarpDAG`

所有 `Matter` 驱动体在 `WarpDAG` 中显式声明有向依赖边 `(src_matter -> dst_target)`：
- 强制保证**任意长度 $k \ge 1$ 有向环不可能存在**（`WorldMachine.lean` 之 `warpDag_no_cycle`）。
- 单遍拓扑序确定性求值，并将所有连续空间变形统一下沉至 16 步 RK4 $SE(2)$ SVF 速度场 ODE 流（见 RFC-002）。

---

## 4. 标准 `Matter` 库

mo2d v9.0 提供七个正交的标准 `Matter` 模块（并显式排除通用有状态宿主脚本语言）：

| `Matter` 模块 | 状态与 `LawfulLens` | 视觉投影（`Visualizable`） | 核心不变量 |
|---|---|---|---|
| **`SphereRigMatter`** | `(yaw, pitch, roll)` + `BlendDomain` 关键姿态；`sphereLens` 投射 `(yaw, pitch)` 并保留 `roll` | 路米斯经纬参考球与二维操纵环 | $360^\circ$/全向 2.5D 转头与躯干转向；100% 精确锚点复现 |
| **`SkeletonMatter`** | 关节角、骨长、胶囊引力半径、`activeVariant : Fin n`；`skeletonAnglesLens`、`skeletonVariantLens` | 骨骼线段与胶囊权重包络圈 | `.heteromorphic` 互斥多骨架热切换；RK4 SVF 消除糖果纸折瘪 |
| **`Stage3DMatter`** | 3D 相机 `(pos, target, fovY, zNear, focusDist)` + 纯 2D 图层深度 `layerZ`；`stage3DCamPosLens` | 视锥体线与视差深度导轨 | **`projectPositiveWeight_exact`**：当 `zNear < layerZ` 时，透视单应变换严格保持 `PosWeight > 0` 与有理贝塞尔闭合；可与 `SphereRigMatter` 联动 |
| **`TimelineMatter`** | 基于规范 `Tick` 的参数化关键帧与缓动求值器；`timelineScrubLens` | 画布时间基准线与播放头 | 动画创作模式 **$O(1)$ 随机拖拽预览**；游戏交互模式确定性动作片段播放 |
| **`ParticleMatter`** | 显式随机种子的定容确定性粒子池 | 发射器方向与散射锥参考线 | 严格位于 `Op` 撤销/事务日志之外，零历史膨胀 |
| **`BitmapMatter`** | 绑定至 `Face`（`FillStyle.matterTexture`）的只读外部图像/PSD 字节块 | UV 锚定参考框线 | 复用 `WarpDAG` SVF 流平滑变形；输出像素为文件字节的纯函数 |
| **有状态 `PhysicsStep`** *（可选）* | 发丝/衣摆次级韦尔莱惯性与碰撞求解 | 力场流线与钉选锚点 | **与 $O(1)$ 时间轴拖拽诚实解耦**：拖拽预览通过确定性关键帧检查点或烘焙缓存重放，绝不伪称耗散物理可逆 |

---

## 5. 标准 `EncapsulatedAsset` 开箱预置资产库（`@std/*`）

以下每项规范预置均以标准 **`EncapsulatedAsset`** 封装，严格分离私有 `CurveComplex` + `Matter` 内部图（`Capability::Builder`）与稳定强类型 **`PublicInterface`** 公开端口（`Capability::Driver`）[^rfc-004]：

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

### 升级与安全契约
造车者（`Capability::Builder`）可随时重绘任一 `@std/*` 资产的内部 `CurveComplex` 画风或升级 `WarpDAG` 发布 `v2`。依据机证定理 `worldUpgrade_preserves_driver_script`，只要上述 `PublicInterface` 端口表保持向后兼容，所有既有开车者（`Driver`）的时间轴、游戏逻辑与 AI 演出指令均保证零报错无缝运行。
