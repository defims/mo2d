[English](index.md) | **简体中文**

# mo2d v9.x 核心工程规格书（`docs/specs/`）

本目录收录严格落地《[技术白皮书 v9.1](../whitepaper-v9.zh-CN.md)》五条正交公理、并与 `formal/Mo2dV9/` Lean 4.14.0 机证内核逐模块对应的四篇底层工程 RFC：

* [01-curve-complex-and-scene-layout.zh-CN.md](01-curve-complex-and-scene-layout.zh-CN.md) - **RFC-001**：`CurveComplex` 几何真值模型、归纳 `SceneTree`、`WorldMachine` 与三元 `Op`。
* [02-diffusion-render-and-warp-gpu.zh-CN.md](02-diffusion-render-and-warp-gpu.zh-CN.md) - **RFC-002**：WGSL 缓冲 ABI、双边扩散曲线、`BlendMode`、`clipFace` 与 16 步 RK4 $SE(2)$ SVF GPU 管线。
* [03-matter-library-and-blendspace.zh-CN.md](03-matter-library-and-blendspace.zh-CN.md) - **RFC-003**：标准 `Matter` 库、`ActionTimeline`/`FrameSelector`、`BlendSpace` 与 `@std/*` 预置资产。
* [04-cocreate-diff-and-asset-protocol.zh-CN.md](04-cocreate-diff-and-asset-protocol.zh-CN.md) - **RFC-004**：人机往复共创、`SceneDigest`、`SemanticDiff`、MVCC `Branch`、语义缩放与造车/开车协议。

*（已被 v9.0 替代的旧 SF 时代 RFC-003 WAST 空间效应规格已归档至 [`docs/archive/sf-legacy/03-field-wast-abi.md`](../archive/sf-legacy/03-field-wast-abi.md)。）*
