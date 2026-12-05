---
type: Design Document
title: "Three Classes of Lines: Geometry, Control, Projection"
description: The human-facing half of the first principle — every entity projects to a human-friendly 2D line; three line classes strictly separated (geometry and control lines are stored document truth, projection lines are session views over components and are never stored); projection forms governed by "human-friendly first", never dogmatic 1D splits; the complete entity-to-line mapping; session state defined; the GPU argument scoped to the render layer; the engine keeps one per-tick evaluation schedule and AI analysis is an authoring-time toolchain.
tags: [line, entity, projection, control-line, gpu, session-state, query-modify]
status: draft
generated: { by: zcode-agent/tc-code-latest, at: 2026-12-05T05:01:30Z }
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

> **Canonical position** — mo2d is **a 2D engine whose first-class users are both a human and an AI**:
> timelines, bones, physics, collisions, events and state machines are native 2D-engine capabilities,
> not features bolted onto a "vector animation tool". There is exactly **one truth** with two
> isomorphic faces: the **truth layer** (AI + runtime) is a flecs-style bootstrapped ECS in which
> everything — including component definitions, relation types, validator rules and registries — is
> an entity, with only a minimal native seed that never self-hosts (Tick clock, SoA storage, DAG
> scheduling, command dispatch, parsing, rasterization); it is structured, queryable, statically
> analyzable and byte-deterministic. The **human layer** is 2D lines: every entity projects to a
> human-friendly 2D visualization (a line is the visualization of an entity), query-modify unified
> and bidirectionally bound. Because everything is an entity and every entity can be visualized,
> **everything is lines** — a claim about the human-facing view/edit layer, not about storage.
> Dragging a 2D line writes a component; AI reads/writes of the world are reflected on the 2D lines
> at once. Both users are peers: the AI reads the same world through a first-class **Query ECS**
> interface. The GPU "isomorphic data" dividend applies at the **render layer** only; storage and
> evaluation split into ECS component tables (SoA). Full statement: [vision.md](vision.md) §0.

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

## 2. Human-friendly projections (not a dogma)

"Human-friendly" is the supreme criterion for what gets a line form and what does not:

- **Natural line forms** — anything spatial or temporal is drawn as a line, because a line is the
  honest 2D representation of it: contours, bones/skeletons, colliders, tracks (keyframes),
  transform boxes, gradient bars, relation wires between entities, the event lane on the time axis.
- **Non-spatial attributes stay attached to their entity** — color, enums, hierarchy, metadata do
  not get their own always-on geometry. They live beside the entity, **expand on demand when the
  entity is selected or queried, bind bidirectionally to the ECS, and are put away after use** —
  no forest of global panels.
- **But intuition wins over dogma**: where a widget is the friendlier 2D form, use the widget.
  A color is edited with one intuitive color strip (a gradient bar anchored beside the entity —
  H/S/L stay internal component fields), not by splitting it into three separate 1D slider lines.
  The owner's two verbatim forms above (the zOrder order line and the opacity slider line) remain
  exact instances of this rule: each is the intuitive form for its quantity — not proof that
  every attribute must become a slider.

Where a scalar reads naturally as a position on a bar, the bar is a line; where it reads better
as a snapped tick, it is a tick; where neither is friendlier than a compact widget, it is a
widget. The ECS stays the truth in all cases.

**Static ↔ animated is one quantity in two states**: a static parameter is shown by its friendly
form; giving it keyframes expands it into a **track line** (a stored control line); deleting the
keys collapses it back. Track lines are control lines — they drive targets.

## 3. Complete entity → line-form mapping

| Entity | Line form | Class |
|---|---|---|
| Geometry curve / outline | The curve itself | Geometry |
| Bone / skeleton | 2-node segment / polyline (shared nodes for branching) | Geometry |
| Collider | Its boundary segments | Geometry |
| Particle | Short directed segment | Geometry |
| Group transform box, gradient control bar, camera box | Box / bar line | Control |
| Track line (keyframes), time-remap track | Straight line with keyframe nodes | Control |
| Shape (D12: boundary reference + paint + zOrder) | Boundary = the referenced geometry line; paint projects as: `zOrder` order line / `opacity` slider line / one intuitive color strip (fill color) / blend-mode picker beside the entity | Projection |
| Relation instance | Directed wire (source → target); multi-input converges at a centre node | Projection |
| Parameter (static scalar / enum / vec / color) | Its friendly form: slider / detent / compact widget; when keyframed → track line | Projection → Control |
| Event (`Document.events`) | Event lane: horizontal time line, each node = one event occurrence (position = tick, tag = event type/payload); a wire from an event node to a target = a `respond` relation | Projection (pure, derived from the event stream) |
| Style template | Sample line | Projection |
| Tag | Tag anchor + membership directed wires | Projection |
| Name / ID | Text label on the entity's line/node; bulk view = an order line of names | Projection |
| Registry entry (D13) | Prototype line + namespace order line — **engine built-ins are generated by the bootstrap replay and are not persisted into the user's `.mo2d`; user/AI extensions persist with the document** ([architecture.md](architecture.md) §2.2.1) | Projection |
| Media payload | No projection of its own (external byte stream); its frame box is a control line | — |
| Session state | No projection — it *is* the projection layer | — |

**Gesture lanes are pure projections**: the landed C8 `gesture/<target>` lines are currently
materialized in the document by `event.fire` (atomic dual-write) — an engine-side shadow state.
The single-truth spec is that the lane is **derived from `Document.events` at view time**, never
stored, with no reserved-namespace patch; refactoring the engine to match is pending
([relations.md](relations.md) §1.2, [log.md](log.md) 2026-12-05).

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
pixels ⇒ session state; pixels change ⇒ document truth. Under this rule `Document.events` **is**
document truth (it is serialized in `engine/src/format.rs`), while the undo stack is session state —
the two must not be confused.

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
  be forced into a single `LineCore` struct. `architecture.md` §2.2's "every entity without
  exception carries `{nodes, segment attrs, domain tag}`" is therefore scoped to geometry-bearing
  entities; `architecture.md` §3 and `vision.md` §3/§4 carry the same scope note[^arch-doc].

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

- [ ] **Panels**: is `vector-tools.md`'s "six tools + four panels" the direction (revising "no panels"
  / MVP D8), or are all panels generatable views with a permanently panel-free stage? Pending owner.
- [ ] **Non-line boundary**: do symbols/names/tags/style templates dissolve into entities now that
  everything is an entity? Pending owner; `line-model.md` §4 keeps the current three categories.
- [ ] The mechanical sweep of counts/statuses/notation flagged by the 2026-12-03 logic audit
  (single-writer sentence, `events` in the format envelope, 3d-extension header/body) — a separate
  batch.
