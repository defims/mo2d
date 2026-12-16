---
type: Reference
title: "术语表(中英对照)"
description: mo2d 全部术语的一句话定义——实体/正交组件/计算算子优先;3 种正交核心组件(按 D42/D44 净化为 `T ∈ {Vec3, Scalar, Color}` 并分域持有 `CurveKernel`/`ChannelKernel` 的 1D 流形 `LineCore`、含 D41 `transform: Transform` 与 `RenderContent`/`PaintSource` 及零开关 `order` 前序 + `DepthFunc::LessEqual` 2.5D 契约与非默认 `Scope` 拍平屏障的正交和类型渲染树 `RenderNode`、独立 `Paint` 持 L3 归一化 `[0, 1]` 采样 `width_profile`/`color_profile` / `FillSource::Gradient { kind, axis, ramp }` 与 D42 静止坐标 `Media` UV,D16/D27/D30/D34/D36/D37/D41/D42/D44) + 4 种计算算子(原生 `Vec3` `Map { target, expr: PureExpr }` 含 3 内置原语 `sample`/`box_xform -> Transform`/`lbs_deform(..., falloff, pos)`、D40 L1 无损代数规范化与 D38/D39 L4 无状态语义宏 / 坍缩为应用祖先 `RenderNode.transform` 前局部 2D XY 3 类闭合拓扑核 `Bool2D`/`Offset2D`/`TextOutline` 与编译期 `GenCapMask` AOT 树摇的 `Gen { kind: GenKernel }` / 原生 `Vec3` 经 `Solve.targets` 独占写受约束 `LineCore.pos` 的 `Solve` [D45] / 消费独立 `EventLog` 且按实体分片 `CausalStore`/`SigmaSlot`、双时钟 `FoldKernel` 与世界变换后 2D 投影平面锁定 `overlap` 的 `Fold`,D15/D31/D35–D39/D41/D42/D44/D45);由显式 `lens_mask` 控制并具备 D40/D43/D46 源流形本体投影、L4 `sample`/`a * sample + b` 有限标准仿射范式反演与只读锁定+跳转连线的双向透镜(D14/D17/D29/D32/D36/D40/D43/D46);L4 语义宏与 `mo2d/macro/*` / `mo2d/operator/Gen` D19 静态自描述;全局只读 `AssetRef` 边界;GPU 范围与命令。
tags: [glossary, terminology, d27, d29, d30, d31, d32, d33, d34, d35, d36, d37, d38, d39, d40, d41, d42, d43, d44, d45, d46]
status: draft
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-16T07:32:19Z" }
sources:
  - id: line-model-doc
    resource: /line-model.md
    title: "本 bundle:万物皆线"
  - id: relations-doc
    resource: /relations.md
    title: "本 bundle:关系即函数"
---

[English](glossary.md) | **简体中文**

# 术语表(中英对照)

## 结构原语

| 术语 | 英文 | 一句话定义 |
|---|---|---|
| 实体 | Entity | 唯一真值原语:文档中的一切(1D 流形、图形、事件、样式、算子实例、注册表项)都是带 EntityId 的实体,连组件定义与校验规则本身也是实体([vision.md](vision.zh-CN.md) §0) |
| 组件 | Component | 挂在实体上的带类型数据表(`LineCore`/`RenderNode`/`Paint`/…);组件字段就是算子读写的可寻址、可驱动的值 |
| 线 | Line | 携带 `LineCore` (`Manifold<Domain, T>`) 组件的 1D 流形实体,以及对一切实体组件作面向人的统一 2D 可视化投影层——是同一份真值的看/改面,绝不是存储原语([vision.md](vision.zh-CN.md) §0、[line-projection.zh-CN.md](line-projection.zh-CN.md) §1) |
| 节点 | Node | 类型化 1D 流形(`Manifold<Domain, T>`,D22/D25/D26)上的节点:内存中恒实参物化的自变量整数坐标 `u: i64`(`Time` 域 `u = tick`)+ 因变量 `payload: T`(零逐节点手柄);控制点/关节/关键帧/色标/事件的统一抽象 |
| 锚点实体（D18 废除） | Anchor *(retired in D18)* | 旧版 v1 按需晋升实体(`anchor: "<name>"`);在 v2/ECS(D18)中废除,统一改由 `(LineId, u)` 直接寻址与显式 `Map`/`Solve` 跨线共享([relations.md](relations.zh-CN.md) §0.1、§1) |
| 段 | Segment | `Manifold<Domain, T>` 上相邻节点之间的区间,在 D26/D44 下按域正交持有段插值核：`Manifold<Space, Vec3>` 持 `CurveKernel`（`Linear \| CubicBezierSpace(out_ctrl, in_ctrl)`，禁止空间阶跃 `Step`），`Manifold<Time, T>` 与 `Manifold<Space, Scalar \| Color>` 持 `ChannelKernel`（`Step \| Linear \| EaseBezier(handles)`）;仅渲染描边可见性迁入 `RenderNode` 有向区间,不再挂在流形段上 |
| 笔触 | Brush Stroke | 正交 `Paint` 组件及其持有的 L3 采样只读剖面引用（`width_profile`/`color_profile`,D12/D16/D30/D36） |
| 压力 | Pressure | 旧版 v1 节点级宽度倍率(`宽度 = 线宽 × 压力`,B2);在 v2/ECS 中由 `Paint` 上在 L3 采样的拓扑不变 `width_profile` 取代(D16/D36) |
| 共享画笔（旧称样式模板） | Shared Paint (`Paint` / legacy `Style`) | 可复用的具名 `Paint` 实体，经 `PaintSource::Shared(EntityId)` 引用（D30/D34 普通 ECS 组合；v1 为 `paintRef` / `style.set`）；独立写时拷贝 `Style` 模板（`style.apply`，B2）在 v2/ECS 中退役（D27/D30） |
| 回落（D16 废除） | Fallback *(retired in D16)* | 旧版 v1 三级属性中节点缺省回落线级默认值的规则;在 v2/ECS 中正式废除,改用正交组件(`LineCore` 纯几何 + `RenderNode` + 正交 `Paint` 含 L3 采样剖面与渐变,[line-model.md](line-model.zh-CN.md) §1) |
| 参数（通道） | Parameter (Channel) | 由纯三元组 `(EntityId, Component, FieldPath?)` 寻址的可驱动组件字段(如 `(shape_a, RenderNode, opacity)`、`(elbow, Point, pos)`)。三个角色分开:元组是它的**地址**;字段值是被驱动的**量**;写值的**映射**是计算算子(`Map`/`Gen`/`Solve`/`Fold`——D1:轨道是数据,算子是导线)。"通道"(Moho/AE 行话)仅作旧称别名保留 |
| 语义标签 | Semantic Tag | 标在线上的角色标注(bone/skeleton/track/mesh-warp…) |

> **D12/D16 状态**:上表为目标 ECS 词表;已落地 v1 引擎在 v1 → v2/ECS 迁移前暂保留线级 fill/stroke 与逐节点 width/color 回退([line-model.md](line-model.zh-CN.md) §1、[relations.md](relations.zh-CN.md) §1.0.1)。

## 渲染树/画笔组件与计算算子(D15 / D24 / D30 / D31 / D33–D37 / D39–D46)

| 术语 | 英文 | 一句话定义 |
|---|---|---|
| 渲染节点 | RenderNode | 正交和类型渲染树组件（严格不进 DAG；D15/D24/D30/D33/D34/D37/D41）：`{ transform: Transform, content: RenderContent, order, clip?, visible, opacity, blend }`，统一携带仿射/刚体 `Vec3` **`transform: Transform`** 幺半群（$M_{\text{world}} = M_{\text{parent}} \cdot M_{\text{local}}$，D41），并将互斥容器与绘制角色隔离至 `RenderContent`；恒定按 `order` 前序遍历提交并固定使用 `DepthFunc::LessEqual` (`<=`)（零 `is_3d`/`depthMode` 模式开关；纯 2D `z ≡ 0` 退化为 `0 <= 0` 画师序、共面 `z₁ == z₂` 由 `order` 破平局、半透明或混合关闭 `DepthWrite`）；v2 `.mo2d` 单位矩阵时省略 `"transform"` 并显式序列化 `"kind": "scope" \| "intervals" \| "derived"`([relations.md](relations.zh-CN.md) §1、[kernel-spec.zh-CN.md](kernel-spec.zh-CN.md) §2.1、§2.4) |
| 渲染内容枚举 *(D34 / D37 / D41)* | RenderContent | `RenderNode` 的互斥内容载荷枚举：`Scope { children }`（纯容器，严禁携带几何路径——默认 `Scope`（`opacity == 1.0 && blend == Normal && clip == None`）参与全局 `(z, order)` 深度测试，任意非默认 `Scope` 依 D37 自动成为离屏拍平隔离屏障；带背景框容器通过 `Scope` + 首子节点 `Intervals` + 一条 `Map { target: (scope_id, RenderNode, transform), expr: BoxXform { rest_box, curr_box } }` 组合，D41）、`Intervals { intervals, fill_rule, paint: PaintSource }`（有向 1D 流形区间）或 `Derived { producer: EntityId, fill_rule, paint: PaintSource }`（整块消费非寻址 `DerivedPaths` 流，D33） |
| 画笔来源枚举 *(D34)* | PaintSource | `RenderContent::Intervals` 与 `Derived` 上的显式着色/遮罩声明：`SelfPaint`（显式读取 `(self, Paint)`——缺失时在 `validate` 阶段报错，不再隐式降级为遮罩）、`Shared(EntityId)`（引用共享实体上的 `Paint`）或 `ClipOnly`（显式纯几何裁剪遮罩；线编码为 `"self" \| {"shared": id} \| "clipOnly"`） |
| 画笔组件 | Paint | 第 3 个核心正交 ECS 组件（D30/D34/D36/D42/D44 淘汰 `EntityRef<Paint>`）：持有纯视觉 `FillSource::Solid \| Gradient { kind: GradientKind, axis: EntityId, ramp: EntityId } \| Media(AssetRef)`（`axis` 为 2 节点 `Manifold<Space, Vec3>`，`ramp` 为 `Manifold<Space, Color>`）与 `StrokeSpec { width, color, width_profile: Option<EntityId>, color_profile: Option<EntityId> }`，其中剖面（经归一化曲线跨度 `t ∈ [0, 1]` 线性映射至 `[u_min, u_max]`）与渐变 `axis`/`ramp` 为只读 `LineCore` 引用，在 L3 光栅化/描边细分期连续采样（L2 DAG 零执行，`inval.rs` 同时从 `axis` 与 `ramp` 建 `LineCore → RenderNode` 标脏边），默认 `Media` UV 按 D42 经静止坐标单调投影；独享经 `PaintSource::SelfPaint` 读取 `(self, Paint)`，共享则由 `PaintSource::Shared(EntityId)` 引用 |
| 纯函数映射（算子） | Map *(operator, D36 / D37 / D40–D43 / D46)* | 坍缩后的保拓扑无状态纯计算算子 `Map { target: Addr, expr: PureExpr }`（原生 `Vec3` 运算，D3/D37；进入 DAG 调度，D23/D24/D31/D36 废除内部领域枚举与“预定义 vs 自定义”二分）：`PureExpr` 仅保留 3 个不可约内置原语（`sample(manifold_id, u_expr)`、`box_xform(rest_box, curr_box) -> Transform` [D41]、`lbs_deform(rest_bones, curr_bones, falloff, pos)` [D42，取消幻影 `weights: EntityId`]），指向整条 `LineCore` 列时可用只读隐式 `self.rest_pos`/`self.u` 并行向量化与 WGSL Compute 化；入库/编译前经 D40 L1 无损代数规范化通道（`1.0 * x -> x`、`x + 0.0 -> x`、`lerp(a, b, 0.0) -> a`、纯常量折叠）；静态遍历提取完整读集（同时驱动 DAG 失效与 D40/D43/D46 源流形本体透镜投影），`track`/`oscillate`/`propagate`/`share`/`bind`/`transformBox` 降级为 L4 创作宏 |
| 变长拓扑派生（算子） | Gen *(operator, D31 / D33 / D37 / D39 / D41 / D44)* | 进入 DAG 调度的坍缩后无状态确定性变长 2D 拓扑派生算子 `Gen { kind: GenKernel } → DerivedPaths`（严格锁定在**应用祖先 `RenderNode.transform` 之前**的局部 2D XY 平面、永不引入 3D CSG，D11/D37/D41；D39 收敛为闭合 3 变体枚举：`Bool2D`、`Offset2D` [按 D44 经归一化 `t ∈ [0, 1]` → `[u_min, u_max]` 采样 `width_profile`] 与唯一允许消费 `AssetKind::Font` 的 `TextOutline`，配合统一 `GeomSource::{Intervals, Derived}` 支持 `TextOutline → Offset2D → Bool2D` 级联管道；发射非寻址 `DerivedPaths`，由 `RenderContent::Derived` 或下游 `Gen` 整块消费，仅经显式 L4 `Command` 烘焙进 `LineCore`；参数化基础图形逐出至 L4 `macro.draw_shape`→原生 `LineCore`，一次性 `visual-hull`/`loft` 迁至 L4 创作期命令；编译期 `GenCapMask ⊆ {BOOL_2D, OFFSET_2D, TEXT_OUTLINE}` 驱动 AOT 死核静态树摇；D20/D27/D31/D33/D37/D39） |
| 派生几何流（非寻址） | DerivedPaths (Geometry Stream) *(D33 / D35 / D39)* | 由坍缩后 `Gen`（`Bool2D`/`Offset2D`/`TextOutline`）产出或由 `Slice` 在目标时刻 `t` 将 `Fold(particles)` 中存活 `SigmaSlot::ParticlePool` 动力学槽惰性物化出的瞬态求值变长几何流 `{ producer: EntityId, paths: [DerivedPath { closed, points, kernels }] }`（非第 4 个持久化 ECS 组件）——内部无子路径 `EntityId` 亦无 `u: i64` 主键，闭合静态 `(EntityId, Component, FieldPath?, u?)` 寻址模型；仅由 `RenderContent::Derived` 整块消费或经 `GeomSource::Derived` 级联至下游 `Gen`，并仅经显式 L4 `Command` 烘焙进可编辑 `LineCore` 实体（[kernel-spec.zh-CN.md](kernel-spec.zh-CN.md) §2、[relations.zh-CN.md](relations.zh-CN.md) §0.1） |
| 几何约束求解（算子） | Solve *(operator, D23 / D45)* | 进入 DAG 调度的原生 `Vec3`（D3/D37）保拓扑帧内迭代几何不动点投影 `LineCore.pos = Solve(rest_geometry, targets, pins, limits)`（严格仅保留需要迭代收敛的三档柔度 `Pin < Driven < Free` 无向笛卡尔 `constraint` 与双向重合共享；在 **D45** 下，上游驱动显式写入 **`Solve.targets`** 驱动目标槽，使 **`Solve` 成为受约束 `LineCore.pos` 的唯一独占写者**，D23 单写者纪律 100% 零例外、零 RMW 特例） |
| 因果状态步进（算子） | Fold *(operator, D35 / D37 / D41 / D42)* | 进入 DAG 调度的跨帧/事件因果状态演化 `(CausalStore_{t+1}, Effects[]) = Fold(CausalStore_t, dt, EventLog)`：消费从 `LineCore` 中剥离的独立 `EventLog`（D42），按 `Fold` 实体将因果态分片为 `CausalStore = BTreeMap<EntityId, SigmaSlot>` 并在 `FoldKernel::{Discrete, Integrate}` 双时钟域执行——`Discrete` 稀疏唤醒（其中 `overlap(A, B)` 与表面命中测试在经祖先世界 `RenderNode.transform` 变换后严格锁定 **2D XY 舞台平面求交**，D11/D37/D41）且是纯数据 `Effects[]` 唯一出口（D21），`Integrate` 步进 240Hz `simulate` Verlet 链与 `particles` 纯数值 SoA（`pos`/`vel`/`age`/`seed`，折叠期零路径几何），`DerivedPaths` 物化后置至 `Slice`（D33/D35） |
| 按实体因果存储 / 因果槽位 *(D35)* | CausalStore / SigmaSlot | 取代全局单例胖状态包 `Σ` 的按 `Fold` 实体分片 ECS 因果列 `CausalStore = BTreeMap<EntityId, SigmaSlot>`（含 `Discrete { channel_value, entered_at, overlapping }`、`VerletChain(VerletChainState)` 与 `ParticlePool(ParticleDynamicsSoA)`），支撑按连通分量独立结算 `(tick, σ_e)` 检查点、`--no-save` 滚动地平线压缩与局部 `Cone(Q)` 隔离折叠（[kernel-spec.zh-CN.md](kernel-spec.zh-CN.md) §2.2） |
| 折叠双时钟内核 *(D35)* | FoldKernel | `Fold` 内部双时钟枚举：`Discrete(RespondSpec)`（稀疏事件/边沿唤醒，`Effects[]` 唯一合法出口）与 `Integrate(IntegrateSpec)`（固定 240Hz 辛网格 `k · Δ_sim`，纯数值演化、零 `Effects[]`；仅在显式订阅含 `Integrate` 上游的 `overlap(A, B)` 时对最小锥 `Cone({A, B})` 锁步采样，否则异步批处理或降维至 `--target wgsl` GPU Compute） |
| 事件日志 *(D28 / D42)* | EventLog | 依 D42 从 `LineCore` 剥离的独立只追加、可逆离散外部交互流 `[(tick: i64, seq: u32, Event)]`（天然支持同 tick 多事件按 `(tick, seq)` 定序、零插值核；经 `event.fire`/`event.delete`/`event.clear` 增删，支持 `--no-save` 地平线压缩，并直接输入 `Fold`）。 |
| 自定义算子 | Custom Operator | 统一收敛为标准 `Map { target, expr: PureExpr }`（D20/D36——无权限 `PureExpr` 可直接编写或由 L4 创作宏确定性展开，彻底取消“预定义枚举 vs 自定义 AST”分裂与二级沙箱;路线图 C1） |
| 副作用意图 | Effect *(Effect-as-Data)* | 仅由 `FoldKernel::Discrete` 的 `Effects[]` 发件箱产出的纯数据结构体,用于描述现实 IO 意图(`http.post`/`audio.play`/`gpio.write` 等),由外部 **Host Effect Handler** 按白名单执行,确保内核纯净、可 AOT 编译且双字节级确定(D21/D35) |
| AOT 多目标降维编译 | AOT Lowering | 编译期对 `.mo2d` 真值完成静态校验、D40 L1 `PureExpr` 无损代数规范化、DAG 展开、唯一统一路径 `Map` `PureExpr`（含 3 内置原语）内联特化、无跨时钟耦合 `FoldKernel::Integrate` WGSL Compute 卸载与编译期 `GenCapMask ⊆ {BOOL_2D, OFFSET_2D, TEXT_OUTLINE}` 静态死核树摇,直接输出零通用运行时产物（`--target wasm` 彻底剔除未使用的多边形裁剪库、偏置展开器与 TTF/OTF 字体解析器；`--target svg` 编译期调用 CPU Oracle 将 `Gen` 直接烘焙为静态 `<path d="...">` 实现 0 运行时体积；`--target wgsl`;D20/D31/D33/D35/D36/D39/D40） |
| 关键帧 | Keyframe | 1D 轨道流形上的节点:时间位置(`u = tick`)+ 动画值 |
| 粒子 | Particle | 在 `FoldKernel::Integrate` 的 `SigmaSlot::ParticlePool` 中步进的纯数值质点状态（`pos`/`vel`/`age`/`seed`），由 `Slice` 在目标时刻 `t` 惰性物化为非寻址 `DerivedPaths` 几何流中的有向短线段路径，交由 `RenderContent::Derived` 整块消费（D33/D35；旧版 v1 合成 `<emitter>#p<k>` ID 同样不可寻址） |

## 1D 流形与双向透镜(D14 / D17 / D22 / D26 / D40 / D42–D44 / D46)

| 术语 | 英文 | 一句话定义 |
|---|---|---|
| 1D 流形 | 1D Manifold (`LineCore` / `Manifold<Domain, T>`) | 单一统一的类型化连续分段函数 `u: i64 ↦ payload: T`(`Domain ∈ {Space(Open), Space(Loop), Time}`,`T ∈ {Vec3, Scalar, Color}`——D42/D44 剥离离散 `EventLog` 且统一 B5 平面网格为 `Vec3(z=0)` 后零 `Vec2` 例外,按域正交拆分为空间 `Vec3` 的 `CurveKernel` 与时间/标量/颜色的 `ChannelKernel`,D14/D16/D22/D26/D42/D44——取消"几何线/控制线"、三级属性回退、`NodePos::Tick`/`Node.value` 分裂、逐节点手柄、仅渲染段 `visible` 与时间域 `closed`):挂 `RenderNode` 即渲染,或作为 `Map`/`Gen`/`Solve`/`Fold` 的输入;[line-projection.zh-CN.md](line-projection.zh-CN.md) §1 |
| 双向透镜 | Bidirectional Lens | 从任意实体组件派生瞬态 `LineCore + RenderNode + Paint` 0D/1D/2D 图元并走单一渲染管线（受显式 `lens_mask` 控制，D17/D29/D32）、具备 D40/D43/D46 **源流形本体投影**（废除脆性外层 AST 模板匹配：由 `PureExpr` 静态读集闭包无条件投影引用的 `Manifold<Time, T>` 时间轨道、由 `BoxXform` 投影已落盘 4 点 `curr_box`、由 `LbsDeform` 投影 `curr_bones`，对外层代数缩放偏移或 D23 合成保持语义不变性）与 **L4 有限标准仿射范式反演**（经 L1 规范化并冻结非可写子表达式后，仅匹配关于单一可写 `Sample` 的 `sample(M, u)` 或 `a * sample(M, u) + b` 且 `|a| > ε`、零其他可写 `Sample` → 零漂移解得 $s' = (y' - b)/a$ → `knot.upsert`），范式外目标端口确定性锁定为**只读态 + 跳转连线**（防止 L1/L4 膨胀为 CAS，且 D43/D46 废除对偶数切空间步进与主源钉住启发式），交互直接在 L4 向目标实体/组件派发普通 `Command` / `tx` 写命令的人类查改协议（[line-projection.zh-CN.md](line-projection.zh-CN.md) §1–§4） |
| 视图掩码参数 | Lens Mask (`lens_mask`) | `Frame = Render(doc, tick, camera, lens_mask)` 中的显式纯渲染参数(D17):`None` 纯净渲染文档几何与文档内显式控件(导出/播放);`Inspect(...)` 按需投影临时检视透镜、不改文档不入撤销栈([line-projection.zh-CN.md](line-projection.zh-CN.md) §4) |
| 端口 | Port | 任意可驱动字段 `(EntityId, Component, FieldPath?)` 暴露的极简 0D 拓扑锚点;一切算子连线都接在端口上,与值透镜显隐独立([line-projection.zh-CN.md](line-projection.zh-CN.md) §2) |
| 值透镜 | Value Lens | 绑定在端口旁、按数据维度匹配 mo2d 自身图元的双向透镜:0D 开关点(`strokeOn`/`fillOn`/`closed`)、1D 滑块/序线(`opacity`/`zOrder`)、2D 图形盘(`fillColor` 色盘、`gravity`/`dir` 极坐标向量盘)或紧凑文字胶囊(`blend`);打关键帧时展开为落盘 1D 轨道流形([line-projection.zh-CN.md](line-projection.zh-CN.md) §2) |
| 序线 | Order Line | 竖直 1D 透镜:每节点 = 一个排序值,沿线顺序即次序(`zOrder`) |
| 连续滑块线 | Continuous Slider Line | 3 节点横 1D 透镜:`(中点−左端)/(右端−左端)` = 标量;中点在左端 = 0,在右端 = 1(`opacity`、标量参数) |
| 有向连线 | Directed Wire | 一条结构绑定或计算算子在 0D 端口间的双向透镜:源→目标;拖端点换绑,删线即删绑定/算子 |
| 样本线 / 原型图元 | Sample Line / Prototype Visual | 把样式模板渲染在自身之上的短线段 / 注册表项经端口节点与默认值透镜投影的图元 |
| 手势泳道 | Gesture Lane | 只读步进(im=3)时间轴泳道 `gesture/<target>`——可逆离散 **`EventLog`**(D42;v1:`Document.events`)**确定性派生的纯透镜视图**,不是落文档线(无双写、无保留命名空间) |

## 域投影(line-model 映射)

| 术语 | 英文 | 一句话定义 |
|---|---|---|
| 骨骼 | Bone | 2 个节点的线段(owner 规范表述) |
| 骨架 | Skeleton | 一条折线;分叉=多折线通过显式 `Map`/`Solve` 重合连线关联 |
| 时间轴 | Timeline | 多条含多节点的直线(=轨道族) |
| 位图网格 | Bitmap Mesh | 经纬两组交织的线,节点即纹理锚点 |
| 渐变 | Gradient | 控制棒(2 节点线段)+ 色标节点 |
| 控制棒 | Control Bar | 定义渐变方向与范围的线段 |
| 色标 | Color Stop | 控制棒上的节点:位置参数=色标位置,颜色参数=色标颜色 |
| 变换方框 | Transform Box | 层缩放旋转的操作框=4 节点闭合线 |
| 填充域 | Fill Region | 闭合线围合的区域;解释规则(非零/奇偶)属逻辑载荷 |
| 摄像机 | Camera | 一个方框线,推拉摇移=其节点动画 |

## 非线边界

真正不在文档实体世界内的只有全局只读的 **`AssetRef` 边界**(文档外 / `--BLOBS--` 媒体与字体/音频文件)。引擎内**没有隐藏会话态**:渲染是纯函数
`Frame = Render(doc, tick, camera, lens_mask)`,`lens_mask = None` 纯净渲染文档真值与文档内显式控件,
`lens_mask = Inspect(...)` 按需投影临时检视透镜(D17;[line-projection.zh-CN.md](line-projection.zh-CN.md) §4)。命名/标签/共享 `Paint` 实体是带透镜的文档实体;载荷永不由 `RenderNode` 直接持有——`Bitmap`/`Video` 经 `FillSource::Media(AssetRef)` 进 `Paint`,`Font` 严格归 `GenKernel::TextOutline`（D39）独占,`Audio` 进 `Fold` (`audio.play`) 或 `Map`,逻辑则归属 `Map`/`Gen`/`Solve`/`Fold` 算子函数体([line-model.md](line-model.zh-CN.md) §4)。

| 术语 | 英文 | 一句话定义 |
|---|---|---|
| 全局资产引用 *(D27 / D31 / D39)* | AssetRef (`AssetKind`) | 实体世界之外的全局只读句柄 `{ uri, kind ∈ {Bitmap, Video, Audio, Font} }`（`--BLOBS--` 或外部 URI），严格按种类分流：`Bitmap`/`Video` → `Paint`（`FillSource::Media`）、`Font` → `GenKernel::TextOutline`（唯一合法消费点，`TEXT_OUTLINE ∉ GenCapMask` 时 AOT 零链接字体解析器）、`Audio` → `Fold`（`audio.play`）/ `Map`；可通过 `query_doc(kind="assets")` 与 `mo2d/boundary/AssetRef` 查询([line-model.md](line-model.zh-CN.md) §4) |
| 载荷 | Payload | 经由 `AssetRef` 只读引用的外部二进制内容（`--BLOBS--` 或文件 URI），永不直接内嵌进 ECS 组件或 `RenderNode` |
| 媒体场 | Media Field | 在 `Paint` 内采样视觉 `AssetRef` 媒体（`Bitmap` 像素 / `Video` 帧，`FillSource::Media(AssetRef)`），由线锚定/变形/驱动 |
| 逻辑 | Logic | 关系/算子的函数体（`Map` 内 `PureExpr` 或 `Gen`/`Solve`/`Fold` 内核，D36），不在边界内 |
| 二进制资产端点 | Binary Asset Endpoint | 外部或 `--BLOBS--` 字节流的旧称，D27 起统一规范化为类型化全局只读 `AssetRef { uri, kind }` 边界([line-model.md](line-model.zh-CN.md) §4) |

## 求值与渲染

| 术语 | 英文 | 一句话定义 |
|---|---|---|
| 关系图 | Relation Graph | 全部关系构成的有向无环图 |
| 求值图 | Evaluation Graph | 关系图按拓扑序分层后的执行形态;层内可并行 |
| CPU oracle | CPU Oracle Renderer/Evaluator | 确定性真值源;GPU 实现必须与其输出一致 |
| SoA 布局 | Structure-of-Arrays | 每类属性一个数组的内存布局,GPU 友好 |
| 损伤渲染 | Damage Rendering | 只重绘被变化线条触及的 64×32 瓦片(脏矩形);与整帧重绘逐字节一致(B1 落地) |
| 反向依赖失效 | Reverse-Dependency Invalidation | 一次编辑沿关系 DAG 由 `PureExpr` 静态读集恰好标脏其传递下游——并含 `Paint` L3 采样剖面（`width_profile`/`color_profile`）与渐变 `axis`/`ramp` 双 `LineCore` 指向关联 `RenderNode` 的纯 `LineCore → RenderNode` 标脏边（D36/D44） |
| 渐变关系 | Gradient Relation | 旧版 v1 `gradient` 关系（B3）；D36/D44 下，面填充渐变迁入 `Paint` 成为 L3 采样的 `FillSource::Gradient { kind: GradientKind, axis: EntityId, ramp: EntityId }`（L2 DAG 零计算），数值查找表统一为 `PureExpr` `sample(manifold_id, u_expr)` |
| 群组关系(变换框) | Group Relation (Transform Box) | 在 v2/ECS(D41)下，`box_xform(rest_box, curr_box) -> Transform` 驱动 `(scope_id, RenderNode, transform)` 以 $O(1)$ 缩放/旋转/平移整个子树而不改写子代 `LineCore` 节点；`visible` 即层可见性；嵌套变换矩阵相乘复合(v1 B4 落地) |
| 模拟关系 | Sim Relation | Verlet 链 + 距离约束,按固定 240Hz 子步积分;锚点节点精确跟随其驱动轨道(B6 落地) |
| 种子重放 | Replay-from-Seed | 动态关系的确定性策略:规范基线从 tick 0 重新积分,D35 下按因果连通分量独立结算的 `(tick, σ_e)` 检查点在各分量内逐字节复现同一结果、绝不跨分量连坐失效(B6 落地;D35 检查点设计已定) |
| 显式种子 | Explicit Seed | 粒子散布角经 splitmix64 哈希于文档携带的 seed 参数——同文档+同种子 → 同输出(B6) |
| 纹理锚点 | Texture Anchor | 在 D42 下，默认 `FillSource::Media(AssetRef)` 相对静止包围盒采用**拓扑不变的静止坐标仿射/方框 UV 投影**（消除增删节点导致的纹理漂移；D44 将显式 B5 平面扭曲网格统一为 `z = 0` 的 `Manifold<Space, Vec3>`，零 `Vec2` 例外） |
| 按需解码 | Decode-on-Demand | 纹理在渲染首次请求时才解码,走预算缓存(默认 256 MiB);缓存状态永不影响输出像素(B5) |
| 包(.mo2d) | Package (.mo2d) | 单文件交付形态:规范 JSON 头 + `--BLOBS--` 标记行 + 按名排序、按长度定界的 blob 记录(B7 落地) |
| 二进制区条目 | Blob | 包尾部区中的一段具名字节区(如内嵌纹理);引用先解析 blob、再文件系统(B7) |
| 工程目录 | Project Directory | 解包容器形态:`document.mo2d.json` + `assets/`;与包等价——pack ∘ unpack ∘ pack 逐字节一致(B7) |
| 迁移链 | Migration Chain | 读端按版本的升级表:升 FORMAT_VERSION 恰好压入一条迁移;更新的文档被拒绝、绝不猜测(B7) |
| 线编解码层 | Wire Codec | 严格隔离在序列化边界(`format.rs`)的编码层——独占全部 `.mo2d` 紧凑省字节职责(等距网格 `"u"` 省略与水化、空可选数组/默认值省略、v2/ECS 稀疏未知键旁表),不泄漏进内存真值模型(D25) |
| 碰撞间隙 | Collision Clearance | sim/粒子的参数:质点与碰撞体线段保持半径间隙(sim 链可自分离);恢复系数 `bounce` 反射粒子速度(B6 落地) |

## 交互与协议

| 术语 | 英文 | 一句话定义 |
|---|---|---|
| 舞台 | Stage | 线的世界;唯一常驻界面 |
| 命令 | Command | 引擎唯一入口的操作单元(JSON);一切操作皆命令 |
| 命令流 | Command Stream | 命令的时序记录;可回放=撤销/协作/AI 上下文 |
| 控件即线 | Controls-as-Lines | 临时控件(滑杆/渐变条/方框)由 AI 生成为线,用后即弃 |
| MCP | Model Context Protocol | AI 宿主接入引擎的 server 模式协议 |
| Query ECS | ECS 查询 | AI 的一等只读通道:按实体/组件/关系查询活的 ECS 世界(含 `mo2d/macro/*` 与暴露 `GenKernel` Schema 及 `GenCapMask` 标签的 `mo2d/operator/Gen` 等虚拟静态 Schema 视图;D19/D38/D39)——与人类的 2D 舞台视图完全对等 |
| 语义宏（L4） *(D38 / D39)* | Semantic Macro (L4) | 严格无状态、只展开不落盘的 L4 编译期纯函数 `Macro(intent_args, read_only_snapshot) -> tx { intent, cmds }`，划为 4 类最小正交基（`draw_shape`/`framed_scope`——D39 专责将圆/椭圆、矩形/圆角矩形、正多边形、星形、网格等参数化基础图形直接展开为可逐点寻址原生 `LineCore`、`rig_chain`、`animate`/`oscillate`/`propagate`、`on_interact`）：确定性派生 `EntityId`（如 `<root_id>/box`）、按确定性 ID 幂等 Upsert 调和、经 `mo2d/macro/*` 提供 D19 静态自描述，并在进入 L1 前自我湮灭（L1/L2/L3/AOT/`.mo2d` 零实体零开销，[kernel-spec.zh-CN.md](kernel-spec.zh-CN.md) §3.1、[ai-interaction.zh-CN.md](ai-interaction.zh-CN.md) §4.2） |
