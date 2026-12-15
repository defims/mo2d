---
type: Design Document
title: "AI-Native Interaction: The Stage Is the Interface"
description: The mo2d interaction model — two first-class users (human stage, AI protocol); display equals edit (multiple clients of one rendering core); dual channels (direct manipulation + natural language); controls are lines (temporary controls generated on demand by AI); every operation is a command (JSON command stream + MCP with apply/list/screenshot + first-class Query ECS read); unified undo/history.
tags: [ai-native, interaction, command-protocol, mcp, display-equals-edit, events, d32, d34]
status: draft
generated: { by: zcode-agent/gemini-3.1-pro, at: "2026-12-15T06:15:32Z" }
sources:
  - id: mcp-spec
    resource: https://modelcontextprotocol.io
    title: "Model Context Protocol(官方规范)——MCP server 模式"
  - id: line-model-doc
    resource: /line-model.md
    title: "本 bundle:万物皆线"
  - id: relations-doc
    resource: /relations.md
    title: "本 bundle:关系即函数"
---

**English** | [简体中文](ai-interaction.zh-CN.md)

# AI-Native Interaction: The Stage Is the Interface

The owner's starting point: **有了 AI,不仅 GUI 控件等几乎就不怎么需要了,可以交给用户自定义,也就不大需要标准的工具栏、菜单栏等控件,用户直接在舞台定义线及线间的联动关系即可。**

*(With AI, GUI controls and the like become almost unnecessary — they can be left for users to customize — so there is little need for a standard toolbar, menu bar, or other such controls; users simply define lines and the linkage relations between them directly on the stage.)*

## 1. Position

- **No built-in standard toolbar/menu/properties panel**. The interface = the stage (the world of lines) + the command protocol (the agent's interface);
- GUI is demoted from "product" to "**generatable view**": any control can be generated on demand by AI and discarded after use;
- Users do not learn controls; they learn **the domain itself** — drawing a line, connecting a relation; this is closer
  to the heart of animation than memorizing which panel hides under which menu;
- **Default entry = a guided starter project & examples**: instead of greeting the user with an empty canvas, mo2d opens a
  live interactive starter `.mo2d` project (draggable lines, ports, value lenses, everyday-word labels) — onboarding is itself
  an ordinary `.mo2d` document with zero modal tutorial chrome ([vernacular.md](vernacular.md) §3).

## 1.5 Display equals edit (established by the owner, 2026-11-11)

The technical implication of "GUI no longer matters": **there is no editor/player distinction** —

- The stage, headless export, AI sessions, and future web pages are all **clients of the same rendering core**,
  rendering the same document;
- Editing = commands change the document; display = the same pipeline renders the same document — there is no pair of
  representations, "edit-mode model" vs "playback-mode model" (a viewer-only player host simply runs with disk
  persistence disabled, `--no-save`, keeping one truth and one evaluation pipeline);
- **Overlays** (node handles, selection highlights, connection indicators, value lenses) **are
  Bidirectional Lenses too** (the same 0D/1D/2D primitives as §3 controls-are-lines), gated by
  the explicit pure render argument `lens_mask` (`Frame = Render(doc, tick, camera, lens_mask)`,
  D17/D29/D32): `lens_mask = None` renders document geometry plus explicit document controls cleanly for
  export/playback, while `lens_mask = Inspect(...)` projects transient inspection lenses through
  the single primitive pipeline without mutating the document or undo stack, and interaction
  dispatches ordinary L4 `Command`s directly with zero write-back `Map` (§5, [line-projection.md](line-projection.md) §2.1, §4);
- Corollary: **the view of any frame is faithful** — SVG can serve as a per-frame view/exchange format
  (the engineering source of truth remains .mo2d; see [file-format.md](file-format.md) §4 Three-layer format architecture).

## 2. Dual-channel interaction

| Channel | Operations | Examples |
|---|---|---|
| **Direct manipulation** | draw lines, drag nodes, connect lines to build relations, drag the box to transform | draw a polyline beside a tentacle's body, then drag the body's nodes onto the polyline to complete the binding |
| **Natural language** | state intent → AI translates it into a command sequence | "make the tentacle sway following the cursor" → AI builds propagate/simulate relations and sets keyframes |

The two channels are equivalent: every action done by hand is also a command (see §4), and every sentence said to the AI also lands on the same command stream.

**Novice form of the dual channels (established 2026-11-17)**: the equivalence holds *also for users
with zero vocabulary* — the language channel accepts only everyday words (the dictionary in
[vernacular.md](vernacular.md) §2; professional terms are never required), and the hand channel is
direct manipulation. Both land on the same command stream, so the novice path and the AI path stay
isomorphic (A6's gate, generalized).

## 3. Controls are lines

Temporary controls **are themselves lines**, generated on demand by AI and discarded after use — no control framework needed:

| Control | Line form |
|---|---|
| Slider | a track line + a short cursor line (the cursor's position = the value; the cursor is a node on the track line) |
| Color-picker gradient bar | a gradient control bar (color stops = nodes) |
| Transform box | a 4-node closed box line |
| Playback controls | a time base line + a short playhead line |

[Inference] Controls and content are isomorphic — the natural extension of "everything is visualizable" to the interaction layer:
if you can draw points, lines and shapes, you can make a control; AI generating a control = AI drawing native 2D primitives.
Every drivable attribute exposes a unified **0D port** for relation wires and expands into a **1D track line** when keyframed,
while its static value lens matches its data dimension (0D toggle / 1D slider & order line / 2D color or vector disc shape / compact label capsule)
([line-projection.md](line-projection.md) §2).

## 4. Every operation is a command

- **Command protocol**: the engine's single entry point is commands (a JSON command stream); create/delete lines,
  modify nodes, build relations, set keyframes, play, export — all are commands;
- **Replayable**: the command stream is the history — undo = inverse commands, collaboration = command-stream merging,
  AI context = command-stream summaries;
- **MCP server mode**: the engine exposes commands as an MCP server (per the MCP specification[^mcp-spec],
  the same engineering practice as vectorcraft/maohou); AI hosts (zcode etc.) perform all operations over MCP;
- **Determinism**: same document + same command stream → same result (verified by the CPU oracle);
- **Events are reversible commands on an input control line (C7/C8)**: interactions enter the same
  command stream as reversible `event.fire` commands (target ECS/v2: nodes on an input control line,
  editable/clearable via `event.delete` / `event.clear` — clearing the line resets interaction
  history with no modal record toggle or reset button; [relations.md](relations.md) §1.2,
  architecture §3.3). On the stage (D8, zero buttons/panels), tap splits naturally by playhead
  motion: paused tap selects for inspection, playing tap fires `event.fire`. **Each
  gesture's phase edges project as a deterministic pure view** — a read-only reference lane on the
  time axis (`gesture/<target>`, step im=3) derived from the input event stream, never dual-written.

### 4.1 Query ECS — the AI's first-class read channel

`apply` / `list` / `screenshot` are write- and render-side. A first-class AI user also needs a
first-class **read** side: direct **Query ECS** over the live world — by entity, by component, by
operator — unifying document entities with the **virtual static-schema `mo2d/*` metadata view**
(component schemas, operator registry, validator rules, fill kinds; D19). This is the exact peer
of the human's 2D stage view: both users read the same world through their native interface, and
neither is a second truth. Nothing extra is stored — queries read the truth the render pipeline
reads plus compile-time Rust schemas ([architecture.md](architecture.md) §2.3). The read channel
lands **before C1 in two steps**: near-term read-only MCP document queries on the v1 model, then
full Query ECS with ECS + the static-schema virtual registry as C1's prerequisite.

## 5. Single truth, explicit `lens_mask` & host-process tooling (no hidden session state)

Per [line-projection.md](line-projection.md) §4 and [line-model.md](line-model.md) §4, there is **no hidden engine-internal session state**:

- **Document truth** (persisted & rendered when `lens_mask = None`): entities, orthogonal components, computational operators, parameters, payloads, and any explicit document controls the user keeps visible on stage;
- **Explicit render arguments** (pure, non-mutating): `tick`, `camera`, and `lens_mask` (`Inspect(...)` projects transient Bidirectional Lenses on demand without touching document truth or undo history, D17);
- **Host-process tooling** (outside the engine): OS clipboard, undo/redo stack, decode/eval caches, AI conversation context, and `--no-save` disk-persistence policy are managed by the host process and are not a second state layer inside the engine.

## 6. Security and permissions

All `Map` operator bodies (standard-library templates such as `bind`/`transformBox`/`track`/`oscillate`/`gradient`/`share` and user/AI C1 custom `Map` operators alike) are **capability-free Pure Expr ASTs** (D20/D34 — zero pointers, zero IO,
zero unbounded loops), so safety is guaranteed by syntax with no secondary Wasm sandbox. Real-world
side effects are emitted strictly as pure-data **`Effects[]`** intents (D21) and executed only by an
external **Host Effect Handler** under the host's explicit capability whitelist. AI-generated command
streams remain previewable (diff) before being applied.

## 7. Open Questions

- [ ] The first-version command table of the command protocol (with [mvp.md](mvp.md) §1, the six-piece scope, as the minimal set);
- [ ] The control-to-command binding syntax for controls-are-lines;
- [ ] The preferred form of the AI host (local MCP / cloud).
