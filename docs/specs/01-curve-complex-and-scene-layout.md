---
type: Design Document
title: "RFC-001 (v9.0): CurveComplex Arena Layout, Inductive SceneTree, WorldMachine & Tri-Equal Op"
description: Normative memory layout and state-transition specification for mo2d v9.0 Axioms 1, 2 & 4 — pure 2D CurveComplex with shared-edge half-edge faces, static PosWeight > 0, BilateralColor, intrinsically acyclic SceneTree, WorldMachine invariants, and tri-equal Op (Deform, Edit, Branch).
tags: [rfc-001, v9.1, v9.0, curve-complex, half-edge, scene-tree, world-machine, op, mvcc, arena, sparse-track]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-25T15:11:37Z" }
sources:
  - id: whitepaper-v9
    resource: /whitepaper-v9.md
    title: "This bundle: Technical Whitepaper v9.0"
---

**English** | [简体中文](01-curve-complex-and-scene-layout.zh-CN.md)

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# RFC-001 (v9.0): `CurveComplex` Arena Layout, Inductive `SceneTree`, `WorldMachine` & Tri-Equal `Op`

**Status:** Normative (`v9.0`) | **Formal Mirror:** `formal/Mo2dV9/{CurveComplex,SceneTree,CoCreateAndCaps,WorldMachine}.lean`[^whitepaper-v9]

---

## 1. Orthogonal `WorldState` Partition

Canonical world truth is partitioned into strictly orthogonal stores (with MVCC candidate branches held in `MvccWorld` wrapping `WorldState`):

```rust
pub struct WorldState {
    pub complex: CurveComplex,                         // Axiom 1: pure 2D geometry (V, E, F)
    pub scene: SceneNode,                              // Axiom 2: intrinsically acyclic compositing tree
    pub matters: Vec<Matter>,                          // Axiom 3: invisible high-dimensional drivers
    pub warp_edges: Vec<WarpEdge>,                     // Axiom 3: acyclic WarpDAG edges
    pub warp_rank: BTreeMap<MatterId, u32>,            // Axiom 3: topological rank cache
    pub assets: Vec<EncapsulatedAsset>,                // Axiom 4: encapsulated Builder/Driver assets
    pub public_ports: Vec<PortSpec>,                   // Axiom 4: top-level port declarations
    pub port_values: BTreeMap<PortId, Scalar>,         // Axiom 4: current port values
    pub vertex_topo_epoch: BTreeMap<VertexId, Epoch>,  // Axiom 4: per-vertex topo epochs
    pub edge_topo_epoch: BTreeMap<EdgeId, Epoch>,      // Axiom 4: per-edge topo epochs
    pub human_protected: BTreeSet<VertexId>,           // Axiom 4: protected vertices
    pub human_protected_keyframes: BTreeSet<KeyframeAddress>, // Axiom 4: protected keyframes
    pub exact_3d_residuals: BTreeMap<VertexId, ProtectedResidual>,
    pub op_log: Vec<WorldOp>,
}
```

No geometry struct carries layer-parent pointers, clipping flags, or editor-only privilege bits.

---

## 2. Axiom 1 — `CurveComplex` SoA / Arena Layout

> **Implementation Note (CPU Oracle vs. GPU Packing):** The `#[repr(C)]` `f32` structs below specify the **target GPU-packed buffer layout** (`mo2d-gpu`). The deterministic CPU oracle (`crates/mo2d-core/src/{curve_complex,world_machine}.rs`) mirrors `formal/Mo2dV9/` using exact integer milli-units (`Scalar = i64`), inline `BilateralColor` (`[f64; 4]`), and MVCC branch overlays held in `MvccWorld` wrapping `WorldState`.

### 2.1 Dual-Buffered `Vertex` (`32 Bytes`, 32-Byte Aligned)
Vertices support T-junctions and Y-junctions natively because edges reference `VertexId` rather than duplicating endpoints:

```rust
#[repr(C, align(32))]
pub struct VertexRecord {
    pub x: f32, pub y: f32, pub rho: f32,             // Current (position + unbounded log-radius)
    pub prev_x: f32, pub prev_y: f32, pub prev_rho: f32, // Snapshot/Lagrangian previous state
    pub topo_epoch: u32,                               // Monotonic per-vertex topology epoch
    pub flags: u32,                                    // Reserved (0; zero privilege bits)
}
```

Physical half-width is decoded via $r = r_{\text{unit}} e^{\rho} > 0$, eliminating negative/zero-radius singularities under arbitrary additive deformation.

### 2.2 `CurveEdge` with Static `PosWeight > 0` & `BilateralColor` (`64 Bytes = 1 Cache Line`)
Every edge is a quadratic rational Bézier curve with **static strictly positive rational weight** ($w > 0$, no spurious 2nd-order Verlet dynamics on $w$) and endpoint bilateral color fibers:

```rust
#[repr(C, align(64))]
pub struct CurveEdgeRecord {
    pub v_start: u32,
    pub v_end: u32,
    pub ctrl_x: f32, pub ctrl_y: f32, pub ctrl_rho: f32,
    pub pos_weight: f32,            // Strictly > 0.0 (validated at construction / projection)
    pub topo_epoch: u32,            // Incremented on every split/join/rewire
    pub color_start_idx: u32,       // Index into BilateralColor table at u = 0
    pub color_end_idx: u32,         // Index into BilateralColor table at u = 1
    pub stroke_softness: f32,       // Transverse edge falloff / diffusion softness
    pub _pad: [u32; 6],
}

#[repr(C)]
pub struct BilateralColor {
    pub left_rgba: [f32; 4],        // Linear premultiplied RGBA on left side of oriented edge
    pub right_rgba: [f32; 4],       // Linear premultiplied RGBA on right side (== left => gradient stroke)
    pub softness: f32,              // Diffusion kernel width (0 = crisp cel boundary)
    pub _pad: [f32; 3],
}
```

### 2.3 Oriented `HalfEdge` & `Face` (Zero-Gap Shared-Edge Coloring)
Every closed `Face` stores a contiguous slice of oriented half-edges (`edge_id`, `forward: bool`) forming a strictly closed cycle (`StrictFaceClosed`):

```rust
#[repr(C)]
pub struct HalfEdgeRef {
    pub edge_id: u32,
    pub forward: u32,               // 1 = v_start -> v_end, 0 = v_end -> v_start
}

pub struct FaceRecord {
    pub face_id: u32,
    pub boundary_offset: u32,       // Slice start in HalfEdgeRef buffer
    pub boundary_len: u32,          // Always >= 1
    pub fill_style: FillStyle,      // Solid | DiffusionHarmonic | MatterTexture(BitmapMatterId)
    pub topo_epoch: u32,
}
```

Adjacent faces share the exact same `CurveEdgeRecord` with opposite `forward` orientation (`he` and `he.flip`). Any vertex or control-point deformation moves both adjacent boundaries identically (`shared_edge_deform_zero_gap`).

### 2.4 Atomic Shared-Edge Split (`splitEdge_preserves_shared_seam`)
Splitting `edge_id` at parameter $u \in (0, 1)$ via exact rational de Casteljau subdivision:
1. Allocates one new `Vertex` at the split point and two child `CurveEdge`s (`e_left`, `e_right`), preserving strictly positive `PosWeight > 0`.
2. Atomically rewrites **every** `Face` boundary referencing `(edge_id, true)` into `[(e_left, true), (e_right, true)]` and `(edge_id, false)` into `[(e_right, false), (e_left, false)]`.
3. Updates `SceneTree` edge payload references and increments `topo_epoch`.
4. Concurrent multi-splits on the same edge sort split parameters in **strictly descending order** (`descending_multi_split_exact`), guaranteeing confluent partitioning with zero index drift.

---

## 3. Axiom 2 — Intrinsically Acyclic `SceneTree`

Parent-child cycles are unrepresentable by construction via an inductive tree structure (serialized/deserialized in pre-order traversal, never via unconstrained flat parent pointers):

```rust
pub enum BlendMode { Normal, Multiply, Screen, Add }

pub enum DrawPayload {
    Empty,
    Edges(Vec<u32>),
    Faces(Vec<u32>),
    MatterVisual(u32),              // Visualizable projection of a Matter entity
}

pub struct SceneNode {
    pub id: u32,
    pub visible: bool,
    pub opacity: u16,               // Fixed-point 0..=1000
    pub blend: BlendMode,
    pub clip_face: Option<u32>,     // Must reference an existing closed FaceId
    pub payload: DrawPayload,
    pub children: Vec<SceneNode>,   // Strictly inductive acyclicity
    pub asset_ref: Option<u32>,     // Optional EncapsulatedAsset id
    pub asset_kind: Option<AssetKind>, // Explicit Owned | External (None => legacy children.is_empty())
    pub sealed: bool,               // Legacy .mo2d/v9.0 wire compatibility
}
```

Visibility, blend mode, and `clip_face` mutations are strictly orthogonal (`setVisible_preserves_clip_blend`, `setBlend_preserves_clip`, `invisible_node_emits_empty`). Ownership and scope rules for `asset_ref` / `asset_kind` are defined once in [RFC-004 §4](04-cocreate-diff-and-asset-protocol.md); legacy `sealed` is retained solely for `.mo2d/v9.0` wire compatibility.

**Zero Spatial Transform Invariant:** `SceneNode` intentionally omits any local `transform`/`offset` field. Within a single `CurveComplex`, adjacent `SceneNode`s share `CurveEdge`s via opposite `HalfEdge`s—per-node transforms would violate `shared_edge_deform_zero_gap` and couple occlusion reordering to spatial jumps. Relative placement frames needed across independent `EncapsulatedAsset` instances (with isolated `private_complex`) belong strictly to **`WarpDAG` spatial mounting anchors / sockets**, not `SceneTree` parent-child edges.

---

## 4. Axiom 4 — Tri-Equal `Op` & `WorldMachine` Step

Every mutation from Human, Code, or AI lowers into three orthogonal `Op` classes stepped through `WorldMachine`:

1. **`Op::Deform`** — Snapshot-basis Abelian deltas (`DeformVertex`, `DrivePort`) and `LawfulLens` writes satisfying identity, inverse, commutativity, and lossless coalescing (`deform_coalesce`).
2. **`Op::Edit`** — Discrete structural edits (`SplitEdge`, `SetNodeVisible`, `SetNodeBlend`, `SetNodeClip`, `AddWarpEdge`, `ProtectVertex`, `UnprotectVertex`, `SetTrackKeyframe`, `RemoveTrackKeyframe`, `ProtectKeyframe`, plus legacy `SetNodeSealed`) guarded by `expected_epoch`, `WarpDagAcyclic`, `.heteromorphic => Step`, active structural scope, and `human_protected_safety`.
3. **`Op::Branch`** — MVCC isolated overlays managed by `MvccWorld` (`ForkBranch`, `StepBranch`, `CheckMergeBranch`, `DiscardBranch`), preserving zero pollution (`worldBranch_zero_pollution`) and full-world well-formedness (`worldBranch_merge_preserves_wf`).
