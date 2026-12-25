---
type: Design Document
title: "RFC-004 (v9.0): Human-AI Round-Trip Co-Creation, Stage Interaction, SemanticDiff, MVCC Branch & Builder/Driver Protocol"
description: Normative collaboration, stage interaction, Semantic Zoom expansion, and AI protocol for mo2d v9.1 Axiom 4 — compact topology digests, direct Visualizable canvas interaction, 3-domain Fractal Semantic Zoom (SceneTree [hosting native EncapsulatedAsset nodes], CurveComplex, ActionTimeline+WarpDAG), lossless drag coalescing into SemanticDiff, disjoint auto-rebase, human_protected_safety, topoEpoch guards, MVCC Branch overlays, and Builder vs. Driver PublicInterface capability isolation.
tags: [rfc-004, v9.1, v9.0, ai-protocol, ai-interaction, cocreation, semantic-diff, semantic-zoom, mvcc, capabilities, builder-driver, encapsulated-asset, ux]
status: stable
generated: { by: zcode-agent/gemini-helium, at: "2026-12-25T09:27:47Z" }
sources:
  - id: whitepaper-v9
    resource: /whitepaper-v9.md
    title: "This bundle: Technical Whitepaper v9.1"
  - id: rfc-001
    resource: /specs/01-curve-complex-and-scene-layout.md
    title: "This bundle: RFC-001 (v9.0)"
  - id: rfc-003
    resource: /specs/03-matter-library-and-blendspace.md
    title: "This bundle: RFC-003 (v9.1)"
---

**English** | [简体中文](04-cocreate-diff-and-asset-protocol.zh-CN.md)

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# RFC-004 (v9.0): Human↔AI Round-Trip Co-Creation, `SemanticDiff`, MVCC `Branch` & Builder/Driver `EncapsulatedAsset` Protocol

**Status:** Normative (`v9.0`) | **Formal Mirror:** `formal/Mo2dV9/{CoCreateAndCaps,WorldMachine}.lean`[^whitepaper-v9][^rfc-001]

---

## 1. Zero-Arithmetic AI Offloading & Compact Topology Digest

AI agents never compute dense Bézier subdivisions, screen pixels, or matrix inverses by hand. Instead, the runtime exposes a token-compact **v9.0 Scene Digest** structured directly around the Five Axioms:
- `SceneTree` summary (`nodeId`, `blend`, `clipFace`, `visible`, `payload` refs).
- `CurveComplex` topological summary (`Face` names/labels, shared `EdgeId`s, `topoEpoch`, `humanProtected` bit, relative bounding metrics).
- `Matter` & `EncapsulatedAsset` **`PublicInterface`** (`PortSpec` names, value ranges, `BlendDomain` active variants).

---

## 2. Lossless Human↔AI Round-Trip Co-Creation

When an AI drafts a scene and a human directly sculpts curves or handles on canvas, mo2d guarantees exact mutual comprehension and conflict safety:

1. **Lossless Drag Coalescing (`coalesce_deform_exact`)**:
   - Hundreds of continuous stylus frames (`Op::Deform` sequence) fold algebraically into a single exact net **`SemanticDiff`** (`VertexDelta` / `PortDelta` + affected `Face`/`Node` semantic labels) that produces the bit-identical world state while shrinking AI context cost by orders of magnitude.
2. **Disjoint Automatic Rebase (`disjoint_human_ai_commute`)**:
   - If the human edits entity set $A$ while an AI branch edits disjoint entity set $B$ ($A \cap B = \emptyset$), their operations strictly commute and auto-rebase with zero manual merge conflicts.
3. **Human-Protected Safety (`human_protected_safety`, `worldStep_human_protected_safety`)**:
   - Any vertex, edge, face, or port edited or pinned by a human is marked `isHumanProtected = true`. No AI `Op` or branch merge can silently overwrite a human-protected entity; attempts deterministically return `.rejectedHumanProtected` and remain visible in the isolated `Branch` overlay for explicit human review.
4. **Per-Entity `topoEpoch` & Descending Multi-Split Guards (`versioned_merge_catches_split`)**:
   - Every AI edit carries `expectedTopoEpoch`. If a human splits or rewires an edge while AI was thinking, the stale edit is deterministically rejected with `.rejectedStaleTopology` instead of corrupting half-edge seams.

---

## 3. MVCC `Branch` Protocol

Speculative AI proposals execute inside isolated MVCC branches (`Op::Branch`):
- `ForkBranch(branch_id)` creates a zero-copy overlay over the committed `WorldState`.
- `StepBranch(branch_id, op)` applies `Deform`/`Edit` operations inside the overlay with **zero pollution** of the committed world (`worldBranch_zero_pollution`).
- `CheckMergeBranch(branch_id)` validates `topoEpoch`, `human_protected_safety`, `StrictFaceClosed`, and `WarpDagAcyclic`, either committing atomically (`worldBranch_merge_preserves_wf`) or returning structured conflict diagnostics for rebase/user selection.

---

## 4. `EncapsulatedAsset` as a `SceneNode` & Per-Node Boundary Seal (`Capability`) Protocol

Rather than burdening creators with two separate application modes—or inventing a separate wrapper layer outside `SceneTree`—mo2d models every **`EncapsulatedAsset` natively as a `SceneNode`** (`assetRef` + per-node `sealed`) inside the inductive `SceneTree`. **"Builder" vs. "Driver" is purely a relational position relative to any node boundary**: standing *outside* node `N` (`World` or an ancestor `SceneNode`) puts you in a **Driver** relation to `N` (driving `N`'s `publicPorts`), while double-clicking to step *inside* an unsealed node `N` puts you in a **Builder** relation to `N`'s interior (editing `N`'s children, `CurveComplex`, `Matter`, and sparse tracks, while any nested child asset `M` inside `N` remains in Driver relation until you double-click `M` too). At the kernel level, a per-node boundary seal (`SceneNode.sealed` → `Capability::Driver`) protects external scripts, runtimes, and restricted director AIs:

```rust
pub enum Capability { Builder, Driver }

pub struct PortSpec {
    pub name: String,               // e.g. "head.yaw", "mouth.open", "expression.variant"
    pub min_val: i32,
    pub max_val: i32,
    pub domain: PortDomain,         // Continuous | DiscreteFin(k)
}

pub struct EncapsulatedAsset {
    pub asset_id: u32,
    pub private_complex: CurveComplexArena,   // Sealed from Driver mutations
    pub private_matters: MatterStore,         // Sealed internal rigs & WarpDAG
    pub public_ports: Vec<PortSpec>,          // Stable LawfulLens / BlendDomain ABI
}
```

### Formally Proven Capability Guarantees
- **`driver_preserves_private_rig` / `worldDriver_preserves_rig`**: Any finite script emitted with `Capability::Driver` can only emit typed `AssetOp::SetPort(port_name, value)` calls through `public_ports`. It is mathematically impossible for a Driver (human animator, gameplay loop, or director AI) to mutate private vertices, break shared-edge faces, or alter `public_ports`.
- **`upgrade_preserves_driver_script` / `worldUpgrade_preserves_driver_script`**: A Builder (`Capability::Builder`) may completely redraw or upgrade `private_complex` and `private_matters` (e.g., artwork v1 → v2 overhaul). As long as `public_ports` remains backward-compatible, every existing Driver timeline clip, game script, and AI performance prompt executes identically with zero breakage.

---

## 5. Stage Interaction Model, Semantic Zoom & Boundary Seal

Because mo2d treats the 2D canvas itself as the primary shared interface for humans and AI alike, expand/collapse is modeled not as permanent docked panel clutter—nor as a separate global Builder/Driver mode switch—but as unified **Three-Domain Fractal Semantic Zoom** across the three orthogonal domains (`SceneTree` [hosting native `EncapsulatedAsset` nodes], `CurveComplex`, and `ActionTimeline`/`WarpDAG`, paired with MVCC `Branch` diff review)[^rfc-003]:

### 5.1 Fractal Tree Expansion & Orthogonal Detail Domains (Zero Extra Wrapper Shell)
Every expandable structure in the studio maps directly onto the inductive `SceneTree` (hosting native `EncapsulatedAsset` nodes) and its orthogonal leaf detail domains:

1. **`SceneTree` with Native `EncapsulatedAsset` Nodes (Fractal Outside ↔ Inside Expansion)**:
   - *Collapsed (Outside a Node Boundary)*: whether viewing a top-level character asset from `World` or a nested child asset (e.g., `Eye`) from inside `Head`, standing outside node `N` exposes only its clean silhouette, compositing attributes (`visible`, `opacity`, `blend`, `clipFace`), and `PublicInterface` ports—naturally yielding `Capability::Driver` safety with zero vertex noise.
   - *Expanded (Inside a Node Boundary)*: double-clicking an unsealed node `N` pushes `N` onto the fractal zoom path (`World > Character > Head > Eye`), granting `Capability::Builder` scope over `N`'s interior children, geometry, and timelines so you can keep diving recursively; pressing `Esc` pops back out one `SceneNode` at a time.
   - *Per-Node Boundary Seal (`SceneNode.sealed`)*: an orthogonal read-only lock attached to any individual `SceneNode` (not just one global toggle). Sealing node `N` (e.g., locking a referenced `@std/eye` child asset while still authoring `Head`) collapses zoom back outside `N` and deterministically rejects interior drill-ins or mutations within `N`'s subtree (`driver_preserves_private_rig`), guaranteeing independent v1 → v2 upgrades never break parent or external scripts (`upgrade_preserves_driver_script`).
   - *Boundary*: `SceneTree` governs hierarchy, occlusion order, clipping, blending, visibility, and asset seal boundaries—it never absorbs bone kinematics, animation tracks, or parent-child spatial transforms (cross-asset placement frames belong to `WarpDAG` spatial mounting anchors / sockets).
2. **`CurveComplex` (Geometric Precision Expansion)**:
   - *Collapsed*: clean drawn silhouettes and shaded `Face` regions with zero handle clutter.
   - *Expanded*: exposes shared `HalfEdge`s, vertices, quadratic rational Bézier handles, log-radius `rho` envelopes, and `BilateralColor` diffusion boundaries within the active unsealed node scope.
3. **`ActionTimeline` & `WarpDAG` (Temporal & Causal Expansion)** *(plus Axiom 4 `Branch` Diff Review)*:
   - *`ActionTimeline`*: expands progressively across three levels (RFC-003 §2.5)—**Level 0** folded 1D rail + `FrameSelector` → **Level 1** sparse keyed track list (`Matter`/Ports, `SceneTree`, `CurveComplex`) → **Level 2** draggable 2D Bézier easing curve (`.isomorphic`) or discrete Step Bar (`.heteromorphic`, e.g., `visible`).
   - *`WarpDAG`*: collapsed by default to top-level handles; expanding overlays lightweight directed driver edges directly on canvas (`Main → SphereRig → Selectors → Timelines → Stage3D/Physics`) and reveals intermediate `Matter` visual lines on selection.
   - *MVCC `Branch`*: collapsed to committed world truth; expanding overlays candidate AI/experimental diffs side-by-side or translucent on canvas for selective merge or discard.

### 5.2 First-Principles Interaction Rules
1. **Canvas-First, Progressive Disclosure**: The 2D canvas occupies the primary viewport; 90% of authoring and performance happens by dragging on-canvas `Visualizable` `LawfulLens` 2D lines. `SceneTree` and sparse track drawers open strictly on demand rather than as permanently docked four-sided panels.
2. **Uniform Fractal "Double-Click Dive / `Esc` Collapse" + Breadcrumb**: Every node and leaf detail domain shares one muscle memory—single-click selects and surfaces the current level's `LawfulLens` handles; double-click steps one level deeper along the `SceneTree` path (`World > SphereDoll > Head > HeadTurn_360`); `Esc` or clicking any breadcrumb ancestor (including `World`) steps back out. Active cognitive load stays $O(1)$ regardless of nesting depth.
3. **Selection-Driven Sparse Sync (Canvas ↔ `SceneTree` ↔ `Track<τ>`)**: By default, `SceneTree` expands only the path to the active selection, and `ActionTimeline` expands only targets actually keyed on that timeline. Selecting an eye on canvas highlights its `SceneTree` node and filters its sparse tracks (`Blink`, `visible`); clicking a keyframe in a sparse track jumps the playhead and highlights the target entity on canvas.
4. **Zero Top-Level Mode Switch — Per-Node Boundary Seal & Single-Truth `Op` Stream**:
   - **Relational Builder / Driver**: Standing inside node `A` makes you Builder of `A` and Driver of any nested child asset `B` inside `A`; double-click enters `B` to become Builder of `B`; `Esc` steps back outside.
   - **Per-Node Boundary Seal (`SceneNode.sealed` / `Capability::Driver`)**: Sealing any `SceneNode` locks its subtree against interior drill-ins and private edits for read-only delivery, nested sub-asset reuse, runtime playback, and restricted AI directors—while keeping parent/sibling nodes editable, `PublicInterface` ports 100% drivable, and v1 → v2 upgrades 100% compatible.
   - Whether a user drags a handle on canvas or adjusts a keyframe in an expanded track, both emit the exact same typed `Op` (`Deform`/`Edit`/`Branch`) and `AssetOp` stream—preserving full undoability, lossless `Coalesce → SemanticDiff` feedback to AI, `human_protected_safety`, and zero host-script attack surface.
5. **Single World Coordinate System (Zero Separate UI Coordinate Space)**: Never introduce a second viewport/UI coordinate system for zooming timelines or `FrameSelector` filmstrips. Every rail, filmstrip cell, playhead, fork line, and `WarpDAG` link lives purely in world coordinates (`Scalar × Scalar`) and transforms rigidly with the camera—prohibiting hybrid "world-X / screen-Y" remapping. Layout derives from the active focused node's world bounding box (`bbox.maxY + gap`) rather than hardcoded magic constants (`±840, y = 800`), while zoom strictly drives **semantic LOD** in place (collapsing to a clean 1D rail when zoomed far out, revealing cached filmstrip frames and ticks when zoomed in).

### 5.3 End-to-End Stage Co-Creation Loop
1. **AI Drafts on an Isolated `Branch`**: AI reads the compact Scene Digest and builds a candidate scene or refinement inside an MVCC `Branch` overlay (`worldBranch_zero_pollution`), visible immediately on stage with zero risk to committed artwork.
2. **Human Refines Directly on Canvas or Expanded Sparse Tracks**: After accepting desired parts, the human sculpts curves, tunes `BilateralColor` boundaries, drags `Visualizable` `LawfulLens` lines, or dives into a sparse `ActionTimeline` track to stagger timing or toggle `visible`.
3. **Lossless Feedback & Safe Continuation**: Continuous pointer frames fold via `Coalesce → SemanticDiff` so AI receives exact intent; disjoint human/AI edits auto-rebase, human-refined entities and pinned keyframes remain locked by `human_protected_safety`, and topology splits increment `topoEpoch` to force stale proposals to re-anchor cleanly.
