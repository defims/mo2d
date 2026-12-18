---
type: Reference
title: "mo2d 创世母本标准库（v5.0 SF 十全十美正交精简版）"
description: 与《mo2d 技术白皮书 v5.0（线–场架构）》严格对齐的创世母本标准库：按“线生场统摄母本（3 颗）/ 空间效应场母本（3 颗）/ 演化与媒介场母本（4 颗）”SF 二元分类收敛为 10 颗互不重叠的正交创世母本，全部由零特权 Flag 的双缓冲 Stroke 构成。
tags: [genesis-seed-world, v5.0, stroke-field, standard-library, wast, sdf, 3d-4d, typography, audio, skinning]
status: draft
generated: { by: zcode-agent/gemini-4-hydrogen, at: "2026-12-18T07:25:00Z" }
sources:
  - id: whitepaper-v5
    resource: /whitepaper-v5.zh-CN.md
    title: "本 bundle:mo2d 技术白皮书 v5.0（线–场架构）"
  - id: core-physics
    resource: /genesis-seed-world/core-physics-loops.zh-CN.md
    title: "本 bundle:创世母本 Part 1（核心物理与媒介）"
  - id: spatial-compass
    resource: /genesis-seed-world/spatial-compass-loops.zh-CN.md
    title: "本 bundle:创世母本 Part 2（空间观测台与 3D/4D）"
---

[English](standard-library.md) | **简体中文**

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# mo2d 创世母本标准库（v5.0 SF 正交十母本定稿版）

**版本：** v5.0 SF（线–场架构 10 颗正交母本定稿） | **理论基石：** [技术白皮书 v5.0 SF](../whitepaper-v5.zh-CN.md)

在白皮书 v5.0 的**线–场二元对偶**与**通用场—参考线双向标架公理**统摄下[^whitepaper-v5]，[Part 1（核心物理与媒介母本集）](core-physics-loops.zh-CN.md)[^core-physics] 与 [Part 2（创世空间观测台母本集）](spatial-compass-loops.zh-CN.md)[^spatial-compass] 中的演化原型正式按 **SF 分类法** 收敛为 **10 颗互不重叠的正交创世母本**。每一颗母本均完全由零特权 Flag 的双缓冲有向 `Stroke` $s = (\gamma_t, \gamma_{t-\Delta t}, r, k)$ 构成。

---

## 十颗正交创世母本 SF 二元分类总览

### 第一类：线生场统摄母本（`Stroke -> Field` —— 以线生场、双向引导）

1. **`@seed/binder_universal_field_guide`（通用场绑定器 / 免刷权重曲线蒙皮）**
   * **场机制**：高刚度骨架线（$k_b = 1.0$）依压感半径包络 $r_b(u)$ 直接定义平滑胶囊 SDF 权重 $w_j(\mathbf{x}_0)$，经 Frenet 标架 $(\mathbf{T}_b, \mathbf{N}_b)$ 驱动皮肤形变，同时同环兼容低刚度 Verlet 飘带（$k < 0.4$）与曲率索引 CoW 灵魂差分 $\Delta_{\text{style}}(f_k)$。
   * **实时手势**：拖拽骨尖自动解算 XPBD+FABRIK IK；捏粗骨头半径光环调节蒙皮引力域；在弯曲态直接捏皮肤即自动记录 CoW 姿态残差（整合 `@seed/chip_curve_skinning`[^core-physics]）。
2. **`@seed/guide_3d_projection_armature`（3D 解析投影骨架与张量线稿投影仪）**
   * **场机制**：通过解析圆锥曲线（`AnalyticConicProjector`）与 3D 网格/SDF 轮廓折痕投影（`Project3DLineArt`）将三维流形降维为带 `feature_key` 的零特权有理贝塞尔 `Stroke`，旋转/消隐时自动继承 Frenet CoW 手绘灵魂差分。
   * **实时手势**：**直接推拉画布上任意投影经纬线/十字线即可在指尖实时逆向旋转 3D 头部**；原位长按 `0.32s` 克隆（`Fork`）加粗独立线条（整合路米斯球头、灭点射线与 3D 张量投影仪[^spatial-compass]）。
3. **`@seed/rig_deformable_ref_weights`（可形变参考几何自动权重场）**
   * **场机制**：多动作仅存减 0 帧纯差分 $\Delta_i = G_i - G_0$；画布上可自由捏形的二维参考闭合环 $l_{\mathcal{M}}$ 由边界 SDF 穹顶 $\mathbf{S}_{\mathcal{M}}$ 与测地 Shepard-Voronoi 核自动导出归一化权重 $\mathcal{W}_i$，并支持随手钉入/划断的 `a_fix` PSD 残差锚点。
   * **实时手势**：捏变形参考环轮廓（正圆 ↔ 竖椭圆 ↔ 动漫快切超椭圆）切换转面手感，滑动游标混合 3D/4D 姿态[^spatial-compass]。

---

### 第二类：空间效应场环（`Environment Field -> Stroke` —— 场推线演、局域隔离）

4. **`@seed/env_force_streamline`（弯曲向量力场流线环境）**
   * **场机制**：环内有向引导线 $s_{\text{force}}$ 依弧长 $L_g$ 产生切向推力 $\alpha(L_g)\mathbf{T}_g(u^*)$ 与管状向心引导 $\beta(\gamma_g(u^*) - \mathbf{x})$，其中 $\alpha(L_g) = \text{clamp}((L_g - 14) \cdot 3.8,\, 0,\, 680)$。
   * **实时手势**：竖直向下=重力；缩成一点 $<14\,\text{px}$=零重力失重；弯成 S 形=驱动飘带与粒子流转的曲线风力涡流（升级自 `@seed/env_gravity_well`[^core-physics]）。
5. **`@seed/env_liquid_fusion`（尖角保护液态 SDF 融合环）**
   * **场机制**：尖角保护型 Smooth-Min（`smin`, $k_b > 0$）仅在 $|d_A - d_B| < k_b$ 邻域激活液态拉丝与预乘 RGB 渐变，远端锐角保持绝对清晰并支持跨拓扑场变形。
   * **实时手势**：把彩色图形或破壳文字拖近即见液态融合肉桥，拉伸外环 `smin` 短线调节黏度[^core-physics]。
6. **`@seed/env_sandbox_shield`（空间代数效应安全沙盒环）**
   * **场机制**：遵循环膜局域性公理拦截环内发射的 `Destroy` 或 `ExternalIO` 效应，就地转为无害波纹或外环待批确认虚线。
   * **实时手势**：将待测 `(L => R)` 规则拖入沙盒内安全沙箱验证[^core-physics]。

---

### 第三类：演化逻辑与媒介场环（`Field <-> Signal / Media Tensor` —— 节拍、重写与多模态降维）

7. **`@seed/chip_hooke_oscillator`（胡克弹性阻尼与周期唱针钟）**
   * **场机制**：统一胡克弹性 XPBD 关节约束与匀速圆周振荡轨道，外壁引脚导出归一化相位 `cursorU` $\in [0, 1)$ 与正弦波 $\sin(2\pi u)$。
   * **实时手势**：拉伸刚度/阻尼刻度或放大轨道圆环，驱动角色节拍扇翅、呼吸或物理悬挂[^core-physics]。
8. **`@seed/rule_visual_rewrite`（视觉 `(L => R)` 符号重写规则对）**
   * **场机制**：画布上以箭头相连的左触发明环 $L$ 与右产物环 $R$ 自动降维编译为由 GPU 窄带碰撞触发的纯函数 `WastFn`。
   * **实时手势**：在 $L$ 内手绘碰撞条件、在 $R$ 内画产物或火花脉冲，零代码编写游戏交互与战斗规则[^core-physics]。
9. **`@seed/text_shaper_flow`（弧线基线与透视顶线可变排版环）**
   * **场机制**：`TensorBuffer<1, u8>` 可变字体 + HarfBuzz `FontShaper.wast` 沿基线 $\gamma_{\text{base}}(u)$ 切向排布字形，可选顶线 $\gamma_{\text{top}}(u)$ 由 $\|\gamma_{\text{top}}(u) - \gamma_{\text{base}}(u)\|_2$ 平滑缩放透视字高，并支持按需 CoW 破壳转曲。
   * **实时手势**：弯折基线让文字沿弧线流动，拖拽顶线捏出透视梯度，放大并推拉任一字形瞬间破壳融化[^core-physics]。
10. **`@seed/synth_pitch_envelope`（音高轨迹与半径响度声波合成环）**
    * **场机制**：`TensorBuffer<1, f32>` + 音频引导线随播放游标 `cursorU` 经 `mo2d-field-audio` 实时发声：纵向位移调制音高 $f = f_0 \cdot 2^{\Delta y / 48}$，胶囊局部半径 $r_g(u_{\text{cur}})$ 调制音量包络。
    * **实时手势**：上下弯折波纹曲线弹奏旋律变化，捏粗/捏细引导线局部半径调节动态响度包络[^core-physics]。
