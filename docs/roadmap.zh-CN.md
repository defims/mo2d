---
type: Design Document
title: "路线图:三阶段推进(2026-11-11 v4,舞台提前入 MVP)"
description: Phase A=MVP 触手 v4(AI 编译引擎执行 + A6 最小舞台=生成的视图第一例);Phase B=性能与词表铺开(渲染与失效正式化/笔触/渐变/层群组/位图网格/模拟/格式正式化);Phase C=AI 生态(Pure Expr AST 自定义 Map/控件即线/导入/音频/协作/wasm);六部件→阶段映射与性能指标。
tags: [roadmap, phases, mvp, long-term, interactivity, d20, d34]
status: draft
generated: { by: zcode-agent/gemini-3.1-pro, at: "2026-12-15T06:15:32Z" }
sources:
  - id: mvp-doc
    resource: /mvp.md
    title: "本 bundle:Phase A MVP 已完成归档记录(触手+3D 场景,A1–A6 验收门)"
  - id: vision-doc
    resource: /vision.md
    title: "本 bundle:愿景(§2 六部件、§6 分工)"
  - id: architecture-doc
    resource: /architecture.md
    title: "本 bundle:架构草案(§2.1 4 算子极简核+Pure Expr AST、§3.1 BUI 借鉴)"
  - id: file-format-doc
    resource: /file-format.md
    title: "本 bundle:文件格式(八条细则)"
---

[English](roadmap.md) | **简体中文**

# 路线图:三阶段推进(v4)

原则:**每一步都有可视产出;每一步都用命令流验收**(一切操作皆命令,演示=命令流+输出,
可自动复验);门不过不进下一步。v4 按 [vision.md](vision.zh-CN.md) §2 六部件引擎定义重排:
**A 造语言与运行时,B 造视图与性能,C 长生态。**

## 六部件 → 阶段映射

| 部件(vision §2) | 落地阶段 |
|---|---|
| 1 语义语言 | A(最小词表)→ B4–B7(词表铺开)→ C7(交互词表:respond/oscillate/step)→ C8(手势时间线) |
| 2 确定性运行时 | A(核心)→ B2(失效与并行化) |
| 3 命令协议 | A(三命令+命令流)→ C(生态扩容) |
| 4 校验器 | A(schema+确定性门)→ C1(无权限 `Pure Expr AST` 的门,D20/D34) |
| 5 性能机器 | B1(GPU 主力+损伤渲染) |
| 6 可生成的视图 | **A6(MVP 最小舞台,owner 2026-11-11 决定提前)** → C2(控件即线) |

## Phase A:MVP——触手("AI 编译,引擎执行"+ 生成的视图第一例)

任务书与验收门见 [mvp.md](mvp.zh-CN.md) §1:A1 线内核(离屏)→ A2 骨架绑定 →
A3 轨道/Tick/播放 → A4 命令协议+MCP+校验器 → A5 格式+导出+离线闭环 →
**A6 最小舞台(原 Phase B1 提前:五操作(画/拖/连/播放/点按),手搓与 AI 命令流同构)**。
完成定义七条:AI 经 MCP 全程建动画、重放字节相等、**离线播放一致(能力即数据)**、
round-trip 字节相等、求值吞吐、校验器在岗、**直接操纵等价**。

## Phase B:性能与词表铺开

> **状态(2026-11-12)**:Phase B 除一项外全部落地。B1 CPU 侧——反向依赖失效(`inval.rs`)、
> 损伤渲染(64×32 瓦片,与整帧重绘逐字节一致)、舞台渲染缓存、十万节点求值门;B2 笔刷+压力+样式;
> B3 渐变+颜色轨道;B4 群组/变换框;B5 位图网格(零依赖 PNG 解码、纹理引用+uv 锚点、预算缓存、
> 纹理化填充);B6 模拟(种子重放)+ 显式种子粒子 + 碰撞(间隙、自分离、粒子恢复系数);B7 格式正式化(尾部 BLOB 区单文件包、
> pack/unpack 工程目录、schema 输出、版本迁移链)——全部带门测试与冻结演示物实现(见 log)。
> **B1 的 GPU 半已在 owner 批准的 wgpu 路径落地**(`gpuwgpu.rs`:WGSL 实例化 uber-shader——
> 单条 draw call 覆盖全部描边四边形与填充三角形——离屏渲染 + blit 回读)。**CPU/GPU 像素奇偶门已激活:
> 99.9% 一致**(p50/p90=0),十万节点帧 **release 实测中位 4.17ms**(60fps 预算 16ms)✓。
> 此前的零依赖 Metal FFI 原型及其 Metal 4 方言发现(sRGB 存储像素格式、Line 模式轮廓、
> `baseInstance` 被忽略、已移除的访问器)录于 log.md,可迁移至未来任何裸 Metal 工作。

| 项 | 内容 | 验收演示 |
|---|---|---|
| B1 渲染与失效正式化(部件 5) | GPU 主力:实例化 uber-shader(段/节点补丁=instance)、损伤渲染(tile 64×32+脏矩形)、**DAG 反向依赖失效**(参数=信号)、CPU/GPU 像素奇偶校验门 | 十万节点级 60fps;编辑视口空闲 0% CPU |
| B2 笔触样式库 | 线级 brush 15 参数族 + 节点级压力;样式=属性模板库 | 同一线切不同笔触;压感变宽 |
| B3 渐变控制棒 | 控制棒线段 + 色标节点;绑到填充 | 会变色的触手(渐变可动画) |
| B4 多层/群组 | 层/群组预定义关系 + 变换方框线 | 多角色同台;方框缩放旋转 |
| B5 位图网格 | 经纬线+纹理锚点绑定=媒体载荷;按需解码+预算缓存(参照 BUI) | 位图角色随骨架变形 |
| B6 模拟(动态关系) | 弹簧/力/碰撞/粒子;PBD/compute;确定性种子 | 触手尾巴物理拖尾+粒子 |
| B7 格式正式化 | 尾部 BLOB 区(媒体内嵌)+ 工程目录形态(解包,与包等价)+ refs 外置 + JSON Schema/校验器 + FORMAT_VERSION 迁移;规范稿照 maop-spec 体例 | 带媒体工程单文件 .mo2d 交付;解包/打包往返无损;旧版照读 |

依赖:B1 依赖 A 的 SoA 布局;B2–B6 相互独立可并行;B7(格式正式化)依赖 B5(位图网格,媒体载荷才有 BLOB 需求)。

## Phase C:AI 生态(能力即数据)

| 项 | 内容 | 验收演示 |
|---|---|---|
| C1 **`Pure Expr AST` + 自定义 `Map` 算子生成** | 自然语言 → 无权限 `Pure Expr AST`（D20/D34，与标准库 `Map` 模板走同一路径、零二级沙箱）；**生成 → 过确定性门 → 入库冻结**(architecture §2.1) | "让触手跟着光标"一句话成动画,入库后离线可播 |
| C2 控件即线 | 临时控件系统(滑杆=轨道线+游标线;取色条=控制棒;变换框=方框) | AI 按需生成控件,用后即弃 |
| C3 导入器/交换 | **SVG 双向**:帧级导出(展示编辑一体的自然产物)+ 几何导入([file-format.md](file-format.zh-CN.md) §4 三层格式);.moho 远期选项([moho-mapping.md](moho-mapping.zh-CN.md) 即现成映射表,84 教程语料验收)——**几何导入已落地(2026-11-22)**:`svg.import` 命令+舞台拖放 → 可编辑三次曲线成一层(gate_svg+svg_face 冻结 demo);帧级导出仍待做 | 导出帧 SVG 任意工具可看;导入真实 SVG/教程工程 |
| C4 音频 | 音轨层:媒体载荷+level/jump 轨道;Tick 整除 44.1k/48k 正为此 | 口型/节拍驱动动画 |
| C5 协作与版本 | 按 actor 分域确定性 ID(`<actor>/<prefix><N>`)、按 1D 坐标 `u` 可交换节点合并(`knot.upsert`/`knot.delete`)、命令流合并、变更记录、引用层 | 多会话协作无冲突 |
| C6 WebAssembly + 帧流 | wasm 发布 + MCP over WebSocket + **流式渲染**(architecture §3.2:帧流协议,像素流导出/显示列表流远端舞台) | 网页里跑触手 demo,零安装;远端舞台渐进呈现 |
| C7 **交互**(2026-11-17 owner 确立;[relations.md](relations.zh-CN.md) §1.2、architecture §3.3) | **respond** 关系族(事件×守卫→写参数/触发事件;状态机=离散参数+带守卫的 respond;基于求值后**表面几何**的因果左极限命中/重叠/守卫判定)、**oscillate** 周期驱动器、**step 插值 im=3**(离散参数——Switch 基座)、事件作为输入控制线上的**可逆**命令进入命令流(**`event.fire`**、**`event.delete`**、**`event.clear`**)、舞台 tap 走停分流(D8:暂停点按 = 选中检视,播放点按 = `event.fire`;`--no-save` = 纯观众播放器宿主)、最小**表演录制**(手势→轨道关键帧,走 auto-key);求值=纯 `Frame(t) = Slice(doc, Fold(0→t), t, All)`,空前缀=既有行为 | "点它就跳":**tap_jump demo 离线重放逐字节一致,无 AI 无代码**(小白门 N3);呼吸/摆动 oscillate demo;同流+同事件 → 同字节 |
| C8 **交互手势时间线**(2026-11-17 owner 确立;line-model §0 规范表述、[relations.md](relations.zh-CN.md) §1.2、[decisions.md](decisions.zh-CN.md) D10) | **输入事件控制线 + 纯投影手势泳道**:输入事件线(v1:`Document.events`)是唯一事件真值;步进(im=3)泳道 `gesture/<target>` / `gesture/pointer` **在视图时刻由它派生**(仅相位变化落键;无双写、无保留命名空间——两者一并废止);播放录制端相位边沿(press/release/hoverIn/hoverOut 检测器加入 tap);**时长感知 respond**——`minHold`/`maxHold`=press→release 事件对测距(fold 回看,浏览器 click 语义;泳道跟踪因果表面包含,浏览器 hover 语义);舞台时间轴上的只读参考泳道渲染(离线渲染按 `track` 线同样跳过 `gesture` 泳道——`MoEvent` 为可逆单 tick 事件节点);*事件可逆与因果表面包含已落地;ECS 输入线与纯投影重构待做* | "tap_vs_hold" demo:短按跳一下、长按(按住 ≥ 0.4s)变大——离线重放逐字节一致,无 AI 无代码(N3 式);同一脚本下手势键字节稳定——**已落地(C8 P1,2026-11-17)**:gate_c8+tap_vs_hold 冻结 demo |
| C9 **参考层与白模派生**(2026-11-22/23 owner 确立;[reference-derive.zh-CN.md](reference-derive.zh-CN.md)) | **视频层**(帧框线+载荷+可动画时间映射轨道——自带时间线)作可参考对象;**创作期 AI 工具链**(读前后帧的整段测量→部件→不动点解关节→骨架折线+**`constraint`**+**`bind`**→按 `videoTick` 索引的笛卡尔 `position` 姿态轨道,无需极坐标角度拆解——**把命令写进文档**;引擎只保留单一 `per-tick` 调度 `docTick → videoTick → 姿态`,确定性,运行时无 AI——[reference-derive.zh-CN.md](reference-derive.zh-CN.md) §3);**填充类型注册表**(solid/gradient/video/image → 派生控制棒/视频层/锚点——组件对账,所有权两分);L1/L2/L3 诚实边界(刚体剪纸🟢/透视翻转→转面表🟡/柔性形变→B6 🔴) | "导入参考视频→可拖白模 rig 复现它;说'肘部上移 3px'或换装;隐藏视频,白模独立成立" |

依赖:**Query 只读通道排在 C1 之前,分两步**([architecture.md](architecture.zh-CN.md) §2.3)——①近期在 v1 模型上补 MCP 只读文档查询(实体/线/关系/节点状态),打通 AI 读-改-看闭环;②随 ECS 与自举注册表落地升级为完整 Query ECS,即 C1 前置件的完整形态。C1 依赖第①步 + A4 校验器与 B1(热路径退化);C3 的 .moho 依赖 B4(层/群组)+B5(位图网格);C4 依赖 B7(格式正式化);C7 依赖 A4 协议/校验器(事件即命令)与 D8 修订(owner 2026-11-17 批准);C8 依赖 C7(事件流+step im=3)与 D10 决策(owner 2026-11-17 批准)。

## 里程碑与性能指标

| 阶段 | 指标 |
|---|---|
| Phase A | 1 万节点 60fps(CPU);命令重放字节相等;离线播放一致 |
| Phase A6 | 手搓与 AI 命令流同构(直接操纵等价) |
| Phase B1 | 十万节点级 60fps(GPU);奇偶校验门通过;空闲 0% CPU |
| Phase C | AI 端到端(自然语言 → 可导出动画)单次成功率 = 北极星指标(目标待定) |

## 节奏条款

- 每阶段结束**回看本路线图**并修订(走 log);
- 任何新特性先问:"这是**热路径**吗?"——是,进引擎;否,交给 AI(C1 承载);
  语言本身的变更(新原语/新属性族)走 line-model/relations 的规范表述流程。

## 暂不排期

技术栈最终决策(Rust+wgpu 倾向,[architecture.md](architecture.zh-CN.md) §5)、产品品牌、
mo2d 与 maohou 的工程合并策略——待 owner 拍板后再入图。

**Phase D(~~3D 深化,远期未立项~~ 2026-11-18 经 D11 撤销)**:owner 决议——
"既然3d可以由2d表示和操控，那3d就不用单独支持，而是转为2d支持"([decisions.md](decisions.zh-CN.md) D11)。
引擎侧保留基础 3D 红利(渲染器即 3D/Vec3/三角形面/3D 场景门——D3/D6 不变,遮挡与相机天然正确)。
原 Phase D 深化清单转为小型 **2D 原生切片**:①生成关系 lift/view(hull 探针即存在性证明,log 2026-11-17);
②表面盖章(内部线锚定到表面);③相机挂架即线(环绕/缩放=2D 驱动参数——不做 3D 导航);
④射线吸附操纵(拖投影点→射线→表面,工作平面/深度拾取不再作为 3D 概念存在);
灯光/材质/阴影作为引擎特性删除(替代候选:色调线盖印在表面上——待 owner 确认);glTF 去留待 owner 确认
(删除 vs 降级为烘焙工件)。扩展数学仍录于 [3d-extension.md](3d-extension.zh-CN.md)。
