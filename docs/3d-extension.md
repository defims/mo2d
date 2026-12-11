---
type: Design Document
title: "3D Extension Path: What to Adjust and What to Do Now"
description: Conclusions of the 3D extension — all primitives survive (3D bone = line segment / skeleton = polyline / surface = line net); only four semantic rules are adjusted (closed-line fill generalized to triangular faces / surface = line net / occlusion becomes depth testing / camera = frustum wireframe) plus three new relations (projection/aim/pole vector); six preemptive decisions (Vec3 from day one, rotation representation, etc.) are made now; D11 is in force: the engine keeps its 3D renderer / Vec3 / triangular faces, but there is never a 3D authoring or interaction surface and no Phase D; mo2d is 2D in name and in fact.
tags: [3d, extension, vec3, line-net, roadmap-d]
status: draft
generated: { by: zcode-agent/gemini-3.1-pro, at: 2026-12-08T09:39:31Z }
sources:
  - id: line-model-doc
    resource: /line-model.md
    title: "本 bundle:万物皆线"
  - id: relations-doc
    resource: /relations.md
    title: "本 bundle:关系即函数"
  - id: mohoproj-format
    resource: /moho-mapping.md
    title: "本 bundle:Moho 格式事实汇总(字段名/默认值/通道码——事实不受版权保护)"
  - id: mvp-doc
    resource: /mvp.md
    title: "本 bundle:Phase A MVP 已完成归档记录(A1–A6 交付物与验收门)"
---

**English** | [简体中文](3d-extension.zh-CN.md)

# 3D Extension Path

> **Revised 2026-11-18 (D11)**: the owner decided — "既然3d可以由2d表示和操控，那3d就不用单独支持，
> 而是转为2d支持" (since 3D can be represented and manipulated through 2D, 3D is never supported
> separately; it converts into 2D support, [decisions.md](decisions.md) D11). Consequences: §5's Phase D
> (3D interaction deepening / lights-materials / glTF) is dissolved — no 3D authoring or interaction
> surface is ever built; what was scheduled there becomes small 2D-native slices (generation-relation
> lift/view, surface stamp, camera rig as lines, ray-snap manipulation — see roadmap). §1–§4 remain
> valid as the extension **math** record (the renderer stays 3D per D6; Vec3/triangular faces/cameras
> unchanged); the "AI command-style 3D modeling" advantage of §4 now applies through 2D drawings
> (turnarounds → lift) instead of a 3D viewport. The renaming question in §5 is moot: mo2d stays
> 2D in name and in fact.

The owner asked: what needs adjusting to extend to 3D later. Conclusion: **the paradigm does not change — lines live even better in 3D**
(3D bones are line segments to begin with, and Maya/Blender bones are wireframes; skeletons = polyline chains; NURBS control nets = line nets).
2D is a special case of 3D (z≡0), not two engines. What changes is four **semantic rules**, not the primitives.

## 1. What stays unchanged (the 3D dividend of everything-is-lines)

| Primitive/mechanism | Status in 3D |
|---|---|
| Lines, nodes, three-level attributes | Survive as-is |
| Relations as functions, DAG evaluation | Unchanged; bind/constraint/propagate/track lift directly to higher dimensions |
| Command protocol, validator, MCP, Tick | Unchanged |
| SoA/instancing/damage rendering | The dividend is bigger (triangle counts explode in 3D; isomorphic data is worth more) |

## 2. Four semantic rule adjustments (not new primitives)

1. **Generalization of closed-line fill**: 2D = closed line + fill rule (non-zero/even-odd); in 3D an arbitrary closed line does not uniquely determine
   a surface — generalized to **3-node closed line = triangular face** (three points are uniquely coplanar, so it holds naturally); n>3 closed lines
   need a coplanarity constraint or triangulation (the fill rule gains "planarity");
2. **Surface = line net**: a generalization of the 2D bitmap-mesh (two sets of warp/weft lines) concept — surface = line net,
   bilinear/Coons interpolation, isomorphic to a NURBS control net; normals/lighting = derived attributes of the line net;
3. **Occlusion**: from the ownership relation's ordering parameter (zOrder) to **depth testing** (a rendering attribute);
4. **Camera/transform box**: box lines → frustum wireframes/wireframe boxes — still lines. Transform channels follow the Moho facts
   (translation/scale were already ⟨ch:Vec3⟩, rotation was already three xyz channels [^mohoproj-format])
   — **Moho has already validated this upgrade path**.

**New relation types (three)**: projection (deriving 2D graphics from a 3D line net; the Moho 3d_mode precedent [^mohoproj-format]),
aim, and pole vector (a 3D IK supplement).

### 2.1 Representation resolution for position and rotation (2026-11-11, owner asked "quaternion or Vec3 for points")

- **Position = Vec3, no dispute**: quaternions are a representation of rotation and do not encode position; dual quaternions
  (rotation + translation in one) serve only as a **runtime intermediate** for skinning blending (usable internally when the bind
  implementation upgrades LBS→DQS) and do not enter the format;
- **Rotation: the format stores Euler xyz, the runtime converts to quaternion/matrix** — the storage representation serves
  AI readability / per-component tracks / byte determinism (three Euler parameters, the Moho rotation_x/y/z precedent [^mohoproj-format]; angles
  normalized to (−π,π] on write); the runtime representation serves the math (quaternions/matrices used inside the transform chain, an
  implementation detail); glTF chose quaternion storage because its consumers are engines, while mo2d's consumers are the AI + the parameter
  model, hence it sides with Moho;
- **Gimbal-lock fallback**: mo2d bone orientation and length are **derived** from the Cartesian `Vec3` positions of the two end nodes (kept rigid along circular/spherical arcs by the undirected **`constraint`** relation without polar fields or parent-child trees) rather than stored, so hinge-style
  animation naturally dodges both chord shrinkage and most gimbal-lock problems; if a free-tumbling requirement truly appears, add an **optional quaternion parameter
  value type** (Vec4 + unit constraint + q/−q canonicalization with w≥0) as a 2D-native
  parameter-type extension — D11 rules out any separate 3D phase — without overturning Euler.

## 3. Preventive decisions (do them now, nearly zero cost, no migration later)

| # | Decision | Where it lands |
|---|---|---|
| 1 | **Node position stored as Vec3 from day one** (z≡0) | [file-format.md](file-format.md) envelope, SoA, command protocol |
| 2 | The fill-region rule states the "3-node closed line = triangular face" generalization path | [line-model.md](line-model.md) §1 note |
| 3 | The renderer abstraction keeps a **depth switch** (the CPU oracle takes the planar path during the 2D period) | architecture L3 |
| 4 | The bind weight formula = **projected distance** from point to segment (same formula in 2D/3D) | A2 implementation choice |
| 5 | Camera-line nodes carry z (placeholders for perspective parameters) | [line-model.md](line-model.md) §3.1 |
| 6 | **Rotation: format = Euler xyz per-component parameters (normalized on write); runtime = quaternion/matrix** | This document §2.1 |

## 4. Honest difficulties

- **3D modeling interaction** (depth picking/multiple views) is the traditional disaster area — "AI-native + command protocol" happens to be
  the solution: the AI doing command-style modeling in 3D beats dragging (an unexpected advantage of the mo2d paradigm in 3D);
- Lighting/materials/shadows: split per the division-of-labor iron rules — material parameters = parameters; the lighting hot path stays in the
  engine; advanced effects are AI-generated;
- **Depth-precision consistency** between the CPU oracle and the GPU is harder than in 2D; the parity gate needs to be finer.

## 5. Scheduling (revised v4.1: basic 3D has entered the MVP)

After the owner decided to "directly support basic 3D since the cost is low," 3D entered the map in two layers:

| Layer | Status |
|---|---|
| **Engine-side basic 3D** | **In Phase A ([mvp.md](mvp.md) §1; [decisions.md](decisions.md) D6)**: the renderer is 3D (z-buffer/perspective/back-face culling/flat color with no lighting, 2D always z=0 through the same pipeline), Vec3 nodes, triangular faces, perspective/orthographic cameras, the 3D static-scene hash gate; the AI can build z≠0 scenes via the command stream alone (headless) |
| 3D interaction & deepening | **Never built (D11, 2026-11-18)**: no Phase D and no 3D authoring/interaction surface — orbit navigation, work-plane drawing, depth picking, lights/materials/shadows and glTF as 3D-native features are all out of scope. The engine keeps only the 3D renderer / Vec3 / triangular faces; what was on that list converts into small 2D-native slices (see roadmap) |

> **D11 in force**: the engine keeps its 3D renderer / Vec3 / triangular faces, but there is never a
> 3D authoring or interaction surface and no Phase D — mo2d is 2D in name and in fact; the renaming
> question is moot.
