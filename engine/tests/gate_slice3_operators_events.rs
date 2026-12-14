// SPDX-License-Identifier: MIT OR Apache-2.0
//! Slice 3 acceptance gate (D10 + D15 + D18 + D21 + D30 + D31):
//! 1. D15/D30/D31: `RelationKind::d15_role()` partitions every relation into
//!    `StructuralRenderNode` vs. `OperatorMap` / `OperatorGen` / `OperatorSolve` / `OperatorFold`.
//! 2. D18: direct `(LineId, u)` addressing (`{"u": i64}`) works in `node.move`,
//!    `relation.create` (`share` / `constraint` `pins`), and survives interior
//!    knot insertions with zero `Anchor` entity promotion.
//! 3. D10: `Document::events_as_input_manifold()` and `query(kind="input")`
//!    project recorded events as a standard `u = tick` 1D track manifold (`im=3`).
//! 4. D21: `Fold` (`respond` with `{"emit": {"kind": ..., "payload": ...}}`)
//!    emits pure-data `Effects[]` via `eval::evaluate_frame` with zero engine IO
//!    and 100% byte-deterministic replay + format round-trip.

use mo2d::command;
use mo2d::eval;
use mo2d::format;
use mo2d::json;
use mo2d::model::{D15Role, Document, RelationKind, KNOT_U_STEP, TICKS_PER_SECOND};
use mo2d::query;
use mo2d::validate;

#[test]
fn slice3_d15_roles_and_d18_direct_u_addressing_without_anchors() {
    assert_eq!(RelationKind::Group.d15_role(), D15Role::StructuralRenderNode);
    assert_eq!(RelationKind::Group.d15_role().primitive(), "RenderNode");
    assert_eq!(RelationKind::Track.d15_role(), D15Role::OperatorMap);
    assert_eq!(RelationKind::Share.d15_role(), D15Role::OperatorMap);
    assert_eq!(RelationKind::Bind.d15_role(), D15Role::OperatorMap);
    assert_eq!(RelationKind::Constraint.d15_role(), D15Role::OperatorSolve);
    assert_eq!(RelationKind::Sim.d15_role(), D15Role::OperatorFold);
    assert_eq!(RelationKind::Respond.d15_role(), D15Role::OperatorFold);

    let mut doc = Document::default();
    let u1 = KNOT_U_STEP;
    let u_mid = KNOT_U_STEP / 2;

    // Create two lines with ZERO anchor strings; link knot u1 of l1 -> knot 0 of l2
    // via explicit Map (`share`) using D18 `{"u": ...}` addressing, and pin knot 0
    // of l1 via `constraint` using `{"u": 0}`.
    let stream = format!(
        r#"{{
            "v": 1,
            "cmds": [
                {{"op": "line.create", "id": "l1", "nodes": [{{"p": [10, 10, 0]}}, {{"p": [110, 10, 0]}}]}},
                {{"op": "line.create", "id": "l2", "nodes": [{{"p": [0, 0, 0]}}, {{"p": [150, 50, 0]}}]}},
                {{"op": "knot.upsert", "line": "l1", "at": {}, "p": [60, 10, 0]}},
                {{"op": "node.set", "line": "l1", "index": {{"u": {}}}, "p": [120, 40, 0]}},
                {{"op": "relation.create", "id": "r_link", "type": "share",
                  "driver": {{"line": "l1", "node": {{"u": {}}}}},
                  "driven": {{"line": "l2", "node": {{"u": 0}}}}}},
                {{"op": "relation.create", "id": "r_con", "type": "constraint",
                  "line": "l1", "pins": [{{"u": 0}}]}}
            ]
        }}"#,
        u_mid, u1, u1
    );
    let cmds = command::parse_stream(&stream).unwrap();
    command::apply_stream(&mut doc, &cmds).unwrap();
    assert!(validate::validate(&doc).is_empty());

    // Zero Anchor strings anywhere in the document!
    assert!(doc.lines.iter().all(|l| l.nodes.iter().all(|n| n.anchor.is_none())));

    // After inserting u_mid at slot 1, u1 moved to slot 2 — `node.move` and `share`
    // addressed u1 directly and drove l2[0] to (120, 40, 0)!
    let eval_lines = eval::evaluate(&doc, 0).unwrap();
    let l2 = eval_lines.iter().find(|l| l.id == "l2").unwrap();
    assert!((l2.nodes[0].p.x - 120.0).abs() < 1e-6);
    assert!((l2.nodes[0].p.y - 40.0).abs() < 1e-6);
}

#[test]
fn slice3_d10_input_manifold_and_d21_effect_as_data_outbox() {
    let mut doc = Document::default();
    let t1 = TICKS_PER_SECOND / 2;

    let stream = format!(
        r#"{{
            "v": 1,
            "cmds": [
                {{"op": "line.create", "id": "btn", "closed": true, "fillOn": true,
                  "nodes": [{{"p": [20, 20, 0]}}, {{"p": [80, 20, 0]}}, {{"p": [80, 80, 0]}}, {{"p": [20, 80, 0]}}]}},
                {{"op": "relation.create", "id": "r_fx", "type": "respond",
                  "trigger": "btn", "event": "tap",
                  "actions": [
                    {{"write": {{"line": "btn", "attr": "width", "mode": "set", "value": 9.0}}}},
                    {{"emit": {{"kind": "audio.play", "payload": {{"clip": "click.wav", "gain": 0.8}}}}}},
                    {{"emit": {{"kind": "http.post", "payload": {{"url": "https://example.invalid/hook"}}}}}}
                  ]}},
                {{"op": "event.fire", "name": "tap", "tick": {}, "target": "btn", "x": 50, "y": 50}}
            ]
        }}"#,
        t1
    );
    let cmds = command::parse_stream(&stream).unwrap();
    command::apply_stream(&mut doc, &cmds).unwrap();
    assert!(validate::validate(&doc).is_empty());

    // D10: events project as a standard 1D input track manifold (u = tick)
    let input_line = doc.events_as_input_manifold();
    assert_eq!(input_line.id, "input/events");
    assert!(input_line.is_track());
    assert_eq!(input_line.nodes.len(), 1);
    assert_eq!(input_line.knot_u(0), t1);

    let q_in = query::query_doc(&doc, &json::parse(r#"{"kind":"input"}"#).unwrap()).unwrap();
    let im = q_in.get("inputManifold").unwrap();
    assert_eq!(im.get("id").and_then(|v| v.as_str()), Some("input/events"));

    // D21: evaluate_frame before tap emits 0 effects; at/after tap emits both pure-data EffectIntents
    let before = eval::evaluate_frame(&doc, t1 - 1, &[]).unwrap();
    assert!(before.effects.is_empty());

    let after_a = eval::evaluate_frame(&doc, t1, &[]).unwrap();
    let after_b = eval::evaluate_frame(&doc, t1, &[]).unwrap();
    assert_eq!(after_a, after_b, "EvalFrame (lines + Effects[]) must be 100% deterministic");
    assert_eq!(after_a.effects.len(), 2);
    assert_eq!(after_a.effects[0].kind, "audio.play");
    assert_eq!(after_a.effects[0].tick, t1);
    assert_eq!(
        after_a.effects[0].payload.get("clip").and_then(|v| v.as_str()),
        Some("click.wav")
    );
    assert_eq!(after_a.effects[1].kind, "http.post");

    // Format round-trip preserves EmitEffect actions losslessly
    let text = String::from_utf8(format::doc_to_bytes(&doc).unwrap()).unwrap();
    let reparsed = format::parse_doc(&text).unwrap();
    assert_eq!(format::doc_to_bytes(&doc).unwrap(), format::doc_to_bytes(&reparsed).unwrap());
    let after_rt = eval::evaluate_frame(&reparsed, t1, &[]).unwrap();
    assert_eq!(after_a.effects, after_rt.effects);
}

#[test]
fn slice3_d28_fold_consumes_document_input_manifold_without_side_channel() {
    use mo2d::model::{Document, MoEvent};
    let mut doc = Document::default();
    doc.events.push(MoEvent { name: "tap".into(), tick: 10, seq: 0, target: None, x: Some(1.0), y: Some(2.0) });
    doc.events.push(MoEvent { name: "tap".into(), tick: 10, seq: 1, target: Some("a".into()), x: None, y: None });
    let line = doc.events_as_input_manifold();
    let back = Document::events_from_input_manifold(&line).unwrap();
    assert_eq!(back, doc.events);
    // Same events stored as an input line (no doc.events) are consumed identically.
    let mut d2 = Document::default();
    d2.lines.push(line);
    assert!(mo2d::validate::validate(&d2).is_empty());
    assert_eq!(d2.collect_input_manifold_events().unwrap(), doc.events);
    assert!(mo2d::eval::evaluate_doc_frame(&d2, 20).is_ok());
    // Validation rejects malformed input manifolds.
    let mut bad = d2.clone();
    bad.lines[0].nodes[1].pos = mo2d::model::NodePos::Tick(5);
    bad.lines[0].nodes[1].u = 5;
    assert!(!mo2d::validate::validate(&bad).is_empty(), "decreasing ticks");
    let mut bad = d2.clone();
    bad.lines[0].nodes[0].value = Some(mo2d::json::Value::obj());
    assert!(!mo2d::validate::validate(&bad).is_empty(), "missing name");
}

#[test]
fn slice3_d31_map_vs_gen_compile_time_inlinability_split() {
    assert_eq!(D15Role::OperatorMap.category(), "operator");
    assert_eq!(D15Role::OperatorMap.primitive(), "Map");
    assert!(D15Role::OperatorMap.is_aot_inlinable());
    assert!(D15Role::OperatorMap.preserves_topology());

    assert_eq!(D15Role::OperatorGen.category(), "operator");
    assert_eq!(D15Role::OperatorGen.primitive(), "Gen");
    assert!(!D15Role::OperatorGen.is_aot_inlinable());
    assert!(!D15Role::OperatorGen.preserves_topology());

    assert_eq!(D15Role::OperatorSolve.primitive(), "Solve");
    assert!(!D15Role::OperatorSolve.is_aot_inlinable());
    assert!(D15Role::OperatorSolve.preserves_topology());

    assert_eq!(D15Role::OperatorFold.primitive(), "Fold");
    assert!(!D15Role::OperatorFold.is_aot_inlinable());
    assert!(!D15Role::OperatorFold.preserves_topology());

    let mut doc = Document::default();
    let stream = r#"{
        "v": 1,
        "cmds": [
            {"op": "line.create", "id": "skel", "nodes": [{"p": [0, 0, 0]}, {"p": [50, 0, 0]}]},
            {"op": "line.create", "id": "mesh", "nodes": [{"p": [10, 10, 0]}, {"p": [40, 10, 0]}]},
            {"op": "relation.create", "id": "r_map", "type": "bind", "target": "mesh", "skeleton": "skel"},
            {"op": "relation.create", "id": "r_solve", "type": "constraint", "line": "skel", "pins": [{"u": 0}]},
            {"op": "relation.create", "id": "r_fold", "type": "respond", "trigger": "mesh", "event": "tap", "actions": [{"write": {"line": "mesh", "attr": "width", "mode": "set", "value": 3.0}}]}
        ]
    }"#;
    command::apply_stream(&mut doc, &command::parse_stream(stream).unwrap()).unwrap();

    // Virtual schema exposes exact 4 computational operators with D31 flags
    let q_schema = query::query_doc(&doc, &json::parse(r#"{"namespace":"mo2d","kind":"schema"}"#).unwrap()).unwrap();
    let schema = q_schema.get("schema").and_then(|v| v.as_arr()).unwrap();
    let op_ids: Vec<&str> = schema
        .iter()
        .filter(|e| e.get("role").and_then(|v| v.as_str()) == Some("operator"))
        .filter_map(|e| e.get("id").and_then(|v| v.as_str()))
        .collect();
    assert_eq!(
        op_ids,
        vec![
            "mo2d/operator/Map",
            "mo2d/operator/Gen",
            "mo2d/operator/Solve",
            "mo2d/operator/Fold",
        ]
    );

    let find_op = |id: &str| {
        schema
            .iter()
            .find(|e| e.get("id").and_then(|v| v.as_str()) == Some(id))
            .unwrap()
    };
    let s_map = find_op("mo2d/operator/Map");
    assert_eq!(s_map.get("aotInlinable").and_then(|v| v.as_bool()), Some(true));
    assert_eq!(s_map.get("topologyPreserving").and_then(|v| v.as_bool()), Some(true));
    assert!(!s_map.get("doc").and_then(|v| v.as_str()).unwrap().contains("derive"));

    let s_gen = find_op("mo2d/operator/Gen");
    assert_eq!(s_gen.get("aotInlinable").and_then(|v| v.as_bool()), Some(false));
    assert_eq!(s_gen.get("topologyPreserving").and_then(|v| v.as_bool()), Some(false));
    let gen_doc = s_gen.get("doc").and_then(|v| v.as_str()).unwrap();
    assert!(gen_doc.contains("D31") && gen_doc.contains("Font"));

    let s_solve = find_op("mo2d/operator/Solve");
    assert_eq!(s_solve.get("aotInlinable").and_then(|v| v.as_bool()), Some(false));
    assert_eq!(s_solve.get("topologyPreserving").and_then(|v| v.as_bool()), Some(true));

    let s_fold = find_op("mo2d/operator/Fold");
    assert_eq!(s_fold.get("aotInlinable").and_then(|v| v.as_bool()), Some(false));
    assert_eq!(s_fold.get("topologyPreserving").and_then(|v| v.as_bool()), Some(false));

    // Relation queries report D31 aotInlinable & topologyPreserving per operator role
    let q_rels = query::query_doc(&doc, &json::parse(r#"{"kind":"relations"}"#).unwrap()).unwrap();
    let rels = q_rels.get("relations").and_then(|v| v.as_arr()).unwrap();
    let find_rel = |id: &str| {
        rels.iter()
            .find(|r| r.get("id").and_then(|v| v.as_str()) == Some(id))
            .unwrap()
    };
    assert_eq!(find_rel("r_map").get("aotInlinable").and_then(|v| v.as_bool()), Some(true));
    assert_eq!(find_rel("r_map").get("topologyPreserving").and_then(|v| v.as_bool()), Some(true));
    assert_eq!(find_rel("r_solve").get("aotInlinable").and_then(|v| v.as_bool()), Some(false));
    assert_eq!(find_rel("r_solve").get("topologyPreserving").and_then(|v| v.as_bool()), Some(true));
    assert_eq!(find_rel("r_fold").get("aotInlinable").and_then(|v| v.as_bool()), Some(false));
    assert_eq!(find_rel("r_fold").get("topologyPreserving").and_then(|v| v.as_bool()), Some(false));
}
