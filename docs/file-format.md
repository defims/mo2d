---
type: Design Document
title: "mo2d v9.1 File Format (.mo2d)"
description: Canonical byte-deterministic file format for mo2d v9.1 — dual directory-project and single-file package container serializing CurveComplex, inductive SceneTree, Matter library (including multiverse ActionTimeline with sparse Track<τ> keyframes and first-class FrameSelector), EncapsulatedAsset, Op logs, keyframe protection sets, and immutable media blobs.
tags: [file-format, mo2d, v9.1, serialization, determinism, curve-complex, scene-tree, encapsulated-asset, action-timeline, frame-selector, sparse-track]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-26T04:00:00Z" }
sources:
  - id: whitepaper-v9
    resource: /whitepaper-v9.md
    title: "This bundle: Technical Whitepaper v9.1"
  - id: rfc-001
    resource: /specs/01-curve-complex-and-scene-layout.md
    title: "This bundle: RFC-001 (v9.1)"
  - id: rfc-003
    resource: /specs/03-matter-library-and-blendspace.md
    title: "This bundle: RFC-003 (v9.1)"
  - id: rfc-004
    resource: /specs/04-cocreate-diff-and-asset-protocol.md
    title: "This bundle: RFC-004 (v9.1)"
---

**English** | [简体中文](file-format.zh-CN.md)

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# mo2d v9.1 File Format (`.mo2d`)

The `.mo2d` format persists a complete v9.1 `WorldState` with **byte-level determinism** (sorted keys, zero wall-clock timestamps, canonical numeric formatting, atomic temp+rename writes, unknown-key passthrough, and 100% backward compatibility with `"schema": "mo2d/v9.0"`)[^whitepaper-v9][^rfc-001].

---

## 1. Dual Container Forms (Byte-Identical Rendering)

1. **Project Directory Form** (Git/diff-friendly authoring):
   - `document.mo2d.json` — canonical JSON envelope (`"schema": "mo2d/v9.0"`).
   - `assets/` — immutable content-addressed blobs referenced by `BitmapMatter` (PNG/PSD) and external media.
2. **Single-File Package Form (`*.mo2d`)** (distribution & studio handoff):
   - Canonical JSON envelope followed by a `--BLOBS--` separator and length-delimited, lexicographically sorted immutable binary blobs.
   - Packing and unpacking are lossless; rendering a directory project and its packed `.mo2d` produces **byte-identical pixels**.

---

## 2. Canonical Document Envelope (`"schema": "mo2d/v9.0"`, v9.1 Compatible)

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

Optional canonical fields omitted when empty/default for minimal byte output:
- On any `SceneNode`: `"assetRef"` (`u32`, omitted when `null`), optional explicit `"assetKind"` (`"owned" | "external"`, omitted when `null`; disambiguates empty owned assets from non-drillable external references—when omitted on legacy `.mo2d/v9.0` files, falls back to `children.length === 0`), and legacy `"sealed"` (`bool`, omitted when `false`, retained solely for `.mo2d/v9.0` wire compatibility).
- On the root envelope: `"warpRank"`, `"publicPorts"`, `"portValues"`, `"humanProtectedKeyframes"`, and `"exact3DResiduals"` (each entry `{ vertexId, dx, dy, yawDeg?, pitchDeg? }`).

Legacy v9.0 `"kind": "timeline"` entries remain accepted identically on load and map cleanly onto single-universe timeline evaluation[^rfc-003].

---

## 3. Structural Validation Rules on Load

Every loader enforces the v9.1 Lean 4 invariants before accepting a document:
1. **`PosWeight > 0`**: Every `CurveEdge.posWeight` is strictly positive; negative/zero/NaN weights fail validation immediately.
2. **`StrictFaceClosed`**: Every `Face.halfEdges` list is non-empty and forms a closed head-to-tail vertex cycle.
3. **Inductive `SceneTree` (Zero Spatial Transform)**: `scene` is parsed strictly as nested `children` JSON objects (no flat `parentId` pointers, making cycles impossible on load, and zero spatial `transform`/`offset` fields). Every `clipFace` must reference an existing `Face.id`, and optional `assetRef` distinguishes port-bearing external reference leaves (`children: []`, non-drillable) from owned drillable branch assets (legacy `sealed` is accepted for `.mo2d/v9.0` wire compatibility).
4. **`WarpDagAcyclic` (Extended for Multiverse & Selectors)**: Directed edges from `warpDag` combined with implicit cross-timeline dependency edges (`ActionTimeline.parentOrigin -> ActionTimeline.id`, `FrameSelector.id -> FrameSelector.targetTimeline`, and `FrameSelector.id -> entries[].timelineId`) undergo a unified topological cycle check (`warpDag_no_cycle`); any cycle of length $k \ge 1$ (including mutual action recursion $A \to B \to A$) is rejected.
5. **Multiverse `ActionTimeline` & `FrameSelector` Integrity**:
   - At most one `ActionTimeline` in a world may set `"isMainDefault": true`.
   - Every non-null `parentOrigin: [parentId, forkTick]` must reference an existing `ActionTimeline` or `Timeline` in `matters[]`.
   - Every `FrameSelector` requires `minTick <= maxTick`, `weight` bounded in `[0, 1000]`, and `targetTimeline` referencing an existing `ActionTimeline` or `Timeline` in `matters[]` (never itself).
   - Optional `entries[]` non-owning reference slots (`{ timelineId, frameTick, weight, minTick?, maxTick? }`) forbid self-reference (`timelineId != selector.id`) and duplicate `timelineId`s within the same selector; every slot must reference an existing timeline in `matters[]`, with `weight` in `[0, 1000]` and resolved `minTick <= maxTick`.
6. **`EncapsulatedAsset` Boundary**: Each item in `assets[]` separates `publicPorts` (`List PortSpec`) from private `privateComplex`/`privateMatters` so `Capability::Driver` hosts (parent scopes and external reference leaves) can load and animate assets strictly through public ports without exposing internal rig edits[^rfc-004].
7. **Canonical Time**: `ActionTimeline` and legacy `TimelineMatter` keyframes use exact integer `Tick` (`254,016,000,000 ticks/sec`, divisible cleanly by 24, 25, 30, 48, 50, 60, 120, 240 fps and 44.1/48 kHz audio).
8. **Sparse `Track<τ>` & Keyframe Protection Integrity**:
   - `ActionTimeline.tracks` is optional on load (defaults to `[]` for full backward compatibility).
   - Within every track, `keys[]` must be sorted in **strictly ascending `tick`** order (no duplicate ticks, `tick >= 0`).
   - Every track with `"domain": "heteromorphic"` (including `sceneVisible`) must lock every keyframe easing strictly to `{"kind": "step"}`; non-step easing on a heteromorphic track fails load-time validation immediately.
   - Cubic Bézier easing control abscissae `x1, x2` must lie within `[0, 1000]` to guarantee monotonic time-to-progress inversion.
   - `humanProtectedKeyframes` is optional on load (defaults to `[]`), canonically sorted by `(timelineId, targetKey, tick)` on save so AI merges never overwrite pinned human keyframes (`human_protected_safety`).
