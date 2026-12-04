---
type: Design Document
title: "Architecture Draft: Layering, Document Model, GPU Strategy, and Format Principles"
description: The mo2d architecture draft — document model = a flat line collection + relation graph (no rigid tree); L0-L4 layering; a dedicated GPU-strategy section (SoA / unified vertex format / DAG parallelism / PBD-compute / CPU oracle + damage rendering / instancing, referencing BUI); storage-format principles; tech stack leaning toward Rust + wgpu/wasm (to be decided).
tags: [architecture, gpu, damage-rendering, storage-format, layering, events]
status: draft
generated: { by: zcode-agent/tc-code-latest, at: 2026-12-04T15:54:19Z }
sources:
  - id: line-model-doc
    resource: /line-model.md
    title: "本 bundle:万物皆线"
  - id: relations-doc
    resource: /relations.md
    title: "本 bundle:关系即函数"
  - id: maohou-readme
    resource: file:///Users/wei/maohou/README.md
    title: "maohou/AniCraft 工程总览(CPU oracle + wgpu 双轨、命令/MCP 范式参照)"
  - id: vectorcraft-arch
    resource: file:///Users/wei/vectorcraft/docs/architecture.md
    title: "vectorcraft 架构文档(L0-L7 分层、命令注册表、版本化 JSON 格式参照)"
  - id: bui
    resource: https://github.com/ppmpretham/BUI
    title: "BUI(Blender UI 解耦库)——损伤渲染/实例化 uber-shader/双渲染器奇偶校验的工程参照(GPL,净室借鉴)"
---

**English** | [简体中文](architecture.zh-CN.md)

# Architecture Draft

> Status: **draft**. This document fixes only layering and principles, not crate-level design;
> the tech stack is a **lean**, not a decision (see §5).

## 1. Document model

**A flat line collection + relation graph + parameter table + payload library + external-asset reference table.**

- No vectorcraft-style rigid Node tree[^vectorcraft-arch]: layers/groups are merely **organizational predefined
  relations**, and nesting is a mapping of relations ([relations.md](relations.md));
- Document-level parameters (frame rate, color space, stage size) = parameters of the **root relation**;
- For the data skeleton see [line-model.md](line-model.md) §5.

Key differences from the existing projects:

| | vectorcraft / AniCraft | mo2d |
|---|---|---|
| Organization | rigid Node tree (Layer/Group container types) | flat line collection + relation graph |
| Domain concepts | separate data types per concept (Path/Bone/Text/…) | everything projected to lines + semantic tags + relations |
| Behavior | feature code written separately per feature | all behavior = relations (functions) |

## 2. Layering (L0–L4)

| Layer | Responsibility | Notes |
|---|---|---|
| L0 geometry | line/node evaluation, Bézier flattening, hit testing | pure functions, no document concepts |
| L1 document | line collection, relation graph, parameter table (three-level attributes), payload library, external references | the document model proper |
| L2 evaluation engine | topological-order evaluation of the relation DAG, time sampling, dynamics integration | deterministic core; layered parallelism |
| L3 rendering and compute | CPU oracle reference renderer + GPU (wgpu/WebGPU) | variable-width-line triangle strips, closed-line fill tessellation, binding vertex blending, compute simulation / parallel evaluation |
| L4 interaction | command registry, JSON command stream, MCP server, AI host | every operation is a command ([ai-interaction.md](ai-interaction.md)) |

### 2.1 The division of labor made concrete: hot-path kernel + relation IR (the implementation face of vision §5)

The boundary of "more capability to AI, engine focused on performance" lands in engineering as three items:

1. **A slimmer predefined-relation library**: the engine keeps built-in implementations only for the
   **per-frame hot loop** — skinning (binding), simulation solving (springs/particles/collisions),
   track sampling (interpolation), rendering; no other "features" are written into the engine — they are
   carried by **AI-generated custom relations** instead (auto-rigging / lip sync / follow etc. = relation
   networks the AI compiles at creation time, not engine features);
2. **Relation IR**: the function body of a custom relation is not an interpreted script but a restricted
   intermediate representation (sandboxed WASM or an expression IR): deterministic and verifiable, statically
   analyzable by the engine (dependency declarations/purity), and able to degrade to built-in implementations
   on hot paths; **AI generates → passes the determinism gate (byte-equal command replay) → only then stored**;
   once stored it is frozen as data (re-evaluation never calls the AI again);
3. The runtime never calls AI (a veto, see [vision.md](vision.md) §6); offline playback = pure engine.

### 2.1.1 Representation boundary for relations — JSON truth, wasm as compiled execution (resolved 2026-11-13/14 after eight rounds of owner pressure-testing)

**The owner's JSX analogy** ("like JSX, where the XML is actually function calls — can wasm methods represent line
relations and parameters BE the lines?") is correct in one direction and reversed in the other. JSX itself is three layers:
source (written/reviewed/diffed) → function calls (algebra) → element tree (runtime truth is pure data). JSX never runs in
the browser; its compiled output does; and the runtime truth is plain data. The resolution mirrors that shape:

1. **Truth layer = `.mo2d` JSON** (lines + relations + channels + body source text) — AI-readable, diffable,
   schema-validatable, byte-deterministic. Never replaced;
2. **Execution layer = relation IR → wasm** — custom relation bodies compile to a sandboxed cache: derived data,
   regenerable, excluded from the canonical hash, falls back to data evaluation when stale (same class as preview /
   checkpoints). Whole-graph compilation is permitted as an execution cache; in-browser loading uses
   `instantiateStreaming`;
3. **Host vocabulary = the predefined-relation library, each entry declaring its read/write sets** — required so the
   DAG stays visible (invalidation/parallelism depend on static access sets; an opaque wasm call graph is a black box).

**Why the format cannot BE wasm/WAST — the injury list (with the streaming re-adjudication)**:

| # | Injury | Notes |
|---|---|---|
| 1 | AI readability dies (binary; decompiling recovers call graphs, not semantics) | mo2d's first principle |
| 2 | Byte-determinism loses its anchor (same graph compiles to different bytes) | frozen gate needs a canonical source form |
| 3 | DAG visibility dies → invalidation/parallelism/GPU batching regress | unless effects are declared — which is just the IR again |
| 4 | ABI freeze: every old document is a program compiled against an old host vocabulary | vs unknown-key passthrough |
| 5 | Validation becomes program analysis; malformed-but-valid-WAST passes | two stacked validators anyway |
| 6 | Editing/merging/commands degrade (one-param edit = module recompile; CRDT/merge over binary) | |
| 7 | Progressive open — **re-adjudicated**: `instantiateStreaming` genuinely wins *time-to-full*; but the JSON head + BLOB
    Range layout wins *time-to-first-frame* (field-level atoms; a wasm data segment arrives whole). Different axes; the
    semantic-level progressive story is still missing in wasm-as-format | |

**WAST specifically**: text fixes half of injury 1 (LLMs parse WAT), but it is still a program format: no record types
(fields decay into offsets), bulk geometry degenerates to hex data segments (readability dies again), browsers execute
wasm not WAST (a compile step every load, plus a wabt toolchain-version dependency).

**"JSON also needs compiling" — the toll asymmetry**: parsing is an entry fee everyone pays; the difference is the
product. JSON parse yields *the addressable truth itself*; WAT compilation yields *a program that must be analyzed
again* to recover which lines exist and with what parameters (format validation + field validation stack on top).
Cost is also ~3–10× (typecheck + encode + instantiate per load). The architecture's answer: pay once — parse the truth,
derive the execution cache, skip re-parses entirely.

**Animation is alive / external variables (round five)**: correct that pure data hits a wall — the wall is pre-built
into the model: **code slots** (relation `body` stores source text in the truth) + **input lines** (cursor/audio/
gamepad are lines the host writes every frame) + determinism upgraded to **document + recorded input replay** (game
replay recipe).

**The zip:json analogy (round seven)**: holds at the *encoding* layer (wasm = .gz to JSON's .json — delivery/compute
packaging) and breaks at the *content* layer (unzipped zip is still your readable file; instantiated wasm is a program
bound to a host ABI). That placement is exactly layers 1↔2 above.

**One semantics, two projections**: source for humans/AI/diff; bytes for machines/sandbox/speed. The optional
s-expr writing sugar (KiCad-style tagged nodes, version+generator header, per-key tolerant parsing, comments live in
the sugar only) compiles to the same JSON truth.

### 2.2 Component storage and declarative scheduling (resolved 2026-11-22/23 — ECS as internal projection)

**Adopted**: ECS organizes **parameters (storage)** and **relation scheduling**, not the semantic layer. The relation
graph, command protocol, and `.mo2d` format are unchanged; this is an internal projection (the same
one-semantics-two-projections pattern).

- **Component columns (SoA)**: width/color/zOrder/transform/velocity become per-type column tables — retiring the
  fat-AoS `Node` (~96 B/evaluated node) debt flagged in the WASM assessment, and making GPU uploads naturally SoA;
- **Relation = declared access set + pure function**: `relation bind { read: Bone.WorldXform, write: Node.Position }`
  — the scheduler derives topological order, intra-layer parallelism, and invalidation from declarations
  (Bevy-style scheduling; relations.md §2.1's "declared effects" is this);
- **Change detection replaces reverse-dependency bookkeeping**: per-column version counters; relations subscribe to
  columns (`inval.rs` keeps its behavior, gains a simpler model);
- **Dynamic-relation state becomes explicit components** (velocity/phase as columns; checkpoints = column snapshots);
- **Zero dependencies, hand-rolled**: no bevy/flecs — at 10–100k rows, sorted SoA tables + version counters suffice
  (AGENTS CPU-oracle rule); deterministic iteration (sorted entity ids), deterministic merge order — all
  frozen-gate-tested;
- **Rollout (each step passes 47+ tests and the frozen gate)**: ①scalar columns first (zOrder/width/opacity);
  ②bind/track rewritten as query+function templates; ③inval.rs re-implemented as change detection; ④fat Node retired.

**LineCore universal bundle (2026-11-23, owner: "every entity has line attributes and can be processed by line
functions")**: every entity without exception — layers (transform box), groups, bones, tracks, cameras, gradient
bars, mesh families, text outlines — carries `{nodes, segment attrs, domain tag}`. Type differences are *additional
components* (LayerParams…), never type hierarchies. Consequences:

- **Universal line functions**: hit test, bounds, spatial index, tessellation, export, upload — systems querying
  LineCore only, applied uniformly to everything; no per-type dispatch;
- **Domain tags are mandatory precision** (stage / time / UV): track lines live in the time domain, mesh lines in UV;
  line functions apply per matching domain (hit-testing is a stage-domain function);
- **Set geometry is derived**: a group's bounds = a **projection line** over members (read-only,
  lazy/cached, not stored, outside the canonical hash) — it is not the group's transform box,
  which is a stored **control line** feeding the group relation (dragging the box drives members;
  deriving the box from member bounds would be a cycle) — [line-projection.md](line-projection.md) §1;
- **AI payoff**: one geometry language for the whole scene — the AI asks line-questions and hits every entity kind.

**Scope correction (2026-12-04, owner: "GPU 论证缩范围")**: "every entity without exception
carries LineCore" is scoped to **geometry-bearing entities**. Under the three-class line model
([line-projection.md](line-projection.md) §1) a shape (D12) carries a boundary reference instead
of its own nodes, events are timestamped facts, style templates are attribute packs, and registry
entries are metadata — they have their own component shapes and must not be forced into one
`LineCore` struct. The unified-geometry dividend belongs to the **render layer** (§3), where
geometry lines, control lines and displayed projection lines flatten into one segment buffer.

**Owner re-derivation (2026-11-28)**: via a ComfyUI comparison the owner independently re-derived
this model — entities = lines/groups/payloads, components = parameters, systems = relation evaluation,
shared read/write emerges dependency, concrete pairing declared via relationship components, ComfyUI
nodes = visualizations of system instances (entities themselves). §2.2 is owner-validated.


### 2.2.1 Bootstrap — the flecs pattern; lines as the visualization of entities (owner proposed 2026-12-01; **adopted by the owner 2026-12-01 — D13**, sequenced after C1; design only, not implemented)

**Owner framing (2026-12-01, posed as a question)**: "是不是也可以采用flecs的自举模式，因为线本质是实体的可视化表现，目的是为了查改一体，便于人的操控，免于ai不停抽卡" — *could it also adopt flecs' bootstrap pattern, since lines are essentially the visualization of entities; their purpose is query-modify unity, convenient human manipulation, sparing the AI endless re-rolls.*

**Status: design only — not implemented.** The engine today has none of the commands below, no relation-type registry entities, and no LineCore bundle (verified: no such identifiers in `engine/src` or `engine/tests`). This section is the agent's judgment that the proposal is feasible plus a drafted mapping. **Adopted by the owner on 2026-12-01** (in answer to the first open question below; sequenced after C1 as recommended). The mapping itself is still the agent's draft; the remaining open questions stand.

**mo2d adopts the flecs bootstrap pattern** (owner, 2026-12-01). The line is the human-facing **view
over entities** (the LineCore bundle of §2.2) — not a separate storage unit; engine
bookkeeping joins it in the same substrate, as entities + components:

| flecs bootstrap | mo2d adoption |
|---|---|
| seed: hand-written low-level tables for the first core components (`bootstrap.c`, 966 lines) | **native seed, never self-hosts**: Tick clock, SoA storage, eval core, tessellation/rasterizer, skinning math, GPU backend |
| description mechanism: `type_info` + identifiers | **relations + channels + command protocol** (the owner's "description mechanism": lines + relations themselves) |
| self-construction: modules/traits/predicates via the public API | registries & rules & vocabularies **as entities + components**: relation-type registry, validator rules, fill-kind registry, capability registry (L1/L2/L3), gesture lines (landed), reference layers, derivation-chain lineage |
| reserved id range | `gesture/*` namespace reserved; `mo2d/*` core segments |
| sanity check after bootstrap | **frozen gate** + structural validator |

**The structural guarantee behind 查改一体**: the line view must be a **projection, not shadow
state** — the stage reads LineCore every frame; edits dispatch commands (component writes);
view = data read, edit = data write, so no sync divergence can exist. Adding shadow state
would break 查改一体 and smuggle in nondeterminism — forbidden.

**Three classes behind "lines are the visualization of entities" (2026-12-04, owner:
"投影线和控制线要分开")**: geometry lines and control lines are stored document entities;
projection lines are session views over components and are never stored. Only the last class is
the "view" of this bootstrap section. See [line-projection.md](line-projection.md) §1.

**The anti-抽卡 chain** (why the AI never re-rolls): AI edits are component writes via
commands (small, structured, reviewable) → deterministic → gates verify → humans fine-tune
through the line view. Compare h2o: its AI re-authors canvas code per segment (mitigated by
gates — a rework loop that is a mild re-roll). In mo2d only the AI's *initial proposal* is
generative; render, replay, and edits are deterministic. This is also why the vision model's
precision demand stays low (h2o survey §6): vision proposes, measurement disposes, gates
adjudicate.

**What stays outside bootstrap** (referenced, not self-hosted): media payloads (blobs,
external refs), hot path (native seed), wasm relation bodies (compiled artifacts — cached,
regenerable), platform transports.

**The concrete bootstrap = one built-in canonical command script** (deterministic, frozen per
engine version; the world-creation replays it). Since lines are the visualization of entities,
bootstrapping contains no "draw lines" step — every action is an ordinary command (create
entities, attach components, declare relations):

```text
# mo2d bootstrap script v1 (replayed on world creation; same version -> same bytes)
(1) rel.create  { id: "mo2d/root", type: "root" }     # root relation: document params
(2) ns.reserve  "mo2d"                                 # core namespace (validator-enforced)
(3) ns.reserve  "gesture"                              # gesture namespace (landed)
(4) reltype.register { id: "bind",    reads: [skeleton.xform],
                      writes: [node.position], params: [strength] }
(5) reltype.register { id: "track",   reads: [track@tick], writes: [target.attr] }
(6) reltype.register { id: "gradient", … }   # one per predefined relation
(7) fill.register  { kind: "solid" } { kind: "gradient" } { kind: "video" } …
(8) validate.register { rule: "single-writer" } …
```

The script uses **ordinary commands only** — identical protocol to user drawing/animation
commands. Bootstrap is not a special code path: it is the first segment of the command stream
that the engine replays on world creation (flecs's "after bootstrap, regular ECS operations
apply", applied to mo2d).

**Seed (the 1% that cannot self-host, native forever)**: Tick clock, SoA storage, relation-DAG
traversal, command dispatch, JSON parse, rasterization. Something must execute commands; the
command executor cannot create itself (flecs's 966-line bootstrap.c is the same seed).

**Fit with "lines are the visualization of entities"**: the bootstrap script contains no "draw
lines" action — it creates entities; lines **appear** as the stage projects LineCore. Open a
stage mid-bootstrap and you would see `mo2d/root` and the registry entities already as lines —
there is no second kind of thing.

**Post-bootstrap self-check** (flecs sanity-check analogue): run the full structural validator
(namespaces reserved / single-writer / reference integrity); **frozen hash** — the same engine
version's bootstrap script yields the same initial-world bytes, so bootstrap itself is
deterministic; **version upgrade** — **open** (an earlier sentence here conflated two designs; see Open questions below).

**Payoff (the C1 prerequisite)**: the relation-type registry is **self-describing** — each
relation type is an entity with "declared read/write sets + parameter schema" components. The
AI's questions ("which relations exist? what do they read/write? what connects to what?") change
from "read engine source" to **one ordinary line query** — the flecs payoff ("internals are
queryable") applied to mo2d, and the safety precondition for C1 (AI generates against a
self-described vocabulary, then passes the gates).
**Open questions (2026-12-01, after self-review)**:

- [x] **Is the owner adopting this pattern?** Yes — the owner answered "采纳" on 2026-12-01 (having posed it as a question: "是不是也可以采用flecs的自举模式…").
- [ ] **Does the registry live in the document or in the engine?** Either each `.mo2d` persists its registry
  entities (self-describing files; user-defined relation types survive; core entries need an upgrade story), or
  the engine replays the bootstrap on every world creation and stores nothing (no upgrade story needed, but the
  "AI queries the registry" payoff then holds only at runtime, not from the file). An earlier version of this
  section conflated the two.
- [ ] **Registry as data vs. as a compiled table**: the simplest option keeps relation types as a build-time
  table inside the seed, exposed through a read-only query command — most of the payoff, none of the
  bootstrap-ordering risk.
- [ ] **Sequencing**: the bootstrap script is worth building only once a consumer exists (C1's self-described
  vocabulary); nothing depends on it before then.

## 3. GPU strategy (dedicated section)

owner: "线和线关系其实就可以最大化地利用 GPU,概念契合,提高性能。"

*("Lines and line relations can in fact maximize GPU utilization — the concepts fit, and performance improves.")*

**Core argument: conceptual unification ⇒ isomorphic data ⇒ maximized GPU throughput.**

**Scope (2026-12-04, owner: "GPU 论证缩范围")**: this argument holds for the **render layer** —
geometry lines, control lines, and the projection lines currently displayed on the stage flatten
into one segment/curve buffer and go through one instanced pipeline. It does **not** apply to
storage or evaluation: under "everything is an entity" the document splits into component tables
(archetype/SoA), and shapes/events/styles/registry entries have their own component shapes;
nothing forces them into a single `LineCore` struct. See [line-projection.md](line-projection.md) §4.

1. **Unified data layout**: node-level attributes = SoA arrays (one array each for positions/widths/colors/values),
   directly mapped to vertex attributes/storage buffers, uploading the whole scene at once;
2. **Rendering**: variable-width lines → unified triangle-strip expansion; closed lines → fill tessellation;
   isomorphic data = very few draw calls, zero pipeline-state switching (versus traditional software toggling
   back and forth among heterogeneous bitmap/vector/text objects);
3. **Evaluation**: the relation DAG is evaluated in parallel by layers — independent relations within the same
   layer run in parallel; node-level parameter sampling is a parallel map;
4. **Simulation**: particles = directed segments = instanced rendering + compute integration;
   springs/constraints = PBD-style parallel solving;
5. **Skinning/mesh deformation**: binding = vertex blending, which the GPU vertex stage is naturally good at.

**Dual-track discipline** (following maohou's CPU oracle + wgpu dual-track practice[^maohou-readme]):
the CPU oracle renderer/evaluator is the **deterministic source of truth**, and the GPU implementation =
an accelerator; the two outputs must be identical (a per-pixel/per-value gate). In the MVP phase we start on
CPU while the SoA layout keeps the GPU path open (see [mvp.md](mvp.md) § trade-offs).

### 3.1 External reference: BUI's performance design (assessed 2026-11-11 after the owner asked)

The high-performance design of [BUI](https://github.com/ppmpretham/BUI) (a C library decoupled from Blender's
UI, GPL-3.0) is highly isomorphic to mo2d's; five points of **clean-room borrowing**[^bui]:

1. **Damage rendering**: a change marks only its own rectangle dirty (merge cap of 24);
   sleeps when nothing is dirty (0% CPU when idle); the CPU rasterizer compares 64×32 tiles against the
   previous frame, and only damaged tiles go to screen — mo2d's editing-viewport presentation layer follows
   this; **the evaluation-side analogue = reverse-dependency invalidation of the relation DAG**:
   a parameter change recomputes only the dependent subgraph (BUI's single-node signal update is the same idea,
   "parameter = signal");
2. **Instanced uber-shader**: each primitive = one 128-byte instance of a single shader, and a whole frame
   needs only a few instanced draw calls — the **concrete implementation shape** of "everything is lines ⇒
   isomorphic data ⇒ few draw calls": segment/node patches = instances, fitting the SoA layout exactly;
3. **Same pixels from two renderers**: the CPU rasterizer and the GPU shader evaluate the **same formula**;
   parity gate (out of 172,800 pixels only 10 differ by >3/255) — proof of feasibility for the dual-track
   discipline and the acceptance-gate form (a pixel-threshold parity gate);
4. **Zero rendering when idle + animations run only while something moves (paced by the display) + a headless
   virtual clock stepping animation precisely** — the primitive for mo2d's deterministic playback / regression
   testing (headless, reproducible frame by frame);
5. **Images decoded at drawn size, decoded off-thread, cached under a memory budget (default 256 MiB), decoding
   cancelled when off-screen** — a management reference for mo2d's media payloads (bitmap mesh textures).

**Limitations**: GPL-3.0 (Blender-derived code) — borrow the design ideas only, **do not reference the
implementation** (avoiding license contagion, keeping the MIT/Apache lean); GPU backends are only D3D11/GL3.3
(no Metal/WebGPU) — the instancing pattern can be carried over to wgpu/WebGPU but the code cannot; BUI is a
widget-level UI toolkit, and mo2d's "stage as interface" has no use for its widget tree/layout/CSS bulk.

### 3.2 Streaming rendering (2026-11-12, owner question: what would it buy us)

Streaming rendering is not a new feature — it **monetizes a property the engine already has**:
evaluation is a pure function `tick → frame`, i.e. a sequence that can be exposed as a **lazy
frame stream** (pull-based iterator). Benefits:

1. **Experience**: first frame without waiting (open huge projects progressively); **AI iteration
   loop gets cheaper verification** (stream back a coarse frame of the affected region first —
   generation-expensive / verification-cheap, exactly the division-of-labor iron law); export as a
   background stream (progress = frames emitted; pausable/resumable — determinism guarantees the
   resume point);
2. **Architecture fit**: complements damage rendering orthogonally — damage = **spatial** increment
   (dirty regions only), streaming = **temporal** increment (next frame only) ⇒ space-time
   incremental rendering; playback / scrub / export share **one frame stream**, consumed at
   different rates — the same stream replayed is the same output (determinism reinforced);
3. **Remote clients of "display = edit" (§1.5)**: a frame stream over WebSocket lets the stage run
   in a browser while the engine stays local (or vice versa) — the natural precursor of C6 (wasm
   stage); MCP `screenshot` generalizes into "pull a frame from the stream";
4. **Engineering**: O(1) memory for export (14,400-frame 4K jobs don't accumulate); pure-function
   frames allow partitioned parallel rendering across tick ranges **without locks — except dynamic
   relations (simulation) whose integrated state makes their segment order-dependent (sequential,
   or checkpointed)**; two stream kinds, each in its place — **pixel streams** for export/recording,
   **display-list streams** (vector draw commands — lines again! an order of magnitude lighter,
   client-side scalable) for remote stages.

**Format impact: zero (asked by the owner, 2026-11-13) — three existing choices have already
paid for it**: integer Ticks (any frame re-evaluates independently; scrub/seek without drift),
byte-level determinism (resuming a stream = replaying it), and the JSON-head + tail-BLOB
offset/length layout (a static server + HTTP Range requests fetch the head first and BLOBs on
demand — progressive open); the project-directory form (B7) adds file-granularity lazy loading.
The one reserved point: **simulation checkpoints** — dynamic relations carry inter-frame state,
so seeking in a long simulation re-integrates from tick 0; if that ever measures slow, add an
**optional cache section** (per-tick state snapshots): derived data, regenerable, ignorable by
readers, **excluded from the canonical hash** (same class as preview) — an envelope attachment,
not a document-model change, delivered via versioning + unknown-key passthrough. Not added now;
wait for real performance data.

**Principle & flow (diagram requested by the owner, 2026-11-13)**: on open, parse only the
JSON head (BLOBs fetched lazily) → **the frame stream = a lazy iterator (pull-based)**:
(1) track sampling (binary-search the track line for neighboring keyframes → segment-level
interp → this frame's parameters) → (2) relation-DAG evaluation in topological order
(invalidation check: diff against the last frame, emit the cached frame when unchanged;
static relations compute directly; dynamic sim integrates from a checkpoint/tick 0) →
(3) this frame's geometry → (4) render encoding (SoA instance stream; double buffering:
encode frame n+1 while the GPU draws frame n) → (5) output adaptation (pixel stream →
export/recording/AI frame checks; display-list stream → remote stage over WebSocket,
downstream). **Five principles**: pull model (nothing pulled, nothing evaluated — idle at
0% CPU); one stream of truth (playback/scrub/export/AI verification/remote stage all drink
the same stream); space-time increment (temporal × spatial — `inval.rs` + the stage render
cache are exactly the stream's cache layer); double-buffered pipeline; two seek paths
(static docs re-evaluate any tick in O(1), simulations integrate from checkpoints).
The remote variant is bidirectional: commands upstream, frames downstream.

Placement: Phase A untouched; it lands at the B2 × C6 junction (B2 supplies spatial increment,
C6 the transport; streaming is the third, temporal piece).

### 3.3 Event-driven evaluation (2026-11-17, established by the owner — the C7 interactivity slice)

The landscape survey's minimal interactive model (`pose = f(params)`,
`params = g(inputs, time, physics)`; landscape F11) plus the owner's novice vision make
in-file interactivity essential. The engine answer keeps the pull model intact:

- **Evaluation widens to a pure function `f(doc, tick, eventPrefix)`** — the prefix of recorded
  `event.fire` commands up to `tick`, sorted by `(tick, seq)`, is **folded** into parameter state
  (guarded respond relations applying their writes), then the topological evaluation runs as
  before ([relations.md](relations.md) §4 event dimension, §1.2). The empty prefix reduces
  exactly to the previous `f(doc, tick)` — **every existing gate and frozen hash is untouched**;
- **Two evaluation schedules (2026-12-04)**: `per-tick` relations are evaluated inside this
  signature; `on-command` relations are triggered by an explicit command (`derive.run`), read
  whole-clip inputs (including neighbouring frames) at authoring time, write their outputs as
  ordinary document entities, and **never enter `f(doc, tick, eventPrefix)`** — the runtime
  therefore never calls AI (vision §6 veto intact). Worked example: reference-video → white-model
  measurement and per-tick alignment ([reference-derive.md](reference-derive.md) §3/§4,
  [line-projection.md](line-projection.md) §6);
- **Events are commands**: `event.fire` enters the registry and the command history — replay
  includes behavior, undo keeps working for everything else, and an event is an irreversible
  fact (inverse = `noop`);
- **State machines are not a new concept**: a discrete parameter (step interpolation, im=3 —
  the Moho `INTERP_STEP` code) + guarded respond relations; a listener is a respond relation
  on a target line; hit tests (tap/press/hover: segment distance; overlap: segment
  intersection) are deterministic engine-side geometry evaluated against **rest geometry**
  (v1 note: overlap edges are sampled at fold moments — a continuous watch is a v2
  refinement);
- **Single-writer discipline holds**: a respond relation is a *conditional* writer; its action
  target (line+attr) must not be claimed by any unconditional writer (validator-enforced);
  the composition pattern is "respond writes a dedicated control channel, time-driven
  relations consume it";
- **Seek** = replay the event fold (O(events), cheap; same philosophy as replay-from-seed —
  an optional per-tick checkpoint cache of the same class as the §3.2 sim cache can be added
  later if long event histories ever measure slow; likewise excluded from the canonical hash);
- **Stage**: the tap gesture joins draw/drag/connect/scrub as the **fifth operation**
  (MVP D8 amended by the owner, 2026-11-17 — still zero buttons, zero panels, every gesture a
  command). The plain offline player evaluates respond relations deterministically → the N3
  gate ("tap it and it jumps" with no AI, no code) replays through the same command stream;
- **Gesture timelines materialize in the command layer (C8, established 2026-11-17 by the
  owner — line-model §0 statement, relations §1.2, mvp D10)**: `event.fire` becomes an
  **atomic dual-write** — append the `MoEvent` (shape unchanged) + upsert the phase key on
  `gesture/<target>` (broadcast → `gesture/pointer`), a step (im=3) track line that **grows
  only with events** (read-only: `gesture/` namespace reserved, stage refuses node edits,
  picking ignores it). The fold treats gesture-line keys as ordinary document data — they
  ride event ticks and add no fold moments; the only fold extension is the hold lookback
  (a release respond with `minHold`/`maxHold` pairs the latest unpaired press on the same
  target in the prefix — deterministic arithmetic on recorded facts). Rendering: the stage
  draws gesture lines as **read-only reference lanes on the time axis** (session overlay,
  tags `track` + `gesture`); the offline renderer skips them exactly like `track` lines
  (the same convention that keeps Tick nodes "never rendered") → **frozen PNG hashes are
  untouched**, and `MoEvent` stays a single-tick irreversible fact.

Placement: roadmap C7; the `oscillate` periodic driver and step interpolation land first
(pure `f(tick)`), respond + the event stream second. C8 (gesture timelines) materializes at
the command layer on top of both — the fold gains only the hold lookback.

### 3.4 External references: ComfyUI & Bevy — ECS and dataflow (owner round 2026-11-28)

> **Owner re-derivation (2026-11-28)**: via a ComfyUI comparison, the owner independently re-derived
> this section's model — lines/groups/payloads are entities, parameters are components, relation
> evaluation is a system, shared read/write *emerges* dependency, concrete pairing is declared via
> relationship components, and ComfyUI nodes are visualizations of system instances (themselves
> entities). §2.2's storage/scheduling split is owner-validated.

**ComfyUI wires carry typed intermediate objects** (MODEL / CLIP / VAE / CONDITIONING / LATENT /
IMAGE buffers) between typed sockets; execution = lazy topological order with object sharing and
partial recompute; node parameters stay local widgets. **Widget ↔ input conversion** gives every
parameter slot two forms — locally set, or upstream-driven (the value's ownership moves). One-shot
batch semantics: the workflow is a program, run once per Queue.

**The fourth dimension**: entity-to-entity edges are **absent from classic E/C/S** (components
attach to single entities; systems iterate) — ComfyUI wires, Bevy 0.16 relationships, and mo2d
relations are three communities adding the same missing piece. Three implementations converge:
flecs pairs / Bevy mirrored components on both endpoints (`ChildOf` forward pointer + `Children`
reverse adjacency, hooks keep them consistent) / mo2d first-class relation entities.

**Two kinds of dependency**:

- **emergent** — systems reading/writing the same components: ordering, invalidation and
  parallelism form automatically, no declaration;
- **declared** — concrete pairing ("this feeds that"): stated via relationship components or
  wires. Declaring the pairing once makes the mechanical dependencies (order/invalidation/cascade)
  emerge from it.

**Bevy's toolbox for suppressing emergent dependencies**:

1. `ambiguous_with` / `ambiguous_with_all` — suppress the emergent order, buy parallelism;
   execution order becomes nondeterministic — conflicts with byte determinism unless the merge
   is provably order-independent or uses a deterministic tie-break (the frozen gate treats
   undeclared nondeterministic parallelism as FAIL);
2. component granularity design — split columns so accesses do not overlap (the primary,
   deterministic lever; Bevy lacks per-field access, so granularity is the knob);
3. narrow declared access (`Local<T>` private state, `Commands` deferred writes, events instead
   of shared columns);
4. schedule separation;
5. reverse: `.chain()` / `.before()` / `.after()` — force order that does not emerge
   (deferred spawns etc.).

**Bevy first-class concepts beyond E/C/S** (inventory): relationships (0.16, mirrored components,
hooks), observers (`OnAdd/OnInsert/OnRemove` — immediate reactive), required components
(spawn-time composition sugar), states (first-class FSM **in the engine**), resources, events
(two-frame lifetime), reflection/scenes, plugins, exclusive systems, run_if, SystemSets.

**Adopt shortlist**: socket type contracts (misconnection physically impossible in the stage/
relation editor); observer-style per-entity subscription granularity (inval refinement);
required-components syntax (spawn sugar for LineCore + paint). **Not adopted**: immediate
observers and transient events (conflict with byte determinism / capability-as-data — mo2d folds
events into the command stream and materializes them as read-only gesture lines).

## 4. Storage-format principles

**For the details and envelope draft see [file-format.md](file-format.md)** (established 2026-11-11; this
section keeps a summary of the principles):

- JSON envelope + optional trailing BLOB area (large payloads not base64); **a single .mo2d file is itself the
  deliverable package** (delivery equals project); an optional project-directory (unpacked) form
  (document.mo2d.json + assets/) is equivalent to the package;
- **Time = bare Tick integers** (254,016,000,000 per second, empirically verified by maop); fps is only a
  display parameter;
- **Byte-level determinism**: stable field order, no timestamps in the body, atomic writes;
- **Unknown-key passthrough + extension namespaces** (glTF-style; a promise not to strip foreign keys — the
  Moho lesson);
- **Command history embedded but separate**: document is the truth, history is only for audit/replay;
- **Assets as external references**: file:// + a relative base; preview optional and excluded from the
  canonical hash;
- JSON Schema + validator; FORMAT_VERSION with per-version reader migration (vectorcraft/AniCraft practice);
- Extension: `.mo2d` (to be decided).

## 5. Tech-stack lean (to be decided)

**Leaning toward Rust + wgpu/wasm (WebGPU)**, because:
- engineering experience from the existing ecosystem (vectorcraft/maohou) is directly reusable: layering
  discipline, command registry, MCP protocol, deterministic-evaluation
  culture[^maohou-readme][^vectorcraft-arch];
- the wasm target = runs directly in the browser; cheapest for distribution and AI-host integration;
- `unsafe` discipline and clean-room processes can continue.

The concept documents ([line-model.md](line-model.md)/[relations.md](relations.md)) stay stack-agnostic;
if the stack changes, only §2-§4 of this document need rewriting.

## 6. Open Questions

- [ ] Crate division (to be decided when MVP work starts; the first version may begin as a single crate);
- [ ] The evaluation order of track lines (timelines) and where they converge with geometric evaluation;
- [ ] A deterministic integration scheme for dynamic relations (simulation) on the GPU (compute floating-point consistency).
