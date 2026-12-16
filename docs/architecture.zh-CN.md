---
type: Design Document
title: "架构草案:分层、文档模型、GPU 策略与格式原则"
description: 真值层的工程化——ECS 单一真值层与 3 种严格正交核心组件(D42/D44 纯化为 `T ∈ {Vec3, Scalar, Color}` 并分域正交持有 `CurveKernel` / `ChannelKernel` 的 `LineCore`、D41 新增 `transform: Transform` 且含 `RenderContent` 与 `PaintSource` 的正交和类型 `RenderNode`、持有 L3 只读归一化 `[0, 1]` 采样 `width_profile`/`color_profile` / `FillSource::Gradient { kind, axis, ramp }` 与 D42 拓扑不变静止坐标 `Media` UV 的正交 `Paint`,D30/D34/D36/D41/D42/D44) + 4 种纯计算算子(原生 `Vec3` 下配 L1 无损代数规范化与 `box_xform(rest_box, curr_box) -> Transform` / `lbs_deform(..., falloff, pos)` 的 `Map` 与经 `Solve.targets` 独占写受约束 `LineCore.pos` 的 `Solve` [D45]、在 D39/D41/D44 下锁定 `RenderNode.transform` 之前局部 2D XY 并坍缩为 3 类不可约拓扑核 `Bool2D`/`Offset2D`/`TextOutline` 且支持编译期 `GenCapMask` AOT 死核树摇的 `Gen`、按实体分片 `CausalStore`/`SigmaSlot` 与双时钟 `FoldKernel` 及消费独立 `EventLog` 并在世界变换后 2D XY 投影求交的 `overlap`/命中测试 `Fold`,D31/D35–D42) + 静态 Schema 虚拟 `mo2d/*` Query ECS 元数据视图(含 `mo2d/macro/*` 与暴露 `GenCapMask` 静态链接标签的 `mo2d/operator/Gen`,D13/D19/D30/D38/D39,废除启动命令脚本回放)、L0–L4 分层(含 D38 L4 无状态只展开不落盘语义宏展开为 `tx { intent, cmds }` 并在进 L1 前自我湮灭，以及 D40/D43/D46 源流形本体投影配合严格运行于 L4、不改动 L2 正向求值签名的 `sample`/`a * sample + b` 有限标准仿射范式反演与只读+跳转连线锁定)、AI 的 Query ECS 通道、渲染层 GPU 策略(CPU oracle + wgpu 遵循 D37 零 `is_3d`/`depthMode` 开关单一 `RenderNode.order` 前序 + `DepthFunc::LessEqual` 管线与非默认 `Scope` 离屏拍平屏障)、存储格式原则。
tags: [architecture, gpu, damage-rendering, storage-format, layering, events, d25, d26, d27, d30, d31, d33, d34, d35, d36, d37, d38, d39, d40, d41, d42, d43, d44, d45, d46]
status: draft
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-16T07:32:19Z" }
sources:
  - id: line-model-doc
    resource: /line-model.md
    title: "本 bundle:万物皆线"
  - id: relations-doc
    resource: /relations.md
    title: "本 bundle:关系即函数"
  - id: bui
    resource: https://github.com/ppmpreetham/BUI
    title: "BUI(Blender UI 解耦库)——损伤渲染/实例化 uber-shader/双渲染器奇偶校验的工程参照(GPL,净室借鉴)"
---

[English](architecture.md) | **简体中文**

# 架构草案

> **统一定位**——mo2d 是人和 AI 同为一等用户的 2D 引擎——底层为 flecs 式自举 ECS 真值层，面向人为 2D 线可视化层（一切皆实体，实体皆可可视化，故一切皆线）。
> 完整陈述见 [vision.md](vision.zh-CN.md) §0。

> **本文职责**:真值层的工程化——分层、ECS 存储、自举及其持久化边界、AI 的 Query ECS
> 通道、GPU 策略、格式原则。人这一侧的线投影规格见
> [line-projection.md](line-projection.zh-CN.md)。

> 状态:**草案**。本文只定分层与原则,不做 crate 级设计。

## 1. 文档模型

**扁平实体/组件存储(D42 纯化为 `T ∈ {Vec3, Scalar, Color}` 的 `LineCore`、D41 含 `transform: Transform` 且含 `RenderContent` 与 `PaintSource` 的正交和类型 `RenderNode` 与正交 `Paint` 组件;D27/D30/D34/D41/D42) + 计算算子图(`Map`/`Gen`/`Solve`/`Fold`;D31) + 独立离散 `EventLog` 输入流(D42) + 全局只读 `AssetRef { uri, kind }` 边界(D27/D31)。**

- 没有 vectorcraft 式的刚性 Node 树:层/群组/图形统一为 DAG 之外的递归 **`RenderNode`**
  组件,嵌套即 `RenderContent::Scope { children }` 的递归组合(在 D24/D34 下与几何图元叶子严格隔离;[relations.md](relations.zh-CN.md));
- 文档级参数(帧率、色彩空间、舞台尺寸)= **根实体**的组件字段;
- 数据骨架见 [line-model.md](line-model.zh-CN.md) §5。

与既有工程的关键差异:

| | vectorcraft / AniCraft | mo2d |
|---|---|---|
| 组织 | 刚性 Node 树(Layer/Group 容器类型) | 扁平 ECS + 递归渲染树(`RenderNode`) + 正交 `Paint` + 算子图 |
| 领域概念 | 各自数据类型(Path/Bone/Text/…) | 3 种正交 ECS 组件(`LineCore`/`RenderNode`/`Paint`) + 2D 双向透镜 |
| 行为 | 特性代码各写各的 | 4 种纯计算算子(`Map`/`Gen`/`Solve`/`Fold`) |

## 2. 分层(L0–L4)

| 层 | 职责 | 说明 |
|---|---|---|
| L0 几何 | 线/节点求值、贝塞尔展平、命中测试 | 纯函数,无文档概念 |
| L1 文档 | 实体/组件表(D42/D44 纯化严格 `T ∈ {Vec3, Scalar, Color}` 并分域持有 `CurveKernel`/`ChannelKernel` 的 `LineCore`、D41 含 `transform: Transform` 与 `RenderContent`/`PaintSource` 的正交和类型 `RenderNode` 与走普通 ECS 组合的正交 `Paint` 组件,D16/D27/D30/D34/D41/D42/D44)、计算算子图(`Map`/`Gen`/`Solve`/`Fold`,D31；含 D40 对 `Map` `PureExpr` 的写入/编译期无损代数规范化遍与 D45 `Solve.targets`)、独立离散 `EventLog`(D42)、全局只读 `AssetRef { uri, kind }` 边界(分流至 `Paint`、`Gen`、`Fold`) | 文档模型本体 |
| L2 求值引擎 | 计算算子 DAG 拓扑序求值、时间采样、动态积分(`Gen` 在 `RenderNode.transform` 之前锁定局部 2D XY、`Solve` 经 `Solve.targets` 成为受约束 `LineCore.pos` 的唯一独占写者 [D45]、`Fold` `overlap`/命中测试在累计世界 `RenderNode.transform` 投影回 2D XY 后求交,D41) | 确定性核心;分层并行（纯正向求值签名不受 L4 逆向拖拽解析侵入，D40/D43/D46） |
| L3 渲染与计算 | CPU oracle 参考渲染器 + GPU(wgpu/WebGPU),`Frame = Render(doc, tick, camera, lens_mask)`(D17),`RenderNode.transform` 矩阵相乘复合($M_{\text{world}} = M_{\text{parent}} \cdot M_{\text{local}}$,D41),`Media` 静止坐标 UV 投影(D42),单一 `RenderNode.order` 前序 + `DepthFunc::LessEqual` (`<=`) 管线与非默认 `Scope` 离屏拍平隔离屏障(D37,零 `is_3d`/`depthMode` 开关) | 变宽线三角带、闭合线填充细分、绑定顶点混合、compute 模拟/并行求值 |
| L4 交互 | 命令注册表、无状态声明式语义宏（D38：4 类正交宏基确定性展开为 `tx { intent, cmds }`，L1/L2/L3/AOT/`.mo2d` 零痕迹）、D40/D43/D46 源流形本体透镜投影 + L4 有限标准仿射范式反演（仅 `sample(M, u)` 或 `a * sample(M, u) + b`, `|a| > ε` 且零其他可写 `Sample`，直接 `s' = (y' - b)/a` 写回）与只读+跳转连线锁定（绝不扩张为 CAS）、JSON 命令流、MCP server、AI 宿主 | 一切操作皆命令([ai-interaction.md](ai-interaction.zh-CN.md)) |

### 2.1 分工落地:AOT 多目标编译 + 统一 `PureExpr` 与 `GenKernel`(D20 / D31 / D36 / D39)

"更多能力交给 AI、引擎专注性能"的边界在工程上落地为三条:

1. **内置热路径核收缩**:引擎只保留**每帧热循环**的内置实现——迭代约束求解(`Solve`，D45 下经显式 `Solve.targets` 成为受约束 `LineCore.pos` 的唯一独占写者)、
   因果步进(`Fold`)、统一 `PureExpr` 保拓扑 `Map` 求值（仅含 3 个内置数学原语 `sample(manifold_id, u_expr)`、`box_xform(rest_box, curr_box) -> Transform`[D41] 与 `lbs_deform(rest_bones, curr_bones, falloff, pos)`[D42] 及 `self.rest_pos`/`self.u`）、坍缩为 `RenderNode.transform` 之前局部 2D XY 3 类拓扑核的 `Gen`（`Bool2D`、`Offset2D` 含归一化 `t ∈ [0, 1]` → `[u_min, u_max]` `width_profile`、`TextOutline`，统一接收 `GeomSource::{Intervals, Derived}`，D39/D41/D44）、以及 L3 渲染（含 D41 `RenderNode.transform` 矩阵复合、D42 静止坐标 `Media` UV 投影与 `Paint` 归一化 `[0, 1]` `width_profile`/`color_profile` 及 `FillSource::Gradient { kind, axis, ramp }` 的 L3 连续采样，L2 DAG 零执行，D36/D44）；其余"特性"（参数化基础图形——圆/椭圆、矩形/圆角矩形、正多边形、星形、网格——以及 `track`/`oscillate`/`propagate`/`share`/`bind`/`transformBox`、带框容器、极坐标骨骼链、自动绑骨、口型同步和一次性创作期重拓扑 `visual-hull`/`loft`）不再分立进引擎枚举分支，而是严格在 L4 经 D38/D39 无状态声明式语义宏（4 类最小正交宏基：`Macro(intent_args, read_only_snapshot) -> tx { intent, cmds }`，按确定性 ID 幂等 Upsert 调和并在进 L1 前自我湮灭）或 L4 创作期命令展开为标准 `LineCore`/`RenderNode`/`Paint` 与 `Map`/`Solve`/`Fold` 图固化为数据（L1/L2/L3/AOT 零宏实体、零宏组件、零宏编译分支）;
2. **单一 `PureExpr` IR 与 L1 无损代数规范化(零枚举/自定义分裂、零二级沙箱,D20 / D31 / D36 / D40–D46)**:不再叠床维护 `JSON → 关系 IR → Wasm 沙箱缓存` 三层栈，也不再维护“硬编码枚举 + 自定义 AST”两套并行路径——全部 `Map` 算子函数体在 `.mo2d` 中统一存为紧凑、无权限的 **`PureExpr`**（算术/三角/向量/颜色/`lerp`/`select`、只读 `self.rest_pos`/`self.u`，以及仅有的 3 个数学原语 `sample`/`box_xform`/`lbs_deform`；零指针、零 IO、零无界循环、零动态内存分配）。在持久化/校验 `Map { target, expr }` 或降维求值/AOT 前，**L1 执行确定性无损代数规范化遍**（`1.0 * x -> x`、`x + 0.0 -> x`、`lerp(a, b, 0.0) -> a` 与纯常量折叠；D40 第三刀），使 `.mo2d` 存储、`Query ECS` 读取与 AOT 产物始终保持最简规范态。`PureExpr` 即唯一 IR：静态遍历即可自动提取完整读集供 DAG 调度、`inval.rs` 与 D40/D43/D46 源流形本体透镜投影使用（而 L4 在舞台逆向拖拽期仅对经 L1 规范化后的有限标准仿射范式 `sample(M, u)` 或 `a * sample(M, u) + b` [`|a| > ε` 且不含其他可写 `Sample`] 执行仿射反演，范式外一律锁定为只读+跳转连线，绝不扩张为 CAS 也绝不改动 L2 正向求值纯函数签名），语法本身即安全（无需二级 Wasm 沙箱）、人机直接 diff；**AI 生成 → 过确定性门(命令重放字节相等)→ 才入库**;
3. **运行时永不调 AI**(一票否决,见 [vision.md](vision.zh-CN.md) §6);离线播放与导出产物完全脱离 AI。

### 2.1.1 AOT 多目标降维编译、`GenCapMask` 静态树摇与现实副作用 `Effect-as-Data`(D20 / D21 / D31 / D33 / D35 / D36 / D39 / D40 / D41 / D42)

因为 `.mo2d` 文档本质是一张**静态类型数据流图**(`LineCore` + `RenderNode`/`Paint` + `Map`/`Gen`/`Solve`/`Fold` + 独立 `EventLog`),
静态 `EntityId` 集合、从 `Map` `PureExpr` 静态提取的 DAG 依赖、单一无权限 `PureExpr` IR（消灭枚举 vs 自定义双路降维，D36；在 D40 下经写入/编译期无损代数规范化）、封闭 3 变体 `GenKernel`（`Bool2D`/`Offset2D`/`TextOutline`，零动态反射）推导出的编译期静态能力掩码 **`GenCapMask ⊆ {BOOL_2D, OFFSET_2D, TEXT_OUTLINE}`**(D31/D33/D39)与双时钟 `FoldKernel::{Discrete, Integrate}` 因果分片(D35)在编译期 100% 已知,因此将复杂度全部前移至**编译期(AOT)**,交付端零通用运行时、零二级沙箱:

1. **真值层 = `.mo2d` JSON**(1D 流形 + `RenderNode`/`Paint` + 算子 + `PureExpr` + `EventLog`)——AI 可读、可 diff、可 schema 校验、
   字节确定,永不替换为二进制 Wasm(以二进制 Wasm 作源文件会摧毁 AI 可读性、规范哈希、DAG 可见性与字段级编辑);
2. **AOT 多目标降维编译与静态死核树摇(交付物零通用运行时,D20 / D31 / D33 / D35 / D36 / D39 / D40 / D41 / D42)**:AOT 编译器在编译期完成静态校验、对 `PureExpr` 运行 D40 无损代数规范化遍、DAG 展开、扫描全部 `Gen { kind: GenKernel }` 推导出 **`GenCapMask ⊆ {BOOL_2D, OFFSET_2D, TEXT_OUTLINE}`**、以**唯一统一路径**在闭合静态 `EntityId`/固定 SoA 缓冲上内联特化 `Map` `PureExpr`（含 `sample`/`box_xform`/`lbs_deform` 与 `self.rest_pos`/`self.u`）、隔离发射非寻址 `DerivedPaths` 的变长 `Gen` 几何核以及分流 `FoldKernel::Discrete` 与无跨时钟耦合 `FoldKernel::Integrate`,直接输出各平台原生/标准产物:
   - **`--target svg`**:编译期由 CPU Oracle 求值指定 `tick`(或将经规范化的单轨 `sample(track_id, tick)` `Map` 降维为声明式 SVG/CSS 动画),将 `RenderNode` 树(含复合 `RenderNode.transform`)、`Paint`(含归一化 `t ∈ [0, 1]` `width_profile`/`color_profile`、静止坐标 `Media` UV 与 `FillSource::Gradient { kind, axis, ramp }`)与全部 `Gen` / `Slice` 物化的 `DerivedPaths` 路径直接烘焙为 `.svg` 内的标准 `<path d="...">`(0 JS、0 运行时体积);
   - **`--target wgsl`**:将统一 `Map` `PureExpr`(含基于 `self.rest_pos`/`self.u` 的整列逐点更新)及无跨时钟连线的 `FoldKernel::Integrate` 240Hz Verlet/粒子数值 SoA 循环直接翻译并内联进 WGSL Compute/Vertex Shader,`LineCore` / `SigmaSlot` 打包为静态
     SoA Storage Buffer,L3 顶点/片段/描边着色器直接复合 `RenderNode.transform`（每子树 $O(1)$）并采样只读 `Paint` 剖面/渐变 `LineCore` 及静止坐标 `Media` UV(纯 GPU 硬件执行、零动态分配且零运行期派生实体;发射 `DerivedPaths` 的变长 `Gen` 核与 `Slice` 阶段粒子路径物化留在 CPU Oracle、`--target wasm` 或专用 GPU pre-pass);
   - **`--target wasm`**:将文档的 `FoldKernel::{Discrete, Integrate}` 因果槽位、`Solve` 迭代、`Slice` `DerivedPaths` 物化核与统一 `Map` `PureExpr` 表达式特化编译为单个自包含 `.wasm`
     (导出极简 `step(dt, event)` / `render()`),并依 **`GenCapMask` 执行编译期死核树摇**(D39):纯关键帧/骨骼/物理角色动画（`GenCapMask == ∅`）**100% 裁剪** 2D 布尔裁剪器、偏置核与 TTF/OTF 字体解析器以换取极小 `.wasm` 体积；仅含 `Bool2D`/`Offset2D` 时零链接字体解析代码——纯编译机器码,**不含 mo2d 通用解析器或二级沙箱**;
3. **创作期预览 = 零依赖 CPU Oracle**:人类拖拽与 AI 实时编辑阶段,由纯 Rust 零依赖 CPU Oracle 直接对
   统一 `PureExpr`、`Gen` 3 类 2D 拓扑核（`Bool2D`/`Offset2D`/`TextOutline`）与 `Solve`/`Fold` 零延迟求值,并作为所有 AOT 后端的字节确定性黄金基准(`demo/frozen.json`);
4. **现实副作用 = `Effect-as-Data`(函数式纯核 + 命令式宿主外壳,D21 / D35 / D42)**:执行副作用是不纯的,但**把副作用意图描述为
   纯数据是 100% 纯的**。`Fold` 签名升级为:

   ```text
   Fold: (CausalStore_t, dt, EventLog) → (CausalStore_{t+1}, Effects[])
   ```

   在 **D35 / D42** 下,`FoldKernel::Discrete` 是**唯一允许发射 `Effects[]` 的算子变体**(`FoldKernel::Integrate` 零 `Effects[]`)。算子内部永不直接碰 IO,仅发射结构化纯数据意图(如 `Effect { kind: "http.post" | "audio.play" | "gpio.write", ... }`)。
   外部 **Host Effect Handler**(浏览器 JS、原生宿主,或创作期/冻结门回放时挂载的 Mock/Log Handler)按白名单执行真实副作用,
   并将异步返回作为 `(tick, seq, Event)` 条目追加写回文档的 **`EventLog`** 输入流。画面像素与发射的 `Effects[]` 序列双双保持 100% 字节级确定、安全可撤销且无需沙箱。

可选的 s-expr 书写糖(KiCad 式带名节点、version+generator 头、逐 key 容忍解析;注释只进糖层不进真值)编译到同一份 `.mo2d` JSON 真值。

### 2.2 组件化存储与声明式调度(ECS 为单一真值层)

**目标架构**:自举 ECS 是**单一真值层**——实体 + 组件 + 关系——组件投影器产出面向人的 2D 线视图
([vision.md](vision.zh-CN.md) §0、[line-projection.md](line-projection.zh-CN.md) §2)。现有引擎 v1 是
历史 MVP:扁平 `lines + relations` 文档 + 关系专有字段。它不是并存的第二套模型:收束靠**显式的
v1 → v2/ECS 格式迁移**([file-format.md](file-format.zh-CN.md) §2),迁移后命令协议、关系图与文档
统一寻址同一份实体/组件真值;旧 v1 文档经 MIGRATIONS 链永久可读。

- **组件列(SoA)**:宽度/颜色/zOrder/变换/速度各成列——还清 WASM 评估点名的胖 AoS `Node`(~96B/求值节点)
  旧账,GPU 上传天然 SoA;
- **关系 = 声明访问集 + 纯函数**:`relation bind { read: Bone.WorldXform, write: Node.Position }`——调度器
  从声明派生拓扑序、层内并行与失效(Bevy 式调度;relations.md §2.1 的"声明效应"即此);
- **变更检测替换反向依赖簿记(D36 / D44)**:每列版本计数,算子订阅由 `PureExpr` / `Gen` / `Solve` / `Fold` 静态提取的输入列(`inval.rs` 行为不变、模型更简);对于 L3 采样的 `Paint` 剖面(`width_profile`/`color_profile`)与 `FillSource::Gradient { kind, axis, ramp }`,`inval.rs` 仅建立「剖面 `LineCore` 或渐变 `axis` / `ramp` 任一 `LineCore` 变更 → 标记关联 `RenderNode` 渲染脏」的纯失效边,**L2 DAG 零执行**;
- **动态关系状态显式按实体分列为 ECS 因果槽(`CausalStore = BTreeMap<EntityId, SigmaSlot>`,D35)**:速度/Verlet/粒子纯数值 SoA(`ParticlePool`)与离散状态通道(`Discrete`)按 `Fold` 算子实体各自落入 `SigmaSlot` 列;检查点 `(tick, σ_e)` 按因果连通分量独立结算;
- **零依赖手写**:不引 bevy/flecs——10–100k 行级,排序 SoA 表+版本计数足够(AGENTS CPU-oracle 红线);
  确定性遍历(按实体 id 排序)、确定性合并序——全部过冻结门;
- **未知键透传与热 SoA 真值列解耦(D25)**:目标 v2/ECS 下,外来未知键存入按 `(EntityId, Component, u?)` 索引的稀疏编解码旁表,
  绝不污染热 SoA 真值列;同理,省字节省略规则(`"u"` 省略、空可选数组省略、默认值省略)严格留在 `format.rs` 线编解码层,
  真值层零 `Option` 哨兵与惰性规范化遍;
- **落地四步(每步过 47+ 测试与冻结门)**:①标量列先行(zOrder/width/opacity);②bind/track 改写为
  查询+函数模板;③inval.rs 重实现为变更检测;④胖 Node 退役。

**`LineCore` (`Manifold<Domain, T>`) 是统一的单一类型化连续 1D 流形组件(D14 / D22 / D25 / D26 / D42 / D44)**(owner 2026-11-23 + 2026-12-04 GPU 论证缩范围 +
2026-12-14 D14/D22/D25/D26 + D42 + D44):真值层既不再划分"几何线 / 控制线"两种实体类别,也不再把自变量坐标 `u: i64` 与因变量载荷混为一谈,更不让序列化省字节逻辑泄漏进内存真值。所有连续有序节点序列(轮廓/骨骼/变换框/B5 显式扭曲网格为 `Manifold<Space(Open|Loop), Vec3>` 且 2D 平面网格取 `z = 0`、轨道为 `Manifold<Time, T>` 且严格收窄为 `T ∈ {Vec3, Scalar, Color}`、渐变轴线为 2 节点 `Manifold<Space(Open), Vec3>`、渐变色带为 `Manifold<Space(Open), Color>`、1D 画笔剖面为 `Manifold<Space(Open), Scalar|Color>`)都是携带同一类型化 `LineCore` / `Manifold<Domain, T>` 组件 `{domain ∈ {Space(Open), Space(Loop), Time}, knots(严格单调唯一实参 u: i64 ↦ payload: T), kernels(CurveKernel | ChannelKernel)}` 的实体(严格收窄为 `T ∈ {Vec3, Scalar, Color}` 零 `Vec2` 例外，按分域正交拆分 `CurveKernel::{Linear, CubicBezierSpace}` 于空间 `Vec3` 曲线并禁止空间阶跃 `Step`，以及 `ChannelKernel::{Step, Linear, EaseBezier}` 于时间与标量/颜色剖面；按 D22/D26/D42 废除 `NodePos::Tick`、`Node.value`、逐节点手柄、仅渲染 `segs.visible`、时间域 `closed`,并把允许同 `tick` 多发、无插值核的离散交互 **`EventLog = [(tick: i64, seq: u32, Event)]`** 独立出 `LineCore`;按 D25 在内存中 `u: i64` 恒实参物化);它作为带漆面几何渲染(`RenderNode` 有向流形区间 + `Paint`),由 `Paint` 在 L3 渲染期连续采样(`width_profile`/`color_profile` 经归一化进度 `t ∈ [0, 1]` 映射 `[u_min, u_max]` / `FillSource::Gradient { kind, axis, ramp }`,L2 DAG 零计算,D36/D44),还是作为计算算子输入(`Map`/`Gen`/`Solve`/`Fold`,其中 `Solve` 经显式 `Solve.targets` 成为受约束 `LineCore.pos` 的唯一独占写者,D45),完全由挂载的组件与算子接线决定,而非实体子类。推论:

- **流形函数对所有 `LineCore` 实体普适**:命中测试、包围盒、空间索引、细分、导出、上传——只查
  `LineCore` 的系统、零类型分派;
- **域标签是必需的精度**(舞台/时间/UV):轨道流形在时间域、网格流形在 UV 域;函数按域匹配生效
  (命中测试是舞台域函数);
- **集合几何是派生的**:作用域 `RenderNode` 包围 = 经累计 `RenderNode.transform` 变换后成员之上的只读**双向透镜**(惰性/缓存、不落存储、
  不计规范哈希)——它不是变换方框;方框是作为 `box_xform(rest_box, curr_box) -> Transform` 输入的落盘 1D 流形,直接驱动 `(scope_id, RenderNode, transform)` 在 $O(1)$ 内平移/旋转/缩放整个子树而不改写子代 `LineCore` 节点(D24/D30/D41;
  v1:`group` 关系;拖方框驱动子树坐标系,由成员包围反推方框会成环;`RenderNode` 自身除 `transform` 可由 `Map` 写入外严格留在 DAG 之外)——[line-projection.zh-CN.md](line-projection.zh-CN.md) §1;
- **其余实体一律经双向透镜上舞台**:渲染节点(`RenderNode`,D12/D24/D27/D30/D33/D34/D37/D41 正交和类型渲染树节点:`{ transform: Transform, content: RenderContent, order, clip?, visible, opacity, blend }`,其中 `transform: Transform` 为沿渲染树按 $M_{\text{world}} = M_{\text{parent}} \cdot M_{\text{local}}$ 乘法复合的 `Vec3` 仿射/刚体坐标系幺半群,互斥枚举 `RenderContent` ∈ `{ Scope { children }, Intervals { intervals, fill_rule, paint: PaintSource }, Derived { producer, fill_rule, paint: PaintSource } }`,显式 `PaintSource` ∈ `{ SelfPaint, Shared(EntityId), ClipOnly }`——纯 `Scope` 严禁携带几何,默认 `Scope` 参与全局 `(z, order)` 而非默认 `Scope` 按 D37 自动构成离屏拍平隔离屏障、`SelfPaint` 在 `validate` 中严格要求 `(self, Paint)` 而不再静默降级为遮罩、`Derived` 整块消费 `Gen`/`Fold(particles)` 产出的非寻址 `DerivedPaths` 流,v1 别名 `zOrder` 与 `paintRef`,不含非视觉资产)、独立 `EventLog` 事件(时间戳离散事实)、
  正交 `Paint` 组件/共享实体(D30/D34/D42:独享画笔经 `PaintSource::SelfPaint` 读取 `(self, Paint)`,共享画笔挂载独立实体并由 `PaintSource::Shared(EntityId)` 引用,含拓扑不变静止坐标 `Media` UV 投影,替代写时拷贝样式模板,v1 `styles` + `style.set`)与自举注册表实体(元数据,含暴露外部资产边界与非寻址流的 `mo2d/boundary/AssetRef`、`mo2d/stream/DerivedPaths`、`mo2d/validator/static-addressing` 与 `query_doc(kind="assets"|"derivedStreams")`)各有自己的组件形状;**双向透镜(Lens)**协议把任意
  组件形状映射为 mo2d 原生 2D 图元([line-projection.zh-CN.md](line-projection.zh-CN.md) §2–3)。因此舞台
  从不"只读 LineCore":它经透镜读整个组件世界。统一几何红利属于**渲染层**(§3):1D 流形与
  舞台上可见的双向透镜在那里拍平成同一种段/曲线/图形缓冲;`LineCore` 绝不强加到非流形实体上。

经 owner 独立 ComfyUI 复推验证(2026-11-28——实体=线/群组/负载、组件=参数、系统=关系求值;
见 [log.md](log.md))。


### 2.2.1 静态 Schema 虚拟查询视图(D13 / D19;仅为设计,未实现)

**状态:仅为设计——未实现。** 引擎当前尚未落地 `LineCore` ECS 组件束与完整 `Query ECS` 元数据通道(已核实:`engine/src` 与 `engine/tests` 中无这些标识符)。早期 D13(2026-12-01)曾起草启动时回放规范命令脚本来物化内置实体;**D19(2026-12-14)** 将该机制降维为**静态 Schema 虚拟 `Query ECS` 视图**,完整保留 flecs"内部元数据统一可查"的回报。只读通道排在 C1 之前、两步落地(§2.3),是 C1 前置件。

**为什么静态 Schema 虚拟投影优于命令式运行时自举**:flecs 需要 C 语言运行时 `bootstrap.c`,是因为 C 缺少编译期自描述 Schema。而在 Rust 中,mo2d 的核心组件(`LineCore`/`RenderNode`/`Paint`)、计算算子(`Map`/`Gen`/`Solve`/`Fold`)、内置填充类型与校验规则在编译期已完全确定——且 D13 本身就规定内置 `mo2d/*` 元数据只读不可写、不持久化进 `.mo2d`、且绝不能与原生 Rust 执行分裂。如果仍靠启动时回放命令脚本把它们物化进 ECS 世界,等于白白维护四层偶发防御代码(引导脚本维护、只读写入拦截、`.mo2d` 持久化过滤、舞台默认隐藏过滤)去模拟静态反射。

因此,**`Query ECS` 接口层直接把 Rust 编译期静态注册表映射为虚拟只读的 `mo2d/*` 查询视图**:

| 层 | 覆盖什么 | 生命周期与可变性 |
|---|---|---|
| **引擎内置静态 Schema(`mo2d/*` 虚拟视图)** | 组件 Schema（含 `LineCore` / `RenderNode` / `RenderContent` / `PaintSource` / `Paint`）、资产边界（`mo2d/boundary/AssetRef`）、非寻址派生流（`mo2d/stream/DerivedPaths`）、静态寻址校验规则（`mo2d/validator/static-addressing`）、算子签名(`Map`/`Gen`/`Solve`/`Fold`，其中 `mo2d/operator/Gen` 暴露封闭 3 变体 `GenKernel::{Bool2D, Offset2D, TextOutline}` Schema 与 AOT `GenCapMask` 静态链接标签，D39)、L4 宏参数 Schema 与展开契约（`mo2d/macro/*`，D38）、核心校验规则、内置填充类型、核心命名空间 | **编译期静态 Rust 注册表经 `Query ECS` 按需投影为虚拟只读 `mo2d/*` 视图(D19/D27/D30/D31/D33/D34/D38/D39)**——零启动脚本回放、零运行期 ECS 内存开销、L4 宏零 L1/L2 DAG 与 AOT 落盘负担、天然不可能被误写或泄漏进 `.mo2d` 与默认舞台,且元数据与 Rust 执行逻辑 100% 永不漂移 |
| **用户/AI 扩展实体** | `Map { target, expr: PureExpr }` 算子(直接编写或由 L4 创作宏确定性展开,C1/D36)、共享 `Paint` 实体(v1 `styles` + `style.set`,D27/D30)、场景内容、参数化意图控制实体、用户自定义填充类型 | **可写且随文档持久化**,即普通 ECS 实体;多步复合构建统一走通用原子事务信封 `tx { intent, cmds }`(单一撤销边界,淘汰逐命令手写 `@undo` 特例) |
| **原生种子(永不自举)** | Tick 时钟、SoA 存储、DAG 调度、命令分发、JSON 解析、细分/光栅化、蒙皮数学、GPU 后端 | 纯原生 Rust;文档外媒体与字体/音频经全局只读 `AssetRef { uri, kind }` 边界(`query_doc(kind="assets")`)留在 ECS 外部并按种类分流 |

**查改一体的结构保证**:舞台视图是**双向透镜投影,不是影子状态**——每帧经 `lens_mask`(D17)按需把文档实体投影为 2D 图元;编辑走命令(组件写);视图 = 读数据,编辑 = 写数据,因此不存在同步分歧的可能。

**反抽卡链**(AI 为什么不抽卡):AI 编辑 = 经命令的组件写(小、结构化、可审)→ 确定性 → 门验证 → 人经舞台视图微调。mo2d 里只有 AI 的**初始提案**是生成式的;渲染、重放、编辑全部确定性。

**回报(C1 的前置件)**:静态 Schema 虚拟视图是**自描述的**——所有内置组件、算子签名(声明读写集 + 参数 Schema)、L4 宏 Schema 与展开契约(`mo2d/macro/*`,D38)、内置填充类型与校验规则都在 `mo2d/*` 命名空间下通过**一次 `Query ECS` 调用**可读,并与可写的用户/AI 扩展同处一套查询接口。这以零运行时自举开销拿到了 flecs 的全部回报("内部可查询"),构成 C1 的安全前提。

### 2.3 Query ECS——AI 的一等只读通道

`apply`/`list`/`screenshot` 是写侧与渲染侧;一等读者还需要**直接查询活的 ECS 世界**——按实体、按组件、按算子——并无缝聚合文档实体与**静态 Schema 虚拟 `mo2d/*` 元数据视图**(组件 Schema、算子注册表、L4 `mo2d/macro/*` 宏 Schema、校验规则、填充类型;D19/D38)。AI 的舞台视图与人类的 2D 舞台视图完全对等:各自经自己的原生接口(人的 2D 透镜、AI 的结构化查询)读同一个世界。不新增任何运行时存储:查询读的正是渲染管线读的真值加上编译期静态 Rust Schema。

**排期——只读通道排在 C1 之前,分两步落地**(§2.2.1 的回报已把该能力定为 C1 的安全前提,若通道只在 C1 之后才存在即成循环依赖):

1. **近期,在现有 v1 模型上**:给 MCP 补齐只读文档查询工具——实体/线/关系/节点状态——打通 AI 的读-改-看闭环,无需等 ECS;
2. **随 ECS 与静态 Schema 虚拟注册表落地**:同一通道自然升级为完整 **Query ECS**(含虚拟 `mo2d/*` 元数据视图),即 C1 前置件的完整形态。

因此 C1 依赖的是第①步,绝不是一个"要等 C1 之后才出现"的只读通道([roadmap.md](roadmap.zh-CN.md) Phase C)。

```text
query  { entities: 按组件 / 按关系 / 按 id / 按命名空间 }
       → 组件值、声明的读写集、关系接线、注册表条目
```

**统一属性寻址(目标架构,D18 / D33)**:`Map`、`Gen`、`Solve`、`Fold`、命令协议与 `Query ECS` 一律用纯元组寻址:
**`(EntityId, Component, FieldPath?, u?)`**——例如 `(shape_a, RenderNode, opacity)`、
`(shape_a, Paint, fillColor.h)`、`(arm_line, LineCore, pos, 4294967296)`。曲线节点保持密集存储在 `LineCore` 的 SoA 数组中,按 1D 单调整数坐标 `u: i64` 定位(零逐点实体开销、零 `Anchor` 双态提升),数组槽位绝不泄漏进协议与算子地址。在 **D33** 下，`EntityId` 集合严格静态闭合（仅经 L4 `Command` 创建或删除）；`Gen` 与 `Fold(particles)` 的变长输出属于非寻址 **`DerivedPaths`** 几何流，其内部路径不可被 `(EntityId, Component, FieldPath?, u?)` 寻址（`validate.rs` 通过 `mo2d/validator/static-addressing` 强制该寻址闭包）。每条算子用同一套语法声明读写地址,于是**任一组件字段或流形节点(含非空间属性)**都能作联动端点、在轨道线上打关键帧、或被查询读取([relations.md](relations.zh-CN.md) §0.1、[line-projection.md](line-projection.zh-CN.md) §2)。v1 命令词表在 v1 → v2/ECS 过渡期兼容遗留 `anchor` 名与整数槽位(§2.2)。

## 3. GPU 策略(专节)

owner:"线和线关系其实就可以最大化地利用 GPU,概念契合,提高性能。"

**核心论证:概念统一 ⇒ 数据同构 ⇒ GPU 吞吐最大化。**

**范围(2026-12-04,owner:"GPU 论证缩范围")**:该论证只在**渲染层**成立——几何线、控制线、
舞台当前展开的投影线拍平成同一种段/曲线缓冲,走同一条 instanced 管线。它**不适用于**
存储层与求值层:在"一切皆实体"之下文档按组件分表(archetype/SoA),图形/事件/样式/注册表项
各有自己的组件形状;没有任何东西要求把它们强塞进同一个 `LineCore` 结构体。见
[line-projection.zh-CN.md](line-projection.zh-CN.md) §5。

1. **统一数据布局**:节点级属性 = SoA 数组(位置/宽度/颜色/值各一数组),
   直接映射顶点属性/存储缓冲,一次上传全场景;
2. **渲染(`RenderNode.transform` + `order` 前序 + `DepthFunc::LessEqual` + `Scope` 拍平屏障,D37 / D41)**:变宽线 → 统一三角带展开;闭合线 → 填充细分;同构数据 =
   极少 draw call、零管线状态切换(对比传统软件位图/矢量/文本异构对象来回切换)。在 **D41** 下,祖先 `RenderNode.transform` 通过 GPU 顶点/矩阵统一缓冲按 $M_{\text{world}} = M_{\text{parent}} \cdot M_{\text{local}}$ 相乘复合,整棵子树 $O(1)$ 平移/旋转/缩放而不标脏后代 `LineCore` 顶点缓冲。在 **D37** 下,单一渲染管线**零 `is_3d` / `depthMode` 模式开关**:图元恒定按 `RenderNode.order` 确定性前序遍历提交并固定使用 **`DepthFunc::LessEqual` (`<=`)**(`z ≡ 0` 经 `0 <= 0` 100% 退化为经典 2D 画师序;共面 `z₁ == z₂` 由 `order` 破平局,零额外排序键且根治 Z-fighting;真 3D `z₁ ≠ z₂` 保持 D6 遮挡);半透明/混合图元(`opacity < 1.0` 或 `blend ≠ Normal`)关闭 `DepthWrite`、保持 `DepthTest = LessEqual` 并严格按 `order` 前序混合(绝不引入 OIT 或动态拆面);任何非默认 `Scope`(`opacity < 1.0 || blend != Normal || clip.is_some()`)自动构成**离屏拍平隔离屏障**(对齐 W3C Stacking Context),在隔离缓冲内结算 `(z, order)` 并拍平回父级自身 `order`;
3. **求值**:关系 DAG 分层并行——所有 `Map` 统一为 `Map { target, expr: PureExpr }`（D36，消灭“预定义枚举 vs 自定义 AST”双路径与双套 AOT 降维；在 D11/D37/D41/D45 下 `Map` 与 `Solve` 保持原生 `Vec3` 运算且上游位置驱动写入 `Solve.targets` 使 `Solve` 成为受约束 `LineCore.pos` 的唯一独占写者，而 `Gen` 严格锁定在 `RenderNode.transform` 之前的局部 2D XY 平面、`Fold` `overlap`/命中测试在累计世界 `RenderNode.transform` 变换后严格投影至 2D XY 平面求交），静态遍历 `PureExpr` 提取完整读集，当 `target` 指向整条 `LineCore` 列时可经只读隐式变量 `self.rest_pos` / `self.u` 逐节点并行开展 SIMD 与 WGSL Compute 映射；
4. **模拟**:粒子 = 经 `FoldKernel::Integrate` 在 240Hz WGSL Compute 积分的纯数值 SoA(`SigmaSlot::ParticlePool`),再由 `Slice` 惰性物化为有向线段 `DerivedPaths` 交由实例化渲染;弹簧/约束 = PBD 式并行求解;
5. **蒙皮/网格变形**:绑定 = `PureExpr` 内置原语 `lbs_deform(rest_bones, curr_bones, falloff, pos)` 顶点混合（D36/D42，淘汰幻影 `weights: EntityId`）,GPU 顶点阶段与 Compute 阶段天然擅长。

**双轨纪律**(CPU oracle 作确定性真值 + wgpu 加速路径):
CPU oracle 渲染器/求值器为**确定性真值源**,GPU 实现 = 加速器;两者输出必须一致
(逐像素/逐数值门,包括 D37 `RenderNode.order` 前序 + `DepthFunc::LessEqual` 破平局与非默认 `Scope` 离屏拍平)。MVP 期 CPU 起步、SoA 布局保 GPU 路(见 [mvp.md](mvp.zh-CN.md) §3,关键边界与当时取舍)。

### 3.1 外部参照:BUI 的性能设计(2026-11-11 owner 询问后评估)

[BUI](https://github.com/ppmpreetham/BUI)(Blender UI 解耦出的 C 库,GPL-3.0)的
高性能设计与 mo2d 高度同构,五个**净室借鉴**点[^bui]:

1. **损伤渲染(damage rendering)**:变更只标脏自己的矩形(合并上限 24 个);
   无脏即睡(空闲 0% CPU);CPU 光栅按 64×32 tile 与上帧比较,只有损伤 tile 上屏——
   mo2d 编辑视口的呈现层照此;**求值侧的同构物 = 关系 DAG 的反向依赖失效**:
   参数变更只重算依赖子图(BUI 的 signal 单节点更新同理,"参数=信号");且在 D36/D44 下 `Paint` 剖面（`width_profile`/`color_profile`）或 `FillSource::Gradient { kind, axis, ramp }` 任一关联 `LineCore`（`axis` 或 `ramp`）变更在 `inval.rs` 仅建立「`LineCore` 变更 → 标脏关联 `RenderNode`」纯失效边，L2 DAG 零计算;
2. **实例化 uber-shader**:每图元 = 单一 shader 的一个 128 字节 instance,
   整帧只有几个 instanced draw call——"万物皆线 ⇒ 数据同构 ⇒ 少 draw call"的
   **具体实现形态**:段/节点补丁 = instance,与 SoA 布局严丝合缝;
3. **双渲染器同像素**:CPU 光栅与 GPU shader 求值**同一公式**,奇偶校验门
   (172,800 像素仅 10 个差 >3/255)——双轨纪律的可行性证明与验收门形式(像素阈值奇偶校验);
4. **空闲零渲染 + 动画只在动时运行(按显示节拍)+ headless 虚拟时钟精确步进动画**——
   mo2d 确定性播放/回退测试的原语(headless 逐帧可复现);
5. **图像按绘制尺寸解码、线程外解码、内存预算缓存(默认 256 MiB)、离屏取消**——
   mo2d 媒体载荷(位图网格纹理)的管理参照。

**限制**:GPL-3.0(Blender 衍生代码)——只借鉴设计思想,**不引用实现**(避免许可证传染,
维持 MIT/Apache 倾向);GPU 后端仅 D3D11/GL3.3(无 Metal/WebGPU),实例化模式可平移到
wgpu/WebGPU 但代码不可;BUI 是控件级 UI 工具包,mo2d"舞台即界面"用不上其控件树/布局/CSS 主体。

### 3.2 流式渲染

流式渲染不是新特性,而是**把引擎已有的性质变现**:求值是纯函数 `tick → frame`,
即可暴露为**惰性帧流**(pull 式迭代器)。好处:

1. **体验**:首帧不必等(大工程渐进打开);**AI 迭代回路验证更便宜**(先流回受影响区的
   粗帧即可视觉确认——生成贵/验证便宜,正中分工铁律);导出变后台流(进度=已流出帧数,
   可暂停续跑——确定性保证续点一致);
2. **架构咬合**:与损伤渲染正交互补——损伤=**空间**增量(只重画脏区),流式=**时间**
   增量(只算下一帧)⇒ 时空增量渲染;播放/scrub/导出共用**同一条帧流**,只是消费速率
   不同;同一条流重放即同输出(确定性叙事强化);
3. **展示编辑一体的远端化**(§1.5):WebSocket 帧流让舞台跑浏览器、引擎留本地(或反
   之)——C6(wasm 舞台)的天然前置;MCP `screenshot` 推广为"从流中取一帧";
4. **工程**:导出内存 O(1)(4K×10 分钟=14,400 帧不积攒);纯函数帧使不同 tick 段可
   **零锁分区并行——唯动态关系(模拟积分)有状态依赖,该段只能顺序流或做检查点**;
   两种流各归其位:导出/录制走**像素流**,远端舞台走**显示列表流**(矢量绘制命令——
   还是线!带宽小一个量级,客户端可缩放)。

**格式影响:零改造——三个既有选型恰好已预付**:
Tick 整数(任意帧独立重求值,scrub/seek 无漂移)、字节级确定性(断点续流=重放即一致)、
头部 JSON+尾部 BLOB 的 offset/length 布局(静态服务器 + HTTP Range 即可先取头、按需懒取
BLOB——渐进打开);工程目录形态(B7)再给文件粒度懒加载。运行时标配**按因果连通分量独立的增量求值游标 `EvalCursor { component_id, tick, σ_e, docHash }` + 周期局部因果状态检查点 `(tick, σ_e)`(D35)**:连续播放沿游标以
O(Δt) 增量折叠,向后 seek 或撤销 `t_e` 处事件时仅作废受影响因果连通分量中 `tick ≥ t_e` 的快照(绝不连坐失效无关物理/粒子快照)并从最近检查点续算
(与从 tick 0 重放 `Fold(0 → t)` 逐字节一致);若另行持久化可选 cache 节,它同样属于派生数据、
可重生成、读端可忽略、**不计入规范哈希**(与 preview 同类)。

**原理流程**:打开只解析 JSON 头(BLOB 惰性取)→
**帧流=惰性迭代器(pull 式)**:①因果折叠 `CausalStore(t) = Fold(0 → t)` 跑双时钟混合调度(纯静态/关键帧文档 0 步;`FoldKernel::Discrete` 响应离散事件/`timePoint` tick、`FoldKernel::Integrate` 推进 240Hz 子步,仅当 `Discrete` 订阅了上游含 `Integrate` 实体的 `overlap(A, B)` 时在最小锥 `Cone({A, B})` 锁步采样——无跨时钟连线的 `Integrate` 算子可异步批处理或上 WGSL Compute)→ ②整帧拓扑切片 `Slice(doc, CausalStore(t), t, All)` 并惰性将存活 `ParticlePool` 槽物化为 `DerivedPaths`(失效检查:与上帧 diff,没变直接吐缓存帧)→ ③本帧几何 → ④渲染编码(实例流 SoA 打包,
双缓冲:编码帧 n+1 时 GPU 画帧 n)→ ⑤输出适配(像素流→导出/录制/AI 截帧;显示
列表流→远端舞台 WebSocket 下行)。**五原理**:拉取模型(不拉不算,空闲 0% CPU);
单一真值流(播放/scrub/导出/AI 验证/远端舞台喝同一条流);时空增量(时间×空间,
`inval.rs`+舞台渲染缓存即流式缓存层);双缓冲流水线;seek 两路(纯静态/关键帧 O(1) 单次切片,
含状态文档对受影响因果连通分量从 tick 0 或 `(tick, σ_e)` 检查点折叠)。远端变体=双向通道:命令流上行、帧流下行。

落位:Phase A 不动;归 **B2 × C6 交界**(B2 出空间增量,C6 出传输通道,流式是"时间
增量"这第三块拼图)。

### 3.3 事件驱动与动态因果求值(`Slice ∘ Fold`,D35)

全景调研的交互最小模型(`姿势 = f(参数)`,`参数 = g(输入, 时间, 物理)`;landscape F11)
加 owner 的小白愿景,使文件内交互成为本质能力。引擎以统一的拉取式复合 `Frame(t) = Slice(doc, Fold(0 → t), t, All)` 合流事件折叠与动态模拟:

- **求值正交分解为按实体分片 `Fold` + 惰性 `Slice`(D35)**——`Fold(0 → tick)` 经双时钟内核 `FoldKernel::{Discrete, Integrate}` 推进按 `Fold` 实体分片的 ECS 存储 `CausalStore = BTreeMap<EntityId, SigmaSlot>`(`Discrete`、`VerletChain`、`ParticlePool` 纯数值 SoA——`Discrete` 稀疏唤醒且是 `Effects[]` 唯一出口,`Integrate` 纯 240Hz 数值推进且零中间几何),`Slice(doc, CausalStore(tick), tick, All)` 再把 `CausalStore(tick)` 投影过无状态拓扑 DAG 并惰性将存活 `ParticlePool` 槽物化为非寻址 `DerivedPaths`([relations.zh-CN.md](relations.zh-CN.md) §4、§1.2)。子步积分与命中测试中的局部查询仅折叠并切片最小上游依赖锥 `Cone(Q)` 内的 `Fold` 槽位,使任意多级链路(`track`/`oscillate`/`respond` → `constraint` → `bind`/`group` → `sim` → `bind` → `sim` → `particles`)与运动碰撞体逐子步精确组合,  无需重型网格与无关连通分量。空 `EventLog` 恒等退化为纯时间驱动 `f(doc, tick)`——**一切既有门与冻结哈希原样不动**;
- **单一求值调度(2026-12-05 重申)**:引擎内部一切关系都是 `f(doc, tick, EventLog_{≤t})` 签名内的纯
  函数——确定性、不调 AI、不读前后帧(一票否决)。AI 分析(如参考视频→白模)是
  **创作期 AI 工具链/命令生产者**:它把命令写进文档;它不是关系
  ([reference-derive.zh-CN.md](reference-derive.zh-CN.md) §3);
- **事件是独立 `EventLog` 流上的可逆命令(D42)**:`event.fire` 进注册表与命令历史(向专用 `EventLog = [(tick: i64, seq: u32, Event)]` 追加离散事件，不再将允许同 `tick` 多发的事件强塞进连续 `LineCore`)——重放包含行为,且因求值 `f(doc, tick, EventLog_{≤t})` 为纯函数,`event.fire` 具备精确逆命令
  (误点直接 `Undo`;`event.delete` / `event.clear` 可删改或清空 `EventLog` 以重置交互历史,零模态重置按钮);
- **状态机与因果表面命中测试**:状态机即离散参数(step 插值,im=3——Moho `INTERP_STEP` 码)+
  带守卫的 respond 关系;监听器=目标线上的 respond 关系。在每条事件 `e`(按 `(tick, seq)` 全序)到达时,表面命中测试(对经累计世界 `RenderNode.transform` 变换并投影至 2D XY 后的几何求交,D41:闭合填充多边形 `closed && fillOn` 走 2D 奇偶内部包含;拍平贝塞尔与直线描边在 `max(radius, halfStrokeWidth)` 内命中)与守卫(可读取 `gesture/*`、任意轨道线或几何线的当前求值线宽)均对**严格先前的因果状态 `CausalStore(e⁻)`** 求值后再跃迁 `σ_e(e⁻) → σ_e(e⁺)`——严格无环且零帧延迟。`overlap(A, B)` 在经世界 `RenderNode.transform` 变换后投影回 2D XY 的求值几何上测 2D 表面相交(D41),仅当 `FoldKernel::Discrete` 显式订阅了上游含 `Integrate`(或连续位置驱动)实体的 `overlap(A, B)` 时才在最小锥 `Cone({A, B})` 上按 240Hz 因果时钟锁步检测上升沿;
- **单写者纪律照旧**:respond 关系是*条件写者*;其动作目标(线+属性)不得被任何
  无条件写者认领(校验器强制);合成模式="respond 写专用控制参数,时间驱动的关系消费它";
- **按连通分量的增量游标、检查点与状态机局部相对时钟(D35;*引擎实现待做*)**:运行时按 `Fold` 实体因果连通分量独立维护派生增量游标
  `EvalCursor { component_id, tick, σ_e, docHash }` + 周期 `(tick, σ_e)` 检查点(不计入规范哈希),将连续播放降为
  `O(Δt)` 增量折叠,回退或撤销 `t_e` 处事件仅作废受影响因果连通分量中 `tick ≥ t_e` 的快照(绝不连坐作废无关物理/粒子快照;与 `Fold(0 → tick)` 逐字节一致);
  `SigmaSlot::Discrete` 同步记录各自状态通道最近一次跃迁时刻 `entered_at`,供 `track` / `oscillate` 选配
  `clock: global | state(channel)` 在纯 `Slice ∘ Fold` 内按 `t_local = tick - slot.entered_at` 采样;
- **舞台与播放器宿主**:tap 手势加入 draw/drag/connect/scrub 成为**第五操作**(MVP D8——
  仍零按钮、零面板,每个手势都是命令),由时间走停自然分流:停表点按为选中检视(零文档写入),
  走表点按在当前 tick 记录 `event.fire`。创作/调试态(默认保存)保留完整可逆 `EventLog`;长时运行的
  纯观众播放器(`--no-save`)在内存跑同一份真值与 `Slice ∘ Fold` 求值器,并支持**按连通分量滚动地平线结算**
  (定期把已完成旧事件 `t < t_horizon` 按因果连通分量分别折叠进基准快照 `σ_base` 后裁剪 `EventLog` 旧记录,仅保留未配对 `press` 以供
  时长检测)以维持 `O(1)` 内存,绝不拆出 `session.event` 影子状态 ⇒ N3 门("点它就跳",无 AI 无代码)经同一命令流回放;
- **手势时间线是独立 `EventLog` 的投影(C8——line-model §0 规范表述、relations §1.2、
  [decisions.md](decisions.zh-CN.md) D10、D42;2026-12-05 重申 / D42)**:独立 `EventLog`(v1:`Document.events`)是唯一事件真值;
  相位泳道 `gesture/<target>`(广播事件落 `gesture/pointer`,步进 im=3)**在视图时刻由它
  派生**,绝不落文档——无原子双写、无保留命名空间补丁(两者一并废止,
  [log.md](log.md) 2026-12-05)。包含判定复用 `(tick, EventLog_{≤e})` 下对 `Cone({target})` 的因果表面命中测试;fold 的 hold 回看在日志中为 `release` 配对同 target 最近未配对的 `press`。渲染:舞台把派生泳道画成**时间轴上的只读
  参考泳道**(投影泳道,tags `track` + `gesture`);离线渲染按 `track` 线跳过
  (Tick 节点"永不渲染"的同款约定)⇒ **冻结 PNG 哈希原样不动**。*引擎现状*:可逆 `event.fire`、
  `event.delete`/`event.clear`、因果表面包含重建、舞台走停分流与 `--no-save` 已落地;v1 仍序列化 `Document.events` +
  C8 `gesture/*`,待 v1 → v2/ECS 及 D10/D42 重构收口([line-projection.md](line-projection.zh-CN.md) §3)。

落位:路线图 C7;`oscillate` 周期驱动器与 step 插值先落(纯 `f(tick)`),respond+事件流其次。
C8(手势时间线)在二者之上的命令层物化——fold 仅增 hold 回看。

### 3.4 外部参照:ComfyUI 与 Bevy——ECS 与数据流

**ComfyUI 的连线携带类型化中间对象**(MODEL/CLIP/VAE/CONDITIONING/LATENT/IMAGE 缓冲),在类型化
socket 之间流动;执行=惰性拓扑序+对象共享+部分重算;节点参数留在本地控件。**控件↔输入双向
转换**给每个参数槽两种形态——本地设值,或上行驱动(值的归属随之转移)。一次性批处理语义:
workflow 是程序,每次 Queue 跑一遍。

**第四维**:实体间边**不在经典 E/C/S 里**(组件挂单实体;系统做遍历)——ComfyUI 的线、Bevy 0.16
relationships、mo2d 的关系,是三个社区给同一个缺口的补法。三种实现收敛:flecs pair / Bevy 双端
镜像组件(`ChildOf` 前向指针+`Children` 反向邻接表,钩子保一致)/ mo2d 一等关系实体。

**两种依赖**:

- **涌现依赖**——系统读写相同组件:排序、失效、并行自动成立,无需声明;
- **声明依赖**——具体配对("这个喂那个"):必须经关系组件或线声明。声明配对一次,机械依赖
  (顺序/失效/级联)从声明中自动涌现。

**Bevy 抑制涌现依赖的工具箱**:

1. `ambiguous_with` / `ambiguous_with_all`——压制涌现顺序,换并行;执行序不确定——与字节确定性
   冲突,除非合并可证顺序无关或有确定性 tie-break(冻结门把未声明的非确定并行判 FAIL);
2. 组件粒度设计——拆列使访问不重叠(主要的确定性手段;Bevy 无字段级访问,粒度是唯一旋钮);
3. 收窄声明访问(`Local<T>` 私有状态、`Commands` 延迟写、事件替代共享列);
4. Schedule 拆分;
5. 反向:`.chain()` / `.before()` / `.after()`——强加本不涌现的顺序(延迟 spawn 等)。

**Bevy 超出 E/C/S 的一等概念**(清单):relationships(0.16,双端镜像组件+钩子)、observers
(`OnAdd/OnInsert/OnRemove`——即时反应式)、required components(spawn 期组合糖)、states
(**引擎内**的一等 FSM)、resources、events(双帧生命周期)、reflection/scenes、plugins、
独占系统、run_if、SystemSets。

**采纳短名单**:socket 类型契约(舞台/关系编辑器里错连物理不可能);observer 式"盯具体实体"
订阅粒度(inval 细化);required components 语法(LineCore+画笔的 spawn 糖)。**不采纳**:即时
observers 与瞬态事件(与字节确定性/能力即数据冲突——mo2d 把事件折进命令流,把手势泳道派生为只读投影)。

## 4. 存储格式原则

**细则与信封草案见 [file-format.md](file-format.zh-CN.md)**(2026-11-11 立;本节保留原则摘要):

- JSON 信封 + 可选尾部 BLOB 区(大载荷不 base64);**.mo2d 单文件即交付包**(交付即工程);
  可选工程目录形态(解包:document.mo2d.json + assets/)与包等价;
- **时间 = Tick 裸整数**(每秒 254,016,000,000,maop 实证),fps 只是显示参数;
- **字节级确定性与真值/编解码分离(D25 / D34 / D41 / D42)**:稳定字段序、正文无时间戳、原子写;一切省字节省略策略(等距 `"u"`、空可选数组、默认值、单位矩阵 `"transform"` 省略)、v2 `RenderNode` 显式 `"kind"`/`"paint"` 判别式编码与 D34 之前旧格式兼容、独立 `EventLog` 编码以及外来未知键稀疏旁表严格隔离在 `format.rs`,绝不泄漏进内存真值组件;
- **未知键透传 + 扩展命名空间**(glTF 式;承诺不剥外来键——Moho 教训);
- **命令历史内嵌但分离**:document 为真值,history 仅审计/回放;
- **资产外置引用**:file:// + 相对基准;preview 可选、不计入规范哈希;
- JSON Schema + 校验器;FORMAT_VERSION 逐版读端迁移(vectorcraft/AniCraft 实践);
- 扩展名:`.mo2d`(待定)。

## 5. 技术栈(已落地)

**Rust;CPU 确定性参考路径零外部依赖,GPU 加速路径为 wgpu + pollster(owner 2026-11-12 批准)**,理由:
- 与既有生态(vectorcraft/maohou)的工程经验直接复用:分层纪律、命令注册表、
  MCP 协议、确定性求值文化(bundle 内设计汇总,在正文说明、不列入 `sources`——文档不能自引);
- wasm 目标 = 浏览器直跑,分发与 AI 宿主接入最省;
- `unsafe` 纪律与净室流程可延续。

概念文档([line-model.md](line-model.zh-CN.md)/[relations.md](relations.zh-CN.md))保持栈无关;
若换栈,只有本文 §2-§4 需要重写。

## 6. 待确认事项

- [ ] crate 划分(待 MVP 动工时定,首版可能单 crate 起步);
- [ ] 轨道线(时间轴)的求值顺序与几何求值的合流点;
- [ ] 动态关系(模拟)在 GPU 上的确定性积分方案(compute 浮点一致性)。
