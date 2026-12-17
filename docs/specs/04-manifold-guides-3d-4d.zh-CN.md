---
type: Reference
title: "RFC-004：3D/4D 流形展开操纵环与球面融合数学规范"
description: 面向内核研发、标准库芯片与 AI 上下文注入的独立工程与数学规范，完整定义三类二维底空间控制器（SphericalCompassLoop、CyclicOrbitLoop、Manifold4DRig）、四极点 RBF 椭球球面耦合、法向透视膨胀、动态 Z 序边缘遮挡翻转、360° Hermite SDF 转面及 Rotor4D 克利福德双旋转。
tags: [rfc-004, spec, manifold, so3, so4, rbf, sdf, wast]
status: draft
generated: { by: zcode-agent/gemini-4-hydrogen, at: "2026-12-17T07:57:19Z" }
sources:
  - id: whitepaper-v4
    resource: ../whitepaper-v4.zh-CN.md
    title: mo2d 技术白皮书 v4.2（含高维纤维丛二维展开公理）
---

[English](04-manifold-guides-3d-4d.md) | **简体中文**

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# RFC-004：3D/4D 流形展开操纵环与球面融合数学规范
**模块归属：`genesis-seed-world / manifold-guides` | 状态：Draft Standard | 内核侵入度：0（纯标准库母本 + `WastFn`）**

---

## 1. 设计目标与问题定义

人类创作者擅长绘制特定熟悉视角下的 2D 矢量关键帧（如角色正脸、侧脸、仰俯视角），但传统二维参数化变形技术（如基于笛卡尔网格双线性插值的方案）存在三大固有数学缺陷[^whitepaper-v4]：

1. **对角线体积坍缩（Diagonal Volume Collapse）**：仅提供横轴 $\Delta_{\text{yaw}}$ 与纵轴 $\Delta_{\text{pitch}}$ 线性叠加时，斜向 $45^\circ$ 视角呈现扁平剪切畸变，违背三维刚体球面旋转的余弦透视缩短律。
2. **自遮挡与深度翻转缺失（Z-Order & Rim Occlusion）**：五官旋转至脸部轮廓边缘时无法自动裁切消隐，耳朵、后发与脸颊的前后遮挡层次无法随法线方向自动翻转。
3. **跨视角拓扑死锁（Topological Lock-in）**：超过 $\pm 90^\circ$ 的大角度旋转（如正面转至背面）因锚点拓扑不一致无法在同一网格上完成。

本规范在不向 `mo2d` 内核引入任何 3D 顶点或矩阵渲染管线的前提下，严格使用 v4.2 标准原语（闭合环、游标点、原型 RBF 差分场、`WastFn` 纯函数芯片与连续 2D SDF 液态场），定义一套可任意克隆复用的 **3D/4D 流形展开操纵母本标准**[^whitepaper-v4]。

---

## 2. 二维展开控制器拓扑（2D Base Space Controllers, $\mathcal{B}^D$）

高维参数空间 $\mathcal{B}^D$ 在画布上具象化为以下三类标准固化闭合环母本：

### 2.1 球面正交罗盘环（`SphericalCompassLoop` —— 用于 $SO(3)$ 半球/全向转面）
* **几何构造**：
  * **外圈刚性圆环**：刚度 $k = 1.0$ 的强固化闭合环，半径 $R_c$，定义单位圆盘边界 $\mathbb{D}^2 = \{ (u, v) \in [-1, 1]^2 \mid u^2 + v^2 \le 1 \}$。
  * **正交十字经纬线**：内部两条正交中心线（水平偏航轴 $u \in [-1, 1]$，垂直俯仰轴 $v \in [-1, 1]$）与一条垂直子午线椭圆弧。
  * **双缓冲 Verlet 惯性游标点**：可拖动的内部游标 $(\gamma_t, \gamma_{t-\Delta t})$ 被限制在单位圆盘 $u^2 + v^2 \le 1$ 内。轻弹游标通过 $\gamma_t - \gamma_{t-\Delta t}$ 注入动量，并受柔和归中弹簧阻尼衰减，在零隐藏速度寄存器的前提下产生自然过冲与呼吸感。
  * **环膜虫洞引脚（Membrane Portal Pins, $u^*$）**：
    * `Pin_Out_Yaw` 位于 $0^\circ$ 右壁（$u = +1, v = 0$）：输出归一化水平转角 $u \in [-1, 1]$。
    * `Pin_Out_Pitch` 位于 $90^\circ$ 底/顶壁（$u = 0, v = \pm 1$）：输出归一化垂直俯仰角 $v \in [-1, 1]$。
    * `Pin_Param_FoV` 位于底壁外部：一条短弧长控制线，其长度决定透视畸变系数 $\eta_{\text{persp}} \in [0, 1]$。

### 2.2 全向环轨罗盘（`CyclicOrbitLoop` —— 用于 $S^1$ $360^\circ$ 全周转面）
* **几何构造**：
  * 一条闭合圆形轨道，参数化角度 $\theta \in [0, 2\pi)$ 并挂载 $N$ 个跨拓扑关键帧锚点刻度 $\{\theta_1, \dots, \theta_N\}$（如正面 $0^\circ$、右侧 $90^\circ$、背面 $180^\circ$、左侧 $270^\circ$）。
  * 沿环拖动游标连续驱动偏航角 $\theta$，并通过 Hermite SDF 插值在拓扑不兼容的前后视角笔画簇之间无缝过渡。

### 2.3 四维复合操控架（`Manifold4DRig` —— 3D $\times$ 第四维 $w$ 导轨与 `Rotor4D.wast` 克利福德双旋转）
* **变体 A — 复合 3D + 1D 相位导轨**：将 `SphericalCompassLoop` $(u, v)$ 与辅助 $w \in [0, 1]$ 相位轨道（外围副环或线性导轨）组合，对四维关键帧差分场执行张量积插值：
  $$\Delta(u, v, w) = (1 - w)\Delta_0(u, v) + w\Delta_1(u, v)$$
* **变体 B — 双罗盘 `Rotor4D.wast` 超立方体外翻**：耦合两个正交二维罗盘，分别代表 $SO(4)$ 中两对独立平面旋转角 $(\theta_{xy}, \theta_{zw})$ 与 $(\theta_{xz}, \theta_{yw})$，在二维画布上驱动 16 顶点 / 32 棱 4D 超立方体（Tesseract）的克利福德双旋转与球极投影。

---

## 3. `SphericalGuide.wast` 数学规范

设图册容器 `l_face` 内的子笔画在静止参考姿态下的质心/节点坐标 $(\tilde{x}, \tilde{y})$ 按包围球半径 $R_{\text{sphere}}$ 归一化，满足轮廓内 $\tilde{x}^2 + \tilde{y}^2 \le 1$。

### 3.1 椭球法向恢复（Ellipsoidal Normal Recovery）
给定深度凸度曲率 $\rho_{\text{depth}} \in [0.2, 1.0]$（默认 $0.85$），静止坐标 $(\tilde{x}, \tilde{y})$ 处的虚拟三维单位法向量为：
$$\tilde{z} = \sqrt{\max\!\left(0,\; 1 - \rho_{\text{depth}}(\tilde{x}^2 + \tilde{y}^2)\right)}, \qquad \tilde{\mathbf{n}} = (\tilde{x}, \tilde{y}, \tilde{z})^\top$$

### 3.2 四极点 RBF 差分场与球面耦合权重
图册围绕正面静止基形态 $\mathcal{A}(S_0)$ 指定四个典型极点差分场：
* $\Delta_R$：右转极点（$u = +1, v = 0$）
* $\Delta_L = \mathcal{M}_x(\Delta_R)$：左转镜像极点（$u = -1, v = 0$，缺省时按 $x$ 轴镜像对称生成）
* $\Delta_U$：仰视极点（$u = 0, v = -1$）
* $\Delta_D$：俯视极点（$u = 0, v = +1$）

取最大偏转角 $\theta_{\max} = \phi_{\max} = \pi / 3$，将圆盘坐标 $(u, v)$ 映射至球面角 $\theta = u \cdot \theta_{\max}$、$\phi = v \cdot \phi_{\max}$。无坍缩球面耦合权重为：
$$w_x = \sin\theta \cos\phi, \qquad w_y = \sin\phi$$
在任意 $(u, v)$ 处，水平与垂直极点分量分别按 $\operatorname{sgn}(w_x)$ 选取 $(\Delta_R, \Delta_L)$、按 $\operatorname{sgn}(w_y)$ 选取 $(\Delta_U, \Delta_D)$：
$$\Delta_{\text{pole}}(\mathbf{x}_0; u, v) = |w_x| \cdot \Delta_{\operatorname{sgn}(w_x)}(\mathbf{x}_0) + |w_y| \cdot \Delta_{\operatorname{sgn}(w_y)}(\mathbf{x}_0)$$
由于 $\cos\phi$ 在斜向俯仰角处对 $w_x$ 进行余弦调制，且纯极点处 $(|w_x|, |w_y|)$ 经 $\sin(\pi/3)$ 归一化后在 $(u=\pm 1, 0)$ 与 $(0, v=\pm 1)$ 精确命中 $100\%$ 极点关键帧，因此 $45^\circ$ 对角线运动保持颅面体积不坍缩。

### 3.3 法向透视膨胀补偿（$\eta_{\text{persp}}$）
将三维旋转矩阵 $R(\theta, \phi) = R_x(\phi) R_y(\theta)$ 作用于恢复法向 $\tilde{\mathbf{n}}$：
$$\Delta_{\text{persp}}(\mathbf{x}_0; u, v) = \tilde{z} \cdot \eta_{\text{persp}} \cdot R_{\text{sphere}} \cdot \Big(R(\theta, \phi)\tilde{\mathbf{n}} - \tilde{\mathbf{n}}\Big)_{xy}$$
节点 $\mathbf{x}_0$ 的最终二维位移坐标为：
$$\mathbf{x}(u, v) = \mathbf{x}_0 + \Delta_{\text{pole}}(\mathbf{x}_0; u, v) + \Delta_{\text{persp}}(\mathbf{x}_0; u, v)$$

---

## 4. 动态伪深度排序与环膜边缘裁剪

对每个静止质心为 $(\tilde{x}_k, \tilde{y}_k, \tilde{z}_k)$ 的子纤维笔画 $l_k$，其视空间伪深度为：
$$Z(l_k \mid \theta, \phi) = \tilde{x}_k \sin\theta \cos\phi - \tilde{y}_k \sin\phi + \tilde{z}_k \cos\theta \cos\phi$$

* **`ZOrderDelta` 动态偏序重排**：按 $Z(l_k \mid \theta, \phi)$ 升序排列子笔画，在不改动静止拓扑的前提下重新分配预留的 `createdOrder` 槽位。对于位于轮廓平面略后方的侧翼/耳部（`ear_l`、`ear_r`，$\tilde{z}_{\text{ear}} \approx -0.37$，$\tilde{x}_{\text{ear}} \approx \pm 0.92$），旋转超过 $|\theta| \approx 22^\circ$ 时，背向一侧耳朵自动翻入 `l_face` 之后，前向一侧耳朵自动翻至 `l_face` 之前。
* **Jordan 环膜裁剪**：内部五官特征（`eye_l`、`eye_r`、`nose`、`mouth`、`visor_crest`）在旋转越过外轮廓边界时，严格受外层形变后的 `l_face` 环壁裁剪（Core 2 中使用 `ctx.clip('nonzero')`）。

---

## 5. 跨拓扑 $360^\circ$ SDF 过渡与 4D `Rotor4D.wast`

### 5.1 `CyclicOrbitLoop` Hermite SDF 前后接力
当 $\theta \in [0, 2\pi)$ 越过侧面接缝进入背面半球（$\cos\theta < 0$）时，在接缝过渡窗口 $[\theta_a, \theta_b]$ 内定义归一化参数 $\tau \in [0, 1]$：
$$\alpha(\theta) = 3\tau^2 - 2\tau^3, \qquad d_{\text{active}}(\mathbf{p}) = (1 - \alpha(\theta))\,d_{\text{front}}(\mathbf{p}) + \alpha(\theta)\,d_{\text{back}}(\mathbf{p})$$
从而在不要求前后关键帧锚点数量相等的情况下，将正面五官平滑蜕变为背面发丝/徽记 SDF。

### 5.2 `Rotor4D.wast` 克利福德双旋转与球极投影
对 16 顶点 / 32 棱 4D 超立方体的每个四维顶点 $\mathbf{v} = (x, y, z, w) \in \{-1, +1\}^4$，依次施加来自罗盘 A $(\theta_{xy}, \theta_{zw})$ 与罗盘 B $(\theta_{xz}, \theta_{yw})$ 的四组平面旋转：
$$(x', y') = R(\theta_{xy})(x, y), \qquad (z', w') = R(\theta_{zw})(z, w)$$
$$(x'', z'') = R(\theta_{xz})(x', z'), \qquad (y'', w'') = R(\theta_{yw})(y', w')$$
随后以相机距离 $d_{\text{cam}} > 1.5$ 执行 $4\text{D} \to 3\text{D}$ 球极投影及弱透视二维投影：
$$\mathbf{p}_{3D} = \frac{d_{\text{cam}}}{d_{\text{cam}} - w''}(x'', y'', z''), \qquad \mathbf{p}_{2D} = \frac{s}{1 - \eta_{\text{persp}} \cdot 0.25 \cdot p_z}(p_x, p_y)$$
每条棱连接汉明距离为 $1$ 的一对四维顶点，仅靠二维带状笔画即可连续呈现四维内外翻转奇观。

---

## 6. 参考 `WastFn` ABI 契约

标准库 `SphericalGuide.wast` 与 `Rotor4D.wast` 模块暴露无状态纯 S-表达式 / WASM 入口：
* `read_base_point(loop_id) -> (u, v)`（4D 模式为 `(theta_xy, theta_zw, theta_xz, theta_yw)`）
* `read_rbf_delta(pole_id, node_idx) -> (dx, dy)`
* `emit_covariant_offset(stroke_id, node_idx, dx, dy)`
* `emit_z_order_swap(stroke_id, sorted_order)`
* `eval_manifold_step(bundle_state, dt) -> (displaced_nodes, z_orders, sdf_alpha)`
