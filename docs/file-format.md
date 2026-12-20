---
type: Design Document
title: "mo2d v9.0 File Format (.mo2d)"
description: Canonical byte-deterministic file format for mo2d v9.0 — dual directory-project and single-file package container serializing CurveComplex, inductive SceneTree, Matter library, EncapsulatedAsset (privateComplex + PublicInterface), Op logs, and immutable media blobs.
tags: [file-format, mo2d, v9.0, serialization, determinism, curve-complex, scene-tree, encapsulated-asset]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-20T15:18:13Z" }
sources:
  - id: whitepaper-v9
    resource: /whitepaper-v9.md
    title: "This bundle: Technical Whitepaper v9.0"
  - id: rfc-001
    resource: /specs/01-curve-complex-and-scene-layout.md
    title: "This bundle: RFC-001 (v9.0)"
  - id: rfc-004
    resource: /specs/04-cocreate-diff-and-asset-protocol.md
    title: "This bundle: RFC-004 (v9.0)"
---

**English** | [简体中文](file-format.zh-CN.md)

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# mo2d v9.0 File Format (`.mo2d`)

The `.mo2d` format persists a complete v9.0 `WorldState` with **byte-level determinism** (sorted keys, zero wall-clock timestamps, canonical numeric formatting, atomic temp+rename writes, unknown-key passthrough for forward compatibility)[^whitepaper-v9][^rfc-001].

---

## 1. Dual Container Forms (Byte-Identical Rendering)

1. **Project Directory Form** (Git/diff-friendly authoring):
   - `document.mo2d.json` — canonical JSON envelope (`"schema": "mo2d/v9.0"`).
   - `assets/` — immutable content-addressed blobs referenced by `BitmapMatter` (PNG/PSD) and external media.
2. **Single-File Package Form (`*.mo2d`)** (distribution & studio handoff):
   - Canonical JSON envelope followed by a `--BLOBS--` separator and length-delimited, lexicographically sorted immutable binary blobs.
   - Packing and unpacking are lossless; rendering a directory project and its packed `.mo2d` produces **byte-identical pixels**.

---

## 2. Canonical Document Envelope (`"schema": "mo2d/v9.0"`)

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

## 3. Structural Validation Rules on Load

Every loader enforces the v9.0 Lean 4 invariants before accepting a document:
1. **`PosWeight > 0`**: Every `CurveEdge.posWeight` is strictly positive; negative/zero/NaN weights fail validation immediately.
2. **`StrictFaceClosed`**: Every `Face.halfEdges` list is non-empty and forms a closed head-to-tail vertex cycle.
3. **Inductive `SceneTree`**: `scene` is parsed strictly as nested `children` JSON objects (no flat `parentId` pointers, making cycles impossible on load), and every `clipFace` references an existing `Face.id`.
4. **`WarpDagAcyclic`**: `warpDag` directed edges undergo topological cycle check (`warpDag_no_cycle`); any cycle of length $k \ge 1$ is rejected.
5. **`EncapsulatedAsset` Boundary**: Each item in `assets[]` separates `publicPorts` (`List PortSpec`) from sealed `privateComplex`/`privateMatters` so `Capability::Driver` hosts can load and animate assets without exposing internal rig edits[^rfc-004].
6. **Canonical Time**: `TimelineMatter` keyframes use exact integer `Tick` (`254,016,000,000 ticks/sec`, divisible cleanly by 24, 25, 30, 48, 50, 60, 120, 240 fps and 44.1/48 kHz audio).
