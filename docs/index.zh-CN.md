---
type: Reference
title: "mo2d 知识库(中文目录)"
description: mo2d 文档库中文版目录——英语为主语言,本页为 docs/index.md 的中文孪生。
tags: [index, zh-CN]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-20T13:52:40Z" }
---

[English](index.md) | **简体中文**

# mo2d 知识库

mo2d 的正式文档库。

**mo2d 是人和 AI 同为一等用户的 2D 引擎——底层为 flecs 式自举 ECS 真值层，面向人为 2D 线可视化层（一切皆实体，实体皆可可视化，故一切皆线）。**

按 [Open Knowledge Format v0.2](https://github.com/GoogleCloudPlatform/open-knowledge-format) 组织;
维护规程见 [AGENTS.md](AGENTS.zh-CN.md)(任何会话改本目录下的 .md 前必读),变更历史见 [log.md](log.md)。

# 规程与工具

* [AGENTS.md](AGENTS.zh-CN.md) - OKF 维护规程(frontmatter/index/log/校验的强制要求)
* [check-okf.py](check-okf.py) - 符合性校验器(`python3 docs/check-okf.py`,改完必须跑)

# 内核规范与设计文档(建议阅读顺序)

* [kernel-spec.md](kernel-spec.zh-CN.md) - **推荐入口(一页纸内核规范,D1–D46)**:AI 编译器的最小目标与人类贡献者速查——3 种正交核心组件(D42/D44 纯化为严格 `T ∈ {Vec3, Scalar, Color}`、零 `Vec2` 例外与分域正交 `CurveKernel`/`ChannelKernel` 的连续类型化 1D 流形 `Manifold<Domain, T>`,D22/D25/D26/D42/D44;正交和类型渲染树 `RenderNode` 含 D41 `transform: Transform` 幺半群 + 公共合成属性 + 互斥 `RenderContent { Scope, Intervals, Derived }` + 显式 `PaintSource { SelfPaint, Shared(EntityId), ClipOnly }` 及 D37 零 `is_3d`/`depthMode` 开关 `order` 前序 + `DepthFunc::LessEqual` 2.5D 契约与非默认 `Scope` 离屏拍平屏障,D24/D26/D30/D33/D34/D37/D41;独立 `Paint` 组件走普通 ECS 组合并持按 D44 归一化 `t ∈ [0, 1]` → `[u_min, u_max]` L3 采样的 `width_profile`/`color_profile`、`FillSource::Gradient { kind, axis, ramp }` 与 D42 静止坐标 `Media` UV,D27/D30/D36/D42/D44)、4 种算子(原生 `Vec3` `Map { target, expr: PureExpr }` 坍缩为单一 `PureExpr` + 3 内置原语 `sample`/`box_xform(rest_box, curr_box) -> Transform`/`lbs_deform(rest_bones, curr_bones, falloff, pos)`、逐列 `self.rest_pos`/`self.u` 并行与 D40 L1 写入/编译期无损代数规范化,D23/D24/D31/D36/D37/D40–D42;在 D39/D41/D44 下锁定 `RenderNode.transform` 之前局部 2D XY 并坍缩为 3 类闭合不可约拓扑核 `Bool2D`/`Offset2D`(归一化 `t ∈ [0, 1]` 查表 `width_profile`)/`TextOutline`、支持 `GeomSource::{Intervals, Derived}` 级联、将参数化图形逐出至 L4 `macro.draw_shape` 与一次性 `visual-hull`/`loft` 迁至 L4 创作命令、发射非寻址 `DerivedPaths` 并由编译期 `GenCapMask` 驱动 AOT 静态树摇的 `Gen { kind: GenKernel }`,D31/D33/D37/D39/D41/D44;原生 `Vec3` `Solve` 作为受约束 `LineCore.pos` 经 `Solve.targets` 独占的唯一写入方、达成 D23 单写者零例外,D45;以及 D35/D37/D41/D42 消费独立离散 `EventLog = [(tick, seq, Event)]`、按实体分片 `CausalStore`/`SigmaSlot` 与双时钟 `FoldKernel::{Discrete, Integrate}` + 按连通分量独立检查点、世界变换后 2D 投影平面锁定 `overlap` 与 `Slice` 惰性物化粒子几何)、全局只读 `AssetRef` 边界(`Font` 严格归 `GenKernel::TextOutline` 独占,D27/D39)、静态 `EntityId` 寻址闭合与非寻址 `DerivedPaths` 几何流(D18/D33)、真值模型与线编解码严格分离(D25/D34/D41/D42)、渲染单管线同构与 L4 交互直出命令(D29/D32)+ `lens_mask` 及 D40/D43/D46 双向透镜语义不变性（`PureExpr` 静态读集与 `Sample`/`BoxXform`/`LbsDeform` 源流形本体投影 + D46 有限规范仿射结构范式 `sample(M, u)` / `a * sample(M, u) + b` 逆向写回与结构外端口的只读+跳转连线锁定、防 CAS 膨胀,D36/D40/D43/D46）、D38/D39 L4 只展开不落盘无状态语义宏（4 类最小正交基含专责参数化图形的 `macro.draw_shape` 展开为 `tx { intent, cmds }` 并在进 L1 前自我湮灭、确定性派生 ID、`mo2d/macro/*` 与 `mo2d/operator/Gen` D19 静态自描述、按确定性 ID 幂等 Upsert 调和、零真值/AOT 痕迹）、含 D40 规范化与 `GenCapMask` 死核树摇的单一 IR AOT 多目标降维与 Effect-as-Data
* [vision.md](vision.zh-CN.md) - 愿景:人和 AI 同为一等用户的 2D 引擎（自举 ECS 真值，2D 线可视化）——第一性原理（D41/D42/D44/D45 纯化 `LineCore` 含 `CurveKernel`/`ChannelKernel` + `RenderNode.transform` + `FillSource::Gradient { kind, axis, ramp }` 与 `Solve.targets` + 独立 `EventLog`）、AI 时代引擎六部件（D20/D36 无权限单一 `PureExpr` IR 与零沙箱）、分工原则
* [whitepaper-v9.md](whitepaper-v9.zh-CN.md) - **mo2d 技术白皮书 v9.0（五公理正交内核与 Lean 4 构造性机证版）**：纯 2D 曲线复形 `CurveComplex`（共边零缝隙填色、静态 `PosWeight > 0`、无界对数半径 `rho`、统一渐变笔触与双边扩散曲线）、构造期无环 `SceneTree` + 正交 `Clip(FaceId)` + 四态 `BlendMode`（`Normal | Multiply | Screen | Add`）、以可复合 `LawfulLens` 与统一 `SimplexWeights` `BlendSpace`（`SphereRigMatter`/`SkeletonMatter`/`Stage3DMatter`/`TimelineMatter`/`ParticleMatter`/`BitmapMatter`）驱动的无形 `Matter` 与无环 16 步 RK4 $SE(2)$ SVF `WarpDAG`、支持人机往复共创（无损 `Coalesce`/`SemanticDiff`、不相交 Rebase、`human_protected_safety`）与造车/开车能力封装（`PublicInterface` + 内部升级向后兼容）的三元平权 `Op`，全量在 Lean 4.14.0 构造性机证（`formal/Mo2dV9/`，0 `sorry` / 0 `Classical.choice` / 0 自定义 `axiom`）
* [specs/index.md](specs/index.zh-CN.md) - 工程规格书子目录（`docs/specs/`）：收录 [RFC-001 (v3.0 / v8.0 SF, `mo2d-stroke`) 射影笔画存储核布局、MVCC 叠层与严格可逆 `StrokeOp`](specs/01-stroke-arena-layout.zh-CN.md)、[RFC-002 (v3.0 / v8.0 SF, `mo2d-field-gpu`) 统一场 SDF、$SE(2)$ 李代数旋量场与射影 GPU 管线](specs/02-field-sdf-gpu-pipeline.zh-CN.md)、[RFC-003 (v3.0 / v6.0 SF, `mo2d-field-wast`) 一元 `FieldFn` ABI 与无内存纯值 SSA WAST](specs/03-field-wast-abi.zh-CN.md)、[RFC-004 (v5.0 SF, `mo2d-seeds`) 3D 张量投影成线与可形变参考几何自动权重场](specs/04-field-manifold-3d-4d.zh-CN.md)、[RFC-005 (v5.1 SF, `mo2d-stroke / ai-stylus`) 人机同构虚拟笔触协议与零翻译直通规范](specs/05-ai-stylus-protocol.zh-CN.md)
* [genesis-seed-world/index.md](genesis-seed-world/index.zh-CN.md) - 创世母本画布蓝图子目录（`docs/genesis-seed-world/`）：[创世母本标准库（v5.0 SF 正交十母本精简版）](genesis-seed-world/standard-library.zh-CN.md)、[Part 1 核心物理/蒙皮/媒介/效应母本集](genesis-seed-world/core-physics-loops.zh-CN.md)（9 个母本）与 [Part 2 可形变参考几何、3D 张量成线与 4D 母本集](genesis-seed-world/spatial-compass-loops.zh-CN.md)（8 个母本）
* [whitepaper-v8.md](whitepaper-v8.zh-CN.md) - *(已废弃，由 v9.0 替代)* mo2d 技术白皮书 v8.1（形式化验证与数值反例门禁闭合版，审计记录见 `formal/Mo2d/WhitepaperAudit.lean`）
* [whitepaper-v7.md](whitepaper-v7.zh-CN.md) - *(已废弃，由 v8.0 SF 替代)* mo2d 技术白皮书 v7.0（AI 原生三元共生与 SF 数学公理不动点终极版）
* [whitepaper-v6.md](whitepaper-v6.zh-CN.md) - *(已废弃，由 v8.0 SF 替代)* mo2d 技术白皮书 v6.0（零冗余公理与异构硬件终极定稿）
* [whitepaper-v5.md](whitepaper-v5.zh-CN.md) - *(已废弃，由 v8.0 SF 替代)* mo2d 技术白皮书 v5.1（线–场架构定稿版）
* [whitepaper-v4.md](whitepaper-v4.zh-CN.md) - *(已废弃，由 v8.0 SF 替代)* mo2d 技术白皮书 v4.4（通用场参考线与 GPU 常驻异构四核版）
* [whitepaper-v3.md](whitepaper-v3.zh-CN.md) - *(已废弃，由 v8.0 SF 替代)* mo2d 技术白皮书 v3.0（多尺度嵌套笔画超图）
* [landscape.md](landscape.zh-CN.md) - 全景调研:传统与 AI 动画软件——概念清单、本质 vs 偶然、学习成本证据、AI 工具可控性判定(F1–F13)
* [ai-era.md](ai-era.zh-CN.md) - AI 时代替代审计:动画软件全部概念与环节按 SVML 模式逐项判定(词锚定源、时间轴投影化);替换/半替/保持判定+提案 P1-P5(待 owner)
* [vector-tools.md](vector-tools.zh-CN.md) - 主流矢量编辑器工具清单对比与最小工具集(六工具+四面板+撤销;mo2d 中四面板即四组按需展开投影线;D38/D39/D44 映射:参数化基础图形归 L4 `macro.draw_shape`→原生 `LineCore`,布尔/偏置/文本归 3 核 `Gen`,D42 默认 `Media` 静止坐标 UV 投影与 D44 `Paint` 归一化 `t ∈ [0, 1]` 剖面查表/`FillSource::Gradient { kind, axis, ramp }`,含落地状态)
* [line-model.md](line-model.zh-CN.md) - **万物皆线**(核心):D42/D44 纯化为严格 `T ∈ {Vec3, Scalar, Color}`、零 `Vec2` 例外与分域正交 `CurveKernel`/`ChannelKernel` 的连续类型化 1D 流形(`LineCore` / `Manifold<Domain, T>`,独立 `EventLog`,D22/D26/D42/D44)、正交 ECS 组件取代三级属性回退(D16)、正交和类型 `RenderNode`(含 D41 `transform: Transform`) + 经 `PaintSource` 引用并持按 D44 归一化 `[0, 1]` L3 采样剖面、`FillSource::Gradient { kind, axis, ramp }` 与 D42 静止坐标 `Media` UV 的 `Paint` 组件(D27/D30/D34/D36/D42/D44)、4 种算子（含 D36/D41/D42 `Map { target, expr: PureExpr }`、D39/D44 坍缩 3 核 `Gen { kind: GenKernel }`、D45 经 `Solve.targets` 独占受约束 `LineCore.pos` 写入的 `Solve` 与 D35/D42 `Fold` 双时钟分片）、十大映射与唯一非线边界(全局只读 `AssetRef` 边界,`Font` 归 `GenKernel::TextOutline` 独占,D27/D39)
* [line-projection.md](line-projection.zh-CN.md) - 1D 流形与双向透镜(D14/D17/D29/D32/D36/D40–D46):真值层统一为单一连续 1D 流形 + 独立 `EventLog`(D42/D44),视图层统一为由显式 `lens_mask` 控制的双向透镜(`Frame = Render(doc, tick, camera, lens_mask)`,渲染走单一图元管线、交互在 L4 直出 `Command` 并废除写回 `Map`,零隐藏会话态,D40/D43/D46 源流形本体投影——由 `PureExpr` 静态读集与 `Sample`/`BoxXform`/`LbsDeform` 内置原语引用驱动、废除脆性外层 AST 模板匹配 + D46 有限规范仿射结构范式 `sample(M, u)` / `a * sample(M, u) + b` 逆向写回与结构外端口只读+跳转连线锁定防 CAS 膨胀 + L1 无损代数规范化)、GPU 论证缩范围、单一 per-tick 调度
* [moho-mapping.md](moho-mapping.zh-CN.md) - Moho 概念逐项映射:点线属性关系全表(完整属性值/关系参数词表)
* [relations.md](relations.zh-CN.md) - RenderNode、Paint 与计算算子(D15/D30/D31/D33–D37/D39–D46):正交和类型 `RenderNode`(D41 `transform: Transform` + `RenderContent` + 显式 `PaintSource` + D37 零 `is_3d`/`depthMode` 开关 `order` 前序与 `DepthFunc::LessEqual` 及非默认 `Scope` 拍平屏障) + 正交 `Paint`(持按 D44 归一化 `t ∈ [0, 1]` L3 采样的 `width_profile`/`color_profile`、`FillSource::Gradient { kind, axis, ramp }` 双失效边、D42 静止坐标 `Media` UV 与 `LineCore → RenderNode` 纯失效边) + 4 种纯计算算子(`Map` 用原生 `Vec3`,含 `box_xform -> Transform`、`lbs_deform` 确定性 `falloff`、D40 L1 无损代数规范化及 D43/D46 有限规范仿射透镜反演;D45 `Solve` 经 `Solve.targets` 成为受约束 `LineCore.pos` 的唯一写入方;D39/D41/D44 坍缩 `Gen` 锁定 `RenderNode.transform` 之前局部 2D XY 仅含 3 闭合拓扑核 `Bool2D`/`Offset2D`/`TextOutline`、`GeomSource` 级联与静态 `GenCapMask`,`Fold` 消费独立 `EventLog` 且 `overlap`/命中测试在世界变换后严格锁定 2D 投影平面)、按实体 `CausalStore`/`SigmaSlot` 与双时钟 `FoldKernel`(`Slice ∘ Fold`)、非寻址 `DerivedPaths` 几何流闭合静态 `EntityId` 寻址与统一 `PureExpr` `Map` 算子
* [ai-interaction.md](ai-interaction.zh-CN.md) - AI 原生交互:舞台即界面,控件即线,D40/D43/D46 人机共编语义不变性（AI 对 `PureExpr` 的代数等价改写永不破坏舞台双向透镜,配合 D46 有限规范仿射结构范式逆向写回与只读+跳转连线锁定防 CAS 膨胀）,D42 可逆 `EventLog`,D38/D39/D45 L4 无状态声明式语义宏（`Macro -> tx { intent, cmds }`、4 类正交宏基含 D39 专责参数化图形的 `macro.draw_shape`、D41/D42 `macro.framed_scope`/`macro.rig_chain` 与 D45 `Solve.targets` 接线、按确定性 ID 幂等 Upsert、`mo2d/macro/*` 与 `mo2d/operator/Gen` D19 静态自描述）,一切操作皆命令;MCP apply/list/screenshot + 一等 Query ECS 只读;统一无权限 `PureExpr` `Map` 安全边界(D20/D36)
* [vernacular.md](vernacular.zh-CN.md) - 生活概念层:小白零术语创作——生活词字典、D38/D39/D44 L4 只展开不落盘无状态语义宏直接编译至可逐点寻址原生真值（`CurveKernel`/`ChannelKernel`,参数化图形零烘焙）、六步交互循环、十条设计规则、验收门 N1–N5
* [architecture.md](architecture.zh-CN.md) - 架构草案:分层（含 D38/D39 L4 无状态语义宏、D40/D43/D46 L1 无损代数规范化与 L4 有限规范仿射结构范式反演且零污染 L2 前向纯签名、D41 `RenderNode.transform` 乘法复合、D42/D44 纯化 `LineCore` 含 `CurveKernel`/`ChannelKernel` + 独立 `EventLog`、D45 `Solve.targets`,及 `mo2d/macro/*` / `mo2d/operator/Gen` D19 虚拟视图）、文档模型、单一 `PureExpr` IR(D20/D36/D40–D42)、全局 `AssetRef` 边界(`mo2d/boundary/AssetRef`,D27)、AOT 与 GPU 策略（含 D40 AOT 降维前规范化、D39 编译期 `GenCapMask` 在 `--target wasm` 中的死核静态树摇与 `--target svg` 编译期 `<path d="...">` 烘焙、D37 零开关 `order` 前序 + `DepthFunc::LessEqual` 与非默认 `Scope` 离屏拍平、D41 $O(1)$ GPU `RenderNode.transform` 复合、D36/D44 逐列 `PureExpr` SIMD/WGSL Compute 与 `inval.rs` 双 `Gradient` `axis`/`ramp` + `Paint` 标脏边、D35 无耦合 `FoldKernel::Integrate` WGSL Compute 卸载与按分量检查点）(status: draft)
* [decisions.md](decisions.zh-CN.md) - 架构决策注册表(D1–D46):全项目唯一冻结决策索引,按语义分组并逐项标注落地状态(含 D14 1D 流形+双向透镜、D15 渲染树+算子(D31 后 4 种)、D16 正交 ECS 组件、D17 显式 `lens_mask`、D18 `(LineId, u)` 寻址废除 `Anchor` 提升、D19 静态 Schema 虚拟 `Query ECS` 视图、D20 AOT 多目标编译与 `PureExpr`、D21 现实副作用 Effect-as-Data、D22 类型化 1D 流形 `Manifold<Domain, T>`、D23 纯化 `Map`/`Solve` 边界、D24 渲染作用域与叶子图元语义及变换框归属 `Map`、D25 内存真值模型与线编解码严格分离、D26 曲线/轨道核统一与剥离仅渲染段可见性与跨区 `closed`、D27 全局 `AssetRef` 边界与纯视觉画笔、D28 裸线零隐式形与 `Fold` `EventLog`、D29 透镜自举同构约束、D30 单一递归 `RenderNode` 与独立 `Paint` 正交组件、D31 编译期可内联 `Map` 与变长拓扑派生 `Gen` 拆分、D32 透镜渲染单管线同构与 L4 交互直出命令并废除写回 `Map`、D33 区分非寻址派生几何流 `DerivedPaths` 并闭合静态 `EntityId` 寻址模型、D34 `RenderNode` 正交和类型重构为 `RenderContent` + 显式 `PaintSource`、D35 按实体分片 `CausalStore`/`SigmaSlot` 与双时钟 `FoldKernel::{Discrete, Integrate}` + 按分量独立检查点与 `Slice` 惰性物化、D36 `Map` 算子彻底坍缩为 `Paint` L3 采样剖面/渐变 + 单一 `PureExpr` 含 3 内置原语 `sample`/`box_xform`/`lbs_deform` 与 L4 创作宏、D37 零 `is_3d`/`depthMode` 开关 `order` 前序 + `DepthFunc::LessEqual` 2.5D 契约、非默认 `Scope` 离屏拍平屏障及 `Gen`/`Fold` 2D 锁定、D38 L4 声明式无状态语义宏只展开不落盘展开为 `tx { intent, cmds }` 与 4 类最小正交宏基、`mo2d/macro/*` D19 静态自描述及幂等 Upsert 调和、D39 `Gen` 坍缩为闭合 3 类不可约局部 2D XY 拓扑核 `Bool2D`/`Offset2D`/`TextOutline`、参数化基础图形逐出至 L4 `macro.draw_shape` 与 `visual-hull`/`loft` 迁至 L4 创作命令及编译期 `GenCapMask` AOT 死核静态树摇、D40 双向透镜语义不变性之源流形本体投影与 L1 无损代数规范化、D41 `RenderNode.transform` 仿射坐标系与非刚性 `Map` 变形正交分离（含 `box_xform(rest_box, curr_box) -> Transform`）、D42 纯化 `LineCore` 严格为 `T ∈ {Vec3, Scalar, Color}` + 分离离散 `EventLog` + 确定性 `lbs_deform` `falloff` 淘汰幻影 `weights: EntityId` 与默认静止坐标 `Media` UV 投影、D43 将 D40 L4 逆向写回简化为精确仿射反演与只读+跳转连线锁定、D44 统一 L3 流形消费契约为 `FillSource::Gradient { kind, axis, ramp }`、分域正交 `CurveKernel`/`ChannelKernel`、归一化 `[0, 1]` 剖面查表与零 `Vec2` 例外、D45 经 `Solve.targets` 让 `Solve` 成为受约束 `LineCore.pos` 唯一写入方从而实现 D23 单写者 100% 零例外、D46 将 D43 L4 逆向写回封顶于有限规范仿射结构范式以防 L1/L4 膨胀成 CAS)
* [file-format.md](file-format.zh-CN.md) - 文件格式:设计建议与参照(信封草案/Tick 时间/真值与线编解码分离 D25·D34·D41·D42·D44·D45 显式 `"kind"` 与 `"paint"` 标签·身份 `"transform"` 省略·`CurveKernel`/`ChannelKernel` 编码映射·B5 `z=0` `Manifold<Space, Vec3>` 网格·`Solve.targets` 接线·独立 `EventLog`·D36/D44 `PureExpr` `Map` 与 `Paint` 归一化 `[0, 1]` 剖面/`FillSource::Gradient { kind, axis, ramp }` 引用/`paintRef`·`style.set` 与 `--BLOBS--` `AssetRef` 边界 D27/D30/D34/双形态/glTF·vectorcraft·maop 参照表)
* [mvp.md](mvp.zh-CN.md) - Phase A(MVP)已完成里程碑归档:A1–A6 交付物与八条已达成完成定义;冻结决策 D1–D13 已迁至 [decisions.md](decisions.zh-CN.md)
* [roadmap.md](roadmap.zh-CN.md) - 路线图 v4:六部件→阶段映射;A MVP(含舞台)/B 性能与词表/C AI 生态
* [3d-extension.md](3d-extension.zh-CN.md) - 3D 扩展路径:四条语义规则+六项预防决策(Vec3 从第一天);D11、D37 与 D41:保留单一 `order`+`LessEqual` 3D 渲染器(零 `is_3d`/`depthMode` 开关、含 `RenderNode.transform` 仿射 `Vec3` 幺半群 $M_{\text{world}} = M_{\text{parent}} \cdot M_{\text{local}}$ 与非默认 `Scope` 离屏拍平,`Map`/`Solve` 用 `Vec3`,`Gen` 锁定 `RenderNode.transform` 之前局部 2D XY,`Fold` 锁定世界变换后 2D 投影平面),永不做 3D 创作交互界面与 Phase D,mo2d 名实俱为 2D
* [lines.md](lines.zh-CN.md) - vision §0 之下的时间与流算子专题(fold 与 slice)——两个普适算子及其在已交付门上的落点;为编号未定的候选生成关系切片铺垫
* [legal-risks.md](legal-risks.zh-CN.md) - 法务风险登记册:GPL 隔离/商标/净室/语料红线/许可证待办(八项行动清单)
* [h2o-decompose-survey.zh-CN.md](h2o-decompose-survey.zh-CN.md) - 调研:h2o-video-decompose(测量+派工+验收;canvas2d+js 合同)
* [reference-derive.zh-CN.md](reference-derive.zh-CN.md) - 可参考对象与派生链(视频层、白模管线、填充对账)
* [renderer-survey.zh-CN.md](renderer-survey.zh-CN.md) - 渲染器调研:Rive 管线与 GPv3 对照(参照系分工、借鉴清单)
* [glossary.md](glossary.zh-CN.md) - 术语表(中英对照)

# 相关资源(bundle 之外)

* **Moho 格式事实**(字段名/默认值/通道码——事实不受版权保护):本 bundle 内的汇总见
  [moho-mapping.md](moho-mapping.zh-CN.md) 与 [file-format.md](file-format.zh-CN.md);
  一手研究存于外部私有知识库,不随本仓库分发。
* **工程范式**(分层/命令注册表/版本化 JSON/MCP):本 bundle 内的汇总见
  [architecture.md](architecture.zh-CN.md) 与 [ai-interaction.md](ai-interaction.zh-CN.md)。
* **Moho 官方教程语料**(Moho Pro 14.4 的 .moho 工程):**永不进入本仓库**
  (版权红线——见 [legal-risks.md](legal-risks.zh-CN.md) R4 与根目录 `AGENTS.md`)。
