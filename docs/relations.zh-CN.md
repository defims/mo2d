---
type: Design Document
title: "关系即函数:预定义关系库与自定义关系"
description: mo2d 的行为模型——关系=实体与组件之上的纯函数;集合/层/群组=预定义关系;标准库分**结构关系**(拓扑与引用边)与**求值关系**(纯 per-tick 函数、声明读写组件集)两组;统一三元组属性寻址 `(EntityId, Component, FieldPath?)` 与按需晋升 `Anchor` 实体、1D 流形坐标 `u`(§0.1);自定义关系、DAG 求值、事件前缀折叠与冲突处理。
tags: [relation, function, linkage, evaluation, interaction, events]
status: draft
generated: { by: zcode-agent/gemini-3.1-pro, at: 2026-12-13T15:28:58Z }
sources:
  - id: m-bone
    resource: /moho-mapping.md
    title: "本 bundle:Moho 格式事实汇总(字段名/默认值/通道码——事实不受版权保护)"
  - id: mohoproj-format
    resource: /moho-mapping.md
    title: "本 bundle:Moho 格式事实汇总(字段名/默认值/通道码——事实不受版权保护)"
  - id: line-model-doc
    resource: /line-model.md
    title: "本 bundle:万物皆线"
---

[English](relations.md) | **简体中文**

# 关系即函数

> **统一定位**——mo2d 是人和 AI 同为一等用户的 2D 引擎——底层为 flecs 式自举 ECS 真值层，面向人为 2D 线可视化层（一切皆实体，实体皆可可视化，故一切皆线）。
> 完整陈述见 [vision.md](vision.zh-CN.md) §0。

> **本文职责**:真值层的行为一半——关系/系统作为实体与组件之上的纯函数、标准关系库、
> 自定义关系、DAG 求值与事件前缀折叠。每条关系实例本身也是实体,并有 2D 线投影
> ([line-projection.md](line-projection.zh-CN.md) §3)。

**关系 = 函数**:输入实体、线与参数,输出派生的结构与值。文档是全部实体之上的关系图;
动画是关系图随时间的逐帧求值。

## 0. 规范表述(owner 给定,逐字收录)

> **集合本质是线和线的关系,只不过是预定义关系;关系就是函数;关系的参数就是集合的参数。**
>
> **模拟过程本质是线和线的关系。**
>
> **嵌套层、父子层本质是线与线的关系映射。**
>
> **就像ae有合成层一样,视频、图形、群组其实是中间结果当作整体来处理的,相当于中间变量。**
>
> **既然一切皆实体，线是实体的可视化，所以一切皆线。**
> (owner,2026-12-03 原句的前半,后接"排查下文档整体逻辑不严密的地方";关于**看与改**的命题,
> 不是关于存储的命题;见 [line-projection.zh-CN.md](line-projection.zh-CN.md) §1。)
>
> **投影线和控制线要分开。** (owner,2026-12-04。)
>
> **纯色图形的 zOrder可以用竖直线来表达，每个节点表示一个zOrder，在线上的顺序来表示；opacity用3节点的横线表达，中间点和左边点重合表示0，和右边点重合表示1。**
> (owner,2026-12-04;完整原语集见 [line-projection.zh-CN.md](line-projection.zh-CN.md) §2。)
>
> **GPU 论证缩范围。** (owner,2026-12-04;见 [line-projection.zh-CN.md](line-projection.zh-CN.md) §5。)

由此:层/群组不是容器类型,而是**组织类预定义关系**;"层的不透明度/混合模式"
是该关系函数的参数;"帧率/色彩空间"等文档级参数是**根关系**的参数。

## 0.1 统一属性寻址

**一次读写,一套三元组地址**:目标 ECS 架构下,`track`、传导 `propagate`、交互响应 `respond`、
命令协议与 `Query ECS` 一律用纯三元组 **`(EntityId, Component, FieldPath?)`** 寻址
——例如 `(shape_a, Paint, opacity)`、`(shape_a, Paint, fillColor.h)`、`(elbow, Point, pos)`。
任何协议与关系地址中**不再存在数组下标槽**:

- **按需晋升 `Anchor` 实体(Promote-on-Address)**:曲线上的普通内部控制点密集存储在
  `LineCore` 的 SoA 数组中,零逐点实体开销;一旦某节点被关系引用或被 ≥ 2 条线共享,即按需晋升为
  一等 **`Anchor` 实体**(`anchor: "<name>"`),以 `(elbow, Point, pos)` 寻址。拓扑编辑
  (`knot.upsert` / `knot.delete`)移动底层数组槽位时,关系地址永不失效;
- **时空同构的 1D 单调整数流形坐标 `u: i64`**:每条线都是一维有序流形——时间轨道取 `u = tick`,
  几何曲线取严格递增的整数坐标 `u`(默认等距网格 `k * 2^32`,插入时取整数中点细分;
  存活节点的 `u` 永不改变;处于等距网格时 JSON 省略 `u`)。曲线与轨道共用完全相同的
  `knot.upsert {line, at: u, ...}` 与 `knot.delete {line, at: u}` 操作。

每条关系把读写集声明为三元组列表,于是**任一组件字段(含非空间属性)**都能作联动端点、
被轨道线打关键帧、或被查询读取,无需为每类关系另造字段
([architecture.md](architecture.zh-CN.md) §2.3、[line-projection.md](line-projection.zh-CN.md) §2)。
v1 引擎的 `target{line, node?, attr}` / `write{line, attr}` / `trigger` 字段是历史 MVP 形态
(§1.1);过渡期同时接受晋升后的锚点名与遗留整数槽位,旧 v1 文档经 MIGRATIONS 链永久可读
([file-format.md](file-format.zh-CN.md) §2)。

## 1. 预定义关系(标准关系库)

标准库按 ECS 语义分为两组纯类:**结构关系**承载拓扑与引用边(无每帧数值计算),
**求值关系**是声明读写组件集的纯 `per-tick` 函数(寻址见 §0.1)。

**结构关系——拓扑/引用边,无每帧数值计算**(ECS 实体间的结构边/组件引用):

| 类 | 关系 | 语义(函数签名示意) | 参数举例 |
|---|---|---|---|
| 组织 | **层 layer** | (线集合) → 有序可渲染单元 | 可见性、不透明度、混合模式、变换(方框线)、可选 **`clip: ShapeRef`**(以任意已有图形裁剪该层绘制域) |
| 组织 | **群组 group** | (线集合) → 命名包 | 名称、展开态 |
| 组织 | **归属/层级映射 ownership** | (父关系, 子线/子关系) → 嵌套 | 深度/遮挡排序参数 |
| 连接 | **共享锚点(拓扑关联)** | (线 A 节点 ↔ 线 B 节点)携带同一晋升 `Anchor` 实体 `(a, Point, pos)`——**无向拓扑关联**,淘汰单向复制式的 `share` 关系 | 单写者检查作用于共享 `Anchor` 实体(所有关联线中至多一个活跃位置写者;`sim` 自动锚定到共享锚点) |
| 生成 | **形状 shape(填充域)** | 边界引用:有向 1D 曲线区间 `[(curve, from: u, to: u, dir: ±1), …]`(外环 + 反向内环天然构成复合路径与镂空)→ 可渲染区域;**一曲线可被 N 个 shape 关系共享**且插点零缝隙漂移(关系只读线,曲线复用即多关系同输入) | fillOn/strokeOn、填充规则(`even-odd` / `non-zero`)、样式、1D 画笔剖面线(`widthProfile` / `colorProfile`)、可选 **`clip: ShapeRef`**、**zOrder(参数,叠放可动画)** |
| 引用 | **外部资产引用 external-ref** | (文档外实体) → 可锚定的载荷 | file:// 路径、相对基准 |

**求值关系——声明读写组件集的纯 `per-tick` 函数**:

| 类 | 关系 | 语义(函数签名示意) | 参数举例 |
|---|---|---|---|
| 时间 | **轨道引用 track** | (轨道线, 目标属性) → 每帧采样写入;**轨道本身=线**(节点=关键帧:position=Tick、值=节点级属性)——轨道是数据,track 关系是导线(决议见 [decisions.md](decisions.zh-CN.md) D1) | 插值/缓动=轨道线的段级属性(每分量句柄);插值码对齐 Moho(moho-mapping §5.2):**0 线性 / 3 阶跃 / 9 贝塞尔**——step(im=3) 即离散参数,Switch/状态机的基座(2026-11-17 确立,路线图 C7) |
| 绑定 | **绑定 bind** | (节点, 骨骼线/网格线/控制棒) → 节点随线动 | 权重、衰减 |
| 约束 | **约束 constraint** | (折线, 驱动后节点位置) → 投射到静止段长流形上的刚性/限角位置;**无向且零极坐标**:`LineCore` 保持 100% 纯笛卡尔 `Vec3`、零父子树——因果方向(圆弧防弦缩、正向/反向 FK、IK 追随与越界钳位、双脚钉死深蹲、闭合四连杆)每帧由三档节点柔度 `Pin (0) < Driven (ε) < Free (1)` 自动涌现 | `pins[]`(柔度 0 锚点)、`angleStiffness`(`0..1`,自由尾端静止角保持度)、相对静止角的 `minAngle`/`maxAngle`(度)、`iterations` |
| 驱动 | **传导 propagate** | (控制线, 目标线集) → 目标随控制变 | 驱动映射、值域 |
| 生成 | **渐变 gradient** | (控制棒, 目标画笔) → 逐节点填充/描边颜色 | 色标(位置/颜色)、fill/stroke 角色;色标经颜色轨道动画(路线图 B3) |
| 驱动 | **振荡 oscillate** | (目标属性) → tick 的周期值:base + amplitude × wave(tick − phase);确定性的循环驱动器(呼吸/摆/飘/转圈)——物理性摆动仍归 simulate | 波形(sine/triangle/saw)、周期(ticks)、相位、基准值、振幅(2026-11-17 确立) |
| 动态 | **模拟 simulate** | (线集, 力场) → 逐帧积分后的线集 | 弹簧/阻尼/重力/风/碰撞/粒子发射率;随机种子 |
| 动态 | **粒子 particles** | (发射线/节点, 显式 **seed**, 参数族) → 发射出的有向短线段 | rate/speed/dir/spread/life/size/color/len、重力、阻尼、碰撞、bounce;种子重放逐字节一致(路线图 B6) |
| 交互 | **响应 respond** | (事件 × 守卫) → 有序动作:**写**参数{目标线+属性, 值 \| 增量} / **触发**事件;事件 ∈ {tap, press, release, hoverIn, hoverOut, overlap(lineB), timePoint(t)};**状态机 = 离散参数 + 带守卫的 respond 关系**;监听器 = 目标线上的 respond 关系——不新增概念(2026-11-17 确立,见 §1.2) | 事件词表、守卫{channel, op, value}、动作列表、命中半径、`minHold`/`maxHold`(release 类时长判别——C8,见 §1.2) |
| 生成 | **派生 derive** | (输入线集 / 参数化意图控制实体) → 确定性派生曲线或图形;留存高层构造意图(参数化多边形/星形、非破坏性 2D 布尔运算 `union`/`subtract`/`intersect`/`xor`、文本→轮廓、描边展开、中轴/包络/放样),直至显式烘焙解绑为纯自由曲线 | 参数化控制字段(`radius`、`points`、`innerRatio`…)、布尔算子、字体引用与文本、放样/包络参数 |

**单写者下的多源合成**:多条求值关系指向同一目标属性节点时,**不各自写入**。它们的有向连线
汇流到一个**显式合成节点**,节点携带确定性算子(`add` / `mul` / `blend` / `override`,按固定
文档序求值),由该节点**单写入**目标地址(§0.1);校验器仍拒绝同一目标上的第二个独立写者,
确定性与冻结哈希不受影响。该节点由关系接线自身生成——在 2D 舞台上投影为
[line-projection.md](line-projection.zh-CN.md) §3 的"多输入汇于中心节点"形态,用户无需
手动创建冗余中间实体。

### 1.0.1 线与图形拆分——方案 A:画笔住图形

**一个曲线多个图形的本质:一条曲线 + 一个图形群组,与层完全同构——将线和图形拆开来。**

- **线 = 纯几何**:1D 流形 `u` 上的有序节点序列 + 段/手柄,**不再携带 fill/stroke 语义**;
- **可变描边粗细/颜色 = 1D 画笔剖面控制线**(`widthProfile: u ↦ width`、`colorProfile: u ↦ rgb(a)`):
  可变描边画笔不再按节点下标绑定,而是以曲线的 `u` 为定义域的普通 1D 轨道线——因此同一条曲线上的两个图形
  可独立持有不同粗细与色彩,增删几何控制点永不扰动画笔外观(逐节点颜色一族 `colorStrength`/`colored`
  随 `color` 一并——推论);
- **上一条的范围**:只适用于**几何线**;在**控制线**(渐变控制棒、轨道线、画笔剖面线)上,
  节点级 color/width/value 是该线自己的数据——色标颜色就是节点颜色,关键帧值就是节点属性
  ([line-projection.md](line-projection.zh-CN.md) §1);
- **图形(shape)= 独立实体**:边界引用为有向 1D 曲线区间 `(curve, from: u, to: u, dir: ±1)`
  (整条曲线 / De Casteljau 裁剪子区间 / 多线复合带洞——Moho `edges {curve, segment, flag}`
  [^mohoproj-format] 的拓扑不变升级)+ **画笔(填充+描边+1D 剖面线)+ zOrder**;
- **一曲线 N 图形** = 该曲线被 N 个 shape 实体引用(改曲线一处,N 个形状同变,且在共享接缝上插入节点
  对所有 N 个图形保持零缝隙);曲线不再有 fillOn/strokeOn——描边也走图形(Moho 的"一曲线双角色"以更彻底的形态回归);
- **裸线便捷糖**:开放线的描边由引擎自动生成**隐式图形**(显式化后即可编辑)——
  线是纯几何,画笔统一住在图形上;
- 同构原则:**几何(线/节点)与语义组织(层/图形/骨架)正交**——层组织线集合,
  图形组织"边界+画笔",骨架组织节点。

**叠放位置**:
- shape 实体带 **zOrder 参数**(Moho `shape_order` 本就可动画[^mohoproj-format])
  ⇒ **叠放顺序可打关键帧**(翻牌/遮挡反转);
- 改动方便的三层:按 §0.1 统一寻址 `(shape_a, Shape, zOrder)` 的组件写命令;AI 自然语言;
  舞台直接操纵(AI 现场生成深度滑杆——控制棒即线);语义命令
  bringForward/sendBackward/toFront/toBack(= zOrder 确定性算术);
- **两层排序字典序合成**:层间=归属关系排序参数,层内=zOrder 参数;全局渲染序 =
  `(层序, zOrder)`;
- 同曲线的两个重叠填充域都渲染、按 zOrder 定先后(良定义);填充规则为 shape
  关系的参数(逻辑载荷)。

**对词表的推论**:线级画笔族(fillOn/strokeOn/fillColor/strokeColor/lineWidth)与节点级
width/color **归图形画笔**([moho-mapping.zh-CN.md](moho-mapping.zh-CN.md) §7.1);gradient
关系目标与 track 关系的节点级 `width`/`color` 目标随之改挂图形。*引擎现状*:已落地引擎
仍落在线 fill/stroke 角色——一次重构。删线时引用它的图形失边 → 校验器报"缺边界"。

对照 Moho 语义的映射依据:
- 角约束:Bone `fConstraints`/`fMinConstraint`/`fMaxConstraint`[^m-bone];
- 智能骨骼(Action 拨盘驱动多通道查找表[^m-bone])→ 传导关系的特例并推广;
- 骨骼动力学(`fBoneDynamics` + 弹簧/阻尼/力参数族[^m-bone])→ 模拟关系的参数;
- Point 的 `parent` 绑骨索引[^mohoproj-format] → 绑定关系;
- `fileref{path,relativeTo}`[^mohoproj-format] → 外部资产引用。

### 1.0.2 中间变量:关系输出作为一等实体

如同 AE 的合成层:视频、图形、群组是当整体处理的中间结果——中间变量。每条关系的输出都是
一等可寻址实体
"中间结果当整体处理"的中间变量(对应 AE 的合成层/precomp):

- **整体层操作**:变换/效果/时间映射作用于中间变量本身,合成变换**不写入成员**(实时);
- **成员层操作**:查改一体,成员仍是各自实体,可打开编辑;中间变量是成员当前状态的函数;
- **快照**(派生关系的参数,见 [reference-derive.zh-CN.md](reference-derive.zh-CN.md) §4):
  冻结合成结果为独立内容,此后脱钩独立编辑;
- **命名**:中间变量可命名——AI 自然语言引用、调试定位、导出都以名为接口
  (h2o 的命名语义点同一手法);
- **缓存边界**:失效系统按中间变量切分(输入不变→整块缓存命中)——B1 变更检测的
  天然缓存层级;
- **组合自由**:中间变量继续参与任意关系(再变换/再裁剪/再嵌套)——关系图即数据流,
  AE precomp 套 precomp 的自由度零特殊机制。

### 1.1 引擎已落地形态

标准库的第一批引擎实现已上线(命令 `relation.create`):
`bind {target, skeleton, falloff?, stretch?}`、`share {driver, driven}`、
`track {trackLine, target{line, node?, attr: position|width|color}}`——外加
几何约束与 Phase B 词表:

| 关系 | 已实现签名 | 说明 |
|---|---|---|
| **约束 constraint** | (线, `pins?`, `angleStiffness?`, `minAngle?`, `maxAngle?`, `iterations?`) → 投射后的刚性折线 | 在 `line` 的全部位置驱动关系(`track`/`share`/`oscillate`/`respond`)之后、下游读者(`bind`/…)之前求值;通过三档节点柔度 `Pin (0) < Driven (ε) < Free (1)` 严格保持静止段长(`\|P_{k+1} − P_k\| = L_k`)与可选的相对转角上下限——消除笛卡尔线性轨道的弦缩与断肢,并以零极坐标、零父子树统一双向 FK、IK 追随/钳位、双脚钉死深蹲与闭合四连杆 |
| **渐变 gradient** | (控制棒线, 目标线, 角色 `fill`\|`stroke`) → 逐节点颜色 | 棒上节点即色标(节点颜色=色标颜色,在棒弦上的投影参数=色标位置);目标节点按同一投影采样色带。色标经**颜色轨道**(track attr `color`)动画——即"会变色的触手"验收(路线图 B3) |
| **群组 group** | (方框线, members[], `visible`) → 变换后的成员线 | 方框"静止→当前"的相似变换(锚点=首节点,参照=末节点;2D 旋转+等比缩放,z 与线宽同缩)作用于每个成员节点;`visible` 即层可见性参数;嵌套可组合(内层群的方框可为外层群的成员)——路线图 B4 |
| **模拟 sim** | (线, anchors[{node, driver}], gravity, damping, iterations, collideWith?, radius?, selfCollide?) → 积分后的线 | Verlet + 距离约束,在 `Fold` 内按规范 240Hz 网格推进并在 `Slice` 中投影(非整除余数 tick 走 1 步只读前瞻 `C⁰` 插值);锚点与碰撞体逐子步对最小上游依赖锥切片(`track`/`oscillate`/`respond` → `constraint` → `bind`/`group` → `sim` → `bind` → `sim` 任意组合);**种子重放**确定性(§4);碰撞:自由节点与求值后碰撞体线段保持间隙,(可选)链内非相邻节点保持分离——路线图 B6 |
| **粒子 particles** | (发射线/节点, rate, speed, dir, spread, life, gravity, damping, size, color, len, **seed**, collideWith?, bounce?, radius?) → 生成的线段线 | 每个粒子=一小段有向线段(`<发射器>#p<k>`);在 `t_spawn` 从发射器的求值上游锥生成并对求值后运动碰撞体推进弹道;散布角经 splitmix64 哈希于显式 seed——同文档+同种子 → 逐字节同输出;碰撞体线段以恢复系数 `bounce` 反射入射速度——路线图 B6 |

"每输出单写者"仍然统辖:渐变认领线的一条重着色参数(fill 与 stroke 角色可并存),
group/sim 认领其成员/整线位置,`constraint` 则把一条线经逐节点位置驱动(`track`/`share`/`oscillate`/`respond`)后的位置投射到刚性流形上(与这些逐节点驱动组合,但拒绝同一线上的重复 `constraint` 或与 `bind`/`group`/`sim` 整线覆盖写者并存);同一认领上的第二写者被校验器拒绝。同一目标的多源驱动
一律汇流到 §1 的合成节点。
交互切片(**oscillate**、**step 插值 im=3**、**respond**+事件流)落路线图 **C7**——契约见下 §1.2。

### 1.2 交互关系(respond)

全景调研(F11:感知→决策→响应是交互的最小模型;bool·number·trigger 输入三件套
在 Rive/Unity/Godot 独立复现)加 owner 的小白愿景(目标原话里就有"交互动画"),
使文件内交互成为本质能力。它完全落在"关系即函数"之内:

- **事件是输入控制线上的可逆命令**:一次交互以 `event.fire {name, tick, target?, x?, y?}` 进入文档历史
  (目标 ECS/v2:输入/事件控制线实体上位于 `Tick` 的节点,与表演录制 `auto-key` 完全同构)——
  重放的命令流包含行为,确定性(同文档+同流+同事件 → 逐字节同输出)对事件处理原样成立。由于求值
  `f(doc, tick, 事件前缀)` 是无外部副作用的纯函数,**事件完全可逆、可编辑**:`event.fire` 产出精确逆命令
  (误点可直接 `Undo`),单条事件可删(`event.delete`),清空/删除整条输入线(`event.clear`)即重置交互历史,
  无需任何模态"录制开关"或"一键重置"按钮。舞台上"静态选改"与"动态触发"按播放走停自然分流(暂停点实体 =
  选中检视、零文档写入;播放点实体 = `event.fire`),纯观众播放器则以禁止写盘策略(`--no-save`)在内存运行
  同一份真值与命令流,绝不引入破坏人机对等的 `session.event` 影子状态;
- **事件词表 v1**:`tap` / `press` / `release` / `hoverIn` / `hoverOut`
  (指针相对目标线求值后的**表面几何**:闭合填充区域 `closed && fillOn` 按奇偶规则包含整个 2D 内部,拍平后的三次贝塞尔/直线描边与轮廓段在 `max(radius, halfStrokeWidth)` 内命中——与舞台实时拾取一致)、
  `overlap(lineB)`(求值后几何的 2D 表面相交,含填充多边形内部包含)、`timePoint(t)`(时刻到达);
- **守卫**:respond 关系可带参数条件 `{channel, op, value}`——带守卫的过渡,
  正是 Rive/Unity/Godot 的趋同结论(F11);
- **动作**(有序列表):`write {目标线+属性, 值 | 增量}`(**状态机 = 被
  带守卫的 respond 关系写入的离散参数**——离散值走 **step 插值 im=3**,
  即 Switch 层的等价物)与 `fire {name}`(连锁反应:一个事件触发另一个);
- **单写者纪律照旧**:respond 是*条件写者*——校验器拒绝动作目标(线+属性)
  已被任何无条件写者(track/oscillate/bind/…)认领的组合。合成模式:respond
  写专用控制参数,时间驱动的关系消费它;
- **纯播放器交互(N3)**:respond 关系在任何离线播放器中确定性求值,无 AI、
  无脚本(能力即数据,vision 规则 3)——求值语义见 §4;
- **因果左极限求值(`Slice ∘ Fold`)**:每条事件 `e`(按 `(tick, seq)` 全序,含 FIFO 合成 `fire` 连锁反应)都是一次原子因果跃迁 `Σ(e⁻) → Σ(e⁺)`。触发命中测试与守卫对**严格先前的因果状态 `Σ(e⁻)`** 求值 `Slice(doc, Σ(e⁻), m, Cone)` 后再写入 `Σ(e⁺)`——既让`"点 X 移走 X,再点新位置继续移走 X"`与带守卫的拨动开关状态机零帧延迟成立(在 `tick = 0` 及同一 `tick` 的多条 `seq` 事件上均精确工作),又绝不引入同瞬 DAG 自环。`overlap(A, B)` 监视上游锥 `Cone({A, B})`:当该锥包含连续位置驱动(`track`/`oscillate`/`sim`)时自动沿 240Hz 因果时钟检测上升沿(分离后重入再次触发,无需用户点击);纯静态/仅响应驱动的对则只在离散事件与 `timePoint` 时刻采样。多个带守卫的 respond 可以**共同合成一个参数**:fold 按 `(时刻, 文档序)` 编排它们的写入,由首个认领者每帧恰好应用一次合成后的状态。

#### 手势时间线(line-model §0 规范表述;**事件流的纯投影**)

**交互事件是时间线**:一次手势的相位边沿(`hoverIn` / `press` / `release` /
`hoverOut`)是**手势线**上的关键帧——手势线是名为 `gesture/<target>` 的**步进轨道线
(im=3)**(无 target 的广播事件落 `gesture/pointer`),节点值=相位码
(0 移出 / 1 悬停 / 2 按下):

- **单一真值,派生视图(ECS 纪律)**:输入事件控制线(v1:`Document.events`)是唯一落文档的事件真值。
  `event.fire` 追加可逆的单 tick 事件节点(无时长、无相位字段;可撤销,也可经 `event.delete` /
  `event.clear` 删改清空)——仅此而已。手势相位线是该事件流的**确定性纯投影**,在视图时刻派生:
  键**只在相位变化时落**(同值 upsert 跳过),故派生线字节稳定、只随事件生长。
  它按构造即只读——舞台拒绝直接拖动/删除派生相位键(删改作用于底层输入事件线),任何关系不得写它。
  **无影子状态、无保留命名空间补丁**:此前"原子双写"设计与 `gesture/` 命名空间保留一并废止
  ([log.md](log.md) 2026-12-05)。*引擎现状*:`event.fire` 可逆撤销、`event.delete`/`event.clear`、
  因果表面包含重建、舞台走停分流与 `--no-save` 播放器策略已落地;v1 仍序列化 `Document.events` + C8 `gesture/*`,
  合并为 ECS 输入控制线实体与纯投影相位泳道随 v1 → v2/ECS 及 D10 重构收口
  ([line-projection.md](line-projection.zh-CN.md) §3);
- **相位语义遵循浏览器的 hover/click 之分**——线值跟踪目标在 `(tick, 事件前缀)` 下求值表面几何的*物理包含*(hover 语义),
  时长判别用*事件对*(click 语义:down 与 up 命中同一目标即完成,与路径无关;
  release 命中测试使用同一套表面命中判据):

  | 物理状态(表面/半径内? × 按键?) | 浏览器对应 | 相位 | 落键时机 |
  |---|---|---|---|
  | 外 · 未按 | `pointerout` / 无 hover | 0 | 离开表面/半径 |
  | 内 · 未按 | `pointerover` / `:hover` | 1 | 进入表面/半径 |
  | 内 · 按下 | `pointerdown` | 2 | 内部按下 |
  | 外 · 按下(按住划出) | 物理在外——`pointerout` 已发 | 0 | 离开表面/半径(重入恢复 2) |
  | 内 · 抬起 | click 完成,仍悬停 | 1 | 内部抬起 |
  | 外 · 抬起 | click **不**完成 | 0 | (已在 0——不落键) |

  不乱跑的常见情形下,按下段的长度**就是** `release.tick − press.tick`——时长是
  时间线上的长度,不是元数据字段;指针乱跑时两个量分化,恰如浏览器分化 hover
  与 click;
- **时长感知 respond**:release 类 respond 可带 `minHold` / `maxHold`(tick)——
  "长按/短按"是**手势线上的长度谓词**。fold 以确定性回看求值:在前缀中(按
  `(tick, seq)` 排序)为该 release 配对同 target 最近未配对的 press(per-target
  配对栈)——hold = `release.tick − press.tick`,对已记录事实的纯算术。`tap`
  保持现状(录制端合成的"按下且未拖动",`tap_jump` 冻结 demo 原样);概念上它是
  短且未移动的 press→release 对的速记;
- **读取保持无环**:守卫对严格先前的因果状态 `Σ(m⁻)` 求值——既可读 `gesture/*` 泳道与任意标量/分量轨道线,也可经 `Slice(doc, Σ(m⁻), m, Cone({guard.line}))` 读取任意几何线的当前求值线宽,同时保持 `Slice` 自身严格为有向无环图;
- **渲染 = 只读参考泳道**:舞台把手势线画成时间轴上的淡泳道(投影泳道;
  tags `track` + `gesture`——离线渲染与场景快照按 `track` 线同样跳过),按下段的
  画出长度即时长。离线帧与冻结 PNG 哈希原样不动;拾取(命中测试)忽略手势线。

## 2. 动态关系(模拟)

owner 规范表述:**模拟过程本质是线和线的关系**——不是线之外的概念,只是关系
**由求解器逐帧算出**,而不是作者直接摆好:

- **弹簧/阻尼**:作用于骨骼线与骨骼线之间——"动态的约束";
- **重力/风**:场对线的作用,表达为线与(虚拟)线之间的关系;
- **碰撞***(已落地,B6)*:线与线的距离关系——sim 节点与碰撞体线段保持间隙半径,链可自分离,粒子以显式恢复系数从碰撞体弹开;
- **粒子**:发射器是一条线;每个粒子是一小段**有向线段**(位置+速度向量);
  吸引/排斥/附着也是线间关系。

求解器代码是 simulate 关系的**函数体**——在关系之内(owner 2026-11-17:"代码是关系里的,关系即函数";
非线边界已不再列入代码,见修订后的 [line-model.zh-CN.md](line-model.zh-CN.md) §4),
模拟的**结构**完全在线与线的关系里。确定性要求:随机种子必须显式化为参数,
同一文档同一输入 → 同一输出(CPU oracle 可验证)。

## 3. 自定义关系

用户/AI 定义的函数:函数体为逻辑载荷(表达式/脚本),参数即可驱动的参数(旧称"通道")。
这是 mo2d 可扩展性的唯一出口——**不新增内核原语,只新增关系**。
函数体在关系概念*之内*(owner 2026-11-17:"代码是关系里的,关系即函数"——
非线边界已不再列入代码,见修订后的 line-model §4)。

- AI 从自然语言生成:"让触手尖端跟随光标" → 生成一条自定义传导/模拟关系;
- 反向解释:选中任意关系,AI 可将其参数与行为翻译回自然语言;
- 自定义关系可被提升为预定义关系入库(标准库开放的扩展机制)。
- **表示边界**:自定义关系体经关系 IR 编译为 wasm 执行缓存(沙箱、派生数据、不计规范哈希);外部变量以
  **输入线**进入(宿主每帧写入);确定性=文档+录制输入重放。完整决议见
  [architecture.zh-CN.md](architecture.zh-CN.md) §2.1.1;组件列存储与 LineCore:§2.2。

## 4. 求值模型(`Slice ∘ Fold`)

- **规范分解**:单帧求值 `f(doc, tick, 事件前缀)` 在单一统一因果状态
  `Σ = {channels, overlapping, simStates, aliveParticles}` 上正交分解为两个纯算子([lines.zh-CN.md](lines.zh-CN.md) §3):
  `Σ(t) = Fold(0 → t, doc, events_{≤t})` 与 `Frame(t) = Slice(doc, Σ(t), t, All)`;
- **`Slice(doc, Σ, t, Cone(Q))`——纯瞬时代数切片**:把 `Σ` 投影到工作副本,并在目标集合 `Q` 的**最小上游依赖锥 `Cone(Q)`**(整帧输出取 `All`)上按拓扑序求值瞬时 DAG(`track` / `oscillate` / `respond` → `share` → `constraint` → `bind` / `group` → `sim` 投影 → `gradient` / `particles`)。同层独立关系保持高度并行(与 GPU 执行模型同构),而子步积分与命中测试中的局部锥绝不克隆或蒙皮无关的重型网格;
- **`Fold(0 → t)`——稀疏混合因果时钟上的状态跃迁**:时刻集 `M ⊆ [0, t]` 是两类精确时刻排序去重后的并集——①截至 `t` 的离散 `event.fire` 精确整数 `tick`(保持 D7 整数 `Tick` 精度与 `(tick, seq)` 全序,不被 240Hz 量化吞没)与声明的 `timePoint(at ≤ t)`,②*仅当*文档存在 `sim`、存活 `particles` 或带连续位置驱动的 `overlap` 对时才并入的规范 240Hz 子步 `k · Δ_sim`(`Δ_sim = 254,016,000,000 / 240 = 1,058,400,000` ticks;纯静态/关键帧文档 `M = ∅`,0 步折叠、单次 `O(1)` `Slice`)。在每个时刻 `m ∈ M`:(1)按序投递 `m` 处的记录事件(`Σ(e⁻) → Σ(e⁺)`)及 FIFO `fire` 连锁反应,(2)触发 `timePoint(m)` 响应,(3)在 `m mod Δ_sim == 0` 处按拓扑序推进 `sim` 链并对求值上游锥生成/推进存活 `particles`(`track`/`constraint`/`bind`/`sim` 任意多级链路与运动碰撞体无缝咬合),(4)在求值后表面几何上采样 `overlap` 上升沿;
- **种子重放与子步内 `C⁰` 连续插值**:`sim` 严格在规范 `k · Δ_sim` 辛网格上从 tick 0 积分(在 `rem = t mod Δ_sim == 0` 的一切 24/30/60/120/240fps 帧上回擦/重放/离线导出逐位一致);当查询落在非网格余数 `t = k · Δ_sim + rem`(`rem > 0`)时,`Slice` 做 1 步不改状态的只读前瞻至 `(k + 1) · Δ_sim`,自由节点按 `rem / Δ_sim` 线性插值、锚点节点取 `t` 处的精确 `Slice` 驱动位置。空事件前缀恒等退化为纯时间驱动 `f(doc, t)`——一切既有门与冻结哈希原样不动;
- **运行时执行与状态机局部相对时钟(2026-12-13 设计定案;*引擎实现待做*)**:
  1. **增量求值游标 + `(tick, Σ)` 检查点**:运行时标配派生游标 `EvalCursor { tick, Σ, docHash }`
     与周期 `(tick, Σ)` 检查点(不计入规范哈希)——连续播放沿游标以 `O(Δt)` 增量折叠,回退或撤销
     `t_e` 处事件时仅作废 `tick ≥ t_e` 的快照并就近续算,结果与从 0 重放 `Fold(0 → t)` 逐字节一致;
  2. **创作录制态 vs 长时交互播放器(`--no-save`)**:创作/调试态(默认保存)保留完整可逆输入事件线,
     支撑手势泳道投影、`event.delete` 与全历史 Undo/重放;长时运行的 `--no-save` 纯播放器支持
     **滚动地平线结算(Horizon Compaction)**——在内存中定期把已完成旧事件(`t < t_horizon`)折叠进
     基准快照 `Σ_base` 后裁剪旧记录(仅保留未配对 `press` 以供 `minHold`/`maxHold` 计算),在同一套
     `Slice ∘ Fold` 求值器上实现 `O(1)` 内存与恒定帧率;
  3. **状态机局部相对时钟(`tick - entered_at`)**:`Σ` 记录各状态通道最近一次跃迁时刻 `entered_at`
     (由 `respond` 写入该通道时的 `e.tick` 更新),`track` / `oscillate` 支持可选时钟源
     `clock: global | state(channel)`——选 `state(channel)` 时在纯 `Slice ∘ Fold` 框架内按
     `t_local = tick - Σ.entered_at(channel)` 采样,使手调关键帧动作在任意触发时刻均从第 0 帧起播且保持字节级确定性;
- **单一求值调度(2026-12-05 重申)**:引擎内部一切关系都是 `f(doc, tick, 事件前缀)`
  内的纯函数——确定性、不调 AI、不读前后帧(一票否决)。AI 分析(如
  参考视频→白模)是**创作期 AI 工具链/命令生产者**:它把命令写进文档;它不是关系
  ([reference-derive.zh-CN.md](reference-derive.zh-CN.md) §3);
- **环与冲突**:瞬时关系 DAG 严格禁环(检测即报错);跨时刻因果反馈一律经 `Fold` 的 `Σ(m⁻) → Σ(m⁺)` 传递而不引入同瞬自环;同一节点的多条写入关系通过显式确定性合成节点汇流(§1);
- **反向依赖失效(已落地,B1)**:DAG 兼作变更传播索引——一次编辑恰好标脏其传递下游
  (参数即信号;`engine/src/inval.rs`)。

## 5. 待确认事项

- [ ] 各预定义关系的参数表细化(首版以 [mvp.md](mvp.zh-CN.md) §1 的最小集为准);——Phase B 已落地形态记录于 §1.1,完整参数表仍待细化;
- [ ] 传导关系是否首版即支持"查找表"形态(智能骨骼等价物),或推迟;
- [x] ~~动态关系的播放/回退(scrub)一致性策略~~——**2026-11-12 已定(B6):种子重放**(§4);日后若交互代价要求增量状态,替换策略必须对本基线逐字节复现;
- [x] ~~track 守卫是否推广到手势线之外~~——**2026-12-09 已解(`Slice ∘ Fold`)**:守卫对严格先前的因果状态 `Σ(m⁻)` 求值,可无环读取 `gesture/*`、任意轨道线及几何线的求值线宽(§1.2、§4);
- [ ] 触摸端的隐式捕获语义(按住划出仍保持目标)是否与桌面物理 hover/click 语义并存——待 owner 确认。
