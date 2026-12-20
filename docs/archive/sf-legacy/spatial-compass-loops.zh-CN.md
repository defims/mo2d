---
type: Reference
title: "创世母本画布蓝图（Part 2）：可形变参考几何、3D 张量成线与 4D 流形母本集"
description: 详细定义创世空间观测台象限 [0, -1000]..[1000, 0] 内基于 ReferenceWeightField.wast 与 Project3DLineArt.wast 的 8 个 RFC-004 v3.0 标准母本（@seed/ref_sphere、@seed/ref_cylinder、@seed/ref_simplex_cage、@seed/ref_volume_squash、@seed/rig_tesseract_4d_rotor、@seed/guide_loomis_head_sphere、@seed/guide_perspective_vanish 与 @seed/chip_3d_lineart_projector）。
tags: [genesis-seed-world, seeds, rfc-004, reference-geometry, weight-field, tensor-to-stroke, project3dlineart, cow-styling, manifold, so3, so4, 4d, loomis, perspective]
status: deprecated
generated: { by: zcode-agent/gemini-4-hydrogen, at: "2026-12-18T07:25:00Z" }
sources:
  - id: rfc-004
    resource: ../specs/04-field-manifold-3d-4d.zh-CN.md
    title: RFC-004 (v5.0 SF) 3D 张量投影成线与可形变参考几何自动权重场规范
---

[English](spatial-compass-loops.md) | **简体中文**

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# 创世母本画布蓝图（Part 2）：可形变参考几何、3D 张量成线与 4D 流形母本集
**空间象限：创世空间观测台 `[0, -1000] ~ [1000, 0]` | 依托规范：[`docs/specs/04-field-manifold-3d-4d.zh-CN.md`](../specs/04-field-manifold-3d-4d.zh-CN.md)**

---

以下所有空间转面、情绪笼与 3D 线稿母本均共享 **`ReferenceWeightField.wast`** 与 **`Project3DLineArt.wast`** 纯函数芯片[^rfc-004]，直接依据二维参考闭合环的实时边界 SDF $d_{l_{\mathcal{M}}}(\mathbf{x})$ 导出归一化融合权重，并将 3D 张量投射为带 Frenet 破壳手绘差分的零特权位 2D 有理贝塞尔线条。

## 1. `@seed/ref_sphere`（可形变球面转面参考几何环）
* **内置结构**：一个可自由拖拽形变的圆形参考闭合环 $l_{\mathcal{M}}$，内置 4 个正交极点锚点（`L/R/U/D`）、韦尔莱惯性游标点及外露曲面曲率短线 `Pin_Profile_Gamma`（默认 $\gamma_{\text{profile}} = 0.50$），驱动样本人头环并支持 $\pm 22^\circ$ 耳轮廓 `ZOrderDelta` 自动翻转与环壁裁剪。
* **捏环调手感**：将圆形 $l_{\mathcal{M}}$ 捏为竖长椭圆可加快左右转头速度；拉方或调低 $\gamma_{\text{profile}} \to 0.15$ 可获动漫快切顿挫转面；在任意斜角直接修脸即可于环内生成微型 `a_fix` PSD 残差锚点。

## 2. `@seed/ref_cylinder`（$360^\circ$ 周期圆柱转面参考环）
* **内置结构**：封闭圆形相位环（$S^1, 0^\circ \sim 360^\circ$），通过 `ReferenceWeightField.wast` 自动连接正/背两套拓扑迥异的矢量画集，在前后接缝区间执行 Hermite SDF 跨拓扑平滑场插值蜕变。

## 3. `@seed/ref_simplex_cage`（五边形测地情绪/口型笼环）
* **内置结构**：多边形情绪参考闭合环，原点为第 0 帧基准、五顶点分驻互斥情绪锚点（`Joy` / `Surp` / `Blink` / `Shy` / `Grump`），由测地线 Shepard-Voronoi 单位分解严格约束 $\sum w_i \le 1$，并按“局部先于球面流形”规则级联叠加。

## 4. `@seed/ref_volume_squash`（恒定面积挤压拉伸耦合环）
* **内置结构**：单圆环联动弹性体，向右拉动游标实现水平拉伸 $a$ 时自动严格执行 $b = 1/a$ 垂直挤压，保持二维面积精确守恒。

## 5. `@seed/rig_tesseract_4d_rotor`（4D 超空间双罗盘翻转台）
* **内置结构**：左右双二维操纵圆盘驱动 `Rotor4D.wast` 执行 $SO(4)$ 克利福德双旋转与 16 顶点 / 32 棱 4D 超立方体球极投影外翻。

## 6. `@seed/guide_loomis_head_sphere`（零特权位路米斯三维球头与球面直绘联动环）
* **内置结构**：在可形变 `@seed/ref_sphere` 闭合环旁挂载经 `Project3DLineArt.wast` 解析圆锥投影的 6 组有理贝塞尔参考线（球壳、中轴经线、发际/眉骨/鼻底三纬线、$\pm 0.86R$ 左右颞部切面椭圆），自带外露粗细/消隐控制短线 `guideRadiusScale`。
* **查改一体与破壳手绘**：推短粗细短线至 `0` 即平滑隐身导出；直接在球面上落笔手绘五官即自动逆变换绑定至球面三维参考系；直接 `Morph` 推拉投影经纬线可写入局部 Frenet 标架下的破壳灵魂差分 $\Delta_{\text{style}}(f_k)$，随球体转动精确保持手绘顿挫。

## 7. `@seed/guide_perspective_vanish`（动态多灭点交比透视线簇）
* **内置结构**：包含地平线、可拖拽灭点锚点环（`VP1`、`VP2`）与射影交比透视线簇，所有射线均为无特权标记的普通 `Stroke`。拖拽灭点实时更新整簇射线，长按 `Fork` 任意射线即可克隆独立加粗建筑结构线。

## 8. `@seed/chip_3d_lineart_projector`（3D 张量消隐成线投影仪与破壳手绘母本）
* **内置结构**：内置紧凑只读 3D 翼边网格张量 `TensorBuffer<1, f32>`（多面体机甲头盔/几何棱镜），接入 `Project3DLineArt.wast`、可捏形 `@seed/ref_sphere` 参考环（正圆 ↔ 竖椭圆 ↔ 超椭圆）及外露 `guideRadiusScale` / `xrayAlpha` 背面虚线透视控制线。
* **实时工作流**：转动罗盘实时提取并分段消隐 3D 外轮廓线与硬折痕边（拉长 `xrayAlpha` 可显示背面透视辅助线）；直接用鼠标 `Morph` 推拉任意一条 3D 投影边线即可记录确定性特征键 `feature_key` 绑定的手绘风格差分 $\Delta_{\text{style}}(f_k)$，转至背面自动休眠隐去，转回正面时手绘灵魂无缝重现。
