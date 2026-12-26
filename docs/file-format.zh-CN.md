---
type: Design Document
title: "mo2d v9.1 文件格式规范（.mo2d）"
description: mo2d v9.1 的字节确定性文件格式规范——目录工程与单文件包双形态容器，完整序列化 CurveComplex、归纳 SceneTree、标准 Matter 库（含带稀疏 Track<τ> 关键帧的多元宇宙 ActionTimeline 与一级 FrameSelector）、EncapsulatedAsset、Op 日志、关键帧级人类保护集与不可变媒体块。
tags: [file-format, mo2d, v9.1, serialization, determinism, curve-complex, scene-tree, encapsulated-asset, action-timeline, frame-selector, sparse-track, zh-CN]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-26T08:27:31Z" }
sources:
  - id: whitepaper-v9
    resource: /whitepaper-v9.zh-CN.md
    title: "本 bundle:技术白皮书 v9.1"
  - id: rfc-001
    resource: /specs/01-curve-complex-and-scene-layout.zh-CN.md
    title: "本 bundle:RFC-001"
  - id: rfc-003
    resource: /specs/03-matter-library-and-blendspace.zh-CN.md
    title: "本 bundle:RFC-003"
  - id: rfc-004
    resource: /specs/04-cocreate-diff-and-asset-protocol.zh-CN.md
    title: "本 bundle:RFC-004"
---

[English](file-format.md) | **简体中文**

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# mo2d v9.1 文件格式规范（`.mo2d`）

`.mo2d` 格式以**字节级确定性**持久化完整 v9.1 `WorldState`（键名排序、零墙钟时间戳、规范数值格式、临时文件+原子重命名写入、未知字段向前兼容透传，并 100% 向前兼容 `"schema": "mo2d/v9.0"` 文档）[^whitepaper-v9][^rfc-001]。

---

## 1. 双形态容器（像素级渲染一致）

1. **目录工程形态**（适配 Git 与代码审阅）：
   - `document.mo2d.json` —— 规范 JSON 信封（`"schema": "mo2d/v9.0"`）。
   - `assets/` —— `BitmapMatter`（PNG/PSD）等引用的只读内容寻址媒体块。
2. **单文件包形态（`*.mo2d`）**（分发与团队交付）：
   - 规范 JSON 信封后接 `--BLOBS--` 分隔符与按字典序排列、带长度前缀的不可变二进制块。
   - 打包与解包绝对无损；目录形态与单文件包形态渲染输出**像素字节完全一致**。

---

## 2. 规范文档信封（`"schema": "mo2d/v9.0"`，兼容 v9.1）

```json
{
  "schema": "mo2d/v9.0",
  "timeUnit": "ticks_254016000000_per_sec",
  "complex": {
    "vertices": [
      { "id": 0, "x": 0, "y": 0, "rho": 0, "prev": [0, 0, 0], "topoEpoch": 1 },
      { "id": 1, "x": 200, "y": 0, "rho": 0, "prev": [200, 0, 0], "topoEpoch": 1 }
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
      },
      {
        "id": 1,
        "vStart": 1, "vEnd": 0,
        "ctrl": [100, 40, 0],
        "posWeight": 1.0,
        "topoEpoch": 1,
        "colorStart": { "left": [0.95, 0.85, 0.80, 1], "right": [0.85, 0.65, 0.62, 1], "softness": 4.0 },
        "colorEnd":   { "left": [0.95, 0.85, 0.80, 1], "right": [0.85, 0.65, 0.62, 1], "softness": 4.0 }
      }
    ],
    "faces": [
      {
        "id": 0,
        "halfEdges": [
          { "edge": 0, "forward": true },
          { "edge": 1, "forward": true }
        ],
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
  "matters": [
    {
      "kind": "actionTimeline",
      "id": 40,
      "name": "main.global",
      "parentOrigin": null,
      "isMainDefault": true,
      "cursorTick": 63504000000,
      "durationTicks": 254016000000,
      "looping": true,
      "topoEpoch": 1
    },
    {
      "kind": "actionTimeline",
      "id": 41,
      "name": "action.wave",
      "parentOrigin": [40, 0],
      "isMainDefault": false,
      "cursorTick": 63504000000,
      "durationTicks": 254016000000,
      "looping": true,
      "topoEpoch": 1,
      "tracks": [
        {
          "target": { "kind": "portValue", "portId": "head.yaw" },
          "domain": "isomorphic",
          "keys": [
            { "tick": 0, "value": { "kind": "scalar", "value": 0 }, "easing": { "kind": "cubicBezier", "x1": 420, "y1": 0, "x2": 580, "y2": 1000 } },
            { "tick": 127008000000, "value": { "kind": "scalar", "value": 1000 }, "easing": { "kind": "linear" } }
          ]
        },
        {
          "target": { "kind": "sceneVisible", "nodeId": 0 },
          "domain": "heteromorphic",
          "keys": [
            { "tick": 0, "value": { "kind": "bool", "value": true }, "easing": { "kind": "step" } },
            { "tick": 127008000000, "value": { "kind": "bool", "value": false }, "easing": { "kind": "step" } }
          ]
        }
      ]
    },
    {
      "kind": "frameSelector",
      "id": 43,
      "name": "selector.clip",
      "targetTimeline": 41,
      "frameTick": 250,
      "weight": 1000,
      "minTick": 0,
      "maxTick": 254016000000,
      "entries": [
        { "timelineId": 41, "frameTick": 250, "weight": 1000 }
      ]
    }
  ],
  "warpDag": [],
  "assets": [],
  "humanProtected": [],
  "humanProtectedKeyframes": [
    { "timelineId": 41, "targetKey": "sceneVisible:0", "tick": 127008000000 }
  ],
  "opLog": []
}
```

以下可选规范字段在为空或取默认值时省略，以保持最小字节输出：
- 任意 `SceneNode` 上：`"assetRef"`（`u32`，为 `null` 时省略）、可选显式 `"assetKind"`（`"owned" | "external"`，为 `null` 时省略；用于显式区分空自有资产与不可下钻外部引用，旧版 `.mo2d/v9.0` 省略时回退至 `children.length === 0`）与旧版兼容位 `"sealed"`（`bool`，为 `false` 时省略，仅作 `.mo2d/v9.0` 线格式向后兼容保留）。
- 根信封上：`"warpRank"`、`"publicPorts"`、`"portValues"`、`"humanProtectedKeyframes"` 以及 `"exact3DResiduals"`（每项为 `{ vertexId, dx, dy, yawDeg?, pitchDeg? }`）。

旧版 v9.0 的 `"kind": "timeline"` 条目在加载期继续完全兼容，并无缝映射为单宇宙时间轴求值[^rfc-003]。

---

## 3. 加载期结构不变量校验

所有解析器在接收文档前必须强制校验 v9.1 机证不变量：
1. **`PosWeight > 0`**：每条 `CurveEdge.posWeight` 严格为正；负数、零或 NaN 立即拒收。
2. **`StrictFaceClosed`**：每个 `Face.halfEdges` 非空且首尾顶点严格闭环。
3. **归纳 `SceneTree`（零空间变换）**：`scene` 严格按嵌套 `children` 树结构解析（绝无平坦 `parentId` 指针，加载期即根除成环可能，且不含任何空间 `transform`/`offset` 字段）。每个 `clipFace` 必须引用已存在的 `Face.id`，可选 `assetRef` 配合可选 `assetKind`（`"owned" | "external"`，旧版 `.mo2d/v9.0` 省略时回退至 `children: []`）；旧版 `sealed` 仅作 `.mo2d/v9.0` 线格式兼容接收。
4. **`WarpDagAcyclic`（扩展覆盖多元时间线与选择器）**：将显式 `warpDag` 边与隐式跨时间线依赖边（`ActionTimeline.parentOrigin -> ActionTimeline.id`、`FrameSelector.id -> FrameSelector.targetTimeline` 以及 `FrameSelector.id -> entries[].timelineId`）合并后统一执行拓扑环检测（`warpDag_no_cycle`），任何长度 $k \ge 1$ 的有向环（含动作互引用递归 $A \to B \to A$）立即拒收。
5. **多元宇宙 `ActionTimeline` 与 `FrameSelector` 完整性**：
   - 单个世界内至多允许一条 `ActionTimeline` 声明 `"isMainDefault": true`（唯一默认主宇宙）。
   - 每个非空 `parentOrigin: [parentId, forkTick]` 必须引用 `matters[]` 中已存在的 `ActionTimeline` 或 `Timeline`。
   - 每个 `FrameSelector` 要求 `minTick <= maxTick`、`weight` 严格约束在 `[0, 1000]` 闭区间内，且 `targetTimeline` 引用 `matters[]` 中已存在的 `ActionTimeline` 或 `Timeline`（不得指向自身）。
   - 可选的 `entries[]` 非所有权引用槽位（`{ timelineId, frameTick, weight, minTick?, maxTick? }`）禁止自引用（`timelineId != selector.id`）及同一选择器内重复的 `timelineId`；每个槽位必须引用 `matters[]` 中已存在的时间线，且 `weight` 在 `[0, 1000]` 内、解析后的 `minTick <= maxTick`。
6. **`EncapsulatedAsset` 封装边界**：`assets[]` 中每个资产清晰分离 `publicPorts`（`List PortSpec`）与私有 `privateComplex`/`privateMatters`，确保 `Capability::Driver` 宿主（父节点与 `assetKind: "external"` 引用）仅经公开端口驱动资产而不暴露内部绑定写入[^rfc-004]。
7. **规范时间单位**：`ActionTimeline` 与兼容 `TimelineMatter` 关键帧采用精确整数 `Tick`（`254,016,000,000 ticks/s`，精确整除 24/25/30/48/50/60/120/240 fps 及 44.1/48 kHz 音频采样率）。
8. **稀疏 `Track<τ>` 与关键帧保护完整性**：
   - `ActionTimeline.tracks` 在加载期为可选字段（缺省为 `[]`，100% 向后兼容既有文档）。
   - 每条轨道的 `keys[]` 必须按 `tick` **严格升序排列**（禁止重复 `tick`，且 `tick >= 0`）。
   - 所有声明 `"domain": "heteromorphic"` 的轨道（包括 `sceneVisible`）其每个关键帧缓动必须严格锁定为 `{"kind": "step"}`，否则加载期立即拒收。
   - 三次贝塞尔缓动控制点横坐标 `x1, x2` 必须落在 `[0, 1000]` 区间内，保证时间到进度的单调可逆性。
   - `humanProtectedKeyframes` 在加载期为可选字段（缺省为 `[]`），保存时按 `(timelineId, targetKey, tick)` 规范排序，保障 AI 合并绝不静默覆盖人类钉选的关键帧（`human_protected_safety`）。
