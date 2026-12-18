---
type: Reference
title: "mo2d 工程规格书目录（docs/specs/）"
description: mo2d 工程规格书子目录中文目录——英语为主语言，本页为 docs/specs/index.md 的中文孪生。
tags: [index, specs, zh-CN]
status: draft
generated: { by: zcode-agent/gemini-4-hydrogen, at: "2026-12-18T08:54:40Z" }
---

[English](index.md) | **简体中文**

# mo2d 工程规格书目录（`docs/specs/`）

`mo2d` 线–场架构（SF）核心内核与标准库模块的独立工程与数学 RFC 规格文档。

* [01-stroke-arena-layout.md](01-stroke-arena-layout.zh-CN.md) - **RFC-001 (v5.1 SF, `mo2d-stroke`)**：笔画存储核布局、`StrokeOp` 事务枚举与显存常驻内存规范（`Stroke` 世代索引 SoA、血缘平坦分桶与 64 位 `child_lineage_mask`、拓扑静默锁存、显存常驻 `DirtyBufferSlice` 增量同步、零编辑器位 `stroke_flags`、`MembranePin`、`FieldPayload`、三相归约及直通 `enum StrokeOp` / `TransactionEnvelope`）。
* [02-field-sdf-gpu-pipeline.md](02-field-sdf-gpu-pipeline.zh-CN.md) - **RFC-002 (v5.0 SF, `mo2d-field-gpu`)**：统一场、液态融合、RBF 逆流形与奈奎斯特 SDF 降级渲染管线规范（$16 \times 16$ 瓦片裁剪、二次有理贝塞尔胶囊 SDF 与环绕数、尖角保护型 `smin`、RBF 逆采样、残影动态模糊、亚像素奈奎斯特 SDF 图集自动降级与 `MAX_SEGS_PER_TILE = 64` 熔断）。
* [03-field-wast-abi.md](03-field-wast-abi.zh-CN.md) - **RFC-003 (v5.0 SF, `mo2d-field-wast`)**：纯函数 WAST 场 ABI、张量成线与异构硬件双目标下沉规范（`mo2d_stroke::*` / `mo2d_field::emit_*`、统一泛函 $\Pi_{\text{wast}}$、确定性特征键破壳手绘差分 $\Delta_{\text{style}}(f_k)$、连线绑定、Phase-1 WGSL Compute AOT vs Phase-2/3 CPU Wasm SIMD JIT 分流及同血缘批处理核提升）。
* [04-field-manifold-3d-4d.md](04-field-manifold-3d-4d.zh-CN.md) - **RFC-004 (v5.0 SF, `mo2d-seeds`)**：高维流形二维操控场规范——3D 张量投影成线与可形变参考几何自动权重场（正向 `Project3DLineArt.wast` 3D 轮廓/折痕提取、分段消隐与破壳手绘灵魂差分，大一统于逆向可形变参考环 `ReferenceWeightField.wast`、边界 SDF 穹顶与测地权重分配）。
* [05-ai-stylus-protocol.md](05-ai-stylus-protocol.zh-CN.md) - **RFC-005 (v5.1 SF, `mo2d-stroke / ai-stylus`)**：人机同构虚拟笔触协议与零翻译直通规范（$<150\,\text{Tokens}/\text{环}$ 内禀拓扑空间摘要、局部 Frenet 标架无量纲坐标 `(u, n)` 与 `cross`/`mirror`/`center_of`/`canvas` 解析锚点、零翻译直通 `StrokeOp` / `TransactionEnvelope` 的流式原语 `push`/`draw`/`fork`/`snap`/`cut`/`?`/`pick`/`wast`，以及人手反向序列化少样本模仿闭环）。
