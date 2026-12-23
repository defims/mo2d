---
type: Design Document
title: "RFC-004 (v9.0): Human-AI Round-Trip Co-Creation, Stage Interaction, SemanticDiff, MVCC Branch & Builder/Driver Protocol"
description: Normative collaboration, stage interaction, and AI protocol for mo2d v9.0 Axiom 4 — compact topology digests, direct Visualizable canvas interaction, lossless drag coalescing into SemanticDiff, disjoint auto-rebase, human_protected_safety, topoEpoch guards, MVCC Branch overlays, and Builder vs. Driver PublicInterface capability isolation.
tags: [rfc-004, v9.0, ai-protocol, ai-interaction, cocreation, semantic-diff, mvcc, capabilities, builder-driver, encapsulated-asset, ux]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-21T06:55:50Z" }
sources:
  - id: whitepaper-v9
    resource: /whitepaper-v9.md
    title: "This bundle: Technical Whitepaper v9.0"
  - id: rfc-001
    resource: /specs/01-curve-complex-and-scene-layout.md
    title: "This bundle: RFC-001 (v9.0)"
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

## 4. Builder vs. Driver ("Build the Car vs. Drive the Car") `EncapsulatedAsset` Protocol

Production studios, avatar riggers, and game pipelines separate asset authors (**Builders**) from animators, performers, gameplay code, and director AIs (**Drivers**):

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

## 5. Stage Interaction Model & Workspace Modes

Because mo2d v9.0 treats the 2D canvas itself as the primary shared interface for humans and AI alike, the protocol above surfaces directly in the studio workflow:

1. **End-to-End Stage Co-Creation Loop**:
   - **AI Drafts on an Isolated `Branch`**: AI reads the compact v9.0 Scene Digest and builds a candidate scene or local refinement inside an MVCC `Branch` overlay (`worldBranch_zero_pollution`). The human sees the proposal immediately on stage with zero risk to committed artwork.
   - **Human Refines Directly on Canvas**: After accepting the branch (or parts of it), the human directly sculpts curves, tunes shared-edge Diffusion Curve colors, or drags `Visualizable` `LawfulLens` handles (`SphereRigMatter` meridians, `SkeletonMatter` IK targets, `TimelineMatter` scrubber).
   - **Lossless Feedback & Safe Continuation**: Continuous pointer frames fold via `Coalesce → SemanticDiff` so AI receives exact intent; disjoint human/AI edits auto-rebase, human-refined entities remain locked by `human_protected_safety`, and topology splits increment `topoEpoch` to force stale proposals to re-anchor cleanly.
2. **Two Workspace Modes (`Builder` vs. `Driver`)**:
   - **Builder Mode (`Capability::Builder`)**: Exposes full `CurveComplex` topology, `BilateralColor` boundaries, `SceneTree` `clipFace`/`BlendMode`, internal `Matter` graphs, and `WarpDAG` wiring for authoring and sealing `EncapsulatedAsset` packages.
   - **Driver Mode (`Capability::Driver`)**: Presents a clean performance & animation stage exposing only named `PublicInterface` ports (`head.yaw`, `mouth.open`, `body.pose_variant`, `timeline.tick`) so animators, performers, game code, and director AIs can drive assets safely.
3. **Security Without Sandbox Bloat**:
   - Excluding arbitrary stateful host scripting ensures AI agents and external tools operate strictly through typed `Op` (`Deform`, `Edit`, `Branch`) and `AssetOp` port streams—eliminating script-injection attack surfaces while guaranteeing full undoability and deterministic replay.
