---
type: Design Document
title: "数学基础：从参数化一维流形、算子余代数到双向透镜的五大原子公理"
description: mo2d 架构的第一性原理数学推导——以范畴论参数化一维流形与纯态射有向无环图（DAG）/ 余代数（Coalgebra）为数学内核，收口为五条互不重叠的原子公理（自举反身图真值、一维流形“一切皆线”、`LineCore`/`Paint`/`RenderNode` 正交分解、闭合算子代数 `Map`/`Gen`/`Solve`/`Fold` + `Slice` 与人机共轭双向透镜对偶）以及由此导出的 `L0`–`L4` 闭环分层栈（`L0` 真值、`L1/L2` 纯计算与演化、`L3` 光栅合成、`L4` 人机共轭接口）。
tags: [mathematics, first-principles, manifold, coalgebra, category-theory, bidirectional-lens, ecs, d14, d15, d19, d30, d34, d35, d36, d37, d38, d39, d40, d41, d42, d43, d44, d45, d46]
status: draft
generated: { by: zcode-agent/gemini-4-hydrogen, at: "2026-12-16T12:05:57Z" }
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

# 数学基础：从参数化一维流形、算子余代数到双向透镜的五大原子公理

> **文档定位**：本文是解释 mo2d 冻结内核（[kernel-spec.md](kernel-spec.zh-CN.md)[^kernel-spec-doc]、[decisions.md](decisions.zh-CN.md) D1–D46[^decisions-doc]）何以收敛为当前极简形态的第一性原理数学推导。针对早期理论直觉在工程冻结期做出的精确收口（具体为 D37 深度/叠放次序等价实现、D42 独立 `EventLog`、D45 `Solve.targets` 单写者收口及 D43/D46 规范仿射透镜边界），本文同时阐明一般数学原理与 D1–D46 唯一规范真值之间的严格对应关系，确保全库零分裂。

传统 2D 引擎之所以在 AI 交互与架构演进上步履维艰，是因为它们把**视觉对象（图层、骨骼、时间轴 UI、控制器 Gizmo）**硬编码成了彼此割裂的底层数据结构。从第一性原理出发，mo2d 以**范畴论中的参数化一维流形（Parametric 1-Manifold）与纯态射有向无环图（DAG）/ 余代数（Coalgebra）**为唯一数学内核：

- 将底层**真值**收敛为极简的正交 ECS 关系代数（服务 AI 的离散符号推理）；
- 将面向**人的界面**定义为该代数向一维参数曲线空间 $\gamma: I \to T$ 的投影（服务人的连续空间直觉）；
- 通过**双向透镜（Bidirectional Lens）**闭合人机双向同构读写。

整套引擎严格收敛为以下**五个互不重叠的原子数学公理**（公理一至五），并由此直接导出 **`L0`–`L4` 闭环分层架构**（第六章）。

---

## 一、公理一：自举真值公理（Bootstrapped ECS as a Reflexive Graph）

如果*"一切皆实体，实体皆可可视化，一切皆线"*[^vision-doc]，引擎内就不允许存在特设（ad-hoc）的对象类型、不可见黑盒配置或特权 UI 对象：

- **闭合唯一真值状态空间（$\mathcal{W}$）**：在任意时刻，文档的完整持久化真值状态是定义在静态闭合实体集 $E \subset \mathbb{N}$（`EntityId`，内含唯一区分出的根实体 $e_{\text{root}} \in E$）上的单一有限有向超图 / 稀疏组件张量：
  $$\mathcal{W} = \bigl(E,\; C_{\text{core}},\; C_{\text{op}},\; C_{\text{root}}\bigr) = \Bigl(\prod_{k \in \mathcal{K}_{\text{core}}} (E \rightharpoonup V_k)\Bigr) \times \Bigl(\prod_{m \in \mathcal{K}_{\text{op}}} (E \rightharpoonup O_m)\Bigr) \times \Bigl(\{e_{\text{root}}\} \rightharpoonup C_{\text{root}}\Bigr)$$
  其中：
  - $C_{\text{core}}$ 覆盖 **3 个正交核心组件** $\mathcal{K}_{\text{core}} = \{\text{LineCore}, \text{RenderNode}, \text{Paint}\}$；
  - $C_{\text{op}}$ 覆盖挂载在算子实体上的 **4 个计算算子组件** $\mathcal{K}_{\text{op}} = \{\text{Map}, \text{Gen}, \text{Solve}, \text{Fold}\}$；
  - $C_{\text{root}} : \{e_{\text{root}}\} \rightharpoonup (\text{DocMeta} \times \text{EventLog})$ 将文档级元数据与 D42 的只追加可逆离散事件幺半群 $\text{EventLog} = [(\text{tick}: \mathbb{Z}, \text{seq}: \mathbb{N}, \text{Event})]$ **严格锚定在根实体 $e_{\text{root}} \in E$ 的特化代数组件上**（仅从 `LineCore` 中剥离以保证 `LineCore` 拥有严格唯一 $u$ 与连续插值核，绝不游离于 $\mathcal{W}$ 之外成为无根全局数组）。
- **外部边界与运行时派生纤维的本体论闭合**：系统不存在游离于 $\mathcal{W}$ 之外的特设全局状态表：
  1. **只读不可变外部预言机（`AssetRef` 对应的 $\mathcal{B}$）**：外部或 `--BLOBS--` 媒体、字体与音频二进制载荷构成**无状态、只读的内容寻址常数环境预言机** $\mathcal{B} : \text{AssetRef} \rightharpoonup \text{Payload}_{\text{kind}}$；而在 $\mathcal{W}$ 内部，`AssetRef { uri, kind }` 仅是 $V_k$ / $O_m$（`Paint`、`GenKernel::TextOutline`、`Fold`/`Map`）中的类型化不可变句柄值，并非第二套可变状态库。
  2. **派生运行时因果纤维与瞬态输出像（$\mathcal{C}_t, \mathcal{D}_t$）**：`CausalStore` 与 `DerivedPaths` 均非独立于 $\mathcal{W}$ 的平行真值。在观测时刻 $t$，总运行时求值签名严格闭合为 $(\mathcal{W}, \mathcal{B}, t)$ 的纯确定性函数：
     $$\mathcal{S}_{\text{eval}}(t) = (\mathcal{W},\; \mathcal{C}_t,\; \mathcal{D}_t), \qquad \mathcal{C}_t = \operatorname{Fold}(0 \to t)(\mathcal{W}, \mathcal{B}), \qquad \mathcal{D}_t = \operatorname{Slice}(\mathcal{W}, \mathcal{C}_t, \mathcal{B}, t)$$
     其中 **`CausalStore`** $\mathcal{C}_t : E_{\text{Fold}} \to \text{SigmaSlot}$ 是严格以现有 `Fold` 实体子集 $E_{\text{Fold}} \subseteq E$ 为索引的**派生按实体运行时因果纤维**（消费 $C_{\text{EventLog}}(e_{\text{root}})$），而 **`DerivedPaths`** $\mathcal{D}_t : E_{\text{prod}} \to \text{DerivedPaths}$ 是以生产者实体 $E_{\text{prod}} \subseteq E$ 为索引的**瞬态非寻址求值输出像**（帧光栅化后即弃，除非经 L4 `Command` 显式烘焙回 $\mathcal{W}$）。
- **只读虚拟反身嵌入（D13 / D19）**：自举性要求组件 Schema、算子契约（`mo2d/component/*`、`mo2d/operator/*`、`mo2d/macro/*`、`mo2d/boundary/AssetRef`、`mo2d/stream/DerivedPaths`）乃至视口相机与辅助线均可在同一实体集合 $E$ 中被统一查询，不存在类继承树或硬编码暗箱。在 **D19** 规范下，内建 `mo2d/*` 元数据以**只读虚拟静态视图** $\text{Schema}(\mathcal{W}) \hookrightarrow \mathcal{W}$ 的形式由 `Query ECS` 按需投影（零启动脚本回放、零运行时可变槽位、零 `.mo2d` 持久化泄漏），而用户/AI 扩展（`Map`、共享 `Paint`、场景控制实体）作为普通可变实体持久化在 $E$ 中[^architecture-doc][^decisions-doc]；仅 Tick 时钟、SoA 存储、DAG 调度、命令分发、编解码与光栅化等最小原生种子永不自举。AI 读取工程无需解析复杂的类继承树，只需查询扁平关系表。

---

## 二、公理二：一维流形公理（1-Manifold / "Everything is a Line"）

空间、时间与控制领域中一切可见与连续可交互结构，统一收敛为分段光滑紧致的参数化一维流形映射：

- **统一参数曲线定义**：
  $$\gamma : I \longrightarrow T, \qquad T \in \{\text{Vec3}, \text{Scalar}, \text{Color}\}$$
  依据 **D16/D30/D42/D44** 的精确工程收口[^kernel-spec-doc]：其一，局部伴随视觉属性（线宽包络、色彩采样带）不以乘积 $\mathbb{R}^2 \times \mathcal{A}$ 混入 $\gamma$，而是彻底剥离至 L3 采样的正交 `Paint` 组件；其二，`LineCore`（`Manifold<Domain, T>`）将值域严格闭合于 $T \in \{\text{Vec3}, \text{Scalar}, \text{Color}\}$ 且**零 `Vec2` 例外**（平面曲线与变形晶格以 $z = 0$ 统一落入 `Vec3`，同时原生兼顾 2.5D 深度 $\mathbb{R}^2 \times \mathbb{R}_z$）。真值层在每条流形上持有严格单调的离散整数参数主键 `u: i64`（`Time` 域即 `u = tick`，`Space` 域为 $k \cdot 2^{32}$ 中点二分坐标，D7/D18/D22/D25)[^line-model-doc]，并在 L3 剖面采样期将归一化 $t \in [0, 1]$ 线性映射为 $u = \operatorname{lerp}(u_{\min}, u_{\max}, t)$（D44）。
- **点、闭合面与跨域同构**：
  - **点**是退化的零长区间 $\gamma([0, 0])$（单节点 `LineCore`）；
  - **闭合面 / 填充**不是独立原语，而是首尾相接（$\partial\Omega$，即 $\gamma(0)=\gamma(1)$ / `Space(Loop)` / 有向区间 `RenderContent::Intervals`）的一维边界环，通过绕数规则（`even-odd` / `non-zero`，D12/D34）自然导出拓扑内部区域；
  - **空间、时间与控制中的线**：空间轮廓、笔刷脊线、骨骼中轴与平面变形晶格（$z=0$）同属 `Manifold<Space, Vec3>`，持 `CurveKernel::{Linear, CubicBezierSpace}`（类型层禁止 `Step` 瞬跳，D44）；时间关键帧轨、缓动曲线、`width_profile`、`color_profile` 与渐变色带 `ramp` 则同属 `Manifold<Time, T>` 或 `Manifold<Space, Scalar|Color>`，持 `ChannelKernel::{Step, Linear, EaseBezier}`。
- **离散事件边界（D42）**：纯离散瞬间触发（点击、宿主输入、异步外部信号）不存在连续插值核且天然允许同 `tick` 多发。因此在 D42 下将其**从 `LineCore`（而非从 $\mathcal{W}$）中分离**，锚定为根实体 $e_{\text{root}} \in E$ 上的只追加可逆代数组件 **`EventLog = [(tick: i64, seq: u32, Event)]`** $\in C_{\text{root}}(e_{\text{root}})$（外部宿主信号须先经 L4 `Command` 写入该流，零旁路输入），并在视图层只读投影为 `gesture/<target>` 阶跃泳道[^kernel-spec-doc]。
- **推论**：只要引擎具备一套渲染与编辑一维流形 $\gamma$ 的通用机制，几何轮廓、运动轨迹、时间轴曲线、渐变剖面与变形晶格就天然共享**同一套**“线”的可视化与交互原语。

---

## 三、公理三：空间与渲染正交公理（几何、材质与拓扑序的正交分解）

为彻底杜绝组件膨胀与多态分支污染，实体在空间中的存在按数学职责严格正交拆分为三原色般的三个最小基底组件（严格对应 **D16/D30/D34/D41/D44 下的 `LineCore`、`Paint`、`RenderNode` 三核心组件**）[^relations-doc][^kernel-spec-doc]：

| 正交维度 | 数学本质 | 规范 ECS 落地与职责边界 | 为什么这样切分？ |
|---|---|---|---|
| **1. 源流形（`LineCore`）** | 分段连续映射 $\Gamma: \bigsqcup I_i \to T$，$T \in \{\text{Vec3}, \text{Scalar}, \text{Color}\}$ | 仅表达纯几何拓扑与节点参数（`Space/Vec3` 持 `CurveKernel`；`Time` 或 `Space/(Scalar\|Color)` 持 `ChannelKernel`），不含任何颜色、可见性或层级（D22/D26/D42/D44）。 | 同一几何流形可被多个渲染节点复用，分别充当描边、遮罩、运动路径、包络剖面或约束对象。 |
| **2. 场采样材质（`Paint`）** | 纤维丛截面 / 标量与颜色场 $P: [0,1]_s \times \mathbb{R}^2 \to \text{Color} \times \mathbb{R}_w$ | 持有纯色/媒体填充、L3 归一化 $[0, 1] \to [u_{\min}, u_{\max}]$ 采样的 1D 剖面（`width_profile`/`color_profile`）、`FillSource::Gradient { kind, axis, ramp }`（`axis` 为 2 节点 `Manifold<Space, Vec3>`，`ramp` 为 `Manifold<Space, Color>`）及静止坐标 `Media` UV；经 `PaintSource ∈ {SelfPaint, Shared(EntityId), ClipOnly}` 绑定并仅在 L3 光栅化阶段求值（D27/D30/D34/D36/D42/D44）。 | 把“渲染期视觉修饰”彻底从逻辑变换 DAG 中剥离（`inval.rs` 仅维护 `LineCore → RenderNode` 标脏边），避免材质参数污染几何求值。 |
| **3. 合成拓扑节点（`RenderNode`）** | 仿射坐标架 + 偏序树与混合代数 $(z, \text{order}) \in \mathbb{R} \times \mathbb{Z}$ | 正交和类型，持有仿射坐标系 `transform: Transform`（$M_{\text{world}} = M_{\text{parent}} \cdot M_{\text{local}}$，D41）、公共合成字段（`order`/`clip`/`visible`/`opacity`/`blend`）与互斥内容 `RenderContent ∈ {Scope, Intervals, Derived}`（D34）。 | 以 $O(1)$ 隔离刚性/仿射子树变换，并用 $(z, \text{order})$ 严格正交化物理深度遮挡（$z$）与 2D 画家叠放序（$\text{order}$）。 |

> **字典序 $(z, \text{order})$ 的硬件等价实现（D37）**：在不透明图元上，渲染管线按本地 `RenderNode.order` 确定性前序遍历提交，并固定使用 **`DepthFunc::LessEqual`（`<=`）**——**零额外运行时排序键、零 `is_3d`/`depthMode` 模式开关**：当 $z_1 \neq z_2$ 时物理深度 $z$ 主导遮挡；当 $z_1 = z_2$（纯 2D 或 2.5D 共面）时 `<=` 允许前序靠后的更大 `order` 自然覆盖，确定性根治 Z-fighting。任意非默认 `Scope`（`opacity < 1.0`、`blend ≠ Normal` 或 `clip.is_some()`）自动形成对齐 W3C Stacking Context 的离屏拍平屏障[^decisions-doc][^kernel-spec-doc]。

---

## 四、公理四：动力学算子完备公理（四算子代数 + 观测函子）

所有动态语义（时间推进、包围盒绑定、骨骼蒙皮、路径布尔、物理约束与交互模拟）绝不各自发明专用系统，而是在实体关系图 $G = (E, R)$ 上收敛为**最小闭合四算子代数**配合**纯观测切片函子（`Slice`）**（D15/D23/D31/D35/D36/D39/D45）[^relations-doc][^lines-doc]：

1. **纯态射求值（`Map` / `PureExpr` —— DAG 内的无状态函子）**（D20/D36/D41/D42）：
   - *形式*：$y = F(x_1, \dots, x_n)$，无历史记忆、保拓扑、构成严格有向无环图（DAG）。
   - *覆盖*：全部统一为单一无权限 `PureExpr` AST 与 **3 个不可约内置原语**——时间/查找表采样 `sample(M, u)`、仿射盒变换 `box_xform(rest_box, curr_box) -> Transform`、以及线性混合蒙皮 `lbs_deform(rest_bones, curr_bones, falloff, pos)`（可完全内联至 SIMD 与 AOT `--target wgsl`）。同一时刻输入相同，输出严格唯一。
2. **1-Chain 拓扑构造算子（`Gen { kind: GenKernel }`）**（D31/D33/D37/D39/D44）：
   - *形式*：$\Gamma_{\text{out}} = \mathcal{G}(\Gamma_1, \Gamma_2, \dots) \in \mathcal{D}_t$（锁定于 `RenderNode.transform` 之前的局部 2D XY 平面，向以 $E_{\text{prod}} \subseteq E$ 为索引的瞬态非寻址输出像 `DerivedPaths` 发射派生几何流，而非在 $\mathcal{W}$ 中持久化第 4 个核心组件）。
   - *覆盖*：闭合收敛为 **3 个不可约 2D 拓扑核**——平面排列与 2D 布尔 `Bool2D`、轮廓偏移与描边展开 `Offset2D`、以及唯一允许读取 $\mathcal{B}$ 中 `Font` 的 `TextOutline`，并支持编译期 `GenCapMask` AOT 死核静态树摇（参数化基础图形留在 L4 `macro.draw_shape` 直接展开为可寻址原生 `LineCore`，D38/D39）。
3. **帧内几何不动点投影（`Solve`）**（D15/D23/D37/D45）：
   - *形式*：$x_{k+1} = \operatorname{Proj}(x_k)$，原生 `Vec3` 迭代不动点投影 `LineCore.pos = Solve(rest_geometry, targets, pins, limits)`。
   - *覆盖*：处理静止段长、转角限位、三档柔度 `Pin < Driven < Free` 与双向重合共享；上游位置驱动写入显式 `Solve.targets` 槽位，使 **`Solve` 成为受约束 `LineCore.pos` 的唯一独占写者**（实现 D23 单写者 100% 零例外，D45）。
4. **因果状态余代数（`Fold` —— 时序状态机与常微分方程积分器）**（D21/D35/D42）：
   - *形式*：$(\sigma_{t+\Delta t}, \text{Effects}[]) = \Phi(\sigma_t, u_t, \Delta t)$。演进严格以 `Fold` 实体子集 $E_{\text{Fold}} \subseteq E$ 为索引的派生运行时因果纤维 $\mathcal{C}_t = \text{CausalStore}: E_{\text{Fold}} \to \text{SigmaSlot}$，将历史记忆与外部副作用意图（`Effects[]`）严格囚禁在消费 $C_{\text{EventLog}}(e_{\text{root}}) \subset \mathcal{W}$ 的确定性因果步进阶段。
   - *覆盖*：正交拆分为处理稀疏交互状态机（唯一 `Effects[]` 出口与 2D 投影平面 `overlap`）的 **`FoldKernel::Discrete`**，与以固定 240 Hz 辛网格积分弹簧/软体物理及粒子池（`ParticlePool`）的 **`FoldKernel::Integrate`**。
5. **帧切片投影（`Slice` —— 纯观测函子 $\pi_t$）**（D35，[lines.md](lines.zh-CN.md)[^lines-doc]）：
   - *形式*：$\pi_t : (\mathcal{W}, \mathcal{C}_t, \mathcal{B}, t, \text{Cone}(Q)) \to (\mathcal{D}_t, \text{Scene}_{2D})$，构成运行时总等式 $\text{Frame}(t) = \text{Slice}(\mathcal{W}, \operatorname{Fold}(0 \to t)(\mathcal{W}, \mathcal{B}), \mathcal{B}, t, \text{All})$。
   - *职责*：在观测时刻 $t$ 复合于 `Fold` 之后（`Slice ∘ Fold`），按依赖锥 $\text{Cone}(Q)$ 求值 DAG 并将 $\mathcal{C}_t$ 中的数值态 `ParticlePool` 惰性物化为瞬态 `DerivedPaths` 输出像 $\mathcal{D}_t$，步进期零中间几何分配。

**架构收益**：四个计算算子（`Map`、`Gen`、`Solve`、`Fold`）加观测函子 `Slice` 构成了“无状态映射 + 2D 拓扑构造 + 帧内约束求解 + 因果时序演化 + 帧切片投影”的完备正交基，无需任何第 5 个特例引擎子系统即可表达完整 2D 引擎的全部动态语义。

---

## 五、公理五：人机共轭与双向透镜公理（Human-AI Conjugate Duality & Bidirectional Lenses）

让*"人与 AI 同为一等用户"*且无需双份真值的根本法则，是将双方定义为同一真值态 $\mathcal{W}$ 上的**共轭对偶**，并以**双向透镜（Bidirectional Lens）**闭合代数与几何读写[^ai-interaction-doc][^line-projection-doc]：

- **同一真值上的双无损共轭视图**：人类擅长连续空间的拓扑感知与局部直接微调（$O(1)$ 视觉并行直觉）；AI 擅长离散符号空间的全局组合与代数重写（`Query ECS`、`PureExpr` AST 与图变换）。两者绝非主从关系，也各自不拥有独立“影子副本”，而是作用在同一个真值态 $\mathcal{W}$ 上的**两个无损共轭视图**。
- **AI 视角（代数侧）**：偏爱离散、精确、无歧义的声明式事务（`tx { intent, cmds }`）、`PureExpr` 组合与编译期宏。
- **人视角（几何侧）**：偏爱在 2D 画布上直接拖拽一条线、一个控制点或一条轨迹。

为保证人拖拽画布写回底层 ECS 真值时不破坏 AI 写好的表达式结构并严格满足 **Lens 定律（`Get-Put` / `Put-Get` 同构）**：

### 5.1 正向投影（`Get` / 源流形本体投影，D40 / D43 / D46）

编辑器不靠脆弱的外层 AST 语法模板匹配决定绘制什么控制手柄，而是直接静态追踪 `PureExpr` 的**源流形读集与内置原语引用**（`Sample` / `BoxXform` / `LbsDeform`）。只要目标表达式读取了某条时间轨道 $M_t$、变换框 `curr_box` 或骨架 `curr_bones`，透镜就无条件把**源流形本身**投影为舞台 2D 辅助线。无论 AI 在外层包了多少层代数复合，控制线永不丢失。

### 5.2 逆向写回（`Put`）：一般微分雅可比原理与规范仿射收口

- **一般微分几何直觉（D40 原型）**：当人在画布上将目标点拖拽位移 $\Delta \mathbf{p} \in \mathbb{R}^2$ 时，在当前求值点对源参数 $\theta$ 注入前向对偶数（$\theta + \epsilon I$），一次前向求值即可算出局部雅可比矩阵 $J = \frac{\partial \mathbf{p}}{\partial \theta}$，并通过伪逆或阻尼最小二乘（Levenberg-Marquardt）$\Delta \theta = J^\dagger \Delta \mathbf{p}$ 反解增量 $\theta \leftarrow \theta + \Delta \theta$；当 $\det(J^T J) \to 0$（奇异点）时退化为只读锁定提示。
- **工程规范边界（D43 / D46 冻结收口）**：为彻底防止运行时非线性切向步进产生累积漂移、防止多源歧义启发式、并阻断 L1/L4 膨胀成通用符号计算器（CAS），mo2d 现行规范（D43/D46）将生产期 L4 逆向写回严格封顶于**有限规范仿射结构范式**：经 L1 规范化并冻结当前 `tick` 非可写子表达式后，L4 仅对唯一可写 `sample(M, u)` 的 $y = s$ 或顶层仿射 $y = a \cdot s + b$（$|a| > \varepsilon$，$a$ 与 $b$ 内零含其余可写 `Sample`）执行精确闭式反演 $s' = (y' - b)/a$，通过普通 L4 命令（`knot.upsert`，D32）零漂移落盘；凡范式外的任意非线性、多源耦合或奇异（$|a| \le \varepsilon$）端口一律确定性锁定为 **只读态 + 跳转连线**，直指上游源流形本体透镜[^kernel-spec-doc][^line-projection-doc]。

### 5.3 代数规范化（D40）

无论人拖拽产生增量命令，还是 AI 提交批量语义事务，`Map { target, expr }` 在入库校验与 AOT 降维前均经过幂等无损代数化简与常量折叠（如 $1.0 \cdot x \to x$、$x + 0.0 \to x$、$\operatorname{lerp}(a, b, 0.0) \to a$），确保底层 ECS 真值与目标码始终处于最简范式，不会因人机交替编辑堆积冗余节点。

---

## 六、架构推论：`L0`–`L4` 闭环分层栈（由公理一至五导出）

将上述五条原子公理收敛为正交的数据流与交互闭环工程结构，可直接推导出四个严格分层的架构栈——显式将持久化真值（`L0`）、按数学性质统一划分的算子计算与因果演化（合并原 `L1/L2`）、光栅合成（`L3`）与人机共轭接口（`L4`，将“万物投影为线”归位于此）严格解耦（D17/D32/D38/D40/D46）[^architecture-doc]：

| 层级 | 核心职责 | 数学抽象 | 关键不变量 |
|---|---|---|---|
| **`L0`：真值存储层** | 三正交数据基底（`LineCore`、`Paint`、`RenderNode`）+ 4 算子组件（`Map`、`Gen`、`Solve`、`Fold`）+ 根实体 `C_root(e_root)`（`DocMeta` 与 `EventLog`），经类型化 `AssetRef` 句柄指向只读外部预言机 $\mathcal{B}$ | 闭合世界张量 $\mathcal{W} = (E, C_{\text{core}}, C_{\text{op}}, C_{\text{root}})$（含 $\text{Schema}(\mathcal{W}) \hookrightarrow \mathcal{W}$）及常数预言机 $\mathcal{B} : \text{AssetRef} \rightharpoonup \text{Payload}$ | 无悬空引用、Schema 静态自描述（D19）、真值与线编解码严格分离（D25）、全状态可序列化与确定性 Diff |
| **`L1/L2`：纯计算与演化层** | 基于 $(\mathcal{W}, \mathcal{B})$ 严格按数学性质划分求值与演化：无环纯映射 `Map`、局部 2D XY 1-Chain 拓扑生成 `Gen`、帧内不动点 `Solve`（`Solve.targets`）、跨帧余代数 `Fold`（消费 `C_EventLog(e_root)`，`Discrete` / `Integrate` 双时钟分片），外加纯观测切片 `Slice`（$\pi_t$）产出派生因果纤维 $\mathcal{C}_t$（`CausalStore`）与瞬态输出像 $\mathcal{D}_t$（`DerivedPaths`） | 有向无环态射（DAG）+ 迭代不动点投影 + 状态机余代数 $\Phi$（$\to \mathcal{C}_t$）+ 观测函子 $\pi_t$（$\to \mathcal{D}_t$） | 帧内 `Map`/`Gen`/`Solve` 求值无副作用；历史态与纯数据 `Effects[]` 严格囚禁于派生纤维 $\mathcal{C}_t$；D23 零例外单写者（D45）与 D33 静态寻址闭合 |
| **`L3`：光栅合成层** | 正交序 $(z, \text{order})$（`order` 前序 + 固定 `DepthFunc::LessEqual` 与非默认 `Scope` 离屏拍平屏障，D37）、`RenderNode.transform` 乘法复合（D41）与渲染期 `Paint` 连续场采样（`width_profile`、`color_profile`、`Gradient` 与经 $\mathcal{B}$ 采样的静止坐标 `Media` UV） | 仿射幺半群 + 字典序偏序 $(z, \text{order})$ + 纤维丛场采样 | 几何拓扑与材质着色（`Paint`）彻底解耦；零 `is_3d`/`depthMode` 模式开关；CPU Oracle 与 GPU 双轨像素等价 |
| **`L4`：人机共轭层** | AI 声明式只展开宏协议（`Macro -> tx { intent, cmds }`，D38/D39）+ 面向人的 1D 流形双向透镜投影（把“万物投影为线”经显式 `lens_mask` 归位到此层：`Get` 读集源流形投影 + `Put` 有限规范仿射闭式反演 / 只读+跳转连线） | 纯函数宏展开 + 前向透镜投影 $\pi$ 与闭式仿射反演 / 只读锁定 | 零持久化宏残留与零 UI 控件污染 `L0`（仅随 `lens_mask` 瞬态投影）；人机共编严格遵守 `Get-Put` 语义不变性 |

$$\text{L4 语义意图/只展开宏（AI 友好）}\xrightarrow{\text{纯函数展开 (tx)}}\text{L0 真值存储层 } (\mathcal{W})\xrightarrow[\text{经 }\mathcal{B}]{\text{L1/L2 求值演化 } (\mathcal{C}_t, \mathcal{D}_t = (\text{Slice} \circ \text{Fold})(\mathcal{W}, \mathcal{B}, t))}\text{L3 光栅合成层}\xLeftrightarrow[\text{Put: 规范仿射 } / \text{ 只读+跳转连线}]{\text{Get: L4 1D 透镜投影（`lens\_mask`）}}\text{2D 线可视化画布（人友好）}$$

- **零双份真值（D17 / D32 / D38）**：`L4` 声明式宏在进入 `L0` 前纯函数展开并自我湮灭（零持久化宏实体）；舞台控制柄与算子连线仅在 `L4` 由显式 `lens_mask` 瞬态投影（零持久化 UI 态）。`.mo2d` 文件中只保存纯净的 `L0` ECS 闭合真值 $\mathcal{W} = (E, C_{\text{core}}, C_{\text{op}}, C_{\text{root}})$——包括根实体组件 `EventLog` 以及指向不可变外部预言机 $\mathcal{B}$（`--BLOBS--`）的类型化 `AssetRef` 句柄。
- **静态可验证性（D19 / D33）**：由于 `L1/L2` 从 $(\mathcal{W}, \mathcal{B})$ 到派生纤维 $\mathcal{C}_t$ 与帧输出像 $\mathcal{D}_t$（经 $\pi_t$）是纯确定性函数，AI 不仅经 `tx` 修改 $\mathcal{W}$，还能直接通过 `Query ECS` 与 `Slice` 几何拓扑指标（交点、包围盒、绕数覆盖、曲线采样）执行确定性自检，无需单纯依赖截图猜测。
- **与工程层号的对应关系（[architecture.md](architecture.md) §2）**：在运行时代码架构中，无状态纯几何函数（Bézier 扁平化、命中测试）作为工程基础层置于 `L0`，因此工程分层中的 **`L1 文档层` 对应本数学架构的 `L0 真值存储层`**、**`L2 求值引擎` 对应 `L1/L2 纯计算与演化层`**，而 `L3` 与 `L4` 则严格一一对应。

---

## 七、核心概念速览

- **自举反身真值（闭合签名）**：闭合世界状态 $\mathcal{W} = (E, C_{\text{core}}, C_{\text{op}}, C_{\text{root}})$（将 `EventLog` 锚定于根实体 $e_{\text{root}} \in E$）、只读外部预言机 $\mathcal{B} : \text{AssetRef} \rightharpoonup \text{Payload}$、派生运行时纤维 $(\mathcal{C}_t, \mathcal{D}_t)$ 与只读虚拟嵌入的 `mo2d/*` 元数据（$\text{Schema}(\mathcal{W}) \hookrightarrow \mathcal{W}$）共同消除隐藏状态、法外全局数组与类继承树。
- **参数流形（Parametric 1-Manifold）**：将几何轮廓、运动轨迹、时间关键帧曲线、笔刷宽度包络与渐变色带统一抽象为 $\gamma: I \to T$（$T \in \{\text{Vec3}, \text{Scalar}, \text{Color}\}$），为“一切皆线”提供严格的拓扑与微分几何基础。
- **空间/渲染正交三基底（`LineCore` / `Paint` / `RenderNode`）**：严格隔离纯几何拓扑、L3 场采样样式与仿射/`(z, order)` 合成树，使逻辑 DAG 零渲染噪音污染。
- **闭合算子代数 + `Slice` 余代数**：分别封装无记忆纯态射（`Map`）、2D 1-Chain 构造（`Gen`）、几何不动点投影（`Solve`）、因果状态演化（`Fold`）与纯观测切片（$\pi_t$），兼顾时间确定性回放与连续物理交互。
- **人机共轭与双向透镜（本体投影与规范仿射写回）**：以读集驱动的 `Get` 本体投影与严格收口的 `Put` 仿射反演（$s' = (y' - b)/a$）及只读跳转锁定闭合同一 $\mathcal{W}$ 上的人机共编闭环。

---

### 延伸推演候选（非规范化技术专题）

若后续需要进一步展开子系统数学细节，可沿以下三个方向独立深化（均不改动既有冻结内核原语）：
1. *1-Chain 拓扑与 2D 布尔代数*：`GenKernel::Bool2D` / `Offset2D` 如何基于绕数与平面排列严格统一线与面。
2. *对偶数雅可比与约束求解的几何边界*：阻尼最小二乘 $\Delta \theta = J^\dagger \Delta \mathbf{p}$、`Solve.targets` 不动点约束以及 D46 规范仿射边界之间的形式化关系。
3. *自举 ECS 的最小公理 Schema*：生成 `mo2d/component/*`、`mo2d/operator/*` 与 `mo2d/macro/*` 所需的最简 Rust/ECS 类型闭环。
