---
type: Reference
title: "Genesis Seed Canvas Blueprint (Part 2): 3D/4D Spatial Manifold Unfolding Seed Set"
description: Defines the 4 ready-to-use high-dimensional manifold unfolding seeds in the Genesis Spatial Observatory quadrant [0, -1000]..[1000, 0], instantiating RFC-004 controllers for spherical 3D head turnaround, 360° cross-topology turntable, 2.5D parallax camera, and 4D Tesseract eversion.
tags: [genesis-seed-world, seeds, rfc-004, manifold, so3, so4, parallax, 4d]
status: draft
generated: { by: zcode-agent/gemini-4-hydrogen, at: "2026-12-17T08:01:16Z" }
sources:
  - id: rfc-004
    resource: ../specs/04-manifold-guides-3d-4d.md
    title: RFC-004 3D/4D Manifold Unfolding Control Loops & Spherical Fusion Mathematical Specification
---

**English** | [简体中文](spatial-compass-loops.zh-CN.md)

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# Genesis Seed Canvas Blueprint (Part 2): 3D/4D Spatial Manifold Unfolding Seed Set
**Quadrant: Genesis Spatial Observatory `[0, -1000] ~ [1000, 0]` | Normative Spec: [`docs/specs/04-manifold-guides-3d-4d.md`](../specs/04-manifold-guides-3d-4d.md)**

---

## 1. `@seed/rig_spherical_head_3d` (Omnidirectional Spherical Head Turnaround Rig)
* **Built-in Structure**: Left side holds a `SphericalCompassLoop` with orthogonal geodesics and an inertial Verlet cursor; center embeds a `SphericalGuide.wast` chip; right side connects a sample geometric head loop carrying front, right-profile, and upward-tilt pole RBF deltas (with automatic left/right ear `ZOrderDelta` depth flipping)[^rfc-004].
* **Creator Workflow (Fork-and-Reskin)**:
  1. Long-press and `Fork` the entire seed rig into an open workspace;
  2. Delete the sample interior features inside the face loop and hand-draw your own anime character or dragon front face (`Inject`);
  3. Flick the left compass cursor to the right pole, click the AI-projected profile ghost wire (`Collapse`), and nudge two strokes — **in under 20 seconds you obtain a live-3D vector character with non-collapsing $45^\circ$ oblique volume, automatic ear Z-occlusion flipping, and physical inertial sway**.

## 2. `@seed/rig_turntable_360` ($360^\circ$ Cross-Topology Full Turntable)
* **Built-in Structure**: A closed circular track with angle ticks ($0^\circ \sim 360^\circ$) mounting topologically distinct front and rear cloak/head vector clusters at $0^\circ, 90^\circ, 180^\circ, 270^\circ$, driven by a singularity-transition Hermite SDF relay chip.
* **Use Case**: Full-body turnarounds exceeding $\pm 90^\circ$, coin flips, and $360^\circ$ prop turntables.

## 3. `@seed/rig_parallax_camera_25d` (Multi-Plane Depth-of-Field Parallax Camera Loop)
* **Built-in Structure**: A rectangular viewfinder loop exposing a push/pull focal-length rail wire $s_z$ and a two-axis pan cursor; assigns pseudo-depth scalars $Z \in [-10, +10]$ to far mountain loops, mid-ground forest loops, and foreground character loops to scale parallax displacement rates and edge depth-of-field softening automatically.
* **Use Case**: Drop layered 2D illustrations inside the viewfinder, adjust each layer's short depth wire, and sway the cursor to immediately evoke Ghibli-grade multi-plane 2.5D spatial depth.

## 4. `@seed/rig_tesseract_4d_rotor` (4D Hyperspace Dual-Compass Eversion Rig)
* **Built-in Structure**: Two side-by-side 2D compass disks (controlling 3D Euclidean rotation planes and 4D hyperspace rotation planes) driving a `Rotor4D.wast` stereographic projection chip and a 32-edge Tesseract cell subgraph composed of rational Bézier strokes.
* **Use Cases**:
  * **Geometric Visualization & Educational Play**: Spin both 2D disks with two thumbs to interactively explore 4D inside-out eversion and hyperspace cross-sections like a Rubik's cube;
  * **4D Spatiotemporal Character Morphing**: Replace the second compass with a 1D time/form phase rail $w \in [0, 1]$ (e.g., `juvenile -> awakened colossus`), allowing continuous cross-topology liquid morphing along the 4th dimension while freely rotating in 3D.
