---
type: Design Document
title: "mo2d v9.0 文件格式规范（.mo2d）"
description: mo2d v9.0 的字节确定性文件格式规范——目录工程与单文件包双形态容器，完整序列化 CurveComplex、归纳 SceneTree、标准 Matter 库、EncapsulatedAsset（私有库 + PublicInterface）、Op 日志与不可变媒体块。
tags: [file-format, mo2d, v9.0, serialization, determinism, curve-complex, scene-tree, encapsulated-asset, zh-CN]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-20T15:18:13Z" }
sources:
  - id: whitepaper-v9
    resource: /whitepaper-v9.zh-CN.md
    title: "本 bundle:技术白皮书 v9.0"
  - id: rfc-001
    resource: /specs/01-curve-complex-and-scene-layout.zh-CN.md
    title: "本 bundle:RFC-001 (v9.0)"
  - id: rfc-004
    resource: /specs/04-cocreate-diff-and-asset-protocol.zh-CN.md
    title: "本 bundle:RFC-004 (v9.0)"
---

[English](file-format.md) | **简体中文**

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# mo2d v9.0 文件格式规范（`.mo2d`）

`.mo2d` 格式以**字节级确定性**持久化完整 v9.0 `WorldState`（键名排序、零墙钟时间戳、规范数值格式、临时文件+原子重命名写入、未知字段向前兼容透传）[^whitepaper-v9][^rfc-001]。

---

## 1. 双形态容器（像素级渲染一致）

1. **目录工程形态**（适配 Git 与代码审阅）：
   - `document.mo2d.json` —— 规范 JSON 信封（`"schema": "mo2d/v9.0"`）。
   - `assets/` —— `BitmapMatter`（PNG/PSD）等引用的只读内容寻址媒体块。
2. **单文件包形态（`*.mo2d`）**（分发与团队交付）：
   - 规范 JSON 信封后接 `--BLOBS--` 分隔符与按字典序排列、带长度前缀的不可变二进制块。
   - 打包与解包绝对无损；目录形态与单文件包形态渲染输出**像素字节完全一致**。

---

## 2. 规范文档信封（`"schema": "mo2d/v9.0"`）

```json
{
  "schema": "mo2d/v9.0",
  "timeUnit": "ticks_254016000000_per_sec",
  "complex": {
    "vertices": [
      { "id": 0, "x": 0, "y": 0, "rho": 0, "prev": [0, 0, 0], "topoEpoch": 1 }
    ],
    "edges": [
      {
        "id": 0,
        "vStart": 0, "vEnd": 1,
        "ctrl": [100, -40, 0],
        "posWeight": 1.0,
        "topoEpoch": 1,
        "colorStart": { "left": [0.95, 0.85, 0.80, 1], "right": [0.85, 0.65, 0.62, 1], "softness": 4.0 },
        "colorEnd":   { "left": [0.95, 0.85, 0.80, 1], "right": [0.85, 0.65, 0.62, 1], "softness": 4.0 }
      }
    ],
    "faces": [
      {
        "id": 0,
        "halfEdges": [{ "edge": 0, "forward": true }],
        "fill": { "kind": "diffusionHarmonic" },
        "topoEpoch": 1
      }
    ]
  },
  "scene": {
    "id": 0,
    "visible": true,
    "opacity": 1000,
    "blend": "normal",
    "clipFace": null,
    "payload": { "kind": "empty" },
    "children": []
  },
  "matters": [],
  "warpDag": [],
  "assets": [],
  "humanProtected": [],
  "opLog": []
}
```

---

## 3. 加载期结构不变量校验

所有解析器在接收文档前必须强制校验 v9.0 机证不变量：
1. **`PosWeight > 0`**：每条 `CurveEdge.posWeight` 严格为正；负数、零或 NaN 立即拒收。
2. **`StrictFaceClosed`**：每个 `Face.halfEdges` 非空且首尾顶点严格闭环。
3. **归纳 `SceneTree`**：`scene` 严格按嵌套 `children` 树结构解析（绝无平坦 `parentId` 指针，加载期即根除成环可能），且每个 `clipFace` 必须引用已存在的 `Face.id`。
4. **`WarpDagAcyclic`**：对 `warpDag` 执行拓扑环检测（`warpDag_no_cycle`），任何长度 $k \ge 1$ 的有向环立即拒收。
5. **`EncapsulatedAsset` 封装边界**：`assets[]` 中每个资产清晰分离 `publicPorts`（`List PortSpec`）与受封存的 `privateComplex`/`privateMatters`，确保 `Capability::Driver` 宿主无需暴露内部绑定即可安全驱动资产[^rfc-004]。
6. **规范时间单位**：`TimelineMatter` 关键帧采用精确整数 `Tick`（`254,016,000,000 ticks/s`，精确整除 24/25/30/48/50/60/120/240 fps 及 44.1/48 kHz 音频采样率）。
