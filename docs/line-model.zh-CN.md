---
type: Design Document
title: "万物皆线:线、节点与关系的统一模型"
description: mo2d 核心概念文档——线=有序节点序列,三级属性(线级默认/节点级覆盖插值/段级直存);骨骼/骨架/时间轴/渐变/层/网格/模拟皆为线的投影;文档模型唯一非线边界为文档外二进制资产端点(引擎内不设会话态,显隐由用户自行控制);附 Moho 概念对照吸收表。
tags: [line-model, node, segment, attribute, core-concepts]
status: draft
generated: { by: zcode-agent/gemini-3.1-pro, at: 2026-12-14T03:38:56Z }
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

> **本文职责**:2D 线作为实体的、面向人的投影——线是什么(有序节点 + 段)、三级属性、
> 十大映射、非线边界。其背后的真值层是 [architecture.md](architecture.zh-CN.md) 的 ECS,
> 行为是 [relations.md](relations.zh-CN.md) 的关系。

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

## 1. 线原语与三级属性

**线 = 有序节点序列 + 线级属性。**

- **节点(Node)是一等公民**:矢量图形的控制点、骨骼的关节、时间轴的关键帧、
  位图网格的纹理锚点、渐变的色标——统一为"线上的节点"。
- **节点 = 位置 + 节点级属性 + 语义标签**。
- 相邻节点之间的**段(Segment)**也是一等属性载体:**每条线段有自己的属性值**;
  段可直可曲,其弯曲由两端节点的手柄决定(手柄存于节点、作用于段)。
- 线可**开放**可**闭合**;闭合线围合出**填充域**(填充规则是图形实体的参数,见 [relations.md](relations.zh-CN.md) §1.0.1);
  **推广注记**:3 节点闭合线=三角形面——3D 曲面表示的天然入口([3d-extension.md](3d-extension.zh-CN.md) §2)。

**三级属性模型**(owner:"线有属性,比如笔触;节点也有相应的属性"+"一条线,每个节点有属性,每条线段也有属性值"):

| 层级 | 角色 | 例子 |
|---|---|---|
| 线级属性 | 整条线的默认值 | `closed`(D12 之下线是纯几何——见下) |
| 节点级属性 | 同名属性的逐点覆盖,在段之间**插值**;缺省回落线级值 | `position`、`handle{type, offsetIn, offsetOut}` |
| 段级属性 | 每条线段的**直接状态值**,不在段间插值(它就是段自身的值) | 段类型(直/曲)、段可见、段插值模式(轨道) |

**画笔不住在线上(D12)**:线/图形拆分之下,线是**纯几何**——填充/描边画笔(笔触样式、
基准宽度/颜色、节点级宽度/颜色/压力)住在**图形实体**上:图形 = 边界引用 + 画笔 + zOrder
([relations.zh-CN.md](relations.zh-CN.md) §1.0.1)。*引擎现状*:已落地引擎仍在线上保存线级
`fill_on`/`stroke_on` 与笔刷族(`model.rs`);把它们迁往图形画笔是待做重构——届时同一条
曲线上的两个图形可以带不同的描边。

- 解析顺序:**段级 → 节点级(两端插值)→ 线级**;下级缺省向上回落。
- 属性本身就是**可驱动的参数**:可采样、可随时间动画(见 [relations.md](relations.zh-CN.md) §轨道)。
- 笔触 = 图形的画笔样式 + 边界上的节点级压力/宽度变化——笔触均匀的图形在边界节点处
  压出粗细节奏。具名**样式模板**(`style.apply`)在图形的笔触之间切换。
- 佐证:Moho 的 Shape 级 Style(fill_color/line_color)与 Point 级 color/width/color_strength
  通道覆盖 = 图形画笔的先例;`segments_on`(段可见)与插值设置"每键一份、作用于出段"
  ([moho-mapping.md](moho-mapping.zh-CN.md) §5.2)= 段级属性的工程先例。

**GPU 契合(仅限渲染层)**:1D 流形与舞台所有可见的双向透镜拍平成同一种段/曲线/图形缓冲,
走同一条 instanced 管线([line-projection.md](line-projection.zh-CN.md) §5、
[architecture.md](architecture.zh-CN.md) §3)。存储与求值层仍按 ECS 组件分表(SoA):节点级
`position`/`handle` 属统一 1D 流形组件(`LineCore`,D14),width/color 属 `RenderBind`/`Shape`
画笔(D12)——真值层从不把它们拍平。

## 2. 关系原语

**关系 = 函数**:输入实体、1D 流形与参数,输出派生的结构与值。**集合 = 预定义关系**,
关系的参数就是集合的参数(owner 规范表述)。文档 = 全部实体 + 全部关系构成的关系图。
在 D15 下([relations.md](relations.zh-CN.md) §1),标准关系库正交压缩为 **4 种计算原语**:
**`Group`**(集合与作用域)、**`RenderBind`**(渲染与资产绑定)、**`Map`**(纯函数映射
`PureFn(inputs) → target`,含轨道与 C1 自定义关系)、以及 **`Solve` / `Fold`**(几何约束求解与因果状态步进)。

## 3. 十大映射

每个传统概念 = 线(或关系)的投影。前四条、第 6/7 条与第 10 条为 owner 规范表述;标 [推导] 者为本文档延伸,待 owner 确认。

| # | 传统概念 | mo2d 表述 | 依据 |
|---|---|---|---|
| 1 | 矢量图形 | **图形(D12)**:几何线提供边界(有序节点 + 段);独立的**图形实体**持有画笔(填充/描边、节点级 width/color)与 `zOrder`;一条曲线可被 N 个图形引用 | 规范表述(D12) |
| 2 | 骨骼 | **2 个节点的线段**;关节即节点(纯笛卡尔 `Vec3`——线上零极坐标角度/长度字段、零父子指针;刚性骨长与转角限位归无向 **`constraint`** 关系,[relations.zh-CN.md](relations.zh-CN.md) §1) | 规范表述;**已落地**:`bind` + `constraint` |
| 3 | 骨架 | **一条折线**;骨骼链首尾相接;分叉(如双臂)= 多条折线**共享节点**;正向/反向 FK、IK 与闭合连杆由 `constraint` 三档柔度(`Pin < Driven < Free`)涌现,无需层级树 | 规范表述;**已落地**:`share` + `constraint` |
| 4 | 时间轴 | **多条含多节点的直线**;每条直线=一条轨道,**节点=关键帧**(position=Tick、值=节点级属性);**插值/缓动=段级属性**(每分量句柄);track 预定义关系=把轨道线接到被动画属性的引用/采样;(t,v) 缓动曲线=轨道的派生视图 | 规范表述 + 已决议([decisions.md](decisions.zh-CN.md) D1) |
| 5 | 位图网格 | **经纬两组交织的线**;节点即纹理锚点;[推导] 交叉点为经纬线共享节点,变形=线动纹理随动 | 推导;**已落地(B5)**:线级 `texture` 引用(先解析包 blob 区、再文档相对路径)+ 节点 `uv` 锚点;绑到骨架的纹理片元随其变形——mesh 演示物同时冻结两种容器形态 |
| 6 | 渐变 | **控制棒=线段**(2 节点);色标=棒上节点(位置参数=色标位置,颜色参数=色标颜色);[推导] 节点可动画 ⇒ 渐变自然可动画 | 规范表述 + 推导;**已落地(B3)**:`gradient` 关系 + 颜色轨道 |
| 7 | 层/群组 | **线的集合**(预定义关系);嵌套/父子=关系映射;深度/遮挡=关系上的排序参数 | 规范表述;**已落地(B4)**:`group` 关系 + 变换框线 + 可见性 |
| 8 | 层变换 | **方框=4 节点闭合线**;[推导] 拖方框的节点/边即施加缩放旋转,变换是对方框这条线的操作 | 规范表述 + 推导;**已落地(B4)**:`group` 关系 + 变换框线 |
| 9 | 模拟 | **线与线的动态关系**(弹簧/力/碰撞/粒子);粒子=发射线发出的有向短线段(位置+速度向量) | 规范表述;**已落地(B6)**:`sim`(Verlet 链,240Hz 子步,种子重放)+ 显式种子 `particles` |
| 10 | 交互事件(点击等) | **输入事件控制线 + 纯投影手势泳道**:事件流归约为普通的可逆输入控制线(`Tick` 节点;`event.fire` 可逆撤销,支持 `event.delete`/`event.clear` 删改清空);一次手势的相位边沿(悬停/按下/抬起/移出)在视图时刻确定性派生为**步进轨道线(`gesture/<target>`,im=3;广播落 `gesture/pointer`)**上的相位键,不双写落盘;手势的时长=按下段的长度;离线渲染跳过 | 规范表述(2026-11-17);2026-12-08 统一为可逆输入线+纯投影([relations.md](relations.zh-CN.md) §1.2);*事件可逆已落地,ECS 输入线重构待做* |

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
([line-projection.md](line-projection.zh-CN.md) §4)。命名/ID、标签、样式模板**不是**边界类别:
它们是文档实体(或组件字段),各有自己的投影——命名是实体线上的文本标牌,标签是锚点 +
归属有向连线,样式模板是样本线。代码、求解器、填充规则是关系的函数体或参数(第 11 条);
采样载荷与填充同类、由关系绑定(第 12 条),也不算边界项。真正不在文档实体世界内的只有**一类**:

| # | 类别 | 内容 | 收不进来的原因 |
|---|---|---|---|
| 1 | **文档外二进制资产端点** | 文档引用的外部位图/音频/视频/字体字节流(`--BLOBS--` 区或外部 refs) | 字节流不是实体;文档只持有锚点/引用端点,由关系绑定并按填充方式渲染载荷([file-format.md](file-format.zh-CN.md) §2) |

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
