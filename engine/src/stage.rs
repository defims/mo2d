//! A6 minimal stage: a thin viewport around the headless kernel.
//!
//! Five operations (mvp.md D8 as revised 2026-11-17, owner approved): draw
//! line / drag node / connect-line-to-build-relation / play / **tap** (tap a
//! line = `event.fire`; respond relations react in-file, roadmap C7). Zero
//! standard controls — the time baseline and playhead are themselves lines
//! (ai-interaction.md §3). Every interaction is a protocol command: document
//! commands mutate the doc (validated, saved); session commands (session.play /
//! session.seek) drive playback without touching document history.

use crate::command::{self, Command};
use crate::eval;
use crate::json::{self, Value};
use crate::mcp::McpSession;
use crate::png::encode_png;
use crate::render::{render_with_assets, RenderOpts};
use crate::sha::sha256_hex;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::{Arc, Mutex};

pub struct StageState {
    pub session: McpSession,
    pub tick: i64,
    /// B5 texture store (rooted at the document's directory).
    pub assets: crate::assets::AssetStore,
    /// Bumped on every applied document batch (B1: change detection).
    pub doc_epoch: u64,
    /// Last rendered PNG keyed by (doc_epoch, tick) — repeated /frame polls
    /// with nothing changed cost no evaluation, render, or encode (the
    /// stage's "edit viewport idle at 0% CPU" story: work happens only on
    /// real change).
    frame_cache: Option<(u64, i64, Vec<u8>)>,
    /// Session-state undo stack: (log_len_before, reversed inverse commands).
    undo_stack: Vec<(usize, Vec<Command>)>,
}

impl StageState {
    pub fn new(session: McpSession) -> StageState {
        let mut assets = crate::assets::AssetStore::new();
        // B7: a packaged document carries its textures in the blob area.
        if let Ok(loaded) = crate::format::load_doc_full(&session.doc_path) {
            assets.attach_blobs(&loaded.blobs);
        }
        StageState { session, tick: 0, doc_epoch: 0, frame_cache: None, assets, undo_stack: Vec::new() }
    }

    /// Apply a batch of document commands; roll back if the result or save fails.
    /// When `session.autosave` is false (player-host mode: play without writing
    /// back to disk), the exact same document truth and command stream run in
    /// memory without touching the file on disk.
    pub fn apply_commands(&mut self, cmds: &[Command]) -> Result<Value, String> {
        let backup = self.session.doc.clone();
        let effects = command::apply_stream(&mut self.session.doc, cmds)
            .map_err(|e| format!("apply failed: {}", e))?;
        let problems = crate::validate::validate(&self.session.doc);
        if !problems.is_empty() {
            self.session.doc = backup;
            return Err(format!("validator rejected the result:\n{}", crate::validate::format_problems(&problems)));
        }
        if self.session.autosave {
            if let Err(e) = self.session.save() {
                self.session.doc = backup;
                return Err(format!("save failed: {}", e));
            }
        }
        let log_before = self.session.log.len();
        self.session.log.extend(cmds.iter().cloned());
        let inv_cmds: Vec<Command> = effects.iter().rev().map(|e| e.inverse.clone()).collect();
        self.undo_stack.push((log_before, inv_cmds));
        self.doc_epoch += 1;
        let mut summaries = Vec::new();
        for e in &effects {
            summaries.push(Value::Str(e.summary.clone()));
        }
        let doc_bytes = crate::format::doc_to_bytes(&self.session.doc)?;
        let mut out = Value::obj();
        out.set("ok", Value::Bool(true));
        out.set("docSha256", Value::Str(sha256_hex(&doc_bytes)));
        out.set("applied", Value::Int(effects.len() as i64));
        out.set("summaries", Value::Arr(summaries));
        Ok(out)
    }

    /// Undo the most recent document command batch via its generated inverses.
    pub fn undo(&mut self) -> Result<Value, String> {
        let Some((log_before, inv_cmds)) = self.undo_stack.pop() else {
            let doc_bytes = crate::format::doc_to_bytes(&self.session.doc)?;
            let mut out = Value::obj();
            out.set("undone", Value::Int(0));
            out.set("docSha256", Value::Str(sha256_hex(&doc_bytes)));
            return Ok(out);
        };
        let backup = self.session.doc.clone();
        if let Err(e) = command::apply_stream(&mut self.session.doc, &inv_cmds) {
            self.session.doc = backup;
            self.undo_stack.push((log_before, inv_cmds));
            return Err(format!("undo failed: {}", e));
        }
        let problems = crate::validate::validate(&self.session.doc);
        if !problems.is_empty() {
            self.session.doc = backup;
            self.undo_stack.push((log_before, inv_cmds));
            return Err(format!("validator rejected undo:\n{}", crate::validate::format_problems(&problems)));
        }
        if self.session.autosave {
            if let Err(e) = self.session.save() {
                self.session.doc = backup;
                self.undo_stack.push((log_before, inv_cmds));
                return Err(format!("save failed: {}", e));
            }
        }
        self.session.log.truncate(log_before);
        self.doc_epoch += 1;
        let doc_bytes = crate::format::doc_to_bytes(&self.session.doc)?;
        let mut out = Value::obj();
        out.set("undone", Value::Int(inv_cmds.len() as i64));
        out.set("docSha256", Value::Str(sha256_hex(&doc_bytes)));
        Ok(out)
    }

    fn scene_json(&self) -> Result<Value, String> {
        let lines = eval::evaluate(&self.session.doc, self.tick)?;
        let mut out = Value::obj();
        let doc = &self.session.doc;
        out.set("tick", Value::Int(self.tick));
        out.set("playing", Value::Bool(false)); // playback runs client-side
        out.set("tps", Value::Int(doc.root.ticks_per_second));
        out.set("fps", Value::Num(doc.root.fps));
        out.set("width", Value::Int(doc.root.width as i64));
        out.set("height", Value::Int(doc.root.height as i64));
        let mut arr = Vec::new();
        for l in &lines {
            if l.tags.iter().any(|t| t == "track") {
                continue;
            }
            let mut lo = Value::obj();
            lo.set("id", Value::Str(l.id.clone()));
            lo.set("closed", Value::Bool(l.closed));
            lo.set("fillOn", Value::Bool(l.fill_on));
            lo.set("strokeOn", Value::Bool(l.stroke_on));
            lo.set("width", Value::Num(l.width));
            lo.set("tags", Value::Arr(l.tags.iter().map(|t| Value::Str(t.clone())).collect()));
            let mut nodes = Vec::new();
            for n in &l.nodes {
                nodes.push(Value::Arr(vec![Value::Num(n.p.x), Value::Num(n.p.y), Value::Num(n.p.z)]));
            }
            lo.set("nodes", Value::Arr(nodes));
            arr.push(lo);
        }
        out.set("lines", Value::Arr(arr));
        // C8 gesture lanes: read-only phase keys for the stage timeline.
        let mut gestures = Vec::new();
        for l in &doc.lines {
            if !l.tags.iter().any(|t| t == "gesture") {
                continue;
            }
            let mut go = Value::obj();
            go.set("id", Value::Str(l.id.clone()));
            let mut keys = Vec::new();
            for n in &l.nodes {
                if let Ok(t) = n.pos.tick() {
                    keys.push(Value::Arr(vec![Value::Num(t as f64), n.value.clone().unwrap_or(Value::Num(0.0))]));
                }
            }
            go.set("keys", Value::Arr(keys));
            gestures.push(go);
        }
        out.set("gestures", Value::Arr(gestures));
        let mut rels = Vec::new();
        for r in &doc.relations {
            let mut ro = Value::obj();
            ro.set("id", Value::Str(r.id.clone()));
            ro.set("type", Value::Str(r.kind.name().into()));
            match r.kind {
                crate::model::RelationKind::Bind => {
                    ro.set("target", Value::Str(r.bind_target.clone()));
                    ro.set("skeleton", Value::Str(r.bind_skeleton.clone()));
                }
                crate::model::RelationKind::Share => {
                    let mut d = Value::obj();
                    d.set("line", Value::Str(r.share_driver.0.clone()));
                    d.set("node", Value::Int(r.share_driver.1 as i64));
                    ro.set("driver", d);
                    let mut dr = Value::obj();
                    dr.set("line", Value::Str(r.share_driven.0.clone()));
                    dr.set("node", Value::Int(r.share_driven.1 as i64));
                    ro.set("driven", dr);
                }
                crate::model::RelationKind::Track => {
                    ro.set("trackLine", Value::Str(r.track_line.clone()));
                    let mut t = Value::obj();
                    t.set("line", Value::Str(r.track_target_line.clone()));
                    if let Some(n) = r.track_target_node {
                        t.set("node", Value::Int(n as i64));
                    }
                    ro.set("target", t);
                }
                crate::model::RelationKind::Gradient => {
                    ro.set("bar", Value::Str(r.gradient_bar.clone()));
                    ro.set("target", Value::Str(r.gradient_target.clone()));
                    ro.set("role", Value::Str(r.gradient_role.name().into()));
                }
                crate::model::RelationKind::Group => {
                    ro.set("box", Value::Str(r.group_box.clone()));
                    ro.set("members", Value::Arr(r.group_members.iter().map(|m| Value::Str(m.clone())).collect()));
                    ro.set("visible", Value::Bool(r.group_visible));
                }
                crate::model::RelationKind::Sim => {
                    ro.set("line", Value::Str(r.sim_line.clone()));
                    let mut anchors = Vec::new();
                    for (node, dl, dn) in &r.sim_anchors {
                        let mut a = Value::obj();
                        a.set("node", Value::Int(*node as i64));
                        let mut d = Value::obj();
                        d.set("line", Value::Str(dl.clone()));
                        d.set("node", Value::Int(*dn as i64));
                        a.set("driver", d);
                        anchors.push(a);
                    }
                    ro.set("anchors", Value::Arr(anchors));
                    if !r.sim_collide_with.is_empty() {
                        ro.set("collideWith", Value::Arr(r.sim_collide_with.iter().map(|c| Value::Str(c.clone())).collect()));
                        ro.set("radius", Value::Num(r.sim_radius));
                        ro.set("selfCollide", Value::Bool(r.sim_self_collide));
                    }
                }
                crate::model::RelationKind::Particles => {
                    ro.set("emitter", Value::Str(r.part_emitter.clone()));
                    ro.set("node", Value::Int(r.part_node as i64));
                    ro.set("rate", Value::Num(r.part_rate));
                    ro.set("seed", Value::Int(r.part_seed));
                    if !r.part_collide_with.is_empty() {
                        ro.set("collideWith", Value::Arr(r.part_collide_with.iter().map(|c| Value::Str(c.clone())).collect()));
                        ro.set("bounce", Value::Num(r.part_bounce));
                        ro.set("radius", Value::Num(r.part_radius));
                    }
                }
                crate::model::RelationKind::Oscillate => {
                    ro.set("target", Value::Str(r.osc_target.clone()));
                    if let Some(n) = r.osc_node {
                        ro.set("node", Value::Int(n as i64));
                    }
                    ro.set("attr", Value::Str(r.osc_attr.name().into()));
                }
                crate::model::RelationKind::Respond => {
                    ro.set("trigger", Value::Str(r.resp_trigger.clone()));
                    ro.set("event", Value::Str(r.resp_event.code().into()));
                }
                crate::model::RelationKind::Constraint => {
                    ro.set("line", Value::Str(r.const_line.clone()));
                    if !r.const_pins.is_empty() {
                        ro.set("pins", Value::Arr(r.const_pins.iter().map(|&n| Value::Int(n as i64)).collect()));
                    }
                }
            }
            rels.push(ro);
        }
        out.set("relations", Value::Arr(rels));
        Ok(out)
    }

    fn frame_png(&mut self) -> Result<Vec<u8>, String> {
        // Cache hit: same document epoch + same tick → the bytes are identical.
        if let Some((epoch, tick, png)) = &self.frame_cache {
            if *epoch == self.doc_epoch && *tick == self.tick {
                return Ok(png.clone());
            }
        }
        let lines = eval::evaluate(&self.session.doc, self.tick)?;
        self.assets.root = self.session.doc_path.parent().map(|p| p.to_path_buf()).unwrap_or_default();
        let doc = &self.session.doc;
        let img = render_with_assets(
            &lines,
            doc.root.width as f64,
            doc.root.height as f64,
            &RenderOpts { width: doc.root.width, height: doc.root.height, camera: Default::default(), samples: 1 },
            &mut self.assets,
        );
        let png = encode_png(&img);
        self.frame_cache = Some((self.doc_epoch, self.tick, png.clone()));
        Ok(png)
    }
}

/// Run the stage HTTP server (blocks).
pub fn serve(state: Arc<Mutex<StageState>>, port: u16) -> Result<(), String> {
    let listener = TcpListener::bind(("127.0.0.1", port)).map_err(|e| format!("bind 127.0.0.1:{}: {}", port, e))?;
    eprintln!("mo2d stage listening on http://127.0.0.1:{}", port);
    for stream in listener.incoming() {
        let Ok(stream) = stream else { continue };
        let state = Arc::clone(&state);
        std::thread::spawn(move || {
            let _ = handle_connection(stream, state);
        });
    }
    Ok(())
}

fn handle_connection(stream: TcpStream, state: Arc<Mutex<StageState>>) -> Result<(), String> {
    let mut reader = BufReader::new(stream.try_clone().map_err(|e| e.to_string())?);
    let mut request_line = String::new();
    if reader.read_line(&mut request_line).unwrap_or(0) == 0 {
        return Ok(());
    }
    let mut parts = request_line.split_whitespace();
    let method = parts.next().unwrap_or("").to_string();
    let target = parts.next().unwrap_or("/").to_string();

    // Cap request bodies: an absurd Content-Length must not turn into an
    // unchecked `vec![0u8; n]` allocation (16 MiB is ample for a command batch).
    const MAX_BODY_BYTES: usize = 16 * 1024 * 1024;

    // Headers.
    let mut content_length = 0usize;
    loop {
        let mut line = String::new();
        if reader.read_line(&mut line).unwrap_or(0) == 0 {
            break;
        }
        let trimmed = line.trim();
        if trimmed.is_empty() {
            break;
        }
        if let Some(v) = trimmed.to_ascii_lowercase().strip_prefix("content-length:") {
            content_length = v.trim().parse().unwrap_or(0);
        }
    }
    if content_length > MAX_BODY_BYTES {
        return respond_status(stream, 413, "payload too large");
    }
    let (path, query) = match target.split_once('?') {
        Some((p, q)) => (p.to_string(), q.to_string()),
        None => (target.clone(), String::new()),
    };

    match (method.as_str(), path.as_str()) {
        ("GET", "/") => respond_html(stream, include_str!("stage.html")),
        ("GET", "/scene") => {
            let body = {
                let st = state.lock().unwrap();
                json::to_string(&st.scene_json()?)?
            };
            respond_json(stream, &body)
        }
        ("GET", "/frame") => {
            // /frame?tick=N
            let png = {
                let mut st = state.lock().unwrap();
                if let Some(t) = query_param(&query, "tick").and_then(|v| v.parse::<i64>().ok()) {
                    st.tick = t;
                }
                st.frame_png()?
            };
            respond_bytes(stream, "image/png", &png)
        }
        ("GET", "/doc") => {
            let body = {
                let st = state.lock().unwrap();
                json::to_string(&crate::format::doc_to_value(&st.session.doc))?
            };
            respond_bytes(stream, "application/json", body.as_bytes())
        }
        ("GET", "/history") => {
            let body = {
                let st = state.lock().unwrap();
                let cmds: Vec<Value> = st.session.log.iter().map(|c| c.to_value()).collect();
                let mut o = Value::obj();
                o.set("v", Value::Int(command::PROTOCOL_VERSION));
                o.set("cmds", Value::Arr(cmds));
                json::to_string(&o)?
            };
            respond_json(stream, &body)
        }
        ("POST", "/cmd") => {
            let mut body = vec![0u8; content_length];
            reader.read_exact(&mut body).map_err(|e| e.to_string())?;
            let text = String::from_utf8_lossy(&body).to_string();
            let result = handle_cmd(&state, &text);
            let body = match result {
                Ok(mut v) => {
                    v.set("ok", Value::Bool(true));
                    json::to_string(&v)?
                }
                Err(e) => {
                    let mut v = Value::obj();
                    v.set("ok", Value::Bool(false));
                    v.set("error", Value::Str(e));
                    json::to_string(&v)?
                }
            };
            respond_json(stream, &body)
        }
        _ => respond_status(stream, 404, "not found"),
    }
}

/// Apply document commands and session.* commands arriving from the page.
fn handle_cmd(state: &Arc<Mutex<StageState>>, text: &str) -> Result<Value, String> {
    // Accept {"op":...} single, or {"v":1,"cmds":[...]}.
    let parsed = json::parse(text)?;
    let cmds: Vec<Command> = if parsed.get("cmds").is_some() {
        command::parse_stream(text)?
    } else {
        vec![value_to_command(&parsed)?]
    };

    let mut st = state.lock().unwrap();
    let mut response = Value::obj();
    // Split: session.* vs document commands.
    let mut doc_cmds = Vec::new();
    let flush_docs = |st: &mut StageState, doc_cmds: &mut Vec<Command>, response: &mut Value| -> Result<(), String> {
        if !doc_cmds.is_empty() {
            let apply_result = st.apply_commands(doc_cmds)?;
            doc_cmds.clear();
            for (k, v) in apply_result.as_obj().unwrap_or(&[]).to_vec() {
                response.set(&k, v);
            }
        }
        Ok(())
    };
    for c in &cmds {
        if c.op == "session.play" || c.op == "session.pause" || c.op == "session.seek" {
            match c.op.as_str() {
                "session.seek" => {
                    let t = c.arg("tick").and_then(|v| v.as_i64()).ok_or("session.seek: tick required")?;
                    st.tick = t;
                }
                _ => {} // play/pause run client-side; recorded for the log only
            }
            let mut ack = Value::obj();
            ack.set("tick", Value::Int(st.tick));
            response.set("session", ack);
        } else if c.op == "session.undo" {
            flush_docs(&mut st, &mut doc_cmds, &mut response)?;
            let undo_result = st.undo()?;
            for (k, v) in undo_result.as_obj().unwrap_or(&[]).to_vec() {
                response.set(&k, v);
            }
        } else {
            doc_cmds.push(c.clone());
        }
    }
    flush_docs(&mut st, &mut doc_cmds, &mut response)?;
    if response.as_obj().map(|o| o.is_empty()).unwrap_or(true) {
        response.set("applied", Value::Int(0));
    }
    Ok(response)
}

fn value_to_command(v: &Value) -> Result<Command, String> {
    let op = v.get("op").and_then(|x| x.as_str()).ok_or("command object needs 'op'")?.to_string();
    let args = match v {
        Value::Obj(fields) => fields.iter().filter(|(k, _)| k != "op").cloned().collect(),
        _ => Vec::new(),
    };
    Ok(Command { op, args })
}

fn query_param(query: &str, key: &str) -> Option<String> {
    for pair in query.split('&') {
        let mut it = pair.splitn(2, '=');
        if it.next() == Some(key) {
            return it.next().map(|v| v.to_string());
        }
    }
    None
}

fn respond_html(stream: TcpStream, body: &str) -> Result<(), String> {
    respond_bytes(stream, "text/html; charset=utf-8", body.as_bytes())
}

fn respond_json(stream: TcpStream, body: &str) -> Result<(), String> {
    respond_bytes(stream, "application/json", body.as_bytes())
}

fn respond_bytes(mut stream: TcpStream, content_type: &str, body: &[u8]) -> Result<(), String> {
    let head = format!(
        "HTTP/1.1 200 OK\r\nContent-Type: {}\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n",
        content_type,
        body.len()
    );
    stream.write_all(head.as_bytes()).map_err(|e| e.to_string())?;
    stream.write_all(body).map_err(|e| e.to_string())?;
    stream.flush().map_err(|e| e.to_string())
}

fn respond_status(mut stream: TcpStream, code: u16, reason: &str) -> Result<(), String> {
    let head = format!("HTTP/1.1 {} {}\r\nContent-Length: 0\r\nConnection: close\r\n\r\n", code, reason);
    stream.write_all(head.as_bytes()).map_err(|e| e.to_string())?;
    stream.flush().map_err(|e| e.to_string())
}
