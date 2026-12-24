// SPDX-License-Identifier: MIT OR Apache-2.0
//! `mo2d-core` — Zero-Dependency mo2d v9.0 Deterministic Core Runtime & CPU Oracle.
//!
//! 1:1 Rust mirror of the constructive Lean 4.14.0 formal kernel (`formal/Mo2dV9/`):
//! - `curve_complex` — Axiom 1: Pure 2D `CurveComplex`, `PosWeight > 0`, `BilateralColor`, shared-edge `Face`s, atomic `splitEdge`.
//! - `scene_tree`    — Axiom 2: Intrinsically acyclic `SceneNode`, orthogonal `clipFace`, 4-state `BlendMode`, `Visualizable`.
//! - `matter_lens`   — Axiom 3: Standard `Matter` library, composable `LawfulLens`, `SimplexWeights` `BlendSpace`, acyclic `WarpDAG`.
//! - `cocreate_caps` — Axiom 4: Lossless `Coalesce -> SemanticDiff`, descending multi-split, `human_protected_safety`, `Capability (Builder | Driver)`, `EncapsulatedAsset`.
//! - `world_machine` — End-to-end `WorldState`, `world_step`/`world_run`, `MvccWorld` branches, `SceneDigest`.
//! - `format_v9`     — Canonical byte-deterministic `.mo2d/v9.0` directory-project & single-file `--BLOBS--` serializer/validator.
//! - `render_v9`     — RFC-002 deterministic CPU oracle: 16-step RK4 `SE(2)` SVF `WarpDAG`, bilateral MVC Diffusion Curves, `SceneTree` `clipFace`/4-state `BlendMode`, 64×32 damage rendering.
//! - `std_library`   — RFC-003 Standard 7 `Matter` evaluators, `Visualizable` 2D control-line projections, and 8 `@std/*` starter `EncapsulatedAsset` presets.
//! - `json`          — Minimal dependency-free canonical JSON parser/formatter.

pub mod cocreate_caps;
pub mod curve_complex;
pub mod format_v9;
pub mod json;
pub mod matter_lens;
pub mod render_v9;
pub mod scene_tree;
pub mod std_library;
pub mod v91_invariants;
pub mod world_machine;
