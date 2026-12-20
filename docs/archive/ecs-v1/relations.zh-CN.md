---
type: Design Document
title: "结构绑定与计算算子:渲染树组件与四种计算算子(D15 / D30 / D31 / D33 / D34 / D35 / D36 / D37 / D39 / D40 / D41 / D42 / D43 / D44 / D45 / D46)"
description: mo2d 的组织与行为模型(D15/D18/D30/D31/D33/D34/D35/D36/D37/D39/D40/D41/D42/D43/D44/D45/D46)——将 16+ 种旧关系分流为 1 种正交和类型渲染树组件(`RenderNode` 拆分为含 D41 仿射 `transform: Transform` 的公共合成属性 + 互斥内容枚举 `RenderContent { Scope | Intervals | Derived }` + 显式 `PaintSource { SelfPaint | Shared | ClipOnly }`,在 D37 下以零开关 `order` 前序 + `DepthFunc::LessEqual` (`<=`) 与非默认 `Scope` 离屏拍平屏障统摄 2.5D 深度,不进 DAG) + 正交 `Paint` 组件(淘汰 `EntityRef<Paint>`,持有以归一化 `t ∈ [0,1]` → `[u_min, u_max]` 于 L3 渲染期只读采样的 `width_profile`/`color_profile` 与 `FillSource::Gradient { kind, axis, ramp }` 及 D42 拓扑不变静坐标 `FillSource::Media` UV,D36/D42/D44)与 4 种纯计算算子(原生 `Vec3` 下配 L1 无损代数规范化与 D40/D43/D46 源流形读集+有限规范仿射范式反演透镜的坍缩 `Map`[`box_xform(rest_box, curr_box) -> Transform`、`lbs_deform(rest_bones, curr_bones, falloff, pos)`] 及 D45 下以 `Solve.targets` 实现零特例单写者的 `Solve`、在 D39 下坍缩为 3 类不可约于 `RenderNode.transform` 前执行之局部 2D XY 拓扑核 `Bool2D`/`Offset2D`/`TextOutline` 与 `GeomSource::{Intervals, Derived}` 并支持编译期 `GenCapMask` AOT 死核树摇的 `Gen`[参数化基础图形归 L4 `macro.draw_shape`、`visual-hull`/`loft` 归 L4 创作期命令]、按实体分片 `CausalStore`/`SigmaSlot` 与双时钟 `FoldKernel` 直接消费独立 `EventLog` 且经世界 `RenderNode.transform` 投影的 2D 平面 `overlap`/命中测试 `Fold`,进入统一 DAG 调度);跨线共享显式表达为 `Map`/`Solve`;统一寻址 `(EntityId, Component, FieldPath?, u?)` 直接定位 `LineCore` `u: i64`(`T ∈ {Vec3, Scalar, Color}`、域正交 `CurveKernel`/`ChannelKernel`、D44 下零 `Vec2` 例外) 并以非寻址 `DerivedPaths` 闭合(§0.1);统一 `PureExpr` `Map` 算子、DAG 求值、按连通分量独立检查点、事件前缀折叠与冲突处理。
tags: [relation, operator, function, linkage, evaluation, interaction, events, event-log, d15, d18, d24, d25, d26, d27, d30, d31, d33, d34, d35, d36, d37, d39, d40, d41, d42, d43, d44, d45, d46]
status: deprecated
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-16T07:32:19Z" }
sources:
  - id: m-bone
    resource: /moho-mapping.md
    title: "本 bundle:Moho 格式事实汇总(字段名/默认值/通道码——事实不受版权保护)"
  - id: mohoproj-format
    resource: /moho-mapping.md
    title: "本 bundle:Moho 格式事实汇总(字段名/默认值/通道码——事实不受版权保护)"
  - id: line-model-doc
    resource: /line-model.md
    title: "本 bundle:万物皆线"
---

[English](relations.md) | **简体中文**

# 结构绑定与计算算子

> **统一定位**——mo2d 是人和 AI 同为一等用户的 2D 引擎——底层为 flecs 式自举 ECS 真值层，面向人为 2D 线可视化层（一切皆实体，实体皆可可视化，故一切皆线）。
> 完整陈述见 [vision.md](vision.zh-CN.md) §0。

> **本文职责**:真值层的组织与行为一半——**1 种正交和类型渲染树组件(`RenderNode`,在 D41 下持乘法复合仿射坐标系 `transform: Transform`,互斥划分 `Scope` / `Intervals` / `Derived` 并依 D37 以 `order` 前序 + `DepthFunc::LessEqual` 与非默认 `Scope` 拍平屏障统摄 2.5D 合成) + 正交 `Paint` 组件(在 D36/D42/D44 下持有 `FillSource::Gradient { kind, axis, ramp }` 与归一化 `t ∈ [0,1]` L3 只读采样剖面及静坐标默认 `Media` UV)**(D15/D30/D33/D34/D36/D37/D41/D42/D44)与 **4 种纯计算算子**
> (原生 `Vec3` 下的坍缩 `Map`[`box_xform(rest_box, curr_box) -> Transform`、`lbs_deform(rest_bones, curr_bones, falloff, pos)`] 与 D45 下经 `Solve.targets` 零 RMW 唯一写入受约束 `LineCore.pos` 的 `Solve`、坍缩为 3 类不可约于 `RenderNode.transform` 前执行之局部 2D XY 拓扑核 `Bool2D`/`Offset2D`/`TextOutline` 且支持静态 `GenCapMask` AOT 树摇的 `Gen`、直接消费独立 `EventLog` 且经世界 `RenderNode.transform` 投影的 2D 平面 `overlap`/命中测试 `Fold`,D15/D31/D33/D35/D36/D37/D39/D40/D41/D42/D43/D44/D45/D46)、统一 `PureExpr` `Map` 算子（含 L1 无损代数规范化与 D40/D43/D46 双向透镜语义不变性 + 有限规范仿射范式反演）、DAG 求值、按连通分量独立因果分片与 `EventLog` 事件前缀折叠。每条结构绑定或算子实例本身也是实体,
> 经双向透镜投影到舞台([line-projection.md](line-projection.zh-CN.md) §3)。

**数据组织 vs 计算求值**:渲染树与外观组件(`RenderNode`、`Paint`)声明*实体如何归组与如何渲染*,不参与每帧数值求解;
计算算子(`Map`、`Gen`、`Solve`、`Fold`)是输入实体、流形与参数并输出派生拓扑与值的纯函数。文档是全部实体与算子构成的图;
动画是该图随时间的逐帧求值。

## 0. 规范表述(owner 给定,逐字收录)

> **集合本质是线和线的关系,只不过是预定义关系;关系就是函数;关系的参数就是集合的参数。**
>
> **模拟过程本质是线和线的关系。**
>
> **嵌套层、父子层本质是线与线的关系映射。**
>
> **就像ae有合成层一样,视频、图形、群组其实是中间结果当作整体来处理的,相当于中间变量。**
>
> **既然一切皆实体，线是实体的可视化，所以一切皆线。**
> (owner,2026-12-03 原句的前半,后接"排查下文档整体逻辑不严密的地方";关于**看与改**的命题,
> 不是关于存储的命题;见 [line-projection.zh-CN.md](line-projection.zh-CN.md) §1。)
>
> **投影线和控制线要分开。** (owner,2026-12-04。)
>
> **纯色图形的 zOrder可以用竖直线来表达，每个节点表示一个zOrder，在线上的顺序来表示；opacity用3节点的横线表达，中间点和左边点重合表示0，和右边点重合表示1。**
> (owner,2026-12-04;完整原语集见 [line-projection.zh-CN.md](line-projection.zh-CN.md) §2。)
>
> **GPU 论证缩范围。** (owner,2026-12-04;见 [line-projection.zh-CN.md](line-projection.zh-CN.md) §5。)

由此:层/群组不是刚性容器类型,而是递归 **`RenderNode`** 组件(在 D30/D34 下以互斥枚举组织 `RenderContent::Scope` 容器与 `Intervals` / `Derived` 图元叶子);"层的不透明度/混合模式"
直接是 `RenderNode` 的组件字段;"帧率/色彩空间"等文档级参数挂在**根实体**上。

## 0.1 统一属性寻址

**一次读写,一套统一地址(D18)**:目标 ECS 架构下,`Map`、`Gen`、`Solve`、`Fold`、命令协议与 `Query ECS` 一律用纯元组 **`(EntityId, Component, FieldPath?, u?)`** 寻址——例如 `(node_a, RenderNode, opacity)`、`(node_a, Paint, fillColor.h)`、`(arm_line, LineCore, pos, 4294967296)`。任何协议与算子地址中**不再存在数组下标槽**,也**不再存在 `Anchor` 实体双态提升**:

- **时空同构的 1D 单调整数流形坐标 `u: i64` 作为唯一节点主键(D18 / D25)**:每条线(`LineCore`)都是一维有序流形——时间轨道取 `u = tick`,几何曲线取严格递增的整数坐标 `u`(默认初始化在等距网格 `k * 2^32`,插入时取整数中点细分;存活节点的 `u` 永不改变)。内存中 `u: i64` 恒为直接物化实参(`Node.u: i64`,零 `Option` 哨兵或惰性规范化遍);处于等距网格时在 JSON 中省略 `"u"` 严格隔离在 `format.rs` 线编解码层内部(D25)。曲线与轨道共用完全相同的 `knot.upsert {line, at: u, ...}` 与 `knot.delete {line, at: u}` 操作。因为 `(LineId, u)` 已具备全局唯一且增删不漂移的性质,节点始终密集存储在 `LineCore` 的 SoA 数组中(零逐点实体开销、零“数组↔实体”状态跃迁),底层数组槽位只是按 `u` 查找的运行期内部缓存。
- **静态 `EntityId` 闭包与非寻址派生几何流 `DerivedPaths`（D33 / D34 / D35）**:一切 `EntityId` 只经 L4 `Command` 增删（L2 求值永不运行时衍生新实体 ID）。`Gen`（以及 `Slice` 将 `Fold(particles)` 中存活 `SigmaSlot::ParticlePool` 动力学槽物化出的输出）发射瞬态非寻址的 **`DerivedPaths`** 几何流 `{ producer: EntityId, paths: [DerivedPath { closed, points, kernels }] }`（**不是**第 4 个持久化 ECS 组件），内部路径既无子路径 `EntityId` 也无 `u: i64` 主键。`Map`、`Solve` 与 `RenderContent::Intervals` 不得向 `DerivedPaths` 内部寻址；消费者经 `RenderContent::Derived { producer, fill_rule, paint }` 或下游 `Gen` 整块引用，仅显式 L4 `Command` 快照烘焙可将其固化为可逐点编辑的普通 `LineCore` 实体。在 **D35** 下，`Fold(0 → t)` 仅推进纯数值 `ParticleDynamicsSoA`（`pos`/`vel`/`age`/`seed`），不在未观察子步构造任何中间 `DerivedPaths` 路径。

每条计算算子把读写集声明为地址列表,于是**任一组件字段或流形节点(含非空间属性)**都能作联动端点、被轨道流形打关键帧、或被查询读取,无需为每类算子另造字段([architecture.md](architecture.zh-CN.md) §2.3、[line-projection.md](line-projection.zh-CN.md) §2)。v1 引擎的 `target{line, node?, attr}` / `write{line, attr}` / `trigger` / `anchor` 字段是历史 MVP 形态(§1.1);旧 v1 文档经 MIGRATIONS 链永久可读([file-format.md](file-format.zh-CN.md) §2)。

## 1. 渲染树组件 + 四种计算算子(D15 / D18 / D30 / D31 / D33 / D34 / D35 / D36 / D37 / D39 / D40 / D41 / D42 / D43 / D44 / D45 / D46)

不再把静态组织与动态求值混为一谈、也不再罗列 16+ 种领域"关系"——D15/D30/D31/D33–D37/D39–D46 按第一性原理将词表拆分为 **渲染树与外观组件(`RenderNode`、`Paint`)**(纯数据/绑定与 L3 只读剖面/渐变流形引用,不进入 DAG 数值调度)与 **4 种纯计算算子**(`Map { target, expr: PureExpr }`、`Gen { kind: GenKernel }`、`Solve`、`Fold`,带声明式或静态提取的读写集进入统一 DAG 调度),并将离散外部交互输入从 `LineCore` 中独立为 **`EventLog`**(D42)。跨线节点共享(骨架分叉、共边缝合)显式表达为 **`Map`**(主从恒等 `PureExpr`)或 **`Solve`**(双向重合约束),不再靠同名 `anchor` 字符串隐式合并(D18)。

### 1A. 结构与外观组件(渲染树 `RenderNode` + 正交 `Paint`,严格不进 DAG)

| # | 组件 | 吸收(v1 / 领域拼写) | 结构角色与字段 |
|---|---|---|---|
| **S1** | **`RenderNode`** *(正交和类型渲染树节点,D12/D15/D24/D26/D30/D33/D34/D37/D41)* | `layer`、`group`、`ownership`、`shape`（`Group` + `RenderBind`） | **正交递归渲染树节点**（严格不进 DAG 数值求解）：`{ transform: Transform, content: RenderContent, order: i64, clip: Option<EntityId>, visible: bool, opacity: f32, blend: BlendMode }`。在 **D41** 下，每个 `RenderNode` 统一携带合成公共字段 **`transform: Transform`**（严格的仿射/刚体 `Vec3` 坐标架幺半群，沿渲染树以 $M_{\text{world}} = M_{\text{parent}} \cdot M_{\text{local}}$ 乘法合成，默认 `Transform::IDENTITY`），实现 $O(1)$ 刚体/仿射子树整体位移（`box_xform(rest_box, curr_box)`）而无需改写后代 `LineCore` 节点或重算上游 `Gen`。**`RenderContent`** 为互斥内容枚举：① **`Scope { children: Vec<EntityId> }`**（纯作用域容器，严禁携带 `intervals` 或 `derived`——带背景框容器通过 `Scope` + 首子节点背景 `Intervals` + `Map { target: (scope_id, RenderNode, transform), expr: BoxXform { rest_box, curr_box } }` 组合，严守 D24 边界；在 **D37** 下默认 `Scope` 透明参与全局 `(z, order)` 深度测试，非默认 `Scope` 自动成为**离屏拍平隔离屏障**）；② **`Intervals { intervals, fill_rule, paint: PaintSource }`** 绘制有向 1D 流形区间 `[(curve, from: u, to: u, dir: ±1), …]`（D12/D26）；③ **`Derived { producer: EntityId, fill_rule, paint: PaintSource }`** 整块消费 `Gen` 或 `Fold(particles)` 产出的非寻址 `DerivedPaths` 流（D33）。**`PaintSource`** ∈ `{ SelfPaint, Shared(EntityId), ClipOnly }` 显式区分着色与遮罩意图。任意 `RenderNode` 直接持有 `transform`、`clip`、`opacity`、`blend`、`visible` 与局部 `order`（在 **D37** 下零 `is_3d`/`depthMode` 开关、按前序配合 `DepthFunc::LessEqual` 提交）；v2 `.mo2d` 单位变换时省略 `"transform"` 字段（D25/D41），显式序列化 `"kind": "scope" \| "intervals" \| "derived"` 与 `"paint"` 并兼容旧格式（[kernel-spec.zh-CN.md](kernel-spec.zh-CN.md) §2.1、§2.4） |
| **S2** | **`Paint`** *(正交纯视觉外观组件,D27/D30/D34/D36/D42/D44)* | 图形内联画笔、`styles`（`Style` 模板）、1D 画笔剖面、面填充 `gradient` 色带 | **正交纯视觉 ECS 组件**（淘汰独立写时拷贝 `Style` 模板与 `EntityRef<Paint>`）：`{ stroke?: StrokeSpec(width, color, width_profile: Option<EntityId>, color_profile: Option<EntityId>), fill?: FillSource::Solid \| Gradient { kind: GradientKind, axis: EntityId, ramp: EntityId } \| Media(AssetRef) }`。在 **D36 / D44** 下，1D 画笔剖面（`width_profile`、`color_profile` 按归一化曲线进度 `t ∈ [0, 1]` 线性映射至 `[u_min, u_max]`：`u = lerp(u_min, u_max, t)` 采样）与结构化面填充渐变（`FillSource::Gradient { kind /* Linear | Radial */, axis: EntityId /* 2 节点 Manifold<Space, Vec3> */, ramp: EntityId /* Manifold<Space, Color> */ }`）为 `Paint` 持有的**只读 `LineCore` 流形引用**，在 **L3 光栅化/描边细分期连续采样**，**L2 DAG 零执行**（`inval.rs` 同时为 `axis` 与 `ramp` 及剖面建立到关联 `RenderNode` 的纯标脏边）。在 **D42 / D44** 下，`FillSource::Media(AssetRef)` 默认采用**拓扑不变的静止坐标仿射/盒投影 UV**，避免增删点导致纹理游移（显式 B5 位图变形网格统一落在 **`Manifold<Space, Vec3>`（`z = 0`）**，零 `Vec2` 例外）。专用画笔绑定 `PaintSource::SelfPaint`，共享画笔绑定 `PaintSource::Shared(EntityId)`。不含非视觉资产（`Font` 唯一归 `GenKernel::TextOutline`，`Audio` 进 `Fold` `audio.play` / `Map`） |

### 1B. 计算算子(4 种——纯求值,进入统一 DAG 调度)

| # | 算子 | 吸收(v1 / 领域拼写) | 数学本质与参数 |
|---|---|---|---|
| **C1** | **`Map`** *(坍缩为单一 `PureExpr` + 3 内置原语 + L1 规范化,D20/D23/D24/D31/D36/D37/D40/D41/D42/D43/D45/D46)* | **L4 创作宏**（`bind`、`transformBox`、`track`、`oscillate`、`propagate`、`share`）、数值 `gradient` LUT、多源混合与用户/AI `PureExpr` | **唯一保拓扑无状态每帧纯映射 `Map { target: Addr, expr: PureExpr }`**（原生 `Vec3` 运算，D3/D37；严格遵守零例外 D23 单写者——受约束几何写入 `(solve_id, Solve, targets[k])`，非受约束几何直写 `(line_id, LineCore, pos, u)`，D45；输出形状固定、无分支、可编译期内联进 AOT `--target wgsl` 着色器、零动态内存分配）。在 **D36/D41/D42** 下，内核 `Map` 废除内部领域枚举分支并**仅保留 3 个不可约数学内置原语**：① **`sample(manifold_id, u_expr)`**（统一 `track` 取 `u = tick` 与 1D 分段流形 LUT），② **`box_xform(rest_box, curr_box) -> Transform`**（D41：取消逐点 `pos`，直接求值产出 `Transform` 写入 `(RenderNode, transform)`），③ **`lbs_deform(rest_bones, curr_bones, falloff, pos)`**（D42：由 `(rest_bones, pos, falloff)` 确定性计算权重，废除幻影 `weights: EntityId` 流形）。在 **D40/D43/D46** 下，L1 执行**写入/编译期无损代数规范化遍**（`1.0 * x -> x`、`x + 0.0 -> x`、`lerp(a, b, 0.0) -> a` 与常量折叠），双向透镜由 `PureExpr` 静态读集与内置原语引用驱动源流形投影，L4 逆向写回严格匹配**有限规范仿射结构范式**（当前 `tick` 冻结不可写子表达式后，仅 `sample(M, u)` 或顶层 `a * sample(M, u) + b` / `sample(M, u) * a + b` 且 `|a| > ε`、`a`/`b` 语法上不含其他可写 `Sample`）一步求解 $s' = (y' - b)/a$，落于该范式之外的一切表达式确定性退化为**只读态 + 跳转连线**，防止 L1/L4 膨胀为 CAS（D43/D46）。旧领域名词退化为 **L4 创作宏**，写入时确定性展开为标准 `Map { target, expr }` |
| **C2** | **`Gen`** *(坍缩为 3 类不可约 2D XY 拓扑核 + 静态 `GenCapMask`,D31/D33/D37/D39/D41/D44)* | `derive`(2D 布尔裁剪、2D 偏置/描边展开、`Font` `AssetRef` 文本→字形轮廓) | **坍缩后的无状态确定性变长拓扑派生 `Gen { kind: GenKernel } → DerivedPaths`**(D20/D27/D31/D33/D37/D39):**求值域严格锁定在祖先 `RenderNode.transform` 之前的局部 2D XY 平面**（D41；输入先投影至 XY、永不引入 3D CSG）。仅保留 **3 类封闭不可约拓扑核**：① **`GenKernel::Bool2D`**、② **`GenKernel::Offset2D`**（其 `width_profile: Option<EntityId>` 在 D44 下按归一化曲线跨度 `t ∈ [0, 1]` 线性映射至 `[u_min, u_max]` 采样）、③ **`GenKernel::TextOutline`**（唯一允许消费 `AssetKind::Font`）。统一输入 **`GeomSource = Intervals(Vec<ManifoldInterval>) \| Derived(EntityId)`** 支持串联 `Gen` 管线，发射非寻址 **`DerivedPaths`** 供 `RenderContent::Derived` 消费或经显式 L4 `bake` 固化。参数化基础图形归位 **D38 L4 `macro.draw_shape`**，一次性重拓扑归位 **L4 创作期命令**；AOT 静态推导 **`GenCapMask ⊆ {BOOL_2D, OFFSET_2D, TEXT_OUTLINE}`**（[kernel-spec.zh-CN.md](kernel-spec.zh-CN.md) §2.5） |
| **C3** | **`Solve`** *(经 `Solve.targets` 实现零 RMW 纯几何投影,D37 / D45)* | `constraint` | **原生 `Vec3` 保拓扑帧内迭代几何不动点投影 `LineCore.pos = Solve(rest_geometry, targets, pins, limits)`（`reads: [rest_geometry, targets] -> writes: [LineCore.pos]`，D23/D37/D45）**:无向笛卡尔静止段长/相对转角限位投影（`pins[]`、三档节点柔度 `Pin (0) < Driven (ε) < Free (1)`、`angleStiffness`、`minAngle`/`maxAngle`、`iterations`）与双向重合共享——统一防弦缩、双向 FK、IK 与闭合连杆。在 **D45** 下，上游位置驱动（`Map` / `Fold` 条件写）写入显式 **`Solve.targets`** 目标槽而不再直写受约束 `LineCore.pos`，使 **`Solve` 成为受约束 `LineCore.pos` 的唯一、排他写者**（消除 D23 单写者的 RMW 例外） |
| **C4** | **`Fold`** *(按实体分片双时钟因果步进与独立 `EventLog`,D21/D33/D35/D37/D41/D42/D45)* | `simulate`、`particles`、`respond` | **跨帧/事件因果状态演化 `(CausalStore_{t+1}, Effects[]) = Fold(CausalStore_t, dt, EventLog)`(D21 / D33 / D35 / D37 / D42)**:废除全局单例大状态包 `Σ`,改为按 `Fold` 实体分片的 ECS 因果列 **`CausalStore = BTreeMap<EntityId, SigmaSlot>`** 与双时钟内核枚举 **`FoldKernel::{ Discrete(RespondSpec), Integrate(IntegrateSpec) }`**,并消费从 `LineCore` 中剥离出的独立可逆 **`EventLog = [(tick: i64, seq: u32, Event)]`** 输入流(D42):① **`Discrete(RespondSpec)`** 稀疏唤醒（**`overlap(A, B)` 与表面命中测试在经祖先世界 `RenderNode.transform` 变换后严格投影到 2D XY 舞台平面求交**，D11/D37/D41——永不引入 3D 体积碰撞），且是纯数据 **`Effects[]`** 唯一出口（D21）；② **`Integrate(IntegrateSpec)`** 步进 240Hz `simulate` 与 `ParticleDynamicsSoA`（折叠期零 `DerivedPaths` 与零 `Effects[]`）。检查点与 `--no-save` 地平线压缩按连通分量独立结算，并由 **`Slice`** 按需惰性物化 `DerivedPaths`（[kernel-spec.zh-CN.md](kernel-spec.zh-CN.md) §2.2、§2.4） |

*引擎现状(v1 → v2/ECS)*:已落地 v1 引擎保留具体关系类型拼写(`group`、`bind`、`constraint`、`track`、
`gradient`、`oscillate`、`sim`、`particles`、`respond`)并维持全部冻结门绿灯,同时已向 `RenderNode` + `Paint` 投影(`Document::{render_nodes, paint_component}`、`D15Role::StructuralRenderNode`、`query(kind="renderNodes")`)、D31 的 `Map`/`Gen`/`Solve`/`Fold` 分治投影(`D15Role::OperatorGen`、`D15Role::{is_aot_inlinable, preserves_topology}`、`query(kind="relations")` 可内联标志、`AssetKind::primary_consumer`),以及 D33 非寻址 `DerivedPaths` 闭合投影(`DerivedPath`/`DerivedPaths`、`RenderNode.derived`、`D15Role::{can_emit_derived_paths, output_kind}`、`EvalFrame.derived_streams`、`validate.rs` D33 静态寻址校验、`query(kind="derivedStreams")` 与 `mo2d/stream/DerivedPaths` + `mo2d/validator/static-addressing`);**D34**（`RenderContent` + `PaintSource`）、**D35**（`CausalStore`/`SigmaSlot` + `FoldKernel`）、**D36**（`Paint` L3 采样 + `Map` `PureExpr` 与 3 原语 + L4 宏）、**D37**（`RenderNode.order` + `DepthFunc::LessEqual` + `Scope` 离屏屏障）、**D39**（3 核 `Gen` + `GenCapMask`）、**D40**（双向透镜语义不变性与 L1 规范化）、**D41**（`RenderNode.transform` + `box_xform -> Transform` + 世界变换后 2D XY `overlap`）、**D42**（`LineCore` 净化为 `Vec3 | Scalar | Color`、独立 `EventLog`、`LbsDeform` 确定性 `falloff`、静止坐标 `Media` UV）、**D43**（精确闭式仿射反演 + 只读锁与跳转连线）、**D44**（`FillSource::Gradient { kind, axis, ramp }`、域正交 `CurveKernel`/`ChannelKernel`、归一化 `t ∈ [0,1]` 剖面查找、零 `Vec2` 例外）、**D45**（纯 `Solve` 经 `Solve.targets` 唯一写入受约束 `LineCore.pos`）与 **D46**（L4 逆向写回有限规范仿射范式防 CAS 化）设计已定（现有 CPU Oracle 与 wgpu `z-buffer` 基础 3D 门 `a1_scene3d_static_frozen` 保持兼容，`model.rs`/`query.rs`/`validate.rs`/`eval.rs` 当前仍暂时维持 v1 `RelationKind` 枚举、扁平 D30/D33 `RenderNode`、旧 `constraint` 驱动后投射与 v1 全局 `Fold` 状态）；v2/ECS 将存储与调度统一到
**3 种正交组件(`LineCore`、`RenderNode`、`Paint`) + 4 种计算算子(`Map`、`Gen`、`Solve`、`Fold`) + 独立 `EventLog`**,并通过确定性 v1 → v2 迁移保证旧文档永久可读([file-format.md](file-format.zh-CN.md) §2)。

**多源合成 = 普通 `Map` 算子(零例外单写者,D23 / D36)**:多条上游来源驱动同一目标属性时,**不再引入隐式"合成节点"或第四类算子特例**。它们的输出直接汇入一个显式 **`Map`** 算子(其 `PureExpr` 即 `a + b`、`a * b`、`lerp(a, b, w)` 或 `select(...)`),由该 `Map` **单写入**目标地址(§0.1);校验器以零例外强制单写者纪律,确定性与冻结哈希牢不可破;在 2D 舞台上该多输入 `Map` 经标准双向透镜投影([line-projection.md](line-projection.zh-CN.md) §3)。

### 1.0.1 线与图形拆分——方案 A:画笔归正交 `Paint`,由 `RenderNode` 组合引用

**一个曲线多个图形的本质:一条 1D 流形 + 多个 `RenderNode`（组合 `Paint`）,与作用域完全同构——将线和绘制结构拆开来。**

- **线 = 类型化 1D 流形(`LineCore` / `Manifold<Domain, T>`,D22/D26/D42/D44)**:分段函数 `u: i64 ↦ payload: T`
  (`Domain ∈ {Space(Open), Space(Loop), Time}`,在 D42/D44 下严格收窄为 `T ∈ {Vec3, Scalar, Color}`,零 `Vec2` 例外且离散事件归独立 `EventLog`,并按域正交拆分段插值核:空间几何 `Manifold<Space, Vec3>` 用 **`CurveKernel`** `Linear | CubicBezierSpace(out_ctrl, in_ctrl)`,时间与 1D 值流形用 **`ChannelKernel`** `Step | Linear | EaseBezier(handles)`),**不再携带 fill/stroke 语义、逐节点手柄或仅渲染段 `visible`**,且时间域无 `closed`;
- **可变描边粗细/颜色与结构化面填充渐变 = `Paint` 上的只读 `LineCore` 引用，L3 连续采样(D36 / D44)**(`width_profile: Option<EntityId>`、`color_profile: Option<EntityId>`、`FillSource::Gradient { kind, axis, ramp }`):可变描边画笔（按归一化曲线进度 `t ∈ [0, 1]` 线性映射至 `[u_min, u_max]`：`u = lerp(u_min, u_max, t)` 连续采样）与结构化面填充渐变（`kind: GradientKind` `Linear | Radial`、`axis: EntityId` 2 节点 `Manifold<Space, Vec3>`、`ramp: EntityId` `Manifold<Space, Color>`）是 `Paint` 组件直接持有的普通只读 `LineCore` 流形引用,在 **L3 光栅化/描边细分期**连续采样,**L2 DAG 零执行**(`inval.rs` 同时为 `axis`、`ramp` 与剖面建立「`LineCore` 变更 → 标记关联 `RenderNode` 渲染脏」的纯失效边)。因此同一条曲线上的两个图形可独立持有不同粗细与色彩,增删几何控制点永不扰动画笔外观(逐节点颜色一族 `colorStrength`/`colored` 随 `color` 一并——推论);
- **零例外节点载荷(D22)**:由于每条流形都以自变量 `u: i64` 映射各自的类型化因变量 `payload: T`,
  不再需要"带漆面边界流形 vs. 无漆面输入流形"的规则特例——曲线位置(`Vec3`)、渐变色标(`Color`)、
  关键帧值(`T`)与画笔剖面宽度(`Scalar`)统统是对应流形上的 `payload: T`
  ([line-projection.md](line-projection.zh-CN.md) §1);
- **可绘制实体(`RenderNode` + `Paint`,D12/D26/D30/D34/D36)**:边界引用为有向 1D 曲线区间 `(curve, from: u, to: u, dir: ±1)`
  (整条曲线 / De Casteljau 裁剪子区间 / 吸收逐段描边可见性 / 多线复合闭合与镂空——Moho `edges {curve, segment, flag}`
  [^mohoproj-format] 的拓扑不变升级,D12/D26)+ **`Paint`(纯色/渐变/媒体填充 + 描边 + L3 只读采样 `width_profile`/`color_profile`,经 `PaintSource::SelfPaint` 挂在自身或经 `PaintSource::Shared(EntityId)` 指向共享实体,或以 `PaintSource::ClipOnly` 声明纯遮罩) + `clip` + 局部 `order`**(v1 别名 `zOrder`);
- **一曲线 N 图形** = 该曲线被 N 个 `RenderNode` 实体引用(改曲线一处,N 个图形同变,且在共享接缝上插入节点
  对所有 N 个图形保持零缝隙);曲线不再有 fillOn/strokeOn——描边也走 `Paint`(Moho 的"一曲线双角色"以更彻底的形态回归);
- **无裸线隐式图形(D28)**:内核(L1–L3)绝不自动物化/描边未绑定的 `LineCore`——无
  `RenderNode` 引用即不画;"画一条线立即可见"的便利性上移至 L4 命令层:原子 `tx`
  命令显式创建一条 `LineCore` 加一个默认 `RenderNode` + `Paint`;
- 同构原则:**几何(线/节点)与渲染/外观组织(`RenderNode`/`Paint`/骨架)正交**——`RenderNode`
  互斥组织作用域 vs. 几何边界/派生图元、裁剪与叠放序,`Paint` 组织外观画笔,骨架组织节点。

**叠放位置与 `z` 正交契约(统一局部 `order` + `DepthFunc::LessEqual`,D24/D30/D34/D37)**:
- 每个 **`RenderNode`**(无论 `RenderContent::Scope` 还是可绘制 `Intervals` / `Derived`)共用单一可动画 **`order` 字段**(Moho `shape_order` 本就可动画[^mohoproj-format];v1/Slice 2 的 `zOrder` 保留作兼容别名)
  ⇒ **叠放顺序可打关键帧**(翻牌/遮挡反转);
- 改动方便的三层:按 §0.1 统一寻址 `(node_a, RenderNode, order)` 或 `(node_a, Paint, fillColor)` 的组件写命令;AI 自然语言;
  舞台直接操纵(AI 现场生成深度滑杆——控制棒即线);语义命令
  bringForward/sendBackward/toFront/toBack(= `order` 确定性算术);
- **单一管线 `order` 前序 + `DepthFunc::LessEqual` (`<=`) 与 `Scope` 隔离屏障(D24/D30/D37)**:零 `is_3d`/`depthMode` 模式开关且零新字段,图元恒定按 `RenderNode.order` 确定性前序提交并固定使用 `DepthFunc::LessEqual` (`<=`)(纯 2D `z ≡ 0` 经 `0 <= 0` 100% 退化为画师序;共面 `z₁ == z₂` 由 `order` 破平局根治 Z-fighting;真 3D `z₁ ≠ z₂` 保留 D6 遮挡;半透明/混合图元 `opacity < 1.0 || blend != Normal` 关 `DepthWrite` 并保持 `DepthTest = LessEqual` 按 `order` 前序混合)。默认 `Scope`（`opacity == 1.0 && blend == Normal && clip == None`）子节点直接参与全局 `(z, order)` 深度测试,非默认 `Scope`（`opacity < 1.0 || blend != Normal || clip.is_some()`）自动构成离屏拍平隔离屏障,在隔离缓冲内结算 `(z, order)` 后拍平回父级自身 `order`(废除 `(layerOrder, zOrder)` 双字段二元组);
- 同曲线的两个重叠填充域都渲染、按 `order` 定先后(良定义);填充规则(`fill_rule` / `fillRule`)为 `RenderContent::Intervals` 与 `RenderContent::Derived` 的字段。

**对词表的推论**:线级画笔族(fillOn/strokeOn/fillColor/strokeColor/lineWidth)与节点级
width/color **归属 `Paint`**([moho-mapping.zh-CN.md](moho-mapping.zh-CN.md) §7.1);gradient
关系目标与 track 关系的节点级 `width`/`color` 目标随之改挂。*引擎现状*:已落地引擎
仍落在线 fill/stroke 角色——一次重构。删线时引用它的 `RenderNode` 失边 → 校验器报"缺边界"。

对照 Moho 语义的映射依据:
- 角约束:Bone `fConstraints`/`fMinConstraint`/`fMaxConstraint`[^m-bone];
- 智能骨骼(Action 拨盘驱动多通道查找表[^m-bone])→ 传导关系的特例并推广;
- 骨骼动力学(`fBoneDynamics` + 弹簧/阻尼/力参数族[^m-bone])→ 模拟关系的参数;
- Point 的 `parent` 绑骨索引[^mohoproj-format] → 绑定关系;
- `fileref{path,relativeTo}`[^mohoproj-format] → 外部资产引用。

### 1.0.2 中间变量:关系输出作为一等实体

如同 AE 的合成层:视频、图形、群组是当整体处理的中间结果——中间变量。每条关系的输出都是
一等可寻址实体——"中间结果当整体处理"的中间变量(对应 AE 的合成层/precomp)。在 **D33** 下，对于变长的 `Gen` / `Fold(particles)` 算子，**生产者实体自身**仍是静态命名的整块中间变量（由 `RenderContent::Derived`、下游整块 `Gen` 或缓存边界引用），但其变长的 **`DerivedPaths` 内部路径保持非寻址**（零运行期 `EntityId` 派生与内部 `u: i64` 寻址，仅显式 L4 `Command` 烘焙后才固化为 `LineCore` 实体）:

- **整体层操作**:变换/效果/时间映射作用于中间变量本身,合成变换**不写入成员**(实时);
- **成员层操作**:对 `LineCore` 等静态寻址实体保持查改一体,成员仍是各自实体、可打开编辑;对于非寻址 `DerivedPaths` 流（`Gen` / `Fold(particles)`），仅在显式 L4 `Command` 快照烘焙进普通 `LineCore` 实体后才开启逐节点编辑(D33);
- **快照**(显式 L4 烘焙/快照操作,见 [reference-derive.zh-CN.md](reference-derive.zh-CN.md) §4):
  冻结合成或派生结果为独立 `LineCore` 内容,此后脱钩独立编辑;
- **命名**:中间变量可命名——AI 自然语言引用、调试定位、导出都以名为接口
  (h2o 的命名语义点同一手法);
- **缓存边界**:失效系统按中间变量切分(输入不变→整块缓存命中)——B1 变更检测的
  天然缓存层级;
- **组合自由**:中间变量继续参与任意关系(再变换/再裁剪/再嵌套/下游 `Gen`)——关系图即数据流,
  AE precomp 套 precomp 的自由度零特殊机制。

### 1.1 引擎已落地形态

标准库的第一批引擎实现已上线(命令 `relation.create`):
`bind {target, skeleton, falloff?, stretch?}`、`share {driver, driven}`、
`track {trackLine, target{line, node?, attr: position|width|color}}`——外加
几何约束与 Phase B 词表:

| 关系 | 已实现签名 | 说明 |
|---|---|---|
| **约束 constraint** | (线, `pins?`, `angleStiffness?`, `minAngle?`, `maxAngle?`, `iterations?`) → 投射后的刚性折线 | 历史 v1 形态:在 `line` 的全部位置驱动关系(`track`/`share`/`oscillate`/`respond`)之后、下游读者(`bind`/…)之前求值;通过三档节点柔度 `Pin (0) < Driven (ε) < Free (1)` 严格保持静止段长(`\|P_{k+1} − P_k\| = L_k`)与可选的相对转角上下限。在 **D45** 下,v2/ECS 消除该驱动后 RMW 例外:上游驱动写入 **`Solve.targets`**,而 **`Solve` 是受约束 `LineCore.pos` 的唯一、排他写者**(`[rest_geometry, targets] -> LineCore.pos`) |
| **渐变 gradient** | (控制棒线, 目标线, 角色 `fill`\|`stroke`) → 逐节点颜色 | 棒上节点即色标(节点颜色=色标颜色,在棒弦上的投影参数=色标位置);目标节点按同一投影采样色带。色标经**颜色轨道**(track attr `color`)动画——即"会变色的触手"验收(路线图 B3)。在 **D36 / D44** 下，面填充渐变迁入 `Paint` 作为 L3 只读连续采样的 **`FillSource::Gradient { kind, axis, ramp }`**，数值查找表统一进 `PureExpr` `sample(manifold_id, u_expr)`（v1 暂保留 `RelationKind::Gradient` 以维持冻结门兼容） |
| **群组 group** | (方框线, members[], `visible`) → 变换后的成员线 | 方框"静止→当前"的相似变换(锚点=首节点,参照=末节点;2D 旋转+等比缩放,z 与线宽同缩)作用于每个成员节点;`visible` 即层可见性参数;嵌套可组合(内层群的方框可为外层群的成员)——路线图 B4。在 **D41** 下,v2/ECS 改由 `Map(box_xform(rest_box, curr_box))` 直接驱动 `(scope_or_node_id, RenderNode, transform)` 替代重写成员节点 |
| **模拟 sim** | (线, anchors[{node, driver}], gravity, damping, iterations, collideWith?, radius?, selfCollide?) → 积分后的线 | Verlet + 距离约束,在 `FoldKernel::Integrate` 内按规范 240Hz 网格推进写入 `SigmaSlot::VerletChain` 并在 `Slice` 中投影(非整除余数 tick 走 1 步只读前瞻 `C⁰` 插值);锚点与碰撞体逐子步对最小上游依赖锥切片(`track`/`oscillate`/`respond` → `constraint` → `bind`/`group` → `sim` → `bind` → `sim` 任意组合);**种子重放**确定性(§4);碰撞:自由节点与求值后碰撞体线段保持间隙,(可选)链内非相邻节点保持分离——路线图 B6 |
| **粒子 particles** | (发射线/节点, rate, speed, dir, spread, life, gravity, damping, size, color, len, **seed**, collideWith?, bounce?, radius?) → 生成的线段线 | 每个粒子仅以纯数值质点动力学(`pos`/`vel`/`age`/`seed`)在 `FoldKernel::Integrate` 中写入 `SigmaSlot::ParticlePool(ParticleDynamicsSoA)`,折叠期零中间路径构造;`Slice` 在目标时刻 `t` 将存活粒子惰性物化为由 `RenderContent::Derived` 整块消费的非寻址 `EvalFrame.derived_streams` `DerivedPaths` 流(旧版 v1 合成 `<发射器>#p<k>` ID 在 **D33** 下不可寻址);在 `t_spawn` 从发射器的求值上游锥生成并对求值后运动碰撞体推进弹道;散布角经 splitmix64 哈希于显式 seed——同文档+同种子 → 逐字节同输出;碰撞体线段以恢复系数 `bounce` 反射入射速度——路线图 B6 |

"每输出单写者"在 **v2/ECS 中严格零例外成立(D23 / D45)**:历史 v1 引擎中,`constraint` 曾作为逐节点位置驱动(`track`/`share`/`oscillate`/`respond`)之后的 RMW 投影与它们并存(仅拒绝重复 `constraint` 或 `bind`/`group`/`sim` 整线写者);在 **D45** 下该 RMW 例外彻底废除——上游 `Map`/`Fold` 驱动目标写入 **`Solve.targets`**,而 **`Solve`** 成为受约束 `LineCore.pos` 的唯一写者。同一目标的多源驱动一律汇入 §1 的显式 `Map` 算子(D23)。
交互切片(**oscillate**、**step 插值 im=3**、**respond**+事件流)落路线图 **C7**——契约见下 §1.2。

### 1.2 交互关系(respond)

全景调研(F11:感知→决策→响应是交互的最小模型;bool·number·trigger 输入三件套
在 Rive/Unity/Godot 独立复现)加 owner 的小白愿景(目标原话里就有"交互动画"),
使文件内交互成为本质能力。它完全落在"关系即函数"之内:

- **事件是独立 `EventLog` 输入流上的可逆命令(D42)**:一次交互以 `event.fire {name, tick, target?, x?, y?}` 进入文档历史
  (v2/ECS:从 `LineCore` 分离并直接追加进专用可逆离散事件输入流 **`EventLog = [(tick: i64, seq: u32, Event)]`**,天然支持同 `tick` 多发按 `(tick, seq)` 定序且零插值核,D42)——
  重放的命令流包含行为,确定性(同文档+同流+同事件 → 逐字节同输出)对事件处理原样成立。由于求值
  `f(doc, tick, EventLog_{≤t})` 是无外部副作用的纯函数,**事件完全可逆、可编辑**:`event.fire` 产出精确逆命令
  (误点可直接 `Undo`),单条事件可删(`event.delete`),清空 `EventLog`(`event.clear`,可由 `query(kind="events")` 查询)即重置交互历史,
  无需任何模态"录制开关"或"一键重置"按钮。舞台上"静态选改"与"动态触发"按播放走停自然分流(暂停点实体 =
  选中检视、零文档写入;播放点实体 = `event.fire`),纯观众播放器则以禁止写盘策略(`--no-save`)在内存运行
  同一份真值与命令流,绝不引入破坏人机对等的 `session.event` 影子状态;
- **事件词表 v1**:`tap` / `press` / `release` / `hoverIn` / `hoverOut`
  (指针相对目标经**世界累积 `RenderNode.transform` 变换后**求值**表面几何**:闭合填充区域 `closed && fillOn` 按奇偶规则包含整个 2D 内部,拍平后的三次贝塞尔/直线描边与轮廓段在 `max(radius, halfStrokeWidth)` 内命中——与舞台实时拾取一致)、
  `overlap(lineB)`(在 **D37 / D41** 下严格锁定为经世界 `RenderNode.transform` 变换后求值几何的 **2D 投影平面 / 舞台表面求交**,含 2D 奇偶规则填充多边形内部包含——永不引入 3D 体积碰撞)、`timePoint(t)`(时刻到达);
- **守卫**:respond 关系可带参数条件 `{channel, op, value}`——带守卫的过渡,
  正是 Rive/Unity/Godot 的趋同结论(F11);
- **动作**(有序列表):`write {目标线+属性, 值 | 增量}`(**状态机 = 被
  带守卫的 respond 关系写入的离散参数**——离散值走 **step 插值 im=3**,
  即 Switch 层的等价物)与 `fire {name}`(连锁反应:一个事件触发另一个);
- **单写者纪律照旧**:respond 是*条件写者*——校验器拒绝动作目标(线+属性)
  已被任何无条件写者(track/oscillate/bind/…)认领的组合。合成模式:respond
  写专用控制参数,时间驱动的关系消费它;
- **纯播放器交互(N3)**:respond 关系在任何离线播放器中确定性求值,无 AI、
  无脚本(能力即数据,vision 规则 3)——求值语义见 §4;
- **因果左极限求值(`Slice ∘ Fold`)**:每条事件 `e`(按 `(tick, seq)` 全序,含 FIFO 合成 `fire` 连锁反应)都是一次原子因果跃迁 `σ_e(e⁻) → σ_e(e⁺)`(在 **D35** 下隔离在所属因果连通分量的 `CausalStore` 槽位内)。触发命中测试与守卫对**严格先前的因果状态 `CausalStore(e⁻)`** 求值 `Slice(doc, CausalStore(e⁻), m, Cone)` 后再写入 `CausalStore(e⁺)`——既让`"点 X 移走 X,再点新位置继续移走 X"`与带守卫的拨动开关状态机零帧延迟成立(在 `tick = 0` 及同一 `tick` 的多条 `seq` 事件上均精确工作),又绝不引入同瞬 DAG 自环。`overlap(A, B)` 监视上游锥 `Cone({A, B})`:仅当 `FoldKernel::Discrete` 显式订阅了上游含连续 `Integrate`(`sim`/`particles`)或连续位置驱动(`track`/`oscillate`)的 `overlap(A, B)` 时,才在最小锥 `Cone({A, B})` 上沿 240Hz 因果时钟锁步检测上升沿(分离后重入再次触发,无需用户点击);无跨时钟订阅的 `Integrate` 算子不受锁步拖累,纯静态/仅离散驱动的对只在离散事件与 `timePoint` 时刻采样。多个带守卫的 respond 可以**共同合成一个通道**:fold 按 `(时刻, 文档序)` 编排它们的写入,由首个认领者每帧恰好应用一次合成后的状态。

#### 手势时间线(line-model §0 规范表述;**事件流的纯投影**)

**交互事件是时间线**:一次手势的相位边沿(`hoverIn` / `press` / `release` /
`hoverOut`)是**手势线**上的关键帧——手势线是名为 `gesture/<target>` 的**步进轨道线
(im=3)**(无 target 的广播事件落 `gesture/pointer`),节点值=相位码
(0 移出 / 1 悬停 / 2 按下):

- **单一真值,派生视图(D42 边界纯化)**:与 `LineCore` 分离的独立 **`EventLog`**(v1:`Document.events`)是唯一落文档的事件真值。
  `event.fire` 追加按 `(tick, seq)` 定序的可逆单 tick 事件记录(无时长、无相位字段;可撤销,也可经 `event.delete` /
  `event.clear` 删改清空并由 `query(kind="events")` 读取)——仅此而已。手势相位线是该 `EventLog` 事件流的**确定性纯投影**,在视图时刻派生:
  键**只在相位变化时落**(同值 upsert 跳过),故派生线字节稳定、只随事件生长。
  它按构造即只读——舞台拒绝直接拖动/删除派生相位键(删改作用于 `EventLog`),任何关系不得写它。
  **无影子状态、无保留命名空间补丁**:此前"原子双写"设计与 `gesture/` 命名空间保留一并废止
  ([log.md](log.md) 2026-12-05)。*引擎现状*:`event.fire` 可逆撤销、`event.delete`/`event.clear`、
  因果表面包含重建、舞台走停分流与 `--no-save` 播放器策略已落地;v1 仍序列化 `Document.events` + C8 `gesture/*`,
  合并为独立 `EventLog` 与纯投影相位泳道随 v1 → v2/ECS 及 D10/D42 重构收口
  ([line-projection.md](line-projection.zh-CN.md) §3);
- **相位语义遵循浏览器的 hover/click 之分**——线值跟踪目标在 `(tick, 事件前缀)` 下求值表面几何的*物理包含*(hover 语义),
  时长判别用*事件对*(click 语义:down 与 up 命中同一目标即完成,与路径无关;
  release 命中测试使用同一套表面命中判据):

  | 物理状态(表面/半径内? × 按键?) | 浏览器对应 | 相位 | 落键时机 |
  |---|---|---|---|
  | 外 · 未按 | `pointerout` / 无 hover | 0 | 离开表面/半径 |
  | 内 · 未按 | `pointerover` / `:hover` | 1 | 进入表面/半径 |
  | 内 · 按下 | `pointerdown` | 2 | 内部按下 |
  | 外 · 按下(按住划出) | 物理在外——`pointerout` 已发 | 0 | 离开表面/半径(重入恢复 2) |
  | 内 · 抬起 | click 完成,仍悬停 | 1 | 内部抬起 |
  | 外 · 抬起 | click **不**完成 | 0 | (已在 0——不落键) |

  不乱跑的常见情形下,按下段的长度**就是** `release.tick − press.tick`——时长是
  时间线上的长度,不是元数据字段;指针乱跑时两个量分化,恰如浏览器分化 hover
  与 click;
- **时长感知 respond**:release 类 respond 可带 `minHold` / `maxHold`(tick)——
  "长按/短按"是**手势线上的长度谓词**。fold 以确定性回看求值:在前缀中(按
  `(tick, seq)` 排序)为该 release 配对同 target 最近未配对的 press(per-target
  配对栈)——hold = `release.tick − press.tick`,对已记录事实的纯算术。`tap`
  保持现状(录制端合成的"按下且未拖动",`tap_jump` 冻结 demo 原样);概念上它是
  短且未移动的 press→release 对的速记;
- **读取保持无环**:守卫对严格先前的因果状态 `CausalStore(m⁻)` 求值——既可读 `gesture/*` 泳道与任意标量/分量轨道线,也可经 `Slice(doc, CausalStore(m⁻), m, Cone({guard.line}))` 读取任意几何线的当前求值线宽,同时保持 `Slice` 自身严格为有向无环图;
- **渲染 = 只读参考泳道**:舞台把手势线画成时间轴上的淡泳道(投影泳道;
  tags `track` + `gesture`——离线渲染与场景快照按 `track` 线同样跳过),按下段的
  画出长度即时长。离线帧与冻结 PNG 哈希原样不动;拾取(命中测试)忽略手势线。

## 2. 动态关系(模拟)

owner 规范表述:**模拟过程本质是线和线的关系**——不是线之外的概念,只是关系
**由求解器逐帧算出**,而不是作者直接摆好:

- **弹簧/阻尼**:作用于骨骼线与骨骼线之间——"动态的约束";
- **重力/风**:场对线的作用,表达为线与(虚拟)线之间的关系;
- **碰撞***(已落地,B6)*:线与线的距离关系——sim 节点与碰撞体线段保持间隙半径,链可自分离,粒子以显式恢复系数从碰撞体弹开;
- **粒子**:发射器是一条线;每个粒子是一小段**有向线段**(位置+速度向量);
  吸引/排斥/附着也是线间关系。

求解器代码是 simulate 关系的**函数体**——在关系之内(owner 2026-11-17:"代码是关系里的,关系即函数";
非线边界已不再列入代码,见修订后的 [line-model.zh-CN.md](line-model.zh-CN.md) §4),
模拟的**结构**完全在线与线的关系里。确定性要求:随机种子必须显式化为参数,
同一文档同一输入 → 同一输出(CPU oracle 可验证)。

## 3. 自定义算子（`Map` `PureExpr` 统一模型，D20 / D31 / D36 / D40 / D41 / D42 / D43 / D46）

用户/AI 定义的纯函数统一表达为**标准的 `Map { target: Addr, expr: PureExpr }` 算子**——内核不再划分“预定义领域枚举 vs 自定义算子”两条并存分支（D36），也**不新增内核原语**。
函数体在算子概念*之内*（`expr: PureExpr`，遵守 owner 2026-11-17 原则：“代码是关系里的,关系即函数”——
非线边界已不再列入代码，见修订后的 [line-model.zh-CN.md](line-model.zh-CN.md) §4）。

- 创作便利与 L4 创作宏：旧领域名词（`track`、`oscillate`、`propagate`、`share`、`bind`、`transformBox`）退为 L4 命令层（`tx { intent, cmds }`）与 AI 词表的声明式**创作宏**，写入时确定性展开为基于算术/三角/向量/插值/`select`、`self.rest_pos`/`self.u` 及 **3 个内置数学原语**（`sample(manifold_id, u_expr)`、`box_xform(rest_box, curr_box) -> Transform`[D41]、`lbs_deform(rest_bones, curr_bones, falloff, pos)`[D42]）的标准 `Map { target, expr }`；
- AI 生成、D40/D43/D46 透镜语义不变性与反向解释：AI 将自然语言意图（如“让触手尖端跟随光标”）直接编译为 `PureExpr` `Map` 算子（或宏展开）配合 `Fold`/`Solve`/`Gen` 连线；在 **D40 / D43 / D46** 下，舞台双向透镜**彻底废除脆性外层 AST 模板匹配**，仅由 `PureExpr` 静态读集与 `Sample`/`BoxXform`/`LbsDeform` 内置原语引用无条件投影源流形时间轴/变换框/骨架透镜（对外层算术缩放、偏移与 D23 多源合成保持语义不变），逆向拖拽写回**严格限定于有限规范仿射结构范式**（在 L1 规范化并冻结当前 `tick` 不可写子表达式后，仅匹配 `sample(M, u)` 或顶层 `a * sample(M, u) + b` / `sample(M, u) * a + b` 且 `|a| > ε`、`a`/`b` 语法上不含其他可写 `Sample` 节点）以求解 $s' = (y' - b)/a$（废除对偶数切空间步进），落于该范式之外的表达式确定性锁定为**只读态 + 跳转连线**指向各上游源轨透镜，防止 L1/L4 膨胀为符号代数系统 CAS（D43/D46），AI 亦可将任意 `PureExpr` 翻译回自然语言；
- **表示边界与 L1 代数规范化（D20 / D31 / D36 / D40 / D42）**：所有 `Map` 函数体在 `.mo2d` 中直接以无权限 **`PureExpr`** 存放（零指针、零 IO、零无界循环 → **无需二级 Wasm 沙箱**）。在持久化/校验或降维求值/AOT 前，**L1 执行确定性无损代数规范化遍**（`1.0 * x -> x`、`x + 0.0 -> x`、`lerp(a, b, 0.0) -> a` 与纯常量折叠），使 `.mo2d`、`Query ECS` 与 AOT 产物始终保持最简规范态。DAG 调度与 `inval.rs` 直接静态遍历 `PureExpr` 提取完整读集，AOT 编译器以**唯一统一路径**降维到 `--target wgsl` / `--target wasm` / `--target svg`，彻底消灭“硬编码枚举 + 自定义 AST”两套并行降维逻辑；外部宿主离散交互事件经独立 **`EventLog`** 进入（D42）；确定性 = 文档 + `EventLog` 重放。完整决议见
  [architecture.zh-CN.md](architecture.zh-CN.md) §2.1 与 §2.1.1；组件列存储与 `LineCore`: §2.2。

## 4. 求值模型(`Slice ∘ Fold`,D35 / D36 / D42 / D44 / D45)

- **按实体分片因果存储上的规范分解(D35 / D42)**:单帧求值 `f(doc, tick, EventLog)` 在按 `Fold` 算子实体分片的 ECS 因果列 **`CausalStore = BTreeMap<EntityId, SigmaSlot>`**(废除单一全局胖状态包 `Σ`,[lines.zh-CN.md](lines.zh-CN.md) §3、[kernel-spec.zh-CN.md](kernel-spec.zh-CN.md) §2.2)上正交分解为两个纯算子,每个槽位按类型分列为 `SigmaSlot::Discrete { channel_value, entered_at, overlapping }`、`SigmaSlot::VerletChain(VerletChainState)` 或 `SigmaSlot::ParticlePool(ParticleDynamicsSoA)`(仅存数值质点 SoA `pos`/`vel`/`age`/`seed`,不含渲染路径几何):
  `CausalStore(t) = Fold(0 → t, doc, EventLog_{≤t}, Cone(Q))` 与 `Frame(t) = Slice(doc, CausalStore(t), t, All)`;
- **`Slice(doc, CausalStore, t, Cone(Q))`——纯瞬时代数切片与几何惰性物化**:把 `CausalStore` 投影到工作副本,在目标集合 `Q` 的**最小上游依赖锥 `Cone(Q)`**(整帧输出取 `All`)上按拓扑序求值瞬时 DAG(`Map` `PureExpr` 按静态提取的依赖边求值 → D45 下读取 `Solve.targets` 并唯一写入受约束 `LineCore.pos` 的 `Solve` 约束投影 → `sim` 投影 → `Gen` / `particles` 投影；L3 `Paint` 剖面与 `FillSource::Gradient { kind, axis, ramp }` **在 L2 DAG 中零执行**,D36/D44),并**仅在目标时刻 `t` 将存活 `SigmaSlot::ParticlePool` 槽惰性物化为非寻址 `DerivedPaths` 供 `RenderContent::Derived` 消费**。同层独立算子保持高度并行(含 `Map` 借 `self.rest_pos`/`self.u` 的整列逐点 SIMD 与 WGSL Compute 并行),子步积分与命中测试中的局部锥绝不克隆或蒙皮无关的重型网格,也不折叠 `Cone(Q)` 之外的 `Fold` 槽位;
- **`Fold(0 → t)`——双时钟因果内核(`FoldKernel::{Discrete, Integrate}`)**:`Fold` 内部划分为两个正交时钟域,并按依赖边按需耦合:
  1. **`FoldKernel::Discrete(RespondSpec)`**:仅在稀疏时刻唤醒——截至 `t` 的离散 `event.fire` 精确整数 `tick`(保持 D7 整数 `Tick` 精度与 `(tick, seq)` 全序,不被 240Hz 量化吞没)、声明的 `timePoint(at ≤ t)` 触发以及已订阅的 `overlap` 边——且是**唯一允许发射外部纯数据 `Effects[]` 的算子变体**;
  2. **`FoldKernel::Integrate(IntegrateSpec)`**:仅在规范 240Hz 辛网格 `k · Δ_sim`(`Δ_sim = 254,016,000,000 / 240 = 1,058,400,000` ticks)上推进 `VerletChain` 与 `ParticlePool` 数值 SoA(纯数值演化、零 `Effects[]`,折叠期间零中间 `DerivedPaths` 路径构造);
  3. **按需 `overlap` 跨时钟锁步与异步/WGSL 卸载**:仅当 `FoldKernel::Discrete` 显式订阅了上游含 `Integrate` 实体(或连续位置驱动)的 `overlap(A, B)` 时,才在 240Hz 子步对最小锥 `Cone({A, B})` 锁步采样;无跨时钟连线的 `Integrate` 算子可按连通分量异步批处理或经 AOT `--target wgsl` 降维至 GPU Compute(纯静态/关键帧文档 0 步折叠、单次 `O(1)` `Slice`)。在每个活跃时刻 `m ∈ M`:(a)按序投递 `m` 处的记录事件(`CausalStore(e⁻) → CausalStore(e⁺)`)及 FIFO `fire` 连锁反应,(b)触发 `timePoint(m)` 响应,(c)在 `m mod Δ_sim == 0` 处按拓扑序对耦合或位于 `Cone(Q)` 内的 `Integrate` 链推进子步,(d)在求值后表面几何上采样已订阅 `overlap` 上升沿;
- **种子重放与子步内 `C⁰` 连续插值**:`Integrate` 严格在规范 `k · Δ_sim` 辛网格上从 tick 0 积分(在 `rem = t mod Δ_sim == 0` 的一切 24/30/60/120/240fps 帧上回擦/重放/离线导出逐位一致);当查询落在非网格余数 `t = k · Δ_sim + rem`(`rem > 0`)时,`Slice` 做 1 步不改状态的只读前瞻至 `(k + 1) · Δ_sim`,自由节点按 `rem / Δ_sim` 线性插值、锚点节点取 `t` 处的精确 `Slice` 驱动位置。空事件前缀恒等退化为纯时间驱动 `f(doc, t)`——一切既有门与冻结哈希原样不动;
- **运行时执行与按连通分量独立检查点(D35;*引擎实现待做*)**:
  1. **按因果连通分量的增量游标 + `(tick, σ_e)` 检查点**:运行时按 `Fold` 实体的因果连通分量独立维护派生游标 `EvalCursor { component_id, tick, σ_e, docHash }` 与周期 `(tick, σ_e)` 检查点(不计入规范哈希)——连续播放沿游标以 `O(Δt)` 增量折叠,修改或撤销 `t_e` 处事件时**仅作废受影响因果连通分量中 `tick ≥ t_e` 的快照**并就近续算,绝不连坐作废无关物理/粒子快照,结果与从 0 重放 `Fold(0 → t)` 逐字节一致;
  2. **创作录制态 vs 长时交互播放器(`--no-save`)**:创作/调试态(默认保存)保留完整可逆 **`EventLog`**,支撑手势泳道投影、`event.delete` 与全历史 Undo/重放;长时运行的 `--no-save` 纯播放器支持**按连通分量滚动地平线结算(Horizon Compaction)**——在内存中定期把已完成旧事件(`t < t_horizon`)按因果连通分量分别折叠进基准快照 `σ_base` 后裁剪旧 `EventLog` 记录(仅保留未配对 `press` 以供 `minHold`/`maxHold` 计算),在同一套 `Slice ∘ Fold` 求值器上实现 `O(1)` 内存与恒定帧率;
  3. **状态机局部相对时钟(`tick - entered_at`)**:`SigmaSlot::Discrete` 槽位记录各自状态通道最近一次跃迁时刻 `entered_at`(由 `respond` 写入该通道时的 `e.tick` 更新),`track` / `oscillate` 支持可选时钟源 `clock: global | state(channel)`——选 `state(channel)` 时在纯 `Slice ∘ Fold` 框架内按 `t_local = tick - slot.entered_at` 采样,使手调关键帧动作在任意触发时刻均从第 0 帧起播且保持字节级确定性;
- **单一求值调度(2026-12-05 重申)**:引擎内部一切关系都是 `f(doc, tick, 事件前缀)`
  内的纯函数——确定性、不调 AI、不读前后帧(一票否决)。AI 分析(如
  参考视频→白模)是**创作期 AI 工具链/命令生产者**:它把命令写进文档;它不是关系
  ([reference-derive.zh-CN.md](reference-derive.zh-CN.md) §3);
- **环与冲突**:瞬时关系 DAG 严格禁环(检测即报错);跨时刻因果反馈一律经 `Fold` 的 `CausalStore(m⁻) → CausalStore(m⁺)` 传递而不引入同瞬自环;同一节点的多条上游驱动通过显式 `Map` 算子汇流(§1,D23);
- **反向依赖失效(已落地,B1 / D36 / D44)**:DAG(直接由静态遍历 `Map` `PureExpr` 读集及 `Gen`/`Solve`/`Fold` 依赖推导)兼作变更传播索引——一次编辑恰好标脏其传递下游
  (参数即信号;`engine/src/inval.rs`);对于 L3 采样的 `Paint` 剖面(`width_profile`、`color_profile`)与 `FillSource::Gradient { kind, axis, ramp }`,`inval.rs` 同时为 **`axis` 与 `ramp`**（以及剖面）建立「`LineCore` 变更 → 标记关联 `RenderNode` 渲染脏」的纯失效边,绝不排期任何 L2 DAG 计算(D36 / D44)。

## 5. 待确认事项

- [ ] 各预定义关系的参数表细化(首版以 [mvp.md](mvp.zh-CN.md) §1 的最小集为准);——Phase B 已落地形态记录于 §1.1,完整参数表仍待细化;
- [ ] 传导关系是否首版即支持"查找表"形态(智能骨骼等价物),或推迟;
- [x] ~~动态关系的播放/回退(scrub)一致性策略~~——**2026-11-12 已定(B6):种子重放**(§4);日后若交互代价要求增量状态,替换策略必须对本基线逐字节复现;
- [x] ~~track 守卫是否推广到手势线之外~~——**2026-12-09 已解(`Slice ∘ Fold`)**:守卫对严格先前的因果状态 `CausalStore(m⁻)` 求值,可无环读取 `gesture/*`、任意轨道线及几何线的求值线宽(§1.2、§4);
- [ ] 触摸端的隐式捕获语义(按住划出仍保持目标)是否与桌面物理 hover/click 语义并存——待 owner 确认。
