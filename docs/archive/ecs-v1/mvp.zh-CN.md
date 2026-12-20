---
type: Task Brief
title: "Phase A(MVP)已完成里程碑归档:会动的触手 + 3D 静态场景"
description: Phase A 已完成归档记录——A1–A6 六件交付物、八条已达成完成定义及其测试门对应、当时的关键边界与取舍,以及指向 decisions.md 决策注册表与 roadmap.md 的指针;不再承载 Phase C 或远期新决议。
tags: [mvp, phase-a, archive, milestones, decisions]
status: deprecated
generated: { by: zcode-agent/tc-code-latest, at: 2026-12-05T15:42:52Z }
sources:
  - id: decisions-doc
    resource: /decisions.zh-CN.md
    title: "本 bundle:架构决策注册表 D1–D13(全项目唯一决策索引)"
  - id: roadmap-doc
    resource: /roadmap.zh-CN.md
    title: "本 bundle:路线图(Phase B/C 演进;Query ECS 两步落地)"
  - id: architecture-doc
    resource: /architecture.zh-CN.md
    title: "本 bundle:架构(§2.2.1 自举 ECS;§2.3 Query ECS 只读通道)"
  - id: log-doc
    resource: /log.md
    title: "本 bundle:变更日志(Phase A 实现、验收门、已知问题与风险留档)"
---

[English](mvp.md) | **简体中文**

# Phase A(MVP)已完成里程碑归档

> **已完成并归档。** Phase A 的封存记录:一条会动的 2D 触手 + 一个 z≠0 的 3D 静态场景,
> 全部经命令协议构建;AI 与手搓是两条同构的命令通道,引擎确定性执行、离线可播。六步验收门
> 与八条完成定义全部达成(当时 47 项测试全绿,哈希冻结于 `demo/frozen.json`[^log-doc])。
> **本文档此后不再承载 Phase C 或远期新决议**:决议见
> [decisions.md](decisions.zh-CN.md)[^decisions-doc],演进见
> [roadmap.md](roadmap.zh-CN.md)[^roadmap-doc]。

**一句话**:会动的触手 + 静态 z≠0 场景,全部经命令协议构建,确定性执行、离线可播。

## 1. MVP 范围与交付物(A1–A6)

六件范围:3D 就绪的线内核(无头离屏)、关系热路径(节点共享 / bind / track)、Tick 裸整数时间、
命令协议 + 校验器、格式 + 导出、最小舞台;A1 起全程由命令流驱动。全出(当时与现在):
位图网格、模拟、渐变、自定义关系、笔触样式库、导入器、多层/群组、BLOB 区、工程目录形态、协作。

| 步 | 交付物 | 验收门(✅ 已达成) | 测试门 |
|---|---|---|---|
| A1 | 线内核 + 3D 就绪离屏渲染 | 命令流建变宽触手线与 z≠0 三角面/线框;渲染哈希冻结 | `gate_a1.rs`(4) |
| A2 | 节点共享 + 骨架 + 绑定 | 折线骨架驱动变形;未绑定阴性对照不变形 | `gate_a2.rs`(4) |
| A3 | 轨道 + Tick + 播放 | 关键帧 Tick 升序;Linear/Bezier 可切换;循环逐帧可复现 | `gate_a3.rs`(5) |
| A4 | 命令协议 + MCP + 校验器 | 重放 A1–A3;AI 经 MCP 三命令从零重建;schema 拒坏文档 | `gate_a4.rs`(5) |
| A5 | 格式 + 导出 + 离线闭环 | round-trip 字节相等;关闭 AI 会话后播放/导出逐帧一致 | `gate_a5.rs`(4) |
| A6 | 最小舞台 | 五操作(画/拖/连/播放/点按)、零控件;手搓与 AI 命令流同构 | `gate_a6.rs`(2) |

## 2. 完成定义(八条,全部已达成)

| # | 条目 | 状态 | 对应测试门 |
|---|---|---|---|
| 1 | **AI 编译**:AI 经 MCP 从零搭出触手并导出;下限=预录命令流(伪 AI)必须通过 | ✅ 已达成 | `a4_mcp_builds_tentacle_from_zero`,`a4_recorded_streams_replay_to_frozen_bytes` |
| 2 | **字节级复现**:重放 → 保存 → 逐字节一致(协议版本字段保证旧流永可重放) | ✅ 已达成 | `a4_recorded_streams_replay_to_frozen_bytes`,`a4_determinism_gate` |
| 3 | **离线一致**(能力即数据):无 AI 会话,打开/播放/导出与在线逐帧一致 | ✅ 已达成 | `a5_export_manifest_matches_online` |
| 4 | **持久化**:round-trip 字节相等;未知键透传 | ✅ 已达成 | `a5_round_trip_byte_equal`,`a5_unknown_keys_pass_through` |
| 5 | **求值吞吐**:合成压力文档 1 万节点,单帧求值 < 16ms(CPU) | ✅ 已达成——**并已被 Phase B 10 万节点实测超越**:`throughput_100k_eval_under_16ms` debug 中位约 4.8ms,owner 批准的 wgpu 路径 100k@60fps release 中位 4.17ms[^roadmap-doc] | `throughput_10k_nodes_under_16ms`,`throughput_100k_eval_under_16ms`,`gate_b1gpu.rs` |
| 6 | **校验器在岗**:schema 拒坏文档;确定性门拦住非确定产出 | ✅ 已达成 | `a4_schema_rejects_bad_documents`,`a4_stream_rejection`,`a4_determinism_gate` |
| 7 | **直接操纵等价**(A6):手搓触手命令流与 AI 路径同构 | ✅ 已达成 | `a6_hand_and_ai_paths_isomorphic`,`a6_stage_five_operations_all_commands` |
| 8 | **3D 特例验证**(A1):z≠0 静态场景可建可渲,哈希冻结 | ✅ 已达成 | `a1_scene3d_static_frozen`,`a1_render_deterministic` |

## 3. 关键边界与当时取舍

- **仅验证单向命令流**:MVP 只验了命令*写入*引擎(apply/list/screenshot)与同路径重放,
  **未含 AI 只读查询**:`Query ECS` 属后续两步落地——先在 v1 模型上给 MCP 补齐只读文档查询,
  再随 ECS 与自举注册表升级为完整 ECS 世界查询(含元数据实体),作为 C1 前置件
  ([architecture.md](architecture.zh-CN.md) §2.3、[ai-interaction.md](ai-interaction.zh-CN.md) §4.1)[^architecture-doc]。
- **尚无 D12/ECS**:as-built 真值层是 v1 扁平模型 `lines` + `relations`(仍是线级
  `fill_on`/`stroke_on`)。线/图形拆分(D12)与 flecs 式自举 ECS 单一真值层(D13)为设计已定、
  引擎重构待做——见[决策注册表](decisions.zh-CN.md)[^decisions-doc]。
- **3D**:永不单独支持,转为 2D 支持(D11);渲染器内部保持 3D(D6),灯光/材质/3D 导航/
  工作平面/深度拾取/glTF 改为 2D 原生切片或删除,永不建设 3D 创作/交互界面。
- **CPU oracle 先行**:单轨 CPU 求值,MVP 无 GPU(Phase B 经 owner 批准落地 wgpu 加速路径);
  插值 Linear/Bezier(im 0/9)、step(im=3) 随 C7 加入;单骨骼投影距离绑定;全量重算而非失效(后置 B1)。
- **五操作零控件**:缺什么让 AI 出命令,不往视口加控件;MCP 三命令起步,补=加新版不改旧版(D2);
  殊途同归的命令重整声明为已知边界,未验证。

规划阶段的历次状态表与版本沿革(v2→v5)已从正文撤下,全部历史均在
[log.md](log.md)[^log-doc] 留档。

## 4. 决策与后续演进指针

- **冻结决策 D1–D13**:[decisions.md](decisions.zh-CN.md) 是全项目唯一决策索引(按语义分组,
  逐项标注落地状态);本文档只记录 Phase A,正文提及的 D2/D6/D11/D12/D13 一律以该索引为准[^decisions-doc]。
- **Phase B/C 及以后**:[roadmap.md](roadmap.zh-CN.md)——Phase B 全量落地(含 10 万节点 GPU 路径);
  Phase C 切片继续;只读通道两步落地、排在 C1 之前[^roadmap-doc]。
- **ECS 目标真值层 / 查询通道 / 变更历史**:[architecture.md](architecture.zh-CN.md) §2.2.1/§2.3、
  [ai-interaction.md](ai-interaction.zh-CN.md) §4.1、[log.md](log.md)[^architecture-doc][^log-doc]。

[^decisions-doc]: 本 bundle:decisions.md——架构决策注册表 D1–D13。
[^roadmap-doc]: 本 bundle:roadmap.md——Phase B/C 演进与 Query ECS 两步落地。
[^architecture-doc]: 本 bundle:architecture.md——§2.2.1 自举 ECS、§2.3 Query ECS 只读通道。
[^log-doc]: 本 bundle:log.md——Phase A 实现、验收门、已知问题与风险留档。
