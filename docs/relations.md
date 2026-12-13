---
type: Design Document
title: "Relations are Functions: The Predefined Relation Library and Custom Relations"
description: mo2d's behavior model — relation = a pure function over entities/components; sets/layers/groups = predefined relations; the standard library splits into structural relations (topology/reference edges) and per-tick evaluation relations (declared read/write component sets); unified 3-tuple attribute addressing `(EntityId, Component, FieldPath?)` with Promote-on-Address `Anchor` entities and 1D manifold `u` (§0.1); custom relations, DAG evaluation, event-prefix folding and conflict handling.
tags: [relation, function, linkage, evaluation, interaction, events]
status: draft
generated: { by: zcode-agent/gemini-3.1-pro, at: 2026-12-13T15:28:58Z }
sources:
  - id: m-bone
    resource: /moho-mapping.md
    title: "本 bundle:Moho 格式事实汇总(字段名/默认值/通道码——事实不受版权保护)"
  - id: mohoproj-format
    resource: /moho-mapping.md
    title: "本 bundle:Moho 格式事实汇总(字段名/默认值/通道码——事实不受版权保护)"
  - id: line-model-doc
    resource: /line-model.md
    title: "本 bundle:万物皆线"
---

**English** | [简体中文](relations.zh-CN.md)

# Relations are Functions

> **Canonical position** — mo2d is a 2D engine built for both humans and AI as first-class
> users — a flecs-style bootstrapped ECS as the single truth layer, projected as 2D lines for
> humans (everything is an entity, every entity is visualizable, hence everything is lines).
> Full statement: [vision.md](vision.md) §0.

> **This document's scope**: the behavior half of the truth layer — relations/systems as pure
> functions over entities and components, the standard relation library, custom relations, DAG
> evaluation and event-prefix folding. Every relation instance is itself an entity and has a 2D
> line projection ([line-projection.md](line-projection.md) §3).

**Relation = function**: takes entities, lines and parameters as input, and outputs derived
structure and values. The document is the relation graph over all entities; animation is its
frame-by-frame evaluation over time.

## 0. Normative Statements (owner-given, verbatim)

> **集合本质是线和线的关系,只不过是预定义关系;关系就是函数;关系的参数就是集合的参数。**
> *A set is, in essence, a relation between lines — merely a predefined one; a relation is a function; a relation's parameters are the set's parameters.*
>
> **模拟过程本质是线和线的关系。**
> *A simulation process is, in essence, a relation between lines.*
>
> **嵌套层、父子层本质是线与线的关系映射。**
>
> **就像ae有合成层一样,视频、图形、群组其实是中间结果当作整体来处理的,相当于中间变量。**
> *Like AE's precompositions: video, shapes and groups are intermediate results treated as wholes — intermediate variables.*
> *Nested layers and parent-child layers are essentially relation mappings between lines.*
>
> **既然一切皆实体，线是实体的可视化，所以一切皆线。**
> *Since everything is an entity and a line is the visualization of an entity, everything is lines.*
> (Owner, 2026-12-03 — the first clause of a longer sentence that goes on "排查下文档整体逻辑不严密的地方"; a claim about viewing/editing, not about storage; see [line-projection.md](line-projection.md) §1.)
>
> **投影线和控制线要分开。**
> *Projection lines and control lines must be separated.* (Owner, 2026-12-04.)
>
> **纯色图形的 zOrder可以用竖直线来表达，每个节点表示一个zOrder，在线上的顺序来表示；opacity用3节点的横线表达，中间点和左边点重合表示0，和右边点重合表示1。**
> *A solid shape's zOrder can be expressed as a vertical line — each node represents one zOrder and their order along the line is the stacking order; opacity is a 3-node horizontal line, with the middle node coinciding with the left endpoint for 0 and the right endpoint for 1.* (Owner, 2026-12-04; the full primitive set is in [line-projection.md](line-projection.md) §2.)
>
> **GPU 论证缩范围。**
> *Narrow the scope of the GPU argument.* (Owner, 2026-12-04; [line-projection.md](line-projection.md) §5.)

Hence: layers/groups are not container types but **organizational predefined relations**; "a layer's opacity/blend mode"
is a parameter of that relation function; document-level parameters such as "frame rate/color space" are parameters of the **root relation**.

## 0.1 Unified attribute addressing

**One 3-tuple address syntax for every read and write**: in the target ECS architecture, `track`,
`propagate`, `respond`, the command protocol and Query ECS all address a value with the pure
3-tuple **`(EntityId, Component, FieldPath?)`** — e.g. `(shape_a, Paint, opacity)`,
`(shape_a, Paint, fillColor.h)`, `(elbow, Point, pos)`. There is **no array-index slot** in any
protocol or relation address:

- **Promote-on-Address (`Anchor` entities)**: ordinary interior knots of a curve live densely in
  `LineCore` SoA arrays with zero per-knot entity overhead. The moment a knot is addressed by a
  relation or shared across ≥ 2 lines, it is promoted to a first-class **`Anchor` entity**
  (`anchor: "<name>"`), addressed as `(elbow, Point, pos)`. Topology edits (`knot.upsert` /
  `knot.delete`) shift array slots underneath without ever breaking a relation address;
- **Space-time isomorphic 1D manifold coordinate `u: i64`**: every line is a 1D ordered manifold
  — time tracks use `u = tick`, geometric curves use a strictly ascending integer coordinate
  `u` (default uniform grid `k * 2^32`, integer midpoint subdivision on insert; surviving knots'
  `u` never change; omitted in JSON when uniform). Curves and tracks share the exact same
  `knot.upsert {line, at: u, ...}` and `knot.delete {line, at: u}` operations.

A relation declares its read and write sets as lists of 3-tuples, so any component field —
including non-spatial attributes — can be a linkage endpoint, keyframed by a track line, or
queried, without per-relation field inventions ([architecture.md](architecture.md) §2.3,
[line-projection.md](line-projection.md) §2). The v1 engine's `target{line, node?, attr}` /
`write{line, attr}` / `trigger` fields are the historical MVP form (§1.1); they accept promoted
anchor names as well as legacy integer slots during the v1 → v2/ECS transition, and old v1
documents stay readable through the MIGRATIONS chain ([file-format.md](file-format.md) §2).

## 1. Predefined Relations (the Standard Relation Library)

The standard library splits by ECS semantics into two pure groups: **structural relations** carry
topology and reference edges (no per-tick numeric evaluation), while **evaluation relations** are
pure `per-tick` functions declaring their read/write component sets (addressing: §0.1).

**Structural relations — topology / reference edges, no per-tick numeric evaluation** (ECS
structural edges / component references):

| Class | Relation | Semantics (function-signature sketch) | Parameters — examples |
|---|---|---|---|
| Organization | **layer** | (set of lines) → an ordered renderable unit | Visibility, opacity, blend mode, transform (box line), optional **`clip: ShapeRef`** (clips the layer's render domain to any existing shape) |
| Organization | **group** | (set of lines) → a named package | Name, expanded state |
| Organization | **ownership / hierarchy mapping** | (parent relation, child line/child relation) → nesting | Depth/occlusion ordering parameters |
| Connection | **shared anchor (topological incidence)** | (line A knot ↔ line B knot) carry the same promoted `Anchor` entity `(a, Point, pos)` — **undirected incidence**, retiring directional `share` copy hacks | Single-writer check applies to the shared `Anchor` entity (at most one active position driver across all incident lines; `sim` auto-anchors to shared anchors) |
| Generate | **shape (fill region)** | boundary reference: oriented 1D curve intervals `[(curve, from: u, to: u, dir: ±1), …]` (outer + reversed inner intervals for compound paths & holes) → a renderable region; **one curve may be shared by N shape relations** with zero seam drift across knot insertions (relations only read lines; curve reuse = several relations with the same input) | fillOn/strokeOn, fill rule (`even-odd` / `non-zero`), style, 1D paint profiles (`widthProfile` / `colorProfile`), optional **`clip: ShapeRef`**, **zOrder (a parameter — stacking is animatable)** |
| Reference | **external asset reference external-ref** | (out-of-document entity) → an anchorable payload | file:// path, relative base |

**Evaluation relations — pure `per-tick` functions declaring read/write component sets**:

| Class | Relation | Semantics (function-signature sketch) | Parameters — examples |
|---|---|---|---|
| Time | **track relation** | (track line, target attribute) → sampled and written every frame; **the track itself = a line** (nodes = keyframes: position = tick, value = node-level attribute) — the track is data, the track relation is the wiring (decision [decisions.md](decisions.md) D1) | Interpolation/easing = the track line's segment-level attribute (per-component handles); interpolation codes follow Moho (moho-mapping §5.2): **0 linear / 3 step / 9 Bézier** — step (im=3) is the discrete parameter, the basis of Switch/state machines (established 2026-11-17, roadmap C7) |
| Binding | **bind** | (node, bone line/mesh line/control bar) → the node moves with the line | Weights, falloff |
| Constraint | **constraint** | (polyline, post-driver positions) → projected rigid/angle-bounded positions on the rest-length manifold; **undirected & polar-free**: `LineCore` stays pure Cartesian `Vec3` with zero parent-child tree — causal direction (circular-arc anti-chord-shrinkage, forward/backward FK, IK reach & clamp, dual-pin squat, closed 4-bar linkages) emerges per frame from 3-tier node compliance `Pin (0) < Driven (ε) < Free (1)` | `pins[]` (compliance-0 anchors), `angleStiffness` (`0..1`, rest-angle preservation on free tails), relative `minAngle`/`maxAngle` (degrees), `iterations` |
| Drive | **propagate** | (control line, target line set) → targets follow the control | Drive mapping, value range |
| Generate | **gradient** | (control bar, target paint) → per-node fill/stroke colors | Color stops (position/color), fill/stroke role; stops animate through color tracks (roadmap B3) |
| Drive | **oscillate** | (target attribute) → a periodic value of tick: base + amplitude × wave(tick − phase); the deterministic cyclic driver (breathe/sway/float/spin) — physical sway stays with simulate | Waveform (sine/triangle/saw), period (ticks), phase, base, amplitude (established 2026-11-17) |
| Dynamic | **simulate** | (line set, force field) → the line set after frame-by-frame integration | Spring/damping/gravity/wind/collision/particle emission rate; random seed |
| Dynamic | **particles** | (emitter line/node, explicit **seed**, params) → emitted short directed segments | rate/speed/dir/spread/life/size/color/len, gravity, damping, collision, bounce; replay-from-seed is byte-identical (roadmap B6) |
| Interaction | **respond** | (event × guard) → ordered actions: **write** a parameter {target line+attr, value \| add} / **fire** an event; events ∈ {tap, press, release, hoverIn, hoverOut, overlap(lineB), timePoint(t)}; **a state machine = a discrete parameter + guarded respond relations**; a listener = a respond relation on a target line — no new concept (established 2026-11-17, see §1.2) | Event vocabulary, guard {channel, op, value}, actions list, hit-test radius, `minHold`/`maxHold` (release-class hold discrimination — C8, see §1.2) |
| Generate | **derive** | (input line set / parametric intent controller) → a deterministic derived curve or shape; preserves high-level authoring intent (parametric polygons/stars, non-destructive 2D boolean ops `union`/`subtract`/`intersect`/`xor`, text→outline, stroke expand, medial axis/envelope/loft) until explicitly baked/detached into a free curve | Parametric controller fields (`radius`, `points`, `innerRatio`, …), boolean op, font ref + text, loft/envelope params |

**Multi-source composition under single-writer**: when several evaluation relations drive the same
target attribute node, they do **not** each write it. Their wires converge at one explicit
**composition node** carrying a deterministic operator (`add` / `mul` / `blend` / `override`,
applied in a fixed document order), and that node is the **single writer** of the target address
(§0.1); the validator still rejects a second independent writer on the same target, so
determinism and the frozen hashes hold. The node is generated by the relation wiring itself — on
the 2D stage it projects as the "multi-input converges at a centre node" form of
[line-projection.md](line-projection.md) §3, so the user never creates a redundant intermediate
entity.

### 1.0.1 Line/shape split — option A: paint lives on shapes

**The essence of "one closed curve, multiple shapes": one curve + a group of shape
entities — structurally identical to layers. Line and shape are split apart.**

- **Line = pure geometry**: ordered knots on the 1D `u` manifold + segments/handles, carrying
  **no fill/stroke semantics**;
- **Variable stroke width / color = 1D Paint Profile Control Lines** (`widthProfile: u ↦ width`,
  `colorProfile: u ↦ rgb(a)`): rather than indexing stroke width/color by knot count, variable
  stroke paint is an ordinary 1D track line sampled over the curve's `u` domain — so two shapes
  sharing one curve carry independent widths/colors, and adding/deleting geometric knots never
  distorts stroke paint (the per-node color family `colorStrength`/`colored` travels with `color`
  as a corollary);
- **Scope of the previous bullet**: it applies to **geometry lines**; on a **control line**
  (gradient control bar, track line, paint profile line) node-level color/width/value are that
  line's own data — a stop color is a node color, a keyframe value is a node attribute
  ([line-projection.md](line-projection.md) §1);
- **Shape = an independent entity**: boundary reference as oriented 1D curve intervals
  `(curve, from: u, to: u, dir: ±1)` (whole curve / De Casteljau-trimmed sub-interval /
  multi-curve compound with holes — topology-invariant upgrade of Moho's `edges {curve, segment,
  flag}` [^mohoproj-format]) + **paint (fill + stroke + 1D profiles) + zOrder**;
- **One curve, N shapes** = the curve referenced by N shape entities (edit the curve
  once, all N shapes change, and inserting knots on a shared seam keeps 0 gap across all N
  shapes); the curve no longer carries fillOn/strokeOn — strokes live on shapes too (Moho's
  "one curve, two roles" returns in a more thorough form);
- **Bare-line sugar**: an open line's stroke is auto-materialized by the engine as an
  **implicit shape** (explicit once edited) — lines are pure geometry, all paint lives on
  shapes;
- Isomorphism principle: **geometry (lines/nodes) and semantic organization
  (layers/shapes/skeletons) are orthogonal** — layers organize line sets, shapes
  organize "boundary + paint", skeletons organize nodes.

**Stacking order**:
- shape entities carry a **zOrder parameter** (Moho's `shape_order` is itself
  animatable[^mohoproj-format]) ⇒ **stacking can be keyframed** (card flips, occlusion
  reversals);
- three layers of convenience: a component-write command addressing `(shape_a, Shape, zOrder)`
  (§0.1); AI natural language; direct stage manipulation (the AI generates a temporary depth
  slider on the spot — a control bar is a line); semantic commands
  bringForward/sendBackward/toFront/toBack (= deterministic zOrder arithmetic);
- **two-level ordering composed lexicographically**: between layers = the ownership
  relation's ordering parameter; within a layer = the zOrder channel; global render
  order = `(layerOrder, zOrder)`;
- two overlapping fill regions over the same curve both render, ordered by zOrder
  (well-defined); the fill rule is a parameter of the shape relation (logic payload).

**Consequences for the vocabulary**: the line-level paint family
(fillOn/strokeOn/fillColor/strokeColor/lineWidth) and node-level width/color **belong to shape
paint** ([moho-mapping.md](moho-mapping.md) §7.1); the gradient relation's target and the track
relation's node-level `width`/`color` targets move to shapes accordingly. *Engine status*: the
as-built engine still targets line fill/stroke roles — one refactor. Deleting a curve leaves
referencing shapes boundary-less → validator reports "missing boundary".

Grounding in Moho semantics:
- Angle constraints: Bone `fConstraints`/`fMinConstraint`/`fMaxConstraint`[^m-bone];
- Smart bones (Action dials driving multi-channel lookup tables[^m-bone]) → a special case of the propagate relation, generalized;
- Bone dynamics (`fBoneDynamics` + the spring/damping/force parameter families[^m-bone]) → parameters of the simulate relation;
- Point's `parent` bone index[^mohoproj-format] → the bind relation;
- `fileref{path,relativeTo}`[^mohoproj-format] → the external asset reference.

### 1.0.2 Intermediate values: relation outputs as first-class entities

Like AE's precompositions: video, shapes and groups are intermediate results treated as wholes —
intermediate variables. Every relation's output is a first-class addressable entity — video layers, shapes,
groups, white models, gradient compositions are intermediate results treated as wholes
(AE precomps):

- **Whole-level operations**: transform/effects/time-mapping act on the intermediate
  itself; composition transforms **never write into members** (live);
- **Member-level operations**: query-modify unified — members remain their own entities,
  openable and editable; the intermediate is a function of its members' current state;
- **Snapshot** (a parameter of the derivation relation, see
  [reference-derive.md](reference-derive.md) §4): freeze the composed result into
  independent content, decoupled afterwards;
- **Naming**: intermediates can be named — AI natural-language reference, debugging and
  export all use the name as the interface (h2o's named semantic points, same technique);
- **Cache boundaries**: invalidation is cut at intermediates (inputs unchanged →
  whole-block cache hit) — the natural cache hierarchy for B1's change detection;
- **Composition freedom**: intermediates keep participating in any relation
  (re-transform / re-clip / re-nest) — the relation graph IS the dataflow; AE
  precomp-in-precomp freedom with zero special mechanisms.

### 1.1 Landed forms in the engine

The first engine slice of the library is live (command `relation.create`):
`bind {target, skeleton, falloff?, stretch?}`, `share {driver, driven}`,
`track {trackLine, target{line, node?, attr: position|width|color}}` — plus
the geometric constraint and Phase B vocabulary:

| Relation | Signature as implemented | Notes |
|---|---|---|
| **constraint** | (line, `pins?`, `angleStiffness?`, `minAngle?`, `maxAngle?`, `iterations?`) → projected rigid polyline | Scheduled after every position driver (`track`/`share`/`oscillate`/`respond`) on `line` and before downstream readers (`bind`/…); preserves exact rest segment lengths (`\|P_{k+1} − P_k\| = L_k`) and optional relative joint turn bounds via 3-tier compliance `Pin (0) < Driven (ε) < Free (1)` — eliminates chord shrinkage on Cartesian tracks and unifies bidirectional FK, IK reach/clamp, dual-pin squat and closed 4-bar linkages with zero polar parameters or parent-child hierarchy |
| **gradient** | (bar line, target line, role `fill`\|`stroke`) → per-node colors | The bar's nodes are the color stops (node color = stop color, projection on the bar chord = stop position); target nodes sample the ramp by the same projection. Stops animate through **color tracks** (track attr `color`) — this is the "color-changing tentacle" acceptance (roadmap B3) |
| **group** | (box line, members[], `visible`) → transformed member lines | The box's rest→current similarity (anchor = first node, reference = last; 2D rotation + uniform scale, z scaled, widths scaled) applies to every member node; `visible` is the layer-visibility parameter; nested groups compose (an inner group's box may be an outer group's member) — roadmap B4 |
| **sim** | (line, anchors[{node, driver}], gravity, damping, iterations, collideWith?, radius?, selfCollide?) → integrated line | Verlet + distance constraints stepped on the canonical 240 Hz grid inside `Fold` and projected in `Slice` (with 1-step read-only lookahead `C⁰` interpolation on sub-substep remainder ticks); anchors and colliders slice their minimal upstream dependency cone per substep (`track`/`oscillate`/`respond` → `constraint` → `bind`/`group` → `sim` → `bind` → `sim` all compose); **replay-from-seed** determinism (§4); collisions: free nodes keep clearance from evaluated collider segments and (optionally) non-adjacent chain pairs keep separation — roadmap B6 |
| **particles** | (emitter line/node, rate, speed, dir, spread, life, gravity, damping, size, color, len, **seed**, collideWith?, bounce?, radius?) → generated segment lines | Each particle = a short directed segment (`<emitter>#p<k>`); spawns from the emitter's evaluated upstream cone at `t_spawn` and steps ballistically against evaluated moving colliders; scatter angles hash through splitmix64 on the explicit seed — same doc + same seed → byte-identical output; collider segments reflect the inward velocity with restitution `bounce` — roadmap B6 |

One writer per output still governs: gradient claims a recolor parameter of a
line (fill and stroke roles compose), group/sim claim their members'/line's
positions, and `constraint` projects a line's post-driver node positions onto
its rigid manifold (composing with per-node `track`/`share`/`oscillate`/`respond`
drivers while conflicting with duplicate `constraint` or whole-line `bind`/`group`/`sim`
claims on the same line); a second writer on the same claim is rejected by the validator.
Multiple drivers of one target converge at the composition node of §1 instead.
The interaction slice (**oscillate**, **step interpolation im=3**, **respond** +
the event stream) lands at roadmap **C7** — the contract is §1.2 below.

### 1.2 Interaction relations (respond)

The landscape survey (F11: perceive → decide → respond is the minimal interactive
model; the bool·number·trigger input triad recurs across Rive/Unity/Godot) plus the
owner's novice vision ("交互动画" is in the goal sentence) make in-file interactivity
an essential capability. It lands entirely inside "relations are functions":

- **Events are reversible commands on an input control line**: an interaction enters the
  document history as `event.fire {name, tick, target?, x?, y?}` (target ECS/v2: a `Tick`
  node on an ordinary input/event control-line entity, isomorphic to `auto-key` perform-record) —
  the replayed command stream includes behavior, so determinism (same doc + same stream +
  same events → byte-identical output) extends to event handling unchanged. Because
  `f(doc, tick, eventPrefix)` is a pure function with zero external side effects, **events are
  fully reversible and editable**: `event.fire` produces an exact inverse command (a mis-tap
  undoes cleanly), individual events can be deleted (`event.delete`), and clearing/deleting the
  input line (`event.clear`) resets interaction history with no modal "record switch" or
  "one-click reset" button. On the stage, static selection and dynamic triggering split naturally
  by playhead motion (paused tap = selection for inspection, zero document write; playing tap =
  `event.fire`), while a read-only player host runs the exact same document truth in memory
  with disk persistence disabled (`--no-save`), never introducing a shadow `session.event` state;
- **Event vocabulary v1**: `tap` / `press` / `release` / `hoverIn` / `hoverOut`
  (pointer against an evaluated target line's **surface geometry**: closed filled regions
  `closed && fillOn` contain their entire 2D interior via the even-odd rule, while flattened
  cubic Bézier / straight stroke and contour segments hit within `max(radius, halfStrokeWidth)` —
  matching the stage's live picking), `overlap(lineB)` (2D surface intersection on evaluated
  geometry, including filled-polygon interior containment), `timePoint(t)` (a moment arrived);
- **Guards**: a respond relation may carry a condition on a parameter
  `{channel, op, value}` — guarded transitions, exactly the Rive/Unity/Godot
  convergence (F11);
- **Actions** (ordered list): `write {target line+attr, value | add}` (a state
  machine = a **discrete parameter** written by guarded respond relations — the
  discrete values ride **step interpolation, im=3**, and are the Switch-layer
  equivalent) and `fire {name}` (chain reactions: one event triggering another);
- **Single-writer discipline holds**: a respond is a *conditional* writer — the
  validator rejects an action target (line+attr) that any unconditional writer
  (track/oscillate/bind/…) already claims. Composition pattern: respond writes
  a dedicated control parameter, time-driven relations consume it;
- **Plain-player interactivity (N3)**: respond relations evaluate
  deterministically in any offline player, no AI, no scripts (capability as
  data, vision rule 3) — evaluation semantics in §4;
- **Causal left-limit evaluation (`Slice ∘ Fold`)**: every event `e` (in `(tick, seq)` order,
  including FIFO synthetic `fire` chain reactions) is an atomic causal transition
  `Σ(e⁻) → Σ(e⁺)`. Trigger hit tests and guards evaluate `Slice(doc, Σ(e⁻), m, Cone)` against
  the **strictly prior causal state `Σ(e⁻)`** before committing writes into `Σ(e⁺)` — keeping
  `"tap on X moves X, second tap at new X hits X"` and guarded toggle state machines completely
  cycle-free with zero one-frame lag (works at `tick = 0` and across multiple `seq` events on the
  same `tick`). `overlap(A, B)` watches `Cone({A, B})`: when that upstream cone contains a
  continuous position driver (`track`/`oscillate`/`sim`), rising edges are sampled automatically
  across the 240 Hz causal clock (re-firing on separation and re-entry with zero user clicks);
  when static/respond-only, it samples only at discrete event/`timePoint` moments. Multiple guarded
  responds may compose **one** parameter: the fold sequences their writes by `(moment, document order)`,
  and the first claimant applies the composed state exactly once per frame.

#### Gesture timelines (line-model §0 statement; **pure projection of the event stream**)

**Interactive events are timelines**: a gesture's phase edges (`hoverIn` / `press` /
`release` / `hoverOut`) are keyframes on a **gesture line** — a **step track line
(im=3)** named `gesture/<target>` (targetless broadcast events → `gesture/pointer`),
node value = the phase code (0 out / 1 hover / 2 pressed):

- **Single truth, derived view (ECS discipline)**: the input event control line (v1:
  `Document.events`) is the only stored event truth. `event.fire` appends a reversible
  single-tick event occurrence (no duration, no phase field; undoable and editable via
  `event.delete` / `event.clear`) — and nothing else. The gesture phase line is a
  **deterministic pure projection** of that event stream, derived at view time: phase keys land
  only on phase changes (same-value upserts skipped), so the derived line is byte-stable and
  grows only with events. It is read-only by construction — the stage refuses to drag/delete its
  nodes directly (editing happens on the underlying input event line), and no relation may write
  it. **No shadow state, no reserved-namespace patch**: the earlier "atomic dual-write" design
  and the `gesture/` namespace reservation are superseded ([log.md](log.md) 2026-12-05).
  *Engine status*: reversible `event.fire`, `event.delete`/`event.clear`, causal surface
  containment rebuilds, stage pause-vs-play disambiguation and `--no-save` player policy are
  landed; v1 still serializes `Document.events` + C8 `gesture/*`, which collapse into ECS input
  control-line entities + pure phase-lane projection in the pending v1 → v2/ECS & D10 refactor
  ([line-projection.md](line-projection.md) §3);
- **Phase semantics follow the browser's hover/click split** — the line tracks
  *physical containment* against the target's evaluated surface geometry at `(tick, eventPrefix)`
  (hover semantics), while hold discrimination uses the *event pair*
  (click semantics: down + up on the same target completes regardless of path; the
  release hit test uses the same surface hit criterion):

  | Physical state (inside surface/radius? × button?) | Browser counterpart | Phase | Key lands when |
  |---|---|---|---|
  | outside · up | `pointerout` / no hover | 0 | leaving the surface/radius |
  | inside · up | `pointerover` / `:hover` | 1 | entering the surface/radius |
  | inside · down | `pointerdown` | 2 | pressing inside |
  | outside · down (wandered off mid-hold) | physically out — `pointerout` already fired | 0 | leaving the surface/radius (re-entry restores 2) |
  | inside · release | click completes, still hovering | 1 | releasing inside |
  | outside · release | click does not complete | 0 | (already 0 — no key) |

  In the common no-wander case the pressed segment's length **is**
  `release.tick − press.tick` — the duration is a length on the timeline, not a
  metadata field; when the pointer wanders the two quantities split, exactly as the
  browser splits hover from click;
- **Hold-aware responds**: a release-class respond may carry `minHold` / `maxHold`
  (ticks) — "long-press vs short-tap" is a **length predicate on the gesture
  timeline**. The fold evaluates it by a deterministic lookback: pair the release
  with the latest unpaired press on the same target in the prefix (sorted by
  `(tick, seq)`; per-target pairing stack) — hold = `release.tick − press.tick`,
  pure arithmetic on recorded facts. `tap` stays as-is (recorder-synthesized
  "press + release without drag", `tap_jump` frozen demo untouched); conceptually
  it is the shorthand for a short, unmoved press→release pair;
- **Reads stay cycle-free**: guards evaluate against the strictly prior causal state `Σ(m⁻)` —
  they may read `gesture/*` lanes, arbitrary scalar/component track lines, or any geometric
  line's evaluated width via `Slice(doc, Σ(m⁻), m, Cone({guard.line}))` while keeping `Slice`
  itself strictly DAG-acyclic;
- **Rendering = read-only reference lane**: the stage draws gesture lines as faint
  lanes on the time axis (projection lane; tags `track` + `gesture` — the offline
  renderer and the scene snapshot skip them exactly like `track` lines), the pressed
  segment's drawn length being the duration. Offline frames and frozen PNG hashes
  are untouched; picking (hit tests) ignores gesture lines.

## 2. Dynamic Relations (Simulation)

Owner normative statement: **a simulation process is, in essence, a relation between lines** — not a concept outside lines, just relations
**computed frame by frame by a solver**, rather than laid out directly by the author:

- **Springs/damping**: act between bone lines and bone lines — "dynamic constraints";
- **Gravity/wind**: fields acting on lines, expressed as relations between lines and (virtual) lines;
- **Collision** *(landed, B6)*: distance relations between lines — sim nodes keep a clearance radius from collider segments, chains can self-separate, and particles bounce off colliders with explicit restitution;
- **Particles**: the emitter is a line; each particle is a short **directed segment** (position + velocity vector);
  attraction/repulsion/attachment are also relations between lines.

The solver code is the **function body of the simulate relation** — inside the relation
(owner, 2026-11-17: "代码是关系里的,关系即函数"; the non-line boundary no longer lists code,
see the revised [line-model.md](line-model.md) §4), and the **structure** of the simulation
lives entirely in relations between lines. Determinism requirement: the random seed must be made an explicit parameter;
same document, same input → same output (verifiable by the CPU oracle).

## 3. Custom Relations

Functions defined by users/AI: the function body is logical payload (expressions/scripts), the parameters are drivable parameters (legacy alias: channels).
This is mo2d's single outlet for extensibility — **add no new kernel primitives, only new relations**.
The body lives *inside* the relation concept (owner, 2026-11-17: "代码是关系里的,关系即函数" —
the non-line boundary no longer lists code; see the revised line-model §4).

- AI generates from natural language: "make the tentacle tip follow the cursor" → generates a custom propagate/simulate relation;
- Reverse explanation: with any relation selected, AI can translate its parameters and behavior back into natural language;
- Custom relations can be promoted into the library as predefined relations (the extension mechanism the standard library opens).
- **Representation boundary**: custom relation bodies compile via the relation IR into a wasm execution cache
  (sandboxed, derived data, excluded from the canonical hash); external variables arrive as **input lines** the host
  writes per frame; determinism = document + recorded-input replay. Full resolution:
  [architecture.md](architecture.md) §2.1.1; component-column storage & LineCore: §2.2.

## 4. Evaluation Model (`Slice ∘ Fold`)

- **Canonical decomposition**: per-frame evaluation `f(doc, tick, eventPrefix)` decomposes into two
  orthogonal pure operators over a single unified causal state
  `Σ = {channels, overlapping, simStates, aliveParticles}` ([lines.md](lines.md) §3):
  `Σ(t) = Fold(0 → t, doc, events_{≤t})` and `Frame(t) = Slice(doc, Σ(t), t, All)`;
- **`Slice(doc, Σ, t, Cone(Q))` — pure instantaneous algebra**: projects `Σ` onto the working copy
  and evaluates the topological DAG (`track` / `oscillate` / `respond` → `share` → `constraint` →
  `bind` / `group` → `sim` projection → `gradient` / `particles`) restricted to the **minimal
  upstream dependency cone `Cone(Q)`** of target set `Q` (`All` for final frame output). Relations
  within the same DAG layer remain embarrassingly parallel (isomorphic to GPU execution), while
  partial cones during substeps or hit tests never clone or deform unrelated heavy meshes;
- **`Fold(0 → t)` — causal state transitions over the sparse hybrid clock**: moments `M ⊆ [0, t]`
  are the sorted, deduplicated union of ① exact integer ticks of recorded `event.fire` occurrences
  (`e.tick ≤ t`, preserving D7 tick precision and `(tick, seq)` total order without 240 Hz
  quantization) and declared `timePoint(at ≤ t)` triggers, plus ② canonical 240 Hz substeps
  `k · Δ_sim` (`Δ_sim = 254,016,000,000 / 240 = 1,058,400,000` ticks) *only when* the document
  contains `sim`, alive `particles`, or a continuously driven `overlap` pair (pure static/keyframe
  documents have `M = ∅`, running 0 fold steps and a single `O(1)` `Slice`). At each moment `m ∈ M`:
  (1) deliver stored events at `m` (`Σ(e⁻) → Σ(e⁺)`) and FIFO `fire` chain reactions,
  (2) fire `timePoint(m)` responds, (3) step `sim` chains in topological order on `m mod Δ_sim == 0`
  and spawn/step alive `particles` against evaluated upstream cones (`track`/`constraint`/`bind`/`sim`
  chains and moving colliders compose seamlessly), and (4) sample `overlap` rising edges on evaluated
  surface geometry;
- **Replay-from-seed & sub-substep `C⁰` continuity**: `sim` integrates strictly on the canonical
  `k · Δ_sim` symplectic grid from tick 0 (bit-identical scrub/replay/offline export at every
  24/30/60/120/240 fps frame where `rem = t mod Δ_sim == 0`); when queried at an arbitrary off-grid
  tick `t = k · Δ_sim + rem` (`rem > 0`), `Slice` computes one non-mutating lookahead step to
  `(k + 1) · Δ_sim` and interpolates free nodes by `rem / Δ_sim` while welding anchored nodes to
  their exact `Slice` driver positions at `t`. The empty event prefix reduces identically to pure
  time-driven `f(doc, t)` — every existing gate and frozen hash is untouched;
- **Runtime execution & state-machine local clock (design decided 2026-12-13; *engine implementation
  pending*)**:
  1. **Incremental cursor + `(tick, Σ)` checkpoints**: the runtime maintains a derived
     `EvalCursor { tick, Σ, docHash }` and periodic `(tick, Σ)` checkpoints (excluded from the
     canonical hash) — forward playback folds incrementally in `O(Δt)`, and seeking/undoing at
     `t_e` invalidates only snapshots with `tick ≥ t_e`, remaining byte-identical to `Fold(0 → t)`;
  2. **Authoring/recording vs. long-running interactive player (`--no-save`)**: authoring/debugging
     (default save) keeps the full reversible input event line for gesture-lane projection,
     `event.delete`, and full-history undo/replay; a long-running `--no-save` player host may run
     **rolling horizon compaction** — periodically folding settled events (`t < t_horizon`) into a
     base snapshot `Σ_base` and trimming old event records (retaining only unpaired `press` entries
     for `minHold`/`maxHold`) so live interactive sessions run in `O(1)` memory on the same
     `Slice ∘ Fold` evaluator;
  3. **Local relative clock (`tick - entered_at`)**: `Σ` records each state channel's last
     transition tick `entered_at` (set to `e.tick` when `respond` writes that channel), and
     `track` / `oscillate` accept an optional `clock: global | state(channel)` — when
     `state(channel)` is selected, sampling evaluates at `t_local = tick - Σ.entered_at(channel)`
     inside pure `Slice ∘ Fold`, letting hand-keyed animations play from frame 0 on any trigger
     tick with full byte determinism;
- **One evaluation schedule (respecified 2026-12-05)**: every engine-internal relation is a
  pure function inside `f(doc, tick, eventPrefix)` — deterministic, no AI, no
  neighbouring-frame reads (the one-vote veto). AI analysis such as reference-video →
  white-model is an **authoring-time toolchain / command producer**: it emits commands into
  the document; it is not a relation ([reference-derive.md](reference-derive.md) §3);
- **Cycles and conflicts**: cycles are forbidden in the relation DAG (detected → error); causal
  feedback flows strictly across `Fold` transitions `Σ(m⁻) → Σ(m⁺)` rather than same-instant DAG
  self-edges; multiple writing relations on the same node converge through explicit deterministic
  composition (§1);
- **Reverse-dependency invalidation (landed, B1)**: the DAG doubles as the change-propagation index — an edit to a line dirties exactly its
  transitive downstream (parameters = signals; `engine/src/inval.rs`).

## 5. Open Questions

- [ ] Refining the parameter tables of each predefined relation (the first version takes the minimal set used by [mvp.md](mvp.md) §1 as authoritative); — the landed Phase B forms are recorded in §1.1, fuller tables still pending;
- [ ] Whether the propagate relation supports a "lookup table" form (the smart-bone equivalent) in the first version, or is deferred;
- [x] ~~The playback/scrub-back consistency strategy for dynamic relations~~ — **resolved 2026-11-12 (B6): replay-from-seed** (§4); if interactive cost ever demands incremental state, the replacement strategy must reproduce byte-identical results against this baseline;
- [x] ~~Whether track-guards generalize beyond gesture lines~~ — **resolved 2026-12-09 (`Slice ∘ Fold`)**: evaluating guards against the strictly prior causal state `Σ(m⁻)` lets `respond` guards read `gesture/*`, arbitrary track lines, and evaluated geometric widths without introducing an instant DAG cycle (§1.2, §4);
- [ ] Whether touch-style implicit capture (hold preserved when the pointer is dragged off) joins the desktop physical hover/click semantics — awaits owner confirmation.
