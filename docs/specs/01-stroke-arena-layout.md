---
type: Reference
title: "RFC-001 (v5.1 SF): Stroke Arena Layout, StrokeOp Reduction & GPU-Resident Memory Spec"
description: Exact #[repr(C)] zero-copy CPU-GPU-Wasm arena SoA layout for double-buffered Stroke entities, Lineage-Bucketed Flat SoA (LineageBucketHeader + 64-bit child_lineage_mask), Topological Latching, GPU-resident DirtyBufferSlice sync, MembranePin portal tables, FieldPayload { None, TensorBuffer, WastFn }, Three-Phase Stratified Commit, and direct enum StrokeOp + TransactionEnvelope.
tags: [rfc-001, spec, stroke-field, mo2d-stroke, stroke-op, memory-layout, arena, soa, lineage-bucket, gpu-resident, xpbd, commit, dsl]
status: draft
generated: { by: zcode-agent/gemini-4-hydrogen, at: "2026-12-18T09:26:00Z" }
sources:
  - id: whitepaper-v5
    resource: ../whitepaper-v5.md
    title: mo2d Technical Whitepaper v5.1 (Stroke–Field Architecture)
---

**English** | [简体中文](01-stroke-arena-layout.zh-CN.md)

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# RFC-001: Stroke Arena Layout, Lineage-Bucketed SoA & Three-Phase Commit Spec
**Version: v5.1 SF / v1.3 (`StrokeOp` Direct Three-Phase Enum & GPU-Resident Dirty-Slice Sync)**
**Module: `mo2d-stroke` | Status: Draft Standard | Goal: CPU-GPU-Wasm Zero-Copy Alignment & Zero-Translation Direct `StrokeOp`**

---

## 1. Core Geometric & Topological Data Structures (Arena SoA Layout)

To maximize cache hit rates for GPU Compute/Fragment tile culling and Wasm SIMD linear scans, all strokes and closed Jordan loops use **Generational Arena IDs** strictly aligned to the C ABI[^whitepaper-v5]:

```rust
#[repr(C)]
#[derive(Copy, Clone, Debug, PartialEq, Eq, Hash)]
pub struct StrokeId {
    pub index: u32,
    pub generation: u32,
}

/// Quadratic Rational Bézier Segment
/// Exactly represents straight lines, circular arcs, and arbitrary conics;
/// cubic Cardano analytical roots yield exact GPU SDF distance.
#[repr(C, align(16))]
#[derive(Copy, Clone, Debug)]
pub struct RationalQuadSegment {
    pub p0: [f32; 2],   // Start point (x, y)
    pub p1: [f32; 2],   // Control point (x, y)
    pub p2: [f32; 2],   // End point (x, y)
    pub w1: f32,        // Rational weight (w1 = 1.0 for parabola; w1 = cos(theta/2) for exact arc)
    pub r0: f32,        // Start pressure radius r(0) >= 0
    pub r1: f32,        // Midpoint envelope control radius
    pub r2: f32,        // End pressure radius r(1) >= 0
    pub _pad: [f32; 2], // 16-byte SIMD / std140 alignment padding
}

/// Sole atomic substance of the SF Architecture: double-buffered stiffened directed stroke
#[repr(C)]
pub struct Stroke {
    pub id: StrokeId,
    pub parent_loop: Option<StrokeId>, // Direct spatial parent loop (forms T_loop forest; None = root canvas)
    pub proto_source: Option<StrokeId>,// Prototype lineage pointer pi: G' -> G

    // Double-buffered segment slices (index into contiguous SegmentBuffer; zero velocity registers)
    pub curr_seg_range: (u32, u32),    // gamma_t: current-frame skeleton & radii
    pub prev_seg_range: (u32, u32),    // gamma_{t-dt}: afterimage skeleton (shares read-only page at rest)

    pub stiffness_k: f32,              // Semantic stiffness k in [0.0, 1.0]
    pub z_timestamp: u64,              // Creation/flip partial order timestamp (sibling Z-occlusion)
    pub flags: u32,                    // bit0: IS_CLOSED_LOOP, bit1: CLIP_CHILDREN, bit2: IS_SUPERPOSITION
    pub aabb: [f32; 4],                // [min_x, min_y, max_x, max_y] inflated by stroke radius r
}

/// Homoiconic Live World: zero editor-mode vs. export-mode flags.
/// "Pause" = top-level clock loop step wire delta_t = 0; "Export" = Viewport Loop spatial framing.
pub mod stroke_flags {
    /// End-to-end geometric Jordan loop predicate (||gamma(1) - gamma(0)|| <= min(r0, r1))
    pub const IS_CLOSED_LOOP: u32   = 1 << 0;
    /// Interior winding-number clipping switch (clips children escaping D(l) via SDF)
    pub const CLIP_CHILDREN: u32    = 1 << 1;
    /// Translucent AI/predictor superposition candidate branch excluded from deterministic physics
    pub const IS_SUPERPOSITION: u32 = 1 << 2;
    // Note: Privileged flags like IS_GUIDE / IS_EDITOR_ONLY / IS_HIDDEN_IN_EXPORT are strictly forbidden!
}
```

---

## 2. Membrane Portal Pin Table & Binary External Field Payloads

Strictly enforces the **Membrane Locality Axiom** (no cross-loop piercing wires) and the **Binary External Primitive Collapse**[^whitepaper-v5]:

```rust
/// Membrane Portal Pin (two-sided relay contact at parameter u* in [0, 1] on parent loop wall)
#[repr(C)]
pub struct MembranePin {
    pub host_loop: StrokeId,
    pub param_u: f32,                  // Normalized arc-length position u* in [0.0, 1.0] on loop wall
    pub inner_attached: Option<(StrokeId, Endpoint)>, // Inner child wire attachment endpoint
    pub outer_attached: Option<(StrokeId, Endpoint)>, // Outer sibling wire attachment endpoint
    pub signal_val: [f32; 4],          // Cross-membrane transient buffer (scalar / R^2 vector / effect tag)
}

/// Sole permitted read-only binary external field payloads (mounted onto closed Jordan loops)
pub enum FieldPayload {
    None,
    /// D-dimensional sampled tensor field [0,1]^D -> R^C
    /// (D=1: PCM audio / TTF font bytes / 3D Winged-Edge; D=2: RGBA image; D=3: video / 3D SDF)
    TensorBuffer {
        tensor_id: u32,
        dims: u8,                      // 1, 2, or 3
        channels: u8,                  // 1..=4
        rbf_inv_chain: Vec<RbfWarpOp>, // History Gaussian chain for fold-free D=2 inverse sampling
    },
    /// Stateless pure function field chip (including bytecode lowered from L => R visual rewrite rules)
    WastFn {
        module_hash: [u8; 32],
        compiled_fn_idx: u32,
    },
}

/// Single-step Gaussian RBF displacement kernel satisfying det(J) > 0 diffeomorphism constraint
#[repr(C)]
#[derive(Copy, Clone)]
pub struct RbfWarpOp {
    pub center: [f32; 2],
    pub displacement: [f32; 2],        // Enforces ||v|| < sqrt(e) * sigma
    pub sigma: f32,
    pub mode: WarpGaugeMode,           // Covariant (shape edit) | Contravariant (afterimage impulse)
}
```

---

## 3. Three-Phase Stratified Algebraic Reduction (`Three-Phase Stratified Commit`)

At frame end, `commit_frame(dt_curr, dt_prev)` reduces all pending `TransactionEnvelope` (`StrokeOp`) records in a lock-free three-phase order (splitting legacy `Splice` cleanly into Phase-2 `Snap` and Phase-3 `Cut`):

1. **Phase 1 — Abelian Continuous Geometry Phase (`StrokeOp::Push` & XPBD)**
   * Accumulate `StrokeOp::Push` covariant displacements $\sum \Delta \gamma_{\text{cov}}$ in parallel (applied identically to both `curr` and `prev` buffers) alongside physical acceleration impulses $\sum \mathbf{a}_t$ and contravariant `.prev` slingshot impulses (`prev_only = true`).
   * Execute time-corrected Position Verlet integration:
     $$\tilde{\mathbf{p}}_{t+\Delta t} = \mathbf{p}_t + (\mathbf{p}_t - \mathbf{p}_{t-\Delta t_{\text{prev}}})\frac{\Delta t}{\Delta t_{\text{prev}}} + \mathbf{a}_t \frac{\Delta t + \Delta t_{\text{prev}}}{2}\Delta t$$
   * Run 4–8 local XPBD projection iterations enforcing arc-length preservation (weighted by effective stiffness $k_{\text{eff}}(z)$) and non-overlapping sibling capsule SDF separation, then swap buffer pointers to archive the afterimage.

2. **Phase 2 — Join-Semilattice Monotone Growth Phase (`Draw`, `Fork`, `Snap`)**
   * Idempotently merge all `StrokeOp::Draw`, `StrokeOp::Fork`, and newly formed `StrokeOp::Snap` endpoint/portal/parent bindings.
   * When a `Fork` or magnification probe targets a dormant baked typography glyph, trigger Copy-on-Write outline expansion into closed Bézier loops.

3. **Phase 3 — Ordered Manifold Split & Zero Absorption Phase (`Cut`)**
   * **Zero Absorption**: Build the destroyed-entity hash set $D^-$ from `StrokeOp::Cut { target, at_u: None }`; any displacement, snap, or split targeting an entity in $D^-$ is absorbed and discarded ($0 \otimes \delta = 0$).
   * **Descending-Parameter Split**: For multiple transverse `StrokeOp::Cut { target, at_u: Some(u) }` points $\{u_1, \dots, u_m\}$ on the same stroke, apply De Casteljau subdivision strictly in descending order $1.0 > u_{(m)} > \dots > u_{(1)} > 0.0$ from end to start so earlier cut coordinates never drift.

---

## 4. Direct Kernel Transaction Enum (`StrokeOp` & `TransactionEnvelope`)

In `mo2d-stroke`, human gesture outputs, AI streaming stylus lines (`RFC-005`), and the three-phase reduction queue share a **1:1 zero-translation `StrokeOp` enum**:

```rust
/// Unique full-stack atomic transaction primitive:
/// Simultaneously serves as gesture compiler output, AI stylus deserialization target, and three-phase reducer input.
#[repr(C)]
#[derive(Clone, Debug)]
pub enum StrokeOp {
    // ================= Phase 1: Abelian Continuous Geometry Perturbation (GPU-Resident) =================
    /// Field push perturbation: prev_only=false applies covariant shape/radius edit;
    /// prev_only=true drags the .prev afterimage to inject a contravariant Verlet impulse.
    Push {
        target: StrokeId,
        at_u: f32,
        delta_tnr: [f32; 3], // (tangential dt, normal dn, radius delta dr)
        sigma_rad: f32,      // Enforces ||(dt, dn)|| < sqrt(e) * sigma for fold-free diffeomorphism
        prev_only: bool,
    },

    // ================= Phase 2: Join-Semilattice Monotone Growth (ACI Idempotent Union) =================
    /// Direct stroke creation: minimum-curvature-energy spline fits C^1 rational quadratic Bézier arcs
    Draw {
        new_id: StrokeId,
        parent_loop: Option<StrokeId>,
        guide_basis: Option<StrokeId>,
        anchors: SmallVec<[IntrinsicAnchor; 4]>,
        closed: bool,
    },
    /// Prototype clone: zero-copy CoW segment slice sharing, updating parent child_lineage_mask
    Fork {
        proto_id: StrokeId,
        new_id: StrokeId,
        parent_loop: Option<StrokeId>,
        at_anchor: IntrinsicAnchor,
    },
    /// Magnetic latch: establishes endpoint attachment, MembranePin relay, or parent-loop containment
    Snap {
        source: AttachmentSource,
        target: AttachmentTarget,
    },

    // ================= Phase 3: Topological Dissolution & Zero Absorption (Descending Order) =================
    /// Transverse split or annihilation: at_u = None enters D^- zero-element set;
    /// at_u = Some(u) executes descending-u De Casteljau subdivision (1.0 > u_(m) > ... > u_(1) > 0.0).
    Cut {
        target: StrokeId,
        at_u: Option<f32>,
    },
}

/// Superposition wrapper: is_ghost = true renders '?' breathing dashed preview until 'pick' collapses it.
pub struct TransactionEnvelope {
    pub envelope_id: u64,
    pub is_ghost: bool,      // true => ?push / ?draw / ?fork / ?snap / ?cut
    pub op: StrokeOp,
}
```

---

## 5. High-Performance Physical Memory Layout & GPU-Resident Incremental Sync (ECS-Parity & GPU-Resident Memory)

To guarantee that the fractal closed-loop topology $\mathcal{T}_{\text{loop}}$ achieves CPU SIMD throughput on par with native Archetype ECS engines (e.g., Flecs / Bevy) and eliminates PCIe bandwidth bottlenecks across 100k+ dynamic entities, `mo2d-stroke` enforces four physical layout contracts[^whitepaper-v5]:

### 5.1 Logical Fractal Tree, Physical Lineage-Bucketed Flat SoA
Heap-allocated pointer trees (`Vec<Box<Node>>`) are strictly forbidden. Every stroke or sub-loop forked from the same prototype `proto_source` automatically clusters inside a contiguous **Lineage Bucket Slice** in the physical arena, indexed by a cache-line-aligned header and a 64-bit component bitset:

```rust
#[repr(C, align(64))] // Strictly aligned to 64-byte CPU Cache Line
pub struct LineageBucketHeader {
    pub proto_id: StrokeId,            // Shared prototype seed ID
    pub instance_count: u32,           // Active instances in bucket (packed contiguously, swap-remove on destroy)
    pub shared_seg_range: (u32, u32),  // Read-only prototype curve segment slice shared by un-forked CoW instances
    pub host_parents_ptr: u32,         // Contiguous parent loop ID array offset for batch SIMD sweep
    pub scalar_slots_ptr: u32,         // Contiguous f32 arc-length scalar slots (zero geometry transform overhead for logic badges)
}

/// 64-bit lineage bitset acceleration metadata on closed loop headers (O(1) multi-component filtering)
#[repr(C)]
pub struct LoopAccelMeta {
    /// Prototype-lineage Bloom/BitSet mask of direct child loops (interior active badge components).
    /// Querying "entities holding both Fire + Weapon badges" compiles to one bitwise instruction: (mask & QUERY) == QUERY
    pub child_lineage_mask: u64,
    /// Lazy-baked low-resolution SDF atlas tile handle for sub-pixel Nyquist fallback at macroscopic scales
    pub cached_sdf_atlas_tile: u32,
    pub dirty_epoch: u32,
}
```

### 5.2 Topological Latching Iron Law
High-frequency continuous physics frames (`60–240 Hz`) are strictly decoupled from low-frequency discrete topological mutations:
* During regular **Phase-1** evolution frames, the kernel is strictly forbidden from executing floating-point geometric Point-in-Loop containment tests to re-infer component ownership. It trusts the latched `parent_loop`, `child_lineage_mask`, and `MembranePin` integer indices unconditionally ($O(1)$ lookup, immune to physics motion or floating-point rounding drift).
* Topological pointers and parent `child_lineage_mask` bits are updated incrementally **only** upon explicit Phase-2/3 `Snap` or `Cut` commits (or `pick` ghost adoption) or when the GPU narrow-band collision buffer reports a `(L => R)` rewrite trigger match.

### 5.3 GPU-Resident Arena & Dirty-Slice Sync
* The double-buffered control-point pool `SegmentBuffer` $(\gamma_t, \gamma_{t-\Delta t})$ resides permanently in GPU Storage Buffers (`0` CPU $\leftrightarrow$ GPU vertex copy during ordinary physics frames).
* After sparse Phase-2/3 topological insertions, deletions, or splits on CPU, only modified byte spans are packaged as `DirtyBufferSlice { offset_bytes: u32, len_bytes: u32 }` and streamed through a Staging RingBuffer (typical frame delta $< 4\,\text{KB}$).
