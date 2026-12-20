---
type: Design Document
title: "万物皆线:线、节点与关系的统一模型"
description: mo2d 核心概念文档——类型化 1D 流形(`LineCore` / `Manifold<Domain, T>`:`Domain ∈ {Space(Open), Space(Loop), Time}`,载荷严格收窄为 `T ∈ {Vec3, Scalar, Color}` 且零 `Vec2` 例外,自变量坐标 `u: i64` ↦ 类型化载荷 `T`,D44 按域正交拆分 `CurveKernel`/`ChannelKernel`,D16/D22/D26/D42/D44 废除 `NodePos::Tick`、`Node.value`、逐节点手柄、仅渲染段 `visible` 与旧三级属性回退模型);独立可逆离散事件输入流 `EventLog`(D42);骨骼/骨架/时间轴/渐变/层/网格/模拟皆为线的投影;3 种严格正交 ECS 组件(`LineCore`、正交和类型 `RenderNode` 含仿射 `transform: Transform`/`RenderContent`/`PaintSource`、正交 `Paint` 持经归一化 `t ∈ [0,1]` → `[u_min, u_max]` L3 采样 `width_profile`/`color_profile` 与 `FillSource::Gradient { kind, axis, ramp }` 及拓扑不变静坐标 `FillSource::Media` UV,D15/D27/D30/D34/D36/D41/D42/D44) + 4 种纯计算算子(`Map { target, expr: PureExpr }` 含 3 内置原语 `sample`/`box_xform(rest_box, curr_box) -> Transform`/`lbs_deform(rest_bones, curr_bones, falloff, pos)` 与 L4 创作宏 / 在 D39 下坍缩为 3 类不可约局部 2D XY 拓扑核 `Bool2D`/`Offset2D`/`TextOutline` 且支持静态 `GenCapMask` AOT 树摇的 `Gen`[参数化基础图形归 L4 `macro.draw_shape`] / D45 下经 `Solve.targets` 唯一写入受约束 `LineCore.pos` 的纯 `Solve` / `Fold`,D31/D35/D36/D39/D41/D42/D45 含按实体分片 `CausalStore`/`SigmaSlot` 与双时钟 `FoldKernel` 直接消费 `EventLog`);全局只读 `AssetRef { uri, kind }` 边界(D27/D31/D39);附 Moho 概念对照吸收表。
tags: [line-model, node, segment, attribute, core-concepts, event-log, d16, d22, d25, d26, d27, d30, d31, d33, d34, d35, d36, d39, d41, d42, d44, d45]
status: deprecated
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-16T07:32:19Z" }
sources:
  - id: m-bone
    resource: /moho-mapping.md
    title: "本 bundle:Moho 格式事实汇总(字段名/默认值/通道码——事实不受版权保护)"
  - id: mohoproj-format
    resource: /moho-mapping.md
    title: "本 bundle:Moho 格式事实汇总(字段名/默认值/通道码——事实不受版权保护)"
  - id: relations-doc
    resource: /relations.md
    title: "本 bundle:关系即函数"
---

[English](line-model.md) | **简体中文**

# 万物皆线

> **统一定位**——mo2d 是人和 AI 同为一等用户的 2D 引擎——底层为 flecs 式自举 ECS 真值层，面向人为 2D 线可视化层（一切皆实体，实体皆可可视化，故一切皆线）。
> 完整陈述见 [vision.md](vision.zh-CN.md) §0。

> **本文职责**:2D 线作为实体的、面向人的投影——类型化 1D 流形是什么(`LineCore` / `Manifold<Domain, T>`,D14/D16/D22)、
> 十大映射、非线边界。其背后的真值层是 [architecture.md](architecture.zh-CN.md) 的 ECS,
> 结构绑定与计算算子见 [relations.md](relations.zh-CN.md)。

## 0. 规范表述(owner 给定,逐字收录)

> **骨骼是 2 个节点的线段,骨架是一条折线。**
>
> **时间轴是多条有多个节点的直线,每个节点是一个关键帧。**
>
> **渐变是控制棒决定的,控制棒就是线段。**
>
> **层和群组本质相同,都是线的集合;嵌套层、父子层本质是线与线的关系映射;层的缩放旋转用方框表示。**
>
> **模拟过程本质是线和线的关系。**
>
> **集合本质是线和线的关系,只不过是预定义关系;关系就是函数;关系的参数就是集合的参数。**
>
> **线有属性(比如笔触),节点也有相应的属性。**
>
> **一条线,每个节点有属性,每条线段也有属性值。**
>
> **线和线关系可以最大化地利用 GPU,概念契合,提高性能。**
>
> **交互事件是时间线:一次手势的相位边沿(悬停、按下、抬起、移出)是这条手势时间线上的关键帧,与动画共用同一 tick 轴;手势的时长即这条时间线上按下段的长度。**
>
> **代码是关系里的,关系即函数。**(2026-11-17 边界修订:表达式、自定义关系的函数体、求解器、填充规则都是关系——的函数体或参数,不在非线边界内;事件脚本随映射 10 物化为手势时间线。)
>
> **位图像素、音频样本、视频帧和填充类似。**(2026-11-17 边界修订:采样载荷是关系绑定的——线锚定/变形/驱动,关系渲染,与填充完全同类;不再是边界类别。)

## 1. 类型化 1D 流形原语与正交 ECS 组件(D14 / D16 / D22 / D26 / D30 / D41 / D42 / D44)

> **D28/D30/D42**:`LineCore` 在内核(L1–L3)零隐式画笔——仅经 `RenderNode` 引用（配合 `Paint`）才绘制；离散交互事件已从 `LineCore` 分离至独立的可逆输入流 **`EventLog = [(tick: i64, seq: u32, Event)]`** 并由 `Fold` 直接消费（D42）。

**类型化 1D 流形(`LineCore` / `Manifold<Domain, T>`) = 分段函数 `f: u ↦ Payload`,由域(`Domain ∈ {Space(Open), Space(Loop), Time}`)、严格单调唯一整数自变量坐标 `u: i64`、严格收窄且零 `Vec2` 例外的类型化因变量载荷 `T ∈ {Vec3, Scalar, Color}`（D42 / D44）,以及按域正交拆分的段插值核（空间几何 `Manifold<Space, Vec3>` 用 `CurveKernel`，时间与 1D 值流形用 `ChannelKernel`）构成(D22 / D26 / D42 / D44)。**

- **自变量 `u` 与因变量 `payload: T` 彻底解耦(D22 / D25 / D42 / D44)**:`u: i64` 永远是唯一自变量坐标(`Time` 域取 `u = tick`,`Space` 域取严格单调唯一 `i64`),且**在内存中恒为实参物化**(`Node.u: i64`,绝不因 JSON 省字节而退回 `Option<i64>`,D25),`payload: T ∈ {Vec3, Scalar, Color}`（D44 下零 `Vec2` 例外——连显式 B5 位图变形网格也使用 `Manifold<Space, Vec3> (z = 0)`）永远是因变量值——正式废除 `NodePos::Tick`、`Node.value: Option<Value>` 以及混入 `LineCore` 的 `Event` 载荷。矢量图形控制点与骨骼关节(`Manifold<Space, Vec3>`)、时间轴关键帧(`Manifold<Time, T>`)、1D 画笔剖面(`Manifold<Space, Scalar|Color>`)与渐变色标(`Manifold<Space, Color>`)全部共用同一套零例外 Schema；天然允许同 tick 多发（按 `(tick, seq)` 定序）且不需要插值核的离散交互事件住在独立的 **`EventLog`** 输入流中（D42）。
- **域正交段插值核(`CurveKernel` vs. `ChannelKernel`,D26 / D44)**:相邻节点之间的每段唯一持有一个按域正交拆分的插值核，而非强行将空间几何与通道塞进同一和类型：空间几何 `Manifold<Space, Vec3>` 使用 **`CurveKernel`**（`Linear | CubicBezierSpace(out_ctrl, in_ctrl)`，禁绝空间曲线跳变 `Step`），`Manifold<Time, T>` 与 1D 值流形 `Manifold<Space, Scalar | Color>` 使用 **`ChannelKernel`**（`Step | Linear | EaseBezier(handles)`），把空间曲线节点上的 `handleIn`/`handleOut` + `segType` 与时间轨道段上的 `segs.interp { im = 0 | 3 | 9, b }` 收口为领域正交的核枚举。节点仅保留 `(u: i64, payload: T)`(平滑切线编辑经命令原子同步相邻段句柄),逐段仅渲染可见性(`visible`)迁入 `RenderNode` 的有向流形区间。
- **域内建拓扑(`Space(Open)` / `Space(Loop)` / `Time`,D26)**:废除跨区 `closed` 布尔开关。`Time` 流形恒为开区间(含 `n - 1` 个核,零 `closed`/`visible` 字段);`Space(Loop)` 流形为周期 S¹(含 `n` 个核,覆盖 `n - 1 → 0` 回环段),完整保留 D5 3 节点三角形面、闭合贝塞尔环(无需重复末点)、4 节点变换框与闭合四连杆 `Solve`。闭合空间流形可由 `RenderNode` + `Paint` 实体绑定为**填充域**(填充规则与多线复合轮廓闭合归 `RenderNode`,见 [relations.md](relations.zh-CN.md) §1.0.1);**推广注记**:3 节点 `Space(Loop)` 线=三角形面——3D 曲面表示的天然入口([3d-extension.md](3d-extension.zh-CN.md) §2)。

**正交 ECS 组件取代旧三级属性回退模型(D16 / D30 / D36 / D41 / D42 / D44)**:在 D12、D14 与 D30 之下,画笔不再住在几何线上,历史上的
"线级默认 → 节点级插值覆盖 → 段级直接状态"三层回退规则在目标 ECS 架构中**正式废除**。生命周期与插值语义不同的数据拆分为 **3 个严格正交组件**(D36/D44 下 1D 画笔剖面按归一化曲线跨度 `t ∈ [0, 1]` 线性映射至 `[u_min, u_max]` 采样、渐变按 `FillSource::Gradient { kind, axis, ramp }` 作为只读 `LineCore` 引用归 `Paint` 在 L3 采样，D41 为 `RenderNode` 引入仿射坐标系 `transform: Transform` 实现 $O(1)$ 子树复合，D42 将离散事件独立至 `EventLog`):

| 组件 | 单一职责 | 字段内容 |
|---|---|---|
| **`LineCore` (`Manifold<Domain, T>`)** *(D14/D16/D22/D25/D26/D42/D44)* | 类型化 1D 分段函数 `u: i64 ↦ T`（`T ∈ {Vec3, Scalar, Color}`，零 `Vec2`）——内存中严格单调唯一 `u: i64` 恒实参物化、零 `Event` 混装、无画笔默认值、无三层回退、无 `NodePos::Tick`/`Node.value` 分裂、零逐节点手柄与仅渲染 `visible`、时间域无 `closed` | `domain ∈ {Space(Open\|Loop), Time}`、`knots(u, payload: T)`、`kernels: CurveKernel \| ChannelKernel` |
| **`RenderNode`** *(正交和类型渲染树节点,D12/D15/D24/D26/D30/D33/D34/D41)* | 正交递归渲染树节点(严格不进 DAG):`{ content: RenderContent, transform: Transform, order, clip?, visible, opacity, blend }`，配合乘法复合仿射/刚体 `Vec3` 坐标系 `transform`（$M_{\text{world}} = M_{\text{parent}} \cdot M_{\text{local}}$，D41）、互斥 `RenderContent` ∈ `{ Scope { children }, Intervals { intervals, fill_rule, paint }, Derived { producer, fill_rule, paint } }` 与显式 `PaintSource` ∈ `{ SelfPaint, Shared(EntityId), ClipOnly }` | `Scope { children }`（纯容器，零几何）、`Intervals { intervals[(curve, from: u, to: u, dir: ±1)], fill_rule, paint }`（有向曲线图元）、`Derived { producer: EntityId, fill_rule, paint }`（整块消费非寻址 `DerivedPaths` 流，D33）、`transform`（默认 `Transform::IDENTITY`）、`order`(v1 别名 `zOrder`)、`clip`、`visible`、`opacity`、`blend` |
| **`Paint`** *(正交外观组件,D27/D30/D34/D36/D42/D44)* | 纯视觉填充与描边规范(普通 ECS 组件,通过 `PaintSource::SelfPaint` 挂在 `self` 或通过 `PaintSource::Shared(EntityId)` 挂在独立共享实体上——淘汰 `EntityRef<Paint>` 和类型与独立写时拷贝 `Style` 模板；D36/D44 下持有按归一化 `t ∈ [0, 1]` → `[u_min, u_max]`（`u = lerp(u_min, u_max, t)`）采样的 `width_profile`/`color_profile` 及 **`FillSource::Gradient { kind, axis, ramp }`** 只读 `LineCore` 引用，在 L3 光栅化/描边细分期连续采样，L2 DAG 零执行且 `inval.rs` 同时为剖面与 `axis`+`ramp` 建到 `RenderNode` 的标脏边；D42 下默认 `FillSource::Media(AssetRef)` UV 基于静止包围盒做**静坐标仿射/框投影**而不依赖逐点 `Node.uv` 下标阵列，增删/细分节点零贴图游走) | `stroke?: StrokeSpec(width, color, width_profile: Option<EntityId>, color_profile: Option<EntityId>)`、`fill?: FillSource::Solid \| Gradient { kind, axis, ramp } \| Media(AssetRef)` |

- *零例外载荷规则(D22 / D42 / D44)*:由于每条流形的节点都直接持有各自的类型化 `payload: T ∈ {Vec3, Scalar, Color}`（零 `Vec2` 例外）,不再需要区分"有漆面边界流形"与"无漆面输入流形"的规则补丁——曲线坐标、轨道关键帧值、渐变色标与画笔剖面宽度统统是对应 `Manifold<Domain, T>` 上的 `payload: T`。
- *引擎现状(as-built v1)*:当前 v1 `model.rs` 已率先落地 D25 实参 `Node.u: i64`(等距网格 `"u"` 省略严格隔离在 `format.rs`)、D26 `ManifoldDomain` / `SegmentKernel` 查询投影(`query.rs`)、D27 `AssetRef` / `paint_ref` / `style.set` 共享画笔实时引用、D30 统一 `RenderNode` + 正交 `Paint` ECS 投影(`Document::{render_nodes, paint_component}`、`query(kind="renderNodes")`、三组件虚拟 Schema `LineCore`/`RenderNode`/`Paint`,淘汰 `PaintBinding`),以及 D33 非寻址 `DerivedPaths` 闭合投影(`DerivedPath`/`DerivedPaths`、`RenderNode.derived`、`EvalFrame.derived_streams`、`validate.rs` D33 寻址校验、`query(kind="derivedStreams")`),而 **D34**（`RenderContent` 和类型 + `PaintSource` 拆分及 `SelfPaint` 严格校验）、**D35**（按实体分片 `CausalStore` + `FoldKernel`）、**D36**（L3 采样 `Paint` 剖面/渐变 + 单一 `PureExpr` `Map`）、**D41**（`RenderNode.transform` + `BoxXform -> Transform`）、**D42**（`LineCore` 收窄为 `Vec3|Scalar|Color`、独立 `EventLog`、确定性 `LbsDeform` 衰减与静坐标 `Media` UV）、**D44**（`FillSource::Gradient { kind, axis, ramp }`、`CurveKernel`/`ChannelKernel`、归一化 `t ∈ [0,1]` 剖面采样、零 `Vec2`）与 **D45**（经 `Solve.targets` 实现纯 `Solve`）设计已定（`model.rs`/`query.rs`/`validate.rs` 当前仍投影扁平 D30/D33 `RenderNode` 及 v1 `RelationKind` 变体），v1 → v2/ECS 迁移前暂保留 v1 `line.closed`、`fill_on`/`stroke_on`/`brush`、逐节点 `width`/`color`/`pressure`/`handle_in`/`handle_out`、`segs(seg_type, visible, interp)` 与 `NodePos::Geom|Tick` + `Node.value: Option<Value>`;移除这些字段归入 D12/D16/D22/D26/D30/D34/D36/D41/D42/D44 ECS 重构(由 `format.rs` 透明维持 v1 `.mo2d` 线格式兼容)。
- 在 v2/ECS 中,经普通 ECS 组合挂载的 **`Paint` 组件(D27/D30/D34/D36)** 取代写时拷贝的独立**样式模板**(`style.apply`,B2)与专门的 `EntityRef<Paint>` 包装:绘制态 `RenderContent::Intervals` 或 `Derived` 显式声明 `PaintSource::SelfPaint`（要求挂载 `(self, Paint)`）、`PaintSource::Shared(EntityId)`（指向持有 `Paint` 的独立实体,v1 借由 `paintRef` + `style.set` 落地）或 `PaintSource::ClipOnly`（显式声明纯遮罩）,无需按应用拷贝属性包。

**GPU 契合(仅限渲染层)**:1D 流形与舞台所有可见的双向透镜拍平成同一种段/曲线/图形缓冲,
走同一条 instanced 管线([line-projection.md](line-projection.zh-CN.md) §5、
[architecture.md](architecture.zh-CN.md) §3)。存储与求值层仍按正交 ECS 组件分表(SoA):
`LineCore` 存类型化 1D 流形(`Manifold<Domain, T>`),树作用域/绑定与外观归 `RenderNode` / `Paint` / DAG 算子——真值层从不把它们拍平。

## 2. 渲染树与计算算子(D15 / D24 / D30 / D31 / D34 / D35 / D36 / D39 / D41 / D42 / D44 / D45)

在 D15/D24/D30/D31/D34/D35/D36/D39/D41/D42/D44/D45 下([relations.md](relations.zh-CN.md) §1),16+ 种旧领域关系按第一性原理拆分为 **渲染树与外观组件**
(严格不进 DAG 数值调度:正交和类型 **`RenderNode`** 持按 $M_{\text{world}} = M_{\text{parent}} \cdot M_{\text{local}}$ 乘法复合的仿射坐标系 `transform: Transform`[D41] 并互斥隔离 `RenderContent::Scope` 容器与 `Intervals` / `Derived` 图元叶子，外加正交 **`Paint`** 持归一化 `t ∈ [0, 1]` L3 采样的 `width_profile`/`color_profile`、**`FillSource::Gradient { kind, axis, ramp }`** 与静坐标 `FillSource::Media` UV)以及
**4 种纯计算算子**(进入 DAG 求值调度:**`Map { target: Addr, expr: PureExpr }`** 单一保拓扑纯映射含 3 个不可约内置原语 `sample` / `box_xform(rest_box, curr_box) -> Transform` / `lbs_deform(rest_bones, curr_bones, falloff, pos)` 与逐列只读 `self.rest_pos`/`self.u` 并行，将 `track`/`oscillate`/`propagate`/`share`/`bind`/`transformBox` 降级为 L4 创作宏、**`Gen { kind: GenKernel }`** 坍缩为 3 类不可约局部 2D XY 拓扑核 `Bool2D` / `Offset2D`（`width_profile` 走归一化 `t ∈ [0, 1]` 采样） / `TextOutline` 与统一 `GeomSource::{Intervals, Derived}` 且支持编译期 `GenCapMask` AOT 死核树摇——参数化基础图形归位 D38 L4 `macro.draw_shape`，一次性 `visual-hull`/`loft` 归位 L4 创作期命令（D39）、**`Solve`** 在 D45 下经 `Solve.targets` 成为受约束 `LineCore.pos` 的唯一写者、
**`Fold`** 按实体分片 `CausalStore`/`SigmaSlot` 与双时钟 `FoldKernel::{Discrete, Integrate}` 直接消费独立 **`EventLog`** 因果步进)。

## 3. 十大映射

每个传统概念 = 线(或关系)的投影。前四条、第 6/7 条与第 10 条为 owner 规范表述;标 [推导] 者为本文档延伸,待 owner 确认。

| # | 传统概念 | mo2d 表述 | 依据 |
|---|---|---|---|
| 1 | 矢量图形 | **图形(D12)**:几何线提供边界(有序节点 + 段);独立的**图形实体**持有画笔(填充/描边、节点级 width/color)与 `zOrder`;一条曲线可被 N 个图形引用 | 规范表述(D12) |
| 2 | 骨骼 | **2 个节点的线段**;关节即节点(纯笛卡尔 `Vec3`——线上零极坐标角度/长度字段、零父子指针;刚性骨长与转角限位归无向 **`constraint`** 关系 / **`Solve`**,[relations.zh-CN.md](relations.zh-CN.md) §1) | 规范表述;**已落地**:`bind` + `constraint` |
| 3 | 骨架 | **一条折线**;骨骼链首尾相接;分叉(如双臂)= 多条折线**共享节点**;正向/反向 FK、IK 与闭合连杆由 `constraint` / `Solve` 三档柔度(`Pin < Driven < Free`)涌现,无需层级树（D45 下驱动写入 `Solve.targets`） | 规范表述;**已落地**:`share` + `constraint` |
| 4 | 时间轴 | **多条含多节点的直线**;每条直线=一条轨道,**节点=关键帧**(position=Tick、值=节点级属性);**插值/缓动=段级属性**（`ChannelKernel`，D44）;track 预定义关系=把轨道线接到被动画属性的引用/采样;(t,v) 缓动曲线=轨道的派生视图 | 规范表述 + 已决议([decisions.md](decisions.zh-CN.md) D1) |
| 5 | 位图网格 | **默认媒体 UV = 基于静止包围盒的静坐标仿射/框投影（D42）；显式位图变形网格 = 经纬两组交织的线**（在 **D44** 下统一使用 **`Manifold<Space, Vec3>`（`z = 0`）** 网格，零 `Vec2` 例外）；增删/细分轮廓节点永不引起默认 `FillSource::Media(AssetRef)` 贴图游走，而显式 B5 变形网格随骨骼 `lbs_deform` 联动 | 推导 + **D42/D44** 静坐标默认 UV 与 `Vec3(z=0)` 网格;**已落地(B5)**:线级 `texture` 引用 + 显式 mesh 演示 |
| 6 | 渐变 | **控制棒=线段**(2 节点，`axis: EntityId`);色标=`ramp: EntityId`（`Manifold<Space, Color>`）上节点(位置参数=色标位置,颜色参数=色标颜色);[推导] 节点可动画 ⇒ 渐变自然可动画;在 **D36 / D44** 下，面填充渐变作为 **`FillSource::Gradient { kind, axis, ramp }`** 归属 `Paint` 于 L3 渲染期连续采样（L2 DAG 零计算），数值查找表渐变统一为 `PureExpr` 内置原语 `sample(manifold_id, u_expr)` | 规范表述 + 推导;**已落地(B3)**:v1 `gradient` 关系 + 颜色轨道;**D36/D44** L3 `FillSource::Gradient { kind, axis, ramp }` 与 `PureExpr` `sample` 设计已定 |
| 7 | 层/群组 | **携带正交 `RenderNode.transform` 的 `RenderContent::Scope` 子树（D41）**;嵌套/父子 = 渲染树按 $M_{\text{world}} = M_{\text{parent}} \cdot M_{\text{local}}$ $O(1)$ 乘法复合仿射坐标系而不改子节点;深度/遮挡 = `order` 前序 + `DepthFunc::LessEqual`（D37） | 规范表述;**已落地(B4)**:v1 `group` 关系;**D34/D37/D41** `Scope` + `RenderNode.transform` 设计已定 |
| 8 | 层变换 | **方框=4 节点闭合线**经单条 `Map(box_xform(rest_box, curr_box))` 驱动 `(scope_or_node_id, RenderNode, transform)`（D41）;拖方框节点正交更新 `transform`，零上游 `Gen` 重算 | 规范表述 + 推导;**已落地(B4)**:v1 `group` + 变换框线;**D41** `box_xform -> Transform` 设计已定 |
| 9 | 模拟 | **线与线的动态关系**(弹簧/力/碰撞/粒子);`FoldKernel::Integrate` 仅在 `SigmaSlot::ParticlePool` 内推进纯数值 `ParticleDynamicsSoA`（折叠期零路径几何构造），再由 `Slice` 在目标时刻 `t` 将存活粒子惰性物化为供 `RenderContent::Derived` 整块消费的非寻址 **`DerivedPaths`** 几何流（**D33 / D35**，零运行期 `LineCore` 实体生成；旧版 v1 `<emitter>#p<k>` ID 不可寻址） | 规范表述;**已落地(B6 / D33)**:`sim`(Verlet 链,240Hz 子步,种子重放)+ 显式种子 `particles`（`EvalFrame.derived_streams`）；**D35** `Slice` 惰性物化设计已定 |
| 10 | 交互事件(点击等) | **独立可逆 `EventLog` 输入流 + 纯投影手势泳道（D42）**:离散事件从 `LineCore` 分离并归于只追加可逆 **`EventLog = [(tick: i64, seq: u32, Event)]`**（`event.fire` 可逆撤销，支持 `event.delete`/`event.clear` 删改清空、`query(kind="events")`），由 `Fold` 直接消费;一次手势的相位边沿(悬停/按下/抬起/移出)在视图时刻确定性派生为只读**步进轨道线(`gesture/<target>`,im=3;广播落 `gesture/pointer`)**上的相位键,不双写落盘;手势的时长=按下段的长度;离线渲染跳过 | 规范表述(2026-11-17);按可逆 `EventLog` + 纯投影收口([relations.md](relations.zh-CN.md) §1.2,D42);*事件可逆已落地,独立 `EventLog` 随 v2/ECS 迁出* |

### 3.1 看似不是线、其实归约自然

| 概念 | 归约 |
|---|---|
| 摄像机 | 一个方框线(4 节点闭合线),推拉摇移=方框节点的动画 |
| 舞台边界 | 一条方框线 |
| 播放头 | 时间基准线上的一条垂直短线 |
| 运动路径 | 舞台上一条线(物体沿它走) |
| 音量包络 | 一条线 |
| 笔刷散布 | 沿线按间距参数盖章 |
| 口型/切换(Switch) | 轨道直线上携带离散值的节点 |

## 4. 非线边界

文档世界是实体 + 组件 + 关系,**每个实体都有 2D 投影**
([line-projection.md](line-projection.zh-CN.md) §2–§3),其显隐由用户自行控制——引擎内**没有所谓会话态**
([line-projection.md](line-projection.zh-CN.md) §4)。命名/ID、标签与 **`Paint` 实体**(含 v1 `styles` + `paintRef`)**不是**边界类别:
它们是普通 ECS 组件或文档实体,各有自己的投影——命名是实体线上的文本标牌,标签是锚点 +
归属有向连线,共享 `Paint` 是携带正交 `Paint` 组件、由 `PaintSource::Shared(EntityId)` 引用的独立实体(D27/D30/D34)。代码、求解器、填充规则归属 `Map`/`Gen`/`Solve`/`Fold` 算子函数体或参数(第 11 条);离散交互事件归属与 `LineCore` 分离的只追加可逆 **`EventLog = [(tick: i64, seq: u32, Event)]`** 输入流并由 `Fold` 直接消费(`query(kind="events")`，按需投影为只读 `gesture/*` 步进相位泳道双向透镜，D42);
采样视觉媒体(`Bitmap`/`Video`)经 `FillSource::Media(AssetRef)` 规范进入 `Paint`(D27 第一刀),不再把非视觉二进制载荷直接挂在 `RenderNode` 上。真正不在文档实体/事件流世界内的外部资源只有**一类**:

| # | 类别 | 内容 | 边界理由与按种类分流规则(D27 第一刀 / D31 / D39) |
|---|---|---|---|
| 1 | **全局只读 `AssetRef { uri, kind }` 边界** | 外部或尾部 `--BLOBS--` 载荷,按 `AssetKind ∈ {Bitmap, Video, Audio, Font}` 分类 | 字节流不是实体;只读边界将其诚实留在 ECS 之外(`query_doc(kind="assets")`、`mo2d/boundary/AssetRef`),并严格按数学种类分流:`Bitmap`/`Video` → `Paint`(`FillSource::Media(AssetRef)`),`Font` → `GenKernel::TextOutline`（唯一允许消费 `Font` 的算子，D31/D39）,`Audio` → `Fold`(`Effect-as-Data` `audio.play`) / `Map`([file-format.md](file-format.zh-CN.md) §2) |

外部宿主进程的工具机制(系统剪贴板、撤销/重做历史栈、解码/求值缓存、AI 对话上下文,以及纯观众宿主经
`--no-save` 关闭写盘)位于引擎之外,不是文档模型内的第二套状态层。文档级参数(帧率、色彩空间)是根实体/
根关系的组件字段([relations.md](relations.zh-CN.md))。

## 5. 数据模型骨架(栈无关伪类型)

**当前引擎 v1**——历史 MVP 的扁平 `lines + relations` 文档,不是目标真值模型:

```ts
Line {
  id: LineId
  nodes: [Node]                 // 有序;闭合线首尾相接
  segAttrs: [SegmentAttrs]      // 段级属性——与"节点间段"一一平行(n-1 条;闭合线 n 条)
  attrs: LineAttrs              // 线级属性(D12 之下为纯几何:closed…;画笔住图形)
  tags: [SemanticTag]           // 语义标签(如 "bone"/"skeleton"/"track"/"mesh-warp")
}

Node {
  id: NodeId
  position: Vec3 | Tick         // 几何线节点=Vec3(2D 恒 z=0,3D 扩展决议);轨道线节点=Tick(1D 时间)
  attrs: NodeAttrs              // 节点级属性——与线级同名者覆盖,段间插值,缺省回落线级
  handleIn/handleOut: Offset?   // 手柄存于节点、作用于相邻段(出/入)
}

SegmentAttrs {                  // 段的直接状态值,不在段间插值
  type: straight | curve        // 段类型(直/曲;弯曲程度由两端节点手柄决定)
  visible: bool                 // 段可见(源:Moho segments_on)
  fillRole?: fillFlag           // 段参与填充边界的方式(源:Moho Shape edges flag)
  interp?: InterpSpec           // 轨道线的段:插值/缓动模式(源:Moho InterpSetting 出段语义)
}

Relation {                       // 关系 = 函数
  id: RelationId
  kind: "predefined" | "custom"
  type: RelationType             // layer/group/bind/constraint/propagate/derive/track/simulate/…
  inputs: [LineRef | NodeRef | RelationRef]
  params: Params                 // 关系的参数 = 集合的参数;可动画参数(旧称"通道")
  body?: LogicPayload            // 自定义关系的函数体(逻辑载荷)
}

Document {                       // 文档 = 全部线 + 全部关系
  lines: [Line]
  relations: [Relation]          // 含根关系(文档级参数挂在它上面)
}
```

**目标 ECS 骨架(v2,设计)**:一个实体世界——`Entity { id, components: [Component] }`、
`Component { type, fields }`、`Relation { 读/写地址 }`;上面的 `Line`、`Node` 与扁平 `Relation`
只是该世界的 v1 投影,绝不是第二份真值。一切读写使用
[architecture.md](architecture.zh-CN.md) §2.3 的统一地址元组;两者之间的转换就是
[file-format.md](file-format.zh-CN.md) §2 的确定性 v1 → v2/ECS 迁移。

## 6. Moho 概念对照吸收表

Moho 是骨骼动画领域概念最完整的参照系。**逐概念完整映射(31 顶层键/10 层型/Bone 61 键/
mesh 三层/styles 34 键/通道码 135 项,含 mo2d 侧完整属性与关系参数词表)见
[moho-mapping.md](moho-mapping.zh-CN.md)**——本节只保留骨架级对照。
下表事实取自 maohou 知识库的一手归档(Moho Pro 14.4 / mohoscripting.com)[^mohoproj-format][^m-bone],映射为吸收/简化决策:

| Moho 概念 | Moho 事实 | mo2d 映射 | 决策 |
|---|---|---|---|
| Curve(曲线) | 每点 5 通道(smoothness/offset_in/out/weight_in/out)+ trim 起止百分比(可动画)+ 变宽轮廓 profile_curve_id[^mohoproj-format] | 线 + 节点手柄/宽度参数;trim=轨道上的起止参数 | 吸收(几乎同构) |
| Point(点) | position/width/color/color_strength 通道(均可动画)+ parent 绑骨索引[^mohoproj-format] | 节点 + 节点级属性 + 绑定关系的输入端 | 吸收(两级属性同构) |
| Bone(骨骼) | fLength/fAngle/fPos(静态)+ AnimChannel:angle/pos/scale;角约束 fConstraints/fMin/fMax;动力学 fBoneDynamics+弹簧/阻尼/力族;智能骨骼 Action 权重[^m-bone] | 2 节点笛卡尔线段(`Vec3`,零极坐标字段、零父子树);运动=笛卡尔位置轨道;刚性骨长+角限位+涌现 FK/IK→无向 `constraint` 关系;动力学→动态关系;智能骨骼→传导关系 | 吸收(语义),简化(长度与朝向由两点笛卡尔坐标派生;`constraint` 消除弦缩且不引入极坐标父子层级) |
| mesh(矢量网格) | points/curves/shapes 三层;Shape 的 edges 引用 curve 段,has_fill/has_outline 决定同一曲线的线/面角色[^mohoproj-format] | 线集合;闭合线围合填充;描边/填充为线的渲染解释 | 吸收+简化(去三层容器,直接线+关系) |
| 10 种图层类型(Vector/Image/Audio/Group/Switch/Bone/Particle/Note/Text/Patch) | 各带专有键族[^mohoproj-format] | 预定义关系的类型模板(层的参数表) | 参照(哪些进标准关系库、哪些退化为语义标签,工程期定) |
| fileref{path,relativeTo} | 外部资产引用机制[^mohoproj-format] | 引用类关系(端点为文档外实体) | 吸收 |
| 智能骨骼(Action) | 拨盘骨骼角度驱动多通道查找表[^m-bone] | 传导关系(控制线驱动多条目标线) | 吸收并推广 |

**工程红线**:本表仅作概念对照;mo2d 为净室自主实现,不承诺 .moho 兼容
(导入器仅列远期可选项,见 [roadmap.md](roadmap.zh-CN.md))。

## 7. 待确认事项

- [ ] 段级属性已入规范;轨道段"插值/缓动=段属性"的取值语义(im 12 模式、h/in、
      贝塞尔句柄与段几何的关系)沿 [moho-mapping.md](moho-mapping.zh-CN.md) §5.2 待 owner 确认;
- [ ] [推导] 位图网格交叉点=经纬线共享节点,是否采纳;
- [ ] [推导] 变换=拖方框线,交互细节工程期定;
- [ ] 语义标签的初始词表(bone/skeleton/track/mesh-warp/gesture/…)工程期定。
