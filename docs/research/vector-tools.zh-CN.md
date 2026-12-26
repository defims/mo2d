---
type: Reference
title: "主流矢量编辑器工具清单对比与最小工具集"
description: 主流矢量编辑器逐个工具清单(Illustrator ~35、Inkscape ~22、Affinity/CorelDRAW ~25、Figma ~10、Boxy SVG ~14、Vectr ~8),跨编辑器交集,以及推导出的最小工具集——六个交互工具+四个面板+撤销,每个都映射到 mo2d 原语并标注落地状态;在 mo2d 中四面板即四组按需展开的投影线,绝不是常驻界面(§4)。
tags: [vector-editors, tools, minimal-tool-set, illustrator, inkscape, figma, boxy-svg, comparison, d34, d38, d39, d41, d42, d44]
status: draft
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-26T08:27:31Z" }
sources:
  - id: adobe-tools
    resource: https://helpx.adobe.com/illustrator/desktop/get-started/learn-the-basics/select-and-use-tools-in-the-toolbar.html
    title: "Adobe:Select and use tools in the Illustrator toolbar"
  - id: inkscape-glossary
    resource: https://wiki.inkscape.org/wiki/
    title: "Inkscape wiki:toolbox/glossary"
  - id: inkscape-wikibooks
    resource: https://en.wikibooks.org/wiki/A_Guide_to_Inkscape/Path_Drawing_Tools
    title: "Wikibooks:Inkscape path drawing tools (pencil/bezier/calligraphy/node)"
  - id: boxy-press
    resource: https://boxy-svg.com/press
    title: "Boxy SVG press(极简 UI,灵感来自 Inkscape/Sketch/Illustrator)"
  - id: vectr
    resource: https://vectr.com
    title: "Vectr(免费极简矢量编辑器)"
  - id: figma-dev
    resource: https://help.figma.com/hc/en-us/articles/360039956974-Explore-tools-in-the-toolbar
    title: "Figma:explore tools in the toolbar"
  - id: wiki-comparison
    resource: https://en.wikipedia.org/wiki/Comparison_of_vector_graphics_editors
    title: "Wikipedia:Comparison of vector graphics editors"
  - id: landscape-doc
    resource: /research/landscape-and-ai-era.zh-CN.md
    title: "本 bundle:动画软件全景调研(姊妹篇:动画工具概念清单)"
---

[English](vector-tools.md) | **简体中文**

# 主流矢量编辑器工具清单对比与最小工具集

> **v9.0 架构对齐与映射（2026-12-20）：** 下文外部矢量编辑器的工具事实清单持续有效；文内涉及的 Era 1 映射（`LineCore`、`macro.draw_shape`、`Gen`、`D34–D44`）统一由《**[技术白皮书 v9.0](../whitepaper-v9.zh-CN.md)**》替代：
> - **钢笔 / 铅笔 / 节点 / 裁刀工具** → `CurveComplex`（`Vertex`、静态正权 `CurveEdge`、原子共享边 `splitEdge`、原生 T/Y 节点）
> - **实时上色 / 填色 / 渐变 / 柔边画笔** → 共边半边 `Face` 零缝隙填色 + `BilateralColor` 单遍渐变笔刷与调和扩散曲线
> - **图层 / 剪切蒙版 / 混合模式** → 内禀无环 `SceneTree`、正交 `clipFace : Option FaceId` 与四态 `BlendMode`（`Normal | Multiply | Screen | Add`）
> - **网格变形 / 操控变形 / 变换面板** → 无形 `Matter`（`SkeletonMatter`/`SphereRigMatter`/`Stage3DMatter`）+ `Visualizable` 二维控制线 + 双向 `LawfulLens` + RK4 $SE(2)$ SVF `WarpDAG`

[landscape.md](landscape-and-ai-era.zh-CN.md)[^landscape-doc](动画软件)的姊妹篇:这里是**矢量编辑器**——各家装了什么工具、跨编辑器交集是什么、推导出的**最小工具集**与 mo2d 映射。调研日期 2026-11-22。[^wiki-comparison]

## 1. 逐编辑器清单

| 编辑器 | 工具数(约) | 工具(分组) |
|---|---|---|
| Illustrator(完整工具栏)[^adobe-tools] | ~35 | **选择**(选择 V · 直接选择 A · 组选择 · 画板 · 切片) · **绘制**(钢笔 P · 添加/删除/切换锚点 · 曲率 · 铅笔 N · 平滑 · 画笔 B · 宽度 Shift+W · 文字 T+7 变体 · 直线 · 弧线 · 螺旋 · 矩形网格 · 极坐标网格 · 矩形 M · 圆角矩形 · 椭圆 L · 多边形 · 星形 · 光晕) · **修改**(旋转 R · 镜像 O · 缩放 S · 倾斜 · 重塑 · 自由变换 E · 混合 W · 图表 J · 吸管 I · 测量 · 网格 U · 渐变 G · 橡皮 Shift+E · 剪刀 C · 刻刀) · **导航**(抓手 H · 缩放 Z) · 绘制模式(正常/后方/内部) |
| Inkscape[^inkscape-glossary][^inkscape-wikibooks] | ~22 | 选择器 S · 节点 N · 微调 W · 喷涂 A · 测量 M · 缩放 Z · 矩形 R · 3D 盒 · 椭圆 E · 星形 * · 螺旋 I · 铅笔 P · 贝塞尔笔 B · 书法 C · 橡皮 E · 油漆桶 U · 文字 T · 连接器 O · 渐变 G · 网格 · 取色 D · 对话框 |
| Affinity Designer / CorelDRAW | 各 ~25 | 移动 · 节点 · 钢笔/铅笔/画笔 · 形状生成器 · 框架/美术文本 · 渐变 · 透明度 · 填充 · 取色器 · 矢量裁剪 · 圆角 · 点变换 · 测量/标注 · 艺术笔 · 涂抹/扭曲/吸引/排斥 · 擦除/虚拟段删除 · 自由变换 · 缩放/视图(Corel 另有:多段绘制、B 样条、三点曲线、标注、连接器) |
| Figma[^figma-dev] | ~10 | 移动 V · 框架 F · 区域形状(矩形 R/椭圆 O/直线 L/多边形) · 钢笔 P · 铅笔 B · 文字 T · 评论 C · 抓手 H · 缩放 K + **矢量网络**(独有)、组件/自动布局(面板层) |
| Boxy SVG(极简派)[^boxy-press] | ~14 工具+6 面板 | 选择 · 节点 · 铅笔 · 钢笔 · **14 种参数形状**(矩形 · 圆 · 椭圆 · 环 · 扇形 · 弓形 · 三角 · n 边形 · 星 · 齿轮 · 箭头 · 十字 · 直线 · 折线) · 文字 · 渐变 · 取色 · 缩放/平移;面板:填充描边 · 合成(层) · 排列(对齐/变换/次序) · 排版 · 视图 |
| Vectr(极简派)[^vectr] | ~8 | 移动 · 路径(钢笔/铅笔) · 矩形/椭圆/直线 · 文字 · 背景 · 页面 |

## 2. 交集——每个编辑器都装的

| # | 不变量 | 说明 |
|---|---|---|
| 1 | **选择/移动**(含多选、组选) | 根交互 |
| 2 | **节点/直接编辑**(锚点、句柄) | 编辑曲线结构 |
| 3 | **画线**(钢笔/贝塞尔/铅笔——自由或精确) | 创建任意曲线 |
| 4 | **参数形状**(矩形 · 椭圆 · 直线 · 多边形;多数含星形变体) | 快速结构化创建 |
| 5 | **文字** | 除纯游戏素材编辑器外人人都有 |
| 6 | **视口**(缩放/平移/抓手) | 导航(`camera` 参数 / 宿主视口) |
| 7 | **填充/描边**(绘制属性——面板+吸管) | 通用面板 |
| 8 | **层/对象树** | 通用面板 |
| 9 | **对齐/分布** | 近通用面板 |
| 10 | **撤销/重做/复制** | 通用命令,不算工具栏工具 |

其余全是分层,不是核心:
- **第二层(多数编辑器)**:专用变换工具(旋转/缩放/镜像/倾斜——别处是面板操作)、布尔/路径运算(并/差/交/排除)、渐变工具、平滑/雕刻(微调/涂抹/扭曲)、橡皮/剪刀/刻刀/裁剪、测量/标注、油漆桶、混合/插值、喷涂、连接器、书法。
- **专业/小众层**:网格(渐变网格)、图表工具、光晕、画板/切片管理、符号系统、透视网格、封套扭曲、3D 盒、宽度工具、重塑、绘制模式。

## 3. 最小工具集(推导)

**六个交互工具 + 四个面板 + 撤销。** 这就是能复现上述所有编辑器能力的最小集合——其余一切都是这些之上的宏或参数面板:

1. **选·移** ——选择、多选、移动、组选;
2. **节点编辑** ——加/移/删节点,拖句柄(曲线结构);
3. **画线** ——自由铅笔 + 精确钢笔(一个手势面,两档容差);
4. **形状** ——矩形 · 椭圆 · 直线 · 多边形(参数化,可调);
5. **文字** ——文本输入(转轮廓获得完全控制);
6. **视口** ——缩放/平移/抓手(`camera` 渲染参数 / 宿主导航);
7. **填充/描边面板** ——填充、描边、宽度、不透明度(面板+吸管=属性复制);
8. **层面板** ——对象树、排序、成组/解组;
9. **对齐面板** ——对齐/分布(+吸附);
10. **撤销(历史)** ——每个操作可逆。

> **mo2d 读法(2026-12-05 定案)**:所谓"四面板"是四组按需展开、用完即收的投影线
> ——图形画笔 / 层与归属 / 对齐与变换 / 时间与历史——舞台永久零常驻面板
> ([line-projection.md](../archive/ecs-v1/line-projection.md) §7)。

为什么这是"最小"(证据而非口味):Vectr 恰好只装这些并被宣传为最简编辑器;Boxy 只在其上加了参数形状广度;Illustrator 的 35 个工具全部可分解为这套之上的宏/参数手柄(宽度工具=可拖的描边宽手柄;旋转/缩放/镜像=变换手势;混合=插值实例;橡皮/剪刀=路径分割修剪;网格=结构化参数网格;吸管=样式复制;油漆桶=填充指派;符号喷枪=实例副本;画板/切片=文档导出管理)。

## 4. mo2d 映射——最小集住在哪里

| 最小工具 | mo2d 形态 | 状态 |
|---|---|---|
| 选·移 | 舞台直接操纵+`node.set`/群组变换盒 | ✅ A6/D8 |
| 节点编辑 | `node.set`(p/hi/ho)+段可见性 | ✅ |
| 画线 | 画线手势→`line.create`;舞台五操作 | ✅ A6 |
| 形状 | **D38/D39 L4 `macro.draw_shape`**（参数化基础图形——4 段 kappa 圆/椭圆、4/8 节点矩形/圆角矩形、正多边形、星形、网格——经幂等 `Upsert-by-deterministic-ID` 直接展开为可逐点寻址的原生 `LineCore + Paint + RenderNode`，动态尺寸可按需配 `Map { target, expr: PureExpr }`；**严禁**走 `Gen`，零烘焙即可单节点直接编辑并享受 `Map` SIMD/`--target wgsl` 并行加速；自由曲线走 `line.create`） | ✅ 自由 / 📋 L4 `macro.draw_shape` |
| 文字 | **D39 `GenKernel::TextOutline`**（全内核唯一允许消费 `AssetKind::Font` 的算子 + `TextSource` → 非寻址 `DerivedPaths` 轮廓流，由 `RenderContent::Derived` 整块消费或经 `GeomSource::Derived` 串入下游 `Gen`，需逐点编辑时走显式 L4 `Command` 烘焙进 `LineCore`；`TEXT_OUTLINE ∉ GenCapMask` 时 AOT 零链接字体解析器；D31/D33/D34/D39） | 📋 C-队列 |
| 视口 | `Render(doc, tick, camera)` 的显式 `camera` 参数(或相机控制线;无隐藏会话态) | ✅ |
| 填充/描边 | **D12/D30/D34/D36/D42/D44 图形画笔**:复合路径与镂空走 `RenderContent::Intervals`(或 `Derived`)内的有向 1D 曲线区间 `[(curve, from: u, to: u, dir: ±1)]` + `even-odd`/`non-zero` 环绕规则;填充/描边/L3 采样 1D 画笔剖面线(`width_profile`/`color_profile`,按 D44 归一化进度 `t ∈ [0, 1]` 线性映射至 `[u_min, u_max]` 采样)与 `FillSource::Gradient { kind, axis, ramp }`（`axis` 为 2 节点 `Manifold<Space, Vec3>`, `ramp` 为 `Manifold<Space, Color>`）及静止坐标投影 `FillSource::Media(AssetRef)` UV 住正交 `Paint` 组件，经显式 `PaintSource` 声明(`SelfPaint` 要求挂载 `(self, Paint)`、`Shared(EntityId)` 或 `ClipOnly`),`transform`/`opacity`/`blend` 住 `RenderNode`,暴露 0D 端口 + 按维度适配的 0D/1D/2D 原语;v1 `style.set` 实时更新共享 `Paint`(`style.apply` 在 v2/ECS 退役)。*已落地 B2 仍写线 fill/stroke 角色——一次重构*([relations.md](../archive/ecs-v1/relations.md) §1.0.1) | ✅ B2(as-built)/D12/D30/D34/D36/D42/D44 目标 |
| 裁剪/蒙版 | **`RenderNode`**(D24/D30/D34)直接持有的正交字段 **`clip: Option<EntityId>`**,外加几何遮罩图元(`RenderContent::Intervals`/`Derived`)上显式声明的 **`PaintSource::ClipOnly`**(废除缺省 `Paint` 隐式变遮罩的幽灵语义,直接对应 SVG `clip-path="..."`,消除包一层 `Group` 作用域) | 📋 D12/D24/D30/D34 切片 |
| 层 | `RenderNode` 正交和类型渲染树(D41 含正交 `transform: Transform`,`RenderContent::Scope { children }` 严格分离纯容器与绘制叶节点、`order`、`clip`、`visible`、`opacity`、`blend`;带背景框容器由 `Scope` + 首子节点 `Intervals` + `Map { target: (scope_id, RenderNode, transform), expr: box_xform(rest_box, curr_box) }` 组合实现,D24/D34/D36/D38/D41;v1:B4 `group` 关系) | ✅ B4 / 📋 `clip` / D34 / D41 |
| 对齐 | 确定性几何运算(AI/命令层) | 部分(命令层) |
| 撤销 | 命令流逆命令 + 通用原子事务信封 `tx { intent, cmds }`(每个操作可逆) | ✅ A4 / 📋 `tx` |
| **布尔运算** | 非破坏性 **D39 `GenKernel::Bool2D`**(`op: union\|subtract\|intersect\|xor`、`subjects`/`clips: Vec<GeomSource>`、`fill_rule`，严格锁定局部 2D XY 平面 → 非寻址 `DerivedPaths`，由 `RenderContent::Derived` 整块消费或串入下游 `Gen`，显式 L4 `Command` 烘焙进 `LineCore`；`BOOL_2D ∉ GenCapMask` 时 AOT 彻底剔除多边形裁剪库；D31/D33/D34/D37/D39)——确定性 2D 求交可复用 `hull.rs` 算法先例 | 📋 候选(可复用 hull 先例) |
| 渐变工具 | `Paint` `FillSource::Gradient { kind, axis, ramp }` L3 采样色带（`axis`: 2 节点 `Manifold<Space, Vec3>`, `ramp`: `Manifold<Space, Color>`, D36/D44；v1: B3 gradient 关系） | ✅ |
| 平滑/雕刻 | sim 关系+微调即 sim(有机变形=动态关系) | ✅ 机制(B6)/糖待 |
| 橡皮/剪刀 | `knot.upsert`/`knot.delete` + 有向曲线区间拆分 = 命令宏 | ✅ 原语级 |
| 混合 | L4 创作期重拓扑/放样命令（产出原生 `LineCore` 实体）或 `Map` `PureExpr` 插值——绝不塞入每帧求值的 L2 `Gen`（D39） | 📋 |
| 测量/标注 | 测量=线几何查询(命令),标注=文字+线关系 | 📋 |
| 画笔/书法 | brush(B2) + 压力 + `Paint` 上 L3 采样的 1D `width_profile`/`color_profile` 控制线（按 D44 归一化进度 `t ∈ [0, 1]` 线性映射至 `[u_min, u_max]` 采样, D36/D44）；非破坏性描边/轮廓展开（尖角斜接截断、自交清理、内外环分裂，同样经归一化 `t ∈ [0, 1] → [u_min, u_max]` 查表 `width_profile`）走 **D39 `GenKernel::Offset2D`**（`OFFSET_2D ∉ GenCapMask` 时 AOT 彻底剔除） | ✅ B2 + 1D 剖面 / 📋 `Offset2D` |

**读表**:最小集约 90% 映射到已落地原语。参数化基础图形（圆/椭圆、矩形/圆角矩形、正多边形、星形、网格）经 L4 `macro.draw_shape` 直接展开为可逐点寻址的原生 `LineCore`（D38/D39，零烘焙门槛）。其余四项真正的 2D 刚需缺口——**复合路径与镂空**(D12 有向区间 + 环绕规则)、**裁剪/蒙版**(`clip: Option<EntityId>`)、**非破坏性 2D 布尔运算**(`GenKernel::Bool2D`)、**文字→轮廓 / 描边偏置展开**(`GenKernel::TextOutline` / `GenKernel::Offset2D`,D39)——全部在不新增任何几何容器或层类型的前提下收口([relations.md](../archive/ecs-v1/relations.md) §1 与 §3)。

## 5. 来源

合并自 2026-11-22 调研。Adobe 工具栏参考、Inkscape glossary/Wikibooks、Boxy SVG press、Vectr、Figma 工具栏帮助、Wikipedia 对比——见 frontmatter `sources`。动画软件姊妹调研在 [landscape.md](landscape-and-ai-era.zh-CN.md)。
