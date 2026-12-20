---
type: Reference
title: "创世母本画布蓝图（Part 1）：核心物理、媒介与效应母本标准集"
description: 定义引擎首次启动时画布左上象限“创世母本花园”[-1000,-1000]~[0,0]预置的 9 个最小完备物理、液态融合、安全沙盒、运动学、曲线骨骼蒙皮、声波合成与现代字体母本，实现零代码 Fork 即活与拉线调参。
tags: [genesis-seed-world, seeds, physics, smin, wast, audio, typography, skinning]
status: deprecated
generated: { by: zcode-agent/gemini-4-hydrogen, at: "2026-12-18T07:25:00Z" }
sources:
  - id: whitepaper-v5
    resource: ../whitepaper-v5.zh-CN.md
    title: mo2d 技术白皮书 v5.0（线–场架构）
  - id: rfc-003
    resource: ../specs/03-field-wast-abi.zh-CN.md
    title: RFC-003 (v5.0 SF) 纯函数 WAST 场 ABI 与张量降维成线协议
---

[English](core-physics-loops.md) | **简体中文**

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# 创世母本画布蓝图（Part 1）：核心物理、媒介与效应母本标准集
**坐标象限：Genesis Garden `[-1000, -1000] ~ [0, 0]` | 设计准则：肉眼自解释、拖出即活、拉短线即调参**

---

## 1. 环境效应处理器环（Spatial Effect Handler Loops）

把任何手绘涂鸦或角色拖进这些大圈里，它们就自动获得对应的物理法则[^whitepaper-v5][^rfc-003]：

1. **`@seed/env_gravity_well`（重力场环境环）**
   * **视觉形态**：淡蓝色圆角大矩形闭合环，环底壁中心垂下一根带坠子的铅垂短线 $s_g$。
   * **交互直觉**：任何拖入环内的非固定笔画自动受重力下落；**手指拉长铅垂线 $s_g$ = 重力变强，把铅垂线掰歪 $45^\circ$ = 斜向风场重力，把铅垂线推缩成一点 = 零重力太空！**
2. **`@seed/env_liquid_fusion`（液态融合场环）**
   * **视觉形态**：青紫色柔光闭合环，左壁外露一根水滴状张力调节短线 $s_{kb}$（控制 `smin` 平滑半径 $k_b$）。
   * **交互直觉**：把几个彩色图形或破壳文字塞进环里，拉长外露短线 $s_{kb}$，里面的所有图形立刻像水银/灵动岛一样产生无限锐利的矢量拉丝粘连与色彩渐变融合。
3. **`@seed/env_sandbox_shield`（AI 安全沙盒隔离环）**
   * **视觉形态**：双层虚实相间琥珀色警示环，拦截内部一切 `Destroy`（跨环销毁）与 `ExternalIO`（联网请求）效应并转化为环壁待确认虚线。

---

## 2. 运动学与无状态计算芯片环（Pure `WastFn` Chips）

4. **`@seed/chip_hooke_spring`（胡克弹性阻尼器）**
   * **视觉形态**：两端带磁吸环扣的波浪弹簧胶囊环；腹部外露两根短刻度线：刚度线 $s_k$ 与阻尼线 $s_d$。
   * **用法**：把两端焊在任意两根笔画上（如车身与轮子、或角色躯干与四肢），立刻构成带韦尔莱振荡回弹的物理悬挂关节。
5. **`@seed/chip_oscillator_clock`（周期唱针脉搏环）**
   * **视觉形态**：一个标准正圆环轨道，上面有一颗匀速奔跑的发光游标唱针点；外壁输出归一化周期相位 $u(\tau) \in [0, 1)$ 与正弦波 $\sin(2\pi u)$。
   * **用法**：拉大圆环直径 = 周期变慢；把它的输出线焊到翅膀角度或液态融合半径上，角色立刻开始规律扇翅或呼吸。
6. **`@seed/rule_collision_template`（通用碰撞重写母本 `L => R`）**
   * **视觉形态**：左环画着两颗相撞的小球，一条粗箭头演化线指向右环（右环画着弹开的小球与迸发出的火花脉冲引脚）。
   * **用法**：`Fork` 抄一份出来，把你手绘的“飞剑”拖进左环替换小球 A，把“怪物”拖进左环替换小球 B，再把右环的火花引脚焊到爆炸音效环上——一条专属战斗逻辑零代码成型。
9. **`@seed/chip_curve_skinning`（免刷权重曲线骨骼蒙皮芯片 —— 手绘人物“自动画线机”）**
   * **数学同构定位**：将纯手绘静态人物环升级为与 3D 投影环、字体塑形环完全同构的**参数化动态容器**——以 0 帧手绘笔画集 $G_0$ 为静态基准常量，以高刚度骨架笔画集 $S_{\text{bone}}$ 为动态控制输入，实时按曲线微分标架重绘全身皮肤与衣物线条。
   * **视觉形态**：一颗半透明琥珀色脊椎状胶囊环，左壁为“0 帧皮肤锁定触点”，右壁为“骨架链绑定触点”，腹部外露一根“关节圆润度混合短线 $s_{\text{smooth}}$”。
   * **四大零门槛直觉机制**：
     1. **捏粗骨头即刷权重（SDF Capsule Skinning）**：无需传统软件的三角剖分（Mesh）与刷顶点权重！骨架笔画 $s_b = (\gamma_b, r_b, k_b=1.0)$ 自身的**压感半径包络 $r_b(u)$** 直接定义其胶囊距离场引力域。对任意 0 帧皮肤采样点 $\mathbf{x}_0$，第 $j$ 根骨头的蒙皮权重由胶囊有向距离平滑衰减自动导出：
        $$w_j(\mathbf{x}_0) = \frac{\max\big(0,\; 1 - d_{s_{b,j}}(\mathbf{x}_0) / R_{\text{falloff}}\big)^2}{\sum_m \max\big(0,\; 1 - d_{s_{b,m}}(\mathbf{x}_0) / R_{\text{falloff}}\big)^2 + \epsilon}$$
        *想让肩膀骨头带动更大面积的胸口线条？直接拿手指把肩膀那一段骨架线捏粗一点即可！*
     2. **Frenet 曲线标架防折瘪（Zero Candy-Wrapper Collapse）**：骨头本身就是平滑弯曲的二次有理贝塞尔曲线而非死板折线棍。皮肤点记录 0 帧时在骨架曲线上的最近投影弧长参数 $u_0$ 与局部切法向偏移 $(\delta t_0, \delta n_0)$；当骨架弯曲为新曲线 $\gamma'_{b,j}$ 时，按新 Frenet 标架 $(\hat{\mathbf{t}}'_j(u_0), \hat{\mathbf{n}}'_j(u_0))$ 平滑重绘：
        $$\mathbf{x}' = \sum_{j} w_j(\mathbf{x}_0) \Big( \gamma'_{b,j}(u_{0,j}) + \delta t_{0,j}\hat{\mathbf{t}}'_j(u_{0,j}) + \delta n_{0,j}\hat{\mathbf{n}}'_j(u_{0,j}) \Big)$$
        手肘与膝盖大角度弯曲时永远保持圆润体积，彻底根除传统折线骨骼的关节凹陷折瘪。
     3. **XPBD 天然免配置 IK + 韦尔莱次级飘动**：骨架线受内核 Phase-1 的 XPBD 弧长保持约束（$k=1.0$），拽动手腕末端即自动带动小臂与大臂顺滑联动（天然反向动力学 IK）；而未绑定强骨骼的低刚度发丝、裙摆子线（$k \in [0.1, 0.3]$）仅在根部附着于骨架，运动时自动由双缓冲韦尔莱残影涌现出惯性飘动与弹性回落。
     4. **破壳修衣褶（与 `RFC-003 / RFC-004` 完全统一的 CoW 姿态残差）**：当手臂弯到极限角度想补两笔肌肉隆起或衣褶线时，直接在当前姿势下拿笔 `Morph` 推拉或 `Inject` 添画，修改量自动作为对应骨架曲率姿态下的 PSD 残差差分 $\Delta_{\text{style}}$ 叠加在蒙皮输出之上！

   **配套 `CurveSkinning.wast` 标准 ABI 签名（对齐 RFC-003 v5.0 SF）**：

   ```wast
   ;; mo2d Standard Seed: Curve-to-Curve SDF Frenet Skinning Machine
   (module $mo2d_curve_skinning
     (import "mo2d_stroke" "read_rest_pose_stroke" (func $read_rest (param $stroke_idx i32) (param $dst_ptr i32) (result i32)))
     (import "mo2d_stroke" "read_bone_curve_curr"  (func $read_bone (param $bone_idx i32) (param $dst_ptr i32) (result i32)))
     (import "mo2d_field"  "emit_projected_stroke" (func $emit_proj (param $feature_key i64) (param $seg_ptr i32) (param $seg_cnt i32) (param $k f32)))

     (func (export "eval_curve_skinning")
       (param $skin_group_id i32)
       (param $bone_count i32)
       (param $joint_smoothness f32) ;; 来自腹部外露调节短线弧长
       ;; 1. 计算 0 帧各皮肤控制点到各骨架胶囊 SDF 的归一化权重 w_j 与投影参数 (u_0, dt_0, dn_0)
       ;; 2. 读取当前帧 XPBD 解算后的弯曲骨架新 Frenet 标架 (t', n') 合成新控制点
       ;; 3. 以原始笔画 ID 为确定性 feature_key 调用 $emit_proj 输出（内核自动叠加破壳衣褶差分）
     )
   )
   ```

---

## 3. 原生声音与现代文字母本（Media & Typography Seeds）

7. **`@seed/synth_curve_voice`（画线即发声合成器环）**
   * **视觉形态**：横向扁胶囊声道环，内部嵌有一条可自由揉捏的波纹线与起点待命的唱针点。
   * **用法**：不依赖外部 MP3！用手指把里面的波纹线推成平滑正弦波就是柔和木琴音，划成密集高频锯齿就是复古街机电音，捏粗前半段就是重音起振；给左端触发脚通一个碰撞脉冲，唱针滑过即刻发声。
8. **`@seed/text_shaper_paragraph`（多语种可变字体基线环）**
   * **视觉形态**：一条柔和的水平基线笔画，上方悬浮“Aa 永”字样段落环（内置开源可变字体字节张量 + HarfBuzz `WastFn` 塑形核）；环壁外露“字重粗细线 `wght`”与“斜度线 `slnt`”。
   * **用法**：抄出来输入任意多国文字或 Emoji；掰弯底部基线即沿任意曲线流动排版；双指放大钻进某一个字轻轻一推，该字瞬间破壳转曲为可物理切割与液态融合的闭合贝塞尔环簇。
