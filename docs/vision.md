---
type: Design Document
title: "Vision: A 2D engine for humans and AI as first-class users (bootstrapped ECS truth, 2D line visualization)"
description: mo2d is a 2D engine built for both humans and AI as first-class users — a flecs-style bootstrapped ECS as the single truth layer, projected as 2D lines for humans (everything is an entity, every entity is visualizable, hence everything is lines). The AI-era engine's six components; four core ideas with the GPU argument scoped to the render layer; division of labor; success criteria; open decision items.
tags: [vision, positioning, ai-native, engine-definition, novice-gates, d34, d36, d41, d42, d44, d45]
status: draft
generated: { by: zcode-agent/gemini-4-hydrogen, at: "2026-12-17T07:37:30Z" }
sources:
  - id: line-model-doc
    resource: /line-model.md
    title: "本 bundle:万物皆线"
  - id: relations-doc
    resource: /relations.md
    title: "本 bundle:关系即函数"
  - id: ai-interaction-doc
    resource: /ai-interaction.md
    title: "本 bundle:AI 原生交互"
---

**English** | [简体中文](vision.zh-CN.md)

# Vision: A 2D engine for humans and AI as first-class users (bootstrapped ECS truth, 2D line visualization)

## 0. First principle — one truth, two first-class users

**mo2d is a 2D engine built for both humans and AI as first-class users — a flecs-style
bootstrapped ECS as the single truth layer, projected as 2D lines for humans (everything is an
entity, every entity is visualizable, hence everything is lines).** The boundary between
animation and games has dissolved: timelines, bones, physics, collisions, events and state machines
are all native 2D-engine capabilities here, not features bolted onto a "vector animation tool".

There is exactly **one truth**, with two isomorphic faces:

| Face | For whom | Substrate | Guarantee |
|---|---|---|---|
| **Truth layer** | AI + runtime | flecs-style bootstrapped ECS: everything is an entity (Entity + Component + Operator); truth converges to **3 orthogonal core components** — a purified continuous **1D manifold (`LineCore` / `Manifold<Domain, T>`)** strictly for `T ∈ {Vec3, Scalar, Color}` with domain-orthogonal `CurveKernel`/`ChannelKernel` (D14/D16/D42/D44), an orthogonal sum-type render-tree **`RenderNode`** (`transform: Transform` under D41 + `content: RenderContent ∈ { Scope, Intervals, Derived }` + explicit `PaintSource`, D30/D34/D41 separating coordinate frames & container scopes from drawable primitives), and an orthogonal **`Paint`** component (D30/D42/D44 ordinary ECS composition with normalized-`[0, 1]` profiles, `FillSource::Gradient { kind, axis, ramp }`, and rest-coordinate `Media` UV) — plus **4 pure computational operators** (`Map` / `Gen` / `Solve` as sole constrained-`pos` writer via `Solve.targets` under D45 / `Fold`, D15/D31/D45) and separated discrete **`EventLog`** (D42); component definitions, operator types, validator rules and registries are entities too. Only a minimal native seed never self-hosts: the Tick clock, SoA storage, DAG scheduling, command dispatch, parsing and rasterization | structured, queryable, statically analyzable, byte-level deterministic |
| **View / interaction layer** | Human | **Bidirectional Lenses (Lens)** rendered with mo2d's own 0D/1D/2D primitives (D14) via explicit render argument `lens_mask` (D17): every entity projects to a human-friendly 2D visualization — query-modify unified and bidirectionally bound | dragging a 2D lens writes a component; AI reads/writes of code or data are reflected on the stage in real time |

Because everything is an entity, and every entity can be visualized, **everything is lines** — a
claim about the human-facing view/edit layer, not about storage (D14 relieves "line" of ontological
overload: truth stores unified 1D manifolds, and derived editing visuals are Bidirectional Lenses).
Both users are peers: the AI reads the same world through a first-class **Query ECS** interface
([architecture.md](architecture.md) §2.3, [ai-interaction.md](ai-interaction.md) §4.1); the human
reads it through the 2D stage. Neither face is a shadow copy of the other — there is no second truth
to keep in sync.

That covers **non-spatial attributes** too: color, opacity, blend mode and enums expose uniform 0D
ports and dimension-matched **Bidirectional Lenses**, never alien widget exceptions. Any port can
be a relation-wire endpoint and expand into a 1D track manifold — which is what keeps linked
attributes (bone angle → opacity, event → blend, curve length → hue) directly connectable. A quiet
stage and clean exports come from explicit `lens_mask` control (D17), not from falling back to
conventional controls ([line-projection.md](line-projection.md) §2, §4).

**GPU scope**: "isomorphic data ⇒ maximal GPU throughput" holds at the **render layer** — 1D
manifolds and all visible Bidirectional Lenses flatten into one segment/curve/shape buffer and one
instanced pipeline. At the storage/evaluation layer everything is an entity split across component
tables (SoA); shapes, events, styles and registry entries have their own component shapes and are
never forced into a single `LineCore` struct ([line-projection.md](line-projection.md) §5).

For the v5.0 formal specification unifying mo2d around the **Stroke–Field Architecture (SF)** (double-buffered stiffened strokes, `FieldPayload { None, TensorBuffer, WastFn }`, Universal Field–Guide Frame Axiom, 2D SDF Smooth-Min liquid boolean fusion & cross-topology interpolation, Membrane Locality & Portal Pins, lossless two-state typography, singularity-free RBF inverse diffeomorphism, 2D Fiber-Bundle unfolding for 3D/4D manifolds, covariant vs. contravariant editing, Three-Phase Stratified Commit, and GPU-Resident Four-Core SF Topology), see [whitepaper-v5.md](whitepaper-v5.md).

The rest of this document states what that principle implies for the engine's shape (§2), its core
ideas (§3), its hardware fit (§4), its kernel (§5) and the AI/engine division of labor (§6).

## 0.1 Zero-Threshold Animation: The Five Pillars (owner, 2026-11-19)

> **零门槛动画工具的关键在只有少量原语降低理解成本，灵活扩展能力，人友好的2d操控，直观的查改一体，以及懂人的ai。**
> *The keys to a zero-threshold animation tool: only a few primitives, lowering comprehension cost; flexible extensibility; human-friendly 2D manipulation; integrated inspect-and-edit; and an AI that understands people.*

| Pillar | mo2d's answer | Where it lives |
|---|---|---|
| **Few primitives** — comprehension cost | Truth layer = **Entity + orthogonal Components + Computational Operators** (plus separated discrete `EventLog` under D42 and the global read-only `AssetRef { uri, kind }` boundary for out-of-document payloads, D27): **3 orthogonal core components** — a purified continuous **1D manifold** (`LineCore`, `T ∈ {Vec3, Scalar, Color}`, `CurveKernel`/`ChannelKernel`, D14/D16/D42/D44), an orthogonal sum-type render-tree node **`RenderNode`** (`transform: Transform` + `RenderContent` separating `Scope` / `Intervals` / `Derived` + explicit `PaintSource`, D30/D34/D41), and an orthogonal **`Paint`** component (D30/D36/D42/D44 ordinary ECS composition holding L3-sampled normalized-`[0, 1]` `width_profile`/`color_profile`/`FillSource::Gradient { kind, axis, ramp }` and rest-coordinate `Media` UV) — plus **4 computational operators** (`Map { target, expr: PureExpr }` with 3 intrinsics `sample`/`box_xform -> Transform`/`lbs_deform(..., falloff, pos)` & L4 authoring macros / `Gen` / `Solve` via `Solve.targets` [D45] / `Fold`, D15/D31/D36/D41/D42/D45); **Bidirectional Lens** is the human-facing 2D view/edit protocol controlled by explicit `lens_mask` (D17), not a truth primitive; extensions compose existing primitives or emit standard `Map { target, expr: PureExpr }` operators | §0 (this document), [architecture.md](architecture.md) §2.2, [line-projection.md](line-projection.md) §1–§4, [relations.md](relations.md) §1; the novice concept budget (N5) |
| **Flexible extensibility** | Features are AI's output: unified `Map { target, expr: PureExpr }` operators (capability-free single IR + determinism gate, zero sandbox, D20/D36), every new capability compiled into data | §6; roadmap C1 |
| **Human-friendly 2D manipulation** | The stage is the interface: five operations (draw / drag / connect / scrub / tap), perform-record, everything is a command | [ai-interaction.md](ai-interaction.md); A6 / D8 |
| **Integrated inspect-and-edit** | Display = edit: multiple clients of one rendering core, no edit-mode/playback-mode pair, overlays are Bidirectional Lenses controlled by `lens_mask` | [ai-interaction.md](ai-interaction.md) §1.5 |
| **An AI that understands people** | The everyday-word dictionary (≤25 roots) + dual-channel equivalence + propose-confirm checkpoints; AI does the terminology work, people speak life | [vernacular.md](vernacular.md); novice gates N1–N5 |

The five pillars are the positioning in testable form: each row names its mechanism and its gate —
nothing rests on adjectives.

## 1. Problem Diagnosis

Two structural dilemmas of traditional 2D animation tools (Flash/Animate, Moho, AE, Toon Boom):

**The GUI paradigm dilemma**
- Every domain concept gets its own dedicated controls: toolbars, menus, a forest of panels — a combinatorial explosion of features and a steep learning cost;
- Rigid layer trees/group trees are container type systems, conceptually redundant (layers, groups, symbols, and comps each have their own);
- AI can only operate them by "simulated clicks" — a GUI is an interface for hands, not an interface for agents.

**The heterogeneous-data dilemma**
- Bitmaps, vectors, text, and bones each have their own data structures and rendering paths;
- Many branches on the CPU side, many state switches on the GPU side — throughput cannot scale.

## 2. The Shape of an AI-Era Engine (Definition)

**An AI-era engine is not a feature set, but a minimal semantic language + a deterministic runtime.
Features are AI's output, not the engine's building blocks.** Six components, none dispensable — and no seventh needed:

1. **Semantic language** (the kernel is the language): minimal, orthogonal, composable primitives (mo2d: entities / orthogonal components incl. `LineCore` + `RenderNode` + `Paint` / computational operators `Map` · `Gen` · `Solve` · `Fold` / parameters).
   AI capability = **coverage of composition**, not the enumeration surface of an API — the smaller and more stable the language, the stronger the AI
   (thousands of APIs are an AI's graveyard; six primitives are an AI's LEGO);
2. **Deterministic runtime**: AI compiles, the engine executes; the runtime never calls AI; same input, same output (byte-identical).
   Determinism is the **foundation of trust** for AI output — every AI generation may differ; every engine execution must be identical;
3. **Command protocol**: the single interface shared by humans, AI, and the engine; recordable, replayable, diffable.
   The protocol is the product — GUIs go obsolete; protocols are assets;
4. **Validator & AOT compiler**: schema + determinism gate (byte-identical replay) + capability-free `PureExpr` (D20/D36 — every `Map` compiles along a single path with syntax guaranteeing safety and zero secondary runtime sandbox; external side effects emit pure-data `Effects[]` via D21) + AOT lowering (`svg` / `wgsl` / `wasm`). Exploits the **generation-verification asymmetry**:
   generation is expensive (AI's job), verification is cheap (the engine's job) — the cornerstone of engineering safety in the AI era;
5. **Performance machine**: uniform data layout (SoA/instancing/damage rendering). The **double dividend** of conceptual unification:
   a small language (easy for AI to compile to) + isomorphic data (easy for the GPU to saturate);
6. **Generatable views**: the GUI degrades from "product" to "view"; controls are lines, discarded after use.

| Dimension | Traditional engine | AI-era engine |
|---|---|---|
| Essence | Feature set (millions of lines of code) | Semantic language + deterministic runtime |
| Source of capability | Humans write features across version iterations | AI-compiled artifacts; capability is data |
| Interface | GUI for humans, API for programmers | Command protocol for agents; the GUI is a generated view |
| Learning cost | Humans learn controls and concepts | AI learns the language (once); humans only express intent |
| State | Opaque binary | Declarative, diffable, hand-editable |
| Quality assurance | Test teams | Generation-verification asymmetry |
| Performance | Heterogeneous features each take their own path | One data shape ⇒ GPU throughput |
| Evolution | Releases add features | The language barely changes; capability grows wildly at the AI layer |

**The underlying economics**: in the AI era, features/interfaces/knowledge become **abundant goods** (AI generates them at will);
determinism/truth/performance/safety remain **scarce goods** (AI cannot supply them). **The engine holds the scarce; AI produces the abundant.**
"Everything is Lines" is the enabling decision: conceptual unification feeds both ends at once —
AI wants a small, stable compilation target and the render layer wants an isomorphic geometry shape;
one unification, dividends collected at both ends. The GPU dividend is a render-layer claim only;
the storage/evaluation layer stays an ECS component-table world (§0, §4).

## 3. Four Core Ideas

1. **Everything is Lines** — bones, timelines, vector graphics, bitmap meshes, gradients, layers are, in essence, all
   representation and control of lines ([line-model.md](line-model.md));
2. **Relations are Functions** — render-tree organization and drawing live in a single orthogonal sum-type `RenderNode` (`RenderContent` + explicit `PaintSource`) + orthogonal `Paint` (D30/D34), while all dynamic behavior and derivation are pure computational operators (`Map`/`Gen`/`Solve`/`Fold`, [relations.md](relations.md));
3. **The Stage is the Interface** — no standard toolbars/menus; users define lines and linkages directly on the stage,
   and AI performs every operation through the command protocol ([ai-interaction.md](ai-interaction.md));
4. **Concepts fit the GPU (at the render layer)** — 1D manifolds and visible Bidirectional Lenses
   share one data shape on the GPU; conceptual unification ⇒ render-layer data
   isomorphism ⇒ maximal throughput. Storage and evaluation remain ECS component tables (§0).

## 4. Concepts Fit the Hardware (Four Arguments)

These four arguments describe the **render layer**. At the storage and evaluation layer everything
is an entity with its own component shape; the unified data shape is a property of renderable
geometry, not of all entities ([line-projection.md](line-projection.md) §5).

| Stage | Argument |
|---|---|
| Rendering | Node parameters = SoA arrays → vertex attributes/storage buffers, the whole scene uploaded at once; variable-width lines → unified triangle strips, closed lines → fill tessellation; isomorphic data = very few draw calls, zero state switches |
| Evaluation | The relation DAG evaluates in parallel by layers: independent relations within a layer run in parallel; node-level parameter sampling is a parallel map |
| Simulation | Particles = directed segments = instanced rendering + compute integration; springs/constraints = PBD-style parallel solving |
| Skinning/deformation | Binding = vertex blending, a natural workload for the GPU vertex stage |

## 5. Minimal Kernel

**Minimal truth primitives: Entity + orthogonal Components + Computational Operators** (plus separated discrete `EventLog` under D42 and
the global read-only `AssetRef { uri, kind }` boundary for out-of-document payloads under D27 — no longer bound directly by render nodes). Truth converges to **3 orthogonal core components**:
a purified continuous **1D manifold component (`LineCore` / `Manifold<Domain, T>` with `T ∈ {Vec3, Scalar, Color}`)** (D14/D16/D42),
a single orthogonal sum-type render-tree node **`RenderNode`** (`{ transform: Transform, content: RenderContent(Scope | Intervals | Derived), order, clip?, visible, opacity, blend }` with explicit `PaintSource ∈ { SelfPaint, Shared(EntityId), ClipOnly }`, D30/D34/D41), and an orthogonal **`Paint`** component (D30/D42 ordinary ECS composition), while
all per-tick / causal behavior compresses to **4 pure computational operators** (`Map`, `Gen`, `Solve`,
`Fold`, D15/D31). On the human side a **Bidirectional Lens** protocol turns *any* entity component into
a 2D visual primitive, gated by the explicit pure render argument `lens_mask` (D17) — lenses are
the view/edit protocol, never a truth primitive ([line-projection.md](line-projection.md) §1–§4).
Parameters are drivable component fields. Whatever is not an entity honestly stays outside the
global `AssetRef { uri, kind }` boundary, routed by kind to `Paint` / `Gen` / `Fold` (no hidden engine-internal session state;
[line-model.md](line-model.md) §4, [line-projection.md](line-projection.md) §4).

## 6. Division of Labor Between AI and the Engine

owner: "Since we have AI, can we hand more of the capability over to AI and have the engine handle only the performance part?"
The direction holds, made precise: **the engine holds "performance + determinism + semantic language"; every other capability goes to AI.**

**Three iron rules**:

1. **AI compiles, the engine executes** — AI compiles intent into deterministic artifacts (lines/relations/parameters/commands), and the engine executes the artifacts;
   AI is the compiler, not the runtime;
2. **AI at authoring time, pure engine at playback** — rigging/animating/writing relation functions go to AI (seconds of latency is tolerable);
   the 60fps evaluation/rendering/simulation of every frame is pure engine math — **the runtime never calls AI**;
3. **Capability is data** — AI-generated capabilities (auto-rigging/lip sync/cursor following) are solidified as relations and parameters in the document;
   the file still opens, plays, and exports without AI (the product is not hostage to AI availability).

| Kept in the engine (more than performance) | Handed to AI (the capability layer) |
|---|---|
| Deterministic evaluation (CPU oracle, byte-identical command replay) | Auto-rigging, in-between, lip sync |
| Semantic language (lines/nodes/segments/relations/parameters = AI's compilation target) | Motion synthesis, retargeting, stylized brushes |
| Hot paths built in (skinning/simulation solving/track sampling/rendering) | Control generation (controls are lines), format understanding and conversion |
| Truth and validation (document state/schema/acceptance gates) | Natural language → command translation (existing) |
| AOT multi-target compiler & Effect-as-Data contract (D20/D21/D36: single capability-free `PureExpr` IR → `svg`/`wgsl`/`wasm`, zero runtime sandbox) | All "how to do it" knowledge |

**One-vote veto**: calling AI per frame at runtime — determinism/performance/cost/reproducibility all collapse.
**Architecture landing** (see [architecture.md](architecture.md) §2.1): the built-in kernel shrinks to
a hot-path core + AOT compiler; all `Map` operators (directly authored or expanded from L4 macros) live as capability-free `PureExpr` and pass the determinism gate before admission.

**6.1 Precision vs expressiveness — the AI-render reading done right** (owner, 2026-11-19):

> **既然一切皆线，线可以用几何代数来精确计算，也就是参考线可以精确，ai是经验型不精确的，那实际动画交给ai渲染，即可实现ai动画的精确可控，但又富有表现力。**
> *Since everything is lines, lines can be computed exactly with geometric algebra — reference lines can be exact. AI is empirical, imprecise. So handing the actual animation to AI to render yields AI animation that is precisely controllable, yet expressive.*

The reading that keeps the one-vote veto: **"AI renders" means AI renders the expressive layer at
authoring time, and its output compiles into lines** — never per-frame inference at runtime. The
principle then decomposes exactly:

- **Precision lives in the line algebra**: evaluation is a pure function, so reference lines
  (skeletons, tracks, gesture lanes, guides) are exact and byte-reproducible — already earned
  (Bézier's fixed 48-step bisection, sim's 240 Hz replay-from-seed, hull's constructive
  containment guarantee);
- **Expressiveness lives in AI's empirical generation**, accepted only when compiled into lines:
  motion → track keys, in-betweens → curve keys (the stroke-geometric branch), style → style
  templates, organic dynamics → `Map { target, expr: PureExpr }` operators (D20/D36 — capability-free single IR, zero secondary sandbox);
- **Seeds make "empirical" reproducible**: randomness is an explicit parameter (the splitmix64
  precedent) — the same seed reproduces the same expressiveness. Empiricism becomes *replayable*
  empiricism;
- **Reference lines are the rails**: AI generation is confined to guides (the hull probe's
  carve bounds, Mixamo's marker confirmation, the C8 gesture lanes) — imprecision is contained
  at choice points (F13), never leaked into playback.

Precision comes from the algebra, expressiveness from AI, reproducibility from byte determinism —
the three compose because AI output is compiled into lines, which the algebra then owns. "AI
animation, precisely controllable yet expressive" is not a trade-off; it is two layers.

**Corollary (owner, 2026-11-19):**

> **ai全凭经验，没有精确，没有物理定律，但参考线精确，能计算，能有物理定律。**
> *AI is entirely experience-based — no precision, no physical laws. But reference lines are precise, computable, and can have physical laws.*

The two layers sharpen further — AI's "three have-nots" against the lines' "three haves":

- AI **has no precision and no physical laws**: empirical generation is statistical similarity —
  it can imitate a falling leaf, but it does not carry gravity, momentum, or conservation; nothing
  it produces is reproducible on its own;
- Reference lines **are precise, computable, and can carry physical laws**: the pure-function
  evaluation is the computation; the laws live in the document as relations — sim's Verlet
  integration, constraint relations, oscillate's periods — deterministic by construction;
- **Therefore: anything that needs a physical feel must be expressed through the line layer's
  physics** (sim / oscillate / constraint relations), never by AI-generated trajectories that
  merely *look* like physics — looking ≠ being;
- **The division lands as: AI chooses the law and sets the parameters (its empirical knowledge is
  used exactly there); the lines execute the law** — the Cascadeur pattern the survey already
  validated. AI's imprecision is spent where it is harmless (parameter choices, style); the
  motion itself comes out of the algebra and the laws.

## 7. Success Criteria

1. Users complete skeletal rigging and animation by intuition (draw lines/drag nodes/connect lines) plus natural language, with zero menu operations;
2. AI completes **all** operations through the command protocol (create lines, create relations, set keyframes, export), and the command stream replays reproducibly;
3. Large-scale scenes (on the order of a hundred thousand nodes) evaluate + render smoothly on the GPU; the CPU oracle agrees with the GPU output (determinism);
4. Once AI-generated capabilities are solidified, **offline (no-AI) playback/export** results match the online ones;
5. **Novice gates N1–N5** (established 2026-11-17 with the owner's session goal; specified in
   [vernacular.md](vernacular.md) §6): a user who has never used animation software turns a sketch
   into a first animation in ten minutes with zero professional terms (N1); any single part is
   fixable without redoing the rest (N2); **interactive playback works offline with no AI and no
   code** (N3 — the tap_jump demo, roadmap C7); determinism + undo cover every AI action (N4);
   the whole novice surface stays within the everyday-word budget (N5).

## 8. Open Decision Items (not to be written as settled facts)

| Item | Current status |
|---|---|
| Relation between mo2d and maohou | Leaning: an independent new-engine mainline that absorbs maohou's Moho format research but is not bound to its code; "mo2d" is the engine codename, the product brand is TBD |
| Tech stack | **Landed**: Rust; CPU reference path dependency-free, GPU path `wgpu` + `pollster` (owner-approved); see [architecture.md](architecture.md) §5 |
| Moho compatibility | A fully independent line-native format; .moho import listed only as a long-term option (the 84 tutorial projects can serve as an acceptance corpus) |
