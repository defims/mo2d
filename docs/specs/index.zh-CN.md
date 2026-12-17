---
type: Reference
title: "mo2d 工程规格书目录（docs/specs/）"
description: mo2d 工程规格书子目录中文目录——英语为主语言，本页为 docs/specs/index.md 的中文孪生。
tags: [index, specs, zh-CN]
status: draft
generated: { by: zcode-agent/gemini-4-hydrogen, at: "2026-12-17T08:01:16Z" }
---

[English](index.md) | **简体中文**

# mo2d 工程规格书目录（`docs/specs/`）

`mo2d` 标准库固化母本与运行时模块的独立工程与数学 RFC 规格文档。

* [01-kernel-data-layout.md](01-kernel-data-layout.zh-CN.md) - **RFC-001**：双缓冲拓扑存储核与三相代数归约内存规范（`#[repr(C)]` 世代索引 SoA、`MembranePin`、`LoopPayload`、三相分层代数归约、AI 高密度 S-DSL）。
* [02-unified-sdf-shader.md](02-unified-sdf-shader.zh-CN.md) - **RFC-002**：统一场、液态融合与 RBF 逆流形 GPU 渲染管线规范（$16 \times 16$ 瓦片裁剪、二次有理贝塞尔胶囊 SDF 与环绕数、尖角保护型 `smin`、RBF 微分同胚逆采样、残影动态模糊与 AI 幽灵线）。
* [03-wast-effect-abi.md](03-wast-effect-abi.zh-CN.md) - **RFC-003**：纯函数 WAST 沙盒 ABI、视觉规则降维编译与空间代数效应协议（字节码校验铁律、连线几何签名绑定、`L => R` 降维编译、`perform_spatial_effect` 冒泡路由）。
* [04-manifold-guides-3d-4d.md](04-manifold-guides-3d-4d.zh-CN.md) - **RFC-004**：3D/4D 流形展开操纵环与球面融合数学规范（`SphericalCompassLoop`、`CyclicOrbitLoop`、`Manifold4DRig` / `Rotor4D.wast` 克利福德双旋转、四极点 RBF 椭球球面耦合、$\eta_{\text{persp}}$ 透视膨胀、`ZOrderDelta` 动态 Z 序翻转、环膜裁剪与 Hermite $360^\circ$ SDF 接力转面）。
