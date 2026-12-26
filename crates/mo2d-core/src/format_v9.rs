// SPDX-License-Identifier: MIT OR Apache-2.0
//! Canonical byte-deterministic `.mo2d/v9.0` file format serializer, validator & dual-container packager.
//!
//! Implements `docs/file-format.md`:
//! - `"schema": "mo2d/v9.0"`, `"timeUnit": "ticks_254016000000_per_sec"`.
//! - Deterministic canonical field order, sorted map keys, zero timestamps, unknown-key passthrough.
//! - Strict load-time Lean 4 invariant gates:
//!   1. `PosWeight > 0` (rejects `<= 0` / `NaN` / `Infinity`)
//!   2. `StrictFaceClosed` (every face non-empty closed head-to-tail cycle)
//!   3. Inductive `SceneTree` (nested `children` only, valid `clipFace` & payload refs)
//!   4. `WarpDagAcyclic` (`warpDag_no_cycle` for any length `k >= 1`)
//!   5. `EncapsulatedAsset` boundary separation (`publicPorts` vs sealed `privateComplex`/`privateMatters`)
//! - Dual container forms:
//!   1. Project directory (`document.mo2d.json` + `assets/<name>`)
//!   2. Single-file package (`<canonical JSON>\n--BLOBS--\n<name>\t<len>\n<bytes>...`)
//!   with atomic temp+rename writes and byte-identical round-trips.

use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::io::Write;
use std::path::Path;

use crate::json::{self, Value};

pub const BLOB_MARKER: &str = "--BLOBS--";

/// Atomic write via sibling temp file + sync + rename.
pub fn write_atomic(path: &Path, bytes: &[u8]) -> Result<(), String> {
    let dir = path.parent().ok_or("invalid path (no parent)")?;
    let tmp = dir.join(format!(
        ".{}.tmp-{}",
        path.file_name().and_then(|n| n.to_str()).unwrap_or("mo2d"),
        std::process::id()
    ));
    {
        let mut f = fs::File::create(&tmp).map_err(|e| format!("create {}: {}", tmp.display(), e))?;
        f.write_all(bytes).map_err(|e| format!("write {}: {}", tmp.display(), e))?;
        f.sync_all().map_err(|e| format!("sync {}: {}", tmp.display(), e))?;
    }
    fs::rename(&tmp, path).map_err(|e| format!("rename {} -> {}: {}", tmp.display(), path.display(), e))?;
    Ok(())
}

use super::cocreate_caps::{AgentKind, EncapsulatedAsset, PortDomain, PortSpec};
use super::curve_complex::{
    BilateralColor, CurveComplex, CurveEdge, Face, FillStyle, HalfEdge, PosWeight, Vertex,
    VertexDelta, VertexId,
};
use super::matter_lens::{
    ActionTimelineMatter, BitmapMatter, BlendDomain, FrameSelectorEntry, FrameSelectorMatter,
    KeyframeAddress, Matter, ParticleMatter, PhysicsStepMatter, SimplexWeights, SkeletonMatter,
    SparseKeyframe, SparseTrack, SphereRigMatter, Stage3DMatter, TimelineMatter, TrackDomain,
    TrackEasing, TrackKeyValue, TrackTarget, WarpEdge,
};
use super::scene_tree::{BlendMode, DrawPayload, SceneNode};
use super::world_machine::{ProtectedResidual, WorldOp, WorldState};

pub const SCHEMA_V9: &str = "mo2d/v9.0";
pub const TIME_UNIT_V9: &str = "ticks_254016000000_per_sec";
pub const PROJECT_DOC_FILENAME: &str = "document.mo2d.json";
pub const PROJECT_ASSETS_DIR: &str = "assets";

/// Loaded v9.0 package containing the validated `WorldState`, sorted immutable media blobs,
/// and any forward-compatible unknown top-level envelope keys.
#[derive(Debug, Clone, PartialEq)]
pub struct LoadedV9Package {
    pub world: WorldState,
    pub blobs: Vec<(String, Vec<u8>)>,
    pub unknown: Vec<(String, Value)>,
}

fn check_blob_name(name: &str) -> Result<(), String> {
    if name.is_empty() {
        return Err("blob name must not be empty".into());
    }
    if name.contains('\t')
        || name.contains('\n')
        || name.contains('\r')
        || name.contains("..")
        || name.starts_with('/')
        || name.starts_with('\\')
    {
        return Err(format!("invalid blob name '{}'", name));
    }
    Ok(())
}

fn unknown_of(obj: &Value, known: &[&str]) -> Vec<(String, Value)> {
    match obj {
        Value::Obj(fields) => fields
            .iter()
            .filter(|(k, _)| !known.contains(&k.as_str()))
            .cloned()
            .collect(),
        _ => Vec::new(),
    }
}

fn append_unknown(v: &mut Value, unknown: &[(String, Value)]) {
    for (k, val) in unknown {
        if v.get(k).is_none() {
            v.set(k, val.clone());
        }
    }
}

fn parse_u32(v: &Value, ctx: &str) -> Result<u32, String> {
    let n = v
        .as_i64()
        .ok_or_else(|| format!("{}: expected integer", ctx))?;
    u32::try_from(n).map_err(|_| format!("{}: {} out of u32 range", ctx, n))
}

fn parse_u64(v: &Value, ctx: &str) -> Result<u64, String> {
    let n = v
        .as_i64()
        .ok_or_else(|| format!("{}: expected integer", ctx))?;
    u64::try_from(n).map_err(|_| format!("{}: {} out of u64 range", ctx, n))
}

fn parse_i64(v: &Value, ctx: &str) -> Result<i64, String> {
    v.as_i64()
        .ok_or_else(|| format!("{}: expected integer", ctx))
}

fn parse_f64(v: &Value, ctx: &str) -> Result<f64, String> {
    v.as_f64()
        .ok_or_else(|| format!("{}: expected finite number", ctx))
}

fn parse_rgba_f64(v: &Value, ctx: &str) -> Result<[f64; 4], String> {
    let arr = v
        .as_arr()
        .ok_or_else(|| format!("{}: expected [r, g, b, a]", ctx))?;
    if arr.len() != 4 {
        return Err(format!("{}: expected 4 RGBA components, got {}", ctx, arr.len()));
    }
    Ok([
        parse_f64(&arr[0], &format!("{}[0]", ctx))?,
        parse_f64(&arr[1], &format!("{}[1]", ctx))?,
        parse_f64(&arr[2], &format!("{}[2]", ctx))?,
        parse_f64(&arr[3], &format!("{}[3]", ctx))?,
    ])
}

/// Emit integral JS-safe finite floats as `Value::Int` to match `JSON.stringify` byte-for-byte.
fn f64_to_canonical_value(x: f64) -> Value {
    if x.is_finite() && x.fract() == 0.0 && x.abs() <= 9_007_199_254_740_991.0 {
        Value::Int(if x == 0.0 { 0 } else { x as i64 })
    } else {
        Value::Num(x)
    }
}

fn rgba_to_value(c: [f64; 4]) -> Value {
    Value::Arr(c.iter().map(|&x| f64_to_canonical_value(x)).collect())
}

fn bilateral_to_value(c: &BilateralColor) -> Value {
    let mut o = Value::obj();
    o.set("left", rgba_to_value(c.left));
    o.set("right", rgba_to_value(c.right));
    o.set("softness", f64_to_canonical_value(c.softness));
    o
}

fn bilateral_from_value(v: &Value, ctx: &str) -> Result<BilateralColor, String> {
    let left = parse_rgba_f64(
        v.get("left").ok_or_else(|| format!("{}: missing 'left'", ctx))?,
        &format!("{}.left", ctx),
    )?;
    let right = parse_rgba_f64(
        v.get("right").ok_or_else(|| format!("{}: missing 'right'", ctx))?,
        &format!("{}.right", ctx),
    )?;
    let softness = parse_f64(
        v.get("softness")
            .ok_or_else(|| format!("{}: missing 'softness'", ctx))?,
        &format!("{}.softness", ctx),
    )?;
    BilateralColor::new(left, right, softness)
}

fn vertex_to_value(v: &Vertex) -> Value {
    let mut o = Value::obj();
    o.set("id", Value::Int(v.id as i64));
    o.set("x", Value::Int(v.x));
    o.set("y", Value::Int(v.y));
    o.set("rho", Value::Int(v.rho));
    o.set(
        "prev",
        Value::Arr(vec![
            Value::Int(v.prev_x),
            Value::Int(v.prev_y),
            Value::Int(v.prev_rho),
        ]),
    );
    o.set("topoEpoch", Value::Int(v.topo_epoch as i64));
    o
}

fn vertex_from_value(v: &Value, idx: usize) -> Result<Vertex, String> {
    let ctx = format!("complex.vertices[{}]", idx);
    let id = parse_u32(v.get("id").ok_or_else(|| format!("{}: missing 'id'", ctx))?, &ctx)?;
    let x = parse_i64(v.get("x").ok_or_else(|| format!("{}: missing 'x'", ctx))?, &ctx)?;
    let y = parse_i64(v.get("y").ok_or_else(|| format!("{}: missing 'y'", ctx))?, &ctx)?;
    let rho = parse_i64(v.get("rho").ok_or_else(|| format!("{}: missing 'rho'", ctx))?, &ctx)?;
    let prev = v
        .get("prev")
        .and_then(|p| p.as_arr())
        .ok_or_else(|| format!("{}: missing 'prev' [x,y,rho]", ctx))?;
    if prev.len() != 3 {
        return Err(format!("{}: 'prev' must have 3 elements", ctx));
    }
    let prev_x = parse_i64(&prev[0], &format!("{}.prev[0]", ctx))?;
    let prev_y = parse_i64(&prev[1], &format!("{}.prev[1]", ctx))?;
    let prev_rho = parse_i64(&prev[2], &format!("{}.prev[2]", ctx))?;
    let topo_epoch = match v.get("topoEpoch") {
        Some(ep) => parse_u64(ep, &format!("{}.topoEpoch", ctx))?,
        None => 1,
    };
    Ok(Vertex {
        id,
        x,
        y,
        rho,
        prev_x,
        prev_y,
        prev_rho,
        topo_epoch,
    })
}

fn edge_to_value(e: &CurveEdge) -> Value {
    let mut o = Value::obj();
    o.set("id", Value::Int(e.id as i64));
    o.set("vStart", Value::Int(e.v_start as i64));
    o.set("vEnd", Value::Int(e.v_end as i64));
    o.set(
        "ctrl",
        Value::Arr(vec![
            Value::Int(e.ctrl_x),
            Value::Int(e.ctrl_y),
            Value::Int(e.ctrl_rho),
        ]),
    );
    o.set("posWeight", f64_to_canonical_value(e.pos_weight.value()));
    o.set("topoEpoch", Value::Int(e.topo_epoch as i64));
    o.set("colorStart", bilateral_to_value(&e.color_start));
    o.set("colorEnd", bilateral_to_value(&e.color_end));
    o
}

fn edge_from_value(v: &Value, idx: usize) -> Result<CurveEdge, String> {
    let ctx = format!("complex.edges[{}]", idx);
    let id = parse_u32(v.get("id").ok_or_else(|| format!("{}: missing 'id'", ctx))?, &ctx)?;
    let v_start = parse_u32(
        v.get("vStart")
            .ok_or_else(|| format!("{}: missing 'vStart'", ctx))?,
        &ctx,
    )?;
    let v_end = parse_u32(
        v.get("vEnd")
            .ok_or_else(|| format!("{}: missing 'vEnd'", ctx))?,
        &ctx,
    )?;
    let ctrl = v
        .get("ctrl")
        .and_then(|c| c.as_arr())
        .ok_or_else(|| format!("{}: missing 'ctrl' [x,y,rho]", ctx))?;
    if ctrl.len() != 3 {
        return Err(format!("{}: 'ctrl' must have 3 elements", ctx));
    }
    let ctrl_x = parse_i64(&ctrl[0], &format!("{}.ctrl[0]", ctx))?;
    let ctrl_y = parse_i64(&ctrl[1], &format!("{}.ctrl[1]", ctx))?;
    let ctrl_rho = parse_i64(&ctrl[2], &format!("{}.ctrl[2]", ctx))?;
    let pos_weight = PosWeight::new(parse_f64(
        v.get("posWeight")
            .ok_or_else(|| format!("{}: missing 'posWeight'", ctx))?,
        &format!("{}.posWeight", ctx),
    )?)?;
    let topo_epoch = match v.get("topoEpoch") {
        Some(ep) => parse_u64(ep, &format!("{}.topoEpoch", ctx))?,
        None => 1,
    };
    let color_start = bilateral_from_value(
        v.get("colorStart")
            .ok_or_else(|| format!("{}: missing 'colorStart'", ctx))?,
        &format!("{}.colorStart", ctx),
    )?;
    let color_end = bilateral_from_value(
        v.get("colorEnd")
            .ok_or_else(|| format!("{}: missing 'colorEnd'", ctx))?,
        &format!("{}.colorEnd", ctx),
    )?;
    Ok(CurveEdge {
        id,
        v_start,
        v_end,
        ctrl_x,
        ctrl_y,
        ctrl_rho,
        pos_weight,
        color_start,
        color_end,
        topo_epoch,
    })
}

fn face_to_value(f: &Face) -> Value {
    let mut o = Value::obj();
    o.set("id", Value::Int(f.id as i64));
    o.set(
        "halfEdges",
        Value::Arr(
            f.half_edges
                .iter()
                .map(|he| {
                    let mut ho = Value::obj();
                    ho.set("edge", Value::Int(he.edge as i64));
                    ho.set("forward", Value::Bool(he.forward));
                    ho
                })
                .collect(),
        ),
    );
    let mut fill_o = Value::obj();
    match f.fill {
        FillStyle::Solid(rgba) => {
            fill_o.set("kind", Value::Str("solid".into()));
            fill_o.set("color", rgba_to_value(rgba));
        }
        FillStyle::DiffusionHarmonic => {
            fill_o.set("kind", Value::Str("diffusionHarmonic".into()));
        }
        FillStyle::MatterTexture(mid) => {
            fill_o.set("kind", Value::Str("matterTexture".into()));
            fill_o.set("matterId", Value::Int(mid as i64));
        }
    }
    o.set("fill", fill_o);
    o.set("topoEpoch", Value::Int(f.topo_epoch as i64));
    o
}

fn face_from_value(v: &Value, idx: usize) -> Result<Face, String> {
    let ctx = format!("complex.faces[{}]", idx);
    let id = parse_u32(v.get("id").ok_or_else(|| format!("{}: missing 'id'", ctx))?, &ctx)?;
    let hes_arr = v
        .get("halfEdges")
        .and_then(|x| x.as_arr())
        .ok_or_else(|| format!("{}: missing 'halfEdges' array", ctx))?;
    let mut half_edges = Vec::with_capacity(hes_arr.len());
    for (hi, hv) in hes_arr.iter().enumerate() {
        let hctx = format!("{}.halfEdges[{}]", ctx, hi);
        let edge = parse_u32(
            hv.get("edge").ok_or_else(|| format!("{}: missing 'edge'", hctx))?,
            &hctx,
        )?;
        let forward = hv
            .get("forward")
            .and_then(|b| b.as_bool())
            .ok_or_else(|| format!("{}: missing bool 'forward'", hctx))?;
        half_edges.push(HalfEdge::new(edge, forward));
    }
    let fill_v = v.get("fill").ok_or_else(|| format!("{}: missing 'fill'", ctx))?;
    let kind = fill_v
        .get("kind")
        .and_then(|k| k.as_str())
        .ok_or_else(|| format!("{}: fill missing 'kind'", ctx))?;
    let fill = match kind {
        "solid" => FillStyle::Solid(parse_rgba_f64(
            fill_v
                .get("color")
                .ok_or_else(|| format!("{}: solid fill missing 'color'", ctx))?,
            &format!("{}.fill.color", ctx),
        )?),
        "diffusionHarmonic" => FillStyle::DiffusionHarmonic,
        "matterTexture" => FillStyle::MatterTexture(parse_u32(
            fill_v
                .get("matterId")
                .ok_or_else(|| format!("{}: matterTexture missing 'matterId'", ctx))?,
            &format!("{}.fill.matterId", ctx),
        )?),
        other => return Err(format!("{}: unknown fill kind '{}'", ctx, other)),
    };
    let topo_epoch = match v.get("topoEpoch") {
        Some(ep) => parse_u64(ep, &format!("{}.topoEpoch", ctx))?,
        None => 1,
    };
    Ok(Face {
        id,
        half_edges,
        fill,
        topo_epoch,
    })
}

fn complex_to_value(cc: &CurveComplex) -> Value {
    let mut o = Value::obj();
    o.set("vertices", Value::Arr(cc.vertices.iter().map(vertex_to_value).collect()));
    o.set("edges", Value::Arr(cc.edges.iter().map(edge_to_value).collect()));
    o.set("faces", Value::Arr(cc.faces.iter().map(face_to_value).collect()));
    o
}

fn complex_from_value(v: &Value) -> Result<CurveComplex, String> {
    let verts_arr = v
        .get("vertices")
        .and_then(|x| x.as_arr())
        .ok_or("complex missing 'vertices' array")?;
    let edges_arr = v
        .get("edges")
        .and_then(|x| x.as_arr())
        .ok_or("complex missing 'edges' array")?;
    let faces_arr = v
        .get("faces")
        .and_then(|x| x.as_arr())
        .ok_or("complex missing 'faces' array")?;
    let mut vertices = Vec::with_capacity(verts_arr.len());
    for (i, vv) in verts_arr.iter().enumerate() {
        vertices.push(vertex_from_value(vv, i)?);
    }
    let mut edges = Vec::with_capacity(edges_arr.len());
    for (i, ev) in edges_arr.iter().enumerate() {
        edges.push(edge_from_value(ev, i)?);
    }
    let mut faces = Vec::with_capacity(faces_arr.len());
    for (i, fv) in faces_arr.iter().enumerate() {
        faces.push(face_from_value(fv, i)?);
    }
    let cc = CurveComplex {
        vertices,
        edges,
        faces,
    };
    cc.validate()?;
    Ok(cc)
}

fn payload_to_value(p: &DrawPayload) -> Value {
    let mut o = Value::obj();
    match p {
        DrawPayload::Empty => o.set("kind", Value::Str("empty".into())),
        DrawPayload::Edges(eids) => {
            o.set("kind", Value::Str("edges".into()));
            o.set("edgeIds", Value::Arr(eids.iter().map(|&id| Value::Int(id as i64)).collect()));
        }
        DrawPayload::Faces(fids) => {
            o.set("kind", Value::Str("faces".into()));
            o.set("faceIds", Value::Arr(fids.iter().map(|&id| Value::Int(id as i64)).collect()));
        }
        DrawPayload::MatterVisual(mid) => {
            o.set("kind", Value::Str("matterVisual".into()));
            o.set("matterId", Value::Int(*mid as i64));
        }
    }
    o
}

fn payload_from_value(v: &Value, ctx: &str) -> Result<DrawPayload, String> {
    let kind = v
        .get("kind")
        .and_then(|k| k.as_str())
        .ok_or_else(|| format!("{}: payload missing 'kind'", ctx))?;
    match kind {
        "empty" => Ok(DrawPayload::Empty),
        "edges" => {
            let arr = v
                .get("edgeIds")
                .and_then(|x| x.as_arr())
                .ok_or_else(|| format!("{}: edges payload missing 'edgeIds'", ctx))?;
            let mut ids = Vec::with_capacity(arr.len());
            for (i, item) in arr.iter().enumerate() {
                ids.push(parse_u32(item, &format!("{}.edgeIds[{}]", ctx, i))?);
            }
            Ok(DrawPayload::Edges(ids))
        }
        "faces" => {
            let arr = v
                .get("faceIds")
                .and_then(|x| x.as_arr())
                .ok_or_else(|| format!("{}: faces payload missing 'faceIds'", ctx))?;
            let mut ids = Vec::with_capacity(arr.len());
            for (i, item) in arr.iter().enumerate() {
                ids.push(parse_u32(item, &format!("{}.faceIds[{}]", ctx, i))?);
            }
            Ok(DrawPayload::Faces(ids))
        }
        "matterVisual" => Ok(DrawPayload::MatterVisual(parse_u32(
            v.get("matterId")
                .ok_or_else(|| format!("{}: matterVisual payload missing 'matterId'", ctx))?,
            &format!("{}.matterId", ctx),
        )?)),
        other => Err(format!("{}: unknown payload kind '{}'", ctx, other)),
    }
}

fn scene_to_value(n: &SceneNode) -> Value {
    let mut o = Value::obj();
    o.set("id", Value::Int(n.id as i64));
    o.set("visible", Value::Bool(n.visible));
    o.set("opacity", Value::Int(n.opacity as i64));
    o.set("blend", Value::Str(n.blend.as_str().into()));
    o.set(
        "clipFace",
        match n.clip_face {
            Some(fid) => Value::Int(fid as i64),
            None => Value::Null,
        },
    );
    o.set("payload", payload_to_value(&n.payload));
    o.set("children", Value::Arr(n.children.iter().map(scene_to_value).collect()));
    if let Some(asset_ref) = n.asset_ref {
        o.set("assetRef", Value::Int(asset_ref as i64));
    }
    if let Some(asset_kind) = n.asset_kind {
        o.set("assetKind", Value::Str(asset_kind.as_str().into()));
    }
    if n.sealed {
        o.set("sealed", Value::Bool(true));
    }
    o
}

fn scene_from_value(v: &Value, ctx: &str) -> Result<SceneNode, String> {
    if v.get("parentId").is_some() {
        return Err(format!(
            "{}: flat 'parentId' pointers are forbidden in inductive v9.0 SceneTree",
            ctx
        ));
    }
    let id = parse_u32(v.get("id").ok_or_else(|| format!("{}: missing 'id'", ctx))?, ctx)?;
    let visible = v
        .get("visible")
        .and_then(|b| b.as_bool())
        .ok_or_else(|| format!("{}: missing bool 'visible'", ctx))?;
    let opacity_i = parse_u32(
        v.get("opacity").ok_or_else(|| format!("{}: missing 'opacity'", ctx))?,
        &format!("{}.opacity", ctx),
    )?;
    if opacity_i > 1000 {
        return Err(format!("{}: opacity {} exceeds 1000", ctx, opacity_i));
    }
    let blend = BlendMode::parse(
        v.get("blend")
            .and_then(|b| b.as_str())
            .ok_or_else(|| format!("{}: missing 'blend'", ctx))?,
    )?;
    let clip_face = match v.get("clipFace") {
        None | Some(Value::Null) => None,
        Some(cf) => Some(parse_u32(cf, &format!("{}.clipFace", ctx))?),
    };
    let payload = payload_from_value(
        v.get("payload").ok_or_else(|| format!("{}: missing 'payload'", ctx))?,
        &format!("{}.payload", ctx),
    )?;
    let children_arr = v
        .get("children")
        .and_then(|c| c.as_arr())
        .ok_or_else(|| format!("{}: missing 'children' array", ctx))?;
    let mut children = Vec::with_capacity(children_arr.len());
    for (i, cv) in children_arr.iter().enumerate() {
        children.push(scene_from_value(cv, &format!("{}.children[{}]", ctx, i))?);
    }
    let asset_ref = match v.get("assetRef") {
        None | Some(Value::Null) => None,
        Some(ar) => Some(parse_u32(ar, &format!("{}.assetRef", ctx))?),
    };
    let asset_kind = match v.get("assetKind") {
        None | Some(Value::Null) => None,
        Some(ak) => {
            let s = ak
                .as_str()
                .ok_or_else(|| format!("{}: 'assetKind' must be string", ctx))?;
            Some(crate::scene_tree::AssetKind::parse(s)?)
        }
    };
    let sealed = match v.get("sealed") {
        None | Some(Value::Null) => false,
        Some(sv) => sv
            .as_bool()
            .ok_or_else(|| format!("{}: 'sealed' must be bool", ctx))?,
    };
    Ok(SceneNode {
        id,
        visible,
        opacity: opacity_i as u16,
        blend,
        clip_face,
        payload,
        children,
        asset_ref,
        asset_kind,
        sealed,
    })
}

fn blend_domain_to_value(bd: &BlendDomain) -> Value {
    let mut o = Value::obj();
    match bd {
        BlendDomain::Isomorphic(sw) => {
            o.set("kind", Value::Str("isomorphic".into()));
            o.set(
                "weights",
                Value::Arr(sw.weights().iter().map(|&w| Value::Int(w as i64)).collect()),
            );
        }
        BlendDomain::Heteromorphic { count, active } => {
            o.set("kind", Value::Str("heteromorphic".into()));
            o.set("count", Value::Int(*count as i64));
            o.set("active", Value::Int(*active as i64));
        }
    }
    o
}

fn blend_domain_from_value(v: &Value, ctx: &str) -> Result<BlendDomain, String> {
    let kind = v
        .get("kind")
        .and_then(|k| k.as_str())
        .ok_or_else(|| format!("{}: blendMode missing 'kind'", ctx))?;
    match kind {
        "isomorphic" => {
            let arr = v
                .get("weights")
                .and_then(|x| x.as_arr())
                .ok_or_else(|| format!("{}: missing 'weights'", ctx))?;
            let mut weights = Vec::with_capacity(arr.len());
            for (i, w) in arr.iter().enumerate() {
                weights.push(parse_u32(w, &format!("{}.weights[{}]", ctx, i))?);
            }
            Ok(BlendDomain::Isomorphic(SimplexWeights::new(weights)?))
        }
        "heteromorphic" => {
            let count = parse_u32(
                v.get("count").ok_or_else(|| format!("{}: missing 'count'", ctx))?,
                ctx,
            )? as usize;
            let active = parse_u32(
                v.get("active").ok_or_else(|| format!("{}: missing 'active'", ctx))?,
                ctx,
            )? as usize;
            let bd = BlendDomain::Heteromorphic { count, active };
            bd.validate()?;
            Ok(bd)
        }
        other => Err(format!("{}: unknown BlendDomain '{}'", ctx, other)),
    }
}

fn matter_to_value(m: &Matter) -> Value {
    let mut o = Value::obj();
    match m {
        Matter::SphereRig(s) => {
            o.set("kind", Value::Str("sphereRig".into()));
            o.set("id", Value::Int(s.id as i64));
            o.set("yaw", Value::Int(s.yaw));
            o.set("pitch", Value::Int(s.pitch));
            o.set("roll", Value::Int(s.roll));
            o.set("anchorCount", Value::Int(s.anchor_count as i64));
            o.set("blendMode", blend_domain_to_value(&s.blend_mode));
        }
        Matter::Skeleton(s) => {
            o.set("kind", Value::Str("skeleton".into()));
            o.set("id", Value::Int(s.id as i64));
            o.set("numVariants", Value::Int(s.num_variants as i64));
            o.set("activeVariant", Value::Int(s.active_variant as i64));
            o.set("jointAngles", Value::Arr(s.joint_angles.iter().map(|&a| Value::Int(a)).collect()));
            o.set("boneRadii", Value::Arr(s.bone_radii.iter().map(|&r| Value::Int(r)).collect()));
            o.set("bendSigns", Value::Arr(s.bend_signs.iter().map(|&b| Value::Bool(b)).collect()));
        }
        Matter::Stage3D(s) => {
            o.set("kind", Value::Str("stage3D".into()));
            o.set("id", Value::Int(s.id as i64));
            o.set("camX", Value::Int(s.cam_x));
            o.set("camY", Value::Int(s.cam_y));
            o.set("camZ", Value::Int(s.cam_z));
            o.set("camYaw", Value::Int(s.cam_yaw));
            o.set("camPitch", Value::Int(s.cam_pitch));
            o.set("focusDist", Value::Int(s.focus_dist as i64));
            o.set("zNear", Value::Int(s.z_near as i64));
        }
        Matter::Timeline(t) => {
            o.set("kind", Value::Str("timeline".into()));
            o.set("id", Value::Int(t.id as i64));
            o.set("cursorTick", Value::Int(t.cursor_tick));
            o.set("durationTicks", Value::Int(t.duration_ticks));
            o.set("looping", Value::Bool(t.looping));
        }
        Matter::ActionTimeline(t) => {
            o.set("kind", Value::Str("actionTimeline".into()));
            o.set("id", Value::Int(t.id as i64));
            o.set("name", Value::Str(t.name.clone()));
            o.set(
                "parentOrigin",
                match t.parent_origin {
                    None => Value::Null,
                    Some((pid, tick)) => Value::Arr(vec![Value::Int(pid as i64), Value::Int(tick)]),
                },
            );
            o.set("isMainDefault", Value::Bool(t.is_main_default));
            o.set("cursorTick", Value::Int(t.cursor_tick));
            o.set("durationTicks", Value::Int(t.duration_ticks));
            o.set("looping", Value::Bool(t.looping));
            o.set("topoEpoch", Value::Int(t.topo_epoch as i64));
            if !t.tracks.is_empty() {
                o.set(
                    "tracks",
                    Value::Arr(t.tracks.iter().map(sparse_track_to_value).collect()),
                );
            }
        }
        Matter::FrameSelector(fs) => {
            o.set("kind", Value::Str("frameSelector".into()));
            o.set("id", Value::Int(fs.id as i64));
            o.set("name", Value::Str(fs.name.clone()));
            o.set("targetTimeline", Value::Int(fs.target_timeline as i64));
            o.set("frameTick", Value::Int(fs.frame_tick));
            o.set("weight", Value::Int(fs.weight as i64));
            o.set("minTick", Value::Int(fs.min_tick));
            o.set("maxTick", Value::Int(fs.max_tick));
            if !fs.entries.is_empty() {
                let mut arr = Vec::with_capacity(fs.entries.len());
                for e in &fs.entries {
                    let mut eo = Value::obj();
                    eo.set("timelineId", Value::Int(e.timeline_id as i64));
                    eo.set("frameTick", Value::Int(e.frame_tick));
                    eo.set("weight", Value::Int(e.weight as i64));
                    if let Some(lo) = e.min_tick {
                        eo.set("minTick", Value::Int(lo));
                    }
                    if let Some(hi) = e.max_tick {
                        eo.set("maxTick", Value::Int(hi));
                    }
                    arr.push(eo);
                }
                o.set("entries", Value::Arr(arr));
            }
        }
        Matter::Particle(p) => {
            o.set("kind", Value::Str("particle".into()));
            o.set("id", Value::Int(p.id as i64));
            o.set("seed", Value::Int(p.seed as i64));
            o.set("capacity", Value::Int(p.capacity as i64));
            o.set("rate", f64_to_canonical_value(p.rate));
        }
        Matter::Bitmap(b) => {
            o.set("kind", Value::Str("bitmap".into()));
            o.set("id", Value::Int(b.id as i64));
            o.set("blobRef", Value::Str(b.blob_ref.clone()));
            o.set("width", Value::Int(b.width as i64));
            o.set("height", Value::Int(b.height as i64));
        }
        Matter::PhysicsStep(p) => {
            o.set("kind", Value::Str("physicsStep".into()));
            o.set("id", Value::Int(p.id as i64));
            o.set("damping", f64_to_canonical_value(p.damping));
            o.set("checkpointTick", Value::Int(p.checkpoint_tick));
        }
    }
    o
}

fn matter_from_value(v: &Value, idx: usize) -> Result<Matter, String> {
    let ctx = format!("matters[{}]", idx);
    let kind = v
        .get("kind")
        .and_then(|k| k.as_str())
        .ok_or_else(|| format!("{}: missing 'kind'", ctx))?;
    let id = parse_u32(v.get("id").ok_or_else(|| format!("{}: missing 'id'", ctx))?, &ctx)?;
    let m = match kind {
        "sphereRig" => Matter::SphereRig(SphereRigMatter {
            id,
            yaw: parse_i64(v.get("yaw").ok_or_else(|| format!("{}: missing yaw", ctx))?, &ctx)?,
            pitch: parse_i64(v.get("pitch").ok_or_else(|| format!("{}: missing pitch", ctx))?, &ctx)?,
            roll: parse_i64(v.get("roll").ok_or_else(|| format!("{}: missing roll", ctx))?, &ctx)?,
            anchor_count: parse_u32(
                v.get("anchorCount").ok_or_else(|| format!("{}: missing anchorCount", ctx))?,
                &ctx,
            )? as usize,
            blend_mode: blend_domain_from_value(
                v.get("blendMode").ok_or_else(|| format!("{}: missing blendMode", ctx))?,
                &ctx,
            )?,
        }),
        "skeleton" => {
            let num_variants = parse_u32(
                v.get("numVariants").ok_or_else(|| format!("{}: missing numVariants", ctx))?,
                &ctx,
            )? as usize;
            let active_variant = parse_u32(
                v.get("activeVariant").ok_or_else(|| format!("{}: missing activeVariant", ctx))?,
                &ctx,
            )? as usize;
            let mut joint_angles = Vec::new();
            if let Some(arr) = v.get("jointAngles").and_then(|x| x.as_arr()) {
                for a in arr {
                    joint_angles.push(parse_i64(a, &ctx)?);
                }
            }
            let mut bone_radii = Vec::new();
            if let Some(arr) = v.get("boneRadii").and_then(|x| x.as_arr()) {
                for r in arr {
                    bone_radii.push(parse_i64(r, &ctx)?);
                }
            }
            let mut bend_signs = Vec::new();
            if let Some(arr) = v.get("bendSigns").and_then(|x| x.as_arr()) {
                for b in arr {
                    bend_signs.push(b.as_bool().ok_or_else(|| format!("{}: bendSign must be bool", ctx))?);
                }
            }
            Matter::Skeleton(SkeletonMatter {
                id,
                num_variants,
                active_variant,
                joint_angles,
                bone_radii,
                bend_signs,
            })
        }
        "stage3D" => Matter::Stage3D(Stage3DMatter {
            id,
            cam_x: parse_i64(v.get("camX").ok_or_else(|| format!("{}: missing camX", ctx))?, &ctx)?,
            cam_y: parse_i64(v.get("camY").ok_or_else(|| format!("{}: missing camY", ctx))?, &ctx)?,
            cam_z: parse_i64(v.get("camZ").ok_or_else(|| format!("{}: missing camZ", ctx))?, &ctx)?,
            cam_yaw: parse_i64(v.get("camYaw").ok_or_else(|| format!("{}: missing camYaw", ctx))?, &ctx)?,
            cam_pitch: parse_i64(v.get("camPitch").ok_or_else(|| format!("{}: missing camPitch", ctx))?, &ctx)?,
            focus_dist: parse_u64(v.get("focusDist").ok_or_else(|| format!("{}: missing focusDist", ctx))?, &ctx)?,
            z_near: parse_u64(v.get("zNear").ok_or_else(|| format!("{}: missing zNear", ctx))?, &ctx)?,
        }),
        "timeline" => Matter::Timeline(TimelineMatter {
            id,
            cursor_tick: parse_i64(v.get("cursorTick").ok_or_else(|| format!("{}: missing cursorTick", ctx))?, &ctx)?,
            duration_ticks: parse_i64(v.get("durationTicks").ok_or_else(|| format!("{}: missing durationTicks", ctx))?, &ctx)?,
            looping: v.get("looping").and_then(|b| b.as_bool()).unwrap_or(false),
        }),
        "actionTimeline" => {
            let parent_origin = match v.get("parentOrigin") {
                None | Some(Value::Null) => None,
                Some(Value::Arr(arr)) if arr.len() == 2 => {
                    let pid = parse_u32(&arr[0], &ctx)?;
                    let tick = parse_i64(&arr[1], &ctx)?;
                    Some((pid, tick))
                }
                _ => return Err(format!("{}: parentOrigin must be null or [parentId, forkTick]", ctx)),
            };
            let mut tracks = Vec::new();
            if let Some(t_arr) = v.get("tracks").and_then(|x| x.as_arr()) {
                for (ti, tv) in t_arr.iter().enumerate() {
                    tracks.push(sparse_track_from_value(tv, &format!("{}.tracks[{}]", ctx, ti))?);
                }
            }
            Matter::ActionTimeline(ActionTimelineMatter {
                id,
                name: v
                    .get("name")
                    .and_then(|s| s.as_str())
                    .unwrap_or("action")
                    .to_string(),
                parent_origin,
                is_main_default: v.get("isMainDefault").and_then(|b| b.as_bool()).unwrap_or(false),
                cursor_tick: parse_i64(v.get("cursorTick").ok_or_else(|| format!("{}: missing cursorTick", ctx))?, &ctx)?,
                duration_ticks: parse_i64(v.get("durationTicks").ok_or_else(|| format!("{}: missing durationTicks", ctx))?, &ctx)?,
                looping: v.get("looping").and_then(|b| b.as_bool()).unwrap_or(false),
                topo_epoch: v
                    .get("topoEpoch")
                    .map(|e| parse_u64(e, &ctx))
                    .transpose()?
                    .unwrap_or(1),
                tracks,
            })
        }
        "frameSelector" => {
            let mut entries = Vec::new();
            if let Some(raw_entries) = v.get("entries") {
                let arr = raw_entries
                    .as_arr()
                    .ok_or_else(|| format!("{}.entries: expected array", ctx))?;
                for (ei, ev) in arr.iter().enumerate() {
                    let ectx = format!("{}.entries[{}]", ctx, ei);
                    let timeline_id = parse_u32(
                        ev.get("timelineId")
                            .ok_or_else(|| format!("{}: missing timelineId", ectx))?,
                        &ectx,
                    )?;
                    let frame_tick = parse_i64(
                        ev.get("frameTick")
                            .ok_or_else(|| format!("{}: missing frameTick", ectx))?,
                        &ectx,
                    )?;
                    let weight = parse_u32(
                        ev.get("weight")
                            .ok_or_else(|| format!("{}: missing weight", ectx))?,
                        &ectx,
                    )?;
                    let min_tick = ev
                        .get("minTick")
                        .map(|val| parse_i64(val, &ectx))
                        .transpose()?;
                    let max_tick = ev
                        .get("maxTick")
                        .map(|val| parse_i64(val, &ectx))
                        .transpose()?;
                    entries.push(FrameSelectorEntry {
                        timeline_id,
                        frame_tick,
                        weight,
                        min_tick,
                        max_tick,
                    });
                }
            }
            Matter::FrameSelector(FrameSelectorMatter {
                id,
                name: v
                    .get("name")
                    .and_then(|s| s.as_str())
                    .unwrap_or("selector")
                    .to_string(),
                target_timeline: parse_u32(
                    v.get("targetTimeline")
                        .ok_or_else(|| format!("{}: missing targetTimeline", ctx))?,
                    &ctx,
                )?,
                frame_tick: parse_i64(
                    v.get("frameTick")
                        .ok_or_else(|| format!("{}: missing frameTick", ctx))?,
                    &ctx,
                )?,
                weight: parse_u32(
                    v.get("weight")
                        .ok_or_else(|| format!("{}: missing weight", ctx))?,
                    &ctx,
                )?,
                min_tick: parse_i64(
                    v.get("minTick")
                        .ok_or_else(|| format!("{}: missing minTick", ctx))?,
                    &ctx,
                )?,
                max_tick: parse_i64(
                    v.get("maxTick")
                        .ok_or_else(|| format!("{}: missing maxTick", ctx))?,
                    &ctx,
                )?,
                entries,
            })
        }
        "particle" => Matter::Particle(ParticleMatter {
            id,
            seed: parse_u64(v.get("seed").ok_or_else(|| format!("{}: missing seed", ctx))?, &ctx)?,
            capacity: parse_u32(v.get("capacity").ok_or_else(|| format!("{}: missing capacity", ctx))?, &ctx)?,
            rate: parse_f64(v.get("rate").ok_or_else(|| format!("{}: missing rate", ctx))?, &ctx)?,
        }),
        "bitmap" => Matter::Bitmap(BitmapMatter {
            id,
            blob_ref: v
                .get("blobRef")
                .and_then(|s| s.as_str())
                .ok_or_else(|| format!("{}: missing blobRef", ctx))?
                .to_string(),
            width: parse_u32(v.get("width").ok_or_else(|| format!("{}: missing width", ctx))?, &ctx)?,
            height: parse_u32(v.get("height").ok_or_else(|| format!("{}: missing height", ctx))?, &ctx)?,
        }),
        "physicsStep" => Matter::PhysicsStep(PhysicsStepMatter {
            id,
            damping: parse_f64(v.get("damping").ok_or_else(|| format!("{}: missing damping", ctx))?, &ctx)?,
            checkpoint_tick: parse_i64(
                v.get("checkpointTick").ok_or_else(|| format!("{}: missing checkpointTick", ctx))?,
                &ctx,
            )?,
        }),
        other => return Err(format!("{}: unknown matter kind '{}'", ctx, other)),
    };
    m.validate()?;
    Ok(m)
}

fn port_spec_to_value(p: &PortSpec) -> Value {
    let mut o = Value::obj();
    o.set("portId", Value::Int(p.port_id as i64));
    o.set("name", Value::Str(p.name.clone()));
    o.set("minVal", Value::Int(p.min_val));
    o.set("maxVal", Value::Int(p.max_val));
    let mut dom = Value::obj();
    match p.domain {
        PortDomain::Continuous => dom.set("kind", Value::Str("continuous".into())),
        PortDomain::DiscreteFin(k) => {
            dom.set("kind", Value::Str("discreteFin".into()));
            dom.set("count", Value::Int(k as i64));
        }
    }
    o.set("domain", dom);
    o
}

fn port_spec_from_value(v: &Value, ctx: &str) -> Result<PortSpec, String> {
    let port_id = parse_u32(v.get("portId").ok_or_else(|| format!("{}: missing portId", ctx))?, ctx)?;
    let name = v
        .get("name")
        .and_then(|s| s.as_str())
        .ok_or_else(|| format!("{}: missing name", ctx))?
        .to_string();
    let min_val = parse_i64(v.get("minVal").ok_or_else(|| format!("{}: missing minVal", ctx))?, ctx)?;
    let max_val = parse_i64(v.get("maxVal").ok_or_else(|| format!("{}: missing maxVal", ctx))?, ctx)?;
    let domain = match v.get("domain") {
        None => PortDomain::Continuous,
        Some(dv) => match dv.get("kind").and_then(|k| k.as_str()).unwrap_or("continuous") {
            "continuous" => PortDomain::Continuous,
            "discreteFin" => PortDomain::DiscreteFin(parse_u32(
                dv.get("count").ok_or_else(|| format!("{}: discreteFin missing count", ctx))?,
                ctx,
            )?),
            other => return Err(format!("{}: unknown port domain '{}'", ctx, other)),
        },
    };
    let spec = PortSpec {
        port_id,
        name,
        min_val,
        max_val,
        domain,
    };
    spec.validate()?;
    Ok(spec)
}

fn port_values_to_value(map: &BTreeMap<u32, i64>) -> Value {
    let mut o = Value::obj();
    for (&pid, &val) in map {
        o.set(&pid.to_string(), Value::Int(val));
    }
    o
}

fn port_values_from_value(v: &Value, ctx: &str) -> Result<BTreeMap<u32, i64>, String> {
    let obj = v.as_obj().ok_or_else(|| format!("{}: expected object", ctx))?;
    let mut out = BTreeMap::new();
    for (k, val) in obj {
        let pid: u32 = k
            .parse()
            .map_err(|_| format!("{}: invalid PortId key '{}'", ctx, k))?;
        out.insert(pid, parse_i64(val, &format!("{}.{}", ctx, k))?);
    }
    Ok(out)
}

fn asset_to_value(a: &EncapsulatedAsset) -> Value {
    let mut o = Value::obj();
    o.set("assetId", Value::Int(a.asset_id as i64));
    o.set("name", Value::Str(a.name.clone()));
    o.set(
        "publicPorts",
        Value::Arr(a.public_ports.iter().map(port_spec_to_value).collect()),
    );
    o.set("portValues", port_values_to_value(&a.port_values));
    o.set("privateComplex", complex_to_value(&a.private_complex));
    o.set(
        "privateMatters",
        Value::Arr(a.private_matters.iter().map(matter_to_value).collect()),
    );
    o
}

fn asset_from_value(v: &Value, idx: usize) -> Result<EncapsulatedAsset, String> {
    let ctx = format!("assets[{}]", idx);
    let asset_id = parse_u32(
        v.get("assetId").ok_or_else(|| format!("{}: missing assetId", ctx))?,
        &ctx,
    )?;
    let name = v
        .get("name")
        .and_then(|s| s.as_str())
        .ok_or_else(|| format!("{}: missing name", ctx))?
        .to_string();
    let ports_arr = v
        .get("publicPorts")
        .and_then(|x| x.as_arr())
        .ok_or_else(|| format!("{}: missing publicPorts", ctx))?;
    let mut public_ports = Vec::with_capacity(ports_arr.len());
    for (pi, pv) in ports_arr.iter().enumerate() {
        public_ports.push(port_spec_from_value(pv, &format!("{}.publicPorts[{}]", ctx, pi))?);
    }
    let port_values = match v.get("portValues") {
        Some(pv) => port_values_from_value(pv, &format!("{}.portValues", ctx))?,
        None => BTreeMap::new(),
    };
    let private_complex = complex_from_value(
        v.get("privateComplex")
            .ok_or_else(|| format!("{}: missing privateComplex", ctx))?,
    )?;
    let mut private_matters = Vec::new();
    if let Some(m_arr) = v.get("privateMatters").and_then(|x| x.as_arr()) {
        for (mi, mv) in m_arr.iter().enumerate() {
            private_matters.push(matter_from_value(mv, mi)?);
        }
    }
    let asset = EncapsulatedAsset {
        asset_id,
        name,
        private_complex,
        private_matters,
        public_ports,
        port_values,
    };
    asset.validate()?;
    Ok(asset)
}

pub fn op_to_value(op: &WorldOp) -> Value {
    let mut o = Value::obj();
    match op {
        WorldOp::DrivePort { port_id, val } => {
            o.set("kind", Value::Str("drivePort".into()));
            o.set("portId", Value::Int(*port_id as i64));
            o.set("val", Value::Int(*val));
        }
        WorldOp::DriveAssetPort {
            asset_id,
            port_id,
            val,
        } => {
            o.set("kind", Value::Str("driveAssetPort".into()));
            o.set("assetId", Value::Int(*asset_id as i64));
            o.set("portId", Value::Int(*port_id as i64));
            o.set("val", Value::Int(*val));
        }
        WorldOp::DeformVertex {
            author,
            vertex_id,
            expected_epoch,
            delta,
            prev_only,
        } => {
            o.set("kind", Value::Str("deformVertex".into()));
            o.set("author", Value::Str(author.as_str().into()));
            o.set("vertexId", Value::Int(*vertex_id as i64));
            o.set("expectedEpoch", Value::Int(*expected_epoch as i64));
            o.set(
                "delta",
                Value::Arr(vec![
                    Value::Int(delta.dx),
                    Value::Int(delta.dy),
                    Value::Int(delta.drho),
                ]),
            );
            o.set("prevOnly", Value::Bool(*prev_only));
        }
        WorldOp::SplitEdge {
            target_id,
            v_mid,
            e1_id,
            e2_id,
            ctrl1,
            ctrl2,
            w1,
            w2,
            c_mid,
        } => {
            o.set("kind", Value::Str("splitEdge".into()));
            o.set("targetId", Value::Int(*target_id as i64));
            o.set("vMid", vertex_to_value(v_mid));
            o.set("e1Id", Value::Int(*e1_id as i64));
            o.set("e2Id", Value::Int(*e2_id as i64));
            o.set("ctrl1", Value::Arr(ctrl1.iter().map(|&x| Value::Int(x)).collect()));
            o.set("ctrl2", Value::Arr(ctrl2.iter().map(|&x| Value::Int(x)).collect()));
            o.set("w1", f64_to_canonical_value(w1.value()));
            o.set("w2", f64_to_canonical_value(w2.value()));
            o.set("cMid", bilateral_to_value(c_mid));
        }
        WorldOp::SetNodeVisible { node_id, visible } => {
            o.set("kind", Value::Str("setNodeVisible".into()));
            o.set("nodeId", Value::Int(*node_id as i64));
            o.set("visible", Value::Bool(*visible));
        }
        WorldOp::SetNodeBlend { node_id, blend } => {
            o.set("kind", Value::Str("setNodeBlend".into()));
            o.set("nodeId", Value::Int(*node_id as i64));
            o.set("blend", Value::Str(blend.as_str().into()));
        }
        WorldOp::SetNodeClip { node_id, clip_face } => {
            o.set("kind", Value::Str("setNodeClip".into()));
            o.set("nodeId", Value::Int(*node_id as i64));
            o.set(
                "clipFace",
                match clip_face {
                    Some(fid) => Value::Int(*fid as i64),
                    None => Value::Null,
                },
            );
        }
        WorldOp::SetNodeSealed { node_id, sealed } => {
            o.set("kind", Value::Str("setNodeSealed".into()));
            o.set("nodeId", Value::Int(*node_id as i64));
            o.set("sealed", Value::Bool(*sealed));
        }
        WorldOp::AddWarpEdge { edge } => {
            o.set("kind", Value::Str("addWarpEdge".into()));
            o.set("driver", Value::Int(edge.driver as i64));
            o.set("target", Value::Int(edge.target as i64));
        }
        WorldOp::ProtectVertex { vertex_id } => {
            o.set("kind", Value::Str("protectVertex".into()));
            o.set("vertexId", Value::Int(*vertex_id as i64));
        }
        WorldOp::UnprotectVertex { author, vertex_id } => {
            o.set("kind", Value::Str("unprotectVertex".into()));
            o.set("author", Value::Str(author.as_str().into()));
            o.set("vertexId", Value::Int(*vertex_id as i64));
        }
        WorldOp::SetTrackKeyframe {
            author,
            timeline_id,
            target,
            domain,
            keyframe,
        } => {
            o.set("kind", Value::Str("setTrackKeyframe".into()));
            o.set("author", Value::Str(author.as_str().into()));
            o.set("timelineId", Value::Int(*timeline_id as i64));
            o.set("target", track_target_to_value(target));
            o.set("domain", Value::Str(domain.as_str().into()));
            o.set("keyframe", sparse_keyframe_to_value(keyframe));
        }
        WorldOp::RemoveTrackKeyframe {
            author,
            timeline_id,
            target_key,
            tick,
        } => {
            o.set("kind", Value::Str("removeTrackKeyframe".into()));
            o.set("author", Value::Str(author.as_str().into()));
            o.set("timelineId", Value::Int(*timeline_id as i64));
            o.set("targetKey", Value::Str(target_key.clone()));
            o.set("tick", Value::Int(*tick));
        }
        WorldOp::ProtectKeyframe {
            author,
            address,
            protected,
        } => {
            o.set("kind", Value::Str("protectKeyframe".into()));
            o.set("author", Value::Str(author.as_str().into()));
            o.set("address", keyframe_addr_to_value(address));
            o.set("protected", Value::Bool(*protected));
        }
    }
    o
}

fn track_target_to_value(t: &TrackTarget) -> Value {
    let mut o = Value::obj();
    match t {
        TrackTarget::VertexDelta { vertex_id } => {
            o.set("kind", Value::Str("vertexDelta".into()));
            o.set("vertexId", Value::Int(*vertex_id as i64));
        }
        TrackTarget::SceneVisible { node_id } => {
            o.set("kind", Value::Str("sceneVisible".into()));
            o.set("nodeId", Value::Int(*node_id as i64));
        }
        TrackTarget::SceneOpacity { node_id } => {
            o.set("kind", Value::Str("sceneOpacity".into()));
            o.set("nodeId", Value::Int(*node_id as i64));
        }
        TrackTarget::PortValue { port_id } => {
            o.set("kind", Value::Str("portValue".into()));
            o.set("portId", Value::Str(port_id.clone()));
        }
    }
    o
}

fn track_target_from_value(v: &Value, ctx: &str) -> Result<TrackTarget, String> {
    let kind = v
        .get("kind")
        .and_then(|s| s.as_str())
        .ok_or_else(|| format!("{}: missing target.kind", ctx))?;
    match kind {
        "vertexDelta" => Ok(TrackTarget::VertexDelta {
            vertex_id: parse_u32(v.get("vertexId").ok_or_else(|| format!("{}: missing vertexId", ctx))?, ctx)?,
        }),
        "sceneVisible" => Ok(TrackTarget::SceneVisible {
            node_id: parse_u32(v.get("nodeId").ok_or_else(|| format!("{}: missing nodeId", ctx))?, ctx)?,
        }),
        "sceneOpacity" => Ok(TrackTarget::SceneOpacity {
            node_id: parse_u32(v.get("nodeId").ok_or_else(|| format!("{}: missing nodeId", ctx))?, ctx)?,
        }),
        "portValue" => Ok(TrackTarget::PortValue {
            port_id: v
                .get("portId")
                .and_then(|s| s.as_str())
                .ok_or_else(|| format!("{}: missing portId", ctx))?
                .to_string(),
        }),
        other => Err(format!("{}: unknown TrackTarget kind '{}'", ctx, other)),
    }
}

fn track_easing_to_value(e: &TrackEasing) -> Value {
    let mut o = Value::obj();
    match e {
        TrackEasing::Linear => o.set("kind", Value::Str("linear".into())),
        TrackEasing::Step => o.set("kind", Value::Str("step".into())),
        TrackEasing::CubicBezier { x1, y1, x2, y2 } => {
            o.set("kind", Value::Str("cubicBezier".into()));
            o.set("x1", Value::Int(*x1 as i64));
            o.set("y1", Value::Int(*y1 as i64));
            o.set("x2", Value::Int(*x2 as i64));
            o.set("y2", Value::Int(*y2 as i64));
        }
    }
    o
}

fn track_easing_from_value(v: &Value, ctx: &str) -> Result<TrackEasing, String> {
    let kind = v
        .get("kind")
        .and_then(|s| s.as_str())
        .ok_or_else(|| format!("{}: missing easing.kind", ctx))?;
    match kind {
        "linear" => Ok(TrackEasing::Linear),
        "step" => Ok(TrackEasing::Step),
        "cubicBezier" => Ok(TrackEasing::CubicBezier {
            x1: parse_u32(v.get("x1").ok_or_else(|| format!("{}: missing x1", ctx))?, ctx)?,
            y1: parse_i64(v.get("y1").ok_or_else(|| format!("{}: missing y1", ctx))?, ctx)? as i32,
            x2: parse_u32(v.get("x2").ok_or_else(|| format!("{}: missing x2", ctx))?, ctx)?,
            y2: parse_i64(v.get("y2").ok_or_else(|| format!("{}: missing y2", ctx))?, ctx)? as i32,
        }),
        other => Err(format!("{}: unknown TrackEasing kind '{}'", ctx, other)),
    }
}

fn track_value_to_value(v: &TrackKeyValue) -> Value {
    let mut o = Value::obj();
    match v {
        TrackKeyValue::Scalar(s) => {
            o.set("kind", Value::Str("scalar".into()));
            o.set("value", Value::Int(*s));
        }
        TrackKeyValue::Vec3(arr) => {
            o.set("kind", Value::Str("vec3".into()));
            o.set("dx", Value::Int(arr[0]));
            o.set("dy", Value::Int(arr[1]));
            o.set("drho", Value::Int(arr[2]));
        }
        TrackKeyValue::Bool(b) => {
            o.set("kind", Value::Str("bool".into()));
            o.set("value", Value::Bool(*b));
        }
    }
    o
}

fn track_value_from_value(v: &Value, ctx: &str) -> Result<TrackKeyValue, String> {
    let kind = v
        .get("kind")
        .and_then(|s| s.as_str())
        .ok_or_else(|| format!("{}: missing value.kind", ctx))?;
    match kind {
        "scalar" => Ok(TrackKeyValue::Scalar(parse_i64(
            v.get("value").ok_or_else(|| format!("{}: missing scalar value", ctx))?,
            ctx,
        )?)),
        "vec3" => Ok(TrackKeyValue::Vec3([
            parse_i64(v.get("dx").ok_or_else(|| format!("{}: missing dx", ctx))?, ctx)?,
            parse_i64(v.get("dy").ok_or_else(|| format!("{}: missing dy", ctx))?, ctx)?,
            parse_i64(v.get("drho").ok_or_else(|| format!("{}: missing drho", ctx))?, ctx)?,
        ])),
        "bool" => Ok(TrackKeyValue::Bool(
            v.get("value")
                .and_then(|b| b.as_bool())
                .ok_or_else(|| format!("{}: missing bool value", ctx))?,
        )),
        other => Err(format!("{}: unknown TrackKeyValue kind '{}'", ctx, other)),
    }
}

fn sparse_keyframe_to_value(k: &SparseKeyframe) -> Value {
    let mut o = Value::obj();
    o.set("tick", Value::Int(k.tick));
    o.set("value", track_value_to_value(&k.value));
    o.set("easing", track_easing_to_value(&k.easing));
    o
}

fn sparse_keyframe_from_value(v: &Value, ctx: &str) -> Result<SparseKeyframe, String> {
    Ok(SparseKeyframe {
        tick: parse_i64(v.get("tick").ok_or_else(|| format!("{}: missing tick", ctx))?, ctx)?,
        value: track_value_from_value(v.get("value").ok_or_else(|| format!("{}: missing value", ctx))?, ctx)?,
        easing: track_easing_from_value(v.get("easing").ok_or_else(|| format!("{}: missing easing", ctx))?, ctx)?,
    })
}

fn sparse_track_to_value(t: &SparseTrack) -> Value {
    let mut o = Value::obj();
    o.set("target", track_target_to_value(&t.target));
    o.set("domain", Value::Str(t.domain.as_str().into()));
    o.set("keys", Value::Arr(t.keys.iter().map(sparse_keyframe_to_value).collect()));
    o
}

fn sparse_track_from_value(v: &Value, ctx: &str) -> Result<SparseTrack, String> {
    let target = track_target_from_value(v.get("target").ok_or_else(|| format!("{}: missing target", ctx))?, ctx)?;
    let domain = TrackDomain::parse(
        v.get("domain")
            .and_then(|s| s.as_str())
            .ok_or_else(|| format!("{}: missing domain", ctx))?,
    )?;
    let mut keys = Vec::new();
    if let Some(arr) = v.get("keys").and_then(|x| x.as_arr()) {
        for (ki, kv) in arr.iter().enumerate() {
            keys.push(sparse_keyframe_from_value(kv, &format!("{}.keys[{}]", ctx, ki))?);
        }
    }
    let tr = SparseTrack { target, domain, keys };
    tr.validate()?;
    Ok(tr)
}

pub fn keyframe_addr_to_value(a: &KeyframeAddress) -> Value {
    let mut o = Value::obj();
    o.set("timelineId", Value::Int(a.timeline_id as i64));
    o.set("targetKey", Value::Str(a.target_key.clone()));
    o.set("tick", Value::Int(a.tick));
    o
}

fn keyframe_addr_from_value(v: &Value, ctx: &str) -> Result<KeyframeAddress, String> {
    Ok(KeyframeAddress {
        timeline_id: parse_u32(v.get("timelineId").ok_or_else(|| format!("{}: missing timelineId", ctx))?, ctx)?,
        target_key: v
            .get("targetKey")
            .and_then(|s| s.as_str())
            .ok_or_else(|| format!("{}: missing targetKey", ctx))?
            .to_string(),
        tick: parse_i64(v.get("tick").ok_or_else(|| format!("{}: missing tick", ctx))?, ctx)?,
    })
}

pub fn op_from_value(v: &Value, idx: usize) -> Result<WorldOp, String> {
    let ctx = format!("opLog[{}]", idx);
    let kind = v
        .get("kind")
        .and_then(|k| k.as_str())
        .ok_or_else(|| format!("{}: missing kind", ctx))?;
    match kind {
        "drivePort" => Ok(WorldOp::DrivePort {
            port_id: parse_u32(v.get("portId").ok_or_else(|| format!("{}: missing portId", ctx))?, &ctx)?,
            val: parse_i64(v.get("val").ok_or_else(|| format!("{}: missing val", ctx))?, &ctx)?,
        }),
        "driveAssetPort" => Ok(WorldOp::DriveAssetPort {
            asset_id: parse_u32(v.get("assetId").ok_or_else(|| format!("{}: missing assetId", ctx))?, &ctx)?,
            port_id: parse_u32(v.get("portId").ok_or_else(|| format!("{}: missing portId", ctx))?, &ctx)?,
            val: parse_i64(v.get("val").ok_or_else(|| format!("{}: missing val", ctx))?, &ctx)?,
        }),
        "deformVertex" => {
            let d = v
                .get("delta")
                .and_then(|x| x.as_arr())
                .ok_or_else(|| format!("{}: missing delta [dx,dy,drho]", ctx))?;
            if d.len() != 3 {
                return Err(format!("{}: delta must have 3 ints", ctx));
            }
            Ok(WorldOp::DeformVertex {
                author: AgentKind::parse(
                    v.get("author").and_then(|s| s.as_str()).ok_or_else(|| format!("{}: missing author", ctx))?,
                )?,
                vertex_id: parse_u32(v.get("vertexId").ok_or_else(|| format!("{}: missing vertexId", ctx))?, &ctx)?,
                expected_epoch: parse_u64(
                    v.get("expectedEpoch").ok_or_else(|| format!("{}: missing expectedEpoch", ctx))?,
                    &ctx,
                )?,
                delta: VertexDelta::new(
                    parse_i64(&d[0], &ctx)?,
                    parse_i64(&d[1], &ctx)?,
                    parse_i64(&d[2], &ctx)?,
                ),
                prev_only: v.get("prevOnly").and_then(|b| b.as_bool()).unwrap_or(false),
            })
        }
        "splitEdge" => {
            let c1 = v.get("ctrl1").and_then(|x| x.as_arr()).ok_or_else(|| format!("{}: missing ctrl1", ctx))?;
            let c2 = v.get("ctrl2").and_then(|x| x.as_arr()).ok_or_else(|| format!("{}: missing ctrl2", ctx))?;
            if c1.len() != 3 || c2.len() != 3 {
                return Err(format!("{}: ctrl1/ctrl2 must have 3 ints", ctx));
            }
            Ok(WorldOp::SplitEdge {
                target_id: parse_u32(v.get("targetId").ok_or_else(|| format!("{}: missing targetId", ctx))?, &ctx)?,
                v_mid: vertex_from_value(v.get("vMid").ok_or_else(|| format!("{}: missing vMid", ctx))?, 0)?,
                e1_id: parse_u32(v.get("e1Id").ok_or_else(|| format!("{}: missing e1Id", ctx))?, &ctx)?,
                e2_id: parse_u32(v.get("e2Id").ok_or_else(|| format!("{}: missing e2Id", ctx))?, &ctx)?,
                ctrl1: [parse_i64(&c1[0], &ctx)?, parse_i64(&c1[1], &ctx)?, parse_i64(&c1[2], &ctx)?],
                ctrl2: [parse_i64(&c2[0], &ctx)?, parse_i64(&c2[1], &ctx)?, parse_i64(&c2[2], &ctx)?],
                w1: PosWeight::new(parse_f64(v.get("w1").ok_or_else(|| format!("{}: missing w1", ctx))?, &ctx)?)?,
                w2: PosWeight::new(parse_f64(v.get("w2").ok_or_else(|| format!("{}: missing w2", ctx))?, &ctx)?)?,
                c_mid: bilateral_from_value(v.get("cMid").ok_or_else(|| format!("{}: missing cMid", ctx))?, &ctx)?,
            })
        }
        "setNodeVisible" => Ok(WorldOp::SetNodeVisible {
            node_id: parse_u32(v.get("nodeId").ok_or_else(|| format!("{}: missing nodeId", ctx))?, &ctx)?,
            visible: v.get("visible").and_then(|b| b.as_bool()).ok_or_else(|| format!("{}: missing visible", ctx))?,
        }),
        "setNodeBlend" => Ok(WorldOp::SetNodeBlend {
            node_id: parse_u32(v.get("nodeId").ok_or_else(|| format!("{}: missing nodeId", ctx))?, &ctx)?,
            blend: BlendMode::parse(
                v.get("blend").and_then(|s| s.as_str()).ok_or_else(|| format!("{}: missing blend", ctx))?,
            )?,
        }),
        "setNodeClip" => Ok(WorldOp::SetNodeClip {
            node_id: parse_u32(v.get("nodeId").ok_or_else(|| format!("{}: missing nodeId", ctx))?, &ctx)?,
            clip_face: match v.get("clipFace") {
                None | Some(Value::Null) => None,
                Some(cf) => Some(parse_u32(cf, &ctx)?),
            },
        }),
        "setNodeSealed" => Ok(WorldOp::SetNodeSealed {
            node_id: parse_u32(
                v.get("nodeId").ok_or_else(|| format!("{}: missing nodeId", ctx))?,
                &ctx,
            )?,
            sealed: v
                .get("sealed")
                .and_then(|b| b.as_bool())
                .ok_or_else(|| format!("{}: missing sealed", ctx))?,
        }),
        "addWarpEdge" => Ok(WorldOp::AddWarpEdge {
            edge: WarpEdge::new(
                parse_u32(v.get("driver").ok_or_else(|| format!("{}: missing driver", ctx))?, &ctx)?,
                parse_u32(v.get("target").ok_or_else(|| format!("{}: missing target", ctx))?, &ctx)?,
            ),
        }),
        "protectVertex" => Ok(WorldOp::ProtectVertex {
            vertex_id: parse_u32(v.get("vertexId").ok_or_else(|| format!("{}: missing vertexId", ctx))?, &ctx)?,
        }),
        "unprotectVertex" => Ok(WorldOp::UnprotectVertex {
            author: AgentKind::parse(
                v.get("author").and_then(|s| s.as_str()).ok_or_else(|| format!("{}: missing author", ctx))?,
            )?,
            vertex_id: parse_u32(v.get("vertexId").ok_or_else(|| format!("{}: missing vertexId", ctx))?, &ctx)?,
        }),
        "setTrackKeyframe" => Ok(WorldOp::SetTrackKeyframe {
            author: AgentKind::parse(
                v.get("author").and_then(|s| s.as_str()).ok_or_else(|| format!("{}: missing author", ctx))?,
            )?,
            timeline_id: parse_u32(v.get("timelineId").ok_or_else(|| format!("{}: missing timelineId", ctx))?, &ctx)?,
            target: track_target_from_value(v.get("target").ok_or_else(|| format!("{}: missing target", ctx))?, &ctx)?,
            domain: TrackDomain::parse(
                v.get("domain").and_then(|s| s.as_str()).ok_or_else(|| format!("{}: missing domain", ctx))?,
            )?,
            keyframe: sparse_keyframe_from_value(
                v.get("keyframe").ok_or_else(|| format!("{}: missing keyframe", ctx))?,
                &ctx,
            )?,
        }),
        "removeTrackKeyframe" => Ok(WorldOp::RemoveTrackKeyframe {
            author: AgentKind::parse(
                v.get("author").and_then(|s| s.as_str()).ok_or_else(|| format!("{}: missing author", ctx))?,
            )?,
            timeline_id: parse_u32(v.get("timelineId").ok_or_else(|| format!("{}: missing timelineId", ctx))?, &ctx)?,
            target_key: v
                .get("targetKey")
                .and_then(|s| s.as_str())
                .ok_or_else(|| format!("{}: missing targetKey", ctx))?
                .to_string(),
            tick: parse_i64(v.get("tick").ok_or_else(|| format!("{}: missing tick", ctx))?, &ctx)?,
        }),
        "protectKeyframe" => Ok(WorldOp::ProtectKeyframe {
            author: AgentKind::parse(
                v.get("author").and_then(|s| s.as_str()).ok_or_else(|| format!("{}: missing author", ctx))?,
            )?,
            address: keyframe_addr_from_value(
                v.get("address").ok_or_else(|| format!("{}: missing address", ctx))?,
                &ctx,
            )?,
            protected: v
                .get("protected")
                .and_then(|b| b.as_bool())
                .ok_or_else(|| format!("{}: missing protected", ctx))?,
        }),
        other => Err(format!("{}: unknown op kind '{}'", ctx, other)),
    }
}

/// Convert `WorldState` into canonical `.mo2d/v9.0` JSON `Value` (sorted keys, zero timestamps).
pub fn world_to_value(world: &WorldState, unknown: &[(String, Value)]) -> Result<Value, String> {
    world.validate_well_formed()?;

    let mut root = Value::obj();
    root.set("schema", Value::Str(SCHEMA_V9.into()));
    root.set("timeUnit", Value::Str(TIME_UNIT_V9.into()));
    root.set("complex", complex_to_value(&world.complex));
    root.set("scene", scene_to_value(&world.scene));
    root.set(
        "matters",
        Value::Arr(world.matters.iter().map(matter_to_value).collect()),
    );
    root.set(
        "warpDag",
        Value::Arr(
            world
                .warp_edges
                .iter()
                .map(|e| {
                    let mut eo = Value::obj();
                    eo.set("driver", Value::Int(e.driver as i64));
                    eo.set("target", Value::Int(e.target as i64));
                    eo
                })
                .collect(),
        ),
    );
    if !world.warp_rank.is_empty() {
        let mut ro = Value::obj();
        for (&mid, &rank) in &world.warp_rank {
            ro.set(&mid.to_string(), Value::Int(rank as i64));
        }
        root.set("warpRank", ro);
    }
    if !world.public_ports.is_empty() {
        root.set(
            "publicPorts",
            Value::Arr(world.public_ports.iter().map(port_spec_to_value).collect()),
        );
    }
    if !world.port_values.is_empty() {
        root.set("portValues", port_values_to_value(&world.port_values));
    }
    root.set(
        "assets",
        Value::Arr(world.assets.iter().map(asset_to_value).collect()),
    );
    root.set(
        "humanProtected",
        Value::Arr(
            world
                .human_protected
                .iter()
                .map(|&vid| Value::Int(vid as i64))
                .collect(),
        ),
    );
    if !world.human_protected_keyframes.is_empty() {
        root.set(
            "humanProtectedKeyframes",
            Value::Arr(
                world
                    .human_protected_keyframes
                    .iter()
                    .map(keyframe_addr_to_value)
                    .collect(),
            ),
        );
    }
    let res_items: Vec<Value> = world
        .exact_3d_residuals
        .iter()
        .filter(|(_, r)| r.dx != 0 || r.dy != 0)
        .map(|(&vid, r)| {
            let mut o = Value::obj();
            o.set("vertexId", Value::Int(vid as i64));
            o.set("dx", Value::Int(r.dx));
            o.set("dy", Value::Int(r.dy));
            if let (Some(yaw), Some(pitch)) = (r.yaw_deg, r.pitch_deg) {
                o.set("yawDeg", Value::Int(yaw));
                o.set("pitchDeg", Value::Int(pitch));
            }
            o
        })
        .collect();
    if !res_items.is_empty() {
        root.set("exact3DResiduals", Value::Arr(res_items));
    }
    root.set(
        "opLog",
        Value::Arr(world.op_log.iter().map(op_to_value).collect()),
    );
    append_unknown(&mut root, unknown);
    Ok(root)
}

/// Parse and strictly validate a `.mo2d/v9.0` JSON `Value` against all Lean 4 invariants.
pub fn world_from_value(v: &Value) -> Result<(WorldState, Vec<(String, Value)>), String> {
    let schema = v
        .get("schema")
        .and_then(|s| s.as_str())
        .ok_or("v9.0 document missing string 'schema'")?;
    if schema != SCHEMA_V9 {
        return Err(format!(
            "unsupported schema '{}', expected '{}'",
            schema, SCHEMA_V9
        ));
    }
    let time_unit = v
        .get("timeUnit")
        .and_then(|s| s.as_str())
        .ok_or("v9.0 document missing string 'timeUnit'")?;
    if time_unit != TIME_UNIT_V9 {
        return Err(format!(
            "unsupported timeUnit '{}', expected '{}'",
            time_unit, TIME_UNIT_V9
        ));
    }

    let complex = complex_from_value(v.get("complex").ok_or("v9.0 document missing 'complex'")?)?;
    let scene = scene_from_value(v.get("scene").ok_or("v9.0 document missing 'scene'")?, "scene")?;

    let mut matters = Vec::new();
    if let Some(m_arr) = v.get("matters").and_then(|x| x.as_arr()) {
        for (i, mv) in m_arr.iter().enumerate() {
            matters.push(matter_from_value(mv, i)?);
        }
    }

    let mut warp_edges = Vec::new();
    if let Some(w_arr) = v.get("warpDag").and_then(|x| x.as_arr()) {
        for (i, wv) in w_arr.iter().enumerate() {
            let ctx = format!("warpDag[{}]", i);
            let driver = parse_u32(wv.get("driver").ok_or_else(|| format!("{}: missing driver", ctx))?, &ctx)?;
            let target = parse_u32(wv.get("target").ok_or_else(|| format!("{}: missing target", ctx))?, &ctx)?;
            warp_edges.push(WarpEdge::new(driver, target));
        }
    }

    let mut warp_rank = BTreeMap::new();
    if let Some(ro) = v.get("warpRank").and_then(|x| x.as_obj()) {
        for (k, val) in ro {
            let mid: u32 = k
                .parse()
                .map_err(|_| format!("warpRank: invalid MatterId key '{}'", k))?;
            warp_rank.insert(mid, parse_u32(val, &format!("warpRank.{}", k))?);
        }
    }

    let mut public_ports = Vec::new();
    if let Some(p_arr) = v.get("publicPorts").and_then(|x| x.as_arr()) {
        for (i, pv) in p_arr.iter().enumerate() {
            public_ports.push(port_spec_from_value(pv, &format!("publicPorts[{}]", i))?);
        }
    }

    let port_values = match v.get("portValues") {
        Some(pv) => port_values_from_value(pv, "portValues")?,
        None => BTreeMap::new(),
    };

    let mut assets = Vec::new();
    if let Some(a_arr) = v.get("assets").and_then(|x| x.as_arr()) {
        for (i, av) in a_arr.iter().enumerate() {
            assets.push(asset_from_value(av, i)?);
        }
    }

    let mut human_protected = BTreeSet::new();
    if let Some(hp_arr) = v.get("humanProtected").and_then(|x| x.as_arr()) {
        for (i, item) in hp_arr.iter().enumerate() {
            human_protected.insert(parse_u32(item, &format!("humanProtected[{}]", i))?);
        }
    }

    let mut human_protected_keyframes = BTreeSet::new();
    if let Some(hpk_arr) = v.get("humanProtectedKeyframes").and_then(|x| x.as_arr()) {
        for (i, item) in hpk_arr.iter().enumerate() {
            human_protected_keyframes
                .insert(keyframe_addr_from_value(item, &format!("humanProtectedKeyframes[{}]", i))?);
        }
    }

    let mut exact_3d_residuals: BTreeMap<VertexId, ProtectedResidual> = BTreeMap::new();
    if let Some(res_arr) = v.get("exact3DResiduals").and_then(|x| x.as_arr()) {
        for (i, item) in res_arr.iter().enumerate() {
            let ctx = format!("exact3DResiduals[{}]", i);
            let vid = parse_u32(
                item.get("vertexId")
                    .ok_or_else(|| format!("{}: missing vertexId", ctx))?,
                &ctx,
            )?;
            let dx = parse_i64(
                item.get("dx")
                    .ok_or_else(|| format!("{}: missing dx", ctx))?,
                &ctx,
            )?;
            let dy = parse_i64(
                item.get("dy")
                    .ok_or_else(|| format!("{}: missing dy", ctx))?,
                &ctx,
            )?;
            let yaw_deg = match item.get("yawDeg") {
                Some(yv) => Some(parse_i64(yv, &ctx)?),
                None => None,
            };
            let pitch_deg = match item.get("pitchDeg") {
                Some(pv) => Some(parse_i64(pv, &ctx)?),
                None => None,
            };
            let (yaw_deg, pitch_deg) = match (yaw_deg, pitch_deg) {
                (Some(y), Some(p)) => (Some(y), Some(p)),
                _ => (None, None),
            };
            if dx != 0 || dy != 0 {
                exact_3d_residuals.insert(
                    vid,
                    ProtectedResidual { dx, dy, yaw_deg, pitch_deg },
                );
            }
        }
    }

    let mut op_log = Vec::new();
    if let Some(op_arr) = v.get("opLog").and_then(|x| x.as_arr()) {
        for (i, ov) in op_arr.iter().enumerate() {
            op_log.push(op_from_value(ov, i)?);
        }
    }

    let mut world = WorldState {
        complex,
        scene,
        matters,
        warp_edges,
        warp_rank,
        assets,
        public_ports,
        port_values,
        vertex_topo_epoch: BTreeMap::new(),
        edge_topo_epoch: BTreeMap::new(),
        human_protected,
        human_protected_keyframes,
        exact_3d_residuals,
        op_log,
    };
    world.sync_epochs_from_complex();
    world.validate_well_formed()?;

    let unknown = unknown_of(
        v,
        &[
            "schema",
            "timeUnit",
            "complex",
            "scene",
            "matters",
            "warpDag",
            "warpRank",
            "publicPorts",
            "portValues",
            "assets",
            "humanProtected",
            "humanProtectedKeyframes",
            "exact3DResiduals",
            "opLog",
        ],
    );
    Ok((world, unknown))
}

/// Canonical UTF-8 JSON bytes (trailing newline).
pub fn world_to_json_bytes(
    world: &WorldState,
    unknown: &[(String, Value)],
) -> Result<Vec<u8>, String> {
    let val = world_to_value(world, unknown)?;
    let mut text = json::to_string(&val)?;
    text.push('\n');
    Ok(text.into_bytes())
}

/// Parse & strictly validate canonical `.mo2d/v9.0` JSON text.
pub fn world_from_json_str(text: &str) -> Result<(WorldState, Vec<(String, Value)>), String> {
    let val = json::parse(text)?;
    world_from_value(&val)
}

/// Serialize a `WorldState` + immutable blobs into single-file `.mo2d` package bytes (`--BLOBS--`).
pub fn pack_package_bytes(
    world: &WorldState,
    blobs: &[(String, Vec<u8>)],
    unknown: &[(String, Value)],
) -> Result<Vec<u8>, String> {
    let mut out = world_to_json_bytes(world, unknown)?;
    if !blobs.is_empty() {
        out.extend_from_slice(BLOB_MARKER.as_bytes());
        out.push(b'\n');
        let mut sorted: Vec<&(String, Vec<u8>)> = blobs.iter().collect();
        sorted.sort_by(|a, b| a.0.cmp(&b.0));
        let mut seen = BTreeSet::new();
        for (name, data) in sorted {
            check_blob_name(name)?;
            if !seen.insert(name.as_str()) {
                return Err(format!("duplicate blob name '{}'", name));
            }
            out.extend_from_slice(name.as_bytes());
            out.push(b'\t');
            out.extend_from_slice(data.len().to_string().as_bytes());
            out.push(b'\n');
            out.extend_from_slice(data);
        }
    }
    Ok(out)
}

/// Unpack & strictly validate single-file `.mo2d` package bytes (plain JSON or `--BLOBS--`).
pub fn unpack_package_bytes(bytes: &[u8]) -> Result<LoadedV9Package, String> {
    let marker = format!("\n{}\n", BLOB_MARKER).into_bytes();
    let split = bytes.windows(marker.len()).position(|w| w == marker.as_slice());
    match split {
        None => {
            let text = std::str::from_utf8(bytes).map_err(|_| "v9.0 document is not UTF-8")?;
            let (world, unknown) = world_from_json_str(text)?;
            Ok(LoadedV9Package {
                world,
                blobs: Vec::new(),
                unknown,
            })
        }
        Some(pos) => {
            let header = &bytes[..pos + 1];
            let text = std::str::from_utf8(header).map_err(|_| "v9.0 header is not UTF-8")?;
            let (world, unknown) = world_from_json_str(text)?;
            let mut rest = &bytes[pos + marker.len()..];
            let mut blobs = Vec::new();
            let mut seen = BTreeSet::new();
            while !rest.is_empty() {
                let line_end = rest
                    .iter()
                    .position(|&b| b == b'\n')
                    .ok_or("v9.0 package: truncated blob record header")?;
                let line = std::str::from_utf8(&rest[..line_end])
                    .map_err(|_| "v9.0 package: blob header not UTF-8")?;
                let (name, len_str) = line
                    .split_once('\t')
                    .ok_or_else(|| format!("v9.0 package: malformed blob header '{}'", line))?;
                check_blob_name(name)?;
                if !seen.insert(name.to_string()) {
                    return Err(format!("v9.0 package: duplicate blob '{}'", name));
                }
                let len: usize = len_str
                    .parse()
                    .map_err(|_| format!("v9.0 package: bad length '{}' for '{}'", len_str, name))?;
                rest = &rest[line_end + 1..];
                if rest.len() < len {
                    return Err(format!(
                        "v9.0 package: blob '{}' truncated (need {}, have {})",
                        name,
                        len,
                        rest.len()
                    ));
                }
                blobs.push((name.to_string(), rest[..len].to_vec()));
                rest = &rest[len..];
            }
            blobs.sort_by(|a, b| a.0.cmp(&b.0));
            Ok(LoadedV9Package {
                world,
                blobs,
                unknown,
            })
        }
    }
}

/// Save a v9.0 project directory (`document.mo2d.json` + `assets/`) atomically.
pub fn save_project_dir(
    dir: &Path,
    world: &WorldState,
    blobs: &[(String, Vec<u8>)],
    unknown: &[(String, Value)],
) -> Result<(), String> {
    fs::create_dir_all(dir).map_err(|e| format!("create dir {}: {}", dir.display(), e))?;
    let json_bytes = world_to_json_bytes(world, unknown)?;
    write_atomic(&dir.join(PROJECT_DOC_FILENAME), &json_bytes)?;

    if !blobs.is_empty() {
        let assets_dir = dir.join(PROJECT_ASSETS_DIR);
        fs::create_dir_all(&assets_dir)
            .map_err(|e| format!("create dir {}: {}", assets_dir.display(), e))?;
        let mut sorted: Vec<&(String, Vec<u8>)> = blobs.iter().collect();
        sorted.sort_by(|a, b| a.0.cmp(&b.0));
        for (name, data) in sorted {
            check_blob_name(name)?;
            let target = assets_dir.join(name);
            if let Some(parent) = target.parent() {
                fs::create_dir_all(parent)
                    .map_err(|e| format!("create dir {}: {}", parent.display(), e))?;
            }
            write_atomic(&target, data)?;
        }
    }
    Ok(())
}

fn collect_dir_blobs(root: &Path, cur: &Path, out: &mut Vec<(String, Vec<u8>)>) -> Result<(), String> {
    if !cur.exists() {
        return Ok(());
    }
    let mut entries: Vec<_> = fs::read_dir(cur)
        .map_err(|e| format!("read_dir {}: {}", cur.display(), e))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("read_dir entry: {}", e))?;
    entries.sort_by_key(|e| e.file_name());

    for entry in entries {
        let path = entry.path();
        if path.is_dir() {
            collect_dir_blobs(root, &path, out)?;
        } else if path.is_file() {
            let rel = path
                .strip_prefix(root)
                .map_err(|e| format!("strip_prefix: {}", e))?;
            let name = rel
                .components()
                .map(|c| c.as_os_str().to_string_lossy().into_owned())
                .collect::<Vec<_>>()
                .join("/");
            check_blob_name(&name)?;
            let data = fs::read(&path).map_err(|e| format!("read {}: {}", path.display(), e))?;
            out.push((name, data));
        }
    }
    Ok(())
}

/// Load & strictly validate a v9.0 project directory (`document.mo2d.json` + `assets/`).
pub fn load_project_dir(dir: &Path) -> Result<LoadedV9Package, String> {
    let doc_path = dir.join(PROJECT_DOC_FILENAME);
    let text = fs::read_to_string(&doc_path)
        .map_err(|e| format!("read {}: {}", doc_path.display(), e))?;
    let (world, unknown) = world_from_json_str(&text)?;
    let mut blobs = Vec::new();
    collect_dir_blobs(&dir.join(PROJECT_ASSETS_DIR), &dir.join(PROJECT_ASSETS_DIR), &mut blobs)?;
    blobs.sort_by(|a, b| a.0.cmp(&b.0));
    Ok(LoadedV9Package {
        world,
        blobs,
        unknown,
    })
}

/// Pack a validated project directory into a single-file `.mo2d` package atomically.
pub fn pack_dir_to_file(dir: &Path, out_file: &Path) -> Result<(), String> {
    let loaded = load_project_dir(dir)?;
    let bytes = pack_package_bytes(&loaded.world, &loaded.blobs, &loaded.unknown)?;
    write_atomic(out_file, &bytes)
}

/// Unpack a single-file `.mo2d` package into a project directory atomically.
pub fn unpack_file_to_dir(in_file: &Path, out_dir: &Path) -> Result<LoadedV9Package, String> {
    let bytes = fs::read(in_file).map_err(|e| format!("read {}: {}", in_file.display(), e))?;
    let loaded = unpack_package_bytes(&bytes)?;
    save_project_dir(out_dir, &loaded.world, &loaded.blobs, &loaded.unknown)?;
    Ok(loaded)
}
