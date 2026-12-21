// SPDX-License-Identifier: MIT OR Apache-2.0

//! Gate — `Slice ∘ Fold` causal evaluation & composition (`Frame(t) = Slice(doc, Fold(0→t), t, All)`):
//! 1. Arbitrary upstream/downstream composition with `sim` and `particles`:
//!    `track → constraint → bind → sim`, `sim → bind → sim`, `sim → particles`,
//!    and moving `track`/`oscillate` colliders pushing chains & bouncing particles.
//! 2. Causal left-limit transitions `Σ(e⁻) → Σ(e⁺)` without instant cycles:
//!    sequential taps chasing a respond-moved target, `tick = 0` and same-tick
//!    `(tick, seq)` causal ordering, guarded toggle state machines, and hitting
//!    `track`/`sim`-animated targets at their live positions.
//! 3. Surface hit geometry & C8 gesture lane synchronization:
//!    closed filled polygon interior (`fillOn: true` vs hollow `fillOn: false`),
//!    wide stroke half-width, cubic Bezier curve arcs, and causal gesture rebuild
//!    across `event.delete` + undo/redo byte identity.
//! 4. Dynamic `overlap` rising-edge detection (including re-entry and `sim`
//!    pendulum contact with zero user events) + `guard` reading evaluated geometric
//!    widths and scalar track lines.
//! 5. Sub-substep remainder `C⁰` continuity across `[k·Δ_sim, (k+1)·Δ_sim]` and
//!    upstream dependency cone (`ConeSpec`) isolation from unrelated heavy meshes.

mod common;

use common::doc_bytes;
use mo2d::command::{apply_stream, parse_stream};
use mo2d::eval::{self, SIM_SUBSTEP_TICKS};
use mo2d::json::Value;
use mo2d::math::Vec3;
use mo2d::model::{Document, TICKS_PER_SECOND};

const TPS: i64 = TICKS_PER_SECOND;

fn doc_from(text: &str) -> Document {
    let mut doc = Document::default();
    apply_stream(&mut doc, &parse_stream(text).unwrap()).unwrap();
    assert!(
        mo2d::validate::validate(&doc).is_empty(),
        "test document must validate cleanly: {:?}",
        mo2d::validate::validate(&doc)
    );
    doc
}

#[test]
fn sim_and_particles_compose_with_arbitrary_upstream_chains_and_moving_colliders() {
    // 1a) track → skel → constraint(pins=[0]) → bind → body → sim(cape)
    //     + sim(cape) → bind(trim) → sim(tassel)
    //     + sim(cape) → particles(sparks)
    let stream = format!(
        r#"{{"v":1,"cmds":[
          {{"op":"doc.setRoot","width":640,"height":360}},
          {{"op":"line.create","id":"skel","nodes":[{{"p":[200,200,0]}},{{"p":[300,200,0]}}]}},
          {{"op":"line.create","id":"trk_skel","tags":["track"],"nodes":[
            {{"p":[0],"v":[300,200,0]}},
            {{"p":[{}],"v":[200,300,0]}}
          ]}},
          {{"op":"relation.create","type":"track","trackLine":"trk_skel","target":{{"line":"skel","node":1,"attr":"position"}}}},
          {{"op":"relation.create","type":"constraint","line":"skel","pins":[0]}},
          {{"op":"line.create","id":"body","nodes":[{{"p":[250,210,0]}},{{"p":[300,210,0]}}]}},
          {{"op":"relation.create","type":"bind","target":"body","skeleton":"skel"}},
          {{"op":"line.create","id":"cape","nodes":[
            {{"p":[300,210,0]}},{{"p":[300,195,0]}},{{"p":[300,180,0]}},{{"p":[300,165,0]}}
          ]}},
          {{"op":"relation.create","type":"sim","line":"cape",
            "anchors":[{{"node":0,"driver":{{"line":"body","node":1}}}}],
            "gravity":[0,-400,0],"damping":0.985,"iterations":6}},
          {{"op":"line.create","id":"trim","nodes":[{{"p":[300,180,0]}},{{"p":[300,165,0]}}]}},
          {{"op":"relation.create","type":"bind","target":"trim","skeleton":"cape"}},
          {{"op":"line.create","id":"tassel","nodes":[{{"p":[300,165,0]}},{{"p":[300,150,0]}},{{"p":[300,135,0]}}]}},
          {{"op":"relation.create","type":"sim","line":"tassel",
            "anchors":[{{"node":0,"driver":{{"line":"trim","node":1}}}}],
            "gravity":[0,-500,0],"damping":0.98,"iterations":6}},
          {{"op":"relation.create","type":"particles","emitter":"cape","node":3,
            "rate":40,"speed":20,"dir":[1,0,0],"spread":5,"life":0.2,"gravity":[0,0,0],"damping":1.0,"seed":11}}
        ]}}"#,
        TPS
    );
    let doc = doc_from(&stream);

    for &t in &[TPS / 4, TPS / 2, 3 * TPS / 4, TPS] {
        let frame = eval::evaluate(&doc, t).unwrap();
        let skel = frame.iter().find(|l| l.id == "skel").unwrap();
        let body = frame.iter().find(|l| l.id == "body").unwrap();
        let cape = frame.iter().find(|l| l.id == "cape").unwrap();
        let trim = frame.iter().find(|l| l.id == "trim").unwrap();
        let tassel = frame.iter().find(|l| l.id == "tassel").unwrap();

        // Rigid bone length preserved (100.0) across the 90° swing.
        let bone_len = skel.nodes[1].p.sub(skel.nodes[0].p).len();
        assert!((bone_len - 100.0).abs() < 1e-6, "rigid bone length drifted: {}", bone_len);
        // Cape anchor stays welded to the bind-deformed body tip at every tick.
        assert!(
            cape.nodes[0].p.sub(body.nodes[1].p).len() < 1e-9,
            "cape#0 must ride bind-driven body#1 exactly at t={}: {:?} vs {:?}",
            t,
            cape.nodes[0].p,
            body.nodes[1].p
        );
        // Second-stage tassel anchor stays welded to the sim→bind trim tip.
        assert!(
            tassel.nodes[0].p.sub(trim.nodes[1].p).len() < 1e-9,
            "tassel#0 must ride sim→bind trim#1 exactly at t={}",
            t
        );
    }

    // Particles emitted near t = TPS spawn from cape#3's swung position (near x ≈ 190, y ≈ 255),
    // far away from cape#3's rest position (300, 165).
    let end_frame = eval::evaluate(&doc, TPS).unwrap();
    let cape_end = end_frame.iter().find(|l| l.id == "cape").unwrap();
    assert!(
        cape_end.nodes[3].p.sub(Vec3::new(300.0, 165.0, 0.0)).len() > 80.0,
        "cape tip must have swung with body"
    );
    let sparks: Vec<&eval::EvalLine> = end_frame
        .iter()
        .filter(|l| l.tags.iter().any(|tg| tg == "particle"))
        .collect();
    assert!(!sparks.is_empty(), "sparks should be alive at t = TPS");
    let latest_spark = sparks.last().unwrap();
    assert!(
        latest_spark.nodes[0].p.sub(cape_end.nodes[3].p).len() < 35.0,
        "latest spark {:?} must spawn from swung sim tip {:?}, not rest (300,165)",
        latest_spark.nodes[0].p,
        cape_end.nodes[3].p
    );

    // 1b) Moving track-driven collider paddle sweeps right across a hanging sim rope.
    let sweep = format!(
        r#"{{"v":1,"cmds":[
          {{"op":"line.create","id":"anchor","nodes":[{{"p":[100,260,0]}},{{"p":[100,250,0]}}]}},
          {{"op":"line.create","id":"rope","nodes":[
            {{"p":[100,250,0]}},{{"p":[100,220,0]}},{{"p":[100,190,0]}},{{"p":[100,160,0]}},{{"p":[100,130,0]}}
          ]}},
          {{"op":"line.create","id":"paddle","nodes":[{{"p":[50,110,0]}},{{"p":[50,230,0]}}]}},
          {{"op":"line.create","id":"trk_p0","tags":["track"],"nodes":[{{"p":[0],"v":[50,110,0]}},{{"p":[{}],"v":[150,110,0]}}]}},
          {{"op":"line.create","id":"trk_p1","tags":["track"],"nodes":[{{"p":[0],"v":[50,230,0]}},{{"p":[{}],"v":[150,230,0]}}]}},
          {{"op":"relation.create","type":"track","trackLine":"trk_p0","target":{{"line":"paddle","node":0,"attr":"position"}}}},
          {{"op":"relation.create","type":"track","trackLine":"trk_p1","target":{{"line":"paddle","node":1,"attr":"position"}}}},
          {{"op":"relation.create","type":"sim","line":"rope",
            "anchors":[{{"node":0,"driver":{{"line":"anchor","node":1}}}}],
            "gravity":[0,-400,0],"damping":0.98,"iterations":8,
            "collideWith":["paddle"],"radius":10.0}}
        ]}}"#,
        TPS, TPS
    );
    let sweep_doc = doc_from(&sweep);
    let mid = eval::evaluate(&sweep_doc, TPS / 2).unwrap();
    let rope_mid = mid.iter().find(|l| l.id == "rope").unwrap();
    // At t = TPS/2 paddle is at x = 100; at t = 3*TPS/4 paddle is at x = 125, pushing lower rope nodes right of x = 125.
    let q3 = eval::evaluate(&sweep_doc, 3 * TPS / 4).unwrap();
    let rope_q3 = q3.iter().find(|l| l.id == "rope").unwrap();
    assert!(
        rope_mid.nodes[4].p.x > 105.0 && rope_q3.nodes[4].p.x > 125.0,
        "moving paddle must push hanging rope progressively rightward: mid x={:.2}, q3 x={:.2}",
        rope_mid.nodes[4].p.x,
        rope_q3.nodes[4].p.x
    );
}

#[test]
fn causal_left_limit_respond_tracks_moving_and_jumped_targets_without_cycle() {
    // 2a) Sequential taps chasing a respond-moved box + tick=0 + same-tick (seq=0, seq=1) + guarded toggle.
    let stream = format!(
        r#"{{"v":1,"cmds":[
          {{"op":"line.create","id":"box","width":6,"nodes":[{{"p":[90,100,0]}},{{"p":[110,100,0]}}]}},
          {{"op":"relation.create","type":"respond","trigger":"box","event":"tap","radius":15,
            "actions":[{{"write":{{"line":"box","attr":"position","mode":"add","value":[200,0,0]}}}}]}},
          {{"op":"relation.create","type":"respond","trigger":"box","event":"tap","radius":15,
            "guard":{{"line":"box","op":"=","value":6.0}},
            "actions":[{{"write":{{"line":"box","attr":"width","mode":"set","value":14.0}}}}]}},
          {{"op":"relation.create","type":"respond","trigger":"box","event":"tap","radius":15,
            "guard":{{"line":"box","op":"=","value":14.0}},
            "actions":[{{"write":{{"line":"box","attr":"width","mode":"set","value":6.0}}}}]}},
          {{"op":"event.fire","name":"tap","tick":0,"target":"box","x":100,"y":100,"radius":15}},
          {{"op":"event.fire","name":"tap","tick":{},"target":"box","x":100,"y":100,"radius":15}},
          {{"op":"event.fire","name":"tap","tick":{},"target":"box","x":300,"y":100,"radius":15}},
          {{"op":"event.fire","name":"tap","tick":{},"target":"box","x":500,"y":100,"radius":15}}
        ]}}"#,
        TPS / 4,
        TPS / 2,
        TPS / 2
    );
    let doc = doc_from(&stream);

    // At tick = 0: tap at (100,100) hits → box moves to [290..310], width toggles 6 → 14 (not 6 → 14 → 6!).
    let f0 = eval::evaluate(&doc, 0).unwrap();
    let b0 = f0.iter().find(|l| l.id == "box").unwrap();
    assert!((b0.nodes[0].p.x - 290.0).abs() < 1e-9, "tick=0 tap must move box to 290, got {}", b0.nodes[0].p.x);
    assert!((b0.width - 14.0).abs() < 1e-9, "single tap must toggle 6 → 14 atomically, got {}", b0.width);

    // At TPS/4: tap at old rest (100,100) misses because box is already at [290..310]!
    let f1 = eval::evaluate(&doc, TPS / 4).unwrap();
    let b1 = f1.iter().find(|l| l.id == "box").unwrap();
    assert!((b1.nodes[0].p.x - 290.0).abs() < 1e-9, "tap at old rest position must miss");
    assert!((b1.width - 14.0).abs() < 1e-9);

    // At TPS/2: TWO taps at the SAME tick!
    //   seq=2 at (300,100) hits [290..310] → moves box to [490..510], toggles width 14 → 6;
    //   seq=3 at (500,100) sees Σ(e₂⁺) = [490..510] → hits! Moves box to [690..710], toggles width 6 → 14!
    let f2 = eval::evaluate(&doc, TPS / 2).unwrap();
    let b2 = f2.iter().find(|l| l.id == "box").unwrap();
    assert!(
        (b2.nodes[0].p.x - 690.0).abs() < 1e-9,
        "same-tick seq=2 then seq=3 causal transition must land at 690, got {}",
        b2.nodes[0].p.x
    );
    assert!((b2.width - 14.0).abs() < 1e-9, "two valid taps toggle 14 → 6 → 14, got {}", b2.width);

    // 2b) Tapping a track-moving target AND a swinging sim pendulum at their live positions.
    let moving = format!(
        r#"{{"v":1,"cmds":[
          {{"op":"line.create","id":"runner","width":5,"nodes":[{{"p":[40,100,0]}},{{"p":[60,100,0]}}]}},
          {{"op":"line.create","id":"trk0","tags":["track"],"nodes":[{{"p":[0],"v":[40,100,0]}},{{"p":[{}],"v":[440,100,0]}}]}},
          {{"op":"line.create","id":"trk1","tags":["track"],"nodes":[{{"p":[0],"v":[60,100,0]}},{{"p":[{}],"v":[460,100,0]}}]}},
          {{"op":"relation.create","type":"track","trackLine":"trk0","target":{{"line":"runner","node":0,"attr":"position"}}}},
          {{"op":"relation.create","type":"track","trackLine":"trk1","target":{{"line":"runner","node":1,"attr":"position"}}}},
          {{"op":"relation.create","type":"respond","trigger":"runner","event":"tap","radius":15,
            "actions":[{{"write":{{"line":"runner","attr":"width","mode":"add","value":10.0}}}}]}},
          {{"op":"event.fire","name":"tap","tick":{},"target":"runner","x":50,"y":100,"radius":15}},
          {{"op":"event.fire","name":"tap","tick":{},"target":"runner","x":250,"y":100,"radius":15}}
        ]}}"#,
        TPS,
        TPS,
        TPS / 2,
        TPS / 2
    );
    let mov_doc = doc_from(&moving);
    let mf = eval::evaluate(&mov_doc, TPS).unwrap();
    let runner = mf.iter().find(|l| l.id == "runner").unwrap();
    // At t = TPS/2 runner is at [240..260]: rest tap (50,100) misses, live tap (250,100) hits (+10 width -> 15).
    assert!(
        (runner.width - 15.0).abs() < 1e-9,
        "only live-position tap on moving track target should hit (expected 15.0, got {})",
        runner.width
    );

    // Swinging sim pendulum tapped at its live fallen tip at TPS/2.
    let pend_base = r#"{"v":1,"cmds":[
      {"op":"line.create","id":"pin","nodes":[{"p":[200,250,0]},{"p":[200,250,0]}]},
      {"op":"line.create","id":"pend","width":4,"nodes":[{"p":[200,250,0]},{"p":[240,250,0]},{"p":[280,250,0]}]},
      {"op":"relation.create","type":"sim","line":"pend",
        "anchors":[{"node":0,"driver":{"line":"pin","node":0}}],
        "gravity":[0,-600,0],"damping":0.99,"iterations":8},
      {"op":"relation.create","type":"respond","trigger":"pend","event":"tap","radius":12,
        "actions":[{"write":{"line":"pend","attr":"width","mode":"add","value":8.0}}]}
    ]}"#;
    let mut pend_doc = doc_from(pend_base);
    let mid_pend = eval::evaluate(&pend_doc, TPS / 2).unwrap();
    let tip = mid_pend.iter().find(|l| l.id == "pend").unwrap().nodes[2].p;
    assert!(tip.sub(Vec3::new(280.0, 250.0, 0.0)).len() > 40.0, "pendulum tip must swing away from rest");

    let taps = format!(
        r#"{{"v":1,"cmds":[
          {{"op":"event.fire","name":"tap","tick":{},"target":"pend","x":280,"y":250,"radius":12}},
          {{"op":"event.fire","name":"tap","tick":{},"target":"pend","x":{:.4},"y":{:.4},"radius":12}}
        ]}}"#,
        TPS / 2,
        TPS / 2,
        tip.x,
        tip.y
    );
    apply_stream(&mut pend_doc, &parse_stream(&taps).unwrap()).unwrap();
    let after_pend = eval::evaluate(&pend_doc, TPS).unwrap();
    let pend_line = after_pend.iter().find(|l| l.id == "pend").unwrap();
    assert!(
        (pend_line.width - 12.0).abs() < 1e-9,
        "tap on live sim pendulum tip must hit while rest-tip tap misses (got width {})",
        pend_line.width
    );
}

#[test]
fn surface_hit_geometry_filled_interior_thick_stroke_bezier_and_c8_gesture_lane() {
    // 3a) Filled 200x200 square vs hollow 200x200 square + thick 60px stroke + bowed Bezier curve.
    let stream = format!(
        r#"{{"v":1,"cmds":[
          {{"op":"line.create","id":"filled_sq","closed":true,"fillOn":true,"width":2,
            "nodes":[{{"p":[100,100,0]}},{{"p":[300,100,0]}},{{"p":[300,300,0]}},{{"p":[100,300,0]}}]}},
          {{"op":"line.create","id":"hollow_sq","closed":true,"fillOn":false,"width":2,
            "nodes":[{{"p":[100,100,0]}},{{"p":[300,100,0]}},{{"p":[300,300,0]}},{{"p":[100,300,0]}}]}},
          {{"op":"line.create","id":"thick","width":60,"strokeOn":true,
            "nodes":[{{"p":[0,50,0]}},{{"p":[200,50,0]}}]}},
          {{"op":"line.create","id":"arch","width":4,"strokeOn":true,
            "nodes":[
              {{"p":[100,100,0],"out":[0,80,0]}},
              {{"p":[300,100,0],"in":[0,80,0]}}
            ],
            "segs":[{{"type":"curve"}}]}},
          {{"op":"relation.create","type":"respond","trigger":"filled_sq","event":"tap","radius":10,
            "actions":[{{"write":{{"line":"filled_sq","attr":"width","mode":"add","value":5.0}}}}]}},
          {{"op":"relation.create","type":"respond","trigger":"hollow_sq","event":"tap","radius":10,
            "actions":[{{"write":{{"line":"hollow_sq","attr":"width","mode":"add","value":5.0}}}}]}},
          {{"op":"relation.create","type":"respond","trigger":"thick","event":"tap","radius":10,
            "actions":[{{"write":{{"line":"thick","attr":"width","mode":"add","value":10.0}}}}]}},
          {{"op":"relation.create","type":"respond","trigger":"arch","event":"tap","radius":8,
            "actions":[{{"write":{{"line":"arch","attr":"width","mode":"add","value":6.0}}}}]}},
          {{"op":"event.fire","name":"tap","tick":{t1},"target":"filled_sq","x":200,"y":200,"radius":10}},
          {{"op":"event.fire","name":"tap","tick":{t1},"target":"hollow_sq","x":200,"y":200,"radius":10}},
          {{"op":"event.fire","name":"tap","tick":{t1},"target":"thick","x":100,"y":76,"radius":10}},
          {{"op":"event.fire","name":"tap","tick":{t2},"target":"thick","x":100,"y":95,"radius":10}},
          {{"op":"event.fire","name":"tap","tick":{t1},"target":"arch","x":200,"y":100,"radius":8}},
          {{"op":"event.fire","name":"tap","tick":{t2},"target":"arch","x":200,"y":160,"radius":8}}
        ]}}"#,
        t1 = TPS / 4,
        t2 = TPS / 2
    );
    let doc = doc_from(&stream);
    let frame = eval::evaluate(&doc, TPS).unwrap();
    let find = |id: &str| frame.iter().find(|l| l.id == id).unwrap();

    // Dead center (200,200) is 100px from every edge: hits filled_sq (2 -> 7), misses hollow_sq (stays 2).
    assert!((find("filled_sq").width - 7.0).abs() < 1e-9, "center click on filled polygon must hit");
    assert!((find("hollow_sq").width - 2.0).abs() < 1e-9, "center click on hollow polygon must miss");
    // Thick line (width 60 -> half_w 30): y=76 is 26px away (hits -> width 70, half_w 35); y=95 is 45px > 35 (misses).
    assert!((find("thick").width - 70.0).abs() < 1e-9, "click within stroke half-width must hit");
    // Cubic Bezier arch bows to apex (200, 160): chord midpoint (200, 100) misses, curve apex (200, 160) hits (4 -> 10).
    assert!((find("arch").width - 10.0).abs() < 1e-9, "click on Bezier curve apex must hit while chord midpoint misses");

    // 3b) C8 gesture lane tracks moving/jumped filled card + causal rebuild on event.delete + undo/redo byte identity.
    let mut gdoc = doc_from(
        r#"{"v":1,"cmds":[
          {"op":"line.create","id":"card","closed":true,"fillOn":true,"width":2,
            "nodes":[{"p":[50,50,0]},{"p":[90,50,0]},{"p":[90,90,0]},{"p":[50,90,0]}]},
          {"op":"relation.create","type":"respond","trigger":"card","event":"tap","radius":10,
            "actions":[{"write":{"line":"card","attr":"position","mode":"add","value":[200,0,0]}}]}
        ]}"#,
    );
    // Tap 0 at (70,70) (interior of [50..90]x[50..90]) jumps card to [250..290]x[50..90].
    let e0 = parse_stream(&format!(
        r#"{{"v":1,"cmds":[{{"op":"event.fire","name":"tap","tick":{},"target":"card","x":70,"y":70,"radius":10}}]}}"#,
        TPS / 4
    ))
    .unwrap();
    apply_stream(&mut gdoc, &e0).unwrap();
    // Press 1 at (270,70) (interior of jumped card [250..290]x[50..90]!) lands phase 2 on gesture/card.
    let e1 = parse_stream(&format!(
        r#"{{"v":1,"cmds":[{{"op":"event.fire","name":"press","tick":{},"target":"card","x":270,"y":70,"radius":10}}]}}"#,
        TPS / 2
    ))
    .unwrap();
    apply_stream(&mut gdoc, &e1).unwrap();
    let gl = gdoc.line("gesture/card").expect("gesture/card materialized");
    assert_eq!(gl.nodes.last().unwrap().value, Some(Value::Num(2.0)), "press inside jumped card must record phase 2");

    let two_ev_bytes = doc_bytes(&gdoc);
    // Deleting Tap 0 means card stays at [50..90], so Press 1 at (270,70) is outside (phase stays 0 → no gesture keys).
    let del = parse_stream(r#"{"v":1,"cmds":[{"op":"event.delete","seq":0}]}"#).unwrap();
    let del_eff = apply_stream(&mut gdoc, &del).unwrap();
    assert!(
        gdoc.line("gesture/card").is_err(),
        "without Tap 0 moving card, Press 1 at (270,70) misses and leaves phase at baseline 0"
    );
    // Undo of event.delete restores exact pre-delete document bytes.
    let undo_eff = apply_stream(&mut gdoc, &[del_eff[0].inverse.clone()]).unwrap();
    assert_eq!(doc_bytes(&gdoc), two_ev_bytes, "undo of event.delete must be byte-identical");
    apply_stream(&mut gdoc, &[undo_eff[0].inverse.clone()]).unwrap();
    assert!(gdoc.line("gesture/card").is_err());
}

#[test]
fn dynamic_overlap_rising_edges_and_evaluated_guards() {
    // 4a) Oscillating shuttle crosses a vertical gate twice in one period (zero user clicks!),
    //     gated by a track-animated geometric line width AND a scalar track guard.
    //     Triangle wave (code 1): starts at +120 (x = 220), crosses x = 100 going left around t = 0.25s,
    //     reaches -120 (x = -20) at t = 0.5s, and crosses x = 100 going right around t = 0.75s.
    let stream = format!(
        r#"{{"v":1,"cmds":[
          {{"op":"line.create","id":"shuttle","width":4,"nodes":[{{"p":[90,100,0]}},{{"p":[110,100,0]}}]}},
          {{"op":"line.create","id":"gate","width":4,"nodes":[{{"p":[100,50,0]}},{{"p":[100,150,0]}}]}},
          {{"op":"line.create","id":"arm","width":2,"nodes":[{{"p":[0,0,0]}},{{"p":[10,0,0]}}]}},
          {{"op":"line.create","id":"trk_arm_w","tags":["track"],"nodes":[
            {{"p":[0],"v":2.0}},
            {{"p":[{half}],"v":10.0}}
          ],"segs":[{{"interp":{{"im":3}}}}]}},
          {{"op":"relation.create","type":"track","trackLine":"trk_arm_w","target":{{"line":"arm","attr":"width"}}}},
          {{"op":"relation.create","type":"oscillate","target":"shuttle","attr":"position",
            "axis":[1,0,0],"wave":1,"period":{tps},"amplitude":120.0}},
          {{"op":"relation.create","type":"respond","trigger":"gate","event":"overlap","other":"shuttle",
            "actions":[{{"write":{{"line":"gate","attr":"width","mode":"add","value":5.0}}}}]}},
          {{"op":"relation.create","type":"respond","trigger":"shuttle","event":"overlap","other":"gate",
            "guard":{{"line":"arm","op":">=","value":10.0}},
            "actions":[{{"write":{{"line":"shuttle","attr":"width","mode":"add","value":3.0}}}}]}}
        ]}}"#,
        half = TPS / 2,
        tps = TPS
    );
    let doc = doc_from(&stream);

    // At t = TPS/10 (x ≈ 172 -> shuttle [162..182]): hasn't crossed x = 100 yet.
    let early = eval::evaluate(&doc, TPS / 10).unwrap();
    assert!((early.iter().find(|l| l.id == "gate").unwrap().width - 4.0).abs() < 1e-9);

    // At t = 2*TPS/5 (after 1st crossing at ~0.25s, before t = 0.5s):
    //   gate overlap fired once (4 -> 9), while shuttle's guard (arm.width >= 10) was still 2.0 -> blocked (stays 4)!
    let mid = eval::evaluate(&doc, 2 * TPS / 5).unwrap();
    assert!((mid.iter().find(|l| l.id == "gate").unwrap().width - 9.0).abs() < 1e-9, "1st dynamic overlap rising edge");
    assert!(
        (mid.iter().find(|l| l.id == "shuttle").unwrap().width - 4.0).abs() < 1e-9,
        "track-driven width guard (2 < 10) must block 1st crossing"
    );

    // At t = 9*TPS/10 (after 2nd crossing at ~0.75s, when trk_arm_w stepped to 10.0 at t = 0.5s):
    //   gate overlap fired a 2nd time on re-entry (9 -> 14), and shuttle's guard (10 >= 10) now passed (4 -> 7)!
    let late = eval::evaluate(&doc, 9 * TPS / 10).unwrap();
    assert!((late.iter().find(|l| l.id == "gate").unwrap().width - 14.0).abs() < 1e-9, "2nd rising edge on re-entry");
    assert!(
        (late.iter().find(|l| l.id == "shuttle").unwrap().width - 7.0).abs() < 1e-9,
        "track-driven width guard (10 >= 10) must pass on 2nd crossing"
    );

    // 4b) A swinging sim pendulum triggers overlap when dropping across a tripwire, plus scalar track guard.
    let sim_ov = format!(
        r#"{{"v":1,"cmds":[
          {{"op":"line.create","id":"pivot","nodes":[{{"p":[200,250,0]}},{{"p":[200,250,0]}}]}},
          {{"op":"line.create","id":"rod","width":4,"nodes":[{{"p":[200,250,0]}},{{"p":[235,250,0]}},{{"p":[270,250,0]}}]}},
          {{"op":"line.create","id":"wire","width":3,"nodes":[{{"p":[210,210,0]}},{{"p":[280,210,0]}}]}},
          {{"op":"line.create","id":"enable_lane","tags":["track"],"nodes":[{{"p":[0],"v":1.0}},{{"p":[{}],"v":1.0}}]}},
          {{"op":"relation.create","type":"sim","line":"rod",
            "anchors":[{{"node":0,"driver":{{"line":"pivot","node":0}}}}],
            "gravity":[0,-800,0],"damping":0.995,"iterations":8}},
          {{"op":"relation.create","type":"respond","trigger":"wire","event":"overlap","other":"rod",
            "guard":{{"line":"enable_lane","op":"=","value":1.0}},
            "actions":[{{"write":{{"line":"wire","attr":"width","mode":"add","value":9.0}}}}]}}
        ]}}"#,
        TPS
    );
    let sim_ov_doc = doc_from(&sim_ov);
    let at_zero = eval::evaluate(&sim_ov_doc, 0).unwrap();
    assert!((at_zero.iter().find(|l| l.id == "wire").unwrap().width - 3.0).abs() < 1e-9);
    let after_drop = eval::evaluate(&sim_ov_doc, TPS / 2).unwrap();
    assert!(
        (after_drop.iter().find(|l| l.id == "wire").unwrap().width - 12.0).abs() < 1e-9,
        "swinging sim rod crossing tripwire must trigger overlap rising edge"
    );
}

#[test]
fn sub_substep_interpolation_smoothness_and_cone_isolation() {
    // 5a) Sub-substep C⁰ continuity across [k·Δ_sim, (k+1)·Δ_sim] (e.g. 60/144/1000 Hz or arbitrary tick queries).
    let stream = format!(
        r#"{{"v":1,"cmds":[
          {{"op":"line.create","id":"drv","nodes":[{{"p":[100,200,0]}},{{"p":[100,200,0]}}]}},
          {{"op":"line.create","id":"trk","tags":["track"],"nodes":[{{"p":[0],"v":[100,200,0]}},{{"p":[{}],"v":[220,200,0]}}]}},
          {{"op":"relation.create","type":"track","trackLine":"trk","target":{{"line":"drv","node":1,"attr":"position"}}}},
          {{"op":"line.create","id":"tail","nodes":[{{"p":[100,200,0]}},{{"p":[100,175,0]}},{{"p":[100,150,0]}}]}},
          {{"op":"relation.create","type":"sim","line":"tail",
            "anchors":[{{"node":0,"driver":{{"line":"drv","node":1}}}}],
            "gravity":[0,-500,0],"damping":0.99,"iterations":6}}
        ]}}"#,
        TPS
    );
    let doc = doc_from(&stream);
    let base = 40 * SIM_SUBSTEP_TICKS;
    let next = 41 * SIM_SUBSTEP_TICKS;
    let f_base = eval::evaluate(&doc, base).unwrap();
    let f_next = eval::evaluate(&doc, next).unwrap();
    let p0 = f_base.iter().find(|l| l.id == "tail").unwrap().nodes[2].p;
    let p1 = f_next.iter().find(|l| l.id == "tail").unwrap().nodes[2].p;
    assert!(p1.sub(p0).len() > 1e-4, "free node must move across substep 40→41");

    for s in 1..16 {
        let tick = base + (SIM_SUBSTEP_TICKS * s) / 16;
        let alpha = (tick - base) as f64 / SIM_SUBSTEP_TICKS as f64;
        let f = eval::evaluate(&doc, tick).unwrap();
        let tail = f.iter().find(|l| l.id == "tail").unwrap();
        let drv = f.iter().find(|l| l.id == "drv").unwrap();
        // Anchored node matches exact Slice driver position at arbitrary remainder tick.
        assert!(
            tail.nodes[0].p.sub(drv.nodes[1].p).len() < 1e-12,
            "anchored node must match exact track sample at remainder tick"
        );
        // Free node interpolates smoothly with zero truncation stair-stepping or endpoint jump.
        let want = Vec3::lerp(p0, p1, alpha);
        assert!(
            tail.nodes[2].p.sub(want).len() < 1e-9,
            "sub-substep sample {} must lie smoothly on C⁰ segment: got {:?}, want {:?}",
            s,
            tail.nodes[2].p,
            want
        );
    }

    // 5b) Cone isolation: a 15,000-node unrelated bound mesh must NOT be re-skinned 240 times
    //     during a 1-second sim integration on an independent 3-node chain.
    let mut heavy_nodes = Vec::with_capacity(15_000);
    for i in 0..15_000 {
        heavy_nodes.push(format!("{{\"p\":[{:.2},120,0]}}", (i as f64) * 0.02));
    }
    let heavy_stream = format!(
        r#"{{"v":1,"cmds":[
          {{"op":"line.create","id":"bg_skel","nodes":[{{"p":[0,100,0]}},{{"p":[300,100,0]}}]}},
          {{"op":"line.create","id":"bg_mesh","nodes":[{}]}},
          {{"op":"relation.create","type":"bind","target":"bg_mesh","skeleton":"bg_skel"}},
          {{"op":"line.create","id":"drv","nodes":[{{"p":[100,200,0]}},{{"p":[100,200,0]}}]}},
          {{"op":"line.create","id":"trk","tags":["track"],"nodes":[{{"p":[0],"v":[100,200,0]}},{{"p":[{}],"v":[220,200,0]}}]}},
          {{"op":"relation.create","type":"track","trackLine":"trk","target":{{"line":"drv","node":1,"attr":"position"}}}},
          {{"op":"line.create","id":"tail","nodes":[{{"p":[100,200,0]}},{{"p":[100,175,0]}},{{"p":[100,150,0]}}]}},
          {{"op":"relation.create","type":"sim","line":"tail",
            "anchors":[{{"node":0,"driver":{{"line":"drv","node":1}}}}],
            "gravity":[0,-500,0],"damping":0.99,"iterations":6}}
        ]}}"#,
        heavy_nodes.join(","),
        TPS
    );
    let heavy_doc = doc_from(&heavy_stream);
    let t0 = std::time::Instant::now();
    let heavy_frame = eval::evaluate(&heavy_doc, TPS).unwrap();
    let elapsed_ms = t0.elapsed().as_secs_f64() * 1000.0;
    assert_eq!(heavy_frame.iter().find(|l| l.id == "bg_mesh").unwrap().nodes.len(), 15_000);
    // Without cone isolation, 240 substeps × 15,000-node bind would skin 3,600,000 vertices (>1,000ms in debug);
    // with ConeSpec isolation, bg_mesh is skinned once in the final Slice(All).
    assert!(
        elapsed_ms < 400.0,
        "upstream ConeSpec must isolate 240Hz sim substeps from unrelated 15k-node bind mesh (took {:.1} ms)",
        elapsed_ms
    );
}
