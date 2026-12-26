---
type: Reference
title: "mo2d v9.0 工程规格书目录（docs/specs/）"
description: mo2d v9.0 四篇核心工程 RFC 中文索引，严格映射《技术白皮书 v9.0》五公理与 formal/Mo2dV9/ Lean 4 机证内核。
tags: [index, specs, rfc, v9.0, zh-CN]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-25T15:11:37Z" }
---

[English](index.md) | **简体中文**

# mo2d v9.x 核心工程规格书（`docs/specs/`）

本目录收录严格落地《[技术白皮书 v9.1](../whitepaper-v9.zh-CN.md)》五条正交公理、并与 `formal/Mo2dV9/` Lean 4.14.0 机证内核逐模块对应的四篇底层工程 RFC：

* [01-curve-complex-and-scene-layout.zh-CN.md](01-curve-complex-and-scene-layout.zh-CN.md) - **RFC-001 (v9.0)**：`CurveComplex` 内存布局（`Vertex`、`CurveEdge`、`PosWeight > 0`、`BilateralColor`、`HalfEdge`、`Face`）、内禀无环 `SceneTree`、`WorldMachine` 与三元平权 `Op`（`Deform`、`Edit`、`Branch`）
* [02-diffusion-render-and-warp-gpu.zh-CN.md](02-diffusion-render-and-warp-gpu.zh-CN.md) - **RFC-002 (v9.0)**：双边扩散曲线与单遍渐变笔刷渲染、共边零缝隙填色、四态 `BlendMode`、正交 `clipFace` 与 16 步 RK4 $SE(2)$ SVF `WarpDAG` GPU 管线
* [03-matter-library-and-blendspace.zh-CN.md](03-matter-library-and-blendspace.zh-CN.md) - **RFC-003 (v9.1)**：标准 `Matter` 库（多元宇宙 `ActionTimeline` 与一级 `FrameSelector` 线、`SphereRigMatter` 双选择器 180° 转头融合、`SkeletonMatter`、`Stage3DMatter`、`ParticleMatter`、`BitmapMatter` 与解耦的 `PhysicsStep`）、可复合 `LawfulLens`、统一 `SimplexWeights` `BlendSpace` 与 `@std/*` 开箱预置资产
* [04-cocreate-diff-and-asset-protocol.zh-CN.md](04-cocreate-diff-and-asset-protocol.zh-CN.md) - **RFC-004 (v9.0)**：人机往复共创、三域分形语义缩放、结构作用域即能力（外部引用叶子与仅编辑当前节点）与唯一世界坐标系、无损 `Coalesce → SemanticDiff`、不相交自动 Rebase、`human_protected_safety`、MVCC `Branch` 与造车/开车 `EncapsulatedAsset` 端口协议

*（已被 v9.0 替代的旧 SF 时代 RFC-003 WAST 空间效应规格已归档至 [`docs/archive/sf-legacy/03-field-wast-abi.md`](../archive/sf-legacy/03-field-wast-abi.md)。）*
