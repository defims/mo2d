---
type: Design Document
title: "mo2d Vision (v9.0): Visual Monism, Ontological Orthogonality"
description: Product and architectural vision of mo2d v9.0 — one formally verified 2D canvas shared by humans, code, and AI as co-equal citizens, uniting visual simplicity (everything projects to 2D lines) with mathematical orthogonality (Five Axioms + Lean 4 proofs).
tags: [vision, v9.0, visual-monism, ontological-orthogonality, human-ai-cocreation]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-20T15:18:13Z" }
sources:
  - id: whitepaper-v9
    resource: /whitepaper-v9.md
    title: "This bundle: Technical Whitepaper v9.0"
---

**English** | [简体中文](vision.zh-CN.md)

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# mo2d Vision (v9.0): Visual Monism, Ontological Orthogonality

## 1. The Split We End

Modern 2D creation—complex vector illustration, Live2D-class interactive avatars, studio 2D animation, and AI-native games—is trapped between two failed extremes:
1. **Fragmented Legacy Silos**: Layers, triangle mesh cages, timelines, bone weights, and black-box scripts live in separate panels with incompatible rules. Humans drown in UI overhead, and AI cannot reason over or safely edit the underlying structure.
2. **Overloaded Monoliths**: Collapsing geometry, compositing trees, clipping, physics walls, and 3D rigs into one single struct looks simple on paper but breaks under formal scrutiny (cycles, shared-edge seams, non-existent inverses, and accidental rig destruction).

## 2. The v9.0 Principle: Visual Monism, Ontological Orthogonality

mo2d v9.0 resolves this tension with one guiding law[^whitepaper-v9]:
- **Visual Monism (`Visualizable`)**: Everything on the canvas—ink outlines, shared-edge color fills, Diffusion Curves, 3D head-turn reference spheres, skeleton bones, 3D camera frustums, and timeline rails—projects cleanly into **2D lines**. Humans draw and drag directly on the canvas; AI reads and emits compact semantic line/port diffs.
- **Ontological Orthogonality (Five Axioms)**: Beneath the unified visual surface, geometry (`CurveComplex`), compositing hierarchy (`SceneTree`), invisible high-dimensional drivers (`Matter` / `LawfulLens` / `BlendSpace` / `WarpDAG`), and collaboration (`Op` / `Capability`) remain strictly decoupled types—each constructively proven in Lean 4.14.0 (`formal/Mo2dV9/`).

## 3. Three Co-Equal Citizens on One Truth Layer

- **Humans** bring artistic taste, direct stroke sculpting, and creative direction—protected by `human_protected_safety` so AI never silently overwrites hand-refined art.
- **Code** provides rock-solid 120Hz determinism, RK4 $SE(2)$ SVF deformation, `TimelineMatter` playback, and `Capability::Driver` safety.
- **AI** drafts scenes, expands detail, and iterates with humans through lossless `Coalesce → SemanticDiff`, disjoint auto-rebase, isolated MVCC `Branch` previews, and typed `EncapsulatedAsset` ports.

## 4. Built for Both Solo Creators and Production Teams

By separating **Builders** ("build the car": sculpting private `CurveComplex` topology and `Matter` rigs behind a stable `PublicInterface`) from **Drivers** ("drive the car": animating, performing, or scripting solely through public ports), mo2d scales seamlessly from a solo artist sketching with an AI partner to a studio upgrading character artwork v1 → v2 without breaking a single animation clip or game script.
