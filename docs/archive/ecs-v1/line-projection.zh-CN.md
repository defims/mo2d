---
type: Design Document
title: "1D 流形与双向透镜(D14 / D17)"
description: 第一性原理的"人"这一半(D14/D17/D29/D30/D32/D34/D36/D40/D41/D42/D43/D44/D46)——真值层统一为单一 1D 流形组件(`LineCore` / `Manifold<Domain, T>` 收窄为 `T ∈ {Vec3, Scalar, Color}` 且零 `Vec2` 例外，D44 按域正交拆分 `CurveKernel`/`ChannelKernel`，离散交互事件分离进独立 `EventLog`,D42/D44),所有派生 2D 检视与编辑图元统一收口为由显式纯渲染参数 `lens_mask` 控制的双向透镜(`Frame = Render(doc, tick, camera, lens_mask)`,渲染走单一图元管线、交互在 L4 直出 `Command` 并废除写回 `Map`,零隐藏会话态,D40/D43/D46 下以基于 `PureExpr` 静态读集与 `Sample`/`BoxXform`/`LbsDeform` 引用的源流形本体投影 + 严格限定于有限规范仿射结构范式的 L4 精确闭式反演 `s' = (y' - b)/a`[范式外一切表达式诚实锁定为只读+跳线，防 CAS 化] + L1 无损代数规范化保证语义不变性);全实体原语映射(采用正交和类型 `RenderNode` 含 `transform: Transform` 与 `PaintSource` + 正交 `Paint` 含归一化 `t ∈ [0,1]` L3 采样剖面、`FillSource::Gradient { kind, axis, ramp }` 与静坐标 `Media` UV)、渲染层 GPU 范围与单一 per-tick 调度。
tags: [line, manifold, lens, entity, projection, gpu, port, query-modify, event-log, d17, d26, d27, d29, d30, d31, d32, d33, d34, d36, d40, d41, d42, d43, d44, d46]
status: deprecated
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-16T07:32:19Z" }
sources:
  - id: line-model-doc
    resource: /line-model.zh-CN.md
    title: "本 bundle:万物皆线"
  - id: relations-doc
    resource: /relations.zh-CN.md
    title: "本 bundle:关系即函数"
  - id: arch-doc
    resource: /architecture.zh-CN.md
    title: "本 bundle:架构草案(§2.2 组件存储、§2.2.1 自举与持久化边界、§2.3 Query ECS、§3 GPU 策略)"
  - id: reference-derive-doc
    resource: /reference-derive.zh-CN.md
    title: "本 bundle:可参考对象与派生链(§3 白模工具链、§4 对齐)"
  - id: vision-doc
    resource: /vision.zh-CN.md
    title: "本 bundle:愿景(§0 第一性原理、§6 一票否决)"
---

[English](line-projection.md) | **简体中文**

# 1D 流形与双向透镜(D14 / D17)

> **统一定位**——mo2d 是人和 AI 同为一等用户的 2D 引擎——底层为 flecs 式自举 ECS 真值层，面向人为 2D 线可视化层（一切皆实体，实体皆可可视化，故一切皆线）。
> 完整陈述见 [vision.md](vision.zh-CN.md) §0。

> **本文职责**:解除"线"的本体论过载(D14)——真值层统一为单一 **1D 流形**组件,视图/交互层统一为
> **双向透镜(Bidirectional Lens)**,配显式视图参数 `lens_mask` 显隐控制(`Frame = Render(doc, tick, camera, lens_mask)`,D17)、全实体原语映射与渲染层 GPU 范围。

## 0. 规范表述(owner 给定,逐字收录)

标点惯例:owner 原话无句末句号;按本库惯例([relations.zh-CN.md](relations.zh-CN.md) §0、
[line-model.zh-CN.md](line-model.zh-CN.md) §0)在每条引文末补句号,其余字符均为 owner 原字。

> **既然一切皆实体，线是实体的可视化，所以一切皆线。**
>
> (owner 2026-12-03 原句的前半,后接"排查下文档整体逻辑不严密的地方";
> 是关于看/改的命题,不是关于存储的命题。)
>
> **纯色图形的 zOrder可以用竖直线来表达，每个节点表示一个zOrder，在线上的顺序来表示；opacity用3节点的横线表达，中间点和左边点重合表示0，和右边点重合表示1。**
>
> **投影线和控制线要分开。**
>
> **GPU 论证缩范围。**
>
> **参考视频是payload，有时间轴，作为创作期导入的话，就没法动态调节了。**
>
> **参考视频生成白膜时可能会读取前后帧。**
> (owner 原字为"白膜";本库其余处写作"白模"。逐字保留。)
>
> **用户自行处理显影，也就是用户可能就是需要渲染出的显示的状态，也就是没有所谓会话态。**
> (owner,2026-12-13。)

2026-12-03/04 会话中 owner 的逐字追问清单,以及以"落"采纳的 agent 起草决议(含已被取代的试验),
一并归档于 [log.md](log.md);本正文只保留当前生效的真值。

## 1. 两层清晰边界:1D 流形(真值) vs. 双向透镜(视图)(D14 / D22 / D26 / D42 / D44)

D14 通过把**数据存储**与**看/改投影**严格切分为两层来解除"线"的本体论过载(取代原先"几何线 / 控制线 / 投影线"的三类线划分):

| 层级 | 是否落文档 | 数据流 | 例子 |
|---|---|---|---|
| **类型化 1D 流形(`LineCore` / `Manifold<Domain, T>`)** | **是**——真值实体 | 分段函数 `u: i64 ↦ payload: T`(`Domain ∈ {Space(Open), Space(Loop), Time}`,在 **D42 / D44** 下严格收窄为 `T ∈ {Vec3, Scalar, Color}` 且零 `Vec2` 例外，独立 `EventLog` 承担离散事件，按域正交拆分空间几何 **`CurveKernel`** `Linear \| CubicBezierSpace` 与时间/值流形 **`ChannelKernel`** `Step \| Linear \| EaseBezier`,D22/D26/D42/D44)。经 `RenderNode` + `Paint` 按有向区间渲染(吸收逐段可见性)、由 `Paint` 在 L3 渲染期连续采样(`width_profile`/`color_profile` 按归一化 `t ∈ [0,1]` → `[u_min, u_max]` / `FillSource::Gradient { kind, axis, ramp }`,D36/D44)、或被算子(`Map`/`Gen`/`Solve`/`Fold`)当作输入读取即可拖动驱动目标——**不再区分"几何线"与"控制线"两种实体类别** | 轮廓线/骨骼/群组变换框/渐变轴/B5 变形网格(`Manifold<Space, Vec3>`)、渐变色带(`Manifold<Space, Color>`)、轨道线(`Manifold<Time, T>`)、1D 画笔剖面(`Manifold<Space, Scalar\|Color>`) |
| **双向透镜(Bidirectional Lens)** | **由组件/事件流派生**(受显式 `lens_mask` 控制,D17) | 读:实体组件或 `EventLog` → 渲染为 mo2d 0D/1D/2D 原语;写:拖 → 派发组件 / `EventLog` 写命令 → 重新投影;经 `lens_mask = Inspect(...)` 按需临时投影 | 0D 端口与开关点、zOrder 序线、opacity 滑块线、2D 色盘/向量盘图形、文字胶囊、算子有向连线、`gesture/*` 相位泳道、样本/原型图元 |

两条推论(保留 2026-12-04 无环不变量):

- **群组变换框是作为 `Map { target: (scope_or_node_id, RenderNode, transform), expr: BoxXform { rest_box, curr_box } }`（L4 宏 `transformBox`,D24/D36/D41;v1:`group` 关系）输入的落盘 `Manifold<Space, Vec3>`,不是成员包围盒的透镜**。若由包围盒派生,拖框 → 成员动 → 包围盒变
  → 框再变即成环。`architecture.zh-CN.md` §2.2 的"群组包围 = 成员派生线"是只读**透镜**,不是方框[^arch-doc]。
- **所有节点载荷统一为 `Manifold<Domain, T>` 上的 `payload: T ∈ {Vec3, Scalar, Color}`(D22 / D42)**。由于 `u: i64` 永远是自变量坐标、
  `payload: T` 永远是因变量值,曲线位置(`Vec3`)、渐变色标(`Color`)、轨道关键帧值(`T`)与 L3 采样的 1D 画笔剖面
  (`Scalar`/`Color`)遵循同一套零例外 Schema([relations.zh-CN.md](relations.zh-CN.md) §1.0.1)，而离散交互事件干净住在 `LineCore` 之外的独立只追加可逆 **`EventLog = [(tick: i64, seq: u32, Event)]`** 中（D42）。

一切皆实体是基底;**双向透镜(Lens)**是面向人的**查改协议**。落盘点列统一为 1D 流形;舞台上一切派生图元均经显式 `lens_mask` 渲染参数控制(§4)。

## 2. 统一 0D 端口 + 按维度适配的双向透镜(不教条化为 1D)

**拓扑连通性**与**值编辑几何**是两个正交关注点[^line-model-doc][^relations-doc]:

1. **统一的 0D 拓扑端口(Port)**:每个以纯三元组 `(EntityId, Component, FieldPath?)` 寻址的
   可驱动字段,在舞台上都暴露一个极简的 **0D 端口**。所有计算算子连线(`Map` / `Gen` / `Solve` / `Fold`)
   永远连在端口上——与值透镜当前是否可见完全无关。
2. **按数据维度复用 mo2d 自身原语的双向透镜(Value Lens)**:不再把所有属性强行塞进 1D 线段,
   而是按数据本身维度自然映射到 mo2d 的 0D 点 / 1D 线 / 2D 图形原语(严守 D11 纯 2D 边界,不做 3D 控件):

   | 数据维度 | mo2d 原生透镜原语 | 典型字段 |
   |---|---|---|
   | **0D 布尔 / 端口** | **点(Node / Port / 开关芯片)** | 端口桩;1 bit 开关(`strokeOn`、`fillOn`、`closed`) |
   | **1D 标量 / 全序** | **线(1D 滑块线 / 竖直序线)** | `opacity` 3 节点滑块线、`zOrder` 竖直序线、`width`、`z` 深度 |
   | **2D 平面耦合量** | **图形(闭合边界 + 填充 + 游标节点)** | `fillColor` 2D 色盘图形(带色彩渐变填充 + 游标节点,保留 `fillColor.h` 等子端口)、`gravity` / `dir` 2D 极坐标向量盘图形(圆底盘 + 圆心到游标线段)、变换框 |
   | **离散枚举 / 标签** | **紧凑锚定文字胶囊(Label Capsule)** | `blend`、`cap`、`fillRule`、`tags`(直接显示可读标签,免去冗长档位线) |
   | **时间演化(任意维度)** | **1D `track` 流形** | 任意端口打关键帧即经 L4 `macro.animate` 展开为落文档的 `Manifold<Time, T>` 并连入 `Map { target, expr: PureExpr }`；在 **D40 / D43 / D46** 下，只要 `PureExpr` 静态读集包含指向时间域流形 `M` 的 `Sample { manifold_id: M, .. }`，舞台无条件投影 `M` 的时间轴与关键帧节点透镜（对任意外层算术缩放、偏移或 D23 多源合成保持代数等价不变；在 D43/D46 下严格于有限规范仿射结构范式内直走精确闭式反演 `s' = (y' - b)/a`，范式外一律锁定为只读+跳线）；删空关键帧即折叠回去 |

   §0 中 owner 的两条逐字形态(`zOrder` 竖直序线、`opacity` 3 节点横滑块线)正是 1D 行的确切实例。
   因为 0D 点、1D 线、2D 图形全员都是 mo2d 自身的图元,所有双向透镜依然压平进同一条 2D 渲染管线(§5),
   无需另起一套异构 UI 控件体系。
3. **显式显隐与 `lens_mask` 分离(D17)**:用户在文档内显式保留可见的交互控件(例如需要随交互应用一起
   渲染的滑杆或控制棒)在 `lens_mask = None` 时直接参与渲染;临时检视覆盖物(端口、值透镜、算子连线、
   `gesture/*` 泳道)通过显式纯渲染参数 `lens_mask = Inspect(...)` 按需投影,不修改文档、不污染导出(§4)。

### 2.1 渲染侧透镜同构、交互直出命令与语义不变性(D29 / D30 / D32 / D40 / D41 / D43 / D46)

双向透镜在**渲染侧坚持单一图元管线同构**、在**交互侧于 L4 直出普通命令**(D32)，并在 **D40 / D43 / D46** 下对 `Map { target, expr: PureExpr }` 确立**代数等价语义不变性**：

- **渲染侧(单一图元管线)**：一切双向透镜——0D 端口、开关芯片、1D 滑块线、序线、2D 色盘、极坐标向量盘、文字胶囊、有向连线、手势泳道、样本线、标签——必须能降维为瞬态 `LineCore + RenderNode + Paint` 渲染图元(附带轻量只读 `LensTarget` 目标元数据)。这些图元只在 `Render(doc, tick, camera, lens_mask)` 期间生成，绝不进 `.mo2d`、绝不进撤销栈，也绝不允许任何透镜拥有特化的 Rust/WGSL 绘制路径或在 `lens_mask = Inspect(...)` 背后长出第二套 GUI 控件框架。
- **源流形本体投影（D40 第一刀——废除脆性外层 AST 模板匹配）**：舞台彻底放弃在 `PureExpr` 外层表达式上靠语法树形状（如裸顶层 `sample(track_id, tick)`）反推交互控件；舞台双向透镜仅由 `PureExpr` 静态遍历提取的**读集闭包（Read-Set）与内置原语引用（Intrinsic Reference）**决定，对任意外层算术缩放、偏移或 D23 多源合成具备**代数等价不变性**：
  - **`Sample { manifold_id: M, u_expr }`**（且 `M` 为时间域流形 `Manifold<Time, T>`）：舞台无条件投影 `M` 自身的**时间轴与关键帧节点透镜**。在 D23 多源表达式（如 `sample(track_a, tick) + oscillate_b` 或 `lerp(sample(track_a, tick), sample(track_b, tick), w)`）下，所有上游源流形子轨并列/叠加投影，绝不因外层包装而消失。
  - **`BoxXform { curr_box: B, .. }`**：在 **D41** 下正交驱动 `(scope_or_node_id, RenderNode, transform)`，持久化 4 点闭合 `LineCore` `B` 直接投影为**变换框手柄透镜**，拖拽手柄直出 `node.set(B)`，无需反演 `PureExpr`。
  - **`LbsDeform { curr_bones: S, .. }`**：`S` 直接投影为**骨架/骨骼手柄透镜**，拖拽骨骼直出 `node.set(S)`。
- **交互侧（L4 直出 `Command` + 有限规范仿射结构范式，D32 / D43 / D46）**：用户操作检视透镜时绝不向文档 DAG 注入写回 `Map`，而是直接在 L4 将 `LensTarget` 手势翻译为普通协议 `Command` 或原子事务 `tx { intent, cmds }`（`node.set`、`shape.set`、`style.set`、`knot.upsert`、`relation.create`/`delete`），守住手/AI 100% 命令流等价（D8/A6）。当用户在舞台直接拖拽由 `Map { target, expr: PureExpr }` 驱动的图元触发逆向打关键帧（`node.set { atTick }` / `knot.upsert`）时，L4 先经过 L1 无损代数规范化与常量折叠并在当前 `tick` 冻结不可写子表达式（常量、`sin`/`oscillate`、时间表达式及已折叠 `select`），绝不修改 L2 正向求值纯函数签名：
  - **有限规范仿射结构范式（D43 第一刀 + D46）**：逆向写回**严格限定于单一可写 `Sample { manifold_id: M, u_expr }`（`|a| > ε`）的有限句法范式**：**仅接受 `sample(M, u)` 或顶层 `a * sample(M, u) + b` / `sample(M, u) * a + b`**（含化简并入 `a` 的标量取负/除法），且 `a` 与 `b` 语法上不含其他可写 `Sample` 节点。仅在此有限范式内，L4 一步求解精确闭式逆 $s' = (y' - b)/a$ 并发出 `knot.upsert(M, u = u_eval, val = s')`——零对偶数、零切空间步进、零符号代数蔓延。
  - **范式外确定性只读锁定 + 跳转连线（D43 第二刀 + D46）**：落于上述有限规范仿射范式之外的一切表达式——未展开分配律（如 `2 * (sample(M, u) + 3)`）、同一 `sample(M, u)` 重复出现（如 `sample(M, u) + 0.5 * sample(M, u)`）、嵌套复合、非线性项（$s^2$、$\sin(s)$）、奇异点（$|a| \le \varepsilon$）或同时耦合 **$\ge 2$ 条可写 `Sample` 轨道**（如 `sample(a, t) + sample(b, t)`）——一律**确定性退化为只读态 + 跳转连线（Jump Wire(s)）**，直接指向每条上游源轨始终可见的时间轴/关键帧透镜（由 D40 第一刀无条件投影），绝不让 L1/L4 膨胀为通用符号代数系统（CAS）。
- **L1 无损代数规范化遍（D40 第三刀）**：在持久化/校验 `Map { target, expr }` 或降维求值/AOT 前，L1 执行确定性无损代数化简遍（消除 `1.0 * x -> x`、`x + 0.0 -> x`，折叠 `lerp(a, b, 0.0) -> a` 与纯常量算术），让 `.mo2d` 存储、`Query ECS` 读取与 AOT 目标保持最简规范态而又不绑架透镜语义。仅用户显式放入文档并在 `lens_mask = None` 渲染的文档内交互控件，才按普通真值实体连入文档 `Map { target, expr: PureExpr }` / `Fold` 算子。

## 3. 全实体 → 2D 原语映射

| 实体 | 2D 可视化原语 | 层级 |
|---|---|---|
| 曲线 / 轮廓 / 骨骼 / 骨架 / 碰撞体 / 粒子 | 曲线、线段或折线自身(跨线分支由显式 `Map`/`Solve` 重合连线表达) | 1D 流形(真值) |
| 群组变换框、渐变轴/色带、相机框 | 作为算子(`box_xform(rest_box, curr_box) -> Transform`,D41)或 L3 `Paint`(`FillSource::Gradient { kind, axis, ramp }`,D36/D44)只读输入的无漆面方框 / 2 节点轴线(`Manifold<Space, Vec3>`) / 色带(`Manifold<Space, Color>`) | 1D 流形(真值) |
| 轨道(关键帧)、时间映射轨道、L3 采样 1D 画笔剖面 | `u` 流形上带关键帧/停靠点的无漆面直线（由 `Map` `sample(...)` 或 `Paint` `width_profile`/`color_profile` 按归一化 `t ∈ [0,1]` → `[u_min, u_max]` 只读引用） | 1D 流形(真值) |
| 渲染树节点(`RenderNode`,D12/D15/D24/D30/D33/D34/D41:`content: RenderContent(Scope \| Intervals \| Derived)` + `transform` + `order`/`clip?`/`visible`/`opacity`/`blend` + `PaintSource`) | 边界 = `RenderContent::Intervals` 流形区间或经 `RenderContent::Derived` 整块消费的非寻址 `DerivedPaths` 流（`Scope` 为纯容器）;`RenderNode` / `Paint` 暴露 0D 端口 + 双向透镜:`transform` / 方框手柄、`order`(v1 别名 `zOrder`)竖直序线 / `opacity` 3 节点滑块线 / `fillColor` 2D 色盘图形(带子端口)或渐变 `axis`+`ramp` 手柄 / `blend` 文字胶囊 / `fillOn`、`strokeOn` 0D 开关点 | 双向透镜(视图) |
| 渲染树 / 计算算子实例(`RenderNode` / `Map { target, expr: PureExpr }` / `Gen` / `Solve` / `Fold`) | 0D 端口间的有向连线(源 → 目标);静态遍历 `PureExpr` 提取读集与内置原语引用，无条件投影上游 `Sample` 时间轨子轨、`BoxXform` 4 点手柄与 `LbsDeform` 骨架手柄并保持代数等价不变性；在 **D43 / D46** 下严格于 D46 有限规范仿射范式内走精确闭式反演 $s' = (y' - b)/a$，范式外一切情况确定性锁定为**只读态 + 跳转连线** | 双向透镜(视图) |
| 派生几何流（`Gen` / `Fold(particles)` 产出的 `DerivedPaths`，D33） | 经 `RenderContent::Derived` 整块渲染的非寻址求值流——派生子路径上**零内部节点端口或值透镜**（舞台仅投影生产者实体的算子参数端口与整块预览；仅经显式 L4 `Command` 烘焙/快照进普通 `LineCore` 实体后才开启逐节点直接编辑） | 瞬态几何流（无节点透镜） |
| 参数(静态布尔/标量/枚举/2D 向量/颜色) | 0D 端口 + 按维度适配的值透镜;打关键帧后 → 落盘 1D 轨道流形 | 透镜 → 1D 流形 |
| 输入/事件流(`EventLog`,D42;v1:`Document.events`) | 独立可逆离散事件流 `EventLog = [(tick: i64, seq: u32, Event)]`:沿水平时间轴展示,每条记录 = 一次可逆事件发生(位置 = tick,按 `(tick, seq)` 定序,载荷 = 事件类型/目标/坐标;可撤销、可删单条、可清空,`query(kind="events")`);连向目标的有向连线 = `Fold`/`respond`;步进(im=3)相位泳道 `gesture/<target>` 为纯只读透镜 | `EventLog` 输入流 + 透镜(相位泳道) |
| 共享 `Paint` 实体（v1 `Style`） | 样本线 / 共享 `Paint` 组件预览 | 双向透镜(视图) |
| 标签 | 标签锚点 + 归属有向连线 | 双向透镜(视图) |
| 命名 / ID | 挂在实体上的文本标牌;总览 = 名字序线 | 双向透镜(视图) |
| 注册表项(D13 / D19) | 原型图元 + 命名空间序线——**引擎内置项由 Rust 编译期静态 Schema 映射为虚拟只读 `mo2d/*` 视图(D19,零运行期物化、绝不落盘进 `.mo2d`);用户与 AI 的扩展项随文档持久化**([architecture.md](architecture.zh-CN.md) §2.2.1) | 双向透镜(视图) |
| 全局 `AssetRef` 媒体载荷 *(D27 / D31 / D42)* | 实体世界之外的外部字节流(`Bitmap`/`Video` 经 `FillSource::Media` 带静坐标默认 UV 进 `Paint`;`Font` 进 `Gen`;`Audio` 进 `Fold`/`Map`),其帧框由 `RenderNode` + `Paint` 绑定 1D 流形 | — |

**舞台上的多源合成(D23 / D40 / D43 / D46)**:不再设特殊的隐式"合成节点"透镜。多条来源驱动同一目标端口时,
直接连入一个显式的多输入 **`Map`** 算子(如 `sample(track_a, tick) + oscillate_b` 或 `lerp(a, b, w)`),经标准算子透镜投影并
**单写入**目标([relations.md](relations.zh-CN.md) §1)。在 **D40 / D43 / D46** 下，表达式读集中所有上游 `Sample` 时间域流形均并列/叠加投影各自的时间轴/关键帧子轨；严格处于 D46 有限规范仿射范式内的单一可写 `Sample` 轨（其余为常量或冻结不可写项）直走精确闭式反演 $s' = (y' - b)/a$ 写回；范式之外的一切表达式（含同时耦合 $\ge 2$ 条可写 `Sample` 轨、未展开分配律、同一 `Sample` 重复出现、非线性或奇异表达式）统一定格为**只读态 + 跳转连线**直接指向各上游源轨子轨，绝不退回猜测赢家的启发式或通用 CAS；校验器以零例外强制单写者纪律。

**`EventLog` 输入流与纯透镜手势相位泳道(D42)**:离散事件流不再混入 `LineCore`，而是位于只追加、可逆的独立 **`EventLog = [(tick: i64, seq: u32, Event)]`** 输入流(v1:`Document.events`,
支持 `event.fire` 撤销、`event.delete` 删单条、`event.clear` 清空、`query(kind="events")` 与 D35 按连通分量滚动地平线 `--no-save` 压缩——清空 `EventLog` 即重置交互历史,无需模态重置按钮);
而步进插值的相位泳道 `gesture/<target>` **在视图时刻作为只读透镜确定性派生**,绝不落文档(无双写、无保留命名空间补丁;
把 v1 `Document.events` 与物化 `gesture/*` 收束为独立 `EventLog` + 纯透镜投影归入 v1 → v2/ECS 及 D10
待做重构,[relations.md](relations.zh-CN.md) §1.2)。

## 4. 单一真值与显式视图参数 `lens_mask`(D17——零隐藏会话态)

mo2d 坚持引擎内部**零隐藏会话态**,同时通过显式纯渲染参数 **`lens_mask`** 清晰区分**文档内显式控件**与**按需检视透镜**(D17):

```text
Frame = Render(doc, tick, camera, lens_mask)
```

- **`lens_mask = None`(默认导出 / 播放器模式)**:只渲染文档几何与用户**显式构建并保持可见的文档内交互控件**(例如作为可见 `RenderNode` + `Paint` 实体放入文档的滑杆或控制棒),保证离线导出、纯播放器与冻结门(`demo/frozen.json`)绝对纯净。
- **`lens_mask = Inspect(...)`(人类舞台 / AI 调试检视)**:按需投影临时双向透镜——0D 端口、1D `zOrder`/`opacity` 滑块、2D 色盘/向量盘、算子连线与 `gesture/*` 相位轨——**不修改文档、不进撤销栈、不污染导出画面**。拖动可见的检视透镜仍按查改一体规则向文档真值派发普通组件写命令。
- **确定性依然 100% 纯粹**:`lens_mask` 与 `tick`、`camera` 同为 `Render` 的显式纯函数入参——引擎内不存在暗中影响像素的隐藏视图态,人类舞台与 AI `Query ECS` 观察到的永远是同一份文档真值。
- **宿主进程工具机制归宿主自身**:系统剪贴板、撤销/重做历史栈、解码/求值缓存、AI 对话上下文以及
  纯观众宿主是否写盘(`mo2d stage --no-save`),只是外部宿主进程的普通运行机制,而非引擎模型内的
  第二套状态层。

## 5. GPU 论证缩范围

owner 原主张(线和线关系可最大化利用 GPU,概念契合、提高性能)成立,但只在一层成立[^vision-doc]:

- **成立——渲染层**:1D 流形以及所有可见的 0D/1D/2D 双向透镜,拍平成同一种段/曲线/图形
  缓冲,走同一条 instanced 管线。"一种数据形状 ⇒ 极少 draw call ⇒ 零状态切换"的红利在这里是真实的。
- **不成立——存储/求值层**:在"一切皆实体"之下,文档按组件分表(archetype / SoA)。`RenderNode` 持有正交
  `content: RenderContent(Scope | Intervals | Derived)` 与公共合成字段(`transform`/`order`/`clip`/`visible`/`opacity`/`blend`),独立 `EventLog` 持有带时间戳的离散交互事件,`Paint` 组件持有填充/描边外观(含静坐标默认 `Media` UV),注册表项是元数据。
  它们**不是**同一种数据形状,不进几何缓冲,也不该被强塞进同一个 `LineCore` 结构体。
  `architecture.zh-CN.md` §2.2 已写明当前真值:`LineCore` 只属于 `T ∈ {Vec3, Scalar, Color}` 1D 流形实体,其余实体一律经
  双向透镜上舞台;`architecture.zh-CN.md` §3 与 `vision.zh-CN.md` §3/§4 持同样的范围注[^arch-doc]。

一句话:**统一数据形状是可渲染几何的性质,不是所有实体的性质。**

## 6. 一份真值,一种调度

引擎只保留**一种求值调度**:引擎内部一切关系都是 `f(doc, tick, eventPrefix)` 内的纯
`per-tick` 函数——确定性、不调 AI、不读前后帧(一票否决,[vision.md](vision.zh-CN.md) §6)。
不存在 `on-command` 关系类:此前的"两种调度"试验已被取代([log.md](log.md) 2026-12-05)。

- **AI 分析是创作期工具链 / 命令生产者**,不是关系。参考视频→白模转换在用户显式请求时
  **读整段视频(含前后帧——owner 的约束)**,并**把一批命令写进文档**:闭合线、骨架折线、
  bind 关系、按 `videoTick` 索引的姿态轨道。此后文档就是普通内容,由 per-tick 求值接管
  ([reference-derive.md](reference-derive.zh-CN.md) §3)。
- **参考载荷的时间轴保持动态**:慢放/倒放/循环/偏移只改时间映射轨道的关键帧节点;
  姿态表(按 `videoTick` 索引)由普通确定性关系 `docTick → videoTick → 姿态 / 参考帧`
  重采样。重跑 AI 工具链是用户触发的动作,只在整段输入变化时需要。
- **手势泳道是同一份真值的纯投影**(§3)。

## 7. 待确认事项

- [x] **面板(2026-12-05 定案;2026-12-13 细化)**:`vector-tools.md` 的"四面板"是业界工具清单的行话,
  不是 mo2d 界面——舞台永久零常驻面板。它们对应**四组由用户掌控显隐的投影**:①图形画笔(`zOrder`
  竖直序线 / `opacity` 滑块线 / `fillColor` 2D 色盘图形或控制棒 / `blend` 文字胶囊 / `fillOn`、
  `strokeOn` 0D 开关点);②层与归属(有向连线 + 序线);③对齐/变换(控制框线 + 约束连线);
  ④时间与历史(轨道线、事件/手势泳道、命令流撤销)。一切投影的显隐归用户自行控制
  ([vector-tools.md](vector-tools.zh-CN.md) §4、本文 §2 与 §4)。
- [x] **非线边界(2026-12-05 定案;2026-12-14 D27/D30/D31 细化)**:命名/标签/`Paint` 组件与实体(v1 兼容 `Style`)是带投影的普通文档实体/组件,引擎内
  不设会话态(§4);文档模型唯一的非线边界是**全局只读 `AssetRef { uri, kind }` 边界**(按种类分流至 `Paint` / `Gen` / `Fold`,不再挂在 `RenderNode` 上;[line-model.md](line-model.zh-CN.md) §4)。
- [ ] 2026-12-03 逻辑审计列出的计数/状态/记号机械清扫(单写者句、格式信封补 `events`;
  3d-extension 头正文一致已于 2026-12-05 收口)——另起一批。
