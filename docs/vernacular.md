---
type: Reference
title: "Everyday Creator Guide (v9.0 Vernacular Layer)"
description: Zero-jargon creator guide translating mo2d v9.0's Five Orthogonal Axioms into everyday studio language — shared-edge coloring, Diffusion Curves, invisible rigs (Matter), BlendSpace switching, and Build-the-Car vs. Drive-the-Car.
tags: [vernacular, ux, v9.0, creator-guide]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-20T15:18:13Z" }
sources:
  - id: whitepaper-v9
    resource: /whitepaper-v9.md
    title: "This bundle: Technical Whitepaper v9.0"
---

**English** | [简体中文](vernacular.zh-CN.md)

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# Everyday Creator Guide (v9.0 Vernacular Layer)

mo2d's math is proven in Lean 4 so creators **never have to think about the math**[^whitepaper-v9]. Here is how every v9.0 concept feels in plain studio terms:

| What You Want to Do | Everyday Concept | Under the Hood (v9.0) |
|---|---|---|
| Color adjacent regions (skin + shadow) with zero white gap when animated | **Shared Line** | Adjacent `Face`s share one `CurveEdge` (`HalfEdge` / `flip`) |
| Paint soft gradients or crisp anime cel-shading without messy layers | **Two-Sided Color Line** | `BilateralColor` (`left`, `right`, `softness`) Diffusion Curve |
| Clip eyes inside the face or add glowing highlights / multiply shadows | **Group & Mask** | Acyclic `SceneTree`, `clipFace`, 4-state `BlendMode` (`Normal`/`Multiply`/`Screen`/`Add`) |
| Turn a 2D head in 3D or switch between front/side skeletons | **Invisible Rig & Pose Dial** | `SphereRigMatter` / `SkeletonMatter` + `BlendSpace` (`SimplexWeights` / `oneHotSimplex`) |
| Drag a 3D reference ball or bone directly on the drawing | **Live Control Line** | `Visualizable` 2D line + bidirectional `LawfulLens` |
| Bend an elbow 180° without pinching or collapsing the sleeve | **Smooth Bend** | 16-step RK4 $SE(2)$ SVF flow on acyclic `WarpDAG` |
| Let AI draft, tweak it by hand, and have AI respect your hand-drawn edits | **Safe Co-Drawing** | `Coalesce → SemanticDiff`, MVCC `Branch`, `human_protected_safety` |
| Hand a finished character to an animator or game without letting them break the rig | **Build the Car vs. Drive the Car** | `EncapsulatedAsset` + `PublicInterface` (`Capability::Builder` vs `Driver`) |

---

## Six-Step Creator Loop

1. **Sketch**: Draw curves; drop endpoints onto existing lines to form T/Y-junctions and closed color regions with zero gaps.
2. **Shade**: Set left/right colors and softness along any dividing line for instant cel-shading or painterly diffusion.
3. **Group & Clip**: Organize regions cleanly in the tree, attach a face mask (`clipFace`), and pick `Multiply` for shadows or `Add` for glow.
4. **Rig**: Drop a `SphereRig`, `Skeleton`, `Stage3D` camera, or `Timeline` onto the canvas and drag its 2D control lines directly—your hand-drawn anchor poses always stay 100% crisp.
5. **Co-Create with AI**: Ask AI to propose variations on a safe `Branch`; tweak any curve yourself knowing your hand edits are locked against silent AI overwrite.
6. **Package & Drive**: Seal your finished character behind clean control dials (`PublicInterface`) so animators, performers, and games can drive it safely—and upgrade your v2 artwork later without breaking any existing animation.
