---
type: Design Document
title: "文件格式:设计建议与参照"
description: mo2d 原生格式设计——三层格式架构(.mo2d 单文件交付包=交付即工程/可选工程目录形态/SVG 帧视图)、尾部 BLOB 区、Tick 整数时间、字节级确定性、扩展命名空间、JSON Schema 校验与版本迁移纪律;v1(已落地扁平 lines + relations 信封)与目标 v2(ECS entities/components，含 D34/D41 `RenderNode` 显式 `"transform"` + `"kind"` / `"paint"` 判别式编码、D36/D41/D42/D44 单一 `PureExpr` `Map` + `Paint` L3 归一化 `[0, 1]` 剖面/`FillSource::Gradient { kind, axis, ramp }` 引用与静止坐标 `Media` UV、D42/D44 净化持 `CurveKernel`/`ChannelKernel` 的 `LineCore` 与独立 `EventLog`、D45 `Solve.targets`，及 D40/D43/D46 无损规范化)的分野、确定性 MIGRATIONS 升级与旧 v1 永可读;参照表覆盖 glTF 2.0/vectorcraft/maop/Moho/Lottie/OpenRaster/AniCraft/USD/Collada,各注明取什么与避什么。
tags: [file-format, storage, reference, gltf, ticks, svg-view, d25, d26, d27, d30, d34, d36, d41, d42, d43, d44, d45]
status: draft
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-16T07:32:19Z" }
sources:
  - id: gltf
    resource: https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html
    title: "glTF 2.0 规范(Khronos)——asset.version/扩展机制/JSON+BIN 分离/官方校验器"
  - id: vc-format
    resource: /architecture.md
    title: "本 bundle:架构草案(版本化格式/原子写等工程范式的仓库内汇总,仅事实)"
  - id: maop-spec
    resource: /moho-mapping.md
    title: "本 bundle:Moho/maop 外部格式事实的仓库内汇总(Tick 时间模型等,仅事实)"
  - id: mohoproj-format
    resource: /moho-mapping.md
    title: "本 bundle:Moho 格式事实汇总(字段名/默认值/通道码——事实不受版权保护)"
  - id: lottie
    resource: https://lottie.github.io/lottie-spec/
    title: "Lottie(JSON 动画互换格式)——关键帧 JSON 编码的工业对照"
  - id: ora
    resource: https://www.openraster.org/
    title: "OpenRaster(ORA)——ZIP 容器纪律(mimetype 首条未压缩/合成预览/层文件)"
  - id: anicraft
    resource: /architecture.md
    title: "本 bundle:架构草案(CPU oracle + wgpu 双轨、命令/MCP 工程范式)"
  - id: line-model-doc
    resource: /line-model.md
    title: "本 bundle:万物皆线"
  - id: arch-doc
    resource: /architecture.md
    title: "本 bundle:架构草案(§4 存储格式原则)"
---

[English](file-format.md) | **简体中文**

# 文件格式:设计建议与参照

owner 问:文件格式有什么推荐与建议,哪些项目和格式规范可以参考。
本文给出推荐设计(信封草案)+ 参照表(每个参照注明**取什么、避什么**),
并把 [architecture.md](architecture.zh-CN.md) §4 的五条原则落成可执行细则。

## 1. 需求(由 mo2d 模型决定)

格式要承载:线集合(节点/段/三级属性)、关系图(预定义+自定义,含函数体载荷)、
参数与轨道、根参数、媒体/逻辑载荷、外部资产引用、命令历史。约束:

1. **AI 可读可写**:AI 原生引擎——格式是智能体的"源代码",须语义命名、可 diff、可手改;
2. **确定性**:同一文档 → 同一字节(便于 git diff、命令回放哈希、双渲染器对照);
3. **版本演进**:加字段不改读端,升版本有迁移路;
4. **大载荷**:十万节点级 SoA 数组与位图不能被 base64 撑爆;
5. **git 友好**:文本优先,二进制后置或外置。

## 2. 推荐设计(mo2d 信封草案)

**主格式 = `.mo2d` 单文件交付包**(UTF-8 JSON 头 + 可选尾部 BLOB 区,媒体内嵌不走 base64)
——**交付即工程**:一个文件既自包含可双击交付,JSON 头又可 git diff、AI 直读。
**可选工程目录形态**("解包"):`project/` 目录 = `document.mo2d.json` + `assets/`(refs 外置),
供重 git 协作/大体量工程;引擎打开两种形态**等价**(同一文档,两种容器)。
对应通行惯例:主扩展名=交付包(Moho .moho=ZIP、.kra/.ora/.docx 同;
mo2d 因尾部 BLOB 设计,包比 ZIP 更 git/AI 友好)[^mohoproj-format]。
~~.mo2dz~~ 不设(多场景打包需求出现再议)。

```jsonc
{
  "format": "mo2d",
  "version": 1,               // 文档格式版本(整数递增;语义化标签另议)
  "minReader": 1,             // 低于此版本的读端应拒绝(glTF asset.minVersion 式)[^gltf]
  "generator": "mo2d 0.1.0",
  "root": {                   // 根关系参数(画布/ticksPerSecond/色彩/导出)
    "width": 1920, "height": 1080,
    "ticksPerSecond": 254016000000,   // maop 实证值[^maop-spec]
    "fps": 24.0                       // 仅显示/导出参数,时间真值是 Tick
  },
  "lines":    [ { "id": "l1", "tags": ["bone"], "attrs": {...},
                 "nodes": [ {"p": [x,y,z], "attrs": {...}} ],   // 2D 恒 z=0(Vec3 从第一天,3D 扩展决议)
                 "segAttrs": [ {...} ] } ],
  "relations":[ { "id": "r1", "kind": "predefined", "type": "bind",
                 "inputs": [...], "params": {...}, "body": {...}? } ],
  "payloads": { "media": {...}, "logic": {...} },
  "refs":     [ { "id": "img1", "path": "assets/a.png", "relativeTo": "file" } ],
  "history":  [ /* 命令流,可选;可拆 sidecar */ ],
  "extensions": { "vendor.feature": { ... } }   // glTF 式扩展命名空间[^gltf]
}
```

八条细则:

1. **时间 = Tick 裸整数**(每秒 254,016,000,000 = 504,000²,一 tick ≈ 3.9 皮秒;
   ≈±105 天,越界钳制并记修复;键必须时间升序,读端对乱序排序并记修复)
   ——全盘照 maop 实证[^maop-spec],避免浮点帧漂移;fps 只是根参数。
   **选此数的理由**(2026-11-11 计算验证):24/25/30/48/50/60/120/240 fps、
   毫秒/微秒、NTSC 30000/1001(=8,475,667,200 精确)、音频采样率 44.1k/48k/96k/192k
   全部整除——帧↔tick↔音频采样换算皆为精确整数运算;值域钳在 i64/4(±105 天)
   留 2 bit 余量,时间差/插值中间运算不溢出。
   **几何曲线的时空同构 1D 流形坐标 `u: i64`(D22 / D25)**:几何节点复用同一单调整数域(`|u| ≤ i64::MAX / 4`),
   默认落在等距网格 `u_k = k * 2^32`,插点时取整数中点细分,存活节点的 `u` 永不改变。在内存中 `u: i64`
   **恒为实参物化**——当一条曲线全部节点位于等距网格时 JSON 省略 `"u"` 属于**严格留在 `format.rs`
   线编解码层内部的紧凑编码优化**(加载时立即水化为 `k * 2^32`,真值模型零 `Option` 哨兵与惰性规范化遍;
   D25——保持对既有文档零字节开销与零冻结哈希漂移)。v2/ECS 下直接以 `(LineId, u)` 作为唯一稳定节点地址
   (D18;v1 `"anchor": "<name>"` 仅作遗留过渡字段保留),可变描边剖面（`width_profile` / `color_profile`，经归一化进度 `t ∈ [0, 1]` 线性映射至 `[u_min, u_max]`；v1 `"widthProfile"` / `"colorProfile"`）与面填充渐变（`FillSource::Gradient { kind, axis, ramp }`，由 2 节点 `axis` `Manifold<Space, Vec3>` 与渐变色带 `ramp` `Manifold<Space, Color>` 组成）为 `Paint` 持有的只读 `LineCore` 引用并在 L3 连续采样（D36/D44），默认 `FillSource::Media(AssetRef)` UV 按 D42 经静止坐标边界单调投影而不依赖逐节点下标数组（`Node.uv`，且 D44 将显式 B5 扭曲网格统一为 `z = 0` 的 `Manifold<Space, Vec3>`）;
2. **尾部 BLOB 区**(vectorcraft 式):JSON 头之后接魔数与字节区,载荷条目写
   `"blob": [offset, length]` 而非 base64;小额(阈值 INLINE_MAX)仍内嵌——
   vectorcraft 是 MIT/Apache,**连代码都可合法参照**[^vc-format];
3. **媒体默认外置**(refs + 相对基准),内嵌可选;preview 缩略图可选、
   保存时再生、**不计入规范哈希**(Moho 的 thumbnail/preview.jpg 同此)[^mohoproj-format];
4. **字节级确定性与真值/编解码分离(D25 / D26 / D34 / D41 / D42)**:稳定字段序(写入按规范序,不排序不压缩)、正文无时间戳
   (modified_date 之类只进信封)、原子写(temp + rename)[^vc-format]。一切省字节省略策略
   (等距曲线省略 `"u"`、空可选顶层数组 `shapes`/`styles`/`events` 省略、`dir=1`/`zOrder=0`/`visible=true`
   等默认值省略及 `RenderNode` 默认 `Transform::IDENTITY` 省略)、v2 `RenderNode` 显式判别式编码（`"kind": "scope" | "intervals" | "derived"` 与 `"paint": "self" | { "shared": "<EntityId>" } | "clipOnly"`，且 `validate` 对 `"self"` 缺失 `(self, Paint)` 显式报错而非静默降级为遮罩）以及历史 v1 / D34 前扁平形态 ↔ D26/D34/D41/D44 字段映射（将 `ManifoldDomain` / `CurveKernel` 与 `ChannelKernel` 及 `RenderNode` `transform`/`RenderContent`/`PaintSource` 透明映射到旧版 JSON `line.closed`、`node.hi`/`ho`、`seg.type`、`seg.visible`、`seg.interp` 及 D34 前扁平渲染节点编码）均**严格隔离在 `format.rs` 线编解码层内部**,永不作为 `Option` 哨兵、多态全可选真值结构体或惰性规范化遍泄漏进内存真值模型(`model.rs` / 目标 ECS);
5. **未知键透传 + 扩展命名空间**:读端不认识的键原样保留写回(目标 v2/ECS 下剥离出热 SoA 真值组件,
   存入按实体/组件地址索引的**稀疏编解码旁表**,D25);第三方扩展一律进 `extensions.{vendor.feature}`,并像 glTF 一样在
   `extensionsUsed` 声明[^gltf]——吸取 Moho **保存时剥离外来键**的教训:
   mo2d 明文承诺**不剥**[^mohoproj-format];
6. **JSON Schema + 校验器**:格式规范先行(OKF 文档,照 maop-spec 的写法),
   仓库带 schema 与校验命令(glTF validator 文化)[^gltf];
7. **版本迁移读端**:FORMAT_VERSION 逐版升,旧版照读——AniCraft v4→v7 是
   活样本(每升一版,旧读端保留)[^anicraft];
8. **history 与 document 分离**:document 是**真值**,history 只是审计/回放;
   两者分叉时以 document 为准(避免"回放 vs 状态"两套真相)。

**引擎现状对照本草案(Phase B + D25/D26/D27 编解码隔离)**:MVP 信封 + **B7 包形态**均已上线。单文件 `.mo2d`
包 = 规范 JSON 头 + `--BLOBS--` 标记行 + 按长度定界的 blob 记录(名字排序;JSON 字符串内不可能出现
真实标记行——原始换行会被转义);`mo2d pack`/`mo2d unpack` 在包与工程目录(`document.mo2d.json` +
`assets/`)间无损互转(pack ∘ unpack ∘ pack 逐字节一致),资源引用在全局只读 **`AssetRef { uri, kind }` 边界(D27)** 下先解析 `--BLOBS--` 区、再解析文件系统——
**两种容器,同一文档**(冻结的 mesh 演示物同时钉住两种形态且渲染逐字节一致)。Phase B 词表以版本 1
增量加入:顶层 `styles` 数组(B2——在 `format.rs` 中**仅非空时写出**,旧字节不变;在 D27 下同时承担共享 `Paint` 实体载体,支持 `shapes[*].paintRef` 仅 `Some` 时写出以保持零 v1 漂移，与 `style.set` 实时改色)、线级 `brush{…}`、节点 `pr`/`uv`、
线级 `texture`、关系类型 `gradient`/`group`/`sim`/`particles`、轨道属性 `color`——全部走按类型的
未知键过滤(细则 5:任何名称的外来键仍透传)。在 D25/D26/D27/D30 下,内存中 `Node.u` 恒为实参 `i64`,由 `format.rs`
透明承担等距 `"u"` 的省略与水化,并为 `line.closed`、`node.hi`/`ho`、`seg.type`、`seg.visible`、`seg.interp` 与缺省 `paintRef` 保持 100% 字节等价的 v1 `.mo2d` 编解码(同时在 `model.rs` / `query.rs` 暴露 D26 `ManifoldDomain` / `SegmentKernel`、D27 `AssetRef` 与 D30 `RenderNode` / `Paint` 正交投影)。读端已带按版本索引的空 **MIGRATIONS** 迁移链
(细则 7 的机制,首次升版压入 v1→v2);更新的版本被拒绝、绝不猜测。`mo2d schema` 输出 v1 JSON
Schema;history 入文件仍属后续。

**v1(已落地) vs v2(ECS,目标)**:v1 即上文描述的扁平文档——`lines` / `relations` / `styles` /
`events` / `root` / `refs` + 尾部 `--BLOBS--` 区,是历史 MVP 的 `lines + relations` 模型。
目标 v2 信封收敛到 ECS 真值层:顶层 `entities` + `components`（含按 D42/D44 净化且持 `CurveKernel`/`ChannelKernel` 的 `LineCore`，严格收窄为 `T ∈ {Vec3, Scalar, Color}` 零 `Vec2`）+ `operators`（或 `relations`，含 D45 上游写入 `Solve.targets` 使 `Solve` 独占写受约束 `LineCore.pos`）+ 独立可逆输入流 **`events`**（直接序列化 **`EventLog = [(tick, seq, Event)]`**，不再存入 `LineCore`，D42）+ `assets/blobs`([architecture.md](architecture.zh-CN.md) §2.2、[vision.md](vision.zh-CN.md) §0),独立 `Style` 写时拷贝模板退役并收口为正交 `Paint` 组件（含共享 `Paint` 实体、L3 归一化 `[0, 1]` 采样 `width_profile`/`color_profile`/`FillSource::Gradient { kind, axis, ramp }` 与 D42 静止坐标 `Media` UV）与全局只读 `AssetRef` 边界(D27/D30/D36/D42/D44),紧凑省字节编码与外来未知键旁表严格留在编解码层(D25)。在 v2 `.mo2d` 中，`RenderNode` 组件按 **D34/D41** 规范序列化显式判别式标签（`"kind": "scope" | "intervals" | "derived"` 与 `"paint": "self" | { "shared": "<EntityId>" } | "clipOnly"`，外加单位矩阵时省略的可选 `"transform"`），且全部 `Map` 算子按 **D36/D40/D41/D42** 统一序列化为经 L1 规范化的 `{ target, expr: PureExpr }`（`box_xform(rest_box, curr_box) -> Transform` 直写 `(RenderNode, transform)`，`lbs_deform(rest_bones, curr_bones, falloff, pos)` 取消幻影 `weights: EntityId`，并取消预定义枚举与自定义 AST 二分），编解码层同时向后兼容旧版 v1 关系类型与 D34 前扁平编码（**D34–D46** 当前为设计已定，待 `model.rs`/`format.rs`/`validate.rs` 实施重构）：

```jsonc
// v2 RenderNode 线编码（D34 / D41；单位变换省略可选 "transform"，显式判别式与画笔来源）
{ "kind": "scope",     "transform": [1,0,0, 0,1,0, 0,0,1, 120,40,0], "children": ["bg_rect", "arm"], "order": 0, "clip": "mask_a", "visible": true, "opacity": 1.0, "blend": "normal" }
{ "kind": "intervals", "intervals": [{"curve": "c1", "from": 0, "to": 4294967296, "dir": 1}], "fillRule": "evenOdd", "paint": "self", "order": 1 }
{ "kind": "derived",   "producer": "bool_gen", "fillRule": "nonZero", "paint": {"shared": "ink_paint"}, "order": 2 }
{ "kind": "intervals", "intervals": [{"curve": "mask_c", "from": 0, "to": 4294967296, "dir": 1}], "fillRule": "evenOdd", "paint": "clipOnly", "order": 0 }
```

迁移是在既有 **MIGRATIONS** 链上压入的**显式确定性 v1 → v2** 一步(细则 7):旧 v1 文档永可读、
更新的版本拒绝而非猜测、冻结门钉住迁移前后哈希。两个版本都不存宿主进程工具状态(撤销栈/缓存/剪贴板)
与屏幕像素尺寸([line-projection.md](line-projection.zh-CN.md) §4)。

## 3. 参照表:项目与规范

| 参照 | 许可 | 取什么 | 避什么/教训 |
|---|---|---|---|
| **glTF 2.0**(Khronos)[^gltf] | 规范开放 | `asset.version/minVersion` 必填纪律;extensionsUsed/Required 机制;JSON 头 + BIN 数据分离;官方 JSON Schema + validator 文化 | 它的 3D 概念体系(accessor/bufferView 间接层)对 mo2d 过重——用简化的尾部 BLOB 区即可 |
| **vectorcraft `.vectorcraft`**[^vc-format] | MIT/Apache(**代码可合法参照**) | 信封形状;尾部 BLOB 区(魔数+offset/length+INLINE_MAX 阈值);原子写;`document.unknown` 外来数据位;v1→v4 逐版演进 | — |
| **maohou `.maop` 规范**[^maop-spec] | 外部格式笔记(仅事实) | **Tick 时间模型**(裸整数/每秒 254,016,000,000/钳制修复);键时间升序;规范文档先行、逐字段必写/不写标注法 | 它的双写扩展键(标准+扩展)是为迁就 Moho 剥键——mo2d 无此包袱,直接单写 |
| **Moho `.moho/.mohoproj`**[^mohoproj-format] | 事实参照(不引代码) | 双形态(ZIP 容器 + 单文件 JSON)并存;preview 外置/内嵌两可;读端宽松(未知键容忍) | ①保存**剥离外来键**;②不透明的编辑器 UI 杂项(documentviewstate 48 键)混进文档——mo2d 引擎内不设会话态(用户自控显隐归文档,宿主工具留在引擎外);③空层列表被拒收之类的容器怪癖 |
| **Lottie**(JSON 动画)[^lottie] | 规范开放 | 关键帧/插值/预合成的 JSON 编码工业对照;若将来要 Web 互通,是最现实的交换目标 | 无严格 schema、概念历史堆积;其"形状=图层树"与线模型不合,只借鉴编码不借鉴模型 |
| **OpenRaster(ORA)**[^ora] | 规范开放 | ZIP 容器纪律:mimetype 为首条目且不压缩、mergedimage.png 预览、层文件分立——将来若设打包形态照此办 | — |
| **AniCraft `.anicraft`**[^anicraft] | 外部工程范式(仅格式事实) | FORMAT_VERSION 逐版读端迁移 + 旁存(sidecar)承载兼容数据 | — |
| **USD** | 规范开放 | 分层组合/引用(若远期做协作组合可再看) | 过重——mo2d 的引用需求用 refs 关系即可,现在不引入 |
| **Collada / .blend DNA** | — | (.blend 的自描述版本化是好想法) | Collada=XML 过度工程的教训;.blend 二进制自描述与"AI 可读"冲突——都是反面参照 |
| **BUI**(GPL)[^arch-doc] | **GPL-3.0** | (性能设计另见 architecture §3.1) | 格式上无参照价值;GPL 不可引代码 |

## 4. 三层格式架构(2026-11-11,owner 问"能否直接用 SVG 表示工程"后确立)

**展示编辑一体成立**(同一渲染管线的多个客户端:舞台/无头导出/AI 会话皆渲染同一文档,
叠加物也是线),但**工程真值不能是 SVG**——SVG 是"某一帧的图像",工程是"全部帧的成因":

```
① 主格式(交付即工程) .mo2d           单文件:JSON 头+尾部 BLOB 区(媒体内嵌);日常保存/分享/交付
② 工程目录形态(可选)  project/        document.mo2d.json + assets/(refs 外置);重 git 协作;两种容器等价
③ 帧视图               SVG            任一帧的无损展示;模型即线 ⇒ 原则上可重导入为几何线(关系/轨道不随行)
```

SVG 作工程格式的五个硬伤:①stroke-width 每 path 单值,**无逐节点宽度参数**(变宽线需
展开为填充轮廓,结构丢失),更无逐点颜色/段级属性;②path `d` 是指令串非节点表——
节点 ID/手柄/段边界不可往返,而绑定/轨道/命令靠**节点 ID 寻址**;③无骨骼/绑定/约束/
轨道——文档模型三分之二无处安放;④无时间模型(SMIL 已废弃);⑤XML 无规范字节形态,
字节级确定性做不到,大场景解析慢。
**SVG 的正确定位**:帧级视图/交换格式(导出=展示一体的自然产物;LLM 极熟悉 SVG,
亦可作 AI 的几何交换通道)——roadmap C3 的 SVG 导入即此角色,另加帧导出。

## 5. 与既有文档的关系

- [architecture.md](architecture.zh-CN.md) §4 的五条原则(信封/语义版本/未知键透传/命令历史内嵌/资产外置)本文落成八条细则,若有出入以本文为准并回改 §4;
- 轨道/关键帧/段的编码语义见 [moho-mapping.md](moho-mapping.zh-CN.md) §5(参数对象与 interp 字段族);
- 格式规范正式稿(逐字段"必写/默认/不写"标注,照 maop-spec 体例)在 roadmap Phase A5
  动笔,MVP 只需实现本文信封的最小子集(lines/relations/root/refs,不带 BLOB 区)。

## 6. 待确认事项

- [ ] `version` 用整数递增(AniCraft 式)还是语义化字符串(glTF 式)——倾向整数+变更日志;
- [ ] BLOB 区魔数与 INLINE_MAX 阈值的具体值(可直接采纳 vectorcraft 常数);
- [ ] ~~`.mo2dz` 是否首版就要~~(已决:**不设**,2026-11-12 owner 按通行惯例修正——主扩展名即交付包);
- [ ] 自定义关系的函数体(logic 载荷)在格式中的位置:document 内 vs refs 外置脚本。
