**English** | [简体中文](README.zh-CN.md)

# mo2d — Human–AI Isomorphic 2D Self-Bootstrapping Engine on the Stroke–Field Architecture (SF)

> **"In the entire universe there are only Strokes and Fields: open strokes form bodies, connected strokes form wires, closed strokes form loops; strokes generate fields to govern all things, and fields push strokes to evolve spacetime."**
> *(Human & AI as Co-Equal First-Class Citizens · Modeless Draw–Clone Continuum · GPU-Resident Stroke–Field Engine)*

**mo2d** is a 2D dynamic authoring and computation engine derived from first principles in cognitive ergonomics, differential geometry, and category theory. It discards fractured scene graphs, layer trees, property inspectors, timelines, weight-painting brushes, and black-box scripts, collapsing the entire universe into a minimal binary duality: the **Stroke–Field Architecture (SF)**.

On a single infinite zoomable live canvas with zero blank-canvas anxiety and zero edit/runtime split:
* **Humans** think directly with strictly reversible physical primitives (**`push`/`-push`**, **`draw`/`fork`/`erase`**, **`snap`/`unsnap`**, **`split`/`join`** + **`?`/`pick`**) and tune continuous physical, audio, typographic, and 3D/4D fields directly in place.
* **AI** co-creates in the exact same primitive stream inside local Frenet guide frames `(u, n)` and projects translucent `IS_SUPERPOSITION` (`?`) ghost proposals without touching hidden state.

![mo2d tentacle demo](demo/out/tentacle.gif)

*The tentacle demo: 48 frames from a frozen command stream, exported as a PNG sequence + GIF.*

---

## Core Architecture: Stroke–Field Duality (v6.0 SF)

1. **Unique Atomic Substance (`Stroke`)**: Every entity is a double-buffered directed quadratic rational Bézier stroke with continuous lifted depth $s = (\gamma_t, \gamma_{t-\Delta t}, z, r, k)$ and zero editor-privilege flags (only 3 pure topological/superposition bits: `IS_CLOSED_LOOP | CLIP_CHILDREN | IS_SUPERPOSITION`). Velocity is encoded losslessly by $(\gamma_t - \gamma_{t-\Delta t})$, continuous $z$ replaces deadlock-prone discrete Z-order pulses via Phase-1 `push(dz)`, and closed loops enforce the **Elastic Membrane Invariant** (keeping latched parent topology and visual containment 100% equivalent with zero physics-frame Point-in-Loop tests).
2. **Unary External Field (`FieldFn`) & $O(1)$ Field Folding**: Binary asset/code separation is abolished—bitmaps, PCM audio, `.ttf` font tables, and 3D meshes/SDFs collapse into read-only constant lookup tables packaged inside stateless pure **`FieldFn`** fields. Periodic **Diffeomorphic Field Folding** bakes accumulated RBF inverse warps ($M_{\max} = 16$) into a compact $32 \times 32$ Bicubic UV Displacement Grid to lock $O(1)$ fragment cost.
3. **Universal Field–Guide Frame Axiom**: Any directed stroke generates a continuous Frenet–SDF field $\mathcal{F}_s$ via its capsule radius $r(u)$ and tangent-normal frame $(\mathbf{T}(u), \mathbf{N}(u))$—governing curve-bone skinning, curved typography baselines/toplines, 3D tensor lineart projection, deformable reference weight loops, curved force streamlines, and audio pitch/amplitude envelopes with instant inverse dragging under the pointer.
4. **Zero-Impedance Four-Core SF Topology**:
   - **`mo2d-stroke`**: Double-buffered topological arena $(\gamma_t, \gamma_{t-\Delta t}, z, r, k)$, Lineage-Bucketed Flat SoA + 64-bit `child_lineage_mask`, Elastic Membrane latched pin tables, strictly reversible Prototype Delta DAG, and AI stylus interface (`docs/specs/01-stroke-arena-layout.md`).
   - **`mo2d-field-gpu`**: VRAM-resident Phase-1 Memoryless Pure-SSA Compute, periodic RBF Field Folder ($M_{\max}=16 \to 32\times 32$ Bicubic UV grid), and $16 \times 16$ tile-culled single-pass WebGPU (WGSL) evaluator for capsule SDFs, sharp-preserving `smin` fusion, continuous depth, and Nyquist Sub-Pixel SDF Atlas Fallback (`docs/specs/02-field-sdf-gpu-pipeline.md`).
   - **`mo2d-field-wast`**: `(L => R)` visual sugar compiler, Memoryless Pure-SSA WAST $\to$ WGSL AOT / CPU Wasm SIMD dual-target lowering, spatial algebraic effect router, and Three-Phase Stratified atomic committer (`docs/specs/03-field-wast-abi.md`).
   - **`mo2d-field-audio`**: Lock-free 1D cursor acoustic field thread invoking unary `FieldFn` for arc-length derivative resampling or curvature-envelope synthesis (`docs/genesis-seed-world/standard-library.md`).

---

## Full-Stack Strictly Reversible Primitives (`Human Gesture ≡ AI Token ≡ Kernel StrokeOp`)

Zero toolbar buttons and zero API translation layers. Every forward op has a strictly closed **adjoint inverse $\text{op}^{-1}$** for genuine incremental time rewind ($\mathcal{U}_t = \mathcal{U}_{t+\Delta t} \ominus \delta_t$):

| Reduction Phase | Forward Primitive | Adjoint Inverse | Physical & Geometric Meaning (Human Gesture / AI `(u, n)` Intrinsic Stylus) |
| :--- | :--- | :--- | :--- |
| **Phase 1**<br>*(Abelian Group)* | **`push`** `(dt, dn, dz, dr)` | **`-push`** `(-dt, -dn, -dz, -dr)` | Covariant RBF nudge, continuous depth lift `dz`, or guide radius pinch `dr`; targeting `.prev` injects contravariant Verlet slingshot momentum |
| **Phase 2 / 3**<br>*(Creation/Annihilation)* | **`draw` / `fork`** | **`erase`** *(tombstone archive)* | Minimum-curvature spline creation (closing ends forms a Jordan loop) or zero-copy lineage clone; inverse annihilates in Phase-3 $D^-$ |
| **Phase 2 / 3**<br>*(Graph Attachment)* | **`snap`** | **`unsnap`** | Magnetically latches endpoint attachments, `MembranePin` portal relays, or parent-loop containment; inverse unbinds the link |
| **Phase 3 / 2**<br>*(Manifold Surgery)* | **`split`** *(1 → 2)* | **`join`** *(2 → 1)* | Descending-parameter De Casteljau split; inverse losslessly welds co-endpoint adjacent segments back into one manifold |
| **Superposition Observation** | **`?` prefix** *(project ghost)* | **`pick`** *(collapse to truth)* | Prefixing any op with `?` sets `IS_SUPERPOSITION` to render a breathing ghost; `pick` clears the bit and commits atomically |

*(Note: **`field`** is the sole unary field-authoring op for mounting `FieldFn` onto a closed loop.)*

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

- [`docs/whitepaper-v6.md`](docs/whitepaper-v6.md) — **mo2d Technical Whitepaper v6.0 (Zero-Redundancy SF Ultimate Axiom Edition)**
- [`docs/specs/`](docs/specs/index.md) — RFC-001~005 normative SF specifications (`01-stroke-arena-layout`, `02-field-sdf-gpu-pipeline`, `03-field-wast-abi`, `04-field-manifold-3d-4d`, `05-ai-stylus-protocol`)
- [`docs/genesis-seed-world/`](docs/genesis-seed-world/index.md) — [Consolidated 10 Orthogonal SF Seeds (`standard-library.md`)](docs/genesis-seed-world/standard-library.md) & quadrant blueprints
- [`src/`](src/) — Live TypeScript/Web Canvas + WGSL/WAST v6.0 SF verification stage (`server.ts`, `src/core/`, `src/render/`, `src/world/`, `src/ui/`)
- [`engine/`](engine/README.md) — Rust headless deterministic engine (**zero external dependencies** on CPU oracle; **`wgpu` + `pollster`** GPU accelerator, 155 tests green)
- [`demo/`](demo/) — Frozen command streams, renders, and hash gate ([`demo/frozen.json`](demo/frozen.json))

---

## Documentation & OKF Validation

Docs are bilingual (**English** primary + 简体中文 twins), organized per [Open Knowledge Format v0.2](https://github.com/GoogleCloudPlatform/open-knowledge-format) under [`docs/`](docs/index.md). Maintenance rules: [docs/AGENTS.md](docs/AGENTS.md) — run `python3 docs/check-okf.py` after every edit (0 errors required).

## License

Dual-licensed under **MIT OR Apache-2.0** at your option — see [LICENSE-MIT](LICENSE-MIT) / [LICENSE-APACHE](LICENSE-APACHE).
**Both require attribution**: distributing this software (in whole or substantial part, with modifications) MUST retain the copyright and license notices, and Apache-2.0 §4.1(d) additionally requires the [NOTICE](NOTICE) file to be carried verbatim.
Copyright © 2026 defims and the mo2d contributors. Contributions are accepted under this dual license (see [AGENTS.md](AGENTS.md)).
