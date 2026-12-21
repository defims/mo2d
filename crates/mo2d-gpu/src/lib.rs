// SPDX-License-Identifier: MIT OR Apache-2.0
//! `mo2d-gpu` — RFC-002 WGSL Compute+Fragment GPU Accelerator over `wgpu` 30.0.1.
//!
//! Parity-verified GPU counterpart to `mo2d_core::render_v9` (CPU oracle remains byte-level truth).

pub mod gpu_v9;

pub use gpu_v9::*;
