// SPDX-License-Identifier: MIT OR Apache-2.0
//! Milestone M1 Acceptance Gate — mo2d v9.0 Deterministic Core Runtime (`WorldMachine` + `.mo2d/v9.0`).
//!
//! Exercises 1:1 runtime mirrors of all Lean 4.14.0 theorems in `formal/Mo2dV9/`:
//! 1. Axiom 1 (`CurveComplex`): Abelian deform group, `PosWeight > 0`, shared-edge zero-gap seam,
//!    atomic `splitEdge` preserving `StrictFaceClosed`, and descending multi-split confluence.
//! 2. Axiom 2 (`SceneTree`): Inductive acyclicity, orthogonal visibility/blend/clip, invisible emits empty.
//! 3. Axiom 3 (`MatterLens`): `LawfulLens` laws + composition, `SimplexWeights` + `anchor_reproduction_exact`,
//!    `project_positive_weight`, and arbitrary-length `WarpDAG` cycle rejection (`k = 1, 2, 3, 5`).
//! 4. Axiom 4 (`CoCreateAndCaps`): `Coalesce -> SemanticDiff` bit-exactness, disjoint Human/AI commutativity,
//!    `human_protected_safety`, `topoEpoch` split conflict guard, MVCC `Branch` zero-pollution & checked merge,
//!    and `Builder` vs `Driver` `EncapsulatedAsset` isolation & upgrade preservation.
//! 5. `.mo2d/v9.0` serializer/validator: canonical byte-determinism, unknown-key passthrough,
//!    strict load-time invariant gates, and lossless project-dir <-> `--BLOBS--` package round-trips.

use std::collections::BTreeMap;
use std::fs;
use std::path::PathBuf;

use mo2d_core::cocreate_caps::{
    apply_asset_script, apply_delta_stream, coalesce_deltas, coalesce_to_semantic_diff,
    merge_protected_op, split_sequence_descending, split_two_descending, AgentKind, AssetOp,
    Capability, CheckedMergeOutcome, DeformEvent, EncapsulatedAsset, PortDomain, PortSpec,
    ProtectedOverlayOp,
};
use mo2d_core::curve_complex::{
    rewrite_half_edge_for_split, BilateralColor, CurveComplex, CurveEdge, Face, FillStyle,
    HalfEdge, PosWeight, Vertex, VertexDelta,
};
use mo2d_core::format_v9::{
    load_project_dir, pack_dir_to_file, pack_package_bytes, save_project_dir, unpack_file_to_dir,
    unpack_package_bytes, world_from_json_str, world_to_json_bytes,
};
use mo2d_core::json;
use mo2d_core::matter_lens::{
    eval_sphere_dual_selector, eval_weighted_delta, project_positive_weight,
    sphere_to_dual_selectors, validate_and_toposort_warp_dag, ActionTimelineMatter,
    ActionTimelineScrubLens, BitmapMatter, BlendDomain, ComposedLens, FrameSelectorLens,
    FrameSelectorMatter, KeyframeAddress, LawfulLens, Matter, SimplexWeights, SkeletonAnglesLens,
    SkeletonMatter, SparseKeyframe, SphereLens, SphereRigMatter, Stage3DCamPosLens,
    Stage3DMatter, TimelineMatter, TimelineScrubLens, TrackDomain, TrackEasing, TrackKeyValue,
    TrackTarget, WarpEdge, TICKS_PER_SECOND,
};
use mo2d_core::scene_tree::{
    collect_scene_visuals, BlendMode, DrawPayload, SceneNode, VisualLine, Visualizable,
};
use mo2d_core::world_machine::{
    build_scene_digest, split_edge_multi_descending, world_run, world_step, MultiSplitRequest,
    MvccWorld, ProtectedResidual, WorldOp, WorldState, WorldStepResult,
};

fn sample_bilateral() -> BilateralColor {
    BilateralColor::new([0.95, 0.85, 0.80, 1.0], [0.85, 0.65, 0.62, 1.0], 4.0).unwrap()
}

/// Build a canonical shared-edge diamond `CurveComplex`:
/// Two adjacent triangular faces (Face 0: v0->v1->v2, Face 1: v0->v2->v3) sharing edge 1 (v0->v2).
fn make_shared_edge_world() -> WorldState {
    let bc = sample_bilateral();
    let v0 = Vertex::new(0, 0, 0, 100);
    let v1 = Vertex::new(1, 1000, -500, 100);
    let v2 = Vertex::new(2, 2000, 0, 100);
    let v3 = Vertex::new(3, 1000, 500, 100);

    let mk_edge = |id, s, e, cx, cy| CurveEdge {
        id,
        v_start: s,
        v_end: e,
        ctrl_x: cx,
        ctrl_y: cy,
        ctrl_rho: 100,
        pos_weight: PosWeight::new(1.0).unwrap(),
        color_start: bc.clone(),
        color_end: bc.clone(),
        topo_epoch: 1,
    };

    let edges = vec![
        mk_edge(0, 0, 1, 500, -300),
        mk_edge(1, 1, 2, 1500, -300),
        mk_edge(2, 0, 2, 1000, 0), // shared seam!
        mk_edge(3, 2, 3, 1500, 300),
        mk_edge(4, 3, 0, 500, 300),
    ];

    let face0 = Face {
        id: 0,
        half_edges: vec![
            HalfEdge::new(0, true),
            HalfEdge::new(1, true),
            HalfEdge::new(2, false), // 2 -> 0
        ],
        fill: FillStyle::DiffusionHarmonic,
        topo_epoch: 1,
    };
    let face1 = Face {
        id: 1,
        half_edges: vec![
            HalfEdge::new(2, true), // 0 -> 2
            HalfEdge::new(3, true),
            HalfEdge::new(4, true),
        ],
        fill: FillStyle::Solid([0.2, 0.4, 0.8, 1.0]),
        topo_epoch: 1,
    };

    let complex = CurveComplex {
        vertices: vec![v0, v1, v2, v3],
        edges,
        faces: vec![face0, face1],
    };

    let scene = SceneNode {
        id: 0,
        visible: true,
        opacity: 1000,
        blend: BlendMode::Normal,
        clip_face: None,
        payload: DrawPayload::Empty,
        children: vec![
            SceneNode {
                id: 1,
                visible: true,
                opacity: 900,
                blend: BlendMode::Multiply,
                clip_face: Some(0),
                payload: DrawPayload::Faces(vec![0, 1]),
                children: vec![],
                asset_ref: None,
                asset_kind: None,
        sealed: false,
            },
            SceneNode {
                id: 2,
                visible: true,
                opacity: 1000,
                blend: BlendMode::Normal,
                clip_face: None,
                payload: DrawPayload::Edges(vec![0, 2, 4]),
                children: vec![],
                asset_ref: None,
                asset_kind: None,
        sealed: false,
            },
        ],
        asset_ref: None,
        asset_kind: None,
        sealed: false,
    };

    let mut warp_rank = BTreeMap::new();
    warp_rank.insert(10, 1);
    warp_rank.insert(20, 2);
    warp_rank.insert(30, 3);

    let sphere = Matter::SphereRig(SphereRigMatter {
        id: 10,
        yaw: 0,
        pitch: 0,
        roll: 250,
        anchor_count: 3,
        blend_mode: BlendDomain::Isomorphic(SimplexWeights::one_hot(3, 0).unwrap()),
    });
    let skel = Matter::Skeleton(SkeletonMatter {
        id: 20,
        num_variants: 3,
        active_variant: 0,
        joint_angles: vec![0, 450],
        bone_radii: vec![120, 90],
        bend_signs: vec![true, false],
    });
    let timeline = Matter::Timeline(TimelineMatter {
        id: 30,
        cursor_tick: 0,
        duration_ticks: TICKS_PER_SECOND * 2,
        looping: true,
    });
    let bmp = Matter::Bitmap(BitmapMatter {
        id: 40,
        blob_ref: "tex/diffuse.bin".into(),
        width: 64,
        height: 64,
    });

    let public_ports = vec![
        PortSpec {
            port_id: 1,
            name: "head.yaw".into(),
            min_val: -1000,
            max_val: 1000,
            domain: PortDomain::Continuous,
        },
        PortSpec {
            port_id: 2,
            name: "body.pose_variant".into(),
            min_val: 0,
            max_val: 2,
            domain: PortDomain::DiscreteFin(3),
        },
    ];

    let asset = EncapsulatedAsset {
        asset_id: 100,
        name: "@std/avatar_sphere_head".into(),
        private_complex: complex.clone(),
        private_matters: vec![sphere.clone()],
        public_ports: public_ports.clone(),
        port_values: BTreeMap::from([(1, 0), (2, 0)]),
    };

    let mut w = WorldState {
        complex,
        scene,
        matters: vec![sphere, skel, timeline, bmp],
        warp_edges: vec![WarpEdge::new(10, 20)],
        warp_rank,
        assets: vec![asset],
        public_ports,
        port_values: BTreeMap::from([(1, 0), (2, 0)]),
        vertex_topo_epoch: BTreeMap::new(),
        edge_topo_epoch: BTreeMap::new(),
        human_protected: Default::default(),
        human_protected_keyframes: Default::default(),
        exact_3d_residuals: Default::default(),
        op_log: Vec::new(),
    };
    w.sync_epochs_from_complex();
    w.validate_well_formed().expect("seed world must be well-formed");
    w
}

#[test]
fn v9_axiom1_abelian_deform_and_shared_edge_split() {
    let w = make_shared_edge_world();
    let v0 = w.complex.find_vertex(0).unwrap();
    let a = VertexDelta::new(125, -340, 15);
    let b = VertexDelta::new(-40, 200, -5);

    for prev_only in [false, true] {
        assert_eq!(v0.deform(VertexDelta::ZERO, prev_only), *v0);
        assert_eq!(v0.deform(a, prev_only).deform(a.neg(), prev_only), *v0);
        assert_eq!(
            v0.deform(a, prev_only).deform(b, prev_only),
            v0.deform(b, prev_only).deform(a, prev_only)
        );
        assert_eq!(
            v0.deform(a, prev_only).deform(b, prev_only),
            v0.deform(a.add(b), prev_only)
        );
    }

    // PosWeight strictly > 0
    assert!(PosWeight::new(0.0).is_err());
    assert!(PosWeight::new(-1.0).is_err());
    assert!(PosWeight::new(f64::NAN).is_err());
    assert!(PosWeight::new(f64::INFINITY).is_err());
    assert!(PosWeight::from_pos_val(0).value() > 0.0);

    // Shared-edge split symmetry (`splitEdge_preserves_shared_seam`)
    let he = HalfEdge::new(2, true);
    let fwd_rewritten = rewrite_half_edge_for_split(2, 10, 11, he);
    let rev_from_fwd: Vec<HalfEdge> = fwd_rewritten.iter().rev().map(|h| h.flip()).collect();
    let rev_rewritten = rewrite_half_edge_for_split(2, 10, 11, he.flip());
    assert_eq!(rev_from_fwd, rev_rewritten);

    // Rational split of shared edge 2 at u = 0.4 preserves WorldWellFormed & StrictFaceClosed
    let split_data = w.complex.compute_rational_split(2, 0.4, 99).unwrap();
    let res = world_step(
        Capability::Builder,
        &w,
        WorldOp::SplitEdge {
            target_id: 2,
            v_mid: split_data.v_mid,
            e1_id: 20,
            e2_id: 21,
            ctrl1: split_data.ctrl1,
            ctrl2: split_data.ctrl2,
            w1: split_data.w1,
            w2: split_data.w2,
            c_mid: split_data.c_mid,
        },
    );
    let w2 = res.into_ok().expect("shared-edge split must succeed");
    w2.validate_well_formed().expect("split must preserve WorldWellFormed");
    assert!(w2.complex.find_edge(2).is_none());
    assert!(w2.complex.find_edge(20).is_some());
    assert!(w2.complex.find_edge(21).is_some());
    // SceneTree edges payload rewrote [0, 2, 4] -> [0, 20, 21, 4]
    assert_eq!(
        w2.scene.children[1].payload,
        DrawPayload::Edges(vec![0, 20, 21, 4])
    );
    // Both faces now have 4 half-edges and remain strictly closed
    assert_eq!(w2.complex.find_face(0).unwrap().half_edges.len(), 4);
    assert_eq!(w2.complex.find_face(1).unwrap().half_edges.len(), 4);
}

#[test]
fn v9_descending_multi_split_confluence() {
    let seq = vec![10, 20, 30, 40, 50, 60];
    let (s1, s2, s3) = split_two_descending(&seq, 2, 4);
    let mut joined = Vec::new();
    joined.extend(s1);
    joined.extend(s2);
    joined.extend(s3);
    assert_eq!(joined, seq);

    let p_asc = split_sequence_descending(&seq, &[1, 3, 5]);
    let p_desc = split_sequence_descending(&seq, &[5, 3, 1]);
    let p_mix = split_sequence_descending(&seq, &[3, 1, 5, 3]);
    assert_eq!(p_asc, p_desc);
    assert_eq!(p_asc, p_mix);
    let flat: Vec<i32> = p_asc.into_iter().flatten().collect();
    assert_eq!(flat, seq);

    // Multi-split on shared edge 2 in WorldState must be order-independent!
    let w = make_shared_edge_world();
    let req_a = MultiSplitRequest { u: 0.25, v_mid_id: 101, e_left_id: 201, e_right_id: 202 };
    let req_b = MultiSplitRequest { u: 0.75, v_mid_id: 102, e_left_id: 203, e_right_id: 204 };
    let w_ab = split_edge_multi_descending(Capability::Builder, &w, 2, &[req_a, req_b])
        .into_ok()
        .unwrap();
    let w_ba = split_edge_multi_descending(Capability::Builder, &w, 2, &[req_b, req_a])
        .into_ok()
        .unwrap();
    w_ab.validate_well_formed().unwrap();
    assert_eq!(w_ab, w_ba, "descending multi-split must be strictly confluent");
    assert_eq!(w_ab.complex.find_face(0).unwrap().half_edges.len(), 5);
    assert_eq!(w_ab.complex.find_face(1).unwrap().half_edges.len(), 5);
}

#[test]
fn v9_axiom2_scene_tree_orthogonality() {
    let w = make_shared_edge_world();
    let s1 = w.scene.set_visible(1, false);
    assert!(!s1.children[0].visible);
    assert_eq!(s1.children[0].blend, BlendMode::Multiply);
    assert_eq!(s1.children[0].clip_face, Some(0));

    let s2 = s1.set_blend(1, BlendMode::Screen);
    assert!(!s2.children[0].visible);
    assert_eq!(s2.children[0].blend, BlendMode::Screen);
    assert_eq!(s2.children[0].clip_face, Some(0));

    let resolve = |pay: &DrawPayload| -> Vec<VisualLine> {
        match pay {
            DrawPayload::Edges(eids) => eids
                .iter()
                .filter_map(|&id| w.complex.find_edge(id))
                .flat_map(Visualizable::project_lines)
                .collect(),
            DrawPayload::Faces(fids) => fids
                .iter()
                .filter_map(|&id| w.complex.find_face(id))
                .flat_map(Visualizable::project_lines)
                .collect(),
            _ => Vec::new(),
        }
    };

    // Invisible root emits strictly empty visual lines
    let hidden_root = w.scene.set_visible(0, false);
    assert!(collect_scene_visuals(&hidden_root, &resolve).is_empty());
}

#[test]
fn v9_axiom3_lenses_blendspace_and_warp_dag_acyclic() {
    // LawfulLens GetPut / PutGet / PutPut + Composition
    let rig = SphereRigMatter {
        id: 1,
        yaw: 120,
        pitch: -45,
        roll: 777,
        anchor_count: 3,
        blend_mode: BlendDomain::Isomorphic(SimplexWeights::one_hot(3, 1).unwrap()),
    };
    let lens = SphereLens;
    assert_eq!(lens.put(&rig, lens.get(&rig)), rig);
    assert_eq!(lens.get(&lens.put(&rig, (300, -100))), (300, -100));
    assert_eq!(
        lens.put(&lens.put(&rig, (1, 2)), (3, 4)),
        lens.put(&rig, (3, 4))
    );
    // Preserves unprojected roll
    assert_eq!(lens.put(&rig, (300, -100)).roll, 777);

    // Compose SphereLens with Yaw-only projection
    struct FirstOfPair;
    impl LawfulLens<(i64, i64), i64> for FirstOfPair {
        fn get(&self, m: &(i64, i64)) -> i64 {
            m.0
        }
        fn put(&self, m: &(i64, i64), v: i64) -> (i64, i64) {
            (v, m.1)
        }
    }
    let composed = ComposedLens::new(SphereLens, FirstOfPair);
    assert_eq!(composed.put(&rig, composed.get(&rig)), rig);
    assert_eq!(composed.get(&composed.put(&rig, 555)), 555);
    assert_eq!(composed.put(&rig, 555).pitch, -45);
    assert_eq!(composed.put(&rig, 555).roll, 777);

    // Other standard lenses
    let skel = SkeletonMatter {
        id: 2,
        num_variants: 2,
        active_variant: 0,
        joint_angles: vec![10, 20],
        bone_radii: vec![5, 5],
        bend_signs: vec![true, false],
    };
    assert_eq!(SkeletonAnglesLens.put(&skel, SkeletonAnglesLens.get(&skel)), skel);
    let cam = Stage3DMatter {
        id: 3,
        cam_x: 1,
        cam_y: 2,
        cam_z: 3,
        cam_yaw: 4,
        cam_pitch: 5,
        focus_dist: 100,
        z_near: 10,
    };
    assert_eq!(Stage3DCamPosLens.put(&cam, Stage3DCamPosLens.get(&cam)), cam);
    let tl = TimelineMatter {
        id: 4,
        cursor_tick: 1000,
        duration_ticks: TICKS_PER_SECOND,
        looping: true,
    };
    assert_eq!(TimelineScrubLens.put(&tl, TimelineScrubLens.get(&tl)), tl);

    // Near-plane positive weight guard
    assert!(project_positive_weight(PosWeight::new(1.5).unwrap(), 100, 10).unwrap().value() > 0.0);
    assert!(project_positive_weight(PosWeight::new(1.5).unwrap(), 10, 10).is_err());

    // SimplexWeights exact anchor reproduction (`anchor_reproduction_exact`)
    let anchors = [-12345_i64, 0, 987654, -42];
    for i in 0..anchors.len() {
        let sw = SimplexWeights::one_hot(anchors.len(), i).unwrap();
        assert_eq!(sw.blend_scalars(&anchors).unwrap(), anchors[i]);
    }
    assert!(SimplexWeights::new(vec![500, 499]).is_err());

    // WarpDAG arbitrary-length cycle rejection (k = 1, 2, 3, 5)
    assert!(validate_and_toposort_warp_dag(&[WarpEdge::new(1, 1)], None).is_err());
    assert!(validate_and_toposort_warp_dag(&[WarpEdge::new(1, 2), WarpEdge::new(2, 1)], None).is_err());
    assert!(validate_and_toposort_warp_dag(
        &[WarpEdge::new(1, 2), WarpEdge::new(2, 3), WarpEdge::new(3, 1)],
        None
    ).is_err());
    assert!(validate_and_toposort_warp_dag(
        &[
            WarpEdge::new(1, 2),
            WarpEdge::new(2, 3),
            WarpEdge::new(3, 4),
            WarpEdge::new(4, 5),
            WarpEdge::new(5, 1),
        ],
        None
    ).is_err());
    let order = validate_and_toposort_warp_dag(
        &[WarpEdge::new(1, 2), WarpEdge::new(2, 3), WarpEdge::new(1, 3)],
        None,
    )
    .unwrap();
    assert_eq!(order, vec![1, 2, 3]);
}

#[test]
fn v9_axiom4_coalesce_protection_mvcc_and_builder_driver_caps() {
    let w = make_shared_edge_world();

    // 1. Lossless drag coalescing (`coalesce_deform_exact`) -> SemanticDiff
    let frames: Vec<VertexDelta> = (0..240)
        .map(|i| VertexDelta::new(if i % 2 == 0 { 3 } else { -1 }, 2, if i % 10 == 0 { 1 } else { 0 }))
        .collect();
    let v0 = w.complex.find_vertex(0).unwrap();
    assert_eq!(
        apply_delta_stream(v0, &frames, false),
        v0.deform(coalesce_deltas(&frames), false)
    );
    let events: Vec<DeformEvent> = frames
        .iter()
        .map(|&delta| DeformEvent {
            author: AgentKind::Human,
            vertex_id: 0,
            delta,
            prev_only: false,
        })
        .collect();
    let diff = coalesce_to_semantic_diff(&events, &w.complex, &w.scene);
    assert_eq!(diff.raw_event_count, 240);
    assert_eq!(diff.entries.len(), 1);
    assert_eq!(diff.entries[0].net_delta, coalesce_deltas(&frames));
    assert_eq!(diff.entries[0].affected_faces, vec![0, 1]);

    // 2. Disjoint Human/AI commute
    let d_h = VertexDelta::new(50, 10, 0);
    let d_a = VertexDelta::new(-30, 80, 5);
    assert_eq!(
        w.complex.deform_vertex(0, d_h, false).deform_vertex(3, d_a, false),
        w.complex.deform_vertex(3, d_a, false).deform_vertex(0, d_h, false)
    );

    // 3. Human-protected safety & stale topoEpoch guard
    let outcome_stale = merge_protected_op(
        &w.complex,
        |_| 2,
        |_| false,
        ProtectedOverlayOp {
            author: AgentKind::Ai,
            target_vertex: 0,
            expected_topo_epoch: 1,
            delta: d_a,
            prev_only: false,
        },
    );
    assert_eq!(
        outcome_stale,
        CheckedMergeOutcome::RejectedStaleTopology {
            vid: 0,
            expected: 1,
            actual: 2
        }
    );

    let outcome_prot = merge_protected_op(
        &w.complex,
        |_| 1,
        |vid| vid == 0,
        ProtectedOverlayOp {
            author: AgentKind::Ai,
            target_vertex: 0,
            expected_topo_epoch: 1,
            delta: d_a,
            prev_only: false,
        },
    );
    assert_eq!(outcome_prot, CheckedMergeOutcome::RejectedProtected(0));

    // 4. MVCC Branch zero-pollution + human_protected_safety + checked merge
    let w_prot = world_step(Capability::Builder, &w, WorldOp::ProtectVertex { vertex_id: 0 })
        .into_ok()
        .unwrap();
    let mut mvcc = MvccWorld::new(w_prot.clone());
    mvcc.fork_branch(1).unwrap();
    mvcc.step_branch(
        1,
        WorldOp::DeformVertex {
            author: AgentKind::Ai,
            vertex_id: 0,
            expected_epoch: 1,
            delta: d_a,
            prev_only: false,
        },
    )
    .unwrap();
    // Committed world is 100% untouched
    assert_eq!(mvcc.committed, w_prot);
    // Checked merge rejects AI overwrite of human-protected vertex 0
    assert_eq!(
        mvcc.check_merge_branch(Capability::Builder, 1).unwrap(),
        WorldStepResult::RejectedProtected(0)
    );
    assert_eq!(mvcc.committed, w_prot);

    // Valid branch on unprotected vertex 3 commits cleanly & preserves WorldWellFormed
    mvcc.fork_branch(2).unwrap();
    mvcc.step_branch(
        2,
        WorldOp::DeformVertex {
            author: AgentKind::Ai,
            vertex_id: 3,
            expected_epoch: 1,
            delta: d_a,
            prev_only: false,
        },
    )
    .unwrap();
    let merged = mvcc
        .check_merge_branch(Capability::Builder, 2)
        .unwrap()
        .into_ok()
        .unwrap();
    merged.validate_well_formed().unwrap();
    assert_eq!(merged.complex.find_vertex(3).unwrap().x, 1000 - 30);

    // 5. Builder vs Driver capability isolation (`worldDriver_preserves_rig`, `worldUpgrade_preserves_driver_script`)
    let driver_script = vec![
        WorldOp::DrivePort { port_id: 1, val: 420 },
        WorldOp::DrivePort { port_id: 2, val: 2 },
        WorldOp::DriveAssetPort { asset_id: 100, port_id: 1, val: -300 },
    ];
    let w_driven = world_run(Capability::Driver, &w, &driver_script)
        .into_ok()
        .expect("Driver script targeting valid ports must succeed");
    assert_eq!(w_driven.complex, w.complex);
    assert_eq!(w_driven.scene, w.scene);
    assert_eq!(w_driven.warp_edges, w.warp_edges);
    assert_eq!(w_driven.public_ports, w.public_ports);
    assert_eq!(w_driven.assets[0].private_complex, w.assets[0].private_complex);

    // Driver cannot mutate geometry or warpDag
    assert_eq!(
        world_step(
            Capability::Driver,
            &w,
            WorldOp::DeformVertex {
                author: AgentKind::Human,
                vertex_id: 1,
                expected_epoch: 1,
                delta: d_h,
                prev_only: false,
            }
        ),
        WorldStepResult::RejectedCapability
    );

    // Asset-level upgrade compatibility (`upgrade_preserves_driver_script`)
    let asset_v1 = w.assets[0].clone();
    let mut asset_v2 = asset_v1.clone();
    asset_v2.private_complex = asset_v2.private_complex.deform_vertex(1, VertexDelta::new(500, 500, 0), false);
    let asset_script = vec![
        AssetOp::DrivePort { port_id: 1, val: 500 },
        AssetOp::DrivePort { port_id: 2, val: 1 },
    ];
    assert!(apply_asset_script(Capability::Driver, &asset_v1, &asset_script).is_some());
    let driven_v2 = apply_asset_script(Capability::Driver, &asset_v2, &asset_script).unwrap();
    assert_eq!(driven_v2.private_complex, asset_v2.private_complex);

    // Compact SceneDigest
    let digest = build_scene_digest(&w);
    assert_eq!(digest.shared_edges, vec![(2, vec![0, 1])]);
    assert_eq!(digest.scene_node_count, 3);
}

#[test]
fn v9_format_determinism_dual_containers_and_load_gates() {
    let w = make_shared_edge_world();
    let unknown = vec![("vendor.customMeta".to_string(), json::Value::Str("keep-me".into()))];
    let blobs = vec![
        ("tex/z.bin".to_string(), vec![9, 8, 7, 6]),
        ("tex/diffuse.bin".to_string(), vec![0, 1, 2, 3, 4, 5]),
    ];

    // Canonical JSON round-trip byte-equality + unknown key passthrough
    let json_bytes_1 = world_to_json_bytes(&w, &unknown).unwrap();
    let (w_parsed, unknown_parsed) = world_from_json_str(std::str::from_utf8(&json_bytes_1).unwrap()).unwrap();
    assert_eq!(w_parsed, w);
    assert_eq!(unknown_parsed, unknown);
    let json_bytes_2 = world_to_json_bytes(&w_parsed, &unknown_parsed).unwrap();
    assert_eq!(json_bytes_1, json_bytes_2, "save->load->save must be byte-identical");

    // Package `--BLOBS--` round-trip byte-equality regardless of input blob order
    let pkg_bytes = pack_package_bytes(&w, &blobs, &unknown).unwrap();
    let unpacked = unpack_package_bytes(&pkg_bytes).unwrap();
    assert_eq!(unpacked.world, w);
    assert_eq!(unpacked.blobs[0].0, "tex/diffuse.bin");
    assert_eq!(unpacked.blobs[1].0, "tex/z.bin");
    let pkg_bytes_2 = pack_package_bytes(&unpacked.world, &unpacked.blobs, &unpacked.unknown).unwrap();
    assert_eq!(pkg_bytes, pkg_bytes_2);

    // Dual container round-trip: project dir <-> single-file package
    let base: PathBuf = std::env::temp_dir().join(format!("mo2d_v9_m1_gate_{}", std::process::id()));
    let dir_a = base.join("proj_a");
    let pkg_file = base.join("packed.mo2d");
    let dir_b = base.join("proj_b");
    let _ = fs::remove_dir_all(&base);

    save_project_dir(&dir_a, &w, &blobs, &unknown).unwrap();
    pack_dir_to_file(&dir_a, &pkg_file).unwrap();
    let loaded_b = unpack_file_to_dir(&pkg_file, &dir_b).unwrap();
    let loaded_a = load_project_dir(&dir_a).unwrap();
    assert_eq!(loaded_a, loaded_b);
    let _ = fs::remove_dir_all(&base);

    // Strict load-time invariant gates:
    let base_text = std::str::from_utf8(&json_bytes_1).unwrap();

    // Gate A: PosWeight <= 0 rejected
    let bad_weight = base_text.replace("\"posWeight\": 1", "\"posWeight\": 0");
    assert_ne!(bad_weight, base_text, "Gate A mutation must apply");
    assert!(world_from_json_str(&bad_weight).is_err(), "posWeight <= 0 must be rejected");

    // Gate B: Open (unclosed) face rejected (`StrictFaceClosed`)
    let bad_face = base_text.replace("\"forward\": false", "\"forward\": true");
    assert!(world_from_json_str(&bad_face).is_err(), "unclosed face must be rejected");

    // Gate C: Flat parentId rejected in inductive SceneTree
    let bad_scene = base_text.replace("\"visible\": true,", "\"visible\": true, \"parentId\": 0,");
    assert!(world_from_json_str(&bad_scene).is_err(), "flat parentId must be rejected");

    // Gate D: Cyclic WarpDAG rejected (`warpDag_no_cycle`)
    let bad_warp = base_text.replace(
        "\"driver\": 10,\n      \"target\": 20",
        "\"driver\": 10,\n      \"target\": 20\n    },\n    {\n      \"driver\": 20,\n      \"target\": 10",
    );
    assert!(world_from_json_str(&bad_warp).is_err(), "cyclic WarpDAG must be rejected");

    // Gate E: Missing clipFace rejected
    let bad_clip = base_text.replace("\"clipFace\": 0", "\"clipFace\": 999");
    assert!(world_from_json_str(&bad_clip).is_err(), "dangling clipFace must be rejected");
}

#[test]
fn v9_1_multiverse_action_timeline_and_dual_frame_selectors() {
    // 1. ActionTimelineScrubLens & FrameSelectorLens laws
    let main_tl = ActionTimelineMatter {
        id: 100,
        name: "main.global".to_string(),
        parent_origin: None,
        is_main_default: true,
        cursor_tick: 120,
        duration_ticks: TICKS_PER_SECOND,
        looping: true,
        topo_epoch: 1,
        tracks: Vec::new(),
    };
    assert_eq!(ActionTimelineScrubLens.put(&main_tl, ActionTimelineScrubLens.get(&main_tl)), main_tl);
    assert_eq!(ActionTimelineScrubLens.get(&ActionTimelineScrubLens.put(&main_tl, 777)), 777);

    let fs = FrameSelectorMatter {
        id: 101,
        name: "selector.horizontal".to_string(),
        target_timeline: 100,
        frame_tick: 500,
        weight: 800,
        min_tick: 0,
        max_tick: TICKS_PER_SECOND,
        entries: Vec::new(),
    };
    assert_eq!(FrameSelectorLens.put(&fs, FrameSelectorLens.get(&fs)), fs);
    assert_eq!(FrameSelectorLens.get(&FrameSelectorLens.put(&fs, (250, 950))), (250, 950));

    // 2. Relative-delta weighted summation exactness
    assert_eq!(eval_weighted_delta(120, 450, 0), 120);
    assert_eq!(eval_weighted_delta(120, 450, 1000), 570);
    assert_eq!(eval_weighted_delta(120, -400, 500), -80);

    // 3. 3D Sphere Dual-Selector 180° Head Turn + polar cos(±90°) = 0 contraction
    let eq = sphere_to_dual_selectors(1000, 0, 1000, 1000);
    assert_eq!(eq.weight_h, 1000);
    assert_eq!(eq.weight_corr, 0);
    assert_eq!(eval_sphere_dual_selector(100, 250, eq.weight_h, 0, eq.weight_v, 99, eq.weight_corr), 350);

    let pole = sphere_to_dual_selectors(1000, 1000, 1000, 1000);
    assert_eq!(pole.weight_h, 0);
    assert_eq!(pole.weight_v, 1000);
    assert_eq!(pole.weight_corr, 1000);
    assert_eq!(eval_sphere_dual_selector(100, 250, pole.weight_h, -120, pole.weight_v, 40, pole.weight_corr), 20);

    // H/V commutativity
    assert_eq!(
        eval_sphere_dual_selector(50, 300, 700, -180, 1000, 40, 500),
        eval_sphere_dual_selector(50, -180, 1000, 300, 700, 40, 500)
    );

    // 4. Canonical .mo2d/v9.0 round-trip with ActionTimeline + FrameSelector
    let mut mv = make_shared_edge_world();
    let child_tl = ActionTimelineMatter {
        id: 102,
        name: "action.turn".to_string(),
        parent_origin: Some((100, 0)),
        is_main_default: false,
        cursor_tick: 500,
        duration_ticks: 1000,
        looping: false,
        topo_epoch: 1,
        tracks: Vec::new(),
    };
    let sel_child = FrameSelectorMatter {
        id: 103,
        name: "selector.turn".to_string(),
        target_timeline: 102,
        frame_tick: 500,
        weight: 850,
        min_tick: 0,
        max_tick: 1000,
        entries: Vec::new(),
    };
    mv.matters.push(Matter::ActionTimeline(main_tl));
    mv.matters.push(Matter::ActionTimeline(child_tl.clone()));
    mv.matters.push(Matter::FrameSelector(sel_child.clone()));
    mv.validate_well_formed().unwrap();

    let bytes1 = world_to_json_bytes(&mv, &[]).unwrap();
    let (reparsed, _) = world_from_json_str(std::str::from_utf8(&bytes1).unwrap()).unwrap();
    assert_eq!(reparsed, mv);
    assert_eq!(world_to_json_bytes(&reparsed, &[]).unwrap(), bytes1);

    // 5. Reject duplicate is_main_default, dangling target_timeline, and cross-timeline cycle
    let mut dup_main = mv.clone();
    dup_main.matters.push(Matter::ActionTimeline(ActionTimelineMatter {
        id: 104,
        name: "second.main".to_string(),
        parent_origin: None,
        is_main_default: true,
        cursor_tick: 0,
        duration_ticks: 1000,
        looping: false,
        topo_epoch: 1,
        tracks: Vec::new(),
    }));
    assert!(dup_main.validate_well_formed().is_err());

    let mut bad_target = mv.clone();
    bad_target.matters.push(Matter::FrameSelector(FrameSelectorMatter {
        id: 105,
        name: "bad.sel".to_string(),
        target_timeline: 9999,
        frame_tick: 0,
        weight: 500,
        min_tick: 0,
        max_tick: 1000,
        entries: Vec::new(),
    }));
    assert!(bad_target.validate_well_formed().is_err());

    let mut cyc = make_shared_edge_world();
    cyc.matters.push(Matter::ActionTimeline(ActionTimelineMatter {
        id: 201,
        name: "cyc.a".to_string(),
        parent_origin: Some((202, 0)),
        is_main_default: false,
        cursor_tick: 0,
        duration_ticks: 1000,
        looping: false,
        topo_epoch: 1,
        tracks: Vec::new(),
    }));
    cyc.matters.push(Matter::ActionTimeline(ActionTimelineMatter {
        id: 202,
        name: "cyc.b".to_string(),
        parent_origin: Some((201, 0)),
        is_main_default: false,
        cursor_tick: 0,
        duration_ticks: 1000,
        looping: false,
        topo_epoch: 1,
        tracks: Vec::new(),
    }));
    assert!(cyc.validate_well_formed().is_err());
}

#[test]
fn v9_1_m6_sparse_tracks_and_keyframe_protection() {
    let mut w = make_shared_edge_world();
    w.matters.push(Matter::ActionTimeline(ActionTimelineMatter {
        id: 300,
        name: "turn.360".to_string(),
        parent_origin: None,
        is_main_default: true,
        cursor_tick: 0,
        duration_ticks: 1000,
        looping: true,
        topo_epoch: 1,
        tracks: Vec::new(),
    }));

    // 1. Continuous .isomorphic track with cubicBezier easing
    w = world_step(
        Capability::Builder,
        &w,
        WorldOp::SetTrackKeyframe {
            author: AgentKind::Human,
            timeline_id: 300,
            target: TrackTarget::PortValue { port_id: "head.yaw".into() },
            domain: TrackDomain::Isomorphic,
            keyframe: SparseKeyframe {
                tick: 0,
                value: TrackKeyValue::Scalar(0),
                easing: TrackEasing::CubicBezier { x1: 420, y1: 0, x2: 580, y2: 1000 },
            },
        },
    )
    .into_ok()
    .unwrap();
    w = world_step(
        Capability::Builder,
        &w,
        WorldOp::SetTrackKeyframe {
            author: AgentKind::Human,
            timeline_id: 300,
            target: TrackTarget::PortValue { port_id: "head.yaw".into() },
            domain: TrackDomain::Isomorphic,
            keyframe: SparseKeyframe {
                tick: 1000,
                value: TrackKeyValue::Scalar(1000),
                easing: TrackEasing::Linear,
            },
        },
    )
    .into_ok()
    .unwrap();

    // 2. Discrete .heteromorphic SceneNode.visible track rejects non-step easing
    let bad_vis = world_step(
        Capability::Builder,
        &w,
        WorldOp::SetTrackKeyframe {
            author: AgentKind::Ai,
            timeline_id: 300,
            target: TrackTarget::SceneVisible { node_id: 0 },
            domain: TrackDomain::Heteromorphic,
            keyframe: SparseKeyframe {
                tick: 500,
                value: TrackKeyValue::Bool(false),
                easing: TrackEasing::Linear,
            },
        },
    );
    assert!(matches!(bad_vis, WorldStepResult::RejectedInvalidTrack(_)));

    // 3. Valid Step visibility handoff at tick 500 + human keyframe protection
    w = world_step(
        Capability::Builder,
        &w,
        WorldOp::SetTrackKeyframe {
            author: AgentKind::Human,
            timeline_id: 300,
            target: TrackTarget::SceneVisible { node_id: 0 },
            domain: TrackDomain::Heteromorphic,
            keyframe: SparseKeyframe {
                tick: 0,
                value: TrackKeyValue::Bool(true),
                easing: TrackEasing::Step,
            },
        },
    )
    .into_ok()
    .unwrap();
    w = world_step(
        Capability::Builder,
        &w,
        WorldOp::SetTrackKeyframe {
            author: AgentKind::Human,
            timeline_id: 300,
            target: TrackTarget::SceneVisible { node_id: 0 },
            domain: TrackDomain::Heteromorphic,
            keyframe: SparseKeyframe {
                tick: 500,
                value: TrackKeyValue::Bool(false),
                easing: TrackEasing::Step,
            },
        },
    )
    .into_ok()
    .unwrap();

    let addr = KeyframeAddress {
        timeline_id: 300,
        target_key: "sceneVisible:0".into(),
        tick: 500,
    };
    w = world_step(
        Capability::Builder,
        &w,
        WorldOp::ProtectKeyframe {
            author: AgentKind::Human,
            address: addr.clone(),
            protected: true,
        },
    )
    .into_ok()
    .unwrap();

    // AI overwrite on pinned human keyframe is strictly rejected
    let ai_overwrite = world_step(
        Capability::Builder,
        &w,
        WorldOp::SetTrackKeyframe {
            author: AgentKind::Ai,
            timeline_id: 300,
            target: TrackTarget::SceneVisible { node_id: 0 },
            domain: TrackDomain::Heteromorphic,
            keyframe: SparseKeyframe {
                tick: 500,
                value: TrackKeyValue::Bool(true),
                easing: TrackEasing::Step,
            },
        },
    );
    assert_eq!(ai_overwrite, WorldStepResult::RejectedProtectedKeyframe(addr.clone()));

    // Verify O(log K) evaluation
    let tl = w.matters.iter().find_map(|m| match m {
        Matter::ActionTimeline(a) if a.id == 300 => Some(a),
        _ => None,
    }).unwrap();
    assert_eq!(tl.tracks[0].eval_at(500), Some(TrackKeyValue::Scalar(500)));
    assert_eq!(tl.tracks[1].eval_at(499), Some(TrackKeyValue::Bool(true)));
    assert_eq!(tl.tracks[1].eval_at(500), Some(TrackKeyValue::Bool(false)));

    // Byte-deterministic .mo2d round-trip preserves tracks & humanProtectedKeyframes
    let bytes = world_to_json_bytes(&w, &[]).unwrap();
    let (reparsed, _) = world_from_json_str(std::str::from_utf8(&bytes).unwrap()).unwrap();
    assert_eq!(reparsed, w);
    assert_eq!(world_to_json_bytes(&reparsed, &[]).unwrap(), bytes);
}

#[test]
fn v9_1_exact_3d_residuals_roundtrip_and_canonical_order() {
    let mut w = make_shared_edge_world();

    // Empty residuals must be omitted for 100% backward byte compatibility
    let empty_bytes = world_to_json_bytes(&w, &[]).unwrap();
    let empty_str = std::str::from_utf8(&empty_bytes).unwrap();
    assert!(!empty_str.contains("exact3DResiduals"));

    // Insert non-zero global + angle-anchored entries out of order plus a (0, 0) entry
    w.exact_3d_residuals
        .insert(12, ProtectedResidual::anchored(48, -36, -30, 15));
    w.exact_3d_residuals
        .insert(2, ProtectedResidual::global(-15, 22));
    w.exact_3d_residuals
        .insert(7, ProtectedResidual::global(0, 0));

    let bytes = world_to_json_bytes(&w, &[]).unwrap();
    let s = std::str::from_utf8(&bytes).unwrap();

    let compact: String = s.chars().filter(|c| !c.is_whitespace()).collect();

    // Must match canonical TS worldToJsonString ordering (sorted ascending by vertexId, zero dropped)
    let expected_fragment =
        r#""exact3DResiduals":[{"vertexId":2,"dx":-15,"dy":22},{"vertexId":12,"dx":48,"dy":-36,"yawDeg":-30,"pitchDeg":15}]"#;
    assert!(
        compact.contains(expected_fragment),
        "expected canonical fragment `{}` inside `{}`",
        expected_fragment,
        s
    );

    // Round-trip restores exact non-zero entries and produces identical bytes
    let (reparsed, _) = world_from_json_str(s).unwrap();
    assert_eq!(reparsed.exact_3d_residuals.len(), 2);
    assert_eq!(
        reparsed.exact_3d_residuals.get(&2),
        Some(&ProtectedResidual::global(-15, 22))
    );
    assert_eq!(
        reparsed.exact_3d_residuals.get(&12),
        Some(&ProtectedResidual::anchored(48, -36, -30, 15))
    );
    assert_eq!(reparsed.exact_3d_residuals.get(&7), None);
    assert_eq!(world_to_json_bytes(&reparsed, &[]).unwrap(), bytes);
}

#[test]
fn v9_1_p0_split_endpoint_epoch_and_scene_id_uniqueness() {
    let w = make_shared_edge_world();
    let orig_e2 = w.complex.find_edge(2).unwrap().clone();
    let old_start_ep = w.vertex_epoch(orig_e2.v_start);
    let old_end_ep = w.vertex_epoch(orig_e2.v_end);

    // 1. Splitting shared edge 2 MUST atomically bump vertex_topo_epoch on BOTH endpoints
    let split_data = w.complex.compute_rational_split(2, 0.5, 99).unwrap();
    let w2 = world_step(
        Capability::Builder,
        &w,
        WorldOp::SplitEdge {
            target_id: 2,
            v_mid: split_data.v_mid,
            e1_id: 20,
            e2_id: 21,
            ctrl1: split_data.ctrl1,
            ctrl2: split_data.ctrl2,
            w1: split_data.w1,
            w2: split_data.w2,
            c_mid: split_data.c_mid,
        },
    )
    .into_ok()
    .unwrap();
    assert_eq!(w2.vertex_epoch(orig_e2.v_start), old_start_ep + 1);
    assert_eq!(w2.vertex_epoch(orig_e2.v_end), old_end_ep + 1);

    // Stale deformVertex on BOTH endpoints must be rejected with RejectedStaleTopology
    for &(vid, old_ep) in &[(orig_e2.v_start, old_start_ep), (orig_e2.v_end, old_end_ep)] {
        let stale = world_step(
            Capability::Builder,
            &w2,
            WorldOp::DeformVertex {
                author: AgentKind::Ai,
                vertex_id: vid,
                expected_epoch: old_ep,
                delta: VertexDelta::new(10, -5, 0),
                prev_only: false,
            },
        );
        assert_eq!(
            stale,
            WorldStepResult::RejectedStaleTopology {
                id: vid,
                expected: old_ep,
                actual: old_ep + 1,
            }
        );
    }

    // 2. Duplicate SceneNode id anywhere in SceneTree MUST be rejected (`SceneNode.idsNodup`)
    let mut dup_world = make_shared_edge_world();
    dup_world.scene.children[1].id = dup_world.scene.children[0].id;
    let err = dup_world
        .validate_well_formed()
        .expect_err("duplicate SceneNode id must fail WorldWellFormed validation");
    assert!(err.contains("duplicate SceneNode id"), "unexpected error: {}", err);
}
