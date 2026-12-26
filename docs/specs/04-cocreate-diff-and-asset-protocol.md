---
type: Design Document
title: "RFC-004: Human-AI Round-Trip Co-Creation, Stage Interaction, SemanticDiff, MVCC Branch & Builder/Driver Protocol"
description: Normative collaboration, stage interaction, Semantic Zoom expansion, and AI protocol for Axiom 4 — compact topology digests, direct Visualizable canvas interaction, 3-domain Fractal Semantic Zoom (SceneTree, CurveComplex, ActionTimeline+WarpDAG), lossless drag coalescing into SemanticDiff, disjoint auto-rebase, human_protected_safety, topoEpoch guards, MVCC Branch overlays, and Builder vs. Driver PublicInterface capability isolation.
tags: [rfc-004, v9.1, ai-protocol, ai-interaction, cocreation, semantic-diff, semantic-zoom, mvcc, capabilities, builder-driver, encapsulated-asset, ux]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-26T14:58:58Z" }
sources:
  - id: whitepaper-v9
    resource: /whitepaper-v9.md
    title: "This bundle: Technical Whitepaper v9.1"
  - id: rfc-001
    resource: /specs/01-curve-complex-and-scene-layout.md
    title: "This bundle: RFC-001"
  - id: rfc-003
    resource: /specs/03-matter-library-and-blendspace.md
    title: "This bundle: RFC-003"
---

**English** | [简体中文](04-cocreate-diff-and-asset-protocol.zh-CN.md)

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# RFC-004: Human↔AI Round-Trip Co-Creation, `SemanticDiff`, MVCC `Branch` & Builder/Driver `EncapsulatedAsset` Protocol

**Status:** Normative | **Formal Mirror:** `formal/Mo2dV9/{CoCreateAndCaps,WorldMachine}.lean`[^whitepaper-v9][^rfc-001]

---

## 1. Zero-Arithmetic AI Offloading & Compact `SceneDigest`

AI agents never compute dense Bézier subdivisions, screen pixels, or matrix inverses by hand. Instead, the runtime exposes a token-compact **`SceneDigest`** across Rust (`build_scene_digest`), WASM (`mo2d_world_digest`), and TypeScript (`buildSceneDigest`):
- `CurveComplex` counts (`vertex_count`, `edge_count`, `face_count`) and topological `shared_edges: Vec<(EdgeId, Vec<FaceId>)>` (edges shared by $\ge 2$ faces).
- `SceneTree` node count (`scene_node_count`) and pinned `human_protected_vertices: Vec<VertexId>`.
- Top-level `public_port_names: Vec<(PortId, String, Scalar, Scalar)>` and `asset_summaries: Vec<(u32, String, usize)>` (`(asset_id, name, public_port_count)`).

---

## 2. Lossless Human↔AI Round-Trip Co-Creation

When an AI drafts a scene and a human directly sculpts curves or handles on canvas, mo2d guarantees exact mutual comprehension and conflict safety:

1. **Lossless Drag Coalescing (`coalesce_deform_exact`)**:
   - Continuous stylus frames (`DeformEvent` sequence) fold via `coalesce_to_semantic_diff` into a single exact net **`SemanticDiff { raw_event_count, entries: Vec<CoalescedVertexDiff> }`** carrying net `VertexDelta` plus `affected_faces` and `affected_nodes`—producing bit-identical final state while shrinking AI context cost by orders of magnitude.
2. **Disjoint Automatic Rebase (`disjoint_human_ai_commute`)**:
   - If the human edits entity set $A$ while an AI branch edits disjoint entity set $B$ ($A \cap B = \emptyset$), their operations strictly commute and auto-rebase with zero manual merge conflicts.
3. **Human-Protected Safety (`human_protected_safety`, `worldStep_human_protected_safety`)**:
   - Protected sets guard **vertices** (`human_protected: BTreeSet<VertexId>`) and **keyframes** (`human_protected_keyframes: BTreeSet<KeyframeAddress>`). No AI `Op` or branch merge can silently overwrite protected entities; attempts deterministically return **`.rejectedProtected`** (`CheckedMergeOutcome::RejectedProtected` / `WorldStepResult::RejectedHumanProtected`) and remain visible in the isolated `Branch` overlay for explicit human review.
4. **Per-Entity `topoEpoch` & Descending Multi-Split Guards (`versioned_merge_catches_split`)**:
   - Every AI edit carries `expectedTopoEpoch`. If a human splits or rewires an edge while AI was thinking, the stale edit is deterministically rejected with `.rejectedStaleTopology` (`CheckedMergeOutcome::RejectedStaleTopology`) instead of corrupting half-edge seams.

---

## 3. MVCC `Branch` Protocol

Speculative AI proposals execute inside isolated MVCC branches (`Op::Branch`):
- `ForkBranch(branch_id)` creates a zero-copy overlay over the committed `WorldState`.
- `StepBranch(branch_id, op)` applies `Deform`/`Edit` operations inside the overlay with **zero pollution** of the committed world (`worldBranch_zero_pollution`).
- `CheckMergeBranch(branch_id)` validates `topoEpoch`, `human_protected_safety`, `StrictFaceClosed`, and `WarpDagAcyclic`, either committing atomically (`worldBranch_merge_preserves_wf`) or returning structured conflict diagnostics for rebase/user selection.

---

## 4. `EncapsulatedAsset` as a `SceneNode` & Structural Scope (`Capability`) Protocol

mo2d unifies permission boundaries directly with **`SceneTree` asset ownership (`assetRef` + optional `assetKind: owned | external`)**:

- **External Reference (`assetKind: external`)**: Exposes only its typed `PublicInterface` port control lines and is non-drillable (`Capability::Driver`). On legacy `.mo2d/v9.0` nodes omitting `assetKind`, loaders fall back to `children.is_empty()`. To modify internals, edit the master source asset or detach/inline it as an owned local branch.
- **Owned Asset (`assetKind: owned`)**: Remains drillable even when `children` is initially empty. Standing in a parent node drives children read-only (`Capability::Driver`); diving into a node (`Double-Click` / breadcrumb) grants current-node-only editing (`Capability::Builder`), while `Esc` pops back one level at a time. At the kernel level, `Capability::Driver` enforces isolation (`crates/mo2d-core/src/cocreate_caps.rs`):

```rust
pub enum Capability { Builder, Driver }

pub struct PortSpec {
    pub port_id: PortId,
    pub name: String,               // e.g. "head.yaw", "mouth.open", "expression.variant"
    pub min_val: Scalar,            // i64 milli-units
    pub max_val: Scalar,
    pub domain: PortDomain,         // Continuous | DiscreteFin(u32)
}

pub struct EncapsulatedAsset {
    pub asset_id: u32,
    pub name: String,
    pub private_complex: CurveComplex,        // Sealed from Driver mutations
    pub private_matters: Vec<Matter>,         // Sealed internal rigs & timelines
    pub public_ports: Vec<PortSpec>,          // Stable LawfulLens / BlendDomain ABI
    pub port_values: BTreeMap<PortId, Scalar>,
}
```

### Formally Proven Capability Guarantees
- **`driver_preserves_private_rig` / `worldDriver_preserves_rig`**: Any finite script emitted with `Capability::Driver` can only emit typed `AssetOp::DrivePort { port_id, val }` calls through `public_ports`. It is mathematically impossible for a Driver to mutate private vertices, break shared-edge faces, or alter `public_ports`.
- **`upgrade_preserves_driver_script` / `worldUpgrade_preserves_driver_script`**: A Builder (`Capability::Builder`) may completely redraw or upgrade `private_complex` and `private_matters` (e.g., artwork v1 → v2 overhaul). As long as `public_ports` remains backward-compatible, every existing Driver timeline clip, game script, and AI performance prompt executes identically with zero breakage.

---

## 5. Stage Interaction Model & Structural Semantic Zoom

Because mo2d treats the 2D canvas itself as the primary shared interface for humans and AI alike, expand/collapse is modeled as unified **Three-Domain Fractal Semantic Zoom** across the three orthogonal domains (`SceneTree`, `CurveComplex`, and `ActionTimeline`/`WarpDAG`, paired with MVCC `Branch` diff review)[^rfc-003]:

### 5.1 Fractal Tree Expansion & Orthogonal Detail Domains
Every expandable structure in the studio maps directly onto the inductive `SceneTree` (hosting native `EncapsulatedAsset` nodes) and its orthogonal leaf detail domains:

1. **`SceneTree` with Native `EncapsulatedAsset` Nodes**:
   - *Ownership & Scope*: See **§4** for the authoritative `assetKind` (`external` vs. `owned`) and current-node-only diving rules (`Double-Click` enters an owned node for `Capability::Builder` edits; `Esc` pops back out to the parent's `Capability::Driver` view).
   - *Boundary*: `SceneTree` governs hierarchy, occlusion order, clipping, blending, visibility, and asset ownership—never bone kinematics, animation tracks, or parent-child spatial transforms (cross-asset placement frames belong to `WarpDAG` spatial mounting anchors / sockets).
2. **`CurveComplex` (Geometric Precision Expansion)**:
   - *Collapsed*: clean drawn silhouettes and shaded `Face` regions with zero handle clutter.
   - *Expanded*: exposes shared `HalfEdge`s, vertices, quadratic rational Bézier handles, log-radius `rho` envelopes, and `BilateralColor` diffusion boundaries within the active owned node scope.
3. **`ActionTimeline` & `WarpDAG` (Temporal & Causal Expansion)** *(plus Axiom 4 `Branch` Diff Review)*:
   - *`ActionTimeline`*: expands progressively across three levels (RFC-003 §2.5)—**Level 0** folded 1D rail + `FrameSelector` → **Level 1** sparse keyed track list (`Matter`/Ports, `SceneTree`, `CurveComplex`) → **Level 2** draggable 2D Bézier easing curve (`.isomorphic`) or discrete Step Bar (`.heteromorphic`, e.g., `visible`).
   - *`WarpDAG`*: collapsed by default to top-level handles; expanding overlays lightweight directed driver edges directly on canvas (`Main → SphereRig → Selectors → Timelines → Stage3D/Physics`) and reveals intermediate `Matter` visual lines on selection.
   - *MVCC `Branch`*: collapsed to committed world truth; expanding overlays candidate AI/experimental diffs side-by-side or translucent on canvas for selective merge or discard.

### 5.2 First-Principles Interaction Rules
1. **Canvas-First, Progressive Disclosure**: The 2D canvas occupies the primary viewport; 90% of authoring and performance happens by dragging on-canvas `Visualizable` `LawfulLens` 2D lines. `SceneTree` and sparse track drawers open strictly on demand rather than as permanently docked four-sided panels.
2. **Uniform Fractal "Double-Click Dive / `Esc` Collapse" + Breadcrumb**: Every owned node and leaf detail domain shares one muscle memory—single-click selects and surfaces the current level's `LawfulLens` handles; double-click steps one level deeper along the `SceneTree` path (`World > SphereDoll > Head > HeadTurn_360`); `Esc` or clicking any breadcrumb ancestor (including `World`) steps back out. Active cognitive load stays $O(1)$ regardless of nesting depth.
3. **Selection-Driven Sparse Sync (Canvas ↔ `SceneTree` ↔ `Track<τ>`)**: By default, `SceneTree` expands only the path to the active selection, and `ActionTimeline` expands only targets actually keyed on that timeline. Selecting an eye on canvas highlights its `SceneTree` node and filters its sparse tracks (`Blink`, `visible`); clicking a keyframe in a sparse track jumps the playhead and highlights the target entity on canvas.
4. **Structural Scope = Capability & Preview**:
   - Editing scope and `assetKind` (`external` vs. `owned`) follow **§4** strictly—no global Builder/Driver switch or manual seal lock.
   - **Pure `World` Preview & Native `SceneNode.visible`**: Standing at `World` with no active selection is natively a zero-overlay pure artwork preview; selecting an asset surfaces its public port control lines, and hiding any specific `MatterVisual` control line belongs strictly to that `SceneNode.visible` in `SceneTree`.
   - Whether a user drags a handle on canvas or adjusts a keyframe in an expanded track, both emit the exact same typed `Op` (`Deform`/`Edit`/`Branch`) and `AssetOp` stream—preserving full undoability, lossless `Coalesce → SemanticDiff` feedback to AI, `human_protected_safety`, and zero host-script attack surface.
5. **Single World Coordinate System**: Never introduce a second viewport/UI coordinate system for zooming timelines or `FrameSelector` filmstrips. Every rail, filmstrip cell, playhead, fork line, and `WarpDAG` link lives purely in world coordinates (`Scalar × Scalar`) and transforms rigidly with the camera. Layout derives from the active focused node's world bounding box (`bbox.maxY + gap`), while zoom drives **semantic LOD** in place (collapsing to a clean 1D rail when zoomed far out, revealing cached filmstrip frames and ticks when zoomed in).

### 5.3 End-to-End Stage Co-Creation Loop
1. **AI Drafts on an Isolated `Branch`**: AI reads the compact Scene Digest and builds a candidate scene or refinement inside an MVCC `Branch` overlay (`worldBranch_zero_pollution`), visible immediately on stage with zero risk to committed artwork.
2. **Human Refines Directly on Canvas or Expanded Sparse Tracks**: After accepting desired parts, the human sculpts curves, tunes `BilateralColor` boundaries, drags `Visualizable` `LawfulLens` lines, or dives into a sparse `ActionTimeline` track to stagger timing or toggle `visible`.
3. **Lossless Feedback & Safe Continuation**: Continuous pointer frames fold via `Coalesce → SemanticDiff` so AI receives exact intent; disjoint human/AI edits auto-rebase, human-refined entities and pinned keyframes remain locked by `human_protected_safety`, and topology splits increment `topoEpoch` to force stale proposals to re-anchor cleanly.
