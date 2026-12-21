//! Command protocol v1: the single entry point into the engine
//! (docs/ai-interaction.md §4 — every operation is a command).
//!
//! Stream envelope (D2: protocol version field; old streams replay forever):
//! `{"v": 1, "cmds": [{"op": "line.create", ...}, ...]}`
//!
//! Session-class commands (`export.*`, `screenshot`, `play`) are handled by the
//! host (CLI/MCP/stage); this module owns **document** commands, which are
//! recorded, replayable and undoable via generated inverses.

use crate::format;
use crate::json::{self, Value};
use crate::math::Vec3;
use crate::model::*;

pub const PROTOCOL_VERSION: i64 = 1;

#[derive(Debug, Clone, PartialEq)]
pub struct Command {
    pub op: String,
    /// Argument fields in original order (for faithful stream echo).
    pub args: Vec<(String, Value)>,
}

impl Command {
    pub fn arg(&self, key: &str) -> Option<&Value> {
        self.args.iter().find(|(k, _)| k == key).map(|(_, v)| v)
    }
    pub fn to_value(&self) -> Value {
        let mut o = Value::obj();
        o.set("op", Value::Str(self.op.clone()));
        for (k, v) in &self.args {
            o.set(k, v.clone());
        }
        o
    }
}

/// D32 interaction gesture performed on a rendered Bidirectional Lens target.
#[derive(Debug, Clone, PartialEq)]
pub enum LensGesture {
    DragTo { pos: Vec3, at_tick: Option<i64> },
    SetField { value: Value },
    Delete,
}

/// D32 L4 direct command translation: interaction on a projected `LensTarget`
/// directly emits an ordinary document `Command` (zero write-back `Map` in DAG).
pub fn command_from_lens_gesture(
    target: &crate::render::LensTarget,
    gesture: &LensGesture,
) -> Result<Command, String> {
    match (target, gesture) {
        (crate::render::LensTarget::KnotPort { line, u }, LensGesture::DragTo { pos, at_tick }) => {
            let mut args = vec![
                ("line".to_string(), Value::Str(line.clone())),
                ("at".to_string(), Value::Int(*u)),
                (
                    "p".to_string(),
                    Value::Arr(vec![Value::Num(pos.x), Value::Num(pos.y), Value::Num(pos.z)]),
                ),
            ];
            if let Some(tick) = *at_tick {
                args.push(("atTick".to_string(), Value::Int(tick)));
            }
            Ok(Command { op: "node.set".into(), args })
        }
        (
            crate::render::LensTarget::RenderNodeField { shape, field },
            LensGesture::SetField { value },
        ) => {
            let wire_field = match field.as_str() {
                "order" | "zOrder" => "zOrder",
                "visible" => "visible",
                "fillOn" => "fillOn",
                "strokeOn" => "strokeOn",
                "width" => "width",
                other => {
                    return Err(format!(
                        "lens gesture: unsupported RenderNode field '{}' (expected order|zOrder|visible|fillOn|strokeOn|width)",
                        other
                    ));
                }
            };
            Ok(Command {
                op: "shape.set".into(),
                args: vec![
                    ("id".to_string(), Value::Str(shape.clone())),
                    (wire_field.to_string(), value.clone()),
                ],
            })
        }
        (crate::render::LensTarget::RelationWire { relation }, LensGesture::Delete) => {
            Ok(Command {
                op: "relation.delete".into(),
                args: vec![("id".to_string(), Value::Str(relation.clone()))],
            })
        }
        _ => Err("lens gesture: target/gesture combination is not supported".into()),
    }
}

// ---------------------------------------------------------------------------
// Stream parse
// ---------------------------------------------------------------------------

pub fn parse_stream(text: &str) -> Result<Vec<Command>, String> {
    let v = json::parse(text)?;
    let ver = v.get("v").and_then(|x| x.as_i64()).ok_or("command stream must carry an integer protocol version field 'v'")?;
    if ver != PROTOCOL_VERSION {
        return Err(format!("protocol version {} not supported (this engine speaks v{}); replaying old streams requires the engine that wrote them or a newer protocol addition", ver, PROTOCOL_VERSION));
    }
    let cmds = v.get("cmds").and_then(|x| x.as_arr()).ok_or("command stream must have a 'cmds' array")?;
    let mut out = Vec::with_capacity(cmds.len());
    for (i, cv) in cmds.iter().enumerate() {
        let op = cv.get("op").and_then(|x| x.as_str()).ok_or_else(|| format!("cmds[{}]: missing 'op'", i))?.to_string();
        let args = match cv {
            Value::Obj(fields) => fields.iter().filter(|(k, _)| k != "op").cloned().collect(),
            _ => return Err(format!("cmds[{}] must be an object", i)),
        };
        out.push(Command { op, args });
    }
    Ok(out)
}

pub fn stream_to_string(cmds: &[Command]) -> Result<String, String> {
    let mut o = Value::obj();
    o.set("v", Value::Int(PROTOCOL_VERSION));
    o.set("cmds", Value::Arr(cmds.iter().map(|c| c.to_value()).collect()));
    let mut s = json::to_string(&o)?;
    s.push('\n');
    Ok(s)
}

// ---------------------------------------------------------------------------
// Registry (for `list` / MCP introspection)
// ---------------------------------------------------------------------------

pub struct CmdSpec {
    pub name: &'static str,
    pub args: &'static str,
    pub doc: &'static str,
}

pub fn registry() -> Vec<CmdSpec> {
    vec![
        CmdSpec { name: "tx", args: "{intent?, cmds: [Command, ...]}", doc: "D28 L4 atomic transaction: run sub-commands all-or-nothing with single-tx reversed undo inverse (e.g., line.create + shape.create)." },
        CmdSpec { name: "doc.setRoot", args: "{width?, height?, fps?, ticksPerSecond?}", doc: "Set root parameters (canvas size, fps is display-only)." },
        CmdSpec { name: "line.create", args: "{id?, actor?, tags?, closed?, width?, color?, fillColor?, strokeOn?, fillOn?, brush?, texture?, widthProfile?, colorProfile?, nodes: [{p, u?, anchor?, w?, pr?, uv?, c?, hi?, ho?, v?}], segs?: [{type?, visible?, interp?}]}", doc: "Create a line. 'p' = [x,y,z] geometric or [tick] for track lines; 'u' = 1D manifold coordinate (optional wire shorthand defaulting to idx * KNOT_U_STEP; always materialized as i64 in memory, D25); 'anchor' = promoted Anchor entity id; 'pr' = node pressure (B2); 'uv' = node texture anchor (B5); 'brush' = line-level brush object (B2); 'texture' = external image path (B5 textured fill); 'widthProfile'/'colorProfile' = 1D paint profile track line ids. Auto id l<N> (or <actor>/l<N> with actor) when omitted." },
        CmdSpec { name: "line.setAttrs", args: "{id, closed?, width?, color?, fillColor?, strokeOn?, fillOn?, brush?, texture?, widthProfile?, colorProfile?}", doc: "Merge line-level attributes. brush/texture/widthProfile/colorProfile: null clears." },
        CmdSpec { name: "line.delete", args: "{id}", doc: "Delete a line (relations referencing it are deleted too)." },
        CmdSpec { name: "node.set", args: "{line, index|at, p?, u?, anchor?, w?, pr?, c?, hi?, ho?, atTick?}", doc: "Set node fields ('index' accepts integer slot or anchor name; 'at' addresses by 1D u/tick). With atTick and an existing track on this node+attr, upserts a keyframe instead (auto-key)." },
        CmdSpec { name: "node.append", args: "{line, p, u?, anchor?, w?, pr?, c?, hi?, ho?, v?}", doc: "Append a node to a line." },
        CmdSpec { name: "node.delete", args: "{line, index}", doc: "Delete a node by slot or anchor name (splices segments, remaps relation indices, rejects deleting a relation-bound knot)." },
        CmdSpec { name: "knot.upsert", args: "{line, at, p?, v?, w?, pr?, uv?, c?, hi?, ho?, anchor?, actor?}", doc: "Unified 1D manifold upsert: updates the knot at coordinate `at` (`u` on geometric curves, `tick` on tracks) or inserts it in ascending `u` order (remapping relation indices, preserving surviving knots' `u`)." },
        CmdSpec { name: "knot.delete", args: "{line, at}", doc: "Unified 1D manifold delete: removes the knot at coordinate `at` (`u` on geometric curves, `tick` on tracks), splicing segments and preserving surviving knots' `u`." },
        CmdSpec { name: "seg.set", args: "{line, index, type?, visible?, interp?}", doc: "Merge segment attributes (straight/curve, visibility, interp for track segments)." },
        CmdSpec { name: "relation.create", args: "{id?, actor?, type: bind|share|track|gradient|group|sim|particles|oscillate|respond|constraint, ...}", doc: "Create a relation (node slots accept integer index or promoted anchor name). Auto id r<N> (or <actor>/r<N> with actor)." },
        CmdSpec { name: "svg.import", args: "{xml, name?, scale?}", doc: "Import an SVG document (C3 geometry import): paths/shapes (rect/circle/ellipse/line/polygon/polyline), transforms flattened, paint inherited — everything converted to editable cubic lines, wrapped as one layer (invisible transform-box line + group relation). v1 skips text/image/gradients/clip/mask/CSS. Deterministic; the inverse removes the whole layer. Stage: drag-drop an .svg file posts this command." },
        CmdSpec { name: "event.fire", args: "{name, tick, target?, x?, y?, radius?}", doc: "Record an interaction event (C7/C8; v2 target: a node on the input control line): appended to the document's event prefix (and in v1 C8 materialized as a phase key on gesture/<target>, broadcast → gesture/pointer). Fully reversible (inverse restores exact pre-state); evaluation folds events up to the queried tick (relations.md §4)." },
        CmdSpec { name: "event.delete", args: "{seq}", doc: "Delete a recorded interaction event by seq index (renumbering remaining seqs and updating the phase lane); reversible." },
        CmdSpec { name: "event.clear", args: "{target?}", doc: "Clear all recorded interaction events (or only those targeting `target`, resetting interaction history without a special reset mode); reversible." },
        CmdSpec { name: "relation.delete", args: "{id}", doc: "Delete a relation." },
        CmdSpec { name: "track.create", args: "{line, node, attr?: position|width|color, tick?, value?, actor?}", doc: "Create a track line (auto id trk_<line>_<node>_<attr>) + its track relation + the first keyframe (defaults: tick 0, value = the node's current value). 'node' accepts slot index or anchor name." },
        CmdSpec { name: "style.create", args: "{id?, actor?, width?, color?, fillColor?, strokeOn?, fillOn?, brush?}", doc: "Define a shared Paint entity / v1 line-attribute template (D27/B2). Auto id st<N> (or <actor>/st<N>)." },
        CmdSpec { name: "style.set", args: "{id, width?, color?, fillColor?, strokeOn?, fillOn?, brush?}", doc: "Update fields on an existing shared Paint entity live — all RenderBinds referencing paintRef update without copy-on-apply (D27 Option A, reversible)." },
        CmdSpec { name: "style.delete", args: "{id}", doc: "Delete a style template / Paint entity." },
        CmdSpec { name: "style.apply", args: "{id, line}", doc: "Copy the style's defined attributes onto a line (undefined fields leave the line untouched). Switching a line between brush strokes = applying different styles." },
        CmdSpec { name: "shape.create", args: "{id?, actor?, curve, fromU?, toU?, dir?, strokeOn?, fillOn?, width?, strokeColor?, fillColor?, texture?, widthProfile?, colorProfile?, paintRef?, zOrder?, visible?}", doc: "Create an orthogonal RenderBind shape entity bound to a pure-geometry curve (D12/D16/D27). Auto id sh<N>." },
        CmdSpec { name: "shape.set", args: "{id, strokeOn?, fillOn?, width?, strokeColor?, fillColor?, widthProfile?, colorProfile?, paintRef?, zOrder?, visible?}", doc: "Update paint/paintRef/visibility/zOrder fields on an existing RenderBind shape (reversible)." },
        CmdSpec { name: "shape.delete", args: "{id}", doc: "Delete a RenderBind shape entity (reversible)." },
    ]
}

// ---------------------------------------------------------------------------
// Apply
// ---------------------------------------------------------------------------

#[derive(Debug, Clone)]
pub struct Effect {
    /// Command that undoes this one (already carries pre-state).
    pub inverse: Command,
    /// Human-readable description (for logs).
    pub summary: String,
}

/// Generate the next auto id: `prefix` + (max existing numeric suffix + 1).
pub fn next_auto_id(doc: &Document, prefix: &str) -> String {
    let mut max = 0;
    let probe = |id: &str, max: &mut usize| {
        if let Some(rest) = id.strip_prefix(prefix) {
            if let Ok(n) = rest.parse::<usize>() {
                if n > *max {
                    *max = n;
                }
            }
        }
    };
    for l in &doc.lines {
        probe(&l.id, &mut max);
    }
    for r in &doc.relations {
        probe(&r.id, &mut max);
    }
    for s in &doc.shapes {
        probe(&s.id, &mut max);
    }
    format!("{}{}", prefix, max + 1)
}

fn need_str<'a>(cmd: &'a Command, key: &str) -> Result<&'a str, String> {
    cmd.arg(key).and_then(|v| v.as_str()).ok_or_else(|| format!("{}: '{}' must be a string", cmd.op, key))
}

fn parse_node_spec(cmd: &Command, v: &Value, ctx: &str) -> Result<(Node, bool), String> {
    let pv = v.get("p").ok_or_else(|| format!("{}: node spec needs 'p'", ctx))?;
    let pos = match pv.as_arr() {
        Some([t]) => {
            let t = t.as_i64().ok_or_else(|| format!("{}: track tick must be an integer", ctx))?;
            if t.abs() > TICK_LIMIT {
                return Err(format!("{}: tick {} beyond ±{} limit", ctx, t, TICK_LIMIT));
            }
            NodePos::Tick(t)
        }
        Some([x, y, z]) => NodePos::Geom(Vec3::new(
            x.as_f64().ok_or_else(|| format!("{}: p[0] must be a number", ctx))?,
            y.as_f64().ok_or_else(|| format!("{}: p[1] must be a number", ctx))?,
            z.as_f64().ok_or_else(|| format!("{}: p[2] must be a number", ctx))?,
        )),
        _ => return Err(format!("{}: 'p' must be [x,y,z] or [tick]", ctx)),
    };
    let mut n = match pos {
        NodePos::Geom(g) => Node::geom(g),
        NodePos::Tick(t) => {
            let val = v.get("v").cloned().ok_or_else(|| format!("{}: track node needs 'v'", ctx))?;
            Node::track(t, val)
        }
    };
    if let Some(w) = v.get("w") {
        n.width = Some(w.as_f64().ok_or_else(|| format!("{}: 'w' must be a number", ctx))?);
    }
    if let Some(pr) = v.get("pr") {
        n.pressure = Some(pr.as_f64().ok_or_else(|| format!("{}: 'pr' must be a number", ctx))?);
    }
    if let Some(uv) = v.get("uv") {
        let arr = uv.as_arr().ok_or_else(|| format!("{}: 'uv' must be [u,v]", ctx))?;
        if arr.len() != 2 {
            return Err(format!("{}: 'uv' must have 2 components", ctx));
        }
        n.uv = Some([
            arr[0].as_f64().ok_or_else(|| format!("{}: uv[0] must be a number", ctx))?,
            arr[1].as_f64().ok_or_else(|| format!("{}: uv[1] must be a number", ctx))?,
        ]);
    }
    if let Some(c) = v.get("c") {
        n.color = Some(parse_json_color(c, ctx)?);
    }
    if let Some(h) = v.get("hi") {
        n.handle_in = Some(parse_json_vec3(h, ctx)?);
    }
    if let Some(h) = v.get("ho") {
        n.handle_out = Some(parse_json_vec3(h, ctx)?);
    }
    let mut explicit_u = false;
    if let Some(uv) = v.get("u") {
        if matches!(n.pos, NodePos::Tick(_)) {
            return Err(format!("{}: track nodes use tick in 'p', not 'u'", ctx));
        }
        let u = uv.as_i64().ok_or_else(|| format!("{}: 'u' must be an integer", ctx))?;
        if u.abs() > TICK_LIMIT {
            return Err(format!("{}: 'u' {} beyond ±{} limit", ctx, u, TICK_LIMIT));
        }
        n.u = u;
        explicit_u = true;
    }
    if let Some(av) = v.get("anchor") {
        if !matches!(av, Value::Null) {
            if matches!(n.pos, NodePos::Tick(_)) {
                return Err(format!("{}: track nodes cannot carry 'anchor'", ctx));
            }
            let a = av.as_str().ok_or_else(|| format!("{}: 'anchor' must be a string", ctx))?;
            if a.is_empty() {
                return Err(format!("{}: 'anchor' must be non-empty", ctx));
            }
            n.anchor = Some(a.to_string());
        }
    }
    let _ = cmd;
    Ok((n, explicit_u))
}

fn parse_brush_arg(v: &Value, ctx: &str) -> Result<Brush, String> {
    if matches!(v, Value::Null) {
        return Ok(Brush::default());
    }
    format::brush_from_value(v, ctx)
}

fn parse_json_color(v: &Value, ctx: &str) -> Result<[u8; 4], String> {
    let arr = v.as_arr().ok_or_else(|| format!("{}: color must be [r,g,b,a]", ctx))?;
    if arr.len() != 4 {
        return Err(format!("{}: color must have 4 components", ctx));
    }
    let mut c = [0u8; 4];
    for (i, x) in arr.iter().enumerate() {
        let n = x.as_i64().ok_or_else(|| format!("{}: color[{}] must be integer 0-255", ctx, i))?;
        if !(0..=255).contains(&n) {
            return Err(format!("{}: color[{}] out of range: {}", ctx, i, n));
        }
        c[i] = n as u8;
    }
    Ok(c)
}

fn parse_json_vec3(v: &Value, ctx: &str) -> Result<Vec3, String> {
    let arr = v.as_arr().ok_or_else(|| format!("{}: expected [x,y,z]", ctx))?;
    if arr.len() != 3 {
        return Err(format!("{}: expected 3 components", ctx));
    }
    Ok(Vec3::new(
        arr[0].as_f64().ok_or_else(|| format!("{}: x must be a number", ctx))?,
        arr[1].as_f64().ok_or_else(|| format!("{}: y must be a number", ctx))?,
        arr[2].as_f64().ok_or_else(|| format!("{}: z must be a number", ctx))?,
    ))
}

fn parse_pos_arg(v: &Value, ctx: &str) -> Result<NodePos, String> {
    match v.as_arr() {
        Some([t]) => {
            let t = t.as_i64().ok_or_else(|| format!("{}: tick must be an integer", ctx))?;
            Ok(NodePos::Tick(t))
        }
        Some([x, y, z]) => Ok(NodePos::Geom(Vec3::new(
            x.as_f64().ok_or_else(|| format!("{}: p[0] must be a number", ctx))?,
            y.as_f64().ok_or_else(|| format!("{}: p[1] must be a number", ctx))?,
            z.as_f64().ok_or_else(|| format!("{}: p[2] must be a number", ctx))?,
        ))),
        _ => Err(format!("{}: 'p' must be [x,y,z] or [tick]", ctx)),
    }
}

fn value_of_pos(p: &NodePos) -> Value {
    match p {
        NodePos::Geom(g) => Value::Arr(vec![Value::Num(g.x), Value::Num(g.y), Value::Num(g.z)]),
        NodePos::Tick(t) => Value::Arr(vec![Value::Int(*t)]),
    }
}

/// Value triple for a track keyframe (position) or scalar (width).
/// Color keyframes are built at the call site (from the node's color).
fn track_value_for_attr(attr: TrackAttr, p: Vec3) -> Value {
    match attr {
        TrackAttr::Position => Value::Arr(vec![Value::Num(p.x), Value::Num(p.y), Value::Num(p.z)]),
        TrackAttr::Width | TrackAttr::Color => Value::Num(p.x),
    }
}


/// Deterministic auto-key track id for a target (used by both the hand path and
/// the pseudo-AI path so the two documents come out byte-identical).
pub fn auto_track_id(target_line: &str, node: usize, attr: &TrackAttr) -> String {
    format!("trk_{}_{}_{}", target_line, node, attr.name())
}

/// Find the track relation driving (line, node, attr), if any.
fn track_relation_for(doc: &Document, line: &str, node: usize, attr: &TrackAttr) -> Option<Relation> {
    doc.relations
        .iter()
        .find(|r| {
            r.kind == RelationKind::Track
                && r.track_target_line == line
                && r.track_target_node == Some(node)
                && r.track_attr == *attr
        })
        .cloned()
}

/// Upsert a keyframe at `tick` with value `val` on the track line.
/// Creates the track line + relation when `create` is set (auto-key path);
/// the relation must already reference `track_line` otherwise.
fn upsert_keyframe(doc: &mut Document, rel: &Relation, tick: i64, val: Value, create_rel: bool) -> Result<(), String> {
    let tl_id = rel.track_line.clone();
    if doc.line(&tl_id).is_err() {
        if !create_rel {
            return Err(format!("track line '{}' not found", tl_id));
        }
        let mut tl = Line::new(&tl_id);
        tl.tags = vec!["track".to_string()];
        doc.lines.push(tl);
    }
    let tl = doc.line_mut(&tl_id)?;
    // Keyframes must stay tick-ascending (file-format.md §2.1); upsert keeps order.
    if let Some(idx) = tl.nodes.iter().position(|n| matches!(n.pos, NodePos::Tick(t) if t == tick)) {
        tl.nodes[idx].value = Some(val);
    } else {
        let idx = tl
            .nodes
            .iter()
            .position(|n| matches!(n.pos, NodePos::Tick(t) if t > tick))
            .unwrap_or(tl.nodes.len());
        tl.nodes.insert(idx, Node::track(tick, val));
    }
    tl.sync_segs();
    // Keep interp defaults sensible for fresh Bezier-less segments (Linear).
    Ok(())
}

/// Apply one command to the document. Returns the effect carrying the inverse.
pub fn apply(doc: &mut Document, cmd: &Command) -> Result<Effect, String> {
    let resolved_cmd;
    let cmd = match cmd.op.as_str() {
        "node.set" | "node.delete" | "relation.create" | "track.create" | "knot.upsert" | "knot.delete" => {
            resolved_cmd = resolve_anchor_refs(doc, cmd)?;
            &resolved_cmd
        }
        _ => cmd,
    };
    match cmd.op.as_str() {
        "doc.setRoot" => {
            let mut inv = Value::obj();
            inv.set("op", Value::Str("doc.setRoot".into()));
            let mut changed = false;
            let set_field = |doc: &mut Document, key: &str, val: &Value, inv: &mut Value, changed: &mut bool| -> Result<(), String> {
                match key {
                    "actor" => {}
                    "width" => {
                        inv.set("width", Value::Int(doc.root.width as i64));
                        doc.root.width = val.as_i64().ok_or("width must be an integer")? as u32;
                        *changed = true;
                    }
                    "height" => {
                        inv.set("height", Value::Int(doc.root.height as i64));
                        doc.root.height = val.as_i64().ok_or("height must be an integer")? as u32;
                        *changed = true;
                    }
                    "fps" => {
                        inv.set("fps", Value::Num(doc.root.fps));
                        doc.root.fps = val.as_f64().ok_or("fps must be a number")?;
                        *changed = true;
                    }
                    "ticksPerSecond" => {
                        inv.set("ticksPerSecond", Value::Int(doc.root.ticks_per_second));
                        doc.root.ticks_per_second = val.as_i64().ok_or("ticksPerSecond must be an integer")?;
                        *changed = true;
                    }
                    _ => return Err(format!("doc.setRoot: unknown field '{}'", key)),
                }
                Ok(())
            };
            for (k, v) in &cmd.args {
                set_field(doc, k, v, &mut inv, &mut changed)?;
            }
            if !changed {
                return Err("doc.setRoot: nothing to set".into());
            }
            Ok(Effect { inverse: value_to_command(&inv)?, summary: "set root".into() })
        }

        "line.create" => {
            let id = match cmd.arg("id").and_then(|v| v.as_str()) {
                Some(s) => s.to_string(),
                None => scoped_auto_id(doc, cmd, "l"),
            };
            ensure_gesture_readonly(&id, "line.create")?;
            if doc.line(&id).is_ok() {
                return Err(format!("line '{}' already exists", id));
            }
            let width_profile = match cmd.arg("widthProfile") {
                Some(v) => parse_profile_ref(doc, v, "line.create widthProfile")?,
                None => None,
            };
            let color_profile = match cmd.arg("colorProfile") {
                Some(v) => parse_profile_ref(doc, v, "line.create colorProfile")?,
                None => None,
            };
            let mut l = Line::new(&id);
            l.width_profile = width_profile;
            l.color_profile = color_profile;
            if let Some(tags) = cmd.arg("tags").and_then(|v| v.as_arr()) {
                for t in tags {
                    l.tags.push(t.as_str().ok_or("tags must be strings")?.to_string());
                }
            }
            if let Some(b) = cmd.arg("closed").and_then(|v| v.as_bool()) {
                l.closed = b;
            }
            if let Some(w) = cmd.arg("width").and_then(|v| v.as_f64()) {
                l.width = w;
            }
            if let Some(c) = cmd.arg("color") {
                l.color = parse_json_color(c, "line.create color")?;
            }
            if let Some(c) = cmd.arg("fillColor") {
                l.fill_color = parse_json_color(c, "line.create fillColor")?;
            }
            if let Some(bv) = cmd.arg("brush") {
                l.brush = Some(parse_brush_arg(bv, "line.create brush")?);
            }
            if let Some(t) = cmd.arg("texture").and_then(|v| v.as_str()) {
                l.texture = Some(t.to_string());
            }
            if let Some(b) = cmd.arg("strokeOn").and_then(|v| v.as_bool()) {
                l.stroke_on = b;
            }
            if let Some(b) = cmd.arg("fillOn").and_then(|v| v.as_bool()) {
                l.fill_on = b;
            }
            let nodes = cmd.arg("nodes").and_then(|v| v.as_arr()).ok_or("line.create: 'nodes' array required")?;
            for (i, nv) in nodes.iter().enumerate() {
                let ctx = format!("line.create {} node {}", id, i);
                let (mut n, explicit_u) = parse_node_spec(cmd, nv, &ctx)?;
                if matches!(n.pos, NodePos::Geom(_)) && !explicit_u {
                    n.u = (i as i64).saturating_mul(KNOT_U_STEP);
                }
                l.nodes.push(n);
            }
            if let Some(segs) = cmd.arg("segs").and_then(|v| v.as_arr()) {
                for (i, sv) in segs.iter().enumerate() {
                    let ctx = format!("line.create {} seg {}", id, i);
                    l.segs.push(seg_from_value(sv, &ctx)?);
                }
            }
            l.sync_segs();
            let min_nodes = if l.is_track() { 1 } else { 2 };
            if l.nodes.len() < min_nodes {
                return Err(format!("line.create {}: a line needs at least {} nodes, got {}", id, min_nodes, l.nodes.len()));
            }
            doc.lines.push(l);
            let inv = obj_command("line.delete", &[("id", Value::Str(id.clone()))]);
            Ok(Effect { inverse: inv, summary: format!("create line {}", id) })
        }

        "line.setAttrs" => {
            let id = need_str(cmd, "id")?.to_string();
            let wp_update = match cmd.arg("widthProfile") {
                Some(v) => Some(parse_profile_ref(doc, v, "line.setAttrs widthProfile")?),
                None => None,
            };
            let cp_update = match cmd.arg("colorProfile") {
                Some(v) => Some(parse_profile_ref(doc, v, "line.setAttrs colorProfile")?),
                None => None,
            };
            let l = doc.line_mut(&id)?;
            let mut inv = Value::obj();
            inv.set("op", Value::Str("line.setAttrs".into()));
            inv.set("id", Value::Str(id.clone()));
            for (k, v) in &cmd.args {
                if k == "id" || k == "actor" {
                    continue;
                }
                match k.as_str() {
                    "closed" => {
                        inv.set("closed", Value::Bool(l.closed));
                        l.closed = v.as_bool().ok_or("closed must be a bool")?;
                        l.sync_segs();
                    }
                    "width" => {
                        inv.set("width", Value::Num(l.width));
                        l.width = v.as_f64().ok_or("width must be a number")?;
                    }
                    "color" => {
                        inv.set("color", color_arr(l.color));
                        l.color = parse_json_color(v, "line.setAttrs color")?;
                    }
                    "fillColor" => {
                        inv.set("fillColor", color_arr(l.fill_color));
                        l.fill_color = parse_json_color(v, "line.setAttrs fillColor")?;
                    }
                    "strokeOn" => {
                        inv.set("strokeOn", Value::Bool(l.stroke_on));
                        l.stroke_on = v.as_bool().ok_or("strokeOn must be a bool")?;
                    }
                    "fillOn" => {
                        inv.set("fillOn", Value::Bool(l.fill_on));
                        l.fill_on = v.as_bool().ok_or("fillOn must be a bool")?;
                    }
                    "brush" => {
                        inv.set("brush", l.brush.as_ref().map(|b| format::brush_to_value(b)).unwrap_or(Value::Null));
                        if matches!(v, Value::Null) {
                            l.brush = None;
                        } else {
                            l.brush = Some(parse_brush_arg(v, "line.setAttrs brush")?);
                        }
                    }
                    "texture" => {
                        inv.set("texture", l.texture.clone().map(Value::Str).unwrap_or(Value::Null));
                        if matches!(v, Value::Null) {
                            l.texture = None;
                        } else {
                            l.texture = Some(v.as_str().ok_or("texture must be a string")?.to_string());
                        }
                    }
                    "widthProfile" => {
                        inv.set("widthProfile", l.width_profile.clone().map(Value::Str).unwrap_or(Value::Null));
                        l.width_profile = wp_update.clone().flatten();
                    }
                    "colorProfile" => {
                        inv.set("colorProfile", l.color_profile.clone().map(Value::Str).unwrap_or(Value::Null));
                        l.color_profile = cp_update.clone().flatten();
                    }
                    "tags" => {
                        inv.set("tags", Value::Arr(l.tags.iter().map(|t| Value::Str(t.clone())).collect()));
                        let mut tags = Vec::new();
                        for t in v.as_arr().ok_or("tags must be an array")? {
                            tags.push(t.as_str().ok_or("tags must be strings")?.to_string());
                        }
                        l.tags = tags;
                    }
                    other => return Err(format!("line.setAttrs: unknown field '{}'", other)),
                }
            }
            Ok(Effect { inverse: value_to_command(&inv)?, summary: format!("set attrs {}", id) })
        }

        "line.delete" => {
            let id = need_str(cmd, "id")?.to_string();
            let idx = doc.lines.iter().position(|l| l.id == id).ok_or_else(|| format!("line '{}' not found", id))?;
            let removed = doc.lines.remove(idx);
            // Relations referencing the line go with it (deterministic order).
            let mut i = 0;
            while i < doc.relations.len() {
                let r = &doc.relations[i];
                let touches = match r.kind {
                    RelationKind::Bind => r.bind_target == id || r.bind_skeleton == id,
                    RelationKind::Share => r.share_driver.0 == id || r.share_driven.0 == id,
                    RelationKind::Track => r.track_line == id || r.track_target_line == id,
                    RelationKind::Gradient => r.gradient_bar == id || r.gradient_target == id,
                    RelationKind::Group => r.group_box == id || r.group_members.iter().any(|m| m == &id),
                    RelationKind::Sim => {
                        r.sim_line == id
                            || r.sim_anchors.iter().any(|(_, l, _)| l == &id)
                            || r.sim_collide_with.iter().any(|l| l == &id)
                    }
                    RelationKind::Particles => r.part_emitter == id || r.part_collide_with.iter().any(|l| l == &id),
                    RelationKind::Oscillate => r.osc_target == id,
                    RelationKind::Respond => {
                        r.resp_trigger == id
                            || r.resp_other == id
                            || r.resp_guard.as_ref().map(|g| g.line == id).unwrap_or(false)
                            || r.respond_target_lines().contains(&id.as_str())
                    }
                    RelationKind::Constraint => r.const_line == id,
                };
                if touches {
                    doc.relations.remove(i);
                } else {
                    i += 1;
                }
            }
            let inv = obj_command("line.create@restore", &[("restore", line_restore_value(&removed))]);
            Ok(Effect { inverse: inv, summary: format!("delete line {}", id) })
        }

        "node.set" => {
            let line_id = need_str(cmd, "line")?.to_string();
            ensure_gesture_readonly(&line_id, "node.set")?;
            let index = {
                let l = doc.line(&line_id)?;
                if let Some(at) = cmd.arg("at").and_then(|v| v.as_i64()) {
                    l.find_knot_by_u(at)
                        .ok_or_else(|| format!("node.set: line '{}' has no knot at u={}", line_id, at))?
                } else {
                    cmd.arg("index")
                        .and_then(|v| v.as_i64())
                        .ok_or("node.set: 'index' (slot or anchor) or 'at' (u) required")? as usize
                }
            };
            let l = doc.line(&line_id)?;
            if index >= l.nodes.len() {
                return Err(format!("node.set: index {} out of range (line '{}' has {} nodes)", index, line_id, l.nodes.len()));
            }
            let old = l.nodes[index].clone();
            let old_u = l.knot_u(index);

            // Auto-key: atTick + existing track on (line, node, attr) → keyframe upsert.
            let at_tick = cmd.arg("atTick").and_then(|v| v.as_i64());
            if let Some(tick) = at_tick {
                if tick.abs() > TICK_LIMIT {
                    return Err(format!("node.set: atTick {} beyond ±{} limit", tick, TICK_LIMIT));
                }
                let attr = if cmd.arg("p").is_some() {
                    TrackAttr::Position
                } else if cmd.arg("w").is_some() {
                    TrackAttr::Width
                } else {
                    TrackAttr::Color
                };
                if let Some(rel) = track_relation_for(doc, &line_id, index, &attr) {
                    let val = match (attr.clone(), cmd.arg("p"), cmd.arg("w"), cmd.arg("c")) {
                        (TrackAttr::Position, Some(pv), _, _) => {
                            let pos = parse_pos_arg(pv, "node.set p")?;
                            let v = pos.geom().map_err(|e| format!("node.set: auto-key needs a Vec3 position ({})", e))?;
                            track_value_for_attr(attr, v)
                        }
                        (TrackAttr::Width, _, Some(wv), _) => Value::Num(wv.as_f64().ok_or("node.set: 'w' must be a number")?),
                        (TrackAttr::Color, _, _, Some(cv)) => {
                            let c = parse_json_color(cv, "node.set c")?;
                            Value::Arr(vec![
                                Value::Num(c[0] as f64),
                                Value::Num(c[1] as f64),
                                Value::Num(c[2] as f64),
                                Value::Num(c[3] as f64),
                            ])
                        }
                        _ => return Err("node.set: auto-key needs 'p', 'w' or 'c' alongside atTick".into()),
                    };
                    upsert_keyframe(doc, &rel, tick, val, false)?;
                    let inv = obj_command(
                        "node.set@dropKey",
                        &[("line", Value::Str(line_id.clone())), ("index", Value::Int(index as i64)), ("atTick", Value::Int(tick))],
                    );
                    return Ok(Effect { inverse: inv, summary: format!("auto-key {} node {} @tick {}", line_id, index, tick) });
                }
            }

            // Plain (static) set.
            let l = doc.line_mut(&line_id)?;
            let mut inv = Value::obj();
            inv.set("op", Value::Str("node.set".into()));
            inv.set("line", Value::Str(line_id.clone()));
            inv.set("index", Value::Int(index as i64));
            let mut any = false;
            if let Some(pv) = cmd.arg("p") {
                let pos = parse_pos_arg(pv, "node.set p")?;
                match (&old.pos, &pos) {
                    (NodePos::Geom(_), NodePos::Geom(_)) | (NodePos::Tick(_), NodePos::Tick(_)) => {}
                    _ => return Err("node.set: cannot switch node kind (geom ↔ track) — lines are uniformly geometric or track lines".into()),
                }
                inv.set("p", value_of_pos(&old.pos));
                l.nodes[index].pos = pos;
                if let NodePos::Tick(t) = pos {
                    l.nodes[index].u = t;
                }
                any = true;
            }
            if let Some(uv) = cmd.arg("u") {
                if l.is_track() {
                    return Err("node.set: track nodes use tick in 'p', not 'u'".into());
                }
                let new_u = uv.as_i64().ok_or("node.set: 'u' must be an integer")?;
                if new_u.abs() > TICK_LIMIT {
                    return Err(format!("node.set: 'u' {} beyond ±{} limit", new_u, TICK_LIMIT));
                }
                if index > 0 && new_u <= l.knot_u(index - 1) {
                    return Err(format!("node.set: 'u' {} must be > previous knot u {}", new_u, l.knot_u(index - 1)));
                }
                if index + 1 < l.nodes.len() && new_u >= l.knot_u(index + 1) {
                    return Err(format!("node.set: 'u' {} must be < next knot u {}", new_u, l.knot_u(index + 1)));
                }
                inv.set("u", Value::Int(old_u));
                l.nodes[index].u = new_u;
                any = true;
            }
            if let Some(av) = cmd.arg("anchor") {
                inv.set("anchor", old.anchor.clone().map(Value::Str).unwrap_or(Value::Null));
                if matches!(av, Value::Null) {
                    l.nodes[index].anchor = None;
                } else {
                    if l.is_track() {
                        return Err("node.set: track nodes cannot carry 'anchor'".into());
                    }
                    let a = av.as_str().ok_or("node.set: 'anchor' must be a string or null")?;
                    if a.is_empty() {
                        return Err("node.set: 'anchor' must be non-empty".into());
                    }
                    if let Some(other) = l.find_anchor_slot(a) {
                        if other != index {
                            return Err(format!("node.set: line '{}' already has anchor '{}'", line_id, a));
                        }
                    }
                    l.nodes[index].anchor = Some(a.to_string());
                }
                any = true;
            }
            if let Some(wv) = cmd.arg("w") {
                inv.set("w", old.width.map(Value::Num).unwrap_or(Value::Null));
                if matches!(wv, Value::Null) {
                    l.nodes[index].width = None;
                } else {
                    l.nodes[index].width = Some(wv.as_f64().ok_or("node.set: 'w' must be a number")?);
                }
                any = true;
            }
            if let Some(prv) = cmd.arg("pr") {
                inv.set("pr", old.pressure.map(Value::Num).unwrap_or(Value::Null));
                if matches!(prv, Value::Null) {
                    l.nodes[index].pressure = None;
                } else {
                    l.nodes[index].pressure = Some(prv.as_f64().ok_or("node.set: 'pr' must be a number")?);
                }
                any = true;
            }
            if let Some(uvv) = cmd.arg("uv") {
                inv.set("uv", old.uv.map(|uv| Value::Arr(vec![Value::Num(uv[0]), Value::Num(uv[1])])).unwrap_or(Value::Null));
                if matches!(uvv, Value::Null) {
                    l.nodes[index].uv = None;
                } else {
                    let arr = uvv.as_arr().ok_or("node.set: 'uv' must be [u,v]")?;
                    if arr.len() != 2 {
                        return Err("node.set: 'uv' must have 2 components".into());
                    }
                    l.nodes[index].uv = Some([
                        arr[0].as_f64().ok_or("node.set: uv[0] must be a number")?,
                        arr[1].as_f64().ok_or("node.set: uv[1] must be a number")?,
                    ]);
                }
                any = true;
            }
            if let Some(cv) = cmd.arg("c") {
                inv.set("c", old.color.map(color_arr).unwrap_or(Value::Null));
                if matches!(cv, Value::Null) {
                    l.nodes[index].color = None;
                } else {
                    l.nodes[index].color = Some(parse_json_color(cv, "node.set c")?);
                }
                any = true;
            }
            if let Some(hv) = cmd.arg("hi") {
                inv.set("hi", old.handle_in.map(vec3_value).unwrap_or(Value::Null));
                if matches!(hv, Value::Null) {
                    l.nodes[index].handle_in = None;
                } else {
                    l.nodes[index].handle_in = Some(parse_json_vec3(hv, "node.set hi")?);
                }
                any = true;
            }
            if let Some(hv) = cmd.arg("ho") {
                inv.set("ho", old.handle_out.map(vec3_value).unwrap_or(Value::Null));
                if matches!(hv, Value::Null) {
                    l.nodes[index].handle_out = None;
                } else {
                    l.nodes[index].handle_out = Some(parse_json_vec3(hv, "node.set ho")?);
                }
                any = true;
            }
            if cmd.arg("atTick").is_some() {
                // atTick given but no track matched: plain set above (static value).
            }
            if !any {
                return Err("node.set: nothing to set (p/u/anchor/w/pr/uv/c/hi/ho)".into());
            }
            let inv = value_to_command(&inv)?;
            Ok(Effect { inverse: inv, summary: format!("set node {}#{}", line_id, index) })
        }

        "node.append" => {
            let line_id = need_str(cmd, "line")?.to_string();
            ensure_gesture_readonly(&line_id, "node.append")?;
            let pv = cmd.arg("p").ok_or("node.append: 'p' required")?;
            let pos = parse_pos_arg(pv, "node.append p")?;
            let mut n = match pos {
                NodePos::Geom(g) => Node::geom(g),
                NodePos::Tick(t) => {
                    let val = cmd.arg("v").cloned().ok_or("node.append: track node needs 'v'")?;
                    Node::track(t, val)
                }
            };
            let mut explicit_u = false;
            if let Some(uv) = cmd.arg("u") {
                if matches!(n.pos, NodePos::Tick(_)) {
                    return Err("node.append: track nodes use tick in 'p', not 'u'".into());
                }
                let u = uv.as_i64().ok_or("node.append: 'u' must be an integer")?;
                if u.abs() > TICK_LIMIT {
                    return Err(format!("node.append: 'u' {} beyond ±{} limit", u, TICK_LIMIT));
                }
                n.u = u;
                explicit_u = true;
            }
            if let Some(av) = cmd.arg("anchor") {
                if !matches!(av, Value::Null) {
                    if matches!(n.pos, NodePos::Tick(_)) {
                        return Err("node.append: track nodes cannot carry 'anchor'".into());
                    }
                    let a = av.as_str().ok_or("node.append: 'anchor' must be a string")?;
                    if a.is_empty() {
                        return Err("node.append: 'anchor' must be non-empty".into());
                    }
                    n.anchor = Some(a.to_string());
                }
            }
            if let Some(w) = cmd.arg("w").and_then(|v| v.as_f64()) {
                n.width = Some(w);
            }
            if let Some(c) = cmd.arg("c") {
                n.color = Some(parse_json_color(c, "node.append c")?);
            }
            if let Some(h) = cmd.arg("hi") {
                n.handle_in = Some(parse_json_vec3(h, "node.append hi")?);
            }
            if let Some(h) = cmd.arg("ho") {
                n.handle_out = Some(parse_json_vec3(h, "node.append ho")?);
            }
            let l = doc.line_mut(&line_id)?;
            if let Some(a) = &n.anchor {
                if l.find_anchor_slot(a).is_some() {
                    return Err(format!("node.append: line '{}' already has anchor '{}'", line_id, a));
                }
            }
            // Track lines keep ticks ascending on insert; geometric lines keep `u` ascending.
            if let NodePos::Tick(t) = n.pos {
                if let Some(last) = l.nodes.last() {
                    if let NodePos::Tick(lt) = last.pos {
                        if t <= lt {
                            return Err(format!("node.append: track ticks must be strictly ascending ({} <= {})", t, lt));
                        }
                    }
                }
            } else if l.nodes.is_empty() {
                if !explicit_u {
                    n.u = 0;
                }
            } else {
                let last_u = l.knot_u(l.nodes.len() - 1);
                if explicit_u {
                    if n.u <= last_u {
                        return Err(format!("node.append: geometric u must be strictly ascending ({} <= {})", n.u, last_u));
                    }
                } else {
                    n.u = last_u.saturating_add(KNOT_U_STEP);
                }
            }
            l.nodes.push(n);
            l.sync_segs();
            let inv = obj_command("node.delete", &[("line", Value::Str(line_id.clone())), ("index", Value::Int(l.nodes.len() as i64 - 1))]);
            Ok(Effect { inverse: inv, summary: format!("append node to {}", line_id) })
        }

        "node.delete" => {
            let line_id = need_str(cmd, "line")?.to_string();
            ensure_gesture_readonly(&line_id, "node.delete")?;
            let index = cmd.arg("index").and_then(|v| v.as_i64()).ok_or("node.delete: 'index' must be an integer or anchor name")? as usize;
            let (removed, seg) = splice_delete_knot(doc, &line_id, index)?;
            let mut inv_fields = vec![
                ("line", Value::Str(line_id.clone())),
                ("index", Value::Int(index as i64)),
                ("node", node_value(&removed)),
            ];
            if let Some(s) = seg {
                inv_fields.push(("seg", seg_value(&s)));
            }
            let inv = obj_command("node.insert", &inv_fields);
            Ok(Effect { inverse: inv, summary: format!("delete node {}#{}", line_id, index) })
        }

        "node.insert" => {
            let line_id = need_str(cmd, "line")?.to_string();
            ensure_gesture_readonly(&line_id, "node.insert")?;
            let index = cmd.arg("index").and_then(|v| v.as_i64()).ok_or("node.insert: 'index' must be an integer")? as usize;
            let nv = cmd.arg("node").ok_or("node.insert: 'node' required")?;
            let (mut n, explicit_u) = parse_node_spec(cmd, nv, "node.insert")?;
            if matches!(n.pos, NodePos::Geom(_)) && !explicit_u {
                let l = doc.line(&line_id)?;
                if index > l.nodes.len() {
                    return Err(format!("insert slot {} out of range ({} nodes)", index, l.nodes.len()));
                }
                n.u = default_insert_u(l, index)?;
            }
            let seg = match cmd.arg("seg") {
                Some(sv) => Some(seg_from_value(sv, "node.insert seg")?),
                None => None,
            };
            splice_insert_knot(doc, &line_id, index, n, seg)?;
            let inv = obj_command("node.delete", &[("line", Value::Str(line_id.clone())), ("index", Value::Int(index as i64))]);
            Ok(Effect { inverse: inv, summary: format!("insert node {}#{}", line_id, index) })
        }

        "knot.upsert" => {
            let line_id = need_str(cmd, "line")?.to_string();
            ensure_gesture_readonly(&line_id, "knot.upsert")?;
            let at = cmd.arg("at").and_then(|v| v.as_i64()).ok_or("knot.upsert: 'at' (integer u or tick) required")?;
            if at.abs() > TICK_LIMIT {
                return Err(format!("knot.upsert: 'at' {} beyond ±{} limit", at, TICK_LIMIT));
            }
            let (is_track, existing) = {
                let l = doc.line(&line_id)?;
                (l.is_track(), l.find_knot_by_u(at))
            };
            if let Some(idx) = existing {
                let l = doc.line_mut(&line_id)?;
                let old = l.nodes[idx].clone();
                let mut inv = Value::obj();
                inv.set("op", Value::Str("knot.upsert".into()));
                inv.set("line", Value::Str(line_id.clone()));
                inv.set("at", Value::Int(at));
                let mut any = false;
                if let Some(pv) = cmd.arg("p") {
                    if is_track {
                        return Err("knot.upsert: track knots update 'v', not 'p'".into());
                    }
                    let pos = parse_pos_arg(pv, "knot.upsert p")?;
                    if !matches!(pos, NodePos::Geom(_)) {
                        return Err("knot.upsert: geometric knot 'p' must be [x,y,z]".into());
                    }
                    inv.set("p", value_of_pos(&old.pos));
                    l.nodes[idx].pos = pos;
                    any = true;
                }
                if let Some(vv) = cmd.arg("v") {
                    if !is_track {
                        return Err("knot.upsert: geometric knots do not carry 'v'".into());
                    }
                    inv.set("v", old.value.clone().unwrap_or(Value::Null));
                    l.nodes[idx].value = Some(vv.clone());
                    any = true;
                }
                if let Some(av) = cmd.arg("anchor") {
                    inv.set("anchor", old.anchor.clone().map(Value::Str).unwrap_or(Value::Null));
                    if matches!(av, Value::Null) {
                        l.nodes[idx].anchor = None;
                    } else {
                        if is_track {
                            return Err("knot.upsert: track knots cannot carry 'anchor'".into());
                        }
                        let a = av.as_str().ok_or("knot.upsert: 'anchor' must be a string or null")?;
                        if a.is_empty() {
                            return Err("knot.upsert: 'anchor' must be non-empty".into());
                        }
                        if let Some(other) = l.find_anchor_slot(a) {
                            if other != idx {
                                return Err(format!("knot.upsert: line '{}' already has anchor '{}'", line_id, a));
                            }
                        }
                        l.nodes[idx].anchor = Some(a.to_string());
                    }
                    any = true;
                }
                if let Some(wv) = cmd.arg("w") {
                    inv.set("w", old.width.map(Value::Num).unwrap_or(Value::Null));
                    l.nodes[idx].width = if matches!(wv, Value::Null) { None } else { Some(wv.as_f64().ok_or("knot.upsert: 'w' must be a number")?) };
                    any = true;
                }
                if let Some(prv) = cmd.arg("pr") {
                    inv.set("pr", old.pressure.map(Value::Num).unwrap_or(Value::Null));
                    l.nodes[idx].pressure = if matches!(prv, Value::Null) { None } else { Some(prv.as_f64().ok_or("knot.upsert: 'pr' must be a number")?) };
                    any = true;
                }
                if let Some(uvv) = cmd.arg("uv") {
                    inv.set("uv", old.uv.map(|uv| Value::Arr(vec![Value::Num(uv[0]), Value::Num(uv[1])])).unwrap_or(Value::Null));
                    if matches!(uvv, Value::Null) {
                        l.nodes[idx].uv = None;
                    } else {
                        let arr = uvv.as_arr().ok_or("knot.upsert: 'uv' must be [u,v]")?;
                        if arr.len() != 2 {
                            return Err("knot.upsert: 'uv' must have 2 components".into());
                        }
                        l.nodes[idx].uv = Some([
                            arr[0].as_f64().ok_or("knot.upsert: uv[0] must be a number")?,
                            arr[1].as_f64().ok_or("knot.upsert: uv[1] must be a number")?,
                        ]);
                    }
                    any = true;
                }
                if let Some(cv) = cmd.arg("c") {
                    inv.set("c", old.color.map(color_arr).unwrap_or(Value::Null));
                    l.nodes[idx].color = if matches!(cv, Value::Null) { None } else { Some(parse_json_color(cv, "knot.upsert c")?) };
                    any = true;
                }
                if let Some(hv) = cmd.arg("hi") {
                    inv.set("hi", old.handle_in.map(vec3_value).unwrap_or(Value::Null));
                    l.nodes[idx].handle_in = if matches!(hv, Value::Null) { None } else { Some(parse_json_vec3(hv, "knot.upsert hi")?) };
                    any = true;
                }
                if let Some(hv) = cmd.arg("ho") {
                    inv.set("ho", old.handle_out.map(vec3_value).unwrap_or(Value::Null));
                    l.nodes[idx].handle_out = if matches!(hv, Value::Null) { None } else { Some(parse_json_vec3(hv, "knot.upsert ho")?) };
                    any = true;
                }
                if !any {
                    return Err("knot.upsert: nothing to update on existing knot".into());
                }
                Ok(Effect { inverse: value_to_command(&inv)?, summary: format!("update knot {}@{}", line_id, at) })
            } else {
                let mut n = if is_track {
                    let val = cmd.arg("v").cloned().ok_or("knot.upsert: new track knot requires 'v'")?;
                    Node::track(at, val)
                } else {
                    let pv = cmd.arg("p").ok_or("knot.upsert: new geometric knot requires 'p' [x,y,z]")?;
                    let g = parse_json_vec3(pv, "knot.upsert p")?;
                    Node::geom_at(g, at)
                };
                if let Some(av) = cmd.arg("anchor") {
                    if !matches!(av, Value::Null) {
                        if is_track {
                            return Err("knot.upsert: track knots cannot carry 'anchor'".into());
                        }
                        let a = av.as_str().ok_or("knot.upsert: 'anchor' must be a string")?;
                        if a.is_empty() {
                            return Err("knot.upsert: 'anchor' must be non-empty".into());
                        }
                        n.anchor = Some(a.to_string());
                    }
                }
                if let Some(w) = cmd.arg("w").and_then(|v| v.as_f64()) {
                    n.width = Some(w);
                }
                if let Some(pr) = cmd.arg("pr").and_then(|v| v.as_f64()) {
                    n.pressure = Some(pr);
                }
                if let Some(uvv) = cmd.arg("uv") {
                    let arr = uvv.as_arr().ok_or("knot.upsert: 'uv' must be [u,v]")?;
                    if arr.len() != 2 {
                        return Err("knot.upsert: 'uv' must have 2 components".into());
                    }
                    n.uv = Some([
                        arr[0].as_f64().ok_or("knot.upsert: uv[0] must be a number")?,
                        arr[1].as_f64().ok_or("knot.upsert: uv[1] must be a number")?,
                    ]);
                }
                if let Some(c) = cmd.arg("c") {
                    n.color = Some(parse_json_color(c, "knot.upsert c")?);
                }
                if let Some(h) = cmd.arg("hi") {
                    n.handle_in = Some(parse_json_vec3(h, "knot.upsert hi")?);
                }
                if let Some(h) = cmd.arg("ho") {
                    n.handle_out = Some(parse_json_vec3(h, "knot.upsert ho")?);
                }
                let idx = {
                    let l = doc.line(&line_id)?;
                    (0..l.nodes.len()).find(|&i| l.knot_u(i) > at).unwrap_or(l.nodes.len())
                };
                splice_insert_knot(doc, &line_id, idx, n, None)?;
                let inv = obj_command("knot.delete", &[("line", Value::Str(line_id.clone())), ("at", Value::Int(at))]);
                Ok(Effect { inverse: inv, summary: format!("insert knot {}@{}", line_id, at) })
            }
        }

        "knot.delete" => {
            let line_id = need_str(cmd, "line")?.to_string();
            ensure_gesture_readonly(&line_id, "knot.delete")?;
            let at = cmd.arg("at").and_then(|v| v.as_i64()).ok_or("knot.delete: 'at' (integer u or tick) required")?;
            let idx = doc
                .line(&line_id)?
                .find_knot_by_u(at)
                .ok_or_else(|| format!("knot.delete: line '{}' has no knot at {}", line_id, at))?;
            let (removed, seg) = splice_delete_knot(doc, &line_id, idx)?;
            let mut inv_fields = vec![
                ("line", Value::Str(line_id.clone())),
                ("index", Value::Int(idx as i64)),
                ("node", node_value(&removed)),
            ];
            if let Some(s) = seg {
                inv_fields.push(("seg", seg_value(&s)));
            }
            let inv = obj_command("node.insert", &inv_fields);
            Ok(Effect { inverse: inv, summary: format!("delete knot {}@{}", line_id, at) })
        }

        "seg.set" => {
            let line_id = need_str(cmd, "line")?.to_string();
            ensure_gesture_readonly(&line_id, "seg.set")?;
            let index = cmd.arg("index").and_then(|v| v.as_i64()).ok_or("seg.set: 'index' must be an integer")? as usize;
            let l = doc.line_mut(&line_id)?;
            if index >= l.segs.len() {
                return Err(format!("seg.set: index {} out of range ({} segs)", index, l.segs.len()));
            }
            let old = l.segs[index].clone();
            let mut inv = Value::obj();
            inv.set("op", Value::Str("seg.set".into()));
            inv.set("line", Value::Str(line_id.clone()));
            inv.set("index", Value::Int(index as i64));
            for (k, v) in &cmd.args {
                if k == "line" || k == "index" {
                    continue;
                }
                match k.as_str() {
                    "type" => {
                        inv.set("type", Value::Str(match old.seg_type { SegType::Straight => "straight", SegType::Curve => "curve" }.into()));
                        l.segs[index].seg_type = match v.as_str() {
                            Some("straight") => SegType::Straight,
                            Some("curve") => SegType::Curve,
                            o => return Err(format!("seg.set: bad type {:?}", o)),
                        };
                    }
                    "visible" => {
                        inv.set("visible", Value::Bool(old.visible));
                        l.segs[index].visible = v.as_bool().ok_or("seg.set: visible must be a bool")?;
                    }
                    "interp" => {
                        inv.set("interp", old.interp.as_ref().map(interp_value).unwrap_or(Value::Null));
                        if matches!(v, Value::Null) {
                            l.segs[index].interp = None;
                        } else {
                            let im = v.get("im").and_then(|x| x.as_i64()).ok_or("seg.set: interp.im required")?;
                            let mut b = None;
                            if let Some(bv) = v.get("b").and_then(|x| x.as_arr()) {
                                let mut handles = Vec::new();
                                for hv in bv {
                                    let mut h = BezierHandle::default_handle();
                                    if let Some(x) = hv.get("ao").and_then(|x| x.as_f64()) { h.ao = x; }
                                    if let Some(x) = hv.get("ai").and_then(|x| x.as_f64()) { h.ai = x; }
                                    if let Some(x) = hv.get("po").and_then(|x| x.as_f64()) { h.po = x; }
                                    if let Some(x) = hv.get("pi").and_then(|x| x.as_f64()) { h.pi = x; }
                                    handles.push(h);
                                }
                                b = Some(handles);
                            }
                            l.segs[index].interp = Some(Interp { im, b });
                        }
                    }
                    other => return Err(format!("seg.set: unknown field '{}'", other)),
                }
            }
            let inv = value_to_command(&inv)?;
            Ok(Effect { inverse: inv, summary: format!("set seg {}#{}", line_id, index) })
        }

        "relation.create" => {
            let ty = need_str(cmd, "type")?;
            let mut r = match ty {
                "bind" => {
                    let target = need_str(cmd, "target")?.to_string();
                    let skeleton = need_str(cmd, "skeleton")?.to_string();
                    Relation::new_bind("", &target, &skeleton)
                }
                "share" => {
                    let d = cmd.arg("driver").ok_or("relation.create: share needs driver {line,node}")?;
                    let dr = cmd.arg("driven").ok_or("relation.create: share needs driven {line,node}")?;
                    let dl = d.get("line").and_then(|x| x.as_str()).ok_or("driver.line missing")?;
                    let dn = d.get("node").and_then(|x| x.as_i64()).ok_or("driver.node missing")?;
                    let rl = dr.get("line").and_then(|x| x.as_str()).ok_or("driven.line missing")?;
                    let rn = dr.get("node").and_then(|x| x.as_i64()).ok_or("driven.node missing")?;
                    Relation::new_share("", (dl, dn as usize), (rl, rn as usize))
                }
                "track" => {
                    let tl = need_str(cmd, "trackLine")?.to_string();
                    let t = cmd.arg("target").ok_or("relation.create: track needs target {line,node?,attr}")?;
                    let line = t.get("line").and_then(|x| x.as_str()).ok_or("target.line missing")?;
                    let node = t.get("node").and_then(|x| x.as_i64()).map(|n| n as usize);
                    let attr = match t.get("attr").and_then(|x| x.as_str()) {
                        Some("position") => TrackAttr::Position,
                        Some("width") => TrackAttr::Width,
                        Some("color") => TrackAttr::Color,
                        o => return Err(format!("relation.create: target.attr must be position|width|color, got {:?}", o)),
                    };
                    Relation::new_track("", &tl, line, node, attr)
                }
                "gradient" => {
                    let bar = need_str(cmd, "bar")?.to_string();
                    let target = need_str(cmd, "target")?.to_string();
                    let role = match cmd.arg("role").and_then(|x| x.as_str()) {
                        Some("fill") | None => GradientRole::Fill,
                        Some("stroke") => GradientRole::Stroke,
                        o => return Err(format!("relation.create: role must be fill|stroke, got {:?}", o)),
                    };
                    Relation::new_gradient("", &bar, &target, role)
                }
                "group" => {
                    let box_id = need_str(cmd, "box")?.to_string();
                    let mut members = Vec::new();
                    if let Some(ms) = cmd.arg("members").and_then(|x| x.as_arr()) {
                        for m in ms {
                            members.push(m.as_str().ok_or("relation.create: members must be strings")?.to_string());
                        }
                    }
                    if members.is_empty() {
                        return Err("relation.create: group needs at least one member".into());
                    }
                    let visible = cmd.arg("visible").and_then(|x| x.as_bool()).unwrap_or(true);
                    Relation::new_group("", &box_id, &members.iter().map(|s| s.as_str()).collect::<Vec<_>>(), visible)
                }
                "sim" => {
                    let line_id = need_str(cmd, "line")?.to_string();
                    let mut r = Relation::new_sim("", &line_id);
                    if let Some(av) = cmd.arg("anchors").and_then(|x| x.as_arr()) {
                        for a in av {
                            let node = a.get("node").and_then(|x| x.as_i64()).ok_or("relation.create: sim anchors[].node must be an integer")?;
                            let d = a.get("driver").ok_or("relation.create: sim anchors[].driver {line,node} required")?;
                            let dl = d.get("line").and_then(|x| x.as_str()).ok_or("driver.line missing")?;
                            let dn = d.get("node").and_then(|x| x.as_i64()).ok_or("driver.node missing")?;
                            r.sim_anchors.push((node as usize, dl.to_string(), dn as usize));
                        }
                    }
                    if let Some(gv) = cmd.arg("gravity") {
                        r.sim_gravity = parse_json_vec3(gv, "relation.create: sim gravity")?;
                    }
                    if let Some(x) = cmd.arg("damping").and_then(|x| x.as_f64()) {
                        r.sim_damping = x;
                    }
                    if let Some(x) = cmd.arg("iterations").and_then(|x| x.as_i64()) {
                        r.sim_iterations = x.max(0) as usize;
                    }
                    if let Some(cv) = cmd.arg("collideWith").and_then(|x| x.as_arr()) {
                        for c in cv {
                            r.sim_collide_with.push(c.as_str().ok_or("relation.create: sim collideWith must be strings")?.to_string());
                        }
                    }
                    if let Some(x) = cmd.arg("radius").and_then(|x| x.as_f64()) {
                        r.sim_radius = x;
                    }
                    if let Some(x) = cmd.arg("selfCollide").and_then(|x| x.as_bool()) {
                        r.sim_self_collide = x;
                    }
                    r
                }
                "particles" => {
                    let emitter = need_str(cmd, "emitter")?.to_string();
                    // node defaults to the emitter's LAST node (tail-tip emission).
                    let node = match cmd.arg("node").and_then(|x| x.as_i64()) {
                        Some(n) => n as usize,
                        None => doc.line(&emitter).map(|l| l.nodes.len().saturating_sub(1)).unwrap_or(0),
                    };
                    let mut r = Relation::new_particles("", &emitter, node);
                    if let Some(x) = cmd.arg("rate").and_then(|x| x.as_f64()) {
                        r.part_rate = x;
                    }
                    if let Some(x) = cmd.arg("speed").and_then(|x| x.as_f64()) {
                        r.part_speed = x;
                    }
                    if let Some(dv) = cmd.arg("dir") {
                        r.part_dir = parse_json_vec3(dv, "relation.create: particles dir")?;
                    }
                    if let Some(x) = cmd.arg("spread").and_then(|x| x.as_f64()) {
                        r.part_spread_deg = x;
                    }
                    if let Some(x) = cmd.arg("life").and_then(|x| x.as_f64()) {
                        r.part_life_s = x;
                    }
                    if let Some(gv) = cmd.arg("gravity") {
                        r.part_gravity = parse_json_vec3(gv, "relation.create: particles gravity")?;
                    }
                    if let Some(x) = cmd.arg("damping").and_then(|x| x.as_f64()) {
                        r.part_damping = x;
                    }
                    if let Some(x) = cmd.arg("size").and_then(|x| x.as_f64()) {
                        r.part_size = x;
                    }
                    if let Some(cv) = cmd.arg("color") {
                        r.part_color = parse_json_color(cv, "relation.create: particles color")?;
                    }
                    if let Some(x) = cmd.arg("len").and_then(|x| x.as_f64()) {
                        r.part_len = x;
                    }
                    if let Some(x) = cmd.arg("seed").and_then(|x| x.as_i64()) {
                        r.part_seed = x;
                    }
                    if let Some(cv) = cmd.arg("collideWith").and_then(|x| x.as_arr()) {
                        for c in cv {
                            r.part_collide_with.push(c.as_str().ok_or("relation.create: particles collideWith must be strings")?.to_string());
                        }
                    }
                    if let Some(x) = cmd.arg("bounce").and_then(|x| x.as_f64()) {
                        r.part_bounce = x;
                    }
                    if let Some(x) = cmd.arg("radius").and_then(|x| x.as_f64()) {
                        r.part_radius = x;
                    }
                    r
                }
                "oscillate" => {
                    let target = need_str(cmd, "target")?.to_string();
                    let node = cmd.arg("node").and_then(|x| x.as_i64()).map(|n| n as usize);
                    let attr = match cmd.arg("attr").and_then(|x| x.as_str()) {
                        Some("position") | None => TrackAttr::Position,
                        Some("width") => TrackAttr::Width,
                        o => return Err(format!("relation.create: oscillate attr must be position|width, got {:?}", o)),
                    };
                    let mut r = Relation::new_oscillate("", &target, node, attr);
                    if let Some(v) = cmd.arg("axis") {
                        r.osc_axis = parse_json_vec3(v, "relation.create: oscillate axis")?;
                    }
                    if let Some(x) = cmd.arg("wave").and_then(|x| x.as_i64()) {
                        r.osc_wave = Wave::from_code(x)
                            .ok_or("relation.create: oscillate wave must be 0 sine|1 triangle|2 saw")?;
                    }
                    if let Some(x) = cmd.arg("period").and_then(|x| x.as_i64()) {
                        r.osc_period_ticks = x;
                    }
                    if let Some(x) = cmd.arg("phase").and_then(|x| x.as_i64()) {
                        r.osc_phase_ticks = x;
                    }
                    if let Some(x) = cmd.arg("amplitude").and_then(|x| x.as_f64()) {
                        r.osc_amplitude = x;
                    }
                    r
                }
                "respond" => {
                    let trigger = need_str(cmd, "trigger")?.to_string();
                    let ev = cmd.arg("event").and_then(|x| x.as_str()).ok_or("relation.create: respond needs event")?;
                    let event = match ev {
                        "tap" => RespondEvent::Tap,
                        "press" => RespondEvent::Press,
                        "release" => RespondEvent::Release,
                        "hoverIn" => RespondEvent::HoverIn,
                        "hoverOut" => RespondEvent::HoverOut,
                        "overlap" => RespondEvent::Overlap,
                        "timePoint" => {
                            let at = cmd.arg("at").and_then(|x| x.as_i64()).ok_or("relation.create: respond timePoint needs at (tick)")?;
                            if at < 0 {
                                return Err(format!("relation.create: respond timePoint at must be >= 0, got {}", at));
                            }
                            RespondEvent::TimePoint(at)
                        }
                        other => RespondEvent::Named(other.to_string()),
                    };
                    let mut r = Relation::new_respond("", &trigger, event);
                    if let Some(o) = cmd.arg("other").and_then(|x| x.as_str()) {
                        r.resp_other = o.to_string();
                    }
                    if let Some(x) = cmd.arg("radius").and_then(|x| x.as_f64()) {
                        r.resp_radius = x;
                    }
                    if let Some(x) = cmd.arg("minHold").and_then(|x| x.as_i64()) {
                        r.resp_min_hold = Some(x);
                    }
                    if let Some(x) = cmd.arg("maxHold").and_then(|x| x.as_i64()) {
                        r.resp_max_hold = Some(x);
                    }
                    if let Some(g) = cmd.arg("guard") {
                        let line = g.get("line").and_then(|x| x.as_str()).ok_or("relation.create: guard.line missing")?.to_string();
                        let node = g.get("node").and_then(|x| x.as_i64()).map(|n| n as usize);
                        let op = match g.get("op").and_then(|x| x.as_str()) {
                            Some(s) => RespondOp::from_code(s).ok_or_else(|| format!("relation.create: guard.op must be <|<=|=|>=|>, got {:?}", s))?,
                            None => RespondOp::Eq,
                        };
                        let value = g.get("value").and_then(|x| x.as_f64()).ok_or("relation.create: guard.value missing")?;
                        r.resp_guard = Some(RespondGuard { line, node, op, value });
                    }
                    if let Some(acts) = cmd.arg("actions").and_then(|x| x.as_arr()) {
                        for (i, a) in acts.iter().enumerate() {
                            if let Some(w) = a.get("write") {
                                let line = w.get("line").and_then(|x| x.as_str()).ok_or("relation.create: write.line missing")?.to_string();
                                let node = w.get("node").and_then(|x| x.as_i64()).map(|n| n as usize);
                                let mode = match w.get("mode").and_then(|x| x.as_str()) {
                                    Some("add") => WriteMode::Add,
                                    Some("set") | None => WriteMode::Set,
                                    o => return Err(format!("relation.create: write.mode must be set|add, got {:?}", o)),
                                };
                                match w.get("attr").and_then(|x| x.as_str()) {
                                    Some("width") => {
                                        let value = w.get("value").and_then(|x| x.as_f64()).ok_or("relation.create: write.value missing")?;
                                        r.resp_actions.push(RespondAction::WriteWidth { line, node, mode, value });
                                    }
                                    Some("position") | None => {
                                        let v = w.get("value").ok_or("relation.create: write.value missing")?;
                                        let value = parse_json_vec3(v, "relation.create: write position value")?;
                                        r.resp_actions.push(RespondAction::WritePosition { line, node, mode, value });
                                    }
                                    o => return Err(format!("relation.create: write.attr must be width|position, got {:?}", o)),
                                }
                            } else if let Some(f) = a.get("fire") {
                                let name = f.get("name").and_then(|x| x.as_str()).ok_or("relation.create: fire.name missing")?.to_string();
                                r.resp_actions.push(RespondAction::Fire { name });
                            } else if let Some(e) = a.get("emit") {
                                let kind = e.get("kind").and_then(|x| x.as_str()).ok_or("relation.create: emit.kind missing")?.to_string();
                                if kind.is_empty() {
                                    return Err("relation.create: emit.kind must not be empty".into());
                                }
                                let payload = e.get("payload").cloned().unwrap_or(Value::Null);
                                r.resp_actions.push(RespondAction::EmitEffect { kind, payload });
                            } else {
                                return Err(format!("relation.create: actions[{}] must be {{write}}, {{fire}}, or {{emit}}", i));
                            }
                        }
                    }
                    r
                }
                "constraint" => {
                    let line_id = need_str(cmd, "line")?.to_string();
                    let mut pins = Vec::new();
                    if let Some(pv) = cmd.arg("pins") {
                        let arr = pv.as_arr().ok_or("relation.create: constraint pins must be an array")?;
                        for p in arr {
                            let n = p.as_i64().ok_or("relation.create: constraint pins must be integers")?;
                            if n < 0 {
                                return Err(format!("relation.create: constraint pin index {} must be >= 0", n));
                            }
                            pins.push(n as usize);
                        }
                    }
                    let mut r = Relation::new_constraint("", &line_id, &pins);
                    if let Some(x) = cmd.arg("angleStiffness") {
                        r.const_angle_stiffness = x.as_f64().ok_or("relation.create: constraint angleStiffness must be a number")?;
                    }
                    if let Some(x) = cmd.arg("minAngle") {
                        r.const_min_angle_deg = Some(x.as_f64().ok_or("relation.create: constraint minAngle must be a number")?);
                    }
                    if let Some(x) = cmd.arg("maxAngle") {
                        r.const_max_angle_deg = Some(x.as_f64().ok_or("relation.create: constraint maxAngle must be a number")?);
                    }
                    if let Some(x) = cmd.arg("iterations") {
                        let it = x.as_i64().ok_or("relation.create: constraint iterations must be an integer")?;
                        if it < 1 {
                            return Err(format!("relation.create: constraint iterations must be >= 1, got {}", it));
                        }
                        r.const_iterations = it as usize;
                    }
                    r
                }
                o => return Err(format!("relation.create: unknown type '{}'", o)),
            };
            r.id = match cmd.arg("id").and_then(|v| v.as_str()) {
                Some(s) => s.to_string(),
                None => scoped_auto_id(doc, cmd, "r"),
            };
            if doc.relation(&r.id).is_ok() {
                return Err(format!("relation '{}' already exists", r.id));
            }
            if let Some(f) = cmd.arg("falloff").and_then(|v| v.as_f64()) {
                r.bind_falloff = f;
            }
            if let Some(b) = cmd.arg("stretch").and_then(|v| v.as_bool()) {
                r.bind_stretch = b;
            }
            // Referential checks.
            match r.kind {
                RelationKind::Bind => {
                    doc.line(&r.bind_target).map_err(|e| format!("relation.create bind: {}", e))?;
                    doc.line(&r.bind_skeleton).map_err(|e| format!("relation.create bind: {}", e))?;
                    if r.bind_target == r.bind_skeleton {
                        return Err("relation.create bind: target and skeleton must differ".into());
                    }
                }
                RelationKind::Share => {
                    let dl = doc.line(&r.share_driver.0).map_err(|e| format!("relation.create share: {}", e))?;
                    let dr = doc.line(&r.share_driven.0).map_err(|e| format!("relation.create share: {}", e))?;
                    if r.share_driver.1 >= dl.nodes.len() {
                        return Err(format!("relation.create share: driver node {} out of range", r.share_driver.1));
                    }
                    if r.share_driven.1 >= dr.nodes.len() {
                        return Err(format!("relation.create share: driven node {} out of range", r.share_driven.1));
                    }
                }
                RelationKind::Track => {
                    doc.line(&r.track_line).map_err(|e| format!("relation.create track: {}", e))?;
                    let t = doc.line(&r.track_target_line).map_err(|e| format!("relation.create track: {}", e))?;
                    if let Some(n) = r.track_target_node {
                        if n >= t.nodes.len() {
                            return Err(format!("relation.create track: target node {} out of range", n));
                        }
                    }
                    if r.track_line == r.track_target_line {
                        return Err("relation.create track: track line and target line must differ".into());
                    }
                }
                RelationKind::Gradient => {
                    doc.line(&r.gradient_bar).map_err(|e| format!("relation.create gradient: {}", e))?;
                    doc.line(&r.gradient_target).map_err(|e| format!("relation.create gradient: {}", e))?;
                    let b = doc.line(&r.gradient_bar)?;
                    if b.is_track() {
                        return Err("relation.create gradient: bar must be a geometric line".into());
                    }
                    if b.nodes.len() < 2 {
                        return Err("relation.create gradient: bar needs ≥ 2 nodes (color stops)".into());
                    }
                    if doc.line(&r.gradient_target)?.is_track() {
                        return Err("relation.create gradient: cannot target a track line".into());
                    }
                    if r.gradient_bar == r.gradient_target {
                        return Err("relation.create gradient: bar and target must differ".into());
                    }
                }
                RelationKind::Group => {
                    let b = doc.line(&r.group_box).map_err(|e| format!("relation.create group: {}", e))?;
                    if b.is_track() {
                        return Err("relation.create group: box must be a geometric line".into());
                    }
                    if b.nodes.len() < 2 {
                        return Err("relation.create group: box needs ≥ 2 nodes".into());
                    }
                    for m in &r.group_members {
                        let l = doc.line(m).map_err(|e| format!("relation.create group: {}", e))?;
                        if l.is_track() {
                            return Err(format!("relation.create group: member '{}' must be a geometric line", m));
                        }
                        if m == &r.group_box {
                            return Err("relation.create group: the box cannot be its own member".into());
                        }
                    }
                }
                RelationKind::Sim => {
                    let l = doc.line(&r.sim_line).map_err(|e| format!("relation.create sim: {}", e))?;
                    if l.is_track() {
                        return Err("relation.create sim: the sim line must be a geometric line".into());
                    }
                    if l.nodes.len() < 2 {
                        return Err("relation.create sim: the sim line needs ≥ 2 nodes".into());
                    }
                    for (node, dl, dn) in &r.sim_anchors {
                        if *node >= l.nodes.len() {
                            return Err(format!("relation.create sim: anchor node {} out of range", node));
                        }
                        let al = doc.line(dl).map_err(|e| format!("relation.create sim: {}", e))?;
                        if al.is_track() {
                            return Err(format!("relation.create sim: anchor driver '{}' must be a geometric line", dl));
                        }
                        if *dn >= al.nodes.len() {
                            return Err(format!("relation.create sim: anchor driver node {} out of range", dn));
                        }
                    }
                    if r.sim_iterations > 100 {
                        return Err("relation.create sim: iterations cap at 100".into());
                    }
                    for c in &r.sim_collide_with {
                        let cl = doc.line(c).map_err(|e| format!("relation.create sim: {}", e))?;
                        if cl.is_track() {
                            return Err(format!("relation.create sim: collider '{}' must be a geometric line", c));
                        }
                        if c == &r.sim_line {
                            return Err("relation.create sim: the sim line cannot collide with itself here (use selfCollide)".into());
                        }
                    }
                    if r.sim_radius < 0.0 {
                        return Err("relation.create sim: radius must be >= 0".into());
                    }
                }
                RelationKind::Particles => {
                    let l = doc.line(&r.part_emitter).map_err(|e| format!("relation.create particles: {}", e))?;
                    if l.is_track() {
                        return Err("relation.create particles: emitter must be a geometric line".into());
                    }
                    if r.part_node >= l.nodes.len() {
                        return Err(format!("relation.create particles: emitter node {} out of range", r.part_node));
                    }
                    if r.part_rate <= 0.0 {
                        return Err("relation.create particles: rate must be > 0".into());
                    }
                    if r.part_life_s <= 0.0 {
                        return Err("relation.create particles: life must be > 0".into());
                    }
                    if !(0.0..=360.0).contains(&r.part_spread_deg) {
                        return Err("relation.create particles: spread must be in 0..360 degrees".into());
                    }
                    for c in &r.part_collide_with {
                        let cl = doc.line(c).map_err(|e| format!("relation.create particles: {}", e))?;
                        if cl.is_track() {
                            return Err(format!("relation.create particles: collider '{}' must be a geometric line", c));
                        }
                    }
                    if !(0.0..=1.0).contains(&r.part_bounce) {
                        return Err("relation.create particles: bounce must be in 0..1".into());
                    }
                    if r.part_radius < 0.0 {
                        return Err("relation.create particles: radius must be >= 0".into());
                    }
                }
                RelationKind::Oscillate => {
                    let t = doc.line(&r.osc_target).map_err(|e| format!("relation.create oscillate: {}", e))?;
                    if t.is_track() {
                        return Err("relation.create oscillate: target must be a geometric line".into());
                    }
                    if let Some(n) = r.osc_node {
                        if n >= t.nodes.len() {
                            return Err(format!("relation.create oscillate: target node {} out of range", n));
                        }
                    }
                    if matches!(r.osc_attr, TrackAttr::Color) {
                        return Err("relation.create oscillate: attr color is meaningless for a periodic driver".into());
                    }
                    if r.osc_period_ticks <= 0 {
                        return Err(format!("relation.create oscillate: period must be > 0 ticks, got {}", r.osc_period_ticks));
                    }
                    if r.osc_amplitude < 0.0 {
                        return Err("relation.create oscillate: amplitude must be >= 0".into());
                    }
                    if matches!(r.osc_attr, TrackAttr::Position) && r.osc_axis.len() <= 1e-12 {
                        return Err("relation.create oscillate: axis must be non-zero for position oscillation".into());
                    }
                }
                RelationKind::Respond => {
                    let t = doc.line(&r.resp_trigger).map_err(|e| format!("relation.create respond: {}", e))?;
                    if t.is_track() {
                        return Err("relation.create respond: trigger must be a geometric line".into());
                    }
                    if r.resp_radius < 0.0 {
                        return Err("relation.create respond: radius must be >= 0".into());
                    }
                    if let RespondEvent::Overlap = r.resp_event {
                        let o = doc.line(&r.resp_other).map_err(|e| format!("relation.create respond overlap: {}", e))?;
                        if o.is_track() {
                            return Err("relation.create respond: overlap other must be a geometric line".into());
                        }
                        if r.resp_other == r.resp_trigger {
                            return Err("relation.create respond: overlap other must differ from trigger".into());
                        }
                    }
                    if let Some(g) = &r.resp_guard {
                        if g.line.starts_with("gesture/") {
                            // Gesture lines materialize lazily as events arrive
                            // — a guard may reference one before it exists.
                            if g.node.is_some() {
                                return Err("relation.create respond guard: gesture-line guards read the whole phase (no node)".into());
                            }
                        } else {
                            let gl = doc.line(&g.line).map_err(|e| format!("relation.create respond guard: {}", e))?;
                            if let Some(n) = g.node {
                                if n >= gl.nodes.len() {
                                    return Err(format!("relation.create respond guard: node {} out of range", n));
                                }
                            }
                        }
                    }
                    if r.resp_actions.is_empty() {
                        return Err("relation.create respond: needs at least one action".into());
                    }
                    if r.resp_min_hold.map(|m| m < 0).unwrap_or(false) || r.resp_max_hold.map(|m| m < 0).unwrap_or(false) {
                        return Err("relation.create respond: minHold/maxHold must be >= 0 ticks".into());
                    }
                    if let (Some(min), Some(max)) = (r.resp_min_hold, r.resp_max_hold) {
                        if min > max {
                            return Err(format!("relation.create respond: minHold {} > maxHold {}", min, max));
                        }
                    }
                    for l in r.respond_target_lines() {
                        ensure_gesture_readonly(l, "relation.create respond write")?;
                    }
                    for a in &r.resp_actions {
                        if let RespondAction::WriteWidth { line, node, .. } | RespondAction::WritePosition { line, node, .. } = a {
                            let wl = doc.line(line).map_err(|e| format!("relation.create respond write: {}", e))?;
                            if wl.is_track() {
                                return Err(format!("relation.create respond: write target '{}' must be a geometric line", line));
                            }
                            if let Some(n) = *node {
                                if n >= wl.nodes.len() {
                                    return Err(format!("relation.create respond: write node {} out of range", n));
                                }
                            }
                        }
                    }
                }
                RelationKind::Constraint => {
                    ensure_gesture_readonly(&r.const_line, "relation.create constraint")?;
                    let l = doc.line(&r.const_line).map_err(|e| format!("relation.create constraint: {}", e))?;
                    if l.is_track() {
                        return Err("relation.create constraint: the constrained line must be a geometric line".into());
                    }
                    if l.nodes.len() < 2 {
                        return Err("relation.create constraint: the constrained line needs ≥ 2 nodes".into());
                    }
                    let mut seen_pins = Vec::new();
                    for &pin in &r.const_pins {
                        if pin >= l.nodes.len() {
                            return Err(format!("relation.create constraint: pin node {} out of range ({} nodes)", pin, l.nodes.len()));
                        }
                        if seen_pins.contains(&pin) {
                            return Err(format!("relation.create constraint: duplicate pin node {}", pin));
                        }
                        seen_pins.push(pin);
                    }
                    if !(0.0..=1.0).contains(&r.const_angle_stiffness) {
                        return Err("relation.create constraint: angleStiffness must be in 0..1".into());
                    }
                    if r.const_iterations == 0 || r.const_iterations > 256 {
                        return Err("relation.create constraint: iterations must be in 1..256".into());
                    }
                    if let Some(min_a) = r.const_min_angle_deg {
                        if !(-180.0..=180.0).contains(&min_a) {
                            return Err("relation.create constraint: minAngle must be in -180..180 degrees".into());
                        }
                    }
                    if let Some(max_a) = r.const_max_angle_deg {
                        if !(-180.0..=180.0).contains(&max_a) {
                            return Err("relation.create constraint: maxAngle must be in -180..180 degrees".into());
                        }
                    }
                    if let (Some(min_a), Some(max_a)) = (r.const_min_angle_deg, r.const_max_angle_deg) {
                        if min_a > max_a {
                            return Err(format!("relation.create constraint: minAngle {} > maxAngle {}", min_a, max_a));
                        }
                    }
                }
            }
            doc.relations.push(r.clone());
            let inv = obj_command("relation.delete", &[("id", Value::Str(r.id.clone()))]);
            Ok(Effect { inverse: inv, summary: format!("create relation {} ({})", r.id, r.kind.name()) })
        }

        "track.create" => {
            let line_id = need_str(cmd, "line")?.to_string();
            ensure_gesture_readonly(&line_id, "track.create")?;
            let node = cmd.arg("node").and_then(|v| v.as_i64()).ok_or("track.create: 'node' must be an integer")? as usize;
            let attr = match cmd.arg("attr").and_then(|v| v.as_str()) {
                Some("position") | None => TrackAttr::Position,
                Some("width") => TrackAttr::Width,
                Some("color") => TrackAttr::Color,
                Some(o) => return Err(format!("track.create: attr must be position|width|color, got '{}'", o)),
            };
            let tick = cmd.arg("tick").and_then(|v| v.as_i64()).unwrap_or(0);
            if tick.abs() > TICK_LIMIT {
                return Err(format!("track.create: tick {} beyond ±{} limit", tick, TICK_LIMIT));
            }
            let l = doc.line(&line_id)?;
            if l.is_track() {
                return Err(format!("track.create: cannot track a track line '{}'", line_id));
            }
            if node >= l.nodes.len() {
                return Err(format!("track.create: node {} out of range ({} nodes)", node, l.nodes.len()));
            }
            // Existing track on this target? Reject (one writer per output).
            if track_relation_for(doc, &line_id, node, &attr).is_some() {
                return Err(format!("track.create: a track already drives {}#{} {}", line_id, node, attr.name()));
            }
            // First keyframe value: explicit, else the node's current value.
            let value = match cmd.arg("value") {
                Some(v) => v.clone(),
                None => match (&attr, &l.nodes[node]) {
                    (TrackAttr::Position, n) => match n.pos {
                        NodePos::Geom(g) => track_value_for_attr(*&attr, g),
                        NodePos::Tick(_) => unreachable!("checked above"),
                    },
                    (TrackAttr::Width, n) => Value::Num(n.eff_width(l.width)),
                    (TrackAttr::Color, n) => {
                        let c = n.color.unwrap_or(l.color);
                        Value::Arr(vec![
                            Value::Num(c[0] as f64),
                            Value::Num(c[1] as f64),
                            Value::Num(c[2] as f64),
                            Value::Num(c[3] as f64),
                        ])
                    }
                },
            };
            let track_id = auto_track_id(&line_id, node, &attr);
            if doc.line(&track_id).is_ok() {
                return Err(format!("track.create: track line '{}' already exists", track_id));
            }
            let mut tl = Line::new(&track_id);
            tl.tags = vec!["track".to_string()];
            tl.nodes.push(Node::track(tick, value));
            tl.sync_segs();
            doc.lines.push(tl);
            let rel_id = scoped_auto_id(doc, cmd, "r");
            let rel = Relation::new_track(&rel_id, &track_id, &line_id, Some(node), attr.clone());
            doc.relations.push(rel);
            // Undo: delete relation + track line (one internal multi-op inverse).
            let inv = obj_command(
                "track.create@undo",
                &[("relation", Value::Str(rel_id)), ("trackLine", Value::Str(track_id.clone()))],
            );
            Ok(Effect { inverse: inv, summary: format!("create track {} for {}#{} {}", track_id, line_id, node, attr.name()) })
        }

        "track.create@undo" => {
            let rel_id = need_str(cmd, "relation")?.to_string();
            let tl_id = need_str(cmd, "trackLine")?.to_string();
            doc.relations.retain(|r| r.id != rel_id);
            doc.lines.retain(|l| l.id != tl_id);
            Ok(Effect { inverse: obj_command("noop", &[]), summary: format!("undo track.create {}", tl_id) })
        }

        "relation.delete" => {
            let id = need_str(cmd, "id")?.to_string();
            let idx = doc.relations.iter().position(|r| r.id == id).ok_or_else(|| format!("relation '{}' not found", id))?;
            let removed = doc.relations.remove(idx);
            let inv = obj_command(
                "relation.create@restore",
                &[("index", Value::Int(idx as i64)), ("restore", relation_restore_value(&removed))],
            );
            Ok(Effect { inverse: inv, summary: format!("delete relation {}", id) })
        }

        // Internal inverse ops (not in the public registry): restore forms.
        "line.create@restore" => {
            let rv = cmd.arg("restore").ok_or("restore payload missing")?;
            let l = line_from_restore(rv)?;
            doc.lines.push(l.clone());
            let inv = obj_command("line.delete", &[("id", Value::Str(l.id.clone()))]);
            Ok(Effect { inverse: inv, summary: format!("restore line {}", l.id) })
        }
        "relation.create@restore" => {
            let rv = cmd.arg("restore").ok_or("restore payload missing")?;
            let r = relation_from_restore(rv)?;
            match cmd.arg("index").and_then(|v| v.as_i64()) {
                Some(idx) if idx >= 0 => doc.relations.insert((idx as usize).min(doc.relations.len()), r.clone()),
                _ => doc.relations.push(r.clone()),
            }
            let inv = obj_command("relation.delete", &[("id", Value::Str(r.id.clone()))]);
            Ok(Effect { inverse: inv, summary: format!("restore relation {}", r.id) })
        }
        "node.set@dropKey" => {
            // Undo of an auto-key: remove the keyframe at atTick.
            let line_id = need_str(cmd, "line")?.to_string();
            let index = cmd.arg("index").and_then(|v| v.as_i64()).ok_or("index required")? as usize;
            let tick = cmd.arg("atTick").and_then(|v| v.as_i64()).ok_or("atTick required")?;
            let attr = TrackAttr::Position;
            if let Some(rel) = track_relation_for(doc, &line_id, index, &attr) {
                if let Ok(tl) = doc.line_mut(&rel.track_line) {
                    tl.nodes.retain(|n| !matches!(n.pos, NodePos::Tick(t) if t == tick));
                    tl.sync_segs();
                }
            } else if let Some(rel) = track_relation_for(doc, &line_id, index, &TrackAttr::Width) {
                if let Ok(tl) = doc.line_mut(&rel.track_line) {
                    tl.nodes.retain(|n| !matches!(n.pos, NodePos::Tick(t) if t == tick));
                    tl.sync_segs();
                }
            } else if let Some(rel) = track_relation_for(doc, &line_id, index, &TrackAttr::Color) {
                if let Ok(tl) = doc.line_mut(&rel.track_line) {
                    tl.nodes.retain(|n| !matches!(n.pos, NodePos::Tick(t) if t == tick));
                    tl.sync_segs();
                }
            }
            Ok(Effect { inverse: obj_command("noop", &[]), summary: format!("drop key {}#{} @{}", line_id, index, tick) })
        }

        "event.fire" => {
            let name = need_str(cmd, "name")?.to_string();
            if name.is_empty() {
                return Err("event.fire: name must be non-empty".into());
            }
            let tick = cmd.arg("tick").and_then(|v| v.as_i64()).ok_or("event.fire: 'tick' must be an integer")?;
            if tick < 0 {
                return Err(format!("event.fire: tick must be >= 0, got {}", tick));
            }
            let target = match cmd.arg("target").and_then(|v| v.as_str()) {
                Some(t) => {
                    doc.line(t).map_err(|e| format!("event.fire: target '{}': {}", t, e))?;
                    Some(t.to_string())
                }
                None => None,
            };
            let x = cmd.arg("x").and_then(|v| v.as_f64());
            let y = cmd.arg("y").and_then(|v| v.as_f64());
            let explicit_radius = cmd.arg("radius").and_then(|v| v.as_f64());
            let radius = explicit_radius.unwrap_or(12.0);
            let gid = format!("gesture/{}", target.as_deref().unwrap_or("pointer"));
            let prev_gesture = doc.line(&gid).ok().map(line_restore_value);
            let prev = doc
                .line(&gid)
                .ok()
                .and_then(|l| l.nodes.last().and_then(|n| n.value.as_ref()))
                .and_then(|v| v.as_f64())
                .unwrap_or(0.0);
            let phase = compute_event_phase(doc, &doc.events, tick, target.as_deref(), &name, x, y, radius, prev);
            if phase as f64 != prev {
                gesture_upsert(doc, &gid, tick, phase);
            }
            let seq = doc.events.len() as i64;
            doc.events.push(MoEvent { name, tick, seq, target, x, y });
            // Reversible: evaluation f(doc, tick, events) is pure, so popping
            // the recorded event and restoring the v1 gesture lane recovers
            // the exact pre-event world byte-for-byte.
            let mut undo_fields = vec![
                ("seq", Value::Int(seq)),
                ("gestureId", Value::Str(gid)),
                ("prevGesture", prev_gesture.unwrap_or(Value::Null)),
            ];
            if let Some(r) = explicit_radius {
                undo_fields.push(("radius", Value::Num(r)));
            }
            let inv = obj_command("event.fire@undo", &undo_fields);
            Ok(Effect { inverse: inv, summary: "fire event".into() })
        }

        "event.fire@undo" => {
            let seq = cmd.arg("seq").and_then(|v| v.as_i64()).ok_or("event.fire@undo: 'seq' required")?;
            if seq < 0 || (seq as usize) >= doc.events.len() {
                return Err(format!("event.fire@undo: seq {} out of range ({} events)", seq, doc.events.len()));
            }
            let gid = need_str(cmd, "gestureId")?.to_string();
            let prev_gesture = cmd.arg("prevGesture").cloned().unwrap_or(Value::Null);
            let removed = doc.events.remove(seq as usize);
            renumber_events(&mut doc.events);
            match prev_gesture {
                Value::Null => {
                    doc.lines.retain(|l| l.id != gid);
                }
                other => {
                    let restored = line_from_restore(&other)?;
                    if let Some(pos) = doc.lines.iter().position(|l| l.id == gid) {
                        doc.lines[pos] = restored;
                    } else {
                        doc.lines.push(restored);
                    }
                }
            }
            let mut redo_fields = vec![
                ("name", Value::Str(removed.name)),
                ("tick", Value::Int(removed.tick)),
            ];
            if let Some(t) = removed.target {
                redo_fields.push(("target", Value::Str(t)));
            }
            if let Some(xx) = removed.x {
                redo_fields.push(("x", Value::Num(xx)));
            }
            if let Some(yy) = removed.y {
                redo_fields.push(("y", Value::Num(yy)));
            }
            if let Some(r) = cmd.arg("radius").and_then(|v| v.as_f64()) {
                redo_fields.push(("radius", Value::Num(r)));
            }
            Ok(Effect {
                inverse: obj_command("event.fire", &redo_fields),
                summary: format!("undo event #{}", seq),
            })
        }

        "event.delete" => {
            let seq = cmd.arg("seq").and_then(|v| v.as_i64()).ok_or("event.delete: 'seq' must be an integer")?;
            if seq < 0 || (seq as usize) >= doc.events.len() {
                return Err(format!("event.delete: seq {} out of range ({} events)", seq, doc.events.len()));
            }
            let inv = snapshot_events_restore(doc);
            doc.events.remove(seq as usize);
            renumber_events(&mut doc.events);
            rebuild_all_gestures(doc);
            Ok(Effect { inverse: inv, summary: format!("delete event #{}", seq) })
        }

        "event.clear" => {
            let target_filter = match cmd.arg("target") {
                None | Some(Value::Null) => None,
                Some(v) => Some(v.as_str().ok_or("event.clear: 'target' must be a string")?.to_string()),
            };
            let inv = snapshot_events_restore(doc);
            match &target_filter {
                None => {
                    doc.events.clear();
                    doc.lines.retain(|l| !l.id.starts_with("gesture/"));
                    Ok(Effect { inverse: inv, summary: "clear all events".into() })
                }
                Some(t) => {
                    if t == "pointer" {
                        doc.events.retain(|e| e.target.is_some());
                    } else {
                        doc.events.retain(|e| e.target.as_deref() != Some(t.as_str()));
                    }
                    renumber_events(&mut doc.events);
                    rebuild_all_gestures(doc);
                    Ok(Effect { inverse: inv, summary: format!("clear events for {}", t) })
                }
            }
        }

        "event.restore" => {
            let inv = snapshot_events_restore(doc);
            let ev_val = cmd.arg("events").ok_or("event.restore: 'events' missing")?;
            let gs_val = cmd.arg("gestures").and_then(|v| v.as_arr()).ok_or("event.restore: 'gestures' missing")?;
            doc.events = events_from_restore(ev_val)?;
            doc.lines.retain(|l| !l.id.starts_with("gesture/"));
            for slot in gs_val {
                let idx = slot.get("index").and_then(|v| v.as_i64()).ok_or("event.restore: slot index missing")? as usize;
                let lv = slot.get("line").ok_or("event.restore: slot line missing")?;
                let line = line_from_restore(lv)?;
                doc.lines.insert(idx.min(doc.lines.len()), line);
            }
            Ok(Effect { inverse: inv, summary: "restore events".into() })
        }

        "svg.import" => {
            let xml = need_str(cmd, "xml")?.to_string();
            let name_raw = cmd.arg("name").and_then(|v| v.as_str()).unwrap_or("svg").to_string();
            let name: String = name_raw
                .chars()
                .map(|c| if c.is_ascii_alphanumeric() || c == '_' { c } else { '_' })
                .collect();
            let name = if name.is_empty() { "svg".to_string() } else { name };
            let scale = cmd.arg("scale").and_then(|v| v.as_f64()).unwrap_or(1.0);
            if scale <= 0.0 {
                return Err(format!("svg.import: scale must be > 0, got {}", scale));
            }
            let layer = crate::svgimport::import_svg(&xml, &name, scale)?;
            let mut created: Vec<String> = Vec::new();
            let mut l = layer.lines;
            let box_line = layer.box_line;
            created.push(box_line.id.clone());
            for line in l.iter().chain(std::iter::once(&box_line)) {
                if doc.line(&line.id).is_ok() {
                    return Err(format!("svg.import: line id '{}' already exists (use a different name)", line.id));
                }
            }
            for line in l.drain(..) {
                created.push(line.id.clone());
                doc.lines.push(line);
            }
            doc.lines.push(box_line);
            let rel_id = next_auto_id(doc, "r");
            let member_strs: Vec<String> = created[1..].to_vec();
            let members: Vec<&str> = member_strs.iter().map(|s| s.as_str()).collect();
            let rel = Relation::new_group(&rel_id, &created[0], &members, true);
            doc.relations.push(rel);
            let mut full = vec![rel_id];
            full.extend(created.clone());
            let created = full;
            let inv = obj_command(
                "svg.import@undo",
                &[("ids", Value::Arr(created.iter().map(|s| Value::Str(s.clone())).collect()))],
            );
            Ok(Effect {
                inverse: inv,
                summary: format!("import svg '{}' as layer '{}' ({} lines + box + group)", name, created[0], members.len()),
            })
        }

        "svg.import@undo" => {
            let ids = cmd.arg("ids").and_then(|v| v.as_arr()).ok_or("svg.import@undo: 'ids' must be an array")?;
            let _: Vec<String> = ids
                .iter()
                .map(|v| v.as_str().ok_or("svg.import@undo: ids must be strings").map(|s| s.to_string()))
                .collect::<Result<_, _>>()?;
            let idlist: Vec<String> = ids.iter().map(|v| v.as_str().unwrap_or("").to_string()).collect();
            if let Some(rel) = idlist.first() {
                doc.relations.retain(|r| r.id != *rel);
            }
            doc.lines.retain(|l| !idlist.contains(&l.id));
            Ok(Effect { inverse: obj_command("noop", &[]), summary: "undo svg import".into() })
        }

        "noop" => Ok(Effect { inverse: obj_command("noop", &[]), summary: "noop".into() }),

        // -------------------------------------------------------------------
        // B2 styles: named line-attribute templates
        // -------------------------------------------------------------------
        "style.create" => {
            let id = match cmd.arg("id").and_then(|v| v.as_str()) {
                Some(s) => s.to_string(),
                None => scoped_auto_id(doc, cmd, "st"),
            };
            if doc.style(&id).is_ok() {
                return Err(format!("style '{}' already exists", id));
            }
            let mut s = Style::new(&id);
            if let Some(x) = cmd.arg("width").and_then(|v| v.as_f64()) {
                s.width = Some(x);
            }
            if let Some(cv) = cmd.arg("color") {
                s.color = Some(parse_json_color(cv, "style.create color")?);
            }
            if let Some(cv) = cmd.arg("fillColor") {
                s.fill_color = Some(parse_json_color(cv, "style.create fillColor")?);
            }
            if let Some(b) = cmd.arg("strokeOn").and_then(|v| v.as_bool()) {
                s.stroke_on = Some(b);
            }
            if let Some(b) = cmd.arg("fillOn").and_then(|v| v.as_bool()) {
                s.fill_on = Some(b);
            }
            if let Some(bv) = cmd.arg("brush") {
                s.brush = Some(parse_brush_arg(bv, "style.create brush")?);
            }
            let defined = s.width.is_some()
                || s.color.is_some()
                || s.fill_color.is_some()
                || s.stroke_on.is_some()
                || s.fill_on.is_some()
                || s.brush.is_some();
            if !defined {
                return Err("style.create: nothing defined (width/color/fillColor/strokeOn/fillOn/brush)".into());
            }
            let inv = obj_command("style.delete@restore", &[("restore", style_restore_value(&s))]);
            doc.styles.push(s);
            Ok(Effect { inverse: inv, summary: format!("create style {}", id) })
        }

        "style.delete" => {
            let id = need_str(cmd, "id")?.to_string();
            let idx = doc.styles.iter().position(|s| s.id == id).ok_or_else(|| format!("style '{}' not found", id))?;
            let removed = doc.styles.remove(idx);
            let inv = obj_command("style.create@restore", &[("restore", style_restore_value(&removed))]);
            Ok(Effect { inverse: inv, summary: format!("delete style {}", id) })
        }

        "style.set" => {
            let id = need_str(cmd, "id")?.to_string();
            let prev = style_restore_value(doc.style(&id)?);
            let clear_width = cmd
                .arg("width")
                .map(|v| matches!(v, Value::Null))
                .unwrap_or(false);
            let width = if clear_width {
                None
            } else if let Some(v) = cmd.arg("width") {
                Some(
                    v.as_f64()
                        .ok_or_else(|| "style.set: 'width' must be a number or null".to_string())?
                        .max(0.0),
                )
            } else {
                None
            };
            let clear_color = cmd
                .arg("color")
                .map(|v| matches!(v, Value::Null))
                .unwrap_or(false);
            let color = if clear_color {
                None
            } else if let Some(v) = cmd.arg("color") {
                Some(parse_json_color(v, "style.set: color")?)
            } else {
                None
            };
            let clear_fill = cmd
                .arg("fillColor")
                .map(|v| matches!(v, Value::Null))
                .unwrap_or(false);
            let fill_color = if clear_fill {
                None
            } else if let Some(v) = cmd.arg("fillColor") {
                Some(parse_json_color(v, "style.set: fillColor")?)
            } else {
                None
            };
            let clear_stroke_on = cmd
                .arg("strokeOn")
                .map(|v| matches!(v, Value::Null))
                .unwrap_or(false);
            let stroke_on = if clear_stroke_on {
                None
            } else if let Some(v) = cmd.arg("strokeOn") {
                Some(
                    v.as_bool()
                        .ok_or_else(|| "style.set: 'strokeOn' must be bool or null".to_string())?,
                )
            } else {
                None
            };
            let clear_fill_on = cmd
                .arg("fillOn")
                .map(|v| matches!(v, Value::Null))
                .unwrap_or(false);
            let fill_on = if clear_fill_on {
                None
            } else if let Some(v) = cmd.arg("fillOn") {
                Some(
                    v.as_bool()
                        .ok_or_else(|| "style.set: 'fillOn' must be bool or null".to_string())?,
                )
            } else {
                None
            };
            let clear_brush = cmd
                .arg("brush")
                .map(|v| matches!(v, Value::Null))
                .unwrap_or(false);
            let brush_update = if clear_brush {
                Some(None)
            } else if let Some(bv) = cmd.arg("brush") {
                let mut tmp = Value::obj();
                tmp.set("id", Value::Str(id.clone()));
                tmp.set("brush", bv.clone());
                Some(format::style_from_value(&tmp)?.brush)
            } else {
                None
            };

            let st = doc.style_mut(&id)?;
            if clear_width {
                st.width = None;
            } else if let Some(w) = width {
                st.width = Some(w);
            }
            if clear_color {
                st.color = None;
            } else if let Some(c) = color {
                st.color = Some(c);
            }
            if clear_fill {
                st.fill_color = None;
            } else if let Some(fc) = fill_color {
                st.fill_color = Some(fc);
            }
            if clear_stroke_on {
                st.stroke_on = None;
            } else if let Some(so) = stroke_on {
                st.stroke_on = Some(so);
            }
            if clear_fill_on {
                st.fill_on = None;
            } else if let Some(fo) = fill_on {
                st.fill_on = Some(fo);
            }
            if let Some(b) = brush_update {
                st.brush = b;
            }
            let inv = obj_command("style.set@restore", &[("restore", prev)]);
            Ok(Effect {
                inverse: inv,
                summary: format!("set style {}", id),
            })
        }

        "style.set@restore" => {
            let raw = cmd
                .arg("restore")
                .ok_or_else(|| "style.set@restore: missing 'restore'".to_string())?;
            let restored = format::style_from_value(raw)?;
            let id = restored.id.clone();
            let prev = style_restore_value(doc.style(&id)?);
            let slot = doc.style_mut(&id)?;
            *slot = restored;
            let inv = obj_command("style.set@restore", &[("restore", prev)]);
            Ok(Effect {
                inverse: inv,
                summary: format!("restore style {}", id),
            })
        }

        "style.apply" => {
            let sid = need_str(cmd, "id")?.to_string();
            let line_id = need_str(cmd, "line")?.to_string();
            let s = doc.style(&sid)?.clone();
            doc.line(&line_id)?;
            // Undo carries the complete pre-apply line-level state.
            let mut inv = Value::obj();
            inv.set("op", Value::Str("style.apply@undo".into()));
            inv.set("line", Value::Str(line_id.clone()));
            {
                let l = doc.line(&line_id)?;
                inv.set("width", Value::Num(l.width));
                inv.set("color", color_arr(l.color));
                inv.set("fillColor", color_arr(l.fill_color));
                inv.set("strokeOn", Value::Bool(l.stroke_on));
                inv.set("fillOn", Value::Bool(l.fill_on));
                inv.set("brush", l.brush.as_ref().map(|b| format::brush_to_value(b)).unwrap_or(Value::Null));
            }
            // Defined template fields copy over; undefined fields leave the line alone.
            let l = doc.line_mut(&line_id)?;
            if let Some(x) = s.width {
                l.width = x;
            }
            if let Some(x) = s.color {
                l.color = x;
            }
            if let Some(x) = s.fill_color {
                l.fill_color = x;
            }
            if let Some(x) = s.stroke_on {
                l.stroke_on = x;
            }
            if let Some(x) = s.fill_on {
                l.fill_on = x;
            }
            if s.brush.is_some() {
                l.brush = s.brush.clone();
            }
            Ok(Effect { inverse: value_to_command(&inv)?, summary: format!("apply style {} to {}", sid, line_id) })
        }

        "style.apply@undo" => {
            let line_id = need_str(cmd, "line")?.to_string();
            let l = doc.line_mut(&line_id)?;
            for (k, v) in &cmd.args {
                match k.as_str() {
                    "line" => {}
                    "width" => l.width = v.as_f64().ok_or("bad undo width")?,
                    "color" => l.color = parse_json_color(v, "undo color")?,
                    "fillColor" => l.fill_color = parse_json_color(v, "undo fillColor")?,
                    "strokeOn" => l.stroke_on = v.as_bool().ok_or("bad undo strokeOn")?,
                    "fillOn" => l.fill_on = v.as_bool().ok_or("bad undo fillOn")?,
                    "brush" => {
                        l.brush = if matches!(v, Value::Null) {
                            None
                        } else {
                            Some(parse_brush_arg(v, "undo brush")?)
                        };
                    }
                    other => return Err(format!("style.apply@undo: unknown field '{}'", other)),
                }
            }
            Ok(Effect { inverse: obj_command("noop", &[]), summary: format!("undo style apply on {}", line_id) })
        }

        "style.create@restore" => {
            let rv = cmd.arg("restore").ok_or("restore payload missing")?;
            let s = format::style_from_value(rv)?;
            doc.styles.push(s.clone());
            Ok(Effect { inverse: obj_command("style.delete", &[("id", Value::Str(s.id.clone()))]), summary: format!("restore style {}", s.id) })
        }

        "style.delete@restore" => {
            let rv = cmd.arg("restore").ok_or("restore payload missing")?;
            let s = format::style_from_value(rv)?;
            doc.styles.push(s);
            Ok(Effect { inverse: obj_command("noop", &[]), summary: "undo style delete".into() })
        }

        // -------------------------------------------------------------------
        // D12/D16 RenderBind shape commands
        // -------------------------------------------------------------------
        "shape.create" => {
            let id = match cmd.arg("id").and_then(|v| v.as_str()) {
                Some(s) => s.to_string(),
                None => scoped_auto_id(doc, cmd, "sh"),
            };
            if doc.shape(&id).is_ok() {
                return Err(format!("shape '{}' already exists", id));
            }
            let curve = need_str(cmd, "curve")?.to_string();
            let c_line = doc.line(&curve)?;
            if c_line.is_track() {
                return Err(format!("shape.create: curve '{}' must be geometric, not a track", curve));
            }
            let mut sh = RenderBind::new(&id, &curve);
            if let Some(u) = cmd.arg("fromU").and_then(|v| v.as_i64()) {
                sh.from_u = Some(u);
            }
            if let Some(u) = cmd.arg("toU").and_then(|v| v.as_i64()) {
                sh.to_u = Some(u);
            }
            if let Some(d) = cmd.arg("dir").and_then(|v| v.as_i64()) {
                if d != 1 && d != -1 {
                    return Err(format!("shape.create: dir must be +1 or -1, got {}", d));
                }
                sh.dir = d as i8;
            }
            if let Some(b) = cmd.arg("strokeOn").and_then(|v| v.as_bool()) {
                sh.stroke_on = b;
            }
            if let Some(b) = cmd.arg("fillOn").and_then(|v| v.as_bool()) {
                sh.fill_on = b;
            }
            if let Some(w) = cmd.arg("width").and_then(|v| v.as_f64()) {
                sh.width = w;
            }
            if let Some(cv) = cmd.arg("strokeColor") {
                sh.stroke_color = parse_json_color(cv, "shape.create strokeColor")?;
            }
            if let Some(cv) = cmd.arg("fillColor") {
                sh.fill_color = parse_json_color(cv, "shape.create fillColor")?;
            }
            if let Some(t) = cmd.arg("texture").and_then(|v| v.as_str()) {
                sh.texture = Some(t.to_string());
            }
            if let Some(wp) = cmd.arg("widthProfile").and_then(|v| v.as_str()) {
                sh.width_profile = Some(wp.to_string());
            }
            if let Some(cp) = cmd.arg("colorProfile").and_then(|v| v.as_str()) {
                sh.color_profile = Some(cp.to_string());
            }
            if let Some(z) = cmd.arg("zOrder").and_then(|v| v.as_i64()) {
                sh.z_order = z;
            }
            if let Some(v) = cmd.arg("paintRef") {
                if !matches!(v, Value::Null) {
                    let pr = v
                        .as_str()
                        .ok_or_else(|| "shape.create: 'paintRef' must be string or null".to_string())?;
                    doc.style(pr)?;
                    sh.paint_ref = Some(pr.to_string());
                }
            }
            if let Some(vis) = cmd.arg("visible").and_then(|v| v.as_bool()) {
                sh.visible = vis;
            }
            let inv = obj_command("shape.delete", &[("id", Value::Str(id.clone()))]);
            doc.shapes.push(sh);
            Ok(Effect { inverse: inv, summary: format!("create shape {} on {}", id, curve) })
        }

        "shape.set" => {
            let id = need_str(cmd, "id")?.to_string();
            let paint_ref_update = match cmd.arg("paintRef") {
                Some(Value::Null) => Some(None),
                Some(v) => {
                    let pr = v
                        .as_str()
                        .ok_or_else(|| "shape.set: 'paintRef' must be string or null".to_string())?;
                    doc.style(pr)?;
                    Some(Some(pr.to_string()))
                }
                None => None,
            };
            let sh = doc.shape_mut(&id)?;
            let prev = format::shape_to_value(sh);
            if let Some(next_pr) = paint_ref_update {
                sh.paint_ref = next_pr;
            }
            if let Some(b) = cmd.arg("strokeOn").and_then(|v| v.as_bool()) {
                sh.stroke_on = b;
            }
            if let Some(b) = cmd.arg("fillOn").and_then(|v| v.as_bool()) {
                sh.fill_on = b;
            }
            if let Some(w) = cmd.arg("width").and_then(|v| v.as_f64()) {
                sh.width = w;
            }
            if let Some(cv) = cmd.arg("strokeColor") {
                sh.stroke_color = parse_json_color(cv, "shape.set strokeColor")?;
            }
            if let Some(cv) = cmd.arg("fillColor") {
                sh.fill_color = parse_json_color(cv, "shape.set fillColor")?;
            }
            if let Some(wp) = cmd.arg("widthProfile") {
                sh.width_profile = if matches!(wp, Value::Null) {
                    None
                } else {
                    Some(wp.as_str().ok_or("shape.set widthProfile must be string or null")?.to_string())
                };
            }
            if let Some(cp) = cmd.arg("colorProfile") {
                sh.color_profile = if matches!(cp, Value::Null) {
                    None
                } else {
                    Some(cp.as_str().ok_or("shape.set colorProfile must be string or null")?.to_string())
                };
            }
            if let Some(z) = cmd.arg("zOrder").and_then(|v| v.as_i64()) {
                sh.z_order = z;
            }
            if let Some(vis) = cmd.arg("visible").and_then(|v| v.as_bool()) {
                sh.visible = vis;
            }
            let inv = obj_command("shape.set@restore", &[("restore", prev)]);
            Ok(Effect { inverse: inv, summary: format!("set shape {}", id) })
        }

        "shape.set@restore" => {
            let rv = cmd.arg("restore").ok_or("shape.set@restore: restore payload missing")?;
            let restored = format::shape_from_value(rv)?;
            let sh = doc.shape_mut(&restored.id)?;
            *sh = restored;
            Ok(Effect { inverse: obj_command("noop", &[]), summary: "restore shape".into() })
        }

        "shape.delete" => {
            let id = need_str(cmd, "id")?.to_string();
            let idx = doc.shapes.iter().position(|s| s.id == id).ok_or_else(|| format!("shape '{}' not found", id))?;
            let removed = doc.shapes.remove(idx);
            let inv = obj_command(
                "shape.create@restore",
                &[
                    ("restore", format::shape_to_value(&removed)),
                    ("index", Value::Int(idx as i64)),
                ],
            );
            Ok(Effect { inverse: inv, summary: format!("delete shape {}", id) })
        }

        "shape.create@restore" => {
            let rv = cmd.arg("restore").ok_or("shape.create@restore: restore payload missing")?;
            let sh = format::shape_from_value(rv)?;
            let id = sh.id.clone();
            let idx = cmd.arg("index").and_then(|v| v.as_i64()).map(|i| i as usize).unwrap_or(doc.shapes.len()).min(doc.shapes.len());
            doc.shapes.insert(idx, sh);
            Ok(Effect { inverse: obj_command("shape.delete", &[("id", Value::Str(id.clone()))]), summary: format!("restore shape {}", id) })
        }

        "tx" => {
            let intent = match cmd.arg("intent") {
                None | Some(Value::Null) => None,
                Some(Value::Str(s)) => Some(s.clone()),
                Some(_) => return Err("tx: 'intent' must be a string".to_string()),
            };
            let cmds_val = cmd
                .arg("cmds")
                .and_then(|v| v.as_arr())
                .ok_or_else(|| "tx requires a 'cmds' array".to_string())?;
            let snapshot = doc.clone();
            let mut inverses = Vec::with_capacity(cmds_val.len());
            for (idx, cv) in cmds_val.iter().enumerate() {
                let sub = match value_to_command(cv) {
                    Ok(c) => c,
                    Err(e) => {
                        *doc = snapshot;
                        return Err(format!("tx.cmds[{}]: {}", idx, e));
                    }
                };
                match apply(doc, &sub) {
                    Ok(eff) => inverses.push(eff.inverse),
                    Err(e) => {
                        *doc = snapshot;
                        return Err(format!("tx.cmds[{}] ('{}') rolled back: {}", idx, sub.op, e));
                    }
                }
            }
            inverses.reverse();
            let inv_arr = Value::Arr(inverses.into_iter().map(|c| c.to_value()).collect());
            let inverse = match &intent {
                Some(tag) => obj_command(
                    "tx",
                    &[
                        ("intent", Value::Str(format!("undo:{}", tag))),
                        ("cmds", inv_arr),
                    ],
                ),
                None => obj_command("tx", &[("cmds", inv_arr)]),
            };
            let summary = match &intent {
                Some(tag) => format!("tx '{}' ({} cmds)", tag, cmds_val.len()),
                None => format!("tx ({} cmds)", cmds_val.len()),
            };
            Ok(Effect { inverse, summary })
        }

        other => Err(format!("unknown command '{}' (protocol v{}; see registry)", other, PROTOCOL_VERSION)),
    }
}

// ---------------------------------------------------------------------------
// Pure 3-tuple addressing helpers (Promote-on-Address anchors, 1D `u`, actors)
// ---------------------------------------------------------------------------

/// Scoped deterministic auto id: `"{actor}/{prefix}{N}"` when the command
/// carries an `actor`, bare `"{prefix}{N}"` otherwise (C5 collaborative merge:
/// two actors never mint the same id, so their streams commute).
fn scoped_auto_id(doc: &Document, cmd: &Command, prefix: &str) -> String {
    match cmd.arg("actor").and_then(|v| v.as_str()) {
        Some(a) if !a.is_empty() => next_auto_id(doc, &format!("{}/{}", a, prefix)),
        _ => next_auto_id(doc, prefix),
    }
}

/// Context line key of a command's top-level node references.
fn top_context_line(cmd: &Command) -> Option<String> {
    for key in ["line", "emitter", "target"] {
        if let Some(s) = cmd.arg(key).and_then(|v| v.as_str()) {
            return Some(s.to_string());
        }
    }
    None
}

fn resolve_knot_u(doc: &Document, line: Option<&str>, u: i64, ctx: &str) -> Result<Value, String> {
    let lid = line.ok_or_else(|| format!("{}: knot u={} needs a line context", ctx, u))?;
    let l = doc.line(lid)?;
    let idx = l
        .find_knot_by_u(u)
        .ok_or_else(|| format!("{}: line '{}' has no knot at u={}", ctx, lid, u))?;
    Ok(Value::Int(idx as i64))
}

fn resolve_anchor_name(doc: &Document, line: Option<&str>, name: &str, ctx: &str) -> Result<Value, String> {
    let lid = line.ok_or_else(|| format!("{}: anchor '{}' needs a line context", ctx, name))?;
    let l = doc.line(lid)?;
    let idx = l
        .find_anchor_slot(name)
        .ok_or_else(|| format!("{}: line '{}' has no anchor '{}'", ctx, lid, name))?;
    Ok(Value::Int(idx as i64))
}

fn try_resolve_knot_spec(doc: &Document, line: Option<&str>, v: &Value, ctx: &str) -> Result<Option<Value>, String> {
    match v {
        Value::Str(name) => Ok(Some(resolve_anchor_name(doc, line, name, ctx)?)),
        Value::Obj(_) => {
            if let Some(u) = v.get("u").and_then(|x| x.as_i64()) {
                Ok(Some(resolve_knot_u(doc, line, u, ctx)?))
            } else {
                Ok(None)
            }
        }
        _ => Ok(None),
    }
}

/// Recursively rewrite D18 `{"u": i64}` knot coordinates and legacy anchor-name
/// references (`node`/`index`, entries of `pins`) to the knot's current internal
/// SoA slot, using the nearest enclosing `line` as context.
fn resolve_refs_in(doc: &Document, v: &Value, line: Option<&str>, ctx: &str) -> Result<Value, String> {
    match v {
        Value::Obj(fields) => {
            let own = fields.iter().find(|(k, _)| k == "line").and_then(|(_, x)| x.as_str()).map(|s| s.to_string());
            let here = own.as_deref().or(line);
            let mut out = Value::obj();
            for (k, x) in fields {
                let nv = match k.as_str() {
                    "node" | "index" => match try_resolve_knot_spec(doc, here, x, ctx)? {
                        Some(resolved) => resolved,
                        None => resolve_refs_in(doc, x, here, ctx)?,
                    },
                    "pins" => {
                        if let Value::Arr(items) = x {
                            let mut arr = Vec::new();
                            for it in items {
                                arr.push(match try_resolve_knot_spec(doc, here, it, ctx)? {
                                    Some(resolved) => resolved,
                                    None => it.clone(),
                                });
                            }
                            Value::Arr(arr)
                        } else {
                            resolve_refs_in(doc, x, here, ctx)?
                        }
                    }
                    _ => resolve_refs_in(doc, x, here, ctx)?,
                };
                out.set(k, nv);
            }
            Ok(out)
        }
        Value::Arr(items) => Ok(Value::Arr(
            items.iter().map(|it| resolve_refs_in(doc, it, line, ctx)).collect::<Result<Vec<_>, _>>()?,
        )),
        o => Ok(o.clone()),
    }
}

fn resolve_anchor_refs(doc: &Document, cmd: &Command) -> Result<Command, String> {
    let ctx_line = top_context_line(cmd);
    let mut args = Vec::new();
    for (k, v) in &cmd.args {
        let nv = match k.as_str() {
            "node" | "index" => match try_resolve_knot_spec(doc, ctx_line.as_deref(), v, &cmd.op)? {
                Some(resolved) => resolved,
                None => resolve_refs_in(doc, v, ctx_line.as_deref(), &cmd.op)?,
            },
            "pins" if matches!(v, Value::Arr(_)) => {
                let mut o = Value::obj();
                if let Some(l) = &ctx_line {
                    o.set("line", Value::Str(l.clone()));
                }
                o.set("pins", v.clone());
                resolve_refs_in(doc, &o, None, &cmd.op)?.get("pins").cloned().unwrap_or(Value::Null)
            }
            _ => resolve_refs_in(doc, v, ctx_line.as_deref(), &cmd.op)?,
        };
        args.push((k.clone(), nv));
    }
    Ok(Command { op: cmd.op.clone(), args })
}

/// Remap every relation's node index on `line` through `f`; `f` returning
/// `None` means the knot disappears — rejected when a relation still binds it
/// (relations address the knot entity; deleting it would dangle the edge).
fn remap_relation_nodes(doc: &mut Document, line: &str, f: &dyn Fn(usize) -> Option<usize>) -> Result<(), String> {
    let map = |n: usize, rid: &str| f(n).ok_or_else(|| format!("knot {}#{} is referenced by relation '{}' — delete or retarget the relation first", line, n, rid));
    // Dry-run check first so a rejection leaves the document untouched.
    let mut staged = doc.relations.clone();
    for r in &mut staged {
        let rid = r.id.clone();
        if r.kind == RelationKind::Track && r.track_target_line == line {
            if let Some(n) = r.track_target_node {
                r.track_target_node = Some(map(n, &rid)?);
            }
        }
        if r.kind == RelationKind::Share {
            if r.share_driver.0 == line {
                r.share_driver.1 = map(r.share_driver.1, &rid)?;
            }
            if r.share_driven.0 == line {
                r.share_driven.1 = map(r.share_driven.1, &rid)?;
            }
        }
        if r.kind == RelationKind::Sim {
            let on_sim = r.sim_line == line;
            for a in &mut r.sim_anchors {
                if on_sim {
                    a.0 = map(a.0, &rid)?;
                }
                if a.1 == line {
                    a.2 = map(a.2, &rid)?;
                }
            }
        }
        if r.kind == RelationKind::Particles && r.part_emitter == line {
            r.part_node = map(r.part_node, &rid)?;
        }
        if r.kind == RelationKind::Oscillate && r.osc_target == line {
            if let Some(n) = r.osc_node {
                r.osc_node = Some(map(n, &rid)?);
            }
        }
        if r.kind == RelationKind::Respond {
            if let Some(g) = &mut r.resp_guard {
                if g.line == line {
                    if let Some(n) = g.node {
                        g.node = Some(map(n, &rid)?);
                    }
                }
            }
            for a in &mut r.resp_actions {
                match a {
                    RespondAction::WriteWidth { line: l, node, .. } | RespondAction::WritePosition { line: l, node, .. } => {
                        if l == line {
                            if let Some(n) = node {
                                *node = Some(map(*n, &rid)?);
                            }
                        }
                    }
                    RespondAction::Fire { .. } | RespondAction::EmitEffect { .. } => {}
                }
            }
        }
        if r.kind == RelationKind::Constraint && r.const_line == line {
            for p in &mut r.const_pins {
                *p = map(*p, &rid)?;
            }
        }
    }
    doc.relations = staged;
    Ok(())
}

/// Default `u` for a knot inserted at slot `idx` (integer midpoint
/// subdivision; extrapolate one `KNOT_U_STEP` at either end).
fn default_insert_u(l: &Line, idx: usize) -> Result<i64, String> {
    let n = l.nodes.len();
    if n == 0 {
        return Ok(0);
    }
    if idx == 0 {
        return Ok(l.knot_u(0).saturating_sub(KNOT_U_STEP));
    }
    if idx >= n {
        return Ok(l.knot_u(n - 1).saturating_add(KNOT_U_STEP));
    }
    let (a, b) = (l.knot_u(idx - 1), l.knot_u(idx));
    let mid = a + (b - a).div_euclid(2);
    if mid <= a {
        return Err(format!("no integer u left between {} and {} on line '{}'", a, b, l.id));
    }
    Ok(mid)
}

/// Topology splice: insert knot `n` at slot `idx`, splitting segment
/// `idx-1` (its attributes are cloned unless `seg` is given), keeping every
/// surviving knot's `u` and remapping relation indices `>= idx` by +1.
fn splice_insert_knot(doc: &mut Document, line_id: &str, idx: usize, n: Node, seg: Option<SegAttrs>) -> Result<(), String> {
    {
        let l = doc.line(line_id)?;
        if idx > l.nodes.len() {
            return Err(format!("insert slot {} out of range ({} nodes)", idx, l.nodes.len()));
        }
        if let Some(a) = &n.anchor {
            if l.find_anchor_slot(a).is_some() {
                return Err(format!("line '{}' already has anchor '{}'", line_id, a));
            }
        }
    }
    remap_relation_nodes(doc, line_id, &|k| Some(if k >= idx { k + 1 } else { k }))?;
    let l = doc.line_mut(line_id)?;
    let seg = seg.unwrap_or_else(|| {
        if idx > 0 {
            l.segs.get(idx - 1).cloned().unwrap_or_default()
        } else {
            l.segs.first().cloned().unwrap_or_default()
        }
    });
    let had_segs = !l.nodes.is_empty();
    l.nodes.insert(idx, n);
    if had_segs {
        let at = if l.closed { idx.min(l.segs.len()) } else { idx.min(l.segs.len()) };
        l.segs.insert(at, seg);
    }
    l.sync_segs();
    Ok(())
}

/// Topology splice: delete knot `idx` (and the segment leaving it), keeping
/// surviving knots' `u`; rejected when a relation binds the knot. Returns the
/// removed node and segment (for exact inverses).
fn splice_delete_knot(doc: &mut Document, line_id: &str, idx: usize) -> Result<(Node, Option<SegAttrs>), String> {
    {
        let l = doc.line(line_id)?;
        if idx >= l.nodes.len() {
            return Err(format!("knot slot {} out of range ({} nodes)", idx, l.nodes.len()));
        }
        if !l.is_track() && l.nodes.len() <= 2 {
            return Err("a geometric line must keep at least 2 nodes".into());
        }
    }
    remap_relation_nodes(doc, line_id, &|k| if k == idx { None } else if k > idx { Some(k - 1) } else { Some(k) })?;
    let l = doc.line_mut(line_id)?;
    let removed = l.nodes.remove(idx);
    let seg = if l.segs.is_empty() {
        None
    } else {
        let at = idx.min(l.segs.len() - 1);
        Some(l.segs.remove(at))
    };
    l.sync_segs();
    Ok((removed, seg))
}

fn seg_value(s: &SegAttrs) -> Value {
    let mut o = Value::obj();
    o.set("type", Value::Str(match s.seg_type { SegType::Straight => "straight", SegType::Curve => "curve" }.into()));
    o.set("visible", Value::Bool(s.visible));
    if let Some(i) = &s.interp {
        o.set("interp", interp_value(i));
    }
    o
}

fn seg_from_value(v: &Value, ctx: &str) -> Result<SegAttrs, String> {
    let mut s = SegAttrs::default();
    if let Some(t) = v.get("type").and_then(|x| x.as_str()) {
        s.seg_type = match t {
            "straight" => SegType::Straight,
            "curve" => SegType::Curve,
            o => return Err(format!("{}: unknown segment type '{}'", ctx, o)),
        };
    }
    if let Some(b) = v.get("visible").and_then(|x| x.as_bool()) {
        s.visible = b;
    }
    if let Some(iv) = v.get("interp") {
        let im = iv.get("im").and_then(|x| x.as_i64()).ok_or_else(|| format!("{}: interp.im required", ctx))?;
        let mut b = None;
        if let Some(bv) = iv.get("b").and_then(|x| x.as_arr()) {
            let mut handles = Vec::new();
            for hv in bv {
                let mut h = BezierHandle::default_handle();
                if let Some(x) = hv.get("ao").and_then(|x| x.as_f64()) { h.ao = x; }
                if let Some(x) = hv.get("ai").and_then(|x| x.as_f64()) { h.ai = x; }
                if let Some(x) = hv.get("po").and_then(|x| x.as_f64()) { h.po = x; }
                if let Some(x) = hv.get("pi").and_then(|x| x.as_f64()) { h.pi = x; }
                handles.push(h);
            }
            b = Some(handles);
        }
        s.interp = Some(Interp { im, b });
    }
    Ok(s)
}

/// Validate a paint-profile reference (`widthProfile` arity 1, `colorProfile` arity 3/4).
fn parse_profile_ref(doc: &Document, v: &Value, key: &str) -> Result<Option<String>, String> {
    if matches!(v, Value::Null) {
        return Ok(None);
    }
    let id = v.as_str().ok_or_else(|| format!("{} must be a track line id or null", key))?;
    let l = doc.line(id).map_err(|e| format!("{}: {}", key, e))?;
    if !l.is_track() {
        return Err(format!("{}: '{}' must be a track (1D control) line", key, id));
    }
    Ok(Some(id.to_string()))
}

fn style_restore_value(s: &Style) -> Value {
    let mut doc = Document::default();
    doc.styles.push(s.clone());
    let v = format::doc_to_value(&doc);
    v.get("styles").and_then(|x| x.as_arr()).and_then(|a| a.first()).cloned().unwrap_or(Value::obj())
}

fn color_arr(c: [u8; 4]) -> Value {
    Value::Arr(c.iter().map(|b| Value::Int(*b as i64)).collect())
}
fn vec3_value(v: Vec3) -> Value {
    Value::Arr(vec![Value::Num(v.x), Value::Num(v.y), Value::Num(v.z)])
}
fn interp_value(i: &Interp) -> Value {
    let mut o = Value::obj();
    o.set("im", Value::Int(i.im));
    if let Some(b) = &i.b {
        o.set(
            "b",
            Value::Arr(
                b.iter()
                    .map(|h| {
                        let mut ho = Value::obj();
                        ho.set("ao", Value::Num(h.ao));
                        ho.set("ai", Value::Num(h.ai));
                        ho.set("po", Value::Num(h.po));
                        ho.set("pi", Value::Num(h.pi));
                        ho
                    })
                    .collect(),
            ),
        );
    }
    o
}
fn node_value(n: &Node) -> Value {
    let mut o = Value::obj();
    o.set("p", value_of_pos(&n.pos));
    if matches!(n.pos, NodePos::Geom(_)) {
        o.set("u", Value::Int(n.u));
    }
    if let Some(a) = &n.anchor {
        o.set("anchor", Value::Str(a.clone()));
    }
    if let Some(w) = n.width {
        o.set("w", Value::Num(w));
    }
    if let Some(pr) = n.pressure {
        o.set("pr", Value::Num(pr));
    }
    if let Some(uv) = n.uv {
        o.set("uv", Value::Arr(vec![Value::Num(uv[0]), Value::Num(uv[1])]));
    }
    if let Some(c) = n.color {
        o.set("c", color_arr(c));
    }
    if let Some(h) = n.handle_in {
        o.set("hi", vec3_value(h));
    }
    if let Some(h) = n.handle_out {
        o.set("ho", vec3_value(h));
    }
    if let Some(v) = &n.value {
        o.set("v", v.clone());
    }
    o
}

fn line_restore_value(l: &Line) -> Value {
    // Reuse the format serializer by converting the line through a doc value.
    let mut doc = Document::default();
    doc.lines.push(l.clone());
    let v = format::doc_to_value(&doc);
    v.get("lines").and_then(|x| x.as_arr()).and_then(|a| a.first()).cloned().unwrap_or(Value::obj())
}

fn line_from_restore(v: &Value) -> Result<Line, String> {
    // Route through the document parser for full fidelity (unknown keys ride along).
    let full = {
        let mut full = Value::obj();
        full.set("format", Value::Str("mo2d".into()));
        full.set("version", Value::Int(1));
        full.set("minReader", Value::Int(1));
        full.set("generator", Value::Str("mo2d 0.1.0".into()));
        full.set("root", Value::obj());
        full.set("lines", Value::Arr(vec![v.clone()]));
        full.set("relations", Value::Arr(vec![]));
        full
    };
    let doc = format::doc_from_value(&full)?;
    doc.lines.into_iter().next().ok_or_else(|| "restore: no line parsed".to_string())
}

fn relation_restore_value(r: &Relation) -> Value {
    let mut doc = Document::default();
    doc.relations.push(r.clone());
    let v = format::doc_to_value(&doc);
    v.get("relations").and_then(|x| x.as_arr()).and_then(|a| a.first()).cloned().unwrap_or(Value::obj())
}

fn relation_from_restore(v: &Value) -> Result<Relation, String> {
    let mut full = Value::obj();
    full.set("format", Value::Str("mo2d".into()));
    full.set("version", Value::Int(1));
    full.set("minReader", Value::Int(1));
    full.set("generator", Value::Str("mo2d 0.1.0".into()));
    full.set("root", Value::obj());
    full.set("lines", Value::Arr(vec![]));
    full.set("relations", Value::Arr(vec![v.clone()]));
    let doc = format::doc_from_value(&full)?;
    doc.relations.into_iter().next().ok_or_else(|| "restore: no relation parsed".to_string())
}

fn obj_command(op: &str, fields: &[(&str, Value)]) -> Command {
    Command {
        op: op.to_string(),
        args: fields.iter().map(|(k, v)| (k.to_string(), v.clone())).collect(),
    }
}

fn value_to_command(v: &Value) -> Result<Command, String> {
    let op = v.get("op").and_then(|x| x.as_str()).ok_or("inverse: missing op")?.to_string();
    let args = match v {
        Value::Obj(fields) => fields.iter().filter(|(k, _)| k != "op").cloned().collect(),
        _ => Vec::new(),
    };
    Ok(Command { op, args })
}

/// Apply a stream of commands; on the first error the document is untouched
/// (all-or-nothing batch, checked by the determinism gate).
pub fn apply_stream(doc: &mut Document, cmds: &[Command]) -> Result<Vec<Effect>, String> {
    let backup = doc.clone();
    let mut effects = Vec::with_capacity(cmds.len());
    for (i, cmd) in cmds.iter().enumerate() {
        match apply(doc, cmd) {
            Ok(e) => effects.push(e),
            Err(e) => {
                *doc = backup;
                return Err(format!("cmds[{}] ({}): {}", i, cmd.op, e));
            }
        }
    }
    Ok(effects)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn op(text: &str) -> Vec<Command> {
        parse_stream(text).unwrap()
    }

    #[test]
    fn version_gate() {
        assert!(parse_stream(r#"{"v":2,"cmds":[]}"#).is_err(), "future protocol versions must be rejected, not guessed");
        assert!(parse_stream(r#"{"cmds":[]}"#).is_err(), "missing version must be rejected");
    }

    #[test]
    fn create_and_inverse() {
        let mut doc = Document::default();
        let cmds = op(r#"{"v":1,"cmds":[{"op":"line.create","id":"body","nodes":[{"p":[0,0,0]},{"p":[100,0,0]}]}]}"#);
        let effects = apply_stream(&mut doc, &cmds).unwrap();
        assert_eq!(doc.lines.len(), 1);
        let undo = apply(&mut doc, &effects[0].inverse).unwrap();
        assert_eq!(doc.lines.len(), 0);
        let _ = apply(&mut doc, &undo.inverse).unwrap();
        assert_eq!(doc.lines.len(), 1);
    }

    #[test]
    fn all_or_nothing() {
        let mut doc = Document::default();
        let cmds = op(r#"{"v":1,"cmds":[{"op":"line.create","id":"a","nodes":[{"p":[0,0,0]},{"p":[1,0,0]}]},{"op":"bogus.op"}]}"#);
        let err = apply_stream(&mut doc, &cmds).unwrap_err();
        assert!(err.contains("bogus.op"));
        assert_eq!(doc.lines.len(), 0, "failed batch must leave the document untouched");
    }

    #[test]
    fn autokey_upserts_sorted() {
        let mut doc = Document::default();
        let cmds = op(
            r#"{"v":1,"cmds":[
              {"op":"line.create","id":"skel","tags":["skeleton"],"nodes":[{"p":[0,0,0]},{"p":[50,0,0]},{"p":[100,0,0]}]},
              {"op":"line.create","id":"trk_skel_2_position","tags":["track"],"nodes":[{"p":[0],"v":[0,0,0]},{"p":[254016000000],"v":[10,20,0]}]},
              {"op":"relation.create","id":"r1","type":"track","trackLine":"trk_skel_2_position","target":{"line":"skel","node":2,"attr":"position"}}
            ]}"#,
        );
        apply_stream(&mut doc, &cmds).unwrap();
        // auto-key in the middle
        let key = op(r#"{"v":1,"cmds":[{"op":"node.set","line":"skel","index":2,"p":[5,5,0],"atTick":127008000000}]}"#);
        apply_stream(&mut doc, &key).unwrap();
        let tl = doc.line("trk_skel_2_position").unwrap();
        let ticks: Vec<i64> = tl.nodes.iter().map(|n| n.pos.tick().unwrap()).collect();
        assert_eq!(ticks, vec![0, 127008000000, 254016000000], "keyframes stay tick-ascending after upsert");
    }
}

// ---------------------------------------------------------------------------
// C8 gesture lines — materialized event timelines (read-only)
// ---------------------------------------------------------------------------

/// `gesture/` lines are read-only: they are materialized event timelines and
/// no command may create/edit them directly (only `event.fire` writes them).
pub fn ensure_gesture_readonly(id: &str, op: &str) -> Result<(), String> {
    if id.starts_with("gesture/") {
        Err(format!(
            "{}: gesture/ lines are read-only materialized events ('{}')",
            op, id
        ))
    } else {
        Ok(())
    }
}

/// Create-if-absent the gesture line and upsert the phase key at `tick`
/// (nodes stay strictly ascending by tick; same-tick re-fires overwrite).
/// Every segment is step-interpolated (im=3) — phases hold until the next.
fn gesture_upsert(doc: &mut Document, line_id: &str, tick: i64, phase: i64) {
    if doc.line(line_id).is_err() {
        let mut tl = Line::new(line_id);
        tl.tags = vec!["track".to_string(), "gesture".to_string()];
        tl.nodes.push(Node::track(tick, Value::Num(phase as f64)));
        tl.sync_segs();
        for sg in &mut tl.segs {
            sg.interp = Some(Interp { im: 3, b: None });
        }
        doc.lines.push(tl);
        return;
    }
    let li = doc.lines.iter().position(|l| l.id == line_id).unwrap();
    let l = &mut doc.lines[li];
    if let Some(n) = l.nodes.iter_mut().find(|n| n.pos.tick() == Ok(tick)) {
        n.value = Some(Value::Num(phase as f64));
        return;
    }
    let pos = l
        .nodes
        .iter()
        .position(|n| n.pos.tick().map(|t| t > tick).unwrap_or(false))
        .unwrap_or(l.nodes.len());
    l.nodes.insert(pos, Node::track(tick, Value::Num(phase as f64)));
    l.sync_segs();
    for sg in &mut l.segs {
        sg.interp = Some(Interp { im: 3, b: None });
    }
}

#[allow(clippy::too_many_arguments)]
fn compute_event_phase(
    doc: &Document,
    prefix_events: &[MoEvent],
    tick: i64,
    target: Option<&str>,
    name: &str,
    x: Option<f64>,
    y: Option<f64>,
    radius: f64,
    prev: f64,
) -> i64 {
    let containment = match (target, x, y) {
        (Some(t), Some(xx), Some(yy)) => Some(crate::eval::hit_test_target_at(
            doc,
            prefix_events,
            tick,
            t,
            Vec3::new(xx, yy, 0.0),
            radius,
        )),
        // No coordinates: trust the recorded target (event_matches rule).
        (Some(_), _, _) => Some(true),
        // Broadcast: the pointer line has no containment notion.
        (None, _, _) => None,
    };
    match (target, containment) {
        // Pointer line: press/release only (no containment notion).
        (None, _) => match name {
            "press" => 2,
            "release" => 1,
            _ => prev as i64,
        },
        (_, Some(c)) => match name {
            "press" => if c { 2 } else { 0 },
            "release" => if c { 1 } else { 0 },
            // hover/move/tap/named: containment with press continuity
            _ => if c { if prev == 2.0 { 2 } else { 1 } } else { 0 },
        },
        (_, None) => unreachable!("containment is always Some for targeted events"),
    }
}

fn renumber_events(events: &mut [MoEvent]) {
    for (i, e) in events.iter_mut().enumerate() {
        e.seq = i as i64;
    }
}

fn snapshot_events_restore(doc: &Document) -> Command {
    let mut tmp = Document::default();
    tmp.events = doc.events.clone();
    let ev_val = format::doc_to_value(&tmp)
        .get("events")
        .cloned()
        .unwrap_or_else(|| Value::Arr(vec![]));
    let mut slots = Vec::new();
    for (idx, l) in doc.lines.iter().enumerate() {
        if l.id.starts_with("gesture/") {
            let mut slot = Value::obj();
            slot.set("index", Value::Int(idx as i64));
            slot.set("line", line_restore_value(l));
            slots.push(slot);
        }
    }
    obj_command("event.restore", &[("events", ev_val), ("gestures", Value::Arr(slots))])
}

fn events_from_restore(v: &Value) -> Result<Vec<MoEvent>, String> {
    let mut full = Value::obj();
    full.set("format", Value::Str("mo2d".into()));
    full.set("version", Value::Int(1));
    full.set("minReader", Value::Int(1));
    full.set("generator", Value::Str("mo2d 0.1.0".into()));
    full.set("root", Value::obj());
    full.set("lines", Value::Arr(vec![]));
    full.set("relations", Value::Arr(vec![]));
    full.set("events", v.clone());
    let doc = format::doc_from_value(&full)?;
    Ok(doc.events)
}

fn rebuild_all_gestures(doc: &mut Document) {
    let mut active_targets: Vec<Option<String>> = Vec::new();
    for e in &doc.events {
        if !active_targets.iter().any(|t| t.as_deref() == e.target.as_deref()) {
            active_targets.push(e.target.clone());
        }
    }
    doc.lines.retain(|l| {
        if let Some(rest) = l.id.strip_prefix("gesture/") {
            let want = if rest == "pointer" { None } else { Some(rest) };
            active_targets.iter().any(|t| t.as_deref() == want)
        } else {
            true
        }
    });
    for t in &active_targets {
        rebuild_gesture_for_target(doc, t.as_deref());
    }
}

fn rebuild_gesture_for_target(doc: &mut Document, target: Option<&str>) {
    let gid = format!("gesture/{}", target.unwrap_or("pointer"));
    let orig_pos = doc.lines.iter().position(|l| l.id == gid);
    doc.lines.retain(|l| l.id != gid);
    let default_radius = target
        .and_then(|t| {
            doc.relations
                .iter()
                .filter(|r| r.kind == RelationKind::Respond && r.resp_trigger == t && r.resp_radius > 0.0)
                .map(|r| r.resp_radius)
                .fold(None, |acc: Option<f64>, r| Some(acc.map_or(r, |a| a.max(r))))
        })
        .unwrap_or(12.0);
    let all_events = doc.events.clone();
    if !all_events.iter().any(|e| e.target.as_deref() == target) {
        return;
    }
    let mut prev = 0.0;
    for (i, e) in all_events.iter().enumerate() {
        if e.target.as_deref() != target {
            continue;
        }
        let phase = compute_event_phase(
            doc,
            &all_events[..i],
            e.tick,
            target,
            &e.name,
            e.x,
            e.y,
            default_radius,
            prev,
        );
        if phase as f64 != prev {
            gesture_upsert(doc, &gid, e.tick, phase);
            prev = phase as f64;
        }
    }
    if let (Some(want_idx), Some(cur_idx)) = (orig_pos, doc.lines.iter().position(|l| l.id == gid)) {
        if cur_idx != want_idx && want_idx < doc.lines.len() {
            let line = doc.lines.remove(cur_idx);
            doc.lines.insert(want_idx, line);
        }
    }
}

