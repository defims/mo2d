---
type: Design Document
title: "Three Classes of Lines: Geometry, Control, Projection"
description: The human-facing half of the first principle — every attribute of every entity, including non-spatial ones, is visualized as a line primitive so any attribute can be a linkage endpoint; three line classes strictly separated (geometry and control lines are stored document truth, projection lines are session views over components and are never stored); order/scalar/multi-dimensional/enum line primitives with expand-on-demand/collapse for a quiet stage; the complete entity-to-line mapping; session state defined; the GPU argument scoped to the render layer; the engine keeps one per-tick evaluation schedule and AI analysis is an authoring-time toolchain.
tags: [line, entity, projection, control-line, gpu, session-state, query-modify]
status: draft
generated: { by: zcode-agent/gemini-3.1-pro, at: 2026-12-08T03:44:57Z }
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

> **This document's scope**: how every entity becomes a human-friendly 2D line — the three line
> classes, the projection forms, the complete entity-to-line mapping, session state and the
> render-layer GPU scope.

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

The owner's follow-up questions of the 2026-12-03/04 sessions and the agent-drafted resolutions
adopted with "落" — including the superseded two-schedule experiment — are archived in
[log.md](log.md); this body carries only the current truth.

## 1. Three classes of lines

| Class | Stored in the document? | Data flow | Examples |
|---|---|---|---|
| **Geometry line** | **Yes** — truth entity | Its own geometry is what gets rendered | Outlines, bones/skeletons, particle segments, mesh warp/weft lines |
| **Control line** | **Yes** — truth entity, and a relation's **input** | Drag → its own node positions change → relation evaluation → drives the targets | Group transform box, gradient control bar, camera box, track line, time-remap track |
| **Projection line** | **No** — a session view over components | Read: entity component → project as a line; write: drag → write back into the component → re-project | zOrder order line, opacity slider line, relation wires, the event lane, sample line, prototype line |

Two consequences:

- **The group transform box is a control line, not a projection of the member bounds.** If it were
  derived from the bounds, dragging the box → members move → bounds change → box changes would be a
  cycle. `architecture.md` §2.2's "a group's bounds = a derived line over members" is a *projection*
  line (read-only, cached, never stored), not the box[^arch-doc].
- **Node-level `width`/`color` on a control line are that line's own data.** The decision that
  node-level width/color are shape paint applies to the boundary nodes of a **geometry** line; a
  gradient stop color is a node color, and a track keyframe value is a node attribute
  ([relations.md](relations.md) §1.0.1, §1.1).

Everything-is-entities is the substrate; "everything is lines" is the **query-modify interface**.
Geometry and control lines are entities that *are* lines; every other entity *has* a line projection.

## 2. Every attribute is a line (expand on demand)

"Everything is lines" covers **every attribute, including non-spatial ones** — there is no widget
exception[^line-model-doc]. A human is a first-class user, query and modify are unified, and most
attribute changes in this engine are **linked**: a bone angle drives opacity, an event drives the
blend mode, a curve length drives hue. A dropdown or a pop-up color picker would fall outside the
uniform line interaction model: it cannot be an endpoint of a relation wire, and it cannot expand
seamlessly into a track line[^relations-doc].

- **Uniform line primitives** — all attributes use the same families of lines:
  - `zOrder` → a vertical order line;
  - `opacity` and other scalars → a 3-node continuous slider line;
  - `fillColor` and other multi-dimensional quantities → parallel slider lines (H/S/L, each
    independently linkable or keyframeable) or a control bar with color-stop nodes;
  - `blend` / `cap` / `fillRule` and other enums → a discrete detent line;
  - **linking** → pull a directed wire from the source entity/attribute line onto a node of the
    target attribute line. This connectability is the core reason for the uniform form.
  The owner's two verbatim forms in §0 (the zOrder order line, the opacity slider line) are exact
  instances of this rule. Spatial/temporal things — contours, bones, colliders, tracks, transform
  boxes, gradient bars, relation wires, event lanes — are lines by the same argument.
- **A quiet stage without exceptions** — non-spatial attribute lines default to **collapsed**,
  attached to their entity; they expand beside the entity on selection, when a link is created or
  when dependencies are traced, stay bidirectionally bound to the ECS, and are put away after use.
  An attribute line that already participates in a linkage can stay visible or be highlighted on
  demand — no forest of global panels, and no fallback to conventional controls.

**Static ↔ animated is one quantity in two states**: a static parameter is shown by its line
primitive; giving it keyframes expands it into a **track line** (a stored control line); deleting
the keys collapses it back. Track lines are control lines — they drive targets. The ECS stays the
truth in all cases.

**Spatial anchoring of projection lines**: an expanded non-spatial attribute line (order line,
slider line, parallel slider lines, detent line) is anchored to its entity's world position — or
to an anchor point of its bounding box — while its length and node sizes are drawn at a
**constant screen-pixel scale**, so canvas zoom/pan changes neither its shape nor its hit area.
Projection lines share the geometry lines' single 2D stage hit test and connect gesture: a wire
can be dragged from any node of an attribute line to any other entity's attribute line, which is
what makes arbitrary cross-entity linkage work. Screen-space size and expand/collapse are session
state (§4), never document truth; the ECS holds only the component value.

## 3. Complete entity → line-form mapping

| Entity | Line form | Class |
|---|---|---|
| Geometry curve / outline | The curve itself | Geometry |
| Bone / skeleton | 2-node segment / polyline (shared nodes for branching) | Geometry |
| Collider | Its boundary segments | Geometry |
| Particle | Short directed segment | Geometry |
| Group transform box, gradient control bar, camera box | Box / bar line | Control |
| Track line (keyframes), time-remap track | Straight line with keyframe nodes | Control |
| Shape (D12: boundary reference + paint + zOrder) | Boundary = the referenced geometry line; paint projects as: `zOrder` order line / `opacity` 3-node slider line / `fillColor` parallel slider lines (H/S/L, each independently linkable or keyframeable) or a color-stop control bar / `blend` discrete detent line beside the entity | Projection |
| Relation instance | Directed wire (source → target); multi-input converges at a centre node | Projection |
| Parameter (static scalar / enum / vec / color) | Scalar → 3-node slider line; enum → discrete detent line; vec/color → parallel slider lines or a color-stop control bar; every line can be a linkage endpoint; when keyframed → track line | Projection → Control |
| Input / event stream (v2: input control line; v1: `Document.events`) | Input event line: horizontal time line, each node = one reversible event occurrence (position = tick, payload = event type/target/coords; undoable, deletable, clearable); a wire to a target = a `respond` relation; its step (im=3) phase lane `gesture/<target>` is a pure read-only projection | Control (input truth) + Projection (phase lane) |
| Style template | Sample line | Projection |
| Tag | Tag anchor + membership directed wires | Projection |
| Name / ID | Text label on the entity's line/node; bulk view = an order line of names | Projection |
| Registry entry (D13) | Prototype line + namespace order line — **engine built-ins are generated by the bootstrap replay and are not persisted into the user's `.mo2d`; user/AI extensions persist with the document** ([architecture.md](architecture.md) §2.2.1) | Projection |
| Media payload | No projection of its own (external byte stream); its frame box is a control line | — |
| Session state | No projection — it *is* the projection layer | — |

**Multi-source composition on the stage**: the "multi-input converges at a centre node" wire is
the 2D form of the explicit composition node in [relations.md](relations.md) §1: several
evaluation relations driving one target attribute meet at that centre node, which applies a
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

## 4. Session state (definition)

Session state = state inside the editor/host process that is **not in the document**, is not saved,
and resets when the project reopens: view (zoom/pan/current tick/playhead/expand-collapse), selection,
hover, drag handles, undo/redo stack, clipboard, AI chat context, decoding/evaluation caches, and
**the projection-line views themselves**.

Two hard reasons to keep it out:

1. **Byte-level determinism / frozen gate**: the document truth must be hashable and reproducible.
   Putting the playhead, selection, or canvas zoom into the document would change the hash between
   two opens. Output is a function of `doc + tick + eventPrefix` only — never of "what the user is
   looking at".
2. **Query-modify unity**: the "query" half must not pollute the "edit" result. Projection lines are
   that query half; storing them in `Document.lines` would create a second copy of the truth.

**Boundary criterion**: delete the state → re-render the same document at the same tick → identical
pixels ⇒ session state; pixels change ⇒ document truth. Under this rule recorded interaction events
**are** document truth (never a shadow `session.event` buffer that would desynchronize human stage
and AI `Query ECS`/headless renders), while the undo stack and paused selection are session state.
A viewer-only player ("play without saving") keeps one truth inside the engine and simply disables
host disk persistence (`mo2d stage --no-save`).

## 5. The GPU argument, scoped

The owner's original claim (lines and line relations maximize GPU utilization; the concepts fit)
holds, but only in one layer[^vision-doc]:

- **Holds — the render layer**: geometry lines, control lines, and the projection primitives
  currently displayed on the stage all flatten into one segment/curve buffer and go through one
  instanced pipeline. The "one data shape ⇒ few draw calls ⇒ zero state switching" dividend is
  real here.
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

- [x] **Panels (settled 2026-12-05)**: `vector-tools.md`'s "four panels" are industry inventory
  shorthand, not mo2d UI — the stage stays permanently panel-free. They correspond to **four groups
  of projection lines, expanded on demand and collapsed after use**: ① shape paint (`zOrder` order
  line / `opacity` slider line / `fillColor` slider or color-stop bar / `blend` detent line);
  ② layers & ownership (directed wires + order lines); ③ align/transform (control boxes + constraint
  wires); ④ time & history (track lines, event/gesture lanes, command-stream undo). Each group is a
  session view over ECS components ([vector-tools.md](vector-tools.md) §4, §2 above).
- [x] **Non-line boundary (settled 2026-12-05)**: names/tags/style templates are document entities
  with their own projection lines, never a boundary category; the boundary has exactly two
  categories — out-of-document session state and binary asset endpoints
  ([line-model.md](line-model.md) §4).
- [ ] The mechanical sweep of counts/statuses/notation flagged by the 2026-12-03 logic audit
  (single-writer sentence, `events` in the format envelope; the 3d-extension header/body mismatch
  is settled 2026-12-05) — a separate batch.
