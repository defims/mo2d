---
type: Design Document
title: "mo2d 技术白皮书 v6.0：线–场架构（SF）终极公理版"
description: mo2d v6.0 零冗余公理与异构硬件终极宪法——确立带连续抬升深度 z 的双缓冲笔画、弹性细胞膜不变量、一元外部纯函数场 FieldFn、O(1) 双三次 UV 微分同胚场定期折叠（M_max = 16）、严格可逆伴随算子代数（push/-push、draw/fork/erase、snap/unsnap、split/join、?/pick、field）、无内存纯值 SSA WAST 零阻抗 WGSL 转译与极简异构四核参考架构。
tags: [whitepaper, v6.0, stroke-field, sf-architecture, continuous-depth-z, elastic-membrane, field-fn, field-folding, reversible-algebra, pure-ssa-wast, wgsl-aot, stroke-op, lineage-bucket, gpu-resident, nyquist-sdf, hypergraph, sdf, smooth-min, membrane-locality, rbf, typography, 3d-4d-atlas, verlet, xpbd]
status: deprecated
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-18T18:08:17Z" }
sources:
  - id: vision-doc
    resource: /vision.zh-CN.md
    title: "本 bundle:愿景"
  - id: whitepaper-v5-doc
    resource: /whitepaper-v5.zh-CN.md
    title: "本 bundle:技术白皮书 v5.1（已替代）"
---

[English](whitepaper-v6.md) | **简体中文**

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# mo2d 技术白皮书
## 基于线–场架构（Stroke–Field Architecture）的人机同构自举二维引擎
**版本：v6.0（零冗余公理与异构硬件终极定稿） | 形式化数学与系统架构规范**

---

### 摘要（Abstract）

传统创作软件与游戏引擎长期深陷于异构概念膨胀的泥潭：用空洞整数 ID 表示实体（ECS），用侧边栏树管理图层，用三角网格刷骨骼权重，用机械三视图操控三维，再用有隐式副作用的黑盒脚本驱动逻辑。这不仅为人类筑起高昂的认知壁垒与空白画布焦虑，也切断了人工智能（AI）与视觉空间之间的代数同构性。

**mo2d** 从认知科学、微分几何、拉格朗日力学与范畴论第一性原理出发，提出极简二元对偶的 **线–场架构（Stroke–Field Architecture, SF）**[^vision-doc][^whitepaper-v5-doc]，实现**人与 AI 同为一等公民**的查改一体宇宙：

1. **唯一有形物质——线（`Stroke`）**：全宇宙无隐藏对象、无图层面板、无速度寄存器、无离散 Z-Order 排序表、无“编辑/运行态”特权位。唯一原子物质是**带连续抬升分量的双缓冲有向笔画** $s = (\gamma_t, \gamma_{t-\Delta t}, z, r, k)$——**线开为体**（残影几何差无损编码动量，连续 $z$ 分量编码前后遮挡）、**线连为系**（端点附着建立引用）、**线闭成环**（约当曲线定理涌现弹性细胞膜作用域、图层裁剪、内部徽章容器与环壁虫洞引脚）。
2. **唯一无形定律——场（`Field`）**：一切渲染、形变、物理、高维映射与外部媒体统一归于由线诱导或由闭合环封装的连续场——包含**几何内禀场**（胶囊 SDF、液态融合与参考线 Frenet-SDF 局部标架场）与**一元外部负载场 `FieldFn`**（位图、音频、字体与 3D 资产均退化为封装在纯函数场只读数据段中的常量查找表）。
3. **线生场，场牧线**：任意笔画皆可作为参考线张成控制场，正向统摄表皮笔画与多模态负载不走样随动，逆向支持直接推拉参考线反解操控 2D IK 与 3D/4D 流形；可形变参考环依边界 SDF 穹顶自动分配归一化多动作融合权重（超越 Live2D 与 Moho）。
4. **严格可逆算子与异构双目标下沉**：算子代数按正逆对偶严格闭合，支持真正增量式时间倒带；Phase-1 连续场采用**无内存纯值 SSA 子集（Memoryless Pure-SSA WAST）**，实现 CPU SIMD 与 GPU WGSL 的 100% 零阻抗同构转译，并结合**微分同胚场定期折叠（Field Folding）**锁死 $O(1)$ 恒定渲染开销。

---

### 1. 第一性原理与 SF 二元对偶总纲（The Stroke–Field Duality）

现代物理学将物质世界还原为“局域量子弦/粒子”与“连续相互作用场”；mo2d 以严格对应的数学极简主义，将传统三元异构 **ECS（Entity–Component–System）** 彻底坍缩为二元同构的 **SF（Stroke–Field）**：

* **媒介与弹性膜公理（`Stroke`）**：笔、棍与手指的原生输出是一维轨迹。`Stroke` 既承载存在、动量与深度，又在首尾闭合（$\gamma(0)=\gamma(1)$）的拓扑相变瞬间，自动涌现为包裹子实体的**弹性细胞膜（Elastic Membrane）**——**环非新物，乃闭之线**。
* **一元场与降维公理（`Field`）**：人类借由场中具象的**参考线（Field Guide Stroke）**牧养万物；一切外部高密度资产（字体、声波、位图、视频、3D 模型）在可计算性上皆等价于只读常量查找表函数，与密集算法统一收归为唯一的外部纯函数场原语 `FieldFn`。
* **绘抄一体与查改一体公理**：消灭空白画布与模式切换按钮，人类触控、AI 局部标架笔触与内核三相归约共享同一套严格可逆的物理原语；不设编辑态与导出态鸿沟，所见即唯一真值。

---

### 2. “线”之公理：本体、弹性细胞膜与连续深度（The `Stroke`）

#### 2.1 带连续抬升分量的双缓冲有向笔画
背景空间 $\mathbb{R}^2$ 中唯一原子实体定义为五元组：
$$s = (\gamma_t,\; \gamma_{t-\Delta t},\; z,\; r,\; k)$$

* **双帧骨架 $\gamma_t, \gamma_{t-\Delta t}: [0, 1] \to \mathbb{R}^2$**：分段 $C^1$ 二次有理贝塞尔样条曲线（精确解析表达直线、圆弧与一切三维射影圆锥曲线）；静止态满足 $\gamma_{t-\Delta t} \equiv \gamma_t$，运动态由帧间位移 $\gamma_t(u) - \gamma_{t-\Delta t}(u)$ 无损承载线速度、角动量与软体弹性惯性。
* **连续抬升深度 $z: [0, 1] \to \mathbb{R}$**：取代离散时间戳 `z_timestamp` 与易死锁的成对偏序脉冲 `ZOrderDelta`。默认赋予创建时单调递增的微小浮点初值；动态改变前后遮挡层级（如 3D 转头时左右耳翻转）直接退化为 Phase-1 的 `push(dz)` 阿贝尔群加法，**彻底消除拓扑排序有向环死锁，并天然支持液态融合场的深度平滑穿插**。
* **半径包络 $r: [0, 1] \to \mathbb{R}_{\ge 0}$**：诱导有向胶囊距离场 $d_s(\mathbf{x}) = \min_u (\|\mathbf{x} - \gamma_t(u)\|_2 - r(u))$，赋予线条严格正拾取面积 $\mu(\Omega(s)) > 0$ 与场作用半径。
* **语义刚度 $k \in [0, 1]$**：表皮与软体线 $k \to 0$；龙骨参考线、闭合环壁与逻辑连线 $k \to 1$。
* **纯拓扑属性位**：仅含 `IS_CLOSED_LOOP`、`CLIP_CHILDREN`、`IS_SUPERPOSITION`（AI 幽灵叠加态），零编辑器特权标志。

#### 2.2 线闭成环：弹性细胞膜公理与环膜局域性
设有限笔画集 $S$：

1. **弹性细胞膜公理（Elastic Membrane Invariant）**：为消除“空间包含”与“拓扑指针锁存”的时空分裂，规定只要子实体 `parent_loop` 锁存关系未通过显式解绑解除，**父闭合环的物理边界即是子实体的空间约束内壁（或父环包络像肥皂泡膜般随内部子实体自适应膨胀包裹）**。子实体在拓扑上属于父环，在几何上就永远位于 $\mathcal{D}(l)$ 内部（除非撞破环膜刚度阈值显式触发逃逸事务）。常规物理帧零几何包含求交开销，且“锁存指针”与“视觉包含”在任意时刻 100% 严格等价。
2. **外环定环境，内环挂徽章**：包裹在外的父环构成树状分形森林 $\mathcal{T}_{\text{loop}}$（兼任图层树、代数效应作用域与 GPU 瓦片裁剪 BVH）；扔进实体环内部的微缩**徽章子环（Active Badge Loops）**通过父环头部缓存的 64 位血缘位集 `child_lineage_mask: u64` 实现 $O(1)$ 多维正交属性组合与同父环槽位自动磁吸赋能。
3. **环膜虫洞引脚与尺度刚度锁**：严禁跨环超距穿透飞线，内外通信必须在父环壁同一参数 $u^*$ 处通过**膜引脚（Portal Pins）**双侧附着中继；视口缩放倍率 $z_{\text{view}}$ 动态调制有效刚度 $k_{\text{eff}}(s \mid z_{\text{view}})$，实现宏观刚体胶囊固化与微观放大破壳。

---

### 3. “场”之公理：内禀几何场、一元外部场与场折叠（The `Field`）

#### 3.1 液态融合场与通用 Frenet-SDF 参考线场
1. **尖角保护型液态融合场**：闭合环激活融合半径 $k_b > 0$ 时，仅在子笔画交界邻域 $|d_A - d_B| < k_b$ 内启用多项式平滑并集 `smin`，100% 保护远端几何锋利尖角的同时涌现无限锐度液态粘连（Metaball）与跨拓扑距离场插值蜕变。
2. **线生局部标架场（Universal Field-Guide Frame）**：任意笔画 $s_g$ 借其单位切法向 $(\hat{\mathbf{t}}_g(u), \hat{\mathbf{n}}_g(u))$ 与压感半径 $r_g(u)$ 在邻域张成连续控制场（**捏粗 $r_g(u)$ 即扩大权重引力域**）。文字基线、2D 曲线骨骼蒙皮、图像变形钉线、音频音高包络线、流体风向线与 3D 透视经纬参考线在数学上彻底合一：受控群线与负载按 0 帧局部标架坐标 $(u_0, \delta t_0, \delta n_0)$ 正演随动；直接推拉参考线即通过 XPBD 或雅可比伪逆反演控场。

#### 3.2 一元外部原语 `FieldFn` 与微分同胚场折叠
废除 `TensorBuffer` 与 `WastFn` 的二元分裂。内核仅承认**唯一外部原语——无状态纯函数场 `FieldFn`**（位图、PCM 音频、`.ttf` 字体表与 `.glb`/3D SDF 资产均作为封装在 `FieldFn` 只读数据段/纹理绑定中的常量查找表）：

* **降维成线与破壳灵魂继承**：字体、声波与 3D 模型经 `FieldFn` 实时投射为携带确定性 `feature_key` 的一等公民笔画；微观推拉即触发 Copy-on-Write 破壳，将手绘笔触顿挫编码为局部标架风格差分 $\Delta_{\text{style}}(f_k)$，随 3D 旋转或基线重排自动贴合流转。
* **微分同胚场定期折叠（Field Folding —— 恒定 $O(1)$ 图像扭曲）**：针对图像/视频采样场，单步 `push` 施加满足 $\|\mathbf{v}_j\| < \sqrt{e}\sigma_j$（保证 $\det(J) > 0$ 无折叠）的高斯 RBF 逆流形映射；当单环累积的活跃 RBF 核超过阈值 $M_{\max} = 16$ 或手势归档时，GPU Compute 自动将复合逆映射折叠烘焙（Fold）进该环的一张紧凑 **$32 \times 32$ 双三次位移场网格（Bicubic UV Displacement Grid）** 并清空历史链，彻底根除长历史链导致的 Fragment Shader 循环爆炸，锁死任意次推拉的 $O(1)$ 恒定渲染耗时。
* **可形变参考环权重场（超越 Live2D & Moho）**：多视角/多动作仅存减 0 帧纯差分 $\Delta_i = G_i - G_0$；由可自由捏变形的**参考几何闭合环 $l_{\mathcal{M}}$** 依边界 SDF 诱导三维穹顶曲面，自动解算归一化守恒权重 $\mathcal{W}_i(\mathbf{u})$ 与连续深度增量 $\Delta z$——**捏参考环形状即重塑全局权重过渡曲线，在任意组合姿态下随手修图即自动钉入 PSD 残差锚点**。

---

### 4. 严格可逆算子代数、协变编辑与无模式共创

启动即运行预置 10 颗正交母本的**创世线场画布（$\mathcal{U}_0 = S_{\text{genesis}}$）**，演化历史构成**原型差分 DAG**。

#### 4.1 规范协变编辑 vs 逆变弹弓冲量
克隆与软泥造型修改默认同步平移双帧曲线 $(\mathcal{W}(\gamma_t), \mathcal{W}(\gamma_{t-\Delta t}))$ 保持动量不变（零虚假物理炸飞）；唯独显式拖拽半透明残影线 $\gamma_{t-\Delta t}$ 时单独改写残影注入弹弓初速。

#### 4.2 全栈唯一严格可逆原语（Human Gesture $\equiv$ AI Token $\equiv$ Kernel `StrokeOp`）
全系统零翻译层、零词汇表膨胀。每一项正向算子均具备严格闭合的**伴随逆元 $\text{op}^{-1}$**，确保增量式时间倒带（$\mathcal{U}_t = \mathcal{U}_{t+\Delta t} \ominus \delta_t$）无需全量快照恢复：

| 归属代数相序 | 正向原语（Forward Op） | 伴随逆元（Adjoint Inverse） | 物理与几何定义（人类手势 / AI `(u, n)` 内禀笔触） |
| :--- | :--- | :--- | :--- |
| **Phase 1**<br>*(阿贝尔群)* | **`push`** `(dt, dn, dz, dr)` | **`-push`** `(-dt, -dn, -dz, -dr)` | 场推微扰：推实线为双帧协变改形/调深度 `dz`/调半径 `dr`；推 `.prev` 残影为逆变弹弓赋初速 |
| **Phase 2 / 3**<br>*(生灭对偶)* | **`draw` / `fork`** | **`erase`** *(归档至历史墓碑槽)* | 原生落线（最小曲率样条自动拟合）或零拷贝原型克隆；逆元为整条移除（Phase-3 零元吸收） |
| **Phase 2 / 3**<br>*(图附着对偶)* | **`snap`** | **`unsnap`** | 磁吸锁存端点附着、环壁虫洞引脚双侧中继或变更父环归属；逆元为解绑连接 |
| **Phase 3 / 2**<br>*(流形手术对偶)* | **`split`** *(1 变 2)* | **`join`** *(2 变 1)* | 按逆参数序执行德卡斯特里奥曲线细分；逆元为将共端点相邻曲线段无损缝合为单一连续流形 |
| **叠加态观测** | **`?` 前缀** *(投射幽灵)* | **`pick`** *(坍缩转正)* | 任意原语前加 `?` 置位 `IS_SUPERPOSITION` 渲染为呼吸虚线；`pick` 去除叠加位原子归约 |

*(注：向闭合环挂载一元纯函数场的唯一造场原语为 **`field`**；AI 端通过内禀拓扑摘要与 `cross($g1, $g2)` / `quarter / mid` 等零心算符号锚点实现 0 浮点幻觉操控。)*

---

### 5. 纯值 SSA 异构双编译、空间代数效应与三相分层归约

1. **视觉糖合一与空间代数效应**：$(L \Rightarrow R)$ 视觉重写环对松手即时降维编译为 `FieldFn`；纯函数严禁内部隐式副作用，一切环境请求与外部 IO 沿分形环树向外层闭合环（Effect Handler Loop）冒泡拦截或沙盒挂起。
2. **Memoryless Pure-SSA WAST 双目标同构下沉**：
   * **Phase-1 连续场芯片**严格约束为**无裸字节线性内存寻址的纯值 SSA 子集（Pure-SSA WAST）**——仅含寄存器局部变量、SIMD 向量算术、常量只读查找表与环膜引脚读写。该子集彻底消除了 WebAssembly 线性内存与 WebGPU WGSL 的指针模型鸿沟，可按同血缘分桶（Lineage-Bucketed SoA）批处理向量化提升，100% 零阻抗 AOT 转译为 **GPU Compute Shader（WGSL）** 显存常驻执行。
   * **Phase-2/3 离散拓扑手术与重状态机芯片**（如碰撞克隆/细分、HarfBuzz 复杂连字塑形）留驻 **CPU Wasm SIMD**，仅由 GPU 窄带碰撞队列按需唤醒并增量上传千字节级脏切片。
3. **三相分层代数提交**：帧末严格按 **Phase 1（阿贝尔群连续位移、深度 `dz` 与 XPBD 弹性膜松弛） → Phase 2（连接半格单调生长：`draw / fork / snap / join`） → Phase 3（`erase` 零元吸收、`unsnap` 与逆参数序 `split`）** 无锁确定性归约。

---

### 6. 极简异构四核参考架构（The Four SF Kernels）

1. **`mo2d-stroke`（线存储核）**：血缘平坦分桶双缓冲曲线池 $(\gamma_t, \gamma_{t-\Delta t}, z, r, k)$、64 位血缘位集、弹性膜锁存引脚表与严格可逆的原型差分 DAG（兼任 AI 零心算笔触流接口）。
2. **`mo2d-field-gpu`（连续场与渲染核）**：显存常驻 Phase-1 Pure-SSA 场/物理 Compute、RBF 微分同胚定期折叠器、$16 \times 16$ 瓦片裁剪（含亚像素奈奎斯特 SDF 图集降级兜底）单趟统一 SDF / 液态融合 / 连续深度渲染管线。
3. **`mo2d-field-wast`（纯函数场与归约核）**：`(L => R)` 语法糖编译器、Pure-SSA WAST $\to$ WGSL/SIMD 双目标分流器、空间代数效应路由器与三相分层原子提交器。
4. **`mo2d-field-audio`（一维游标声场核）**：独立无锁音频线程追踪声道参考线唱针游标，调用一元 `FieldFn` 执行弧长导数重采样或曲率包络原生振荡合成。

---

### 7. 结语（Conclusion）

《mo2d 技术白皮书 v6.0》完成了从公理极简主义到数学完备与硬件同构的终极收敛：**一种有形物质（带连续深度的双缓冲 `Stroke`），一种边界不变量（弹性细胞膜），一种外部负载（一元纯函数 `FieldFn`），一套严格可逆的物理原语，以及一条 CPU/GPU 无阻抗异构流水线**。以至简之线，生无尽之场，让人类的本能直觉与 AI 的严密代数在同一张活体画布上合而为一。
