// SPDX-License-Identifier: MIT OR Apache-2.0
//! Milestone M2 Acceptance & Parity Gate — mo2d v9.0 Diffusion Curve & RK4 SE(2) SVF GPU Renderer.
//!
//! Validates all three deterministic stages of `docs/specs/02-diffusion-render-and-warp-gpu.md`:
//! 1. Stage 1: 16-step RK4 `SE(2)` SVF ODE flow (180° bend diffeomorphism `det(J) > 0`, exact
//!    inverse flow), acyclic `WarpDAG` evaluation, and disclosed 32×32 displacement cache (>16 handles).
//! 2. Stage 2: 16×16 tile culling byte-identity, quadratic rational Bézier `PosWeight > 0` + canal-surface
//!    `|dr/ds| >= 1` endpoint-disk clamp, zero-gap shared-edge `Face` fills (0.0% background bleed),
//!    single-pass gradient strokes (`left == right`), bilateral MVC `DiffusionHarmonic`, and
//!    inverse-warped `MatterTexture`.
//! 3. Stage 3: `SceneTree` orthogonal `clipFace`, exact RFC-002 §5 linear premultiplied 4-state
//!    `BlendMode`, clean-room 64×32 damage rendering (0% idle work, byte-identical to full render),
//!    WGSL/packing layout compliance, and `wgpu` 30.0.1 CPU/GPU pixel parity gate.

use std::collections::BTreeMap;
use std::f64::consts::PI;

use mo2d_core::cocreate_caps::{AgentKind, Capability};
use mo2d_core::curve_complex::{
    BilateralColor, CurveComplex, CurveEdge, Face, FillStyle, HalfEdge, PosWeight, Vertex,
    VertexDelta,
};
use mo2d_core::matter_lens::{
    BitmapMatter, BlendDomain, Matter, SkeletonMatter, SphereRigMatter, Stage3DMatter, WarpEdge,
};
use mo2d_core::render_v9::{
    blend_premul, eval_edge_capsule_sdf, eval_mvc_diffusion_color, eval_rational_bezier,
    evaluate_complex, evaluate_warp_dag, parity_report_v9, premul_rgba, render_world_cpu,
    se2_ode_flow_rk4, BitmapTextureV9, DamageRenderer64x32, RenderOptsV9, SvfField, SvfHandle,
    WarpGridCache32,
};
use mo2d_core::scene_tree::{BlendMode, DrawPayload, SceneNode};
use mo2d_core::world_machine::{world_step, WorldOp, WorldState, WorldStepResult};
use mo2d_gpu::gpu_v9::{
    pack_world_for_gpu, GpuBoundarySample, GpuCurveEdge, GpuFaceHeader, GpuSceneCmd, GpuSvfHandle,
    GpuUniformsV9, WgpuV9Renderer, V9_DIFFUSION_FRAGMENT_WGSL, V9_WARP_TILE_COMPUTE_WGSL,
};

fn mk_solid_color(c: [f64; 4], softness: f64) -> BilateralColor {
    BilateralColor::new(c, c, softness).unwrap()
}

fn mk_edge(
    id: u32,
    v_start: u32,
    v_end: u32,
    ctrl_x: i64,
    ctrl_y: i64,
    ctrl_rho: i64,
    w: f64,
    c0: BilateralColor,
    c1: BilateralColor,
) -> CurveEdge {
    CurveEdge {
        id,
        v_start,
        v_end,
        ctrl_x,
        ctrl_y,
        ctrl_rho,
        pos_weight: PosWeight::new(w).unwrap(),
        color_start: c0,
        color_end: c1,
        topo_epoch: 1,
    }
}

/// Build two adjacent opaque solid faces (Red + Blue) sharing a curved rational seam.
fn make_shared_seam_world() -> WorldState {
    let bc = mk_solid_color([0.0, 0.0, 0.0, 1.0], 2.0);
    // Rectangle [200..1800] x [200..1000] split vertically by curved shared edge (v4 -> v5)
    let vertices = vec![
        Vertex::new(0, 200, 200, 0),
        Vertex::new(1, 1000, 200, 0),
        Vertex::new(2, 1800, 200, 0),
        Vertex::new(3, 1800, 1000, 0),
        Vertex::new(4, 1000, 1000, 0),
        Vertex::new(5, 200, 1000, 0),
    ];
    let edges = vec![
        mk_edge(0, 0, 1, 600, 200, 0, 1.0, bc.clone(), bc.clone()),
        mk_edge(1, 1, 2, 1400, 200, 0, 1.0, bc.clone(), bc.clone()),
        mk_edge(2, 2, 3, 1800, 600, 0, 1.0, bc.clone(), bc.clone()),
        mk_edge(3, 3, 4, 1400, 1000, 0, 1.0, bc.clone(), bc.clone()),
        mk_edge(4, 4, 5, 600, 1000, 0, 1.0, bc.clone(), bc.clone()),
        mk_edge(5, 5, 0, 200, 600, 0, 1.0, bc.clone(), bc.clone()),
        // Curved shared seam bulging right with rational weight w = 1.25
        mk_edge(6, 1, 4, 1280, 600, 0, 1.25, bc.clone(), bc.clone()),
    ];
    let face_left = Face {
        id: 0,
        half_edges: vec![
            HalfEdge::new(0, true),
            HalfEdge::new(6, true),
            HalfEdge::new(4, true),
            HalfEdge::new(5, true),
        ],
        fill: FillStyle::Solid([1.0, 0.0, 0.0, 1.0]),
        topo_epoch: 1,
    };
    let face_right = Face {
        id: 1,
        half_edges: vec![
            HalfEdge::new(1, true),
            HalfEdge::new(2, true),
            HalfEdge::new(3, true),
            HalfEdge::new(6, false),
        ],
        fill: FillStyle::Solid([0.0, 0.0, 1.0, 1.0]),
        topo_epoch: 1,
    };

    let mut w = WorldState::empty();
    w.complex = CurveComplex {
        vertices,
        edges,
        faces: vec![face_left, face_right],
    };
    w.scene = SceneNode {
        id: 0,
        visible: true,
        opacity: 1000,
        blend: BlendMode::Normal,
        clip_face: None,
        payload: DrawPayload::Faces(vec![0, 1]),
        children: vec![],
        asset_ref: None,
        asset_kind: None,
        sealed: false,
    };
    w.sync_epochs_from_complex();
    w
}

/// Build a Diffusion Curve square face with 4 distinct bilateral edge colors.
fn make_diffusion_square_world() -> WorldState {
    let vertices = vec![
        Vertex::new(0, 150, 150, 0),
        Vertex::new(1, 1050, 150, 0),
        Vertex::new(2, 1050, 1050, 0),
        Vertex::new(3, 150, 1050, 0),
    ];
    let red = BilateralColor::new([1.0, 0.0, 0.0, 1.0], [0.0, 0.0, 0.0, 1.0], 4.0).unwrap();
    let green = BilateralColor::new([0.0, 1.0, 0.0, 1.0], [0.0, 0.0, 0.0, 1.0], 4.0).unwrap();
    let blue = BilateralColor::new([0.0, 0.0, 1.0, 1.0], [0.0, 0.0, 0.0, 1.0], 4.0).unwrap();
    let yellow = BilateralColor::new([1.0, 1.0, 0.0, 1.0], [0.0, 0.0, 0.0, 1.0], 4.0).unwrap();
    let edges = vec![
        mk_edge(0, 0, 1, 600, 150, 0, 1.0, red.clone(), red),
        mk_edge(1, 1, 2, 1050, 600, 0, 1.0, green.clone(), green),
        mk_edge(2, 2, 3, 600, 1050, 0, 1.0, blue.clone(), blue),
        mk_edge(3, 3, 0, 150, 600, 0, 1.0, yellow.clone(), yellow),
    ];
    let face = Face {
        id: 0,
        half_edges: vec![
            HalfEdge::new(0, true),
            HalfEdge::new(1, true),
            HalfEdge::new(2, true),
            HalfEdge::new(3, true),
        ],
        fill: FillStyle::DiffusionHarmonic,
        topo_epoch: 1,
    };
    let mut w = WorldState::empty();
    w.complex = CurveComplex {
        vertices,
        edges,
        faces: vec![face],
    };
    w.scene = SceneNode {
        id: 0,
        visible: true,
        opacity: 1000,
        blend: BlendMode::Normal,
        clip_face: None,
        payload: DrawPayload::Faces(vec![0]),
        children: vec![],
        asset_ref: None,
        asset_kind: None,
        sealed: false,
    };
    w.sync_epochs_from_complex();
    w
}

#[test]
fn gate_m2_stage1_rk4_se2_svf_diffeomorphism_and_inverse() {
    // 1a. Pure 180° SE(2) rotation: 16-step RK4 must match exact rotation with zero branch-cut flip
    let field_rot = SvfField {
        handles: vec![SvfHandle::new([0.0, 0.0], 2.0, PI, [0.0, 0.0])],
        background_weight: 0.0,
    };
    let p_rot = se2_ode_flow_rk4([1.0, 0.0], &field_rot, 1.0);
    assert!(
        (p_rot[0] - (-1.0)).abs() < 1e-4 && p_rot[1].abs() < 1e-4,
        "180° RK4 flow expected (-1, 0), got {:?}",
        p_rot
    );

    // 1b. Two-handle 180° bend: finite-difference Jacobian det(J) must remain strictly > 0 everywhere!
    let field_bend = SvfField {
        handles: vec![
            SvfHandle::new([-1.0, 0.0], 0.9, 0.0, [0.0, 0.0]),
            SvfHandle::new([1.0, 0.0], 0.9, PI, [0.2, 0.1]),
        ],
        background_weight: 0.05,
    };
    let eps = 1e-4;
    for iy in -4..=4 {
        for ix in -4..=4 {
            let x = ix as f64 * 0.35;
            let y = iy as f64 * 0.35;
            let px1 = se2_ode_flow_rk4([x + eps, y], &field_bend, 1.0);
            let px0 = se2_ode_flow_rk4([x - eps, y], &field_bend, 1.0);
            let py1 = se2_ode_flow_rk4([x, y + eps], &field_bend, 1.0);
            let py0 = se2_ode_flow_rk4([x, y - eps], &field_bend, 1.0);
            let j00 = (px1[0] - px0[0]) / (2.0 * eps);
            let j10 = (px1[1] - px0[1]) / (2.0 * eps);
            let j01 = (py1[0] - py0[0]) / (2.0 * eps);
            let j11 = (py1[1] - py0[1]) / (2.0 * eps);
            let det = j00 * j11 - j01 * j10;
            assert!(
                det > 0.0,
                "SVF RK4 flow violated diffeomorphism det(J) > 0 at ({x},{y}): det = {det}"
            );
        }
    }

    // 1c. Forward followed by inverse 16-step RK4 recovers original rest coordinate accurately
    let start = [0.65, -0.45];
    let fwd = se2_ode_flow_rk4(start, &field_bend, 1.0);
    let back = se2_ode_flow_rk4(fwd, &field_bend, -1.0);
    let err = ((back[0] - start[0]).powi(2) + (back[1] - start[1]).powi(2)).sqrt();
    assert!(err < 1e-3, "RK4 forward->inverse roundtrip error too high: {err}");
}

#[test]
fn gate_m2_stage1_warp_dag_and_32x32_grid_cache() {
    let mut w = make_shared_seam_world();
    w.matters = vec![
        Matter::Skeleton(SkeletonMatter {
            id: 10,
            num_variants: 1,
            active_variant: 0,
            joint_angles: vec![300],
            bone_radii: vec![800],
            bend_signs: vec![true],
        }),
        Matter::SphereRig(SphereRigMatter {
            id: 20,
            yaw: 120,
            pitch: -80,
            roll: 200,
            anchor_count: 1,
            blend_mode: BlendDomain::Heteromorphic { count: 1, active: 0 },
        }),
        Matter::Stage3D(Stage3DMatter {
            id: 30,
            cam_x: 50,
            cam_y: 0,
            cam_z: 1000,
            cam_yaw: 0,
            cam_pitch: 0,
            focus_dist: 1000,
            z_near: 10,
        }),
    ];
    w.warp_edges = vec![
        WarpEdge { driver: 10, target: 20 },
        WarpEdge { driver: 20, target: 30 },
    ];
    w.warp_rank = BTreeMap::from([(10, 0), (20, 1), (30, 2)]);

    let mut opts = RenderOptsV9::new(128, 96);
    let (topo, field) = evaluate_warp_dag(&w, &opts).unwrap();
    assert_eq!(topo, vec![10, 20, 30]);
    assert_eq!(field.handles.len(), 3);

    // Trigger disclosed bounded-error 32×32 displacement cache (> 16 handles)
    for i in 0..18 {
        opts.extra_handles.push(SvfHandle::new(
            [0.2 + (i as f64) * 0.08, 0.5],
            0.7,
            0.05 * ((i % 3) as f64 - 1.0),
            [0.01, -0.005],
        ));
    }
    let eval = evaluate_complex(&w, &opts).unwrap();
    assert!(eval.used_grid_cache, "expected 32×32 grid cache when handles > 16");
    assert!(eval.grid_cache_inv.is_some());

    let grid = WarpGridCache32::bake(&eval.svf_field, [-0.5, -0.5], [2.5, 2.0], 1.0);
    let probe = [1.0, 0.6];
    let exact = se2_ode_flow_rk4(probe, &eval.svf_field, 1.0);
    let cached = grid.sample_warped(probe);
    let cache_err = ((exact[0] - cached[0]).powi(2) + (exact[1] - cached[1]).powi(2)).sqrt();
    assert!(cache_err < 0.02, "32×32 warp cache error exceeded bound: {cache_err}");
}

#[test]
fn gate_m2_stage2_rational_conic_and_canal_surface_clamp() {
    // Exact quarter-circle rational Bézier with PosWeight = sqrt(2)/2
    let w_arc = std::f64::consts::FRAC_1_SQRT_2;
    for i in 0..=20 {
        let u = i as f64 / 20.0;
        let pt = eval_rational_bezier([1.0, 0.0], [1.0, 1.0], [0.0, 1.0], w_arc, u);
        let r = (pt[0] * pt[0] + pt[1] * pt[1]).sqrt();
        assert!((r - 1.0).abs() < 1e-10, "rational quarter circle deviated at u={u}: r={r}");
    }

    // Extreme radius taper (|dr/ds| >= 1) must activate canal-surface endpoint-disk clamp cleanly
    let bc = mk_solid_color([0.1, 0.2, 0.3, 1.0], 1.0);
    let mut world = WorldState::empty();
    world.complex = CurveComplex {
        vertices: vec![
            Vertex::new(0, 200, 200, -500),  // small radius
            Vertex::new(1, 240, 200, 2800),  // huge radius over tiny 4px span => |dr/ds| >> 1
        ],
        edges: vec![mk_edge(0, 0, 1, 220, 200, 1200, 1.0, bc.clone(), bc)],
        faces: vec![],
    };
    world.scene = SceneNode {
        id: 0,
        visible: true,
        opacity: 1000,
        blend: BlendMode::Normal,
        clip_face: None,
        payload: DrawPayload::Edges(vec![0]),
        children: vec![],
        asset_ref: None,
        asset_kind: None,
        sealed: false,
    };
    world.sync_epochs_from_complex();

    let opts = RenderOptsV9::new(128, 128);
    let eval = evaluate_complex(&world, &opts).unwrap();
    let hit = eval_edge_capsule_sdf([22.0, 20.0], &eval.edges[0]);
    assert!(hit.canal_clamped, "expected canal-surface |dr/ds| >= 1 clamp to trigger");
    assert!(hit.dist.is_finite() && hit.dist < 0.0);
}

#[test]
fn gate_m2_stage2_shared_edge_zero_gap_fill() {
    let w = make_shared_seam_world();
    let mut opts = RenderOptsV9::new(200, 120);
    // Distinct bright green background so ANY conflation bleed shows up as green > 0!
    opts.background = [0.0, 1.0, 0.0, 1.0];
    let img = render_world_cpu(&w, &opts).unwrap();

    // Scan entire interior of the combined rectangle [25..175] x [25..95], which crosses the curved shared seam!
    let mut red_pixels = 0usize;
    let mut blue_pixels = 0usize;
    let mut seam_mixed_pixels = 0usize;
    let mut green_bleed_pixels = 0usize;
    for y in 25..95 {
        for x in 25..175 {
            let p = img.get_pixel(x, y);
            if p[1] > 0 {
                green_bleed_pixels += 1;
            }
            if p[0] == 255 && p[2] == 0 {
                red_pixels += 1;
            } else if p[2] == 255 && p[0] == 0 {
                blue_pixels += 1;
            } else if p[0] > 0 && p[2] > 0 {
                seam_mixed_pixels += 1;
                // Red + Blue on the shared seam must still sum to full 255 (±1 rounding), 0 green!
                assert!(
                    (p[0] as i32 + p[2] as i32 - 255).abs() <= 1,
                    "seam pixel ({x},{y}) lost coverage: {:?}",
                    p
                );
            }
        }
    }
    assert_eq!(green_bleed_pixels, 0, "shared-edge curved seam leaked background green!");
    assert!(red_pixels > 1000 && blue_pixels > 1000 && seam_mixed_pixels > 20);
}

#[test]
fn gate_m2_stage2_gradient_stroke_and_mvc_diffusion() {
    // 5a. Single-pass gradient brushstroke (left == right): Red -> Blue monotonically
    let mut ws = WorldState::empty();
    ws.complex = CurveComplex {
        vertices: vec![Vertex::new(0, 100, 500, 400), Vertex::new(1, 1100, 500, 400)],
        edges: vec![mk_edge(
            0,
            0,
            1,
            600,
            500,
            400,
            1.0,
            mk_solid_color([1.0, 0.0, 0.0, 1.0], 2.0),
            mk_solid_color([0.0, 0.0, 1.0, 1.0], 2.0),
        )],
        faces: vec![],
    };
    ws.scene = SceneNode {
        id: 0,
        visible: true,
        opacity: 1000,
        blend: BlendMode::Normal,
        clip_face: None,
        payload: DrawPayload::Edges(vec![0]),
        children: vec![],
        asset_ref: None,
        asset_kind: None,
        sealed: false,
    };
    ws.sync_epochs_from_complex();
    let img_s = render_world_cpu(&ws, &RenderOptsV9::new(128, 100)).unwrap();
    let p_start = img_s.get_pixel(15, 50);
    let p_mid = img_s.get_pixel(60, 50);
    let p_end = img_s.get_pixel(105, 50);
    assert!(p_start[0] > 200 && p_start[2] < 50, "start should be red: {:?}", p_start);
    assert!(p_mid[0] > 90 && p_mid[2] > 90, "mid should be purple: {:?}", p_mid);
    assert!(p_end[2] > 200 && p_end[0] < 50, "end should be blue: {:?}", p_end);

    // 5b. Bilateral MVC Diffusion Curve face interior smoothness & boundary fidelity
    let wd = make_diffusion_square_world();
    let opts_d = RenderOptsV9::new(128, 128);
    let eval_d = evaluate_complex(&wd, &opts_d).unwrap();
    let top_col = eval_mvc_diffusion_color([60.0, 20.0], &eval_d.faces[0]);
    let bot_col = eval_mvc_diffusion_color([60.0, 100.0], &eval_d.faces[0]);
    let mid_col = eval_mvc_diffusion_color([60.0, 60.0], &eval_d.faces[0]);
    assert!(top_col[0] > 0.75 && top_col[2] < 0.25, "near top edge should be red: {:?}", top_col);
    assert!(bot_col[2] > 0.75 && bot_col[0] < 0.25, "near bottom edge should be blue: {:?}", bot_col);
    // Center of symmetric (Red, Green, Blue, Yellow) square should be balanced average (~0.5, 0.5, 0.25)
    assert!((mid_col[0] - 0.5).abs() < 0.1 && (mid_col[1] - 0.5).abs() < 0.1);
}

#[test]
fn gate_m2_stage2_matter_texture_and_tile_culling_parity() {
    let mut w = make_diffusion_square_world();
    w.complex.faces[0].fill = FillStyle::MatterTexture(77);
    w.matters.push(Matter::Bitmap(BitmapMatter {
        id: 77,
        blob_ref: "checker.rgba".into(),
        width: 2,
        height: 2,
    }));

    let tex = BitmapTextureV9 {
        width: 2,
        height: 2,
        rgba: vec![
            255, 0, 0, 255, 0, 255, 0, 255, // top row: red, green
            0, 0, 255, 255, 255, 255, 0, 255, // bottom row: blue, yellow
        ],
    };

    let mut opts_tiled = RenderOptsV9::new(128, 128);
    opts_tiled.textures.insert(77, tex);
    opts_tiled.extra_handles.push(SvfHandle::new([0.6, 0.6], 1.2, 0.35, [0.05, 0.02]));
    opts_tiled.enable_tile_culling = true;

    let mut opts_untiled = opts_tiled.clone();
    opts_untiled.enable_tile_culling = false;

    let img_tiled = render_world_cpu(&w, &opts_tiled).unwrap();
    let img_untiled = render_world_cpu(&w, &opts_untiled).unwrap();
    assert_eq!(img_tiled, img_untiled, "16×16 tile culling must be 100% byte-identical to untiled");
    // Top-left interior sample must pick up texture color (not white background)
    let px_tl = img_tiled.get_pixel(30, 30);
    assert_ne!(px_tl, [255, 255, 255, 255]);
}

#[test]
fn gate_m2_stage3_clip_face_and_4_blend_modes() {
    // 7a. Exact RFC-002 §5 linear premultiplied 4-state BlendMode unit equations
    let s = premul_rgba([0.6, 0.4, 0.2, 1.0]);
    let d = premul_rgba([0.5, 0.5, 0.5, 1.0]);
    let bn = blend_premul(s, d, 0.5, BlendMode::Normal);
    assert!((bn[0] - 0.55).abs() < 1e-6);
    let bm = blend_premul(s, d, 1.0, BlendMode::Multiply);
    assert!((bm[0] - 0.30).abs() < 1e-6 && (bm[1] - 0.20).abs() < 1e-6);
    let bs = blend_premul(s, d, 1.0, BlendMode::Screen);
    assert!((bs[0] - 0.80).abs() < 1e-6 && (bs[1] - 0.70).abs() < 1e-6);
    let ba = blend_premul(s, d, 1.0, BlendMode::Add);
    assert!((ba[0] - 1.0).abs() < 1e-6 && (ba[1] - 0.90).abs() < 1e-6);

    // 7b. Structural SceneTree clipFace masking on child payload
    let bc = mk_solid_color([0.0, 0.0, 0.0, 1.0], 1.0);
    let mut w = WorldState::empty();
    // Face 0: outer square [100..1100], Face 1: inner clip square [400..800]
    w.complex = CurveComplex {
        vertices: vec![
            Vertex::new(0, 100, 100, 0),
            Vertex::new(1, 1100, 100, 0),
            Vertex::new(2, 1100, 1100, 0),
            Vertex::new(3, 100, 1100, 0),
            Vertex::new(4, 400, 400, 0),
            Vertex::new(5, 800, 400, 0),
            Vertex::new(6, 800, 800, 0),
            Vertex::new(7, 400, 800, 0),
        ],
        edges: vec![
            mk_edge(0, 0, 1, 600, 100, 0, 1.0, bc.clone(), bc.clone()),
            mk_edge(1, 1, 2, 1100, 600, 0, 1.0, bc.clone(), bc.clone()),
            mk_edge(2, 2, 3, 600, 1100, 0, 1.0, bc.clone(), bc.clone()),
            mk_edge(3, 3, 0, 100, 600, 0, 1.0, bc.clone(), bc.clone()),
            mk_edge(4, 4, 5, 600, 400, 0, 1.0, bc.clone(), bc.clone()),
            mk_edge(5, 5, 6, 800, 600, 0, 1.0, bc.clone(), bc.clone()),
            mk_edge(6, 6, 7, 600, 800, 0, 1.0, bc.clone(), bc.clone()),
            mk_edge(7, 7, 4, 400, 600, 0, 1.0, bc.clone(), bc),
        ],
        faces: vec![
            Face {
                id: 0,
                half_edges: vec![
                    HalfEdge::new(0, true),
                    HalfEdge::new(1, true),
                    HalfEdge::new(2, true),
                    HalfEdge::new(3, true),
                ],
                fill: FillStyle::Solid([0.5, 0.5, 0.5, 1.0]),
                topo_epoch: 1,
            },
            Face {
                id: 1,
                half_edges: vec![
                    HalfEdge::new(4, true),
                    HalfEdge::new(5, true),
                    HalfEdge::new(6, true),
                    HalfEdge::new(7, true),
                ],
                fill: FillStyle::Solid([0.0, 0.0, 0.0, 0.0]),
                topo_epoch: 1,
            },
        ],
    };
    w.scene = SceneNode {
        id: 0,
        visible: true,
        opacity: 1000,
        blend: BlendMode::Normal,
        clip_face: Some(1), // Clip outer face 0 strictly to inner face 1!
        payload: DrawPayload::Faces(vec![0]),
        children: vec![SceneNode {
            id: 1,
            visible: true,
            opacity: 1000,
            blend: BlendMode::Multiply,
            clip_face: None,
            payload: DrawPayload::Faces(vec![0]),
            children: vec![],
            asset_ref: None,
            asset_kind: None,
        sealed: false,
        }],
        asset_ref: None,
        asset_kind: None,
        sealed: false,
    };
    w.sync_epochs_from_complex();

    let img = render_world_cpu(&w, &RenderOptsV9::new(128, 128)).unwrap();
    // Outside clipFace (x=20, y=20): strictly pure white background
    assert_eq!(img.get_pixel(20, 20), [255, 255, 255, 255]);
    // Inside clipFace (x=60, y=60): 0.5 * 0.5 = 0.25 => ~64
    let inside = img.get_pixel(60, 60);
    assert!((inside[0] as i32 - 64).abs() <= 1, "clipped Multiply expected ~64, got {:?}", inside);
}

#[test]
fn gate_m2_stage3_damage_64x32_idle_zero_and_byte_identical() {
    // 256×128 viewport => 4×4 = 16 damage tiles (64×32 each)
    let bc = mk_solid_color([0.0, 0.0, 0.0, 1.0], 1.0);
    let mut w = WorldState::empty();
    // Small triangle strictly in top-left corner [50..350] x [50..250] => occupies only tile (0,0)
    w.complex = CurveComplex {
        vertices: vec![
            Vertex::new(0, 50, 50, 0),
            Vertex::new(1, 350, 50, 0),
            Vertex::new(2, 200, 250, 0),
        ],
        edges: vec![
            mk_edge(0, 0, 1, 200, 50, 0, 1.0, bc.clone(), bc.clone()),
            mk_edge(1, 1, 2, 275, 150, 0, 1.0, bc.clone(), bc.clone()),
            mk_edge(2, 2, 0, 125, 150, 0, 1.0, bc.clone(), bc),
        ],
        faces: vec![Face {
            id: 0,
            half_edges: vec![
                HalfEdge::new(0, true),
                HalfEdge::new(1, true),
                HalfEdge::new(2, true),
            ],
            fill: FillStyle::Solid([0.9, 0.2, 0.1, 1.0]),
            topo_epoch: 1,
        }],
    };
    w.scene = SceneNode {
        id: 0,
        visible: true,
        opacity: 1000,
        blend: BlendMode::Normal,
        clip_face: None,
        payload: DrawPayload::Faces(vec![0]),
        children: vec![],
        asset_ref: None,
        asset_kind: None,
        sealed: false,
    };
    w.sync_epochs_from_complex();

    let opts = RenderOptsV9::new(256, 128);
    let mut dmg = DamageRenderer64x32::new();

    // Frame 1: cold full redraw
    let (img1, st1) = dmg.render_damaged(&w, &opts).unwrap();
    assert!(st1.full_redraw && st1.total_tiles == 16 && st1.dirty_tiles == 16);
    assert_eq!(img1, render_world_cpu(&w, &opts).unwrap());

    // Frame 2: idle frame => strictly 0 dirty tiles (0% work!)
    let (img2, st2) = dmg.render_damaged(&w, &opts).unwrap();
    assert!(!st2.full_redraw && st2.dirty_tiles == 0);
    assert_eq!(img2, img1);

    // Frame 3: local deform of vertex 2 by (+40, +30) => only 1-2 tiles dirty, byte-identical to full render!
    let w2 = match world_step(
        Capability::Builder,
        &w,
        WorldOp::DeformVertex {
            author: AgentKind::Human,
            vertex_id: 2,
            expected_epoch: 1,
            delta: VertexDelta { dx: 40, dy: 30, drho: 0 },
            prev_only: false,
        },
    ) {
        WorldStepResult::Ok(nw) => nw,
        other => panic!("unexpected deform result: {:?}", other),
    };
    let (img3, st3) = dmg.render_damaged(&w2, &opts).unwrap();
    assert!(!st3.full_redraw && st3.dirty_tiles > 0 && st3.dirty_tiles < st3.total_tiles);
    assert_eq!(
        img3,
        render_world_cpu(&w2, &opts).unwrap(),
        "64×32 incremental damage render must be 100% byte-identical to full CPU render"
    );
}

#[test]
fn gate_m2_wgsl_layout_and_gpu_cpu_parity() {
    use mo2d_gpu::gpu_v9::{compute_tile_bitmasks_cpu, next_grow_capacity};

    // 1. Verify 16-byte WGSL struct alignment
    assert_eq!(std::mem::size_of::<GpuUniformsV9>(), 80);
    assert_eq!(std::mem::size_of::<GpuSvfHandle>(), 32);
    assert_eq!(std::mem::size_of::<GpuCurveEdge>(), 128);
    assert_eq!(std::mem::size_of::<GpuFaceHeader>(), 80);
    assert_eq!(std::mem::size_of::<GpuBoundarySample>(), 32);
    assert_eq!(std::mem::size_of::<GpuSceneCmd>(), 32);

    // 2. Verify single-source WGSL entry points, WebGPU default storage limits (<= 8 ro in fragment),
    //    real tile bitset consumption, MatterTexture support, and zero deprecated v8.0 symbols
    assert!(V9_WARP_TILE_COMPUTE_WGSL.contains("fn cs_warp_rk4"));
    assert!(V9_WARP_TILE_COMPUTE_WGSL.contains("fn cs_tile_bin_16x16"));
    assert!(V9_WARP_TILE_COMPUTE_WGSL.contains("tile_meta"));
    assert!(!V9_WARP_TILE_COMPUTE_WGSL.contains("min(u.counts.y, 16u)"));
    assert!(!V9_WARP_TILE_COMPUTE_WGSL.contains("min(u.counts.z, 16u)"));

    assert!(V9_DIFFUSION_FRAGMENT_WGSL.contains("fn vs_fullscreen"));
    assert!(V9_DIFFUSION_FRAGMENT_WGSL.contains("fn fs_diffusion_composite"));
    assert!(V9_DIFFUSION_FRAGMENT_WGSL.contains("fn tile_has_edge"));
    assert!(V9_DIFFUSION_FRAGMENT_WGSL.contains("fn tile_has_face"));
    assert!(V9_DIFFUSION_FRAGMENT_WGSL.contains("fn sample_matter_texture"));
    assert!(V9_DIFFUSION_FRAGMENT_WGSL.contains("fn se2_ode_flow_rk4_inv"));
    assert!(!V9_DIFFUSION_FRAGMENT_WGSL.contains("read_write"));
    let frag_storage_count = V9_DIFFUSION_FRAGMENT_WGSL.matches("var<storage, read>").count();
    assert_eq!(
        frag_storage_count, 8,
        "fragment WGSL must use <= 8 read-only storage buffers (WebGPU default limit), found {frag_storage_count}"
    );
    for banned in [
        "se2_log",
        "se2_exp_apply",
        "TensorBuffer",
        "ZOrderDelta",
        "IS_SUPERPOSITION",
        "StrokeOp::Cut",
        "parent_loop",
    ] {
        assert!(!V9_WARP_TILE_COMPUTE_WGSL.contains(banned));
        assert!(!V9_DIFFUSION_FRAGMENT_WGSL.contains(banned));
    }

    // 2b. Full wgpu::naga WGSL parse + strict default WebGPU validation + struct layout size check
    {
        use wgpu::naga::front::wgsl;
        use wgpu::naga::proc::{GlobalCtx, Layouter};
        use wgpu::naga::valid::{Capabilities, ValidationFlags, Validator};

        let validate_wgsl = |label: &str, src: &str, expected_eps: &[&str]| {
            let module = wgsl::parse_str(src)
                .unwrap_or_else(|e| panic!("{label} WGSL parse failed:\n{}", e.emit_to_string(src)));
            let mut validator = Validator::new(ValidationFlags::all(), Capabilities::empty());
            validator
                .validate(&module)
                .unwrap_or_else(|e| panic!("{label} WGSL validation failed:\n{}", e.emit_to_string(src)));
            for ep in expected_eps {
                assert!(
                    module.entry_points.iter().any(|p| p.name == *ep),
                    "{label} missing Naga entry point `{ep}`"
                );
            }
            let mut layouter = Layouter::default();
            layouter
                .update(GlobalCtx {
                    types: &module.types,
                    constants: &module.constants,
                    overrides: &module.overrides,
                    global_expressions: &module.global_expressions,
                })
                .expect("Naga layouter update failed");
            for (handle, ty) in module.types.iter() {
                if let Some(ref name) = ty.name {
                    let size = layouter[handle].size as usize;
                    match name.as_str() {
                        "Uniforms" => assert_eq!(size, std::mem::size_of::<GpuUniformsV9>()),
                        "SvfHandle" => assert_eq!(size, std::mem::size_of::<GpuSvfHandle>()),
                        "CurveEdgeGpu" => assert_eq!(size, std::mem::size_of::<GpuCurveEdge>()),
                        "FaceHeaderGpu" => assert_eq!(size, std::mem::size_of::<GpuFaceHeader>()),
                        "BoundarySampleGpu" => assert_eq!(size, std::mem::size_of::<GpuBoundarySample>()),
                        "SceneCmdGpu" => assert_eq!(size, std::mem::size_of::<GpuSceneCmd>()),
                        _ => {}
                    }
                }
            }
        };

        validate_wgsl(
            "shaders/v9_warp_tile_compute.wgsl",
            V9_WARP_TILE_COMPUTE_WGSL,
            &["cs_warp_rk4", "cs_tile_bin_16x16"],
        );
        validate_wgsl(
            "shaders/v9_diffusion_fragment.wgsl",
            V9_DIFFUSION_FRAGMENT_WGSL,
            &["vs_fullscreen", "fs_diffusion_composite"],
        );
    }

    // 3. Verify grow-only persistent buffer capacity policy
    let c1 = next_grow_capacity(0, 20);
    assert_eq!(c1, 64);
    assert_eq!(next_grow_capacity(c1, 48), c1, "steady-state capacity must not reallocate");
    let c2 = next_grow_capacity(c1, 80);
    assert_eq!(c2, 128, "growth should double geometrically (16-byte aligned)");
    assert_eq!(next_grow_capacity(c2, 500), 512);

    // 4. Verify scalable multi-word 16x16 tile bitset (> 32 faces & > 128 edges — zero 16/16 cap!)
    let bc = mk_solid_color([0.0, 0.0, 0.0, 1.0], 1.0);
    let mut many_world = WorldState::empty();
    let mut verts = Vec::new();
    let mut edges = Vec::new();
    let mut faces = Vec::new();
    let mut face_ids = Vec::new();
    let mut vid = 0u32;
    let mut eid = 0u32;
    // 6x6 = 36 faces, 144 edges across [0..128) x [0..128) screen space
    for row in 0..6u32 {
        for col in 0..6u32 {
            let fid = row * 6 + col;
            let x0 = (col as i64) * 200 + 40;
            let y0 = (row as i64) * 200 + 40;
            let x1 = x0 + 160;
            let y1 = y0 + 160;
            let v0 = vid;
            let v1 = vid + 1;
            let v2 = vid + 2;
            let v3 = vid + 3;
            vid += 4;
            verts.push(Vertex::new(v0, x0, y0, 0));
            verts.push(Vertex::new(v1, x1, y0, 0));
            verts.push(Vertex::new(v2, x1, y1, 0));
            verts.push(Vertex::new(v3, x0, y1, 0));
            let e0 = eid;
            let e1 = eid + 1;
            let e2 = eid + 2;
            let e3 = eid + 3;
            eid += 4;
            edges.push(mk_edge(e0, v0, v1, (x0 + x1) / 2, y0, 0, 1.0, bc.clone(), bc.clone()));
            edges.push(mk_edge(e1, v1, v2, x1, (y0 + y1) / 2, 0, 1.0, bc.clone(), bc.clone()));
            edges.push(mk_edge(e2, v2, v3, (x0 + x1) / 2, y1, 0, 1.0, bc.clone(), bc.clone()));
            edges.push(mk_edge(e3, v3, v0, x0, (y0 + y1) / 2, 0, 1.0, bc.clone(), bc.clone()));
            faces.push(Face {
                id: fid,
                half_edges: vec![
                    HalfEdge::new(e0, true),
                    HalfEdge::new(e1, true),
                    HalfEdge::new(e2, true),
                    HalfEdge::new(e3, true),
                ],
                fill: FillStyle::Solid([
                    (col as f64 + 1.0) / 7.0,
                    (row as f64 + 1.0) / 7.0,
                    0.5,
                    1.0,
                ]),
                topo_epoch: 1,
            });
            face_ids.push(fid);
        }
    }
    many_world.complex = CurveComplex { vertices: verts, edges, faces };
    many_world.scene = SceneNode {
        id: 0,
        visible: true,
        opacity: 1000,
        blend: BlendMode::Normal,
        clip_face: None,
        payload: DrawPayload::Faces(face_ids),
        children: vec![],
        asset_ref: None,
        asset_kind: None,
        sealed: false,
    };
    many_world.sync_epochs_from_complex();

    let many_opts = RenderOptsV9::new(128, 128);
    let many_packed = pack_world_for_gpu(&many_world, &many_opts).unwrap();
    assert_eq!(many_packed.edges.len(), 144);
    assert_eq!(many_packed.edges_rest.len(), 144);
    assert_eq!(many_packed.faces.len(), 36);
    assert_eq!(many_packed.edge_words, 5, "144 edges => ceil(144/32)=5 u32 words");
    assert_eq!(many_packed.face_words, 2, "36 faces => ceil(36/32)=2 u32 words");
    assert!(many_packed.use_gpu_rk4_warp);
    let bitmasks = compute_tile_bitmasks_cpu(&many_packed);
    let stride = (many_packed.edge_words + many_packed.face_words) as usize;
    // Face 35 (bottom-right cell at [104..120, 104..120] px => tile (6,6) or (7,7)) must be set in word 1 bit 3!
    let tile_6_6 = ((6 * many_packed.tiles_x + 6) as usize) * stride;
    let f35_word = bitmasks[tile_6_6 + many_packed.edge_words as usize + (35 >> 5)];
    assert_ne!(f35_word & (1u32 << (35 & 31)), 0, "face 35 must be culled into tile (6,6) word 1");
    // Edge 143 (part of face 35) must be set in edge word 4 bit 15!
    let e143_word = bitmasks[tile_6_6 + (143 >> 5)];
    assert_ne!(e143_word & (1u32 << (143 & 31)), 0, "edge 143 must be culled into tile (6,6) word 4");
    // Tile (0,0) must NOT contain face 35
    let tile_0_0_f35 = bitmasks[many_packed.edge_words as usize + (35 >> 5)];
    assert_eq!(tile_0_0_f35 & (1u32 << (35 & 31)), 0, "face 35 must not bleed into tile (0,0)");

    // 5. Verify MatterTexture atlas packing & rest_bbox metadata
    let mut tex_world = make_diffusion_square_world();
    tex_world.complex.faces[0].fill = FillStyle::MatterTexture(77);
    tex_world.matters.push(Matter::Bitmap(BitmapMatter {
        id: 77,
        blob_ref: "checker.rgba".into(),
        width: 2,
        height: 2,
    }));
    let mut tex_opts = RenderOptsV9::new(128, 128);
    tex_opts.textures.insert(
        77,
        BitmapTextureV9 {
            width: 2,
            height: 2,
            rgba: vec![
                255, 0, 0, 255, 0, 255, 0, 255,
                0, 0, 255, 255, 255, 255, 0, 255,
            ],
        },
    );
    tex_opts
        .extra_handles
        .push(SvfHandle::new([0.6, 0.6], 1.2, 0.35, [0.05, 0.02]));
    let tex_packed = pack_world_for_gpu(&tex_world, &tex_opts).unwrap();
    assert_eq!(tex_packed.faces[0].fill_kind, 2);
    assert_eq!(tex_packed.faces[0].tex_info, [0, 2, 2, 1]);
    assert_eq!(tex_packed.tex_pixels.len(), 4);
    assert_eq!(tex_packed.tex_pixels[0], 0xff0000ff); // red RGBA8 LE

    // 6. Standard shared-seam scene + hardware wgpu parity & steady-state persistent buffer reuse
    let w = make_shared_seam_world();
    let opts = RenderOptsV9::new(128, 96);
    let packed = pack_world_for_gpu(&w, &opts).unwrap();
    assert_eq!(packed.edges.len(), 7);
    assert_eq!(packed.faces.len(), 2);
    assert_eq!(packed.cmds.len(), 1);

    let cpu_img = render_world_cpu(&w, &opts).unwrap();
    let tex_cpu_img = render_world_cpu(&tex_world, &tex_opts).unwrap();
    let many_cpu_img = render_world_cpu(&many_world, &many_opts).unwrap();
    match WgpuV9Renderer::new() {
        Ok(mut gpu) => {
            let gpu_img1 = gpu.render_world_gpu(&w, &opts).unwrap();
            let stats1 = gpu.resource_stats();
            assert_eq!(stats1.frames_rendered, 1);
            assert_eq!(stats1.warp_dispatches, 1);
            assert_eq!(stats1.tile_dispatches, 1);

            // Second frame at identical viewport/size must reuse ALL buffers, textures, and bind groups!
            let gpu_img2 = gpu.render_world_gpu(&w, &opts).unwrap();
            let stats2 = gpu.resource_stats();
            assert_eq!(gpu_img1, gpu_img2);
            assert_eq!(stats2.buffer_allocs, stats1.buffer_allocs, "steady-state frame reallocated buffers");
            assert_eq!(stats2.texture_allocs, stats1.texture_allocs, "steady-state frame reallocated texture");
            assert_eq!(
                stats2.bind_group_rebuilds, stats1.bind_group_rebuilds,
                "steady-state frame rebuilt bind groups"
            );

            let report = parity_report_v9(&cpu_img, &gpu_img1, 1, 2);
            assert!(
                report.rate_within(2) >= 0.995 && report.percentile(99) <= 2,
                "GPU/CPU parity failed on {}: rate={:.4} p99={} worst={}",
                gpu.device_name,
                report.rate_within(2),
                report.percentile(99),
                report.worst
            );

            // Verify MatterTexture inverse-RK4 parity on hardware GPU
            let tex_gpu_img = gpu.render_world_gpu(&tex_world, &tex_opts).unwrap();
            let tex_report = parity_report_v9(&tex_cpu_img, &tex_gpu_img, 1, 2);
            assert!(
                tex_report.rate_within(2) >= 0.995 && tex_report.percentile(99) <= 2,
                "MatterTexture GPU/CPU parity failed on {}: rate={:.4} p99={} worst={}",
                gpu.device_name,
                tex_report.rate_within(2),
                tex_report.percentile(99),
                tex_report.worst
            );

            // Verify scalable 36-face / 144-edge tile culling parity on hardware GPU
            let many_gpu_img = gpu.render_world_gpu(&many_world, &many_opts).unwrap();
            let many_report = parity_report_v9(&many_cpu_img, &many_gpu_img, 1, 2);
            assert!(
                many_report.rate_within(2) >= 0.995 && many_report.percentile(99) <= 2,
                "36-face tiled GPU/CPU parity failed on {}: rate={:.4} p99={} worst={}",
                gpu.device_name,
                many_report.rate_within(2),
                many_report.percentile(99),
                many_report.worst
            );
        }
        Err(reason) => {
            eprintln!("[gate_v9_render_m2] skipping hardware wgpu parity (no adapter): {reason}");
        }
    }
}
