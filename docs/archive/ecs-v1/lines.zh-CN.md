---
type: Design Document
title: "线到底：空间、时间、生成、流"
description: vision §0 第一性原理之下的**时间与流算子专题**(fold / slice)——两个普适算子、确定性即可走性、每条陈述在已交付门上的落点;描述性综合,不是与顶层本体论竞争的并行主张,也不是协议改动;为候选的生成关系切片铺概念地基(编号未定——C8 已被手势时间线占用)。
tags: [lines, ontology, timeline, fold, slice, streaming, events, generation, d35]
status: deprecated
generated: { by: zcode-agent/gemini-4-hydrogen, at: "2026-12-15T11:57:18Z" }
sources:
  - id: line-model-doc
    resource: /line-model.md
    title: "本 bundle:万物皆线(空间线:线、节点、三级属性、十大映射)"
  - id: relations-doc
    resource: /relations.md
    title: "本 bundle:关系即函数(§1.2 事件也是命令,§4 事件维度)"
  - id: architecture-doc
    resource: /architecture.md
    title: "本 bundle:架构草稿(§3.2 流式渲染:惰性帧流=把 tick→frame 纯函数变现)"
  - id: vernacular-doc
    resource: /vernacular.md
    title: "本 bundle:生活概念层(§6 验收门 N1–N5,N5=概念预算 ≤25 词根)"
  - id: roadmap-doc
    resource: /roadmap.md
    title: "本 bundle:路线图(C7 交互、C8 手势时间线;生成关系切片编号未定,本文件铺其地基)"
  - id: decisions-doc
    resource: /decisions.zh-CN.md
    title: "本 bundle:架构决策注册表(D7:时间真值是原始 tick 整数)"
  - id: log-doc
    resource: /log.md
    title: "本 bundle:变更日志(2026-11-17 hull 探针:转面→视觉外壳→三轴派生时间线)"
---

[English](lines.md) | **简体中文**

# 线到底：空间、时间、生成、流

本文件是 [vision.md](vision.zh-CN.md) §0 第一性原理之下的**时间与流算子专题**
(`fold`/`slice`),不是与顶层本体论竞争的并行主张。它是**描述性综合**(事后统一,不是新机制):
用这两个算子陈述引擎本来是什么,并逐条落到已交付的代码与门上。它**不提议任何协议改动**;
唯一的前瞻承诺是为编号未定的候选生成关系切片铺概念地基[^roadmap-doc]。

## 1. Owner 规范表述

原话照录(本节中文为原始规范表述;英文版对应位置附英译):

> 一切皆线

(项目座右铭,线模型的根基[^line-model-doc]。)

> 一条时间线可以是另外时间线的生成线

(2026-11-17,评审视觉外壳探针时提出;奠定"生成"句。)

> 流也是线

(2026-11-17,补齐四句本体论;奠定"流"句。)

由本会话综合出四句口号(agent 措辞,非 owner 原话)：**万物皆线,动即行走,
生即切片,流即行迹**。

## 2. 四句话,四个层级的线

| 层级 | 线 | 已落地的对应 |
|---|---|---|
| 空间 | 画的线:笔画、轮廓、骨架 | L0 模型——Line/Node,十大映射[^line-model-doc] |
| 时间 | 时间线:`t ↦ lines`,形状空间中的扫掠 | 参数+轨道采样;时间真值是原始 tick 整数(D7)[^decisions-doc] |
| 生成 | 生成线:时间线→时间线的算子 | hull 探针的 `lift`/`view`(转面→视觉外壳→三条派生时间线)[^log-doc] |
| 流 | 行走的线:帧流=时间线的采样行走;事件流=按 (tick, seq) 排序的事实线 | §3.2 流式渲染惰性帧流[^architecture-doc];C7 折叠事件前缀[^relations-doc];C8 P1 已实例化本句——事件流在视图时刻投影为只读 step 轨道泳道(`gesture/<target>`),绝不落文档(无双写),事实线变成可求值的线[^roadmap-doc] |

线与流的区别只是离散化与遍历:时间线是连续扫掠,帧流是它按 tick 的行走,
事件流是承载可逆事件节点的离散输入控制线。**确定性即可走性**:行走是纯函数,同一位置必得
同一帧——重放=从原点重走,seek=沿线重定位,frozen 哈希=行走途中钉下的不动点
(A1 门,P1-7 政策[^architecture-doc])。

## 3. 两个普适算子

上述每个机制都分解为对线的两种运算:

**fold**——沿一条线积分;升维(线→状态/工件/包络):

| fold 实例 | 已落地 |
|---|---|
| 按实体分片因果折叠(`0 → t`)→ `CausalStore(t)`（D35） | 运行时(`eval.rs`):事件前缀通道与重叠边沿(`FoldKernel::Discrete` → `SigmaSlot::Discrete`)与 240Hz `sim` Verlet 链/`particles` 纯数值 SoA(`FoldKernel::Integrate` → `SigmaSlot::VerletChain` / `ParticlePool`,`Fold` 内零中间渲染几何)沿双时钟调度推进,仅在存在订阅了 `Integrate` 上游的 `overlap` 边时按需锁步[^relations-doc] |
| 整条时间线 fold → hull 工件 | hull 探针:`lift` 把 12 帧剪影雕成切片堆栈[^log-doc] |

**slice**——横切一族;降维(包络→线):

| slice 实例 | 已落地 |
|---|---|
| 时间线在 `(CausalStore(t), t, Cone(Q))` 处 → 帧 / 依赖锥 | `evaluate(doc, tick)`(`All`)及面向子步积分、表面命中测试、动态 `overlap` 与 `ParticlePool` 惰性 `DerivedPaths` 物化的最小上游 `ConeSpec` 切片(子步余数走 `C⁰` 只读前瞻) |
| 实体在姿态处 → 派生时间线 | hull 探针:三条姿态轨迹下的 `view`[^log-doc] |
| 三视图 | 特例切片(同一次转面的 n=3 帧) |

视觉外壳探针、物理模拟与事件交互在运行时已彻底合流为同一架构:**`Frame(t) = Slice(doc, Fold(0 → t), t, All)`**。经济性由复合直接给出——在双时钟调度上将因果状态分片存储于按实体划分的 `CausalStore` 槽(`SigmaSlot`)(静态文档 0 步,按因果连通分量在各自 `(tick, σ_e)` 检查点表独立缓存),仅折叠 `Cone(Q)` 内的 `Fold` 槽位并对最小上游锥 `Cone(Q)` 按需惰性切片/物化 `DerivedPaths` 而不触碰无关网格或无关分量。这与 §3.2 的惰性帧流、损伤渲染的缓存层是同一个缓存结构
[^architecture-doc]:派生时间线就是实体的懒视图,从不整体物化。

## 4. 概念预算

就本专题的算子视角而言,成本是**一个名词、两个动词**:线、fold、slice。其余——动画、
流、事件、seek、重放、生成——都是被行走、被切片、被折叠的线,不是新原语。
它直接服务小白门预算(N5:≤25 词根[^vernacular-doc]);小白措辞归 vernacular.md,
此处只示意:动画=一条线走到头;拖进度条=在线上跳;录制=画下那条事实线;
导出=把行走写成字。

## 5. 它奠定什么,不奠定什么

奠定:候选的**生成关系切片**(编号未定——C8 已被同日确立的手势时间线占用)
——时间线→时间线的关系,`lift`(时间线→烘焙工件,确定性、带出处)与
`view`(工件×姿态轨迹→参数),与既有门文化逐字节咬合(探针即存在性证明
[^log-doc])。

**不**做:现在就把 fold/slice 暴露为用户原语;不动命令协议、格式、校验器;
也不主张任意两条时间线都可生成——生成要求共享底层模型(同一实体、两条轨迹),
这正是探针的包含门与雕刻单调门所断言的。已知硬边界从探针带过来:剪影可见性
(hull ⊇ 真体)、部分转角欠约束、非刚性作画欺骗,均留待专项切片文档决议。

[^line-model-doc]: 空间线模型:线、节点、三级属性、十大映射。
[^decisions-doc]: 决策 D7——时间真值是原始 tick 整数;fps 仅显示用。
[^relations-doc]: C7 事件维度——事件是输入控制线上的可逆节点;前缀按 (tick, seq) 折叠;空前缀退化为既有行为。
[^architecture-doc]: §3.2 流式渲染——惰性帧流;A1/P1-7 哈希冻结+目检政策;缓存即缓存层。
[^vernacular-doc]: N1–N5 小白门;N5 概念预算 ≤25 词根。
[^log-doc]: log.md 2026-11-17——hull 探针:转面→视觉外壳 lift→三条派生时间线,冻结为 `hull`,gate_hull 六断言。
[^roadmap-doc]: C7 交互已交付;C8(交互手势时间线)owner 同日确立并以 C8 P1 落地;生成关系切片尚无编号——本文件只铺其地基。
