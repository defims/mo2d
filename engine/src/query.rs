// SPDX-License-Identifier: MIT OR Apache-2.0
//! Read-only Query ECS channel (Step 1 on v1 model + D19 virtual static-schema
//! `mo2d/*` metadata view).
//!
//! Closes the AI read–modify–view loop without mutating the document or
//! materializing runtime bootstrap entities (docs/architecture.md §2.2.1, §2.3;
//! docs/decisions.md D13, D18, D19).

use crate::eval::{self, EvalLine};
use crate::json::Value;
use crate::model::{Document, Line, NodePos, Relation, RelationKind};

/// Query the live document and/or the virtual read-only `mo2d/*` static schema
/// view (D19). Pure read-only: never mutates `doc`.
///
/// Supported query args (all optional):
/// - `namespace`: `"doc"` (default) | `"mo2d"` | `"all"`
/// - `kind`: `"all"` (default) | `"lines"` | `"relations"` | `"events"` | `"styles"` | `"schema"`
/// - `id`: exact entity/line/relation/style/schema ID filter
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
        "all" | "lines" | "relations" | "shapes" | "events" | "input" | "styles" | "schema" => {}
        other => {
            return Err(format!(
                "query: unknown kind '{}' (expected all|lines|relations|shapes|events|input|styles|schema)",
                other
            ))
        }
    }

    let evaluated: Option<Vec<EvalLine>> = match tick {
        Some(t) if namespace != "mo2d" && kind != "schema" => Some(eval::evaluate(doc, t)?),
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
    o
}

fn serialize_relation_view(rel: &Relation) -> Value {
    let mut o = Value::obj();
    o.set("id", Value::Str(rel.id.clone()));
    o.set("type", Value::Str(rel.kind.name().into()));
    let role = rel.kind.d15_role();
    o.set("d15Category", Value::Str(role.category().into()));
    o.set("d15Primitive", Value::Str(role.primitive().into()));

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

/// D19 virtual read-only `mo2d/*` static schema view — projected directly from
/// compile-time Rust definitions with zero runtime bootstrap replay and zero
/// persisted document metadata.
pub fn static_schema_view() -> Vec<Value> {
    let entries: &[(&str, &str, &str)] = &[
        ("mo2d/component/LineCore", "component", "Typed 1D manifold Manifold<Domain, T> (concrete u: i64 -> payload: T, D22/D25): closed, knots(u, payload, handleIn?, handleOut?), segs(segType, visible, interp?)"),
        ("mo2d/component/Group", "component", "Render Scope (interior node of render tree, outside DAG; D24): members, local order, clip (sole owner), visibility, opacity, blend"),
        ("mo2d/component/RenderBind", "component", "Drawable Leaf (leaf node of render tree, outside DAG; D24): oriented manifold intervals or binary payload ref, paint, 1D profiles, local order (v1 alias zOrder; no clip)"),
        ("mo2d/operator/Map", "operator", "Stateless closed-form per-tick pure function f(inputs) -> target (bind skinning, transform-box, track, oscillate, propagate, gradient, derive, 1D paint profiles, multi-source blending, C1 Pure Expr AST; D23/D24)"),
        ("mo2d/operator/Solve", "operator", "Iterative intra-step geometric fixed-point projection x_{k+1} = Proj(x_k) (Cartesian constraint, bidirectional coincident sharing; D23)"),
        ("mo2d/operator/Fold", "operator", "Inter-step causal state stepping (Σ_{t+1}, Effects[]) = Step(Σ_t, dt, event) (simulate, particles, respond + Effect-as-Data outbox)"),
        ("mo2d/validator/single-writer", "validator", "Every addressable target (EntityId, Component, FieldPath?, u?) has at most one writer"),
        ("mo2d/validator/dag-acyclic", "validator", "Computational operator dependency graph must be acyclic"),
        ("mo2d/validator/ref-integrity", "validator", "All line/style/payload references must resolve to existing entities"),
    ];

    entries
        .iter()
        .map(|(id, role, doc)| {
            let mut o = Value::obj();
            o.set("id", Value::Str((*id).into()));
            o.set("role", Value::Str((*role).into()));
            o.set("readOnly", Value::Bool(true));
            o.set("virtual", Value::Bool(true));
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
