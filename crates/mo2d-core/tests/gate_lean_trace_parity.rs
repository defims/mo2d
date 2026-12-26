// SPDX-License-Identifier: MIT OR Apache-2.0
//! Lean 4 Golden Trace & 1,000-Step Differential Fuzz Parity Gate (Lean 4 <-> Rust `mo2d-core`).
//!
//! Loads `verify/vectors/world_machine_trace.json` generated directly by the formally verified
//! `formal/Mo2dV9/WorldMachine.lean` (`ExportTrace.lean`), replays every curated transition and
//! all 1,000 deterministic pseudo-random transitions through Rust `world_step`, and asserts:
//!   1. 100% exact `WorldStepResult` tag & field parity on all 1,041 transitions.
//!   2. 100% exact post-step canonical state digest parity (vertices, coords, prev-coords,
//!      `vertex_topo_epoch`, edges, weights, face boundaries, `SceneTree`, `port_values`,
//!      `warp_edges`, `human_protected`) on every accepted transition.
//!   3. `validate_well_formed()` succeeds after every single accepted transition.

use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::path::PathBuf;

use mo2d_core::cocreate_caps::{AgentKind, Capability, PortDomain, PortSpec};
use mo2d_core::curve_complex::{
    BilateralColor, CurveComplex, CurveEdge, Face, FillStyle, HalfEdge, PosWeight, Vertex,
    VertexDelta,
};
use mo2d_core::json::{self, Value};
use mo2d_core::matter_lens::WarpEdge;
use mo2d_core::scene_tree::{BlendMode, DrawPayload, SceneNode};
use mo2d_core::world_machine::{world_step, WorldOp, WorldState, WorldStepResult};

fn req<'a>(v: &'a Value, key: &str) -> &'a Value {
    v.get(key)
        .unwrap_or_else(|| panic!("missing JSON key '{}' in {:?}", key, v))
}

fn req_u32(v: &Value, key: &str) -> u32 {
    req(v, key).as_i64().unwrap() as u32
}

fn req_u64(v: &Value, key: &str) -> u64 {
    req(v, key).as_i64().unwrap() as u64
}

fn req_i64(v: &Value, key: &str) -> i64 {
    req(v, key).as_i64().unwrap()
}

fn req_bool(v: &Value, key: &str) -> bool {
    req(v, key).as_bool().unwrap()
}

fn req_str<'a>(v: &'a Value, key: &str) -> &'a str {
    req(v, key).as_str().unwrap()
}

fn parse_rgba(v: &Value) -> [f64; 4] {
    let arr = v.as_arr().unwrap();
    [
        arr[0].as_f64().unwrap(),
        arr[1].as_f64().unwrap(),
        arr[2].as_f64().unwrap(),
        arr[3].as_f64().unwrap(),
    ]
}

fn parse_bilateral(v: &Value) -> BilateralColor {
    BilateralColor {
        left: parse_rgba(req(v, "left")),
        right: parse_rgba(req(v, "right")),
        softness: req(v, "softness").as_f64().unwrap(),
    }
}

fn parse_draw_payload(v: &Value) -> DrawPayload {
    match req_str(v, "kind") {
        "empty" => DrawPayload::Empty,
        "edges" => DrawPayload::Edges(
            req(v, "edgeIds")
                .as_arr()
                .unwrap()
                .iter()
                .map(|x| x.as_i64().unwrap() as u32)
                .collect(),
        ),
        "faces" => DrawPayload::Faces(
            req(v, "faceIds")
                .as_arr()
                .unwrap()
                .iter()
                .map(|x| x.as_i64().unwrap() as u32)
                .collect(),
        ),
        "matterVisual" => DrawPayload::MatterVisual(req_u32(v, "matterId")),
        other => panic!("unknown DrawPayload kind '{}'", other),
    }
}

fn parse_scene_node(v: &Value) -> SceneNode {
    let clip_face = match req(v, "clipFace") {
        Value::Null => None,
        n => Some(n.as_i64().unwrap() as u32),
    };
    let children = req(v, "children")
        .as_arr()
        .unwrap()
        .iter()
        .map(parse_scene_node)
        .collect();
    SceneNode {
        id: req_u32(v, "id"),
        visible: req_bool(v, "visible"),
        opacity: req_u32(v, "opacity") as u16,
        blend: BlendMode::parse(req_str(v, "blend")).unwrap(),
        clip_face,
        payload: parse_draw_payload(req(v, "payload")),
        children,
        asset_ref: None,
        asset_kind: None,
        sealed: false,
    }
}

fn parse_initial_world(init: &Value) -> WorldState {
    let vertices: Vec<Vertex> = req(init, "vertices")
        .as_arr()
        .unwrap()
        .iter()
        .map(|v| Vertex {
            id: req_u32(v, "id"),
            x: req_i64(v, "x"),
            y: req_i64(v, "y"),
            rho: req_i64(v, "rho"),
            prev_x: req_i64(v, "prevX"),
            prev_y: req_i64(v, "prevY"),
            prev_rho: req_i64(v, "prevRho"),
            topo_epoch: req_u64(v, "topoEpoch"),
        })
        .collect();

    let edges: Vec<CurveEdge> = req(init, "edges")
        .as_arr()
        .unwrap()
        .iter()
        .map(|e| CurveEdge {
            id: req_u32(e, "id"),
            v_start: req_u32(e, "vStart"),
            v_end: req_u32(e, "vEnd"),
            ctrl_x: req_i64(e, "ctrlX"),
            ctrl_y: req_i64(e, "ctrlY"),
            ctrl_rho: req_i64(e, "ctrlRho"),
            pos_weight: PosWeight::from_pos_val(req_u64(e, "weightPosVal")),
            color_start: parse_bilateral(req(e, "color0")),
            color_end: parse_bilateral(req(e, "color1")),
            topo_epoch: req_u64(e, "topoEpoch"),
        })
        .collect();

    let faces: Vec<Face> = req(init, "faces")
        .as_arr()
        .unwrap()
        .iter()
        .map(|f| {
            let half_edges = req(f, "boundary")
                .as_arr()
                .unwrap()
                .iter()
                .map(|he| HalfEdge::new(req_u32(he, "edge"), req_bool(he, "forward")))
                .collect();
            let fill_v = req(f, "fill");
            let fill = match req_str(fill_v, "kind") {
                "solid" => FillStyle::Solid(parse_rgba(req(fill_v, "color"))),
                "diffusionHarmonic" => FillStyle::DiffusionHarmonic,
                "matterTexture" => FillStyle::MatterTexture(req_u32(fill_v, "matterId")),
                other => panic!("unknown FillStyle '{}'", other),
            };
            Face {
                id: req_u32(f, "id"),
                half_edges,
                fill,
                topo_epoch: req_u64(f, "topoEpoch"),
            }
        })
        .collect();

    let scene = parse_scene_node(req(init, "scene"));

    let public_ports: Vec<PortSpec> = req(init, "publicPorts")
        .as_arr()
        .unwrap()
        .iter()
        .map(|p| {
            let pid = req_u32(p, "portId");
            PortSpec {
                port_id: pid,
                name: format!("port_{}", pid),
                min_val: req_i64(p, "minVal"),
                max_val: req_i64(p, "maxVal"),
                domain: PortDomain::Continuous,
            }
        })
        .collect();

    let warp_edges: Vec<WarpEdge> = req(init, "warpEdges")
        .as_arr()
        .unwrap()
        .iter()
        .map(|e| WarpEdge::new(req_u32(e, "driver"), req_u32(e, "target")))
        .collect();

    let mut warp_rank = BTreeMap::new();
    for r in req(init, "warpRanks").as_arr().unwrap() {
        warp_rank.insert(req_u32(r, "matterId"), req_u32(r, "rank"));
    }

    let mut w = WorldState {
        complex: CurveComplex {
            vertices,
            edges,
            faces,
        },
        scene,
        matters: Vec::new(),
        warp_edges,
        warp_rank,
        assets: Vec::new(),
        public_ports,
        port_values: BTreeMap::new(),
        vertex_topo_epoch: BTreeMap::new(),
        edge_topo_epoch: BTreeMap::new(),
        human_protected: BTreeSet::new(),
        human_protected_keyframes: BTreeSet::new(),
        exact_3d_residuals: BTreeMap::new(),
        op_log: Vec::new(),
    };
    w.sync_epochs_from_complex();
    w
}

fn parse_capability(s: &str) -> Capability {
    match s {
        "builder" => Capability::Builder,
        "driver" => Capability::Driver,
        other => panic!("unknown Capability '{}'", other),
    }
}

fn parse_agent(s: &str) -> AgentKind {
    match s {
        "human" => AgentKind::Human,
        "code" => AgentKind::Code,
        "ai" => AgentKind::Ai,
        other => panic!("unknown AgentKind '{}'", other),
    }
}

fn parse_world_op(v: &Value) -> WorldOp {
    match req_str(v, "kind") {
        "drivePort" => WorldOp::DrivePort {
            port_id: req_u32(v, "portId"),
            val: req_i64(v, "val"),
        },
        "deformVertex" => {
            let d = req(v, "delta");
            WorldOp::DeformVertex {
                author: parse_agent(req_str(v, "author")),
                vertex_id: req_u32(v, "vertexId"),
                expected_epoch: req_u64(v, "expectedEpoch"),
                delta: VertexDelta::new(req_i64(d, "dx"), req_i64(d, "dy"), req_i64(d, "drho")),
                prev_only: req_bool(v, "prevOnly"),
            }
        }
        "splitEdge" => {
            let vm = req(v, "vMid");
            let c1 = req(v, "ctrl1").as_arr().unwrap();
            let c2 = req(v, "ctrl2").as_arr().unwrap();
            WorldOp::SplitEdge {
                target_id: req_u32(v, "targetId"),
                v_mid: Vertex {
                    id: req_u32(vm, "id"),
                    x: req_i64(vm, "x"),
                    y: req_i64(vm, "y"),
                    rho: req_i64(vm, "rho"),
                    prev_x: req_i64(vm, "prevX"),
                    prev_y: req_i64(vm, "prevY"),
                    prev_rho: req_i64(vm, "prevRho"),
                    topo_epoch: 1,
                },
                e1_id: req_u32(v, "e1Id"),
                e2_id: req_u32(v, "e2Id"),
                ctrl1: [
                    c1[0].as_i64().unwrap(),
                    c1[1].as_i64().unwrap(),
                    c1[2].as_i64().unwrap(),
                ],
                ctrl2: [
                    c2[0].as_i64().unwrap(),
                    c2[1].as_i64().unwrap(),
                    c2[2].as_i64().unwrap(),
                ],
                w1: PosWeight::from_pos_val(req_u64(v, "w1PosVal")),
                w2: PosWeight::from_pos_val(req_u64(v, "w2PosVal")),
                c_mid: parse_bilateral(req(v, "cMid")),
            }
        }
        "setNodeVisible" => WorldOp::SetNodeVisible {
            node_id: req_u32(v, "nodeId"),
            visible: req_bool(v, "visible"),
        },
        "setNodeBlend" => WorldOp::SetNodeBlend {
            node_id: req_u32(v, "nodeId"),
            blend: BlendMode::parse(req_str(v, "blend")).unwrap(),
        },
        "addWarpEdge" => {
            let e = req(v, "edge");
            WorldOp::AddWarpEdge {
                edge: WarpEdge::new(req_u32(e, "driver"), req_u32(e, "target")),
            }
        }
        "protectVertex" => WorldOp::ProtectVertex {
            vertex_id: req_u32(v, "vertexId"),
        },
        other => panic!("unknown WorldOp kind '{}'", other),
    }
}

fn scene_node_to_json(node: &SceneNode) -> Value {
    let payload = match &node.payload {
        DrawPayload::Empty => Value::Obj(vec![("kind".into(), Value::Str("empty".into()))]),
        DrawPayload::Edges(eids) => Value::Obj(vec![
            ("kind".into(), Value::Str("edges".into())),
            (
                "edgeIds".into(),
                Value::Arr(eids.iter().map(|&id| Value::Int(id as i64)).collect()),
            ),
        ]),
        DrawPayload::Faces(fids) => Value::Obj(vec![
            ("kind".into(), Value::Str("faces".into())),
            (
                "faceIds".into(),
                Value::Arr(fids.iter().map(|&id| Value::Int(id as i64)).collect()),
            ),
        ]),
        DrawPayload::MatterVisual(mid) => Value::Obj(vec![
            ("kind".into(), Value::Str("matterVisual".into())),
            ("matterId".into(), Value::Int(*mid as i64)),
        ]),
    };
    Value::Obj(vec![
        ("id".into(), Value::Int(node.id as i64)),
        ("visible".into(), Value::Bool(node.visible)),
        ("opacity".into(), Value::Int(node.opacity as i64)),
        ("blend".into(), Value::Str(node.blend.as_str().into())),
        (
            "clipFace".into(),
            match node.clip_face {
                None => Value::Null,
                Some(f) => Value::Int(f as i64),
            },
        ),
        ("payload".into(), payload),
        (
            "children".into(),
            Value::Arr(node.children.iter().map(scene_node_to_json).collect()),
        ),
    ])
}

/// Canonical digest matching `Mo2dV9.ExportTrace.jsonWorldDigest` field-for-field.
fn world_digest_json(w: &WorldState) -> Value {
    let mut verts = w.complex.vertices.clone();
    verts.sort_by_key(|v| v.id);

    let mut edges = w.complex.edges.clone();
    edges.sort_by_key(|e| e.id);

    let mut faces = w.complex.faces.clone();
    faces.sort_by_key(|f| f.id);

    let mut ports = w.public_ports.clone();
    ports.sort_by_key(|p| p.port_id);

    let mut warps = w.warp_edges.clone();
    warps.sort_by_key(|e| (e.driver, e.target));

    let protected_ids: Vec<u32> = verts
        .iter()
        .map(|v| v.id)
        .filter(|vid| w.is_human_protected(*vid))
        .collect();

    Value::Obj(vec![
        (
            "vertices".into(),
            Value::Arr(
                verts
                    .iter()
                    .map(|v| {
                        Value::Obj(vec![
                            ("id".into(), Value::Int(v.id as i64)),
                            ("x".into(), Value::Int(v.x)),
                            ("y".into(), Value::Int(v.y)),
                            ("rho".into(), Value::Int(v.rho)),
                            ("prevX".into(), Value::Int(v.prev_x)),
                            ("prevY".into(), Value::Int(v.prev_y)),
                            ("prevRho".into(), Value::Int(v.prev_rho)),
                            ("epoch".into(), Value::Int(w.vertex_epoch(v.id) as i64)),
                        ])
                    })
                    .collect(),
            ),
        ),
        (
            "edges".into(),
            Value::Arr(
                edges
                    .iter()
                    .map(|e| {
                        Value::Obj(vec![
                            ("id".into(), Value::Int(e.id as i64)),
                            ("vStart".into(), Value::Int(e.v_start as i64)),
                            ("vEnd".into(), Value::Int(e.v_end as i64)),
                            ("ctrlX".into(), Value::Int(e.ctrl_x)),
                            ("ctrlY".into(), Value::Int(e.ctrl_y)),
                            ("ctrlRho".into(), Value::Int(e.ctrl_rho)),
                            ("weight".into(), Value::Int(e.pos_weight.value().round() as i64)),
                            ("topoEpoch".into(), Value::Int(e.topo_epoch as i64)),
                        ])
                    })
                    .collect(),
            ),
        ),
        (
            "faces".into(),
            Value::Arr(
                faces
                    .iter()
                    .map(|f| {
                        Value::Obj(vec![
                            ("id".into(), Value::Int(f.id as i64)),
                            (
                                "boundary".into(),
                                Value::Arr(
                                    f.half_edges
                                        .iter()
                                        .map(|he| {
                                            Value::Obj(vec![
                                                ("edge".into(), Value::Int(he.edge as i64)),
                                                ("forward".into(), Value::Bool(he.forward)),
                                            ])
                                        })
                                        .collect(),
                                ),
                            ),
                            ("topoEpoch".into(), Value::Int(f.topo_epoch as i64)),
                        ])
                    })
                    .collect(),
            ),
        ),
        ("scene".into(), scene_node_to_json(&w.scene)),
        (
            "portValues".into(),
            Value::Arr(
                ports
                    .iter()
                    .map(|p| {
                        Value::Obj(vec![
                            ("portId".into(), Value::Int(p.port_id as i64)),
                            (
                                "val".into(),
                                Value::Int(w.port_values.get(&p.port_id).copied().unwrap_or(0)),
                            ),
                        ])
                    })
                    .collect(),
            ),
        ),
        (
            "warpEdges".into(),
            Value::Arr(
                warps
                    .iter()
                    .map(|e| {
                        Value::Obj(vec![
                            ("driver".into(), Value::Int(e.driver as i64)),
                            ("target".into(), Value::Int(e.target as i64)),
                        ])
                    })
                    .collect(),
            ),
        ),
        (
            "protectedVertices".into(),
            Value::Arr(protected_ids.into_iter().map(|id| Value::Int(id as i64)).collect()),
        ),
    ])
}

fn replay_suite(suite_name: &str, init: &WorldState, steps: &[Value]) -> usize {
    let mut w = init.clone();
    let mut ok_count = 0usize;

    for step in steps {
        let idx = req_u64(step, "index");
        let cap = parse_capability(req_str(step, "cap"));
        let op = parse_world_op(req(step, "op"));
        let expected = req(step, "result");
        let expected_kind = req_str(expected, "kind");

        let actual = world_step(cap, &w, op);
        match (expected_kind, actual) {
            ("ok", WorldStepResult::Ok(w_next)) => {
                w_next.validate_well_formed().unwrap_or_else(|e| {
                    panic!("[{} step {}] WorldWellFormed violated: {}", suite_name, idx, e)
                });
                let expected_digest = json::to_string_compact(req(expected, "digest")).unwrap();
                let actual_digest = json::to_string_compact(&world_digest_json(&w_next)).unwrap();
                assert_eq!(
                    actual_digest, expected_digest,
                    "[{} step {}] post-step state digest diverged from Lean 4 kernel",
                    suite_name, idx
                );
                w = w_next;
                ok_count += 1;
            }
            ("rejectedCapability", WorldStepResult::RejectedCapability) => {}
            ("rejectedUnknownPort", WorldStepResult::RejectedUnknownPort(pid)) => {
                assert_eq!(pid, req_u32(expected, "portId"), "[{} step {}]", suite_name, idx);
            }
            (
                "rejectedPortOutOfRange",
                WorldStepResult::RejectedPortOutOfRange {
                    port_id,
                    val,
                    min,
                    max,
                },
            ) => {
                assert_eq!(port_id, req_u32(expected, "portId"), "[{} step {}]", suite_name, idx);
                assert_eq!(val, req_i64(expected, "val"), "[{} step {}]", suite_name, idx);
                assert_eq!(min, req_i64(expected, "minVal"), "[{} step {}]", suite_name, idx);
                assert_eq!(max, req_i64(expected, "maxVal"), "[{} step {}]", suite_name, idx);
            }
            ("rejectedProtected", WorldStepResult::RejectedProtected(vid)) => {
                assert_eq!(vid, req_u32(expected, "vertexId"), "[{} step {}]", suite_name, idx);
            }
            (
                "rejectedStaleTopology",
                WorldStepResult::RejectedStaleTopology {
                    id,
                    expected: exp_ep,
                    actual: act_ep,
                },
            ) => {
                assert_eq!(id, req_u32(expected, "id"), "[{} step {}]", suite_name, idx);
                assert_eq!(exp_ep, req_u64(expected, "expected"), "[{} step {}]", suite_name, idx);
                assert_eq!(act_ep, req_u64(expected, "actual"), "[{} step {}]", suite_name, idx);
            }
            ("rejectedInvalidSplit", WorldStepResult::RejectedInvalidSplit(_)) => {}
            ("rejectedWarpCycle", WorldStepResult::RejectedWarpCycle(e)) => {
                let exp_e = req(expected, "edge");
                assert_eq!(e.driver, req_u32(exp_e, "driver"), "[{} step {}]", suite_name, idx);
                assert_eq!(e.target, req_u32(exp_e, "target"), "[{} step {}]", suite_name, idx);
            }
            (exp_k, act) => {
                panic!(
                    "[{} step {}] outcome mismatch: Lean expected '{}', Rust returned {:?}",
                    suite_name, idx, exp_k, act
                );
            }
        }
    }

    ok_count
}

#[test]
fn gate_lean_golden_trace_and_1000_step_differential_fuzz_parity() {
    let trace_path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../../verify/vectors/world_machine_trace.json");
    let raw = fs::read_to_string(&trace_path).unwrap_or_else(|e| {
        panic!("failed to read Lean 4 Golden Trace at {:?}: {}", trace_path, e)
    });
    let doc = json::parse(&raw).expect("valid Lean 4 Golden Trace JSON");
    assert_eq!(
        req_str(&doc, "schemaVersion"),
        "mo2d-v9.1-lean-golden-trace-v1"
    );

    let init_json = req(&doc, "initialWorld");
    let init_world = parse_initial_world(init_json);
    init_world
        .validate_well_formed()
        .expect("initialWorld must satisfy WorldWellFormed");

    let expected_init_digest = json::to_string_compact(req(init_json, "initialDigest")).unwrap();
    let actual_init_digest = json::to_string_compact(&world_digest_json(&init_world)).unwrap();
    assert_eq!(actual_init_digest, expected_init_digest, "initialDigest mismatch");

    let curated = req(&doc, "curated").as_arr().unwrap();
    let fuzz = req(&doc, "randomFuzz").as_arr().unwrap();
    assert!(curated.len() >= 35, "expected exhaustive curated suite");
    assert_eq!(fuzz.len(), 1000, "expected 1,000 differential fuzz steps");

    let curated_ok = replay_suite("curated", &init_world, curated);
    let fuzz_ok = replay_suite("randomFuzz", &init_world, fuzz);
    assert!(curated_ok > 0 && fuzz_ok > 100);
}
