---
type: Reference
title: "RFC-001 (v3.0 / v8.0 SF): Projective Stroke Arena Layout, MVCC Overlays & Reversible StrokeOp Spec"
description: Exact #[repr(C)] zero-copy CPU-GPU-Wasm arena SoA layout for v8.0 SF: 64-byte cache-line ProjectiveRationalSegment in RP^3 (w*x, w*y, w*rho, w) with unbounded log-radius rho = ln(r/r_unit) and arc-length-decoupled lifted depth z_profile, 2-bit pure geometric stroke_flags (IS_CLOSED | IS_CLIP, zero privilege bits), orthogonal MVCC Epoch Overlay (Committed + Overlay_k), Root Boundary Pins, piecewise C^0/C^1 rational spline closure, reordered 3-phase commit, Lineage-Bucketed Flat SoA, and GPU-resident DirtyBufferSlice sync.
tags: [rfc-001, spec, stroke-field, v8.0, mo2d-stroke, projective-segment, log-radius, mvcc, epoch-overlay, root-boundary-pins, stroke-op, reversible, elastic-membrane, field-fn, memory-layout, arena, soa, lineage-bucket, gpu-resident, xpbd, commit]
status: draft
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-19T08:37:35Z" }
sources:
  - id: whitepaper-v8
    resource: ../whitepaper-v8.md
    title: "mo2d Technical Whitepaper v8.0 (Projective Geometry, Lie-Algebra Twist Field & MVCC Complete Edition)"
---

**English** | [简体中文](01-stroke-arena-layout.zh-CN.md)

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# RFC-001: Projective Stroke Arena Layout, MVCC Overlays & Reversible `StrokeOp` Spec
**Version: v3.0 (Aligned with Whitepaper v8.0 SF — 64-Byte `ProjectiveRationalSegment` in $\mathbb{R}\mathbb{P}^3$, 2-Bit Pure Flags, MVCC Epoch Overlay, Root Boundary Pins & Reordered Three-Phase Commit)**
**Module: `mo2d-stroke` | Status: Draft Standard | Goal: CPU-GPU-Wasm Zero-Copy Cache-Line Alignment & Strictly Reversible Algebraic Closure**

---

## 1. Core Projective & Topological Data Structures (Arena SoA Layout)

To maximize cache hit rates for GPU Compute/Fragment tile culling and Wasm SIMD linear scans, all strokes and closed Jordan loops use **Generational Arena IDs** strictly aligned to the C ABI and 64-byte CPU cache lines[^whitepaper-v8].

**v3.0 Core Changes (Aligned with Whitepaper v8.0)**:
* Replaces `RationalQuadSegment` with the strictly **64-byte (`1 CPU Cache Line` = `4 × vec4<f32>`) `ProjectiveRationalSegment`**: control vertices live in real projective 3-space $\mathbb{R}\mathbb{P}^3$ as `(w*x, w*y, w*rho, w)` with unbounded log-radius $\rho(u) = \ln(r(u) / r_{\text{unit}})$ so physical radius $r(u) = r_{\text{unit}} e^{\rho(u)} > 0$ strictly everywhere (zero Verlet $r \le 0$ inversion singularity), while `z_profile: [f32; 3]` is decoupled from planar Euclidean `rest_arc_len: f32`;
* Locks `Stroke.flags` strictly to **2 pure geometric bits (`IS_CLOSED | IS_CLIP`)**, abolishing `IS_SUPERPOSITION` alongside `IS_GUIDE` / `IS_EDITOR_ONLY`;
* Moves speculative AI drafts and previews to an orthogonal **MVCC Time Branch Layer (`MvccBranchOverlay` / `Overlay_k`)** over the single deterministic `Committed` world (`commit_branch(k)` atomic collapse);
* Formalizes hardware peripherals as **Root Boundary Pins** on `World_0` wired via standard `MembranePin` portals;
* Reorders the lock-free Three-Phase commit into **Phase 1 Metric (`Push`) $\to$ Phase 2 Piecewise Spline Knot (`Split`/`Join`) $\to$ Phase 3A Birth/Death (`Draw`/`Fork`/`Erase`) $\to$ Phase 3B Topology/Binding (`Snap`/`Unsnap`/`Field`)**.

```rust
#[repr(C)]
#[derive(Copy, Clone, Debug, PartialEq, Eq, Hash)]
pub struct StrokeId {
    pub index: u32,
    pub generation: u32,
}

/// True Projective Log-Radius Quadratic Rational Bézier Segment (v3.0 / v8.0 SF).
/// Exact size = 64 Bytes (1 CPU Cache Line / 4 x vec4<f32> SIMD registers).
/// Evaluates in RP^3: P_hom(u) = (X, Y, R_log, W); dehomogenize (X/W, Y/W, rho=R_log/W),
/// then physical capsule radius r(u) = r_unit * exp(rho) > 0 strictly everywhere.
#[repr(C, align(16))]
#[derive(Copy, Clone, Debug)]
pub struct ProjectiveRationalSegment {
    pub p0_hom: [f32; 4],    // [w0 * x0, w0 * y0, w0 * rho0, w0]
    pub p1_hom: [f32; 4],    // [w1 * x1, w1 * y1, w1 * rho1, w1]
    pub p2_hom: [f32; 4],    // [w2 * x2, w2 * y2, w2 * rho2, w2]
    pub z_profile: [f32; 3], // Continuous lifted depth [z0, z1, z2], decoupled from planar arc length
    pub rest_arc_len: f32,   // Planar Euclidean rest arc length L = integral sqrt(x'^2 + y'^2) du
}

/// Unary external pure function field handle (Read-Only Storage SSA).
/// Bitmaps, PCM audio, .ttf glyph tables, and 3D assets are encapsulated as read-only Const LUTs / GPU Texture Bindings.
#[repr(C)]
#[derive(Copy, Clone, Debug)]
pub struct FieldFnHandle {
    pub module_hash: [u8; 32],
    pub compiled_fn_idx: u32,
    pub const_lut_binding: u32, // 0 = no constant LUT; >0 = read-only storage segment or GPU Texture Binding
}

/// Sole atomic substance of the universe: piecewise C^0/C^1 projective rational spline
#[repr(C)]
pub struct Stroke {
    pub id: StrokeId,
    pub parent_loop: Option<StrokeId>,   // Elastic membrane parent loop (visual == latched truth)
    pub proto_source: Option<StrokeId>,  // Prototype lineage pointer pi: G' -> G
    pub field_fn: Option<FieldFnHandle>, // Unary Read-Only Storage SSA field (mountable on closed loops only)

    pub curr_seg_range: (u32, u32),      // Gamma_t: current-frame projective spline segments
    pub prev_seg_range: (u32, u32),      // Gamma_{t-dt}: afterimage spline segments (shares read-only page at rest)

    pub stiffness_k: f32,                // Semantic stiffness k in [0.0, 1.0]
    pub flags: u32,                      // Strictly 2 pure geometric bits: IS_CLOSED | IS_CLIP (zero privilege bits)
    pub aabb: [f32; 4],                  // [min_x, min_y, max_x, max_y] inflated by decoded radius r = r_unit * exp(rho)
}

/// Homoiconic Live World: strictly 2 geometric predicate bits, zero editor or branch privilege flags.
/// "Pause" = Root Boundary Pin Clock_dt = 0; "Ghost Proposal" = orthogonal MVCC Overlay_k branch.
pub mod stroke_flags {
    /// End-to-end geometric Jordan loop predicate (||gamma(1) - gamma(0)|| <= min(r(0), r(1)))
    pub const IS_CLOSED: u32 = 1 << 0;
    /// Intrinsic interior winding-number clipping switch (clips children escaping D(l) via SDF)
    pub const IS_CLIP: u32   = 1 << 1;
    // Strictly forbidden: IS_GUIDE, IS_EDITOR_ONLY, IS_HIDDEN_IN_EXPORT, IS_SUPERPOSITION!
}
```

---

## 2. Root Boundary Pins, Membrane Portal Pins & MVCC Epoch Overlay

Strictly enforces the **Membrane Locality Axiom** (zero cross-loop piercing wires), formalizes hardware peripherals as **Root Boundary Pins** on the top-level world loop `World_0`, and isolates speculative AI drafts inside read-only **MVCC Epoch Overlays**[^whitepaper-v8]:

```rust
/// Hardware peripheral pins mounted exclusively on the interior wall of Root World Loop (World_0).
/// Zero implicit InputEvent buses: loops read hardware state only by snapping to a Root Boundary Pin.
#[repr(u32)]
#[derive(Copy, Clone, Debug, PartialEq, Eq)]
pub enum RootBoundaryPinKind {
    ClockDt     = 0, // [dt_curr, dt_prev, wall_time_sec, 0.0] (dt_curr == 0 => natural pause)
    StickLeft   = 1, // [dx, dy, magnitude, 0.0] (directional keys / left analog stick intent vector)
    StylusPoint = 2, // [world_x, world_y, log_pressure_rho, button_mask]
    AudioMicRms = 3, // [rms, pitch_hz, spectral_flux, 0.0]
}

/// Membrane Portal Pin (two-sided relay contact at parameter u* in [0, 1] on host loop wall)
#[repr(C)]
pub struct MembranePin {
    pub host_loop: StrokeId,
    pub param_u: f32,                                 // Normalized arc-length position u* in [0.0, 1.0] on loop wall
    pub inner_attached: Option<(StrokeId, Endpoint)>, // Inner child wire attachment endpoint
    pub outer_attached: Option<(StrokeId, Endpoint)>, // Outer sibling wire or RootBoundaryPin relay
    pub signal_val: [f32; 4],                         // Cross-membrane transient buffer (scalar / R^2 vector / effect tag)
}

/// Single-step Gaussian RBF displacement kernel satisfying det(J) > 0 diffeomorphism constraint
#[repr(C)]
#[derive(Copy, Clone, Debug)]
pub struct RbfWarpOp {
    pub center: [f32; 2],
    pub displacement: [f32; 2],        // Enforces ||v|| < sqrt(e) * sigma
    pub sigma: f32,
    pub mode: WarpGaugeMode,           // Covariant (shape edit) | Contravariant (afterimage impulse)
}

/// Orthogonal MVCC Time Branch Layer (Epoch Overlay):
/// Isolates speculative AI '?' proposals from Committed physics, derived smooth envelopes, and child_lineage_mask.
pub struct MvccBranchOverlay {
    pub branch_id: u64,
    pub base_epoch: u64,              // Read-only snapshot epoch of Committed world
    pub pending_ops: Vec<StrokeOp>,   // Previewed in GPU read-only ghost pass; merged atomically via commit_branch(branch_id)
}
```

---

## 3. Reordered Lock-Free Three-Phase Stratified Reduction & Elastic Membrane Invariant

At frame end, `commit_frame(dt_curr, dt_prev)` reduces all committed `StrokeOp` records (including any atomically accepted `commit_branch(k)` records) in a lock-free deterministic order:

1. **Phase 1 — Abelian Projective Metric, Verlet/XPBD & $SE(2)$ Twist Transport (`StrokeOp::Push`)**
   * Accumulate `StrokeOp::Push` 4-component perturbations $\sum (\Delta t, \Delta n, \Delta z, \Delta \rho)$ in parallel (`prev_only = false` covariant edit; `prev_only = true` contravariant afterimage impulse). Because log-radius $\rho \in (-\infty, +\infty)$ is unbounded, second-order Verlet integration never hits a $r \le 0$ singularity and decodes strictly positive physical radius $r(u) = r_{\text{unit}} e^{\rho(u)} > 0$.
   * Execute time-corrected Position Verlet integration on `(x, y)` and `rho` (and optional `z` inertia):
     $$\tilde{\mathbf{q}}_{t+\Delta t} = \mathbf{q}_t + (\mathbf{q}_t - \mathbf{q}_{t-\Delta t_{\text{prev}}})\frac{\Delta t}{\Delta t_{\text{prev}}} + \mathbf{a}_t \frac{\Delta t + \Delta t_{\text{prev}}}{2}\Delta t$$
   * Run 4–8 local XPBD projection iterations enforcing planar Euclidean arc-length preservation `rest_arc_len` (strictly decoupled from `z_profile`), non-overlapping sibling capsule SDF separation, and the **Elastic Membrane Invariant** below.
   * Evaluate 120Hz **$SE(2)$ Lie-Algebra Twist Exponential Field** (`se2_log` / `se2_exp_apply`, RFC-002 v3.0) to carry all guide-bound flesh strokes cleanly through up to $160^\circ$ sharp folds with $\det(J) > 0$, then swap buffer pointers to archive the afterimage.

   ### Elastic Membrane Invariant (Phase-1 XPBD Supplementary Constraint)
   During Phase-1 XPBD constraint relaxation, whenever a child stroke $s$ has latched `parent_loop = Some(l)` and has not exceeded the high-energy escape threshold, the solver enforces a **one-sided elastic membrane containment constraint**:
   * Whenever $d_l(\mathbf{p}_s) > 0$, position correction is distributed bidirectionally according to parent stiffness $k_l \in [0, 1]$: rigid parent ($k_l \to 1$) rebounds the child cleanly inside; soft parent ($k_l \to 0$) expands smoothly like a soap bubble.
   * **Visual spatial containment and latched `parent_loop` memory pointers remain 100% invariant with zero physics-frame Point-in-Loop re-inference**, while derived smooth outer envelopes remain unidirectional read-only GPU views.

2. **Phase 2 — Piecewise Rational Spline Knot Reparameterization (`Split` / `Join`)**
   * **Descending-Parameter Homogeneous `Split` ($1 \to 2$)**: For multiple cuts $\{u_1, \dots, u_m\}$ on the same stroke, apply homogeneous $\mathbb{R}\mathbb{P}^3$ De Casteljau subdivision strictly in descending order $1.0 > u_{(m)} > \dots > u_{(1)} > 0.0$ so earlier cut parameters never drift.
   * **Lossless Segment-Slice `Join` ($2 \to 1$)**: Concatenate segment slices of two shared-endpoint strokes directly in the arena without lossy degree reduction, guaranteeing `Join(Split(s, u*)) ≡ s` with 0.0 arc-length and curvature drift.

3. **Phase 3 — Hypergraph Birth/Death (`3A`) & Topological Rewiring (`3B`)**
   * **Phase 3A (`Draw`, `Fork`, `Erase`)**: Allocate newly drawn splines or lineage-bucketed CoW prototype clones (`Fork`); build the destroyed-entity hash set $D^-$ from `Erase { target, tombstone_slot }` (archiving full pre-destruction state in `tombstone_slot` for incremental rewind $\mathcal{U}_t = \mathcal{U}_{t+\Delta t} \ominus \delta_t$, and absorbing any op targeting $D^-$ via $0 \otimes \delta = 0$).
   * **Phase 3B (`Snap`, `Unsnap`, `Field`)**: Idempotently latch or detach endpoints, `MembranePin` portals (including Root Boundary Pins), `parent_loop` links, 64-bit `child_lineage_mask` bits, and unary `FieldFnHandle` mounts.

---

## 4. Strictly Reversible Full-Stack Transaction Enum (`StrokeOp`)

Human gestures, Root Boundary Pin vectors, AI streaming stylus tokens (`RFC-005`), and the three-phase kernel reducer share **one 1:1 zero-translation, strictly reversible `StrokeOp` enum** where every forward op has a closed adjoint inverse[^whitepaper-v8]:

```rust
/// Strictly reversible full-stack unique primitive (v3.0 / v8.0 SF):
/// Four closed reversible pairs + declarative Field mount.
#[repr(C)]
#[derive(Clone, Debug)]
pub enum StrokeOp {
    // ================= Phase 1: Abelian Projective Metric Perturbation (Inverse = -delta_tnz_rho) =================
    Push {
        target: StrokeId,
        at_u: f32,
        delta_tnz_rho: [f32; 4], // (tangential dt, normal dn, lifted depth dz, log-radius delta drho)
        sigma_rad: f32,          // Enforces ||(dt, dn)|| < sqrt(e) * sigma for fold-free diffeomorphism
        prev_only: bool,         // false = dual-frame covariant edit; true = contravariant Verlet impulse
    },

    // ================= Phase 2: Piecewise Rational Spline Knot Reparameterization (Exact Inverse Pair) ============
    Split {
        target: StrokeId,
        at_u: f32,
        out_second_id: StrokeId,
    }, // Descending-u RP^3 De Casteljau knot insertion (1 -> 2, exact inverse of Join)
    Join {
        first: StrokeId,
        second: StrokeId,
        merged_id: StrokeId,
    }, // Lossless segment-slice concatenation without degree reduction (2 -> 1, exact inverse of Split)

    // ================= Phase 3A: Hypergraph Birth / Death (Exact Inverse Pair via tombstone_slot) =================
    Draw {
        new_id: StrokeId,
        parent_loop: Option<StrokeId>,
        anchors: SmallVec<[IntrinsicAnchor; 4]>,
        closed: bool,
    },
    Fork {
        proto_id: StrokeId,
        new_id: StrokeId,
        parent_loop: Option<StrokeId>,
        at_anchor: IntrinsicAnchor,
    },
    Erase {
        target: StrokeId,
        tombstone_slot: u32,
    }, // Absorbing zero element (exact inverse of Draw/Fork; pre-state archived for rewind)

    // ================= Phase 3B: Topological Rewiring & Unary Field Binding =======================================
    Snap {
        source: AttachmentSource,
        target: AttachmentTarget,
    }, // Latch endpoint, MembranePin (incl. RootBoundaryPin), or parent_loop (inverse: Unsnap)
    Unsnap {
        source: AttachmentSource,
        target: AttachmentTarget,
    }, // Detach endpoint, MembranePin, or parent_loop (exact inverse of Snap)
    Field {
        host_loop: StrokeId,
        fn_handle: Option<FieldFnHandle>,
    }, // Mount / swap / unmount Read-Only Storage SSA unary FieldFnHandle
}

/// MVCC commit envelope: branch_id == None writes to Committed; Some(k) stages into read-only Overlay_k.
pub struct TransactionEnvelope {
    pub envelope_id: u64,
    pub branch_id: Option<u64>, // None = Committed world; Some(k) = MVCC Overlay_k ('?' ghost preview until commit_branch(k))
    pub op: StrokeOp,
}
```

---

## 5. High-Performance Physical Memory Layout & GPU-Resident Incremental Sync (ECS-Parity & GPU-Resident Memory)

To guarantee CPU SIMD throughput on par with native Archetype ECS engines (e.g., Flecs / Bevy) and zero PCIe bottlenecks at 100k+ dynamic entities, `mo2d-stroke` enforces four physical layout contracts[^whitepaper-v8]:

### 5.1 Logical Fractal Tree, Physical Lineage-Bucketed Flat SoA
Heap-allocated pointer trees (`Vec<Box<Node>>`) are strictly forbidden. Instances forked from the same `proto_source` cluster contiguously in a **Lineage Bucket Slice**, indexed by a cache-line-aligned header and a 64-bit component bitset (populated **exclusively** from `Committed` strokes—never polluted by MVCC `Overlay_k` drafts):

```rust
#[repr(C, align(64))] // Strictly aligned to 64-byte CPU Cache Line
pub struct LineageBucketHeader {
    pub proto_id: StrokeId,            // Shared prototype seed ID
    pub instance_count: u32,           // Active Committed instances in bucket (contiguous, swap-remove on destroy)
    pub shared_seg_range: (u32, u32),  // Read-only prototype ProjectiveRationalSegment slice (CoW zero-copy)
    pub host_parents_ptr: u32,         // Contiguous parent loop ID array offset for batch SIMD sweep
    pub scalar_slots_ptr: u32,         // Contiguous f32 arc-length scalar slots (zero geometry transform for logic badges)
}

/// 64-bit lineage bitset acceleration metadata on Committed closed loop headers (O(1) multi-component filtering)
#[repr(C)]
pub struct LoopAccelMeta {
    /// Prototype-lineage Bloom/BitSet mask of direct Committed child loops.
    /// Querying "entities holding both Fire + Weapon badges" compiles to one bitwise instruction: (mask & QUERY) == QUERY
    pub child_lineage_mask: u64,
    /// Lazy-baked low-resolution SDF atlas tile handle for sub-pixel Nyquist fallback at macroscopic scales
    pub cached_sdf_atlas_tile: u32,
    pub dirty_epoch: u32,
}
```

### 5.2 Topological Latching Iron Law (Closed by Elastic Membrane Invariant)
High-frequency continuous physics frames (`60–240 Hz`) are strictly decoupled from low-frequency discrete topological mutations:
* During regular **Phase-1** evolution frames, the kernel never executes floating-point Point-in-Loop containment tests to re-infer component ownership. It trusts the latched `parent_loop`, `child_lineage_mask`, and `MembranePin` integer indices unconditionally ($O(1)$ lookup), while the **Elastic Membrane Invariant** keeps visual containment geometrically synchronized with `parent_loop`.
* Topological pointers and `child_lineage_mask` bits update incrementally **only** upon explicit Phase-3 `Draw`/`Fork`/`Erase`/`Snap`/`Unsnap` commits, `commit_branch(k)` MVCC merges, or GPU narrow-band `(L => R)` trigger matches.

### 5.3 GPU-Resident Arena & Dirty-Slice Sync
* The double-buffered 64-byte `ProjectiveRationalSegment` pool $(\Gamma_t, \Gamma_{t-\Delta t})$ resides permanently in GPU Storage Buffers (`0` CPU $\leftrightarrow$ GPU vertex copy during ordinary physics frames).
* After sparse CPU Phase-2/3 mutations or `commit_branch(k)` merges, only modified byte spans are packaged as `DirtyBufferSlice { offset_bytes: u32, len_bytes: u32 }` and streamed via a Staging RingBuffer (typical frame delta $< 4\,\text{KB}$).
