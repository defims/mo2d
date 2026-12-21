// SPDX-License-Identifier: MIT OR Apache-2.0
//! Slice 2 acceptance gate (D12 + D16 orthogonal `RenderBind` + pure `LineCore`):
//! 1. One pure-geometry curve (`strokeOn=false, fillOn=false`) referenced by N
//!    independent `RenderBind` shapes with different paint, 1D `Map` width
//!    profiles, oriented `(fromU, toU, dir)` slices, and `zOrder` stacking.
//! 2. Reversible `shape.create` / `shape.set` / `shape.delete` undo round-trip
//!    byte-equality + `.mo2d` format serialization round-trip.
//! 3. Deterministic v1 → D12/D16 migration (`format::migrate_v1_lines_to_render_binds`)
//!    producing pixel-identical renders while stripping paint & node fallback off
//!    the underlying `LineCore`.

use mo2d::assets::AssetStore;
use mo2d::command;
use mo2d::eval;
use mo2d::format;
use mo2d::json;
use mo2d::model::{Document, KNOT_U_STEP};
use mo2d::query;
use mo2d::render::{render_doc_frame, Camera, LensMask, RenderOpts};
use mo2d::validate;

#[test]
fn slice2_one_curve_n_shapes_zorder_and_undo_roundtrip() {
    let mut doc = Document::default();
    doc.root.width = 200;
    doc.root.height = 160;

    let stream = format!(
        r#"{{
            "v": 1,
            "cmds": [
                {{"op": "line.create", "id": "c1", "closed": true, "strokeOn": false, "fillOn": false,
                  "nodes": [{{"p": [40, 40, 0]}}, {{"p": [160, 40, 0]}}, {{"p": [160, 120, 0]}}, {{"p": [40, 120, 0]}}]}},
                {{"op": "shape.create", "id": "sh_red", "curve": "c1", "strokeOn": false, "fillOn": true,
                  "fillColor": [220, 40, 40, 255], "zOrder": 10}},
                {{"op": "shape.create", "id": "sh_blue", "curve": "c1", "strokeOn": false, "fillOn": true,
                  "fillColor": [30, 90, 230, 255], "zOrder": 5}},
                {{"op": "shape.create", "id": "sh_trim", "curve": "c1", "fromU": 0, "toU": {}, "dir": 1,
                  "strokeOn": true, "fillOn": false, "width": 6.0, "strokeColor": [20, 200, 60, 255], "zOrder": 20}}
            ]
        }}"#,
        KNOT_U_STEP
    );
    let cmds = command::parse_stream(&stream).unwrap();
    let effects = command::apply_stream(&mut doc, &cmds).unwrap();
    assert!(validate::validate(&doc).is_empty());

    // Query exposes all 3 RenderBind shapes
    let q = query::query_doc(&doc, &json::parse(r#"{"kind":"shapes"}"#).unwrap()).unwrap();
    assert_eq!(q.get("shapes").and_then(|v| v.as_arr()).unwrap().len(), 3);

    // Evaluation sorts shapes by zOrder: sh_blue (5) < sh_red (10) < sh_trim (20)
    let eval_lines = eval::evaluate(&doc, 0).unwrap();
    let shape_ids: Vec<&str> = eval_lines
        .iter()
        .filter(|l| l.tags.iter().any(|t| t == "shape"))
        .map(|l| l.id.as_str())
        .collect();
    assert_eq!(shape_ids, vec!["sh_blue", "sh_red", "sh_trim"]);

    // Render: sh_red (zOrder=10) paints over sh_blue (zOrder=5) at center (100, 80)
    let opts = RenderOpts { width: 200, height: 160, camera: Camera::Ortho2d, samples: 1 };
    let mut assets = AssetStore::new();
    let img_red_top = render_doc_frame(&doc, 0, &opts, &LensMask::None, &mut assets).unwrap();
    let center_idx = ((80 * 200 + 100) * 4) as usize;
    assert_eq!(&img_red_top.px[center_idx..center_idx + 4], &[220, 40, 40, 255]);

    // Raise sh_blue zOrder above sh_red -> center turns blue; undo restores red & exact bytes!
    let before_set = format::doc_to_bytes(&doc).unwrap();
    let set_cmd = command::parse_stream(r#"{"v":1,"cmds":[{"op":"shape.set","id":"sh_blue","zOrder":15}]}"#).unwrap();
    let set_eff = command::apply_stream(&mut doc, &set_cmd).unwrap();
    let img_blue_top = render_doc_frame(&doc, 0, &opts, &LensMask::None, &mut assets).unwrap();
    assert_eq!(&img_blue_top.px[center_idx..center_idx + 4], &[30, 90, 230, 255]);

    // Format round-trip preserves shapes losslessly
    let serialized = String::from_utf8(format::doc_to_bytes(&doc).unwrap()).unwrap();
    let reparsed = format::parse_doc(&serialized).unwrap();
    assert_eq!(format::doc_to_bytes(&doc).unwrap(), format::doc_to_bytes(&reparsed).unwrap());

    // Undo shape.set -> byte-identical to before_set
    command::apply(&mut doc, &set_eff[0].inverse).unwrap();
    assert_eq!(before_set, format::doc_to_bytes(&doc).unwrap());

    // Undo all initial commands in reverse -> empty document
    for eff in effects.iter().rev() {
        command::apply(&mut doc, &eff.inverse).unwrap();
    }
    assert!(doc.lines.is_empty());
    assert!(doc.shapes.is_empty());
}

#[test]
fn slice2_v1_migration_preserves_pixels_and_strips_line_paint() {
    let mut doc = Document::default();
    doc.root.width = 160;
    doc.root.height = 120;
    let cmds = command::parse_stream(
        r#"{
            "v": 1,
            "cmds": [
                {"op": "line.create", "id": "box1", "closed": true, "strokeOn": true, "fillOn": true,
                 "width": 4.0, "color": [20, 20, 20, 255], "fillColor": [240, 180, 50, 255],
                 "nodes": [{"p": [30, 30, 0]}, {"p": [130, 30, 0]}, {"p": [130, 90, 0]}, {"p": [30, 90, 0]}]}
            ]
        }"#,
    )
    .unwrap();
    command::apply_stream(&mut doc, &cmds).unwrap();

    let opts = RenderOpts { width: 160, height: 120, camera: Camera::Ortho2d, samples: 1 };
    let mut assets = AssetStore::new();
    let before_img = render_doc_frame(&doc, 0, &opts, &LensMask::None, &mut assets).unwrap();

    // Migrate v1 painted line -> pure LineCore + orthogonal RenderBind
    let migrated = format::migrate_v1_lines_to_render_binds(&mut doc);
    assert_eq!(migrated, 1);
    assert!(validate::validate(&doc).is_empty());
    assert!(!doc.lines[0].stroke_on && !doc.lines[0].fill_on, "LineCore must carry zero paint after migration");
    assert_eq!(doc.shapes.len(), 1);
    assert_eq!(doc.shapes[0].id, "shape/box1");

    let after_img = render_doc_frame(&doc, 0, &opts, &LensMask::None, &mut assets).unwrap();
    assert_eq!(before_img.px, after_img.px, "v1 -> D12/D16 migration must be pixel-identical");
}

#[test]
fn slice2_d27_shared_paint_ref_live_update_and_asset_ref_routing() {
    use mo2d::inval::DepIndex;
    use mo2d::model::{AssetKind, AssetRef, FillSource, Relation, RelationKind, RespondAction};
    use std::collections::BTreeSet;

    let mut doc = Document::default();
    doc.root.width = 200;
    doc.root.height = 100;

    let init_cmds = command::parse_stream(
        r#"{
            "v": 1,
            "cmds": [
                {"op": "line.create", "id": "c1", "closed": true, "strokeOn": false, "fillOn": false,
                  "nodes": [{"p": [20, 20, 0]}, {"p": [90, 20, 0]}, {"p": [90, 80, 0]}, {"p": [20, 80, 0]}]},
                {"op": "line.create", "id": "c2", "closed": true, "strokeOn": false, "fillOn": false,
                  "nodes": [{"p": [110, 20, 0]}, {"p": [180, 20, 0]}, {"p": [180, 80, 0]}, {"p": [110, 80, 0]}]},
                {"op": "style.create", "id": "p_brand", "fillOn": true, "strokeOn": false,
                  "fillColor": [200, 40, 40, 255]},
                {"op": "shape.create", "id": "sh_a", "curve": "c1", "paintRef": "p_brand", "zOrder": 10},
                {"op": "shape.create", "id": "sh_b", "curve": "c2", "paintRef": "p_brand", "zOrder": 10},
                {"op": "shape.create", "id": "sh_inline", "curve": "c1", "strokeOn": false, "fillOn": true,
                  "fillColor": [10, 10, 10, 255], "zOrder": 1}
            ]
        }"#,
    )
    .unwrap();
    command::apply_stream(&mut doc, &init_cmds).unwrap();
    assert!(validate::validate(&doc).is_empty());

    // Zero v1 wire drift: shape without paintRef omits "paintRef" from serialized JSON.
    let q_inline = query::query_doc(&doc, &json::parse(r#"{"kind":"shapes","id":"sh_inline"}"#).unwrap()).unwrap();
    let inline_val = &q_inline.get("shapes").and_then(|v| v.as_arr()).unwrap()[0];
    assert!(inline_val.get("paintRef").is_none(), "omits paintRef when None");
    assert_eq!(doc.shape("sh_a").unwrap().paint_entity_id(), "p_brand");
    assert_eq!(doc.shape("sh_inline").unwrap().paint_entity_id(), "sh_inline");
    assert_eq!(
        doc.paint_component(doc.shape("sh_a").unwrap().paint_entity_id())
            .unwrap()
            .fill,
        Some(FillSource::Solid([200, 40, 40, 255]))
    );
    assert_eq!(
        doc.paint_component(doc.shape("sh_inline").unwrap().paint_entity_id())
            .unwrap()
            .fill,
        Some(FillSource::Solid([10, 10, 10, 255]))
    );

    // Validator rejects dangling paintRef
    let mut bad_doc = doc.clone();
    bad_doc.shape_mut("sh_a").unwrap().paint_ref = Some("missing_paint".into());
    assert!(!validate::validate(&bad_doc).is_empty(), "dangling paintRef must fail validate");

    // DepIndex propagates p_brand edits to both bound RenderBind leaves
    let dep = DepIndex::build(&doc);
    let dirty = dep.affected(&doc, &["p_brand".to_string()]);
    assert_eq!(
        dirty,
        BTreeSet::from([
            "p_brand".to_string(),
            "sh_a".to_string(),
            "sh_b".to_string(),
        ])
    );

    let opts = RenderOpts { width: 200, height: 100, camera: Camera::Ortho2d, samples: 1 };
    let mut assets = AssetStore::new();
    let img_before = render_doc_frame(&doc, 0, &opts, &LensMask::None, &mut assets).unwrap();
    let px_a = ((50 * 200 + 55) * 4) as usize;
    let px_b = ((50 * 200 + 145) * 4) as usize;
    assert_eq!(&img_before.px[px_a..px_a + 4], &[200, 40, 40, 255]);
    assert_eq!(&img_before.px[px_b..px_b + 4], &[200, 40, 40, 255]);

    // Live shared Paint update via style.set without touching sh_a/sh_b or calling style.apply
    let before_set_bytes = format::doc_to_bytes(&doc).unwrap();
    let set_cmds = command::parse_stream(
        r#"{"v": 1, "cmds": [{"op": "style.set", "id": "p_brand", "fillColor": [30, 180, 90, 255]}]}"#,
    )
    .unwrap();
    let set_eff = command::apply_stream(&mut doc, &set_cmds).unwrap();
    let img_after = render_doc_frame(&doc, 0, &opts, &LensMask::None, &mut assets).unwrap();
    assert_eq!(&img_after.px[px_a..px_a + 4], &[30, 180, 90, 255]);
    assert_eq!(&img_after.px[px_b..px_b + 4], &[30, 180, 90, 255]);

    // .mo2d serialization roundtrip preserves paintRef losslessly
    let rt_text = String::from_utf8(format::doc_to_bytes(&doc).unwrap()).unwrap();
    let rt_doc = format::parse_doc(&rt_text).unwrap();
    assert_eq!(rt_doc.shape("sh_a").unwrap().paint_ref.as_deref(), Some("p_brand"));
    assert_eq!(format::doc_to_bytes(&doc).unwrap(), format::doc_to_bytes(&rt_doc).unwrap());

    // Undo style.set restores exact bytes and original pixels
    command::apply(&mut doc, &set_eff[0].inverse).unwrap();
    assert_eq!(before_set_bytes, format::doc_to_bytes(&doc).unwrap());
    let img_restored = render_doc_frame(&doc, 0, &opts, &LensMask::None, &mut assets).unwrap();
    assert_eq!(img_before.px, img_restored.px);

    // Cut 1: AssetRef boundary & mathematical kind routing
    let tex_cmds = command::parse_stream(
        r#"{"v": 1, "cmds": [{"op": "shape.create", "id": "sh_tex", "curve": "c1", "strokeOn": false, "fillOn": true, "texture": "assets/tex.png", "zOrder": 0}]}"#,
    )
    .unwrap();
    command::apply_stream(&mut doc, &tex_cmds).unwrap();
    assert_eq!(
        doc.shape("sh_tex").unwrap().inline_paint().fill,
        Some(FillSource::Media(AssetRef::new("assets/tex.png", AssetKind::Bitmap)))
    );
    assert_eq!(AssetKind::from_uri_hint("fonts/NotoSans.ttf"), AssetKind::Font);
    assert_eq!(AssetKind::from_uri_hint("clips/intro.mp4"), AssetKind::Video);
    assert_eq!(AssetKind::Bitmap.primary_consumer(), "Paint");
    assert_eq!(AssetKind::Video.primary_consumer(), "Paint");
    assert_eq!(AssetKind::Font.primary_consumer(), "Gen");
    assert_eq!(AssetKind::Audio.primary_consumer(), "Fold");

    let mut audio_rel = Relation::new_bind("r_sfx", "c1", "c1");
    audio_rel.kind = RelationKind::Respond;
    audio_rel.resp_trigger = "c1".to_string();
    let mut fx_payload = json::Value::obj();
    fx_payload.set("clip", json::Value::Str("audio/click.wav".into()));
    audio_rel.resp_actions.push(RespondAction::EmitEffect {
        kind: "audio.play".into(),
        payload: fx_payload,
    });
    doc.relations.push(audio_rel);

    let q_assets = query::query_doc(&doc, &json::parse(r#"{"kind":"assets"}"#).unwrap()).unwrap();
    let assets_arr = q_assets.get("assets").and_then(|v| v.as_arr()).unwrap();
    assert!(assets_arr.iter().any(|item| {
        item.get("uri").and_then(|v| v.as_str()) == Some("assets/tex.png")
            && item.get("kind").and_then(|v| v.as_str()) == Some("bitmap")
    }));
    assert!(assets_arr.iter().any(|item| {
        item.get("uri").and_then(|v| v.as_str()) == Some("audio/click.wav")
            && item.get("kind").and_then(|v| v.as_str()) == Some("audio")
    }));
    let evaluated = eval::evaluate(&doc, 0).unwrap();
    assert!(
        evaluated.iter().all(|l| l.texture.as_deref() != Some("audio/click.wav")),
        "Audio AssetRef must stay outside RenderNode / Render Tree"
    );

    let q_schema = query::query_doc(&doc, &json::parse(r#"{"namespace":"mo2d","kind":"schema"}"#).unwrap()).unwrap();
    let schema = q_schema.get("schema").and_then(|v| v.as_arr()).unwrap();
    let asset_boundary = schema
        .iter()
        .find(|e| e.get("id").and_then(|v| v.as_str()) == Some("mo2d/boundary/AssetRef"))
        .expect("D19 virtual static schema must expose mo2d/boundary/AssetRef");
    let asset_doc = asset_boundary.get("doc").and_then(|v| v.as_str()).unwrap();
    assert!(asset_doc.contains("Gen"), "Font must route to Gen under D31");
    assert!(!asset_doc.contains("Map.derive"), "Map.derive retired under D31");
    let component_ids: Vec<&str> = schema
        .iter()
        .filter(|e| e.get("role").and_then(|v| v.as_str()) == Some("component"))
        .filter_map(|e| e.get("id").and_then(|v| v.as_str()))
        .collect();
    assert_eq!(
        component_ids,
        vec![
            "mo2d/component/LineCore",
            "mo2d/component/RenderNode",
            "mo2d/component/Paint",
        ]
    );
    let rn = schema
        .iter()
        .find(|e| e.get("id").and_then(|v| v.as_str()) == Some("mo2d/component/RenderNode"))
        .unwrap();
    let rn_doc = rn.get("doc").and_then(|v| v.as_str()).unwrap();
    assert!(rn_doc.contains("D30"));
    assert!(!rn_doc.contains("Paint | EntityRef<Paint>"));
}


#[test]
fn slice2_d28_zero_bare_line_implicit_shape_and_l4_tx() {
    let mut doc = Document::default();
    doc.root.width = 100;
    doc.root.height = 100;
    let bare = r#"{"v":1,"cmds":[{"op":"line.create","id":"b","nodes":[{"p":[10,50,0]},{"p":[90,50,0]}]}]}"#;
    command::apply_stream(&mut doc, &command::parse_stream(bare).unwrap()).unwrap();
    // Strict kernel: bare LineCore paints nothing.
    let strict = eval::evaluate_doc_frame_strict(&doc, 0).unwrap();
    assert!(strict.lines.iter().all(|l| !l.stroke_on && !l.fill_on));
    let opts = RenderOpts { width: 100, height: 100, camera: Camera::Ortho2d, samples: 1 };
    let mut assets = AssetStore::new();
    let blank = render_doc_frame(&Document { root: doc.root.clone(), ..Document::default() }, 0, &opts, &LensMask::None, &mut assets).unwrap();
    let strict_img = mo2d::render::render_doc_frame_strict(&doc, 0, &opts, &LensMask::None, &mut assets).unwrap();
    assert_eq!(strict_img.px, blank.px, "strict: bare line paints nothing");
    let legacy_img = render_doc_frame(&doc, 0, &opts, &LensMask::None, &mut assets).unwrap();
    assert_ne!(legacy_img.px, blank.px);
    // Legacy v1 still auto-strokes.
    let legacy = eval::evaluate_doc_frame(&doc, 0).unwrap();
    assert!(legacy.lines.iter().any(|l| l.stroke_on));

    // L4 atomic tx: line + RenderNode, visible under strict policy, one undo.
    let before = format::doc_to_bytes(&doc).unwrap();
    let tx = r#"{"v":1,"cmds":[{"op":"tx","intent":"draw","cmds":[
        {"op":"line.create","id":"c","strokeOn":false,"fillOn":false,"nodes":[{"p":[10,10,0]},{"p":[90,10,0]}]},
        {"op":"shape.create","id":"s","curve":"c","strokeOn":true,"width":4.0}]}]}"#;
    let effects = command::apply_stream(&mut doc, &command::parse_stream(tx).unwrap()).unwrap();
    let strict = eval::evaluate_doc_frame_strict(&doc, 0).unwrap();
    assert!(strict.lines.iter().any(|l| l.id == "s" && l.stroke_on));
    let tx_img = mo2d::render::render_doc_frame_strict(&doc, 0, &opts, &LensMask::None, &mut assets).unwrap();
    assert_ne!(tx_img.px, blank.px);
    // Single-step undo of the whole tx.
    let mut undone = doc.clone();
    command::apply(&mut undone, &effects[0].inverse).unwrap();
    assert_eq!(format::doc_to_bytes(&undone).unwrap(), before);
    assert!(undone.shapes.is_empty());
    // Atomic rollback on failure.
    let bad = r#"{"v":1,"cmds":[{"op":"tx","cmds":[
        {"op":"line.create","id":"z","nodes":[{"p":[0,0,0]},{"p":[1,1,0]}]},
        {"op":"shape.create","id":"s2","curve":"missing"}]}]}"#;
    let snap = format::doc_to_bytes(&doc).unwrap();
    assert!(command::apply_stream(&mut doc, &command::parse_stream(bad).unwrap()).is_err());
    assert_eq!(format::doc_to_bytes(&doc).unwrap(), snap);
}

#[test]
fn slice2_d30_unified_render_node_and_ecs_paint_composition() {
    use mo2d::model::FillSource;

    let mut doc = Document::default();
    doc.root.width = 200;
    doc.root.height = 160;

    let cmds = command::parse_stream(
        r#"{
            "v": 1,
            "cmds": [
                {"op": "line.create", "id": "box", "closed": true, "strokeOn": false, "fillOn": false,
                  "nodes": [{"p": [0, 0, 0]}, {"p": [200, 0, 0]}, {"p": [200, 160, 0]}, {"p": [0, 160, 0]}]},
                {"op": "line.create", "id": "c1", "closed": true, "strokeOn": false, "fillOn": false,
                  "nodes": [{"p": [20, 20, 0]}, {"p": [90, 20, 0]}, {"p": [90, 80, 0]}, {"p": [20, 80, 0]}]},
                {"op": "line.create", "id": "c2", "closed": true, "strokeOn": false, "fillOn": false,
                  "nodes": [{"p": [110, 20, 0]}, {"p": [180, 20, 0]}, {"p": [180, 80, 0]}, {"p": [110, 80, 0]}]},
                {"op": "relation.create", "id": "g_root", "type": "group", "box": "box", "members": ["c1", "c2"]},
                {"op": "style.create", "id": "p_brand", "fillOn": true, "strokeOn": false,
                  "fillColor": [210, 50, 50, 255]},
                {"op": "shape.create", "id": "sh_inline", "curve": "c1", "strokeOn": false, "fillOn": true,
                  "fillColor": [20, 40, 200, 255], "zOrder": 1},
                {"op": "shape.create", "id": "sh_shared", "curve": "c2", "paintRef": "p_brand", "zOrder": 2}
            ]
        }"#,
    )
    .unwrap();
    command::apply_stream(&mut doc, &cmds).unwrap();
    assert!(validate::validate(&doc).is_empty());

    // 1. Unified RenderNode projection covers both scope (Group) and drawable leaves (RenderBind)
    let nodes = doc.render_nodes();
    assert_eq!(nodes.len(), 3);

    let scope = nodes.iter().find(|n| n.id == "g_root").unwrap();
    assert!(scope.is_scope() && !scope.is_drawable());
    assert_eq!(scope.children, vec!["c1".to_string(), "c2".to_string()]);
    assert!(doc.paint_component(scope.effective_paint_entity()).is_none());

    let inline = nodes.iter().find(|n| n.id == "sh_inline").unwrap();
    assert!(!inline.is_scope() && inline.is_drawable());
    assert_eq!(inline.effective_paint_entity(), "sh_inline");
    assert_eq!(
        doc.paint_component(inline.effective_paint_entity()).unwrap().fill,
        Some(FillSource::Solid([20, 40, 200, 255]))
    );

    let shared = nodes.iter().find(|n| n.id == "sh_shared").unwrap();
    assert!(!shared.is_scope() && shared.is_drawable());
    assert_eq!(shared.effective_paint_entity(), "p_brand");
    assert_eq!(
        doc.paint_component(shared.effective_paint_entity()).unwrap().fill,
        Some(FillSource::Solid([210, 50, 50, 255]))
    );

    // 2. Read-only Query ECS kind="renderNodes" exposes all 3 RenderNodes without mutating bytes
    let before = format::doc_to_bytes(&doc).unwrap();
    let q_rn = query::query_doc(&doc, &json::parse(r#"{"kind":"renderNodes"}"#).unwrap()).unwrap();
    let rn_arr = q_rn.get("renderNodes").and_then(|v| v.as_arr()).unwrap();
    assert_eq!(rn_arr.len(), 3);
    let q_shared = rn_arr
        .iter()
        .find(|n| n.get("id").and_then(|v| v.as_str()) == Some("sh_shared"))
        .unwrap();
    assert_eq!(q_shared.get("paintEntity").and_then(|v| v.as_str()), Some("p_brand"));
    assert_eq!(q_shared.get("paintRef").and_then(|v| v.as_str()), Some("p_brand"));
    assert_eq!(before, format::doc_to_bytes(&doc).unwrap());

    // 3. Static virtual schema reports exactly 3 orthogonal core components
    let q_schema = query::query_doc(&doc, &json::parse(r#"{"namespace":"mo2d","kind":"schema"}"#).unwrap()).unwrap();
    let schema = q_schema.get("schema").and_then(|v| v.as_arr()).unwrap();
    let component_ids: Vec<&str> = schema
        .iter()
        .filter(|e| e.get("role").and_then(|v| v.as_str()) == Some("component"))
        .filter_map(|e| e.get("id").and_then(|v| v.as_str()))
        .collect();
    assert_eq!(
        component_ids,
        vec![
            "mo2d/component/LineCore",
            "mo2d/component/RenderNode",
            "mo2d/component/Paint",
        ]
    );
}
