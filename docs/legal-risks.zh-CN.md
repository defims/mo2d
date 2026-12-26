---
type: Risk Register
title: "法务风险与净室合规登记册"
description: mo2d 常青法务与净室合规登记册——GPL 隔离（BUI/Blender）、Moho 商标与"mo"命名边界、EULA/净室纪律、教程语料红线、格式事实表汇编署名、已核验参照许可证（MIT OR Apache-2.0）、专利未检索声明、已落地双许可 + NOTICE、AI 隐私与 maohou 同源归属。
tags: [legal, risk-register, license, gpl, trademark, clean-room]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-26T14:58:58Z" }
sources:
  - id: bui-repo
    resource: https://github.com/ppmpreetham/BUI
    title: "BUI（GPL-3.0，含 Blender GPL-2+ 衍生代码——仅设计参照）"
---

[English](legal-risks.md) | **简体中文**

# 法务风险与净室合规登记册

本登记册跟踪 mo2d 的常驻法务、许可证与净室合规风险及其当前缓解措施与硬红线。**基线许可态势**：mo2d 采用 **MIT OR Apache-2.0** 双许可（`LICENSE-MIT`、`LICENSE-APACHE` 与根目录 `NOTICE`），主要兄弟参照工程（`vectorcraft` 与 AniCraft fork `maohou`）亦已在盘面核验为 **MIT OR Apache-2.0** 双许可。

> **溯源说明**：兄弟工程许可证文件与 R2 引用的 `maohou` owner 内部命名备忘属于仓库/owner 侧证据，而非公开 `sources` 条目——文档绝不能自引。

## 1. 风险总表

| # | 风险 | 等级 | 状态 |
|---|---|---|---|
| R1 | GPL 污染（BUI / Blender 衍生代码混入） | **高**（一旦发生） | 已缓解（`AGENTS.md` 硬红线） |
| R2 | Moho 商标与 "mo" 命名邻接 | 中 | 已缓解（仅作代号）；产品化前须定品牌 |
| R3 | Moho EULA / 逆向边界（经 `maohou` 研究链） | 低-中 | 仅消费净室事实；EULA 未审 |
| R4 | 官方教程语料（84 个 `.moho` 文件）外流 | 低（内部） | 已缓解（`AGENTS.md` 硬红线 + `.gitignore`） |
| R5 | 格式事实表的汇编薄版权 | 低 | 已缓解（已溯源署名；同 owner） |
| R6 | 参照项目许可证误读 | 已消除 | 盘面核验为 `MIT OR Apache-2.0` |
| R7 | 专利（绑定 / 蒙皮 / 变形算法） | 未检索 | 诚实声明；产品化前 FTO |
| R8 | mo2d 仓库许可证与署名政策 | 已解决 | `MIT OR Apache-2.0` + 根 `NOTICE` + SPDX 规则 |
| R9 | AI 通道隐私（用户文档发往第三方模型） | 远期 | 产品化时补隐私政策 |
| R10 | mo2d 文档引用 `maohou` 研究成果 | 无 | 同一 owner 自有成果 |

## 2. 常驻风险分析与红线

### R1 GPL 污染（BUI / Blender）——最高优先

- **事实**：BUI 为 GPL-3.0 且含 Blender GPL-2+ 衍生代码[^bui-repo]；mo2d 仅借鉴其公开性能**设计思想**（损伤瓦片渲染、实例化 GPU 管线、奇偶校验门；见 [architecture.zh-CN.md](architecture.zh-CN.md) §2）。
- **红线**：严禁复制、翻译或结构性衍生自 BUI、Blender 或任何 GPL/AGPL/LGPL 代码。全部依赖必须保持宽松许可（MIT/Apache-2.0/BSD/MPL）；任何与 BUI/Blender 同构的非常规实现须在合入前完成溯源审查。
- **执行**：已在根目录 `AGENTS.md` §GPL isolation 固化。

### R2 Moho 商标与 "mo" 命名

- **事实**：owner 内部 `maohou` 命名备忘已裁定封锁 `mo-` 词根族（`mo2d`/`homo`/`mhp`/`morph`/`morpho`），因商标显著性弱（通用 "2D" 词 + Moho 邻接）；`mo2d.com` 仅可作中性辅助域名，绝不做产品品牌。
- **常驻规则**：`mo2d` 严格定位为内部**引擎代号**。文档中提及 Moho 属于指称性合理使用（陈述互操作事实）；公开材料严禁使用"复刻 / 兼容 Moho"措辞，严禁暗示背书或关联。
- **待办**：上市前在目标市场（法国/美国/中国）完成商标检索，选定非 `mo-` 词根族的正式产品品牌。

### R3 Moho EULA / 逆向边界

- **事实**：mo2d 消费的格式事实来自 `maohou` 净室归档（8 个自造 fixture + 公开 `mohoscripting.com` 文档）。`maohou` 流程在合法授权 Moho 中执行黑盒出图核对（本质区别于反编译），但 Moho EULA 的逆向条款尚未经正式法务审阅。
- **红线**：mo2d 仅消费不受版权保护的**格式事实**（字段名、默认值、通道码），不引入任何二进制分析产物，且自身永不运行或自动化 Moho。
- **待办**：在任何 `.moho` 导入器正式立项前，获取针对 Moho EULA 互操作条款的法律意见。

### R4 教程语料红线（84 个 `.moho` 文件）

- **事实**：`moho user content/` 为受版权保护的 Moho 官方教程工程。
- **红线**：严禁提交、打包或随 mo2d 分发教程文件；CI 与回归 fixture 必须全部自造。已在根目录 `AGENTS.md` §Moho corpus redlines 与 `.gitignore` 固化。

### R5 格式事实表（汇编薄版权）

- 通道码表与字段表属于不受版权保护的**事实**，仅选择与编排可能产生薄版权。mo2d 逐处保留对 `maohou` 与 `mohoscripting.com` 的引注，与 `maohou` 同 owner（R10），并在 [moho-mapping.zh-CN.md](research/moho-mapping.zh-CN.md) 中按自身架构重新编排。

### R6 参照项目许可证——已消除

- `vectorcraft` 与 `maohou` 盘面均持有 `LICENSE-MIT` 与 `LICENSE-APACHE`（`MIT OR Apache-2.0`），在保留版权声明与根目录 `NOTICE` 的前提下与 mo2d 双许可完全兼容。

### R7 专利——未检索（诚实声明）

- 骨骼动画、LBS 蒙皮与贝塞尔插值等基础技术多源于 1980–90 年代，但对应用层机制（智能骨骼风格姿态空间、特定变形流、PBD 变体）**尚未开展任何专利检索**。须在产品化或融资节点完成 FTO（自由实施）检索。

### R8 mo2d 双许可与署名——已解决

- 仓库已具备 `LICENSE-MIT`、`LICENSE-APACHE`（版权署名 `defims and the mo2d contributors`）、根目录 `NOTICE`（Apache-2.0 §4.1(d)）、SPDX 头规范以及针对会话/构建产物的 `.gitignore` 规则。修改 `NOTICE` 须经 owner 批准。

### R9 AI 通道隐私——远期

- 若商业化 AI 集成将用户文档发送至第三方模型服务商，需提供隐私政策与明确的数据流向声明。本地模型/MCP 架构可最小化暴露，当前不阻塞核心引擎开发。

### R10 内嵌 `maohou` 研究成果——无风险

- `maohou`（源自 MIT/Apache 许可的 AniCraft）与本项目同属同一 owner；跨项目复用事实数据无第三方权利冲突。

## 3. 产品化前合规清单

| # | 待办事项 | 时机 |
|---|---|---|
| 1 | 公开材料措辞审查：无"复刻 / 兼容 Moho"，无暗示背书 | 首次公开前 |
| 2 | 商标检索与正式产品品牌决策（避开 `mo-` 词根族） | 产品化前 |
| 3 | Moho EULA 互操作条款法律意见 | `.moho` 导入器立项时 |
| 4 | 专利 FTO 检索（应用层变形与姿态空间机制） | 产品化 / 融资节点 |
| 5 | AI 通道隐私政策与数据流向声明 | 产品化时 |
