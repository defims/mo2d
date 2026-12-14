---
type: Reference
title: "架构决策注册表(D1–D33)"
description: mo2d 全项目唯一冻结架构决策索引——D1–D33 按语义分组并逐项标注落地状态,含 D14(1D 流形真值 + 双向透镜视图)、D15(渲染树 + 计算算子)、D16(废除三级属性回退模型、改用正交 ECS 组件)、D17(显式 lens_mask 渲染参数)、D18(废除 Anchor 实体提升,统一 `(LineId, u)` 寻址与显式 `Map`/`Solve` 共享)、D19(将 D13 命令式运行时自举降维为静态 Schema 虚拟 Query ECS 视图)、D20(AOT 多目标编译与无沙箱 Pure Expr AST)、D21(现实副作用的 Effect-as-Data 纯核+宿主处理器模型)、D22(类型化 1D 流形 `Manifold<Domain, T>`)、D23(纯化 `Map`/`Solve` 边界——闭式蒙皮 `bind` 与多源合成归入 `Map`)、D24(解耦渲染作用域 `Group` 与叶子图元 `RenderBind`)、D25(严格分离内存真值模型与线编解码层)、D26(统一流形段插值核 `SegmentKernel<T>` 并剥离仅渲染段可见性与跨区 `closed`)、D27(分离全局非视觉 `AssetRef` 边界)、D28(零裸线隐式图形与 `Fold` 输入流形)、D29(透镜同构铁律)、D30(以单一递归 `RenderNode` 统一 `Group` + `RenderBind`,并将 `Paint` 升格为一等正交 ECS 组件、淘汰 `EntityRef<Paint>` 特例)、D31(将 `Map` 沿编译期可内联性一分为二：`Map` 保拓扑纯函数 vs `Gen` 变长拓扑派生)、D32(收窄 D29 交互同构——渲染守单一图元管线,交互在 L4 直出 `Command` 并废除写回 `Map`),以及 D33(明确区分 `Gen` / `Fold(particles)` 输出为非寻址几何流 `DerivedPaths`,闭合静态 `(EntityId, Component, FieldPath?, u?)` 寻址模型)。
tags: [decisions, architecture, registry, d1-d33, ecs, lens, aot, effects, manifold, d30, d31, d32, d33]
status: stable
generated: { by: zcode-agent/gemini-3.1-pro, at: "2026-12-14T15:12:19Z" }
sources:
  - id: mvp-doc
    resource: /mvp.zh-CN.md
    title: "本 bundle:Phase A MVP 归档记录(§8 原出处;2026-12-05 迁出决策)"
  - id: architecture-doc
    resource: /architecture.zh-CN.md
    title: "本 bundle:架构(§2.2.1 自举 ECS、§2.3 Query ECS 只读通道两步落地)"
  - id: roadmap-doc
    resource: /roadmap.zh-CN.md
    title: "本 bundle:路线图(Phase C 依赖行;D11 解散 Phase D)"
  - id: relations-doc
    resource: /relations.zh-CN.md
    title: "本 bundle:关系即函数(§1.0.1 线/图形拆分、§1.2 手势时间线)"
  - id: 3d-doc
    resource: /3d-extension.zh-CN.md
    title: "本 bundle:3D 扩展(预防决策;旋转表示)"
  - id: log-doc
    resource: /log.md
    title: "本 bundle:变更日志(owner 决议会话 2026-11-17 … 2026-12-05)"
---

[English](decisions.md) | **简体中文**

# 架构决策注册表(D1–D33)

本文档是 mo2d 冻结架构决策的**全项目唯一索引**。D1–D13 清单于 2026-12-05 从
[mvp.md](mvp.zh-CN.md) 原先的冻结决策节逐字迁出[^log-doc]:`mvp.md` 现为 Phase A 已完成里程碑归档,不再承载任何
决策;此后新增决策(含全部 Phase C 决议)一律追加于此,绝不写进阶段任务书。被取代的表述、
版本沿革与 owner 决议会话留在 [log.md](log.md)[^log-doc];D13 排期与
[architecture.md](architecture.zh-CN.md) §2.3、[roadmap.md](roadmap.zh-CN.md) 对齐[^architecture-doc][^roadmap-doc]。

**状态图例**:✅ **已落地**——引擎已实现并由门测试钉死;🚧 **重构待做**——设计已采纳,
as-built 引擎仍是旧形态;📋 **设计已定**——决议生效,实现尚未开始。

## 0. 规范表述(owner 逐字)

> 「交互事件其实也是时间线……点击事件的时间长短对应时间线的长短」

(owner 设计会话 2026-11-17;D10 的依据)[^log-doc]

> 「既然3d可以由2d表示和操控，那3d就不用单独支持，而是转为2d支持」

(owner 2026-11-18;D11 的依据)[^log-doc]

## 1. 核心模型与时间(D1 / D3 / D4 / D5 / D7)

| # | 决策 | 状态 | 出处 |
|---|---|---|---|
| D1 | **轨道=线**(节点=关键帧:position=Tick、值=节点级属性;interp=段级属性);track 关系=引用/采样导线 | ✅ 已落地(`a3_track_is_a_line`) | owner 问"轨道线好还是关系好" |
| D3 | 节点 position=**Vec3**(2D 恒 z=0) | ✅ 已落地 | 3D 扩展决议[^3d-doc] |
| D4 | 旋转:**格式=欧拉 xyz 逐分量参数**(写时归一化 (−π,π]);运行时=四元数/矩阵 | 📋 设计已定(预防性格式决议;引擎尚无旋转参数) | owner 问"四元数还是 Vec3"[^3d-doc] |
| D5 | **3 节点闭合线=三角形面**(填充推广) | ✅ 已落地(`a1_tentacle_render_frozen`、`a1_scene3d_static_frozen`) | 3D 扩展决议[^3d-doc] |
| D7 | 时间=**Tick 裸整数**(254,016,000,000/s) | ✅ 已落地(`a3_tick_time_model`) | file-format §2 |

## 2. 协议、渲染与舞台(D2 / D6 / D8 / D9)

| # | 决策 | 状态 | 出处 |
|---|---|---|---|
| D2 | 命令流带**协议版本字段**;补=加新版不改旧版 | ✅ 已落地(v1 命令协议、`a4_*` 门) | P0-2 |
| D6 | 渲染器**即 3D**:z-buffer/透视/背面剔除/平色无光照,2D 同管线 | ✅ 已落地(`a1_scene3d_static_frozen`) | owner 决定基础 3D 直接支持[^3d-doc] |
| D8 | 最小舞台提前为 A6,**五操作**——画 / 拖 / 连 / scrub / **tap**(暂停点按 = 选中检视;播放点按 = 可逆 `event.fire`;`--no-save` = 纯观众播放器宿主;仍零按钮、零面板) | ✅ 已落地(`a6_stage_five_operations_all_commands`、`a6_stage_undo_and_player_no_save_policy`) | owner 决定 B1 提前;第五操作随 C7 与走停分流统一落地(路线图)[^roadmap-doc] |
| D9 | 演示物含闭合吸盘(填充验收物)+ z≠0 静态场景(3D 验收物) | ✅ 已落地(tentacle + scene3d 冻结演示物) | P0-3 / D6 |

## 3. 架构演进(D10–D33)

| # | 决策 | 状态 | 出处 |
|---|---|---|---|
| D10 | **交互事件是时间线**:事件流归约为普通的**可逆输入控制线**(v1:`Document.events`;`event.fire` 可逆撤销,并支持 `event.delete`/`event.clear` 删改清空——清空输入线即重置交互历史,无模态开关);一次手势的相位边沿(悬停/按下/抬起/移出)在视图时刻确定性派生为与动画共用 tick 轴的**纯投影步进泳道(`gesture/<target>`,im=3)**——不落文档、无原子双写、无保留命名空间;手势的时长=按下段的长度(`minHold`/`maxHold` press→release fold 回看)。*引擎重构待做:事件可逆已落地;把 `Document.events` 与物化 `gesture/*` 收束为 ECS 输入流形实体 + 纯透镜投影待做* | 🚧 重构待做(事件可逆已落地;v1 仍序列化 `Document.events` + C8 `gesture/*`) | Owner 设计会话 2026-11-17("交互事件其实也是时间线……点击事件的时间长短对应时间线的长短"——见 §0);2026-12-05 与 2026-12-08 重申(log)[^log-doc] |
| D11 | **3D 永不单独支持——转为 2D 支持**:既然 3D 可以用 2D 表示和操控(投影线/侧影轮廓/转面表;参数线与绘制即指令;拖投影点由模型解析),就永远不做 3D 创作与交互界面——没有 3D 导航、没有工作平面、没有作为 3D 原生概念的深度拾取、没有作为引擎特性的灯光/材质。渲染器内部保持 3D(D6 不变——遮挡与相机天然保持正确);原 Phase D 化为小型的 2D 原生切片(生成关系 lift/view;表面盖章;相机挂架即线;射线吸附操纵) | ✅ 已落地(边界生效:不存在 3D 创作界面、Phase D 已解散;2D 原生切片属路线图条目) | owner 2026-11-18("既然3d可以由2d表示和操控，那3d就不用单独支持，而是转为2d支持"——见 §0);解散路线图 Phase D[^roadmap-doc] |
| D12 | **线/图形拆分——方案 A:画笔住图形**:线是纯几何;图形是独立实体(边界引用+画笔(填充+描边)+zOrder);一曲线 N 图形 = 一条曲线 + 一个图形群组(与层同构);裸线描边由引擎生成隐式图形;节点级 width/color 同属图形画笔(owner,2026-12-01)。*引擎重构待做*(已实现的 MVP 仍为线级 fill/stroke) | 🚧 重构待做(`model.rs` 仍是线级 `fill_on`/`stroke_on`) | owner 于 2026-11-24 选定方案 A([relations.md](relations.zh-CN.md) §1.0.1)[^relations-doc] |
| D13 | **自举走 flecs 模式;线是实体的可视化**:引擎簿记(关系类型注册表、校验器规则、填充注册表、能力注册表)以实体+组件形式存在于 ECS 世界;原生种子(Tick 时钟、SoA 存储、求值核心、命令分发、光栅化)永不自举。**持久化、只读与显隐边界(2026-12-05;2026-12-13 收紧)**:内置 `mo2d/*` 核心实体建世界时由原生种子确定性建表生成,在 ECS 内**只读不可写**(真实求值逻辑留在原生 Rust 中,元数据永不与执行分裂)、舞台**默认隐藏**,绝不写进用户 `.mo2d`;用户/AI 扩展可写且随文档持久化;两层同处一个可查询的 ECS 世界(Query ECS)。*仅为设计——未实现*。**排期(对齐 architecture §2.3 与 roadmap)**:只读通道两步落地、**排在 C1 之前**——先在 v1 模型上给 MCP 补齐只读文档查询(实体/线/关系/节点状态),打通 AI 读-改-看闭环;再随 ECS 与自举注册表落地,同一通道自然升级为完整 **Query ECS**(含元数据实体),即 C1 前置件的完整形态 | 📋 设计已定(未实现;两步只读通道是 C1 的前置件,而非 C1 后续补件) | owner 于 2026-12-01 采纳([architecture.md](architecture.zh-CN.md) §2.2.1)[^architecture-doc];持久化边界 2026-12-05;只读与显隐边界 2026-12-13;排期依 §2.3 / roadmap[^roadmap-doc] |
| D14 | **解除"线"的本体论过载——数据层退回 1D 流形,视图层统称"双向透镜(Lens)"**:真值层取消"几何线 / 控制线"两种实体类别划分——所有有序点列数据统一为同一种 **1D 流形组件(`LineCore` / `Manifold`)**;原"控制线"(变换框、渐变棒、相机框、轨道、输入事件流)只是被关系当作输入读取、且默认未挂 `RenderBind`/`Shape` 漆面的普通 1D 流形实体。视图/交互层把所有派生 2D 检视与编辑图元(0D 端口与开关、1D 滑块/序线、2D 色盘/向量盘、文字胶囊、有向连线、手势相位泳道、样本/原型图元)统一收口为**双向透镜(Bidirectional Lens)**——针对实体组件的舞台/编辑器投影协议,不再作为第三类"线"参与本体论分类([line-projection.md](line-projection.zh-CN.md) §1–§2) | 📋 设计已定(v1 引擎仍为带语义标签的扁平 `Line`;随 v1 → v2/ECS 迁移统一) | owner 于 2026-12-14 采纳第一性原理简化方案(log)[^log-doc] |
| D15 | **拆开 2 种结构绑定组件与 3 种计算算子(不再强行统称 Relation)**:按第一性原理将 16+ 种领域关系归位为两个正交维度:**2 种结构绑定组件**(纯数据/组织绑定,无每帧数值求解,不进入 DAG 调度):`Group`(吸收 `layer` + `group` + `ownership`)与 `RenderBind`(吸收 `shape` + `external-ref`);以及 **3 种纯计算算子**(带声明式三元组读写集,进入统一 DAG/求值调度器):`Map`(无状态纯映射 `PureFn(inputs) → target`:吸收 `track` + `oscillate` + `propagate` + `gradient` + `derive` + 1D 画笔剖面 + C1 自定义算子)、`Solve`(帧内几何不动点投影:吸收 `bind` + `constraint`)、`Fold`(跨帧因果步进 `Σ_{t+1} = Step(Σ_t, dt, event)`:吸收 `simulate` + `particles` + `respond`)。共享锚点退回结构关联事实(多实体引用同一 `Anchor` ID),不再作为独立算子([relations.md](relations.zh-CN.md) §1) | 📋 设计已定(v1 引擎保留具体关系类型拼写;v2/ECS 统一到 2 结构组件 + 3 计算算子并提供确定性 v1 → v2 迁移) | owner 于 2026-12-14 采纳第一性原理简化方案,同日细化拆分结构组件与计算算子(log)[^log-doc] |
| D16 | **废除三级属性回退模型 → 正交 ECS 组件**:目标 ECS 架构彻底取消旧的"线级默认 → 节点级插值覆盖 → 段级直接状态"三层回退规则。`LineCore` 只存**纯几何**(`knots(u, pos, handleIn, handleOut, anchor?)` + `segs(segType, visible, interp?)`),不含画笔默认值或逐节点画笔覆盖;可变描边宽/色统一归入 `RenderBind` 常量或 1D `Map` 画笔剖面(`widthProfile: u ↦ width`、`colorProfile: u ↦ rgb(a)`),与曲线拓扑彻底解耦([line-model.md](line-model.zh-CN.md) §1) | 📋 设计已定(v1 `model.rs` 在 v1 → v2/ECS 迁移前暂保留旧版 `width`/`color`/`pressure` 回退) | owner 于 2026-12-14 采纳第一性原理简化方案(log)[^log-doc] |
| D17 | **显式视图参数 `lens_mask`(`Frame = Render(doc, tick, camera, lens_mask)`)**:在坚持引擎零隐藏会话态的前提下,解耦调试检视与最终成片渲染。`lens_mask` 与 `tick`、`camera` 同为显式纯渲染参数:**`lens_mask = None`**(默认导出/播放器模式)只渲染文档几何与用户**显式保留在舞台上的文档内控件**(保证离线导出与冻结门纯净);**`lens_mask = Inspect(...)`**(人类/AI 调试检视)按需投影 0D 端口、1D 滑块/序线、2D 色盘/向量盘、算子连线与 `gesture/*` 相位轨,**不修改文档、不进撤销栈、不污染导出画面**([line-projection.md](line-projection.zh-CN.md) §4) | 📋 设计已定(v1 舞台与 CLI 渲染器尚未暴露 `lens_mask` 参数) | owner 于 2026-12-14 采纳第一性原理简化方案(log)[^log-doc] |
| D18 | **废除 `Anchor` 实体提升 → 统一 `(LineId, u)` 直接寻址 + 显式 `Map`/`Solve` 共享**(取代 D15/D16 中的 `Anchor` 晋升条款):既然 `LineCore` 上每个节点已携带插入删除不漂移的单调整数坐标 `u: i64`(轨道取 `u = tick`,曲线取 `KNOT_U_STEP` 中点细分),`(EntityId, Component, FieldPath?, u?)` 本身就是稳定的无下标地址——彻底消除"数组节点 ↔ 晋升 `Anchor` 实体"的双态生命周期。跨线拓扑共享(骨架分叉、共边缝合)统一显式表示为 **`Map`**(主从恒等映射)或 **`Solve`**(双向重合约束),不再靠同名 `anchor` 字符串隐式合并([relations.md](relations.zh-CN.md) §0.1、§1) | 📋 设计已定(v1 `model.rs`/`command.rs`/`validate.rs` 在 v1 → v2/ECS 迁移前暂保留 `anchor` 与槽位解析) | owner 于 2026-12-14 采纳第一性原理简化方案(log)[^log-doc] |
| D19 | **将 D13“命令式运行时自举”降维为“静态 Schema 虚拟 `Query ECS` 视图”**(取代 D13 启动时回放命令脚本创建 `mo2d/*` 实体的机制,完整保留“内部元数据经 Query ECS 统一可查”的回报):Rust 在编译期已确定组件 Schema、算子签名(`Map`/`Solve`/`Fold`)、内置填充类型与校验规则。内置 `mo2d/*` 元数据不再通过引导脚本回放物化进 ECS 世界,而是在 `Query ECS` 接口层直接映射为**虚拟只读的 `mo2d/*` 查询视图**——彻底省去引导脚本维护、只读写入拦截、`.mo2d` 持久化过滤与舞台默认隐藏过滤,零内存开销且元数据与 Rust 执行逻辑 100% 永不漂移。用户/AI 扩展仍作为可写普通实体随文档持久化([architecture.md](architecture.zh-CN.md) §2.2.1、§2.3) | 📋 设计已定(未实现;两步只读 Query ECS 通道仍为 C1 前置件) | owner 于 2026-12-14 采纳第一性原理简化方案(log)[^log-doc] |
| D20 | **AOT 多目标编译与无沙箱 `Pure Expr AST`**(取代 JSON → Relation IR → Wasm 沙箱缓存三层叠床):`.mo2d` 文档本质是静态类型数据流图(`LineCore` + `Group`/`RenderBind` + `Map`/`Solve`/`Fold`)。自定义 `Map` 算子函数体在 `.mo2d` 中直接存为紧凑、无权限的 **`Pure Expr AST`**(数学/向量/颜色/插值/`select`,零指针、零 IO、零无界循环——语法本身即安全,彻底消除二级 Wasm 沙箱需求)。复杂度全部前移至编译期:**AOT 编译器**在编译期完成静态校验、DAG 展开与表达式内联特化,直接降维生成零通用运行时的目标产物(`--target svg`、`--target wgsl`、`--target wasm` 独立自包含模块,不含 mo2d 通用解释器或二级沙箱)。零依赖 CPU Oracle 保留作为创作期实时预览器与全平台字节确定性黄金基准([architecture.md](architecture.zh-CN.md) §2.1、§2.1.1) | 📋 设计已定(CPU Oracle 已落地;AOT 多目标后端与 C1 Pure Expr AST 待做) | owner 于 2026-12-14 采纳第一性原理 AOT 架构(log)[^log-doc] |
| D21 | **现实副作用的 `Effect-as-Data` 模型(函数式纯核 + 命令式宿主处理器)**:执行副作用是不纯的,但**把副作用意图描述为纯数据是 100% 纯的**。`Fold` 签名升级为 `Fold: (Σ_t, dt, InputEvent) → (Σ_{t+1}, Effects[])`,在满足条件时仅发射结构化纯数据意图(如 `http.post`/`audio.play`/`gpio.write`),引擎内部永不直接执行 IO。外部 **Host Effect Handler**(浏览器 JS、原生宿主,或在创作期/冻结门回放时挂载 Mock/Log Handler)按白名单执行真实副作用,并将异步结果封装为下一帧 `InputEvent` 流回输入流形——同时保住无沙箱 AOT 编译、画面与 `Effects[]` 序列双字节级确定性,以及创作期安全可逆撤销([architecture.md](architecture.zh-CN.md) §2.1.1、[relations.md](relations.zh-CN.md) §1B) | 📋 设计已定(待随 C1/v2 `Fold` 副作用发件箱与宿主处理器契约落地) | owner 于 2026-12-14 采纳函数式 Effect-as-Data 模型(log)[^log-doc] |
| D22 | **类型化 1D 流形(`Manifold<Domain, T>`)——解耦自变量坐标 `u: i64` 与因变量节点载荷**:1D 流形的数学本质是分段函数 `f: u ↦ Payload`。`LineCore` 细化为带领域与值域类型的流形 **`Manifold<Domain, T>`**(`Domain ∈ {Space, Time}`,`T ∈ {Vec3, Scalar, Color, Event}`),正式废除 `NodePos::Tick` 与 `Node.value: Option<Value>`:`u: i64` 永远是唯一自变量坐标(`Time` 域取 `u = tick`,`Space` 域取单调 `i64`),`payload: T` 永远是因变量值。几何曲线/骨骼/变换框(`Manifold<Space, Vec3>`)、关键帧轨道(`Manifold<Time, T>`)、1D 画笔剖面(`Manifold<Space, Scalar|Color>`)、渐变棒(`Manifold<Space, Color>`)与输入事件流(`Manifold<Time, Event>`)共用零例外 Schema——彻底消除"有漆面边界 vs. 无漆面输入流形"的规则补丁([line-model.md](line-model.zh-CN.md) §1、[line-projection.md](line-projection.zh-CN.md) §1) | 📋 设计已定(v1 `model.rs` 在 v1 → v2/ECS 迁移前暂保留 `NodePos::Geom\|Tick` 与 `Node.value: Option<Value>`) | owner 于 2026-12-14 采纳第一性原理简化方案(log)[^log-doc] |
| D23 | **纯化 `Map`/`Solve` 边界并取消隐式"合成节点"**(细化 D15):①**闭式蒙皮 `bind` 归入 `Map`**——顶点混合 `P' = f(P_rest, Skeleton)` 是无迭代、闭式的每帧纯函数,而非不动点迭代投影;`Solve` 严格仅保留需要迭代收敛的帧内几何不动点投影 `x_{k+1} = Proj(x_k)`(`constraint` 与双向重合共享),使 AOT 后端(D20 `--target wgsl`)的 `Map` 全部可无分支并行内联、仅 `Solve` 需要迭代核;②**取消隐式"合成节点"特殊概念**——多源驱动同一目标不再引入由连线自动生成的第四算子特例,而是直接表达为一个普通 `Map` 算子(如 `Pure Expr AST` 的 `a + b` 或 `lerp(a, b, w)`),使单写者规则成为零例外的绝对不变量([relations.md](relations.zh-CN.md) §1、[line-projection.md](line-projection.zh-CN.md) §3) | ✅ 分类与虚拟 Schema 已落地(`RelationKind::Bind.d15_role() == OperatorMap`、`query.rs` 静态 Schema 已同步;完整 v2 算子统一随 v1 → v2/ECS 迁移) | owner 于 2026-12-14 采纳第一性原理简化方案(log)[^log-doc] |
| D24 | **解耦渲染作用域(`Group`)与叶子图元(`RenderBind`)、并将变换框求值归入 `Map`**(细化 D15):严格切分数据流图(DAG)与渲染树(Render Pass):①**变换框坐标映射归入 `Map`**——把 4 节点变换框的静止→当前相似/仿射变换作用于成员坐标是无状态闭式每帧纯函数(`Map`),消除"不进 DAG 的 `Group` 却在做数值几何求值"的职责矛盾;②**`Group` = 纯渲染作用域**(渲染树内部节点,严格不进 DAG):持有 `members`(子 `Group`/`RenderBind`)、局部 `order`、唯一归属的 `clip: Option<ShapeRef>`(消除 `RenderBind` 上重复的 `clip`,与 SVG `<g clip-path>` 同构)、`visibility`、`opacity`、`blend`;③**`RenderBind` = 纯叶子图元**(渲染树叶子节点,严格不进 DAG):持有有向流形区间或二进制载荷引用、画笔、1D 画笔剖面与局部 `order`(不再持 `clip`);④**统一单维局部 `order`**——`Group` 与 `RenderBind` 共用同一局部 `order` 字段,废除双字段二元组 `(layerOrder, zOrder)`(全局绘制序 = 渲染树在各 `Group` 作用域内按局部 `order` 排序的确定性前序遍历;v1/Slice 2 的 `zOrder` 仅作为兼容别名保留) | 📋 设计已定(虚拟静态 Schema 已在 `query.rs` 同步;v1 引擎暂保留 B4 `group` 关系与 `RenderBind.z_order` 别名,随 v1 → v2/ECS 迁移统一) | owner 于 2026-12-14 采纳第一性原理简化方案(log)[^log-doc] |
| D25 | **严格分离内存真值模型与线编解码层**(消除序列化省字节逻辑向真值层的泄漏):①**真值层只存规范、显式、无哨兵的类型化数据**——`model.rs` / 目标 ECS 永不为了节省 JSON 字节/token 而携带 `Option` 哨兵、惰性物化标志或规范化遍;内存中 `Node.u` 恒为实参 `i64`(几何曲线显式初始化为 `idx * KNOT_U_STEP`,时间轨道恒为 `u == tick`),废除 `Option<i64>` 及 `Line::has_custom_knot_u()`、`Line::materialize_knot_u()`、`Line::normalize_uniform_knot_u()`;②**线编解码层(`format.rs`)独占一切紧凑编码与历史字节兼容职责**——等距网格省略 JSON `"u"`(并在加载时立即水化为 `idx * KNOT_U_STEP`)、空可选顶层数组(`shapes`/`styles`/`events`)省略、默认值字段(`dir=1`/`zOrder=0`/`visible=true`/`iterations=16`/`angleStiffness=1.0`)省略、v1 短键名与尾部 `--BLOBS--` 封包全部隔离在 `format.rs`,保持 100% `.mo2d` 字节等价与零冻结哈希漂移;③**未知键透传([file-format.md](file-format.zh-CN.md) 细则 5)在 v2/ECS 下剥离热组件**——将外来 `unknown` 键值袋从热 SoA 真值组件迁出至按地址索引的稀疏编解码旁表(v1 结构体过渡期暂保留 `unknown` 字段)([file-format.md](file-format.zh-CN.md) §2、[architecture.md](architecture.zh-CN.md) §2.2、§4) | ✅ `Node.u: i64` 与 `format.rs` 编解码隔离已落地(v2/ECS 稀疏未知键旁表待随 v1 → v2 迁移) | owner 于 2026-12-14 采纳第一性原理简化方案(log)[^log-doc] |
| D26 | **统一 `Manifold<Domain, T>` 的段插值核(`SegmentKernel<T>`),并从 `LineCore` 剥离仅渲染段可见性与跨区 `closed`**(细化 D16/D22):①**统一后的 `LineCore`(`Manifold<Domain, T>`)仅含 3 个字段**:`{ domain ∈ {Space(Open), Space(Loop), Time}, knots: [(u: i64, payload: T)], kernels: [SegmentKernel<T>] }`;②**统一 `SegmentKernel<T>`** 把空间曲线节点上的 `handleIn`/`handleOut` + `segType` 与时间轨道段上的 `interp { im = 0\|3\|9, b }` 收口为同一套段归属插值核(`Step \| Linear \| CubicBezier(out, in)`),节点仅保留 `(u: i64, payload: T)`(平滑切线编辑经命令原子同步相邻段句柄);③**剥离仅渲染 `visible` 与跨区 `closed`**:逐段可见性 `visible` 迁入 **`RenderBind`** 的有向流形区间 `[(curve, from: u, to: u, dir: ±1)]`(隐藏某段描边只需从描边 `RenderBind` 略去 `[u_k, u_{k+1}]`,填充 `RenderBind` 仍覆盖整圈轮廓),`closed` 从时间流形彻底废除并收口为空间域拓扑 `Domain ∈ {Space(Open), Space(Loop), Time}`(`Time` 恒为开区间、含 `n - 1` 个核;`Space(Loop)` 为周期 S¹ 含 `n` 个核,完整保留 D5 三角形面、闭合贝塞尔环、4 节点变换框与闭合四连杆 `Solve`;多线复合轮廓闭合归 `RenderBind`),`format.rs` 线编解码层负责与 v1 `.mo2d` 字段透明映射([line-model.md](line-model.zh-CN.md) §1、[kernel-spec.md](kernel-spec.zh-CN.md) §2) | ✅ 域与插值核投影及虚拟 Schema 已落地(`model.rs` 中 `ManifoldDomain` / `SegmentKernel` 与 `query.rs`);完整 v2 字段退役随 v1 → v2/ECS 迁移 | owner 于 2026-12-14 采纳第一性原理简化方案(log)[^log-doc] |
| D27 | **分离全局非视觉 `AssetRef` 边界并将 `RenderBind` 纯化为纯视觉 `{ intervals, paint: Paint \| EntityRef<Paint>, order }`（在 v2/ECS 中退役独立写时拷贝 `Style` 模板）**(细化 D15/D16/D24):① **第一刀——从 `RenderBind` 剥离全局只读 `AssetRef { uri, kind }`（`AssetKind ∈ {Bitmap, Video, Audio, Font}`）边界**:文档外 / `--BLOBS--` 载荷移出 `RenderBind`,严格按数学种类分流——`Bitmap`/`Video` 经 `FillSource::Media(AssetRef)` 进 `Paint`,`Font` 作 `Map.derive` 输入生成轮廓曲线,`Audio` 进 `Fold`（`Effect-as-Data` `audio.play`）或 `Map`,永不进入 `RenderBind` 或渲染树;② **第二刀（方案 A）——纯视觉 `RenderBind` + 共享 `Paint` 实体（`EntityRef<Paint>`）**:保留 3 组件内核（`LineCore`、`Group`、`RenderBind`）,把 `RenderBind` 收敛为 `{ intervals, paint: Paint \| EntityRef<Paint>, order }`;独立 `Style` 属性模板与写时拷贝 `style.apply` 在 v2/ECS 退役,统一以共享 `Paint` 实体实时引用（v1 引擎复用 `Document.styles` 作共享 `Paint` 载体,新增 `RenderBind.paint_ref` / `paintRef` 实时绑定、`style.set` 实时改色与 `DepIndex` 依赖传播,并以 `query_doc(kind="assets")` 与 `mo2d/boundary/AssetRef` 暴露资产边界）([kernel-spec.md](kernel-spec.zh-CN.md) §2、[line-model.md](line-model.zh-CN.md) §4、[file-format.md](file-format.zh-CN.md) §2) | ✅ `AssetRef` / `PaintBinding` / `paintRef` / `style.set` 与 `query(kind="assets")` 已在 v1 引擎落地;完整 `Style` 模板退役随 v1 → v2/ECS 迁移 | owner 于 2026-12-14 采纳第一刀 + 方案 A 第一性原理简化(log)[^log-doc] |
| D28 | **消灭内核层最后两个隐式特例**(细化 D12/D21/D22/D24):①**L1–L3 零裸线隐式图形**:未绑定的 `LineCore` 内核绝不自动物化/描边——无 `RenderBind` 引用即不画(`RenderPolicy::StrictRenderBindOnly`;v1 `LegacyV1` 为冻结门兼容保留)。"画一条线立即可见"上移至 L4 命令层的原子 `tx` 命令(`line.create` + `shape.create` 同事务、全成全败、一次撤销)。②**`InputEvent` 即文档 `Manifold<Time, Event>` 的 knot**:`Fold(Σ_t, dt, InputManifold(u))` 只消费稀疏混合时钟上文档输入流形的离散事件 knot;外部/异步宿主事件先经命令写入该流形,再由纯 `Fold` 消费,无旁路输入。 | ✅ 已在 v1 引擎落地(`RenderPolicy::StrictRenderBindOnly`、`evaluate_doc_frame_strict`、`render_doc_frame_strict`、L4 `tx`、`input` 标签 `Manifold<Time, Event>` 校验) | owner 于 2026-12-14 采纳第一性原理简化方案(log)[^log-doc] |
| D29 | **透镜同构铁律——为双向透镜设立自举同构约束**(细化 D14/D17/D24):一切透镜种类必须能降维编译为瞬态 `LineCore + RenderBind` 视图实体 + 反向写回 `Map` 绑定,生命周期仅限 `Render(doc, tick, camera, lens_mask)` 期间,绝不入 `.mo2d` 与撤销栈。渲染层永远只有一种图元管线,禁止逐透镜特化的 Rust/WGSL 路径,也禁止在 `lens_mask = Inspect(...)` 背后长出第二套 GUI 控件框架([line-projection.md](line-projection.zh-CN.md) §2.1) | ✅ 规范已采纳;引擎现有叠加层已作为瞬态 `__lens/*` 线走单一 `EvalLine` 管线(门 `slice1_d29_lens_is_transient_isomorphic_view_entities`);各透镜种类完整 `RenderBind`+`Map` 降维随 v2/ECS 迁移 | owner 于 2026-12-14 采纳第一性原理简化方案(log)[^log-doc] |
| D30 | **以单一递归 `RenderNode` 统一 `Group` + `RenderBind`,并将 `Paint` 升格为一等正交 ECS 组件（淘汰 `EntityRef<Paint>`）**(细化 D15/D24/D27/D29):① **统一递归 `RenderNode`**（严格不进 DAG）:`{ children, intervals, fillRule, paint?, order, clip?, visible, opacity, blend }`——将渲染作用域(`Group`)与叶子图元(`RenderBind`)合并为同一递归渲染树组件（`children` 非空即作用域,`intervals` 非空即绘制图元,有 `intervals` 无 `Paint` 即纯裁剪遮罩;任意 `RenderNode` 可直接携带 `clip`/`opacity`/`blend`,无需包裹 `Group`;全局绘制序 = 按局部 `order` 排序的确定性前序遍历,v1 别名 `zOrder`;变换框坐标映射仍归 `Map`）;② **`Paint` 走普通 ECS 组合**:`Paint { stroke?, fill?: Solid \| Media(AssetRef) }` 与 `LineCore`、`RenderNode` 并列为第 3 个核心正交组件,淘汰自定义 `Paint \| EntityRef<Paint>` 和类型(`PaintBinding`)。专用画笔在同实体上附加 `(self, Paint)`;共享画笔将 `Paint` 置于独立实体并由普通 `RenderNode.paint: Option<EntityId>` 引用（缺省即 `self`;v1 线别名 `paintRef` + `style.set`）。D29 透镜降维为瞬态 `LineCore + RenderNode + Paint` 视图实体 + 写回 `Map`([kernel-spec.md](kernel-spec.zh-CN.md) §2、[relations.md](relations.zh-CN.md) §1) | ✅ `RenderNode` / `Paint` ECS 投影、`D15Role::StructuralRenderNode`、`query(kind="renderNodes")` 与虚拟 Schema(`mo2d/component/LineCore\|RenderNode\|Paint`)已在 v1 引擎落地（淘汰 `PaintBinding`）;完整 v2 `RenderNode` 树存储与 `clip`/`opacity`/`blend` 求值随 v1 → v2/ECS 迁移 | owner 于 2026-12-14 采纳第一性原理简化方案(建议 1)(log)[^log-doc] |
| D31 | **将 `Map` 沿编译期可内联性一分为二：`Map`（保拓扑纯函数）vs `Gen`（变长拓扑派生）**(细化 D15/D20/D23/D27):按输出拓扑与 SoA 缓冲形状是否在编译期固定，将纯计算算子清晰拆分为 **4 种计算算子（`Map`、`Gen`、`Solve`、`Fold`）**：① **`Map`** = 保拓扑无状态闭式每帧纯函数 `f(inputs) → target`（输出节点/曲线数量与 SoA 缓冲布局编译期固定；无分支且可直接内联进 `Pure Expr AST` 与 AOT `--target wgsl` 着色器、零动态内存分配：含 `bind` 蒙皮、`transformBox`、`track`、`oscillate`、`propagate`、`gradient`、`share`、1D 画笔剖面、多源混合，以及 C1 自定义 `Pure Expr AST`）；② **`Gen`** = 无状态确定性变长拓扑派生 `Gen(inputs) → Manifold[]`（输出节点/曲线/实体数量随输入变化——作为显式 DAG 动态分配与几何核边界，在 CPU Oracle、AOT `--target wasm` / `--target svg` 或 GPU pre-pass 执行，而非混入固定缓冲着色器内联：吸收 `derive`——参数化图形及其快照烘焙、2D 布尔 `union`/`subtract`/`intersect`/`xor`、`Font` `AssetRef` 文本→字形轮廓生成[将 D27 的 `Font → Map.derive` 修订为 `Font → Gen`]、描边展开、放样与视觉壳轮廓派生；区别于跨步持状态的 `Fold`/`particles`）([kernel-spec.md](kernel-spec.zh-CN.md) §2、[relations.md](relations.zh-CN.md) §1B) | ✅ `D15Role::OperatorGen`、`D15Role::{is_aot_inlinable, preserves_topology}`、`AssetKind::primary_consumer`、`query(kind="relations")` 可内联标志与四算子虚拟 Schema（`mo2d/operator/Map\|Gen\|Solve\|Fold`）已在 v1 引擎落地；完整 v2 `Gen` 几何核 DAG 节点与 AOT 降维待随 v1 → v2/ECS 迁移 | owner 于 2026-12-14 采纳第一性原理简化方案(建议 2)(log)[^log-doc] |
| D32 | **收窄 D29 的"交互同构"要求——渲染守单一图元管线,交互在 L4 直出 `Command`（废除写回 `Map`）**(细化 D14/D17/D29/D30):将渲染层同构与交互写入路径正交拆开:① **渲染侧坚持单一图元管线**——一切在 `lens_mask = Inspect(...)` 下呈现的临时检视透镜仍严格降维为瞬态 `LineCore + RenderNode + Paint` 图元（附带轻量只读 `LensTarget` 目标元数据），只在 `Render(doc, tick, camera, lens_mask)` 期间生成，绝不进 `.mo2d` 与撤销栈，绝不允许逐透镜特化 Rust/WGSL 绘制路径或第二套 GUI 控件框架；② **交互侧直接在 L4 翻译为普通协议 `Command` 或原子事务 `tx { intent, cmds }`**（`node.set`、`shape.set`、`style.set`、`knot.upsert`、`relation.create`/`delete`），**废除 D29 原先"反向写回 `Map` 绑定"的要求**——彻底消除临时 DAG 污染、写回环与单写者冲突（拖动已被轨道驱动的节点可直接走 `node.set { atTick }` 自动打关键帧），天然支持离散与结构操作（`order`、枚举胶囊、删线/改绑），并完整守住手/AI 100% 命令流等价（D8/A6）；仅用户显式放入文档并在 `lens_mask = None` 渲染的文档内控件按普通真值实体连入文档 `Map`/`Fold` 算子（[line-projection.md](line-projection.zh-CN.md) §2.1、[kernel-spec.md](kernel-spec.zh-CN.md) §3） | ✅ `render.rs` `LensOverlay`/`LensTarget`/`build_lens_overlays_with_targets`、`command.rs` `LensGesture`/`command_from_lens_gesture` 与门 `slice1_d32_lens_interaction_emits_direct_commands_without_writeback_map` 已落地；全类透镜完整 v2 `RenderNode + Paint` 降维待随 v1 → v2/ECS 迁移 | owner 于 2026-12-14 采纳第一性原理简化方案(建议 3)(log)[^log-doc] |
| D33 | **明确区分变长算子 `Gen` / `Fold(particles)` 的输出为“非寻址几何流（`DerivedPaths`）”，闭合静态寻址模型**(细化 D18/D20/D30/D31):① **静态 `EntityId` 闭合**:所有 `EntityId` 仅由 L4 `Command` 增删（L2 求值永不运行时新建或销毁 `EntityId`）,一切静态地址 `(EntityId, Component, FieldPath?, u?)`（D18）严格仅指涉持久化的静态实体、组件与节点,确保编译期 DAG 调度、单写者校验、`inval.rs`、SoA 内存布局与 AOT 降维完全静态闭合;② **瞬态非寻址几何流 `DerivedPaths`**:`Gen(inputs) → DerivedPaths` 与发射器模式下的 `Fold(particles)` 在求值期输出瞬态不可内部寻址的几何流 `{ producer: EntityId, paths: [DerivedPath { closed, points, kernels }] }`（**不是**第 4 个持久化 ECS 组件——持久化真值仍严格守住 `LineCore`、`RenderNode`、`Paint` 三组件）,其子路径与顶点既无 `EntityId` 也无 `u: i64` 主键;`Map`、`Solve` 与 `RenderNode.intervals` 不得寻址 `DerivedPaths` 内部、生产者流 ID 或运行期合成粒子 ID（由静态校验器拒绝）;③ **整块消费与 L4 显式烘焙**:`RenderNode` 新增 `derived: Option<EntityId>` 配合普通 `Paint`/`clip`/`order`/`opacity`/`blend` 整块消费该几何流,下游 `Gen` 可整块串接上游生产者产出的 `DerivedPaths`（守住 §1.0.2 整体中间变量组合自由）,而将某帧 `DerivedPaths` 快照转为可节点级编辑的 `LineCore` 实体必须经显式 L4 `Command` / `tx` 烘焙([kernel-spec.md](kernel-spec.zh-CN.md) §1–§2、[relations.md](relations.zh-CN.md) §0.1、§1) | ✅ `DerivedPath`/`DerivedPaths`、`RenderNode.derived`、`D15Role::{can_emit_derived_paths, output_kind}`、`EvalFrame.derived_streams`、`validate.rs` D33 寻址闭合校验、`query(kind="derivedStreams")` 与虚拟 Schema（`mo2d/stream/DerivedPaths`、`mo2d/validator/static-addressing`）已落地；v2 `Gen` DAG 求值与 L4 `bake` 命令待随 v1 → v2/ECS 迁移 | owner 于 2026-12-14 采纳第一性原理优化建议 3(log)[^log-doc] |

## 4. 阅读指针

- 决策编号为 D1–D33,永不重编号;补充=新增决策,不改旧决策(D2)。本注册表是唯一列示决策之处;
  [mvp.md](mvp.zh-CN.md)(Phase A 归档)、[roadmap.md](roadmap.zh-CN.md)(阶段排期)与
  [architecture.md](architecture.zh-CN.md)(设计细则)一律指向此处、不再复述[^mvp-doc]。
- Query ECS 两步落地与 C1 前置件排期:[architecture.md](architecture.zh-CN.md) §2.3、
  [roadmap.md](roadmap.zh-CN.md) Phase C 依赖行、[ai-interaction.md](ai-interaction.zh-CN.md) §4.1[^architecture-doc][^roadmap-doc]。
- 历史表述(含一切被取代的旧排期口径)归档于 [log.md](log.md)[^log-doc];本正文只写当前真值。

[^mvp-doc]: 本 bundle:mvp.md——Phase A MVP 归档记录,§8 原出处。
[^architecture-doc]: 本 bundle:architecture.md——§2.2.1 自举 ECS、§2.3 Query ECS 两步落地。
[^roadmap-doc]: 本 bundle:roadmap.md——Phase C 依赖、D11 解散 Phase D。
[^relations-doc]: 本 bundle:relations.md——§1.0.1 线/图形拆分、§1.2 手势时间线。
[^3d-doc]: 本 bundle:3d-extension.md——预防决策、旋转表示。
[^log-doc]: 本 bundle:log.md——owner 决议会话与被取代表述。
