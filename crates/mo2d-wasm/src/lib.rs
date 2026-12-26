// SPDX-License-Identifier: MIT OR Apache-2.0
//! `mo2d-wasm` — Zero-Dependency WebAssembly Authoritative Core Binding.
//!
//! Exposes `mo2d-core` over a minimal C-ABI linear-memory interface so Native Rust,
//! Node.js, and Browser execute the exact same compiled `mo2d-core` runtime with zero
//! external Cargo dependencies (`wasm-bindgen` / `serde` not required).
//!
//! Calling convention:
//! - Host allocates input buffers via `mo2d_alloc(len)` and frees them via `mo2d_dealloc(ptr, len)`.
//! - Every entrypoint returns `0` on success or `-1` on error.
//! - Result bytes (UTF-8 JSON, raw RGBA8 framebuffer, or binary `.mo2d` package) are read
//!   from `[mo2d_result_ptr(), mo2d_result_ptr() + mo2d_result_len())` before the next call.

use std::cell::RefCell;
use std::collections::BTreeMap;
use std::slice;

use mo2d_core::cocreate_caps::Capability;
use mo2d_core::format_v9::{
    keyframe_addr_to_value, op_from_value, pack_package_bytes, unpack_package_bytes,
    world_from_json_str, world_from_value, world_to_json_bytes, world_to_value,
};
use mo2d_core::json::{self, Value};
use mo2d_core::render_v9::{
    render_world_cpu, se2_ode_flow_rk4, BitmapTextureV9, RenderOptsV9, SvfField, SvfHandle,
};
use mo2d_core::world_machine::{
    build_scene_digest, split_edge_multi_descending, world_run, world_step, MultiSplitRequest,
    WorldOp, WorldState, WorldStepResult,
};

pub const MO2D_WASM_VERSION: &str = "mo2d-wasm/0.9.1";

thread_local! {
    static RESULT_BUF: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}

fn set_result_bytes(bytes: Vec<u8>) -> i32 {
    RESULT_BUF.with(|cell| {
        *cell.borrow_mut() = bytes;
    });
    0
}

fn set_result_json(v: &Value) -> i32 {
    match json::to_string(v) {
        Ok(text) => set_result_bytes(text.into_bytes()),
        Err(err) => set_error(&err),
    }
}

fn set_error(msg: &str) -> i32 {
    RESULT_BUF.with(|cell| {
        *cell.borrow_mut() = msg.as_bytes().to_vec();
    });
    -1
}

/// Allocate `len` bytes in linear memory for host-to-WASM input transfer.
#[no_mangle]
pub extern "C" fn mo2d_alloc(len: usize) -> *mut u8 {
    let mut buf = Vec::<u8>::with_capacity(len);
    let ptr = buf.as_mut_ptr();
    std::mem::forget(buf);
    ptr
}

/// Free a buffer previously allocated by `mo2d_alloc(len)`.
///
/// # Safety
/// `ptr` must have been returned by `mo2d_alloc(len)` and not freed previously.
#[no_mangle]
pub unsafe extern "C" fn mo2d_dealloc(ptr: *mut u8, len: usize) {
    if !ptr.is_null() {
        let _ = Vec::from_raw_parts(ptr, 0, len);
    }
}

/// Pointer to the latest result/error buffer in linear memory.
#[no_mangle]
pub extern "C" fn mo2d_result_ptr() -> *const u8 {
    RESULT_BUF.with(|cell| cell.borrow().as_ptr())
}

/// Byte length of the latest result/error buffer in linear memory.
#[no_mangle]
pub extern "C" fn mo2d_result_len() -> usize {
    RESULT_BUF.with(|cell| cell.borrow().len())
}

/// Write runtime version identifier (`"mo2d-wasm/0.9.1"`) into the result buffer.
#[no_mangle]
pub extern "C" fn mo2d_version() -> i32 {
    set_result_bytes(MO2D_WASM_VERSION.as_bytes().to_vec())
}

unsafe fn read_input_bytes<'a>(ptr: *const u8, len: usize) -> &'a [u8] {
    if len == 0 || ptr.is_null() {
        &[]
    } else {
        slice::from_raw_parts(ptr, len)
    }
}

unsafe fn read_input_str<'a>(ptr: *const u8, len: usize) -> Result<&'a str, String> {
    std::str::from_utf8(read_input_bytes(ptr, len))
        .map_err(|_| "input payload is not valid UTF-8".to_string())
}

fn parse_capability(v: &Value) -> Result<Capability, String> {
    let s = v
        .as_str()
        .ok_or_else(|| "missing string 'cap' ('builder' | 'driver')".to_string())?;
    match s {
        "builder" => Ok(Capability::Builder),
        "driver" => Ok(Capability::Driver),
        other => Err(format!("unknown capability '{}'", other)),
    }
}

fn parse_u32_field(v: &Value, ctx: &str) -> Result<u32, String> {
    let i = v
        .as_i64()
        .ok_or_else(|| format!("{}: expected integer", ctx))?;
    if i < 0 || i > u32::MAX as i64 {
        return Err(format!("{}: integer {} out of u32 range", ctx, i));
    }
    Ok(i as u32)
}

fn parse_u64_field(v: &Value, ctx: &str) -> Result<u64, String> {
    let i = v
        .as_i64()
        .ok_or_else(|| format!("{}: expected integer", ctx))?;
    if i < 0 {
        return Err(format!("{}: negative u64 {}", ctx, i));
    }
    Ok(i as u64)
}

fn parse_f64_field(v: &Value, ctx: &str) -> Result<f64, String> {
    v.as_f64()
        .filter(|x| x.is_finite())
        .ok_or_else(|| format!("{}: expected finite number", ctx))
}

fn apply_epoch_map(
    target: &mut BTreeMap<u32, u64>,
    val: Option<&Value>,
    ctx: &str,
) -> Result<(), String> {
    if let Some(obj) = val.and_then(|v| v.as_obj()) {
        for (k, ev) in obj {
            let id: u32 = k
                .parse()
                .map_err(|_| format!("{}: invalid id key '{}'", ctx, k))?;
            let epoch = parse_u64_field(ev, &format!("{}.{}", ctx, k))?;
            target.insert(id, epoch);
        }
    }
    Ok(())
}

fn epoch_map_to_value(map: &BTreeMap<u32, u64>) -> Value {
    let mut o = Value::obj();
    for (&id, &ep) in map {
        o.set(&id.to_string(), Value::Int(ep as i64));
    }
    o
}

fn parse_world_with_runtime_epochs(root: &Value) -> Result<(WorldState, Vec<(String, Value)>), String> {
    let (world_val, v_epochs, e_epochs) = if let Some(inner) = root.get("world") {
        (
            inner,
            root.get("vertexTopoEpoch"),
            root.get("edgeTopoEpoch"),
        )
    } else {
        (root, None, None)
    };
    let (mut world, unknown) = world_from_value(world_val)?;
    apply_epoch_map(&mut world.vertex_topo_epoch, v_epochs, "vertexTopoEpoch")?;
    apply_epoch_map(&mut world.edge_topo_epoch, e_epochs, "edgeTopoEpoch")?;
    Ok((world, unknown))
}

fn step_result_to_value(res: WorldStepResult) -> Result<Value, String> {
    let mut o = Value::obj();
    match res {
        WorldStepResult::Ok(next) => {
            o.set("kind", Value::Str("ok".into()));
            o.set("world", world_to_value(&next, &[])?);
            o.set("vertexTopoEpoch", epoch_map_to_value(&next.vertex_topo_epoch));
            o.set("edgeTopoEpoch", epoch_map_to_value(&next.edge_topo_epoch));
        }
        WorldStepResult::RejectedCapability => {
            o.set("kind", Value::Str("rejectedCapability".into()));
        }
        WorldStepResult::RejectedUnknownPort(port_id) => {
            o.set("kind", Value::Str("rejectedUnknownPort".into()));
            o.set("portId", Value::Int(port_id as i64));
        }
        WorldStepResult::RejectedPortOutOfRange {
            port_id,
            val,
            min,
            max,
        } => {
            o.set("kind", Value::Str("rejectedPortOutOfRange".into()));
            o.set("portId", Value::Int(port_id as i64));
            o.set("val", Value::Int(val));
            o.set("min", Value::Int(min));
            o.set("max", Value::Int(max));
        }
        WorldStepResult::RejectedUnknownAsset(asset_id) => {
            o.set("kind", Value::Str("rejectedUnknownAsset".into()));
            o.set("assetId", Value::Int(asset_id as i64));
        }
        WorldStepResult::RejectedProtected(vertex_id) => {
            o.set("kind", Value::Str("rejectedProtected".into()));
            o.set("vertexId", Value::Int(vertex_id as i64));
        }
        WorldStepResult::RejectedProtectedKeyframe(addr) => {
            o.set("kind", Value::Str("rejectedProtectedKeyframe".into()));
            o.set("address", keyframe_addr_to_value(&addr));
        }
        WorldStepResult::RejectedStaleTopology {
            id,
            expected,
            actual,
        } => {
            o.set("kind", Value::Str("rejectedStaleTopology".into()));
            o.set("id", Value::Int(id as i64));
            o.set("expected", Value::Int(expected as i64));
            o.set("actual", Value::Int(actual as i64));
        }
        WorldStepResult::RejectedInvalidSplit(reason) => {
            o.set("kind", Value::Str("rejectedInvalidSplit".into()));
            o.set("reason", Value::Str(reason));
        }
        WorldStepResult::RejectedInvalidClipFace(face_id) => {
            o.set("kind", Value::Str("rejectedInvalidClipFace".into()));
            o.set("faceId", Value::Int(face_id as i64));
        }
        WorldStepResult::RejectedWarpCycle(edge) => {
            o.set("kind", Value::Str("rejectedWarpCycle".into()));
            let mut eo = Value::obj();
            eo.set("driver", Value::Int(edge.driver as i64));
            eo.set("target", Value::Int(edge.target as i64));
            o.set("edge", eo);
        }
        WorldStepResult::RejectedInvalidTrack(reason) => {
            o.set("kind", Value::Str("rejectedInvalidTrack".into()));
            o.set("reason", Value::Str(reason));
        }
    }
    Ok(o)
}

fn parse_svf_handle(v: &Value, ctx: &str) -> Result<SvfHandle, String> {
    let center_arr = v
        .get("center")
        .and_then(|x| x.as_arr())
        .ok_or_else(|| format!("{}: missing center [x, y]", ctx))?;
    let trans_arr = v
        .get("trans")
        .and_then(|x| x.as_arr())
        .ok_or_else(|| format!("{}: missing trans [tx, ty]", ctx))?;
    if center_arr.len() != 2 || trans_arr.len() != 2 {
        return Err(format!("{}: center and trans must have length 2", ctx));
    }
    let sigma = parse_f64_field(
        v.get("sigma")
            .ok_or_else(|| format!("{}: missing sigma", ctx))?,
        ctx,
    )?;
    let omega = parse_f64_field(
        v.get("omega")
            .ok_or_else(|| format!("{}: missing omega", ctx))?,
        ctx,
    )?;
    let weight_scale = match v.get("weightScale") {
        Some(ws) => parse_f64_field(ws, ctx)?,
        None => 1.0,
    };
    Ok(SvfHandle {
        center: [
            parse_f64_field(&center_arr[0], ctx)?,
            parse_f64_field(&center_arr[1], ctx)?,
        ],
        sigma: sigma.max(1e-4),
        omega,
        trans: [
            parse_f64_field(&trans_arr[0], ctx)?,
            parse_f64_field(&trans_arr[1], ctx)?,
        ],
        weight_scale,
    })
}

fn parse_svf_field(v: &Value, ctx: &str) -> Result<SvfField, String> {
    let mut handles = Vec::new();
    if let Some(arr) = v.get("handles").and_then(|x| x.as_arr()) {
        for (i, hv) in arr.iter().enumerate() {
            handles.push(parse_svf_handle(hv, &format!("{}.handles[{}]", ctx, i))?);
        }
    }
    let background_weight = match v.get("backgroundWeight") {
        Some(bw) => parse_f64_field(bw, ctx)?,
        None => 0.0,
    };
    Ok(SvfField {
        handles,
        background_weight,
    })
}

fn f64_to_value(x: f64) -> Value {
    let clean = if x == 0.0 { 0.0 } else { x };
    Value::Num(clean)
}

/// Validate a `WorldState` (either bare `.mo2d/v9.0` JSON or `{ world, vertexTopoEpoch?, edgeTopoEpoch? }`).
#[no_mangle]
pub unsafe extern "C" fn mo2d_world_validate(ptr: *const u8, len: usize) -> i32 {
    let res = (|| -> Result<Value, String> {
        let text = read_input_str(ptr, len)?;
        let val = json::parse(text)?;
        let (world, _) = parse_world_with_runtime_epochs(&val)?;
        world.validate_well_formed()?;
        let mut out = Value::obj();
        out.set("ok", Value::Bool(true));
        Ok(out)
    })();
    match res {
        Ok(v) => set_result_json(&v),
        Err(e) => set_error(&e),
    }
}

/// Parse, strictly validate, and re-emit canonical `.mo2d/v9.0` UTF-8 JSON bytes (preserving unknown fields).
#[no_mangle]
pub unsafe extern "C" fn mo2d_world_canonical_json(ptr: *const u8, len: usize) -> i32 {
    let res = (|| -> Result<Vec<u8>, String> {
        let text = read_input_str(ptr, len)?;
        let (world, unknown) = world_from_json_str(text)?;
        world_to_json_bytes(&world, &unknown)
    })();
    match res {
        Ok(bytes) => set_result_bytes(bytes),
        Err(e) => set_error(&e),
    }
}

/// Execute a single `WorldOp` transition (`mo2d_core::world_machine::world_step`).
#[no_mangle]
pub unsafe extern "C" fn mo2d_world_step(ptr: *const u8, len: usize) -> i32 {
    let res = (|| -> Result<Value, String> {
        let text = read_input_str(ptr, len)?;
        let req = json::parse(text)?;
        let cap = parse_capability(req.get("cap").ok_or("missing 'cap'")?)?;
        let (world, _) = parse_world_with_runtime_epochs(&req)?;
        let op = op_from_value(req.get("op").ok_or("missing 'op'")?, 0)?;
        let step_res = world_step(cap, &world, op);
        step_result_to_value(step_res)
    })();
    match res {
        Ok(v) => set_result_json(&v),
        Err(e) => set_error(&e),
    }
}

/// Execute a sequence of `WorldOp` transitions (`mo2d_core::world_machine::world_run`).
#[no_mangle]
pub unsafe extern "C" fn mo2d_world_run(ptr: *const u8, len: usize) -> i32 {
    let res = (|| -> Result<Value, String> {
        let text = read_input_str(ptr, len)?;
        let req = json::parse(text)?;
        let cap = parse_capability(req.get("cap").ok_or("missing 'cap'")?)?;
        let (world, _) = parse_world_with_runtime_epochs(&req)?;
        let op_arr = req
            .get("ops")
            .and_then(|v| v.as_arr())
            .ok_or("missing array 'ops'")?;
        let mut ops: Vec<WorldOp> = Vec::with_capacity(op_arr.len());
        for (i, ov) in op_arr.iter().enumerate() {
            ops.push(op_from_value(ov, i)?);
        }
        let step_res = world_run(cap, &world, &ops);
        step_result_to_value(step_res)
    })();
    match res {
        Ok(v) => set_result_json(&v),
        Err(e) => set_error(&e),
    }
}

/// Execute confluent descending multi-split (`mo2d_core::world_machine::split_edge_multi_descending`).
#[no_mangle]
pub unsafe extern "C" fn mo2d_split_edge_multi_descending(ptr: *const u8, len: usize) -> i32 {
    let res = (|| -> Result<Value, String> {
        let text = read_input_str(ptr, len)?;
        let req = json::parse(text)?;
        let cap = parse_capability(req.get("cap").ok_or("missing 'cap'")?)?;
        let (world, _) = parse_world_with_runtime_epochs(&req)?;
        let edge_id = parse_u32_field(req.get("edgeId").ok_or("missing 'edgeId'")?, "edgeId")?;
        let req_arr = req
            .get("requests")
            .and_then(|v| v.as_arr())
            .ok_or("missing array 'requests'")?;
        let mut splits = Vec::with_capacity(req_arr.len());
        for (i, rv) in req_arr.iter().enumerate() {
            let ctx = format!("requests[{}]", i);
            splits.push(MultiSplitRequest {
                u: parse_f64_field(rv.get("u").ok_or_else(|| format!("{}: missing u", ctx))?, &ctx)?,
                v_mid_id: parse_u32_field(
                    rv.get("vMidId")
                        .ok_or_else(|| format!("{}: missing vMidId", ctx))?,
                    &ctx,
                )?,
                e_left_id: parse_u32_field(
                    rv.get("eLeftId")
                        .ok_or_else(|| format!("{}: missing eLeftId", ctx))?,
                    &ctx,
                )?,
                e_right_id: parse_u32_field(
                    rv.get("eRightId")
                        .ok_or_else(|| format!("{}: missing eRightId", ctx))?,
                    &ctx,
                )?,
            });
        }
        let step_res = split_edge_multi_descending(cap, &world, edge_id, &splits);
        step_result_to_value(step_res)
    })();
    match res {
        Ok(v) => set_result_json(&v),
        Err(e) => set_error(&e),
    }
}

/// Compute compact `SceneDigestV9` summary (`mo2d_core::world_machine::build_scene_digest`).
#[no_mangle]
pub unsafe extern "C" fn mo2d_world_digest(ptr: *const u8, len: usize) -> i32 {
    let res = (|| -> Result<Value, String> {
        let text = read_input_str(ptr, len)?;
        let val = json::parse(text)?;
        let (world, _) = parse_world_with_runtime_epochs(&val)?;
        let digest = build_scene_digest(&world);

        let mut out = Value::obj();
        out.set("vertexCount", Value::Int(digest.vertex_count as i64));
        out.set("edgeCount", Value::Int(digest.edge_count as i64));
        out.set("faceCount", Value::Int(digest.face_count as i64));
        out.set(
            "sharedEdges",
            Value::Arr(
                digest
                    .shared_edges
                    .into_iter()
                    .map(|(eid, fids)| {
                        Value::Arr(vec![
                            Value::Int(eid as i64),
                            Value::Arr(fids.into_iter().map(|fid| Value::Int(fid as i64)).collect()),
                        ])
                    })
                    .collect(),
            ),
        );
        out.set("sceneNodeCount", Value::Int(digest.scene_node_count as i64));
        out.set(
            "humanProtectedVertices",
            Value::Arr(
                digest
                    .human_protected_vertices
                    .into_iter()
                    .map(|vid| Value::Int(vid as i64))
                    .collect(),
            ),
        );
        out.set(
            "publicPorts",
            Value::Arr(
                digest
                    .public_port_names
                    .into_iter()
                    .map(|(port_id, name, min_val, max_val)| {
                        let mut po = Value::obj();
                        po.set("portId", Value::Int(port_id as i64));
                        po.set("name", Value::Str(name));
                        po.set("minVal", Value::Int(min_val));
                        po.set("maxVal", Value::Int(max_val));
                        po
                    })
                    .collect(),
            ),
        );
        out.set(
            "assets",
            Value::Arr(
                digest
                    .asset_summaries
                    .into_iter()
                    .map(|(asset_id, name, port_count)| {
                        let mut ao = Value::obj();
                        ao.set("assetId", Value::Int(asset_id as i64));
                        ao.set("name", Value::Str(name));
                        ao.set("portCount", Value::Int(port_count as i64));
                        ao
                    })
                    .collect(),
            ),
        );
        Ok(out)
    })();
    match res {
        Ok(v) => set_result_json(&v),
        Err(e) => set_error(&e),
    }
}

/// Evaluate exact 16-step RK4 `SE(2)` SVF ODE flow (`mo2d_core::render_v9::se2_ode_flow_rk4`).
#[no_mangle]
pub unsafe extern "C" fn mo2d_se2_ode_flow_rk4(ptr: *const u8, len: usize) -> i32 {
    let res = (|| -> Result<Value, String> {
        let text = read_input_str(ptr, len)?;
        let req = json::parse(text)?;
        let p0_arr = req
            .get("p0")
            .and_then(|v| v.as_arr())
            .ok_or("missing 'p0' [x, y]")?;
        if p0_arr.len() != 2 {
            return Err("p0 must have length 2".into());
        }
        let p0 = [
            parse_f64_field(&p0_arr[0], "p0[0]")?,
            parse_f64_field(&p0_arr[1], "p0[1]")?,
        ];
        let field = parse_svf_field(req.get("field").ok_or("missing 'field'")?, "field")?;
        let direction = match req.get("direction") {
            Some(d) => parse_f64_field(d, "direction")?,
            None => 1.0,
        };
        let out = se2_ode_flow_rk4(p0, &field, direction);
        Ok(Value::Arr(vec![f64_to_value(out[0]), f64_to_value(out[1])]))
    })();
    match res {
        Ok(v) => set_result_json(&v),
        Err(e) => set_error(&e),
    }
}

/// Render a `WorldState` via the deterministic CPU oracle (`mo2d_core::render_v9::render_world_cpu`).
/// Writes raw RGBA8 framebuffer bytes directly into the result buffer (`width * height * 4` bytes).
#[no_mangle]
pub unsafe extern "C" fn mo2d_render_world_cpu(
    meta_ptr: *const u8,
    meta_len: usize,
    tex_ptr: *const u8,
    tex_len: usize,
) -> i32 {
    let res = (|| -> Result<Vec<u8>, String> {
        let meta_text = read_input_str(meta_ptr, meta_len)?;
        let tex_bytes = read_input_bytes(tex_ptr, tex_len);
        let req = json::parse(meta_text)?;
        let (world, _) = parse_world_with_runtime_epochs(&req)?;
        let opts_val = req.get("opts").ok_or("missing 'opts'")?;

        let width = parse_u32_field(opts_val.get("width").ok_or("opts: missing width")?, "width")?;
        let height = parse_u32_field(opts_val.get("height").ok_or("opts: missing height")?, "height")?;
        let mut opts = RenderOptsV9::new(width, height);
        if let Some(v) = opts_val.get("originX") {
            opts.origin_x = parse_f64_field(v, "opts.originX")?;
        }
        if let Some(v) = opts_val.get("originY") {
            opts.origin_y = parse_f64_field(v, "opts.originY")?;
        }
        if let Some(v) = opts_val.get("pxPerUnit") {
            opts.px_per_unit = parse_f64_field(v, "opts.pxPerUnit")?;
        }
        if let Some(v) = opts_val.get("rUnitPx") {
            opts.r_unit_px = parse_f64_field(v, "opts.rUnitPx")?;
        }
        if let Some(bg) = opts_val.get("background").and_then(|x| x.as_arr()) {
            if bg.len() != 4 {
                return Err("opts.background must have 4 numbers".into());
            }
            opts.background = [
                parse_f64_field(&bg[0], "opts.background[0]")?,
                parse_f64_field(&bg[1], "opts.background[1]")?,
                parse_f64_field(&bg[2], "opts.background[2]")?,
                parse_f64_field(&bg[3], "opts.background[3]")?,
            ];
        }
        if let Some(arr) = opts_val.get("extraHandles").and_then(|x| x.as_arr()) {
            for (i, hv) in arr.iter().enumerate() {
                opts.extra_handles
                    .push(parse_svf_handle(hv, &format!("opts.extraHandles[{}]", i))?);
            }
        }
        if let Some(v) = opts_val.get("svfBackgroundWeight") {
            opts.svf_background_weight = parse_f64_field(v, "opts.svfBackgroundWeight")?;
        }
        if let Some(v) = opts_val.get("enableTileCulling").and_then(|x| x.as_bool()) {
            opts.enable_tile_culling = v;
        }
        if let Some(arr) = opts_val.get("textures").and_then(|x| x.as_arr()) {
            for (i, tv) in arr.iter().enumerate() {
                let ctx = format!("opts.textures[{}]", i);
                let matter_id = parse_u32_field(
                    tv.get("matterId")
                        .ok_or_else(|| format!("{}: missing matterId", ctx))?,
                    &ctx,
                )?;
                let tw = parse_u32_field(
                    tv.get("width")
                        .ok_or_else(|| format!("{}: missing width", ctx))?,
                    &ctx,
                )?;
                let th = parse_u32_field(
                    tv.get("height")
                        .ok_or_else(|| format!("{}: missing height", ctx))?,
                    &ctx,
                )?;
                let byte_offset = parse_u32_field(
                    tv.get("byteOffset")
                        .ok_or_else(|| format!("{}: missing byteOffset", ctx))?,
                    &ctx,
                )? as usize;
                let byte_length = parse_u32_field(
                    tv.get("byteLength")
                        .ok_or_else(|| format!("{}: missing byteLength", ctx))?,
                    &ctx,
                )? as usize;
                let end = byte_offset
                    .checked_add(byte_length)
                    .ok_or_else(|| format!("{}: texture byte range overflow", ctx))?;
                if end > tex_bytes.len() {
                    return Err(format!(
                        "{}: texture slice {}..{} exceeds buffer length {}",
                        ctx,
                        byte_offset,
                        end,
                        tex_bytes.len()
                    ));
                }
                opts.textures.insert(
                    matter_id,
                    BitmapTextureV9 {
                        width: tw,
                        height: th,
                        rgba: tex_bytes[byte_offset..end].to_vec(),
                    },
                );
            }
        }

        let img = render_world_cpu(&world, &opts)?;
        Ok(img.px)
    })();
    match res {
        Ok(px) => set_result_bytes(px),
        Err(e) => set_error(&e),
    }
}

/// Pack a canonical `.mo2d/v9.0` world + raw binary blobs into a single-file `--BLOBS--` package.
/// Writes raw package bytes directly into the result buffer.
#[no_mangle]
pub unsafe extern "C" fn mo2d_pack_package(
    meta_ptr: *const u8,
    meta_len: usize,
    blobs_ptr: *const u8,
    blobs_len: usize,
) -> i32 {
    let res = (|| -> Result<Vec<u8>, String> {
        let meta_text = read_input_str(meta_ptr, meta_len)?;
        let blob_bytes = read_input_bytes(blobs_ptr, blobs_len);
        let req = json::parse(meta_text)?;
        let (world, unknown) = parse_world_with_runtime_epochs(&req)?;
        let mut blobs: Vec<(String, Vec<u8>)> = Vec::new();
        if let Some(arr) = req.get("blobs").and_then(|v| v.as_arr()) {
            for (i, bv) in arr.iter().enumerate() {
                let ctx = format!("blobs[{}]", i);
                let name = bv
                    .get("name")
                    .and_then(|s| s.as_str())
                    .ok_or_else(|| format!("{}: missing name", ctx))?
                    .to_string();
                let byte_offset = parse_u32_field(
                    bv.get("byteOffset")
                        .ok_or_else(|| format!("{}: missing byteOffset", ctx))?,
                    &ctx,
                )? as usize;
                let byte_length = parse_u32_field(
                    bv.get("byteLength")
                        .ok_or_else(|| format!("{}: missing byteLength", ctx))?,
                    &ctx,
                )? as usize;
                let end = byte_offset
                    .checked_add(byte_length)
                    .ok_or_else(|| format!("{}: blob slice overflow", ctx))?;
                if end > blob_bytes.len() {
                    return Err(format!(
                        "{}: blob slice {}..{} exceeds buffer length {}",
                        ctx,
                        byte_offset,
                        end,
                        blob_bytes.len()
                    ));
                }
                blobs.push((name, blob_bytes[byte_offset..end].to_vec()));
            }
        }
        pack_package_bytes(&world, &blobs, &unknown)
    })();
    match res {
        Ok(bytes) => set_result_bytes(bytes),
        Err(e) => set_error(&e),
    }
}

/// Unpack a single-file `.mo2d` package (plain JSON or `--BLOBS--`).
/// Result buffer framing: `[u32_le header_json_len][header_json_utf8][concatenated raw blob bytes]`.
#[no_mangle]
pub unsafe extern "C" fn mo2d_unpack_package(pkg_ptr: *const u8, pkg_len: usize) -> i32 {
    let res = (|| -> Result<Vec<u8>, String> {
        let pkg_bytes = read_input_bytes(pkg_ptr, pkg_len);
        let loaded = unpack_package_bytes(pkg_bytes)?;

        let mut blob_meta = Vec::with_capacity(loaded.blobs.len());
        let mut raw_blobs = Vec::new();
        for (name, data) in loaded.blobs {
            let offset = raw_blobs.len();
            let length = data.len();
            raw_blobs.extend_from_slice(&data);
            let mut bo = Value::obj();
            bo.set("name", Value::Str(name));
            bo.set("byteOffset", Value::Int(offset as i64));
            bo.set("byteLength", Value::Int(length as i64));
            blob_meta.push(bo);
        }

        let mut header = Value::obj();
        header.set("world", world_to_value(&loaded.world, &loaded.unknown)?);
        header.set("blobs", Value::Arr(blob_meta));
        let header_json = json::to_string(&header)?.into_bytes();
        let header_len = u32::try_from(header_json.len())
            .map_err(|_| "unpacked package header exceeds 4 GiB".to_string())?;

        let mut out = Vec::with_capacity(4 + header_json.len() + raw_blobs.len());
        out.extend_from_slice(&header_len.to_le_bytes());
        out.extend_from_slice(&header_json);
        out.extend_from_slice(&raw_blobs);
        Ok(out)
    })();
    match res {
        Ok(bytes) => set_result_bytes(bytes),
        Err(e) => set_error(&e),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use mo2d_core::curve_complex::{
        BilateralColor, CurveComplex, CurveEdge, Face, FillStyle, HalfEdge, PosWeight, Vertex,
    };
    use mo2d_core::scene_tree::{BlendMode, DrawPayload, SceneNode};

    fn read_result() -> Vec<u8> {
        unsafe {
            let ptr = mo2d_result_ptr();
            let len = mo2d_result_len();
            if len == 0 || ptr.is_null() {
                Vec::new()
            } else {
                slice::from_raw_parts(ptr, len).to_vec()
            }
        }
    }

    fn sample_world_json() -> String {
        let mut c = CurveComplex::new();
        c.vertices.push(Vertex::new(1, 0, 0, 0));
        c.vertices.push(Vertex::new(2, 1000, 0, 0));
        c.vertices.push(Vertex::new(3, 500, 1000, 0));
        let col = BilateralColor::symmetric([0.9, 0.2, 0.1, 1.0], 0.0).unwrap();
        let w = PosWeight::new(1.0).unwrap();
        let mk_edge = |id, v_start, v_end, ctrl_x, ctrl_y| CurveEdge {
            id,
            v_start,
            v_end,
            ctrl_x,
            ctrl_y,
            ctrl_rho: 0,
            pos_weight: w,
            color_start: col.clone(),
            color_end: col.clone(),
            topo_epoch: 1,
        };
        c.edges.push(mk_edge(10, 1, 2, 500, 0));
        c.edges.push(mk_edge(11, 2, 3, 750, 500));
        c.edges.push(mk_edge(12, 3, 1, 250, 500));
        c.faces.push(Face {
            id: 100,
            half_edges: vec![
                HalfEdge::new(10, true),
                HalfEdge::new(11, true),
                HalfEdge::new(12, true),
            ],
            fill: FillStyle::Solid([0.9, 0.2, 0.1, 1.0]),
            topo_epoch: 1,
        });
        let mut world = WorldState::empty();
        world.complex = c;
        world.scene = SceneNode {
            id: 1,
            visible: true,
            opacity: 1000,
            blend: BlendMode::Normal,
            clip_face: None,
            payload: DrawPayload::Faces(vec![100]),
            children: Vec::new(),
            asset_ref: None,
            asset_kind: None,
            sealed: false,
        };
        world.sync_epochs_from_complex();
        let bytes = world_to_json_bytes(&world, &[]).unwrap();
        String::from_utf8(bytes).unwrap()
    }

    #[test]
    fn wasm_ffi_version_validate_step_render_and_package_roundtrip() {
        assert_eq!(mo2d_version(), 0);
        assert_eq!(String::from_utf8(read_result()).unwrap(), MO2D_WASM_VERSION);

        let wjson = sample_world_json();
        unsafe {
            assert_eq!(mo2d_world_validate(wjson.as_ptr(), wjson.len()), 0);
            assert_eq!(mo2d_world_canonical_json(wjson.as_ptr(), wjson.len()), 0);
            assert_eq!(String::from_utf8(read_result()).unwrap(), wjson);

            assert_eq!(mo2d_world_digest(wjson.as_ptr(), wjson.len()), 0);
            let digest = json::parse(&String::from_utf8(read_result()).unwrap()).unwrap();
            assert_eq!(digest.get("vertexCount").and_then(|v| v.as_i64()), Some(3));
            assert_eq!(digest.get("faceCount").and_then(|v| v.as_i64()), Some(1));

            // Step: protect vertex 1 then reject AI deform
            let step_req = format!(
                "{{\"cap\":\"builder\",\"world\":{},\"op\":{{\"kind\":\"protectVertex\",\"vertexId\":1}}}}",
                wjson.trim()
            );
            assert_eq!(mo2d_world_step(step_req.as_ptr(), step_req.len()), 0);
            let step_out = json::parse(&String::from_utf8(read_result()).unwrap()).unwrap();
            assert_eq!(step_out.get("kind").and_then(|v| v.as_str()), Some("ok"));

            // Render 32x32 CPU oracle
            let render_req = format!(
                "{{\"world\":{},\"opts\":{{\"width\":32,\"height\":32,\"pxPerUnit\":20,\"background\":[1,1,1,1]}}}}",
                wjson.trim()
            );
            assert_eq!(
                mo2d_render_world_cpu(render_req.as_ptr(), render_req.len(), std::ptr::null(), 0),
                0
            );
            let px = read_result();
            assert_eq!(px.len(), 32 * 32 * 4);

            // Package pack + unpack with raw binary blob
            let blob = vec![0x89u8, 0x50, 0x4E, 0x47, 0x01, 0x02, 0x03];
            let pack_req = format!(
                "{{\"world\":{},\"blobs\":[{{\"name\":\"tex/a.bin\",\"byteOffset\":0,\"byteLength\":{}}}]}}",
                wjson.trim(),
                blob.len()
            );
            assert_eq!(
                mo2d_pack_package(pack_req.as_ptr(), pack_req.len(), blob.as_ptr(), blob.len()),
                0
            );
            let pkg = read_result();
            assert_eq!(mo2d_unpack_package(pkg.as_ptr(), pkg.len()), 0);
            let unpacked = read_result();
            let hdr_len = u32::from_le_bytes([unpacked[0], unpacked[1], unpacked[2], unpacked[3]]) as usize;
            let hdr_json = std::str::from_utf8(&unpacked[4..4 + hdr_len]).unwrap();
            let hdr = json::parse(hdr_json).unwrap();
            assert_eq!(hdr.get("blobs").and_then(|v| v.as_arr()).map(|a| a.len()), Some(1));
            assert_eq!(&unpacked[4 + hdr_len..], blob.as_slice());
        }
    }
}
