// SPDX-License-Identifier: MIT OR Apache-2.0
//! mo2d v9.1 Runtime Invariant Guards & Type Boundaries (Whitepaper v9.1 §6.4).
//!
//! 1:1 zero-dependency Rust mirror of `packages/mo2d-ts/src/v91_invariants.ts`:
//! 1. `single_sink_no_direct_carrier_rgb` — `CarrierChannelOnly` contains only pure
//!    geometry/normal/depth/light channels (`P, N_eff, Z, L`) with zero RGB field;
//!    the sole conversion into RGBA is `eval_single_stylized_sink`.
//! 2. `binding_single_source_of_truth` — verifies shared `+c / -c` zero-gap seams
//!    inside `WorldState::complex` and strict midpoint complementarity of rendered
//!    tear lips `T_L(c) / T_R(c)` around mother curve `c`.
//! 3. `timeline_topo_invariant` — verifies scrubbing timelines / toggling
//!    `.heteromorphic` step visibility across `[0, T]` never mutates `CurveComplex`
//!    counts, any `topo_epoch`, or `human_protected_keyframes`.

use std::collections::{BTreeMap, BTreeSet};

use crate::curve_complex::{EdgeId, FaceId, MatterId, Scalar, VertexId};
use crate::matter_lens::Matter;
use crate::world_machine::WorldState;

// ---------------------------------------------------------------------------
// 1. `single_sink_no_direct_carrier_rgb`
// ---------------------------------------------------------------------------

/// Pure 3D carrier output channel (`P, N_eff, Z, L`).
/// Carries no RGB/RGBA fields by construction so direct carrier colors cannot
/// bypass the unified 2D stylized rendering sink.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct CarrierChannelOnly {
    pos_x: f64,
    pos_y: f64,
    depth_z: f64,
    normal_x: f64,
    normal_y: f64,
    normal_z: f64,
    light_factor: f64,
}

impl CarrierChannelOnly {
    pub fn new(
        pos_x: f64,
        pos_y: f64,
        depth_z: f64,
        nx: f64,
        ny: f64,
        nz: f64,
        light_factor: f64,
    ) -> Self {
        let len = (nx * nx + ny * ny + nz * nz).sqrt().max(1e-6);
        Self {
            pos_x,
            pos_y,
            depth_z,
            normal_x: nx / len,
            normal_y: ny / len,
            normal_z: nz / len,
            light_factor: light_factor.clamp(0.0, 2.0),
        }
    }

    pub fn pos(&self) -> (f64, f64) {
        (self.pos_x, self.pos_y)
    }

    pub fn depth_z(&self) -> f64 {
        self.depth_z
    }

    pub fn normal(&self) -> (f64, f64, f64) {
        (self.normal_x, self.normal_y, self.normal_z)
    }

    pub fn light_factor(&self) -> f64 {
        self.light_factor
    }
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct StylizedSinkParams {
    pub base_stroke_rgba: [f64; 4],
    pub shadow_tint: [f64; 3],
    pub key_tint: [f64; 3],
    pub rim_tint: [f64; 3],
    pub cel_terminator: f64,
    pub rim_strength: f64,
}

/// Single unified 2D stylized rendering sink converting `CarrierChannelOnly` -> RGBA.
pub fn eval_single_stylized_sink(
    carrier: &CarrierChannelOnly,
    params: &StylizedSinkParams,
) -> [f64; 4] {
    let ndotl = carrier.light_factor.clamp(0.0, 1.0);
    let band = if ndotl >= params.cel_terminator {
        1.0
    } else {
        0.0
    };
    let fresnel = (1.0 - carrier.normal_z.abs()).max(0.0).powf(2.2) * params.rim_strength;

    let r = (params.base_stroke_rgba[0]
        * (band * params.key_tint[0] + (1.0 - band) * params.shadow_tint[0])
        + fresnel * params.rim_tint[0] * 0.35)
        .clamp(0.0, 1.0);
    let g = (params.base_stroke_rgba[1]
        * (band * params.key_tint[1] + (1.0 - band) * params.shadow_tint[1])
        + fresnel * params.rim_tint[1] * 0.35)
        .clamp(0.0, 1.0);
    let b = (params.base_stroke_rgba[2]
        * (band * params.key_tint[2] + (1.0 - band) * params.shadow_tint[2])
        + fresnel * params.rim_tint[2] * 0.35)
        .clamp(0.0, 1.0);
    [r, g, b, params.base_stroke_rgba[3]]
}

// ---------------------------------------------------------------------------
// 2. `binding_single_source_of_truth`
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, PartialEq)]
pub struct BindingInvariantResult {
    pub ok: bool,
    pub reason: Option<String>,
    pub shared_seam_edge_count: usize,
    pub max_complementary_err: f64,
}

pub struct RenderedTearLips<'a> {
    pub mother_pts: &'a [(f64, f64)],
    pub lip_left: &'a [(f64, f64)],
    pub lip_right: &'a [(f64, f64)],
    pub tolerance: f64,
}

/// Verify that `left_face_id` and `right_face_id` share opposite orientations (`+c / -c`)
/// of `seam_edge_ids` with unique `seam_vertex_ids` in stored `world.complex`, and optionally
/// verify rendered tear lips `T_L(c) / T_R(c)` stay complementary around `c`.
pub fn verify_binding_single_source_of_truth(
    world: &WorldState,
    left_face_id: FaceId,
    right_face_id: FaceId,
    seam_edge_ids: &[EdgeId],
    seam_vertex_ids: &[VertexId],
    rendered: Option<RenderedTearLips<'_>>,
) -> BindingInvariantResult {
    let left_face = match world.complex.find_face(left_face_id) {
        Some(f) => f,
        None => {
            return BindingInvariantResult {
                ok: false,
                reason: Some("missing_left_face".to_string()),
                shared_seam_edge_count: 0,
                max_complementary_err: f64::INFINITY,
            };
        }
    };
    let right_face = match world.complex.find_face(right_face_id) {
        Some(f) => f,
        None => {
            return BindingInvariantResult {
                ok: false,
                reason: Some("missing_right_face".to_string()),
                shared_seam_edge_count: 0,
                max_complementary_err: f64::INFINITY,
            };
        }
    };

    let mut left_dir: BTreeMap<EdgeId, bool> = BTreeMap::new();
    for he in &left_face.half_edges {
        left_dir.insert(he.edge, he.forward);
    }
    let mut right_dir: BTreeMap<EdgeId, bool> = BTreeMap::new();
    for he in &right_face.half_edges {
        right_dir.insert(he.edge, he.forward);
    }

    let mut shared_count = 0usize;
    for &eid in seam_edge_ids {
        match (left_dir.get(&eid), right_dir.get(&eid)) {
            (Some(&l), Some(&r)) if l != r => shared_count += 1,
            (Some(_), Some(_)) => {
                return BindingInvariantResult {
                    ok: false,
                    reason: Some(format!(
                        "edge_{}_same_orientation_expected_opposite_plus_minus_c",
                        eid
                    )),
                    shared_seam_edge_count: shared_count,
                    max_complementary_err: f64::INFINITY,
                };
            }
            _ => {
                return BindingInvariantResult {
                    ok: false,
                    reason: Some(format!("edge_{}_not_shared_by_both_faces", eid)),
                    shared_seam_edge_count: shared_count,
                    max_complementary_err: f64::INFINITY,
                };
            }
        }
    }

    let unique_v: BTreeSet<VertexId> = seam_vertex_ids.iter().copied().collect();
    if unique_v.len() != seam_vertex_ids.len() {
        return BindingInvariantResult {
            ok: false,
            reason: Some("duplicate_seam_vertex_id_in_mother_curve".to_string()),
            shared_seam_edge_count: shared_count,
            max_complementary_err: f64::INFINITY,
        };
    }

    let mut max_err = 0.0_f64;
    if let Some(lips) = rendered {
        if lips.mother_pts.len() != lips.lip_left.len()
            || lips.mother_pts.len() != lips.lip_right.len()
        {
            return BindingInvariantResult {
                ok: false,
                reason: Some("rendered_lip_length_mismatch".to_string()),
                shared_seam_edge_count: shared_count,
                max_complementary_err: f64::INFINITY,
            };
        }
        for i in 0..lips.mother_pts.len() {
            let mx = 0.5 * (lips.lip_left[i].0 + lips.lip_right[i].0);
            let my = 0.5 * (lips.lip_left[i].1 + lips.lip_right[i].1);
            let dx = mx - lips.mother_pts[i].0;
            let dy = my - lips.mother_pts[i].1;
            let err = (dx * dx + dy * dy).sqrt();
            if err > max_err {
                max_err = err;
            }
        }
        if max_err > lips.tolerance {
            return BindingInvariantResult {
                ok: false,
                reason: Some(format!("complementary_lip_drift_{:.4}", max_err)),
                shared_seam_edge_count: shared_count,
                max_complementary_err: max_err,
            };
        }
    }

    BindingInvariantResult {
        ok: true,
        reason: None,
        shared_seam_edge_count: shared_count,
        max_complementary_err: max_err,
    }
}

// ---------------------------------------------------------------------------
// 3. `timeline_topo_invariant`
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TimelineTopoInvariantResult {
    pub ok: bool,
    pub reason: Option<String>,
    pub samples_checked: usize,
    pub base_timeline_epochs: BTreeMap<MatterId, u64>,
}

fn capture_topo_signature(world: &WorldState) -> String {
    let v_epochs: Vec<String> = world
        .complex
        .vertices
        .iter()
        .map(|v| format!("{}:{}", v.id, v.topo_epoch))
        .collect();
    let e_epochs: Vec<String> = world
        .complex
        .edges
        .iter()
        .map(|e| format!("{}:{}", e.id, e.topo_epoch))
        .collect();
    let f_epochs: Vec<String> = world
        .complex
        .faces
        .iter()
        .map(|f| format!("{}:{}", f.id, f.topo_epoch))
        .collect();
    let t_epochs: Vec<String> = world
        .matters
        .iter()
        .filter_map(|m| match m {
            Matter::ActionTimeline(tl) => Some(format!("{}:{}", tl.id, tl.topo_epoch)),
            _ => None,
        })
        .collect();
    let pkf: Vec<String> = world
        .human_protected_keyframes
        .iter()
        .map(|k| format!("{}:{}:{}", k.timeline_id, k.target_key, k.tick))
        .collect();
    format!(
        "V={};E={};F={};VE={};EE={};FE={};TE={};PKF={}",
        world.complex.vertices.len(),
        world.complex.edges.len(),
        world.complex.faces.len(),
        v_epochs.join(","),
        e_epochs.join(","),
        f_epochs.join(","),
        t_epochs.join(","),
        pkf.join("|")
    )
}

/// Verify `timeline_topo_invariant` across sampled ticks: scrubbing timelines and
/// toggling `.heteromorphic` step visibility must never alter `CurveComplex` counts,
/// any `topo_epoch`, or `human_protected_keyframes`.
pub fn verify_timeline_topo_invariant<F>(
    world: &WorldState,
    ticks: &[Scalar],
    mut step_at_tick: F,
) -> TimelineTopoInvariantResult
where
    F: FnMut(Scalar) -> WorldState,
{
    let base_sig = capture_topo_signature(world);
    let mut base_timeline_epochs: BTreeMap<MatterId, u64> = BTreeMap::new();
    for m in &world.matters {
        if let Matter::ActionTimeline(tl) = m {
            base_timeline_epochs.insert(tl.id, tl.topo_epoch);
        }
    }

    for (idx, &tick) in ticks.iter().enumerate() {
        let sampled = step_at_tick(tick);
        let sig = capture_topo_signature(&sampled);
        if sig != base_sig {
            return TimelineTopoInvariantResult {
                ok: false,
                reason: Some(format!(
                    "topology_or_protected_keyframe_mutated_at_tick_{}",
                    tick
                )),
                samples_checked: idx + 1,
                base_timeline_epochs,
            };
        }
    }

    TimelineTopoInvariantResult {
        ok: true,
        reason: None,
        samples_checked: ticks.len(),
        base_timeline_epochs,
    }
}
