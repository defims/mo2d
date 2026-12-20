---
type: Reference
title: "mo2d 内核规范(一页纸权威速查,D1–D46)"
description: 面向 AI 编译器与人类贡献者的一页纸规范内核速查——3 种严格正交的 ECS 组件(类型化 1D 流形 `LineCore` / `Manifold<Domain, T>` 收窄为 `T ∈ {Vec3, Scalar, Color}` 与域正交插值核 `CurveKernel` / `ChannelKernel`,D22/D25/D26/D42/D44;正交和类型分解后的渲染树组件 `RenderNode`:含仿射 `transform: Transform` 等公共合成属性 + 互斥内容枚举 `RenderContent` (`Scope`/`Intervals`/`Derived`) + 显式 `PaintSource` (`SelfPaint`/`Shared`/`ClipOnly`) 与零 `is_3d`/`depthMode` 开关 `order` 前序 + `DepthFunc::LessEqual` 2.5D 契约及非默认 `Scope` 拍平屏障,D24/D26/D30/D33/D34/D37/D41;正交 `Paint` 组件持有 L3 按归一化 `t ∈ [0,1]` → `[u_min, u_max]` 映射采样的只读流形 `width_profile`/`color_profile`、双流形 `FillSource::Gradient { kind, axis, ramp }` 与拓扑不变静坐标 `FillSource::Media(AssetRef)` UV 并淘汰 `EntityRef<Paint>`,D27/D30/D36/D42/D44)、4 种纯计算算子(原生 `Vec3` `Map { target, expr: PureExpr }` 收敛为单一 `PureExpr` + 3 内置原语 `sample`/`box_xform`/`lbs_deform` 并配 L1 写入/编译期无损代数规范化、`BoxXform { rest_box, curr_box } -> Transform` 与确定性 `LbsDeform { rest_bones, curr_bones, falloff, pos }` / 坍缩为 3 类不可约局部 2D XY 拓扑核 `Bool2D`/`Offset2D`/`TextOutline` 与统一 `GeomSource::{Intervals, Derived}` 并支持编译期 `GenCapMask` AOT 死核树摇的 `Gen`[参数化基础图形归 L4 `macro.draw_shape`、`visual-hull`/`loft` 归 L4 创作期命令] / 原生 `Vec3` 纯算子 `Solve` 通过显式 `Solve.targets` 成为受约束 `LineCore.pos` 唯一写者 / `Fold` 按实体分片至 `CausalStore` 与双时钟 `FoldKernel::{Discrete, Integrate}` 直接消费独立 `EventLog` 且经世界 `RenderNode.transform` 投影后的 `overlap`/表面命中测试锁定 2D 投影平面,D23/D24/D31/D33/D35–D37/D39–D45 纯化边界)、独立离散事件输入流 `EventLog` (D42)、全局只读 `AssetRef` 边界(D27/D31/D39)、静态 `EntityId` 寻址闭合与非寻址 `DerivedPaths` 几何流(D18/D33/D35)、真值模型与线编解码严格分离(D25/D34)、渲染同构+交互直出命令+`lens_mask` 与 D40/D43/D46 语义不变性的双向透镜(基于 `PureExpr` 静态读集与 `Sample`/`BoxXform`/`LbsDeform` 引用的源流形本体投影 + L4 严格收窄为有限规范仿射范式的精确闭式反演写回及之外情况诚实只读锁定+跳线以杜绝 CAS 化,D17/D29/D32/D36/D40/D43/D46)、L4 声明式无状态语义宏(`Macro -> tx { intent, cmds }` 只展开不落盘、4 类正交基与 `mo2d/macro/*` D19 虚拟自描述,D38)、支持 `GenCapMask` 死核树摇的 AOT 单一 IR 多目标降维编译与 Effect-as-Data 副作用模型。
tags: [kernel-spec, reference, ecs, aot, effects, lens, ai-native, manifold, event-log, d25, d26, d27, d28, d29, d30, d31, d32, d33, d34, d35, d36, d37, d38, d39, d40, d41, d42, d43, d44, d45, d46]
status: deprecated
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-16T07:32:19Z" }
sources:
  - id: decisions-doc
    resource: /decisions.zh-CN.md
    title: "本 bundle:架构决策注册表(D1–D46)"
  - id: architecture-doc
    resource: /architecture.zh-CN.md
    title: "本 bundle:架构草案"
  - id: relations-doc
    resource: /relations.zh-CN.md
    title: "本 bundle:结构绑定与计算算子"
  - id: line-model-doc
    resource: /line-model.zh-CN.md
    title: "本 bundle:万物皆线"
  - id: line-projection-doc
    resource: /line-projection.zh-CN.md
    title: "本 bundle:1D 流形与双向透镜"
---

[English](kernel-spec.md) | **简体中文**

# mo2d 内核规范(一页纸速查)

> **本页是 AI 的最小编译目标与人类贡献者的快速入口**（汇总自 [decisions.md](decisions.zh-CN.md) D1–D46[^decisions-doc]）。
> 详细设计论证与领域映射见 [architecture.md](architecture.zh-CN.md)[^architecture-doc]、[relations.md](relations.zh-CN.md)[^relations-doc]、
> [line-model.md](line-model.zh-CN.md)[^line-model-doc] 与 [line-projection.md](line-projection.zh-CN.md)[^line-projection-doc]。

## 1. 核心方程与不变量

```text
Frame   = Render(doc, tick, camera, lens_mask)                          # 纯函数,零隐藏会话态 (D17)
(CausalStore', Effects[]) = Fold(CausalStore, dt, EventLog)             # 按实体分片因果步进 + 纯数据 IO 意图 (D21/D35/D42)
DerivedPaths              = Gen(inputs) | Slice.project(ParticlePool)   # 瞬态非寻址几何流 (D31/D33/D35)
```

- **时间(`Tick`)**：`i64` 整数 tick（`254,016,000,000 / 秒`，D7）。
- **1D 坐标(`u`)**：内存真值中永远物化为实参 `i64` 单调整数自变量主键（`Time` 域取 `u = tick`；`Space` 域初始化为 `k * 2^32` 中点细分，D18/D22/D25）；等距网格上省略 JSON `"u"` 严格留在 `.mo2d` 线编解码层。
- **单写者纪律（零例外，D23/D45）**：任意目标地址 `(EntityId, Component, FieldPath?, u?)` 至多只有一个写者；多源混合直接由显式 `Map` 算子（如 `a + b`、`lerp(a, b, w)`）完成，不再设隐式合成节点特例。在 **D45** 下，`Solve` 绝不对受约束 `LineCore.pos` 执行隐式 RMW 后置覆写——上游位置驱动器一律写入显式 **`Solve.targets`** 槽位，而 `Solve` 成为受约束 `LineCore.pos` 的唯一独占写者（单写者纪律 100% 零例外）。
- **静态 `EntityId` 闭合与非寻址 `DerivedPaths`（D18/D33/D35）**：所有 `EntityId` 仅由 L4 `Command` 创建/删除（L2 求值永不运行时生成实体）。变长输出（`Gen` 与 `Slice` 投影后的 `Fold(particles)`）产出瞬态非寻址几何流 **`DerivedPaths`** `{ producer: EntityId, paths: [DerivedPath { closed, points, kernels }] }`（**不是**第 4 个持久化 ECS 组件），其子路径与顶点既无 `EntityId` 也无 `u: i64` 主键，从而保住静态寻址、DAG 调度、`inval.rs`、SoA 缓冲与 AOT 降维完全闭合；在 **D35** 下，`Fold(0 → t)` 仅步进纯数值 `ParticlePool(ParticleDynamicsSoA)` 动力学态，只在目标时刻 `t` 的 `Slice` 阶段惰性物化一次 `particles` `DerivedPaths`。`RenderContent::Derived { producer, .. }` 或下游 `Gen` 整块消费该几何流，L4 `Command` 可将某帧快照显式烘焙为可编辑的 `LineCore` 实体。
- **真值模型与线编解码严格分离（D25/D34）**：内存真值层仅存完整、规范、有明确不变量的类型化值（零省字节 `Option` 哨兵、惰性规范化遍或全可选多态胖结构体）；线格式省字节优化（`"u"` 省略、空可选顶层数组省略、默认值省略、稀疏未知键旁表、`"kind"`/`"paint"` 判别式序列化以及历史 v1/D34 前旧格式兼容映射）严格隔离在编解码层。

## 2. 真值层(3 种组件 + 4 种算子 + 1 个边界 + EventLog)

| 类别 | 原语 | 职责与核心字段 |
|---|---|---|
| **组件** | **`LineCore` (`Manifold<Domain, T>`)** *(D14/D16/D18/D22/D25/D26/D42/D44)* | 类型化 1D 分段函数 `u: i64 ↦ T`（`Domain ∈ {Space(Open\|Loop), Time}`，在 D42/D44 下严格收窄为 `T ∈ {Vec3, Scalar, Color}` 且**零 `Vec2` 例外**——显式 B5 变形网格统一用 `Manifold<Space, Vec3> (z=0)`；内存中严格单调唯一 `u: i64` 恒实参物化，废除 `NodePos::Tick` 与 `Node.value`；无画笔、无三层回退、零节点手柄、零仅渲染段 `visible`、时间域无 `closed`）：`domain`、`knots(u, payload: T)`，以及域正交段核（空间几何 `Manifold<Space, Vec3>` 专用 **`CurveKernel`**：`Linear \| CubicBezierSpace`，禁止空间曲线上无意义的 `Step` 跳跃；时间轨 `Manifold<Time, T>` 与 1D 标量/颜色值流形 `Manifold<Space, Scalar \| Color>` 专用 **`ChannelKernel`**：`Step \| Linear \| EaseBezier`，D44） |
| **组件** | **`RenderNode`** *(D12/D15/D24/D26/D28/D30/D33/D34/D37/D41)* | 正交和类型分解后的递归渲染树节点（严格不进 DAG）：`{ content: RenderContent, transform: Transform, order: i64, clip: Option<EntityId>, visible: bool, opacity: f32, blend: BlendMode }`，其中 `transform: Transform`（默认 `Transform::IDENTITY`，D41）为仿射/刚体 `Vec3` 坐标系，沿渲染树按 $M_{\text{world}} = M_{\text{parent}} \cdot M_{\text{local}}$ $O(1)$ 乘法复合，不改子孙 `LineCore` 节点且不触发上游 `Gen` 重算；互斥内容枚举 `RenderContent` ∈ `{ Scope { children }, Intervals { intervals, fill_rule, paint }, Derived { producer, fill_rule, paint } }`，`PaintSource` ∈ `{ SelfPaint, Shared(EntityId), ClipOnly }`。`Scope` 为纯容器（严禁携带几何；带背景框的容器通过 `Scope` + 首子节点背景 `Intervals` + 一条经 `BoxXform` 驱动 `(scope_id, RenderNode, transform)` 的 `Map` 组合）；`Intervals` 绘制有向曲线区间 `[(curve, from: u, to: u, dir: ±1)]`；`Derived` 整块消费 `DerivedPaths` 流（D33）；局部 `order`（v1 别名 `zOrder`）定义确定性前序提交并配合固定 `DepthFunc::LessEqual` (`<=`)（零 `is_3d`/`depthMode` 模式开关；非默认 `Scope` 自动构成离屏拍平隔离屏障，§2.4） |
| **组件** | **`Paint`** *(D27/D30/D34/D36/D42/D44)* | 正交纯视觉外观组件（淘汰 `EntityRef<Paint>` 和类型与 v2/ECS 写时拷贝 `Style` 模板）：`{ stroke?: StrokeSpec(width, color, width_profile: Option<EntityId>, color_profile: Option<EntityId>), fill?: FillSource::Solid \| Gradient { kind: GradientKind /* Linear \| Radial */, axis: EntityId /* 2 节点 Manifold<Space, Vec3> */, ramp: EntityId /* Manifold<Space, Color> */ } \| Media(AssetRef) }`——经 `PaintSource::SelfPaint` 挂在 `self`，或挂在独立共享实体上由 `PaintSource::Shared(EntityId)`（v1 `paintRef`）引用；`width_profile`、`color_profile` 与 `FillSource::Gradient { axis, ramp }` 均作为**只读 `LineCore` 流形引用在 L3 光栅化/描边细分期连续采样**，**L2 DAG 零执行**（`width_profile`/`color_profile` 按曲线归一化跨度进度 `t ∈ [0, 1]` 线性映射至 `[u_min, u_max]` 求值，增删几何节点零扭曲；`inval.rs` 同时从 **`axis`** 与 **`ramp`** 及剖面建立 `LineCore → RenderNode` 渲染标脏失效边，D36/D44）；在 **D42/D44** 下，`FillSource::Media(AssetRef)` 默认 UV 基于静止包围盒做**静坐标仿射/框投影**（显式 B5 位图变形统一用 `Manifold<Space, Vec3> (z=0)` 网格，零 `Vec2`）；不含任何非视觉资产 |
| **算子** | **`Map`** *(D15/D20/D23/D24/D31/D36/D37/D41/D42/D45)* | DAG 内唯一保拓扑无状态纯映射 **`Map { target: Addr, expr: PureExpr }`**（保持原生 `Vec3` 运算，D3/D37；严格遵守 D23/D45 单写者——写无约束 `LineCore.pos`、受约束线的 `Solve.targets` 槽位、属性或 `RenderNode.transform`；承担非刚性顶点形变与端口映射，与祖先 `RenderNode.transform` 正交复合；支持 `target` 指向整条 `LineCore` 列并引入只读隐式变量 `self.rest_pos` / `self.u` 以支撑逐点 SIMD 与 WGSL Compute 并行，亦可通过 `BoxXform` 直接靶向 `(id, RenderNode, transform)`；读集由 `PureExpr` 静态遍历提取）。彻底废除内部领域枚举分支与“预定义枚举 vs C1 自定义 AST”两套并行路径：`PureExpr` 仅保留 **3 个不可约数学内置原语**——`sample(manifold_id, u_expr)`（统一 `track` 取 `u = tick`、数值渐变与 1D 查找表）、`box_xform(rest_box, curr_box)`（直接返回 `Transform`，D41）与 `lbs_deform(rest_bones, curr_bones, falloff, pos)`（由确定性 `falloff` 算权重，去除幽灵 `weights`，D42）；旧领域名词（`track`/`oscillate`/`propagate`/`share`/`bind`/`transformBox`）降级为 L4 创作宏（§2.3） |
| **算子** | **`Gen`** *(D20/D27/D31/D33/D37/D39/D41/D44)* | DAG 内坍缩后的无状态确定性变长拓扑派生 **`Gen { kind: GenKernel } → DerivedPaths`**（求值域严格锁定**施加 `RenderNode.transform` 之前的局部 2D XY 平面**，输入先投影至 XY、忽略 `z` 差异，永不引入 3D CSG，D11/D37/D41）。仅保留 **3 类不可约 2D 拓扑核**：**`Bool2D`**（2D 布尔裁剪核）、**`Offset2D`**（2D 轮廓偏置与描边展开核，可选读按归一化 `t ∈ [0, 1]` → `[u_min, u_max]` 采样的 1D `width_profile` 流形，D44）与 **`TextOutline`**（唯一允许消费 `AssetKind::Font` `AssetRef` 的算子），统一接收 `GeomSource::{Intervals, Derived}` 支持串联 `Gen` 管线，输出零内部 `EntityId`/`u` 的非寻址几何流 `DerivedPaths`（由 `RenderContent::Derived` 整块消费或经 L4 `bake` 烘焙为 `LineCore`）。参数化基础图形（圆/椭圆、矩形/圆角矩形、正多边形、星形、网格）**严禁塞入 `Gen`**，全部归位 D38 L4 `macro.draw_shape`；一次性 `visual-hull`/`loft` 归位 L4 创作期命令。支持编译期 `GenCapMask` AOT 死核树摇（§2.5） |
| **算子** | **`Solve`** *(D15/D18/D23/D37/D45)* | 原生 `Vec3` 纯保拓扑帧内迭代几何不动点投影（D3/D37/D45）：`LineCore.pos = Solve(rest_geometry, targets, pins, limits)`（`reads: [rest_geometry, targets] -> writes: [LineCore.pos]`），用于无向笛卡尔 `constraint`（`Pin < Driven < Free`、静止段长、转角限位、双向重合共享）。上游位置驱动器一律写显式 **`Solve.targets`** 槽位，使 **`Solve` 成为受约束 `LineCore.pos` 的唯一独占写者**，零 RMW 例外地守住 D23 单写者纪律 |
| **算子** | **`Fold`** *(D15/D21/D27/D28/D33/D35/D37/D41/D42)* | 跨帧因果步进——因果态按算子实体分片至 `CausalStore = BTreeMap<EntityId, SigmaSlot>`（`Discrete` / `VerletChain` / `ParticlePool`），配双时钟核 `FoldKernel::{Discrete(RespondSpec), Integrate(IntegrateSpec)}`，并直接消费独立输入流 **`EventLog`**（D42）：`Discrete`（稀疏事件/边沿唤醒 `respond`，其中 `overlap(A, B)` 碰撞与表面命中测试在经世界累积 `RenderNode.transform` 变换后严格锁定 **2D 投影平面/舞台表面求交**，D11/D37/D41）为唯一允许发射纯数据 `Effects[]`（含消费 `Audio` `AssetRef` 的 `audio.play`）的出口；`Integrate`（240Hz 辛网格 `k · Δ_sim` 步进 `simulate` Verlet 链与显式种子 `particles` 纯质点 `ParticleDynamicsSoA`）纯数值演化、零 `Effects[]` 且折叠期零 `DerivedPaths` 构造，粒子几何仅在目标 `t` 的 `Slice` 阶段惰性物化（§2.2） |
| **输入流** | **`EventLog`** *(D10/D28/D35/D42)* | 从 `LineCore` 中剥离出来的独立只追加可逆离散事件流 `[(tick: i64, seq: u32, Event)]`（D42）：天然允许同 `tick` 多条按 `(tick, seq)` 确定性定序且无需插值核；经可逆 L4 命令（`event.fire`、`event.delete`、`event.clear`）写入、按 D35 因果连通分量做 `--no-save` 滚动地平线压缩、由 `query(kind="events")` 读取，并按需只读投影为 `gesture/<target>` 阶跃（im=3）相位轨 |
| **边界** | **`AssetRef { uri, kind }`** *(D27/D31/D39)* | 唯一非实体全局只读边界：外部或尾部 `--BLOBS--` 载荷严格按 `AssetKind` 分流——`Bitmap`/`Video` → `Paint` 内 `FillSource::Media(AssetRef)`；`Font` → `GenKernel::TextOutline`（唯一允许消费 `Font` 的算子，D39）；`Audio` → `Fold`（`audio.play`）或 `Map`（永不进入 `RenderNode` 与渲染树） |

- **统一寻址(D18/D33/D34)**：`(EntityId, Component, FieldPath?, u?)` — 零数组下标槽、零 `Anchor` 实体提升、静态 `EntityId` 闭合（`Map`/`Solve`/`RenderContent::Intervals` 禁止寻址 `DerivedPaths` 内部）。跨线共享显式表达为 `Map`（主从恒等）或 `Solve`（双向重合）。

### 2.1 `RenderNode` 正交和类型、校验规则与 v2 线 Schema（D34 / D41）

```rust
pub struct RenderNode {
    pub content: RenderContent,
    pub transform: Transform, // 仿射/刚体 Vec3 坐标系（默认 Transform::IDENTITY；按 M_world = M_parent * M_local 复合，D41）
    pub order: i64,
    pub clip: Option<EntityId>,
    pub visible: bool,
    pub opacity: f32,
    pub blend: BlendMode,
}

pub enum RenderContent {
    Scope     { children: Vec<EntityId> }, // 纯作用域容器；严禁自身携带几何路径
    Intervals { intervals: Vec<CurveInterval>, fill_rule: FillRule, paint: PaintSource },
    Derived   { producer: EntityId, fill_rule: FillRule, paint: PaintSource },
}

pub enum PaintSource {
    SelfPaint,        // 显式读取 (self, Paint)；缺失则在 validate 阶段显式报错
    Shared(EntityId), // 引用共享实体上的 Paint 组件
    ClipOnly,         // 显式声明为纯几何裁剪遮罩
}
```

- **三条架构边界公理（D34 / D41）**：① **容器与自身绘制严格分离**：`Scope` 严禁携带 `intervals` 或 `derived`；若需“带背景框的容器”，通过 `Scope` + 首子节点背景 `Intervals` + **唯一一条**以 `BoxXform { rest_box, curr_box }` 驱动 `(scope_id, RenderNode, transform)` 的 `Map` 组合实现。② **仿射坐标系与非刚性拓扑形变正交分离（D41）**：`RenderNode.transform` 仅承担仿射/相似坐标系复合（$O(1)$ 移动整棵子树，不改后代 `LineCore` 节点、不重算上游 `Gen`），非刚性形变（`LbsDeform`、逐点波浪）留在 `Map` 中，与祖先 `RenderNode.transform` 正交复合且零 D23 单写者冲突。③ **显式校验（消灭隐式遮罩降级）**：`validate` 对 `PaintSource::SelfPaint` 缺失 `(self, Paint)` 显式报错（不再静默降级为遮罩），校验 `Shared(id)` 指向合法 `Paint` 实体、`Scope.children` 无环，以及 `Derived.producer` 为有效 `DerivedPaths` 生产者（`ClipOnly` 显式标记纯几何裁剪遮罩）。
- **v2 `.mo2d` JSON 线编解码**：采用显式判别式 `"kind": "scope" | "intervals" | "derived"`、可选 `"transform"`（内存中默认恒等矩阵，D25/D41）与显式 `"paint": "self" | { "shared": "<EntityId>" } | "clipOnly"` 序列化，同时在编解码层兼容旧版 v1 / D34 前扁平格式：

```jsonc
{ "kind": "scope",     "children": ["bg_rect", "arm"], "transform": { "t": [0, 0, 0] }, "order": 0, "clip": "mask_a", "visible": true, "opacity": 1.0, "blend": "normal" }
{ "kind": "intervals", "intervals": [{"curve": "c1", "from": 0, "to": 4294967296, "dir": 1}], "fillRule": "evenOdd", "paint": "self", "order": 1 }
{ "kind": "derived",   "producer": "bool_gen", "fillRule": "nonZero", "paint": {"shared": "ink_paint"}, "order": 2 }
{ "kind": "intervals", "intervals": [{"curve": "mask_c", "from": 0, "to": 4294967296, "dir": 1}], "fillRule": "evenOdd", "paint": "clipOnly", "order": 0 }
```

### 2.2 `Fold` 因果分片与双时钟内核（D35）

```rust
pub type CausalStore = BTreeMap<EntityId, SigmaSlot>;

pub enum SigmaSlot {
    /// 离散状态槽（极小体量，按事件/边沿跃迁打快照，近 O(1) 回退）
    Discrete {
        channel_value: Scalar,
        entered_at: Tick,
        overlapping: BTreeSet<(EntityId, EntityId)>,
    },
    /// 240Hz Verlet 链式物理动力学槽（定长节点位置/前步位置）
    VerletChain(VerletChainState),
    /// 240Hz 粒子纯质点动力学池（仅存 pos/vel/age/seed 数值 SoA，不含渲染路径几何）
    ParticlePool(ParticleDynamicsSoA),
}

pub enum FoldKernel {
    /// 稀疏事件/边沿唤醒（原 respond）：唯一允许产出外部纯数据 Effects[] 的出口
    Discrete(RespondSpec),
    /// 固定 240Hz 辛网格 (k · Δ_sim) 步进（原 simulate / particles）：纯数值演化、零 Effects[]
    Integrate(IntegrateSpec),
}
```

- **三条架构边界公理（D35）**：
  1. **按连通分量独立失效与快照**：`EvalCursor` `(tick, σ_e)` 检查点、事件撤销失效（`tick ≥ t_e`）与 `--no-save` 滚动地平线压缩一律按 `Fold` 实体的因果连通分量独立结算；修改 UI 事件绝不作废无依赖边的物理/粒子检查点，查询 `Slice(doc, CausalStore, t, Cone(Q))` 仅折叠 `Cone(Q)` 内的 `Fold` 槽位。
  2. **按依赖边按需 `overlap` 跨时钟锁步**：仅当 `FoldKernel::Discrete` 显式订阅了上游含 `Integrate` 实体的 `overlap(A, B)` 时，才在 240Hz 子步对最小锥 `Cone({A, B})` 锁步采样；无跨时钟连线的 `Integrate` 算子可异步批处理或经 AOT `--target wgsl` 降维至 GPU Compute。
  3. **折叠只演进动力学状态，切片才物化几何**：`Fold(0 → t)` 历史步进期仅推进数值 `ParticleDynamicsSoA`（零中间子步 `DerivedPaths` 路径构造）；非寻址 `particles` `DerivedPaths` 几何仅在目标时刻 `t` 的 `Slice` 阶段从存活 `SigmaSlot::ParticlePool` 经无状态纯投影惰性物化并喂给 `RenderContent::Derived`。

### 2.3 坍缩后的 `Map`（`PureExpr`）、L1 规范化与 L3 `Paint` 采样边界（D36 / D40 / D41 / D42 / D44 / D46）

```rust
pub struct Map {
    pub target: Addr,    // 严格遵守 D23/D45 单写者；可靶向无约束 LineCore.pos、Solve.targets、属性、RenderNode.transform 或整列（self.rest_pos/self.u）
    pub expr: PureExpr,  // 无权限纯表达式；写入/编译期经 L1 无损代数规范化；静态遍历提取完整读集
}

/// `PureExpr` 仅保留 3 个不可约数学内置原语（外加基础算术/三角/向量/插值/`select` 与 `self.rest_pos`/`self.u`）：
pub enum Intrinsic {
    Sample { manifold_id: EntityId, u_expr: Box<PureExpr> },                   // 统一 `track`（u = tick）、数值梯度与任意 1D LUT
    BoxXform { rest_box: EntityId, curr_box: EntityId },                       // 4 点相似/仿射 `transformBox` -> `Transform` (D41)
    LbsDeform { rest_bones: EntityId, curr_bones: EntityId, falloff: f32, pos: Box<PureExpr> }, // 确定性衰减 `bind` 线性混合蒙皮 (D42)
}
```

- **第一性原理切分（D36 / D40 / D41 / D42 / D44 / D46）**：
  1. **L3 渲染期采样与拓扑不变媒体 UV 归 `Paint`（D36 / D42 / D44）**：1D 画笔剖面（`width_profile: Option<EntityId>`、`color_profile: Option<EntityId>`）与面填充渐变 `FillSource::Gradient { kind, axis, ramp }`（`kind ∈ {Linear, Radial}`、`axis` 为 2 节点 `Manifold<Space, Vec3>`、`ramp` 为 `Manifold<Space, Color>`）移出 DAG `Map`，作为 `Paint` 组件持有的只读 `LineCore` 流形引用在 L3 光栅化/描边细分期连续采样（`width_profile`/`color_profile` 按曲线归一化跨度进度 `t ∈ [0, 1]` 线性映射至 `[u_min, u_max]` 求值，增删几何节点零扭曲；`inval.rs` 同时从 `axis`、`ramp` 与剖面建立 `LineCore → RenderNode` 渲染标脏边）。在 **D42/D44** 下，`FillSource::Media(AssetRef)` 默认 UV 由静止包围盒经静坐标仿射/框投影单调得出（零 `Node.uv` 下标脆弱性；显式 B5 位图变形网格统一使用 `Manifold<Space, Vec3> (z=0)`，零 `Vec2` 例外）。
  2. **DAG `Map` 坍缩为单一 `PureExpr` + 3 纯化原语 + L1 规范化（D36 / D40 / D41 / D42）**：废除内核 `Map` 内部领域枚举分支（不再区分 `share`/`propagate`/`oscillate`/`track`/`gradient`/`bind`/`transformBox` 与 C1 自定义算子），消灭 AOT 两套并行降维路径；在 **D41** 下，`BoxXform { rest_box, curr_box }` 去掉 `pos` 参数，直接产出 `Transform` 写入 `(scope_or_node_id, RenderNode, transform)`，实现 $O(1)$ 子树刚性/仿射运动且零改动子孙 `LineCore` 节点；在 **D42** 下，`LbsDeform` 去掉三组件 ECS 中不存在的幽灵 `weights: EntityId`，改由 `(rest_bones, pos, falloff)` 确定性算出权重（对齐 CPU Oracle `eval.rs` 平滑衰减，手工绘制权重仅保留为算子 spec 内可选稀疏逐点覆写数组）。持久化/校验或降维求值/AOT 前，**L1 执行确定性无损代数规范化遍**（`1.0 * x -> x`、`x + 0.0 -> x`、`lerp(a, b, 0.0) -> a` 与常量折叠）；读集由 `PureExpr` 静态遍历提取，整列目标借只读 `self.rest_pos`/`self.u` 支撑逐点 SIMD 与 WGSL Compute 并行。
  3. **旧领域名词降级为 L4 创作宏与 D40/D43/D46 双向透镜语义不变性**：`track`、`oscillate`、`propagate`、`share`、`bind`、`transformBox` 降级为 L4 命令层（`tx { intent, cmds }`）与 AI 词表的声明式创作宏，写入时确定性展开为标准 `Map { target, expr }`；双向透镜**废除脆性外层 AST 模板匹配**，改为由 `PureExpr` 静态读集与 `Sample`/`BoxXform`/`LbsDeform` 原语引用直接投影源流形控件（D40），并在舞台拖拽时严格按 **D43/D46 有限规范仿射范式**执行精确闭式反演或诚实只读锁定+跳线（严防 L1/L4 滑向 CAS，§3）。

### 2.4 `order`、`transform` 与 `z` 正交契约与 L2 维度锁定（D37 / D41）

在不向渲染管线加入任何模式开关（`is_3d` / `depthMode`）的前提下，**D37** + **D41** 确立 `RenderNode.order`、`RenderNode.transform` 与 `Vec3.z` 的 2.5D 交互及 L2 算子维度下限：

1. **单规则硬件原语（`RenderNode.order` 前序提交 + `DepthFunc::LessEqual` (`<=`) + `RenderNode.transform`）**：
   - 渲染管线**不区分**“2D 模式”与“3D 模式”，**零 `is_3d` / `depthMode` 模式开关**。图元沿渲染树继承累积仿射变换矩阵 $M_{\text{world}} = M_{\text{parent}} \cdot M_{\text{local}}$（D41），无条件按 `RenderNode.order` 确定性前序遍历序提交，并固定采用 **`DepthFunc::LessEqual` (`<=`)** 深度测试：
     - **纯 2D（`z ≡ 0`）**：所有图元深度相等（`0 <= 0` 恒为真），后提交者（更大 `order`）自动覆盖先提交者——100% 退化为经典 2D 画师序。
     - **2.5D 共面（`z₁ == z₂`）**：`LessEqual` 天然由 `RenderNode.order` 打破深度平局，零额外排序键并根治共面 Z-fighting。
     - **真 3D 遮挡（`z₁ ≠ z₂`）**：物理更近的像素写入更小深度并遮挡更远像素——100% 兼容 D6 与 `a1_scene3d_static_frozen`。
   - **半透明与混合图元（`opacity < 1.0` 或 `blend ≠ Normal`）**：关闭 `DepthWrite`、保持 `DepthTest = LessEqual`（受更近不透明 `z` 剔除），并严格按 `RenderNode.order` 前序遍历序混合——绝不引入非确定性 OIT 或动态拆面。
2. **`Scope` 合成隔离屏障（对齐 W3C Stacking Context）**：
   - **默认 `Scope`**（`opacity == 1.0 && blend == Normal && clip == None`）：纯逻辑分组（同时按 D41 向下乘法传递 `RenderNode.transform`），子节点直接参与全局 `(z, order)` 深度测试与提交。
   - **非默认 `Scope`**（`opacity < 1.0`、`blend ≠ Normal` 或 `clip.is_some()`）：自动构成**离屏拍平隔离屏障（Isolation Barrier）**——其子树在隔离缓冲内先结算 `(z, order)` 并拍平为单个 2D 图层，再按 `Scope` 自身 `order` 合成回父级，消除跨容器 3D 穿插歧义。
3. **L2 算子维度锁定（守住 D11 纯 2D 下限）**：
   - **`Map` 与 `Solve`**：保持原生 `Vec3` 运算（守住 D3/D6 透视卡片、无弦缩骨骼、`RenderNode.transform`、`box_xform` 与 `lbs_deform`）。
   - **`Gen`**（2D 布尔 / 描边展开 / 轮廓派生）：求值域严格锁定在**施加 `RenderNode.transform` 之前的局部 2D XY 平面**（输入先投影至 XY、忽略 `z` 差异），永不引入 3D CSG；父级 `Scope.transform` 整体移动生成的 `Derived` 子树时零触发 `Gen` 重算（D41）。
   - **`Fold`**（`overlap(A, B)` 碰撞与表面命中测试）：对经世界累积 `RenderNode.transform` 变换后投影至 XY 的几何严格定义为 **2D 投影平面 / 舞台表面求交**（闭合区域 2D 奇偶包含 + 描边半径检测，D37/D41），永不引入 3D 体积碰撞。

### 2.5 坍缩后的 `Gen`（3 类不可约 2D 拓扑核）与 AOT 静态树摇（D39）

与 D36 将 `Map` 收敛为单一 `PureExpr` + 3 原语对称，**D39** 严守 `3 组件 + 4 算子 + 1 边界` 零增长，将 `Gen` 坍缩为封闭的 3 变体局部 2D XY 拓扑核枚举：

```rust
pub struct Gen {
    pub kind: GenKernel, // 产出瞬态非寻址 DerivedPaths { producer: self_id, paths } (D33)
}

pub enum GenKernel {
    /// 1. 2D 布尔裁剪核：求交/裁剪在求值期动态产生新交点与闭合环
    Bool2D {
        op: BoolOp,
        subjects: Vec<GeomSource>,
        clips: Vec<GeomSource>,
        fill_rule: FillRule,
    },
    /// 2. 2D 轮廓偏置与描边展开核：斜接裁剪、自交消除与内外环分裂
    Offset2D {
        source: GeomSource,
        distance: f32,
        width_profile: Option<EntityId>, // 可选只读 1D Manifold<Space, Scalar>，按归一化 t ∈ [0, 1] -> [u_min, u_max] 采样 (D44)
        join: LineJoin,
        cap: LineCap,
        miter_limit: f32,
    },
    /// 3. 字形轮廓提取核：唯一允许消费 AssetKind::Font (AssetRef) 的算子
    TextOutline {
        font: AssetRef,
        text: TextSource,
        size: f32,
        tracking: f32,
        align: TextAlign,
    },
}

pub enum GeomSource {
    Intervals(Vec<ManifoldInterval>), // 来自 LineCore 的有向静态区间
    Derived(EntityId),                // 上游 Gen 生产者产出的整块 DerivedPaths（支持串联 Gen）
}
```

- **第一性原理三刀切分（D39）**：
  1. **按“帧内拓扑可变性”划界（参数化图形与一次性重拓扑退出 `Gen`）**：`Gen` 仅用于输入流形/参数连续变化迫使 L2 求值期动态增删闭合子路径或节点拓扑的场景（无法映射到固定 `(LineId, u)` 主键）。参数化基础图形（4 段 kappa 贝塞尔圆/椭圆、4/8 节点矩形/圆角矩形、正多边形、星形、网格）在构造期拓扑确定——**严禁塞入 `Gen`**——全部归位 **D38 L4 `macro.draw_shape`**（经确定性 ID 幂等 `Upsert` 直接展开为可节点级寻址的原生 `LineCore + Paint + RenderNode`，可选配 `Map { target, expr: PureExpr }` 做参数联动，让用户和 AI 无需“先烘焙再微调一个星角”即可直接拖拽单个节点，并自动白嫖 `Map` SIMD 与 `--target wgsl` GPU 并行）；一次性创作期重拓扑（`visual-hull` 轮廓壳与静态 `loft`）同样退出逐帧 L2 `Gen`，归位 **L4 创作期命令/工具链**直接生成普通 `LineCore` 实体。
  2. **封闭 3 类不可约 2D XY 拓扑核与串联 `GeomSource`**：求值域严格锁定局部 2D XY 平面（D11/D37，零 3D CSG）；统一输入 `GeomSource` 支持串联 `TextOutline → Offset2D → Bool2D` 管线，输出经 `RenderContent::Derived { producer, fill_rule, paint }` 直接渲染，或经显式 L4 `bake` 命令烘焙为普通 `LineCore`。
  3. **编译期 `GenCapMask` 与 AOT 死核树摇**：因 `GenKernel` 为封闭 3 变体枚举（零图灵完备脚本、零动态反射），AOT 编译器静态扫描 DAG 推导出 **`GenCapMask ⊆ {BOOL_2D, OFFSET_2D, TEXT_OUTLINE}`**——纯关键帧/骨骼/物理角色动画（`GenCapMask == ∅`）在 `--target wasm` 下 **100% 树摇裁剪**多边形裁剪器、偏置核与 TTF/OTF 字体解析器，未用 `TextOutline` 时零链接字体解析代码；`--target svg` 则由 CPU Oracle 在编译期求值并直接烘焙为 `<path d="...">`（0 运行时体积）。`Query ECS` 虚拟视图 `mo2d/operator/Gen`（D19）直接暴露 3 类封闭 `GenKernel` Schema 及其 `GenCapMask` 静态链接标签，零漂移。

## 3. 双一等用户界面

| 用户 | 界面 | 原语与操作 |
|---|---|---|
| **人类** | **2D 舞台 + 双向透镜(`Bidirectional Lens`)** *(D8/D14/D17/D36/D40/D43/D46)* | `lens_mask = None` 纯净渲染文档几何与显式舞台控件；`lens_mask = Inspect(...)` 按需投影 0D 端口/开关、1D 滑块/序线、2D 色盘/向量盘、文字胶囊、算子连线与来自 `EventLog` 的只读 `gesture/*` 相位轨（D42）。**渲染同构 + 交互直出命令(D29/D30/D32)**：渲染端仅经单一图元管线降维为瞬态 `LineCore + RenderNode + Paint` 图元（配只读 `LensTarget`），不入真值；交互端在 L4 直接发出普通 `Command` / `tx` 事务，零写回 `Map`。**语义不变性与有限规范仿射反演(D40/D43/D46)**：舞台透镜废除脆性外层 AST 形状匹配，仅由 `PureExpr` 静态读集与内置原语引用驱动（`Sample` 时间域 `Manifold<Time, T>` → 无论外层缩放/偏移或 D23 多源合成均无条件投影其时间轴与关键帧节点子轨透镜；`BoxXform { curr_box: B }` → 直接投影 `node.set(B)` 变换框手柄；`LbsDeform { curr_bones: S }` → 直接投影 `node.set(S)` 骨架手柄）；舞台拖拽 `Map` 驱动目标触发逆向打关键帧（`node.set { atTick }` / `knot.upsert`）时，L4 经 L1 规范化并在当前 `tick` 冻结不可写子表达式，仅匹配针对**唯一一条可写 `Sample { manifold_id: M, u_expr }`** 的**有限规范仿射结构范式**（`sample(M, u)` 或顶层 `a * sample(M, u) + b` / `sample(M, u) * a + b` 且 $|a| > \varepsilon$、`a, b` 语法零其他可写 `Sample`），一步直接发出精确闭式反解 `knot.upsert(M, u = u_eval, val = (y' - b)/a)`；一切落在有限范式之外的表达式（非线性、奇异点、多源耦合或未展开复杂形式——严防滑向 CAS，D46）诚实锁定为**只读态 + 指向源轨的跳转连线**。**5 个操作**：`draw`、`drag`、`connect`、`scrub`、`tap` |
| **AI** | **命令协议 + `Query ECS`** *(D2/D13/D19/D38/D39)* | 经版本化 JSON 命令写入（`MCP apply/list/screenshot`、原子事务 `tx { intent, cmds }` 将 L4 无状态声明式语义宏——§3.1——确定性展开为标准 `LineCore`/`RenderNode`/`Paint`/`Map`/`Solve`/`Fold` 与 `EventLog` 原子命令，D36/D38/D39/D42）；直接查询活实体、`EventLog`（`query(kind="events")`）与编译期静态 Rust Schema（含 `mo2d/macro/*` 及暴露 3 类封闭 `GenKernel` 与 `GenCapMask` 静态链接标签的 `mo2d/operator/Gen`，D19/D39）映射的**虚拟只读 `mo2d/*` 视图**（零启动回放） |

### 3.1 L4 声明式无状态语义宏与协议边界（D38）

真值层严守**内核原语零增长**（`3 组件 + 4 算子 + 1 边界` 不变）。**L4 语义宏**严格定位于 L4 编译期无状态纯展开函数：

```text
Macro(intent_args, read_only_snapshot) -> tx { intent, cmds: [Atomic_L1_Cmds] }
```

1. **“只展开、不落盘”的零污染铁律**：宏在进入 L1 真值层前瞬间确定性展开为原子 L1 命令并自我湮灭——L1（`LineCore`/`RenderNode`/`Paint`）、L2（`Map`/`Gen`/`Solve`/`Fold`）、L3 单管线渲染器、AOT（`--target svg/wgsl/wasm`）与 `.mo2d` 落盘文件中**绝不存在**“宏实体”、宏组件或隐藏宏标记。单次调用固定展开为一个 `tx` 原子事务（`validate` 全成或全败、Undo/Redo 按单一 `tx` 原子回滚）；辅助实体按显式根 ID 确定性拼接（`<root_id>/box`、`<root_id>/bg`、`<target_id>/track_<field>`，对齐 C5，零随机数）；配合 **D40/D43 源流形本体投影**（基于 `PureExpr` 静态读集与 `Sample`/`BoxXform`/`LbsDeform` 引用 + 精确闭式仿射反演 / 只读锁定跳线），人类舞台控件永不依赖脆性外层 AST 模板；人类舞台复合手势与 AI MCP 调用共用同一套 L4 展开器（守住 A6/D8/D32 100% 同构）。
2. **4 类最小正交宏基（按“AI 易错不变量”划界）**：仅当单次创作意图同时跨越 `≥ 3` 个实体/组件配对或涉及连续三角几何与大整数 `u = k * 2^32` / `Tick`（`254,016,000,000 / 秒`）换算时设立：
   - `macro.draw_shape` / `macro.framed_scope`：统一承接一切参数化基础图形（4 段 kappa 圆/椭圆、4/8 节点矩形/圆角矩形、正多边形、星形、网格——严禁塞入 `Gen`，D39），精确计算定点 `u = k * 2^32` 节点与贝塞尔切线，经幂等 Upsert 一次性配齐可节点级寻址的 `LineCore + Paint + RenderNode`（可选配 `Map { target, expr }` 参数联动）或 `Scope + bg Intervals + 4 点框 + 唯一一条将 BoxXform { rest_box, curr_box } 写向 (scope_id, RenderNode, transform) 的 Map`（D34/D41）。
   - `macro.rig_chain`：将极坐标 `(root_pos, [(len, angle_deg, limits?)])` 精确展开为笛卡尔 `LineCore` + `Solve(constraint)` 刚性段长/转角限位/分叉重合 + 带确定性 `falloff` 的 `Map(lbs_deform)`（D42）。
   - `macro.animate` / `macro.oscillate` / `macro.propagate`：秒/拍换算为 D7 `Tick`、生活感觉词（`bounce`/`crisp`/`heavy` 等）查表展开 `CubicBezier`，自动建时间域 `Manifold<Time, T>` + `Map { target, expr }`（若目标已有写者，支持显式 `Add | Lerp` 合成策略合并进同一表达式，严守 D23 单写者纪律）。
   - `macro.on_interact`：将 `trigger(tap|hold|overlap) + guard + motion_keys + effect` 一次性展开为 `FoldKernel::Discrete` 状态槽、左极限因果守卫、局部相对时钟 `tick - entered_at` 轨道与纯数据 `Effects[]`（D35）。
3. **D19 自描述、幂等 Upsert 调和与透明回执**：静态宏参数 Schema 与展开契约直接暴露在 `Query ECS` 的 `mo2d/macro/*` 虚拟只读视图下（零运行时实体、零漂移）；重复调用按确定性派生 ID 执行 **Upsert-by-deterministic-ID**（宏管拓扑存在与连线、用户/后续命令管数值，绝不暴力删重建破坏下游引用）；MCP `apply` 透明回传展开后 `tx` 摘要与确定性派生 `EntityId` 映射表（如 `{ scope, box, bg }`），方便直接做外科手术级原子微调。

## 4. 编译、执行与副作用(AOT + Effect-as-Data)

1. **创作期预览与黄金基准**：零依赖 Rust **CPU Oracle** 直接对统一 `PureExpr`（`Map` + 3 原语 `sample`/`box_xform`/`lbs_deform`）、`Gen` 3 类 2D 拓扑核（`Bool2D`/`Offset2D`/`TextOutline`）、`RenderNode.transform` 层次及 `Solve`/`Fold(EventLog)` 零延迟求值（`demo/frozen.json` 字节确定性门禁）。
2. **AOT 多目标降维编译(`mo2d compile`, D20/D31/D33/D35/D36/D39)**：`.mo2d` 是静态类型数据流图，全部 `Map` 体统一为无权限 **`PureExpr`**（零指针、零 IO、零无界循环 → **无需二级 Wasm 沙箱**且统一单条降维路径），全部 `Gen` 统一为封闭 3 变体 **`GenKernel`** 并在编译期推导静态能力掩码 **`GenCapMask ⊆ {BOOL_2D, OFFSET_2D, TEXT_OUTLINE}`**（D39）。AOT 编译器直接降维输出零通用运行时产物：`--target svg`（在编译期由 CPU Oracle 预先求值 `Gen` 并直接烘焙为标准 `<path d="...">`，0 运行时体积）、`--target wgsl`（将基于 `self.rest_pos`/`self.u` 的 `Map` `PureExpr` 与无跨时钟耦合的 `FoldKernel::Integrate` 物理/粒子动力学直接降维进静态 SoA 缓冲上的着色器，同时 `Paint` 在 L3 采样只读剖面/渐变 `LineCore` 与静坐标 `Media` UV；变长 `Gen` 与 `Slice` 粒子投影留于 CPU Oracle、`--target wasm`/`--target svg` 或 GPU pre-pass 输出 `DerivedPaths`）、`--target wasm`（独立自包含 `FoldKernel` 状态机/积分核 + **仅按 `GenCapMask` 按需静态链接**的 `Gen` 核——`GenCapMask == ∅` 时 100% 树摇裁剪布尔裁剪器、偏置核与 TTF/OTF 字体解析器）。
3. **现实副作用(D21/D35/D42)**：仅 `FoldKernel::Discrete` 发射纯数据 `Effects[]` 意图（`FoldKernel::Integrate` 零 `Effects[]`）；外部 **Host Effect Handler**（浏览器 JS、原生宿主，或回放时的 Mock/Log Handler）按白名单执行真实 IO，并将异步结果作为条目写回文档 **`EventLog`**（`[(tick, seq, Event)]`）。

> **当前实现状态**：v1 引擎（`engine/src/model.rs`）基于扁平 `Line`/`Node`/`RelationKind`/`Document.events` 已通过全部 47+ 测试与冻结门，并已率先落地 D25 实参 `Node.u: i64` 与线编解码层隔离、D26 `ManifoldDomain` / `SegmentKernel` 查询投影、D27 `AssetRef` / `paintRef` / `style.set` 与 `query(kind="assets")`、D28 `StrictRenderBindOnly`、D30 统一 `RenderNode` + 正交 `Paint` ECS 投影（`Document::{render_nodes, paint_component}`, `D15Role::StructuralRenderNode`, `query(kind="renderNodes")` 与三组件虚拟 Schema `LineCore`/`RenderNode`/`Paint`，退役 `PaintBinding`）、D31 `Map`/`Gen` 拆分（`D15Role::OperatorGen`、`D15Role::{is_aot_inlinable, preserves_topology}`、`AssetKind::primary_consumer`、`query(kind="relations")` 可内联标志与四算子虚拟 Schema `Map`/`Gen`/`Solve`/`Fold`）、D32 透镜渲染单管线同构与 L4 交互直出命令（`render.rs` `LensOverlay`/`LensTarget`、`command.rs` `LensGesture`/`command_from_lens_gesture`），以及 D33 非寻址 `DerivedPaths` 寻址闭合（`DerivedPath`/`DerivedPaths`、`RenderNode.derived`、`D15Role::{can_emit_derived_paths, output_kind}`、`EvalFrame.derived_streams`、`validate.rs` D33 寻址闭合校验、`query(kind="derivedStreams")` 与 `mo2d/stream/DerivedPaths` + `mo2d/validator/static-addressing` 虚拟 Schema）；**D34**（`RenderContent` 互斥枚举与显式 `PaintSource` 正交分解及 `SelfPaint` 显式报错校验）、**D35**（`CausalStore`/`SigmaSlot`/`FoldKernel` 按实体因果分片、按连通分量独立检查点、按需 `overlap` 锁步与粒子 `DerivedPaths` 在 `Slice` 阶段惰性物化）、**D36**（`Paint` 持有 L3 只读剖面 `width_profile`/`color_profile` 与渐变、`Map` 坍缩为单一 `PureExpr` + 3 内置原语 `sample`/`box_xform`/`lbs_deform` 及 L4 创作宏展开）、**D37**（零 `is_3d`/`depthMode` 开关 `RenderNode.order` 前序 + `DepthFunc::LessEqual`、非默认 `Scope` 离屏拍平屏障及 `Gen`/`Fold` 2D 锁定 vs `Map`/`Solve` 原生 `Vec3`）、**D38**（`Macro -> tx { intent, cmds }` L4 声明式无状态语义宏只展开不落盘、4 类最小正交基、`mo2d/macro/*` D19 虚拟视图与幂等 Upsert 调和）、**D39**（`Gen` 坍缩为 3 类不可约局部 2D XY 拓扑核 `Bool2D`/`Offset2D`/`TextOutline` 与 `GeomSource::{Intervals, Derived}`、参数化基础图形归位 L4 `macro.draw_shape`、`visual-hull`/`loft` 归位 L4 创作期命令及编译期 `GenCapMask` AOT 死核树摇）、**D40/D43/D46**（双向透镜语义不变性——基于 `PureExpr` 静态读集与 `Sample`/`BoxXform`/`LbsDeform` 引用的源流形本体投影废除脆性外层 AST 匹配、L4 仅在针对唯一可写 `Sample` 轨的有限规范仿射结构范式上执行精确闭式反演 `s' = (y' - b)/a`、其余一律退化为只读+跳线以杜绝 CAS 化，以及 L1 写入/编译期无损代数规范化遍）、**D41**（`RenderNode.transform: Transform` 正交分离仿射坐标系组合与 `Map`/`LbsDeform` 非刚性形变，且 `BoxXform { rest_box, curr_box } -> Transform`）、**D42**（从 `LineCore` 分离 `EventLog`、`LbsDeform` 去幽灵 `weights` 改用确定性 `falloff: f32` 与静坐标 `Media` UV 拓扑不变性）、**D44**（补全 `FillSource::Gradient { kind, axis, ramp }`、正交拆分 `CurveKernel`/`ChannelKernel` + 归一化 `t ∈ [0,1]` → `[u_min, u_max]` 剖面采样，以及 B5 网格收口至 `Manifold<Space, Vec3> (z=0)` 零 `Vec2`）与 **D45**（显式 `Solve.targets` 使 `Solve` 成为受约束 `LineCore.pos` 唯一写者以实现零例外 D23 单写者）已设计定案（`tx { intent, cmds }` 原子事务信封、生活词映射表与 `Document.events` 列表模型已就绪，`mo2d/macro/*`、`mo2d/operator/Gen` 3 核 Schema 升级、`GenCapMask` AOT 树摇、`RenderNode.transform`、L1 `PureExpr` 代数规范化、L4 宏展开器、纯 `Solve.targets` 与 D40/D43/D46 透镜引擎随 Phase C AI 界面层及 v2/ECS 与 AOT 后端一并落地；现有 CPU Oracle 与 wgpu `z-buffer` 基础 3D 门 `a1_scene3d_static_frozen` 保持兼容，`LessEqual` 共面破平局细节、非默认 `Scope` 拍平、v1 `RelationKind` 枚举、v1 `constraint` 后置覆写、扁平 D30/D33 `RenderNode` 与单包 `CausalState` 待随 v1 → v2/ECS 重构收口）；D10 与 D12–D46 定义了目标 v2/ECS 架构及确定性 v1 → v2 迁移路径（v2/ECS 中退役独立写时拷贝 `Style` 模板）。

[^decisions-doc]: 本 bundle:decisions.zh-CN.md——架构决策注册表(D1–D46)。
[^architecture-doc]: 本 bundle:architecture.zh-CN.md——分层、AOT 降维、虚拟 Query ECS 与存储格式。
[^relations-doc]: 本 bundle:relations.zh-CN.md——统一寻址、结构绑定与计算算子。
[^line-model-doc]: 本 bundle:line-model.zh-CN.md——`LineCore` (`Manifold<Domain, T>`) 与正交 ECS 组件。
[^line-projection-doc]: 本 bundle:line-projection.zh-CN.md——双向透镜与显式 `lens_mask`。
