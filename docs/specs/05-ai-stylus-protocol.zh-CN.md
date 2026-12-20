---
type: Reference
title: "RFC-005 (v8.1 SF)：人机同构虚拟笔触协议与零翻译直通规范"
description: 定义 v8.1 SF 下 AI 零心算卸载原则、mo2d-stroke 导出的内禀拓扑空间摘要（<150 Tokens/环）、无量纲坐标 (u, n) 与解析锚点、零翻译直通四对可逆原语（push/-push、split/join 附闭合环 1->1 open/close、draw|fork/erase、snap/unsnap、field）与 MVCC branch_id（? / pick）的流式语法及反向手势序列化闭环。
tags: [rfc-005, spec, stroke-field, v8.1, stroke-op, ai-stylus, math-offloading, frenet, spatial-digest, mvcc, streaming, few-shot]
status: draft
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-20T07:53:43Z" }
sources:
  - id: whitepaper-v8
    resource: ../whitepaper-v8.zh-CN.md
    title: "mo2d 技术白皮书 v8.1（形式化验证与数值反例门禁闭合版）"
  - id: rfc-001
    resource: ./01-stroke-arena-layout.zh-CN.md
    title: RFC-001 (v3.0 / v8.1 SF) 射影笔画存储核布局、MVCC 叠层与严格可逆 StrokeOp 规范
  - id: rfc-003
    resource: ./03-field-wast-abi.zh-CN.md
    title: RFC-003 (v3.1 / v8.1 SF) 一元 FieldFn ABI 与只读结构化存储 SSA 规范
---

[English](05-ai-stylus-protocol.md) | **简体中文**

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# RFC-005：人机同构虚拟笔触协议与 AI 零心算几何卸载规范
**版本：v5.1 SF / v1.1（`mo2d-stroke / ai-stylus`） | 状态：Draft Standard | 核心原则：`StrokeOp` 100% 同构、零中间翻译层、流式单行幂等**

---

## 1. 第一性原理洞察：大语言模型的几何盲区与算力卸载

自回归大语言模型（LLM / VLM）具有极强的**拓扑关系推理、母本组合联想与符号公式编写能力**，但其**全局笛卡尔绝对像素心算、三角函数旋转与贝塞尔切线控制点计算能力极差**。同时，若为 AI 专门发明一套包含数十个高级语义动词的外部命令集（如 `bulge / smile / align_grid`），不仅会陷入有限词汇表膨胀陷阱，更会制造“人类用笔、AI 调特权 API”的双轨制割裂[^whitepaper-v8]。

**mo2d 破局公理（Parametric Virtual Stylus & Math Offloading）**：
> **废除 AI 专属高级动词库！** AI 拥有一根与人类物理手指严格同构的“参数化虚拟笔尖”——人类在屏幕空间挥动笔尖，AI 在参考线内禀 Frenet 标架空间 `(u, n)` 挥动笔尖；AI 仅输出定性分位比例与拓扑意图，一切精确交点求根、三维透视缩短、样条平滑拟合与防重叠排布 **100% 卸载至引擎“线–场内核”代算**！

---

## 2. 输入端：内禀空间拓扑摘要（Textual Spatial Digest —— 免看图空间感知）

为使纯文本 LLM 无需依赖高开销像素截图即可“看懂”画布几何（多模态视觉仅作为 5% 自由无名涂鸦冷启动与最终审美验收的可选增益），`mo2d-stroke` 存储核[^rfc-001]按视口焦点自动导出高密度**内禀标架摘要**（典型单环上下文 `< 150 Tokens`）：

```text
# Focus: loop $head (fork @seed/guide_3d_head, compass=(yaw:+0.35, pitch:-0.10))
# Field Guides (Intrinsic Basis - Math Pre-computed by Engine):
  guide $center : arc_len=180.0, bend=+0.22, foreshorten(left=1.18x, right=0.74x)
  guide $brow   : crosses $center at cross($center, $brow) [u=0.42]
# Children (projected onto nearest guide's (u, n) frame, n in units of guide radius r):
  loop   $eye_l : at $brow(u=quarter, n=-0.05), scale=0.22, z=front
  loop   $eye_r : at $brow(u=three_quarter, n=-0.05), scale=0.16 (auto_foreshortened)
  loop   $jaw   : encloses [$eye_l, $eye_r], min_clearance=0.18r [SAFE]
# Active Warnings: NONE (or e.g. [OVERLAP: $mouth breaches $jaw at u=0.82])
```

* **算力预卸载**：三维球面左右透视压缩比（`1.18x` vs `0.74x`）、参考线交点、包络边界安全余量（`min_clearance`）与越界碰撞告警均由引擎几何核预先算妥并以定性符号呈现，AI 零浮点阅读负担。

---

## 3. 零心算内禀坐标与符号锚点糖（Zero-Arithmetic Coordinate Sugar）

AI 在指定落笔或形变位置时，严禁输出屏幕绝对像素 `(x, y)`，统一使用锚定于任意目标线/参考线 `$g` 上的无量纲局部标架坐标 `$g(u, n)`：

* **`u`（切向弧长比例）**：取值 $[0, 1]$，原生内置免小数分位常量：
  * `start` (`0.0`)、`quarter` (`0.25`)、`mid` (`0.5`)、`three_quarter` (`0.75`)、`end` (`1.0`)；
* **`n`（法向偏移倍数）**：以该处参考线半径包络 $r_g(u)$ 或父环特征半径为单位的无量纲偏移（随物体缩放、旋转与 3D 透视弯曲自动共变缩放）；
* **解析几何求值算子（Engine-Evaluated Anchors）**：
  * `cross($g1, $g2)`：由引擎解析求取两条曲线的精确平面交点（AI 无需估算交点数值）；
  * `mirror($target, across=$guide)`：由引擎按参考线当前三维投影曲率与缩短率精确计算镜像对称位形；
  * `center_of($loop)`：闭合环内部最大内切圆中心（极点）。

---

## 4. 输出端：零翻译层直通语法（Direct `FromStr` to `TransactionEnvelope`）

AI 流式输出的每一行文本均**无中间 AST 转换或映射表**，按空格分词后直接 1:1 映射至 `mo2d-stroke::TransactionEnvelope`（`StrokeOp`，`RFC-001`）[^rfc-001]：

| 原语指令 | 对应内核 `StrokeOp` 与相序 | 语法签名与引擎代算职责 |
| :--- | :--- | :--- |
| **`push` / `-push`** | `StrokeOp::Push` *(Phase 1)* | `push $target[.prev] at($u) vec(dt, dn, [dz], [drho]) [rad=0.3]`<br>基于快照标架的四维度量微扰（同标架下与 `-push` 严格互逆）：推法向 `dn`、调深度 `dz`、改对数半径 `drho`，或指定 `$target.prev` 注入逆变弹弓冲量。 |
| **`split` / `join`** | `StrokeOp::Split` / `Join` *(Phase 2)* | `split $target at($u) as $right_id` / `join $first $second`（闭合环剪开/重闭使用 `1->1` 态射 `open` / `close`）<br>无损段切片重分并同步迁移 `MembranePin` 参数（替代已废除的 `StrokeOp::Cut`）。 |
| **`draw` / `fork` / `erase`** | `StrokeOp::Draw` / `Fork` / `Erase` *(Phase 3A)* | `draw $id [into $loop] on $guide [...] [closed]`、`fork @proto as $new_id [...]`、`erase $target`<br>落线、零拷贝克隆，或归档至 MVCC 墓碑槽执行零元吸收销毁（`0 ⊗ δ = 0`）。 |
| **`snap` / `unsnap`** | `StrokeOp::Snap` / `Unsnap` *(Phase 3B)* | `snap $a[.end] -> $b[.pin_or_loop]` / `unsnap $a[.end]`<br>磁吸锁存或解绑 `MembranePin` / 顶层外设边界引脚，并发冲突按 `(envelopeId, agentId)` 确定性全序仲裁。 |
| **`?` / `pick`** | `TransactionEnvelope.branch_id` *(MVCC 叠层)* | `?push ... #branch_k` \| `?draw ...` \| `?fork ...` 与 `pick #branch_k`<br>`?` 前缀将指令路由至正交只读的 MVCC `Overlay_k` 分支（彻底废除 `IS_SUPERPOSITION` 标志位）；人类点选或 `pick` 执行受检三路合并 `commit_branch(k)`。 |

*(附：向闭合环挂载一元只读结构化存储 SSA 纯函数场的声明原语为 `field $host_loop "(module ...)"`，严格遵循 `RFC-003` 沙盒铁律[^rfc-003]，由内核自动双目标编译至 GPU WGSL 或 CPU SIMD。)*

---

## 5. 人机双向互译闭环（Human-to-Stylus Few-Shot Imitation）

由于上述 5 条 `StrokeOp` 原语与人类物理触控在代数上严格双射，内核内置**反向手势转译器（Reverse Stylus Serializer）**：

* 人类在画布上每落一笔、每推拉一次轮廓、每磁吸一根引脚或每挥刀划切，引擎实时将其投影反解为最近参考线标架下的 `draw` / `push` / `snap` / `cut` 文本行追加至会话历史窗口。
* **零微调少样本模仿（In-Context Style Transfer）**：人类只需亲手示范修改角色左半边脸的两笔，AI 在上下文中直接读到人类手势对应的精确 `(u, n)` 参数笔触序列，即可原汁原味模仿人类的笔锋粗细顿挫与夸张幅度，自动补全右半边或后续动作极点！

---

## 6. 端到端流式交互帧完整示例（`Direct FromStr`）

人类意图：*“起手生成一个 3D 头骨母本，照着参考线补上不走样的双眼和右眉刀疤，推尖下巴并接好碰撞音效，最后给两条发射弧线让我挑一条高的。”*

```text
# 语法范式：[?] <push | draw | fork | snap | cut | pick | wast> <args...>

fork @seed/guide_3d_head as $head at canvas(mid, mid)
fork @seed/anime_eye as $eye_l into $head at $head.brow(quarter, 0.0)
fork $eye_l as $eye_r into $head at mirror($eye_l, across=$head.center)
draw $scar into $head on $head.brow [(0.68, +0.25, 2.2) -> (three_quarter, -0.15, 0.4)]
push $head.jaw at(mid) vec(0.0, +0.22, 0.0) rad=0.35
snap $head.on_collide -> $head.synth_clang.trigger

# 投射两条弹弓试射幽灵虚线 (? 前缀直接置位 envelope.is_ghost = true)
?push $head.prev at(mid) vec(-3.5, +1.8, 0.0) rad=1.0 #ghost_low_arc
?push $head.prev at(mid) vec(-2.0, +4.2, 0.0) rad=1.0 #ghost_high_arc

# 人类轻触或 AI 确认采纳高抛弧线时：
pick #ghost_high_arc
```
