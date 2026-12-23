//! Validator: structural schema checks + determinism gate
//! (mvp.md §2.4 — a document only passes to disk after both pass).

use crate::eval;
use crate::format;
use crate::json::Value;
use crate::model::*;

/// One validation problem with a JSON-path-ish location.
#[derive(Debug, Clone)]
pub struct Problem {
    pub path: String,
    pub message: String,
}

impl Problem {
    fn new(path: &str, message: impl Into<String>) -> Problem {
        Problem { path: path.to_string(), message: message.into() }
    }
}

pub fn format_problems(problems: &[Problem]) -> String {
    problems.iter().map(|p| format!("{}: {}", p.path, p.message)).collect::<Vec<_>>().join("\n")
}

/// Full document validation. Empty result = valid.
pub fn validate(doc: &Document) -> Vec<Problem> {
    let mut p = Vec::new();
    validate_root(doc, &mut p);
    validate_lines(doc, &mut p);
    validate_gesture_namespace(doc, &mut p);
    validate_relations(doc, &mut p);
    validate_events(doc, &mut p);
    validate_writers(doc, &mut p);
    if let Err(e) = eval::topo_order(doc) {
        p.push(Problem::new("relations", e));
    }
    p
}

/// Recorded events (C7): canonical form is seq == array index; ticks are
/// non-negative; names non-empty. Targets may reference lines deleted later in
/// the stream, so no referential check here.
fn validate_events(doc: &Document, p: &mut Vec<Problem>) {
    for (i, e) in doc.events.iter().enumerate() {
        let base = format!("events[{}]", i);
        if e.name.is_empty() {
            p.push(Problem::new(&base, "event name must be non-empty"));
        }
        if e.tick < 0 {
            p.push(Problem::new(&format!("{}.tick", base), format!("tick must be >= 0, got {}", e.tick)));
        }
        if e.seq != i as i64 {
            p.push(Problem::new(&format!("{}.seq", base), format!("canonical form requires seq == index, got {} vs {}", e.seq, i)));
        }
    }
}

fn validate_root(doc: &Document, p: &mut Vec<Problem>) {
    if doc.root.width == 0 || doc.root.width > 16384 {
        p.push(Problem::new("root.width", format!("must be in 1..=16384, got {}", doc.root.width)));
    }
    if doc.root.height == 0 || doc.root.height > 16384 {
        p.push(Problem::new("root.height", format!("must be in 1..=16384, got {}", doc.root.height)));
    }
    if doc.root.ticks_per_second != TICKS_PER_SECOND {
        p.push(Problem::new(
            "root.ticksPerSecond",
            format!("must be {} (the Tick time model constant), got {}", TICKS_PER_SECOND, doc.root.ticks_per_second),
        ));
    }
    if !(0.0..=1000.0).contains(&doc.root.fps) || doc.root.fps <= 0.0 {
        p.push(Problem::new("root.fps", format!("must be in 0..1000 and > 0, got {}", doc.root.fps)));
    }
}

fn validate_lines(doc: &Document, p: &mut Vec<Problem>) {
    let mut seen = std::collections::BTreeSet::new();
    for (li, l) in doc.lines.iter().enumerate() {
        let base = format!("lines[{}] ('{}')", li, l.id);
        if l.id.is_empty() {
            p.push(Problem::new(&base, "empty line id"));
        }
        if !seen.insert(l.id.clone()) {
            p.push(Problem::new(&base, "duplicate line id"));
        }        // Geometric lines need ≥ 2 nodes; a track line is a keyframe series and
        // a single key is a valid constant track.
        let is_track = kinds_contains_track(l);
        let min_nodes = if is_track { 1 } else { 2 };
        if l.nodes.len() < min_nodes {
            p.push(Problem::new(&base, format!("needs ≥ {} nodes, got {}", min_nodes, l.nodes.len())));
        }
        let want_segs = if l.closed { l.nodes.len() } else { l.nodes.len().saturating_sub(1) };
        if l.segs.len() != want_segs {
            p.push(Problem::new(&format!("{}.segs", base), format!("expected {} segment attrs, got {}", want_segs, l.segs.len())));
        }
        // Uniform line kind: all geometric or all track.
        let mut kinds = std::collections::BTreeSet::new();
        for (ni, n) in l.nodes.iter().enumerate() {
            kinds.insert(match n.pos {
                NodePos::Geom(_) => "geom",
                NodePos::Tick(_) => "track",
            });
            if let NodePos::Tick(t) = n.pos {
                if t.abs() > TICK_LIMIT {
                    p.push(Problem::new(&format!("{}.nodes[{}]", base, ni), format!("tick {} beyond ±{} limit", t, TICK_LIMIT)));
                }
            }
            if let Some(w) = n.width {
                if !(0.0..=10000.0).contains(&w) {
                    p.push(Problem::new(&format!("{}.nodes[{}].w", base, ni), format!("width {} out of range 0..10000", w)));
                }
            }
        }
        if kinds.len() > 1 {
            p.push(Problem::new(&base, "mixed node kinds: a line is either geometric (Vec3) or a track (Tick), never both"));
        }
        // Track lines: value tracks require strictly ascending ticks and uniform
        // scalar/array arity; D28 `input`-tagged `Manifold<Time, Event>` tracks
        // allow non-decreasing ticks (`seq` disambiguates same-tick events) and
        // validate structured event payloads `{ name, seq?, target?, pos? }`.
        if l.is_track() {
            let is_input = l.tags.iter().any(|t| t == "input");
            for w in l.nodes.windows(2) {
                let (t0, t1) = (w[0].pos.tick().unwrap(), w[1].pos.tick().unwrap());
                if is_input {
                    if t1 < t0 {
                        p.push(Problem::new(&base, format!("input manifold ticks must be non-decreasing ({} then {})", t0, t1)));
                        break;
                    }
                } else if t1 <= t0 {
                    p.push(Problem::new(&base, format!("track ticks must be strictly ascending ({} then {})", t0, t1)));
                    break;
                }
            }
            let mut first: Option<usize> = None;
            if is_input {
                for (ni, n) in l.nodes.iter().enumerate() {
                    let vbase = format!("{}.nodes[{}].v", base, ni);
                    let Some(val) = n.value.as_ref() else {
                        p.push(Problem::new(&format!("{}.nodes[{}]", base, ni), "input manifold knot missing event payload 'v'"));
                        continue;
                    };
                    if val.as_obj().is_none() {
                        p.push(Problem::new(&vbase, "input manifold payload 'v' must be an object"));
                        continue;
                    }
                    let valid_name = val
                        .get("name")
                        .and_then(|x| x.as_str())
                        .map(|s| !s.is_empty())
                        .unwrap_or(false);
                    if !valid_name {
                        p.push(Problem::new(&vbase, "input manifold payload missing non-empty 'name'"));
                    }
                    if let Some(seq_v) = val.get("seq") {
                        if !matches!(seq_v, Value::Null) && seq_v.as_i64().is_none() {
                            p.push(Problem::new(&vbase, "input manifold payload 'seq' must be an integer"));
                        }
                    }
                    if let Some(tgt_v) = val.get("target") {
                        if !matches!(tgt_v, Value::Null | Value::Str(_)) {
                            p.push(Problem::new(&vbase, "input manifold payload 'target' must be a string"));
                        }
                    }
                    if let Some(pos_v) = val.get("pos") {
                        if !matches!(pos_v, Value::Null) {
                            let ok = match pos_v.as_arr() {
                                Some(a) if a.len() == 2 => a[0].as_f64().is_some() && a[1].as_f64().is_some(),
                                _ => false,
                            };
                            if !ok {
                                p.push(Problem::new(&vbase, "input manifold payload 'pos' must be [x, y]"));
                            }
                        }
                    }
                }
            } else {
                let arity = |v: &Value| -> Option<usize> {
                    match v {
                        Value::Num(_) | Value::Int(_) => Some(1),
                        Value::Arr(a) => Some(a.len()),
                        _ => None,
                    }
                };
                first = l.nodes.first().and_then(|n| n.value.as_ref()).and_then(arity);
                for (ni, n) in l.nodes.iter().enumerate() {
                    if n.value.is_none() {
                        p.push(Problem::new(&format!("{}.nodes[{}]", base, ni), "track node missing keyframe value 'v'"));
                    } else if let (Some(want), Some(got)) = (first, n.value.as_ref().and_then(arity)) {
                        if want != got {
                            p.push(Problem::new(&format!("{}.nodes[{}].v", base, ni), format!("keyframe arity mismatch: {} vs {}", got, want)));
                        }
                    } else if n.value.as_ref().and_then(arity).is_none() {
                        p.push(Problem::new(&format!("{}.nodes[{}].v", base, ni), "keyframe value must be number or array"));
                    }
                }
            }
            for (si, s) in l.segs.iter().enumerate() {
                if let Some(interp) = &s.interp {
                    if interp.im != 0 && interp.im != 3 && interp.im != 9 {
                        p.push(Problem::new(&format!("{}.segs[{}].interp.im", base, si), format!("supported interp modes are 0=Linear, 3=Step and 9=Bezier, got {}", interp.im)));
                    }
                    if let Some(b) = &interp.b {
                        let comps = first.unwrap_or(1);
                        if b.len() != comps {
                            p.push(Problem::new(&format!("{}.segs[{}].interp.b", base, si), format!("expected {} per-component handles, got {}", comps, b.len())));
                        }
                        for (hi, h) in b.iter().enumerate() {
                            if !(0.0..=1.0).contains(&h.po) || !(0.0..=1.0).contains(&h.pi) {
                                p.push(Problem::new(&format!("{}.segs[{}].interp.b[{}]", base, si, hi), "handle lengths po/pi must be in 0..=1"));
                            }
                        }
                    }
                }
            }
        } else {
            if !l.nodes.is_empty() && l.tags.iter().any(|t| t == "input") {
                p.push(Problem::new(&base, "input-tagged line must use tick knots, not geometric nodes"));
            }
            // Geometric lines: no keyframe values; 1D manifold coordinates `u`
            // strictly ascending within ±TICK_LIMIT; unique non-empty Anchor bindings.
            let mut seen_anchors = std::collections::BTreeSet::new();
            for (ni, n) in l.nodes.iter().enumerate() {
                if n.value.is_some() {
                    p.push(Problem::new(&format!("{}.nodes[{}].v", base, ni), "geometric nodes cannot carry track values"));
                }
                let u = l.knot_u(ni);
                if u.abs() > TICK_LIMIT {
                    p.push(Problem::new(&format!("{}.nodes[{}].u", base, ni), format!("u {} beyond ±{} limit", u, TICK_LIMIT)));
                }
                if ni > 0 {
                    let prev_u = l.knot_u(ni - 1);
                    if u <= prev_u {
                        p.push(Problem::new(
                            &format!("{}.nodes[{}].u", base, ni),
                            format!("knot u coordinates must be strictly ascending ({} then {})", prev_u, u),
                        ));
                    }
                }
                if let Some(a) = &n.anchor {
                    if a.is_empty() {
                        p.push(Problem::new(&format!("{}.nodes[{}].anchor", base, ni), "anchor id must be non-empty"));
                    } else if !seen_anchors.insert(a.clone()) {
                        p.push(Problem::new(&format!("{}.nodes[{}].anchor", base, ni), format!("duplicate anchor '{}' on the same line", a)));
                    }
                }
            }
        }
        if l.is_track() {
            for (ni, n) in l.nodes.iter().enumerate() {
                if let NodePos::Tick(t) = n.pos {
                    if n.u != t {
                        p.push(Problem::new(
                            &format!("{}.nodes[{}].u", base, ni),
                            format!("track node u ({}) must equal tick ({})", n.u, t),
                        ));
                    }
                }
                if n.anchor.is_some() {
                    p.push(Problem::new(&format!("{}.nodes[{}].anchor", base, ni), "spatial Anchor bindings are only valid on geometric lines"));
                }
            }
            if l.width_profile.is_some() || l.color_profile.is_some() {
                p.push(Problem::new(&base, "track lines cannot carry widthProfile or colorProfile"));
            }
        }
        if let Some(wp) = &l.width_profile {
            let wpath = format!("{}.widthProfile", base);
            match doc.line(wp) {
                Err(_) => p.push(Problem::new(&wpath, format!("profile line '{}' not found", wp))),
                Ok(pl) => {
                    if !pl.is_track() {
                        p.push(Problem::new(&wpath, format!("widthProfile '{}' must be a 1D track/profile line", wp)));
                    } else if let Some(first) = pl.nodes.first().and_then(|n| n.value.as_ref()) {
                        let arity = match first {
                            Value::Num(_) | Value::Int(_) => 1,
                            Value::Arr(a) => a.len(),
                            _ => 0,
                        };
                        if arity != 1 {
                            p.push(Problem::new(&wpath, format!("widthProfile '{}' needs scalar keyframe values (arity 1), got {}", wp, arity)));
                        }
                    }
                }
            }
        }
        if let Some(cp) = &l.color_profile {
            let cpath = format!("{}.colorProfile", base);
            match doc.line(cp) {
                Err(_) => p.push(Problem::new(&cpath, format!("profile line '{}' not found", cp))),
                Ok(pl) => {
                    if !pl.is_track() {
                        p.push(Problem::new(&cpath, format!("colorProfile '{}' must be a 1D track/profile line", cp)));
                    } else if let Some(first) = pl.nodes.first().and_then(|n| n.value.as_ref()) {
                        let arity = match first {
                            Value::Num(_) | Value::Int(_) => 1,
                            Value::Arr(a) => a.len(),
                            _ => 0,
                        };
                        if arity != 3 && arity != 4 {
                            p.push(Problem::new(&cpath, format!("colorProfile '{}' needs RGB/RGBA keyframe values (arity 3 or 4), got {}", cp, arity)));
                        }
                    }
                }
            }
        }
        if l.width < 0.0 {
            p.push(Problem::new(&format!("{}.width", base), "negative width"));
        }
        // B2: brush + pressure sanity.
        for (ni, n) in l.nodes.iter().enumerate() {
            if let Some(pr) = n.pressure {
                if !(0.0..=10.0).contains(&pr) {
                    p.push(Problem::new(&format!("{}.nodes[{}].pr", base, ni), format!("pressure {} out of range 0..10", pr)));
                }
            }
            if let Some(uv) = n.uv {
                if !(0.0..=1.0).contains(&uv[0]) || !(0.0..=1.0).contains(&uv[1]) {
                    p.push(Problem::new(&format!("{}.nodes[{}].uv", base, ni), format!("uv ({}, {}) out of range 0..1", uv[0], uv[1])));
                }
            }
        }
        // B5: a textured line must be closed with fill on.
        if l.texture.is_some() {
            if !l.closed || !l.fill_on {
                p.push(Problem::new(&format!("{}.texture", base), "textured fill requires closed + fillOn"));
            }
        }
        if let Some(b) = &l.brush {
            let bpath = format!("{}.brush", base);
            if let Some(s) = b.spacing {
                if !(0.0..=1.0).contains(&s) {
                    p.push(Problem::new(&bpath, format!("spacing {} out of range 0..1", s)));
                }
            }
            for (key, v) in [("sizeScale", b.size_scale), ("sizeAmp", b.size_amp), ("align", b.align)] {
                if let Some(x) = v {
                    if !(0.0..=100.0).contains(&x) {
                        p.push(Problem::new(&bpath, format!("{} {} out of range 0..100", key, x)));
                    }
                }
            }
        }
    }
    // B2: style ids unique.
    let mut seen_styles = std::collections::BTreeSet::new();
    for (si, s) in doc.styles.iter().enumerate() {
        if !seen_styles.insert(s.id.clone()) {
            p.push(Problem::new(&format!("styles[{}] ('{}')", si, s.id), "duplicate style id"));
        }
    }

    // D12/D16: RenderBind shapes — unique ids, valid geometric curve ref, dir ±1,
    // and valid 1D paint profile track refs.
    let mut seen_shapes = std::collections::BTreeSet::new();
    for (shi, sh) in doc.shapes.iter().enumerate() {
        let base = format!("shapes[{}] ('{}')", shi, sh.id);
        if !seen_shapes.insert(sh.id.clone()) {
            p.push(Problem::new(&base, "duplicate shape id"));
        }
        match doc.line(&sh.curve) {
            Ok(l) => {
                if l.is_track() {
                    p.push(Problem::new(&format!("{}.curve", base), "shape boundary curve must be geometric, not a track"));
                }
            }
            Err(_) => {
                if is_non_addressable_derived_stream_ref(doc, &sh.curve) {
                    p.push(Problem::new(
                        &format!("{}.curve", base),
                        format!(
                            "'{}' is a non-addressable DerivedPaths geometry stream (D33); consume the whole stream via RenderNode.derived or bake it to LineCore at L4",
                            sh.curve
                        ),
                    ));
                } else {
                    p.push(Problem::new(&format!("{}.curve", base), format!("missing boundary curve '{}'", sh.curve)));
                }
            }
        }
        if sh.dir != 1 && sh.dir != -1 {
            p.push(Problem::new(&format!("{}.dir", base), "shape dir must be +1 or -1"));
        }
        if sh.width < 0.0 || !sh.width.is_finite() {
            p.push(Problem::new(&format!("{}.width", base), "shape width must be finite and >= 0"));
        }
        for (field, prof) in [("widthProfile", &sh.width_profile), ("colorProfile", &sh.color_profile)] {
            if let Some(pid) = prof {
                match doc.line(pid) {
                    Ok(l) if l.is_track() => {}
                    Ok(_) => p.push(Problem::new(&format!("{}.{}", base, field), format!("'{}' must be a 1D track line", pid))),
                    Err(_) => p.push(Problem::new(&format!("{}.{}", base, field), format!("missing profile line '{}'", pid))),
                }
            }
        }
        if let Some(pr) = &sh.paint_ref {
            if doc.style(pr).is_err() {
                p.push(Problem::new(
                    &format!("{}.paintRef", base),
                    format!("missing style/paint entity '{}'", pr),
                ));
            }
        }
    }
}

/// C8: `gesture/` lines are read-only materialized event timelines — they
/// must be step track lines tagged `track`+`gesture`, and no relation may
/// claim (write) them.
fn validate_gesture_namespace(doc: &Document, p: &mut Vec<Problem>) {
    for (li, l) in doc.lines.iter().enumerate() {
        if l.id.starts_with("gesture/") {
            let base = format!("lines[{}] ('{}')", li, l.id);
            if !l.is_track() {
                p.push(Problem::new(&base, "gesture/ lines must be track lines (Tick nodes)"));
            }
            if !l.tags.iter().any(|t| t == "gesture") || !l.tags.iter().any(|t| t == "track") {
                p.push(Problem::new(&base, "gesture/ lines must carry tags [track, gesture]"));
            }
            for (si, sg) in l.segs.iter().enumerate() {
                if let Some(interp) = &sg.interp {
                    if interp.im != 3 {
                        p.push(Problem::new(&format!("{}.segs[{}].interp.im", base, si), "gesture/ lines must use step interpolation (im=3)"));
                    }
                }
            }
        }
    }
    for (ri, r) in doc.relations.iter().enumerate() {
        for w in r.writes_all() {
            if w.starts_with("gesture/") {
                p.push(Problem::new(
                    &format!("relations[{}] ('{}')", ri, r.id),
                    "no relation may write a gesture/ line (materialized events are read-only)",
                ));
            }
        }
    }
}

fn validate_relations(doc: &Document, p: &mut Vec<Problem>) {
    let mut seen = std::collections::BTreeSet::new();
    for (ri, r) in doc.relations.iter().enumerate() {
        let base = format!("relations[{}] ('{}')", ri, r.id);
        if !seen.insert(r.id.clone()) {
            p.push(Problem::new(&base, "duplicate relation id"));
        }
        match r.kind {
            RelationKind::Bind => {
                check_line(doc, &r.bind_target, &format!("{}.target", base), p);
                check_line(doc, &r.bind_skeleton, &format!("{}.skeleton", base), p);
                if let (Ok(t), Ok(s)) = (doc.line(&r.bind_target), doc.line(&r.bind_skeleton)) {
                    if t.is_track() {
                        p.push(Problem::new(&format!("{}.target", base), "cannot bind a track line"));
                    }
                    if s.is_track() {
                        p.push(Problem::new(&format!("{}.skeleton", base), "skeleton must be a geometric line"));
                    }
                    if s.nodes.len() < 2 {
                        p.push(Problem::new(&format!("{}.skeleton", base), "skeleton needs ≥ 2 nodes"));
                    }
                }
                if r.bind_falloff < 0.0 {
                    p.push(Problem::new(&format!("{}.falloff", base), "negative falloff"));
                }
            }
            RelationKind::Share => {
                let (dl, dn) = &r.share_driver;
                let (rl, rn) = &r.share_driven;
                check_line(doc, dl, &format!("{}.driver.line", base), p);
                check_line(doc, rl, &format!("{}.driven.line", base), p);
                if let Ok(l) = doc.line(dl) {
                    if dn >= &l.nodes.len() {
                        p.push(Problem::new(&format!("{}.driver.node", base), format!("index {} out of range ({} nodes)", dn, l.nodes.len())));
                    }
                    if l.is_track() {
                        p.push(Problem::new(&format!("{}.driver", base), "driver must be a geometric line"));
                    }
                }
                if let Ok(l) = doc.line(rl) {
                    if rn >= &l.nodes.len() {
                        p.push(Problem::new(&format!("{}.driven.node", base), format!("index {} out of range ({} nodes)", rn, l.nodes.len())));
                    }
                    if l.is_track() {
                        p.push(Problem::new(&format!("{}.driven", base), "driven must be a geometric line"));
                    }
                }
                if dl == rl && dn == rn {
                    p.push(Problem::new(&base, "driver and driven are the same node"));
                }
            }
            RelationKind::Track => {
                check_line(doc, &r.track_line, &format!("{}.trackLine", base), p);
                check_line(doc, &r.track_target_line, &format!("{}.target.line", base), p);
                if let Ok(t) = doc.line(&r.track_line) {
                    if !t.is_track() {
                        p.push(Problem::new(&format!("{}.trackLine", base), "track line must have Tick nodes"));
                    }
                }
                if let Ok(t) = doc.line(&r.track_target_line) {
                    if t.is_track() {
                        p.push(Problem::new(&format!("{}.target", base), "cannot target a track line"));
                    }
                    if let Some(n) = r.track_target_node {
                        if n >= t.nodes.len() {
                            p.push(Problem::new(&format!("{}.target.node", base), format!("index {} out of range ({} nodes)", n, t.nodes.len())));
                        }
                    }
                }
                // Track value arity must match the target attribute.
                if let (Ok(t), Ok(tl)) = (doc.line(&r.track_line), doc.line(&r.track_target_line)) {
                    let _ = tl;
                    if let Some(first) = t.nodes.first() {
                        let arity = match first.value.as_ref() {
                            Some(Value::Num(_)) | Some(Value::Int(_)) => 1,
                            Some(Value::Arr(a)) => a.len(),
                            _ => 0,
                        };
                        let want: &[usize] = match r.track_attr {
                            TrackAttr::Position => &[3],
                            TrackAttr::Width => &[1],
                            TrackAttr::Color => &[3, 4],
                        };
                        if arity != 0 && !want.contains(&arity) {
                            p.push(Problem::new(
                                &format!("{}.trackLine", base),
                                format!("track value arity {} does not match attr '{}' (needs {})", arity, r.track_attr.name(), want.iter().map(|x| x.to_string()).collect::<Vec<_>>().join(" or ")),
                            ));
                        }
                    }
                }
            }
            RelationKind::Gradient => {
                check_line(doc, &r.gradient_bar, &format!("{}.bar", base), p);
                check_line(doc, &r.gradient_target, &format!("{}.target", base), p);
                if let (Ok(b), Ok(t)) = (doc.line(&r.gradient_bar), doc.line(&r.gradient_target)) {
                    if b.is_track() {
                        p.push(Problem::new(&format!("{}.bar", base), "bar must be a geometric line"));
                    }
                    if b.nodes.len() < 2 {
                        p.push(Problem::new(&format!("{}.bar", base), "bar needs ≥ 2 nodes (color stops)"));
                    }
                    if t.is_track() {
                        p.push(Problem::new(&format!("{}.target", base), "cannot target a track line"));
                    }
                    if r.gradient_bar == r.gradient_target {
                        p.push(Problem::new(&base, "bar and target must differ"));
                    }
                }
            }
            RelationKind::Group => {
                check_line(doc, &r.group_box, &format!("{}.box", base), p);
                if r.group_members.is_empty() {
                    p.push(Problem::new(&base, "group needs at least one member"));
                }
                if let Ok(b) = doc.line(&r.group_box) {
                    if b.is_track() {
                        p.push(Problem::new(&format!("{}.box", base), "box must be a geometric line"));
                    }
                    if b.nodes.len() < 2 {
                        p.push(Problem::new(&format!("{}.box", base), "box needs ≥ 2 nodes"));
                    }
                }
                for m in &r.group_members {
                    check_line(doc, m, &format!("{}.members", base), p);
                    if let Ok(l) = doc.line(m) {
                        if l.is_track() {
                            p.push(Problem::new(&format!("{}.members", base), format!("member '{}' must be a geometric line", m)));
                        }
                    }
                    if m == &r.group_box {
                        p.push(Problem::new(&base, "the box cannot be its own member"));
                    }
                }
            }
            RelationKind::Sim => {
                check_line(doc, &r.sim_line, &format!("{}.line", base), p);
                if let Ok(l) = doc.line(&r.sim_line) {
                    if l.is_track() {
                        p.push(Problem::new(&format!("{}.line", base), "the sim line must be a geometric line"));
                    }
                    if l.nodes.len() < 2 {
                        p.push(Problem::new(&format!("{}.line", base), "the sim line needs ≥ 2 nodes"));
                    }
                }
                for (node, dl, dn) in &r.sim_anchors {
                    check_line(doc, dl, &format!("{}.anchors", base), p);
                    if let (Ok(sl), Ok(al)) = (doc.line(&r.sim_line), doc.line(dl)) {
                        if *node >= sl.nodes.len() {
                            p.push(Problem::new(&format!("{}.anchors", base), format!("anchor node {} out of range", node)));
                        }
                        if al.is_track() {
                            p.push(Problem::new(&format!("{}.anchors", base), "anchor driver must be a geometric line"));
                        }
                        if *dn >= al.nodes.len() {
                            p.push(Problem::new(&format!("{}.anchors", base), format!("anchor driver node {} out of range", dn)));
                        }
                    }
                }
                if r.sim_damping < 0.0 || r.sim_damping > 1.0 {
                    p.push(Problem::new(&format!("{}.damping", base), "damping must be in 0..1"));
                }
                for c in &r.sim_collide_with {
                    check_line(doc, c, &format!("{}.collideWith", base), p);
                    if let Ok(cl) = doc.line(c) {
                        if cl.is_track() {
                            p.push(Problem::new(&format!("{}.collideWith", base), "collider must be a geometric line"));
                        }
                    }
                    if c == &r.sim_line {
                        p.push(Problem::new(&format!("{}.collideWith", base), "the sim line cannot list itself (use selfCollide)"));
                    }
                }
                if r.sim_radius < 0.0 {
                    p.push(Problem::new(&format!("{}.radius", base), "radius must be >= 0"));
                }
            }
            RelationKind::Particles => {
                check_line(doc, &r.part_emitter, &format!("{}.emitter", base), p);
                if let Ok(l) = doc.line(&r.part_emitter) {
                    if l.is_track() {
                        p.push(Problem::new(&format!("{}.emitter", base), "emitter must be a geometric line"));
                    }
                    if r.part_node >= l.nodes.len() {
                        p.push(Problem::new(&format!("{}.node", base), format!("emitter node {} out of range", r.part_node)));
                    }
                }
                if r.part_rate <= 0.0 {
                    p.push(Problem::new(&format!("{}.rate", base), "rate must be > 0"));
                }
                if r.part_life_s <= 0.0 {
                    p.push(Problem::new(&format!("{}.life", base), "life must be > 0"));
                }
                if !(0.0..=360.0).contains(&r.part_spread_deg) {
                    p.push(Problem::new(&format!("{}.spread", base), "spread must be in 0..360 degrees"));
                }
                for c in &r.part_collide_with {
                    check_line(doc, c, &format!("{}.collideWith", base), p);
                    if let Ok(cl) = doc.line(c) {
                        if cl.is_track() {
                            p.push(Problem::new(&format!("{}.collideWith", base), "collider must be a geometric line"));
                        }
                    }
                }
                if !(0.0..=1.0).contains(&r.part_bounce) {
                    p.push(Problem::new(&format!("{}.bounce", base), "bounce must be in 0..1"));
                }
                if r.part_radius < 0.0 {
                    p.push(Problem::new(&format!("{}.radius", base), "radius must be >= 0"));
                }
            }
            RelationKind::Oscillate => {
                check_line(doc, &r.osc_target, &format!("{}.target", base), p);
                if let Ok(t) = doc.line(&r.osc_target) {
                    if t.is_track() {
                        p.push(Problem::new(&format!("{}.target", base), "cannot oscillate a track line"));
                    }
                    if let Some(n) = r.osc_node {
                        if n >= t.nodes.len() {
                            p.push(Problem::new(&format!("{}.node", base), format!("index {} out of range ({} nodes)", n, t.nodes.len())));
                        }
                    }
                }
                if matches!(r.osc_attr, TrackAttr::Color) {
                    p.push(Problem::new(&format!("{}.attr", base), "color is meaningless for a periodic driver"));
                }
                if r.osc_period_ticks <= 0 {
                    p.push(Problem::new(&format!("{}.period", base), format!("period must be > 0 ticks, got {}", r.osc_period_ticks)));
                }
                if r.osc_amplitude < 0.0 {
                    p.push(Problem::new(&format!("{}.amplitude", base), "negative amplitude"));
                }
                if matches!(r.osc_attr, TrackAttr::Position) && r.osc_axis.len() <= 1e-12 {
                    p.push(Problem::new(&format!("{}.axis", base), "axis must be non-zero for position oscillation"));
                }
            }
            RelationKind::Respond => {
                check_line(doc, &r.resp_trigger, &format!("{}.trigger", base), p);
                if let Ok(t) = doc.line(&r.resp_trigger) {
                    if t.is_track() {
                        p.push(Problem::new(&format!("{}.trigger", base), "trigger must be a geometric line"));
                    }
                }
                if r.resp_radius < 0.0 {
                    p.push(Problem::new(&format!("{}.radius", base), "radius must be >= 0"));
                }
                if let RespondEvent::Overlap = r.resp_event {
                    check_line(doc, &r.resp_other, &format!("{}.other", base), p);
                    if let Ok(o) = doc.line(&r.resp_other) {
                        if o.is_track() {
                            p.push(Problem::new(&format!("{}.other", base), "overlap other must be a geometric line"));
                        }
                    }
                    if r.resp_other == r.resp_trigger {
                        p.push(Problem::new(&format!("{}.other", base), "overlap other must differ from trigger"));
                    }
                }
                if let RespondEvent::TimePoint(t) = r.resp_event {
                    if t < 0 {
                        p.push(Problem::new(&format!("{}.at", base), format!("timePoint tick must be >= 0, got {}", t)));
                    }
                }
                if let Some(g) = &r.resp_guard {
                    // Gesture lines materialize lazily as events arrive — a
                    // guard may reference one before it exists.
                    if !g.line.starts_with("gesture/") {
                        check_line(doc, &g.line, &format!("{}.guard.line", base), p);
                    }
                    if let Ok(gl) = doc.line(&g.line) {
                        if g.line.starts_with("gesture/") {
                            // v1 guards may read only gesture lines — phase is
                            // line-level, no node addressing.
                            if g.node.is_some() {
                                p.push(Problem::new(&format!("{}.guard.node", base), "gesture-line guards read the whole phase (no node)"));
                            }
                        } else if let Some(n) = g.node {
                            if n >= gl.nodes.len() {
                                p.push(Problem::new(&format!("{}.guard.node", base), format!("index {} out of range ({} nodes)", n, gl.nodes.len())));
                            }
                        }
                    }
                }
                if r.resp_actions.is_empty() {
                    p.push(Problem::new(&base, "respond needs at least one action"));
                }
                if r.resp_min_hold.map(|m| m < 0).unwrap_or(false) || r.resp_max_hold.map(|m| m < 0).unwrap_or(false) {
                    p.push(Problem::new(&format!("{}.minHold/maxHold", base), "hold bounds must be >= 0 ticks"));
                }
                if let (Some(min), Some(max)) = (r.resp_min_hold, r.resp_max_hold) {
                    if min > max {
                        p.push(Problem::new(&format!("{}.minHold", base), format!("minHold {} > maxHold {}", min, max)));
                    }
                }
                for (ai, a) in r.resp_actions.iter().enumerate() {
                    if let RespondAction::WriteWidth { line, node, .. } | RespondAction::WritePosition { line, node, .. } = a {
                        check_line(doc, line, &format!("{}.actions[{}].write.line", base, ai), p);
                        if let Ok(wl) = doc.line(line) {
                            if wl.is_track() {
                                p.push(Problem::new(&format!("{}.actions[{}].write.line", base, ai), "write target must be a geometric line"));
                            }
                            if let Some(n) = *node {
                                if n >= wl.nodes.len() {
                                    p.push(Problem::new(&format!("{}.actions[{}].write.node", base, ai), format!("index {} out of range ({} nodes)", n, wl.nodes.len())));
                                }
                            }
                        }
                    }
                    if let RespondAction::Fire { name } = a {
                        if name.is_empty() {
                            p.push(Problem::new(&format!("{}.actions[{}].fire.name", base, ai), "fired event name must be non-empty"));
                        }
                    }
                }
            }
            RelationKind::Constraint => {
                check_line(doc, &r.const_line, &format!("{}.line", base), p);
                if let Ok(l) = doc.line(&r.const_line) {
                    if l.is_track() {
                        p.push(Problem::new(&format!("{}.line", base), "the constrained line must be a geometric line"));
                    }
                    if l.nodes.len() < 2 {
                        p.push(Problem::new(&format!("{}.line", base), "the constrained line needs ≥ 2 nodes"));
                    }
                    let mut seen_pins = Vec::new();
                    for &pin in &r.const_pins {
                        if pin >= l.nodes.len() {
                            p.push(Problem::new(&format!("{}.pins", base), format!("pin node {} out of range ({} nodes)", pin, l.nodes.len())));
                        }
                        if seen_pins.contains(&pin) {
                            p.push(Problem::new(&format!("{}.pins", base), format!("duplicate pin node {}", pin)));
                        } else {
                            seen_pins.push(pin);
                        }
                    }
                }
                if !(0.0..=1.0).contains(&r.const_angle_stiffness) {
                    p.push(Problem::new(&format!("{}.angleStiffness", base), "angleStiffness must be in 0..1"));
                }
                if r.const_iterations == 0 || r.const_iterations > 256 {
                    p.push(Problem::new(&format!("{}.iterations", base), "iterations must be in 1..256"));
                }
                if let Some(min_a) = r.const_min_angle_deg {
                    if !(-180.0..=180.0).contains(&min_a) {
                        p.push(Problem::new(&format!("{}.minAngle", base), "minAngle must be in -180..180 degrees"));
                    }
                }
                if let Some(max_a) = r.const_max_angle_deg {
                    if !(-180.0..=180.0).contains(&max_a) {
                        p.push(Problem::new(&format!("{}.maxAngle", base), "maxAngle must be in -180..180 degrees"));
                    }
                }
                if let (Some(min_a), Some(max_a)) = (r.const_min_angle_deg, r.const_max_angle_deg) {
                    if min_a > max_a {
                        p.push(Problem::new(&format!("{}.minAngle", base), format!("minAngle {} > maxAngle {}", min_a, max_a)));
                    }
                }
            }
        }
    }
}

fn kinds_contains_track(l: &Line) -> bool {
    l.nodes.iter().any(|n| matches!(n.pos, NodePos::Tick(_)))
}

fn is_non_addressable_derived_stream_ref(doc: &Document, id: &str) -> bool {
    if doc
        .relations
        .iter()
        .any(|r| r.id == id && r.kind.outputs_derived_paths())
    {
        return true;
    }
    if let Some((prefix, suffix)) = id.rsplit_once("#p") {
        if !suffix.is_empty()
            && suffix.bytes().all(|b| b.is_ascii_digit())
            && doc
                .relations
                .iter()
                .any(|r| r.kind == RelationKind::Particles && r.part_emitter == prefix)
        {
            return true;
        }
    }
    false
}

fn check_line(doc: &Document, id: &str, path: &str, p: &mut Vec<Problem>) {
    if doc.line(id).is_err() {
        if is_non_addressable_derived_stream_ref(doc, id) {
            p.push(Problem::new(
                path,
                format!(
                    "'{}' is a non-addressable DerivedPaths geometry stream (D33) and cannot be targeted by static addressing; bake to LineCore at L4 first",
                    id
                ),
            ));
        } else {
            p.push(Problem::new(path, format!("line '{}' not found", id)));
        }
    }
}

/// One writer per output: bind claims a whole line's positions; share claims
/// one node's position; track claims one node's attribute (or the line's width).
/// Overlapping claims conflict and are rejected.
fn validate_writers(doc: &Document, p: &mut Vec<Problem>) {
    enum Claim {
        Bind(String),
        ShareNode(String, usize),
        TrackNode(String, Option<usize>, TrackAttr),
        /// Promoted spatial `Anchor` entity (`(anchor_id, Point, pos)`) shared
        /// across ≥ 2 geometric lines — single-writer across all carrier lines.
        SharedAnchor(String),
        /// Gradient claims one recolor parameter of a whole line (B3).
        Gradient(String, GradientRole),
        /// Group claims every member's positions (B4).
        GroupMember(String),
        /// Sim claims the whole simulated line's positions (B6).
        SimLine(String),
        /// Constraint projects the post-driver positions of a line onto its
        /// rigid rest-length / angle manifold: composes with node/channel
        /// position drivers (`track`/`share`/`oscillate`/`respond`), conflicts
        /// with duplicate `constraint` or whole-line overwriters (`bind`/`group`/`sim`).
        Constraint(String),
        /// Respond (C7) is a *conditional* writer: it conflicts with every
        /// unconditional claim on the same parameter, but NOT with other
        /// respond claims — guarded responds composing one discrete parameter
        /// is exactly the state-machine pattern (the fold sequences them
        /// deterministically by (moment, document order)).
        RespondChannel(String, Option<usize>, TrackAttr),
        RespondSharedAnchor(String),
    }

    let mut anchor_counts: std::collections::BTreeMap<&str, usize> = std::collections::BTreeMap::new();
    for l in &doc.lines {
        if !l.is_track() {
            for n in &l.nodes {
                if let Some(a) = n.anchor.as_deref() {
                    *anchor_counts.entry(a).or_insert(0) += 1;
                }
            }
        }
    }
    let shared_anchors: std::collections::BTreeSet<String> = anchor_counts
        .into_iter()
        .filter(|&(_, c)| c >= 2)
        .map(|(a, _)| a.to_string())
        .collect();

    let shared_anchor_at = |line_id: &str, idx: usize| -> Option<String> {
        let l = doc.line(line_id).ok()?;
        let a = l.nodes.get(idx)?.anchor.as_ref()?;
        if shared_anchors.contains(a) {
            Some(a.clone())
        } else {
            None
        }
    };
    let shared_anchors_on_line = |line_id: &str| -> Vec<String> {
        let Ok(l) = doc.line(line_id) else {
            return Vec::new();
        };
        l.nodes
            .iter()
            .filter_map(|n| n.anchor.as_ref())
            .filter(|a| shared_anchors.contains(*a))
            .cloned()
            .collect()
    };

    let mut directly_driven_anchors: std::collections::BTreeSet<String> = std::collections::BTreeSet::new();
    for r in &doc.relations {
        match r.kind {
            RelationKind::Bind => {
                directly_driven_anchors.extend(shared_anchors_on_line(&r.bind_target));
            }
            RelationKind::Group => {
                for m in &r.group_members {
                    directly_driven_anchors.extend(shared_anchors_on_line(m));
                }
            }
            RelationKind::Share => {
                if let Some(a) = shared_anchor_at(&r.share_driven.0, r.share_driven.1) {
                    directly_driven_anchors.insert(a);
                }
            }
            RelationKind::Track if matches!(r.track_attr, TrackAttr::Position) => match r.track_target_node {
                Some(n) => {
                    if let Some(a) = shared_anchor_at(&r.track_target_line, n) {
                        directly_driven_anchors.insert(a);
                    }
                }
                None => {
                    directly_driven_anchors.extend(shared_anchors_on_line(&r.track_target_line));
                }
            },
            RelationKind::Oscillate if matches!(r.osc_attr, TrackAttr::Position) => match r.osc_node {
                Some(n) => {
                    if let Some(a) = shared_anchor_at(&r.osc_target, n) {
                        directly_driven_anchors.insert(a);
                    }
                }
                None => {
                    directly_driven_anchors.extend(shared_anchors_on_line(&r.osc_target));
                }
            },
            _ => {}
        }
    }

    let claims: Vec<(&Relation, Claim)> = doc
        .relations
        .iter()
        .flat_map(|r| {
            let mut base = match r.kind {
                RelationKind::Bind => {
                    let mut v = vec![Claim::Bind(r.bind_target.clone())];
                    for a in shared_anchors_on_line(&r.bind_target) {
                        v.push(Claim::SharedAnchor(a));
                    }
                    v
                }
                RelationKind::Share => {
                    let mut v = vec![Claim::ShareNode(r.share_driven.0.clone(), r.share_driven.1)];
                    if let Some(a) = shared_anchor_at(&r.share_driven.0, r.share_driven.1) {
                        v.push(Claim::SharedAnchor(a));
                    }
                    v
                }
                RelationKind::Track => {
                    let mut v = vec![Claim::TrackNode(r.track_target_line.clone(), r.track_target_node, r.track_attr)];
                    if matches!(r.track_attr, TrackAttr::Position) {
                        match r.track_target_node {
                            Some(n) => {
                                if let Some(a) = shared_anchor_at(&r.track_target_line, n) {
                                    v.push(Claim::SharedAnchor(a));
                                }
                            }
                            None => {
                                for a in shared_anchors_on_line(&r.track_target_line) {
                                    v.push(Claim::SharedAnchor(a));
                                }
                            }
                        }
                    }
                    v
                }
                RelationKind::Gradient => vec![Claim::Gradient(r.gradient_target.clone(), r.gradient_role)],
                RelationKind::Group => {
                    let mut v: Vec<Claim> = r.group_members.iter().map(|m| Claim::GroupMember(m.clone())).collect();
                    for m in &r.group_members {
                        for a in shared_anchors_on_line(m) {
                            v.push(Claim::SharedAnchor(a));
                        }
                    }
                    v
                }
                RelationKind::Sim => vec![Claim::SimLine(r.sim_line.clone())],
                RelationKind::Constraint => {
                    let mut v = vec![Claim::Constraint(r.const_line.clone())];
                    if let Ok(cl) = doc.line(&r.const_line) {
                        for (k, n) in cl.nodes.iter().enumerate() {
                            if let Some(a) = n.anchor.as_ref() {
                                if shared_anchors.contains(a)
                                    && !r.const_pins.contains(&k)
                                    && !directly_driven_anchors.contains(a)
                                {
                                    v.push(Claim::SharedAnchor(a.clone()));
                                }
                            }
                        }
                    }
                    v
                }
                // Particles claim no document line (B6).
                RelationKind::Particles => vec![],
                // Oscillate (C7) claims exactly like a track on the same
                // line+attr (single-writer rule): position-per-node when the
                // node is unset (whole line), width at node/line level.
                RelationKind::Oscillate => match r.osc_attr {
                    TrackAttr::Position => {
                        let mut v: Vec<Claim> = match r.osc_node {
                            Some(n) => vec![Claim::TrackNode(r.osc_target.clone(), Some(n), TrackAttr::Position)],
                            None => (0..doc.line(&r.osc_target).map(|l| l.nodes.len()).unwrap_or(0))
                                .map(|i| Claim::TrackNode(r.osc_target.clone(), Some(i), TrackAttr::Position))
                                .collect(),
                        };
                        match r.osc_node {
                            Some(n) => {
                                if let Some(a) = shared_anchor_at(&r.osc_target, n) {
                                    v.push(Claim::SharedAnchor(a));
                                }
                            }
                            None => {
                                for a in shared_anchors_on_line(&r.osc_target) {
                                    v.push(Claim::SharedAnchor(a));
                                }
                            }
                        }
                        v
                    }
                    TrackAttr::Width => vec![Claim::TrackNode(r.osc_target.clone(), r.osc_node, TrackAttr::Width)],
                    TrackAttr::Color => vec![],
                },
                // Respond (C7) claims its parameter targets as *conditional*
                // writes — conflicts with unconditional writers, composes
                // with other responds (see Claim::RespondChannel).
                RelationKind::Respond => r
                    .resp_actions
                    .iter()
                    .flat_map(|a| match a {
                        RespondAction::WriteWidth { line, node, .. } => {
                            vec![Claim::RespondChannel(line.clone(), *node, TrackAttr::Width)]
                        }
                        RespondAction::WritePosition { line, node, .. } => {
                            let mut v = vec![Claim::RespondChannel(line.clone(), *node, TrackAttr::Position)];
                            match *node {
                                Some(n) => {
                                    if let Some(anc) = shared_anchor_at(line, n) {
                                        v.push(Claim::RespondSharedAnchor(anc));
                                    }
                                }
                                None => {
                                    for anc in shared_anchors_on_line(line) {
                                        v.push(Claim::RespondSharedAnchor(anc));
                                    }
                                }
                            }
                            v
                        }
                        RespondAction::Fire { .. } | RespondAction::EmitEffect { .. } => vec![],
                    })
                    .collect(),
            };
            base.drain(..).map(move |c| (r, c)).collect::<Vec<_>>()
        })
        .collect();

    let mut seen_pairs: std::collections::BTreeSet<(&str, &str)> = std::collections::BTreeSet::new();
    for (i, (ra, ca)) in claims.iter().enumerate() {
        for (rb, cb) in claims.iter().skip(i + 1) {
            if ra.id == rb.id {
                continue;
            }
            let overlaps = match (ca, cb) {
                (Claim::SharedAnchor(aa), Claim::SharedAnchor(ab)) => aa == ab,
                (Claim::SharedAnchor(aa), Claim::RespondSharedAnchor(ab))
                | (Claim::RespondSharedAnchor(ab), Claim::SharedAnchor(aa)) => aa == ab,
                (Claim::Bind(la), Claim::Bind(lb)) => la == lb,
                (Claim::Bind(la), Claim::ShareNode(lb, _)) | (Claim::ShareNode(lb, _), Claim::Bind(la)) => la == lb,
                (Claim::Bind(la), Claim::TrackNode(lb, _, TrackAttr::Position)) | (Claim::TrackNode(lb, _, TrackAttr::Position), Claim::Bind(la)) => la == lb,
                (Claim::Bind(la), Claim::GroupMember(lb)) | (Claim::GroupMember(lb), Claim::Bind(la)) => la == lb,
                (Claim::Bind(la), Claim::SimLine(lb)) | (Claim::SimLine(lb), Claim::Bind(la)) => la == lb,
                (Claim::Constraint(la), Claim::Constraint(lb)) => la == lb,
                (Claim::Constraint(la), Claim::Bind(lb)) | (Claim::Bind(lb), Claim::Constraint(la)) => la == lb,
                (Claim::Constraint(la), Claim::GroupMember(lb)) | (Claim::GroupMember(lb), Claim::Constraint(la)) => la == lb,
                (Claim::Constraint(la), Claim::SimLine(lb)) | (Claim::SimLine(lb), Claim::Constraint(la)) => la == lb,
                (Claim::ShareNode(la, na), Claim::ShareNode(lb, nb)) => la == lb && na == nb,
                (Claim::ShareNode(la, na), Claim::TrackNode(lb, Some(nb), TrackAttr::Position))
                | (Claim::TrackNode(lb, Some(nb), TrackAttr::Position), Claim::ShareNode(la, na)) => la == lb && na == nb,
                (Claim::ShareNode(la, _), Claim::GroupMember(lb)) | (Claim::GroupMember(lb), Claim::ShareNode(la, _)) => la == lb,
                (Claim::ShareNode(la, _), Claim::SimLine(lb)) | (Claim::SimLine(lb), Claim::ShareNode(la, _)) => la == lb,
                (Claim::TrackNode(la, _, TrackAttr::Position), Claim::GroupMember(lb))
                | (Claim::GroupMember(lb), Claim::TrackNode(la, _, TrackAttr::Position)) => la == lb,
                (Claim::TrackNode(la, _, TrackAttr::Position), Claim::SimLine(lb))
                | (Claim::SimLine(lb), Claim::TrackNode(la, _, TrackAttr::Position)) => la == lb,
                (Claim::GroupMember(la), Claim::GroupMember(lb)) => la == lb,
                (Claim::GroupMember(la), Claim::SimLine(lb)) | (Claim::SimLine(lb), Claim::GroupMember(la)) => la == lb,
                (Claim::SimLine(la), Claim::SimLine(lb)) => la == lb,
                // Respond parameters (C7, conditional) conflict with unconditional
                // writers on the same line/parameter — but compose with each other
                // (the fold sequences them by (moment, document order)).
                (Claim::RespondChannel(la, na, wa), Claim::TrackNode(lb, nb, wb))
                | (Claim::TrackNode(lb, nb, wb), Claim::RespondChannel(la, na, wa)) => {
                    la == lb && wa == wb && (na == nb || na.is_none() || nb.is_none())
                }
                (Claim::RespondChannel(la, _, TrackAttr::Position), Claim::Bind(lb))
                | (Claim::Bind(lb), Claim::RespondChannel(la, _, TrackAttr::Position)) => la == lb,
                (Claim::RespondChannel(la, _, TrackAttr::Position), Claim::ShareNode(lb, _))
                | (Claim::ShareNode(lb, _), Claim::RespondChannel(la, _, TrackAttr::Position)) => la == lb,
                (Claim::RespondChannel(la, _, TrackAttr::Position), Claim::GroupMember(lb))
                | (Claim::GroupMember(lb), Claim::RespondChannel(la, _, TrackAttr::Position)) => la == lb,
                (Claim::RespondChannel(la, _, TrackAttr::Position), Claim::SimLine(lb))
                | (Claim::SimLine(lb), Claim::RespondChannel(la, _, TrackAttr::Position)) => la == lb,
                (Claim::TrackNode(la, na, attr_a), Claim::TrackNode(lb, nb, attr_b)) => {
                    la == lb && attr_a == attr_b && (na == nb || na.is_none() || nb.is_none())
                }
                // Gradients write one color parameter of a line — two gradients on
                // the same line+role conflict (different roles compose: fill+stroke).
                (Claim::Gradient(la, ra_), Claim::Gradient(lb, rb_)) => la == lb && ra_ == rb_,
                _ => false,
            };
            if overlaps && seen_pairs.insert((ra.id.as_str(), rb.id.as_str())) {
                p.push(Problem::new(
                    &format!("relations ('{}' / '{}')", ra.id, rb.id),
                    "conflicting writers: two relations animate the same node attribute",
                ));
            }
        }
    }
}

// ---------------------------------------------------------------------------
// Determinism gate
// ---------------------------------------------------------------------------

pub struct GateReport {
    pub double_apply_equal: bool,
    pub round_trip_equal: bool,
    pub double_eval_equal: bool,
    pub problems: Vec<String>,
}

/// The determinism gate (mvp.md A4/A5):
/// 1. applying the same stream twice from scratch → byte-identical docs
/// 2. doc → bytes → parse → bytes is stable
/// 3. evaluating the same doc+tick twice → identical debug output
/// 4. (render determinism is checked by the caller via PNG hashes)
pub fn determinism_gate(cmds_text: &str, doc: &Document) -> GateReport {
    let mut report = GateReport {
        double_apply_equal: true,
        round_trip_equal: true,
        double_eval_equal: true,
        problems: Vec::new(),
    };

    // 1. Replay equality.
    match crate::command::parse_stream(cmds_text) {
        Ok(cmds) => {
            let mut a = Document::default();
            let mut b = Document::default();
            match (crate::command::apply_stream(&mut a, &cmds), crate::command::apply_stream(&mut b, &cmds)) {
                (Ok(_), Ok(_)) => {
                    let ba = format::doc_to_bytes(&a);
                    let bb = format::doc_to_bytes(&b);
                    if ba != bb {
                        report.double_apply_equal = false;
                        report.problems.push("applying the same stream twice produced different documents".into());
                    }
                }
                (Err(e1), _) => report.problems.push(format!("stream apply failed: {}", e1)),
                (_, Err(e2)) => report.problems.push(format!("second apply failed: {}", e2)),
            }
        }
        Err(e) => report.problems.push(format!("stream parse failed: {}", e)),
    }

    // 2. Round-trip stability.
    if let Ok(b1) = format::doc_to_bytes(doc) {
        if let Ok(d2) = format::parse_doc(std::str::from_utf8(&b1).unwrap_or("")) {
            if let Ok(b2) = format::doc_to_bytes(&d2) {
                if b1 != b2 {
                    report.round_trip_equal = false;
                    report.problems.push("save→load→save is not byte-stable".into());
                }
            }
        }
    }

    // 3. Evaluation stability at a few ticks.
    let tps = doc.root.ticks_per_second;
    for frac in [0i64, tps / 4, tps / 2, tps] {
        match (eval::evaluate(doc, frac), eval::evaluate(doc, frac)) {
            (Ok(a), Ok(b)) => {
                if format!("{:?}", a) != format!("{:?}", b) {
                    report.double_eval_equal = false;
                    report.problems.push(format!("evaluation at tick {} is not reproducible", frac));
                }
            }
            (Err(e), _) | (_, Err(e)) => report.problems.push(format!("evaluation failed at tick {}: {}", frac, e)),
        }
    }

    report
}

/// Validate + gate in one: the pre-save check the CLI and MCP use.
pub fn verify_before_save(doc: &Document) -> Result<(), String> {
    let problems = validate(doc);
    if !problems.is_empty() {
        return Err(format!("schema validation failed:\n{}", format_problems(&problems)));
    }
    // Round-trip stability is part of the gate.
    let b1 = format::doc_to_bytes(doc)?;
    let d2 = format::parse_doc(std::str::from_utf8(&b1).map_err(|_| "UTF-8")?)?;
    let b2 = format::doc_to_bytes(&d2)?;
    if b1 != b2 {
        return Err("determinism gate failed: save→load→save is not byte-stable".into());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::math::Vec3;

    #[test]
    fn rejects_bad_docs() {
        let mut doc = Document::default();
        doc.root.ticks_per_second = 1000; // wrong constant
        let mut l = Line::new("a");
        l.nodes = vec![
            Node::geom_at(Vec3::new(0.0, 0.0, 0.0), 0),
            Node::geom_at(Vec3::new(1.0, 1.0, 0.0), KNOT_U_STEP),
        ];
        doc.lines.push(l);
        doc.relations.push(Relation::new_bind("r", "a", "missing")); // dangling ref
        let problems = validate(&doc);
        assert!(problems.iter().any(|p| p.path.starts_with("root.ticksPerSecond")), "must flag wrong TPS");
        assert!(problems.iter().any(|p| p.message.contains("missing")), "must flag dangling relation ref: {:?}", problems);
    }

    #[test]
    fn rejects_descending_ticks_and_double_writers() {
        let mut doc = Document::default();
        let mut t = Line::new("trk");
        t.nodes = vec![Node::track(100, Value::Num(1.0)), Node::track(50, Value::Num(2.0))];
        doc.lines.push(t);
        let mut g = Line::new("g");
        g.nodes = vec![Node::geom_at(Vec3::ZERO, 0), Node::geom_at(Vec3::new(1.0, 0.0, 0.0), KNOT_U_STEP)];
        doc.lines.push(g);
        doc.relations.push(Relation::new_track("t1", "trk", "g", Some(0), TrackAttr::Width));
        doc.relations.push(Relation::new_track("t2", "trk", "g", Some(0), TrackAttr::Width)); // same node → conflict
        let problems = validate(&doc);
        assert!(problems.iter().any(|p| p.message.contains("ascending")), "must flag descending ticks");
        assert!(problems.iter().any(|p| p.message.contains("conflicting writers")), "must flag double writers");
    }
}
