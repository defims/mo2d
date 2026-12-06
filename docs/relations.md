---
type: Design Document
title: "Relations are Functions: The Predefined Relation Library and Custom Relations"
description: mo2d's behavior model — relation = a pure function over entities/components; sets/layers/groups = predefined relations; the standard library splits into structural relations (topology/reference edges) and per-tick evaluation relations (declared read/write component sets); unified attribute addressing `(EntityId, Component, FieldPath?, NodeIndex?)` (§0.1); custom relations, DAG evaluation, event-prefix folding and conflict handling.
tags: [relation, function, linkage, evaluation, interaction, events]
status: draft
generated: { by: zcode-agent/tc-code-latest, at: 2026-12-05T15:42:52Z }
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

**One address syntax for every read and write**: in the target ECS architecture, `track`,
`propagate`, `respond`, the command protocol and Query ECS all address a value with the tuple
`(EntityId, Component, FieldPath?, NodeIndex?)` — e.g. `(shape_a, Paint, opacity)`,
`(shape_a, Paint, fillColor.h)`, `(skel_1, LineCore, pos, 2)`. A relation declares its read and
write sets as lists of these tuples, so any component field — including non-spatial attributes —
can be a linkage endpoint, keyframed by a track line, or queried, without per-relation field
inventions ([architecture.md](architecture.md) §2.3, [line-projection.md](line-projection.md) §2).
The v1 engine's `target{line, node?, attr}` / `write{line, attr}` / `trigger` fields are the
historical MVP form (§1.1); they are superseded by this tuple in the v1 → v2/ECS migration, and
old v1 documents stay readable through the MIGRATIONS chain ([file-format.md](file-format.md) §2).

## 1. Predefined Relations (the Standard Relation Library)

The standard library splits by ECS semantics into two pure groups: **structural relations** carry
topology and reference edges (no per-tick numeric evaluation), while **evaluation relations** are
pure `per-tick` functions declaring their read/write component sets (addressing: §0.1).

**Structural relations — topology / reference edges, no per-tick numeric evaluation** (ECS
structural edges / component references):

| Class | Relation | Semantics (function-signature sketch) | Parameters — examples |
|---|---|---|---|
| Organization | **layer** | (set of lines) → an ordered renderable unit | Visibility, opacity, blend mode, transform (box line) |
| Organization | **group** | (set of lines) → a named package | Name, expanded state |
| Organization | **ownership / hierarchy mapping** | (parent relation, child line/child relation) → nesting | Depth/occlusion ordering parameters |
| Connection | **node sharing** | (node of line A ↔ node of line B) → the same node | Sharing mode (skeleton polylines, warp/weft mesh crossings) |
| Generate | **shape (fill region)** | boundary reference: ([curve-ref / segment-ref (with direction flag)], …) → a renderable region; **one curve may be shared by N shape relations** (relations only read lines; curve reuse = several relations with the same input) | fillOn/strokeOn, fill rule, style, **zOrder (a parameter — stacking is animatable)** |
| Reference | **external asset reference external-ref** | (out-of-document entity) → an anchorable payload | file:// path, relative base |

**Evaluation relations — pure `per-tick` functions declaring read/write component sets**:

| Class | Relation | Semantics (function-signature sketch) | Parameters — examples |
|---|---|---|---|
| Time | **track relation** | (track line, target attribute) → sampled and written every frame; **the track itself = a line** (nodes = keyframes: position = tick, value = node-level attribute) — the track is data, the track relation is the wiring (decision [decisions.md](decisions.md) D1) | Interpolation/easing = the track line's segment-level attribute (per-component handles); interpolation codes follow Moho (moho-mapping §5.2): **0 linear / 3 step / 9 Bézier** — step (im=3) is the discrete parameter, the basis of Switch/state machines (established 2026-11-17, roadmap C7) |
| Binding | **bind** | (node, bone line/mesh line/control bar) → the node moves with the line | Weights, falloff |
| Constraint | **constraint** | (line A, line B) → geometric restrictions | Angle min/max, equal length, tangency |
| Drive | **propagate** | (control line, target line set) → targets follow the control | Drive mapping, value range |
| Generate | **gradient** | (control bar, target paint) → per-node fill/stroke colors | Color stops (position/color), fill/stroke role; stops animate through color tracks (roadmap B3) |
| Drive | **oscillate** | (target attribute) → a periodic value of tick: base + amplitude × wave(tick − phase); the deterministic cyclic driver (breathe/sway/float/spin) — physical sway stays with simulate | Waveform (sine/triangle/saw), period (ticks), phase, base, amplitude (established 2026-11-17) |
| Dynamic | **simulate** | (line set, force field) → the line set after frame-by-frame integration | Spring/damping/gravity/wind/collision/particle emission rate; random seed |
| Dynamic | **particles** | (emitter line/node, explicit **seed**, params) → emitted short directed segments | rate/speed/dir/spread/life/size/color/len, gravity, damping, collision, bounce; replay-from-seed is byte-identical (roadmap B6) |
| Interaction | **respond** | (event × guard) → ordered actions: **write** a parameter {target line+attr, value \| add} / **fire** an event; events ∈ {tap, press, release, hoverIn, hoverOut, overlap(lineB), timePoint(t)}; **a state machine = a discrete parameter + guarded respond relations**; a listener = a respond relation on a target line — no new concept (established 2026-11-17, see §1.2) | Event vocabulary, guard {channel, op, value}, actions list, hit-test radius, `minHold`/`maxHold` (release-class hold discrimination — C8, see §1.2) |
| Generate | **derive** | (input line set) → an output line | Generation parameters for medial axis/envelope/loft/text→outline |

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

- **Line = pure geometry**: ordered nodes + segments/handles, carrying **no fill/stroke
  semantics**;
- **Node-level `width` / `color` are shape paint too** (owner): per-node stroke width and color are
  per-boundary-node attributes of the shape's paint, not attributes of the line — so two shapes on one curve may
  carry different widths (the per-node color family `colorStrength`/`colored` travels with `color` — a corollary);
- **Scope of the previous bullet**: it applies to the boundary nodes of a **geometry
  line**; on a **control line** (gradient control bar, track line) node-level color/width are that
  line's own data — a stop color is a node color, a keyframe value is a node attribute
  ([line-projection.md](line-projection.md) §1);
- **Shape = an independent entity**: boundary reference (whole curve / a segment with
  direction / multi-curve compound with holes — Moho's `edges {curve, segment, flag}`
  [^mohoproj-format]) + **paint (fill + stroke) + zOrder**;
- **One curve, N shapes** = the curve referenced by N shape entities (edit the curve
  once, all N shapes change); the curve no longer carries fillOn/strokeOn — strokes live
  on shapes too (Moho's "one curve, two roles" returns in a more thorough form);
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
the Phase B vocabulary:

| Relation | Signature as implemented | Notes |
|---|---|---|
| **gradient** | (bar line, target line, role `fill`\|`stroke`) → per-node colors | The bar's nodes are the color stops (node color = stop color, projection on the bar chord = stop position); target nodes sample the ramp by the same projection. Stops animate through **color tracks** (track attr `color`) — this is the "color-changing tentacle" acceptance (roadmap B3) |
| **group** | (box line, members[], `visible`) → transformed member lines | The box's rest→current similarity (anchor = first node, reference = last; 2D rotation + uniform scale, z scaled, widths scaled) applies to every member node; `visible` is the layer-visibility parameter; nested groups compose (an inner group's box may be an outer group's member) — roadmap B4 |
| **sim** | (line, anchors[{node, driver}], gravity, damping, iterations, collideWith?, radius?, selfCollide?) → integrated line | Verlet + distance constraints at fixed 240 Hz substeps; anchors ride their driving position tracks exactly per substep; **replay-from-seed** determinism (§4); collisions: free nodes keep clearance from collider segments and (optionally) non-adjacent chain pairs keep separation — roadmap B6 |
| **particles** | (emitter line/node, rate, speed, dir, spread, life, gravity, damping, size, color, len, **seed**, collideWith?, bounce?, radius?) → generated segment lines | Each particle = a short directed segment (`<emitter>#p<k>`); scatter angles hash through splitmix64 on the explicit seed — same doc + same seed → byte-identical output; collider segments reflect the inward velocity with restitution `bounce` — roadmap B6 |

One writer per output still governs: gradient claims a recolor parameter of a
line (fill and stroke roles compose), group/sim claim their members'/line's
positions; a second writer on the same claim is rejected by the validator.
Multiple drivers of one target converge at the composition node of §1 instead.
The interaction slice (**oscillate**, **step interpolation im=3**, **respond** +
the event stream) lands at roadmap **C7** — the contract is §1.2 below.

### 1.2 Interaction relations (respond)

The landscape survey (F11: perceive → decide → respond is the minimal interactive
model; the bool·number·trigger input triad recurs across Rive/Unity/Godot) plus the
owner's novice vision ("交互动画" is in the goal sentence) make in-file interactivity
an essential capability. It lands entirely inside "relations are functions":

- **Events are commands**: an interaction enters the document history as
  `event.fire {name, tick, target?, x?, y?}` — the replayed command stream
  includes behavior, so determinism (same doc + same stream + same events →
  byte-identical output) extends to event handling unchanged. Events are
  **irreversible facts**: the inverse of `event.fire` is `noop` (deleting an
  event would change everything downstream of it);
- **Event vocabulary v1**: `tap` / `press` / `release` / `hoverIn` / `hoverOut`
  (pointer against a target line, engine-side deterministic hit test = segment
  distance, same criterion as the stage), `overlap(lineB)` (segment intersection
  at the current tick), `timePoint(t)` (a moment arrived);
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
- **v1 evaluation notes (landed with C7)**: hit tests and overlap checks use
  **rest geometry** (the document's un-animated positions — deterministic and
  cycle-free, which is what makes "tap on X writes X" legal); overlap edges
  are sampled at **fold moments** (recorded event ticks and declared
  timePoints), not every tick — a continuous overlap watch is a v2 refinement;
  multiple guarded responds may compose **one** parameter (the state-machine
  pattern): the fold sequences their writes by (moment, document order), and
  the first claimant applies the composed state exactly once per frame.

#### Gesture timelines (line-model §0 statement; **pure projection of the event stream**)

**Interactive events are timelines**: a gesture's phase edges (`hoverIn` / `press` /
`release` / `hoverOut`) are keyframes on a **gesture line** — a **step track line
(im=3)** named `gesture/<target>` (targetless broadcast events → `gesture/pointer`),
node value = the phase code (0 out / 1 hover / 2 pressed):

- **Single truth, derived view (ECS discipline)**: `Document.events` is the only stored
  truth. `event.fire` appends the irreversible `MoEvent` (**shape unchanged**: single tick,
  no duration, no phase field) — and nothing else. The gesture line is a **deterministic
  pure projection of `Document.events`**, derived at view time: phase keys land only on
  phase changes (same-value upserts skipped), so the derived line is byte-stable and grows
  only with events. It is read-only by construction — the stage refuses to drag/delete its
  nodes, and no relation may write it. **No shadow state, no reserved-namespace patch**: the
  earlier "atomic dual-write" design and the `gesture/` namespace reservation are superseded
  ([log.md](log.md) 2026-12-05). *Engine status*: the landed C8 still materializes gesture
  lines in the document (`event.fire` dual-write + `validate_gesture_namespace`); refactoring
  them into pure projections is a pending engine change
  ([line-projection.md](line-projection.md) §3);
- **Phase semantics follow the browser's hover/click split** — the line tracks
  *physical containment* (hover semantics), hold discrimination uses the *event pair*
  (click semantics: down + up on the same target completes regardless of path; the
  release hit test stays radius-based):

  | Physical state (inside radius? × button?) | Browser counterpart | Phase | Key lands when |
  |---|---|---|---|
  | outside · up | `pointerout` / no hover | 0 | leaving the radius |
  | inside · up | `pointerover` / `:hover` | 1 | entering the radius |
  | inside · down | `pointerdown` | 2 | pressing inside |
  | outside · down (wandered off mid-hold) | physically out — `pointerout` already fired | 0 | leaving the radius (re-entry restores 2) |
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
- **Reads stay cycle-free**: v1 guards may read **only** gesture lines — they derive
  from events, not geometry, so "respond reads no lines" survives (event → gesture
  line → guard is one-way data flow). Generalizing track-guards to arbitrary track
  lines would break that argument and is deferred (§5);
- **Rendering = read-only reference lane**: the stage draws gesture lines as faint
  lanes on the time axis (session overlay; tags `track` + `gesture` — the offline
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

## 4. Evaluation Model

- Relations form a **DAG**: topologically sorted, then evaluated layer by layer;
- **Layered parallelism**: independent relations within the same layer run in parallel; node-level parameter sampling is a parallel map —
  isomorphic to the GPU execution model (owner: lines and line relations maximize GPU utilization; the concepts fit);
- **Time dimension**: track relations first sample the current frame's parameters, then geometric/dynamic evaluation proceeds;
  dynamic-relation state integrates over time — **the playback/scrub consistency strategy is resolved (B6): replay-from-seed**.
  Every evaluation re-integrates dynamic relations from tick 0 in fixed 240 Hz substeps (254,016,000,000 ticks / 240 = 1,058,400,000
  exactly), with anchors sampled per substep from their driving position tracks. Cost is O(tick/240 × nodes) per evaluation — bounded,
  and scrub-back/replay/offline export are byte-identical by construction;
- **Event dimension (C7)**: evaluation is a pure function
  **`f(doc, tick, eventPrefix)`** — the recorded `event.fire` prefix up to `tick`, sorted by
  `(tick, seq)`, is **folded** into parameter state (guarded respond relations applying their writes),
  and the folded state feeds the topological evaluation. The fold is deterministic (same prefix →
  same state) and cheap (O(events)); the empty prefix reduces exactly to the time-driven
  `f(doc, tick)` — every existing gate and frozen hash is untouched. Seek = replay the fold
  (same philosophy as replay-from-seed; an optional per-tick checkpoint cache of the same class
  as the sim one may be added later if long event histories ever measure slow);
  gesture-line phase keys (C8) ride event ticks — they add **no** fold moments; a release
  respond with `minHold`/`maxHold` adds one deterministic lookback to the fold (per-target
  press pairing, §1.2);
- **One evaluation schedule (respecified 2026-12-05)**: every engine-internal relation is a
  pure `per-tick` function inside `f(doc, tick, eventPrefix)` — deterministic, no AI, no
  neighbouring-frame reads (the one-vote veto). AI analysis such as reference-video →
  white-model is an **authoring-time toolchain / command producer**: it emits commands into
  the document; it is not a relation ([reference-derive.md](reference-derive.md) §3);
- **Cycles and conflicts**: cycles are in principle forbidden in the relation graph (detected → error); multiple writing relations on the same node
  are composed by relation priority + a deterministic order (details during engineering; the principles recorded now: **determinism, explainability, parallelizability**);
- **Reverse-dependency invalidation (landed, B1)**: the DAG doubles as the change-propagation index — an edit to a line dirties exactly its
  transitive downstream (parameters = signals; `engine/src/inval.rs`).

## 5. Open Questions

- [ ] Refining the parameter tables of each predefined relation (the first version takes the minimal set used by [mvp.md](mvp.md) §1 as authoritative); — the landed Phase B forms are recorded in §1.1, fuller tables still pending;
- [ ] Whether the propagate relation supports a "lookup table" form (the smart-bone equivalent) in the first version, or is deferred;
- [x] ~~The playback/scrub-back consistency strategy for dynamic relations~~ — **resolved 2026-11-12 (B6): replay-from-seed** (§4); if interactive cost ever demands incremental state, the replacement strategy must reproduce byte-identical results against this baseline.
- [ ] Whether track-guards generalize beyond gesture lines (v1 restricts guard reads to
  `gesture/*` to keep respond geometry-free, §1.2), and whether touch-style implicit capture
  (hold preserved when the pointer is dragged off) joins the desktop physical semantics —
  both await owner confirmation.
