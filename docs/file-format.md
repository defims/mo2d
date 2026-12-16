---
type: Design Document
title: "File Format: Design Recommendations and References"
description: Design of the mo2d native format — three-layer format architecture (.mo2d single-file deliverable package = delivery equals project / optional project-directory (unpacked) form / SVG frame view), trailing BLOB area, Tick integer time, byte-level determinism, extension namespaces, JSON Schema validation and version-migration discipline; v1 (landed flat lines + relations envelope) vs the target v2 (ECS entities/components with D34/D41 `"transform"` + `"kind"` / `"paint"` discriminants on `RenderNode`, D36/D41/D42/D44 single `PureExpr` `Map` + `Paint` L3 normalized-`[0, 1]` profile refs & `FillSource::Gradient { kind, axis, ramp }` + rest-coord `Media` UV, D42/D44 purified `LineCore` with `CurveKernel`/`ChannelKernel` & separated `EventLog`, D45 `Solve.targets`, and D40/D43/D46 lossless canonicalization) with a deterministic MIGRATIONS upgrade and permanent v1 readability; the reference table covers glTF 2.0/vectorcraft/maop/Moho/Lottie/OpenRaster/AniCraft/USD/Collada, each annotated with what to take and what to avoid.
tags: [file-format, storage, reference, gltf, ticks, svg-view, d25, d26, d27, d30, d34, d36, d41, d42, d43, d44, d45]
status: draft
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-16T07:32:19Z" }
sources:
  - id: gltf
    resource: https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html
    title: "glTF 2.0 规范(Khronos)——asset.version/扩展机制/JSON+BIN 分离/官方校验器"
  - id: vc-format
    resource: /architecture.md
    title: "本 bundle:架构草案(版本化格式/原子写等工程范式的仓库内汇总,仅事实)"
  - id: maop-spec
    resource: /moho-mapping.md
    title: "本 bundle:Moho/maop 外部格式事实的仓库内汇总(Tick 时间模型等,仅事实)"
  - id: mohoproj-format
    resource: /moho-mapping.md
    title: "本 bundle:Moho 格式事实汇总(字段名/默认值/通道码——事实不受版权保护)"
  - id: lottie
    resource: https://lottie.github.io/lottie-spec/
    title: "Lottie(JSON 动画互换格式)——关键帧 JSON 编码的工业对照"
  - id: ora
    resource: https://www.openraster.org/
    title: "OpenRaster(ORA)——ZIP 容器纪律(mimetype 首条未压缩/合成预览/层文件)"
  - id: anicraft
    resource: /architecture.md
    title: "本 bundle:架构草案(CPU oracle + wgpu 双轨、命令/MCP 工程范式)"
  - id: line-model-doc
    resource: /line-model.md
    title: "本 bundle:万物皆线"
  - id: arch-doc
    resource: /architecture.md
    title: "本 bundle:架构草案(§4 存储格式原则)"
---

**English** | [简体中文](file-format.zh-CN.md)

# File Format: Design Recommendations and References

The owner asked: any recommendations and suggestions for the file format, and which projects and format
specifications are worth referencing.
This document gives a recommended design (an envelope draft) + a reference table (each reference annotated
with **what to take and what to avoid**),
and turns the five principles of [architecture.md](architecture.md) §4 into executable details.

## 1. Requirements (dictated by the mo2d model)

The format must carry: a line collection (nodes/segments/three-level attributes), the relation graph
(predefined + custom, including function-body payloads), parameters and tracks, root parameters, media/logic
payloads, external-asset references, and command history. Constraints:

1. **AI-readable and AI-writable**: an AI-native engine — the format is the agent's "source code"; it must be
   semantically named, diffable, and hand-editable;
2. **Determinism**: same document → same bytes (good for git diff, command-replay hashes, two-renderer comparison);
3. **Version evolution**: adding fields does not change readers; upgrading versions has a migration path;
4. **Large payloads**: SoA arrays on the order of a hundred thousand nodes and bitmaps must not be bloated by base64;
5. **git-friendly**: text first; binary appended at the end or kept external.

## 2. Recommended design (mo2d envelope draft)

**Primary format = the `.mo2d` single-file deliverable package** (UTF-8 JSON header + optional trailing BLOB
area; embedded media without base64) — **delivery equals project**: one file is both self-contained for
double-click delivery, and its JSON header is git-diffable and directly AI-readable.
**Optional project-directory (unpacked) form**: a `project/` directory = `document.mo2d.json` + `assets/`
(refs kept external), for heavy git collaboration / large projects; the engine treats the two forms as
**equivalent** (one document, two containers). Matching common practice: the primary extension = the
deliverable package (Moho's .moho is a ZIP; likewise .kra/.ora/.docx; with its trailing-BLOB design, mo2d's
package is more git/AI-friendly than a ZIP)[^mohoproj-format].
~~.mo2dz~~ is not defined (revisit if a need for multi-scene packaging arises).

```jsonc
{
  "format": "mo2d",
  "version": 1,               // Document format version (monotonically increasing integer; a semantic-version tag to be discussed separately)
  "minReader": 1,             // Readers older than this version should refuse (glTF asset.minVersion style)[^gltf]
  "generator": "mo2d 0.1.0",
  "root": {                   // Root-relation parameters (canvas/ticksPerSecond/color/export)
    "width": 1920, "height": 1080,
    "ticksPerSecond": 254016000000,   // empirically verified maop value[^maop-spec]
    "fps": 24.0                       // display/export parameter only; the source of truth for time is Ticks
  },
  "lines":    [ { "id": "l1", "tags": ["bone"], "attrs": {...},
                 "nodes": [ {"p": [x,y,z], "attrs": {...}} ],   // in 2D z is always 0 (Vec3 from day one, per the 3D-extension decision)
                 "segAttrs": [ {...} ] } ],
  "relations":[ { "id": "r1", "kind": "predefined", "type": "bind",
                 "inputs": [...], "params": {...}, "body": {...}? } ],
  "payloads": { "media": {...}, "logic": {...} },
  "refs":     [ { "id": "img1", "path": "assets/a.png", "relativeTo": "file" } ],
  "history":  [ /* command stream, optional; can be split into a sidecar */ ],
  "extensions": { "vendor.feature": { ... } }   // glTF-style extension namespace[^gltf]
}
```

Eight rules:

1. **Time = bare Tick integers** (254,016,000,000 per second = 504,000², one tick ≈ 3.9 picoseconds;
   range ≈ ±105 days, out-of-range values clamped and the repair recorded; keys must be in ascending time
   order, the reader sorts out-of-order keys and records the repair) — taken wholesale from maop's empirical
   results[^maop-spec], avoiding floating-point frame drift; fps is only a root parameter.
   **Why this number** (verified by calculation, 2026-11-11): 24/25/30/48/50/60/120/240 fps,
   milliseconds/microseconds, NTSC 30000/1001 (= 8,475,667,200 exactly), and audio sample rates
   44.1k/48k/96k/192k all divide it evenly — frame ↔ tick ↔ audio-sample conversions are all exact integer
   arithmetic; the value range is clamped to i64/4 (±105 days), leaving 2 bits of headroom so time
   differences / intermediate interpolation calculations do not overflow.
   **Space-time isomorphic 1D manifold coordinate `u: i64` on geometric curves (D22 / D25)**: geometric
   knots carry the same `i64` monotone integer domain (`|u| ≤ i64::MAX / 4`), initialized on the uniform
   grid `u_k = k * 2^32` and subdivided by integer midpoint on insert so surviving knots' `u` never
   change. In memory, `u: i64` is **always concrete and materialized** — omitting `"u"` in JSON when all
   knots of a curve lie on `u_k = k * 2^32` is **strictly a wire-codec optimization inside `format.rs`**
   (hydrated immediately to `k * 2^32` on load, zero `Option` sentinels or normalization passes in the
   truth model; D25 — preserving zero overhead and zero frozen-hash drift on existing documents).
   `(LineId, u)` serves as the sole stable knot address in v2/ECS (D18; v1 `"anchor": "<name>"` is
   retained as legacy transition data only), while variable stroke paint (`width_profile` / `color_profile`
   sampled via normalized curve-span `t ∈ [0, 1]` mapped linearly onto `[u_min, u_max]`; v1 `"widthProfile"` / `"colorProfile"`) and surface fill gradients (`FillSource::Gradient { kind, axis, ramp }`, pairing a 2-knot `axis` `Manifold<Space, Vec3>` with a color `ramp` `Manifold<Space, Color>`)
   are read-only `LineCore` references held by `Paint` and sampled continuously at L3 (D36/D44), and default
   `FillSource::Media(AssetRef)` UVs project monotonically from rest-coordinate bounds rather than per-knot
   index arrays (`Node.uv`) under D42 (with explicit B5 warp grids unified onto `Manifold<Space, Vec3>` at `z = 0` under D44);
2. **Trailing BLOB area** (vectorcraft-style): after the JSON header come a magic number and byte areas;
   payload entries write `"blob": [offset, length]` instead of base64; small items (below the INLINE_MAX
   threshold) stay inline — vectorcraft is MIT/Apache, so **even its code can legally be referenced**[^vc-format];
3. **Media external by default** (refs + a relative base), embedding optional; preview thumbnails optional,
   regenerated on save, and **excluded from the canonical hash** (the same as Moho's
   thumbnail/preview.jpg)[^mohoproj-format];
4. **Byte-level determinism & Truth-vs-Codec separation (D25 / D26 / D34 / D41 / D42)**: stable field order (written in canonical
   order; no sorting, no compression), no timestamps in the body (modified_date and the like go into the
   envelope only), atomic writes (temp + rename)[^vc-format]. All byte-saving omissions (omitting `"u"`
   on uniform curves, omitting empty optional arrays `shapes`/`styles`/`events`, omitting default scalar
   values such as `dir=1`/`zOrder=0`/`visible=true` and default `Transform::IDENTITY` on `RenderNode`),
   explicit v2 `RenderNode` discriminant tags
   (`"kind": "scope" | "intervals" | "derived"` and `"paint": "self" | { "shared": "<EntityId>" } | "clipOnly"`,
   with `validate` rejecting missing `(self, Paint)` on `"self"` instead of silently degrading to a mask),
   and legacy v1 / pre-D34 flat ↔ D26/D34/D41/D44 field mappings (mapping `ManifoldDomain` / `CurveKernel` & `ChannelKernel`
   and `RenderNode` `transform`/`RenderContent`/`PaintSource` cleanly to/from legacy `line.closed`, `node.hi`/`ho`,
   `seg.type`, `seg.visible`, `seg.interp`, and pre-D34 flat render-node encodings) live **strictly inside
   the wire codec** (`format.rs`), never as `Option` sentinels, ambiguous all-optional truth structs, or
   lazy normalization logic inside the in-memory truth model (`model.rs` / target ECS);
5. **Unknown-key passthrough + extension namespaces**: keys the reader does not recognize are preserved and
   written back as-is (decoupled in v2/ECS into a **sparse codec side-table** keyed by entity/component
   address so foreign key bags never pollute hot SoA truth components, D25); third-party extensions always
   go into `extensions.{vendor.feature}` and, like glTF, are declared in `extensionsUsed`[^gltf] — learning
   from Moho's lesson of **stripping foreign keys on save**: mo2d explicitly promises **not to strip**[^mohoproj-format];
6. **JSON Schema + validator**: the format specification comes first (an OKF document, written in the style
   of maop-spec), and the repository carries the schema and a validation command (glTF validator culture)[^gltf];
7. **Version migration on the reader**: FORMAT_VERSION rises one version at a time, and old versions are
   still read — AniCraft v4→v7 is a living sample (with each version bump, the old readers are kept)[^anicraft];
8. **history separated from document**: document is the **truth**; history is only for audit/replay;
   when the two diverge, document wins (avoiding two competing truths, "replay vs state").

**Engine status vs this draft (Phase B + D25/D26/D27 codec isolation)**: the MVP envelope plus the B7 package form are
live. Single-file `.mo2d` packages = canonical JSON header + `--BLOBS--` marker line + length-delimited
blob records (sorted names; a real marker line cannot occur inside a JSON string — raw newlines are
escaped); `mo2d pack`/`mo2d unpack` convert between the package and the project directory
(`document.mo2d.json` + `assets/`), losslessly (pack ∘ unpack ∘ pack is byte-identical), and resource
references resolve under the global read-only **`AssetRef { uri, kind }` boundary (D27)** against the
blob area first, then the filesystem — **two containers, one document** (the frozen mesh demo is
pinned in both forms and renders byte-identically). Phase B vocabulary rides version 1 additively:
top-level `styles` array (B2 — **emitted only when non-empty** inside `format.rs` so legacy bytes are
unchanged; under D27 also serving as the shared `Paint` entity carrier, with `shapes[*].paintRef`
omitted when `None` for zero v1 drift and `style.set` for live updates), line `brush{…}`, node
`pr`/`uv`, line `texture`, relation types `gradient`/`group`/`sim`/`particles`, track attr `color` —
all consumed by the per-type unknown-key filter (rule 5: foreign keys of any name pass through).
Under D25/D26/D27/D30, `Node.u` is concrete `i64` in memory while `format.rs` owns uniform-grid `"u"`
omission/hydration transparently and preserves 100% byte-identical v1 `.mo2d` encoding for
`line.closed`, `node.hi`/`ho`, `seg.type`, `seg.visible`, `seg.interp`, and absent `paintRef`,
alongside D26 `ManifoldDomain` / `SegmentKernel`, D27 `AssetRef`, and D30 `RenderNode` / `Paint` projections
(`model.rs`, `query.rs`). The reader carries an empty **MIGRATIONS** chain indexed by version (rule
7's mechanism, first bump will push v1→v2); newer versions are refused, never guessed. `mo2d schema`
emits the v1 JSON Schema; history-in-file remains future scope.

**v1 (landed) vs v2 (ECS, target)**: v1 is the flat document described above — `lines`,
`relations`, `styles`, `events`, `root`, `refs` + the trailing `--BLOBS--` area — the historical
MVP's `lines + relations` model. The target v2 envelope converges on the ECS truth layer: top-level
`entities`, `components` (including purified `LineCore` narrowed strictly to `T ∈ {Vec3, Scalar, Color}` under D42),
`operators` (or `relations`), separated reversible **`events`** (encoding **`EventLog = [(tick, seq, Event)]`** as a dedicated flat input stream rather than `LineCore` knots, D42), `assets/blobs`
([architecture.md](architecture.md) §2.2, [vision.md](vision.md) §0), retiring standalone copy-on-apply
`Style` templates into orthogonal `Paint` components (including shared `Paint` entities) and the global `AssetRef`
boundary (D27/D30), with wire compactness and foreign unknown-key side-tables isolated strictly inside
the codec (D25). In v2 `.mo2d`, `RenderNode` components serialize with explicit **D34/D41** discriminant tags
(`"kind": "scope" | "intervals" | "derived"` and `"paint": "self" | { "shared": "<EntityId>" } | "clipOnly"`, plus optional `"transform"` omitted when `Transform::IDENTITY`), `Paint` carries L3-sampled normalized-`[0, 1]` `width_profile`/`color_profile` & `FillSource::Gradient { kind, axis, ramp }` refs and rest-coordinate `Media` UVs (**D42/D44**), constrained `LineCore` drivers write explicit `Solve.targets` so `Solve` is the sole writer of constrained `LineCore.pos` (**D45**), and all `Map` operators serialize uniformly as `{ target, expr: PureExpr }` (already L1-canonicalized under **D40**, with `box_xform(rest_box, curr_box) -> Transform` targeting `(RenderNode, transform)` under **D41** and deterministic `lbs_deform(rest_bones, curr_bones, falloff, pos)` without phantom `weights: EntityId` under **D42**) without a predefined-enum vs. custom-AST split (**D36**; while the codec preserves backward compatibility with legacy v1 relation types and pre-D34 flat shapes; **D34–D46** are
currently design-decided pending implementation in `model.rs`/`format.rs`/`validate.rs`):

```jsonc
// v2 RenderNode wire encoding (D34 / D41; optional "transform" omitted when identity, explicit discriminant & paint source)
{ "kind": "scope",     "transform": [1,0,0, 0,1,0, 0,0,1, 120,40,0], "children": ["bg_rect", "arm"], "order": 0, "clip": "mask_a", "visible": true, "opacity": 1.0, "blend": "normal" }
{ "kind": "intervals", "intervals": [{"curve": "c1", "from": 0, "to": 4294967296, "dir": 1}], "fillRule": "evenOdd", "paint": "self", "order": 1 }
{ "kind": "derived",   "producer": "bool_gen", "fillRule": "nonZero", "paint": {"shared": "ink_paint"}, "order": 2 }
{ "kind": "intervals", "intervals": [{"curve": "mask_c", "from": 0, "to": 4294967296, "dir": 1}], "fillRule": "evenOdd", "paint": "clipOnly", "order": 0 }
```

The move is an explicit, deterministic v1 → v2 step pushed onto the existing **MIGRATIONS** chain (rule 7); old v1 documents
stay readable forever, newer versions are refused rather than guessed, and the frozen gate pins the
before/after hashes. Neither version stores host-process tooling state (undo stack, caches,
clipboard) or screen-space projection sizes ([line-projection.md](line-projection.md) §4).

## 3. Reference table: projects and specifications

| Reference | License | What to take | What to avoid / lessons |
|---|---|---|---|
| **glTF 2.0** (Khronos)[^gltf] | open specification | the `asset.version/minVersion` mandatory discipline; the extensionsUsed/Required mechanism; JSON header + BIN data separation; official JSON Schema + validator culture | its 3D concept system (accessor/bufferView indirection layers) is too heavy for mo2d — a simplified trailing BLOB area is enough |
| **vectorcraft `.vectorcraft`**[^vc-format] | MIT/Apache (**code can legally be referenced**) | envelope shape; trailing BLOB area (magic number + offset/length + INLINE_MAX threshold); atomic writes; the `document.unknown` slot for foreign data; step-by-step v1→v4 evolution | — |
| **maohou `.maop` spec**[^maop-spec] | external format notes (facts only) | the **Tick time model** (bare integers / 254,016,000,000 per second / clamp-and-repair); keys in ascending time order; specification-first documents with a per-field must-write/never-write annotation style | its double-written extension keys (standard + extension) exist to accommodate Moho's key stripping — mo2d has no such baggage and writes once |
| **Moho `.moho/.mohoproj`**[^mohoproj-format] | factual reference (no code referenced) | two forms coexisting (ZIP container + single-file JSON); preview either external or embedded; lenient readers (unknown-key tolerance) | ① **strips foreign keys** on save; ② opaque editor UI chrome (documentviewstate 48 keys) leaks into the document — mo2d has no engine-internal session state (user-controlled visibility lives in the document, while host-process tooling stays outside the engine); ③ container quirks such as empty layer lists being rejected |
| **Lottie** (JSON animation)[^lottie] | open specification | an industrial comparison for the JSON encoding of keyframes/interpolation/precomps; the most realistic exchange target if Web interoperability is wanted later | no strict schema, accretion of historical concepts; its "shape = layer tree" does not fit the line model — borrow the encoding, not the model |
| **OpenRaster (ORA)**[^ora] | open specification | ZIP container discipline: mimetype as the first, uncompressed entry; mergedimage.png preview; separate layer files — follow this if a packaged form is ever defined | — |
| **AniCraft `.anicraft`**[^anicraft] | external engineering precedent (format facts only) | FORMAT_VERSION per-version reader migration + sidecar files carrying compatibility data | — |
| **USD** | open specification | layered composition/references (worth another look if collaborative composition is done in the far future) | too heavy — mo2d's referencing needs are met by the refs relation; not introducing it now |
| **Collada / .blend DNA** | — | (.blend's self-describing versioning is a good idea) | Collada = a lesson in XML over-engineering; .blend's binary self-description conflicts with "AI-readable" — both are negative references |
| **BUI** (GPL)[^arch-doc] | **GPL-3.0** | (for the performance design see architecture §3.1) | no reference value for the format; GPL, code cannot be referenced |

## 4. Three-layer format architecture (established 2026-11-11 after the owner asked "can the project be represented directly in SVG")

**Display equals edit holds** (multiple clients of the same rendering pipeline: the stage / headless export /
AI sessions all render the same document, and overlays are lines too), but **the engineering source of truth
cannot be SVG** — SVG is "the image of one frame", while the project is "the cause of all frames":

```
① Primary format (delivery equals project)  .mo2d       single file: JSON header + trailing BLOB area (media embedded); everyday save/share/delivery
② Project-directory form (optional)         project/    document.mo2d.json + assets/ (refs external); heavy git collaboration; the two containers are equivalent
③ Frame view                                SVG         lossless display of any single frame; the model is lines ⇒ in principle re-importable as geometric lines (relations/tracks do not come along)
```

Five hard flaws of SVG as a project format: ① stroke-width is a single value per path — **no per-node width
parameter** (variable-width lines must be expanded into filled outlines, losing the structure), let alone
per-point colors / segment-level attributes; ② path `d` is an instruction string, not a node table — node
IDs/handles/segment boundaries cannot round-trip, while binding/tracks/commands rely on **addressing by node
ID**; ③ no bones/binding/constraints/tracks — two-thirds of the document model has nowhere to live; ④ no time
model (SMIL is deprecated); ⑤ XML has no canonical byte form — byte-level determinism is impossible, and
large scenes parse slowly.
**SVG's correct role**: a per-frame view/exchange format (export = the natural byproduct of display equals
edit; LLMs know SVG extremely well, so it can also serve as the AI's geometry exchange channel) — the
roadmap C3 SVG import plays exactly this role, plus frame export.

## 5. Relation to the existing documents

- The five principles of [architecture.md](architecture.md) §4 (envelope / semantic versioning / unknown-key
  passthrough / embedded command history / external assets) are turned into the eight rules in this document;
  if they disagree, this document prevails and §4 will be amended accordingly;
- The encoding semantics of tracks/keyframes/segments are in [moho-mapping.md](moho-mapping.md) §5 (channel
  objects and the interp field family);
- The formal format specification (per-field "must-write/default/never-write" annotations, in the maop-spec
  style) starts in roadmap Phase A5; the MVP only needs the minimal subset of this document's envelope
  (lines/relations/root/refs, without the BLOB area).

## 6. Open Questions

- [ ] Whether `version` uses a monotonically increasing integer (AniCraft-style) or a semantic-version string (glTF-style) — leaning toward integer + changelog;
- [ ] The concrete values of the BLOB-area magic number and the INLINE_MAX threshold (vectorcraft's constants can be adopted directly);
- [ ] ~~Whether `.mo2dz` is needed in the first version~~ (decided: **not defined**; corrected by the owner per common practice, 2026-11-12 — the primary extension is itself the deliverable package);
- [ ] Where the function body of custom relations (the logic payload) lives in the format: inside document vs. an external script in refs.
