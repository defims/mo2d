// SPDX-License-Identifier: MIT OR Apache-2.0
//! mo2d v9.0 RFC-002 Deterministic CPU Oracle Renderer + Clean-Room 64×32 Damage Engine.
//!
//! Zero-dependency CPU truth implementing all three deterministic stages of
//! `docs/specs/02-diffusion-render-and-warp-gpu.md`:
//! - Stage 1: Acyclic `WarpDAG` topological evaluation + 16-step RK4 `SE(2)` SVF ODE flow
//!   (plus disclosed bounded-error 32×32 displacement grid cache when active handles > 16).
//! - Stage 2: 16×16 screen-space tile-culled quadratic rational Bézier SDF (with canal-surface
//!   `|dr/ds| >= 1` endpoint-disk clamp), zero-gap shared-edge `Face` fills (`Solid`, bilateral
//!   MVC `DiffusionHarmonic`, inverse-warped `MatterTexture`), and single-pass gradient strokes.
//! - Stage 3: Structural pre-order `SceneTree` compositing with orthogonal `clipFace` masks,
//!   exact RFC-002 §5 linear premultiplied 4-state `BlendMode` (`Normal | Multiply | Screen | Add`),
//!   clean-room 64×32 incremental damage rendering (0% idle work, byte-identical to full render),
//!   and CPU/GPU pixel parity reporting.

use std::collections::{BTreeMap, BTreeSet};

use super::curve_complex::{BilateralColor, EdgeId, FaceId, FillStyle, MatterId, VertexId};
use super::matter_lens::{validate_and_toposort_warp_dag, Matter};
use super::scene_tree::{BlendMode, DrawPayload, SceneNode};
use super::world_machine::WorldState;

/// Fixed 16-step classical RK4 integration count for `SE(2)` SVF ODE flow (RFC-002 §2).
pub const RK4_STEPS: usize = 16;
/// Active handle threshold before baking into the disclosed 32×32 bounded-error UV grid.
pub const MAX_DIRECT_SVF_HANDLES: usize = 16;
/// Bounded-error GPU/CPU displacement cache grid resolution (32×32 cells).
pub const WARP_GRID_RES: usize = 32;
/// Screen-space geometry culling tile size (16×16 px, RFC-002 §1).
pub const CULL_TILE_SIZE: u32 = 16;
/// Clean-room incremental damage tile dimensions (64×32 px, RFC-002 §5 & architecture.md §2).
pub const DAMAGE_TILE_W: u32 = 64;
pub const DAMAGE_TILE_H: u32 = 32;
/// Fixed rational Bézier subdivision steps per edge (shared across CPU oracle & WGSL).
pub const CURVE_SUBDIV: usize = 16;
/// Fixed 4×4 subpixel supersampling grid for zero-gap shared-edge coverage.
pub const AA_GRID: usize = 4;
/// Milli-unit coordinate divisor matching `Scalar = i64` in `CurveComplex`.
pub const SCALAR_UNIT: f64 = 1000.0;

/// Linear RGBA8 framebuffer (row-major, top-down).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ImageV9 {
    pub width: u32,
    pub height: u32,
    pub px: Vec<u8>,
}

impl ImageV9 {
    pub fn new_filled(width: u32, height: u32, bg: [u8; 4]) -> Self {
        let count = (width as usize) * (height as usize);
        let mut px = Vec::with_capacity(count * 4);
        for _ in 0..count {
            px.extend_from_slice(&bg);
        }
        Self { width, height, px }
    }

    #[inline]
    pub fn get_pixel(&self, x: u32, y: u32) -> [u8; 4] {
        let idx = ((y * self.width + x) * 4) as usize;
        [self.px[idx], self.px[idx + 1], self.px[idx + 2], self.px[idx + 3]]
    }

    #[inline]
    pub fn set_pixel(&mut self, x: u32, y: u32, rgba: [u8; 4]) {
        let idx = ((y * self.width + x) * 4) as usize;
        self.px[idx..idx + 4].copy_from_slice(&rgba);
    }
}

/// Optional read-only bitmap texture bound to a `BitmapMatter` (`FillStyle::MatterTexture`).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct BitmapTextureV9 {
    pub width: u32,
    pub height: u32,
    pub rgba: Vec<u8>,
}

impl BitmapTextureV9 {
    pub fn sample_nearest_bilinear(&self, u: f64, v: f64) -> [f64; 4] {
        if self.width == 0 || self.height == 0 || self.rgba.len() < (self.width * self.height * 4) as usize {
            return [0.0, 0.0, 0.0, 0.0];
        }
        let uc = u.clamp(0.0, 1.0);
        let vc = v.clamp(0.0, 1.0);
        let fx = uc * (self.width - 1) as f64;
        let fy = vc * (self.height - 1) as f64;
        let x0 = fx.floor() as u32;
        let y0 = fy.floor() as u32;
        let x1 = (x0 + 1).min(self.width - 1);
        let y1 = (y0 + 1).min(self.height - 1);
        let tx = fx - x0 as f64;
        let ty = fy - y0 as f64;

        let fetch = |x: u32, y: u32| -> [f64; 4] {
            let idx = ((y * self.width + x) * 4) as usize;
            [
                self.rgba[idx] as f64 / 255.0,
                self.rgba[idx + 1] as f64 / 255.0,
                self.rgba[idx + 2] as f64 / 255.0,
                self.rgba[idx + 3] as f64 / 255.0,
            ]
        };
        let c00 = fetch(x0, y0);
        let c10 = fetch(x1, y0);
        let c01 = fetch(x0, y1);
        let c11 = fetch(x1, y1);
        let mut out = [0.0; 4];
        for i in 0..4 {
            let top = c00[i] * (1.0 - tx) + c10[i] * tx;
            let bot = c01[i] * (1.0 - tx) + c11[i] * tx;
            out[i] = top * (1.0 - ty) + bot * ty;
        }
        out
    }
}

/// Stationary Velocity Field (`SE(2)` SVF) control handle contributed by a `Matter` driver.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct SvfHandle {
    /// Handle pivot/center in world units.
    pub center: [f64; 2],
    /// Spatial Gaussian influence radius (`sigma > 0`) in world units.
    pub sigma: f64,
    /// Unwrapped angular velocity `omega` (radians; no ±π branch cut!).
    pub omega: f64,
    /// Linear translational velocity `(tx, ty)` in world units.
    pub trans: [f64; 2],
    /// Positive relative influence scale (`>= 0`).
    pub weight_scale: f64,
}

impl SvfHandle {
    pub fn new(center: [f64; 2], sigma: f64, omega: f64, trans: [f64; 2]) -> Self {
        Self {
            center,
            sigma: sigma.max(1e-4),
            omega,
            trans,
            weight_scale: 1.0,
        }
    }
}

/// Complete Stationary Velocity Field evaluated by 16-step RK4 ODE flow.
#[derive(Debug, Clone, PartialEq)]
pub struct SvfField {
    pub handles: Vec<SvfHandle>,
    /// Optional stationary background anchor weight (`>= 0`); `0.0` uses pure partition of unity.
    pub background_weight: f64,
}

impl Default for SvfField {
    fn default() -> Self {
        Self {
            handles: Vec::new(),
            background_weight: 0.0,
        }
    }
}

/// Viewport & rendering parameters for the v9.0 RFC-002 renderer.
#[derive(Debug, Clone, PartialEq)]
pub struct RenderOptsV9 {
    pub width: u32,
    pub height: u32,
    /// World origin mapped to screen `(0, 0)`.
    pub origin_x: f64,
    pub origin_y: f64,
    /// Pixels per 1.0 world unit (`1000` milli-unit `Scalar`s).
    pub px_per_unit: f64,
    /// Physical base stroke radius in pixels when `rho = 0` (`r = r_unit_px * exp(rho / 1000)`).
    pub r_unit_px: f64,
    /// Linear premultiplied background RGBA `[0..1]`.
    pub background: [f64; 4],
    /// Extra explicit SVF handles layered after topological `Matter` extraction.
    pub extra_handles: Vec<SvfHandle>,
    /// Stationary background weight for `SvfField` (`0.0` = strict partition of unity).
    pub svf_background_weight: f64,
    /// Optional `BitmapMatter` texture lookup table keyed by `MatterId`.
    pub textures: BTreeMap<MatterId, BitmapTextureV9>,
    /// Enable 16×16 tile culling (always on in production; toggleable for parity tests).
    pub enable_tile_culling: bool,
}

impl RenderOptsV9 {
    pub fn new(width: u32, height: u32) -> Self {
        Self {
            width,
            height,
            origin_x: 0.0,
            origin_y: 0.0,
            px_per_unit: 100.0,
            r_unit_px: 4.0,
            background: [1.0, 1.0, 1.0, 1.0],
            extra_handles: Vec::new(),
            svf_background_weight: 0.0,
            textures: BTreeMap::new(),
            enable_tile_culling: true,
        }
    }

    #[inline]
    pub fn world_to_screen(&self, p: [f64; 2]) -> [f64; 2] {
        [
            (p[0] - self.origin_x) * self.px_per_unit,
            (p[1] - self.origin_y) * self.px_per_unit,
        ]
    }

    #[inline]
    pub fn screen_to_world(&self, p: [f64; 2]) -> [f64; 2] {
        [
            p[0] / self.px_per_unit + self.origin_x,
            p[1] / self.px_per_unit + self.origin_y,
        ]
    }
}

// ---------------------------------------------------------------------------
// Stage 1: 16-Step RK4 SE(2) SVF ODE Flow & WarpDAG Topological Evaluator
// ---------------------------------------------------------------------------

/// Evaluate autonomous `SE(2)` Stationary Velocity Field at world point `p`.
pub fn eval_svf_velocity(p: [f64; 2], field: &SvfField) -> [f64; 2] {
    if field.handles.is_empty() {
        return [0.0, 0.0];
    }
    let mut sum_w = field.background_weight.max(0.0);
    let mut vx = 0.0_f64;
    let mut vy = 0.0_f64;

    for h in &field.handles {
        let dx = p[0] - h.center[0];
        let dy = p[1] - h.center[1];
        let inv2s2 = 1.0 / (2.0 * h.sigma * h.sigma).max(1e-12);
        let w = h.weight_scale.max(0.0) * (-(dx * dx + dy * dy) * inv2s2).exp();
        // Rigid infinitesimal SE(2) generator around handle center + translation:
        // v_i(p) = omega_i * (p - c_i)^perp + t_i
        let rvx = -h.omega * dy + h.trans[0];
        let rvy = h.omega * dx + h.trans[1];
        vx += w * rvx;
        vy += w * rvy;
        sum_w += w;
    }

    let inv = 1.0 / (sum_w + 1e-12);
    [vx * inv, vy * inv]
}

/// Integrate autonomous `SE(2)` SVF ODE over `tau in [0, 1]` using exact 16-step classical RK4.
/// Pass `direction = 1.0` for forward warp, `-1.0` for inverse rest-pose lookup (e.g. `MatterTexture`).
pub fn se2_ode_flow_rk4(p0: [f64; 2], field: &SvfField, direction: f64) -> [f64; 2] {
    if field.handles.is_empty() {
        return p0;
    }
    let h = direction / (RK4_STEPS as f64);
    let mut p = p0;
    for _ in 0..RK4_STEPS {
        let k1 = eval_svf_velocity(p, field);
        let k2 = eval_svf_velocity([p[0] + 0.5 * h * k1[0], p[1] + 0.5 * h * k1[1]], field);
        let k3 = eval_svf_velocity([p[0] + 0.5 * h * k2[0], p[1] + 0.5 * h * k2[1]], field);
        let k4 = eval_svf_velocity([p[0] + h * k3[0], p[1] + h * k3[1]], field);
        p[0] += (h / 6.0) * (k1[0] + 2.0 * k2[0] + 2.0 * k3[0] + k4[0]);
        p[1] += (h / 6.0) * (k1[1] + 2.0 * k2[1] + 2.0 * k3[1] + k4[1]);
    }
    p
}

/// Disclosed bounded-error 32×32 displacement cache (RFC-002 §2) used when active handles > 16.
#[derive(Debug, Clone, PartialEq)]
pub struct WarpGridCache32 {
    pub min_world: [f64; 2],
    pub max_world: [f64; 2],
    /// `(WARP_GRID_RES + 1) * (WARP_GRID_RES + 1)` displacement vectors `warped - rest`.
    pub disp: Vec<[f64; 2]>,
}

impl WarpGridCache32 {
    pub fn bake(field: &SvfField, min_world: [f64; 2], max_world: [f64; 2], direction: f64) -> Self {
        let n = WARP_GRID_RES;
        let span_x = (max_world[0] - min_world[0]).max(1e-6);
        let span_y = (max_world[1] - min_world[1]).max(1e-6);
        let mut disp = Vec::with_capacity((n + 1) * (n + 1));
        for iy in 0..=n {
            let v = iy as f64 / n as f64;
            let wy = min_world[1] + v * span_y;
            for ix in 0..=n {
                let u = ix as f64 / n as f64;
                let wx = min_world[0] + u * span_x;
                let warped = se2_ode_flow_rk4([wx, wy], field, direction);
                disp.push([warped[0] - wx, warped[1] - wy]);
            }
        }
        Self { min_world, max_world, disp }
    }

    pub fn sample_warped(&self, p: [f64; 2]) -> [f64; 2] {
        let n = WARP_GRID_RES;
        let span_x = (self.max_world[0] - self.min_world[0]).max(1e-6);
        let span_y = (self.max_world[1] - self.min_world[1]).max(1e-6);
        let u = ((p[0] - self.min_world[0]) / span_x).clamp(0.0, 1.0);
        let v = ((p[1] - self.min_world[1]) / span_y).clamp(0.0, 1.0);
        let gx = u * n as f64;
        let gy = v * n as f64;
        let i0 = (gx.floor() as usize).min(n - 1);
        let j0 = (gy.floor() as usize).min(n - 1);
        let tx = gx - i0 as f64;
        let ty = gy - j0 as f64;
        let stride = n + 1;
        let d00 = self.disp[j0 * stride + i0];
        let d10 = self.disp[j0 * stride + i0 + 1];
        let d01 = self.disp[(j0 + 1) * stride + i0];
        let d11 = self.disp[(j0 + 1) * stride + i0 + 1];
        let dx = (1.0 - ty) * ((1.0 - tx) * d00[0] + tx * d10[0])
            + ty * ((1.0 - tx) * d01[0] + tx * d11[0]);
        let dy = (1.0 - ty) * ((1.0 - tx) * d00[1] + tx * d10[1])
            + ty * ((1.0 - tx) * d01[1] + tx * d11[1]);
        [p[0] + dx, p[1] + dy]
    }
}

/// Extract ordered `SvfHandle`s from `WorldState`'s acyclic `WarpDAG` and `Matter` modules.
pub fn evaluate_warp_dag(world: &WorldState, opts: &RenderOptsV9) -> Result<(Vec<MatterId>, SvfField), String> {
    let ranks_opt = if world.warp_rank.is_empty() {
        None
    } else {
        Some(&world.warp_rank)
    };
    let topo_order = validate_and_toposort_warp_dag(&world.warp_edges, ranks_opt)?;

    // Build deterministic ordered list of matters: topological WarpDAG matters first, then remaining by id
    let mut ordered_ids: Vec<MatterId> = topo_order.clone();
    let seen: BTreeSet<MatterId> = topo_order.iter().copied().collect();
    let mut extra_ids: Vec<MatterId> = world
        .matters
        .iter()
        .map(Matter::id)
        .filter(|id| !seen.contains(id))
        .collect();
    extra_ids.sort_unstable();
    ordered_ids.extend(extra_ids);

    let mut handles = Vec::new();
    for mid in &ordered_ids {
        if let Some(m) = world.matters.iter().find(|m| m.id() == *mid) {
            match m {
                Matter::SphereRig(s) => {
                    // Non-zero yaw/pitch/roll produces a smooth orbital SVF handle
                    if s.yaw != 0 || s.pitch != 0 || s.roll != 0 {
                        let tx = (s.yaw as f64) / SCALAR_UNIT * 0.25;
                        let ty = (s.pitch as f64) / SCALAR_UNIT * 0.25;
                        let omega = (s.roll as f64) / SCALAR_UNIT;
                        handles.push(SvfHandle::new([1.0, 1.0], 1.25, omega, [tx, ty]));
                    }
                }
                Matter::Skeleton(sk) => {
                    for (idx, &ang) in sk.joint_angles.iter().enumerate() {
                        if ang != 0 {
                            let rad = (ang as f64) / SCALAR_UNIT;
                            let sigma = sk
                                .bone_radii
                                .get(idx)
                                .copied()
                                .map(|r| ((r.max(50)) as f64) / SCALAR_UNIT)
                                .unwrap_or(0.5);
                            let cx = idx as f64 * 0.5;
                            handles.push(SvfHandle::new([cx, 0.0], sigma, rad, [0.0, 0.0]));
                        }
                    }
                }
                Matter::Stage3D(st) => {
                    if st.cam_x != 0 || st.cam_y != 0 {
                        handles.push(SvfHandle::new(
                            [0.0, 0.0],
                            4.0,
                            0.0,
                            [-(st.cam_x as f64) / SCALAR_UNIT, -(st.cam_y as f64) / SCALAR_UNIT],
                        ));
                    }
                }
                Matter::Timeline(_)
                | Matter::ActionTimeline(_)
                | Matter::FrameSelector(_)
                | Matter::Particle(_)
                | Matter::Bitmap(_)
                | Matter::PhysicsStep(_) => {}
            }
        }
    }
    handles.extend(opts.extra_handles.iter().copied());

    Ok((
        topo_order,
        SvfField {
            handles,
            background_weight: opts.svf_background_weight,
        },
    ))
}

// ---------------------------------------------------------------------------
// Stage 2: Rational Bézier SDF, Canal-Surface Clamp, Tile Culling & Faces
// ---------------------------------------------------------------------------

/// Evaluate quadratic rational Bézier point at `u in [0, 1]` with static `w > 0` (RFC-002 §3).
#[inline]
pub fn eval_rational_bezier(p0: [f64; 2], p1: [f64; 2], p2: [f64; 2], w: f64, u: f64) -> [f64; 2] {
    let om = 1.0 - u;
    let b0 = om * om;
    let b1 = 2.0 * om * u * w;
    let b2 = u * u;
    let denom = b0 + b1 + b2; // strictly > 0 because w > 0
    [
        (b0 * p0[0] + b1 * p1[0] + b2 * p2[0]) / denom,
        (b0 * p0[1] + b1 * p1[1] + b2 * p2[1]) / denom,
    ]
}

/// Evaluate quadratic rational scalar (e.g. log-radius `rho`) at `u in [0, 1]`.
#[inline]
pub fn eval_rational_scalar(v0: f64, v1: f64, v2: f64, w: f64, u: f64) -> f64 {
    let om = 1.0 - u;
    let b0 = om * om;
    let b1 = 2.0 * om * u * w;
    let b2 = u * u;
    let denom = b0 + b1 + b2;
    (b0 * v0 + b1 * v1 + b2 * v2) / denom
}

/// Screen-space bounding box `[min_x, min_y, max_x, max_y]`.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct ScreenBBox {
    pub min_x: f64,
    pub min_y: f64,
    pub max_x: f64,
    pub max_y: f64,
}

impl ScreenBBox {
    pub fn empty() -> Self {
        Self {
            min_x: f64::INFINITY,
            min_y: f64::INFINITY,
            max_x: f64::NEG_INFINITY,
            max_y: f64::NEG_INFINITY,
        }
    }

    pub fn expand_pt(&mut self, p: [f64; 2], pad: f64) {
        self.min_x = self.min_x.min(p[0] - pad);
        self.min_y = self.min_y.min(p[1] - pad);
        self.max_x = self.max_x.max(p[0] + pad);
        self.max_y = self.max_y.max(p[1] + pad);
    }

    pub fn union(&self, other: &Self) -> Self {
        Self {
            min_x: self.min_x.min(other.min_x),
            min_y: self.min_y.min(other.min_y),
            max_x: self.max_x.max(other.max_x),
            max_y: self.max_y.max(other.max_y),
        }
    }

    pub fn is_valid(&self) -> bool {
        self.min_x <= self.max_x && self.min_y <= self.max_y
    }
}

/// Pre-evaluated deformed rational edge in screen space (shared by strokes AND adjacent faces!).
#[derive(Debug, Clone)]
pub struct EvaluatedEdge {
    pub id: EdgeId,
    pub p0: [f64; 2],
    pub p1: [f64; 2],
    pub p2: [f64; 2],
    pub w: f64,
    pub rho0: f64,
    pub rho1: f64,
    pub rho2: f64,
    pub color_start: BilateralColor,
    pub color_end: BilateralColor,
    /// Fixed `CURVE_SUBDIV + 1` canonical sample points (`v_start -> v_end`) shared identically by adjacent faces.
    pub samples: Vec<[f64; 2]>,
    pub radii_px: Vec<f64>,
    pub bbox: ScreenBBox,
}

/// Pre-evaluated closed `Face` with canonical shared-edge boundary polyline and MVC bilateral colors.
#[derive(Debug, Clone)]
pub struct EvaluatedFace {
    pub id: FaceId,
    pub fill: FillStyle,
    /// Closed boundary polygon in screen space built exclusively from canonical `EvaluatedEdge::samples`.
    pub boundary_pts: Vec<[f64; 2]>,
    /// Interior-side RGBA color at each boundary sample for MVC Laplace harmonic diffusion.
    pub boundary_colors: Vec<[f64; 4]>,
    /// Boundary softness in pixels at each boundary sample.
    pub boundary_softness: Vec<f64>,
    /// Rest-pose bounding box in world units (for `MatterTexture` UV mapping).
    pub rest_bbox: ScreenBBox,
    pub screen_bbox: ScreenBBox,
}

/// Complete Stage 1 + Stage 2 evaluated complex ready for tiled rasterization.
#[derive(Debug, Clone)]
pub struct EvaluatedComplex {
    pub edges: Vec<EvaluatedEdge>,
    pub edge_index: BTreeMap<EdgeId, usize>,
    pub faces: Vec<EvaluatedFace>,
    pub face_index: BTreeMap<FaceId, usize>,
    pub svf_field: SvfField,
    pub used_grid_cache: bool,
    pub grid_cache_inv: Option<WarpGridCache32>,
}

/// Capsule SDF sample result on a rational Bézier edge.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct CapsuleSdfHit {
    /// Signed distance to capsule boundary (`< 0` inside stroke).
    pub dist: f64,
    /// Closest curve parameter `u* in [0, 1]`.
    pub u_star: f64,
    /// Signed transverse ratio `d_signed / r(u*)`.
    pub v_ratio: f64,
    /// True when `|dr/ds| >= 1` triggered canal-surface endpoint-disk convex-hull clamping.
    pub canal_clamped: bool,
}

/// Evaluate quadratic rational Bézier capsule SDF with canal-surface `|dr/ds| < 1` envelope guard (RFC-002 §3).
pub fn eval_edge_capsule_sdf(p: [f64; 2], edge: &EvaluatedEdge) -> CapsuleSdfHit {
    let mut best_dist = f64::INFINITY;
    let mut best_u = 0.0_f64;
    let mut best_v = 0.0_f64;
    let mut canal_clamped = false;

    for i in 0..CURVE_SUBDIV {
        let a = edge.samples[i];
        let b = edge.samples[i + 1];
        let ra = edge.radii_px[i];
        let rb = edge.radii_px[i + 1];
        let bax = b[0] - a[0];
        let bay = b[1] - a[1];
        let seg_len_sq = bax * bax + bay * bay;
        let seg_len = seg_len_sq.sqrt();
        let pax = p[0] - a[0];
        let pay = p[1] - a[1];

        let h = if seg_len_sq > 1e-12 {
            ((pax * bax + pay * bay) / seg_len_sq).clamp(0.0, 1.0)
        } else {
            0.0
        };
        let u_local = (i as f64 + h) / (CURVE_SUBDIV as f64);
        let qx = a[0] + bax * h;
        let qy = a[1] + bay * h;
        let dx = p[0] - qx;
        let dy = p[1] - qy;
        let center_dist = (dx * dx + dy * dy).sqrt();
        let r_interp = ra + (rb - ra) * h;

        // Check canal-surface envelope validity |dr/ds| < 1 (RFC-002 §3)
        let dr_ds = if seg_len > 1e-6 { (rb - ra).abs() / seg_len } else { 0.0 };
        let (d_seg, was_clamped) = if dr_ds >= 1.0 {
            // Clamp cleanly to convex hull of endpoint disks without cusp artifacts
            let da = (pax * pax + pay * pay).sqrt() - ra;
            let db = ((p[0] - b[0]).powi(2) + (p[1] - b[1]).powi(2)).sqrt() - rb;
            (da.min(db), true)
        } else {
            (center_dist - r_interp, false)
        };

        if d_seg < best_dist {
            best_dist = d_seg;
            best_u = u_local;
            // Signed side via 2D cross product (tangent × (p - q))
            let cross = bax * dy - bay * dx;
            let sign = if cross >= 0.0 { 1.0 } else { -1.0 };
            best_v = (sign * center_dist) / r_interp.max(1e-6);
            canal_clamped = was_clamped;
        }
    }

    CapsuleSdfHit {
        dist: best_dist,
        u_star: best_u,
        v_ratio: best_v,
        canal_clamped,
    }
}

/// Exact canonical point-in-polygon winding test with strict half-open edge tie-breaking.
/// Because adjacent faces share the EXACT same canonical vertex sequence in opposite directions,
/// any sample point on a shared seam belongs to strictly ONE face (zero-gap partition!).
#[inline]
pub fn point_in_face_exact(px: f64, py: f64, poly: &[[f64; 2]]) -> bool {
    let n = poly.len();
    if n < 3 {
        return false;
    }
    let mut winding: i32 = 0;
    for i in 0..n {
        let a = poly[i];
        let b = poly[(i + 1) % n];
        if a[1] <= py {
            if b[1] > py {
                // Upward crossing: strictly left of directed edge a -> b
                let cross = (b[0] - a[0]) * (py - a[1]) - (px - a[0]) * (b[1] - a[1]);
                if cross > 0.0 {
                    winding += 1;
                }
            }
        } else if b[1] <= py {
            // Downward crossing: right of directed edge a -> b (tie goes to upward half-open side!)
            let cross = (b[0] - a[0]) * (py - a[1]) - (px - a[0]) * (b[1] - a[1]);
            if cross <= 0.0 {
                winding -= 1;
            }
        }
    }
    winding != 0
}

/// 4×4 deterministic subpixel coverage of a closed `Face` at pixel `(px_x, px_y)`.
pub fn eval_face_coverage_4x4(px_x: u32, px_y: u32, face: &EvaluatedFace) -> f64 {
    let fx = px_x as f64;
    let fy = px_y as f64;
    if fx + 1.0 < face.screen_bbox.min_x
        || fx > face.screen_bbox.max_x
        || fy + 1.0 < face.screen_bbox.min_y
        || fy > face.screen_bbox.max_y
    {
        return 0.0;
    }
    let mut hits = 0u32;
    for sy in 0..AA_GRID {
        let py = fy + (sy as f64 + 0.5) / (AA_GRID as f64);
        for sx in 0..AA_GRID {
            let px = fx + (sx as f64 + 0.5) / (AA_GRID as f64);
            if point_in_face_exact(px, py, &face.boundary_pts) {
                hits += 1;
            }
        }
    }
    (hits as f64) / ((AA_GRID * AA_GRID) as f64)
}

/// Evaluate Mean Value Coordinates (MVC) harmonic boundary-value color interpolation
/// (`ΔC = 0`) inside a closed `Face` for bilateral Diffusion Curves (RFC-002 §4.3).
pub fn eval_mvc_diffusion_color(p: [f64; 2], face: &EvaluatedFace) -> [f64; 4] {
    let n = face.boundary_pts.len();
    if n == 0 {
        return [0.0, 0.0, 0.0, 0.0];
    }
    let mut w_sum = 0.0_f64;
    let mut acc = [0.0_f64; 4];

    for i in 0..n {
        let prev = face.boundary_pts[(i + n - 1) % n];
        let curr = face.boundary_pts[i];
        let next = face.boundary_pts[(i + 1) % n];

        let dpx = prev[0] - p[0];
        let dpy = prev[1] - p[1];
        let dcx = curr[0] - p[0];
        let dcy = curr[1] - p[1];
        let dnx = next[0] - p[0];
        let dny = next[1] - p[1];

        let r_curr = (dcx * dcx + dcy * dcy).sqrt();
        if r_curr < 1e-6 {
            return face.boundary_colors[i];
        }

        let ang1 = (dpx * dcy - dpy * dcx).atan2(dpx * dcx + dpy * dcy);
        let ang2 = (dcx * dny - dcy * dnx).atan2(dcx * dnx + dcy * dny);
        // Clamp half-angles away from ±π/2 to prevent tan overflow on degenerate spikes
        let h1 = (ang1.abs() * 0.5).min(1.55);
        let h2 = (ang2.abs() * 0.5).min(1.55);
        let w = (h1.tan() + h2.tan()) / r_curr;
        let col = face.boundary_colors[i];
        for ch in 0..4 {
            acc[ch] += w * col[ch];
        }
        w_sum += w;
    }

    if w_sum <= 1e-12 {
        return face.boundary_colors[0];
    }
    let inv = 1.0 / w_sum;
    [
        (acc[0] * inv).clamp(0.0, 1.0),
        (acc[1] * inv).clamp(0.0, 1.0),
        (acc[2] * inv).clamp(0.0, 1.0),
        (acc[3] * inv).clamp(0.0, 1.0),
    ]
}

/// Evaluate all vertices, rational edges, and closed faces after Stage 1 RK4 SVF `WarpDAG`.
pub fn evaluate_complex(
    world: &WorldState,
    opts: &RenderOptsV9,
) -> Result<EvaluatedComplex, String> {
    let (_topo_order, svf_field) = evaluate_warp_dag(world, opts)?;

    // Compute world bounds for optional bounded-error 32×32 grid cache (>16 handles)
    let mut min_w = [f64::INFINITY, f64::INFINITY];
    let mut max_w = [f64::NEG_INFINITY, f64::NEG_INFINITY];
    for v in &world.complex.vertices {
        let wx = v.x as f64 / SCALAR_UNIT;
        let wy = v.y as f64 / SCALAR_UNIT;
        min_w[0] = min_w[0].min(wx - 1.0);
        min_w[1] = min_w[1].min(wy - 1.0);
        max_w[0] = max_w[0].max(wx + 1.0);
        max_w[1] = max_w[1].max(wy + 1.0);
    }
    if !min_w[0].is_finite() {
        min_w = [0.0, 0.0];
        max_w = [1.0, 1.0];
    }

    let used_grid_cache = svf_field.handles.len() > MAX_DIRECT_SVF_HANDLES;
    let grid_fwd = if used_grid_cache {
        Some(WarpGridCache32::bake(&svf_field, min_w, max_w, 1.0))
    } else {
        None
    };
    let grid_inv = if used_grid_cache {
        Some(WarpGridCache32::bake(&svf_field, min_w, max_w, -1.0))
    } else {
        None
    };

    let warp_pt = |p: [f64; 2]| -> [f64; 2] {
        if let Some(ref g) = grid_fwd {
            g.sample_warped(p)
        } else {
            se2_ode_flow_rk4(p, &svf_field, 1.0)
        }
    };

    // Map rest and warped vertex positions
    let mut v_rest: BTreeMap<VertexId, ([f64; 2], f64)> = BTreeMap::new();
    let mut v_screen: BTreeMap<VertexId, ([f64; 2], f64)> = BTreeMap::new();
    for v in &world.complex.vertices {
        let rest = [v.x as f64 / SCALAR_UNIT, v.y as f64 / SCALAR_UNIT];
        let rho = v.rho as f64 / SCALAR_UNIT;
        let warped = warp_pt(rest);
        v_rest.insert(v.id, (rest, rho));
        v_screen.insert(v.id, (opts.world_to_screen(warped), rho));
    }

    let mut edges = Vec::with_capacity(world.complex.edges.len());
    let mut edge_index = BTreeMap::new();
    for (idx, e) in world.complex.edges.iter().enumerate() {
        let (p0, rho0) = v_screen
            .get(&e.v_start)
            .copied()
            .ok_or_else(|| format!("missing vertex {} for edge {}", e.v_start, e.id))?;
        let (p2, rho2) = v_screen
            .get(&e.v_end)
            .copied()
            .ok_or_else(|| format!("missing vertex {} for edge {}", e.v_end, e.id))?;
        let ctrl_rest = [e.ctrl_x as f64 / SCALAR_UNIT, e.ctrl_y as f64 / SCALAR_UNIT];
        let p1 = opts.world_to_screen(warp_pt(ctrl_rest));
        let rho1 = e.ctrl_rho as f64 / SCALAR_UNIT;
        let w = e.pos_weight.value();

        let mut samples = Vec::with_capacity(CURVE_SUBDIV + 1);
        let mut radii_px = Vec::with_capacity(CURVE_SUBDIV + 1);
        let mut bbox = ScreenBBox::empty();
        for s in 0..=CURVE_SUBDIV {
            let u = s as f64 / CURVE_SUBDIV as f64;
            let pt = eval_rational_bezier(p0, p1, p2, w, u);
            let rho = eval_rational_scalar(rho0, rho1, rho2, w, u);
            let rad = (opts.r_unit_px * rho.exp()).clamp(0.5, 256.0);
            bbox.expand_pt(pt, rad + 2.0);
            samples.push(pt);
            radii_px.push(rad);
        }

        edge_index.insert(e.id, idx);
        edges.push(EvaluatedEdge {
            id: e.id,
            p0,
            p1,
            p2,
            w,
            rho0,
            rho1,
            rho2,
            color_start: e.color_start.clone(),
            color_end: e.color_end.clone(),
            samples,
            radii_px,
            bbox,
        });
    }

    let mut faces = Vec::with_capacity(world.complex.faces.len());
    let mut face_index = BTreeMap::new();
    for (idx, f) in world.complex.faces.iter().enumerate() {
        let mut boundary_pts = Vec::with_capacity(f.half_edges.len() * CURVE_SUBDIV);
        let mut boundary_colors = Vec::with_capacity(f.half_edges.len() * CURVE_SUBDIV);
        let mut boundary_softness = Vec::with_capacity(f.half_edges.len() * CURVE_SUBDIV);
        let mut screen_bbox = ScreenBBox::empty();
        let mut rest_bbox = ScreenBBox::empty();

        for he in &f.half_edges {
            let e_idx = *edge_index
                .get(&he.edge)
                .ok_or_else(|| format!("face {} references missing edge {}", f.id, he.edge))?;
            let eval_e = &edges[e_idx];
            let raw_e = &world.complex.edges[e_idx];
            if let Some((r0, _)) = v_rest.get(&raw_e.v_start) {
                rest_bbox.expand_pt(*r0, 0.0);
            }
            if let Some((r2, _)) = v_rest.get(&raw_e.v_end) {
                rest_bbox.expand_pt(*r2, 0.0);
            }
            rest_bbox.expand_pt([raw_e.ctrl_x as f64 / SCALAR_UNIT, raw_e.ctrl_y as f64 / SCALAR_UNIT], 0.0);

            // Emit CURVE_SUBDIV points per half-edge (omitting duplicate closing endpoint)
            for step in 0..CURVE_SUBDIV {
                let sample_idx = if he.forward { step } else { CURVE_SUBDIV - step };
                let u = sample_idx as f64 / CURVE_SUBDIV as f64;
                let pt = eval_e.samples[sample_idx];
                let bc = eval_e.color_start.lerp(&eval_e.color_end, u);
                // Forward half-edge uses left color; reverse half-edge uses right color (bilateral!)
                let col = if he.forward { bc.left } else { bc.right };
                boundary_pts.push(pt);
                boundary_colors.push(col);
                boundary_softness.push(bc.softness);
                screen_bbox.expand_pt(pt, 2.0 + bc.softness);
            }
        }

        face_index.insert(f.id, idx);
        faces.push(EvaluatedFace {
            id: f.id,
            fill: f.fill.clone(),
            boundary_pts,
            boundary_colors,
            boundary_softness,
            rest_bbox,
            screen_bbox,
        });
    }

    Ok(EvaluatedComplex {
        edges,
        edge_index,
        faces,
        face_index,
        svf_field,
        used_grid_cache,
        grid_cache_inv: grid_inv,
    })
}

/// 16×16 screen-space tile-culling acceleration grid (RFC-002 §1).
#[derive(Debug, Clone)]
pub struct TileGrid16 {
    pub tiles_x: u32,
    pub tiles_y: u32,
    pub tile_edges: Vec<Vec<usize>>,
    pub tile_faces: Vec<Vec<usize>>,
}

impl TileGrid16 {
    pub fn build(width: u32, height: u32, eval: &EvaluatedComplex) -> Self {
        let tiles_x = width.div_ceil(CULL_TILE_SIZE).max(1);
        let tiles_y = height.div_ceil(CULL_TILE_SIZE).max(1);
        let count = (tiles_x * tiles_y) as usize;
        let mut tile_edges = vec![Vec::new(); count];
        let mut tile_faces = vec![Vec::new(); count];

        for (ei, e) in eval.edges.iter().enumerate() {
            if !e.bbox.is_valid() {
                continue;
            }
            let tx0 = ((e.bbox.min_x.floor().max(0.0) as u32) / CULL_TILE_SIZE).min(tiles_x - 1);
            let ty0 = ((e.bbox.min_y.floor().max(0.0) as u32) / CULL_TILE_SIZE).min(tiles_y - 1);
            let tx1 = ((e.bbox.max_x.ceil().max(0.0) as u32) / CULL_TILE_SIZE).min(tiles_x - 1);
            let ty1 = ((e.bbox.max_y.ceil().max(0.0) as u32) / CULL_TILE_SIZE).min(tiles_y - 1);
            for ty in ty0..=ty1 {
                for tx in tx0..=tx1 {
                    tile_edges[(ty * tiles_x + tx) as usize].push(ei);
                }
            }
        }

        for (fi, f) in eval.faces.iter().enumerate() {
            if !f.screen_bbox.is_valid() {
                continue;
            }
            let tx0 = ((f.screen_bbox.min_x.floor().max(0.0) as u32) / CULL_TILE_SIZE).min(tiles_x - 1);
            let ty0 = ((f.screen_bbox.min_y.floor().max(0.0) as u32) / CULL_TILE_SIZE).min(tiles_y - 1);
            let tx1 = ((f.screen_bbox.max_x.ceil().max(0.0) as u32) / CULL_TILE_SIZE).min(tiles_x - 1);
            let ty1 = ((f.screen_bbox.max_y.ceil().max(0.0) as u32) / CULL_TILE_SIZE).min(tiles_y - 1);
            for ty in ty0..=ty1 {
                for tx in tx0..=tx1 {
                    tile_faces[(ty * tiles_x + tx) as usize].push(fi);
                }
            }
        }

        Self {
            tiles_x,
            tiles_y,
            tile_edges,
            tile_faces,
        }
    }

    #[inline]
    pub fn tile_index(&self, x: u32, y: u32) -> usize {
        let tx = (x / CULL_TILE_SIZE).min(self.tiles_x - 1);
        let ty = (y / CULL_TILE_SIZE).min(self.tiles_y - 1);
        (ty * self.tiles_x + tx) as usize
    }
}

// ---------------------------------------------------------------------------
// Stage 3: SceneTree Pre-Order Compositing, Orthogonal clipFace & 4-State BlendMode
// ---------------------------------------------------------------------------

#[inline]
pub fn premul_rgba(c: [f64; 4]) -> [f64; 4] {
    let a = c[3].clamp(0.0, 1.0);
    [c[0].clamp(0.0, 1.0) * a, c[1].clamp(0.0, 1.0) * a, c[2].clamp(0.0, 1.0) * a, a]
}

/// Exact RFC-002 §5 minimal 4-state `BlendMode` in linear premultiplied RGBA:
/// - `Normal`:   `S*alpha + D*(1 - Sa*alpha)`
/// - `Multiply`: `(S*D)*alpha + S*alpha*(1 - Da) + D*(1 - Sa*alpha)`
/// - `Screen`:   `(S + D - S*D)*alpha + D*(1 - alpha)`
/// - `Add`:      `min(1, S*alpha + D)`
#[inline]
pub fn blend_premul(src: [f64; 4], dst: [f64; 4], alpha: f64, mode: BlendMode) -> [f64; 4] {
    let a = alpha.clamp(0.0, 1.0);
    if a <= 0.0 || (src[0] == 0.0 && src[1] == 0.0 && src[2] == 0.0 && src[3] == 0.0) {
        return dst;
    }
    let sa = src[3] * a;
    let da = dst[3];
    match mode {
        BlendMode::Normal => {
            let inv = 1.0 - sa;
            [
                (src[0] * a + dst[0] * inv).clamp(0.0, 1.0),
                (src[1] * a + dst[1] * inv).clamp(0.0, 1.0),
                (src[2] * a + dst[2] * inv).clamp(0.0, 1.0),
                (sa + da * inv).clamp(0.0, 1.0),
            ]
        }
        BlendMode::Multiply => {
            let inv_sa = 1.0 - sa;
            let inv_da = 1.0 - da;
            [
                ((src[0] * dst[0]) * a + src[0] * a * inv_da + dst[0] * inv_sa).clamp(0.0, 1.0),
                ((src[1] * dst[1]) * a + src[1] * a * inv_da + dst[1] * inv_sa).clamp(0.0, 1.0),
                ((src[2] * dst[2]) * a + src[2] * a * inv_da + dst[2] * inv_sa).clamp(0.0, 1.0),
                (sa + da * inv_sa).clamp(0.0, 1.0),
            ]
        }
        BlendMode::Screen => {
            let oma = 1.0 - a;
            [
                ((src[0] + dst[0] - src[0] * dst[0]) * a + dst[0] * oma).clamp(0.0, 1.0),
                ((src[1] + dst[1] - src[1] * dst[1]) * a + dst[1] * oma).clamp(0.0, 1.0),
                ((src[2] + dst[2] - src[2] * dst[2]) * a + dst[2] * oma).clamp(0.0, 1.0),
                ((src[3] + da - src[3] * da) * a + da * oma).clamp(0.0, 1.0),
            ]
        }
        BlendMode::Add => [
            (src[0] * a + dst[0]).min(1.0).max(0.0),
            (src[1] * a + dst[1]).min(1.0).max(0.0),
            (src[2] * a + dst[2]).min(1.0).max(0.0),
            (sa + da).min(1.0).max(0.0),
        ],
    }
}

fn shade_face_at(
    px: f64,
    py: f64,
    face: &EvaluatedFace,
    eval: &EvaluatedComplex,
    opts: &RenderOptsV9,
) -> [f64; 4] {
    match face.fill {
        FillStyle::Solid(rgba) => premul_rgba(rgba),
        FillStyle::DiffusionHarmonic => premul_rgba(eval_mvc_diffusion_color([px, py], face)),
        FillStyle::MatterTexture(mid) => {
            if let Some(tex) = opts.textures.get(&mid) {
                let w_pt = opts.screen_to_world([px, py]);
                // Inverse RK4 flow maps deformed screen coordinate back to rest-pose UV
                let rest_pt = if let Some(ref g) = eval.grid_cache_inv {
                    g.sample_warped(w_pt)
                } else {
                    se2_ode_flow_rk4(w_pt, &eval.svf_field, -1.0)
                };
                let span_x = (face.rest_bbox.max_x - face.rest_bbox.min_x).max(1e-6);
                let span_y = (face.rest_bbox.max_y - face.rest_bbox.min_y).max(1e-6);
                let u = (rest_pt[0] - face.rest_bbox.min_x) / span_x;
                let v = (rest_pt[1] - face.rest_bbox.min_y) / span_y;
                premul_rgba(tex.sample_nearest_bilinear(u, v))
            } else {
                [0.0, 0.0, 0.0, 0.0]
            }
        }
    }
}

/// Evaluate a `DrawPayload` at pixel `(x, y)` returning linear premultiplied RGBA.
/// For `DrawPayload::Faces`, evaluates the 4×4 subpixel partition simultaneously across all listed
/// faces so shared-edge boundaries sum to 1.0 with **0.0% background bleed** (RFC-002 §4.1)!
fn eval_payload_at_pixel(
    x: u32,
    y: u32,
    payload: &DrawPayload,
    eval: &EvaluatedComplex,
    tile_edges: Option<&[usize]>,
    tile_faces: Option<&[usize]>,
    opts: &RenderOptsV9,
) -> [f64; 4] {
    let cx = x as f64 + 0.5;
    let cy = y as f64 + 0.5;

    match payload {
        DrawPayload::Empty | DrawPayload::MatterVisual(_) => [0.0, 0.0, 0.0, 0.0],
        DrawPayload::Faces(face_ids) => {
            // Collect active face indices that intersect this pixel's bbox (and tile if culled)
            let mut active: Vec<usize> = Vec::new();
            for &fid in face_ids {
                if let Some(&fi) = eval.face_index.get(&fid) {
                    if let Some(tf) = tile_faces {
                        if !tf.contains(&fi) {
                            continue;
                        }
                    }
                    let f = &eval.faces[fi];
                    if (x as f64) + 1.0 >= f.screen_bbox.min_x
                        && (x as f64) <= f.screen_bbox.max_x
                        && (y as f64) + 1.0 >= f.screen_bbox.min_y
                        && (y as f64) <= f.screen_bbox.max_y
                    {
                        active.push(fi);
                    }
                }
            }
            if active.is_empty() {
                return [0.0, 0.0, 0.0, 0.0];
            }

            // Subpixel-exact partition: for each 4×4 subsample, find topmost covering face.
            // Adjacent faces sharing an edge partition the subsamples cleanly with zero bleed!
            let mut acc = [0.0_f64; 4];
            let mut shaded_cache: Vec<Option<[f64; 4]>> = vec![None; active.len()];
            for sy in 0..AA_GRID {
                let py = y as f64 + (sy as f64 + 0.5) / (AA_GRID as f64);
                for sx in 0..AA_GRID {
                    let px = x as f64 + (sx as f64 + 0.5) / (AA_GRID as f64);
                    // Traverse back-to-front in listed order: last covering face wins this subsample
                    let mut winner: Option<usize> = None;
                    for (local_i, &fi) in active.iter().enumerate() {
                        if point_in_face_exact(px, py, &eval.faces[fi].boundary_pts) {
                            winner = Some(local_i);
                        }
                    }
                    if let Some(w_local) = winner {
                        let col = match shaded_cache[w_local] {
                            Some(c) => c,
                            None => {
                                let c = shade_face_at(cx, cy, &eval.faces[active[w_local]], eval, opts);
                                shaded_cache[w_local] = Some(c);
                                c
                            }
                        };
                        for ch in 0..4 {
                            acc[ch] += col[ch];
                        }
                    }
                }
            }
            let inv = 1.0 / ((AA_GRID * AA_GRID) as f64);
            [acc[0] * inv, acc[1] * inv, acc[2] * inv, acc[3] * inv]
        }
        DrawPayload::Edges(edge_ids) => {
            // Single-pass smooth gradient brushstrokes (`left == right`) or bilateral ribbon edges
            let mut out = [0.0_f64; 4];
            for &eid in edge_ids {
                let ei = match eval.edge_index.get(&eid) {
                    Some(&i) => i,
                    None => continue,
                };
                if let Some(te) = tile_edges {
                    if !te.contains(&ei) {
                        continue;
                    }
                }
                let e = &eval.edges[ei];
                if cx < e.bbox.min_x || cx > e.bbox.max_x || cy < e.bbox.min_y || cy > e.bbox.max_y {
                    continue;
                }
                let hit = eval_edge_capsule_sdf([cx, cy], e);
                // Smooth 1px anti-aliased coverage
                let cov = (0.5 - hit.dist).clamp(0.0, 1.0);
                if cov <= 0.0 {
                    continue;
                }
                let bc = e.color_start.lerp(&e.color_end, hit.u_star);
                let col_raw = if bc.left == bc.right {
                    // Single-pass gradient stroke (`left == right`, RFC-002 §4.2)
                    bc.left
                } else {
                    // Bilateral edge transition controlled by `softness`
                    let soft = bc.softness.max(0.5);
                    let t = ((hit.v_ratio * 0.5 / (soft / 4.0).max(0.25)) + 0.5).clamp(0.0, 1.0);
                    let mut c = [0.0; 4];
                    for ch in 0..4 {
                        c[ch] = bc.right[ch] * (1.0 - t) + bc.left[ch] * t;
                    }
                    c
                };
                let src = premul_rgba(col_raw);
                out = blend_premul(src, out, cov, BlendMode::Normal);
            }
            out
        }
    }
}

fn composite_scene_node(
    x: u32,
    y: u32,
    node: &SceneNode,
    parent_clip: f64,
    dst: &mut [f64; 4],
    eval: &EvaluatedComplex,
    tile_edges: Option<&[usize]>,
    tile_faces: Option<&[usize]>,
    opts: &RenderOptsV9,
) {
    if !node.visible || node.opacity == 0 || parent_clip <= 0.0 {
        return;
    }

    // Orthogonal clipFace mask evaluated strictly from target closed Face interior (RFC-002 §5)
    let local_clip = match node.clip_face {
        None => 1.0,
        Some(fid) => match eval.face_index.get(&fid) {
            Some(&fi) => eval_face_coverage_4x4(x, y, &eval.faces[fi]),
            None => 0.0,
        },
    };
    let eff_clip = parent_clip * local_clip;
    if eff_clip <= 0.0 {
        return;
    }

    let node_alpha = (node.opacity as f64 / 1000.0) * eff_clip;
    let payload_col = eval_payload_at_pixel(x, y, &node.payload, eval, tile_edges, tile_faces, opts);
    *dst = blend_premul(payload_col, *dst, node_alpha, node.blend);

    for child in &node.children {
        composite_scene_node(x, y, child, eff_clip, dst, eval, tile_edges, tile_faces, opts);
    }
}

#[inline]
fn linear_to_u8(v: f64) -> u8 {
    (v.clamp(0.0, 1.0) * 255.0 + 0.5).floor() as u8
}

/// Render a pixel rectangle `[x0..x1, y0..y1)` into `img` using the deterministic CPU oracle.
fn rasterize_rect(
    img: &mut ImageV9,
    x0: u32,
    y0: u32,
    x1: u32,
    y1: u32,
    world: &WorldState,
    eval: &EvaluatedComplex,
    grid: Option<&TileGrid16>,
    opts: &RenderOptsV9,
) {
    let bg = premul_rgba(opts.background);
    for y in y0..y1 {
        for x in x0..x1 {
            let (te, tf) = match grid {
                Some(g) => {
                    let ti = g.tile_index(x, y);
                    (Some(g.tile_edges[ti].as_slice()), Some(g.tile_faces[ti].as_slice()))
                }
                None => (None, None),
            };
            let mut color = bg;
            composite_scene_node(x, y, &world.scene, 1.0, &mut color, eval, te, tf, opts);
            img.set_pixel(
                x,
                y,
                [
                    linear_to_u8(color[0]),
                    linear_to_u8(color[1]),
                    linear_to_u8(color[2]),
                    linear_to_u8(color[3]),
                ],
            );
        }
    }
}

/// Full-frame deterministic CPU oracle render of a v9.0 `WorldState`.
pub fn render_world_cpu(world: &WorldState, opts: &RenderOptsV9) -> Result<ImageV9, String> {
    world.validate_well_formed()?;
    let eval = evaluate_complex(world, opts)?;
    let grid = if opts.enable_tile_culling {
        Some(TileGrid16::build(opts.width, opts.height, &eval))
    } else {
        None
    };
    let mut img = ImageV9::new_filled(opts.width, opts.height, [0, 0, 0, 0]);
    rasterize_rect(&mut img, 0, 0, opts.width, opts.height, world, &eval, grid.as_ref(), opts);
    Ok(img)
}

// ---------------------------------------------------------------------------
// Clean-Room 64×32 Incremental Damage Rendering (RFC-002 §5 & architecture.md §2)
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DamageRenderStats {
    pub total_tiles: usize,
    pub dirty_tiles: usize,
    pub full_redraw: bool,
}

/// Clean-room 64×32 damage-tile tracker producing output **100% byte-identical**
/// to `render_world_cpu`, while performing **0% work on idle frames**.
#[derive(Debug, Clone)]
pub struct DamageRenderer64x32 {
    framebuffer: Option<ImageV9>,
    prev_world: Option<WorldState>,
    prev_opts: Option<RenderOptsV9>,
    prev_edge_bboxes: BTreeMap<EdgeId, ScreenBBox>,
    prev_face_bboxes: BTreeMap<FaceId, ScreenBBox>,
}

impl Default for DamageRenderer64x32 {
    fn default() -> Self {
        Self::new()
    }
}

impl DamageRenderer64x32 {
    pub fn new() -> Self {
        Self {
            framebuffer: None,
            prev_world: None,
            prev_opts: None,
            prev_edge_bboxes: BTreeMap::new(),
            prev_face_bboxes: BTreeMap::new(),
        }
    }

    pub fn render_damaged(
        &mut self,
        world: &WorldState,
        opts: &RenderOptsV9,
    ) -> Result<(ImageV9, DamageRenderStats), String> {
        world.validate_well_formed()?;
        let tiles_x = opts.width.div_ceil(DAMAGE_TILE_W).max(1);
        let tiles_y = opts.height.div_ceil(DAMAGE_TILE_H).max(1);
        let total_tiles = (tiles_x * tiles_y) as usize;

        // Fast idle check: identical world + identical render options => 0% work!
        if let (Some(ref fb), Some(ref pw), Some(ref po)) = (&self.framebuffer, &self.prev_world, &self.prev_opts) {
            if pw == world && po == opts {
                return Ok((
                    fb.clone(),
                    DamageRenderStats {
                        total_tiles,
                        dirty_tiles: 0,
                        full_redraw: false,
                    },
                ));
            }
        }

        let eval = evaluate_complex(world, opts)?;
        let grid = if opts.enable_tile_culling {
            Some(TileGrid16::build(opts.width, opts.height, &eval))
        } else {
            None
        };

        let cur_edge_bboxes: BTreeMap<EdgeId, ScreenBBox> = eval.edges.iter().map(|e| (e.id, e.bbox)).collect();
        let cur_face_bboxes: BTreeMap<FaceId, ScreenBBox> =
            eval.faces.iter().map(|f| (f.id, f.screen_bbox)).collect();

        // Check whether a full redraw is required (first frame or global viewport/warp/background change)
        let need_full = match (&self.framebuffer, &self.prev_world, &self.prev_opts) {
            (Some(fb), Some(pw), Some(po)) => {
                fb.width != opts.width
                    || fb.height != opts.height
                    || po != opts
                    || pw.matters != world.matters
                    || pw.warp_edges != world.warp_edges
                    || pw.scene != world.scene
            }
            _ => true,
        };

        if need_full {
            let mut img = ImageV9::new_filled(opts.width, opts.height, [0, 0, 0, 0]);
            rasterize_rect(&mut img, 0, 0, opts.width, opts.height, world, &eval, grid.as_ref(), opts);
            self.framebuffer = Some(img.clone());
            self.prev_world = Some(world.clone());
            self.prev_opts = Some(opts.clone());
            self.prev_edge_bboxes = cur_edge_bboxes;
            self.prev_face_bboxes = cur_face_bboxes;
            return Ok((
                img,
                DamageRenderStats {
                    total_tiles,
                    dirty_tiles: total_tiles,
                    full_redraw: true,
                },
            ));
        }

        // Compute dirty bounding boxes strictly from changed vertices, edges, and faces
        let pw = self.prev_world.as_ref().unwrap();
        let mut changed_verts: BTreeSet<VertexId> = BTreeSet::new();
        for v in &world.complex.vertices {
            if pw.complex.find_vertex(v.id) != Some(v) {
                changed_verts.insert(v.id);
            }
        }
        for v in &pw.complex.vertices {
            if world.complex.find_vertex(v.id).is_none() {
                changed_verts.insert(v.id);
            }
        }

        let mut dirty_boxes: Vec<ScreenBBox> = Vec::new();
        let mut changed_edges: BTreeSet<EdgeId> = BTreeSet::new();
        for e in &world.complex.edges {
            let prev_e = pw.complex.find_edge(e.id);
            if prev_e != Some(e)
                || changed_verts.contains(&e.v_start)
                || changed_verts.contains(&e.v_end)
            {
                changed_edges.insert(e.id);
                if let Some(&b) = cur_edge_bboxes.get(&e.id) {
                    dirty_boxes.push(b);
                }
                if let Some(&b) = self.prev_edge_bboxes.get(&e.id) {
                    dirty_boxes.push(b);
                }
            }
        }
        for e in &pw.complex.edges {
            if world.complex.find_edge(e.id).is_none() {
                changed_edges.insert(e.id);
                if let Some(&b) = self.prev_edge_bboxes.get(&e.id) {
                    dirty_boxes.push(b);
                }
            }
        }
        for f in &world.complex.faces {
            let prev_f = pw.complex.find_face(f.id);
            if prev_f != Some(f) || f.half_edges.iter().any(|he| changed_edges.contains(&he.edge)) {
                if let Some(&b) = cur_face_bboxes.get(&f.id) {
                    dirty_boxes.push(b);
                }
                if let Some(&b) = self.prev_face_bboxes.get(&f.id) {
                    dirty_boxes.push(b);
                }
            }
        }
        for f in &pw.complex.faces {
            if world.complex.find_face(f.id).is_none() {
                if let Some(&b) = self.prev_face_bboxes.get(&f.id) {
                    dirty_boxes.push(b);
                }
            }
        }

        let mut dirty_mask = vec![false; total_tiles];
        for b in &dirty_boxes {
            if !b.is_valid() {
                continue;
            }
            let tx0 = ((b.min_x.floor().max(0.0) as u32) / DAMAGE_TILE_W).min(tiles_x - 1);
            let ty0 = ((b.min_y.floor().max(0.0) as u32) / DAMAGE_TILE_H).min(tiles_y - 1);
            let tx1 = ((b.max_x.ceil().max(0.0) as u32) / DAMAGE_TILE_W).min(tiles_x - 1);
            let ty1 = ((b.max_y.ceil().max(0.0) as u32) / DAMAGE_TILE_H).min(tiles_y - 1);
            for ty in ty0..=ty1 {
                for tx in tx0..=tx1 {
                    dirty_mask[(ty * tiles_x + tx) as usize] = true;
                }
            }
        }

        let fb = self.framebuffer.as_mut().unwrap();
        let mut dirty_tiles = 0usize;
        for ty in 0..tiles_y {
            for tx in 0..tiles_x {
                if dirty_mask[(ty * tiles_x + tx) as usize] {
                    dirty_tiles += 1;
                    let x0 = tx * DAMAGE_TILE_W;
                    let y0 = ty * DAMAGE_TILE_H;
                    let x1 = (x0 + DAMAGE_TILE_W).min(opts.width);
                    let y1 = (y0 + DAMAGE_TILE_H).min(opts.height);
                    rasterize_rect(fb, x0, y0, x1, y1, world, &eval, grid.as_ref(), opts);
                }
            }
        }

        let out = fb.clone();
        self.prev_world = Some(world.clone());
        self.prev_opts = Some(opts.clone());
        self.prev_edge_bboxes = cur_edge_bboxes;
        self.prev_face_bboxes = cur_face_bboxes;

        Ok((
            out,
            DamageRenderStats {
                total_tiles,
                dirty_tiles,
                full_redraw: false,
            },
        ))
    }
}

// ---------------------------------------------------------------------------
// CPU / GPU Pixel Parity Metric (RFC-002 & architecture.md §2)
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, PartialEq)]
pub struct ParityReportV9 {
    pub checked: usize,
    pub within_tol: usize,
    pub worst: i32,
    pub diffs: Vec<i32>,
}

impl ParityReportV9 {
    pub fn rate_within(&self, tol: i32) -> f64 {
        if self.checked == 0 {
            return 0.0;
        }
        let n = self.diffs.partition_point(|d| *d <= tol);
        n as f64 / self.checked as f64
    }

    pub fn percentile(&self, p: usize) -> i32 {
        if self.diffs.is_empty() {
            return 0;
        }
        self.diffs[(p.min(100) * (self.diffs.len() - 1)) / 100]
    }
}

pub fn parity_report_v9(cpu: &ImageV9, gpu: &ImageV9, grid_step: u32, tol: i32) -> ParityReportV9 {
    let mut checked = 0usize;
    let mut within_tol = 0usize;
    let mut worst = 0i32;
    let mut diffs = Vec::new();
    let w = cpu.width.min(gpu.width);
    let h = cpu.height.min(gpu.height);
    let step = grid_step.max(1) as usize;

    for y in (0..h).step_by(step) {
        for x in (0..w).step_by(step) {
            let a = cpu.get_pixel(x, y);
            let b = gpu.get_pixel(x, y);
            let mut sample_worst = 0i32;
            for ch in 0..4 {
                let d = (a[ch] as i32 - b[ch] as i32).abs();
                sample_worst = sample_worst.max(d);
            }
            worst = worst.max(sample_worst);
            diffs.push(sample_worst);
            checked += 1;
            if sample_worst <= tol {
                within_tol += 1;
            }
        }
    }
    diffs.sort_unstable();
    ParityReportV9 {
        checked,
        within_tol,
        worst,
        diffs,
    }
}
