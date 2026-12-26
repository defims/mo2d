---
type: Reference
title: "Mainstream Vector Editors: Tool Inventory Comparison and the Minimal Tool Set"
description: Tool-by-tool inventory of mainstream vector editors (Illustrator ~35 tools, Inkscape ~22, Affinity/CorelDRAW ~25, Figma ~10, Boxy SVG ~14, Vectr ~8), the cross-editor intersection, and the derived minimal tool set — six interaction tools + four panels + undo — mapped to mo2d v9.1's Five Orthogonal Axioms.
tags: [vector-editors, tools, minimal-tool-set, illustrator, inkscape, figma, boxy-svg, comparison]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-26T14:58:58Z" }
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
    title: "This bundle: animation software landscape survey (companion: animation tool concepts)"
---

**English** | [简体中文](vector-tools.zh-CN.md)

# Mainstream Vector Editors: Tool Inventory Comparison and the Minimal Tool Set

Companion to [landscape-and-ai-era.md](landscape-and-ai-era.md)[^landscape-doc] (which covers *animation* software). This survey compares *vector editors*, extracts their cross-editor intersection, and maps the derived **minimal tool set** onto mo2d v9.1's Five Orthogonal Axioms ([`whitepaper-v9.md`](../whitepaper-v9.md)). Survey date: 2026-11-22.[^wiki-comparison]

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
- **Second tier (most editors)**: dedicated transform tools (rotate/scale/reflect/shear — panel ops elsewhere), boolean/path ops (union/subtract/intersect/exclude), gradient tool, smooth/sculpt (tweak/smear/twirl), eraser/scissors/knife/crop, measure/dimension, paint bucket, blend/interpolate, spray, connector, calligraphy.
- **Pro/niche tier**: mesh (gradient mesh), graph tools, flare, artboard/slice management, symbol systems, perspective grid, envelope distort, 3D box, width tool, reshape, paint modes.

## 3. The minimal tool set (derived)

**Six interaction tools + four panels + undo.** That is the smallest set that reproduces the capability of every editor above — everything else is a macro or a parameter panel over these:

1. **Select & move** — select, multi-select, move, group select;
2. **Node edit** — add/move/delete nodes, drag handles (curve structure);
3. **Draw** — freehand pencil + precise pen (one gesture surface, two tolerances);
4. **Shapes** — rect · ellipse · line · polygon (parametric, resizable);
5. **Text** — text entry (convert-to-outlines for full control);
6. **Viewport** — zoom/pan/hand (host camera argument);
7. **Paint panel** — fill, stroke, width, opacity (panel + eyedropper = attribute copy);
8. **Layers panel** — object tree, reorder, group/ungroup;
9. **Align panel** — align/distribute (+ snapping);
10. **Undo (history)** — every operation reversible.

In mo2d v9.1, those four "panels" are **on-demand Semantic Zoom drawers and `Visualizable` control lines** (paint / hierarchy & clipping / transform & warp / timeline & history), keeping the stage uncluttered and free of resident sidebars.

Why this is *the* minimum (evidence, not taste): Vectr ships exactly these and is marketed as the simplest editor; Boxy adds only parametric-shape breadth on top; Illustrator's 35 tools all decompose into macros or parameter handles over this set (width tool = draggable stroke-width handle; rotate/scale/reflect = transform gestures; blend = interpolated instances; eraser/scissors = path split/trim ops; mesh = structured parameter grid; eyedropper = style copy; paint bucket = fill assignment; symbol sprayer = instanced copies; artboard/slice = document/export management).

## 4. mo2d v9.1 Five-Axiom mapping

| Minimal tool / category | mo2d v9.1 primitive & axiom | Status |
|---|---|---|
| Select & move | Axiom 4 `Op` transactions + `LawfulLens` direct manipulation (vertex/group deltas) | ✅ Core |
| Node edit | Axiom 1 `CurveComplex`: `Vertex`, `VertexDelta`, quadratic rational `CurveEdge` (`PosWeight > 0`) | ✅ Core |
| Draw | Axiom 1 freehand/pen gesture → `CurveEdge` insertion with shared-vertex snapping & T/Y-junctions | ✅ Core |
| Shapes | Parametric builders emitting native `CurveComplex` vertices/edges/faces (zero bake step) | ✅ Core |
| Text | External/future outline generator emitting `CurveComplex` edges & faces (read-only outline or baked editable complex) | 📋 Planned |
| Viewport | Pure host `camera` render argument (no hidden engine session state) | ✅ Core |
| Paint (fill / stroke / gradient) | Axiom 1 shared-edge `HalfEdge` `Face` fills (`FillStyle`) + `BilateralColor` single-pass gradient strokes & harmonic Diffusion Curves | ✅ Core |
| Clip & mask | Axiom 2 orthogonal `clipFace : Option FaceId` on `SceneNode` + 4-state `BlendMode` (`Normal \| Multiply \| Screen \| Add`) | ✅ Core |
| Layers / object tree | Axiom 2 intrinsically acyclic `SceneTree` (group/reorder/visibility/opacity) | ✅ Core |
| Align / distribute | Deterministic geometry `Op`s over `CurveComplex` bounds (AI/command layer) | 📋 Command-level |
| Undo / redo / history | Axiom 4 reversible `Op` log + MVCC `Branch` snapshots & `SemanticDiff` coalescing | ✅ Core |
| Boolean ops | Planned 2D complex-overlay/boolean `Op` producing clean shared-edge `Face` topology | 📋 Planned |
| Brush / calligraphy / variable width | `BilateralColor` stroke width/color interpolation + Diffusion Curve falloff | ✅ Core / 📋 Profiles |
| Warp / puppet / sculpt / blend | Axiom 3 invisible `Matter` (`SkeletonMatter`, `SphereRigMatter`, `Stage3DMatter`) + `Visualizable` 2D lines + bidirectional `LawfulLens` + 16-step RK4 `SE(2)` SVF `WarpDAG` | ✅ Core |
| Eraser / scissors / knife | Axiom 1 atomic shared-edge `splitEdge` / vertex weld / half-edge relink | ✅ Core |
| Measure / dimension | Pure query over `CurveComplex` `Scalar` coordinates (no extra container type) | 📋 Query |

**Takeaway**: Every core vector-editing invariant lands directly on the Five Orthogonal Axioms without inventing separate polygon/layer/mask container types. Remaining gaps (text→outline, general 2D booleans, brush profiles, measurement overlays) are pure `Op`s or queries over `CurveComplex`.

## 5. Sources

Consolidated from the 2026-11-22 survey: Adobe Illustrator toolbar reference, Inkscape glossary/Wikibooks, Boxy SVG press, Vectr, Figma toolbar help, and Wikipedia comparison — see frontmatter `sources`. Companion animation-software survey: [landscape-and-ai-era.md](landscape-and-ai-era.md).
