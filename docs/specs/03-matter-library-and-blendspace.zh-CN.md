---
type: Design Document
title: "RFC-003 (v9.1)：标准 Matter 库、可复合 LawfulLens、多元宇宙动作时间线、帧选择器线、大一统 BlendSpace 与开箱预置资产"
description: mo2d v9.1 公理三的底层规范——无形高维 Matter 标准库（多元宇宙 ActionTimeline 与一级 FrameSelector 线、SphereRig 双选择器 180° 转头融合、Skeleton、Stage3D、Particle、Bitmap 与诚实解耦的 PhysicsStep）、可复合双向 LawfulLens、统一 SimplexWeights BlendSpace、无环 WarpDAG 及 8 套 @std/* 标准 EncapsulatedAsset 预置资产。
tags: [rfc-003, v9.1, v9.0, matter, lawful-lens, blend-space, simplex-weights, sphere-rig, sphere-fusion, skeleton, stage3d, timeline, multiverse-timeline, frame-selector, physics-step, standard-library, encapsulated-asset, zh-CN]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-23T06:06:04Z" }
sources:
  - id: whitepaper-v9
    resource: /whitepaper-v9.zh-CN.md
    title: "本 bundle:技术白皮书 v9.1"
  - id: rfc-001
    resource: /specs/01-curve-complex-and-scene-layout.zh-CN.md
    title: "本 bundle:RFC-001 (v9.0)"
  - id: rfc-004
    resource: /specs/04-cocreate-diff-and-asset-protocol.zh-CN.md
    title: "本 bundle:RFC-004 (v9.0)"
---

[English](03-matter-library-and-blendspace.md) | **简体中文**

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# RFC-003 (v9.1)：标准 `Matter` 库、多元宇宙 `ActionTimeline`、帧选择器线与大一统 `BlendSpace`

**状态：** 生效规范（`v9.1`） | **形式化镜像：** `formal/Mo2dV9/{MatterLens,WorldMachine}.lean`[^whitepaper-v9][^rfc-001]

---

## 1. 可复合双向 `LawfulLens M V`（取代不存在的 $\Pi^\dagger$）

由于无形高维 `Matter` 状态 $M$ 的自由度严格高于其二维视觉控制线 $V$（$\dim(M) > \dim(V)$），数学上不存在通用逆映射 $\Pi^\dagger : V \to M$。mo2d 规定一切交互投影均通过 **`LawfulLens M V`** 建模：

- `get : M → V` 将 `Matter` 投射为画布上的二维控制线（`Visualizable`）。
- `put : M → V → M` 将拖拽后的二维控制值写回 $M$，并严格保留未被投射的正交自由度（如滚转角 `roll`、骨长或选择器区间边界）。
- **三大回写律**（已在 `MatterLens.lean` 机证）：
  1. `GetPut`：$\mathsf{put}(m, \mathsf{get}(m)) = m$（只看不改零漂移）
  2. `PutGet`：$\mathsf{get}(\mathsf{put}(m, v)) = v$（拖到哪即看到哪）
  3. `PutPut`：$\mathsf{put}(\mathsf{put}(m, v_1), v_2) = \mathsf{put}(m, v_2)$（连续拖拽无历史残留）
- **层级复合（`LawfulLens.compose`）**：`Stage3DMatter → 角色绑定 → SphereRigMatter → FrameSelector` 级联复合后依然严格满足三大回写律。

---

## 2. 多元宇宙 `ActionTimeline`、一级帧选择器线（`FrameSelector`）与 3D 球形双选择器融合

### 2.1 时间即分叉的多元宇宙（`ActionTimeline`）
- **单一时间原语**：所有动作片段、姿态扫掠、分镜镜头，**乃至主时间线本身**，统一为同一个类型 `ActionTimeline`（`id`、`parentOrigin : Option (TimelineId × Nat)`、`isMainDefault : Bool`、`duration`、`looping`、`topoEpoch`），均从共享的 0 帧基准宇宙（$\mathcal{W}_0$）或父时间线分叉点生长而出。
- **主时间线 = 默认全局动作**：主时间线（`isMainDefault = true`）不享有任何特权容器，只是默认将帧选择器绑定至全局播放时钟（`frameTick = t`、`weight = 1000`）的根动作。
- **递归嵌套与无环护栏**：任意 `ActionTimeline` 均可对驱动其他 `ActionTimeline` 的 `FrameSelector` 打关键帧（动作驱动动作、总片复用分镜）。所有跨时间线引用边均登记至 `WarpDAG`（`warpDag_no_cycle`），从静态层面杜绝时间闭环。
- **与公理 4 MVCC `Branch` 的结构对偶**：MVCC `Branch` 执行持久化三路合入；多元宇宙 `ActionTimeline` 执行**非破坏性实时加权叠加**。

### 2.2 一级帧选择器线（`FrameSelector`）——零假骨骼中介
- **`FrameSelector`**：一级二维视觉控制线（`Visualizable` + **`frameSelectorLens : LawfulLens FrameSelector (Nat × Nat)`**），直接投影并回写目标 `ActionTimeline` 的 `(frameTick, weight)`，同时严格守恒 `[minTick, maxTick]` 与 `targetTimeline`。
- **零假骨骼污染**：无需向解剖学 `SkeletonMatter` 插入任何 UI 拨盘假骨骼来映射时间线；解剖骨骼角度仅在物理需要时作为输入源之一驱动帧选择器。
- **加权相对差值求值（`evalWeightedDelta`）**：
  $$P = P_0 + \sum_i \frac{w_i}{1000}\,\Delta_i(t_i), \qquad \Delta_i(t_i) = P_i(t_i) - P_0$$
  `MatterLens.lean` 机证不变量：`evalWeightedDelta_zero_weight`（权重 $w = 0$ 的休眠分支对 0 帧零扰动）与 `evalWeightedDelta_full_weight`（满权重 $w = 1000$ 时 100% 比特精确复现 `restVal + delta`）。

### 2.3 正交双选择器线 + `SphereRigMatter` → 180° 自由转头
- 从 0 帧（$P_0$）分叉出两条正交 `ActionTimeline`：水平转头动作 $A_H$（左 $\leftrightarrow$ 正 $\leftrightarrow$ 右）映射至帧选择器 $S_H$，垂直俯仰动作 $A_V$（下 $\leftrightarrow$ 正 $\leftrightarrow$ 上）映射至帧选择器 $S_V$。
- 将 $S_H$ 与 $S_V$ 绑定至 `SphereRigMatter` 球面经纬度 $(\theta, \phi)$，按 **`evalSphereDualSelector`** 融合：
  $$P(\theta, \phi) = P_0 + \frac{w_H(\theta,\phi)}{1000}\,\Delta_H\big(t_H(\theta)\big) + \frac{w_V(\theta,\phi)}{1000}\,\Delta_V\big(t_V(\phi)\big) + \sum_k \frac{w_k(\theta,\phi)}{1000}\,\Delta_k^{\text{corr}}$$
  其中 3D 球面纬圈收缩（$w_H \propto \cos\phi$）自然抑制极点过冲，相对差值加权避免 45° 斜角向正面缩水，画师在斜角直接手修的细节自动沉淀为局部修正锚点 $\Delta_k^{\text{corr}}$（主轴恒为 0）。
- **机证不变量**：`sphereDualSelector_axis_exact`（0 帧、水平赤道与垂直子午线 100% 比特精确复现原稿）与 `sphereDualSelector_commute`（水平/垂直融合严格满足交换律）。
- **全 360° 扩展**：将 $A_H$ 设为 `looping = true` 的闭合循环圆（$S^1$：`-180° ≡ +180°`），在 `±90°` 侧面线通过 `.heteromorphic` 接力前后半球几何，并按 `Stage3DMatter` 的 3D 相机深度 $z_{\text{cam}}$ 重排 `SceneTree` 遮挡顺序，即可零新增原语实现完整 360° 绕转。

### 2.4 时间线规划经验：同线合并与拆线正交准则
由于每个 `FrameSelector` 在单条 `ActionTimeline` 上每次只能采样一个连续游标 `(frameTick, weight)`，而多条时间线之间通过阿贝尔加权相对差值求和（`evalWeightedDelta`）叠加，规划“哪些放一条线、哪些必须拆线”可浓缩为一句话：**对立归一线，并发拆多线；连续走流形，异构切独热；复合靠驱动，惯性归物理。**

1. **两条黄金判据（合 vs. 拆）**：
   - **并发测试（Co-occurrence Test）**：*两个状态有没有可能同时出现（哪怕各占 50%）？* 若可能（如转头与抬头、微笑与眨眼、呼吸与说话），**必须**拆成平行时间线叠加。
   - **滑动测试（Scrub-Path Test）**：*游标从姿态 A 匀速滑到姿态 B，中间经过的每一帧是不是物理/解剖上的必经路径？* 若是（如左转 90° → 正面 0° → 右转 90°），应归于同一条线；若不是（如闭唇 `M` → 圆唇 `O` 中间横穿展唇 `I`），说明它本质是更高维流形或离散集合，不能拍扁塞进同一条 1D 轨道。
2. **应该放在同一条时间线（3 类场景）**：
   - **同一自由度的正反双极或闭合圆周（区间 `[-1, 1]` 或圆 $S^1$）**：如 `左转 ↔ 正面(0帧) ↔ 右转`（或闭合 `HeadTurn_360`）、`低头 ↔ 平视 ↔ 抬头`、`嘴角下撇 ↔ 自然 ↔ 上扬`、`撮圆唇(U) ↔ 自然 ↔ 展唇(I)`。把对立两极拆成两条线会导致同时激活时自相抵消或撕裂，并破坏过零点切线连续性。
   - **强因果时序相位链**：前后顺序不可颠倒的运动周期（如 `蓄力下蹲 → 起跳 → 滞空 → 落地缓冲`、`Walk_Cycle` 或分镜叙事）。
   - **共享同一连续参数的同轴异构接力**：如 360° 转头在 `±90°` 侧面线经 `.heteromorphic` 切换正脸五官与后脑勺/后领，二者共享同一个方位角参数 $\theta \in S^1$，属于同一条循环时间线上的分段接力。
3. **绝对不能放在同一条时间线（4 条红线）**：
   - **禁止把可并发的独立器官/情绪绑死在同一轨**：将 `微笑 / 惊讶 / 傲娇 / 眨眼` 塞进同一条 `Expression_Set` 会造成互斥锁死（无法同时微笑和眨眼），且组合需求会膨胀为 $N \times M$ 个姿态，而拆开后仅需 $N + M$ 条正交线。
   - **禁止把 2D/多维连续空间拍扁成“1D 精灵图拼盘”**：将 `M / A / I / U / E / O` 按刻度 `0..1000` 排在单条轨上，不相邻音素切换（如 `A → O`）会鬼畜横穿无关音素。连续元音空间应拆为 **2 条正交单线**（`Jaw_Open` 颌张合 + `Lip_Shape` 唇圆展）；无中间态的离散集合（手势、多套骨架）则直接走 `.heteromorphic`（`oneHotSimplex`）。
   - **禁止把斜角交叉修正混写进单轴主线或 0 帧**：在 45° 斜看时直接改写 0 帧或水平转头线会破坏 `sphereDualSelector_axis_exact`；斜角残差必须单独沉淀为局部修正锚点 $\Delta_k^{\text{corr}}$（主轴上恒为 0）。
   - **禁止把依赖速度/历史动量的次级物理画死在姿态线里**：姿态时间线只知位置 $\theta$、不知速度 $\dot{\theta}$，反向回转时会穿帮；发丝/衣摆惯性与回弹一律交给 `PhysicsStepMatter`。
4. **五步标准资产规划清单**：
   1. **锚定 0 帧（$\mathcal{W}_0$）**：选定绝对中性对称态作为唯一基准 `CurveComplex`。
   2. **拆底层原子基底线**：按解剖/物理正交自由度建 1D 连续 `ActionTimeline`（`parentOrigin: [Main, 0]`）。
   3. **标异构切点与斜角修正**：明确 `topoEpoch`/显隐跳变的 `.heteromorphic` 边界，并隔离 45° 局部残差 $\Delta_k^{\text{corr}}$。
   4. **建上层复合线与 `Main` 根线**：上层演出线与唯一默认根 `Main`（`isMainDefault = true`）不重复 K 顶点，而是经无环 `WarpDAG` 驱动下层 `FrameSelector`。
   5. **剥物理并封公开端口**：惯性尾迹交由 `PhysicsStepMatter`，对外通过 `EncapsulatedAsset` 的 `PublicInterface` 封装便捷语义端口（如音素/情绪预设），内部映射至正交基底选择器。

---

## 3. 大一统 `BlendSpace`：`SimplexWeights k` 与 `BlendDomain k`

连续姿态混合与离散拓扑切换统一收口于同一套受 `topoEpoch` 守卫的类型安全单纯形代数：

- **`SimplexWeights k`**：定点数权重 $w_i \in \mathbb{N}$，满足 $\sum_{i=0}^{k-1} w_i = 1000$。
- **`BlendDomain k`**：
  - **`.isomorphic (weights : SimplexWeights k)`**：与 0 帧共享相同 `topoEpoch` 的同构姿态与动作时间线（3D 头部转向动作、表情渐变、斜角修正锚点）允许在单纯形内连续凸组合或加权相对差值叠加。
  - **`.heteromorphic (active : Fin k)`**：拓扑迥异的资产与 180° 转头结构跳变（远侧耳朵遮挡消失、鼻梁轮廓翻边、头发层级互换、正反翻面、互斥多套骨架热切、离散手势/口型切换）在类型层面锁定为 **`oneHotSimplex active`**，杜绝跨拓扑非法插值。
- **100% 精确锚点复现（`anchor_reproduction_exact`）**：在任意手绘锚点处，求值结果与原稿比特级完全一致，零平滑模糊。

---

## 4. 无环 `WarpDAG`

所有 `Matter`、`ActionTimeline` 与 `FrameSelector` 驱动体在 `WarpDAG` 中显式声明有向依赖边 `(src_matter -> dst_target)`：
- 强制保证**任意长度 $k \ge 1$ 有向环不可能存在**（`WorldMachine.lean` 之 `warpDag_no_cycle`）。
- 单遍拓扑序确定性求值，并将所有连续空间变形统一下沉至 16 步 RK4 $SE(2)$ SVF 速度场 ODE 流（见 RFC-002）。

---

## 5. 标准 `Matter` 库

mo2d v9.1 提供七个正交的标准 `Matter` 模块（并显式排除通用有状态宿主脚本语言与 UI 假骨骼动作拨盘）：

| `Matter` 模块 | 状态与 `LawfulLens` | 视觉投影（`Visualizable`） | 核心不变量 |
|---|---|---|---|
| **`TimelineMatter` / `ActionTimeline` 与 `FrameSelector`** | 从 0 帧分叉的多元宇宙时间线（主时间线即默认全局动作）+ 一级帧选择器线（`timelineScrubLens`、`frameSelectorLens`） | 画布时间轨道线、播放头与直控 `FrameSelector` 滑轨/拨盘线 | 动画模式 **$O(1)$ 随机拖拽预览**；游戏与绑定模式实时加权叠加（`evalWeightedDelta_zero_weight`、`evalWeightedDelta_full_weight`）；`WarpDAG` 无环递归嵌套 |
| **`SphereRigMatter`** | `(yaw, pitch, roll)` + 水平/垂直双 `FrameSelector` 融合（`evalSphereDualSelector`）+ `BlendDomain` 锚点；`sphereLens` 投射 `(yaw, pitch)` 并保留 `roll` | 路米斯经纬参考球与二维操纵环 | 180°/360° 自由转头与躯干转向；`sphereDualSelector_axis_exact`、`sphereDualSelector_commute` 与 100% 精确锚点复现 |
| **`SkeletonMatter`** | 关节角、骨长、胶囊引力半径、`activeVariant : Fin n`；`skeletonAnglesLens`、`skeletonVariantLens` | 骨骼线段与胶囊权重包络圈 | `.heteromorphic` 互斥多骨架热切换；RK4 SVF 消除糖果纸折瘪；纯净解剖骨架零假骨骼污染 |
| **`Stage3DMatter`** | 3D 空间相机 `(pos, target, fovY, zNear, focusDist)` + 3D 参考深度场 `layerZ`；`stage3DCamPosLens` | 3D 视锥体线与空间透视参考线 | **`projectPositiveWeight_exact`**：当 `zNear < layerZ` 时，透视单应变换严格保持 `PosWeight > 0` 与有理贝塞尔闭合；与 `SphereRigMatter` 及水平/垂直双轴 `ActionTimeline` 联动合成真实 3D 立体转头/空间效果 |
| **`ParticleMatter`** | 显式随机种子的定容确定性粒子池 | 发射器方向与散射锥参考线 | 严格位于 `Op` 撤销/事务日志之外，零历史膨胀 |
| **`BitmapMatter`** | 绑定至 `Face`（`FillStyle.matterTexture`）的只读外部图像/PSD 字节块 | UV 锚定参考框线 | 复用 `WarpDAG` SVF 流平滑变形；输出像素为文件字节的纯函数 |
| **有状态 `PhysicsStep`** *（可选）* | 发丝/衣摆次级韦尔莱惯性与碰撞求解 | 力场流线与钉选锚点 | **与 $O(1)$ 时间轴拖拽诚实解耦**：拖拽预览通过确定性关键帧检查点或烘焙缓存重放，绝不伪称耗散物理可逆 |

---

## 6. 标准 `EncapsulatedAsset` 开箱预置资产库（`@std/*`）

以下每项规范预置均以标准 **`EncapsulatedAsset`** 封装，严格分离私有 `CurveComplex` + `Matter` / `ActionTimeline` 内部图（`Capability::Builder`）与稳定强类型 **`PublicInterface`** 公开端口（`Capability::Driver`）[^rfc-004]：

| 预置资产 ID | 底层 `Matter` / 公理 | 公开 `PublicInterface`（`Driver` 端口） | 示范的 v9.1 核心能力 |
|---|---|---|---|
| `@std/portrait_diffusion_canvas` | `CurveComplex`（`HalfEdge` + `BilateralColor`）+ `SceneTree` | `shading.softness`、`shadow.opacity` | 共边零缝隙赛璐璐/厚涂扩散曲线着色、`Multiply` 阴影层与正交 `clipFace` 裁剪 |
| `@std/avatar_sphere_head` | `SphereRigMatter` + 水平/垂直双 `FrameSelector` + `ActionTimeline` + `BlendDomain` | `head.yaw`、`head.pitch`、`head.roll`、`mouth.open`、`blink.left`、`blink.right` | 路米斯经纬视觉控制线（`sphereLens`）、双选择器 180° 自由转头融合（`sphereDualSelector_axis_exact`）、零假骨骼、100% 比特精确锚点复现 |
| `@std/character_multiskeleton` | `SkeletonMatter` + `.heteromorphic` `BlendDomain` + `WarpDAG` | `arm.ik_x`、`arm.ik_y`、`body.pose_variant`（`Fin 3`：正面 / 四分之三 / 侧面） | `.heteromorphic` 互斥多骨架热切换（`oneHotSimplex`）+ 16 步 RK4 $SE(2)$ SVF 零糖果纸弯折 |
| `@std/stage3d_parallax_camera` | `Stage3DMatter` 与 `SphereRigMatter` 级联复合 | `cam.x`、`cam.y`、`cam.z`、`cam.fov`、`cam.focus_dist` | 3D 透视相机驱动真实 3D 空间投影与 `SphereRigMatter` 联动，满足近平面保正闭合（`projectPositiveWeight_exact`）与 `LawfulLens.compose` 级联 |
| `@std/timeline_clip_rig` | 多元宇宙 `ActionTimeline` + `FrameSelector` | `timeline.tick`、`clip.active`（`Fin k`）、`selector.weight` | 主时间线即默认全局动作与 $O(1)$ 随机拖拽预览；游戏交互模式实时加权动作叠加 |
| `@std/bitmap_warp_card` | `BitmapMatter` + `WarpDAG` | `warp.bend`、`warp.twist`、`opacity` | 绑定至封闭面的只读 PSD/PNG 纹理（`FillStyle.matterTexture`），经统一 RK4 SVF 算子无撕裂变形 |
| `@std/particle_fx_emitter` | `ParticleMatter` | `emit.rate`、`emit.angle`、`emit.seed` | 显式种子定容火花/花瓣粒子池，完全位于 `Op` 撤销日志之外 |
| `@std/hair_ribbon_physics` | `SkeletonMatter` + 可选有状态 `PhysicsStep` | `wind.x`、`wind.y`、`sim.damping`、`sim.bake_checkpoint` | 将有状态发丝/衣摆次级物理与 $O(1)$ 时间轴拖拽诚实解耦，经检查点或烘焙确定性重放 |

### 升级与安全契约
造车者（`Capability::Builder`）可随时重绘任一 `@std/*` 资产的内部 `CurveComplex` 画风、调整内部 `ActionTimeline` 分支或升级 `WarpDAG` 发布 `v2`。依据机证定理 `worldUpgrade_preserves_driver_script`，只要上述 `PublicInterface` 端口表保持向后兼容，所有既有开车者（`Driver`）的时间轴、游戏逻辑与 AI 演出指令均保证零报错无缝运行。
