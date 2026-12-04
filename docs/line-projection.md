---
type: Design Document
title: "Three Classes of Lines: Geometry, Control, Projection"
description: Owner decisions of 2026-12-03/04 — everything is an entity and a line is the visualization of an entity, hence everything is lines; three line classes strictly separated (geometry and control lines are stored document truth, projection lines are session views over components and are never stored); the projection primitives (order line / continuous slider / discrete detent / directed wire, plus sample and prototype lines); a complete entity-to-line-form mapping; the GPU isomorphism argument scoped to the render layer; session state defined; derive relations have two evaluation schedules (on-command whole-clip measurement and per-tick alignment).
tags: [line, entity, projection, control-line, gpu, session-state, query-modify]
status: draft
generated: { by: zcode-agent/tc-code-latest, at: 2026-12-04T15:54:19Z }
sources:
  - id: line-model-doc
    resource: /line-model.md
    title: "本 bundle:万物皆线"
  - id: relations-doc
    resource: /relations.md
    title: "本 bundle:关系即函数"
  - id: arch-doc
    resource: /architecture.md
    title: "本 bundle:架构草案(§2.2.1 自举与线视图、§3 GPU 策略、§3.3 事件求值)"
  - id: reference-derive-doc
    resource: /reference-derive.md
    title: "本 bundle:可参考对象与派生链(§3 白模测量、§4 对齐)"
  - id: vision-doc
    resource: /vision.md
    title: "本 bundle:愿景(§3/§4 GPU 论据、§6 一票否决)"
---

**English** | [简体中文](line-projection.zh-CN.md)

# Three Classes of Lines

## 0. Normative Statements (owner-given, verbatim)

Punctuation convention: the owner's messages carry no sentence-final period; following the
practice of the rest of this bundle ([relations.md](relations.md) §0, [line-model.md](line-model.md) §0),
a full stop is added at the end of each quoted statement. All other characters are the owner's own.

> **既然一切皆实体，线是实体的可视化，所以一切皆线。**
> *Since everything is an entity and a line is the visualization of an entity, everything is lines.*
>
> (From the owner's 2026-12-03 message; the sentence goes on: "排查下文档整体逻辑不严密的地方".
> It is a claim about **viewing and editing** — every entity is seen and edited as lines — not a
> claim about storage.)
>
> **纯色图形的 zOrder可以用竖直线来表达，每个节点表示一个zOrder，在线上的顺序来表示；opacity用3节点的横线表达，中间点和左边点重合表示0，和右边点重合表示1。**
> *A solid shape's zOrder can be expressed as a vertical line: each node represents one zOrder, and
> the order along the line expresses the stacking order; opacity is a 3-node horizontal line — the
> middle node coinciding with the left endpoint means 0, coinciding with the right endpoint means 1.*
>
> **投影线和控制线要分开。**
> *Projection lines and control lines must be separated.*
>
> **GPU 论证缩范围。**
> *Narrow the scope of the GPU argument.*
>
> **参考视频是payload，有时间轴，作为创作期导入的话，就没法动态调节了。**
> *A reference video is a payload with its own timeline; treating it as a creation-time import would
> remove dynamic adjustment.*
>
> **参考视频生成白膜时可能会读取前后帧。**
> *Generating a white model from a reference video may read frames before and after the current one.*
> (The owner wrote 白膜; elsewhere in this bundle the term is 白模 / white model. Verbatim preserved.)

**Owner's follow-up questions in this session (verbatim)**: 这3样具体说说 / blend、fillColor呢？怎么用线表示好 /
关系实例、参数、事件怎么用线表示 / 样式模板 / 标签 / 命名和 注册表项呢？ / 会话态是啥 /
3. 视频→白模定为创作期导入器是啥 / 逐帧求值的运行时关系是不是更好些 /
那3. 视频→白模定为创作期导入器 需要怎么改. The answers below are **agent-drafted resolutions**,
adopted by the owner with "落" on 2026-12-04; none of them is an owner-worded normative statement.

## 1. Three classes of lines

"Line" carries three meanings in the library; they are now strictly separated[^arch-doc].

| Class | Stored in the document? | Data flow | Examples |
|---|---|---|---|
| **Geometry line** | **Yes** — truth entity | Its own geometry is what gets rendered | Outlines, bones/skeletons, particle segments, mesh warp/weft lines |
| **Control line** | **Yes** — truth entity, and a relation's **input** | Drag → its own node positions change → relation evaluation → drives the targets | Group transform box, gradient control bar, camera box, track line, time-remap track |
| **Projection line** | **No** — a session view over components | Read: entity component → project as a line; write: drag → write back into the component → re-project | zOrder order line, opacity/color slider lines, blend detent line, relation wires, event line, sample line, prototype line |

Two consequences:

- **The group transform box is a control line, not a projection of the member bounds.** If it were
  derived from the bounds, dragging the box → members move → bounds change → box changes would be a
  cycle. `architecture.md` §2.2's "a group's bounds = a derived line over members" is a *projection*
  line (read-only, cached, never stored), not the box[^arch-doc].
- **Node-level `width`/`color` on a control line are that line's own data.** The 2026-12-01 decision
  that node-level width/color are shape paint applies to the boundary nodes of a **geometry** line;
  a gradient stop color is a node color, and a track keyframe value is a node attribute
  ([relations.md](relations.md) §1.0.1, §1.1).

Everything-is-entities is the substrate; "everything is lines" is the **query-modify interface**.
Geometry and control lines are entities that *are* lines; every other entity *has* a line projection.

## 2. Projection primitives

| Primitive | Form | Read | Write |
|---|---|---|---|
| **Order line** (序线) | Vertical line with N nodes | Each node = one ordering value; the nodes' order along the line = the order | Drag a node past another → rewrite `zOrder` / layer order |
| **Continuous slider line** (连续滑块线) | 3-node horizontal line | `(mid − left) / (right − left)` = the scalar in `[min, max]`; mid at left = 0, mid at right = 1 | Drag the middle node → write the scalar |
| **Discrete detent line** (离散档位线) | N equally spaced tick nodes | The snapped node = the enum value | Click/drag to snap → write the enum |
| **Directed wire** (有向连线) | One directed segment; multiple inputs converge at a centre node | Source → target = one relation instance | Drag an endpoint to rebind; delete the wire = delete the relation; click it to expand its own parameter projection lines |

Two composite forms:

- **Sample line** (样本线段): a short segment that renders the style template on itself (WYSIWYG brush
  sample). Click it → expand slider/color lines to edit the template; pull a directed wire from it to
  a shape = `style.apply`.
- **Prototype line** (原型线): a registry entry (D13) = a line with port nodes (input/output
  signature) plus default-parameter slider/detent lines. The namespace directory is an order line;
  pulling an instance wire from the prototype instantiates that relation/command/fill kind.

**Combinations**: a multi-dimensional quantity is parallel slider lines — `fillColor` = three
(H/S/L: hue 0..360°, saturation 0..1, lightness 0..1), each line independently track-able; any
`blend`/`cap`/`fillRule` uses a detent line; pure color is one color stop, so solid fills and gradient
ramps share the same primitive.

**Static ↔ animated is one line in two states**: a static scalar/enum/vector is a slider/detent/
parallel-slider projection; giving it keyframes expands it into a **track line** (a stored control
line); deleting the keys collapses it back. Track lines are control lines — they drive targets.

## 3. Complete entity → line-form mapping

| Entity | Line form | Class |
|---|---|---|
| Geometry curve / outline | The curve itself | Geometry |
| Bone / skeleton | 2-node segment / polyline (shared nodes for branching) | Geometry |
| Particle | Short directed segment | Geometry |
| Group transform box, gradient control bar, camera box | Box / bar line | Control |
| Track line (keyframes), time-remap track | Straight line with keyframe nodes | Control |
| Shape (D12: boundary reference + paint + zOrder) | Boundary = the referenced geometry line; paint projects as: `zOrder` order line / `opacity` slider / `fillColor` H-S-L parallel sliders / `blend` detent line | Projection (over the shape's components) |
| Relation instance | Directed wire (source → target); multi-input converges at a centre node | Projection |
| Parameter (static scalar / enum / vec / color) | Slider / detent / parallel sliders; when keyframed → track line | Projection → Control |
| Event (`Document.events`) | Event timeline: horizontal time line, each node = one event occurrence (position = tick, tag = event type/payload); a wire from an event node to a target = a `respond` relation | Projection |
| Style template | Sample line | Projection |
| Tag | Tag anchor + membership directed wires | Projection |
| Name / ID | Text label on the entity's line/node; bulk view = an order line of names | Projection |
| Registry entry (D13) | Prototype line + namespace order line | Projection |
| Media payload | No projection of its own (external byte stream); its frame box is a control line | — |
| Session state | No projection — it *is* the projection layer | — |

**Known gap, honestly recorded**: the landed C8 `gesture/<target>` lines are a **stored, read-only
materialization** of `event.fire` (atomic dual-write), i.e. they are currently truth entities, not
pure projections. Converting them into projections of `Document.events` (the single truth) is a
refactor of D10 — recorded as an open question in §7, **not** claimed as done. No engine code changed
in this batch.

## 4. The GPU argument, scoped

The owner's original claim (lines and line relations maximize GPU utilization; the concepts fit)
holds, but only in one layer[^vision-doc]:

- **Holds — the render layer**: geometry lines, control lines, and the projection lines currently
  displayed on the stage all flatten into one segment/curve buffer and go through one instanced
  pipeline. The "one data shape ⇒ few draw calls ⇒ zero state switching" dividend is real here.
- **Does not hold — the storage/evaluation layer**: under "everything is an entity" the document
  splits into component tables (archetype / SoA). A shape has `BoundaryRef + Paint + zOrder`, an
  event is a timestamped fact, a style template is an attribute pack, a registry entry is metadata.
  They do **not** have one shape of data, they do not enter the geometry buffer, and they must not be
  forced into a single `LineCore` struct. `architecture.md` §2.2's "every entity without exception
  carries `{nodes, segment attrs, domain tag}`" is therefore scoped to geometry-bearing entities;
  `architecture.md` §3 and `vision.md` §3/§4 carry the same scope note[^arch-doc].

In short: **the unified data shape is a property of renderable geometry, not a property of all
entities.**

## 5. Session state (definition)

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

## 6. Two evaluation schedules of derive relations

The owner's "参考视频是payload…就没法动态调节了" and "逐帧求值的运行时关系是不是更好些" are
resolved by splitting one derive relation into two schedules (full treatment:
[reference-derive.md](reference-derive.md) §3/§4):

| Schedule | Trigger | Evaluator | Output | In `f(doc, tick, eventPrefix)`? |
|---|---|---|---|---|
| `on-command` | Explicit command (`derive.run`) | Authoring-time toolchain (AI vision + script adjudication) | A batch of commands → ordinary document entities | No — triggered through the command protocol |
| `per-tick` | Every frame | Deterministic engine | `docTick → videoTick → pose / reference frame` | Yes |

- The `on-command` measurement **reads the whole clip, including frames before and after** the
  current one (sliding-window affine fits, two-sample joint solving). Its input is the full video
  payload + measurement parameters, and its output is a **pose table indexed by `videoTick`** —
  cross-frame information is baked into each pose value. Runtime evaluation never reads neighbouring
  frames, never calls AI, and stays a pure function of the current tick (the one-vote veto is
  untouched)[^vision-doc].
- Editing the time-remap track only re-samples the pose table, so slow-motion / reverse / loop /
  offset are fully dynamic. Re-measurement is triggered only when the **whole-clip input** changes
  (video replaced, clip trimmed, window/segmentation parameters changed).
- `DeriveSystem` of §5 in `reference-derive.md` is an `on-command` system of the same relation
  family — no special import channel, no new concept, no bypass of the relation model.

## 7. Open questions

- [ ] **Panels**: is `vector-tools.md`'s "six tools + four panels" the direction (revising "no panels"
  / MVP D8), or are all panels generatable views with a permanently panel-free stage? Pending owner.
- [ ] **Non-line boundary**: do symbols/names/tags/style templates dissolve into entities now that
  everything is an entity? Pending owner; this batch deliberately leaves `line-model.md` §4 and the
  glossary's boundary section untouched.
- [ ] **Gesture lines**: refactor C8's atomic dual-write into pure projections of `Document.events`;
  D10 stays frozen until the owner decides.
- [ ] Whether this batch enters `mvp.md` §8 as a frozen decision (D14) — pending owner; no D number
  has been assigned.
- [ ] The mechanical sweep from the 2026-12-03 logic audit (counts, stale statuses, notation
  collisions, channel→parameter sweep, single-writer sentence, `events` in the format envelope,
  D12 sweep, 3d-extension header/body) — a separate batch.
