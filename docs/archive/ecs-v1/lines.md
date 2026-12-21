---
type: Design Document
title: "Lines All the Way: Space, Time, Generation, Stream"
description: A topical study of time and stream operators (fold / slice) under the first principle of vision §0 — the two universal operators, determinism as walkability, and where each clause is grounded in shipped gates; descriptive synthesis, not a competing top-level ontology or a protocol change; grounds a candidate generation-relation slice (numbering open — C8 is taken by gesture timelines).
tags: [lines, ontology, timeline, fold, slice, streaming, events, generation, d35]
status: deprecated
generated: { by: zcode-agent/gemini-4-hydrogen, at: "2026-12-15T11:57:18Z" }
sources:
  - id: line-model-doc
    resource: /line-model.md
    title: "本 bundle:万物皆线(空间线:线、节点、三级属性、十大映射)"
  - id: relations-doc
    resource: /relations.md
    title: "本 bundle:关系即函数(§1.2 事件也是命令,§4 事件维度)"
  - id: architecture-doc
    resource: /architecture.md
    title: "本 bundle:架构草稿(§3.2 流式渲染:惰性帧流=把 tick→frame 纯函数变现)"
  - id: vernacular-doc
    resource: /vernacular.md
    title: "本 bundle:生活概念层(§6 验收门 N1–N5,N5=概念预算 ≤25 词根)"
  - id: roadmap-doc
    resource: /roadmap.md
    title: "本 bundle:路线图(C7 交互、C8 手势时间线;生成关系切片编号未定,本文件铺其地基)"
  - id: decisions-doc
    resource: /decisions.md
    title: "本 bundle:架构决策注册表(D7:时间真值是原始 tick 整数)"
  - id: log-doc
    resource: /log.md
    title: "本 bundle:变更日志(2026-11-17 hull 探针:转面→视觉外壳→三轴派生时间线)"
---

**English** *(archived primary — Chinese twin retired to reduce archive maintenance overhead)*

# Lines All the Way: Space, Time, Generation, Stream

This document is a **topical study of time and stream operators** (`fold` / `slice`) under the
first principle of [vision.md](vision.md) §0 — not a competing top-level ontology. It is a
**descriptive synthesis** (postdictive unification, not a new mechanism): it states what the
engine already is through these two operators and records where each clause is grounded in
shipped code and gates. It proposes **no protocol change**; its only forward commitment is
conceptual groundwork for a candidate generation-relation slice (numbering open)[^roadmap-doc].

## 1. Owner's normative statements

Recorded verbatim (Chinese original; English translation follows each):

> 一切皆线

("Everything is lines." — the project motto, foundational for the line model[^line-model-doc].)

> 一条时间线可以是另外时间线的生成线

("One timeline can be the generating line of other timelines." — stated 2026-11-17,
while reviewing the visual-hull probe; grounds the generation clause.)

> 流也是线

("A stream is also a line." — stated 2026-11-17, completing the four-clause
ontology; grounds the stream clause.)

From these the session synthesized a four-clause slogan (agent wording, not an
owner quote): **万物皆线,动即行走,生即切片,流即行迹** — everything is lines,
motion is walking, generation is slicing, streaming is the trace.

## 2. Four clauses, four levels of lines

| Level | The line | Where it already exists |
|---|---|---|
| Space | Drawn lines: strokes, contours, skeletons | L0 model — Line/Node, the ten mappings[^line-model-doc] |
| Time | Timelines: `t ↦ lines`, a sweep through shape space | Parameters + track sampling; Tick truth is raw integers (D7)[^decisions-doc] |
| Generation | Generating lines: operators mapping timelines to timelines | `lift`/`view` in the hull probe (turnaround → visual hull → three derived timelines)[^log-doc] |
| Stream | Traversed lines: frame stream = sampled walk of a timeline; event stream = fact line ordered by (tick, seq) | §3.2 streaming renders the lazy frame stream[^architecture-doc]; C7 folds the event prefix[^relations-doc]; C8 P1 already instantiates the clause — the event stream projects at view time into read-only step-track lanes (`gesture/<target>`), never stored (no dual-write), the fact line becomes an evaluable line[^roadmap-doc] |

The difference between a line and a stream is only discretization and traversal:
a timeline is the continuous sweep, a frame stream is its per-tick walk, an
event stream is the discrete input control line of reversible event occurrences. **Determinism is
walkability**: the walk is a pure function, so the same position always yields
the same frame — replay is re-walking from the origin, seek is repositioning on
the line, and frozen hashes are fixed points pinned along the walk (A1 gate,
P1-7 policy[^architecture-doc]).

## 3. The two universal operators

Every mechanism above decomposes into two operations on lines:

**fold** — integrate along a line; raises dimension (line → state/artifact/envelope):

| fold instance | Already shipped |
|---|---|
| Per-entity partitioned causal fold (`0 → t`) → `CausalStore(t)` (D35) | Runtime (`eval.rs`): event-prefix channels & overlap edges (`FoldKernel::Discrete` → `SigmaSlot::Discrete`) and 240 Hz `sim` Verlet chains / `particles` numeric SoA (`FoldKernel::Integrate` → `SigmaSlot::VerletChain` / `ParticlePool`, zero intermediate render geometry in `Fold`) advance on the dual-clock schedule with on-demand `overlap` lockstep only across subscribed `Discrete`–`Integrate` edges[^relations-doc] |
| Whole-timeline fold → hull artifact | Hull probe: `lift` carves 12 silhouettes into a slice stack[^log-doc] |

**slice** — cut across a family; lowers dimension (envelope → line):

| slice instance | Already shipped |
|---|---|
| Timeline at `(CausalStore(t), t, Cone(Q))` → frame / dependency cone | `evaluate(doc, tick)` (`All`) and upstream `ConeSpec` slices for substeps, surface hit-testing, dynamic `overlap`, and lazy `DerivedPaths` materialization from `ParticlePool` (`C⁰` lookahead on sub-substep remainders) |
| Solid at pose → derived timeline | Hull probe: `view` under three pose trajectories[^log-doc] |
| Three-view drawings | Special-case slices (n=3 frames of the same turn) |

The hull probe, physics simulation, and event-sourced interaction are now literally one runtime architecture: **`Frame(t) = Slice(doc, Fold(0 → t), t, All)`**.
The economics follow from the composition — partition causal state into per-entity `CausalStore` slots (`SigmaSlot`) along the dual-clock schedule (0 steps when static, cached in component-scoped `(tick, σ_e)` checkpoint tables settled per causal connected component), fold only `Fold` slots inside `Cone(Q)`, and lazily slice/materialize `DerivedPaths` on demand without touching unrelated meshes or components. This is the same cache structure as §3.2's lazy frame stream
and the damage-rendering cache layer[^architecture-doc]: derived timelines are
lazy views of the solid, never materialized wholesale.

## 4. Concept budget

Within this topical study, the operator view costs **one noun and two verbs**: line, fold, slice. Everything
else — animation, streaming, events, seek, replay, generation — is a walked,
sliced, or folded line, not a new primitive. This serves the novice-gate
budget directly (N5: ≤ 25 word roots[^vernacular-doc]); the novice phrasing
belong to vernacular.md and are only sketched here: an animation is a line
walked to the end; dragging the playhead is jumping on the line; recording is
drawing the fact line; an export is the walk written down.

## 5. What this grounds, and what it does not

Grounds: a candidate **generation-relation slice** (numbering open — C8 is
taken by the gesture timelines, established the same day) — a
timeline-to-timeline relation with `lift` (timeline → baked artifact,
deterministic, provenance-carrying) and `view` (artifact × pose trajectory →
parameters), fitting the existing gate culture byte-for-byte (the probe is the
existence proof[^log-doc]).

Does **not** do: expose fold/slice as user-facing primitives now; touch the
command protocol, the format, or the validator; nor claim that any two
timelines are generable — generation requires a shared underlying model
(same solid, two trajectories), which is exactly what the probe's containment
and carve-monotonicity gates assert. Known hard boundaries carry over from the
probe: silhouette-visibility (hull ⊇ true object), partial-turn
under-constraint, and non-rigid authoring cheats stay out of scope until a
dedicated slice document decides them.

[^line-model-doc]: The spatial line model: lines, nodes, three attribute levels, ten mappings.
[^decisions-doc]: Decision D7 — time truth is raw tick integers; fps is display-only.
[^relations-doc]: C7 event dimension — events are reversible occurrences on the input control line; the prefix folds by (tick, seq); empty prefix reduces to the previous behavior.
[^architecture-doc]: §3.2 streaming rendering — the lazy frame stream; A1/P1-7 hash-freeze + eyeball policy; cache-as-cache-layer.
[^vernacular-doc]: N1–N5 novice gates; N5 caps the concept budget at ≤ 25 word roots.
[^log-doc]: log.md 2026-11-17 — the hull probe: turnaround → visual hull lift → three derived timelines, frozen as `hull`, gate_hull six assertions.
[^roadmap-doc]: C7 interactivity shipped; C8 (interactive gesture timelines) established by the owner and landed as C8 P1 the same day; the generation-relation slice has no number yet — this document only prepares its ground.
