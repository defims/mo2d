---
type: Reference
title: "创世母本画布蓝图（Part 2）：3D/4D 空间流形展开操纵母本集"
description: 定义创世画布右上象限 [0,-1000]~[1000,0] 预置的 4 个开箱即用高维空间展开母本，直接实例化 RFC-004 规范中的球面全向转面、360° 跨拓扑旋转台、2.5D 多平面视差镜头与 4D 超立方体双罗盘展开仪。
tags: [genesis-seed-world, seeds, rfc-004, manifold, so3, so4, parallax, 4d]
status: draft
generated: { by: zcode-agent/gemini-4-hydrogen, at: "2026-12-17T08:01:16Z" }
sources:
  - id: rfc-004
    resource: ../specs/04-manifold-guides-3d-4d.zh-CN.md
    title: RFC-004：3D/4D 流形展开操纵环与球面融合数学规范
---

[English](spatial-compass-loops.md) | **简体中文**

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# 创世母本画布蓝图（Part 2）：3D/4D 空间流形展开操纵母本集
**坐标象限：Genesis Spatial Observatory `[0, -1000] ~ [1000, 0]` | 依赖规范：[`docs/specs/04-manifold-guides-3d-4d.zh-CN.md`](../specs/04-manifold-guides-3d-4d.zh-CN.md)**

---

## 1. `@seed/rig_spherical_head_3d`（球体全向转面操纵母本）
* **内置结构**：左侧为一个预置了十字弧线轨与惯性游标点的 `SphericalCompassLoop` 罗盘环，中间封装一颗 `SphericalGuide.wast` 芯片，右侧连着一个自带正脸、右侧脸、仰视脸极点 RBF 差分的示例几何头像环（含左/右耳环自动 Z-Order 深度翻转演示）[^rfc-004]。
* **创作者抄改路径（画皮抄骨）**：
  1. 创作者按住整套母本 `Fork` 抄到空白工作区；
  2. 把右侧示例头像里的五官删掉，直接用画笔在脸廓环里手绘自己的二次元角色或龙头正脸（`Inject`）；
  3. 拨动左侧罗盘游标到最右端，点选 AI 自动投射出的侧脸透视幽灵虚线（`Collapse`）并随手推拉微调两笔——**不到 20 秒即可获得斜向 $45^\circ$ 不坍缩、耳朵自动前后遮挡翻转、带物理惯性微晃动的 Live-3D 矢量角色**。

## 2. `@seed/rig_turntable_360`（$360^\circ$ 跨拓扑全周旋转台）
* **内置结构**：一条带角度刻度的闭合圆环轨道（游标绕行 $0^\circ \sim 360^\circ$），在 $0^\circ, 90^\circ, 180^\circ, 270^\circ$ 四个相位点挂载了拓扑结构完全不同的正面与背面斗篷矢量组，内置奇点过渡带 SDF 距离场平滑接力芯片。
* **用途**：专门解决超过 $\pm 90^\circ$ 的角色全身转身、硬币翻转或三维道具全周展示。

## 3. `@seed/rig_parallax_camera_25d`（多平面景深视差镜头环）
* **内置结构**：一个矩形取景框闭合环，壁上外露一根“推拉焦距滑轨线 $s_z$”与二轴摇移游标；内部按伪深度标量 $Z \in [-10, +10]$ 自动对远山环、中景树林环、近景角色环施加透视视差位移速率比与边缘景深半径柔化。
* **用途**：把平面分层的几幅手绘插画拖进取景环并设定不同深度短线长度，晃动游标即刻涌现宫崎骏动画级的多层三维空间纵深镜头感。

## 4. `@seed/rig_tesseract_4d_rotor`（四维超体双罗盘展开仪）
* **内置结构**：并排焊接的两个二维圆盘罗盘（分别控制三维欧氏旋转平面 $(XY, YZ)$ 与第四维超空间旋转平面 $(XW, ZW)$），驱动内置 `Rotor4D.wast` 球极平面投影芯片与一个由 32 条有理贝塞尔曲线焊接而成的四维超立方体（Tesseract）胞腔子图。
* **用途**：
  * **几何可视化与科教游戏**：人类用双手大拇指同时搓动左右两个 2D 圆盘，即可像玩魔方一样直观操控四维空间物体的内外翻转（Inside-Out Eversion）与四维截面切片；
  * **4D 时空叙事角色**：将第二个罗盘替换为一条“时间/形态第四维滑轨线 $w \in [0, 1]$”（如 `幼年态 → 觉醒巨兽态`），使角色在保持任意三维视角自由转动的同时，能沿第四维轴无缝做跨拓扑液态形态穿梭。
