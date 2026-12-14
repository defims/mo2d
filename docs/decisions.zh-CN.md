---
type: Reference
title: "架构决策注册表(D1–D17)"
description: mo2d 全项目唯一冻结架构决策索引——D1–D17 按语义分组并逐项标注落地状态,含 D14(1D 流形真值 + 双向透镜视图)、D15(2 种结构绑定组件 + 3 种计算算子)、D16(废除三级属性回退模型、改用正交 ECS 组件)与 D17(显式 lens_mask 渲染参数)。
tags: [decisions, architecture, registry, d1-d17, ecs, lens]
status: stable
generated: { by: zcode-agent/gemini-3.1-pro, at: 2026-12-14T04:04:21Z }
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

# 架构决策注册表(D1–D17)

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

## 3. 架构演进(D10 / D11 / D12 / D13 / D14 / D15 / D16 / D17)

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

## 4. 阅读指针

- 决策编号为 D1–D17,永不重编号;补充=新增决策,不改旧决策(D2)。本注册表是唯一列示决策之处;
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
