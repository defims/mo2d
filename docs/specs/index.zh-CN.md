---
type: Reference
title: "mo2d 工程规格书目录（docs/specs/）"
description: mo2d 工程规格书子目录中文目录——英语为主语言，本页为 docs/specs/index.md 的中文孪生。
tags: [index, specs, zh-CN]
status: draft
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-19T08:37:35Z" }
---

[English](index.md) | **简体中文**

# mo2d 工程规格书目录（`docs/specs/`）

`mo2d` 线–场架构（SF）核心内核与标准库模块的独立工程与数学 RFC 规格文档。

* [01-stroke-arena-layout.md](01-stroke-arena-layout.zh-CN.md) - **RFC-001 (v3.0 / v8.0 SF, `mo2d-stroke`)**：射影笔画存储核布局、MVCC 叠层与严格可逆 `StrokeOp` 规范（64 字节缓存行 `ProjectiveRationalSegment` $\mathbb{R}\mathbb{P}^3$ 对数半径 $\rho = \ln(r/r_{\text{unit}})$ 与弧长解耦 `z_profile`、2 位纯几何标志 `IS_CLOSED | IS_CLIP`、顶层边界外设引脚、正交 MVCC `MvccBranchOverlay`、分段样条 `Split`/`Join`、重整三相 `StrokeOp`、血缘平坦分桶与显存常驻增量同步）。
* [02-field-sdf-gpu-pipeline.md](02-field-sdf-gpu-pipeline.zh-CN.md) - **RFC-002 (v3.0 / v8.0 SF, `mo2d-field-gpu`)**：统一场 SDF、$SE(2)$ 李代数旋量场与射影 GPU 渲染管线规范（$16 \times 16$ 瓦片裁剪、`ProjectiveRationalSegment` 对数半径解码 $r = r_{\text{unit}} e^{\rho}$、120Hz `se2_log`/`se2_exp_apply` WGSL 核消除 $160^\circ$ 焦散坍缩、连续深度 `smin_liquid`、$O(1)$ RBF 定期场折叠、MVCC 只读 `Overlay_k` 幽灵通道与奈奎斯特图集降级）。
* [03-field-wast-abi.md](03-field-wast-abi.zh-CN.md) - **RFC-003 (v3.0 / v6.0 SF, `mo2d-field-wast`)**：一元 `FieldFn` ABI、无内存纯值 SSA WAST 与异构硬件双目标下沉规范（Memoryless Pure-SSA 静态校验禁用 `memory.size`/`memory.grow`/`*.load`/`*.store` 并自动回退 CPU Wasm SIMD、合并统一 `$mo2d_field_fn_v3` 的 `sample_const_lut`/`read_pin_vec4`/`emit_push_tnzr`/`emit_projected_stroke` ABI、特征键 CoW 灵魂差分 $\Delta_{\text{style}}(f_k)$、`(L => R)` 降维编译及同血缘批处理核提升）。
* [04-field-manifold-3d-4d.md](04-field-manifold-3d-4d.zh-CN.md) - **RFC-004 (v5.0 SF, `mo2d-seeds`)**：高维流形二维操控场规范——3D 张量投影成线与可形变参考几何自动权重场（正向 `Project3DLineArt.wast` 3D 轮廓/折痕提取、分段消隐与破壳手绘灵魂差分，大一统于逆向可形变参考环 `ReferenceWeightField.wast`、边界 SDF 穹顶与测地权重分配）。
* [05-ai-stylus-protocol.md](05-ai-stylus-protocol.zh-CN.md) - **RFC-005 (v5.1 SF, `mo2d-stroke / ai-stylus`)**：人机同构虚拟笔触协议与零翻译直通规范（$<150\,\text{Tokens}/\text{环}$ 内禀拓扑空间摘要、局部 Frenet 标架无量纲坐标 `(u, n)` 与 `cross`/`mirror`/`center_of`/`canvas` 解析锚点、零翻译直通 `StrokeOp` / `TransactionEnvelope` 的流式原语 `push`/`draw`/`fork`/`snap`/`cut`/`?`/`pick`/`wast`，以及人手反向序列化少样本模仿闭环）。
