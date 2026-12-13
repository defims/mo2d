---
type: Reference
title: "术语表(中英对照)"
description: mo2d 全部术语的一句话定义——实体/组件/关系优先;线/节点/锚点/段/三级属性;统一 0D 端口 + 按维度适配的 0D/1D/2D 投影与用户自控显隐(无会话态);预定义关系库;手势泳道=事件纯投影;二进制资产端点为唯一非线边界;GPU 范围与命令。
tags: [glossary, terminology]
status: draft
generated: { by: zcode-agent/gemini-3.1-pro, at: 2026-12-13T14:25:53Z }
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
| 实体 | Entity | 唯一真值原语:文档中的一切(几何线/控制线、图形、事件、样式、关系实例、注册表项)都是带 EntityId 的实体,连组件定义与校验规则本身也是实体([vision.md](vision.zh-CN.md) §0) |
| 组件 | Component | 挂在实体上的带类型数据表(LineCore/Paint/Shape/events/…);组件字段就是关系读写的可寻址、可驱动的值 |
| 线 | Line | 携带几何组件的实体(几何线/控制线),以及对一切实体组件作面向人的统一 2D 可视化投影层——是同一份真值的看/改面,绝不是存储原语([vision.md](vision.zh-CN.md) §0、[line-projection.zh-CN.md](line-projection.zh-CN.md) §1) |
| 节点 | Node | 1D 线流形上的节点(按整数坐标 `u` 有序;轨道线上 `u = tick`):位置 + 节点级属性 + 可选按需晋升的 `anchor` 实体 id;关节/关键帧/锚点/色标的统一抽象 |
| 锚点实体 | Anchor | 当节点被关系引用或被 ≥ 2 条线共享时按需晋升的一等实体(`anchor: "<name>"`),以纯三元组 `(anchor, Point, pos)` 寻址,彻底消除数组下标脆弱性([relations.md](relations.zh-CN.md) §0.1) |
| 段 | Segment | 相邻节点之间的部分,可直可曲;自身持有段级属性 |
| 线级属性 | Line Attribute | D12 生效口径:几何线只持有几何状态(`closed`);填充/描边/宽度/颜色/不透明度及 1D 画笔剖面线(`widthProfile`/`colorProfile`)全部是图形(shape)实体 Paint 组件的字段,按纯三元组 `(EntityId, Component, FieldPath?)` 寻址([relations.md](relations.zh-CN.md) §1.0.1) |
| 节点级属性 | Node Attribute | 1D 流形 `u` 上的逐节点组件字段(或经纯三元组 `(EntityId, Component, FieldPath?)` 寻址的晋升 `(anchor, Point, pos)`):几何线持有 `position`/`handle`;可变描边粗细/颜色属图形画笔上的 1D 剖面控制线、不属线(D12);控制线上则是该线自身数据([relations.md](relations.zh-CN.md) §1.0.1) |
| 段级属性 | Segment Attribute | 每条线段的直接状态值(段类型/可见/插值/填充参与),不在段间插值 |
| 笔触 | Brush Stroke | 线级样式 + 节点级压力/宽度变化 |
| 压力 | Pressure | 节点级宽度参数(笔尖输入):宽度 = 线宽 × 压力;显式节点宽度优先(B2 落地) |
| 样式模板 | Style Template | 具名的线级属性模板;`style.apply` 把已定义字段复制到线上——切换笔触 = 应用另一个模板(B2) |
| 回落 | Fallback | 节点属性缺省时取线级默认值的规则 |
| 参数（通道） | Parameter (Channel) | 由纯三元组 `(EntityId, Component, FieldPath?)` 寻址的可驱动组件字段(如 `(shape_a, Paint, opacity)`、`(elbow, Point, pos)`)。三个角色分开:元组是它的**地址**;字段值是被驱动的**量**;写值的**映射**是关系(track/respond/oscillate/sim——D1:轨道是数据,关系是导线)。"通道"(Moho/AE 行话)仅作旧称别名保留 |
| 语义标签 | Semantic Tag | 标在线上的角色标注(bone/skeleton/track/mesh-warp…) |

> **D12 状态**:上表为目标词表;已落地引擎仍写线级 fill/stroke 角色——一次重构([relations.md](relations.zh-CN.md) §1.0.1)。

## 关系原语

| 术语 | 英文 | 一句话定义 |
|---|---|---|
| 关系 | Relation | 线与线(含节点)之间的有向函数:输入线与参数 → 输出派生结构与值 |
| 函数 | Function | 关系的本质(owner:关系就是函数) |
| 预定义关系 | Predefined Relation | 标准函数库内的关系(层/群组/绑定/约束/…);集合即预定义关系 |
| 标准关系库 | Standard Relation Library | 预定义关系的全集 |
| 自定义关系 | Custom Relation | 用户/AI 定义的函数,函数体为逻辑载荷 |
| 根关系 | Root Relation | 文档级根;帧率/色彩空间等文档参数挂在它上面 |

## 预定义关系

| 术语 | 英文 | 一句话定义 |
|---|---|---|
| 层 | Layer | 组织类关系:线集合 → 有序可渲染单元(参数=可见性/不透明度/混合模式/变换) |
| 群组 | Group | 组织类关系:线集合 → 命名包;与层本质相同 |
| 归属/层级映射 | Ownership | 父子嵌套=关系映射;深度/遮挡=其排序参数 |
| 节点共享 | Node Sharing | 多条线共用同一节点(骨架折线、经纬网格交点) |
| 绑定 | Bind | 节点随骨骼线/网格线/控制棒动(蒙皮/纹理锚定/渐变挂载) |
| 约束 | Constraint | 无向笛卡尔几何约束关系:通过三档节点柔度(`Pin < Driven < Free`)保持静止段长不变与可选的相对转角上下限——消除弦缩并以零极坐标、零父子树统一双向 FK、IK 与闭合连杆(已落地) |
| 传导 | Propagate | 一条控制线驱动多条目标线(智能骨骼的推广) |
| 派生 | Derive | 输出线由输入线计算得出(中轴/包络/放样/文本→轮廓);引擎内部关系只有单一 `per-tick` 调度——AI 分析是产出命令的创作期工具链([line-projection.zh-CN.md](line-projection.zh-CN.md) §6) |
| 轨道 | Track | 时间类关系:一条直线 + 关键帧节点,承载一个参数的时间序列 |
| 关键帧 | Keyframe | 轨道线上的节点:时间位置 + 动画值 |
| 模拟 | Simulate | 动态类关系:弹簧/阻尼/重力/风/碰撞/粒子,由求解器逐帧积分 |
| 弹簧 | Spring | 作用于两线之间的动态约束 |
| 粒子 | Particle | 发射线发出的有向短线段(位置+速度向量) |
| 求解器 | Solver | 执行动态关系积分的程序(逻辑载荷) |
| 外部资产引用 | External Asset Reference | 引用类关系:端点为文档外实体(file:// 路径) |

## 线形态与投影线原语(2026-12-04)

| 术语 | 英文 | 一句话定义 |
|---|---|---|
| 几何线 | Geometry Line | 落文档的线实体,自身几何即被渲染之物(轮廓/骨骼/粒子线段);[line-projection.zh-CN.md](line-projection.zh-CN.md) §1 |
| 控制线 | Control Line | 落文档的线实体,是关系的**输入**——拖它驱动目标(变换方框/渐变棒/相机框/轨道);绝不是成员包围的投影 |
| 投影 | Projection | 由实体组件实时派生的 0D/1D/2D 视觉原语——读 = 组件→原语,写 = 拖→写回组件;显隐由用户自行控制,可见即参与渲染([line-projection.zh-CN.md](line-projection.zh-CN.md) §1–§4) |
| 端口 | Port | 任意可驱动字段 `(EntityId, Component, FieldPath?)` 暴露的极简 0D 拓扑锚点;一切关系连线都接在端口上,与值透镜显隐独立([line-projection.zh-CN.md](line-projection.zh-CN.md) §2) |
| 值透镜 | Value Lens | 绑定在端口旁、按数据维度匹配 mo2d 自身图元的编辑原语:0D 开关点(`strokeOn`/`fillOn`/`closed`)、1D 滑块/序线(`opacity`/`zOrder`)、2D 图形盘(`fillColor` 色盘、`gravity`/`dir` 极坐标向量盘)或紧凑文字胶囊(`blend`);打关键帧时统一展开为 1D `track` 轨道线([line-projection.zh-CN.md](line-projection.zh-CN.md) §2) |
| 序线 | Order Line | 竖直 1D 投影线:每节点 = 一个排序值,沿线顺序即次序(`zOrder`) |
| 连续滑块线 | Continuous Slider Line | 3 节点横 1D 线:`(中点−左端)/(右端−左端)` = 标量;中点在左端 = 0,在右端 = 1(`opacity`、标量参数) |
| 有向连线 | Directed Wire | 一条关系实例在 0D 端口间的投影:源→目标;拖端点换绑,删线即删关系 |
| 样本线 / 原型线 | Sample Line / Prototype Line | 把样式模板渲染在自身之上的短线段 / 注册表项作为带端口节点与默认值透镜的线 |
| 手势泳道 | Gesture Lane | 只读步进(im=3)时间轴泳道 `gesture/<target>`——可逆输入事件控制线(v1:`Document.events`)**确定性派生的纯投影**,不是落文档线(无双写、无保留命名空间;ECS 输入线与纯投影重构待做) |

## 域投影(line-model 映射)

| 术语 | 英文 | 一句话定义 |
|---|---|---|
| 骨骼 | Bone | 2 个节点的线段(owner 规范表述) |
| 骨架 | Skeleton | 一条折线;分叉=多折线共享晋升 `Anchor` 实体 |
| 时间轴 | Timeline | 多条含多节点的直线(=轨道族) |
| 位图网格 | Bitmap Mesh | 经纬两组交织的线,节点即纹理锚点 |
| 渐变 | Gradient | 控制棒(2 节点线段)+ 色标节点 |
| 控制棒 | Control Bar | 定义渐变方向与范围的线段 |
| 色标 | Color Stop | 控制棒上的节点:位置参数=色标位置,颜色参数=色标颜色 |
| 变换方框 | Transform Box | 层缩放旋转的操作框=4 节点闭合线 |
| 填充域 | Fill Region | 闭合线围合的区域;解释规则(非零/奇偶)属逻辑载荷 |
| 摄像机 | Camera | 一个方框线,推拉摇移=其节点动画 |

## 非线边界

真正不在文档实体世界内的只有**文档外二进制资产端点**。引擎内**没有所谓会话态**:一切投影的显隐由用户自行控制,可见状态即可直接渲染(owner,2026-12-13;[line-projection.zh-CN.md](line-projection.zh-CN.md) §4)。命名/标签/样式模板是带投影的文档实体;载荷、媒体场、逻辑分别由关系绑定或属于关系函数体([line-model.md](line-model.zh-CN.md) §4)。

| 术语 | 英文 | 一句话定义 |
|---|---|---|
| 载荷 | Payload | 经关系绑定到结构上的非几何内容(与填充同类的媒体载荷;外部引用背后的已载入文件) |
| 媒体场 | Media Field | 采样载荷(位图像素/音频采样/视频帧)——与填充同类:关系绑定,线锚定/变形/驱动,关系渲染(第 12 条;非边界项) |
| 逻辑 | Logic | 关系的函数体——表达式/脚本/求解器/填充规则在关系之内(第 11 条),不在边界 |
| 二进制资产端点 | Binary Asset Endpoint | 文档引用的外部位图/音频/视频/字体字节流(`--BLOBS--` 区或外部 refs);文档模型唯一的非线边界([line-model.md](line-model.zh-CN.md) §4) |

## 求值与渲染

| 术语 | 英文 | 一句话定义 |
|---|---|---|
| 关系图 | Relation Graph | 全部关系构成的有向无环图 |
| 求值图 | Evaluation Graph | 关系图按拓扑序分层后的执行形态;层内可并行 |
| CPU oracle | CPU Oracle Renderer/Evaluator | 确定性真值源;GPU 实现必须与其输出一致 |
| SoA 布局 | Structure-of-Arrays | 每类属性一个数组的内存布局,GPU 友好 |
| 损伤渲染 | Damage Rendering | 只重绘被变化线条触及的 64×32 瓦片(脏矩形);与整帧重绘逐字节一致(B1 落地) |
| 反向依赖失效 | Reverse-Dependency Invalidation | 一次编辑沿关系 DAG 恰好标脏其传递下游——参数即信号(B1 落地) |
| 渐变关系 | Gradient Relation | 把目标线的节点投影到控制棒上采样色标,重着色填充或描边;色标经颜色参数可动画(B3 落地) |
| 群组关系(变换框) | Group Relation (Transform Box) | 方框线的"静止→当前"相似变换(锚点+对角)缩放/旋转其成员线;`visible` 即层可见性参数;嵌套可组合(B4 落地) |
| 模拟关系 | Sim Relation | Verlet 链 + 距离约束,按固定 240Hz 子步积分;锚点节点精确跟随其驱动轨道(B6 落地) |
| 种子重放 | Replay-from-Seed | 动态关系的确定性策略:每次求值都从 tick 0 重新积分,回擦/重放/离线导出天然一致(B6 落地) |
| 显式种子 | Explicit Seed | 粒子散布角经 splitmix64 哈希于文档携带的 seed 参数——同文档+同种子 → 同输出(B6) |
| 纹理锚点 | Texture Anchor | 节点在其所属线纹理内的 `uv`(0..1);纹理化填充沿表面插值锚点(B5 落地) |
| 按需解码 | Decode-on-Demand | 纹理在渲染首次请求时才解码,走预算缓存(默认 256 MiB);缓存状态永不影响输出像素(B5) |
| 包(.mo2d) | Package (.mo2d) | 单文件交付形态:规范 JSON 头 + `--BLOBS--` 标记行 + 按名排序、按长度定界的 blob 记录(B7 落地) |
| 二进制区条目 | Blob | 包尾部区中的一段具名字节区(如内嵌纹理);引用先解析 blob、再文件系统(B7) |
| 工程目录 | Project Directory | 解包容器形态:`document.mo2d.json` + `assets/`;与包等价——pack ∘ unpack ∘ pack 逐字节一致(B7) |
| 迁移链 | Migration Chain | 读端按版本的升级表:升 FORMAT_VERSION 恰好压入一条迁移;更新的文档被拒绝、绝不猜测(B7) |
| 碰撞间隙 | Collision Clearance | sim/粒子的参数:质点与碰撞体线段保持半径间隙(sim 链可自分离);恢复系数 `bounce` 反射粒子速度(B6 落地) |

## 交互与协议

| 术语 | 英文 | 一句话定义 |
|---|---|---|
| 舞台 | Stage | 线的世界;唯一常驻界面 |
| 命令 | Command | 引擎唯一入口的操作单元(JSON);一切操作皆命令 |
| 命令流 | Command Stream | 命令的时序记录;可回放=撤销/协作/AI 上下文 |
| 控件即线 | Controls-as-Lines | 临时控件(滑杆/渐变条/方框)由 AI 生成为线,用后即弃 |
| MCP | Model Context Protocol | AI 宿主接入引擎的 server 模式协议 |
| Query ECS | ECS 查询 | AI 的一等只读通道:按实体/组件/关系查询活的 ECS 世界(含注册表实体)——与人类的 2D 舞台视图完全对等 |
