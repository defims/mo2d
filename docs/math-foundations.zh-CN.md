---
type: Design Document
title: "数学基础：从参数化一维流形、算子余代数到双向透镜的五大公理"
description: mo2d 架构的第一性原理数学推导——以范畴论参数化一维流形与纯态射有向无环图（DAG）/ 余代数（Coalgebra）为数学内核，通过五大公理推导自举 ECS 本体论、空间/材质/拓扑序正交分解、闭合算子代数（`Map`/`Gen`/`Solve`/`Fold` + 观测函子 `Slice`）、人机双向透镜对偶（衔接一般微分雅可比直觉与 D43/D46 规范仿射收口）以及四层严格单向归约闭环。
tags: [mathematics, first-principles, manifold, coalgebra, category-theory, bidirectional-lens, ecs, d14, d15, d19, d30, d34, d35, d36, d37, d38, d39, d40, d41, d42, d43, d44, d45, d46]
status: draft
generated: { by: zcode-agent/gemini-4-hydrogen, at: "2026-12-16T08:02:38Z" }
sources:
  - id: decisions-doc
    resource: /decisions.zh-CN.md
    title: "本 bundle：架构决策注册表（D1–D46）"
  - id: kernel-spec-doc
    resource: /kernel-spec.zh-CN.md
    title: "本 bundle：mo2d 内核规范（D1–D46）"
  - id: vision-doc
    resource: /vision.zh-CN.md
    title: "本 bundle：愿景（自举 ECS 真值，2D 线可视化）"
  - id: line-model-doc
    resource: /line-model.zh-CN.md
    title: "本 bundle：万物皆线"
  - id: line-projection-doc
    resource: /line-projection.zh-CN.md
    title: "本 bundle：1D 流形与双向透镜"
  - id: relations-doc
    resource: /relations.zh-CN.md
    title: "本 bundle：RenderNode、Paint 与计算算子"
  - id: ai-interaction-doc
    resource: /ai-interaction.zh-CN.md
    title: "本 bundle：AI 原生交互"
  - id: architecture-doc
    resource: /architecture.zh-CN.md
    title: "本 bundle：架构草案"
  - id: lines-doc
    resource: /lines.zh-CN.md
    title: "本 bundle：万物皆线之时空生流专题"
---

[English](math-foundations.md) | **简体中文**

# 数学基础：从参数化一维流形、算子余代数到双向透镜的五大公理

> **文档定位**：本文是解释 mo2d 冻结内核（[kernel-spec.md](kernel-spec.zh-CN.md)[^kernel-spec-doc]、[decisions.md](decisions.zh-CN.md) D1–D46[^decisions-doc]）何以收敛为当前极简形态的第一性原理数学推导。针对早期理论直觉在工程冻结期做出的精确收口（具体为 D37 深度/叠放次序等价实现、D42 独立 `EventLog`、D45 `Solve.targets` 单写者收口及 D43/D46 规范仿射透镜边界），本文同时阐明一般数学原理与 D1–D46 唯一规范真值之间的严格对应关系，确保全库零分裂。

传统 2D 引擎之所以在 AI 交互与架构演进上步履维艰，是因为它们把**视觉对象（图层、骨骼、时间轴 UI、控制器 Gizmo）**硬编码成了彼此割裂的底层数据结构。从第一性原理出发，mo2d 以**范畴论中的参数化一维流形（Parametric 1-Manifold）与纯态射有向无环图（DAG）/ 余代数（Coalgebra）**为唯一数学内核：

- 将底层**真值**收敛为极简的正交 ECS 关系代数（服务 AI 的离散符号推理）；
- 将面向**人的界面**定义为该代数向一维参数曲线空间 $\gamma: I \to \mathcal{M}$ 的全纯切片投影（服务人的连续空间直觉）；
- 通过**双向透镜（Bidirectional Lens）**闭合人机双向同构读写。

整套引擎严格从以下**五个数学公理**逐层推导落地。

---

## 一、本体论公理：自举 ECS 与“一切皆一维流形”

如果*"一切皆实体，实体皆可可视化，一切皆线"*[^vision-doc]，那么在数学上，系统内绝不能存在**不可见的黑盒配置**或**特权 UI 对象**。

### 1.1 自举关系代数（Bootstrapped ECS）

- **唯一状态空间**：宇宙的唯一状态空间是有限实体集合 $E$ 上的稀疏组件张量：
  $$\mathcal{W} = \prod_{k} \bigl(E \rightharpoonup C_k\bigr)$$
- **自举性（D13 / D19）**：组件 Schema、算子契约（`mo2d/component/*`、`mo2d/operator/*`、`mo2d/macro/*`）、乃至编辑器自身的视口相机与辅助线，全部处于同一可查询实体集合 $E$ 内（内建元数据以 D19 静态 Schema 零实体只读视图暴露，用户/AI 扩展作为可变实体持久化）[^architecture-doc][^decisions-doc]；仅 Tick 时钟、SoA 存储、DAG 调度、命令分发、编解码与光栅化等最小原生种子永不自举。AI 读取工程无需解析复杂的类继承树，只需查询扁平关系表。

### 1.2 几何公理：一切皆参数曲线（1-Manifold）

- **什么是“线”？** 数学上最干净的定义是分段光滑紧致一维流形：
  $$\gamma : I \longrightarrow \mathcal{M}$$
  对应归一参数 $t \in [0, 1]$，真值层在每条流形上持有严格单调的离散整数参数主键 `u: i64`（`Time` 域即 `u = tick`，`Space` 域为 $k \cdot 2^{32}$ 中点二分坐标，D7/D18/D22/D25）[^line-model-doc]，并在 L3 连续剖面采样期线性归一化映射 $t \in [0, 1] \mapsto u = \operatorname{lerp}(u_{\min}, u_{\max}, t)$（D44）。
- **空间中的线**：当目标流形取 $\mathcal{M} = \mathbb{R}^3$（统一承载平面 $\mathbb{R}^2$ 与 2.5D 深度 $\mathbb{R}^2 \times \mathbb{R}_z$，D42/D44 彻底零 `Vec2` 特例）时，$\gamma(s)$ 即画面轮廓、笔刷脊线、平面变形晶格（$z = 0$）或骨骼中轴。**面（Region）**不是新原语，而是闭合曲线链（1-Cycle，$\partial \Gamma = 0$ 或有向流形区间 `RenderContent::Intervals`）通过绕数规则（`even-odd` / `non-zero`，D12/D34）围出的拓扑内部。
- **时间与控制中的线**：当定义域为时间 $t \in \mathbb{R}$（`Time`）时，关键帧曲线 $f: \mathbb{R}_t \to T$（$T \in \{\text{Vec3}, \text{Scalar}, \text{Color}\}$）本质上同样是一维流形（`Time` 与标量/颜色域持 `ChannelKernel::{Step, Linear, EaseBezier}`，而空间曲线 `Manifold<Space, Vec3>` 仅持 `CurveKernel::{Linear, CubicBezierSpace}` 并类型层禁止 `Step` 瞬跳，D44）。缓动包络、笔刷宽度剖面（`width_profile`）、颜色剖面（`color_profile`）与渐变色带（`ramp`），全都是不同值域上的一维流形。
- **离散输入边界（D42）**：离散交互事件（点击、宿主输入、异步外部信号）无连续插值核，因此在 D42 下从 `LineCore` 剥离为可逆只追加 **`EventLog = [(tick: i64, seq: u32, Event)]`**，在视图层只读投影为手势阶跃泳道（`gesture/<target>`）[^kernel-spec-doc]。
- **推论**：只要引擎具备一套渲染与编辑一维流形 $\gamma$ 的通用机制，几何轮廓、运动轨迹、时间轴曲线、渐变剖面与变形晶格就天然共享**同一套**“线”的可视化与交互原语。

---

## 二、空间与渲染公理：几何、材质与拓扑序的正交分解

为彻底杜绝组件膨胀与多态分支污染，实体在空间中的存在按数学职责严格正交拆分为三原色般的三个最小基底组件（严格对应 **D16/D30/D34/D41/D44 下的 `LineCore`、`Paint`、`RenderNode` 三核心组件**）[^relations-doc][^kernel-spec-doc]：

| 正交维度 | 数学本质 | 规范 ECS 落地与职责边界 | 为什么这样切分？ |
|---|---|---|---|
| **1. 源流形（`LineCore`）** | 分段连续映射 $\Gamma: \bigsqcup I_i \to T$，$T \in \{\text{Vec3}, \text{Scalar}, \text{Color}\}$ | 仅表达纯几何拓扑与节点参数（`Space/Vec3` 持 `CurveKernel`；`Time` 或 `Space/(Scalar\|Color)` 持 `ChannelKernel`），不含任何颜色、可见性或层级（D22/D26/D42/D44）。 | 同一几何流形可被多个渲染节点复用，分别充当描边、遮罩、运动路径、包络剖面或约束对象。 |
| **2. 场采样材质（`Paint`）** | 纤维丛截面 / 标量与颜色场 $P: [0,1]_s \times \mathbb{R}^2 \to \text{Color} \times \mathbb{R}_w$ | 持有纯色/媒体填充、L3 归一化 $[0, 1] \to [u_{\min}, u_{\max}]$ 采样的 1D 剖面（`width_profile`/`color_profile`）、`FillSource::Gradient { kind, axis, ramp }`（`axis` 为 2 节点 `Manifold<Space, Vec3>`，`ramp` 为 `Manifold<Space, Color>`）及静止坐标 `Media` UV；经 `PaintSource ∈ {SelfPaint, Shared(EntityId), ClipOnly}` 绑定并仅在 L3 光栅化阶段求值（D27/D30/D34/D36/D42/D44）。 | 把“渲染期视觉修饰”彻底从逻辑变换 DAG 中剥离（`inval.rs` 仅维护 `LineCore → RenderNode` 标脏边），避免材质参数污染几何求值。 |
| **3. 合成拓扑节点（`RenderNode`）** | 仿射坐标架 + 偏序树与混合代数 $(z, \text{order}) \in \mathbb{R} \times \mathbb{Z}$ | 正交和类型，持有仿射坐标系 `transform: Transform`（$M_{\text{world}} = M_{\text{parent}} \cdot M_{\text{local}}$，D41）、公共合成字段（`order`/`clip`/`visible`/`opacity`/`blend`）与互斥内容 `RenderContent ∈ {Scope, Intervals, Derived}`（D34）。 | 以 $O(1)$ 隔离刚性/仿射子树变换，并用 $(z, \text{order})$ 严格正交化物理深度遮挡（$z$）与 2D 画家叠放序（$\text{order}$）。 |

> **字典序 $(z, \text{order})$ 的硬件等价实现（D37）**：在不透明图元上，渲染管线按本地 `RenderNode.order` 确定性前序遍历提交，并固定使用 **`DepthFunc::LessEqual`（`<=`）**——**零额外运行时排序键、零 `is_3d`/`depthMode` 模式开关**：当 $z_1 \neq z_2$ 时物理深度 $z$ 主导遮挡；当 $z_1 = z_2$（纯 2D 或 2.5D 共面）时 `<=` 允许前序靠后的更大 `order` 自然覆盖，确定性根治 Z-fighting。任意非默认 `Scope`（`opacity < 1.0`、`blend ≠ Normal` 或 `clip.is_some()`）自动形成对齐 W3C Stacking Context 的离屏拍平屏障[^decisions-doc][^kernel-spec-doc]。

---

## 三、动力学公理：用最小算子完备集 + 观测函子统一动画、骨骼、布尔与物理

所有动态语义（时间推进、包围盒绑定、骨骼蒙皮、路径布尔、物理约束与交互模拟）绝不各自发明专用系统，而是在实体关系图 $G = (E, R)$ 上收敛为**最小闭合四算子代数**配合**纯观测切片函子（`Slice`）**（D15/D23/D31/D35/D36/D39/D45）[^relations-doc][^lines-doc]：

1. **纯态射求值（`Map` / `PureExpr` —— DAG 内的无状态函子）**（D20/D36/D41/D42）：
   - *形式*：$y = F(x_1, \dots, x_n)$，无历史记忆、保拓扑、构成严格有向无环图（DAG）。
   - *覆盖*：全部统一为单一无权限 `PureExpr` AST 与 **3 个不可约内置原语**——时间/查找表采样 `sample(M, u)`、仿射盒变换 `box_xform(rest_box, curr_box) -> Transform`、以及线性混合蒙皮 `lbs_deform(rest_bones, curr_bones, falloff, pos)`（可完全内联至 SIMD 与 AOT `--target wgsl`）。同一时刻输入相同，输出严格唯一。
2. **1-Chain 拓扑构造算子（`Gen { kind: GenKernel }`）**（D31/D33/D37/D39/D44）：
   - *形式*：$\Gamma_{\text{out}} = \mathcal{G}(\Gamma_1, \Gamma_2, \dots) \to \text{DerivedPaths}$（锁定于 `RenderNode.transform` 之前的局部 2D XY 平面，发射非寻址派生几何流）。
   - *覆盖*：闭合收敛为 **3 个不可约 2D 拓扑核**——平面排列与 2D 布尔 `Bool2D`、轮廓偏移与描边展开 `Offset2D`、以及唯一允许消费 `Font` 的 `TextOutline`，并支持编译期 `GenCapMask` AOT 死核静态树摇（参数化基础图形留在 L4 `macro.draw_shape` 直接展开为可寻址原生 `LineCore`，D38/D39）。
3. **帧内几何不动点投影（`Solve`）**（D15/D23/D37/D45）：
   - *形式*：$x_{k+1} = \operatorname{Proj}(x_k)$，原生 `Vec3` 迭代不动点投影 `LineCore.pos = Solve(rest_geometry, targets, pins, limits)`。
   - *覆盖*：处理静止段长、转角限位、三档柔度 `Pin < Driven < Free` 与双向重合共享；上游位置驱动写入显式 `Solve.targets` 槽位，使 **`Solve` 成为受约束 `LineCore.pos` 的唯一独占写者**（实现 D23 单写者 100% 零例外，D45）。
4. **因果状态余代数（`Fold` —— 时序状态机与常微分方程积分器）**（D21/D35/D42）：
   - *形式*：$(\sigma_{t+\Delta t}, \text{Effects}[]) = \Phi(\sigma_t, u_t, \Delta t)$。引入按实体分片的局部状态槽（`CausalStore = BTreeMap<EntityId, SigmaSlot>`），将历史记忆与外部副作用意图（`Effects[]`）严格囚禁在消费 `EventLog` 的因果步进阶段。
   - *覆盖*：正交拆分为处理稀疏交互状态机（唯一 `Effects[]` 出口与 2D 投影平面 `overlap`）的 **`FoldKernel::Discrete`**，与以固定 240 Hz 辛网格积分弹簧/软体物理及粒子池（`ParticlePool`）的 **`FoldKernel::Integrate`**。
5. **帧切片投影（`Slice` —— 纯观测函子 $\pi_t$）**（D35，[lines.md](lines.zh-CN.md)[^lines-doc]）：
   - *形式*：$\pi_t : (\text{Doc}, \text{CausalStore}_t, t, \text{Cone}(Q)) \to \text{Scene}_{2D}$，构成运行时总等式 $\text{Frame}(t) = \text{Slice}(\text{doc}, \text{Fold}(0 \to t), t, \text{All})$。
   - *职责*：在观测时刻 $t$ 复合于 `Fold` 之后（`Slice ∘ Fold`），按依赖锥 $\text{Cone}(Q)$ 求值 DAG 并将数值态 `ParticlePool` 惰性物化为可渲染 `DerivedPaths`，步进期零中间几何分配。

**架构收益**：四个计算算子（`Map`、`Gen`、`Solve`、`Fold`）加观测函子 `Slice` 构成了“无状态映射 + 2D 拓扑构造 + 帧内约束求解 + 因果时序演化 + 帧切片投影”的完备正交基，无需任何第 5 个特例引擎子系统即可表达完整 2D 引擎的全部动态语义。

---

## 四、人机对偶公理：双向透镜（Bidirectional Lens）与代数规范化

这是“人与 AI 同为一等用户”最核心的数学桥梁[^ai-interaction-doc][^line-projection-doc]：

- **AI 视角（代数侧）**：偏爱离散、精确、无歧义的声明式事务与语义组合（读写 ECS 组件、构造 `PureExpr` AST、调用编译期展开的语义宏）。
- **人视角（几何侧）**：偏爱在 2D 画布上直接拖拽一条线、一个控制点或一条轨迹。

为保证人拖拽画布写回底层 ECS 真值时不破坏 AI 写好的表达式结构并严格满足 **Lens 定律（`Get-Put` / `Put-Get` 同构）**：

### 4.1 正向投影（`Get` / 源流形本体投影，D40 / D43 / D46）

编辑器不靠脆弱的外层 AST 语法模板匹配决定绘制什么控制手柄，而是直接静态追踪 `PureExpr` 的**源流形读集与内置原语引用**（`Sample` / `BoxXform` / `LbsDeform`）。只要目标表达式读取了某条时间轨道 $M_t$、变换框 `curr_box` 或骨架 `curr_bones`，透镜就无条件把**源流形本身**投影为舞台 2D 辅助线。无论 AI 在外层包了多少层代数复合，控制线永不丢失。

### 4.2 逆向写回（`Put`）：一般微分雅可比原理与规范仿射收口

- **一般微分几何直觉（D40 原型）**：当人在画布上将目标点拖拽位移 $\Delta \mathbf{p} \in \mathbb{R}^2$ 时，在当前求值点对源参数 $\theta$ 注入前向对偶数（$\theta + \epsilon I$），一次前向求值即可算出局部雅可比矩阵 $J = \frac{\partial \mathbf{p}}{\partial \theta}$，并通过伪逆或阻尼最小二乘（Levenberg-Marquardt）$\Delta \theta = J^\dagger \Delta \mathbf{p}$ 反解增量 $\theta \leftarrow \theta + \Delta \theta$；当 $\det(J^T J) \to 0$（奇异点）时退化为只读锁定提示。
- **工程规范边界（D43 / D46 冻结收口）**：为彻底防止运行时非线性切向步进产生累积漂移、防止多源歧义启发式、并阻断 L1/L4 膨胀成通用符号计算器（CAS），mo2d 现行规范（D43/D46）将生产期 L4 逆向写回严格封顶于**有限规范仿射结构范式**：经 L1 规范化并冻结当前 `tick` 非可写子表达式后，L4 仅对唯一可写 `sample(M, u)` 的 $y = s$ 或顶层仿射 $y = a \cdot s + b$（$|a| > \varepsilon$，$a$ 与 $b$ 内零含其余可写 `Sample`）执行精确闭式反演 $s' = (y' - b)/a$，通过普通 L4 命令（`knot.upsert`，D32）零漂移落盘；凡范式外的任意非线性、多源耦合或奇异（$|a| \le \varepsilon$）端口一律确定性锁定为 **只读态 + 跳转连线**，直指上游源流形本体透镜[^kernel-spec-doc][^line-projection-doc]。

### 4.3 代数规范化（D40）

无论人拖拽产生增量命令，还是 AI 提交批量语义事务，`Map { target, expr }` 在入库校验与 AOT 降维前均经过幂等无损代数化简与常量折叠（如 $1.0 \cdot x \to x$、$x + 0.0 \to x$、$\operatorname{lerp}(a, b, 0.0) \to a$），确保底层 ECS 真值与目标码始终处于最简范式，不会因人机交替编辑堆积冗余节点。

---

## 五、整体分层闭环：四层严格单向归约

将上述数学推导落地为软件分层，整套引擎呈严格单向编译与双向同构投影闭环（D17/D32/D38/D40/D46）[^architecture-doc]：

$$\text{L4 语义意图/编译期宏（AI 友好）}\xrightarrow{\text{纯函数展开 (tx)}}\text{L1 事务代数}\Longleftrightarrow \text{L0 自举 ECS 真值}\xLeftrightarrow[\text{Put: 规范仿射 } / \text{ 只读+跳转连线}]{\text{Get: 流形切片 }\pi_t\text{（`lens\_mask`）}}\text{2D 线可视化画布（人友好）}$$

- **零双份真值（D17 / D32 / D38）**：L4 编译期宏只展开不落盘，进入 L1 前自我湮灭；UI Gizmo 与双向透镜只在 `lens_mask` 显式开启时瞬态投影，永不落盘。`.mo2d` 持久化文件中只保存纯净的 L0 ECS 真值、`EventLog` 与 `AssetRef`。
- **静态可验证性（D19 / D33）**：由于从 L0 真值到画布切片 $\pi_t$ 是纯数学函数，AI 不仅能修改状态，还能直接通过 `Query ECS` 与 `Slice` 几何拓扑指标（交点、包围盒、绕数覆盖、曲线采样）执行确定性自检，无需单纯依赖截图与多模态猜测。

---

## 六、核心概念速览

- **参数流形（Parametric 1-Manifold）**：将几何轮廓、运动轨迹、时间关键帧曲线、笔刷宽度包络与渐变色带统一抽象为 $\gamma: I \to \mathcal{M}$，为“一切皆线”提供严格的拓扑与微分几何基础。
- **空间/渲染正交三基底（`LineCore` / `Paint` / `RenderNode`）**：严格隔离纯几何拓扑、L3 场采样样式与仿射/`(z, order)` 合成树，使逻辑 DAG 零渲染噪音污染。
- **闭合算子代数 + `Slice` 余代数**：分别封装无记忆纯态射（`Map`）、2D 1-Chain 构造（`Gen`）、几何不动点投影（`Solve`）、因果状态演化（`Fold`）与纯观测切片（$\pi_t$），兼顾时间确定性回放与连续物理交互。
- **双向透镜（本体投影与规范仿射写回）**：结合静态读集驱动的 `Get` 本体投影与严格收口的 `Put` 仿射反演（$s' = (y' - b)/a$）及只读跳转锁定，保证人机交替编辑永不破坏表达式结构。

---

### 延伸推演候选（非规范化技术专题）

若后续需要进一步展开子系统数学细节，可沿以下三个方向独立深化（均不改动既有冻结内核原语）：
1. *1-Chain 拓扑与 2D 布尔代数*：`GenKernel::Bool2D` / `Offset2D` 如何基于绕数与平面排列严格统一线与面。
2. *对偶数雅可比与约束求解的几何边界*：阻尼最小二乘 $\Delta \theta = J^\dagger \Delta \mathbf{p}$、`Solve.targets` 不动点约束以及 D46 规范仿射边界之间的形式化关系。
3. *自举 ECS 的最小公理 Schema*：生成 `mo2d/component/*`、`mo2d/operator/*` 与 `mo2d/macro/*` 所需的最简 Rust/ECS 类型闭环。
