---
type: Design Document
title: "Human-AI Co-Creation & Stage Interaction (v9.0)"
description: Product interaction model of mo2d v9.0 — direct manipulation on Visualizable 2D lines, lossless Human-AI round-trip co-creation via SemanticDiff, MVCC Branch previewing, human_protected_safety, and Builder vs. Driver role workflows.
tags: [ai-interaction, v9.0, cocreation, semantic-diff, mvcc, builder-driver, ux]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-20T15:18:13Z" }
sources:
  - id: whitepaper-v9
    resource: /whitepaper-v9.md
    title: "This bundle: Technical Whitepaper v9.0"
  - id: rfc-004
    resource: /specs/04-cocreate-diff-and-asset-protocol.md
    title: "This bundle: RFC-004 (v9.0)"
---

**English** | [简体中文](ai-interaction.zh-CN.md)

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# Human↔AI Co-Creation & Stage Interaction (v9.0)

mo2d v9.0 treats the 2D canvas itself as the primary interface for humans and AI alike, backed by the formally verified collaboration protocol in [RFC-004](specs/04-cocreate-diff-and-asset-protocol.md)[^whitepaper-v9][^rfc-004].

---

## 1. The Round-Trip Co-Creation Loop

1. **AI Drafts on an Isolated `Branch`**: AI reads the compact v9.0 topology digest and builds a candidate scene or refinement inside an MVCC `Branch` overlay (`worldBranch_zero_pollution`). The human sees the proposal immediately on stage without risking committed artwork.
2. **Human Refines Directly on Canvas**: The human accepts the branch (or parts of it), then directly sculpts curves, adjusts shared-edge Diffusion Curve colors, or drags `LawfulLens` handles (`SphereRigMatter` meridians, `SkeletonMatter` IK targets, `TimelineMatter` scrubber).
3. **Lossless `Coalesce → SemanticDiff`**: Hundreds of pointer-move frames fold algebraically (`coalesce_deform_exact`) into a single exact `SemanticDiff` summarizing what moved and which semantic faces/ports changed—giving AI crystal-clear awareness of the artist's exact intent.
4. **Safe Concurrent Continuation**:
   - Disjoint human and AI edits auto-rebase seamlessly (`disjoint_human_ai_commute`).
   - Human-edited or pinned entities carry `isHumanProtected = true` and can **never** be silently overwritten by an AI merge (`human_protected_safety`).
   - Topology splits advance per-entity `topoEpoch`, ensuring stale AI proposals are cleanly rejected for re-anchoring (`versioned_merge_catches_split`).

---

## 2. Two Workspace Modes: Builder vs. Driver

- **Builder Mode (`Capability::Builder`)**: Full access to `CurveComplex` vertices, edges, half-edge faces, `BilateralColor` diffusion boundaries, `SceneTree` `clipFace`/`BlendMode`, internal `Matter` graphs, and `WarpDAG` wiring. Builders seal finished characters/props into `EncapsulatedAsset` packages with a clean `PublicInterface`.
- **Driver Mode (`Capability::Driver`)**: Clean performance & animation stage exposing only named `PublicInterface` ports (`head.yaw`, `mouth.open`, `body.pose_variant`, `timeline.tick`). Animators, game code, and director AIs can freely animate or drive assets with a formal proof (`worldDriver_preserves_rig`) that internal rigging can never be broken.

---

## 3. Security Without Sandbox Bloat

Because v9.0 explicitly excludes arbitrary stateful host scripting, AI agents operate strictly through typed `Op` (`Deform`, `Edit`, `Branch`) and `AssetOp` port streams—eliminating script-injection attack surfaces while guaranteeing full undoability and deterministic replay.
