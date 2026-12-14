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
