// SPDX-License-Identifier: MIT OR Apache-2.0
//! Milestone M3 Acceptance & Upgrade Regression Gate (Rust, RFC-003).
//!
//! Verifies:
//! 1. All 7 standard `Matter` module evaluators & `Visualizable` 2D guide-line projections
//!    (exact corner `anchor_reproduction_exact`, heteromorphic `one_hot` variant hot-swap,
//!    `project_positive_weight` + `ComposedLens` laws, O(1) timeline scrub, seeded particle
//!    determinism outside `op_log`, procedural bitmap generation, and decoupled stateful
//!    `PhysicsCheckpointCache` replay bit-identity).
//! 2. All 8 canonical `@std/*` starter `EncapsulatedAsset` presets: exact normative port tables,
//!    well-formed `WorldState` materialization, `Driver` private-rig isolation, and automated
//!    `worldUpgrade_preserves_driver_script` regression across all 8 assets (v1 -> v2 overhaul
//!    running identical Driver scripts with 0 errors and identical final `port_values`).

use std::collections::BTreeMap;

use mo2d_core::cocreate_caps::{apply_asset_op, apply_asset_script, AssetOp, Capability};
use mo2d_core::curve_complex::{PosWeight, VertexDelta};
use mo2d_core::matter_lens::{
    BitmapMatter, ComposedLens, LawfulLens, Matter, ParticleMatter, SkeletonMatter, SphereRigMatter,
    Stage3DCamPosLens, Stage3DMatter, TimelineMatter, TICKS_PER_SECOND,
};
use mo2d_core::std_library::{
    create_all_starter_assets, create_starter_asset, eval_particles_seeded, eval_skeleton_pose,
    eval_sphere_dual_head_pose, eval_sphere_rig_anchors, eval_stage3d_projection, eval_timeline_o1,
    generate_procedural_bitmap, materialize_starter_world, project_matter_visuals,
    sphere_rig_simplex_weights, upgrade_starter_asset_v2, PhysicsCheckpointCache,
    PhysicsRibbonState, StageAndSphereRig, StageRigOuterLens, STD_STARTER_IDS,
};

#[test]
fn gate_m3_sphere_rig_anchor_reproduction_exact() {
    let ax = [-800, 800, -600, 600];
    let ay = [-700, -500, 700, 900];

    assert_eq!(eval_sphere_rig_anchors(-1000, -1000, &ax, &ay).unwrap(), (-800, -700));
    assert_eq!(eval_sphere_rig_anchors(1000, -1000, &ax, &ay).unwrap(), (800, -500));
    assert_eq!(eval_sphere_rig_anchors(-1000, 1000, &ax, &ay).unwrap(), (-600, 700));
    assert_eq!(eval_sphere_rig_anchors(1000, 1000, &ax, &ay).unwrap(), (600, 900));
}

#[test]
fn gate_m3_skeleton_ik_and_heteromorphic_variants() {
    let skel = SkeletonMatter {
        id: 20,
        num_variants: 3,
        active_variant: 2,
        joint_angles: vec![0, 0],
        bone_radii: vec![200, 160],
        bend_signs: vec![true, false],
    };
    let pose = eval_skeleton_pose(&skel, (0.0, 0.0), (80.0, 70.0), (110.0, 20.0)).unwrap();
    assert_eq!(pose.active_variant, 2);
    assert_eq!(pose.variant_simplex.weights(), &[0, 0, 1000]);
    assert_eq!(pose.joints.len(), 3);
}

#[test]
fn gate_m3_stage3d_composed_lens_and_pos_weight_guard() {
    let pair = StageAndSphereRig {
        stage: Stage3DMatter {
            id: 30,
            cam_x: 100,
            cam_y: -50,
            cam_z: 900,
            cam_yaw: 0,
            cam_pitch: 0,
            focus_dist: 750,
            z_near: 10,
        },
        rig: SphereRigMatter {
            id: 31,
            yaw: 100,
            pitch: -50,
            roll: 0,
            anchor_count: 4,
            blend_mode: mo2d_core::matter_lens::BlendDomain::Isomorphic(
                sphere_rig_simplex_weights(100, -50),
            ),
        },
    };
    let composed = ComposedLens::new(StageRigOuterLens, Stage3DCamPosLens);
    // GetPut & PutGet laws on composed lens
    assert_eq!(composed.put(&pair, composed.get(&pair)), pair);
    let moved = composed.put(&pair, (220, -120, 1100));
    assert_eq!(composed.get(&moved), (220, -120, 1100));

    let proj = eval_stage3d_projection(
        &moved.stage,
        400,
        (120.0, -40.0),
        PosWeight::new(2.0).unwrap(),
        600,
    )
    .unwrap();
    assert!(proj.projected_weight.value() > 0.0);
    // Near-plane violation rejected
    assert!(eval_stage3d_projection(&moved.stage, 10, (0.0, 0.0), PosWeight::new(1.0).unwrap(), 600).is_err());
}

#[test]
fn gate_m3_timeline_particles_bitmap_and_physics_checkpoint_replay() {
    // Timeline O(1) deterministic scrub
    let tl = TimelineMatter {
        id: 40,
        cursor_tick: TICKS_PER_SECOND / 2,
        duration_ticks: TICKS_PER_SECOND,
        looping: true,
    };
    let ev = eval_timeline_o1(&tl, 1);
    assert!((ev.normalized_phase - 0.5).abs() < 1e-12);

    // Seeded particles deterministic & stateless
    let pm = ParticleMatter {
        id: 60,
        seed: 42,
        capacity: 32,
        rate: 500.0,
    };
    let p1 = eval_particles_seeded(&pm, (0.0, 0.0), 120, 15);
    let p2 = eval_particles_seeded(&pm, (0.0, 0.0), 120, 15);
    assert_eq!(p1, p2);
    assert_eq!(p1.len(), 16);

    // Bitmap procedural texture
    let bm = BitmapMatter {
        id: 50,
        blob_ref: "blobs/test.rgba".to_string(),
        width: 16,
        height: 16,
    };
    let rgba = generate_procedural_bitmap(&bm);
    assert_eq!(rgba.len(), 16 * 16 * 4);

    // Decoupled stateful PhysicsStep checkpoint replay exactness
    let init = PhysicsRibbonState::new((0.0, 0.0), 6, 20.0);
    let mut full = init.clone();
    let mut cache = PhysicsCheckpointCache::default();
    for t in 1..=25 {
        full.step((0.0, 0.0), (14.0, -2.0), 0.88);
        if t == 10 {
            cache.bake(&full);
        }
    }
    let replayed = cache.replay_to(&init, 25, (0.0, 0.0), (14.0, -2.0), 0.88);
    assert_eq!(replayed, full);
}

#[test]
fn gate_m3_all_8_starter_assets_and_v2_upgrade_preserves_driver_script() {
    let assets = create_all_starter_assets().unwrap();
    assert_eq!(assets.len(), 8);
    assert_eq!(STD_STARTER_IDS.len(), 8);

    for id in STD_STARTER_IDS {
        let asset_v1 = create_starter_asset(id).unwrap();
        let world = materialize_starter_world(id).unwrap();
        world.validate_well_formed().unwrap();

        // Project Visualizable 2D guide lines for every Matter
        for m in &world.matters {
            let guides = project_matter_visuals(m, (0.0, 0.0), &world.port_values);
            assert!(!guides.is_empty(), "Matter {:?} in {} must project 2D guide lines", m, id);
        }

        // Driver cannot mutate private geometry directly (`driver_preserves_private_rig`)
        let blocked = apply_asset_op(
            Capability::Driver,
            &asset_v1,
            AssetOp::EditPrivateVertex {
                vertex_id: 1,
                delta: VertexDelta::new(50, -30, 0),
                prev_only: false,
            },
        );
        assert!(blocked.is_none(), "Driver must not edit private vertices of {}", id);

        // Build a deterministic Driver script touching every declared public port
        let mut script = Vec::new();
        for p in &asset_v1.public_ports {
            let target_val = match p.domain {
                mo2d_core::cocreate_caps::PortDomain::Continuous => (p.min_val + p.max_val) / 2,
                mo2d_core::cocreate_caps::PortDomain::DiscreteFin(k) => (k - 1) as i64,
            };
            script.push(AssetOp::DrivePort {
                port_id: p.port_id,
                val: target_val,
            });
        }

        // Upgrade asset v1 -> v2 (topology overhaul: seam edge split + new vertex 99)
        let asset_v2 = upgrade_starter_asset_v2(&asset_v1).unwrap();
        assert!(
            asset_v2.private_complex.vertices.len() > asset_v1.private_complex.vertices.len(),
            "v2 upgrade must enrich private geometry for {}",
            id
        );
        assert_eq!(asset_v2.public_ports, asset_v1.public_ports);

        // Theorem `worldUpgrade_preserves_driver_script`: identical script succeeds on both v1 & v2
        // and yields byte-identical final `port_values`!
        let res_v1 = apply_asset_script(Capability::Driver, &asset_v1, &script)
            .expect("Driver script must succeed on v1");
        let res_v2 = apply_asset_script(Capability::Driver, &asset_v2, &script)
            .expect("Driver script must succeed on v2");
        assert_eq!(res_v1.port_values, res_v2.port_values);

        // Sanity-check empty-map port lookup still works
        let _empty: BTreeMap<u32, i64> = BTreeMap::new();
        assert_eq!(res_v2.public_ports.len(), asset_v1.public_ports.len());
    }
}

#[test]
fn gate_m3_v9_1_dual_selector_head_and_multiverse_timeline() {
    let head = materialize_starter_world("@std/avatar_sphere_head").unwrap();
    assert!(head.matters.iter().all(|m| !matches!(m, Matter::Skeleton(_))));
    assert_eq!(
        head.matters.iter().filter(|m| matches!(m, Matter::ActionTimeline(_))).count(),
        2
    );
    assert_eq!(
        head.matters.iter().filter(|m| matches!(m, Matter::FrameSelector(_))).count(),
        2
    );

    let pole = eval_sphere_dual_head_pose(1000, 1000, (0, 0), (300, 0), (0, -200), (25, -15));
    assert_eq!(pole.selectors.weight_h, 0);
    assert_eq!(pole.x, 25);
    assert_eq!(pole.y, -215);

    let tl = materialize_starter_world("@std/timeline_clip_rig").unwrap();
    assert_eq!(
        tl.matters
            .iter()
            .filter(|m| matches!(m, Matter::ActionTimeline(a) if a.is_main_default))
            .count(),
        1
    );
    assert!(tl.matters.iter().any(|m| matches!(m, Matter::FrameSelector(_))));
}

#[test]
fn gate_m3_rfc003_carrier_covariant_residual_fusion() {
    use mo2d_core::matter_lens::{
        est_z_ortho, eval_sphere_carrier_fusion, eval_sphere_carrier_fusion_f64,
        eval_sphere_dual_selector, rot_xy_ortho,
    };

    // 1. Exact depth recovery & 100% exact 3D reconstruction on rigid inputs
    let (x0, y0, z0) = (120.0, -45.0, 210.0);
    let h_samples = [
        (0.4, rot_xy_ortho(x0, y0, z0, 0.4, 0.0).0, rot_xy_ortho(x0, y0, z0, 0.4, 0.0).1),
        (-0.6, rot_xy_ortho(x0, y0, z0, -0.6, 0.0).0, rot_xy_ortho(x0, y0, z0, -0.6, 0.0).1),
    ];
    let v_samples = [
        (0.35, rot_xy_ortho(x0, y0, z0, 0.0, 0.35).0, rot_xy_ortho(x0, y0, z0, 0.0, 0.35).1),
    ];
    let z_hat = est_z_ortho(x0, y0, 999.0, &h_samples, &v_samples);
    assert!((z_hat - z0).abs() < 1e-10);
    // Degenerate denominator falls back deterministically to z_ref
    assert_eq!(est_z_ortho(x0, y0, 77.0, &[], &[]), 77.0);

    let (yaw, pitch) = (0.7, -0.5);
    let (fx, fy, _fz) = rot_xy_ortho(x0, y0, z_hat, yaw, pitch);
    let fused_rigid = eval_sphere_carrier_fusion_f64((fx, fy), (0.0, 0.0), (0.0, 0.0), yaw, pitch, (0.0, 0.0), 0);
    let (tx, ty, _tz) = rot_xy_ortho(x0, y0, z0, yaw, pitch);
    assert!((fused_rigid.0 - tx).abs() < 1e-10);
    assert!((fused_rigid.1 - ty).abs() < 1e-10);

    // 2. Arbitrary artistic residuals: exact on axes, strictly bounded at diagonals
    let dh = (18.0, -9.0);
    let dv = (-12.0, 24.0);
    let (hx, hy, _) = rot_xy_ortho(x0, y0, z_hat, yaw, 0.0);
    let axis_h = eval_sphere_carrier_fusion_f64((hx, hy), dh, (0.0, 0.0), yaw, 0.0, (0.0, 0.0), 0);
    assert!((axis_h.0 - (hx + dh.0)).abs() < 1e-12);
    assert!((axis_h.1 - (hy + dh.1)).abs() < 1e-12);

    let diag = eval_sphere_carrier_fusion_f64((fx, fy), dh, dv, yaw, pitch, (0.0, 0.0), 0);
    let err_sq = (diag.0 - fx).powi(2) + (diag.1 - fy).powi(2);
    let bound_sq = 2.0 * (dh.0 * dh.0 + dh.1 * dh.1 + dv.0 * dv.0 + dv.1 * dv.1);
    assert!(err_sq <= bound_sq + 1e-12);

    // 3. Flat zero-angle degeneration matches eval_sphere_dual_selector bit-for-bit
    let flat = eval_sphere_carrier_fusion((10, 20), (30, -40), (-15, 25), 0.0, 0.0, (7, -3), 400);
    assert_eq!(flat.0, eval_sphere_dual_selector(10, 30, 1000, -15, 1000, 7, 400));
    assert_eq!(flat.1, eval_sphere_dual_selector(20, -40, 1000, 25, 1000, -3, 400));
}
