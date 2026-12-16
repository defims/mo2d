---
type: Design Document
title: "AI-Native Interaction: The Stage Is the Interface"
description: The mo2d interaction model — two first-class users (human stage, AI protocol); display equals edit (multiple clients of one rendering core); dual channels (direct manipulation + natural language, with D40/D43/D46 Bidirectional Lens semantic invariance guaranteeing human stage lenses survive arbitrary AI `PureExpr` rewrites & D23 multi-source compositions, resolving strictly the finite canonical affine normal form `sample` / `a * sample + b` via L4 inversion and locking anything outside it as Read-Only + Jump Wire(s)); controls are lines (temporary controls generated on demand by AI); every operation is a command (JSON command stream + L4 stateless declarative semantic macros under D38/D39 expanding deterministically to atomic `tx` + separated reversible `EventLog` + MCP with apply/list/screenshot + first-class Query ECS read incl. `mo2d/macro/*` & `mo2d/operator/Gen`); unified undo/history.
tags: [ai-native, interaction, command-protocol, mcp, display-equals-edit, events, d32, d36, d38, d39, d40, d41, d42, d43, d44, d45, d46]
status: draft
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-16T07:32:19Z" }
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

**Human-AI co-editing semantic invariance (D40 / D43 / D46)**: when AI rewrites a `Map { target, expr: PureExpr }` with arbitrary algebraically equivalent outer arithmetic (`k * sample(track, tick) + offset`) or D23 multi-source compositions (`sample(track_a, tick) + oscillate_b`), human stage controls never break or disappear — Bidirectional Lenses project directly from `PureExpr`'s static Read-Set & `Sample`/`BoxXform`/`LbsDeform` intrinsic references rather than fragile outer-AST templates. Under **D43 / D46**, after L1 lossless algebraic canonicalization & constant folding, L4 inverse write-back freezes non-writable subexpressions at current `tick` and matches **strictly a finite canonical affine structural normal form** over a single writable `Sample { manifold_id: M, u_expr }` (`|a| > ε`): only `sample(M, u)` or top-level `a * sample(M, u) + b` / `sample(M, u) * a + b` (plus scalar negation/division canonicalized into `a`), where `a` and `b` syntactically contain zero other writable `Sample` nodes — computing exact $s' = (y' - b)/a$ and emitting `knot.upsert` with zero numerical drift. Anything outside this finite normal form (unexpanded distributive factoring, repeated `sample(M, u)`, composition, nonlinear, $|a| \le \varepsilon$, or multi-source coupling) deterministically locks as **Read-Only + Jump Wire(s)** pointing directly to every upstream source track's always-visible lens (D43/D46 retire Dual-Number Local-Jacobian stepping, `Active / Primary Source Pinning`, and unbounded CAS growth).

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
- **Events are reversible commands in a separated `EventLog` (C7/C8/D42)**: interactions enter the same
  command stream as reversible `event.fire` commands appended to the dedicated `(tick, seq, Event)` **`EventLog`** input stream (D42, no longer stored inside `LineCore` — clearing via `event.delete` / `event.clear` resets interaction
  history with no modal record toggle or reset button; [relations.md](relations.md) §1.2,
  architecture §3.3). On the stage (D8, zero buttons/panels), tap splits naturally by playhead
  motion: paused tap selects for inspection, playing tap fires `event.fire`. **Each
  gesture's phase edges project as a deterministic pure view** — a read-only reference lane on the
  time axis (`gesture/<target>`, step im=3) derived from `EventLog`, never dual-written.

### 4.1 Query ECS — the AI's first-class read channel

`apply` / `list` / `screenshot` are write- and render-side. A first-class AI user also needs a
first-class **read** side: direct **Query ECS** over the live world — by entity, by component, by
operator — unifying document entities with the **virtual static-schema `mo2d/*` metadata view**
(component schemas, operator registry incl. `mo2d/operator/Gen` exposing the closed 3-variant
`GenKernel` schemas & AOT `GenCapMask` static-linking tags, validator rules, fill kinds, and
`mo2d/macro/*` L4 macro schemas & expansion contracts; D19/D38/D39). This is the exact peer
of the human's 2D stage view: both users read the same world through their native interface, and
neither is a second truth. Nothing extra is stored — queries read the truth the render pipeline
reads plus compile-time Rust schemas ([architecture.md](architecture.md) §2.3). The read channel
lands **before C1 in two steps**: near-term read-only MCP document queries on the v1 model, then
full Query ECS with ECS + the static-schema virtual registry as C1's prerequisite.

### 4.2 L4 Declarative Stateless Semantic Macros (D38)

To let both human compound stage gestures and AI intent calls create multi-component rigs, framed
containers, timed tracks, and interactive state machines in one shot **without growing the kernel or
creating opaque presets**, **D38** establishes L4 semantic macros as strictly **stateless,
expand-only compile-time pure functions**:

1. **Expand-only, zero truth footprint**: `Macro(intent_args, read_only_snapshot) -> tx { intent, cmds: [Atomic_L1_Cmds] }`
   expands deterministically into atomic L1 commands and **vanishes before L1**. L1 (`LineCore` /
   `RenderNode` / `Paint`), L2 (`Map` / `Gen` / `Solve` / `Fold`), L3 rendering, AOT backends
   (`--target svg / wgsl / wasm`), and `.mo2d` files contain **zero** macro entities, macro
   components, or hidden macro tags. Every invocation wraps one atomic `tx` (all-or-nothing
   validation, single Undo/Redo step), derives auxiliary `EntityId`s deterministically from an
   explicit root (`<root_id>/box`, `<root_id>/bg`, `<target_id>/track_<field>` per C5, zero
   randomness), and preserves 100% hand-vs-AI command-stream isomorphism (A6/D8/D32) because human
   stage compound tools call the exact same L4 expander.
2. **Four minimal orthogonal macro families (scoped by AI error-prone invariants)**: macros exist
   only where one intent spans `≥ 3` entity/component wirings or involves LLM-error-prone trig
   geometry, big-integer `u = k * 2^32`, or `Tick` (`254,016,000,000 / s`) math:
   - `macro.draw_shape` / `macro.framed_scope`: owns parametric basic shapes (4-segment kappa
     circles/ellipses, 4/8-knot rects/rounded rects, regular polygons, stars, grids; strictly
     evicted from `Gen` under D39) and framed containers — fixed-point `u` knots & Bézier geometry
     expanding directly into knot-addressable native D28/D34 `LineCore + Paint + RenderNode`
     (optionally wired with `Map { target, expr: PureExpr }` for dynamic dimensions, enabling
     immediate single-knot edits with zero bake step & `Map` SIMD/WGSL parallelism) or `Scope { children: [bg, ...] }` +
     4-pt `curr_box` `LineCore` + one `Map { target: (scope_id, RenderNode, transform), expr: box_xform(rest_box, curr_box) }` (D41);
   - `macro.rig_chain`: polar `(root_pos, [(len, angle_deg, limits?)])` → Cartesian `LineCore` +
     `Solve(constraint)` + `Map(lbs_deform { rest_bones, curr_bones, falloff, pos })` (D42: weights computed deterministically from `falloff`, retiring phantom `weights: EntityId`);
   - `macro.animate` / `macro.oscillate` / `macro.propagate`: seconds/beats → D7 `Tick`,
     vernacular feel words (`bounce`/`crisp`/`heavy`, etc.) → `CubicBezier`, `Manifold<Time, T>` +
     `Map { target, expr }` (supporting explicit `Add | Lerp` single-writer merge under D23);
   - `macro.on_interact`: `trigger(tap|hold|overlap) + guard + motion_keys + effect` →
     `FoldKernel::Discrete` + left-limit guard + local relative `tick - entered_at` track + pure-data
     `Effects[]` (D35).
3. **D19 self-description, idempotent reconciliation & transparent receipts**: static macro parameter
   schemas and expansion contracts live read-only under `Query ECS` `mo2d/macro/*` (D19); repeated
   calls reconcile via **Upsert-by-deterministic-ID** (macro owns topology/wiring, while user or
   subsequent edits keep values intact without destructive delete-recreate); and MCP `apply` returns
   the expanded `tx` summary plus the deterministic derived `EntityId` map (e.g. `{ scope, box, bg }`)
   so follow-up edits target individual native primitives directly — while under **D40 / D43 / D46**, L1 runs a
   lossless algebraic canonicalization pass on `PureExpr` and Bidirectional Lenses project
   source-manifold timeline, transform-box (`BoxXform`), and skeleton (`LbsDeform`) widgets directly
   from `PureExpr`'s static Read-Set & intrinsic references (with L4 inverse write-back strictly matching the finite canonical affine normal form `sample(M, u)` or `a * sample(M, u) + b`, `|a| > ε` → $s' = (y' - b)/a$ and locking everything outside it as Read-Only + Jump Wire(s) so L1/L4 never grows into a CAS), never depending on fragile outer-AST templates
   ([kernel-spec.md](kernel-spec.md) §3.1, [line-projection.md](line-projection.md) §2.1).

## 5. Single truth, explicit `lens_mask` & host-process tooling (no hidden session state)

Per [line-projection.md](line-projection.md) §4 and [line-model.md](line-model.md) §4, there is **no hidden engine-internal session state**:

- **Document truth** (persisted & rendered when `lens_mask = None`): entities, orthogonal components, computational operators, parameters, payloads, and any explicit document controls the user keeps visible on stage;
- **Explicit render arguments** (pure, non-mutating): `tick`, `camera`, and `lens_mask` (`Inspect(...)` projects transient Bidirectional Lenses on demand without touching document truth or undo history, D17);
- **Host-process tooling** (outside the engine): OS clipboard, undo/redo stack, decode/eval caches, AI conversation context, and `--no-save` disk-persistence policy are managed by the host process and are not a second state layer inside the engine.

## 6. Security and permissions

Every `Map` operator body (authored directly or expanded deterministically from L4 macros) is a
**capability-free `PureExpr`** (D20/D36 — zero pointers, zero IO, zero unbounded loops, zero
predefined-enum vs. custom-AST split), so safety is guaranteed by syntax with no secondary Wasm sandbox. Real-world
side effects are emitted strictly as pure-data **`Effects[]`** intents (D21) and executed only by an
external **Host Effect Handler** under the host's explicit capability whitelist. AI-generated command
streams remain previewable (diff) before being applied.

## 7. Open Questions

- [ ] The first-version command table of the command protocol (with [mvp.md](mvp.md) §1, the six-piece scope, as the minimal set);
- [ ] The control-to-command binding syntax for controls-are-lines;
- [ ] The preferred form of the AI host (local MCP / cloud).
