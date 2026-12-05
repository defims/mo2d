//! Regression gates for the 2026-12-05 engineering fixes:
//! 1. recorded events must be folded exactly once (no `doc.events` passed as
//!    `extra` to `evaluate_with_events` — that duplicated every event);
//! 2. MCP `tool_apply` must roll back doc + log and validate regardless of
//!    the autosave flag;
//! 3. the stage must reject absurd Content-Length values before allocating.

use mo2d::eval;
use mo2d::json::{self, Value};
use mo2d::mcp::McpSession;
use mo2d::model::Document;
use mo2d::render::{render, Camera, RenderOpts};
use mo2d::sha::sha256_hex;
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

fn doc_from(text: &str) -> Document {
    let mut doc = Document::default();
    mo2d::command::apply_stream(&mut doc, &mo2d::command::parse_stream(text).unwrap()).unwrap();
    doc
}

/// A line + a tap respond with an ADDITIVE width write — folding the same
/// event twice makes the delta land twice, which is exactly what the bug did.
fn tap_doc() -> Document {
    doc_from(r#"{"v":1,"cmds":[
      {"op":"line.create","id":"g","width":4.0,"nodes":[{"p":[0,0,0]},{"p":[100,0,0]}]},
      {"op":"relation.create","type":"respond","trigger":"g","event":"tap","radius":30,
       "actions":[{"write":{"line":"g","attr":"width","mode":"add","value":5.0}}]},
      {"op":"event.fire","name":"tap","tick":10000000000,"target":"g","x":50,"y":0}
    ]}"#)
}

fn png_sha(lines: &[mo2d::eval::EvalLine], doc: &Document) -> String {
    let img = render(
        lines,
        doc.root.width as f64,
        doc.root.height as f64,
        &RenderOpts { width: doc.root.width, height: doc.root.height, camera: Camera::Ortho2d, samples: 1 },
    );
    sha256_hex(&mo2d::png::encode_png(&img))
}

#[test]
fn recorded_events_are_folded_exactly_once() {
    let doc = tap_doc();
    let tick = 10_000_000_000i64;
    assert_eq!(doc.events.len(), 1);

    // The fixed entry point folds the stored prefix once: 4 + 5 = 9.
    let once = eval::evaluate(&doc, tick).unwrap();
    let g = once.iter().find(|l| l.id == "g").unwrap();
    assert!((g.width - 9.0).abs() < 1e-9, "single fold must apply the delta once, got {}", g.width);

    // Demonstrate the original bug: passing doc.events as `extra` delivers
    // every event twice (4 + 5 + 5 = 14). Callers must never do this.
    let twice = eval::evaluate_with_events(&doc, tick, &doc.events).unwrap();
    let g2 = twice.iter().find(|l| l.id == "g").unwrap();
    assert!((g2.width - 14.0).abs() < 1e-9, "double fold should apply the delta twice, got {}", g2.width);

    // The two public render paths (MCP screenshot + frame export) must agree
    // with the single-fold result, i.e. they no longer pass doc.events as extra.
    let expected = png_sha(&once, &doc);

    let dir = std::env::temp_dir().join(format!("mo2d-fold-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let doc_path = dir.join("tap.mo2d");
    let mut session = McpSession::new(&doc_path, false).unwrap();
    session.doc = doc.clone();
    let args = json::parse(&format!(r#"{{"tick":{}}}"#, tick)).unwrap();
    let shot = session.tool_screenshot(&args, &dir).unwrap();
    let shot_sha = shot.get("sha256").and_then(Value::as_str).unwrap();
    assert_eq!(shot_sha, expected, "MCP screenshot must use the single-fold evaluation");

    let out = dir.join("frames");
    let result = mo2d::export::export_frames(
        &doc,
        &mo2d::export::ExportOpts {
            from_tick: tick,
            to_tick: tick,
            step: 1,
            camera: Camera::Ortho2d,
            width: None,
            height: None,
            asset_root: dir.clone(),
        },
        &out,
    ).unwrap();
    assert_eq!(result.frames.len(), 1);
    assert_eq!(result.frames[0].1, expected, "frame export must use the single-fold evaluation");
}

#[test]
fn mcp_apply_rolls_back_and_validates_without_autosave() {
    let dir = std::env::temp_dir().join(format!("mo2d-mcp-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let doc_path = dir.join("m.mo2d");
    let mut session = McpSession::new(&doc_path, false).unwrap(); // autosave OFF
    assert!(!session.autosave);

    // A structurally valid command: applied, logged, validated.
    let good = json::parse(r#"{"op":"line.create","id":"a","nodes":[{"p":[0,0,0]},{"p":[1,0,0]}]}"#).unwrap();
    let ok = session.tool_apply(&good).unwrap();
    assert_eq!(ok.get("applied").and_then(Value::as_i64), Some(1));
    assert_eq!(session.doc.lines.len(), 1);
    assert_eq!(session.log.len(), 1);

    // apply_stream accepts two sim relations on one line, but the validator
    // rejects the conflicting writers. With autosave off nothing used to
    // validate and the bad relations stayed; now it must be rejected AND both
    // doc and log rolled back.
    let before = mo2d::format::doc_to_bytes(&session.doc).unwrap();
    let log_before = session.log.clone();
    let bad = json::parse(r#"{"v":1,"cmds":[
      {"op":"relation.create","type":"sim","line":"a"},
      {"op":"relation.create","type":"sim","line":"a"}]}"#).unwrap();
    let err = session.tool_apply(&bad).unwrap_err();
    assert!(err.contains("validator rejected"), "unexpected error: {}", err);
    assert_eq!(mo2d::format::doc_to_bytes(&session.doc).unwrap(), before, "document must be rolled back");
    assert_eq!(session.log, log_before, "command log must be rolled back");
    assert!(session.doc.relations.is_empty());

    // Same rejection with autosave ON (validation is unconditional).
    let mut auto = McpSession::new(&dir.join("auto.mo2d"), true).unwrap();
    assert!(auto.tool_apply(&bad).is_err());
    assert!(auto.doc.relations.is_empty());
    assert!(auto.log.is_empty());
}

/// Minimal raw HTTP client that lets us send a lying Content-Length.
fn raw_http(port: u16, method: &str, path: &str, declared: usize, body: &[u8]) -> (u16, Vec<u8>) {
    let mut stream = TcpStream::connect(("127.0.0.1", port)).unwrap();
    stream.set_read_timeout(Some(Duration::from_secs(5))).unwrap();
    let head = format!(
        "{} {} HTTP/1.1\r\nHost: localhost\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
        method, path, declared
    );
    stream.write_all(head.as_bytes()).unwrap();
    stream.write_all(body).unwrap();
    let mut buf = Vec::new();
    let mut chunk = [0u8; 4096];
    loop {
        match stream.read(&mut chunk) {
            Ok(0) => break,
            Ok(n) => buf.extend_from_slice(&chunk[..n]),
            // A refused lying Content-Length leaves unread inbound bytes, so
            // closing the socket resets it; the 413 response already received
            // is still the answer we want.
            Err(e) if matches!(e.kind(), std::io::ErrorKind::ConnectionReset | std::io::ErrorKind::UnexpectedEof) => break,
            Err(e) => panic!("read response: {}", e),
        }
    }
    let split = buf.windows(4).position(|w| w == b"\r\n\r\n").expect("header end");
    let status: u16 = std::str::from_utf8(&buf[..split]).unwrap().split_whitespace().nth(1).unwrap().parse().unwrap();
    (status, buf[split + 4..].to_vec())
}

#[test]
fn stage_rejects_oversized_content_length() {
    static COUNTER: AtomicU64 = AtomicU64::new(0);
    let n = COUNTER.fetch_add(1, Ordering::SeqCst);
    let dir = std::env::temp_dir().join(format!("mo2d-len-{}-{}", std::process::id(), n));
    std::fs::create_dir_all(&dir).unwrap();
    let session = McpSession::new(&dir.join("s.mo2d"), true).unwrap();
    let state = Arc::new(Mutex::new(mo2d::stage::StageState::new(session)));
    let probe = TcpListener::bind("127.0.0.1:0").unwrap();
    let port = probe.local_addr().unwrap().port();
    drop(probe);
    std::thread::spawn(move || mo2d::stage::serve(state, port).unwrap());
    for _ in 0..100 {
        if TcpStream::connect(("127.0.0.1", port)).is_ok() { break; }
        std::thread::sleep(Duration::from_millis(20));
    }
    // 64 MiB declared, but only a few bytes sent — must be refused before any
    // allocation, with 413 and no attempt to read the missing body.
    let (status, _) = raw_http(port, "POST", "/cmd", 64 * 1024 * 1024, b"{}");
    assert_eq!(status, 413, "oversized Content-Length must be rejected");
    // A normal request still works (the cap did not break the happy path).
    let (status, body) = raw_http(port, "GET", "/scene", 0, b"");
    assert_eq!(status, 200);
    assert!(json::parse(&String::from_utf8_lossy(&body)).is_ok());
}
