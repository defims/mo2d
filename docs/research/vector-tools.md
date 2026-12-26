---
type: Reference
title: "Mainstream Vector Editors: Tool Inventory Comparison and the Minimal Tool Set"
description: Tool-by-tool inventory of the mainstream vector editors (Illustrator ~35 tools, Inkscape ~22, Affinity/CorelDRAW ~25, Figma ~10, Boxy SVG ~14, Vectr ~8), the cross-editor intersection, and the derived minimal tool set — six interaction tools + four panels + undo — each mapped to mo2d's primitives with landed/pending status; in mo2d the four panels are four on-demand projection-line groups, never resident UI (§4).
tags: [vector-editors, tools, minimal-tool-set, illustrator, inkscape, figma, boxy-svg, comparison, d34, d38, d39, d41, d42, d44]
status: draft
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-26T08:27:31Z" }
sources:
  - id: adobe-tools
    resource: https://helpx.adobe.com/illustrator/desktop/get-started/learn-the-basics/select-and-use-tools-in-the-toolbar.html
    title: "Adobe: Select and use tools in the Illustrator toolbar"
  - id: inkscape-glossary
    resource: https://wiki.inkscape.org/wiki/
    title: "Inkscape wiki: toolbox/glossary"
  - id: inkscape-wikibooks
    resource: https://en.wikibooks.org/wiki/A_Guide_to_Inkscape/Path_Drawing_Tools
    title: "Wikibooks: Inkscape path drawing tools (pencil/bezier/calligraphy/node)"
  - id: boxy-press
    resource: https://boxy-svg.com/press
    title: "Boxy SVG press (minimal UI inspired by Inkscape/Sketch/Illustrator)"
  - id: vectr
    resource: https://vectr.com
    title: "Vectr (free minimal vector editor)"
  - id: figma-dev
    resource: https://help.figma.com/hc/en-us/articles/360039956974-Explore-tools-in-the-toolbar
    title: "Figma: explore tools in the toolbar"
  - id: wiki-comparison
    resource: https://en.wikipedia.org/wiki/Comparison_of_vector_graphics_editors
    title: "Wikipedia: Comparison of vector graphics editors"
  - id: landscape-doc
    resource: /research/landscape-and-ai-era.md
    title: "本 bundle:动画软件全景调研(姊妹篇:动画工具概念清单)"
---

**English** | [简体中文](vector-tools.zh-CN.md)

# Mainstream Vector Editors: Tool Inventory Comparison and the Minimal Tool Set

> **v9.0 Alignment & Mapping (2026-12-20):** The external vector-editor tool inventory below remains valid reference data; inline Era-1 mappings (`LineCore`, `macro.draw_shape`, `Gen`, `D34–D44`) are superseded by **[Whitepaper v9.0](../whitepaper-v9.md)**:
> - **Pen / Pencil / Node / Knife tools** → `CurveComplex` (`Vertex`, `CurveEdge` with `PosWeight > 0`, atomic shared-edge `splitEdge`, T/Y-junctions)
> - **Live Paint / Fill / Gradient / Soft Brush** → Shared-edge `HalfEdge` `Face` fills + `BilateralColor` single-pass gradient strokes & harmonic Diffusion Curves
> - **Layers / Clipping Masks / Blend Modes** → Intrinsically acyclic `SceneTree`, orthogonal `clipFace : Option FaceId`, 4-state `BlendMode` (`Normal | Multiply | Screen | Add`)
> - **Warp / Puppet / Transform Panels** → Invisible `Matter` (`SkeletonMatter`, `SphereRigMatter`, `Stage3DMatter`) + `Visualizable` 2D lines + bidirectional `LawfulLens` + RK4 $SE(2)$ SVF `WarpDAG`

Companion to [landscape.md](landscape-and-ai-era.md)[^landscape-doc] (which covers *animation* software). Here: *vector
editors* — what tools they ship, what the cross-editor intersection is, and the derived
**minimal tool set** with the mo2d mapping. Survey date 2026-11-22.[^wiki-comparison]

## 1. Inventory by editor

| Editor | Tool count (approx) | Tools (grouped) |
|---|---|---|
| Illustrator (full toolbar)[^adobe-tools] | ~35 | **Select** (selection V · direct A · group · artboard · slice) · **Draw** (pen P · add/delete/switch anchor · curvature · pencil N · smooth · brush B · width Shift+W · type T +7 variants · line · arc · spiral · rect grid · polar grid · rect M · rounded rect · ellipse L · polygon · star · flare) · **Modify** (rotate R · reflect O · scale S · shear · reshape · free transform E · blend W · graph J · eyedropper I · measure · mesh U · gradient G · eraser Shift+E · scissors C · knife) · **Nav** (hand H · zoom Z) · paint modes (normal/behind/inside) |
| Inkscape[^inkscape-glossary][^inkscape-wikibooks] | ~22 | selector S · node N · tweak W · spray A · measure M · zoom Z · rect R · 3D box · ellipse E · star * · spiral I · pencil P · bezier pen B · calligraphy C · eraser E · paint bucket U · text T · connector O · gradient G · mesh · dropper D · dialogs |
| Affinity Designer / CorelDRAW | ~25 each | move · node · pen/pencil/brush · shape builder · frame/artistic text · gradient · transparency · fill · colour picker · vector crop · corner · point transform · measure/dimension · artistic media · smear/twirl/attract/repel · erase/virtual-segment-delete · free-transform · zoom/view (Corel adds: polydraw, B-spline, 3-point curve, dimension, connector) |
| Figma[^figma-dev] | ~10 | move V · frame F · region shapes (R rect / O ellipse / L line / polygon) · pen P · pencil B · text T · comment C · hand H · scale K + **vector networks** (unique), components/auto-layout (panel-level) |
| Boxy SVG (minimalist)[^boxy-press] | ~14 tools + 6 panels | select · node · pencil · pen · **14 parametric shapes** (rect · circle · ellipse · ring · pie · crescent · triangle · n-gon · star · cog · arrow · cross · line · polyline) · text · gradient · eyedropper · zoom/pan; panels: Fill&Stroke · Compositing (layers) · Arrangement (align/transform/z-order) · Typography · View |
| Vectr (minimalist)[^vectr] | ~8 | move · pen/pencil path · rect/ellipse/line · text · background · pages |

## 2. The intersection — what every editor ships

| # | Invariant | Notes |
|---|---|---|
| 1 | **Select / move** (incl. multi-select, group select) | the root interaction |
| 2 | **Node / direct edit** (anchors, handles) | edit the curve structure |
| 3 | **Draw** (pen / bezier / pencil — freehand or precise) | create arbitrary curves |
| 4 | **Parametric shapes** (rect · ellipse · line · polygon; star/star-variants in most) | quick structured creation |
| 5 | **Text** | everywhere except pure game-asset editors |
| 6 | **Viewport** (zoom / pan / hand) | navigation (`camera` arg / host viewport) |
| 7 | **Fill / stroke** (paint attributes — panel + eyedropper) | universal panel |
| 8 | **Layers / object tree** | universal panel |
| 9 | **Align / distribute** | near-universal panel |
| 10 | **Undo / redo / duplicate** | universal command, not a toolbar tool |

Everything else is tiered, not core:
- **Second tier (most editors)**: dedicated transform tools (rotate/scale/reflect/sheer — panel ops elsewhere), boolean/path ops (union/subtract/intersect/exclude), gradient tool, smooth/sculpt (tweak/smear/twirl), eraser/scissors/knife/crop, measure/dimension, paint bucket, blend/interpolate, spray, connector, calligraphy.
- **Pro/niche tier**: mesh (gradient mesh), graph tools, flare, artboard/slice management, symbol systems, perspective grid, envelope distort, 3D box, width tool, reshape, paint modes.

## 3. The minimal tool set (derived)

**Six interaction tools + four panels + undo.** That is the smallest set that reproduces the
capability of every editor above — everything else is a macro or a parameter panel over these:

1. **选·移 (select & move)** — select, multi-select, move, group select;
2. **节点编辑 (node edit)** — add/move/delete nodes, drag handles (curve structure);
3. **画线 (draw)** — freehand pencil + precise pen (one gesture surface, two tolerances);
4. **形状 (shapes)** — rect · ellipse · line · polygon (parametric, resizable);
5. **文本 (text)** — text entry (convert-to-outlines for full control);
6. **视口 (viewport)** — zoom/pan/hand (`camera` render arg / host navigation);
7. **填充/描边面板 (paint)** — fill, stroke, width, opacity (panel + eyedropper = attribute copy);
8. **层面板 (layers)** — object tree, reorder, group/ungroup;
9. **对齐面板 (align)** — align/distribute (+ snapping);
10. **撤销 (undo/history)** — every operation reversible.

> **mo2d reading (settled 2026-12-05)**: these four "panels" are four groups of projection lines
> expanded on demand and collapsed after use — paint / layers & ownership / align & transform /
> time & history — so the stage stays permanently panel-free
> ([line-projection.md](../archive/ecs-v1/line-projection.md) §7).

Why this is *the* minimum (evidence, not taste): Vectr ships exactly these and is marketed as
the simplest editor; Boxy adds only parametric-shape breadth on top; Illustrator's 35 tools all
decompose into macros/parameter handles over this set (the width tool = a draggable stroke-width
handle; rotate/scale/reflect = transform gestures; blend = interpolated instances; eraser/scissors
= path split/trim ops; mesh = a structured parameter grid; eyedropper = style copy; paint bucket =
fill assignment; symbol sprayer = instanced copies; artboard/slice = document/export management).

## 4. mo2d mapping — where the minimal set lives

| Minimal tool | mo2d form | Status |
|---|---|---|
| 选·移 select & move | stage direct manipulation + `node.set` / group transform-box | ✅ A6/D8 |
| 节点编辑 node edit | `node.set` (p/hi/ho) + seg visibility | ✅ |
| 画线 draw | draw gesture → `line.create`; stage five-operations | ✅ A6 |
| 形状 shapes | **D38/D39 L4 `macro.draw_shape`** (parametric basic shapes — 4-segment kappa circles/ellipses, 4/8-knot rects/rounded rects, regular polygons, stars, grids — expand via idempotent `Upsert-by-deterministic-ID` directly into knot-addressable native `LineCore + Paint + RenderNode`, optionally wired with `Map { target, expr: PureExpr }` for dynamic dimensions; **never** routed through `Gen`, enabling immediate single-knot edits with zero bake step and full `Map` SIMD/`--target wgsl` parallelism; `line.create` for free curves) | ✅ free / 📋 L4 `macro.draw_shape` |
| 文本 text | **D39 `GenKernel::TextOutline`** (sole operator allowed to consume `AssetKind::Font` + `TextSource` → non-addressable `DerivedPaths` outline stream consumed whole via `RenderContent::Derived` or chained via `GeomSource::Derived` into downstream `Gen`, with explicit L4 `Command` bake to `LineCore`; AOT strips TTF/OTF parsers when `TEXT_OUTLINE ∉ GenCapMask`; D31/D33/D34/D39) | 📋 C-队列 |
| 视口 viewport | explicit `camera` argument to `Render(doc, tick, camera)` (or camera control line; no hidden session state) | ✅ |
| 填充/描边 paint | **D12/D30/D34/D36/D42/D44 shape paint**: compound paths & holes via oriented 1D curve intervals `[(curve, from: u, to: u, dir: ±1)]` + `even-odd`/`non-zero` winding inside `RenderContent::Intervals` (or `Derived`); fill/stroke/L3-sampled 1D paint profiles (`width_profile`/`color_profile`, sampled via normalized curve progress `t ∈ [0, 1]` mapped linearly onto `[u_min, u_max]` per D44) & `FillSource::Gradient { kind, axis, ramp }` (`axis`: 2-knot `Manifold<Space, Vec3>`, `ramp`: `Manifold<Space, Color>`) + rest-coordinate `FillSource::Media(AssetRef)` UV projection live on orthogonal `Paint` component selected via explicit `PaintSource` (`SelfPaint` requiring `(self, Paint)`, `Shared(EntityId)`, or `ClipOnly`), while `transform`/`opacity`/`blend` live on `RenderNode`, exposed as 0D ports + dimension-matched 0D/1D/2D primitives; v1 `style.set` updates shared `Paint` live (`style.apply` retires in v2/ECS). *As-built B2 still writes line fill/stroke roles — one refactor* ([relations.md](../archive/ecs-v1/relations.md) §1.0.1) | ✅ B2 (as-built) / D12/D30/D34/D36/D42/D44 目标 |
| 裁剪/蒙版 clip & mask | orthogonal **`clip: Option<EntityId>`** directly on **`RenderNode`** + explicit **`PaintSource::ClipOnly`** on geometric mask primitives (`RenderContent::Intervals` / `Derived`, retiring silent missing-paint mask fallback, D24/D30/D34 — directly mapping to SVG `clip-path="..."` and eliminating wrapper `Group` scopes) | 📋 D12/D24/D30/D34 切片 |
| 层 layers | `RenderNode` orthogonal sum-type render tree (`transform: Transform` under D41 + `RenderContent::Scope { children }` strictly separating pure container scopes from drawable leaves, `order`, `clip`, `visible`, `opacity`, `blend`; background box composes `Scope` + first child `Intervals` + `Map { target: (scope_id, RenderNode, transform), expr: box_xform(rest_box, curr_box) }`, D24/D34/D36/D38/D41; v1: B4 `group` relation) | ✅ B4 / 📋 `clip` / D34 / D41 |
| 对齐 align | deterministic geometry ops (AI/command layer) | 部分 (命令层) |
| 撤销 undo | command stream inverses + generic atomic transaction envelope `tx { intent, cmds }` (every op reversible) | ✅ A4 / 📋 `tx` |
| **布尔 boolean ops** | non-destructive **D39 `GenKernel::Bool2D`** (`op: union\|subtract\|intersect\|xor`, `subjects`/`clips: Vec<GeomSource>`, `fill_rule`, strictly locked to local 2D XY plane → non-addressable `DerivedPaths` consumed whole via `RenderContent::Derived` or chained into downstream `Gen`, L4 `Command` bake to `LineCore`; AOT strips polygon clippers when `BOOL_2D ∉ GenCapMask`; D31/D33/D34/D37/D39) — deterministic 2D intersection reusable from `hull.rs` | 📋 候选(可复用 hull 先例) |
| 渐变 gradient tool | `Paint` `FillSource::Gradient { kind, axis, ramp }` L3-sampled color ramp (`axis`: 2-knot `Manifold<Space, Vec3>`, `ramp`: `Manifold<Space, Color>`, D36/D44; v1: B3 gradient relation) | ✅ |
| 平滑/雕刻 sculpt | sim 关系 + tweak-as-sim (organic deform = dynamic relations) | ✅ 机制(B6)/Sugar 待 |
| 橡皮/剪刀 eraser/scissors | `knot.upsert`/`knot.delete` + oriented curve interval split = command macros | ✅ 原语级 |
| 混合 blend | L4 authoring-time retopology/loft command (emitting native `LineCore` entities) or `Map` `PureExpr` interpolation — never packed into per-frame L2 `Gen` (D39) | 📋 |
| 测量/标注 measure | measure = line-geometry query (command), dimension = text+line relation | 📋 |
| 画笔/书法 brush/calligraphy | brush (B2) + pressure + L3-sampled 1D `width_profile`/`color_profile` on `Paint` via normalized progress `t ∈ [0, 1]` mapped linearly onto `[u_min, u_max]` (D36/D44); non-destructive stroke/contour expansion (miter clipping, self-intersection cleanup, inner/outer loop splits, with normalized `t ∈ [0, 1] → [u_min, u_max]` `width_profile` lookup) runs via **D39 `GenKernel::Offset2D`** (AOT-stripped when `OFFSET_2D ∉ GenCapMask`) | ✅ B2 + 1D 剖面 / 📋 `Offset2D` |

**Reading**: the minimal set maps ~90% onto landed mo2d primitives. Parametric basic shapes (circles/ellipses, rects/rounded rects, regular polygons, stars, grids) expand directly to knot-addressable native `LineCore` via L4 `macro.draw_shape` (D38/D39, zero bake step). The remaining four genuine 2D gaps — **compound paths & holes** (D12 oriented intervals + winding), **clip/mask** (`clip: Option<EntityId>`), **non-destructive 2D booleans** (`GenKernel::Bool2D`), and **text→outline / stroke offset expand** (`GenKernel::TextOutline` / `GenKernel::Offset2D`, D39) — all land without adding a single new geometry container or layer type ([relations.md](../archive/ecs-v1/relations.md) §1 & §3).

## 5. Sources

Consolidated; fetched during the 2026-11-22 survey. Adobe toolbar reference, Inkscape
glossary/Wikibooks, Boxy SVG press, Vectr, Figma toolbar help, Wikipedia comparison — see
frontmatter `sources`. The animation-software companion survey is [landscape.md](landscape-and-ai-era.md).
