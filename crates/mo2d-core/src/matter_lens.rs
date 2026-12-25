// SPDX-License-Identifier: MIT OR Apache-2.0
//! mo2d v9.0 Axiom 3 — Invisible `Matter`, Composable `LawfulLens`, Unified `BlendSpace` & Acyclic `WarpDAG`.
//!
//! 1:1 Rust zero-dependency mirror of `formal/Mo2dV9/MatterLens.lean` and RFC-003:
//! - `LawfulLens<M, V>` with `compose` satisfying `GetPut`, `PutGet`, and `PutPut`.
//! - `SimplexWeights` (`sum = 1000`), `one_hot`, `blend_scalars` (`anchor_reproduction_exact`),
//!   and `BlendDomain` (`Isomorphic | Heteromorphic`).
//! - Concrete `Matter` structs (`SphereRig`, `Skeleton`, `Stage3D`, `Timeline`, `Particle`, `Bitmap`, `PhysicsStep`).
//! - `project_positive_weight` enforcing `z_near < layer_z` => `PosWeight > 0`.
//! - `WarpDAG` cycle detector forbidding directed cycles of ANY length `k >= 1` (`warpDag_no_cycle`).

use std::collections::{BTreeMap, BTreeSet};

use super::curve_complex::{MatterId, PosWeight, Scalar};

/// Fixed-point simplex weight sum constant (`1000 = 1.000`).
pub const SIMPLEX_SCALE: u32 = 1000;

/// Canonical exact time base (`254,016,000,000 ticks/sec`, cleanly divisible by 24..240fps & 44.1/48kHz).
pub const TICKS_PER_SECOND: i64 = 254_016_000_000;

/// Bidirectional lawful lens between invisible high-dimensional `Matter` (`M`) and visible 2D controls (`V`).
pub trait LawfulLens<M, V> {
    fn get(&self, m: &M) -> V;
    fn put(&self, m: &M, v: V) -> M;
}

/// Composed lawful lens `outer ; inner` (`LawfulLens.compose`).
pub struct ComposedLens<Outer, Inner, B> {
    pub outer: Outer,
    pub inner: Inner,
    _marker: std::marker::PhantomData<B>,
}

impl<Outer, Inner, B> ComposedLens<Outer, Inner, B> {
    pub fn new(outer: Outer, inner: Inner) -> Self {
        Self {
            outer,
            inner,
            _marker: std::marker::PhantomData,
        }
    }
}

impl<A, B, C, Outer, Inner> LawfulLens<A, C> for ComposedLens<Outer, Inner, B>
where
    Outer: LawfulLens<A, B>,
    Inner: LawfulLens<B, C>,
{
    fn get(&self, a: &A) -> C {
        let b = self.outer.get(a);
        self.inner.get(&b)
    }

    fn put(&self, a: &A, c: C) -> A {
        let b = self.outer.get(a);
        let b2 = self.inner.put(&b, c);
        self.outer.put(a, b2)
    }
}

/// Simplex weight vector `w in Δ^{k-1}`: non-negative integers summing strictly to `SIMPLEX_SCALE (1000)`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SimplexWeights {
    weights: Vec<u32>,
}

impl SimplexWeights {
    pub fn new(weights: Vec<u32>) -> Result<Self, String> {
        if weights.is_empty() {
            return Err("SimplexWeights must have at least 1 weight".into());
        }
        let sum: u64 = weights.iter().map(|&w| w as u64).sum();
        if sum != SIMPLEX_SCALE as u64 {
            return Err(format!(
                "SimplexWeights must sum to {}, got {}",
                SIMPLEX_SCALE, sum
            ));
        }
        Ok(Self { weights })
    }

    /// Discrete one-hot vertex of `Δ^{k-1}` (`oneHotSimplex`): `1000` at `active`, `0` elsewhere.
    pub fn one_hot(k: usize, active: usize) -> Result<Self, String> {
        if k == 0 || active >= k {
            return Err(format!(
                "one_hot index {} out of bounds for k = {}",
                active, k
            ));
        }
        let mut weights = vec![0u32; k];
        weights[active] = SIMPLEX_SCALE;
        Ok(Self { weights })
    }

    pub fn weights(&self) -> &[u32] {
        &self.weights
    }

    pub fn len(&self) -> usize {
        self.weights.len()
    }

    pub fn is_empty(&self) -> bool {
        self.weights.is_empty()
    }

    /// Weighted linear blend of scalar anchor values (`blendScalars`).
    /// For `one_hot(k, active)`, reproduces `anchors[active]` 100% bit-identically (`anchor_reproduction_exact`).
    pub fn blend_scalars(&self, anchors: &[Scalar]) -> Result<Scalar, String> {
        if anchors.len() != self.weights.len() {
            return Err(format!(
                "anchor count {} does not match simplex dim {}",
                anchors.len(),
                self.weights.len()
            ));
        }
        let mut acc: i128 = 0;
        for (&w, &a) in self.weights.iter().zip(anchors.iter()) {
            acc += (w as i128) * (a as i128);
        }
        Ok(acc.div_euclid(SIMPLEX_SCALE as i128) as Scalar)
    }
}

/// Type-safe BlendDomain preventing linear vertex blending across heteromorphic topologies.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum BlendDomain {
    Isomorphic(SimplexWeights),
    Heteromorphic { count: usize, active: usize },
}

impl BlendDomain {
    pub fn validate(&self) -> Result<(), String> {
        match self {
            BlendDomain::Isomorphic(sw) => {
                SimplexWeights::new(sw.weights().to_vec())?;
                Ok(())
            }
            BlendDomain::Heteromorphic { count, active } => {
                if *count == 0 || *active >= *count {
                    return Err(format!(
                        "Heteromorphic BlendDomain active {} out of bounds for count {}",
                        active, count
                    ));
                }
                Ok(())
            }
        }
    }

    pub fn to_simplex(&self) -> Result<SimplexWeights, String> {
        match self {
            BlendDomain::Isomorphic(sw) => Ok(sw.clone()),
            BlendDomain::Heteromorphic { count, active } => SimplexWeights::one_hot(*count, *active),
        }
    }
}

// ---------------------------------------------------------------------------
// Standard Matter Library structs + LawfulLenses (RFC-003 §4)
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SphereRigMatter {
    pub id: MatterId,
    pub yaw: Scalar,
    pub pitch: Scalar,
    pub roll: Scalar,
    pub anchor_count: usize,
    pub blend_mode: BlendDomain,
}

pub struct SphereLens;

impl LawfulLens<SphereRigMatter, (Scalar, Scalar)> for SphereLens {
    fn get(&self, m: &SphereRigMatter) -> (Scalar, Scalar) {
        (m.yaw, m.pitch)
    }

    fn put(&self, m: &SphereRigMatter, v: (Scalar, Scalar)) -> SphereRigMatter {
        SphereRigMatter {
            yaw: v.0,
            pitch: v.1,
            ..m.clone()
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SkeletonMatter {
    pub id: MatterId,
    pub num_variants: usize,
    pub active_variant: usize,
    pub joint_angles: Vec<Scalar>,
    pub bone_radii: Vec<Scalar>,
    pub bend_signs: Vec<bool>,
}

pub struct SkeletonAnglesLens;

impl LawfulLens<SkeletonMatter, Vec<Scalar>> for SkeletonAnglesLens {
    fn get(&self, m: &SkeletonMatter) -> Vec<Scalar> {
        m.joint_angles.clone()
    }

    fn put(&self, m: &SkeletonMatter, angles: Vec<Scalar>) -> SkeletonMatter {
        SkeletonMatter {
            joint_angles: angles,
            ..m.clone()
        }
    }
}

pub struct SkeletonVariantLens;

impl LawfulLens<SkeletonMatter, usize> for SkeletonVariantLens {
    fn get(&self, m: &SkeletonMatter) -> usize {
        m.active_variant
    }

    fn put(&self, m: &SkeletonMatter, variant: usize) -> SkeletonMatter {
        let clamped = if m.num_variants == 0 {
            0
        } else {
            variant.min(m.num_variants - 1)
        };
        SkeletonMatter {
            active_variant: clamped,
            ..m.clone()
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Stage3DMatter {
    pub id: MatterId,
    pub cam_x: Scalar,
    pub cam_y: Scalar,
    pub cam_z: Scalar,
    pub cam_yaw: Scalar,
    pub cam_pitch: Scalar,
    pub focus_dist: u64,
    pub z_near: u64,
}

pub struct Stage3DCamPosLens;

impl LawfulLens<Stage3DMatter, (Scalar, Scalar, Scalar)> for Stage3DCamPosLens {
    fn get(&self, m: &Stage3DMatter) -> (Scalar, Scalar, Scalar) {
        (m.cam_x, m.cam_y, m.cam_z)
    }

    fn put(&self, m: &Stage3DMatter, p: (Scalar, Scalar, Scalar)) -> Stage3DMatter {
        Stage3DMatter {
            cam_x: p.0,
            cam_y: p.1,
            cam_z: p.2,
            ..m.clone()
        }
    }
}

/// Near-plane projective guard (`projectPositiveWeight_exact`):
/// when `z_near < layer_z`, perspective projection strictly preserves `PosWeight > 0`.
pub fn project_positive_weight(
    w_orig: PosWeight,
    layer_z: u64,
    z_near: u64,
) -> Result<PosWeight, String> {
    if layer_z <= z_near {
        return Err(format!(
            "layer_z ({}) must be strictly greater than z_near ({})",
            layer_z, z_near
        ));
    }
    let depth = (layer_z - z_near) as f64;
    PosWeight::new(w_orig.value() * depth)
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TimelineMatter {
    pub id: MatterId,
    pub cursor_tick: i64,
    pub duration_ticks: i64,
    pub looping: bool,
}

pub struct TimelineScrubLens;

impl LawfulLens<TimelineMatter, i64> for TimelineScrubLens {
    fn get(&self, m: &TimelineMatter) -> i64 {
        m.cursor_tick
    }

    fn put(&self, m: &TimelineMatter, tick: i64) -> TimelineMatter {
        TimelineMatter {
            cursor_tick: tick,
            ..m.clone()
        }
    }
}

/// Domain discipline for sparse keyframe tracks (`RFC-003 §2.5`):
/// - `Isomorphic`: continuous parameter channels (Bézier easing + `eval_weighted_delta`).
/// - `Heteromorphic`: discrete structural/visibility switches (`SceneNode.visible`,
///   180° hemisphere handoffs, variant swaps) statically locked to `Step`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum TrackDomain {
    Isomorphic,
    Heteromorphic,
}

impl TrackDomain {
    pub fn as_str(&self) -> &'static str {
        match self {
            TrackDomain::Isomorphic => "isomorphic",
            TrackDomain::Heteromorphic => "heteromorphic",
        }
    }

    pub fn parse(s: &str) -> Result<Self, String> {
        match s {
            "isomorphic" => Ok(TrackDomain::Isomorphic),
            "heteromorphic" => Ok(TrackDomain::Heteromorphic),
            other => Err(format!("unknown TrackDomain '{}'", other)),
        }
    }
}

/// Interpolation easing law carried by a sparse keyframe (`x1, x2` in `0..=1000`).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TrackEasing {
    Linear,
    CubicBezier { x1: u32, y1: i32, x2: u32, y2: i32 },
    Step,
}

impl TrackEasing {
    pub fn allowed_for(&self, domain: TrackDomain) -> bool {
        match (domain, self) {
            (TrackDomain::Heteromorphic, TrackEasing::Step) => true,
            (TrackDomain::Heteromorphic, _) => false,
            (TrackDomain::Isomorphic, _) => true,
        }
    }

    pub fn validate(&self, domain: TrackDomain) -> Result<(), String> {
        if !self.allowed_for(domain) {
            return Err("heteromorphic track keyframes must use 'step' easing".into());
        }
        if let TrackEasing::CubicBezier { x1, x2, .. } = *self {
            if x1 > SIMPLEX_SCALE || x2 > SIMPLEX_SCALE {
                return Err(format!(
                    "cubicBezier x1={} x2={} must be within 0..={}",
                    x1, x2, SIMPLEX_SCALE
                ));
            }
        }
        Ok(())
    }
}

/// Zero-redundancy target address reusing Axioms 1–3 entities directly.
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord)]
pub enum TrackTarget {
    VertexDelta { vertex_id: u32 },
    SceneVisible { node_id: u32 },
    SceneOpacity { node_id: u32 },
    PortValue { port_id: String },
}

impl TrackTarget {
    pub fn canonical_key(&self) -> String {
        match self {
            TrackTarget::VertexDelta { vertex_id } => format!("vertexDelta:{}", vertex_id),
            TrackTarget::SceneVisible { node_id } => format!("sceneVisible:{}", node_id),
            TrackTarget::SceneOpacity { node_id } => format!("sceneOpacity:{}", node_id),
            TrackTarget::PortValue { port_id } => format!("portValue:{}", port_id),
        }
    }
}

/// Typed keyframe payload matching `TrackTarget`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum TrackKeyValue {
    Scalar(Scalar),
    Vec3([Scalar; 3]),
    Bool(bool),
}

/// Single sparse keyframe at exact integer `tick >= 0`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SparseKeyframe {
    pub tick: i64,
    pub value: TrackKeyValue,
    pub easing: TrackEasing,
}

/// Canonical `(timeline_id, target_key, tick)` address for `Op` & `HumanProtectionSet`.
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord)]
pub struct KeyframeAddress {
    pub timeline_id: MatterId,
    pub target_key: String,
    pub tick: i64,
}

/// Sparse per-target keyframe track `Track<τ>` inside an `ActionTimeline`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SparseTrack {
    pub target: TrackTarget,
    pub domain: TrackDomain,
    pub keys: Vec<SparseKeyframe>,
}

/// Deterministic Newton-Raphson / bisection solver for normalized cubic Bézier easing `y(t(u))`.
pub fn eval_cubic_bezier_easing(x1: u32, y1: i32, x2: u32, y2: i32, u: f64) -> f64 {
    let uc = u.clamp(0.0, 1.0);
    if uc <= 0.0 {
        return 0.0;
    }
    if uc >= 1.0 {
        return 1.0;
    }
    let cx1 = (x1.min(SIMPLEX_SCALE) as f64) / (SIMPLEX_SCALE as f64);
    let cy1 = (y1 as f64) / (SIMPLEX_SCALE as f64);
    let cx2 = (x2.min(SIMPLEX_SCALE) as f64) / (SIMPLEX_SCALE as f64);
    let cy2 = (y2 as f64) / (SIMPLEX_SCALE as f64);
    let sample_x = |t: f64| -> f64 {
        let mt = 1.0 - t;
        3.0 * mt * mt * t * cx1 + 3.0 * mt * t * t * cx2 + t * t * t
    };
    let sample_y = |t: f64| -> f64 {
        let mt = 1.0 - t;
        3.0 * mt * mt * t * cy1 + 3.0 * mt * t * t * cy2 + t * t * t
    };
    let mut lo = 0.0_f64;
    let mut hi = 1.0_f64;
    for _ in 0..24 {
        let mid = 0.5 * (lo + hi);
        if sample_x(mid) < uc {
            lo = mid;
        } else {
            hi = mid;
        }
    }
    sample_y(0.5 * (lo + hi))
}

impl SparseTrack {
    pub fn validate(&self) -> Result<(), String> {
        if matches!(self.target, TrackTarget::SceneVisible { .. })
            && self.domain != TrackDomain::Heteromorphic
        {
            return Err("sceneVisible track must use 'heteromorphic' domain".into());
        }
        let mut prev_tick: Option<i64> = None;
        for (i, k) in self.keys.iter().enumerate() {
            if k.tick < 0 {
                return Err(format!("track '{}' key[{}] tick must be >= 0", self.target.canonical_key(), i));
            }
            if let Some(pt) = prev_tick {
                if k.tick <= pt {
                    return Err(format!(
                        "track '{}' keys must be strictly ascending by tick ({} <= {})",
                        self.target.canonical_key(),
                        k.tick,
                        pt
                    ));
                }
            }
            prev_tick = Some(k.tick);
            k.easing.validate(self.domain)?;
            let valid_val = match (&self.target, &k.value) {
                (TrackTarget::VertexDelta { .. }, TrackKeyValue::Vec3(_)) => true,
                (TrackTarget::SceneVisible { .. }, TrackKeyValue::Bool(_)) => true,
                (TrackTarget::SceneOpacity { .. }, TrackKeyValue::Scalar(v)) => *v >= 0 && *v <= 1000,
                (TrackTarget::PortValue { .. }, TrackKeyValue::Scalar(_)) => true,
                _ => false,
            };
            if !valid_val {
                return Err(format!(
                    "track '{}' key[{}] value kind does not match target",
                    self.target.canonical_key(),
                    i
                ));
            }
        }
        Ok(())
    }

    pub fn upsert_key(&mut self, kf: SparseKeyframe) -> Result<(), String> {
        if kf.tick < 0 {
            return Err("keyframe tick must be >= 0".into());
        }
        kf.easing.validate(self.domain)?;
        let pos = self.keys.partition_point(|k| k.tick < kf.tick);
        if pos < self.keys.len() && self.keys[pos].tick == kf.tick {
            self.keys[pos] = kf;
        } else {
            self.keys.insert(pos, kf);
        }
        self.validate()
    }

    pub fn remove_key(&mut self, tick: i64) -> bool {
        let pos = self.keys.partition_point(|k| k.tick < tick);
        if pos < self.keys.len() && self.keys[pos].tick == tick {
            self.keys.remove(pos);
            true
        } else {
            false
        }
    }

    /// $O(\log K)$ sparse evaluation at `tick`.
    pub fn eval_at(&self, tick: i64) -> Option<TrackKeyValue> {
        if self.keys.is_empty() {
            return None;
        }
        if tick <= self.keys[0].tick {
            return Some(self.keys[0].value.clone());
        }
        let last = self.keys.len() - 1;
        if tick >= self.keys[last].tick {
            return Some(self.keys[last].value.clone());
        }
        let idx = self.keys.partition_point(|k| k.tick <= tick);
        let k0 = &self.keys[idx - 1];
        let k1 = &self.keys[idx];
        if k0.tick == tick || self.domain == TrackDomain::Heteromorphic {
            return Some(k0.value.clone());
        }
        let span = (k1.tick - k0.tick) as f64;
        let u = ((tick - k0.tick) as f64) / span;
        let eased = match k0.easing {
            TrackEasing::Step => return Some(k0.value.clone()),
            TrackEasing::Linear => u,
            TrackEasing::CubicBezier { x1, y1, x2, y2 } => {
                eval_cubic_bezier_easing(x1, y1, x2, y2, u)
            }
        };
        match (&k0.value, &k1.value) {
            (TrackKeyValue::Scalar(a), TrackKeyValue::Scalar(b)) => {
                let v = (*a as f64) + ((*b - *a) as f64) * eased;
                Some(TrackKeyValue::Scalar(v.round() as Scalar))
            }
            (TrackKeyValue::Vec3(a), TrackKeyValue::Vec3(b)) => Some(TrackKeyValue::Vec3([
                ((a[0] as f64) + ((b[0] - a[0]) as f64) * eased).round() as Scalar,
                ((a[1] as f64) + ((b[1] - a[1]) as f64) * eased).round() as Scalar,
                ((a[2] as f64) + ((b[2] - a[2]) as f64) * eased).round() as Scalar,
            ])),
            (TrackKeyValue::Bool(a), _) => Some(TrackKeyValue::Bool(*a)),
            _ => Some(k0.value.clone()),
        }
    }
}

/// v9.1 Multiverse Action Timeline (`ActionTimeline`):
/// Every timeline — including the Main Timeline (`is_main_default = true`) — is a branch
/// from the shared Frame-0 rest universe (`parent_origin = None`) or a parent fork point.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ActionTimelineMatter {
    pub id: MatterId,
    pub name: String,
    pub parent_origin: Option<(MatterId, i64)>,
    pub is_main_default: bool,
    pub cursor_tick: i64,
    pub duration_ticks: i64,
    pub looping: bool,
    pub topo_epoch: u64,
    pub tracks: Vec<SparseTrack>,
}

pub struct ActionTimelineScrubLens;

impl LawfulLens<ActionTimelineMatter, i64> for ActionTimelineScrubLens {
    fn get(&self, m: &ActionTimelineMatter) -> i64 {
        m.cursor_tick
    }

    fn put(&self, m: &ActionTimelineMatter, tick: i64) -> ActionTimelineMatter {
        ActionTimelineMatter {
            cursor_tick: tick,
            ..m.clone()
        }
    }
}

/// Single timeline selection slot contained inside a multi-timeline `FrameSelectorMatter`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FrameSelectorEntry {
    pub timeline_id: MatterId,
    pub frame_tick: i64,
    pub weight: u32,
    pub min_tick: Option<i64>,
    pub max_tick: Option<i64>,
}

/// v9.1 First-Class `FrameSelector` Container (`Visualizable` + `LawfulLens`):
/// Contains one or more parallel `ActionTimeline` entries `(timeline_id, frame_tick, weight)`
/// and collapses their weighted deltas into the observed world state without dummy UI bones.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FrameSelectorMatter {
    pub id: MatterId,
    pub name: String,
    pub target_timeline: MatterId,
    pub frame_tick: i64,
    pub weight: u32,
    pub min_tick: i64,
    pub max_tick: i64,
    pub entries: Vec<FrameSelectorEntry>,
}

pub struct FrameSelectorLens;

impl LawfulLens<FrameSelectorMatter, (i64, u32)> for FrameSelectorLens {
    fn get(&self, m: &FrameSelectorMatter) -> (i64, u32) {
        (m.frame_tick, m.weight)
    }

    fn put(&self, m: &FrameSelectorMatter, fw: (i64, u32)) -> FrameSelectorMatter {
        let mut next = m.clone();
        next.frame_tick = fw.0;
        next.weight = fw.1;
        if let Some(entry) = next
            .entries
            .iter_mut()
            .find(|e| e.timeline_id == next.target_timeline)
        {
            entry.frame_tick = fw.0;
            entry.weight = fw.1;
        }
        next
    }
}

/// Weighted relative-delta superposition of an `ActionTimeline` branch over Frame-0 `rest_val`
/// (exact 1:1 mirror of Lean 4 `evalWeightedDelta`).
pub fn eval_weighted_delta(rest_val: Scalar, delta: Scalar, weight: u32) -> Scalar {
    rest_val + ((weight as i64) * delta) / (SIMPLEX_SCALE as i64)
}

/// 3D Sphere Dual-Selector Fusion for 180° Free Head Turn
/// (exact 1:1 mirror of Lean 4 `evalSphereDualSelector`).
pub fn eval_sphere_dual_selector(
    rest_val: Scalar,
    delta_h: Scalar,
    w_h: u32,
    delta_v: Scalar,
    w_v: u32,
    delta_corr: Scalar,
    w_corr: u32,
) -> Scalar {
    let s = SIMPLEX_SCALE as i64;
    rest_val
        + ((w_h as i64) * delta_h) / s
        + ((w_v as i64) * delta_v) / s
        + ((w_corr as i64) * delta_corr) / s
}

/// Coupled Horizontal/Vertical `FrameSelection` outputs derived from `SphereRigMatter` `(yaw, pitch)`
/// in `[-1000, 1000]` (mapping `[-90°, +90°]`), with spherical `cos(phi)` polar modulation.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct SphereDualSelectorOutput {
    pub frame_h: i64,
    pub weight_h: u32,
    pub frame_v: i64,
    pub weight_v: u32,
    pub weight_corr: u32,
    /// Diagonal quadrant index: 0=UL (yaw<0,pitch>0), 1=UR (yaw>=0,pitch>0),
    /// 2=DL (yaw<0,pitch<=0), 3=DR (yaw>=0,pitch<=0).
    pub quadrant: usize,
}

pub fn sphere_to_dual_selectors(
    yaw: Scalar,
    pitch: Scalar,
    duration_h: i64,
    duration_v: i64,
) -> SphereDualSelectorOutput {
    let cy = yaw.clamp(-1000, 1000);
    let cp = pitch.clamp(-1000, 1000);
    let u = (cy + 1000) as f64 / 2000.0;
    let v = (cp + 1000) as f64 / 2000.0;
    let frame_h = (u * (duration_h.max(0) as f64)).round() as i64;
    let frame_v = (v * (duration_v.max(0) as f64)).round() as i64;

    // 3D spherical latitude contraction: horizontal circumference scales by cos(phi)
    let phi_rad = (cp as f64 / 1000.0) * std::f64::consts::FRAC_PI_2;
    let cos_phi = phi_rad.cos().max(0.0);
    let weight_h = ((SIMPLEX_SCALE as f64) * cos_phi).round() as u32;
    let weight_v = SIMPLEX_SCALE;
    let weight_corr = ((SIMPLEX_SCALE as f64) * (cy.abs() as f64 / 1000.0) * (cp.abs() as f64 / 1000.0))
        .round() as u32;

    let quadrant = match (cy >= 0, cp > 0) {
        (false, true) => 0,
        (true, true) => 1,
        (false, false) => 2,
        (true, false) => 3,
    };

    SphereDualSelectorOutput {
        frame_h,
        weight_h: weight_h.min(SIMPLEX_SCALE),
        frame_v,
        weight_v,
        weight_corr: weight_corr.min(SIMPLEX_SCALE),
        quadrant,
    }
}

/// Right-handed composite turntable rotation `R_x(pitch) ∘ R_y(yaw)` (y-up).
#[inline]
pub fn rot_xy_ortho(x0: f64, y0: f64, z0: f64, yaw_rad: f64, pitch_rad: f64) -> (f64, f64, f64) {
    let (sy, cy) = yaw_rad.sin_cos();
    let (sp, cp) = pitch_rad.sin_cos();
    let x1 = cy * x0 + sy * z0;
    let y1 = y0;
    let z1 = -sy * x0 + cy * z0;
    (x1, cp * y1 - sp * z1, sp * y1 + cp * z1)
}

/// Closed-form least-squares orthographic depth lifting (`RFC-003 §2.3.1`).
///
/// Recovers the unique rigid depth `z_hat` from horizontal samples `(alpha_rad, hx, hy)`
/// and vertical samples `(beta_rad, vx, vy)` relative to rest position `(x0, y0)`.
/// Falls back deterministically to `z_ref` when `sum(sin² α) + sum(sin² β) <= 1e-12`.
pub fn est_z_ortho(
    x0: f64,
    y0: f64,
    z_ref: f64,
    h_samples: &[(f64, f64, f64)],
    v_samples: &[(f64, f64, f64)],
) -> f64 {
    let mut num = 0.0_f64;
    let mut den = 0.0_f64;
    for &(alpha, hx, _hy) in h_samples {
        let (sa, ca) = alpha.sin_cos();
        num += sa * (hx - x0 * ca);
        den += sa * sa;
    }
    for &(beta, _vx, vy) in v_samples {
        let (sb, cb) = beta.sin_cos();
        num -= sb * (vy - y0 * cb);
        den += sb * sb;
    }
    if den.abs() <= 1e-12 {
        z_ref
    } else {
        num / den
    }
}

/// Singularity-free Rigid 3D Carrier + Covariant Artistic Residual Fusion (`RFC-003 §2.3.1`).
///
/// `p = carrier_xy + diag(1, cos pitch) * delta_h + diag(cos yaw, 1) * delta_v + (w_corr / 1000) * delta_corr`.
/// Eliminates the `1 / weight_corr` division singularity and frees `delta_corr` for artist 45° fixes.
#[allow(clippy::too_many_arguments)]
pub fn eval_sphere_carrier_fusion_f64(
    carrier_xy: (f64, f64),
    delta_h: (f64, f64),
    delta_v: (f64, f64),
    yaw_rad: f64,
    pitch_rad: f64,
    delta_corr: (f64, f64),
    weight_corr: u32,
) -> (f64, f64) {
    let cy = yaw_rad.cos();
    let cp = pitch_rad.cos();
    let wc = (weight_corr.min(SIMPLEX_SCALE) as f64) / (SIMPLEX_SCALE as f64);
    let x = carrier_xy.0 + delta_h.0 + cy * delta_v.0 + wc * delta_corr.0;
    let y = carrier_xy.1 + cp * delta_h.1 + delta_v.1 + wc * delta_corr.1;
    (x, y)
}

/// Fixed-point integer version of [`eval_sphere_carrier_fusion_f64`] matching `Scalar` coordinates.
/// When `yaw_rad == 0`, `pitch_rad == 0`, and `carrier_xy == rest_pos`, this reduces identically
/// to `eval_sphere_dual_selector` with `weight_h = weight_v = SIMPLEX_SCALE`.
#[allow(clippy::too_many_arguments)]
pub fn eval_sphere_carrier_fusion(
    carrier_xy: (Scalar, Scalar),
    delta_h: (Scalar, Scalar),
    delta_v: (Scalar, Scalar),
    yaw_rad: f64,
    pitch_rad: f64,
    delta_corr: (Scalar, Scalar),
    weight_corr: u32,
) -> (Scalar, Scalar) {
    let s = SIMPLEX_SCALE as i64;
    let wy = (yaw_rad.cos() * (SIMPLEX_SCALE as f64)).round() as i64;
    let wp = (pitch_rad.cos() * (SIMPLEX_SCALE as f64)).round() as i64;
    let wc = weight_corr.min(SIMPLEX_SCALE) as i64;
    let x = carrier_xy.0 + delta_h.0 + (wy * delta_v.0) / s + (wc * delta_corr.0) / s;
    let y = carrier_xy.1 + (wp * delta_h.1) / s + delta_v.1 + (wc * delta_corr.1) / s;
    (x, y)
}

#[derive(Debug, Clone, PartialEq)]
pub struct ParticleMatter {
    pub id: MatterId,
    pub seed: u64,
    pub capacity: u32,
    pub rate: f64,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct BitmapMatter {
    pub id: MatterId,
    pub blob_ref: String,
    pub width: u32,
    pub height: u32,
}

#[derive(Debug, Clone, PartialEq)]
pub struct PhysicsStepMatter {
    pub id: MatterId,
    pub damping: f64,
    pub checkpoint_tick: i64,
}

/// Unified enum for all standard `Matter` modules (RFC-003 v9.1 §5).
#[derive(Debug, Clone, PartialEq)]
pub enum Matter {
    SphereRig(SphereRigMatter),
    Skeleton(SkeletonMatter),
    Stage3D(Stage3DMatter),
    Timeline(TimelineMatter),
    ActionTimeline(ActionTimelineMatter),
    FrameSelector(FrameSelectorMatter),
    Particle(ParticleMatter),
    Bitmap(BitmapMatter),
    PhysicsStep(PhysicsStepMatter),
}

impl Matter {
    pub fn id(&self) -> MatterId {
        match self {
            Matter::SphereRig(m) => m.id,
            Matter::Skeleton(m) => m.id,
            Matter::Stage3D(m) => m.id,
            Matter::Timeline(m) => m.id,
            Matter::ActionTimeline(m) => m.id,
            Matter::FrameSelector(m) => m.id,
            Matter::Particle(m) => m.id,
            Matter::Bitmap(m) => m.id,
            Matter::PhysicsStep(m) => m.id,
        }
    }

    pub fn validate(&self) -> Result<(), String> {
        match self {
            Matter::SphereRig(m) => m.blend_mode.validate(),
            Matter::Skeleton(m) => {
                if m.num_variants == 0 || m.active_variant >= m.num_variants {
                    return Err(format!(
                        "SkeletonMatter {} active_variant {} out of bounds for {}",
                        m.id, m.active_variant, m.num_variants
                    ));
                }
                Ok(())
            }
            Matter::Stage3D(_) => Ok(()),
            Matter::Timeline(m) => {
                if m.duration_ticks < 0 {
                    return Err(format!(
                        "TimelineMatter {} duration_ticks must be >= 0, got {}",
                        m.id, m.duration_ticks
                    ));
                }
                Ok(())
            }
            Matter::ActionTimeline(m) => {
                if m.duration_ticks < 0 {
                    return Err(format!(
                        "ActionTimelineMatter {} duration_ticks must be >= 0, got {}",
                        m.id, m.duration_ticks
                    ));
                }
                if let Some((pid, _)) = m.parent_origin {
                    if pid == m.id {
                        return Err(format!(
                            "ActionTimelineMatter {} cannot fork from itself",
                            m.id
                        ));
                    }
                }
                let mut seen_targets = std::collections::BTreeSet::new();
                for tr in &m.tracks {
                    tr.validate()?;
                    let key = tr.target.canonical_key();
                    if !seen_targets.insert(key.clone()) {
                        return Err(format!(
                            "ActionTimelineMatter {} has duplicate track target '{}'",
                            m.id, key
                        ));
                    }
                }
                Ok(())
            }
            Matter::FrameSelector(m) => {
                if m.min_tick > m.max_tick {
                    return Err(format!(
                        "FrameSelectorMatter {} min_tick {} > max_tick {}",
                        m.id, m.min_tick, m.max_tick
                    ));
                }
                if m.weight > SIMPLEX_SCALE {
                    return Err(format!(
                        "FrameSelectorMatter {} weight {} exceeds SIMPLEX_SCALE {}",
                        m.id, m.weight, SIMPLEX_SCALE
                    ));
                }
                if m.target_timeline == m.id {
                    return Err(format!(
                        "FrameSelectorMatter {} cannot select itself",
                        m.id
                    ));
                }
                let mut seen_tl = BTreeSet::new();
                for e in &m.entries {
                    if e.timeline_id == m.id {
                        return Err(format!(
                            "FrameSelectorMatter {} entry cannot select itself",
                            m.id
                        ));
                    }
                    if !seen_tl.insert(e.timeline_id) {
                        return Err(format!(
                            "FrameSelectorMatter {} has duplicate timeline_id {}",
                            m.id, e.timeline_id
                        ));
                    }
                    if e.weight > SIMPLEX_SCALE {
                        return Err(format!(
                            "FrameSelectorMatter {} entry timeline {} weight {} exceeds SIMPLEX_SCALE {}",
                            m.id, e.timeline_id, e.weight, SIMPLEX_SCALE
                        ));
                    }
                    let lo = e.min_tick.unwrap_or(m.min_tick);
                    let hi = e.max_tick.unwrap_or(m.max_tick);
                    if lo > hi {
                        return Err(format!(
                            "FrameSelectorMatter {} entry timeline {} min_tick {} > max_tick {}",
                            m.id, e.timeline_id, lo, hi
                        ));
                    }
                }
                Ok(())
            }
            Matter::Particle(m) => {
                if !m.rate.is_finite() || m.rate < 0.0 {
                    return Err(format!("ParticleMatter {} rate invalid: {}", m.id, m.rate));
                }
                Ok(())
            }
            Matter::Bitmap(m) => {
                if m.blob_ref.is_empty() {
                    return Err(format!("BitmapMatter {} blob_ref must not be empty", m.id));
                }
                Ok(())
            }
            Matter::PhysicsStep(m) => {
                if !m.damping.is_finite() || !(0.0..=1.0).contains(&m.damping) {
                    return Err(format!(
                        "PhysicsStepMatter {} damping must be in [0, 1], got {}",
                        m.id, m.damping
                    ));
                }
                Ok(())
            }
        }
    }
}

// ---------------------------------------------------------------------------
// WarpDAG Acyclicity & Deterministic Topological Sort (`warpDag_no_cycle`)
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub struct WarpEdge {
    pub driver: MatterId,
    pub target: MatterId,
}

impl WarpEdge {
    pub const fn new(driver: MatterId, target: MatterId) -> Self {
        Self { driver, target }
    }
}

/// Validate that `edges` strictly satisfy `rank[driver] < rank[target]` when a rank table is provided,
/// AND run a full deterministic Kahn topological sort to forbid directed cycles of ANY length `k >= 1`.
/// Returns the canonical topological evaluation order of referenced `MatterId`s.
pub fn validate_and_toposort_warp_dag(
    edges: &[WarpEdge],
    ranks: Option<&BTreeMap<MatterId, u32>>,
) -> Result<Vec<MatterId>, String> {
    if let Some(rank_map) = ranks {
        for e in edges {
            let r_drv = rank_map.get(&e.driver).copied().unwrap_or(0);
            let r_tgt = rank_map.get(&e.target).copied().unwrap_or(0);
            if r_drv >= r_tgt {
                return Err(format!(
                    "WarpDAG rank violation on {} -> {} (rank {} >= {})",
                    e.driver, e.target, r_drv, r_tgt
                ));
            }
        }
    }

    let mut nodes: BTreeSet<MatterId> = BTreeSet::new();
    let mut adj: BTreeMap<MatterId, Vec<MatterId>> = BTreeMap::new();
    let mut in_deg: BTreeMap<MatterId, usize> = BTreeMap::new();

    for e in edges {
        if e.driver == e.target {
            return Err(format!("WarpDAG self-loop cycle on MatterId {}", e.driver));
        }
        nodes.insert(e.driver);
        nodes.insert(e.target);
        adj.entry(e.driver).or_default().push(e.target);
        *in_deg.entry(e.target).or_insert(0) += 1;
        in_deg.entry(e.driver).or_insert(0);
    }

    // Deterministic min-order queue (nodes iterate in sorted BTreeSet order)
    let mut ready: BTreeSet<MatterId> = nodes
        .iter()
        .copied()
        .filter(|id| in_deg.get(id).copied().unwrap_or(0) == 0)
        .collect();

    let mut order = Vec::with_capacity(nodes.len());
    while let Some(cur) = ready.pop_first() {
        order.push(cur);
        if let Some(neighbors) = adj.get(&cur) {
            let mut sorted_n = neighbors.clone();
            sorted_n.sort_unstable();
            for v in sorted_n {
                let deg = in_deg.get_mut(&v).unwrap();
                *deg -= 1;
                if *deg == 0 {
                    ready.insert(v);
                }
            }
        }
    }

    if order.len() != nodes.len() {
        return Err("WarpDAG contains a directed cycle (violates warpDag_no_cycle)".into());
    }
    Ok(order)
}
