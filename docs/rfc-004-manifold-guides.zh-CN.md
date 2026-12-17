---
type: Reference
title: "RFC-004：3D/4D 流形展开操纵环与球面融合数学规范"
description: 定义二维底空间操纵环（SphericalCompassLoop、CyclicOrbitLoop、Manifold4DRig）、四极点 RBF 椭球球面耦合、动态 Z 序遮挡翻转与环膜裁剪、360° Hermite SDF 转面及 Rotor4D 克利福德双旋转规范。
tags: [rfc-004, manifold, so3, so4, rbf, sdf, wast]
status: draft
generated: { by: zcode-agent/gemini-4-hydrogen, at: "2026-12-17T07:58:06Z" }
sources:
  - id: rfc-004-spec
    resource: specs/04-manifold-guides-3d-4d.zh-CN.md
    title: RFC-004 独立工程与数学规格（docs/specs/04-manifold-guides-3d-4d.zh-CN.md）
  - id: whitepaper-v4
    resource: whitepaper-v4.zh-CN.md
    title: mo2d 技术白皮书 v4.2
---

[English](rfc-004-manifold-guides.md) | **简体中文**

# RFC-004 摘要：3D/4D 流形展开操纵环与球面融合数学规范

> 完整工程规格书见 [`docs/specs/04-manifold-guides-3d-4d.zh-CN.md`](specs/04-manifold-guides-3d-4d.zh-CN.md)[^rfc-004-spec]。本规范对内核侵入度为 **0**，严格基于 v4.2 标准固化闭合环、`WastFn` 芯片、环膜虫洞引脚与 2D 连续 SDF 场实现[^whitepaper-v4]。

## 1. 三类二维展开控制器（$\mathcal{B}^D$）

1. **`SphericalCompassLoop`（$SO(3)$ 球面正交罗盘环）**：外圈强刚度闭合环（$k=1.0$）、正交经纬十字弧映射 $(u, v) \in [-1, 1]^2$（$u^2+v^2 \le 1$）、带柔和归中阻尼弹簧的**双缓冲 Verlet 惯性游标点** $(\gamma_t, \gamma_{t-\Delta t})$（支持轻弹过冲与呼吸感），以及三条环膜虫洞引脚：`Pin_Out_Yaw`（$0^\circ$）、`Pin_Out_Pitch`（$90^\circ$）与底部调节透视膨胀度 $\eta_{\text{persp}} \in [0, 1]$ 的 `Pin_Param_FoV` 弧长控制线。
2. **`CyclicOrbitLoop`（$S^1$ $360^\circ$ 环形轨道）**：闭合圆环 $\theta \in [0, 2\pi)$ 配合多视角锚点与 Hermite 平滑阶跃 $\alpha(\theta) = 3\tau^2 - 2\tau^3$ 驱动跨拓扑 SDF 接力过渡 $d_{\text{active}} = (1-\alpha)d_{\text{front}} + \alpha d_{\text{back}}$。
3. **`Manifold4DRig`（3D $\times$ 第四维 $w$ 导轨与 `Rotor4D.wast` 克利福德双旋转）**：支持复合 $(u,v) + w \in [0,1]$ 张量积插值 $\Delta(u,v,w) = (1-w)\Delta_0(u,v) + w\Delta_1(u,v)$，以及双罗盘四角度 $(\theta_{xy}, \theta_{zw}, \theta_{xz}, \theta_{yw})$ 驱动的 16 顶点 / 32 棱 4D 超立方体（Tesseract）$SO(4)$ 球极投影翻转。

## 2. 椭球法向恢复、四极点 RBF 与 Z 序翻转

* **椭球法向恢复**：$\tilde{z} = \sqrt{\max(0, 1 - \rho_{\text{depth}}(\tilde{x}^2 + \tilde{y}^2))}$，球面耦合权重 $w_x = \sin\theta\cos\phi / \sin\theta_{\max}$、$w_y = \sin\phi / \sin\phi_{\max}$（$\theta_{\max}=\phi_{\max}=\pi/3$）精准映射四极点（$\Delta_R, \Delta_L = \mathcal{M}_x(\Delta_R), \Delta_U, \Delta_D$），叠加法向透视膨胀项 $\tilde{z}\cdot\eta_{\text{persp}}\cdot (R(\theta,\phi)\tilde{\mathbf{n}} - \tilde{\mathbf{n}})_{xy}$，彻底消除 $45^\circ$ 对角线坍缩。
* **动态 `ZOrderDelta` 与环膜裁剪**：伪深度 $Z(l_k \mid \theta, \phi) = \tilde{x}_k\sin\theta\cos\phi - \tilde{y}_k\sin\phi + \tilde{z}_k\cos\theta\cos\phi$ 实时交换 `createdOrder`（如转过 $\pm 22^\circ$ 时左右耳自动翻入脸廓前后），五官子节点受外层 `l_face` 环膜裁剪。
* **纯函数 ABI 契约**：`SphericalGuide.wast` 与 `Rotor4D.wast` 仅暴露 `read_base_point`、`read_rbf_delta`、`emit_covariant_offset`、`emit_z_order_swap` 与 `eval_manifold_step`。
