---
type: Design Document
title: "AI 原生交互:舞台即界面"
description: mo2d 交互模型——两个一等用户(人的舞台、AI 的协议);展示编辑一体(同一渲染核心的多个客户端);双通道(直接操纵+自然语言,D40/D43/D46 双向透镜语义不变性确保 AI 任意改写 `PureExpr` 或 D23 多源合成后人类舞台控件永不消失、严格对有限标准仿射范式 `sample` / `a * sample + b` 经 L4 反演写回、范式外端口一律锁定为只读+跳转连线);控件即线(临时控件由 AI 按需生成);一切操作皆命令(JSON 命令流 + D38/D39 L4 无状态声明式语义宏确定性展开为原子 `tx` + 独立可逆 `EventLog` + MCP:apply/list/screenshot + 含 `mo2d/macro/*` 与 `mo2d/operator/Gen` 的一等 Query ECS 只读查询);撤销/历史统一。
tags: [ai-native, interaction, command-protocol, mcp, display-equals-edit, events, d32, d36, d38, d39, d40, d41, d42, d43, d44, d45, d46]
status: draft
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-16T07:32:19Z" }
sources:
  - id: mcp-spec
    resource: https://modelcontextprotocol.io
    title: "Model Context Protocol(官方规范)——MCP server 模式"
  - id: line-model-doc
    resource: /line-model.md
    title: "本 bundle:万物皆线"
  - id: relations-doc
    resource: /relations.md
    title: "本 bundle:关系即函数"
---

[English](ai-interaction.md) | **简体中文**

# AI 原生交互:舞台即界面

owner 的出发点:**有了 AI,不仅 GUI 控件等几乎就不怎么需要了,可以交给用户自定义,
也就不大需要标准的工具栏、菜单栏等控件,用户直接在舞台定义线及线间的联动关系即可。**

## 1. 立场

- **不内置标准工具栏/菜单/属性面板**。界面 = 舞台(线的世界)+ 命令协议(智能体的接口);
- GUI 从"产品"降级为"**可生成的视图**":任何控件都可以由 AI 按需生成、用后即弃;
- 用户不学习控件,而是学习**领域本身**——画一条线、连一个关系,这比记住
  哪个面板藏在哪个菜单下更接近动画的本意;
- **默认入口 = 引导工程与示例**:不以空白画布冷启动,而是默认打开一份可交互的引导 `.mo2d` 工程及示例
  (可拖动的线、端口、值透镜与生活词标签),引导本身即普通 `.mo2d` 文档,无需弹窗教程框架
  ([vernacular.zh-CN.md](vernacular.zh-CN.md) §3)。

## 1.5 展示编辑一体(2026-11-11,owner 确立)

"GUI 不再重要"的技术含义:**没有编辑器与播放器之分**——

- 舞台、无头导出、AI 会话、将来的网页,全是**同一渲染核心的客户端**,
  渲染的是同一份文档;
- 编辑 = 命令改文档;展示 = 同一管线渲染同一文档——不存在"编辑态模型/播放态模型"两套表示(纯观众播放器仅在宿主层关闭写盘 `--no-save`,内部保持同一份真值与求值管线);
- **叠加物**(节点手柄、选中高亮、连线指示、值透镜)**同样是双向透镜**(与 §3 控件即线同属 0D/1D/2D
  原生图元),由显式纯渲染参数 `lens_mask` 控制(`Frame = Render(doc, tick, camera, lens_mask)`,D17/D29/D32):
  `lens_mask = None` 纯净渲染文档几何与文档内显式控件(导出/播放),`lens_mask = Inspect(...)` 仅经单一图元管线按需投影
  临时检视透镜、不改文档不入撤销栈,且交互在 L4 直接派发普通 `Command`（零写回 `Map`）(§5,[line-projection.md](line-projection.zh-CN.md) §2.1、§4);
- 由此推论:**任一帧的视图都是忠实的**——SVG 可作帧级视图/交换格式
  (工程真值仍是 .mo2d,见 [file-format.md](file-format.zh-CN.md) §4 三层格式架构)。

## 2. 双通道交互

| 通道 | 操作 | 例子 |
|---|---|---|
| **直接操纵** | 画线、拖节点、连线建关系、拖方框变换 | 在触手身体旁画一条折线,把身体节点拖到折线上完成绑定 |
| **自然语言** | 说意图 → AI 翻译为命令序列 | "让触手跟着光标摆" → AI 建立传导/模拟关系并打关键帧 |

两通道等价:手做的每个动作也是命令(见 §4),AI 说的每句话也落在同一命令流上。

**人机共编语义不变性(D40 / D43 / D46)**：当 AI 对 `Map { target, expr: PureExpr }` 施加任意代数等价的外层算术改写（如 `k * sample(track, tick) + offset`）或 D23 多源合成（如 `sample(track_a, tick) + oscillate_b`）时，人类舞台控件绝不失灵或消失——双向透镜仅由 `PureExpr` 静态读集与 `Sample`/`BoxXform`/`LbsDeform` 内置原语引用投影源流形本体（而非脆性外层 AST 模板匹配）。在 **D43 / D46** 下，经 L1 无损代数规范化与常量折叠后，L4 在当前 `tick` 冻结非可写子表达式并**严格匹配关于单一可写 `Sample { manifold_id: M, u_expr }` 的有限标准仿射结构范式**（`|a| > ε`）：仅接受 `sample(M, u)` 或顶层 `a * sample(M, u) + b` / `sample(M, u) * a + b`（含规范化进 `a` 的标量取负/除法），且 `a`、`b` 语法树中不含任何其他可写 `Sample`，此时直接求解 $s' = (y' - b)/a$ 零漂移写回 `knot.upsert`；凡超出该有限范式的表达式（未展开分配律、同一 `Sample` 多次出现、嵌套复合、非线性、$|a| \le \varepsilon$ 或多源耦合），均确定性锁定为**只读态 + 跳转连线**，直接指向全部上游源轨常显透镜（D43/D46 废除对偶数切空间步进、主源钉住启发式并防止 L1/L4 膨胀为 CAS）。

**双通道的小白形态(2026-11-17 确立)**:等价性*对零词汇用户同样成立*——语言通道只收
生活词([vernacular.zh-CN.md](vernacular.zh-CN.md) §2 的字典;专业术语永不被要求),
手通道即直接操纵。两者落在同一命令流上,小白路径与 AI 路径保持同构(A6 门,推广形态)。

## 3. 控件即线

临时控件**本身也是线**,由 AI 按需生成、用后即弃——不需要控件框架:

| 控件 | 线的形态 |
|---|---|
| 滑杆 | 一条轨道线 + 一条游标短线(游标位置=值,就是轨道线上的一个节点) |
| 取色渐变条 | 一条渐变控制棒(色标=节点) |
| 变换框 | 4 节点闭合方框线 |
| 播放控制 | 时间基准线 + 播放头短线 |

[推导] 控件与内容同构,是"实体皆可可视化"在交互层的自然延伸:能画点、线、图形就能做控件,
AI 生成控件 = AI 绘制原生 2D 图元。每个可驱动属性暴露统一的 **0D 端口** 供关系连线接入,
打关键帧时展开为 **1D 轨道线**,静态值透镜则按数据维度匹配(0D 开关 / 1D 滑块与序线 / 2D 色盘与向量盘图形 /
紧凑文字胶囊)([line-projection.md](line-projection.zh-CN.md) §2)。

## 4. 一切操作皆命令

- **命令协议**:引擎唯一入口是命令(JSON 命令流);建线/删线、改节点、建关系、
  打关键帧、播放、导出——全部是命令;
- **可回放**:命令流即历史——撤销=逆命令,协作=命令流合并,AI 上下文=命令流摘要;
- **MCP server 模式**:引擎作为 MCP server 暴露命令(依 MCP 规范[^mcp-spec],
  与 vectorcraft/maohou 的工程实践一致),AI 宿主(zcode 等)经 MCP 完成全部操作;
- **确定性**:同一文档 + 同一命令流 → 同一结果(CPU oracle 验证);
- **事件是独立 `EventLog` 上的可逆命令(C7/C8/D42)**:交互以可逆的 `event.fire` 命令追加进入专门的 `(tick, seq, Event)` **`EventLog`** 输入流（D42，不再存入 `LineCore`；支持撤销及 `event.delete` / `event.clear` 删改清空——清空事件日志即重置交互历史,
  无需模态录制开关或重置按钮;[relations.zh-CN.md](relations.zh-CN.md) §1.2、architecture §3.3）。
  舞台上(D8,零按钮零面板)点按由时间走停自然分流:暂停点实体用于检视选中,播放点实体触发 `event.fire`。
  **每个手势的相位边沿投影为确定性纯只读视图**——时间轴上的参考泳道(`gesture/<目标线>`,步进 im=3),
  由 `EventLog` 派生、不双写落盘。

### 4.1 Query ECS——AI 的一等只读通道

`apply`/`list`/`screenshot` 是写侧与渲染侧。一等 AI 用户还需要一等**读**侧:直接 **Query ECS**
查询活的 ECS 世界——按实体、按组件、按算子——无缝聚合文档实体与**静态 Schema 虚拟 `mo2d/*` 元数据视图**(组件 Schema、算子注册表——含暴露 3 变体闭合 `GenKernel` Schema 与 AOT `GenCapMask` 静态链接标签的 `mo2d/operator/Gen`、校验规则、填充类型以及 D38 `mo2d/macro/*` 宏参数 Schema 与展开契约;D19/D38/D39)。它与人类的 2D 舞台视图完全对等:两个用户各自经自己的原生接口读同一个世界,任何一方都不是第二份真值。不新增任何运行时存储——查询读的正是渲染管线读的真值加上编译期静态 Rust Schema([architecture.md](architecture.zh-CN.md) §2.3)。只读通道**排在 C1 之前,分两步**:近期在 v1 模型上补 MCP 只读文档查询,随后随 ECS 与静态 Schema 虚拟注册表升级为完整 Query ECS,作为 C1 前置件。

### 4.2 L4 声明式无状态语义宏（D38）

为使人类舞台复合手势与 AI 意图调用都能一次完成多组件绑骨、带框容器、定时轨道与交互状态机装配，同时**不新增任何内核原语、也不产生黑盒预设**，**D38** 将 L4 语义宏确立为严格**无状态、只展开不落盘的编译期纯函数**：

1. **只展开不落盘、零真值污染**：`Macro(intent_args, read_only_snapshot) -> tx { intent, cmds: [Atomic_L1_Cmds] }`
   在进入 L1 前确定性展开为标准原子命令并瞬间自我湮灭——L1（`LineCore`/`RenderNode`/`Paint`）、L2（`Map`/`Gen`/`Solve`/`Fold`）、L3 渲染、AOT（`--target svg/wgsl/wasm`）与 `.mo2d` 文件中**绝不存在**宏实体、宏组件或隐藏宏标记。每次调用固定包裹为单个原子 `tx`（全成全败校验、单步撤销/重做），辅助 `EntityId` 由显式根 ID 确定性拼接（`<root_id>/box`、`<root_id>/bg`、`<target_id>/track_<field>`，对齐 C5，零随机数）；且人类舞台复合工具与 AI MCP 调用共用同一套 L4 展开器，完整守住 A6/D8/D32 手/AI 命令流 100% 同构。
2. **4 类最小正交宏基（按 AI 易错不变量划定边界）**：仅当单一意图跨越 `≥ 3` 个实体/组件配对或涉及 LLM 易错的三角几何、大整数 `u = k * 2^32` 与 `Tick`（`254,016,000,000 / s`）换算时设立宏：
   - `macro.draw_shape` / `macro.framed_scope`：专责参数化基础图形（4 段 kappa 圆/椭圆、4/8 节点矩形/圆角矩形、正多边形、星形、网格，D39 彻底逐出 `Gen`）与带框容器——由定点 `u` 节点/贝塞尔几何直接展开为可逐点寻址的原生 D28/D34 `LineCore + Paint + RenderNode`（动态尺寸可按需配 `Map { target, expr: PureExpr }`，零烘焙即可单节点微调并直享 `Map` SIMD/WGSL 并行），或展开为 `Scope { children: [bg, ...] }` + 4 点 `curr_box` `LineCore` + **一条** `Map { target: (scope_id, RenderNode, transform), expr: box_xform(rest_box, curr_box) }`（D41）；
   - `macro.rig_chain`：极坐标 `(root_pos, [(len, angle_deg, limits?)])` → 笛卡尔 `LineCore` + `Solve(constraint)` + `Map(lbs_deform { rest_bones, curr_bones, falloff, pos })`（D42：由 `falloff` 确定性求权重，取消幻影 `weights: EntityId` 流形）；
   - `macro.animate` / `macro.oscillate` / `macro.propagate`：秒/拍 → D7 `Tick`、生活感觉词（`bounce`/`crisp`/`heavy` 等）→ `CubicBezier`、建 `Manifold<Time, T>` + `Map { target, expr }`（支持 D23 显式 `Add | Lerp` 单写者合并）；
   - `macro.on_interact`：`trigger(tap|hold|overlap) + guard + motion_keys + effect` → `FoldKernel::Discrete` + 左极限因果守卫 + 相对时钟 `tick - entered_at` 轨道 + 纯数据 `Effects[]`（D35）。
3. **D19 静态自描述、幂等调和与透明回执**：静态宏参数 Schema 与展开契约直接入驻 `Query ECS` 只读视图 `mo2d/macro/*`（D19）；重复调用按确定性派生 ID 执行 **Upsert-by-deterministic-ID**（宏管拓扑存在与连线、用户或后续编辑管数值，绝不暴力删重建破坏下游引用）；MCP `apply` 透明返回展开后 `tx` 摘要与确定性派生 `EntityId` 映射表（如 `{ scope, box, bg }`）以便直接外科手术式微调原生图元；同时在 **D40 / D43 / D46** 下，L1 对 `PureExpr` 执行无损代数规范化遍，双向透镜直接由 `PureExpr` 静态读集与 `Sample`/`BoxXform`/`LbsDeform` 内置原语引用投影源流形时间轴、变换框与骨架手柄（L4 逆向写回严格限于有限标准仿射范式 `sample(M, u)` 或 `a * sample(M, u) + b`, `|a| > ε` → $s' = (y' - b)/a$，范式外一律锁定为**只读态 + 跳转连线**，绝不演化为 CAS），彻底告别脆性外层 AST 模板匹配（[kernel-spec.zh-CN.md](kernel-spec.zh-CN.md) §3.1、[line-projection.zh-CN.md](line-projection.zh-CN.md) §2.1）。

## 5. 单一真值、显式 `lens_mask` 与宿主进程工具(无隐藏会话态)

依据 [line-projection.md](line-projection.zh-CN.md) §4 与 [line-model.md](line-model.zh-CN.md) §4,引擎内**没有隐藏会话态**:

- **文档真值**(入库且在 `lens_mask = None` 时直接渲染):实体、正交组件、计算算子、参数、载荷以及用户在舞台上显式保留可见的文档内控件;
- **显式纯渲染参数**(无副作用、不改文档):`tick`、`camera` 与 `lens_mask`(`Inspect(...)` 按需投影临时双向透镜,不修改文档真值、不进撤销栈,D17);
- **宿主进程工具**(引擎之外):系统剪贴板、撤销/重做栈、解码/求值缓存、AI 对话上下文以及 `--no-save` 落盘策略由外部宿主进程自行管理,不是引擎内部的第二套状态层。

## 6. 安全与权限

所有 `Map` 算子的函数体(无论直接编写还是由 L4 创作宏确定性展开)统统是**无权限的 `PureExpr`**(D20/D36——零指针、零 IO、零无界循环,彻底取消预定义枚举与自定义 AST 二分),
语法本身即安全,无需二级 Wasm 沙箱。现实副作用仅以纯数据 **`Effects[]`** 意图发射(D21),
由外部 **Host Effect Handler** 按宿主显式白名单执行。AI 生成的命令流在应用前仍可预览(diff)。

## 7. 待确认事项

- [ ] 命令协议的首版命令表(以 [mvp.md](mvp.zh-CN.md) §1 六件范围为最小集);
- [ ] 控件即线的控件-命令绑定语法;
- [ ] AI 宿主的首选形态(本地 MCP / 云端)。
