// SPDX-License-Identifier: MIT OR Apache-2.0
//! Read-only Query ECS channel (Step 1 on v1 model + D19 virtual static-schema
//! `mo2d/*` metadata view).
//!
//! Closes the AI read–modify–view loop without mutating the document or
//! materializing runtime bootstrap entities (docs/architecture.md §2.2.1, §2.3;
//! docs/decisions.md D13, D18, D19, D26).

use crate::eval::{self, EvalLine};
use crate::json::Value;
use crate::model::{
    DerivedPaths, Document, Line, NodePos, Relation, RelationKind, RenderNode, SegmentKernel,
};

/// Query the live document and/or the virtual read-only `mo2d/*` static schema
/// view (D19). Pure read-only: never mutates `doc`.
///
/// Supported query args (all optional):
/// - `namespace`: `"doc"` (default) | `"mo2d"` | `"all"`
/// - `kind`: `"all"` (default) | `"lines"` | `"relations"` | `"shapes"` | `"renderNodes"` | `"derivedStreams"` | `"mapPrograms"` | `"events"` | `"input"` | `"styles"` | `"assets"` | `"schema"`
/// - `id`: exact entity/line/relation/shape/renderNode/style/asset/schema ID filter
/// - `tag`: semantic tag filter on lines (e.g. `"bone"`, `"track"`, `"gesture"`)
/// - `tick`: integer tick; when provided, evaluates the document at `tick` and
///   attaches live evaluated knot positions/widths/colors (read-only)
pub fn query_doc(doc: &Document, args: &Value) -> Result<Value, String> {
    let namespace = args.get("namespace").and_then(|v| v.as_str()).unwrap_or("doc");
    let kind = args.get("kind").and_then(|v| v.as_str()).unwrap_or("all");
    let id_filter = args.get("id").and_then(|v| v.as_str());
    let tag_filter = args.get("tag").and_then(|v| v.as_str());
    let tick = args.get("tick").and_then(|v| v.as_i64());

    match namespace {
        "doc" | "mo2d" | "all" => {}
        other => return Err(format!("query: unknown namespace '{}' (expected doc|mo2d|all)", other)),
    }
    match kind {
        "all" | "lines" | "relations" | "shapes" | "renderNodes" | "derivedStreams" | "mapPrograms" | "events" | "input" | "styles" | "assets" | "schema" => {}
        other => {
            return Err(format!(
                "query: unknown kind '{}' (expected all|lines|relations|shapes|renderNodes|derivedStreams|mapPrograms|events|input|styles|assets|schema)",
                other
            ))
        }
    }

    let evaluated: Option<Vec<EvalLine>> = match tick {
        Some(t) if namespace != "mo2d" && kind != "schema" && kind != "derivedStreams" && kind != "mapPrograms" => {
            Some(eval::evaluate(doc, t)?)
        }
        _ => None,
    };

    let mut out = Value::obj();
    out.set("namespace", Value::Str(namespace.into()));
    out.set("kind", Value::Str(kind.into()));
    if let Some(t) = tick {
        out.set("tick", Value::Int(t));
    }

    let include_doc = (namespace == "doc" || namespace == "all") && kind != "schema";
    let include_schema = namespace == "mo2d" || namespace == "all" || kind == "schema";

    if include_doc {
        if kind == "all" {
            let mut root = Value::obj();
            root.set("width", Value::Int(doc.root.width as i64));
            root.set("height", Value::Int(doc.root.height as i64));
            root.set("fps", Value::Num(doc.root.fps));
            root.set("ticksPerSecond", Value::Int(doc.root.ticks_per_second));
            out.set("root", root);
        }

        if kind == "all" || kind == "lines" {
            let mut lines_arr = Vec::new();
            for line in &doc.lines {
                if let Some(fid) = id_filter {
                    if line.id != fid {
                        continue;
                    }
                }
                if let Some(ftag) = tag_filter {
                    if !line.tags.iter().any(|t| t == ftag) {
                        continue;
                    }
                }
                let eval_line = evaluated
                    .as_ref()
                    .and_then(|list| list.iter().find(|e| e.id == line.id));
                lines_arr.push(serialize_line_view(line, eval_line));
            }
            out.set("lines", Value::Arr(lines_arr));
        }

        if kind == "all" || kind == "relations" {
            let mut rels_arr = Vec::new();
            for rel in &doc.relations {
                if let Some(fid) = id_filter {
                    if rel.id != fid {
                        continue;
                    }
                }
                rels_arr.push(serialize_relation_view(rel));
            }
            out.set("relations", Value::Arr(rels_arr));
        }

        if kind == "all" || kind == "shapes" {
            let mut shapes_arr = Vec::new();
            for sh in &doc.shapes {
                if let Some(fid) = id_filter {
                    if sh.id != fid {
                        continue;
                    }
                }
                shapes_arr.push(crate::format::shape_to_value(sh));
            }
            out.set("shapes", Value::Arr(shapes_arr));
        }

        if kind == "all" || kind == "styles" {
            let mut styles_arr = Vec::new();
            for s in &doc.styles {
                if let Some(fid) = id_filter {
                    if s.id != fid {
                        continue;
                    }
                }
                let mut o = Value::obj();
                o.set("id", Value::Str(s.id.clone()));
                if let Some(w) = s.width {
                    o.set("width", Value::Num(w));
                }
                if let Some(c) = s.color {
                    o.set("color", rgba_val(c));
                }
                if let Some(fc) = s.fill_color {
                    o.set("fillColor", rgba_val(fc));
                }
                styles_arr.push(o);
            }
            out.set("styles", Value::Arr(styles_arr));
        }

        if kind == "all" || kind == "events" {
            let mut events_arr = Vec::new();
            for ev in &doc.events {
                if let Some(fid) = id_filter {
                    if ev.target.as_deref() != Some(fid) {
                        continue;
                    }
                }
                let mut o = Value::obj();
                o.set("seq", Value::Int(ev.seq as i64));
                o.set("tick", Value::Int(ev.tick));
                o.set("name", Value::Str(ev.name.clone()));
                if let Some(t) = &ev.target {
                    o.set("target", Value::Str(t.clone()));
                }
                if let (Some(x), Some(y)) = (ev.x, ev.y) {
                    o.set("pos", Value::Arr(vec![Value::Num(x), Value::Num(y)]));
                }
                events_arr.push(o);
            }
            out.set("events", Value::Arr(events_arr));
        }

        if kind == "input" {
            let input_line = doc.events_as_input_manifold();
            out.set("inputManifold", serialize_line_view(&input_line, None));
        }

        if kind == "assets" {
            let mut assets_arr = Vec::new();
            for asset in doc.collect_asset_refs() {
                if let Some(fid) = id_filter {
                    if asset.uri != fid {
                        continue;
                    }
                }
                let mut o = Value::obj();
                o.set("uri", Value::Str(asset.uri));
                o.set("kind", Value::Str(asset.kind.as_str().into()));
                assets_arr.push(o);
            }
            out.set("assets", Value::Arr(assets_arr));
        }

        if kind == "renderNodes" {
            let mut nodes_arr = Vec::new();
            for node in doc.render_nodes() {
                if let Some(fid) = id_filter {
                    if node.id != fid {
                        continue;
                    }
                }
                nodes_arr.push(serialize_render_node_view(&node));
            }
            out.set("renderNodes", Value::Arr(nodes_arr));
        }

        if kind == "derivedStreams" {
            let frame = eval::evaluate_doc_frame(doc, tick.unwrap_or(0))?;
            let mut streams_arr = Vec::new();
            for ds in &frame.derived_streams {
                if let Some(fid) = id_filter {
                    if ds.producer != fid {
                        continue;
                    }
                }
                streams_arr.push(serialize_derived_paths_view(ds));
            }
            out.set("derivedStreams", Value::Arr(streams_arr));
        }

        if kind == "mapPrograms" {
            let mut progs_arr = Vec::new();
            for rel in &doc.relations {
                if let Some(fid) = id_filter {
                    if rel.id != fid {
                        continue;
                    }
                }
                if let Some(prog) = crate::expr::lower_map_relation(doc, rel)? {
                    progs_arr.push(prog.to_value());
                }
            }
            out.set("mapPrograms", Value::Arr(progs_arr));
        }
    }

    if include_schema {
        let mut schema_entities = static_schema_view();
        if let Some(fid) = id_filter {
            schema_entities.retain(|e| e.get("id").and_then(|v| v.as_str()) == Some(fid));
        }
        out.set("schema", Value::Arr(schema_entities));
    }

    Ok(out)
}

fn serialize_line_view(line: &Line, eval_line: Option<&EvalLine>) -> Value {
    let mut o = Value::obj();
    o.set("id", Value::Str(line.id.clone()));
    o.set("domain", Value::Str(line.manifold_domain().name().into()));
    o.set("isTrack", Value::Bool(line.is_track()));
    o.set("closed", Value::Bool(line.closed));
    o.set("strokeOn", Value::Bool(line.stroke_on));
    o.set("fillOn", Value::Bool(line.fill_on));
    o.set("width", Value::Num(line.width));
    o.set("color", rgba_val(line.color));
    o.set("fillColor", rgba_val(line.fill_color));
    o.set(
        "tags",
        Value::Arr(line.tags.iter().map(|t| Value::Str(t.clone())).collect()),
    );
    if let Some(ev) = eval_line {
        o.set("visible", Value::Bool(ev.visible));
    }

    let mut knots = Vec::with_capacity(line.nodes.len());
    for (idx, n) in line.nodes.iter().enumerate() {
        let mut ko = Value::obj();
        ko.set("u", Value::Int(line.knot_u(idx)));
        match n.pos {
            NodePos::Geom(v) => {
                ko.set("pos", vec3_val(v.x, v.y, v.z));
            }
            NodePos::Tick(t) => {
                ko.set("tick", Value::Int(t));
            }
        }
        if let Some(v) = &n.value {
            ko.set("value", v.clone());
        }
        if let Some(ev) = eval_line.and_then(|el| el.nodes.get(idx)) {
            let mut eval_o = Value::obj();
            eval_o.set("pos", vec3_val(ev.p.x, ev.p.y, ev.p.z));
            eval_o.set("width", Value::Num(ev.width));
            eval_o.set("color", rgba_val(ev.color));
            ko.set("evaluated", eval_o);
        }
        knots.push(ko);
    }
    o.set("knots", Value::Arr(knots));

    let kernels = line
        .segment_kernels()
        .into_iter()
        .map(|k| {
            let mut ko = Value::obj();
            ko.set("kind", Value::Str(k.kind_name().into()));
            match k {
                SegmentKernel::Step | SegmentKernel::Linear => {}
                SegmentKernel::CubicBezierSpace { out_ctrl, in_ctrl } => {
                    ko.set("outCtrl", vec3_val(out_ctrl.x, out_ctrl.y, out_ctrl.z));
                    ko.set("inCtrl", vec3_val(in_ctrl.x, in_ctrl.y, in_ctrl.z));
                }
                SegmentKernel::CubicBezierTime { handles } => {
                    if let Some(hs) = handles {
                        let hs_arr = hs
                            .into_iter()
                            .map(|h| {
                                let mut ho = Value::obj();
                                ho.set("ao", Value::Num(h.ao));
                                ho.set("ai", Value::Num(h.ai));
                                ho.set("po", Value::Num(h.po));
                                ho.set("pi", Value::Num(h.pi));
                                ho
                            })
                            .collect();
                        ko.set("handles", Value::Arr(hs_arr));
                    }
                }
            }
            ko
        })
        .collect();
    o.set("kernels", Value::Arr(kernels));
    o
}

fn serialize_relation_view(rel: &Relation) -> Value {
    let mut o = Value::obj();
    o.set("id", Value::Str(rel.id.clone()));
    o.set("type", Value::Str(rel.kind.name().into()));
    let role = rel.kind.d15_role();
    o.set("d15Category", Value::Str(role.category().into()));
    o.set("d15Primitive", Value::Str(role.primitive().into()));
    o.set("aotInlinable", Value::Bool(role.is_aot_inlinable()));
    o.set("topologyPreserving", Value::Bool(role.preserves_topology()));
    o.set("emitsDerivedPaths", Value::Bool(rel.kind.outputs_derived_paths()));
    o.set("outputKind", Value::Str(role.output_kind().into()));
    o.set("bodyKind", Value::Str(role.body_kind().into()));
    o.set("exprLowerable", Value::Bool(rel.kind.lowers_to_pure_expr()));
    if let Some(tmpl) = rel.kind.map_template() {
        o.set("mapTemplate", Value::Str(tmpl.into()));
    }

    let mut refs = Vec::new();
    match rel.kind {
        RelationKind::Bind => {
            refs.push(rel.bind_skeleton.as_str());
            refs.push(rel.bind_target.as_str());
        }
        RelationKind::Share => {
            refs.push(rel.share_driver.0.as_str());
            refs.push(rel.share_driven.0.as_str());
        }
        RelationKind::Track => {
            refs.push(rel.track_line.as_str());
            refs.push(rel.track_target_line.as_str());
        }
        RelationKind::Gradient => {
            refs.push(rel.gradient_bar.as_str());
            refs.push(rel.gradient_target.as_str());
        }
        RelationKind::Group => {
            refs.push(rel.group_box.as_str());
            for m in &rel.group_members {
                refs.push(m.as_str());
            }
        }
        RelationKind::Sim => {
            refs.push(rel.sim_line.as_str());
        }
        RelationKind::Particles => {
            refs.push(rel.part_emitter.as_str());
        }
        RelationKind::Oscillate => {
            refs.push(rel.osc_target.as_str());
        }
        RelationKind::Respond => {
            if !rel.resp_trigger.is_empty() {
                refs.push(rel.resp_trigger.as_str());
            }
        }
        RelationKind::Constraint => {
            refs.push(rel.const_line.as_str());
        }
    }
    o.set(
        "lines",
        Value::Arr(refs.into_iter().map(|s| Value::Str(s.into())).collect()),
    );
    o
}

fn serialize_render_node_view(node: &RenderNode) -> Value {
    let mut o = Value::obj();
    o.set("id", Value::Str(node.id.clone()));
    o.set(
        "children",
        Value::Arr(node.children.iter().map(|c| Value::Str(c.clone())).collect()),
    );
    let intervals = node
        .intervals
        .iter()
        .map(|iv| {
            let mut io = Value::obj();
            io.set("curve", Value::Str(iv.curve.clone()));
            if let Some(fu) = iv.from_u {
                io.set("fromU", Value::Int(fu));
            }
            if let Some(tu) = iv.to_u {
                io.set("toU", Value::Int(tu));
            }
            io.set("dir", Value::Int(iv.dir as i64));
            io
        })
        .collect();
    o.set("intervals", Value::Arr(intervals));
    if let Some(ref derived) = node.derived {
        o.set("derived", Value::Str(derived.clone()));
    }
    o.set("fillRule", Value::Str(node.fill_rule.clone()));
    o.set("paintEntity", Value::Str(node.effective_paint_entity().into()));
    if let Some(ref pref) = node.paint_entity {
        o.set("paintRef", Value::Str(pref.clone()));
    }
    o.set("order", Value::Int(node.order));
    if let Some(ref clip) = node.clip {
        o.set("clip", Value::Str(clip.clone()));
    }
    o.set("visible", Value::Bool(node.visible));
    o.set("opacity", Value::Num(node.opacity));
    o.set("blend", Value::Str(node.blend.clone()));
    o
}

fn serialize_derived_paths_view(ds: &DerivedPaths) -> Value {
    let mut o = Value::obj();
    o.set("producer", Value::Str(ds.producer.clone()));
    o.set("addressable", Value::Bool(false));
    o.set("pathCount", Value::Int(ds.path_count() as i64));
    o.set("pointCount", Value::Int(ds.point_count() as i64));
    let paths = ds
        .paths
        .iter()
        .map(|p| {
            let mut po = Value::obj();
            po.set("closed", Value::Bool(p.closed));
            po.set(
                "points",
                Value::Arr(p.points.iter().map(|pt| vec3_val(pt.x, pt.y, pt.z)).collect()),
            );
            po.set(
                "kernels",
                Value::Arr(p.kernels.iter().map(|k| Value::Str(k.kind_name().into())).collect()),
            );
            po
        })
        .collect();
    o.set("paths", Value::Arr(paths));
    o
}

/// D19 virtual read-only `mo2d/*` static schema view — projected directly from
/// compile-time Rust definitions with zero runtime bootstrap replay and zero
/// persisted document metadata.
pub fn static_schema_view() -> Vec<Value> {
    let entries: &[(&str, &str, &str)] = &[
        ("mo2d/component/LineCore", "component", "Typed 1D manifold Manifold<Domain, T> (concrete u: i64 -> payload: T, D22/D25/D26/D28/D30): domain in {Space(Open|Loop), Time}, knots(u, payload), kernels(Step|Linear|CubicBezier); zero per-knot handles or render-only seg visibility; bare LineCore carries zero implicit paint in L1–L3 (use RenderNode + Paint or L4 tx), and input-tagged Time tracks store Manifold<Time, Event>"),
        ("mo2d/component/RenderNode", "component", "Unified recursive Render Tree node (outside DAG; unifies Group + RenderBind under D30/D33): { children, intervals, derived?, fillRule, paint?, order, clip?, visible, opacity, blend } — pure scope when children non-empty, drawable when intervals non-empty (absorbing per-segment visibility & contour closure, D26) or when derived references a whole non-addressable DerivedPaths stream (D33), clip-only mask when boundary set without Paint; local order (v1 alias zOrder) defines deterministic pre-order draw order; paint: Option<EntityId> resolves ordinary ECS (paint.unwrap_or(self), Paint) with zero EntityRef<Paint> special type; sole rendering authority under D28 strict kernel policy"),
        ("mo2d/component/Paint", "component", "Orthogonal pure-visual appearance component (D27/D30): { stroke?: StrokeSpec(width, color, widthProfile, colorProfile), fill?: FillSource::Solid | Media(AssetRef) } — attached directly to a drawable entity via ordinary ECS composition (RenderNode + Paint) or placed on a standalone entity referenced by RenderNode.paint (`paintRef` in v1); zero non-visual assets"),
        ("mo2d/boundary/AssetRef", "boundary", "Global read-only external / --BLOBS-- asset boundary { uri, kind: bitmap|video|audio|font } (D27 Cut 1 / D31): decoupled from RenderNode and routed strictly by mathematical kind — bitmap/video -> FillSource::Media(AssetRef) inside Paint; font -> Gen variable-length glyph contour derivation (D31); audio -> Fold Effect-as-Data (`audio.play`) or Map (never enters Render Tree)"),
        ("mo2d/stream/DerivedPaths", "stream", "Ephemeral per-frame non-addressable Geometry Stream { producer: EntityId, paths: [DerivedPath { closed, points, kernels }] } emitted by variable-length Gen / Fold(particles) (D33): NOT a persisted 4th ECS component; sub-paths and vertices carry zero EntityId and zero u: i64 knot keys; consumed whole by RenderNode.derived or downstream Gen, and baked into editable LineCore entities only via explicit L4 Command"),
        ("mo2d/ast/PureExpr", "ast", "Capability-free, allocation-free, loop-free Pure Expr AST shared by all Map operators (D20/D34): scalar/Vec3/RGBA math, trig, dot/cross/lerp, total select, lexical let bindings, bounded 1D manifold sampling (Step|Linear|CubicBezier), and fixed-size color-ramp sampling; zero pointers, zero IO, zero unbounded loops; static read/write extraction and direct AOT inlining into --target wgsl / --target wasm / --target svg"),
        ("mo2d/operator/Map", "operator", "Single unified topology-preserving stateless closed-form pure function f(inputs) -> target whose body is a capability-free Pure Expr AST (fixed knot/buffer shape, branch-free & compile-time inlinable into AOT --target wgsl shaders with zero dynamic allocation; D20/D23/D24/D31/D34) — former built-in Map variants (bind skinning, transformBox, track, oscillate, propagate, gradient, share, 1D paint profiles, multi-source blending) are standard-library Pure Expr AST templates/sugar rather than separate kernel operator primitives, unified on one path with C1 custom Map operators"),
        ("mo2d/operator/Gen", "operator", "Stateless deterministic variable-length topology derivation Gen(inputs) -> DerivedPaths (output path/vertex count depends on runtime inputs — explicit DAG allocation & geometry-kernel boundary executed on CPU Oracle, AOT --target wasm / --target svg, or GPU pre-pass rather than branch-free shader inlining; emits non-addressable Geometry Stream DerivedPaths with zero runtime EntityId/u, consumed whole by RenderNode.derived or downstream Gen, and baked to LineCore via L4 Command: 2D booleans, Font AssetRef text-to-glyph contours, parametric shapes, stroke expand, loft, visual-hull silhouette derivation; D20/D27/D31/D33)"),
        ("mo2d/operator/Solve", "operator", "Topology-preserving iterative intra-step geometric fixed-point projection x_{k+1} = Proj(x_k) (Cartesian constraint, bidirectional coincident sharing; D23)"),
        ("mo2d/operator/Fold", "operator", "Inter-step causal state stepping (Σ_{t+1}, Effects[]) = Fold(Σ_t, dt, InputManifold(u)) — consumes discrete knots exclusively from the document's Manifold<Time, Event> along the sparse hybrid clock; spawner mode (`particles`) emits non-addressable DerivedPaths Geometry Streams alongside causal state (simulate, particles, respond + Effect-as-Data outbox; D21/D22/D28/D33)"),
        ("mo2d/validator/single-writer", "validator", "Every addressable target (EntityId, Component, FieldPath?, u?) has at most one writer"),
        ("mo2d/validator/dag-acyclic", "validator", "Computational operator dependency graph must be acyclic"),
        ("mo2d/validator/ref-integrity", "validator", "All line/RenderNode/Paint/paintRef/AssetRef references must resolve to existing entities"),
        ("mo2d/validator/static-addressing", "validator", "All EntityIds are statically closed under L4 commands (D18/D33); Map, Solve, and RenderNode.intervals cannot address inside non-addressable DerivedPaths streams or runtime-synthesized particle IDs"),
    ];

    entries
        .iter()
        .map(|(id, role, doc)| {
            let mut o = Value::obj();
            o.set("id", Value::Str((*id).into()));
            o.set("role", Value::Str((*role).into()));
            o.set("readOnly", Value::Bool(true));
            o.set("virtual", Value::Bool(true));
            if *role == "operator" {
                let d15 = match *id {
                    "mo2d/operator/Map" => Some(crate::model::D15Role::OperatorMap),
                    "mo2d/operator/Gen" => Some(crate::model::D15Role::OperatorGen),
                    "mo2d/operator/Solve" => Some(crate::model::D15Role::OperatorSolve),
                    "mo2d/operator/Fold" => Some(crate::model::D15Role::OperatorFold),
                    _ => None,
                };
                if let Some(d15_role) = d15 {
                    o.set("aotInlinable", Value::Bool(d15_role.is_aot_inlinable()));
                    o.set("topologyPreserving", Value::Bool(d15_role.preserves_topology()));
                    o.set("canEmitDerivedPaths", Value::Bool(d15_role.can_emit_derived_paths()));
                    o.set("outputKind", Value::Str(d15_role.output_kind().into()));
                    o.set("bodyKind", Value::Str(d15_role.body_kind().into()));
                }
            }
            o.set("doc", Value::Str((*doc).into()));
            o
        })
        .collect()
}

fn rgba_val(c: [u8; 4]) -> Value {
    Value::Arr(c.iter().map(|&b| Value::Int(b as i64)).collect())
}

fn vec3_val(x: f64, y: f64, z: f64) -> Value {
    Value::Arr(vec![Value::Num(x), Value::Num(y), Value::Num(z)])
}
