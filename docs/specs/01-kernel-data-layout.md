---
type: Reference
title: "RFC-001: Double-Buffered Topological Store & Three-Phase Algebraic Reduction Memory Spec"
description: Exact #[repr(C)] zero-copy CPU-GPU-Wasm arena SoA layout for double-buffered RibbonStroke entities, MembranePin portal tables, LoopPayload binary tensors/WastFn chips, Three-Phase Stratified Commit reduction, and the AI-native Compact Prototype-Diff S-DSL protocol.
tags: [rfc-001, spec, memory-layout, arena, xpbd, commit, dsl]
status: draft
generated: { by: zcode-agent/gemini-4-hydrogen, at: "2026-12-17T08:01:16Z" }
sources:
  - id: whitepaper-v4
    resource: ../whitepaper-v4.md
    title: mo2d Technical Whitepaper v4.2
---

**English** | [简体中文](01-kernel-data-layout.zh-CN.md)

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# RFC-001: Double-Buffered Topological Store & Three-Phase Algebraic Reduction Memory Spec
**Module: `mo2d-core / store` | Status: Draft Standard | Goal: CPU-GPU-Wasm Zero-Copy Alignment & Minimal AI Protocol**

---

## 1. Core Geometric & Topological Data Structures (Arena SoA Layout)

To maximize cache hit rates for GPU Compute/Fragment tile culling and Wasm SIMD linear scans, all strokes and closed Jordan loops use **Generational Arena IDs** strictly aligned to the C ABI[^whitepaper-v4]:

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

/// Sole atomic substance: double-buffered stiffened directed ribbon stroke
#[repr(C)]
pub struct RibbonStroke {
    pub id: StrokeId,
    pub parent_loop: Option<StrokeId>, // Direct spatial parent loop (forms T_loop forest; None = root canvas)
    pub proto_source: Option<StrokeId>,// Prototype lineage pointer pi: G' -> G

    // Double-buffered segment slices (index into contiguous SegmentBuffer; zero velocity registers)
    pub curr_seg_range: (u32, u32),    // gamma_t: current-frame skeleton & radii
    pub prev_seg_range: (u32, u32),    // gamma_{t-dt}: afterimage skeleton (shares read-only page at rest)

    pub stiffness_k: f32,              // Semantic stiffness k in [0.0, 1.0]
    pub z_timestamp: u64,              // Creation/flip partial order timestamp (sibling Z-occlusion)
    pub flags: u32,                    // bit0: IS_CLOSED_LOOP, bit1: CLIP_CHILDREN, bit2: IS_GHOST
    pub aabb: [f32; 4],                // [min_x, min_y, max_x, max_y] inflated by stroke radius r
}
```

---

## 2. Membrane Portal Pin Table & Binary External Payloads

Strictly enforces the v4.2 **Membrane Locality Axiom** (no cross-loop piercing wires) and the **Binary External Primitive Collapse**[^whitepaper-v4]:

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

/// Sole permitted read-only binary external payloads (attached to closed loop entities)
pub enum LoopPayload {
    None,
    /// D-dimensional sampled tensor field [0,1]^D -> R^C
    /// (D=1: PCM audio / TTF font bytes; D=2: RGBA image; D=3: video tensor)
    TensorBuffer {
        tensor_id: u32,
        dims: u8,                      // 1, 2, or 3
        channels: u8,                  // 1..=4
        rbf_inv_chain: Vec<RbfWarpOp>, // History Gaussian chain for fold-free D=2 inverse sampling
    },
    /// Stateless pure function chip (including bytecode lowered from L => R visual rewrite rules)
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

At frame end, `commit_frame(dt_curr, dt_prev)` reduces all pending `EffectDelta` records in a lock-free three-phase order:

1. **Phase 1 — Abelian Continuous Geometry Phase (Abelian Displacement & XPBD)**
   * Accumulate covariant displacements $\sum \Delta \gamma_{\text{cov}}$ in parallel (applied identically to both `curr` and `prev` buffers) alongside physical acceleration impulses $\sum \mathbf{a}_t$.
   * Execute time-corrected Position Verlet integration:
     $$\tilde{\mathbf{p}}_{t+\Delta t} = \mathbf{p}_t + (\mathbf{p}_t - \mathbf{p}_{t-\Delta t_{\text{prev}}})\frac{\Delta t}{\Delta t_{\text{prev}}} + \mathbf{a}_t \frac{\Delta t + \Delta t_{\text{prev}}}{2}\Delta t$$
   * Run 4–8 local XPBD projection iterations enforcing arc-length preservation (weighted by effective stiffness $k_{\text{eff}}(z)$) and non-overlapping sibling capsule SDF separation, then swap buffer pointers to archive the afterimage.

2. **Phase 2 — Join-Semilattice Monotone Growth Phase**
   * Idempotently merge all `Inject(Stroke)`, `Fork(ProtoId, Transform)`, and newly formed `Weld(A, B)` attachments.
   * When a `Fork` or magnification probe targets a dormant baked typography glyph, trigger Copy-on-Write outline expansion into closed Bézier loops.

3. **Phase 3 — Ordered Manifold Split & Zero Absorption Phase**
   * **Zero Absorption**: Build the destroyed-entity hash set $D^-$ for the frame; any displacement, weld, or split targeting an entity in $D^-$ is absorbed and discarded ($0 \otimes \delta = 0$).
   * **Descending-Parameter Split**: For multiple transverse cuts $\{u_1, \dots, u_m\}$ on the same stroke, apply De Casteljau subdivision strictly in descending order $1.0 > u_{(m)} > \dots > u_{(1)} > 0.0$ from end to start so earlier cut coordinates never drift.

---

## 4. AI First-Class Citizen Read/Write Protocol (Compact Prototype-Diff DSL)

AI never reads or emits raw dense float arrays; it synchronizes bidirectionally with the store via compact prototype-diff S-expressions:

```lisp
;; Isomorphic S-DSL example: fork a frog seed, inflate its belly, and weld a jump SFX loop
(tx (frame 1042)
  (fork $frog_01 (from @seed/amphibian_base) (at 120.0 340.0))
  (morph $frog_01/belly (mode covariant) (rbf (center 125.0 350.0) (vec 18.0 6.0) (sigma 32.0)))
  (fork $sfx_jump (from @seed/synth_boing) (into $frog_01))
  (splice (weld $frog_01/pin_ground_hit -> $sfx_jump/pin_trigger))
  ;; Translucent AI ghost proposal awaiting human Collapse click
  (ghost $opt_wings (prob 0.84)
    (fork $w (from @seed/bat_wings) (into $frog_01))))
```
