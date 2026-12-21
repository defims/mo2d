---
type: Task Brief
title: "Phase A (MVP) — Completed Milestone Archive: Tentacle + Static 3D Scene"
description: Closed Phase A milestone record — six deliverables A1–A6, eight achieved completion criteria with their test gates, the boundaries and trade-offs of the time, and pointers to the decision register (decisions.md) and roadmap; no longer carries Phase C or future decisions.
tags: [mvp, phase-a, archive, milestones, decisions]
status: deprecated
generated: { by: zcode-agent/tc-code-latest, at: 2026-12-05T15:42:52Z }
sources:
  - id: decisions-doc
    resource: /decisions.md
    title: "This bundle: architecture decision register D1–D13 (the sole decision index)"
  - id: roadmap-doc
    resource: /roadmap.md
    title: "This bundle: roadmap (Phase B/C evolution; two-step Query ECS landing)"
  - id: architecture-doc
    resource: /architecture.md
    title: "This bundle: architecture (§2.2.1 bootstrap ECS; §2.3 read-only Query ECS channel)"
  - id: log-doc
    resource: /log.md
    title: "This bundle: change journal (Phase A implementation, gated acceptance, issue and risk history)"
---

**English** *(archived primary — Chinese twin retired to reduce archive maintenance overhead)*

# Phase A (MVP) — Completed Milestone Archive

> **Complete and archived.** Closed record of Phase A: one animated 2D tentacle and one static
> z≠0 3D scene, built end to end through the command protocol; AI and hand are two isomorphic
> command channels, the engine is deterministic and plays offline. All six gated steps and all
> eight completion criteria were achieved (47 green tests at the time; hashes frozen in
> `demo/frozen.json`[^log-doc]). **This file no longer carries Phase C or future decisions**:
> those live in [decisions.md](decisions.md)[^decisions-doc] and [roadmap.md](roadmap.md)[^roadmap-doc].

## 1. MVP scope and deliverables (A1–A6)

Six pieces in scope: a 3D-ready line kernel (headless offscreen), the relation hot path
(node sharing / bind / track), raw Tick time, command protocol + validator, format + export,
minimal stage; every step was driven by the command stream from A1 on. All out, then and now:
bitmap mesh, simulation, gradients, custom relations, brush library, importers,
multi-layer/groups, BLOB area, project-directory layout, collaboration.

| Step | Deliverable | Acceptance gate (✅ achieved) | Test gate |
|---|---|---|---|
| A1 | Line kernel + 3D-ready offscreen rendering | Command stream builds the variable-width tentacle and z≠0 triangular faces/wireframes; render hash frozen | `gate_a1.rs` (4) |
| A2 | Node sharing + skeleton + bind | Polyline skeleton drives deformation; unbound negative control unchanged | `gate_a2.rs` (4) |
| A3 | Tracks + Tick + playback | Ascending keyframe Ticks; Linear/Bezier switchable; loop frame-reproducible | `gate_a3.rs` (5) |
| A4 | Command protocol + MCP + validator | A1–A3 replayed; AI rebuilds from scratch via three MCP commands; schema rejects bad documents | `gate_a4.rs` (5) |
| A5 | Format + export + offline closed loop | Round-trip byte-equality; playback/export frame-identical with the AI session closed | `gate_a5.rs` (4) |
| A6 | Minimal stage | Five operations (draw / drag / connect / play / tap), zero controls; hand and AI command streams isomorphic | `gate_a6.rs` (2) |

## 2. Definition of Done (eight items — all achieved)

| # | Criterion | Status | Corresponding test gate |
|---|---|---|---|
| 1 | **AI compiles**: AI builds and exports the tentacle from scratch via MCP; the pseudo-AI prerecorded stream is the mandatory floor | ✅ achieved | `a4_mcp_builds_tentacle_from_zero`, `a4_recorded_streams_replay_to_frozen_bytes` |
| 2 | **Byte-level reproduction**: replay → save → byte-identical document (protocol version keeps old streams replayable) | ✅ achieved | `a4_recorded_streams_replay_to_frozen_bytes`, `a4_determinism_gate` |
| 3 | **Offline consistency** (capability as data): with no AI session, open/playback/export is frame-identical | ✅ achieved | `a5_export_manifest_matches_online` |
| 4 | **Persistence**: round-trip byte-equality; unknown keys passed through | ✅ achieved | `a5_round_trip_byte_equal`, `a5_unknown_keys_pass_through` |
| 5 | **Evaluation throughput**: 10k-node synthetic document, single-frame evaluation < 16ms (CPU) | ✅ achieved — **surpassed by Phase B**: the 100k-node gate measured ~4.8ms debug median, and the owner-approved wgpu path reached 4.17ms median at 100k@60fps[^roadmap-doc] | `throughput_10k_nodes_under_16ms`, `throughput_100k_eval_under_16ms`, `gate_b1gpu.rs` |
| 6 | **Validator on duty**: schema rejects bad documents; determinism gate blocks non-deterministic output | ✅ achieved | `a4_schema_rejects_bad_documents`, `a4_stream_rejection`, `a4_determinism_gate` |
| 7 | **Direct-manipulation equivalence** (A6): hand-built tentacle command stream is isomorphic to the AI path's | ✅ achieved | `a6_hand_and_ai_paths_isomorphic`, `a6_stage_five_operations_all_commands` |
| 8 | **3D special-case verification** (A1): static z≠0 scene buildable and renderable, hash frozen | ✅ achieved | `a1_scene3d_static_frozen`, `a1_render_deterministic` |

## 3. Key boundaries and trade-offs of the time

- **One-way command flow only**: the MVP verified commands going *into* the engine
  (apply/list/screenshot) and same-path replay. It contained **no AI read-only query**:
  `Query ECS` is a later two-step landing — first MCP read-only document queries on the v1
  model, then the full ECS world (including bootstrap metadata entities), as a C1 prerequisite
  ([architecture.md](architecture.md) §2.3, [ai-interaction.md](ai-interaction.md) §4.1)[^architecture-doc].
- **No D12/ECS yet**: the as-built truth layer is the v1 flat model `lines` + `relations`
  (line-level `fill_on`/`stroke_on`). The line/shape split (D12) and the bootstrapped ECS
  single truth layer (D13) are design decisions with a pending engine refactor — see the
  [decision register](decisions.md)[^decisions-doc].
- **3D**: never supported separately — it converts into 2D support (D11); the renderer stays
  3D internally (D6), while lights/materials/3D navigation/work planes/depth picking/glTF become
  2D-native slices or are dropped; 3D authoring/interaction surfaces are never built.
- **CPU oracle first**: single-track CPU evaluation, no GPU (Phase B later landed the wgpu
  accelerator with owner approval); Linear/Bezier (im 0/9) with step (im=3) arriving in C7;
  single-bone projected-distance bind; full recomputation instead of invalidation (deferred to B1).
- **Five operations, zero controls**: whatever was missing, the AI emitted commands — no
  controls were added to the viewport. Three MCP commands to start; supplement = add a new
  version, never change an old one (D2). Cross-path command normalization was a declared boundary.

The planning-phase status tables and version evolution (v2→v5) were retired from this
body; all of that history is archived in [log.md](log.md)[^log-doc].

## 4. Decisions and subsequent evolution pointers

- **Frozen decisions D1–D13**: [decisions.md](decisions.md) is the sole project-wide decision
  index (grouped by theme, each with its landing status); this file only records Phase A,
  and every D-number mentioned in its body defers to that index[^decisions-doc].
- **Phase B/C and later**: [roadmap.md](roadmap.md) — Phase B fully landed (including the
  100k-node GPU path); Phase C slices continue; the read channel lands in two steps before C1[^roadmap-doc].
- **ECS truth layer / query channel / history**: [architecture.md](architecture.md) §2.2.1/§2.3,
  [ai-interaction.md](ai-interaction.md) §4.1, [log.md](log.md)[^architecture-doc][^log-doc].

[^decisions-doc]: This bundle: decisions.md — architecture decision register D1–D13.
[^roadmap-doc]: This bundle: roadmap.md — Phase B/C evolution and two-step Query ECS landing.
[^architecture-doc]: This bundle: architecture.md — §2.2.1 bootstrap ECS, §2.3 Query ECS read channel.
[^log-doc]: This bundle: log.md — Phase A implementation, gated acceptance, issue and risk history.
