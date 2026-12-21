---
type: Design Document
title: "3D Extension Path: What to Adjust and What to Do Now"
description: Conclusions of the 3D extension — all primitives survive (3D bone = line segment / skeleton = polyline / surface = line net); only four semantic rules are adjusted (closed-line fill generalized to triangular faces / surface = line net / occlusion unified via D37 `RenderNode.order` pre-order + `DepthFunc::LessEqual` with zero `is_3d`/`depthMode` switches & non-default `Scope` offscreen flattening / camera = frustum wireframe) plus three new relations (projection/aim/pole vector); six preemptive decisions (Vec3 from day one, rotation representation, etc.) are made now; D11 & D37 are in force: the engine keeps its single `order`+`LessEqual` 3D renderer / `Vec3` / triangular faces (`Map`/`Solve` in `Vec3`, `Gen`/`Fold` locked to 2D), with zero 3D authoring UI and no Phase D; mo2d is 2D in name and in fact.
tags: [3d, extension, vec3, line-net, roadmap-d, d6, d11, d37, d41]
status: deprecated
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-16T06:21:21Z" }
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

**English** *(archived primary — Chinese twin retired to reduce archive maintenance overhead)*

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
3. **Occlusion**: unified under **D37** — `RenderNode.order` deterministic pre-order submission + fixed hardware **`DepthFunc::LessEqual` (`<=`)** depth testing (with zero `is_3d` / `depthMode` switches, translucent `DepthWrite` off, and non-default `Scope` offscreen flattening barriers); in pure 2D (`z ≡ 0`), `0 <= 0` naturally degrades 100% to classical painter's order, while coplanar `z₁ == z₂` breaks ties deterministically by `order` with zero Z-fighting;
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

### 2.2 D37 Orthogonal `order` & `z` Contract and L2 Operator Dimensionality Floor

Under **D37** (📋 design decided), mo2d maintains a single 2.5D pipeline with **zero new fields** and **zero `is_3d` / `depthMode` switches**:

- **Single-rule hardware primitive (`RenderNode.order` pre-order + `DepthFunc::LessEqual`)**: primitives are always submitted in `RenderNode.order` pre-order traversal and tested with `DepthFunc::LessEqual` (`<=`):
  - Pure 2D (`z ≡ 0`): `0 <= 0` always passes, so higher `order` overwrites lower `order` (classical 2D painter's order).
  - 2.5D coplanar (`z₁ == z₂`): `LessEqual` breaks ties by `RenderNode.order` with zero extra sort keys and zero Z-fighting.
  - True 3D (`z₁ ≠ z₂`): nearer pixels write smaller depth and occlude farther ones (100% compatible with D6 and `a1_scene3d_static_frozen`).
  - Translucent / blended primitives (`opacity < 1.0` or `blend ≠ Normal`): disable `DepthWrite`, keep `DepthTest = LessEqual` (culled by nearer opaque `z`), and blend strictly in `order` pre-order (no non-deterministic OIT or dynamic polygon splitting).
- **`Scope` compositing isolation barrier & `RenderNode.transform` (D37 / D41)**: every `RenderNode` carries an orthogonal affine `Vec3` **`transform: Transform`** monoid ($M_{\text{world}} = M_{\text{parent}} \cdot M_{\text{local}}$, driven by `box_xform(rest_box, curr_box) -> Transform` under D41 without mutating descendant `LineCore` knots). Default `Scope` (`opacity == 1.0 && blend == Normal && clip == None`) is pure logical grouping whose children join global `(z, order)` depth testing; any non-default `Scope` (`opacity < 1.0`, `blend ≠ Normal`, or `clip.is_some()`) automatically acts as an offscreen flattening barrier resolving `(z, order)` into an isolated buffer and compositing back as one 2D layer at the `Scope`'s own `order`.
- **L2 operator dimensionality lock (preserving D11 & D41)**: `Map` (`box_xform` producing `Transform` and `lbs_deform` over `(rest_bones, curr_bones, falloff, pos)`) and `Solve` operate in native `Vec3` (perspective cards, chord-shrinkage-free bones), whereas `Gen` (2D booleans / stroke expand / contour derivation) locks strictly to the local 2D XY plane **before** ancestor `RenderNode.transform` is applied, and `Fold` (`overlap(A, B)` & surface hit-testing) evaluates geometry transformed by accumulated world `RenderNode.transform` and projected strictly onto the 2D XY stage surface (zero 3D volumetric collision).

## 3. Preventive decisions (do them now, nearly zero cost, no migration later)

| # | Decision | Where it lands |
|---|---|---|
| 1 | **Node position stored as Vec3 from day one** (z≡0) | [file-format.md](file-format.md) envelope, SoA, command protocol |
| 2 | The fill-region rule states the "3-node closed line = triangular face" generalization path | [line-model.md](line-model.md) §1 note |
| 3 | **Single `RenderNode.order` pre-order + `DepthFunc::LessEqual` (`<=`) pipeline** with **zero `is_3d` / `depthMode` switches** (pure 2D `z ≡ 0` naturally evaluates via `0 <= 0` painter's order; non-default `Scope` flattens offscreen under D37) | [architecture.md](architecture.md) §3 L3, [kernel-spec.md](kernel-spec.md) §2.4 |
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
| **Engine-side basic 3D** | **In Phase A ([mvp.md](mvp.md) §1; [decisions.md](decisions.md) D6/D37)**: the single pipeline is 3D (`z-buffer` / `DepthFunc::LessEqual` + `RenderNode.order` pre-order submission with zero `is_3d`/`depthMode` switches / perspective / back-face culling / flat color with no lighting; 2D always `z=0` through the same pipeline), `Vec3` nodes, triangular faces, perspective/orthographic cameras, and the `a1_scene3d_static_frozen` static-scene hash gate (`LessEqual` coplanar tie-breaking & D37 non-default `Scope` offscreen flattening land with the v2/ECS render refactor); the AI can build `z≠0` scenes via the command stream alone (headless) |
| 3D interaction & deepening | **Never built (D11, 2026-11-18)**: no Phase D and no 3D authoring/interaction surface — orbit navigation, work-plane drawing, depth picking, lights/materials/shadows and glTF as 3D-native features are all out of scope. The engine keeps only the 3D renderer / Vec3 / triangular faces (`Gen`/`Fold` stay strictly locked to 2D projected planes under D37); what was on that list converts into small 2D-native slices (see roadmap) |

> **D11 & D37 in force**: the engine keeps its single `order`-plus-`LessEqual` 3D-capable renderer / `Vec3` / triangular faces (`Map`/`Solve` in `Vec3`, `Gen`/`Fold` locked to 2D), but there is never a 3D authoring or interaction surface and no Phase D — mo2d is 2D in name and in fact; the renaming question is moot.
