// SPDX-License-Identifier: MIT OR Apache-2.0
//! Slice 3 acceptance gate (D10 + D15 + D18 + D21 + D30 + D31 + D33 + D34):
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
//! 6. D34: former built-in `Map` variants (`bind`, `share`, `track`, `gradient`,
//!    `oscillate`, D24 `transformBox`) lower deterministically to capability-free
//!    `Pure Expr AST` (`expr::MapProgram`), converging the kernel operator set to
//!    exact 4 operators (`Map`/`Gen`/`Solve`/`Fold`).

use mo2d::command;
use mo2d::eval;
use mo2d::expr::{
    apply_map_program, evaluate_map_dag_via_expr, ExprBinding, ExprRead, ExprTarget, MapProgram,
    MapTemplate, PureExpr, TrackSampleKind,
};
use mo2d::format;
use mo2d::json;
use mo2d::math::Vec3;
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

#[test]
fn slice3_d34_map_variants_absorbed_into_pure_expr_ast_and_four_operators() {
    // 1. RelationKind & D15Role classifications align with D34
    assert_eq!(RelationKind::Bind.map_template(), Some("bind"));
    assert_eq!(RelationKind::Share.map_template(), Some("share"));
    assert_eq!(RelationKind::Track.map_template(), Some("track"));
    assert_eq!(RelationKind::Gradient.map_template(), Some("gradient"));
    assert_eq!(RelationKind::Oscillate.map_template(), Some("oscillate"));
    assert_eq!(RelationKind::Group.map_template(), None);
    assert_eq!(RelationKind::Constraint.map_template(), None);
    assert_eq!(RelationKind::Sim.map_template(), None);
    assert_eq!(RelationKind::Particles.map_template(), None);
    assert_eq!(RelationKind::Respond.map_template(), None);

    for kind in [
        RelationKind::Bind,
        RelationKind::Share,
        RelationKind::Track,
        RelationKind::Gradient,
        RelationKind::Oscillate,
    ] {
        assert!(kind.lowers_to_pure_expr());
        assert_eq!(kind.d15_role(), D15Role::OperatorMap);
    }
    for kind in [
        RelationKind::Group,
        RelationKind::Constraint,
        RelationKind::Sim,
        RelationKind::Particles,
        RelationKind::Respond,
    ] {
        assert!(!kind.lowers_to_pure_expr());
    }

    assert_eq!(D15Role::StructuralRenderNode.body_kind(), "RenderTree");
    assert_eq!(D15Role::OperatorMap.body_kind(), "PureExpr");
    assert_eq!(D15Role::OperatorGen.body_kind(), "GeometryKernel");
    assert_eq!(D15Role::OperatorSolve.body_kind(), "IterativeProjection");
    assert_eq!(D15Role::OperatorFold.body_kind(), "CausalStep");

    // 2. Build a single valid DAG exercising ALL 6 lowered Map templates:
    //    track (im=9 Vec3, im=0 Scalar, im=3 Color3, im=0 Color4), share, bind
    //    (falloff + stretch + 3D + rigid zero-length + 180-deg anti-parallel),
    //    oscillate (sine pos, triangle pos, saw line width, saw node width),
    //    gradient (fill & stroke over animated/folded 3-stop bar), group/transformBox
    //    (visible scale+rotate+z and hidden visible=false).
    let t1 = TICKS_PER_SECOND;
    let t_mid = TICKS_PER_SECOND / 2;
    let u1 = KNOT_U_STEP;
    let stream = format!(
        r#"{{
            "v": 1,
            "cmds": [
                {{"op": "line.create", "id": "skel", "nodes": [{{"p": [0, 0, 5]}}, {{"p": [50, 0, 5]}}]}},
                {{"op": "line.create", "id": "body", "nodes": [{{"p": [10, 12, 7]}}, {{"p": [40, -8, 12]}}]}},
                {{"op": "line.create", "id": "share_dst", "nodes": [{{"p": [0, 0, 0]}}, {{"p": [20, 0, 0]}}]}},
                {{"op": "line.create", "id": "trk_skel", "tags": ["track"],
                  "nodes": [{{"p": [0], "v": [50, 0, 5]}}, {{"p": [{t1}], "v": [30, 40, 11]}}],
                  "segs": [{{"interp": {{"im": 9, "b": [{{"ao": 0.25, "ai": 0.35, "po": 0.4, "pi": 0.4}}, {{"ao": 0.1, "ai": 0.2, "po": 0.3, "pi": 0.3}}, {{"ao": 0.0, "ai": 0.15, "po": 0.25, "pi": 0.25}}]}}}}]}},
                {{"op": "relation.create", "id": "r_trk_skel", "type": "track",
                  "trackLine": "trk_skel", "target": {{"line": "skel", "node": 1, "attr": "position"}}}},
                {{"op": "relation.create", "id": "r_share", "type": "share",
                  "driver": {{"line": "skel", "node": {{"u": {u1}}}}},
                  "driven": {{"line": "share_dst", "node": {{"u": 0}}}}}},
                {{"op": "relation.create", "id": "r_bind", "type": "bind",
                  "target": "body", "skeleton": "skel", "falloff": 40.0, "stretch": true}},

                {{"op": "line.create", "id": "skel_flip", "nodes": [{{"p": [0, 0, 5]}}, {{"p": [50, 0, 5]}}]}},
                {{"op": "line.create", "id": "body_rigid", "nodes": [{{"p": [20, 5, -3]}}, {{"p": [35, 10, 2]}}]}},
                {{"op": "line.create", "id": "trk_flip", "tags": ["track"],
                  "nodes": [{{"p": [0], "v": [50, 0, 5]}}, {{"p": [{t_mid}], "v": [0, 0, 5]}}, {{"p": [{t1}], "v": [-50, 0, 5]}}]}},
                {{"op": "relation.create", "id": "r_trk_flip", "type": "track",
                  "trackLine": "trk_flip", "target": {{"line": "skel_flip", "node": 1, "attr": "position"}}}},
                {{"op": "relation.create", "id": "r_bind_rigid", "type": "bind",
                  "target": "body_rigid", "skeleton": "skel_flip", "falloff": 0.0, "stretch": false}},

                {{"op": "line.create", "id": "osc_pos", "width": 5.0,
                  "nodes": [{{"p": [0, 0, 0]}}, {{"p": [60, 0, 0]}}]}},
                {{"op": "relation.create", "id": "r_osc_pos", "type": "oscillate",
                  "target": "osc_pos", "node": 1, "attr": "position",
                  "axis": [0, 1, 0], "wave": 0, "period": {t1}, "phase": 1000, "amplitude": 25.0}},
                {{"op": "relation.create", "id": "r_osc_lw", "type": "oscillate",
                  "target": "osc_pos", "attr": "width",
                  "wave": 2, "period": {t1}, "phase": 0, "amplitude": 2.0}},

                {{"op": "line.create", "id": "osc_tri", "width": 4.0,
                  "nodes": [{{"p": [10, 10, 0]}}, {{"p": [40, 10, 0]}}]}},
                {{"op": "relation.create", "id": "r_osc_tri", "type": "oscillate",
                  "target": "osc_tri", "node": 0, "attr": "position",
                  "axis": [1, 0, 0], "wave": 1, "period": {t1}, "phase": 0, "amplitude": 15.0}},
                {{"op": "relation.create", "id": "r_osc_nw", "type": "oscillate",
                  "target": "osc_tri", "node": 1, "attr": "width",
                  "wave": 2, "period": {t1}, "phase": 0, "amplitude": 3.0}},

                {{"op": "line.create", "id": "bar", "nodes": [
                    {{"p": [0, 0, 0], "c": [255, 0, 0, 255]}},
                    {{"p": [50, 15, 0], "c": [255, 255, 0, 255]}},
                    {{"p": [100, 0, 0], "c": [0, 0, 255, 255]}}
                ]}},
                {{"op": "line.create", "id": "trk_bar_pos", "tags": ["track"],
                  "nodes": [{{"p": [0], "v": [50, 15, 0]}}, {{"p": [{t1}], "v": [-10, 15, 0]}}]}},
                {{"op": "line.create", "id": "trk_bar_col", "tags": ["track"],
                  "nodes": [{{"p": [0], "v": [255, 255, 0, 255]}}, {{"p": [{t1}], "v": [0, 220, 120, 200]}}]}},
                {{"op": "relation.create", "id": "r_trk_bar_pos", "type": "track",
                  "trackLine": "trk_bar_pos", "target": {{"line": "bar", "node": 1, "attr": "position"}}}},
                {{"op": "relation.create", "id": "r_trk_bar_col", "type": "track",
                  "trackLine": "trk_bar_col", "target": {{"line": "bar", "node": 1, "attr": "color"}}}},
                {{"op": "line.create", "id": "grad_target", "closed": true, "fillOn": true, "strokeOn": true, "width": 3.0,
                  "nodes": [{{"p": [20, 5, 0]}}, {{"p": [70, 5, 0]}}, {{"p": [70, 40, 0]}}, {{"p": [20, 40, 0]}}]}},
                {{"op": "relation.create", "id": "r_grad_fill", "type": "gradient",
                  "bar": "bar", "target": "grad_target", "role": "fill"}},
                {{"op": "relation.create", "id": "r_grad_stroke", "type": "gradient",
                  "bar": "bar", "target": "grad_target", "role": "stroke"}},
                {{"op": "line.create", "id": "trk_lw", "tags": ["track"],
                  "nodes": [{{"p": [0], "v": 2.0}}, {{"p": [{t1}], "v": 8.0}}]}},
                {{"op": "relation.create", "id": "r_trk_lw", "type": "track",
                  "trackLine": "trk_lw", "target": {{"line": "grad_target", "attr": "width"}}}},

                {{"op": "line.create", "id": "trk_col3_target",
                  "nodes": [{{"p": [0, 0, 0], "c": [10, 20, 30, 180]}}, {{"p": [10, 0, 0]}}]}},
                {{"op": "line.create", "id": "trk_col3", "tags": ["track"],
                  "nodes": [{{"p": [0], "v": [10, 20, 30]}}, {{"p": [{t1}], "v": [200, 100, 50]}}],
                  "segs": [{{"interp": {{"im": 3}}}}]}},
                {{"op": "relation.create", "id": "r_trk_col3", "type": "track",
                  "trackLine": "trk_col3", "target": {{"line": "trk_col3_target", "node": 0, "attr": "color"}}}},

                {{"op": "line.create", "id": "box", "closed": true,
                  "nodes": [{{"p": [0, 0, 2]}}, {{"p": [100, 0, 2]}}, {{"p": [100, 100, 2]}}, {{"p": [0, 100, 2]}}]}},
                {{"op": "line.create", "id": "trk_box", "tags": ["track"],
                  "nodes": [{{"p": [0], "v": [0, 100, 2]}}, {{"p": [{t1}], "v": [60, 140, 2]}}]}},
                {{"op": "relation.create", "id": "r_trk_box", "type": "track",
                  "trackLine": "trk_box", "target": {{"line": "box", "node": 3, "attr": "position"}}}},
                {{"op": "line.create", "id": "grp_member", "width": 4.0,
                  "nodes": [{{"p": [25, 30, 10]}}, {{"p": [55, 45, 14]}}]}},
                {{"op": "relation.create", "id": "r_group", "type": "group",
                  "box": "box", "members": ["grp_member"], "visible": true}},

                {{"op": "line.create", "id": "box_hid", "closed": true,
                  "nodes": [{{"p": [0, 0, 0]}}, {{"p": [10, 0, 0]}}, {{"p": [10, 10, 0]}}, {{"p": [0, 10, 0]}}]}},
                {{"op": "line.create", "id": "grp_hid", "nodes": [{{"p": [1, 1, 0]}}, {{"p": [5, 5, 0]}}]}},
                {{"op": "relation.create", "id": "r_group_hid", "type": "group",
                  "box": "box_hid", "members": ["grp_hid"], "visible": false}},

                {{"op": "line.create", "id": "w_blend", "tags": ["track"],
                  "nodes": [{{"p": [0], "v": 0.25}}, {{"p": [{t1}], "v": 0.75}}]}},
                {{"op": "line.create", "id": "blend_out", "nodes": [{{"p": [0, 0, 0]}}, {{"p": [1, 0, 0]}}]}}
            ]
        }}"#,
        t1 = t1,
        t_mid = t_mid,
        u1 = u1,
    );
    let mut doc = Document::default();
    command::apply_stream(&mut doc, &command::parse_stream(&stream).unwrap()).unwrap();
    let probs = validate::validate(&doc);
    assert!(probs.is_empty(), "valid D34 DAG must pass validation: {:?}", probs);

    let before_bytes = format::doc_to_bytes(&doc).unwrap();

    // Parity gate across 5 sample ticks (including t=0, t=T/2 zero-length bone, t=T anti-parallel flip)
    let sample_ticks = [0, t1 / 4, t1 / 2, t1 * 3 / 4, t1];
    for tick in sample_ticks {
        let eval_ref = eval::evaluate(&doc, tick).unwrap();
        let expr_out = evaluate_map_dag_via_expr(&doc, tick).unwrap();
        assert_eq!(eval_ref.len(), expr_out.len());
        for (er, ex) in eval_ref.iter().zip(expr_out.iter()) {
            assert_eq!(er.id, ex.id);
            assert_eq!(er.visible, ex.visible, "visibility mismatch on {} at tick {}", er.id, tick);
            assert!(
                (er.width - ex.width).abs() < 1e-12,
                "line width mismatch on {} at tick {}: {} vs {}",
                er.id,
                tick,
                er.width,
                ex.width
            );
            assert_eq!(er.nodes.len(), ex.nodes.len());
            for (k, (nr, nx)) in er.nodes.iter().zip(ex.nodes.iter()).enumerate() {
                assert!(
                    nr.p.sub(nx.p).len() < 1e-12,
                    "pos mismatch on {}[{}] at tick {}: {:?} vs {:?}",
                    er.id,
                    k,
                    tick,
                    nr.p,
                    nx.p
                );
                assert!(
                    (nr.width - nx.width).abs() < 1e-12,
                    "node width mismatch on {}[{}] at tick {}: {} vs {}",
                    er.id,
                    k,
                    tick,
                    nr.width,
                    nx.width
                );
                assert_eq!(nr.color, nx.color, "color mismatch on {}[{}] at tick {}", er.id, k, tick);
                assert_eq!(nr.fill, nx.fill, "fill mismatch on {}[{}] at tick {}", er.id, k, tick);
            }
        }
    }

    // 3. C1 custom MapProgram (D23 multi-source blend unified with built-in templates)
    let custom_prog = MapProgram {
        relation_id: "r_custom_blend".into(),
        template: MapTemplate::Custom,
        bindings: vec![ExprBinding {
            target: ExprTarget::Pos {
                line: "blend_out".into(),
                node: 0,
            },
            expr: PureExpr::VecAdd(
                Box::new(PureExpr::VecLerp {
                    a: Box::new(PureExpr::Read(ExprRead::Pos {
                        line: "share_dst".into(),
                        node: 0,
                    })),
                    b: Box::new(PureExpr::Read(ExprRead::Pos {
                        line: "osc_pos".into(),
                        node: 1,
                    })),
                    t: Box::new(PureExpr::SampleTrack {
                        line: "w_blend".into(),
                        u: Box::new(PureExpr::Tick),
                        kind: TrackSampleKind::Scalar,
                        fallback_alpha: None,
                    }),
                }),
                Box::new(PureExpr::Vec3(Vec3::new(1.0, 2.0, 3.0))),
            ),
        }],
    };
    assert!(custom_prog.is_capability_free());
    assert_eq!(
        custom_prog.read_lines(),
        vec!["osc_pos".to_string(), "share_dst".to_string(), "w_blend".to_string()]
    );
    assert_eq!(custom_prog.write_lines(), vec!["blend_out".to_string()]);

    let mid_tick = t1 / 2;
    let mut lines_a = evaluate_map_dag_via_expr(&doc, mid_tick).unwrap();
    let mut lines_b = evaluate_map_dag_via_expr(&doc, mid_tick).unwrap();
    let p_share = lines_a.iter().find(|l| l.id == "share_dst").unwrap().nodes[0].p;
    let p_osc = lines_a.iter().find(|l| l.id == "osc_pos").unwrap().nodes[1].p;
    let expected_blend = Vec3::lerp(p_share, p_osc, 0.5).add(Vec3::new(1.0, 2.0, 3.0));
    apply_map_program(&custom_prog, &doc, &mut lines_a, mid_tick).unwrap();
    apply_map_program(&custom_prog, &doc, &mut lines_b, mid_tick).unwrap();
    assert_eq!(lines_a, lines_b, "custom MapProgram must evaluate deterministically");
    let got_blend = lines_a.iter().find(|l| l.id == "blend_out").unwrap().nodes[0].p;
    assert!(got_blend.sub(expected_blend).len() < 1e-12);

    // 4. Query ECS assertions: relations (bodyKind/exprLowerable/mapTemplate), mapPrograms, and schema
    let mut cmp_doc = doc.clone();
    command::apply_stream(
        &mut cmp_doc,
        &command::parse_stream(
            r#"{
                "v": 1,
                "cmds": [
                    {"op": "line.create", "id": "con_line", "nodes": [{"p": [0, 0, 0]}, {"p": [50, 0, 0]}]},
                    {"op": "relation.create", "id": "r_solve", "type": "constraint", "line": "con_line", "pins": [{"u": 0}]},
                    {"op": "relation.create", "id": "r_fold", "type": "respond", "trigger": "con_line", "event": "tap",
                      "actions": [{"emit": {"kind": "audio.play", "payload": {"clip": "ok.wav"}}}]}
                ]
            }"#,
        )
        .unwrap(),
    )
    .unwrap();

    let q_rels = query::query_doc(&cmp_doc, &json::parse(r#"{"kind":"relations"}"#).unwrap()).unwrap();
    let rels = q_rels.get("relations").and_then(|v| v.as_arr()).unwrap();
    let find_rel = |id: &str| {
        rels.iter()
            .find(|r| r.get("id").and_then(|v| v.as_str()) == Some(id))
            .unwrap()
    };
    assert_eq!(find_rel("r_bind").get("bodyKind").and_then(|v| v.as_str()), Some("PureExpr"));
    assert_eq!(find_rel("r_bind").get("exprLowerable").and_then(|v| v.as_bool()), Some(true));
    assert_eq!(find_rel("r_bind").get("mapTemplate").and_then(|v| v.as_str()), Some("bind"));
    assert_eq!(find_rel("r_share").get("mapTemplate").and_then(|v| v.as_str()), Some("share"));
    assert_eq!(find_rel("r_trk_skel").get("mapTemplate").and_then(|v| v.as_str()), Some("track"));
    assert_eq!(find_rel("r_grad_fill").get("mapTemplate").and_then(|v| v.as_str()), Some("gradient"));
    assert_eq!(find_rel("r_osc_pos").get("mapTemplate").and_then(|v| v.as_str()), Some("oscillate"));

    assert_eq!(find_rel("r_group").get("bodyKind").and_then(|v| v.as_str()), Some("RenderTree"));
    assert_eq!(find_rel("r_group").get("exprLowerable").and_then(|v| v.as_bool()), Some(false));
    assert!(find_rel("r_group").get("mapTemplate").is_none());

    assert_eq!(find_rel("r_solve").get("bodyKind").and_then(|v| v.as_str()), Some("IterativeProjection"));
    assert_eq!(find_rel("r_solve").get("exprLowerable").and_then(|v| v.as_bool()), Some(false));
    assert!(find_rel("r_solve").get("mapTemplate").is_none());

    assert_eq!(find_rel("r_fold").get("bodyKind").and_then(|v| v.as_str()), Some("CausalStep"));
    assert_eq!(find_rel("r_fold").get("exprLowerable").and_then(|v| v.as_bool()), Some(false));
    assert!(find_rel("r_fold").get("mapTemplate").is_none());

    let q_progs = query::query_doc(&doc, &json::parse(r#"{"kind":"mapPrograms"}"#).unwrap()).unwrap();
    let progs = q_progs.get("mapPrograms").and_then(|v| v.as_arr()).unwrap();
    let seen_templates: std::collections::BTreeSet<&str> = progs
        .iter()
        .filter_map(|p| p.get("template").and_then(|v| v.as_str()))
        .collect();
    for expected_tmpl in ["bind", "share", "track", "gradient", "oscillate", "transformBox"] {
        assert!(
            seen_templates.contains(expected_tmpl),
            "query(kind='mapPrograms') missing lowered template '{}', got {:?}",
            expected_tmpl,
            seen_templates
        );
    }
    for p in progs {
        assert_eq!(p.get("capabilityFree").and_then(|v| v.as_bool()), Some(true));
        assert!(p.get("nodeCount").and_then(|v| v.as_i64()).unwrap_or(0) > 0);
        assert!(!p.get("bindings").and_then(|v| v.as_arr()).unwrap().is_empty());
        assert!(p.get("readLines").and_then(|v| v.as_arr()).is_some());
        assert!(!p.get("writeLines").and_then(|v| v.as_arr()).unwrap().is_empty());
    }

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
    let ast_entry = schema
        .iter()
        .find(|e| e.get("id").and_then(|v| v.as_str()) == Some("mo2d/ast/PureExpr"))
        .expect("D34 virtual schema must expose mo2d/ast/PureExpr");
    assert_eq!(ast_entry.get("role").and_then(|v| v.as_str()), Some("ast"));
    assert_eq!(ast_entry.get("readOnly").and_then(|v| v.as_bool()), Some(true));
    assert_eq!(ast_entry.get("virtual").and_then(|v| v.as_bool()), Some(true));

    let map_entry = schema
        .iter()
        .find(|e| e.get("id").and_then(|v| v.as_str()) == Some("mo2d/operator/Map"))
        .unwrap();
    assert_eq!(map_entry.get("bodyKind").and_then(|v| v.as_str()), Some("PureExpr"));
    let map_doc = map_entry.get("doc").and_then(|v| v.as_str()).unwrap();
    assert!(map_doc.contains("Pure Expr AST") && map_doc.contains("template") && !map_doc.contains("derive"));

    // 5. Wire invariance check
    let after_bytes = format::doc_to_bytes(&doc).unwrap();
    assert_eq!(before_bytes, after_bytes);
    let after_text = String::from_utf8(after_bytes).unwrap();
    assert!(!after_text.contains("PureExpr") && !after_text.contains("MapProgram"));
}


