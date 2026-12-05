**English** | [简体中文](README.zh-CN.md)

# mo2d

**A 2D engine for humans and AI as first-class users (bootstrapped ECS truth, 2D line visualization).**

Animation and games converge in the AI era: timelines, bones, physics, collisions, events and state machines are native 2D-engine capabilities, not add-ons bolted onto a drawing tool. mo2d gives humans and AI one shared truth — a flecs-style bootstrapped ECS underneath, projected as 2D lines for people, where inspect-and-edit is unified and any attribute can be wired into a relation. The runtime executes deterministically, byte for byte, and never calls an AI: AI compiles intent into versioned commands, the engine replays them offline, with frozen hashes as the gate.

![mo2d tentacle demo](demo/out/tentacle.gif)

*The tentacle demo: 48 frames from a frozen command stream, exported as a PNG sequence + GIF.*

## Core ideas

1. **Everything is an entity, every entity is a line** — the truth layer is a flecs-style bootstrapped ECS (Entity + Component + Relation); for humans it projects to 2D lines (geometry / control / projection), so spatial and non-spatial attributes share one inspect-and-edit surface and can be linked directly.
2. **Relations are pure functions** — no rigid layer tree; structural relations carry topology and references, evaluation relations declare read/write sets and run deterministically over the DAG. The runtime never calls AI.
3. **Two first-class users, the stage is the interface** — people manipulate directly on a zero-widget 2D stage; AI reads and writes the same truth through a versioned command protocol and a first-class read-only query channel over MCP. Both channels are isomorphic.
4. **Isomorphic at the render layer, GPU-ready** — storage and evaluation stay in ECS component tables (SoA); geometry, control and projection primitives flatten into one instanced pipeline. The dependency-free CPU oracle keeps byte-level determinism; `wgpu` is the pixel-parity-verified accelerator.

## Quickstart

```bash
cd engine
cargo test                         # 155 tests: unit + gates A1–A6, B1–B7, C7/C8 + SVG + regressions + GPU parity + demos + throughput
cargo run --release -- stage --doc ../demo/out/tentacle.mo2d   # open http://127.0.0.1:7788
python3 ../demo/freeze.py          # re-freeze acceptance hashes (after intentional changes only)
```

Frozen command streams live in [`demo/cmd/`](demo/cmd/); outputs (48-frame PNG sequence, GIF, 3D scene render, per-demo artifacts) in [`demo/out/`](demo/out/); the hash gate is [`demo/frozen.json`](demo/frozen.json).

## Current progress & repository layout

- [`engine/`](engine/README.md) — the Rust headless engine. **CPU deterministic reference path: zero external dependencies**; GPU accelerator path: **`wgpu` + `pollster`** (Apache-2.0 OR MIT, owner-approved). **155 tests green**, frozen hashes unchanged.
  - **Phase A (landed)**: 3D-ready line kernel, skeleton binding, tracks/Tick playback, command protocol v1 + validator + determinism gate, `.mo2d` format + PNG export, A6 minimal stage (five operations, zero widgets).
  - **Phase B (landed)**: reverse-dependency invalidation, 64×32-tile damage rendering, `wgpu` instanced rendering + CPU/GPU pixel parity gate, brush styles, gradients, transform-box groups, bitmap mesh, 240 Hz seeded sim/particles with collisions, single-file `.mo2d` package + JSON Schema + migration chain.
  - **Phase C slices (landed)**: SVG import, event-driven `respond` & `oscillate` (C7), gesture timelines (C8).
- [`demo/`](demo/) — tentacle + z≠0 3D-scene command streams, 48-frame export + GIF, frozen hashes ([demo/frozen.json](demo/frozen.json)).
- [`docs/`](docs/index.md) — bilingual (English primary + 简体中文) OKF v0.2 knowledge base; validate with `check-okf.py`.

## Documentation

Docs are bilingual (**English** primary + 简体中文 twins), organized per
[Open Knowledge Format v0.2](https://github.com/GoogleCloudPlatform/open-knowledge-format)
under [`docs/`](docs/index.md). Maintenance rules: [docs/AGENTS.md](docs/AGENTS.md) —
after every edit run `python3 docs/check-okf.py` (0 errors required).
Change journal: [docs/log.md](docs/log.md) (kept in its original language).

Suggested reading order: [Vision](docs/vision.md) → [Everything is Lines](docs/line-model.md) →
[Three Line Classes](docs/line-projection.md) → [Relations are Functions](docs/relations.md) →
[AI-Native Interaction](docs/ai-interaction.md) → [Architecture](docs/architecture.md) →
[File Format](docs/file-format.md) → [Roadmap](docs/roadmap.md) → [Glossary](docs/glossary.md)

## License

Dual-licensed under **MIT OR Apache-2.0** at your option — see
[LICENSE-MIT](LICENSE-MIT) / [LICENSE-APACHE](LICENSE-APACHE).
**Both require attribution**: distributing this software (in whole or substantial part,
with modifications) MUST retain the copyright and license notices, and
Apache-2.0 §4.1(d) additionally requires the [NOTICE](NOTICE) file to be carried verbatim.
Copyright © 2026 defims and the mo2d contributors.
Contributions are accepted under this dual license (see [AGENTS.md](AGENTS.md)).
