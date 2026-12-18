**English** | [简体中文](README.zh-CN.md)

# mo2d — Human–AI Isomorphic 2D Self-Bootstrapping Engine on the Stroke–Field Architecture (SF)

> **"In the entire universe there are only Strokes and Fields: open strokes form bodies, connected strokes form wires, closed strokes form loops; strokes generate fields to govern all things, and fields push strokes to evolve spacetime."**
> *(Human & AI as Co-Equal First-Class Citizens · Modeless Draw–Clone Continuum · GPU-Resident Stroke–Field Engine)*

**mo2d** is a 2D dynamic authoring and computation engine derived from first principles in cognitive ergonomics, differential geometry, and category theory. It discards fractured scene graphs, layer trees, property inspectors, timelines, weight-painting brushes, and black-box scripts, collapsing the entire universe into a minimal binary duality: the **Stroke–Field Architecture (SF)**.

On a single infinite zoomable live canvas with zero blank-canvas anxiety and zero edit/runtime split:
* **Humans** think directly with five physical primitives (**`push`**, **`draw`**, **`fork`**, **`snap`**, **`cut`** + **`?`/`pick`**) and tune continuous physical, audio, typographic, and 3D/4D fields directly in place.
* **AI** co-creates in the exact same primitive stream inside local Frenet guide frames `(u, n)` and projects translucent `IS_SUPERPOSITION` (`?`) ghost proposals without touching hidden state.

![mo2d tentacle demo](demo/out/tentacle.gif)

*The tentacle demo: 48 frames from a frozen command stream, exported as a PNG sequence + GIF.*

---

## Core Architecture: Stroke–Field Duality

1. **Unique Atomic Substance (`Stroke`)**: Every entity is a double-buffered stiffened quadratic rational Bézier ribbon $s = (\gamma_t, \gamma_{t-\Delta t}, r, k)$ with zero editor-privilege flags (only 3 topological/superposition bits: `IS_CLOSED_LOOP | CLIP_CHILDREN | IS_SUPERPOSITION`). Velocity is encoded losslessly by the spatial difference $(\gamma_t - \gamma_{t-\Delta t})$.
2. **Binary External Collapse (`FieldPayload`)**: Closed Jordan loops mount at most two read-only external primitives: **`TensorBuffer<D, C>`** (fonts, PCM audio, RGBA images, video, 3D meshes/SDFs) and stateless pure **`WastFn`** chips (plus visual `(L => R)` rewrite rules).
3. **Universal Field–Guide Frame Axiom**: Any directed stroke generates a continuous Frenet–SDF field $\mathcal{F}_s$ via its capsule radius $r(u)$ and tangent-normal frame $(\mathbf{T}(u), \mathbf{N}(u))$—governing curve-bone skinning, curved typography baselines/toplines, 3D tensor lineart projection, deformable reference weight loops, curved force streamlines, and audio pitch/amplitude envelopes with instant inverse dragging under the pointer.
4. **GPU-Resident Four-Core SF Topology**:
   - **`mo2d-stroke`**: Double-buffered topological arena, Lineage-Bucketed Flat SoA + 64-bit `child_lineage_mask`, Topological Latching, `<4KB` `DirtyBufferSlice` sync, and Three-Phase Stratified Commit (`docs/specs/01-stroke-arena-layout.md`).
   - **`mo2d-field-gpu`**: $16 \times 16$ tile-culled single-pass WebGPU (WGSL) evaluator for rational Bézier capsule SDFs, winding fills, sharp-preserving `smin` liquid fusion, singularity-free RBF inverse warps, and Nyquist Sub-Pixel SDF Atlas Fallback (`docs/specs/02-field-sdf-gpu-pipeline.md`).
   - **`mo2d-field-wast`**: Pure WAST sandbox ABI (`mo2d_stroke::*` / `mo2d_field::emit_*`), Tensor-to-Stroke projection with Frenet Feature-Keyed CoW Soul Styling $\Delta_{\text{style}}(f_k)$, and Dual-Target Hardware Lowering (Phase-1 WGSL Compute AOT vs. Phase-2/3 CPU Wasm SIMD JIT + Lineage Batch Kernel Lifting, `docs/specs/03-field-wast-abi.md`).
   - **`mo2d-field-audio`**: Continuous arc-length wave & envelope DSP driven directly by `TensorBuffer<1, f32>` guide strokes (`docs/genesis-seed-world/standard-library.md`).

---

## Full-Stack Isomorphic Primitives (`Human Gesture ≡ AI Token ≡ Kernel StrokeOp`)

Zero toolbar buttons and zero API translation layers. Human screen gestures, AI local Frenet `(u, n)` virtual stylus lines, and the `mo2d-stroke` three-phase reduction queue share **the exact same 5 physical primitives + 1 superposition modifier**:

| Canonical Primitive | Reduction Phase | Human Modeless Gesture (Screen Space) | AI Streaming Stylus Line (Intrinsic Guide Frame) | Algebraic Structure |
| :--- | :--- | :--- | :--- | :--- |
| **`push`** | **Phase 1**<br>*(Continuous Geometry)* | Nudge live curves (covariant RBF) or pinch guide radius $r$; drag afterimage $\gamma_{t-\Delta t}$ for slingshot impulse | `push $target[.prev] at($u) vec(dt, dn, dr) rad=0.3` | **Abelian Group**<br>*(Parallel vector addition)* |
| **`draw`** | **Phase 2**<br>*(Monotone Growth)* | Draw a trajectory on canvas (closing ends auto-welds a Jordan loop) | `draw $id [into $loop] on $guide [(u,n,r) -> ...] [closed]` | **Join-Semilattice**<br>*(Idempotent set union)* |
| **`fork`** | **Phase 2**<br>*(Monotone Growth)* | Hold (`0.32s`) & pull out a clone from any character, audio loop, 3D rig, or chip | `fork @seed_or_id as $new_id [into $loop] [at $anchor]` | **Join-Semilattice**<br>*(Zero-copy lineage morphism)* |
| **`snap`** | **Phase 2**<br>*(Monotone Growth)* | Drag an endpoint onto a `MembranePin` portal or drop a badge into a parent loop | `snap $a[.end] -> $b[.pin_or_loop]` | **Join-Semilattice**<br>*(Monotone edge latching)* |
| **`cut`** | **Phase 3**<br>*(Topological Dissolution)* | Fast transverse slash across wires/curves or slash through an entity to delete it | `cut $target [at($u)]` *(omit `at` to annihilate)* | **Zero Absorption & Descending Split** |
| **`?` / `pick`** | **Superposition Collapse** | Pause emits ghost curves; tap or trace a ghost to collapse it into truth | Prefix any op with `?` (e.g. `?push ... #id`); `pick $ghost_id` | **State Collapse**<br>*(Clears `IS_SUPERPOSITION`)* |

*(Note: **`wast`** is the sole field-authoring op across the entire stack, injecting pure bytecode into `FieldPayload::WastFn`.)*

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

- [`docs/whitepaper-v5.md`](docs/whitepaper-v5.md) — **mo2d Technical Whitepaper v5.1 (Stroke–Field Architecture Edition)**
- [`docs/specs/`](docs/specs/index.md) — RFC-001~005 normative SF specifications (`01-stroke-arena-layout`, `02-field-sdf-gpu-pipeline`, `03-field-wast-abi`, `04-field-manifold-3d-4d`, `05-ai-stylus-protocol`)
- [`docs/genesis-seed-world/`](docs/genesis-seed-world/index.md) — [Consolidated 10 Orthogonal SF Seeds (`standard-library.md`)](docs/genesis-seed-world/standard-library.md) & quadrant blueprints
- [`src/`](src/) — Live TypeScript/Web Canvas + WGSL/WAST v5.0 SF verification stage (`server.ts`, `src/core/`, `src/render/`, `src/world/`, `src/ui/`)
- [`engine/`](engine/README.md) — Rust headless deterministic engine (**zero external dependencies** on CPU oracle; **`wgpu` + `pollster`** GPU accelerator, 155 tests green)
- [`demo/`](demo/) — Frozen command streams, renders, and hash gate ([`demo/frozen.json`](demo/frozen.json))

---

## Documentation & OKF Validation

Docs are bilingual (**English** primary + 简体中文 twins), organized per [Open Knowledge Format v0.2](https://github.com/GoogleCloudPlatform/open-knowledge-format) under [`docs/`](docs/index.md). Maintenance rules: [docs/AGENTS.md](docs/AGENTS.md) — run `python3 docs/check-okf.py` after every edit (0 errors required).

## License

Dual-licensed under **MIT OR Apache-2.0** at your option — see [LICENSE-MIT](LICENSE-MIT) / [LICENSE-APACHE](LICENSE-APACHE).
**Both require attribution**: distributing this software (in whole or substantial part, with modifications) MUST retain the copyright and license notices, and Apache-2.0 §4.1(d) additionally requires the [NOTICE](NOTICE) file to be carried verbatim.
Copyright © 2026 defims and the mo2d contributors. Contributions are accepted under this dual license (see [AGENTS.md](AGENTS.md)).
