// SPDX-License-Identifier: MIT OR Apache-2.0
//! Gate `constraint` — undirected Cartesian geometric constraint relation:
//! - Eliminates chord shrinkage on large-angle Cartesian position tracks
//!   (including the exact 180° midpoint singularity) without adding polar
//!   parameters or parent-child trees to `Line` / `Node`.
//! - Emergent bidirectional FK (forward `0 → 2` and backward `2 → 0` on the
//!   same undirected polyline) from 3-tier compliance `Pin (0) < Driven (ε) < Free (1)`.
//! - Emergent IK reach, collinear straight-limb buckling, over-extension clamp
//!   (pins stay immobile), and relative `[minAngle, maxAngle]` joint limits.
//! - Dual-pin squat, closed 4-bar linkages, DAG declaration-order independence,
//!   DepIndex acyclicity, command undo/redo + byte-identical round-trip.

use mo2d::command::{apply, apply_stream, parse_stream};
use mo2d::eval;
use mo2d::format::{doc_to_bytes, parse_doc};
use mo2d::inval::DepIndex;
use mo2d::math::Vec3;
use mo2d::model::*;
use mo2d::validate::{determinism_gate, validate};

const TPS: i64 = TICKS_PER_SECOND;

fn doc_from(text: &str) -> Document {
    let mut doc = Document::default();
    apply_stream(&mut doc, &parse_stream(text).unwrap()).unwrap();
    let problems = validate(&doc);
    assert!(problems.is_empty(), "unexpected validation problems: {:?}", problems);
    doc
}

fn eval_line(doc: &Document, tick: i64, id: &str) -> eval::EvalLine {
    eval::evaluate(doc, tick)
        .unwrap()
        .into_iter()
        .find(|l| l.id == id)
        .unwrap_or_else(|| panic!("line '{}' missing in evaluated output", id))
}

fn assert_close(a: f64, b: f64, eps: f64, msg: &str) {
    assert!(
        (a - b).abs() <= eps,
        "{}: expected {}, got {} (|Δ| = {})",
        msg,
        b,
        a,
        (a - b).abs()
    );
}

fn assert_vec_close(a: Vec3, b: Vec3, eps: f64, msg: &str) {
    assert!(
        a.sub(b).len() <= eps,
        "{}: expected {:?}, got {:?} (|Δ| = {})",
        msg,
        b,
        a,
        a.sub(b).len()
    );
}

#[test]
fn eliminates_chord_shrinkage_on_120_and_180_degree_tracks() {
    // 120° linear Cartesian track: (100, 0, 0) → (-50, 86.60254037844386, 0).
    // Without `constraint`, at midpoint tick TPS/2 the bone chord shrinks to length 50.
    // With `constraint`, the bone traces an exact circular arc of radius 100
    // and the bound body preserves its full rigid dimensions.
    let y120 = 100.0 * (120.0f64.to_radians()).sin();
    let x120 = 100.0 * (120.0f64.to_radians()).cos();
    let stream_120 = format!(
        r#"{{"v":1,"cmds":[
          {{"op":"line.create","id":"arm","tags":["skeleton"],
           "nodes":[{{"p":[0,0,0]}},{{"p":[100,0,0]}}]}},
          {{"op":"line.create","id":"sleeve",
           "nodes":[{{"p":[0,10,0]}},{{"p":[100,10,0]}}]}},
          {{"op":"line.create","id":"trk","tags":["track"],
           "nodes":[{{"p":[0],"v":[100,0,0]}},{{"p":[{}],"v":[{}, {}, 0]}}]}},
          {{"op":"relation.create","type":"track","trackLine":"trk",
           "target":{{"line":"arm","node":1,"attr":"position"}}}},
          {{"op":"relation.create","type":"constraint","line":"arm","pins":[0]}},
          {{"op":"relation.create","type":"bind","target":"sleeve","skeleton":"arm"}}
        ]}}"#,
        TPS, x120, y120
    );
    let doc = doc_from(&stream_120);
    for k in 0..=8 {
        let tick = TPS * k / 8;
        let arm = eval_line(&doc, tick, "arm");
        assert_vec_close(arm.nodes[0].p, Vec3::ZERO, 1e-12, "pinned shoulder stays at origin");
        let len = arm.nodes[1].p.sub(arm.nodes[0].p).len();
        assert_close(len, 100.0, 1e-11, "arm bone length stays invariant across 120° arc");

        let sleeve = eval_line(&doc, tick, "sleeve");
        let sleeve_len = sleeve.nodes[1].p.sub(sleeve.nodes[0].p).len();
        assert_close(sleeve_len, 100.0, 1e-11, "bound sleeve never chord-shrinks");
    }
    // At exact midpoint TPS/2, angle is 60° → (50, 86.60254...).
    let mid_arm = eval_line(&doc, TPS / 2, "arm");
    assert_vec_close(
        mid_arm.nodes[1].p,
        Vec3::new(50.0, 100.0 * (60.0f64.to_radians()).sin(), 0.0),
        1e-9,
        "120° midpoint projects onto 60° circular arc",
    );

    // 180° linear track: (100, 0, 0) → (-100, 0, 0). At TPS/2 the linear chord
    // passes right through the pin (0, 0, 0); fallback CCW normal sweeps cleanly through (0, 100, 0).
    let stream_180 = format!(
        r#"{{"v":1,"cmds":[
          {{"op":"line.create","id":"arm","nodes":[{{"p":[0,0,0]}},{{"p":[100,0,0]}}]}},
          {{"op":"line.create","id":"trk","tags":["track"],
           "nodes":[{{"p":[0],"v":[100,0,0]}},{{"p":[{}],"v":[-100,0,0]}}]}},
          {{"op":"relation.create","type":"track","trackLine":"trk",
           "target":{{"line":"arm","node":1,"attr":"position"}}}},
          {{"op":"relation.create","type":"constraint","line":"arm","pins":[0]}}
        ]}}"#,
        TPS
    );
    let doc180 = doc_from(&stream_180);
    let mid180 = eval_line(&doc180, TPS / 2, "arm");
    assert_vec_close(mid180.nodes[0].p, Vec3::ZERO, 1e-12, "180° pin stays fixed");
    assert_vec_close(
        mid180.nodes[1].p,
        Vec3::new(0.0, 100.0, 0.0),
        1e-11,
        "180° chord singularity resolves deterministically to +90° CCW normal",
    );
}

#[test]
fn emergent_bidirectional_fk_without_parent_child_tree() {
    // L-shaped rest limb: A=(0,0,0), B=(100,0,0), C=(100,50,0) (90° CCW rest bend at B).
    // 1) Forward FK: pin A (node 0), drive B (node 1) +90° CCW to (0, 100, 0), leave C free.
    //    C must cascade rigidly to (-50, 100, 0) preserving both bone lengths and the 90° elbow angle.
    let forward = format!(
        r#"{{"v":1,"cmds":[
          {{"op":"line.create","id":"limb",
           "nodes":[{{"p":[0,0,0]}},{{"p":[100,0,0]}},{{"p":[100,50,0]}}]}},
          {{"op":"line.create","id":"trk_b","tags":["track"],
           "nodes":[{{"p":[0],"v":[100,0,0]}},{{"p":[{}],"v":[0,100,0]}}]}},
          {{"op":"relation.create","type":"track","trackLine":"trk_b",
           "target":{{"line":"limb","node":1,"attr":"position"}}}},
          {{"op":"relation.create","type":"constraint","line":"limb","pins":[0]}}
        ]}}"#,
        TPS
    );
    let doc_fwd = doc_from(&forward);
    let l_fwd = eval_line(&doc_fwd, TPS, "limb");
    assert_vec_close(l_fwd.nodes[0].p, Vec3::new(0.0, 0.0, 0.0), 1e-12, "forward FK pin A");
    assert_vec_close(l_fwd.nodes[1].p, Vec3::new(0.0, 100.0, 0.0), 1e-11, "forward FK driven B");
    assert_vec_close(l_fwd.nodes[2].p, Vec3::new(-50.0, 100.0, 0.0), 1e-11, "forward FK free C cascades 90°");

    // 2) Symmetric Backward FK on the EXACT same undirected line geometry:
    //    pin C (node 2) at (100, 50, 0), drive B (node 1) +90° CCW around C from (100, 0, 0)
    //    to (150, 50, 0), leave A (node 0) free. A cascades rigidly to (150, -50, 0)!
    let backward = format!(
        r#"{{"v":1,"cmds":[
          {{"op":"line.create","id":"limb",
           "nodes":[{{"p":[0,0,0]}},{{"p":[100,0,0]}},{{"p":[100,50,0]}}]}},
          {{"op":"line.create","id":"trk_b","tags":["track"],
           "nodes":[{{"p":[0],"v":[100,0,0]}},{{"p":[{}],"v":[150,50,0]}}]}},
          {{"op":"relation.create","type":"track","trackLine":"trk_b",
           "target":{{"line":"limb","node":1,"attr":"position"}}}},
          {{"op":"relation.create","type":"constraint","line":"limb","pins":[2]}}
        ]}}"#,
        TPS
    );
    let doc_bwd = doc_from(&backward);
    let l_bwd = eval_line(&doc_bwd, TPS, "limb");
    assert_vec_close(l_bwd.nodes[2].p, Vec3::new(100.0, 50.0, 0.0), 1e-12, "backward FK pin C");
    assert_vec_close(l_bwd.nodes[1].p, Vec3::new(150.0, 50.0, 0.0), 1e-11, "backward FK driven B");
    assert_vec_close(l_bwd.nodes[0].p, Vec3::new(150.0, -50.0, 0.0), 1e-11, "backward FK free A cascades 90°");
}

#[test]
fn emergent_ik_reach_overextension_clamp_and_joint_angle_limits() {
    // Collinear straight arm: A=(0,0,0), B=(100,0,0), C=(200,0,0) (L0=100, L1=100).
    // Pin A (node 0), leave elbow B (node 1) free, drive wrist C (node 2):
    // - At TPS/2: wrist driven inward to (120, 0, 0) → 3-4-5 right triangle!
    //   |B - A| = 100, |C - B| = 100, B = (60, 80, 0), C = (120, 0, 0).
    // - At TPS: wrist driven out of reach to (300, 0, 0) → pin A stays (0, 0, 0),
    //   arm clamps at full reach B = (100, 0, 0), C = (200, 0, 0).
    let ik_stream = format!(
        r#"{{"v":1,"cmds":[
          {{"op":"line.create","id":"arm",
           "nodes":[{{"p":[0,0,0]}},{{"p":[100,0,0]}},{{"p":[200,0,0]}}]}},
          {{"op":"line.create","id":"trk_c","tags":["track"],
           "nodes":[
             {{"p":[0],"v":[200,0,0]}},
             {{"p":[{}],"v":[120,0,0]}},
             {{"p":[{}],"v":[300,0,0]}}
           ]}},
          {{"op":"relation.create","type":"track","trackLine":"trk_c",
           "target":{{"line":"arm","node":2,"attr":"position"}}}},
          {{"op":"relation.create","type":"constraint","line":"arm","pins":[0]}}
        ]}}"#,
        TPS / 2,
        TPS
    );
    let doc_ik = doc_from(&ik_stream);
    let reach = eval_line(&doc_ik, TPS / 2, "arm");
    assert_vec_close(reach.nodes[0].p, Vec3::ZERO, 1e-12, "IK pin A immobile");
    assert_vec_close(reach.nodes[2].p, Vec3::new(120.0, 0.0, 0.0), 1e-11, "IK reachable wrist hits target");
    assert_vec_close(reach.nodes[1].p, Vec3::new(60.0, 80.0, 0.0), 1e-11, "collinear IK buckles deterministically to 3-4-5 elbow");

    let over = eval_line(&doc_ik, TPS, "arm");
    assert_vec_close(over.nodes[0].p, Vec3::ZERO, 1e-12, "over-extended IK never rips pin A");
    assert_vec_close(over.nodes[1].p, Vec3::new(100.0, 0.0, 0.0), 1e-11, "over-extended elbow straightens");
    assert_vec_close(over.nodes[2].p, Vec3::new(200.0, 0.0, 0.0), 1e-11, "over-extended wrist clamps at max reach 200");

    // Joint angle limits [0°, 90°] on vertical leg: hip=(0,100,0), knee=(0,50,0), ankle=(0,0,0).
    // Default CCW normal on u_dir=(0,-1,0) is (+1,0,0), which has negative turn angle (< 0°).
    // `minAngle: 0, maxAngle: 90` must flip the knee to (-X) where turn angle > 0°,
    // AND when ankle asks for y=80 (chord 20 < min legal chord √(50²+50²)=70.710678),
    // clamp ankle at 90° max knee bend while keeping hip pinned and both segment lengths = 50!
    let leg_stream = format!(
        r#"{{"v":1,"cmds":[
          {{"op":"line.create","id":"leg",
           "nodes":[{{"p":[0,100,0]}},{{"p":[0,50,0]}},{{"p":[0,0,0]}}]}},
          {{"op":"line.create","id":"trk_ank","tags":["track"],
           "nodes":[
             {{"p":[0],"v":[0,0,0]}},
             {{"p":[{}],"v":[0,20,0]}},
             {{"p":[{}],"v":[0,80,0]}}
           ]}},
          {{"op":"relation.create","type":"track","trackLine":"trk_ank",
           "target":{{"line":"leg","node":2,"attr":"position"}}}},
          {{"op":"relation.create","type":"constraint","line":"leg",
           "pins":[0],"minAngle":0.0,"maxAngle":90.0}}
        ]}}"#,
        TPS / 2,
        TPS
    );
    let doc_leg = doc_from(&leg_stream);
    let mid_leg = eval_line(&doc_leg, TPS / 2, "leg");
    assert!(mid_leg.nodes[1].p.x < -10.0, "knee must bend toward legal +turn side (x < 0), got {:?}", mid_leg.nodes[1].p);
    assert_close(mid_leg.nodes[1].p.sub(mid_leg.nodes[0].p).len(), 50.0, 1e-11, "thigh length 50");
    assert_close(mid_leg.nodes[2].p.sub(mid_leg.nodes[1].p).len(), 50.0, 1e-11, "shin length 50");

    let clamped_leg = eval_line(&doc_leg, TPS, "leg");
    assert_vec_close(clamped_leg.nodes[0].p, Vec3::new(0.0, 100.0, 0.0), 1e-12, "hip pin locked");
    assert_close(clamped_leg.nodes[1].p.sub(clamped_leg.nodes[0].p).len(), 50.0, 1e-11, "clamped thigh length 50");
    assert_close(clamped_leg.nodes[2].p.sub(clamped_leg.nodes[1].p).len(), 50.0, 1e-11, "clamped shin length 50");
    let min_legal_chord = (50.0f64 * 50.0 + 50.0 * 50.0).sqrt();
    assert_close(
        clamped_leg.nodes[2].p.sub(clamped_leg.nodes[0].p).len(),
        min_legal_chord,
        1e-9,
        "ankle clamps at 90° max knee bend chord √5000",
    );
}

#[test]
fn dual_pin_squat_and_closed_four_bar_linkage() {
    // Single 5-node lower-body polyline:
    //   0: foot_L (-50, 0) [Pin]
    //   1: knee_L (-60, 50) [Free]
    //   2: pelvis (0, 90) [Driven downward to (0, 60)]
    //   3: knee_R (60, 50) [Free]
    //   4: foot_R (50, 0) [Pin]
    let squat_stream = format!(
        r#"{{"v":1,"cmds":[
          {{"op":"line.create","id":"legs",
           "nodes":[
             {{"p":[-50,0,0]}},
             {{"p":[-60,50,0]}},
             {{"p":[0,90,0]}},
             {{"p":[60,50,0]}},
             {{"p":[50,0,0]}}
           ]}},
          {{"op":"line.create","id":"trk_pelvis","tags":["track"],
           "nodes":[{{"p":[0],"v":[0,90,0]}},{{"p":[{}],"v":[0,60,0]}}]}},
          {{"op":"relation.create","type":"track","trackLine":"trk_pelvis",
           "target":{{"line":"legs","node":2,"attr":"position"}}}},
          {{"op":"relation.create","type":"constraint","line":"legs","pins":[0,4]}}
        ]}}"#,
        TPS
    );
    let doc_squat = doc_from(&squat_stream);
    let rest_legs = eval_line(&doc_squat, 0, "legs");
    let rest_lens: Vec<f64> = (0..4)
        .map(|k| rest_legs.nodes[k + 1].p.sub(rest_legs.nodes[k].p).len())
        .collect();
    let sq = eval_line(&doc_squat, TPS, "legs");
    assert_vec_close(sq.nodes[0].p, Vec3::new(-50.0, 0.0, 0.0), 1e-12, "left foot planted");
    assert_vec_close(sq.nodes[4].p, Vec3::new(50.0, 0.0, 0.0), 1e-12, "right foot planted");
    assert_vec_close(sq.nodes[2].p, Vec3::new(0.0, 60.0, 0.0), 1e-11, "pelvis hits squat target");
    for k in 0..4 {
        let len = sq.nodes[k + 1].p.sub(sq.nodes[k].p).len();
        assert_close(len, rest_lens[k], 1e-10, &format!("leg segment {} preserves rest length", k));
    }
    // Symmetric squat → knees splay outward symmetrically.
    assert_close(sq.nodes[1].p.x, -sq.nodes[3].p.x, 1e-9, "symmetric knee X splay");
    assert_close(sq.nodes[1].p.y, sq.nodes[3].p.y, 1e-9, "symmetric knee Y height");

    // Closed 4-bar linkage (`closed: true`):
    //   0: ground A (0, 0) [Pin]
    //   1: crank tip B (0, 60) [Driven to (60, 0)]
    //   2: coupler-rocker C (100, 60) [Free]
    //   3: ground D (100, 0) [Pin]
    // Rest lengths: AB=60, BC=100, CD=60, DA=100.
    let four_bar = format!(
        r#"{{"v":1,"cmds":[
          {{"op":"line.create","id":"linkage","closed":true,
           "nodes":[
             {{"p":[0,0,0]}},
             {{"p":[0,60,0]}},
             {{"p":[100,60,0]}},
             {{"p":[100,0,0]}}
           ]}},
          {{"op":"line.create","id":"trk_crank","tags":["track"],
           "nodes":[{{"p":[0],"v":[0,60,0]}},{{"p":[{}],"v":[36,48,0]}}]}},
          {{"op":"relation.create","type":"track","trackLine":"trk_crank",
           "target":{{"line":"linkage","node":1,"attr":"position"}}}},
          {{"op":"relation.create","type":"constraint","line":"linkage","pins":[0,3]}}
        ]}}"#,
        TPS
    );
    let doc_4b = doc_from(&four_bar);
    let fb = eval_line(&doc_4b, TPS, "linkage");
    let expected = [60.0, 100.0, 60.0, 100.0];
    assert_vec_close(fb.nodes[0].p, Vec3::new(0.0, 0.0, 0.0), 1e-12, "ground pivot A");
    assert_vec_close(fb.nodes[3].p, Vec3::new(100.0, 0.0, 0.0), 1e-12, "ground pivot D");
    for k in 0..4 {
        let len = fb.nodes[(k + 1) % 4].p.sub(fb.nodes[k].p).len();
        assert_close(len, expected[k], 1e-10, &format!("4-bar segment {} length invariant", k));
    }
}

#[test]
fn dag_order_independence_dep_index_round_trip_and_validation() {
    // Reverse declaration order: `bind` declared BEFORE `constraint`, which is
    // declared BEFORE `track` — `topo_order` must schedule `track → constraint → bind`.
    let rev_stream = format!(
        r#"{{"v":1,"cmds":[
          {{"op":"line.create","id":"skel","nodes":[{{"p":[0,0,0]}},{{"p":[100,0,0]}}]}},
          {{"op":"line.create","id":"body","nodes":[{{"p":[50,15,0]}},{{"p":[100,15,0]}}]}},
          {{"op":"line.create","id":"trk","tags":["track"],
           "nodes":[{{"p":[0],"v":[100,0,0]}},{{"p":[{}],"v":[0,100,0]}}]}},
          {{"op":"relation.create","id":"r_bind","type":"bind","target":"body","skeleton":"skel"}},
          {{"op":"relation.create","id":"r_const","type":"constraint","line":"skel","pins":[0]}},
          {{"op":"relation.create","id":"r_trk","type":"track","trackLine":"trk",
           "target":{{"line":"skel","node":1,"attr":"position"}}}}
        ]}}"#,
        TPS
    );
    let cmds = parse_stream(&rev_stream).unwrap();
    let mut doc = Document::default();
    let effects = apply_stream(&mut doc, &cmds).unwrap();

    // Determinism gate (double apply, round-trip byte equality, double eval).
    let gate = determinism_gate(&rev_stream, &doc);
    assert!(gate.problems.is_empty(), "gate problems: {:?}", gate.problems);
    assert!(gate.double_apply_equal && gate.round_trip_equal && gate.double_eval_equal);

    // At TPS/2, linear track is (50, 50, 0) (chord length 70.71), constraint projects
    // skel#1 to (70.710678, 70.710678, 0) (length 100), and bind skins `body` AFTER constraint!
    let skel_mid = eval_line(&doc, TPS / 2, "skel");
    assert_close(skel_mid.nodes[1].p.len(), 100.0, 1e-11, "reverse-order constraint ran after track");
    let body_mid = eval_line(&doc, TPS / 2, "body");
    assert_close(
        body_mid.nodes[1].p.sub(skel_mid.nodes[1].p).len(),
        15.0,
        1e-10,
        "reverse-order bind ran after constraint (offset stays 15, not chord-shrunk)",
    );

    // DepIndex has no self-edge on `skel` and propagates `trk → skel → body`.
    let idx = DepIndex::build(&doc);
    assert_eq!(idx.readers_of("skel").len(), 1, "only bind reads skel in DepIndex");
    let dirty = idx.affected(&doc, &["trk".to_string()]);
    assert!(dirty.contains("skel") && dirty.contains("body"));

    // Undo / redo of `relation.create` (constraint) restores exact bytes.
    let before_undo = doc_to_bytes(&doc).unwrap();
    let undo_const = apply(&mut doc, &effects[4].inverse).unwrap();
    assert!(doc.relation("r_const").is_err());
    let _redo_const = apply(&mut doc, &undo_const.inverse).unwrap();
    assert_eq!(before_undo, doc_to_bytes(&doc).unwrap(), "constraint undo/redo is byte-identical");

    // Non-default parameters round-trip byte-for-byte.
    let rich_cmds = parse_stream(
        r#"{"v":1,"cmds":[
          {"op":"line.create","id":"chain","nodes":[{"p":[0,0,0]},{"p":[50,0,0]},{"p":[100,0,0]}]},
          {"op":"relation.create","id":"c1","type":"constraint","line":"chain",
           "pins":[0],"angleStiffness":0.5,"minAngle":-45.0,"maxAngle":90.0,"iterations":24}
        ]}"#,
    )
    .unwrap();
    let mut rich_doc = Document::default();
    apply_stream(&mut rich_doc, &rich_cmds).unwrap();
    let b1 = doc_to_bytes(&rich_doc).unwrap();
    let parsed = parse_doc(std::str::from_utf8(&b1).unwrap()).unwrap();
    assert_eq!(b1, doc_to_bytes(&parsed).unwrap());

    // Writer conflict: duplicate `constraint` on `skel`, or `constraint` on `body` (already claimed by `bind`), is rejected.
    let mut dup = doc.clone();
    dup.relations.push(Relation::new_constraint("r_dup", "skel", &[0]));
    assert!(!validate(&dup).is_empty(), "duplicate constraint on same line must be rejected");

    let mut vs_bind = doc.clone();
    vs_bind.relations.push(Relation::new_constraint("r_body_const", "body", &[0]));
    assert!(!validate(&vs_bind).is_empty(), "constraint + bind on same target line must be rejected");

    // Command bounds rejections: out-of-range pin, minAngle > maxAngle.
    let bad_pin = parse_stream(
        r#"{"v":1,"cmds":[{"op":"relation.create","type":"constraint","line":"skel","pins":[9]}]}"#,
    )
    .unwrap();
    assert!(apply_stream(&mut doc.clone(), &bad_pin).is_err());
    let bad_angle = parse_stream(
        r#"{"v":1,"cmds":[{"op":"relation.create","type":"constraint","line":"skel","minAngle":60.0,"maxAngle":10.0}]}"#,
    )
    .unwrap();
    assert!(apply_stream(&mut doc.clone(), &bad_angle).is_err());
}

#[test]
fn multi_bone_fabrik_and_respond_driven_constraint() {
    // 4-segment collinear spine (5 nodes, each segment L = 40, total reach 160),
    // node 0 pinned at origin, node 4 driven inward by a `respond` tap write!
    let stream = format!(
        r#"{{"v":1,"cmds":[
          {{"op":"line.create","id":"spine",
           "nodes":[
             {{"p":[0,0,0]}},
             {{"p":[40,0,0]}},
             {{"p":[80,0,0]}},
             {{"p":[120,0,0]}},
             {{"p":[160,0,0]}}
           ]}},
          {{"op":"relation.create","type":"respond","trigger":"spine","event":"tap",
           "actions":[{{"write":{{"line":"spine","node":4,"attr":"position","mode":"set","value":[100,40,0]}}}}]}},
          {{"op":"relation.create","type":"constraint","line":"spine","pins":[0]}},
          {{"op":"event.fire","name":"tap","tick":{},"target":"spine"}}
        ]}}"#,
        TPS / 4
    );
    let doc = doc_from(&stream);
    // Before the tap (tick 0): rest pose untouched.
    let before = eval_line(&doc, 0, "spine");
    assert_vec_close(before.nodes[4].p, Vec3::new(160.0, 0.0, 0.0), 1e-12, "pre-tap rest tip");

    // After the tap (tick TPS/2): tip hits (100, 40, 0), base stays pinned at (0, 0, 0),
    // and all 4 spine segments preserve rest length 40!
    let after = eval_line(&doc, TPS / 2, "spine");
    assert_vec_close(after.nodes[0].p, Vec3::ZERO, 1e-12, "4-bone base pin immobile");
    assert_vec_close(after.nodes[4].p, Vec3::new(100.0, 40.0, 0.0), 1e-6, "4-bone tip reaches respond target");
    for k in 0..4 {
        let len = after.nodes[k + 1].p.sub(after.nodes[k].p).len();
        assert_close(len, 40.0, 1e-7, &format!("4-bone FABRIK segment {} length = 40", k));
    }
}

