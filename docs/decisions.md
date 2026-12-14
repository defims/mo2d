---
type: Reference
title: "Architecture Decision Register (D1–D17)"
description: The sole project-wide index of mo2d's frozen architecture decisions D1–D17, grouped by theme with each decision's landing status, including D14 (1D manifold truth + Bidirectional Lens view), D15 (2 structural binding components + 3 computational operators), D16 (orthogonal ECS components retiring three-level attribute fallback), and D17 (explicit lens_mask render argument).
tags: [decisions, architecture, registry, d1-d17, ecs, lens]
status: stable
generated: { by: zcode-agent/gemini-3.1-pro, at: 2026-12-14T04:04:21Z }
sources:
  - id: mvp-doc
    resource: /mvp.md
    title: "This bundle: Phase A MVP archive (former home of §8; decisions migrated out 2026-12-05)"
  - id: architecture-doc
    resource: /architecture.md
    title: "This bundle: architecture (§2.2.1 bootstrap ECS, §2.3 two-step Query ECS read channel)"
  - id: roadmap-doc
    resource: /roadmap.md
    title: "This bundle: roadmap (Phase C dependency lines; D11 dissolves Phase D)"
  - id: relations-doc
    resource: /relations.md
    title: "This bundle: relations (§1.0.1 line/shape split, §1.2 gesture timelines)"
  - id: 3d-doc
    resource: /3d-extension.md
    title: "This bundle: 3D extension (preemptive decisions; rotation representation)"
  - id: log-doc
    resource: /log.md
    title: "This bundle: change journal (owner decision sessions 2026-11-17 … 2026-12-05)"
---

**English** | [简体中文](decisions.zh-CN.md)

# Architecture Decision Register (D1–D17)

This document is the **single, project-wide index** of mo2d's frozen architecture decisions.
The D1–D13 list was migrated verbatim out of [mvp.md](mvp.md)'s former frozen-decision
section on 2026-12-05[^log-doc]:
`mvp.md` is now a closed Phase A milestone archive that carries no decisions, and future
decisions (including all Phase C ones) are appended here — never inside a phase brief.
Superseded wording, version history and owner decision sessions stay in
[log.md](log.md)[^log-doc]; the D13 sequencing is aligned with
[architecture.md](architecture.md) §2.3 and [roadmap.md](roadmap.md)[^architecture-doc][^roadmap-doc].

**Status legend**: ✅ **landed** — shipped in the engine and pinned by gates; 🚧 **refactor
pending** — design adopted, as-built engine still on the older shape; 📋 **design decided** —
decision in force, implementation not yet started.

## 0. Owner's verbatim statements (规范表述)

> 「交互事件其实也是时间线……点击事件的时间长短对应时间线的长短」

English gloss: "Interaction events are timelines too … the length of a click corresponds to
the length of a timeline." (owner design session 2026-11-17; basis of D10)[^log-doc]

> 「既然3d可以由2d表示和操控，那3d就不用单独支持，而是转为2d支持」

English gloss: "Since 3D can be represented and manipulated through 2D, 3D need not be
supported separately — it converts into 2D support." (owner 2026-11-18; basis of D11)[^log-doc]

## 1. Core model and time (D1 / D3 / D4 / D5 / D7)

| # | Decision | Status | Source |
|---|---|---|---|
| D1 | **Track = line** (nodes = keyframes: position = Tick, value = node-level attributes; interp = segment-level attributes); the track relation = a reference/sampling wire | ✅ landed (`a3_track_is_a_line`) | Owner asked "track as line or as relation — which is better" |
| D3 | Node position = **Vec3** (2D always z=0) | ✅ landed | 3D-extension resolution[^3d-doc] |
| D4 | Rotation: **format = Euler xyz per-component parameters** (normalized on write to (−π,π]); runtime = quaternion/matrix | 📋 design decided (preemptive format decision; rotation channels not yet in the engine) | Owner asked "quaternion or Vec3"[^3d-doc] |
| D5 | **3-node closed line = triangular face** (fill generalization) | ✅ landed (`a1_tentacle_render_frozen`, `a1_scene3d_static_frozen`) | 3D-extension resolution[^3d-doc] |
| D7 | Time = **raw Tick integers** (254,016,000,000/s) | ✅ landed (`a3_tick_time_model`) | file-format §2 |

## 2. Protocol, rendering and stage (D2 / D6 / D8 / D9)

| # | Decision | Status | Source |
|---|---|---|---|
| D2 | The command stream carries a **protocol version field**; supplement = add a new version, never change an old one | ✅ landed (v1 command protocol, `a4_*` gates) | P0-2 |
| D6 | The renderer **is 3D**: z-buffer/perspective/back-face culling/flat color with no lighting, 2D through the same pipeline | ✅ landed (`a1_scene3d_static_frozen`) | Owner decided to directly support basic 3D[^3d-doc] |
| D8 | Minimal stage pulled forward as A6, **five operations** — draw / drag / connect / scrub / **tap** (paused tap = selection for inspection; playing tap = reversible `event.fire`; `--no-save` = viewer-only player host; still zero buttons, zero panels) | ✅ landed (`a6_stage_five_operations_all_commands`, `a6_stage_undo_and_player_no_save_policy`) | Owner decided to pull B1 forward; the fifth operation came with C7 and pause-vs-play unification (roadmap)[^roadmap-doc] |
| D9 | Demo artifact includes a closed sucker (fill acceptance artifact) + a static z≠0 scene (3D acceptance artifact) | ✅ landed (tentacle + scene3d frozen artifacts) | P0-3 / D6 |

## 3. Architecture evolution (D10 / D11 / D12 / D13 / D14 / D15 / D16 / D17)

| # | Decision | Status | Source |
|---|---|---|---|
| D10 | **Interactive events are timelines**: the event stream reduces to an ordinary **reversible input control line** (v1: `Document.events`; `event.fire` is undoable and editable via `event.delete`/`event.clear`, so clearing the line resets interaction history without modal toggles); a gesture's phase edges (hover/press/release/leave) project at view time onto a **deterministic pure-projection step lane (`gesture/<target>`, im=3)** sharing the animation tick axis — not a stored line, no atomic dual-write, no reserved namespace; the gesture's duration = the pressed segment's length (`minHold`/`maxHold` press→release fold lookback). *Engine refactor pending: reversible events landed; collapsing `Document.events` + materialized `gesture/*` into ECS input manifold entities + pure-lens projection is pending* | 🚧 refactor pending (reversible events landed; v1 still serializes `Document.events` + C8 `gesture/*`) | Owner design session 2026-11-17 ("交互事件其实也是时间线……点击事件的时间长短对应时间线的长短" — see §0); respecified 2026-12-05 & 2026-12-08 (log)[^log-doc] |
| D11 | **3D is never supported separately — it converts into 2D support**: since 3D can be represented and manipulated through 2D (projection lines / apparent contours / turnarounds; parameter lines & drawings as commands; drag-on-projection resolved by the model), no 3D authoring or interaction surface is ever built — no 3D navigation, no work planes, no depth picking as 3D-native concepts, no lights/materials as engine features. The renderer stays 3D internally (D6 unchanged — occlusion and cameras stay correct for free); what was Phase D dissolves into small 2D-native slices (generation-relation lift/view; surface stamp; camera rig as lines; ray-snap manipulation) | ✅ landed as a boundary (no 3D authoring surface exists; Phase D dissolved; the 2D-native slices are roadmap items) | Owner 2026-11-18 ("既然3d可以由2d表示和操控，那3d就不用单独支持，而是转为2d支持" — see §0); dissolves roadmap Phase D[^roadmap-doc] |
| D12 | **Line/shape split — option A: paint lives on shapes**: a line is pure geometry; a shape is an independent entity (boundary reference + paint (fill + stroke) + zOrder); one curve with N shapes = one curve + a group of shapes (isomorphic to layers); a bare line's stroke is an implicit shape generated by the engine; node-level width/color belong to shape paint as well (owner, 2026-12-01). *Engine refactor pending* (the as-built MVP keeps line-level fill/stroke) | 🚧 refactor pending (`model.rs` still has line-level `fill_on`/`stroke_on`) | Owner chose option A, 2026-11-24 ([relations.md](relations.md) §1.0.1)[^relations-doc] |
| D13 | **Bootstrap via the flecs pattern; lines are the visualization of entities**: engine bookkeeping (relation-type registry, validator rules, fill-kind registry, capability registry) lives as entities + components in the ECS world; the native seed (Tick clock, SoA storage, eval core, command dispatch, rasterizer) never self-hosts. **Persistence, mutability & visibility boundary (2026-12-05; refined 2026-12-13)**: built-in `mo2d/*` core entities are created deterministically at world creation by the native seed, are **read-only** (execution stays in native Rust so metadata never drifts from behavior), **hidden by default** on the stage, and are never written into the user's `.mo2d`; user/AI extensions are mutable and persist with the document; both live in one queryable ECS world (Query ECS). *Design only — not implemented*. **Sequencing (aligned with architecture §2.3 and roadmap)**: the read channel lands in two steps **before C1** — first add MCP read-only document queries on the v1 model (entities / lines / relations / node state), closing the AI read–modify–view loop; then, with the ECS and the bootstrapped registry, upgrade to the full `Query ECS` (including metadata entities), i.e. the complete form of the C1 prerequisite | 📋 design decided (not implemented; two-step read channel is a C1 prerequisite, not a C1 follow-up) | Owner adopted, 2026-12-01 ([architecture.md](architecture.md) §2.2.1)[^architecture-doc]; persistence boundary 2026-12-05; read-only/visibility boundary 2026-12-13; sequencing per §2.3 / roadmap[^roadmap-doc] |
| D14 | **Relieve "line" ontological overload — 1D manifold in truth, Bidirectional Lens in view**: in the truth layer, abolish the ontological split between "geometry line" and "control line" entity classes — all ordered knot-sequence data is a single **1D manifold component (`LineCore` / `Manifold`)**; former "control lines" (transform boxes, gradient bars, camera boxes, tracks, input event streams) are ordinary 1D manifold entities read as relation inputs and carrying no `RenderBind`/`Shape` paint by default. In the view/interaction layer, all derived 2D inspection/editing visuals (0D ports & toggles, 1D sliders/order lines, 2D color/vector discs, label capsules, directed wires, gesture phase lanes, sample/prototype visuals) unify under **Bidirectional Lenses (Lens)** — an editor/stage projection protocol over entity components, not a third class of "line" ([line-projection.md](line-projection.md) §1–§2) | 📋 design decided (v1 engine still uses flat `Line` with semantic tags; unified in v1 → v2/ECS migration) | Owner adopted first-principles simplification, 2026-12-14 (log)[^log-doc] |
| D15 | **Separate 2 structural binding components from 3 computational operators**: compress the 16+ domain-named relations along their true first-principles axis instead of calling everything a "relation/function": **2 structural binding components** (data/organization, no per-tick numeric solving, outside the DAG scheduler): **`Group`** (absorbs `layer` + `group` + `ownership`) and **`RenderBind`** (absorbs `shape` + `external-ref`); and **3 pure computational operators** (entering the DAG/evaluation scheduler with declared read/write 3-tuples): **`Map`** (stateless pure function `PureFn(inputs) → target`: absorbs `track` + `oscillate` + `propagate` + `gradient` + `derive` + 1D paint profiles + C1 custom operators), **`Solve`** (intra-step geometric fixed-point projection: absorbs `bind` + `constraint`), and **`Fold`** (inter-step causal state stepping `Σ_{t+1} = Step(Σ_t, dt, event)`: absorbs `simulate` + `particles` + `respond`). Shared anchors are structural incidence (multiple entities referencing the same `Anchor` ID), not a separate operator ([relations.md](relations.md) §1) | 📋 design decided (v1 engine keeps concrete relation-type spellings; v2/ECS unifies onto 2 structural components + 3 operators with deterministic v1 → v2 migration) | Owner adopted first-principles simplification, 2026-12-14; refined same day to separate structural components from computational operators (log)[^log-doc] |
| D16 | **Retire the three-level attribute fallback model → orthogonal ECS components**: in the target ECS architecture, abolish the legacy "line-level default → node-level interpolated override → segment-level direct state" fallback cascade. `LineCore` stores **pure geometry only** (`knots(u, pos, handleIn, handleOut, anchor?)` + `segs(segType, visible, interp?)`) with no paint defaults or per-node paint overrides; variable stroke width and color live on `RenderBind` paint as constants or 1D `Map` paint profiles (`widthProfile: u ↦ width`, `colorProfile: u ↦ rgb(a)`), cleanly decoupled from curve topology ([line-model.md](line-model.md) §1) | 📋 design decided (v1 `model.rs` keeps legacy `width`/`color`/`pressure` fallback during v1 → v2/ECS migration) | Owner adopted first-principles simplification, 2026-12-14 (log)[^log-doc] |
| D17 | **Explicit `lens_mask` view parameter (`Frame = Render(doc, tick, camera, lens_mask)`)**: preserve zero hidden engine-internal session state while decoupling on-demand inspection from final output. `lens_mask` is an explicit pure render argument alongside `tick` and `camera`: **`lens_mask = None`** (default export/player) renders document geometry plus any **explicit document controls** the user intentionally keeps visible on stage (clean export & frozen gates); **`lens_mask = Inspect(...)`** projects transient 0D ports, 1D sliders/order lines, 2D discs, operator wires, and `gesture/*` phase lanes on demand **without mutating the document, polluting the undo stack, or leaking into exports** ([line-projection.md](line-projection.md) §4) | 📋 design decided (v1 stage/CLI renderers do not yet expose `lens_mask`) | Owner adopted first-principles simplification, 2026-12-14 (log)[^log-doc] |

## 4. Reading pointers

- Decisions are numbered D1–D17 and never renumbered; a supplement is a new decision, never
  an edit of an old one (D2). This register is the only place decisions are listed;
  [mvp.md](mvp.md) (Phase A archive), [roadmap.md](roadmap.md) (phase planning) and
  [architecture.md](architecture.md) (design detail) link here instead of restating them[^mvp-doc].
- The two-step Query ECS landing and its C1-prerequisite ordering:
  [architecture.md](architecture.md) §2.3, [roadmap.md](roadmap.md) Phase C dependency
  lines, [ai-interaction.md](ai-interaction.md) §4.1[^architecture-doc][^roadmap-doc].
- Historical wording (including the superseded C1 sequencing claims) is archived
  in [log.md](log.md)[^log-doc]; this body states only the current truth.

[^mvp-doc]: This bundle: mvp.md — Phase A MVP archive, former home of §8.
[^architecture-doc]: This bundle: architecture.md — §2.2.1 bootstrap ECS, §2.3 two-step Query ECS.
[^roadmap-doc]: This bundle: roadmap.md — Phase C dependencies, D11 dissolves Phase D.
[^relations-doc]: This bundle: relations.md — §1.0.1 line/shape split, §1.2 gesture timelines.
[^3d-doc]: This bundle: 3d-extension.md — preemptive decisions, rotation representation.
[^log-doc]: This bundle: log.md — owner decision sessions and superseded wording.
