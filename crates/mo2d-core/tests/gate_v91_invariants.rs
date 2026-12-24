// SPDX-License-Identifier: MIT OR Apache-2.0
//! Whitepaper v9.1 §6.4 Runtime Invariant Gate (`mo2d-core`).
//!
//! 1:1 Rust counterpart of `verify/test_v91_invariants.ts`:
//! - `single_sink_no_direct_carrier_rgb`
//! - `binding_single_source_of_truth`
//! - `timeline_topo_invariant`

use mo2d_core::curve_complex::{
    BilateralColor, CurveComplex, CurveEdge, Face, FillStyle, HalfEdge, PosWeight, Vertex,
};
use mo2d_core::matter_lens::{ActionTimelineMatter, ActionTimelineScrubLens, LawfulLens, Matter};
use mo2d_core::v91_invariants::{
    eval_single_stylized_sink, verify_binding_single_source_of_truth,
    verify_timeline_topo_invariant, CarrierChannelOnly, RenderedTearLips, StylizedSinkParams,
};
use mo2d_core::world_machine::WorldState;

fn build_shared_seam_world() -> WorldState {
    let c = BilateralColor::symmetric([0.5, 0.6, 0.8, 1.0], 2.0).unwrap();
    let w = PosWeight::new(1.0).unwrap();
    let mut complex = CurveComplex::new();
    complex.vertices = vec![
        Vertex::new(1, 0, 0, 0),
        Vertex::new(2, 0, 100, 0),
        Vertex::new(3, -100, 50, 0),
        Vertex::new(4, 100, 50, 0),
    ];
    complex.edges = vec![
        // Shared mother seam edge 10 (v1 -> v2)
        CurveEdge {
            id: 10,
            v_start: 1,
            v_end: 2,
            ctrl_x: 0,
            ctrl_y: 50,
            ctrl_rho: 0,
            pos_weight: w,
            color_start: c.clone(),
            color_end: c.clone(),
            topo_epoch: 1,
        },
        // Left exterior edges
        CurveEdge {
            id: 11,
            v_start: 2,
            v_end: 3,
            ctrl_x: -50,
            ctrl_y: 75,
            ctrl_rho: 0,
            pos_weight: w,
            color_start: c.clone(),
            color_end: c.clone(),
            topo_epoch: 1,
        },
        CurveEdge {
            id: 12,
            v_start: 3,
            v_end: 1,
            ctrl_x: -50,
            ctrl_y: 25,
            ctrl_rho: 0,
            pos_weight: w,
            color_start: c.clone(),
            color_end: c.clone(),
            topo_epoch: 1,
        },
        // Right exterior edges
        CurveEdge {
            id: 13,
            v_start: 1,
            v_end: 4,
            ctrl_x: 50,
            ctrl_y: 25,
            ctrl_rho: 0,
            pos_weight: w,
            color_start: c.clone(),
            color_end: c.clone(),
            topo_epoch: 1,
        },
        CurveEdge {
            id: 14,
            v_start: 4,
            v_end: 2,
            ctrl_x: 50,
            ctrl_y: 75,
            ctrl_rho: 0,
            pos_weight: w,
            color_start: c.clone(),
            color_end: c,
            topo_epoch: 1,
        },
    ];
    complex.faces = vec![
        // Left face uses +c (forward = true)
        Face {
            id: 100,
            half_edges: vec![
                HalfEdge::new(10, true),
                HalfEdge::new(11, true),
                HalfEdge::new(12, true),
            ],
            fill: FillStyle::DiffusionHarmonic,
            topo_epoch: 1,
        },
        // Right face uses -c (forward = false)
        Face {
            id: 101,
            half_edges: vec![
                HalfEdge::new(10, false),
                HalfEdge::new(13, true),
                HalfEdge::new(14, true),
            ],
            fill: FillStyle::DiffusionHarmonic,
            topo_epoch: 1,
        },
    ];

    let mut world = WorldState::empty();
    world.complex = complex;
    world.matters.push(Matter::ActionTimeline(ActionTimelineMatter {
        id: 50,
        name: "Reveal_Timeline".to_string(),
        is_main_default: true,
        parent_origin: None,
        cursor_tick: 0,
        duration_ticks: 1000,
        looping: false,
        topo_epoch: 0,
        tracks: Vec::new(),
    }));
    world.sync_epochs_from_complex();
    world
}

#[test]
fn gate_v91_single_sink_no_direct_carrier_rgb() {
    let lit = CarrierChannelOnly::new(120.0, -40.0, 80.0, 0.2, -0.3, 0.9, 0.92);
    let shade = CarrierChannelOnly::new(120.0, -40.0, 80.0, 0.2, -0.3, 0.9, 0.12);
    let params = StylizedSinkParams {
        base_stroke_rgba: [0.85, 0.55, 0.65, 1.0],
        shadow_tint: [0.42, 0.45, 0.68],
        key_tint: [1.0, 0.92, 0.82],
        rim_tint: [0.2, 0.88, 1.0],
        cel_terminator: 0.45,
        rim_strength: 0.8,
    };
    let out_lit = eval_single_stylized_sink(&lit, &params);
    let out_shade = eval_single_stylized_sink(&shade, &params);
    assert!(out_lit[0] > out_shade[0]);
    assert_eq!(out_lit[3], 1.0);
}

#[test]
fn gate_v91_binding_single_source_of_truth() {
    let world = build_shared_seam_world();
    let mother = [(0.0, 0.0), (0.0, 100.0)];
    let lip_l = [(-20.0, 0.0), (-45.0, 100.0)];
    let lip_r = [(20.0, 0.0), (45.0, 100.0)];

    let ok = verify_binding_single_source_of_truth(
        &world,
        100,
        101,
        &[10],
        &[1, 2],
        Some(RenderedTearLips {
            mother_pts: &mother,
            lip_left: &lip_l,
            lip_right: &lip_r,
            tolerance: 1e-6,
        }),
    );
    assert!(ok.ok, "expected ok, got {:?}", ok.reason);
    assert_eq!(ok.shared_seam_edge_count, 1);

    let drifted_r = [(32.0, 0.0), (45.0, 100.0)];
    let bad = verify_binding_single_source_of_truth(
        &world,
        100,
        101,
        &[10],
        &[1, 2],
        Some(RenderedTearLips {
            mother_pts: &mother,
            lip_left: &lip_l,
            lip_right: &drifted_r,
            tolerance: 1e-6,
        }),
    );
    assert!(!bad.ok);
}

#[test]
fn gate_v91_timeline_topo_invariant() {
    let world = build_shared_seam_world();
    let res = verify_timeline_topo_invariant(&world, &[0, 250, 500, 750, 1000], |tick| {
        let mut w = world.clone();
        if let Some(Matter::ActionTimeline(tl)) = w.matters.get_mut(0) {
            *tl = ActionTimelineScrubLens.put(tl, tick);
        }
        w
    });
    assert!(res.ok, "expected invariant ok, got {:?}", res.reason);
    assert_eq!(res.samples_checked, 5);

    let bad = verify_timeline_topo_invariant(&world, &[0, 500], |tick| {
        let mut w = world.clone();
        if tick == 500 {
            if let Some(Matter::ActionTimeline(tl)) = w.matters.get_mut(0) {
                tl.topo_epoch += 1;
            }
        }
        w
    });
    assert!(!bad.ok);
}
