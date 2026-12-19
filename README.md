**English** | [简体中文](README.zh-CN.md)

# mo2d — AI-Native Tri-Isomorphic Engine on the Stroke–Field Architecture (SF)

> **"Human gives it soul, Code builds its bone, AI clothes it in living flesh — all three speak the Stroke as their mother tongue, guiding one another in symbiotic evolution."**
> *(Human · Code · AI Tri-Equivalence · Projective $\mathbb{R}\mathbb{P}^3$ Stroke–Field · 120Hz $SE(2)$ Twist Field & MVCC Engine)*

**mo2d** is a first-principles runtime built for **AI-native games and dynamic authoring**. It ends the legacy split where humans send discrete keystrokes, code steps hidden rigid-body matrices, and AI emits static raster frames—collapsing the entire universe into the pure **Stroke–Field Architecture (SF)**:

* **Human (Active Agency)**: Sketches freehand or wires directional keys/joysticks via **Root Boundary Pins** on `World_0` to extrude directed **Intent Field Guides** directly on the canvas (zero legacy event-callback pipelines), steering decisions and aesthetic judgment;
* **Code (Exact Physics `FieldFn`)**: Reads human intent lines and solves energy-conserving Verlet mechanics, penetration-free SDF collisions, and projective conics at **120Hz** on the GPU, driving rock-solid **Kinematic Bone Field Guides**;
* **AI (Foundation Model Flesh)**: Anchors in static dimensionless `(u, n)` coordinates at **5–15Hz**, growing flowing drapery, VFX streamlines, and narrative terrain—carried smoothly at **120Hz by the $SE(2)$ Lie-Algebra Twist Exponential Field** ($\det(J) > 0$ even at **$160^\circ$ sharp folds**, zero normal caustic collapse and zero flicker), while every stroke AI draws becomes a real physical collider on the very next frame!

![mo2d tentacle demo](demo/out/tentacle.gif)

*The tentacle demo: 48 frames from a frozen command stream, exported as a PNG sequence + GIF.*

---

## v8.0 Mathematical & Transactional Completions at a Glance

1. **True Projective Log-Radius `Stroke` (`64 Bytes = 1 Cache Line`)**: Piecewise $C^0/C^1$ quadratic rational Bézier spline $s = (\Gamma_t, \Gamma_{t-\Delta t}, z, k)$ in $\mathbb{R}\mathbb{P}^3$, storing `vec4<f32>` control points $(w x, w y, w \rho, w)$ with unbounded log-radius $\rho = \ln(r / r_{\text{unit}})$ so physical radius $r = r_{\text{unit}} e^{\rho} > 0$ strictly everywhere (zero Verlet $r \le 0$ singularity), decoupled continuous depth `z_profile`, and **2 pure geometric flags (`IS_CLOSED | IS_CLIP`, zero privilege bits)**.
2. **120Hz $SE(2)$ Lie-Algebra Twist Field + Read-Only Storage SSA `FieldFn`**: Closed-form `se2_log` / `se2_exp_apply` twist blending prevents $n > 1/\kappa$ normal caustics at $160^\circ$ bends; unary `FieldFn` over Read-Only Storage SSA unifies textures, audio, fonts, 3D meshes, and physics with zero-impedance **GPU WGSL Compute + CPU SIMD** lowering and $O(1)$ **Periodic RBF Field Folding** ($M_{\max} = 16 \to 32 \times 32$ `RG16F` bicubic UV grid).
3. **MVCC Time Branch Layer (`Committed` + `Overlay_k`) & Four Reversible Primitive Pairs**: Speculative AI `?` proposals run in isolated read-only `Overlay_k` branches (`commit_branch(k)` atomic merge) with zero pollution of physics, derived envelopes, or `child_lineage_mask`. Full-stack ops close into **`push / -push`** ($\Delta(t,n,z,\rho)$), **`split / join`** (exact $\mathbb{R}\mathbb{P}^3$ knot insertion vs. lossless slice concatenation), **`draw|fork / erase`**, and **`snap / unsnap`** (plus declarative `field` mounting).

---

## Quickstart & Repository Layout

```bash
# WebGPU/Canvas SF Live Stage (Port 3000)
npm install
npm run dev

# Rust Deterministic Headless Engine & Parity Gates
cd engine
cargo test                         # 155 tests: unit + gates A1–A6, B1–B7, C7/C8 + SVG + regressions + GPU parity + demos + throughput
cargo run --release -- stage --doc ../demo/out/tentacle.mo2d   # open http://127.0.0.1:7788
python3 ../demo/freeze.py          # re-freeze acceptance hashes (after intentional changes only)
```

* [`WHITEPAPER.md`](WHITEPAPER.md) ([OKF archival twin](docs/whitepaper-v8.md)) — **Sealed Top-Level Architecture Constitution v8.0** (Six First Principles, projective $\mathbb{R}\mathbb{P}^3$ log-radius `Stroke`, $SE(2)$ Lie-algebra twist field, Root Boundary Pins, MVCC overlays & Four GPU-Resident SF Kernels)
* [`docs/specs/01-stroke-arena-layout.md`](docs/specs/01-stroke-arena-layout.md) — **RFC-001 (v3.0)**: 64-byte `ProjectiveRationalSegment` arena, 2-bit flags, Root Boundary Pins, MVCC `Overlay_k` & reordered 3-phase `StrokeOp`
* [`docs/specs/02-field-sdf-gpu-pipeline.md`](docs/specs/02-field-sdf-gpu-pipeline.md) — **RFC-002 (v3.0)**: $16 \times 16$ tile-culled SDF, `se2_log` / `se2_exp_apply` WGSL kernels, `smin_liquid`, periodic RBF field folding, MVCC ghost pass & Nyquist Atlas fallback
* [`docs/specs/03-field-wast-abi.md`](docs/specs/03-field-wast-abi.md) — **RFC-003 (v3.0)**: Read-Only Storage / Pure-SSA validation, universal projection-to-strokes CoW styling & WGSL/SIMD dual lowering
* [`docs/specs/04-field-manifold-3d-4d.md`](docs/specs/04-field-manifold-3d-4d.md) — **RFC-004**: 3D tensor hidden-line projection bones & deformable reference-loop weight fields
* [`docs/specs/05-ai-stylus-protocol.md`](docs/specs/05-ai-stylus-protocol.md) — **RFC-005**: Intrinsic spatial digest, zero-arithmetic symbolic anchors & tri-isomorphic stylus stream protocol
* [`docs/genesis-seed-world/standard-library.md`](docs/genesis-seed-world/standard-library.md) — Ready-to-run 10 orthogonal Genesis SF seeds
* [`src/`](src/) — Live TypeScript/Web Canvas + WGSL/WAST v8.0 SF verification stage (`server.ts`, `src/core/`, `src/render/`, `src/world/`, `src/ui/`)
* [`engine/`](engine/README.md) — Rust headless deterministic engine (**zero external dependencies** on CPU oracle; **`wgpu` + `pollster`** GPU accelerator, 155 tests green)
* [`demo/`](demo/) — Frozen command streams, renders, and hash gate ([`demo/frozen.json`](demo/frozen.json))

---

## Documentation & OKF Validation

Docs are bilingual (**English** primary + 简体中文 twins), organized per [Open Knowledge Format v0.2](https://github.com/GoogleCloudPlatform/open-knowledge-format) under [`docs/`](docs/index.md). Maintenance rules: [docs/AGENTS.md](docs/AGENTS.md) — run `python3 docs/check-okf.py` after every edit (0 errors required).

## License

Dual-licensed under **MIT OR Apache-2.0** at your option — see [LICENSE-MIT](LICENSE-MIT) / [LICENSE-APACHE](LICENSE-APACHE).
**Both require attribution**: distributing this software (in whole or substantial part, with modifications) MUST retain the copyright and license notices, and Apache-2.0 §4.1(d) additionally requires the [NOTICE](NOTICE) file to be carried verbatim.
Copyright © 2026 defims and the mo2d contributors. Contributions are accepted under this dual license (see [AGENTS.md](AGENTS.md)).
