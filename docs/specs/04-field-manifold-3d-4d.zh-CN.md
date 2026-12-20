---
type: Reference
title: "RFC-004 (v5.1 / v8.1 SF)：高维流形二维操控场规范 —— 3D FieldFn 投影成线与可形变参考几何自动权重场"
description: 对齐 v8.1 SF 的 RFC-004 统一工程规范：以单一二维罗盘环串联“正向 3D 只读结构化存储 SSA FieldFn 降维投影成线与破壳手绘差分（Project3DLineArt.wast）”与“逆向可形变参考环边界 SDF 自动权重场（ReferenceWeightField.wast）”及连续深度抬升 push(dz)。
tags: [rfc-004, spec, stroke-field, v8.1, mo2d-seeds, reference-geometry, weight-field, field-fn, project3dlineart, cow-styling, manifold, so3, so4, psd, sdf, wast]
status: draft
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-20T07:53:43Z" }
sources:
  - id: rfc-003
    resource: ./03-field-wast-abi.zh-CN.md
    title: RFC-003 (v3.1 / v8.1 SF) 一元 FieldFn ABI 与只读结构化存储 SSA 规范
---

[English](04-field-manifold-3d-4d.md) | **简体中文**

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# RFC-004：高维流形二维操控场规范 —— 3D 张量投影成线与可形变参考几何自动权重场
**版本：v5.0 SF（正向 3D 降维投影成线 + 逆向参考几何自动权重场大一统版）**
**模块归属：`mo2d-seeds` | 依赖规范：`RFC-003 v5.0 SF` | 内核侵入度：0**

---

## 1. 架构总纲：2D 驾驭 3D/4D 的两条对称线–场路径

人类在二维平面上创作与操控高维（3D/4D）动态对象时，面临两大核心痛点：**起稿时缺乏三维透视约束导致“画走样”**，以及**多动作混合时缺乏几何参考系导致“权重失控与修正骨骼地狱”**。

依托 `RFC-003 v5.0 SF` 的张量降维公理与查改一体原则，本规范在不引入任何三维渲染管线或特权编辑器模式（零 `IS_GUIDE` 标志位）的前提下，通过**同一个二维操纵罗盘环**串联起两条完全对称的线–场路径[^rfc-003]：

1. **正向降维投影路径（3D Tensor $\to$ 2D Live `Stroke` —— 防走样参考线与非真实感手绘线稿）**：
   将解析三维几何体（路米斯人像球、透视灭点束）或外部导入的 3D 模型张量（`.glb` 网格 / 3D SDF 体素场）通过 `Project3DLineArt.wast` 实时降维投射为画布上的一等公民二次有理贝塞尔 `Stroke`。创作者既可将其作为**绝对不走样的活体透视参考线**辅助起稿，也可直接**破壳推拉（CoW Styling）**为其注入毛笔顿挫与手绘灵魂，旋转视角时手绘笔触自动随三维透视骨架贴合流转。
2. **逆向升维融合路径（2D Keyframe Diffs $\to$ Reference Weight Field $\to$ 3D/4D Motion —— 超越 Live2D & Moho）**：
   对于纯手绘的多视角/多表情 2D 矢量画，仅保留最简的“减 0 帧纯差分 $\Delta_i = G_i - G_0$”；由画布上**可自由捏变形的二维参考几何闭合环 $l_{\mathcal{M}}$** 根据其边界 SDF 诱导的三维穹顶曲面自动解算全局归一化权重向量 $\mathbf{w}(\mathbf{u})$，实现零手动调权、零斜角坍缩、零图层遮挡覆盖冲突的高维动画融合。

---

## 2. 路径 A：3D 张量降维成线与查改一体参考体系（`Project3DLineArt.wast`）

### 2.1 三维几何源的两种标准输入形态
* **内禀解析流形（零外部字节）**：参数化三维球面经纬网（路米斯头骨球）、圆柱截面环、三维空间灭点透视射线束。所有三维圆弧在二维射影变换下严格保持为**圆锥曲线（椭圆弧/双曲线弧/直线）**，直接映射为有理权重 $w_1 = \cos(\Delta \varphi / 2)$ 的二次有理贝塞尔曲线，达数学零误差解析精度。
* **封装于一元 `FieldFn` 的外部 3D 资产（只读结构化存储 SSA，替代已废除的 `TensorBuffer`）**：
  * 离散多边形网格流（经 `read_const_vec4(u32)` 读取的强类型只读 `vec4` 向量数组，承载顶点、法线与翼边拓扑表 Winged-Edge Table）；
  * 连续隐式三维体素场（经 `sample_const_lut(u, v, w)` 连续采样的只读 3D SDF 标量场）。

### 2.2 三维特征线提取与遮挡消隐纯函数流水线
给定操纵环输入的方位参数 $(u_{\text{yaw}}, v_{\text{pitch}}, w_{\text{roll}})$ 与透视焦距短线弧长 $\eta_{\text{fov}}$，`Project3DLineArt.wast` 在纯函数沙盒内执行三步降维：
1. **视觉特征边筛选**：
   * **外轮廓边（Silhouette Edges）**：相邻两面法线与视线向量点乘异号 $(\mathbf{n}_a \cdot \mathbf{v})(\mathbf{n}_b \cdot \mathbf{v}) \le 0$（对于 3D SDF 体素场则提取水平集与法线正交零交线 $\{ \mathbf{X} \in \mathbb{R}^3 \mid F(\mathbf{X}) = 0 \land \nabla F(\mathbf{X}) \cdot \mathbf{v} = 0 \}$）；
   * **结构折痕与经纬参考边（Crease & UV Parametric Guides）**：二面角大于外露阈值短线参数 $\theta_{\text{crease}}$ 的硬边，以及显式标记的曲面主曲率经纬线（如面部十字中轴线、三庭纬线）。
2. **解析分段遮挡消隐（Analytic Hidden-Line Removal）**：
   通过轻量级视线可见性测试，将特征边精确切分为可见连续曲线段（若用户拉长环壁外露的“透视虚线化短线”，被遮挡的背面结构线不予丢弃，而是输出为低半径半透明透视辅助线）。
3. **特征键绑定与破壳差分复合**：
   以原始三维棱边 ID 或曲面索引作为 `RFC-003` 规定的确定性特征键 `feature_key: i64` 调用 `mo2d_field::emit_projected_stroke`。
   * **查改一体零特权**：投射出的每一根线条均为标准 `Stroke`（严禁任何 `IS_GUIDE` 标志位）。未接碰撞效应环故不干扰物理；可留作原画手稿风直接导出，可推短半径滑轨一键隐去，亦可直接长按 `fork` 撕扯捏粗转正为画面主体轮廓，或在原线上直接 `push` 注入随视角三维旋转自动保持的手绘笔锋差分 $\Delta_{\text{style}}(f_k)$！

---

## 3. 路径 B：可形变参考几何模型驱动的自动权重场（`ReferenceWeightField.wast`）

当创作者以纯 2D 自由手绘（或借由路径 A 参考线防走样起稿）积累了基准 0 帧母本 $G_0$ 及 $M$ 个单动作/单视角差分素材 $\{\Delta_1, \dots, \Delta_M\}$（其中 $\Delta_i = G_i - G_0$）后，全部混合权重交由参考几何闭合环 $l_{\mathcal{M}}$ 自动接管：

$$G(\mathbf{u}) = G_0 \oplus \sum_{i=1}^{M} \mathcal{W}_i\!\big(\mathbf{u} \;\big|\; l_{\mathcal{M}}, \{\mathbf{a}_k\}\big) \cdot \Delta_i$$

### 3.1 闭合环边界 SDF 诱导三维参考穹顶（捏参考环形状 = 改全局权重过渡律）
利用参考闭合环 $l_{\mathcal{M}}$ 内部任一点 $\mathbf{x} \in \Omega_{\mathcal{M}}$ 到环壁的最短距离 $\delta(\mathbf{x}) = -d_{l_{\mathcal{M}}}(\mathbf{x}) \ge 0$ 与最大内切半径 $\delta_{\max}$，实时构造三维参考穹顶曲面 $\mathbf{S}_{\mathcal{M}}(\mathbf{x}) = \big(\tilde{x}, \tilde{y}, (\delta(\mathbf{x})/\delta_{\max})^{\gamma_{\text{profile}}}\big)$：
* **$l_{\mathcal{M}}$ 为正圆环（$\gamma_{\text{profile}} = 0.5$）** $\implies$ 精确还原标准上半球面 $S^2$，自动导出 $SO(3)$ 球面余弦权重，斜向 $45^\circ$ 自动收敛至 $(0.707, 0.707)$，彻底根除对角线体积坍缩；
* **`push` 将正圆参考环捏为竖椭圆** $\implies$ 横向转头权重梯度变陡、纵向点头变缓；
* **`push` 将正圆参考环捏为圆角正方形（超椭圆）** $\implies$ 中心正面区宽阔稳定、边缘高速折转，零代码涌现硬派漫画快切转面手感！

### 3.2 测地相似度核与双模态守恒律
将游标 $\mathbf{u}$、原点 $\mathbf{a}_0 = \mathbf{o}$ 与各动作锚点 $\mathbf{a}_i$（锚点笔画自身半径 $r(\mathbf{a}_i)$ 控制其融合辐射张角 $\vartheta_i$）投影至单位参考曲面 $\hat{\mathbf{s}}(\mathbf{x})$，导出严格守恒权重：
1. **互斥单纯形域（如五边形情绪/口型笼环）**：执行含 0 帧锚点的自然邻域单位分解 $\mathcal{W}_i = \frac{\phi_i(\mathbf{u})}{\phi_0(\mathbf{u}) + \sum_{k=1}^M \phi_k(\mathbf{u})}$，严格保证 $\sum_{i=1}^M \mathcal{W}_i \le 1$，杜绝多表情同时拉满引发的五官撕裂。
2. **正交极点域（如球面十字转面环）**：执行曲面切空间正交投影，严格保证轴线极点 100% 还原手绘帧且圆盘边界内满足 $\mathcal{W}_{\text{yaw}}^2 + \mathcal{W}_{\text{pitch}}^2 \le 1$。

### 3.3 分形局部复合、随手残差钉入（PSD）与成对伪深度遮挡
* **局部先于流形复合**：子环表情差分 $\sum \mathcal{W}_m \Delta_{\text{expr}, m}$ 先在子环局部空间叠加，再整体随父环受球面流形弯曲并受父环边界裁剪消隐。
* **随手修图即钉入残差锚点**：游标停在任意斜角组合位置 $\mathbf{u}_c$ 时，直接在角色脸上推拉或补画褶皱线，系统自动在参考环 $\mathbf{u}_c$ 处生成微型残差锚点 $\mathbf{a}_{\text{fix}}$（无需任何 Moho 式隐藏修正骨骼；捏粗该锚点即扩大生效范围，一刀划断即移除补丁）。
* **连续深度抬升 `push(dz)`（替代已废除的成对 `ZOrderDelta` 偏序脉冲）**：由参考曲面切法向连续导出子部件 Phase-1 阿贝尔深度位移 $\Delta z$（含闭合环内部 MVC 调和深度插值），彻底杜绝有向环死锁；头部左右耳翻转与躯干手臂翻转完全正交不互踩，同时支持 `CyclicOrbitLoop` ($S^1$) 跨拓扑 SDF 插值与 `Rotor4D.wast` ($SO(4)$) 超立方体空间翻转。

---

## 4. 路径 A 与路径 B 的无缝协同工作流（Human + AI Co-Creation）

1. **阶段一（3D 降维防走样起稿）**：人类拖入 `@seed/guide_3d_projection_armature`（路米斯头骨球或机甲头盔 `.glb` 张量环），拨动参考球游标选定理想透视，利用 `Project3DLineArt.wast` 投射出的精准 2D 曲线直接破壳捏改（或在其上附着添画个性五官与发型）。
2. **阶段二（多极点抽样与权重接管）**：转动同一个参考球游标至侧面与仰面，借由精准旋转的 3D 投影参考线快速确认 2~3 个极点造型快照，沉淀为原型差分 $\Delta_i$。
3. **阶段三（全纯 2D 自由变形超越 3D）**：此时角色既可继续保留底层 3D 投影骨架做严谨硬表面动画，也可一刀剪断重型 3D 张量输入，完全交由轻盈的 `ReferenceWeightField.wast` 驱动——做出夸张卡通挤压拉伸（$b = 1/a$）、跨拓扑 SDF 液态变形与四维超空间演出！

```wast
;; mo2d 标准库 (RFC-004 v5.0 SF)：3D 张量线稿与解析圆锥投影仪
(module $mo2d_project_3d_lineart
  (import "mo2d_stroke" "read_tensor_bytes"     (func $read_bytes       (param $h i32) (param $off i32) (param $dst i32) (param $len i32)))
  (import "mo2d_stroke" "read_sphere_pose"      (func $read_pose        (param $ref_loop_id i32) (result f32 f32 f32))) ;; yaw, pitch, fov
  (import "mo2d_field"  "emit_projected_stroke" (func $emit_proj_stroke (param $feature_key i64) (param $seg_ptr i32) (param $seg_count i32) (param $k f32)))

  (func (export "project_3d_lineart")
    (param $ref_loop_id i32)
    (param $tensor_handle i32)
    (param $guide_radius_scale f32)
    (param $xray_back_scale f32)
    ;; 1. 解析球面圆锥曲线或 Winged-Edge 网格外轮廓/折痕边提取
    ;; 2. 视线可见性分段消隐（若 xray_back_scale > 0 则输出低半径半透明透视线）
    ;; 3. 以确定性 feature_key 发射基线笔画；内核自动叠加 Frenet 标架下记录的 CoW 手绘灵魂差分 Δ_style
  )
)
```
