// SPDX-License-Identifier: MIT OR Apache-2.0
//! Gate `addressing` — Tension #3 pure 3-tuple addressing, Promote-on-Address
//! `Anchor` entities, space-time isomorphic 1D `u` coordinates, D12 oriented
//! curve intervals + 1D paint profiles, and C5 actor-scoped commutative merge.

use mo2d::command::{apply, apply_stream, parse_stream};
use mo2d::eval;
use mo2d::format::{doc_to_bytes, parse_doc};
use mo2d::inval::DepIndex;
use mo2d::math::Vec3;
use mo2d::model::*;
use mo2d::validate::{determinism_gate, validate};

const TPS: i64 = TICKS_PER_SECOND;
const STEP: i64 = KNOT_U_STEP;

fn doc_to_string(doc: &Document) -> String {
    String::from_utf8(doc_to_bytes(doc).unwrap()).unwrap()
}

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
fn shared_anchor_skeleton_zero_share_and_conflict_rejection() {
    // T-junction skeleton: `spine` and `arm_L` share promoted anchor `"chest"`,
    // `arm_L` and `scarf` (sim rope) share promoted anchor `"wrist_L"`.
    // Zero `share` relations, zero explicit `sim.anchors`.
    let stream = format!(
        r#"{{"v":1,"cmds":[
          {{"op":"line.create","id":"spine","tags":["skeleton"],
           "nodes":[
             {{"p":[100,200,0],"anchor":"pelvis"}},
             {{"p":[100,100,0],"anchor":"chest"}},
             {{"p":[100,40,0],"anchor":"head"}}
           ]}},
          {{"op":"line.create","id":"arm_L","tags":["skeleton"],
           "nodes":[
             {{"p":[100,100,0],"anchor":"chest"}},
             {{"p":[160,100,0],"anchor":"elbow_L"}},
             {{"p":[220,100,0],"anchor":"wrist_L"}}
           ]}},
          {{"op":"line.create","id":"scarf",
           "nodes":[
             {{"p":[220,100,0],"anchor":"wrist_L"}},
             {{"p":[220,140,0]}},
             {{"p":[220,180,0]}}
           ]}},
          {{"op":"line.create","id":"trk_chest","tags":["track"],
           "nodes":[{{"p":[0],"v":[100,100,0]}},{{"p":[{}],"v":[180,100,0]}}]}},
          {{"op":"relation.create","type":"track","trackLine":"trk_chest",
           "target":{{"line":"spine","node":"chest","attr":"position"}}}},
          {{"op":"relation.create","type":"constraint","line":"arm_L","pins":[]}},
          {{"op":"relation.create","type":"sim","line":"scarf","gravity":[0,200,0],"iterations":6}},
          {{"op":"relation.create","type":"particles","emitter":"arm_L","node":"wrist_L","rate":30,"speed":50}}
        ]}}"#,
        TPS
    );
    let mut doc = doc_from(&stream);

    // Zero share relations in document.
    assert!(doc.relations.iter().all(|r| r.kind != RelationKind::Share));

    // DepIndex propagates spine -> arm_L -> scarf via shared anchors.
    let dep = DepIndex::build(&doc);
    let aff = dep.affected(&doc, &["trk_chest".to_string()]);
    assert!(aff.contains("spine"), "trk_chest must affect spine");
    assert!(aff.contains("arm_L"), "shared anchor chest must propagate to arm_L");
    assert!(aff.contains("scarf"), "shared anchor wrist_L must propagate to scarf");

    // At tick = TPS, chest has moved to (180, 100, 0).
    let spine = eval_line(&doc, TPS, "spine");
    let arm = eval_line(&doc, TPS, "arm_L");
    let scarf = eval_line(&doc, TPS, "scarf");

    assert_vec_close(spine.nodes[1].p, Vec3::new(180.0, 100.0, 0.0), 1e-9, "spine chest");
    assert_vec_close(arm.nodes[0].p, spine.nodes[1].p, 1e-9, "arm_L chest matches spine chest with 0 gap");
    assert_vec_close(scarf.nodes[0].p, arm.nodes[2].p, 1e-6, "scarf auto-anchored to arm_L wrist_L");
    // arm_L constraint preserved segment lengths (60 each).
    assert!((arm.nodes[1].p.sub(arm.nodes[0].p).len() - 60.0).abs() < 1e-6);
    assert!((arm.nodes[2].p.sub(arm.nodes[1].p).len() - 60.0).abs() < 1e-6);

    // Round-trip + determinism gate.
    let bytes = doc_to_bytes(&doc).unwrap();
    let parsed = parse_doc(&String::from_utf8(bytes).unwrap()).unwrap();
    assert_eq!(doc_to_bytes(&parsed).unwrap(), doc_to_bytes(&doc).unwrap());
    let rep = determinism_gate(&stream, &doc);
    assert!(
        rep.double_apply_equal && rep.round_trip_equal && rep.double_eval_equal && rep.problems.is_empty(),
        "determinism_gate failed: {:?}",
        rep.problems
    );

    // Conflicting second writer on shared anchor `"chest"` (driving arm_L#chest) must be rejected.
    let conflict_cmds = parse_stream(&format!(
        r#"{{"v":1,"cmds":[
          {{"op":"line.create","id":"trk_chest2","tags":["track"],
           "nodes":[{{"p":[0],"v":[100,100,0]}},{{"p":[{}],"v":[50,100,0]}}]}},
          {{"op":"relation.create","type":"track","trackLine":"trk_chest2",
           "target":{{"line":"arm_L","node":"chest","attr":"position"}}}}
        ]}}"#,
        TPS
    ))
    .unwrap();
    apply_stream(&mut doc, &conflict_cmds).unwrap();
    let problems = validate(&doc);
    assert!(
        problems.iter().any(|p| p.message.contains("anchor 'chest'") || p.message.contains("conflict")),
        "dual tracks writing shared anchor 'chest' must report conflict, got: {:?}",
        problems
    );
}

#[test]
fn topology_edit_invariance_knot_upsert_delete_and_undo() {
    let base_stream = format!(
        r#"{{"v":1,"cmds":[
          {{"op":"line.create","id":"curve",
           "nodes":[
             {{"p":[0,0,0],"anchor":"start"}},
             {{"p":[100,0,0],"anchor":"mid"}},
             {{"p":[200,0,0],"anchor":"end"}}
           ]}},
          {{"op":"line.create","id":"trk_mid","tags":["track"],
           "nodes":[{{"p":[0],"v":[100,0,0]}},{{"p":[{}],"v":[100,80,0]}}]}},
          {{"op":"relation.create","type":"track","trackLine":"trk_mid",
           "target":{{"line":"curve","node":"mid","attr":"position"}}}},
          {{"op":"relation.create","type":"constraint","line":"curve","pins":["start"]}}
        ]}}"#,
        TPS
    );
    let mut doc = doc_from(&base_stream);
    // D25: in-memory Node.u is always concrete i64 on the canonical uniform grid,
    // while the wire codec omits `"u"` in serialized JSON.
    {
        let curve = doc.line("curve").unwrap();
        assert_eq!(curve.nodes[0].u, 0);
        assert_eq!(curve.nodes[1].u, STEP);
        assert_eq!(curve.nodes[2].u, 2 * STEP);
    }
    let orig_json = doc_to_string(&doc);
    // Uniform grid omits `"u"` in serialized JSON.
    assert!(!orig_json.contains("\"u\""), "uniform grid must omit 'u': {}", orig_json);

    // Insert 3 interior knots via `knot.upsert` at integer midpoints (two before `mid`, one after).
    let edits = parse_stream(&format!(
        r#"{{"v":1,"cmds":[
          {{"op":"knot.upsert","line":"curve","at":{},"p":[50,0,0]}},
          {{"op":"knot.upsert","line":"curve","at":{},"p":[25,0,0]}},
          {{"op":"knot.upsert","line":"curve","at":{},"p":[150,0,0]}}
        ]}}"#,
        STEP / 2,
        STEP / 4,
        STEP + STEP / 2
    ))
    .unwrap();
    let mut inverses = Vec::new();
    for c in &edits {
        let eff = apply(&mut doc, c).unwrap();
        inverses.push(eff.inverse);
    }
    assert!(validate(&doc).is_empty(), "validation failed after knot.upsert: {:?}", validate(&doc));

    // Surviving knots kept their exact `u` coordinates; `mid` shifted from slot 1 to slot 3.
    let curve = doc.line("curve").unwrap();
    assert_eq!(curve.nodes.len(), 6);
    assert_eq!(curve.find_anchor_slot("start"), Some(0));
    assert_eq!(curve.find_anchor_slot("mid"), Some(3));
    assert_eq!(curve.find_anchor_slot("end"), Some(5));
    assert_eq!(curve.knot_u(0), 0);
    assert_eq!(curve.knot_u(1), STEP / 4);
    assert_eq!(curve.knot_u(2), STEP / 2);
    assert_eq!(curve.knot_u(3), STEP);
    assert_eq!(curve.knot_u(4), STEP + STEP / 2);
    assert_eq!(curve.knot_u(5), 2 * STEP);

    // Track relation was remapped to slot 3 (`mid`), so at tick TPS `mid` moves to y≈80 (not slot 1).
    let ev = eval_line(&doc, TPS, "curve");
    assert!(ev.nodes[3].p.y > 50.0, "track must still drive anchor 'mid' at slot 3, got {:?}", ev.nodes[3].p);
    assert_vec_close(ev.nodes[0].p, Vec3::ZERO, 1e-9, "pin 'start' stays at origin");

    // Deleting relation-bound knot `mid` (at u = STEP) must be rejected without mutating doc.
    let del_mid = parse_stream(&format!(
        r#"{{"v":1,"cmds":[{{"op":"knot.delete","line":"curve","at":{}}}]}}"#,
        STEP
    ))
    .unwrap();
    assert!(apply(&mut doc, &del_mid[0]).is_err(), "deleting a relation-bound knot must fail");
    assert_eq!(doc.line("curve").unwrap().nodes.len(), 6);

    // Track-line isomorphism: upsert & delete a keyframe on `trk_mid` via the same `knot.upsert`/`knot.delete`.
    let trk_up = parse_stream(&format!(
        r#"{{"v":1,"cmds":[{{"op":"knot.upsert","line":"trk_mid","at":{},"v":[100,40,0]}}]}}"#,
        TPS / 2
    ))
    .unwrap();
    let trk_inv = apply(&mut doc, &trk_up[0]).unwrap().inverse;
    assert_eq!(doc.line("trk_mid").unwrap().nodes.len(), 3);
    apply(&mut doc, &trk_inv).unwrap();
    assert_eq!(doc.line("trk_mid").unwrap().nodes.len(), 2);

    // Undo all 3 geometric knot.upsert commands -> byte-identical JSON to original (`"u"` omitted again),
    // while in-memory Node.u stays concrete i64 `[0, STEP, 2 * STEP]` (D25).
    for inv in inverses.into_iter().rev() {
        apply(&mut doc, &inv).unwrap();
    }
    {
        let curve = doc.line("curve").unwrap();
        assert_eq!(curve.nodes[0].u, 0);
        assert_eq!(curve.nodes[1].u, STEP);
        assert_eq!(curve.nodes[2].u, 2 * STEP);
    }
    let restored_json = doc_to_string(&doc);
    assert_eq!(restored_json, orig_json, "undo of knot.upsert must restore byte-identical JSON without 'u'");
}

#[test]
fn d12_oriented_curve_intervals_open_closed_and_seam_invariance() {
    // Open cubic curve from (0,0) to (100,0) with bow to y=60.
    let mut open = Line::new("arc");
    let mut n0 = Node::geom_at(Vec3::new(0.0, 0.0, 0.0), 0);
    n0.handle_out = Some(Vec3::new(30.0, 80.0, 0.0));
    let mut n1 = Node::geom_at(Vec3::new(100.0, 0.0, 0.0), STEP);
    n1.handle_in = Some(Vec3::new(70.0, 80.0, 0.0));
    open.nodes = vec![n0, n1];
    open.segs = vec![SegAttrs { seg_type: SegType::Curve, visible: true, interp: None, unknown: Vec::new() }];

    // Mid-segment De Casteljau trim [0.25*STEP, 0.75*STEP] forward and reversed.
    let fwd = eval::slice_curve_interval(&open, STEP / 4, 3 * STEP / 4, 1).unwrap();
    let rev = eval::slice_curve_interval(&open, 3 * STEP / 4, STEP / 4, -1).unwrap();
    assert_eq!(fwd.nodes.len(), 2);
    assert_eq!(rev.nodes.len(), 2);
    // Reversed endpoints match forward endpoints swapped.
    assert_vec_close(fwd.nodes[0].pos.geom().unwrap(), rev.nodes[1].pos.geom().unwrap(), 1e-9, "rev end == fwd start");
    assert_vec_close(fwd.nodes[1].pos.geom().unwrap(), rev.nodes[0].pos.geom().unwrap(), 1e-9, "rev start == fwd end");
    // Both endpoints lie on the original cubic at t=0.25 and t=0.75 (symmetric y = 3*0.25*0.75*80 = 45.0).
    let p_quarter = fwd.nodes[0].pos.geom().unwrap();
    assert!((p_quarter.y - 45.0).abs() < 1e-9, "expected y=45.0 at t=0.25, got {}", p_quarter.y);

    // Closed square/loop curve with shared seam between two adjacent intervals.
    let mut doc = doc_from(
        r#"{"v":1,"cmds":[
          {"op":"line.create","id":"ring","closed":true,
           "nodes":[
             {"p":[0,0,0]},
             {"p":[100,0,0]},
             {"p":[100,100,0]},
             {"p":[0,100,0]}
           ]}
        ]}"#,
    );
    // Insert 5 knots along the shared seam [0, STEP] (top edge) and closing segment [3*STEP, 4*STEP].
    let inserts = [
        (STEP / 2, Vec3::new(50.0, 0.0, 0.0)),
        (STEP / 4, Vec3::new(25.0, 0.0, 0.0)),
        (3 * STEP / 4, Vec3::new(75.0, 0.0, 0.0)),
        (STEP / 8, Vec3::new(12.5, 0.0, 0.0)),
        (3 * STEP + STEP / 2, Vec3::new(0.0, 50.0, 0.0)),
    ];
    for (u, p) in inserts {
        let c = parse_stream(&format!(
            r#"{{"v":1,"cmds":[{{"op":"knot.upsert","line":"ring","at":{},"p":[{},{},0]}}]}}"#,
            u, p.x, p.y
        ))
        .unwrap();
        apply(&mut doc, &c[0]).unwrap();
    }
    let ring = doc.line("ring").unwrap();
    // Shape A uses [0, 2*STEP] (+1); Shape B uses [2*STEP, 4*STEP] (+1); wrap-around uses [3*STEP, 5*STEP].
    let a = eval::slice_curve_interval(ring, 0, 2 * STEP, 1).unwrap();
    let b = eval::slice_curve_interval(ring, 2 * STEP, 4 * STEP, 1).unwrap();
    let wrap = eval::slice_curve_interval(ring, 3 * STEP, 5 * STEP, 1).unwrap();

    // 0.0 gap at both shared seams (u=0 and u=2*STEP).
    assert_vec_close(a.nodes.last().unwrap().pos.geom().unwrap(), b.nodes[0].pos.geom().unwrap(), 1e-12, "seam at 2*STEP");
    assert_vec_close(b.nodes.last().unwrap().pos.geom().unwrap(), a.nodes[0].pos.geom().unwrap(), 1e-12, "seam at 0/4*STEP");
    // Wrap-around interval starts at (0,100), crosses (0,0), ends at (100,0).
    assert_vec_close(wrap.nodes[0].pos.geom().unwrap(), Vec3::new(0.0, 100.0, 0.0), 1e-12, "wrap start");
    assert_vec_close(wrap.nodes.last().unwrap().pos.geom().unwrap(), Vec3::new(100.0, 0.0, 0.0), 1e-12, "wrap end");
}

#[test]
fn paint_profile_control_lines_wave_and_topology_invariance() {
    // 5-peak width wave over u in [0, 4*STEP], plus 3-stop color profile.
    // Peaks at u = 0, STEP, 2*STEP, 3*STEP, 4*STEP (width = 20); valleys at half-steps (width = 2).
    let stream = format!(
        r#"{{"v":1,"cmds":[
          {{"op":"line.create","id":"wp","tags":["track"],
           "nodes":[
             {{"p":[0],"v":20}},
             {{"p":[{}],"v":2}},
             {{"p":[{}],"v":20}},
             {{"p":[{}],"v":2}},
             {{"p":[{}],"v":20}},
             {{"p":[{}],"v":2}},
             {{"p":[{}],"v":20}},
             {{"p":[{}],"v":2}},
             {{"p":[{}],"v":20}}
           ]}},
          {{"op":"line.create","id":"cp","tags":["track"],
           "nodes":[
             {{"p":[0],"v":[255,0,0,255]}},
             {{"p":[{}],"v":[0,255,0,255]}},
             {{"p":[{}],"v":[0,0,255,255]}}
           ]}},
          {{"op":"line.create","id":"stroke","widthProfile":"wp","colorProfile":"cp",
           "nodes":[
             {{"p":[0,50,0]}},
             {{"p":[100,50,0]}},
             {{"p":[200,50,0]}},
             {{"p":[300,50,0]}},
             {{"p":[400,50,0]}}
           ]}}
        ]}}"#,
        STEP / 2,
        STEP,
        STEP + STEP / 2,
        2 * STEP,
        2 * STEP + STEP / 2,
        3 * STEP,
        3 * STEP + STEP / 2,
        4 * STEP,
        2 * STEP,
        4 * STEP,
    );
    let mut doc = doc_from(&stream);

    // DepIndex links profile control lines -> geometric line.
    let dep = DepIndex::build(&doc);
    assert!(dep.affected(&doc, &["wp".to_string()]).contains("stroke"));
    assert!(dep.affected(&doc, &["cp".to_string()]).contains("stroke"));

    let sample_at_x = |ev: &eval::EvalLine, target_x: f64| -> (f64, [u8; 4]) {
        let best = ev
            .nodes
            .iter()
            .min_by(|a, b| (a.p.x - target_x).abs().partial_cmp(&(b.p.x - target_x).abs()).unwrap())
            .unwrap();
        assert!((best.p.x - target_x).abs() < 1e-6, "expected stop at x={}, nearest {}", target_x, best.p.x);
        (best.width, best.color)
    };

    let ev0 = eval_line(&doc, 0, "stroke");
    // 5 peaks (w=20) at x=0,100,200,300,400 and 4 valleys (w=2) at x=50,150,250,350.
    for k in 0..=4 {
        let (w, _) = sample_at_x(&ev0, (k * 100) as f64);
        assert!((w - 20.0).abs() < 1e-6, "peak {} expected w=20, got {}", k, w);
    }
    for k in 0..4 {
        let (w, _) = sample_at_x(&ev0, (k * 100 + 50) as f64);
        assert!((w - 2.0).abs() < 1e-6, "valley {} expected w=2, got {}", k, w);
    }
    assert_eq!(sample_at_x(&ev0, 0.0).1, [255, 0, 0, 255]);
    assert_eq!(sample_at_x(&ev0, 200.0).1, [0, 255, 0, 255]);
    assert_eq!(sample_at_x(&ev0, 400.0).1, [0, 0, 255, 255]);

    // 10 topology edits (6 upserts + 4 deletes) along the collinear stroke:
    // paint profiles are parameterized by `u`, so evaluated width & color at every peak/valley stay invariant!
    let extra_us = [
        STEP / 4,
        3 * STEP / 4,
        STEP + STEP / 4,
        2 * STEP + STEP / 4,
        3 * STEP + STEP / 4,
        3 * STEP + 3 * STEP / 4,
    ];
    for &u in &extra_us {
        let x = (u as f64 / STEP as f64) * 100.0;
        let c = parse_stream(&format!(
            r#"{{"v":1,"cmds":[{{"op":"knot.upsert","line":"stroke","at":{},"p":[{},50,0]}}]}}"#,
            u, x
        ))
        .unwrap();
        apply(&mut doc, &c[0]).unwrap();
    }
    for &u in &extra_us[..4] {
        let c = parse_stream(&format!(
            r#"{{"v":1,"cmds":[{{"op":"knot.delete","line":"stroke","at":{}}}]}}"#,
            u
        ))
        .unwrap();
        apply(&mut doc, &c[0]).unwrap();
    }

    let ev1 = eval_line(&doc, 0, "stroke");
    for k in 0..=4 {
        let (w, _) = sample_at_x(&ev1, (k * 100) as f64);
        assert!((w - 20.0).abs() < 1e-6, "post-edit peak {} expected w=20, got {}", k, w);
    }
    for k in 0..4 {
        let (w, _) = sample_at_x(&ev1, (k * 100 + 50) as f64);
        assert!((w - 2.0).abs() < 1e-6, "post-edit valley {} expected w=2, got {}", k, w);
    }
    assert_eq!(sample_at_x(&ev1, 0.0).1, [255, 0, 0, 255]);
    assert_eq!(sample_at_x(&ev1, 200.0).1, [0, 255, 0, 255]);
    assert_eq!(sample_at_x(&ev1, 400.0).1, [0, 0, 255, 255]);
}

#[test]
fn c5_actor_scoped_ids_and_commutative_u_merge() {
    let base = r#"{"v":1,"cmds":[
      {"op":"line.create","id":"shared","nodes":[{"p":[0,0,0]},{"p":[100,0,0]},{"p":[200,0,0]}]}
    ]}"#;

    // Actor-scoped auto IDs never collide between alice and bob.
    let mut scoped_doc = doc_from(base);
    let actor_cmds = parse_stream(
        r#"{"v":1,"cmds":[
          {"op":"line.create","actor":"alice","nodes":[{"p":[0,10,0]},{"p":[50,10,0]}]},
          {"op":"line.create","actor":"bob","nodes":[{"p":[0,20,0]},{"p":[50,20,0]}]},
          {"op":"line.create","actor":"alice","nodes":[{"p":[0,30,0]},{"p":[50,30,0]}]}
        ]}"#,
    )
    .unwrap();
    apply_stream(&mut scoped_doc, &actor_cmds).unwrap();
    assert!(scoped_doc.line("alice/l1").is_ok());
    assert!(scoped_doc.line("bob/l1").is_ok());
    assert!(scoped_doc.line("alice/l2").is_ok());

    // Concurrent knot.upsert streams from alice and bob on the same curve commute byte-for-byte.
    let alice_stream = parse_stream(&format!(
        r#"{{"v":1,"cmds":[
          {{"op":"knot.upsert","actor":"alice","line":"shared","at":{},"p":[25,10,0]}},
          {{"op":"knot.upsert","actor":"alice","line":"shared","at":{},"p":[150,-10,0]}}
        ]}}"#,
        STEP / 4,
        STEP + STEP / 2
    ))
    .unwrap();
    let bob_stream = parse_stream(&format!(
        r#"{{"v":1,"cmds":[
          {{"op":"knot.upsert","actor":"bob","line":"shared","at":{},"p":[75,20,0]}},
          {{"op":"knot.upsert","actor":"bob","line":"shared","at":{},"p":[125,-5,0]}}
        ]}}"#,
        3 * STEP / 4,
        STEP + STEP / 4
    ))
    .unwrap();

    let mut ab = doc_from(base);
    apply_stream(&mut ab, &alice_stream).unwrap();
    apply_stream(&mut ab, &bob_stream).unwrap();

    let mut ba = doc_from(base);
    apply_stream(&mut ba, &bob_stream).unwrap();
    apply_stream(&mut ba, &alice_stream).unwrap();

    assert_eq!(
        doc_to_bytes(&ab).unwrap(),
        doc_to_bytes(&ba).unwrap(),
        "concurrent alice/bob knot.upsert streams must commute byte-identically"
    );
    let combined = format!(
        r#"{{"v":1,"cmds":[
          {{"op":"line.create","id":"shared","nodes":[{{"p":[0,0,0]}},{{"p":[100,0,0]}},{{"p":[200,0,0]}}]}},
          {{"op":"knot.upsert","actor":"alice","line":"shared","at":{},"p":[25,10,0]}},
          {{"op":"knot.upsert","actor":"alice","line":"shared","at":{},"p":[150,-10,0]}},
          {{"op":"knot.upsert","actor":"bob","line":"shared","at":{},"p":[75,20,0]}},
          {{"op":"knot.upsert","actor":"bob","line":"shared","at":{},"p":[125,-5,0]}}
        ]}}"#,
        STEP / 4,
        STEP + STEP / 2,
        3 * STEP / 4,
        STEP + STEP / 4
    );
    let rep = determinism_gate(&combined, &ab);
    assert!(
        rep.double_apply_equal && rep.round_trip_equal && rep.double_eval_equal && rep.problems.is_empty(),
        "determinism_gate failed: {:?}",
        rep.problems
    );
}
