// SPDX-License-Identifier: MIT OR Apache-2.0
//! Slice 3 acceptance gate (D10 + D15 + D18 + D21 + D30 + D31 + D33):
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
//! 5. D33: variable-length `Gen` / `Fold(particles)` emit non-addressable
//!    `DerivedPaths` geometry streams consumed whole by `RenderNode.derived`,
//!    closing static `(EntityId, Component, FieldPath?, u?)` addressing.

use mo2d::command;
use mo2d::eval;
use mo2d::format;
use mo2d::json;
use mo2d::model::{D15Role, Document, RelationKind, RenderBind, SegmentKernel, KNOT_U_STEP, TICKS_PER_SECOND};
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
    assert_eq!(s_map.get("canEmitDerivedPaths").and_then(|v| v.as_bool()), Some(false));
    assert_eq!(s_map.get("outputKind").and_then(|v| v.as_str()), Some("addressable"));
    assert!(!s_map.get("doc").and_then(|v| v.as_str()).unwrap().contains("derive"));

    let s_gen = find_op("mo2d/operator/Gen");
    assert_eq!(s_gen.get("aotInlinable").and_then(|v| v.as_bool()), Some(false));
    assert_eq!(s_gen.get("topologyPreserving").and_then(|v| v.as_bool()), Some(false));
    assert_eq!(s_gen.get("canEmitDerivedPaths").and_then(|v| v.as_bool()), Some(true));
    assert_eq!(s_gen.get("outputKind").and_then(|v| v.as_str()), Some("derivedPaths"));
    let gen_doc = s_gen.get("doc").and_then(|v| v.as_str()).unwrap();
    assert!(gen_doc.contains("D31") && gen_doc.contains("Font") && gen_doc.contains("DerivedPaths"));

    let s_solve = find_op("mo2d/operator/Solve");
    assert_eq!(s_solve.get("aotInlinable").and_then(|v| v.as_bool()), Some(false));
    assert_eq!(s_solve.get("topologyPreserving").and_then(|v| v.as_bool()), Some(true));
    assert_eq!(s_solve.get("canEmitDerivedPaths").and_then(|v| v.as_bool()), Some(false));
    assert_eq!(s_solve.get("outputKind").and_then(|v| v.as_str()), Some("addressable"));

    let s_fold = find_op("mo2d/operator/Fold");
    assert_eq!(s_fold.get("aotInlinable").and_then(|v| v.as_bool()), Some(false));
    assert_eq!(s_fold.get("topologyPreserving").and_then(|v| v.as_bool()), Some(false));
    assert_eq!(s_fold.get("canEmitDerivedPaths").and_then(|v| v.as_bool()), Some(true));
    assert_eq!(s_fold.get("outputKind").and_then(|v| v.as_str()), Some("causalState|derivedPaths"));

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

#[test]
fn slice3_d33_derived_paths_non_addressable_geometry_stream_closes_addressing() {
    let mut doc = Document::default();
    let stream = r#"{
        "v": 1,
        "cmds": [
            {"op": "line.create", "id": "emit", "strokeOn": false, "fillOn": false,
              "nodes": [{"p": [20, 20, 0]}, {"p": [60, 20, 0]}]},
            {"op": "relation.create", "id": "r_part", "type": "particles",
              "emitter": "emit", "node": 0, "rate": 20.0, "speed": 40.0,
              "dir": [1, 0, 0], "spread": 15.0, "life": 1.0,
              "size": 3.0, "color": [220, 80, 40, 255], "len": 6.0, "seed": 42}
        ]
    }"#;
    command::apply_stream(&mut doc, &command::parse_stream(stream).unwrap()).unwrap();
    assert!(validate::validate(&doc).is_empty());

    // 1. Evaluators emit deterministic DerivedPaths streams while preserving strict bare-line suppression
    let t = TICKS_PER_SECOND / 2;
    let frame_a = eval::evaluate_doc_frame(&doc, t).unwrap();
    let frame_b = eval::evaluate_doc_frame(&doc, t).unwrap();
    assert_eq!(frame_a, frame_b, "EvalFrame with DerivedPaths must be byte-deterministic");
    assert_eq!(frame_a.derived_streams.len(), 1);
    let ds = &frame_a.derived_streams[0];
    assert_eq!(ds.producer, "r_part");
    assert!(!ds.is_empty() && ds.path_count() > 0);
    assert_eq!(ds.point_count(), 2 * ds.path_count());
    for dp in &ds.paths {
        assert!(!dp.closed);
        assert_eq!(dp.points.len(), 2);
        assert_eq!(dp.kernels, vec![SegmentKernel::Linear]);
    }

    let strict = eval::evaluate_doc_frame_strict(&doc, t).unwrap();
    assert_eq!(strict.derived_streams, frame_a.derived_streams);
    let strict_emit = strict.lines.iter().find(|l| l.id == "emit").unwrap();
    assert!(!strict_emit.stroke_on && !strict_emit.fill_on, "strict mode suppresses bare emitter");
    let strict_parts: Vec<_> = strict.lines.iter().filter(|l| l.tags.iter().any(|tg| tg == "particle")).collect();
    assert_eq!(strict_parts.len(), ds.path_count());
    assert!(strict_parts.iter().all(|l| l.stroke_on), "strict mode renders explicit DerivedPaths particles");

    // 2. RenderNode projection consumes whole DerivedPaths stream + orthogonal Paint
    let nodes = doc.render_nodes();
    let rn = nodes.iter().find(|n| n.id == "r_part").expect("particles relation projects RenderNode");
    assert!(rn.intervals.is_empty());
    assert_eq!(rn.derived.as_deref(), Some("r_part"));
    assert!(rn.is_drawable() && rn.consumes_derived());
    let paint = doc.paint_component("r_part").expect("particles producer exposes Paint");
    let stroke = paint.stroke.expect("particles Paint carries StrokeSpec");
    assert!((stroke.width - 3.0).abs() < 1e-9);
    assert_eq!(stroke.color, [220, 80, 40, 255]);
    assert!(paint.fill.is_none());

    // 3. Query ECS exposes renderNodes.derived, derivedStreams (without id/u), relations flags, and D33 schema
    let before_bytes = format::doc_to_bytes(&doc).unwrap();

    let q_rn = query::query_doc(&doc, &json::parse(r#"{"kind":"renderNodes"}"#).unwrap()).unwrap();
    let rn_arr = q_rn.get("renderNodes").and_then(|v| v.as_arr()).unwrap();
    let q_part_rn = rn_arr.iter().find(|n| n.get("id").and_then(|v| v.as_str()) == Some("r_part")).unwrap();
    assert_eq!(q_part_rn.get("derived").and_then(|v| v.as_str()), Some("r_part"));

    let q_ds = query::query_doc(
        &doc,
        &json::parse(&format!(r#"{{"kind":"derivedStreams","tick":{}}}"#, t)).unwrap(),
    )
    .unwrap();
    let ds_arr = q_ds.get("derivedStreams").and_then(|v| v.as_arr()).unwrap();
    assert_eq!(ds_arr.len(), 1);
    assert_eq!(ds_arr[0].get("producer").and_then(|v| v.as_str()), Some("r_part"));
    assert_eq!(ds_arr[0].get("addressable").and_then(|v| v.as_bool()), Some(false));
    assert_eq!(ds_arr[0].get("pathCount").and_then(|v| v.as_i64()), Some(ds.path_count() as i64));
    let paths_arr = ds_arr[0].get("paths").and_then(|v| v.as_arr()).unwrap();
    assert_eq!(paths_arr.len(), ds.path_count());
    for p in paths_arr {
        assert!(p.get("id").is_none(), "DerivedPath must carry zero EntityId");
        assert!(p.get("u").is_none(), "DerivedPath must carry zero u coordinate");
    }

    let q_ds0 = query::query_doc(&doc, &json::parse(r#"{"kind":"derivedStreams","tick":0}"#).unwrap()).unwrap();
    let ds0_arr = q_ds0.get("derivedStreams").and_then(|v| v.as_arr()).unwrap();
    assert_eq!(ds0_arr.len(), 1);
    assert_eq!(ds0_arr[0].get("producer").and_then(|v| v.as_str()), Some("r_part"));

    let q_rels = query::query_doc(&doc, &json::parse(r#"{"kind":"relations"}"#).unwrap()).unwrap();
    let rels = q_rels.get("relations").and_then(|v| v.as_arr()).unwrap();
    let r_part_q = rels.iter().find(|r| r.get("id").and_then(|v| v.as_str()) == Some("r_part")).unwrap();
    assert_eq!(r_part_q.get("emitsDerivedPaths").and_then(|v| v.as_bool()), Some(true));
    assert_eq!(r_part_q.get("outputKind").and_then(|v| v.as_str()), Some("causalState|derivedPaths"));

    let mut cmp_doc = doc.clone();
    command::apply_stream(
        &mut cmp_doc,
        &command::parse_stream(
            r#"{
                "v": 1,
                "cmds": [
                    {"op": "line.create", "id": "skel", "nodes": [{"p": [0, 0, 0]}, {"p": [50, 0, 0]}]},
                    {"op": "relation.create", "id": "r_map", "type": "bind", "target": "emit", "skeleton": "skel"},
                    {"op": "relation.create", "id": "r_solve", "type": "constraint", "line": "skel", "pins": [{"u": 0}]}
                ]
            }"#,
        )
        .unwrap(),
    )
    .unwrap();
    let q_cmp_rels = query::query_doc(&cmp_doc, &json::parse(r#"{"kind":"relations"}"#).unwrap()).unwrap();
    let cmp_rels = q_cmp_rels.get("relations").and_then(|v| v.as_arr()).unwrap();
    assert_eq!(
        cmp_rels.iter().find(|r| r.get("id").and_then(|v| v.as_str()) == Some("r_map")).unwrap()
            .get("emitsDerivedPaths").and_then(|v| v.as_bool()),
        Some(false)
    );
    assert_eq!(
        cmp_rels.iter().find(|r| r.get("id").and_then(|v| v.as_str()) == Some("r_solve")).unwrap()
            .get("emitsDerivedPaths").and_then(|v| v.as_bool()),
        Some(false)
    );

    let q_schema = query::query_doc(&doc, &json::parse(r#"{"namespace":"mo2d","kind":"schema"}"#).unwrap()).unwrap();
    let schema = q_schema.get("schema").and_then(|v| v.as_arr()).unwrap();
    let comp_ids: Vec<&str> = schema
        .iter()
        .filter(|e| e.get("role").and_then(|v| v.as_str()) == Some("component"))
        .filter_map(|e| e.get("id").and_then(|v| v.as_str()))
        .collect();
    assert_eq!(
        comp_ids,
        vec![
            "mo2d/component/LineCore",
            "mo2d/component/RenderNode",
            "mo2d/component/Paint",
        ]
    );
    let ds_schema = schema
        .iter()
        .find(|e| e.get("id").and_then(|v| v.as_str()) == Some("mo2d/stream/DerivedPaths"))
        .expect("D33 virtual schema must expose mo2d/stream/DerivedPaths");
    assert_eq!(ds_schema.get("role").and_then(|v| v.as_str()), Some("stream"));
    assert_eq!(ds_schema.get("readOnly").and_then(|v| v.as_bool()), Some(true));
    assert_eq!(ds_schema.get("virtual").and_then(|v| v.as_bool()), Some(true));
    assert!(
        schema.iter().any(|e| e.get("id").and_then(|v| v.as_str()) == Some("mo2d/validator/static-addressing")),
        "D33 virtual schema must expose mo2d/validator/static-addressing"
    );
    let gen_doc = schema
        .iter()
        .find(|e| e.get("id").and_then(|v| v.as_str()) == Some("mo2d/operator/Gen"))
        .and_then(|e| e.get("doc"))
        .and_then(|v| v.as_str())
        .unwrap();
    assert!(gen_doc.contains("DerivedPaths") && !gen_doc.contains("Manifold[]"));

    let after_bytes = format::doc_to_bytes(&doc).unwrap();
    assert_eq!(before_bytes, after_bytes);
    let after_text = String::from_utf8(after_bytes).unwrap();
    assert!(!after_text.contains("DerivedPaths") && !after_text.contains("#p"));

    // 4. Static addressing closure rejects targeting DerivedPaths producer IDs or synthetic particle IDs
    let mut bad_bind_prod = doc.clone();
    command::apply_stream(
        &mut bad_bind_prod,
        &command::parse_stream(
            r#"{"v":1,"cmds":[{"op":"line.create","id":"sk","nodes":[{"p":[0,0,0]},{"p":[10,0,0]}]}]}"#,
        )
        .unwrap(),
    )
    .unwrap();
    bad_bind_prod.relations.push(mo2d::model::Relation::new_bind("bad_b1", "r_part", "sk"));
    let probs_b1 = validate::validate(&bad_bind_prod);
    assert!(
        probs_b1.iter().any(|pr| pr.message.contains("D33") && pr.message.contains("DerivedPaths")),
        "Map targeting DerivedPaths producer must fail with D33 diagnostic: {:?}",
        probs_b1
    );

    let mut bad_bind_syn = bad_bind_prod.clone();
    bad_bind_syn.relations.pop();
    bad_bind_syn.relations.push(mo2d::model::Relation::new_bind("bad_b2", "emit#p0", "sk"));
    let probs_b2 = validate::validate(&bad_bind_syn);
    assert!(
        probs_b2.iter().any(|pr| pr.message.contains("D33") && pr.message.contains("DerivedPaths")),
        "Map targeting synthetic particle ID must fail with D33 diagnostic: {:?}",
        probs_b2
    );

    let mut bad_shape_prod = doc.clone();
    bad_shape_prod.shapes.push(RenderBind::new("sh_bad1", "r_part"));
    let probs_s1 = validate::validate(&bad_shape_prod);
    assert!(
        probs_s1.iter().any(|pr| pr.message.contains("D33") && pr.message.contains("DerivedPaths")),
        "RenderBind curve targeting DerivedPaths producer must fail with D33 diagnostic: {:?}",
        probs_s1
    );

    let mut bad_shape_syn = doc.clone();
    bad_shape_syn.shapes.push(RenderBind::new("sh_bad2", "emit#p0"));
    let probs_s2 = validate::validate(&bad_shape_syn);
    assert!(
        probs_s2.iter().any(|pr| pr.message.contains("D33") && pr.message.contains("DerivedPaths")),
        "RenderBind curve targeting synthetic particle ID must fail with D33 diagnostic: {:?}",
        probs_s2
    );
}

