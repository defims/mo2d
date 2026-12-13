---
type: Design Document
title: "Three Classes of Lines: Geometry, Control, Projection"
description: The human-facing half of the first principle — every drivable attribute `(EntityId, Component, FieldPath?)` exposes a unified 0D topology port for relation wires and expands into a 1D track line when keyframed, while its value projection matches its data dimension using mo2d's own 0D point / 1D line / 2D shape primitives (no forced 1D-only widget dogma); visibility is controlled directly by the user so any visible projection can be rendered (no hidden session state); three classes of lines, complete entity-to-primitive mapping, render-layer GPU scope, and one per-tick evaluation schedule.
tags: [line, entity, projection, control-line, gpu, port, query-modify]
status: draft
generated: { by: zcode-agent/gemini-3.1-pro, at: 2026-12-13T14:25:53Z }
sources:
  - id: line-model-doc
    resource: /line-model.md
    title: "本 bundle:万物皆线"
  - id: relations-doc
    resource: /relations.md
    title: "本 bundle:关系即函数"
  - id: arch-doc
    resource: /architecture.md
    title: "本 bundle:架构草案(§2.2 组件存储、§2.2.1 自举与持久化边界、§2.3 Query ECS、§3 GPU 策略)"
  - id: reference-derive-doc
    resource: /reference-derive.md
    title: "本 bundle:可参考对象与派生链(§3 白模工具链、§4 对齐)"
  - id: vision-doc
    resource: /vision.md
    title: "本 bundle:愿景(§0 第一性原理、§6 一票否决)"
---

**English** | [简体中文](line-projection.zh-CN.md)

# Three Classes of Lines

> **Canonical position** — mo2d is a 2D engine built for both humans and AI as first-class
> users — a flecs-style bootstrapped ECS as the single truth layer, projected as 2D lines for
> humans (everything is an entity, every entity is visualizable, hence everything is lines).
> Full statement: [vision.md](vision.md) §0.

> **This document's scope**: how every entity becomes a human-friendly 2D projection — the three
> line classes, unified 0D ports + dimension-matched 0D/1D/2D primitives, user-controlled
> visibility (no hidden session state), the complete entity mapping, and the render-layer GPU scope.

## 0. Normative Statements (owner-given, verbatim)

Punctuation convention: the owner's messages carry no sentence-final period; following the
practice of the rest of this bundle ([relations.md](relations.md) §0, [line-model.md](line-model.md) §0),
a full stop is added at the end of each quoted statement. All other characters are the owner's own.

> **既然一切皆实体，线是实体的可视化，所以一切皆线。**
> *Since everything is an entity and a line is the visualization of an entity, everything is lines.*
>
> (The first clause of the owner's 2026-12-03 message, which goes on "排查下文档整体逻辑不严密的地方";
> a claim about viewing/editing, not about storage.)
>
> **纯色图形的 zOrder可以用竖直线来表达，每个节点表示一个zOrder，在线上的顺序来表示；opacity用3节点的横线表达，中间点和左边点重合表示0，和右边点重合表示1。**
> *A solid shape's zOrder can be expressed as a vertical line — each node represents one zOrder and
> their order along the line is the stacking order; opacity is a 3-node horizontal line, with the
> middle node coinciding with the left endpoint for 0 and the right endpoint for 1.*
>
> **投影线和控制线要分开。**
> *Projection lines and control lines must be separated.*
>
> **GPU 论证缩范围。**
> *Narrow the scope of the GPU argument.*
>
> **参考视频是payload，有时间轴，作为创作期导入的话，就没法动态调节了。**
> *A reference video is a payload with its own timeline; treating it as a creation-time import
> would remove dynamic adjustment.*
>
> **参考视频生成白膜时可能会读取前后帧。**
> *Generating a white model from a reference video may read frames before and after the current
> one.* (The owner wrote 白膜; elsewhere in this bundle the term is 白模 / white model. Verbatim
> preserved.)
>
> **用户自行处理显影，也就是用户可能就是需要渲染出的显示的状态，也就是没有所谓会话态。**
> *The user handles visibility themselves — meaning the user may actually want the displayed state rendered, so there is no so-called session state.* (Owner, 2026-12-13.)

The owner's follow-up questions of the 2026-12-03/04 sessions and the agent-drafted resolutions
adopted with "落" — including superseded experiments — are archived in [log.md](log.md); this
body carries only the current truth.

## 1. Three classes of lines

| Class | Stored in the document? | Data flow | Examples |
|---|---|---|---|
| **Geometry line** | **Yes** — truth entity | Its own geometry is what gets rendered | Outlines, bones/skeletons, particle segments, mesh warp/weft lines |
| **Control line** | **Yes** — truth entity, and a relation's **input** | Drag → its own node positions change → relation evaluation → drives the targets | Group transform box, gradient control bar, camera box, track line, time-remap track |
| **Projection** | **Derived from components** (visibility controlled by the user) | Read: entity component → project as 0D/1D/2D primitive; write: drag → write back into the component → re-project; rendered whenever visible | 0D ports & toggles, zOrder order line, opacity slider line, 2D color/vector discs (shapes), relation wires, event phase lane, sample/prototype lines |

Two consequences:

- **The group transform box is a control line, not a projection of the member bounds.** If it were
  derived from the bounds, dragging the box → members move → bounds change → box changes would be a
  cycle. `architecture.md` §2.2's "a group's bounds = a derived line over members" is a *projection*
  (read-only derived view), not the box[^arch-doc].
- **Node-level `width`/`color` on a control line are that line's own data.** The decision that
  node-level width/color are shape paint applies to the boundary nodes of a **geometry** line; a
  gradient stop color is a node color, and a track keyframe value is a node attribute
  ([relations.md](relations.md) §1.0.1, §1.1).

Everything-is-entities is the substrate; "everything is visualizable as 2D primitives" is the
**query-modify interface**. Geometry and control lines are entities that *are* lines; every other
entity *has* a 2D projection whose visibility the user controls directly.

## 2. Unified ports + dimension-matched projections (no 1D dogma)

Connectability and editing geometry are **two orthogonal concerns**[^line-model-doc][^relations-doc]:

1. **Unified 0D topology ports (Port)**: every drivable field addressed by the pure 3-tuple
   `(EntityId, Component, FieldPath?)` exposes a minimal **0D port** on the stage. Relation wires
   (`track` / `oscillate` / `respond` / `propagate`) always attach to ports — independently of
   whether an editing primitive is currently visible.
2. **Dimension-matched value lenses using mo2d's own primitives**: instead of forcing every data
   type into a 1D line segment, each field projects onto the native mo2d primitive matching its
   intrinsic 2D/1D/0D dimension (staying strictly 2D per D11 — no 3D authoring widgets):

   | Data dimension | Native mo2d projection primitive | Examples |
   |---|---|---|
   | **0D boolean / port** | **Point (Node / Port / Toggle chip)** | Port anchor; 1-bit switches (`strokeOn`, `fillOn`, `closed`) |
   | **1D scalar / total order** | **Line (1D slider line / vertical order line)** | `opacity` 3-node slider line, `zOrder` vertical order line, `width`, `z` depth |
   | **2D coupled quantity** | **Shape (closed boundary + fill + cursor node)** | `fillColor` 2D color disc/square (gradient-filled shape + cursor, with sub-ports like `fillColor.h`), `gravity` / `dir` 2D polar vector disc (circle shape + centre-to-cursor segment), transform box |
   | **Discrete enum / label** | **Compact anchored label capsule** | `blend`, `cap`, `fillRule`, `tags` (readable labels without sprawling detent lines) |
   | **Time evolution (any dimension)** | **1D `track` control line** | Keyframing any port seamlessly expands it into a stored 1D track line; deleting all keys collapses it back |

   The owner's two verbatim forms in §0 (`zOrder` vertical order line, `opacity` 3-node horizontal
   slider line) are exact instances of the 1D row. Because 0D points, 1D lines and 2D shapes are
   all mo2d's own primitives, every projection still flattens into the single 2D render pipeline
   (§5) without inventing an alien widget toolkit.
3. **Visibility belongs to the user**: whether a port, value lens, or relation wire is visible is
   controlled directly by the user (and can be driven by commands/relations just like any other
   visibility flag). If the user keeps a slider line, color disc, or wire visible, it **renders**
   as part of the output; if they hide it, it disappears — no global panel forest and no hidden
   "session state" deciding behind the user's back (§4).

## 3. Complete entity → primitive mapping

| Entity | 2D visual primitive | Class |
|---|---|---|
| Geometry curve / outline | The curve itself | Geometry |
| Bone / skeleton | 2-node segment / polyline (shared promoted `Anchor` for branching) | Geometry |
| Collider | Its boundary segments | Geometry |
| Particle | Short directed segment | Geometry |
| Group transform box, gradient control bar, camera box | Box / bar line | Control |
| Track line (keyframes), time-remap track, 1D paint profiles | Straight line with keyframe/stop nodes on 1D `u` | Control |
| Shape (D12: oriented curve intervals + paint + zOrder) | Boundary = referenced geometry intervals; paint exposes 0D ports and projects by dimension: `zOrder` vertical order line / `opacity` 3-node slider line / `fillColor` 2D color-disc shape (with sub-ports) or gradient bar / `blend` compact label capsule / `fillOn`/`strokeOn` 0D toggle points | Projection |
| Relation instance | Directed wire between 0D ports (source → target); multi-input converges at a centre node | Projection |
| Parameter (static bool / scalar / enum / 2D vec / color) | 0D port + dimension-matched value lens (0D toggle / 1D slider line / 2D disc shape / label capsule); keyframed → 1D track line | Projection → Control |
| Input / event stream (v2: input control line; v1: `Document.events`) | Input event line: horizontal time line, each node = one reversible event occurrence (position = tick, payload = event type/target/coords; undoable, deletable, clearable); a wire to a target = a `respond` relation; its step (im=3) phase lane `gesture/<target>` is a pure read-only projection | Control (input truth) + Projection (phase lane) |
| Style template | Sample line | Projection |
| Tag | Tag anchor + membership directed wires | Projection |
| Name / ID | Text label on the entity's line/node; bulk view = an order line of names | Projection |
| Registry entry (D13) | Prototype line + namespace order line — **engine built-ins are generated by the bootstrap replay and are not persisted into the user's `.mo2d`; user/AI extensions persist with the document** ([architecture.md](architecture.md) §2.2.1) | Projection |
| Media payload | External byte stream (no geometry of its own); its frame box is a control line | — |

**Multi-source composition on the stage**: the "multi-input converges at a centre node" wire is
the 2D form of the explicit composition node in [relations.md](relations.md) §1: several
evaluation relations driving one target port meet at that centre node, which applies a
deterministic operator (`add` / `mul` / `blend` / `override`) and remains the **single writer**
of the target. The centre node is projected from the relation wiring — not a redundant
intermediate entity the user must create; dragging a new wire into it changes the composition,
and the validator still rejects a second independent writer on the same target.

**Input event lines vs. pure-projection gesture phase lanes**: the event stream itself reduces to an
ordinary reversible input control line (v1: `Document.events`, editable via `event.fire` undo,
`event.delete`, and `event.clear` — deleting/clearing the line resets interaction history with no
modal reset button), whereas the step-interpolated phase lane `gesture/<target>` is **derived from
it at view time** and never stored (no dual-write, no reserved-namespace patch; collapsing v1's
`Document.events` + materialized `gesture/*` into ECS input control-line entities + pure projection
is tracked under the v1 → v2/ECS & D10 refactor, [relations.md](relations.md) §1.2).

## 4. Single truth & user-controlled visibility (no session state)

mo2d does **not** split the world into "renderable document truth" vs. an engine-internal
"session state" (owner, 2026-12-13, §0):

- **What you show is what renders**: geometry lines, control lines, 0D ports, 1D sliders/order
  lines, 2D color/vector disc shapes, and relation wires all share one visibility model controlled
  by the user. If a user wants a control bar, slider line, or wire rendered into the final image or
  interactive app, leaving it visible renders it directly; hiding it removes it from both stage and
  render.
- **Determinism stays 100% pure**: rendering is a pure function `Frame = Render(doc, tick, camera)`
  where `tick` and `camera` are explicit evaluation arguments — there is no hidden view state
  affecting pixels behind the scenes, and both the human stage and AI `Query ECS` observe the exact
  same world.
- **Host-process tooling is simply outside the engine**: OS clipboard, undo/redo history stack,
  decoding/evaluation caches, AI chat context, and whether a viewer host writes to disk
  (`mo2d stage --no-save`) are ordinary host-process mechanics, not a second state layer inside the
  engine model.

## 5. The GPU argument, scoped

The owner's original claim (lines and line relations maximize GPU utilization; the concepts fit)
holds, but only in one layer[^vision-doc]:

- **Holds — the render layer**: geometry lines, control lines, and all visible 0D/1D/2D projection
  primitives flatten into one segment/curve/shape buffer and go through one instanced pipeline.
  The "one data shape ⇒ few draw calls ⇒ zero state switching" dividend is real here.
- **Does not hold — the storage/evaluation layer**: under "everything is an entity" the document
  splits into component tables (archetype / SoA). A shape has `BoundaryRef + Paint + zOrder`, an
  event is a timestamped fact, a style template is an attribute pack, a registry entry is metadata.
  They do **not** have one shape of data, they do not enter the geometry buffer, and they must not
  be forced into a single `LineCore` struct. `architecture.md` §2.2 states the current truth:
  `LineCore` belongs to geometry-bearing entities only, and every other entity reaches the stage
  through the component projector; `architecture.md` §3 and `vision.md` §3/§4 carry the same
  scope note[^arch-doc].

In short: **the unified data shape is a property of renderable geometry, not a property of all
entities.**

## 6. One truth, one schedule

The engine keeps exactly **one evaluation schedule**: every engine-internal relation is a pure
`per-tick` function inside `f(doc, tick, eventPrefix)` — deterministic, no AI, no
neighbouring-frame reads (the one-vote veto, [vision.md](vision.md) §6). There is no `on-command`
relation class: an earlier two-schedule experiment is superseded ([log.md](log.md) 2026-12-05).

- **AI analysis is an authoring-time toolchain / command producer**, not a relation. The
  reference-video → white-model conversion reads the whole clip (including frames before and
  after — the owner's constraint) at the user's explicit request, and **emits a batch of commands
  into the document**: closed lines, a skeleton polyline, bind relations, pose tracks indexed by
  `videoTick`. After that the document is ordinary content, and per-tick evaluation takes over
  ([reference-derive.md](reference-derive.md) §3).
- **The reference payload's timeline stays dynamic**: slow-motion / reverse / loop / offset edit
  only the time-remap track's keyframe nodes; the pose table (indexed by `videoTick`) is
  re-sampled by the ordinary deterministic relation `docTick → videoTick → pose / reference
  frame`. Re-running the AI toolchain is a user-triggered action, needed only when the whole-clip
  input changes.
- **Gesture lanes are pure projections of the same single truth** (§3 above).

## 7. Open questions

- [x] **Panels (settled 2026-12-05; refined 2026-12-13)**: `vector-tools.md`'s "four panels" are
  industry inventory shorthand, not mo2d UI — the stage stays permanently panel-free. They
  correspond to **four groups of user-controlled projections**: ① shape paint (`zOrder` order line /
  `opacity` slider line / `fillColor` 2D color-disc shape or control bar / `blend` label capsule /
  `fillOn`/`strokeOn` 0D toggles); ② layers & ownership (directed wires + order lines); ③
  align/transform (control boxes + constraint wires); ④ time & history (track lines, event/gesture
  lanes, command-stream undo). Visibility of every projection is controlled directly by the user
  ([vector-tools.md](vector-tools.md) §4, §2 & §4 above).
- [x] **Non-line boundary (settled 2026-12-05; refined 2026-12-13)**: names/tags/style templates
  are document entities with their own projections, and there is no engine-internal session state
  (§4); the sole non-line boundary in the document model is **external binary asset endpoints**
  ([line-model.md](line-model.md) §4).
- [ ] The mechanical sweep of counts/statuses/notation flagged by the 2026-12-03 logic audit
  (single-writer sentence, `events` in the format envelope; the 3d-extension header/body mismatch
  is settled 2026-12-05) — a separate batch.
