---
type: Design Document
title: "mo2d 技术白皮书 v5.1：线–场架构（Stroke–Field Architecture, SF）定稿版"
description: mo2d v5.1 顶层架构宪法——确立 Stroke（有形之笔画）与 Field（无形之统摄场）二元对偶总纲、零特权位双缓冲笔画、通用场—参考线双向标架公理、全栈唯一同构五原语（push / draw / fork / snap / cut 附 ? / pick 与 wast）、环膜局域性与三相分层归约，以及 GPU 常驻四核 SF 硬件协同拓扑。
tags: [whitepaper, v5.1, stroke-field, sf-architecture, stroke-op, lineage-bucket, gpu-resident, nyquist-sdf, dual-target, hypergraph, sdf, smooth-min, membrane-locality, rbf, typography, 3d-4d-atlas, wast, verlet, xpbd]
status: deprecated
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-18T16:06:58Z" }
sources:
  - id: vision-doc
    resource: /vision.zh-CN.md
    title: "本 bundle:愿景"
  - id: whitepaper-v4-doc
    resource: /whitepaper-v4.zh-CN.md
    title: "本 bundle:技术白皮书 v4.4（已替代）"
---

[English](whitepaper-v5.md) | **简体中文**

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# mo2d 技术白皮书 v5.1：线–场架构（Stroke–Field Architecture, SF）

**版本：** v5.1（线–场二元对偶与全栈唯一 `StrokeOp` 原语宪法） | **范围：** 形式化数学与系统架构规范

---

## 摘要

传统创作与仿真引擎长期割裂于“ECS 数据表、图层树、属性面板、时间轴、权重刷与黑盒脚本”的多重壁垒之中。**mo2d v5.1** 将第一性原理收敛至极简二元对偶的 **线–场架构（Stroke–Field Architecture, SF）**[^vision-doc][^whitepaper-v4-doc]：

1. **线（`Stroke` —— 有形之物质本体）**：全宇宙不存在独立图层面板、时间轴、速度寄存器或任何 `IS_GUIDE`/`IS_EDITOR_ONLY` 特权标志位。唯一原子实体是双缓冲带刚度二次有理贝塞尔带状笔画 $s = (\gamma_t, \gamma_{t-\Delta t}, r, k)$，仅保留 3 个纯拓扑与叠加位（`IS_CLOSED_LOOP | CLIP_CHILDREN | IS_SUPERPOSITION`）。
2. **场（`Field` —— 无形之统摄法则）**：任意笔画依其胶囊半径包络 $r(u)$ 与 Frenet 标架 $(\mathbf{T}(u), \mathbf{N}(u))$ 张成连续空间距离场与控制场 $\mathcal{F}_s$；闭合约当环可进一步挂载坍缩为 **`TensorBuffer<D, C>`** 与纯函数 **`WastFn`** 的只读二元负载（`FieldPayload`）。
3. **查改一体（Homoiconic Live World）**：编辑与运行彻底融合——“暂停”仅是顶层时钟步长信号线 $\Delta t = 0$，“导出”仅是相机视口闭合环的空间取景框定，直接推拉任意投影参考线即可在指尖实时反解参数增量。

---

## 1. SF 二元本体论与零特权位契约

### 1.1 万物皆线（`Stroke`）
画布上所有实体、连线、容器、骨骼、字形轮廓与 AI 幽灵提案共享同一 C-ABI SoA 记录：

$$s = \big(\gamma_t,\; \gamma_{t-\Delta t},\; r,\; k,\; \text{flags}\big)$$

* **动量即残影**：位置差分 $\gamma_t - \gamma_{t-\Delta t}$ 无损编码瞬时动量与速度，废除隐式速度寄存器。
* **三种纯拓扑存在形态**：
  * **开曲线（Wire / Body）**：自由笔画或连接同级/环膜引脚的有向信号线。
  * **闭合约当环（`IS_CLOSED_LOOP`）**：围成正环绕数内部域 $\mathcal{D}(l)$，自然形成分形嵌套拓扑森林 $\mathcal{T}_{\text{loop}}$。
  * **幽灵叠加分支（`IS_SUPERPOSITION`）**：AI 或预测器投射的半透明未坍缩候选态（`?` 前缀），不参与确定性物理碰撞，等待人类点选或 AI `pick` 坍缩落盘。

### 1.2 万物皆场（`Field`）
闭合环严格遵守**环膜局域性公理（Membrane Locality）**：禁止跨环穿透飞线，跨尺度信号必须经由环壁两侧**虫洞引脚（Membrane Portal Pins, $u^* \in [0, 1]$）**显式中继。环内高密度外部资源统一坍缩为两类纯正 `FieldPayload`：

1. **`TensorBuffer<D, C>`**：$D$ 维只读采样张量场（$D=1$ 可变字体/PCM 音频/3D 翼边网格；$D=2$ RGBA 图像；$D=3$ 视频体或 3D SDF 体素）。
2. **`WastFn`**：无全局可变状态、零隐式副作用的纯函数 Wasm 算子（含由 `(L => R)` 视觉重写规则降维编译的字节码），仅通过 `mo2d_stroke::*` 读取环膜局域信息，并通过 `mo2d_field::emit_*` 发射演化增量。

---

## 2. 通用场—参考线双向标架公理（Universal Field–Guide Frame Axiom）

单一双向算子彻底统一曲线蒙皮、弧线排版、3D 线稿投影、可形变参考权重环、物理流线与音频合成：

$$\text{正向投影：} \mathbf{G}(\mathbf{p}) = \mathcal{F}_{s_g}(\mathbf{p}), \qquad \text{逆向反解：} \operatorname{Solve}_\theta(\mathbf{s}_{\text{guide}}) = \Delta_{\text{target}}$$

* **正向统摄场**：
  * **免刷权重胶囊蒙皮**：高刚度骨架笔画 $r_b(u)$ 直接定义平滑 SDF 引力域，Frenet 标架 $(\mathbf{T}'_b, \mathbf{N}'_b)$ 消除关节折瘪。
  * **张量降维成线（$\Pi_{\text{wast}}$）**：将字体（`FontShaper`）、音频（`WaveEnvelope`）、图像轮廓（`IsoContourTrace`）与 3D 模型（`Project3DLineArt`）统一投射为带确定性 `feature_key` 的一等公民笔画，并在旋转、重排与背面消隐后无缝继承 **Frenet CoW 灵魂差分 $\Delta_{\text{style}}(f_k)$**。
  * **可形变参考几何权重场**：动作仅存相对于 0 帧的纯差分 $\Delta_i = G_i - G_0$，由任意捏变形的二维参考环 $l_{\mathcal{M}}$ 依边界 SDF 穹顶 $\mathbf{S}_{\mathcal{M}}(\mathbf{x}) = (\tilde{x}, \tilde{y}, (\delta/\delta_{\max})^{\gamma_{\text{profile}}})$ 与测地 Shepard-Voronoi 核自动导出归一化权重，支持随手修图钉入可划断的 `a_fix` PSD 锚点。
* **逆向直接操纵**：拖拽画布上任意 3D 经纬线、文字基线/顶线、风力流线或声波高度线即刻反解参数增量，同时完整保留 `fork`（0.32s 长按撕出）与 `push` CoW 精修。

---

## 3. 连续场渲染、协变/逆变编辑与三相提交

1. **单趟 2D SDF 渲染**：二次有理贝塞尔卡尔丹解析求根同步产出精确胶囊距离与整环绕数，原生支撑尖角保护型 **Smooth-Min（`smin`）** 液态融合与无奇点高斯 **RBF 微分同胚逆映射**（$\det J > 0$，$\|\mathbf{v}\| < \sqrt{e}\,\sigma$）。
2. **协变与逆变分离**：常规 `push` 协变平推 $(\gamma_t, \gamma_{t-\Delta t})$（零虚假飞出）；拖曳琥珀色残影 $\gamma_{t-\Delta t}$（`push $target.prev`）注入逆变弹弓冲量。
3. **三相分层代数归约（`commit_frame`）**：
   * **Phase 1（阿贝尔连续几何相与 XPBD）**：并行累加 `StrokeOp::Push` 协变位移与物理加速度，执行时间校正位置韦尔莱与 4~8 次 XPBD 投影并交换双缓冲页。
   * **Phase 2（连接半格单调生长相）**：幂等合入 `StrokeOp::Draw`、`StrokeOp::Fork`、`StrokeOp::Snap` 与字体惰性破壳展开。
   * **Phase 3（偏序切分与零元吸收相）**：归约 `StrokeOp::Cut`——丢弃指向销毁集 $D^-$（`at_u: None`）的一切增量（$0 \otimes \delta = 0$），按参数降序 $u_{(m)} > \dots > u_{(1)}$ 执行 De Casteljau 切分（`at_u: Some(u)`）。

---

## 4. 全栈唯一同构原语（Human Gesture ≡ AI Token ≡ Kernel `StrokeOp`）

全系统零工具栏按钮、零 API 翻译层。人类屏幕物理触控、AI 参考线内禀标架 `(u, n)` 虚拟笔触（**RFC-005**）与内核三相归约队列共享**完全相同的 5 个物理动作原语 + 1 个叠加态修饰符**：

| 全栈唯一原语 | 归属归约相序 | 人类无模式物理手势（屏幕空间） | AI 流式单行笔触（参考线内禀空间） | 代数群性质 |
| :--- | :--- | :--- | :--- | :--- |
| **`push`** | **Phase 1**<br>*(连续几何相)* | 侧推实线软泥变形 / 捏粗参考线扩权重；拉拽半透明残影线弹弓赋初速 | `push $target[.prev] at($u) vec(dt, dn, dr) rad=0.3` | **阿贝尔交换群**<br>*(向量加法叠加)* |
| **`draw`** | **Phase 2**<br>*(单调生长相)* | 空白处果断落笔划出轨迹（首尾相接自动闭合成环） | `draw $id [into $loop] on $guide [(u,n,r) -> ...] [closed]` | **连接半格**<br>*(集合幂等并集)* |
| **`fork`** | **Phase 2**<br>*(单调生长相)* | 长按现成角色、音效环、3D 龙骨或芯片向外撕扯克隆 | `fork @seed_or_id as $new_id [into $loop] [at $anchor]` | **连接半格**<br>*(零拷贝血缘态射)* |
| **`snap`** | **Phase 2**<br>*(单调生长相)* | 将线头拖近环壁虫洞引脚或将徽章拖入父环松手磁吸锁存 | `snap $a[.end] -> $b[.pin_or_loop]` | **连接半格**<br>*(单调增边锁存)* |
| **`cut`** | **Phase 3**<br>*(拓扑消解相)* | 高速横截挥刀切断连线、劈裂图形或划除实体 | `cut $target [at($u)]` *(省略 `at` 为整条销毁)* | **零元吸收 & 逆参数序细分** |
| **`?` / `pick`** | **叠加态观测** | 停顿触发幽灵虚线；轻点或顺势描红任一虚线完成采纳 | 任意原语前加 `?`（如 `?push ...`）投射虚线；`pick $ghost_id` 转正 | **量子态坍缩**<br>*(去除叠加标志位)* |

*(注：向闭合环挂载无状态纯函数场的唯一造场原语全栈统一为 **`wast`**，对应 `FieldPayload::WastFn` 字节码注入。依据 **RFC-005**，引擎向 AI 导出单环 `<150 Tokens` 的**内禀拓扑空间摘要**，将全部求交、透视缩短与样条拟合计算 100% 卸载给内核。)*

---

## 5. 硬件协同四核 SF 拓扑（`mo2d-*`）

为在十万级动态笔画规模下追平顶级 Archetype ECS 吞吐并锁死 `120 fps` 帧率底线，运行时严格划分为四个 SF 协同内核：

1. **`mo2d-stroke`（存储与拓扑核 —— RFC-001）**：
   * 同母本实例聚簇于 64 字节对齐的 `LineageBucketHeader` 平坦 SoA 分桶，附带 64 位 `child_lineage_mask` 支持单指令 $O(1)$ 多组件组合过滤。
   * **拓扑指针静默锁存**：高频 Phase-1 物理帧（60~240Hz）禁止浮点 Point-in-Loop 重判定，直接信任锁存索引。
   * **显存常驻增量同步**：`SegmentBuffer` 常驻 VRAM，稀疏拓扑变更仅封装 `<4 KB` `DirtyBufferSlice` 上传。
2. **`mo2d-field-gpu`（统一场渲染核 —— RFC-002）**：
   * $16 \times 16$ 瓦片 Compute 裁剪借助闭合环 BVH 一步跳过整棵遮挡子树；Stage B 单趟解算胶囊 SDF、`smin` 与 RBF 逆链路。
   * **亚像素奈奎斯特 SDF 图集降级**：小于 $\rho_{\text{nyquist}} = 8\,\text{px}$ 的固化宏观环短路采样 $32 \times 32$ 代理图集，并设 `MAX_SEGS_PER_TILE = 64` Early-Z 硬熔断。
3. **`mo2d-field-wast`（纯函数计算与双目标下沉核 —— RFC-003）**：
   * **异构双目标下沉**：纯 Phase-1 连续算子 AOT 编译为 `@compute @workgroup_size(64)` WGSL 着色器（0 PCIe 拷贝）；含 Phase-2/3 离散拓扑或重张量芯片（`FontShaper`、`Project3DLineArt`、`(L => R)`）下沉至 CPU Wasm SIMD JIT。
   * **同血缘批处理核提升**：将单实例算子向量化外提为 `eval_bucket_batch`，彻底消除跨沙盒调用税。
4. **`mo2d-field-audio`（连续声波场核）**：
   * 由 `TensorBuffer<1, f32>` 音频环与 `synth_pitch_envelope` 引导线随 `cursorU` 实时驱动连续弧长音频 DSP 合成。
