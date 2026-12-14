// SPDX-License-Identifier: MIT OR Apache-2.0
//! Slice 1 acceptance gate:
//! 1. Read-only Query ECS Step 1 (`query::query_doc` & MCP `tool_query`):
//!    - queries lines (with D18 `u: i64` knot coordinates), relations (with D15
//!      category/primitive mapping), styles, events, and live evaluated `tick` state
//!    - D19 virtual read-only `mo2d/*` static schema view (zero runtime bootstrap,
//!      zero persisted metadata)
//!    - strictly read-only: document bytes are byte-identical before & after query
//! 2. Explicit `lens_mask` render signature (`Frame = Render(doc, tick, camera, lens_mask)`, D17):
//!    - `LensMask::None` is 100% byte-identical to `eval::evaluate` + `render_with_assets`
//!    - `LensMask::Inspect(...)` projects deterministic 0D ports & directed wires
//!      without mutating `Document` or polluting `LensMask::None` exports
//! 3. End-to-end MCP read–modify–view loop (`apply` → `query` → `screenshot` with `lensMask`).

use mo2d::assets::AssetStore;
use mo2d::eval;
use mo2d::format;
use mo2d::json;
use mo2d::mcp::McpSession;
use mo2d::model::KNOT_U_STEP;
use mo2d::render::{render_doc_frame, render_with_assets, Camera, InspectLenses, LensMask, RenderOpts};
use mo2d::sha::sha256_hex;

#[test]
fn slice1_query_read_only_and_virtual_static_schema() {
    let dir = std::env::temp_dir().join("mo2d_gate_slice1_query");
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    let doc_path = dir.join("scene.mo2d");

    let mut session = McpSession::new(&doc_path, true).unwrap();
    let apply_args = json::parse(
        r#"{
            "v": 1,
            "cmds": [
                {"op": "line.create", "id": "arm", "nodes": [{"p": [100, 100, 0]}, {"p": [220, 100, 0]}], "tags": ["bone"]},
                {"op": "line.create", "id": "body", "nodes": [{"p": [100, 140, 0]}, {"p": [220, 140, 0]}]},
                {"op": "relation.create", "id": "r_bind", "type": "bind", "target": "body", "skeleton": "arm"}
            ]
        }"#,
    )
    .unwrap();
    session.tool_apply(&apply_args).unwrap();

    let before_bytes = format::doc_to_bytes(&session.doc).unwrap();

    // 1. Query lines filtered by tag + live tick evaluation
    let q_lines = session
        .tool_query(&json::parse(r#"{"kind":"lines","tag":"bone","tick":0}"#).unwrap())
        .unwrap();
    let lines = q_lines.get("lines").and_then(|v| v.as_arr()).unwrap();
    assert_eq!(lines.len(), 1);
    assert_eq!(lines[0].get("id").and_then(|v| v.as_str()), Some("arm"));
    let knots = lines[0].get("knots").and_then(|v| v.as_arr()).unwrap();
    assert_eq!(knots.len(), 2);
    assert_eq!(knots[0].get("u").and_then(|v| v.as_i64()), Some(0));
    assert_eq!(knots[1].get("u").and_then(|v| v.as_i64()), Some(KNOT_U_STEP));
    assert!(knots[0].get("evaluated").is_some(), "tick query must attach live evaluated state");

    // 2. Query relations with D15/D23 primitive classification (bind is closed-form Map)
    let q_rels = session
        .tool_query(&json::parse(r#"{"kind":"relations"}"#).unwrap())
        .unwrap();
    let rels = q_rels.get("relations").and_then(|v| v.as_arr()).unwrap();
    assert_eq!(rels.len(), 1);
    assert_eq!(rels[0].get("d15Primitive").and_then(|v| v.as_str()), Some("Map"));

    // 3. Query D19 virtual static schema view under namespace "mo2d"
    let q_schema = session
        .tool_query(&json::parse(r#"{"namespace":"mo2d"}"#).unwrap())
        .unwrap();
    let schema = q_schema.get("schema").and_then(|v| v.as_arr()).unwrap();
    assert!(
        schema.iter().any(|e| e.get("id").and_then(|v| v.as_str()) == Some("mo2d/component/LineCore")
            && e.get("virtual").and_then(|v| v.as_bool()) == Some(true)
            && e.get("readOnly").and_then(|v| v.as_bool()) == Some(true)),
        "D19 virtual static schema must expose read-only mo2d/component/LineCore"
    );
    assert!(
        schema.iter().any(|e| e.get("id").and_then(|v| v.as_str()) == Some("mo2d/operator/Fold")),
        "D19 virtual static schema must expose mo2d/operator/Fold"
    );

    // 4. Strictly read-only: document bytes unchanged and contain zero mo2d/* metadata
    let after_bytes = format::doc_to_bytes(&session.doc).unwrap();
    assert_eq!(before_bytes, after_bytes, "query must never mutate the document");
    let doc_text = std::str::from_utf8(&after_bytes).unwrap();
    assert!(!doc_text.contains("mo2d/component/"), "virtual static schema must never persist into .mo2d");

    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn slice1_explicit_lens_mask_purity_and_parity() {
    let dir = std::env::temp_dir().join("mo2d_gate_slice1_lens");
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    let doc_path = dir.join("lens.mo2d");

    let mut session = McpSession::new(&doc_path, false).unwrap();
    session
        .tool_apply(
            &json::parse(
                r#"{
                    "v": 1,
                    "cmds": [
                        {"op": "line.create", "id": "l1", "nodes": [{"p": [60, 80, 0]}, {"p": [180, 80, 0]}]},
                        {"op": "line.create", "id": "l2", "nodes": [{"p": [60, 140, 0]}, {"p": [180, 140, 0]}]},
                        {"op": "relation.create", "id": "r1", "type": "bind", "target": "l2", "skeleton": "l1"}
                    ]
                }"#,
            )
            .unwrap(),
        )
        .unwrap();

    let before_bytes = format::doc_to_bytes(&session.doc).unwrap();
    let opts = RenderOpts { width: 240, height: 200, camera: Camera::Ortho2d, samples: 1 };
    let mut assets = AssetStore::new();

    // 1. LensMask::None must be 100% byte-identical to the legacy oracle path
    let eval_lines = eval::evaluate(&session.doc, 0).unwrap();
    let legacy_img = render_with_assets(
        &eval_lines,
        session.doc.root.width as f64,
        session.doc.root.height as f64,
        &opts,
        &mut assets,
    );
    let clean_img = render_doc_frame(&session.doc, 0, &opts, &LensMask::None, &mut assets).unwrap();
    assert_eq!(legacy_img.px, clean_img.px, "LensMask::None must be byte-identical to clean render");

    // 2. LensMask::Inspect projects deterministic overlays without mutating Document
    let inspect_a = render_doc_frame(
        &session.doc,
        0,
        &opts,
        &LensMask::Inspect(InspectLenses::all()),
        &mut assets,
    )
    .unwrap();
    let inspect_b = render_doc_frame(
        &session.doc,
        0,
        &opts,
        &LensMask::Inspect(InspectLenses::all()),
        &mut assets,
    )
    .unwrap();
    assert_eq!(inspect_a.px, inspect_b.px, "LensMask::Inspect must be byte-deterministic");
    assert_ne!(clean_img.px, inspect_a.px, "LensMask::Inspect must visibly project ports/wires");

    // 3. Re-rendering with LensMask::None after Inspect stays 100% clean (zero hidden session state)
    let clean_after = render_doc_frame(&session.doc, 0, &opts, &LensMask::None, &mut assets).unwrap();
    assert_eq!(clean_img.px, clean_after.px, "zero hidden session state after Inspect render");
    assert_eq!(before_bytes, format::doc_to_bytes(&session.doc).unwrap());

    // 4. MCP screenshot honors lensMask ("none" vs "all")
    let out_none = session
        .tool_screenshot(&json::parse(r#"{"tick":0,"width":240,"height":200,"lensMask":"none"}"#).unwrap(), &dir)
        .unwrap();
    let out_all = session
        .tool_screenshot(&json::parse(r#"{"tick":0,"width":240,"height":200,"lensMask":"all"}"#).unwrap(), &dir)
        .unwrap();
    assert_ne!(
        out_none.get("sha256").and_then(|v| v.as_str()),
        out_all.get("sha256").and_then(|v| v.as_str()),
        "MCP screenshot lensMask='all' must differ from clean lensMask='none'"
    );
    let _ = sha256_hex(&clean_img.px);

    let _ = std::fs::remove_dir_all(&dir);
}
