---
type: Reference
title: "RFC-003：纯函数 WAST 沙盒 ABI、视觉规则降维编译与空间代数效应协议"
description: 定义挂载于闭合环的 WastFn 零副作用字节码沙盒铁律、画布连线几何不变量到 WAST 引脚签名的绑定规则、视觉重写规则 (L => R) 三步降维编译算法，以及基于空间包含树的代数效应冒泡路由协议。
tags: [rfc-003, spec, wast, wasm, abi, effects, rewrite-rules]
status: draft
generated: { by: zcode-agent/gemini-4-hydrogen, at: "2026-12-17T08:01:16Z" }
sources:
  - id: whitepaper-v4
    resource: ../whitepaper-v4.zh-CN.md
    title: mo2d 技术白皮书 v4.2
---

[English](03-wast-effect-abi.md) | **简体中文**

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# RFC-003：纯函数 WAST 沙盒 ABI、视觉规则降维编译与空间代数效应协议
**模块归属：`mo2d-compute / wasm-abi` | 状态：Draft Standard | 核心原则：零隐式副作用、空间包含即效应捕获**

---

## 1. 纯函数沙盒铁律（Pure Functional Sandbox Contract）

所有挂载于闭合环的 `WastFn` 模块在编译加载期必须通过静态字节码校验器（Validator）[^whitepaper-v4]：

1. **禁止可变静态全局内存**：禁止跨帧持久化线性内存写入（帧内临时栈帧在每次 `eval` 返回后清零重置），杜绝一切隐藏内部状态。
2. **禁止越界拓扑访问**：`WastFn` 只能读取自身宿主闭合环外壁已连接的**输入膜引脚（Input Portal Pins）**及直接子实体的当前几何测度，无权通过全局 ID 检索外部世界。
3. **输出唯差分脉冲**：一切对世界的修改只能通过调用标准 `mo2d_effect::emit_*` 导入函数向输出膜引脚发射效应令牌。

---

## 2. 几何线属性到 WAST 类型签名的标准绑定表

当一条画布连线焊入 `WastFn` 环壁引脚时，内核自动按目标引脚类型提取源笔画的无损几何不变量：

| WAST 引脚参数类型 | 焊接普通开曲线时提取的几何值 | 焊接闭合环或游标轨时提取的几何值 |
| :--- | :--- | :--- |
| `f32`（标量） | 笔画当前总弧长 $L(\gamma_t)$（拉长短线即调大参数！） | 游标点在轨线上的归一化弧长比例 $u \in [0.0, 1.0]$ |
| `(f32, f32)`（二维向量） | 有向笔画首尾位移向量 $\gamma_t(1) - \gamma_t(0)$ | 闭合环面积质心坐标 $\mathbf{c}_t = (c_x, c_y)$ |
| `(f32, f32, f32, f32)`（动量态） | 起点坐标 $(x_t, y_t)$ + 韦尔莱瞬时动量 $(x_t - x_{t-\Delta t}, y_t - y_{t-\Delta t})$ | 闭合环质心坐标 + 质心平移韦尔莱动量向量 |
| `StrokeSliceHandle (i32)` | 曲线只读控制点切片句柄（供遍历曲率或做字体塑形） | 环内直接子笔画集合的只读迭代器句柄 |

---

## 3. 视觉重写规则 $(L \Longrightarrow R)$ 降维编译算法（Desugaring Pipeline）

用户手绘的“左匹配环 $l_L \xrightarrow{s_{\Rightarrow}} $ 右结果环 $l_R$”不设立独立运行时，在箭头闭合瞬间按以下三步即时编译为 `WastFn`：

1. **锚点血缘对齐（Interface Extraction $K = L \cap R$）**：
   扫描 $l_L$ 与 $l_R$ 内部子图：凡在 $l_R$ 中由 $l_L$ 内元素通过 `Fork` 克隆而来的笔画（具有原型态射 $\pi(s_R) = s_L$），标记为**保留接口锚点 $k \in K$**；仅存在于 $l_L \setminus K$ 的笔画标记为**待销毁匹配项**；仅存在于 $l_R \setminus K$ 的新笔画标记为**待生成模板**。
2. **左环编译为空间碰撞谓词引脚**：
   将 $l_L$ 内的拓扑特征（如“属于母本 `@seed/arrow` 的线与属于 `@seed/slime` 的闭合环发生 SDF 接触 $d \le 0$”）注册至存储核的瓦片 BVH 接触监听器，生成触发输入流 `(match_tuple_a: i32, match_tuple_b: i32, contact_pt: v2f)`。
3. **右环编译为三相差分发射指令序列**：
   自动合成一段极简 `WastFn` 函数体：
   * 对每个保留锚点 $k \in K$：若其在 $l_R$ 中存在相对位移或残影拉伸，发射 `emit_covariant_offset` 或 `emit_verlet_impulse`（进入 Phase 1）；
   * 对每个待生成模板 $s^+ \in R \setminus K$：发射带接触点局部坐标系变换的 `emit_fork_template`（进入 Phase 2）；
   * 对每个消失项 $s^- \in L \setminus K$：发射 `emit_destroy_entity` 或 `emit_cut_at_contact`（进入 Phase 3）。

---

## 4. 空间代数效应冒泡协议（Spatial Algebraic Effect Routing）

```wast
;; 标准代数效应请求原语：向包裹当前实体的外层闭合环请求环境服务或外部 IO
(import "mo2d_effect" "perform_spatial_effect"
  (func $perform
    (param $effect_tag i32)    ;; 如 TAG_GRAVITY=1, TAG_RANDOM=2, TAG_AUDIO_OUT=3, TAG_HTTP_GET=4
    (param $payload_vec v128)  ;; 效应请求参数包
    (result v128)              ;; 最近一层外包 Handler Loop 拦截后同步返回的响应值（如局部浮力加速度）
  )
)
```

* **空间冒泡解析律**：当实体 $s$ 触发 `perform(TAG, payload)` 时，内核沿直接包含树 $\mathcal{T}_{\text{loop}}$ 向上遍历祖先链 $l_1 \sqsubset_1 l_2 \sqsubset_1 \dots \sqsubset_1 \mathcal{U}_{\text{root}}$：
  1. 若某外包环 $l_k$ 挂载了匹配 `TAG` 的拦截引脚，立即将请求转交 $l_k$ 处理并返回其重载值（例如“水下区域闭合环”拦截 `TAG_GRAVITY`，返回向上浮力与高流体阻尼）。
  2. 若外包环为沙盒隔离环（Sandbox Loop），则一切外部网络/文件 `TAG_HTTP_*` 效应被强制挂起，并在沙盒环外壁生成一条闪烁的待审批幽灵虚线引脚；唯有人类亲手将该虚线焊通至顶层环境接口，效应方可放行。
