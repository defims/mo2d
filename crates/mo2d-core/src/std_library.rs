// SPDX-License-Identifier: MIT OR Apache-2.0
//! mo2d v9.0 Standard `Matter` Library & Starter `@std/*` `EncapsulatedAsset` Pack (RFC-003).
//!
//! Zero-dependency Rust implementation covering:
//! - RFC-003 §4: Runtime evaluators & `Visualizable` 2D control-line projections for all 7
//!   standard `Matter` modules (`SphereRig`, `Skeleton`, `Stage3D`, `Timeline`, `Particle`,
//!   `Bitmap`, and explicitly decoupled stateful `PhysicsStep` with checkpoint cache replay).
//! - RFC-003 §5: All 8 canonical `@std/*` starter `EncapsulatedAsset` presets with exact
//!   normative `PublicInterface` (`Driver` ports), `WorldState` materialization, port-driven
//!   evaluation, and v1 -> v2 artwork overhaul (`upgrade_starter_asset_v2`) preserving
//!   `Driver` script compatibility (`worldUpgrade_preserves_driver_script`).

use std::collections::BTreeMap;

use super::cocreate_caps::{EncapsulatedAsset, PortDomain, PortSpec};
use super::curve_complex::{
    split_complex_edge, BilateralColor, CurveComplex, CurveEdge, Face, FillStyle, HalfEdge,
    PortId, PosWeight, Scalar, Vertex,
};
use super::matter_lens::{
    eval_sphere_dual_selector, project_positive_weight, sphere_to_dual_selectors,
    ActionTimelineMatter, BitmapMatter, BlendDomain, FrameSelectorEntry, FrameSelectorMatter,
    LawfulLens, Matter, ParticleMatter, PhysicsStepMatter, SimplexWeights, SkeletonMatter,
    SphereDualSelectorOutput, SphereRigMatter, Stage3DMatter, TimelineMatter, WarpEdge,
    SIMPLEX_SCALE, TICKS_PER_SECOND,
};
use super::scene_tree::{BlendMode, DrawPayload, SceneNode, VisualLine};
use super::world_machine::WorldState;

// ---------------------------------------------------------------------------
// 1. Visualizable 2D Control-Line Representation (RFC-003 §4)
// ---------------------------------------------------------------------------

/// Styled 2D control/guide line projected from an invisible `Matter` onto the 2D stage.
/// Every gizmo in mo2d v9.0 is strictly a 2D polyline (no 3D widgets or gizmo chrome).
#[derive(Debug, Clone, PartialEq)]
pub struct VisualGuideLine {
    pub tag: &'static str,
    pub color_hex: &'static str,
    pub pts: Vec<(f64, f64)>,
    pub closed: bool,
    pub dashed: bool,
}

impl VisualGuideLine {
    pub fn to_visual_line(&self, tag_id: u32) -> VisualLine {
        VisualLine {
            tag: tag_id,
            pts: self
                .pts
                .iter()
                .map(|&(x, y)| (x.round() as Scalar, y.round() as Scalar))
                .collect(),
            closed: self.closed,
        }
    }
}

// ---------------------------------------------------------------------------
// 2. Standard 7 Matter Evaluators (RFC-003 §4)
// ---------------------------------------------------------------------------

/// Compute 4-corner isomorphic `SimplexWeights` from normalized `(yaw, pitch)` in `[-1000, 1000]`
/// corresponding to anchors `[Center, Right, Left, Up/Down]` such that corners reproduce anchors
/// 100% bit-identically via `SimplexWeights::blend_scalars` (`anchor_reproduction_exact`).
pub fn sphere_rig_simplex_weights(yaw: Scalar, pitch: Scalar) -> SimplexWeights {
    let u = (yaw.clamp(-1000, 1000) + 1000) / 2; // 0..=1000
    let v = (pitch.clamp(-1000, 1000) + 1000) / 2; // 0..=1000
    let w00 = ((1000 - u) * (1000 - v)) / 1000;
    let w10 = (u * (1000 - v)) / 1000;
    let w01 = ((1000 - u) * v) / 1000;
    let w11 = SIMPLEX_SCALE as i64 - (w00 + w10 + w01);
    SimplexWeights::new(vec![
        w00.max(0) as u32,
        w10.max(0) as u32,
        w01.max(0) as u32,
        w11.max(0) as u32,
    ])
    .unwrap_or_else(|_| SimplexWeights::one_hot(4, 0).expect("valid one-hot"))
}

/// Evaluate blended `(x, y)` coordinates across 4 isomorphic anchors (`TL, TR, BL, BR`)
/// with exact integer `SimplexWeights::blend_scalars`.
pub fn eval_sphere_rig_anchors(
    yaw: Scalar,
    pitch: Scalar,
    anchors_x: &[Scalar; 4],
    anchors_y: &[Scalar; 4],
) -> Result<(Scalar, Scalar), String> {
    let sw = sphere_rig_simplex_weights(yaw, pitch);
    let x = sw.blend_scalars(anchors_x)?;
    let y = sw.blend_scalars(anchors_y)?;
    Ok((x, y))
}

/// Result of v9.1 3D Sphere Dual-Selector 180° Head Turn evaluation (RFC-003 §4.1.2).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct SphereDualHeadPoseEval {
    pub x: Scalar,
    pub y: Scalar,
    pub selectors: SphereDualSelectorOutput,
}

/// Evaluate a 180° free head turn by coupling Horizontal (Left<->Right) and Vertical (Down<->Up)
/// `FrameSelector` lines with `SphereRigMatter` latitude contraction (`cos(phi)`) and optional
/// 45° diagonal corrective delta (`eval_sphere_dual_selector`). Zero dummy proxy bones required.
pub fn eval_sphere_dual_head_pose(
    yaw: Scalar,
    pitch: Scalar,
    rest_pos: (Scalar, Scalar),
    delta_h: (Scalar, Scalar),
    delta_v: (Scalar, Scalar),
    delta_corr: (Scalar, Scalar),
) -> SphereDualHeadPoseEval {
    let selectors = sphere_to_dual_selectors(yaw, pitch, 1000, 1000);
    let x = eval_sphere_dual_selector(
        rest_pos.0,
        delta_h.0,
        selectors.weight_h,
        delta_v.0,
        selectors.weight_v,
        delta_corr.0,
        selectors.weight_corr,
    );
    let y = eval_sphere_dual_selector(
        rest_pos.1,
        delta_h.1,
        selectors.weight_h,
        delta_v.1,
        selectors.weight_v,
        delta_corr.1,
        selectors.weight_corr,
    );
    SphereDualHeadPoseEval { x, y, selectors }
}

/// Evaluate a 3D head pose using a rigid 3D carrier `(carrier_x, carrier_y)` plus covariantly
/// transported artistic residuals `delta_h`/`delta_v` and an unencumbered artist `delta_corr`
/// slot (RFC-003 §2.3.1, zero `1 / weight_corr` singularity).
#[allow(clippy::too_many_arguments)]
pub fn eval_sphere_carrier_head_pose(
    yaw: Scalar,
    pitch: Scalar,
    carrier_xy: (Scalar, Scalar),
    delta_h: (Scalar, Scalar),
    delta_v: (Scalar, Scalar),
    delta_corr: (Scalar, Scalar),
) -> SphereDualHeadPoseEval {
    let selectors = sphere_to_dual_selectors(yaw, pitch, 1000, 1000);
    let yaw_rad = (yaw.clamp(-1000, 1000) as f64 / 1000.0) * std::f64::consts::FRAC_PI_2;
    let pitch_rad = (pitch.clamp(-1000, 1000) as f64 / 1000.0) * std::f64::consts::FRAC_PI_2;
    let (x, y) = crate::matter_lens::eval_sphere_carrier_fusion(
        carrier_xy,
        delta_h,
        delta_v,
        yaw_rad,
        pitch_rad,
        delta_corr,
        selectors.weight_corr,
    );
    SphereDualHeadPoseEval { x, y, selectors }
}

/// Analytic 2-bone IK + FK skeleton evaluation (RFC-003 §4.2).
#[derive(Debug, Clone, PartialEq)]
pub struct SkeletonPoseEval {
    pub active_variant: usize,
    pub variant_simplex: SimplexWeights,
    pub joints: Vec<(f64, f64)>,
}

pub fn eval_skeleton_pose(
    skel: &SkeletonMatter,
    root: (f64, f64),
    bone_lengths: (f64, f64),
    ik_target: (f64, f64),
) -> Result<SkeletonPoseEval, String> {
    let variant_simplex = SimplexWeights::one_hot(skel.num_variants, skel.active_variant)?;
    let (l1, l2) = (bone_lengths.0.max(1.0), bone_lengths.1.max(1.0));
    let dx = ik_target.0 - root.0;
    let dy = ik_target.1 - root.1;
    let dist_raw = (dx * dx + dy * dy).sqrt();
    let max_reach = (l1 + l2 - 0.5).max(1.0);
    let min_reach = ((l1 - l2).abs() + 0.5).max(1.0);
    let dist = dist_raw.clamp(min_reach, max_reach);

    let base_angle = dy.atan2(dx);
    let cos_a = ((l1 * l1 + dist * dist - l2 * l2) / (2.0 * l1 * dist)).clamp(-1.0, 1.0);
    let bend_dir = if skel.bend_signs.first().copied().unwrap_or(true) {
        1.0
    } else {
        -1.0
    };
    let shoulder_angle = base_angle - bend_dir * cos_a.acos();
    let elbow = (
        root.0 + l1 * shoulder_angle.cos(),
        root.1 + l1 * shoulder_angle.sin(),
    );
    let wrist_dir_x = ik_target.0 - elbow.0;
    let wrist_dir_y = ik_target.1 - elbow.1;
    let wrist_len = (wrist_dir_x * wrist_dir_x + wrist_dir_y * wrist_dir_y)
        .sqrt()
        .max(1e-6);
    let wrist = (
        elbow.0 + (wrist_dir_x / wrist_len) * l2,
        elbow.1 + (wrist_dir_y / wrist_len) * l2,
    );

    Ok(SkeletonPoseEval {
        active_variant: skel.active_variant,
        variant_simplex,
        joints: vec![root, elbow, wrist],
    })
}

/// Composed `Stage3DMatter` + `SphereRigMatter` pair demonstrating `LawfulLens` composition
/// (RFC-003 §4.3: Camera pan/dolly feeds parallax & head gaze cleanly without violating laws).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct StageAndSphereRig {
    pub stage: Stage3DMatter,
    pub rig: SphereRigMatter,
}

pub struct StageRigOuterLens;
impl LawfulLens<StageAndSphereRig, Stage3DMatter> for StageRigOuterLens {
    fn get(&self, m: &StageAndSphereRig) -> Stage3DMatter {
        m.stage.clone()
    }
    fn put(&self, m: &StageAndSphereRig, v: Stage3DMatter) -> StageAndSphereRig {
        StageAndSphereRig {
            stage: v,
            rig: m.rig.clone(),
        }
    }
}

/// Project a 2D point on a depth layer `layer_z > stage.z_near` through `Stage3DMatter`
/// preserving static `PosWeight > 0` via `project_positive_weight`.
#[derive(Debug, Clone, PartialEq)]
pub struct Stage3DProjection {
    pub screen_x: f64,
    pub screen_y: f64,
    pub projected_weight: PosWeight,
    pub parallax_scale: f64,
    pub depth_blur: f64,
}

pub fn eval_stage3d_projection(
    stage: &Stage3DMatter,
    layer_z: u64,
    pt: (f64, f64),
    w_orig: PosWeight,
    fov_milli: Scalar,
) -> Result<Stage3DProjection, String> {
    let projected_weight = project_positive_weight(w_orig, layer_z, stage.z_near)?;
    let dz = (layer_z - stage.z_near) as f64;
    let cam_z = (stage.cam_z.max(100)) as f64;
    let fov_factor = (fov_milli.clamp(200, 1200) as f64) / 600.0;
    let parallax_scale = (cam_z / (dz + 200.0)) * fov_factor;
    let screen_x = (pt.0 - stage.cam_x as f64 * 0.25) * parallax_scale;
    let screen_y = (pt.1 - stage.cam_y as f64 * 0.25) * parallax_scale;
    let depth_blur = ((layer_z as f64 - stage.focus_dist as f64).abs() / 1000.0).clamp(0.0, 1.0);
    Ok(Stage3DProjection {
        screen_x,
        screen_y,
        projected_weight,
        parallax_scale,
        depth_blur,
    })
}

/// $O(1)$ deterministic timeline track evaluation using exact integer ticks (`TICKS_PER_SECOND`).
#[derive(Debug, Clone, PartialEq)]
pub struct TimelineEval {
    pub effective_tick: u64,
    pub normalized_phase: f64,
    pub active_clip: usize,
    pub wave_x: f64,
    pub wave_y: f64,
}

pub fn eval_timeline_o1(timeline: &TimelineMatter, active_clip: usize) -> TimelineEval {
    let dur = timeline.duration_ticks.max(1);
    let effective_tick = if timeline.looping {
        timeline.cursor_tick.rem_euclid(dur)
    } else {
        timeline.cursor_tick.clamp(0, dur)
    };
    let phase = (effective_tick as f64) / (dur as f64);
    let tau = std::f64::consts::TAU;
    let (wave_x, wave_y) = match active_clip % 3 {
        0 => ((phase * tau).sin() * 48.0, (phase * tau * 2.0).cos() * 24.0),
        1 => ((phase * tau * 2.0).cos() * 64.0, (phase * tau).sin() * 40.0),
        _ => (
            (phase * tau).sin() * 32.0 + (phase * tau * 3.0).sin() * 18.0,
            -(phase * tau).sin().abs() * 54.0,
        ),
    };
    TimelineEval {
        effective_tick: effective_tick as u64,
        normalized_phase: phase,
        active_clip: active_clip % 3,
        wave_x,
        wave_y,
    }
}

/// Deterministic seeded particle sample (RFC-003 §4.5: pure function of seed/tick/params,
/// never mutating `op_log`).
#[derive(Debug, Clone, PartialEq)]
pub struct ParticleSample {
    pub id: u32,
    pub x: f64,
    pub y: f64,
    pub vx: f64,
    pub vy: f64,
    pub life: f64,
    pub size: f64,
}

fn xorshift64(mut x: u64) -> u64 {
    if x == 0 {
        x = 0x9e37_79b9_7f4a_7c15;
    }
    x ^= x >> 12;
    x ^= x << 25;
    x ^= x >> 27;
    x.wrapping_mul(0x2545_f491_4f6c_dd1d)
}

pub fn eval_particles_seeded(
    pm: &ParticleMatter,
    origin: (f64, f64),
    emit_angle_milli: Scalar,
    tick: u64,
) -> Vec<ParticleSample> {
    let count = ((pm.capacity as f64) * (pm.rate.clamp(0.0, 1000.0) / 1000.0))
        .round()
        .clamp(0.0, pm.capacity as f64) as u32;
    let base_angle = (emit_angle_milli as f64 / 1000.0) * std::f64::consts::PI - std::f64::consts::FRAC_PI_2;
    let mut out = Vec::with_capacity(count as usize);

    for i in 0..count {
        let h1 = xorshift64(pm.seed.wrapping_add((i as u64 + 1).wrapping_mul(0x9e37_79b9)));
        let h2 = xorshift64(h1 ^ 0xa076_1d64_78bd_642f);
        let h3 = xorshift64(h2 ^ 0xe703_7ed1_a0b4_28db);
        let u1 = (h1 & 0xffff) as f64 / 65535.0;
        let u2 = (h2 & 0xffff) as f64 / 65535.0;
        let u3 = (h3 & 0xffff) as f64 / 65535.0;

        let life = ((u1 + (tick as f64) * 0.015) % 1.0 + 1.0) % 1.0;
        let spread = (u2 - 0.5) * 0.85;
        let speed = 55.0 + u3 * 95.0;
        let angle = base_angle + spread;
        let vx = angle.cos() * speed;
        let vy = angle.sin() * speed;
        let x = origin.0 + vx * life;
        let y = origin.1 + vy * life + 38.0 * life * life;
        let size = 2.0 + (1.0 - life) * 5.0;

        out.push(ParticleSample {
            id: i,
            x,
            y,
            vx,
            vy,
            life,
            size,
        });
    }
    out
}

/// Deterministic procedural RGBA8 texture generator for `BitmapMatter` (RFC-003 §4.6).
pub fn generate_procedural_bitmap(bm: &BitmapMatter) -> Vec<u8> {
    let w = bm.width.clamp(1, 256) as usize;
    let h = bm.height.clamp(1, 256) as usize;
    let mut rgba = vec![0u8; w * h * 4];
    for y in 0..h {
        for x in 0..w {
            let u = x as f64 / w as f64;
            let v = y as f64 / h as f64;
            let checker = ((x / 4 + y / 4) % 2 == 0) as u8;
            let idx = (y * w + x) * 4;
            rgba[idx] = ((52.0 + u * 165.0 + checker as f64 * 18.0).clamp(0.0, 255.0)) as u8;
            rgba[idx + 1] = ((96.0 + v * 125.0).clamp(0.0, 255.0)) as u8;
            rgba[idx + 2] = ((165.0 + (1.0 - u) * 75.0).clamp(0.0, 255.0)) as u8;
            rgba[idx + 3] = 255;
        }
    }
    rgba
}

/// Explicitly decoupled stateful `PhysicsStep` Verlet ribbon solver & checkpoint cache
/// (RFC-003 §4.7: honestly marked stateful, never polluting deterministic stateless `WorldState`).
#[derive(Debug, Clone, PartialEq)]
pub struct PhysicsRibbonState {
    pub tick: u64,
    pub positions: Vec<(f64, f64)>,
    pub prev_positions: Vec<(f64, f64)>,
    pub segment_length: f64,
}

impl PhysicsRibbonState {
    pub fn new(anchor: (f64, f64), nodes: usize, segment_length: f64) -> Self {
        let n = nodes.max(2);
        let mut positions = Vec::with_capacity(n);
        for i in 0..n {
            positions.push((anchor.0, anchor.1 + i as f64 * segment_length));
        }
        Self {
            tick: 0,
            prev_positions: positions.clone(),
            positions,
            segment_length: segment_length.max(2.0),
        }
    }

    pub fn step(&mut self, anchor: (f64, f64), wind: (f64, f64), damping: f64) {
        let damp = damping.clamp(0.05, 0.99);
        let n = self.positions.len();
        self.positions[0] = anchor;
        self.prev_positions[0] = anchor;

        for i in 1..n {
            let (px, py) = self.positions[i];
            let (ox, oy) = self.prev_positions[i];
            let vx = (px - ox) * damp;
            let vy = (py - oy) * damp;
            self.prev_positions[i] = (px, py);
            self.positions[i] = (px + vx + wind.0 * 0.08, py + vy + 0.55 + wind.1 * 0.08);
        }

        // Fixed 4-iteration distance constraint relaxation (deterministic).
        for _ in 0..4 {
            self.positions[0] = anchor;
            for i in 1..n {
                let (ax, ay) = self.positions[i - 1];
                let (bx, by) = self.positions[i];
                let dx = bx - ax;
                let dy = by - ay;
                let dist = (dx * dx + dy * dy).sqrt().max(1e-6);
                let diff = (dist - self.segment_length) / dist;
                if i == 1 {
                    self.positions[i] = (bx - dx * diff, by - dy * diff);
                } else {
                    self.positions[i - 1] = (ax + dx * diff * 0.35, ay + dy * diff * 0.35);
                    self.positions[i] = (bx - dx * diff * 0.65, by - dy * diff * 0.65);
                }
            }
        }
        self.tick += 1;
    }
}

#[derive(Debug, Clone, Default)]
pub struct PhysicsCheckpointCache {
    pub checkpoints: BTreeMap<u64, PhysicsRibbonState>,
}

impl PhysicsCheckpointCache {
    pub fn bake(&mut self, state: &PhysicsRibbonState) {
        self.checkpoints.insert(state.tick, state.clone());
    }

    /// Deterministically replay from the nearest baked checkpoint `<= target_tick`.
    pub fn replay_to(
        &self,
        initial: &PhysicsRibbonState,
        target_tick: u64,
        anchor: (f64, f64),
        wind: (f64, f64),
        damping: f64,
    ) -> PhysicsRibbonState {
        let mut cur = self
            .checkpoints
            .range(..=target_tick)
            .next_back()
            .map(|(_, s)| s.clone())
            .unwrap_or_else(|| initial.clone());
        while cur.tick < target_tick {
            cur.step(anchor, wind, damping);
        }
        cur
    }
}

// ---------------------------------------------------------------------------
// 3. Unified `Visualizable` 2D Control-Line Projection for All 7 Matters
// ---------------------------------------------------------------------------

pub fn project_matter_visuals(
    matter: &Matter,
    origin: (f64, f64),
    port_values: &BTreeMap<PortId, Scalar>,
) -> Vec<VisualGuideLine> {
    let mut lines = Vec::new();
    match matter {
        Matter::SphereRig(sr) => {
            let r = 84.0;
            let yaw = (sr.yaw as f64 / 1000.0) * 0.9;
            let pitch = (sr.pitch as f64 / 1000.0) * 0.7;
            // Outer Loomis circle
            let mut ring = Vec::with_capacity(32);
            for i in 0..32 {
                let a = (i as f64 / 32.0) * std::f64::consts::TAU;
                ring.push((origin.0 + a.cos() * r, origin.1 + a.sin() * r));
            }
            lines.push(VisualGuideLine {
                tag: "sphere.rim",
                color_hex: "#38bdf8",
                pts: ring,
                closed: true,
                dashed: false,
            });
            // Vertical yaw meridian
            let mut merid = Vec::with_capacity(17);
            for i in 0..=16 {
                let t = (i as f64 / 16.0) * std::f64::consts::PI - std::f64::consts::FRAC_PI_2;
                let x = origin.0 + t.cos() * yaw.sin() * r;
                let y = origin.1 + t.sin() * r;
                merid.push((x, y));
            }
            lines.push(VisualGuideLine {
                tag: "sphere.meridian",
                color_hex: "#7dd3fc",
                pts: merid,
                closed: false,
                dashed: true,
            });
            // Horizontal pitch equator
            let mut eq = Vec::with_capacity(17);
            for i in 0..=16 {
                let t = (i as f64 / 16.0) * std::f64::consts::PI - std::f64::consts::FRAC_PI_2;
                let x = origin.0 + t.sin() * r;
                let y = origin.1 + t.cos() * pitch.sin() * r;
                eq.push((x, y));
            }
            lines.push(VisualGuideLine {
                tag: "sphere.equator",
                color_hex: "#7dd3fc",
                pts: eq,
                closed: false,
                dashed: true,
            });
            // Gaze cross
            let gx = origin.0 + yaw.sin() * r * 0.85;
            let gy = origin.1 + pitch.sin() * r * 0.85;
            lines.push(VisualGuideLine {
                tag: "sphere.gaze",
                color_hex: "#f59e0b",
                pts: vec![(gx - 8.0, gy), (gx + 8.0, gy)],
                closed: false,
                dashed: false,
            });
            lines.push(VisualGuideLine {
                tag: "sphere.gaze",
                color_hex: "#f59e0b",
                pts: vec![(gx, gy - 8.0), (gx, gy + 8.0)],
                closed: false,
                dashed: false,
            });
        }
        Matter::Skeleton(sk) => {
            let ik_x = *port_values.get(&1).unwrap_or(&320) as f64 * 0.14;
            let ik_y = *port_values.get(&2).unwrap_or(&-120) as f64 * 0.14;
            let target = (origin.0 + 48.0 + ik_x, origin.1 + ik_y);
            if let Ok(pose) = eval_skeleton_pose(sk, (origin.0 - 44.0, origin.1 + 10.0), (76.0, 68.0), target) {
                lines.push(VisualGuideLine {
                    tag: "skeleton.chain",
                    color_hex: "#38bdf8",
                    pts: pose.joints.clone(),
                    closed: false,
                    dashed: false,
                });
                for &(jx, jy) in &pose.joints {
                    let mut jr = Vec::with_capacity(12);
                    for i in 0..12 {
                        let a = (i as f64 / 12.0) * std::f64::consts::TAU;
                        jr.push((jx + a.cos() * 7.0, jy + a.sin() * 7.0));
                    }
                    lines.push(VisualGuideLine {
                        tag: "skeleton.joint",
                        color_hex: "#fbbf24",
                        pts: jr,
                        closed: true,
                        dashed: false,
                    });
                }
            }
        }
        Matter::Stage3D(st) => {
            let cx = origin.0 - (st.cam_x as f64) * 0.12;
            let cy = origin.1 - (st.cam_y as f64) * 0.12;
            let half_w = 115.0 * (1000.0 / (st.cam_z.max(250) as f64)).clamp(0.45, 1.5);
            let half_h = half_w * 0.62;
            lines.push(VisualGuideLine {
                tag: "stage3d.frustum",
                color_hex: "#38bdf8",
                pts: vec![
                    (cx - half_w, cy - half_h),
                    (cx + half_w, cy - half_h),
                    (cx + half_w, cy + half_h),
                    (cx - half_w, cy + half_h),
                ],
                closed: true,
                dashed: true,
            });
            lines.push(VisualGuideLine {
                tag: "stage3d.horizon",
                color_hex: "#94a3b8",
                pts: vec![(cx - half_w * 1.15, cy), (cx + half_w * 1.15, cy)],
                closed: false,
                dashed: true,
            });
        }
        Matter::Timeline(tl) => {
            let phase = eval_timeline_o1(tl, *port_values.get(&2).unwrap_or(&0) as usize).normalized_phase;
            let x0 = origin.0 - 120.0;
            let x1 = origin.0 + 120.0;
            let y = origin.1 + 115.0;
            lines.push(VisualGuideLine {
                tag: "timeline.rail",
                color_hex: "#64748b",
                pts: vec![(x0, y), (x1, y)],
                closed: false,
                dashed: false,
            });
            let px = x0 + (x1 - x0) * phase;
            lines.push(VisualGuideLine {
                tag: "timeline.playhead",
                color_hex: "#f59e0b",
                pts: vec![(px, y - 12.0), (px, y + 12.0)],
                closed: false,
                dashed: false,
            });
        }
        Matter::Particle(pm) => {
            let angle = *port_values.get(&2).unwrap_or(&0);
            let samples = eval_particles_seeded(pm, origin, angle, 24);
            let base = (angle as f64 / 1000.0) * std::f64::consts::PI - std::f64::consts::FRAC_PI_2;
            lines.push(VisualGuideLine {
                tag: "particle.cone",
                color_hex: "#38bdf8",
                pts: vec![
                    (origin.0 + (base - 0.42).cos() * 72.0, origin.1 + (base - 0.42).sin() * 72.0),
                    origin,
                    (origin.0 + (base + 0.42).cos() * 72.0, origin.1 + (base + 0.42).sin() * 72.0),
                ],
                closed: false,
                dashed: true,
            });
            for s in samples.iter().take(24) {
                lines.push(VisualGuideLine {
                    tag: "particle.spark",
                    color_hex: "#fbbf24",
                    pts: vec![(s.x, s.y), (s.x - s.vx * 0.08, s.y - s.vy * 0.08)],
                    closed: false,
                    dashed: false,
                });
            }
        }
        Matter::Bitmap(_bm) => {
            let bend = (*port_values.get(&1).unwrap_or(&0) as f64) * 0.06;
            let twist = (*port_values.get(&2).unwrap_or(&0) as f64) * 0.04;
            lines.push(VisualGuideLine {
                tag: "bitmap.cage",
                color_hex: "#38bdf8",
                pts: vec![
                    (origin.0 - 84.0 + twist, origin.1 - 64.0 + bend),
                    (origin.0 + 84.0 - twist, origin.1 - 64.0 - bend),
                    (origin.0 + 84.0 + twist, origin.1 + 64.0 - bend),
                    (origin.0 - 84.0 - twist, origin.1 + 64.0 + bend),
                ],
                closed: true,
                dashed: true,
            });
        }
        Matter::PhysicsStep(ph) => {
            let wx = *port_values.get(&1).unwrap_or(&220) as f64 * 0.05;
            let wy = *port_values.get(&2).unwrap_or(&0) as f64 * 0.05;
            let mut ribbon = PhysicsRibbonState::new((origin.0, origin.1 - 64.0), 7, 22.0);
            for _ in 0..18 {
                ribbon.step((origin.0, origin.1 - 64.0), (wx, wy), ph.damping);
            }
            lines.push(VisualGuideLine {
                tag: "physics.ribbon",
                color_hex: "#38bdf8",
                pts: ribbon.positions,
                closed: false,
                dashed: false,
            });
            lines.push(VisualGuideLine {
                tag: "physics.wind",
                color_hex: "#fbbf24",
                pts: vec![
                    (origin.0 - 95.0, origin.1 - 75.0),
                    (origin.0 - 95.0 + wx * 3.0, origin.1 - 75.0 + wy * 3.0),
                ],
                closed: false,
                dashed: true,
            });
        }
        Matter::ActionTimeline(at) => {
            let phase = if at.id == 11 {
                let sel = sphere_to_dual_selectors(
                    *port_values.get(&1).unwrap_or(&180),
                    *port_values.get(&2).unwrap_or(&-80),
                    1000,
                    1000,
                );
                sel.frame_h as f64 / 1000.0
            } else if at.id == 12 {
                let sel = sphere_to_dual_selectors(
                    *port_values.get(&1).unwrap_or(&180),
                    *port_values.get(&2).unwrap_or(&-80),
                    1000,
                    1000,
                );
                sel.frame_v as f64 / 1000.0
            } else if let Some(&tick_port) = port_values.get(&1) {
                (tick_port as f64 / 1000.0).clamp(0.0, 1.0)
            } else if at.duration_ticks > 0 {
                (at.cursor_tick as f64 / at.duration_ticks as f64).clamp(0.0, 1.0)
            } else {
                0.0
            };
            let x0 = origin.0 - 120.0;
            let x1 = origin.0 + 120.0;
            let lane_idx = if at.is_main_default { 0.0 } else { ((at.id % 4) + 1) as f64 };
            let y = origin.1 + 108.0 + lane_idx * 10.0;
            lines.push(VisualGuideLine {
                tag: if at.is_main_default { "actionTimeline.main" } else { "actionTimeline.branch" },
                color_hex: if at.is_main_default { "#f59e0b" } else { "#38bdf8" },
                pts: vec![(x0, y), (x1, y)],
                closed: false,
                dashed: !at.is_main_default,
            });
            lines.push(VisualGuideLine {
                tag: "actionTimeline.origin",
                color_hex: "#e2e8f0",
                pts: vec![(x0, y - 5.0), (x0, y + 5.0)],
                closed: false,
                dashed: false,
            });
            let px = x0 + (x1 - x0) * phase;
            lines.push(VisualGuideLine {
                tag: "actionTimeline.playhead",
                color_hex: if at.is_main_default { "#fbbf24" } else { "#34d399" },
                pts: vec![(px, y - 8.0), (px, y + 8.0)],
                closed: false,
                dashed: false,
            });
        }
        Matter::FrameSelector(fs) => {
            let entry_ids: Vec<u32> = if fs.entries.is_empty() {
                vec![fs.target_timeline]
            } else {
                fs.entries.iter().map(|e| e.timeline_id).collect()
            };
            let has_hv = entry_ids.contains(&11) || entry_ids.contains(&12);
            if has_hv {
                let sel = sphere_to_dual_selectors(
                    *port_values.get(&1).unwrap_or(&180),
                    *port_values.get(&2).unwrap_or(&-80),
                    1000,
                    1000,
                );
                if entry_ids.contains(&11) {
                    let x0 = origin.0 - 110.0;
                    let x1 = origin.0 + 110.0;
                    let y = origin.1 + 105.0;
                    let cx = x0 + (x1 - x0) * (sel.frame_h as f64 / 1000.0);
                    let w_half = ((x1 - x0) * 0.5) * (sel.weight_h as f64 / 1000.0);
                    lines.push(VisualGuideLine {
                        tag: "frameSelector.h.rail",
                        color_hex: "#38bdf8",
                        pts: vec![(x0, y), (x1, y)],
                        closed: false,
                        dashed: false,
                    });
                    lines.push(VisualGuideLine {
                        tag: "frameSelector.h.weight",
                        color_hex: "#fbbf24",
                        pts: vec![(origin.0 - w_half, y - 4.0), (origin.0 + w_half, y - 4.0)],
                        closed: false,
                        dashed: false,
                    });
                    lines.push(VisualGuideLine {
                        tag: "frameSelector.h.cursor",
                        color_hex: "#f8fafc",
                        pts: vec![(cx, y - 9.0), (cx, y + 9.0)],
                        closed: false,
                        dashed: false,
                    });
                }
                if entry_ids.contains(&12) {
                    let x = origin.0 + 115.0;
                    let y0 = origin.1 - 105.0;
                    let y1 = origin.1 + 105.0;
                    let cy = y0 + (y1 - y0) * (sel.frame_v as f64 / 1000.0);
                    let w_half = ((y1 - y0) * 0.5) * (sel.weight_v as f64 / 1000.0);
                    lines.push(VisualGuideLine {
                        tag: "frameSelector.v.rail",
                        color_hex: "#a78bfa",
                        pts: vec![(x, y0), (x, y1)],
                        closed: false,
                        dashed: false,
                    });
                    lines.push(VisualGuideLine {
                        tag: "frameSelector.v.weight",
                        color_hex: "#34d399",
                        pts: vec![(x + 4.0, origin.1 - w_half), (x + 4.0, origin.1 + w_half)],
                        closed: false,
                        dashed: false,
                    });
                    lines.push(VisualGuideLine {
                        tag: "frameSelector.v.cursor",
                        color_hex: "#f8fafc",
                        pts: vec![(x - 9.0, cy), (x + 9.0, cy)],
                        closed: false,
                        dashed: false,
                    });
                }
            } else {
                let tick_phase = (*port_values.get(&1).unwrap_or(&(fs.frame_tick as i64)) as f64 / 1000.0).clamp(0.0, 1.0);
                let weight_ratio = (*port_values.get(&3).unwrap_or(&(fs.weight as i64)) as f64 / 1000.0).clamp(0.0, 1.0);
                let x0 = origin.0 - 120.0;
                let x1 = origin.0 + 120.0;
                let y = origin.1 + 98.0;
                let cx = x0 + (x1 - x0) * tick_phase;
                lines.push(VisualGuideLine {
                    tag: "frameSelector.rail",
                    color_hex: "#2dd4bf",
                    pts: vec![(x0, y), (x1, y)],
                    closed: false,
                    dashed: false,
                });
                lines.push(VisualGuideLine {
                    tag: "frameSelector.weight",
                    color_hex: "#fbbf24",
                    pts: vec![(x0, y - 4.0), (x0 + (x1 - x0) * weight_ratio, y - 4.0)],
                    closed: false,
                    dashed: false,
                });
                lines.push(VisualGuideLine {
                    tag: "frameSelector.cursor",
                    color_hex: "#f8fafc",
                    pts: vec![(cx, y - 9.0), (cx, y + 9.0)],
                    closed: false,
                    dashed: false,
                });
            }
        }
    }
    lines
}

// ---------------------------------------------------------------------------
// 4. All 8 Canonical `@std/*` Starter `EncapsulatedAsset` Presets (RFC-003 §5)
// ---------------------------------------------------------------------------

pub const STD_STARTER_IDS: [&str; 8] = [
    "@std/portrait_diffusion_canvas",
    "@std/avatar_sphere_head",
    "@std/character_multiskeleton",
    "@std/stage3d_parallax_camera",
    "@std/timeline_clip_rig",
    "@std/bitmap_warp_card",
    "@std/particle_fx_emitter",
    "@std/hair_ribbon_physics",
];

fn port_cont(port_id: PortId, name: &str, min_val: Scalar, max_val: Scalar) -> PortSpec {
    PortSpec {
        port_id,
        name: name.to_string(),
        min_val,
        max_val,
        domain: PortDomain::Continuous,
    }
}

fn port_fin(port_id: PortId, name: &str, count: u32) -> PortSpec {
    PortSpec {
        port_id,
        name: name.to_string(),
        min_val: 0,
        max_val: (count.saturating_sub(1)) as Scalar,
        domain: PortDomain::DiscreteFin(count),
    }
}

/// Helper: build a well-formed 2-face shared-edge closed `CurveComplex` (6 vertices, 7 edges, 2 faces)
/// where edge 2 is shared between Face 1 (primary) and Face 2 (overlay/accent) with bilateral colors.
fn build_shared_two_face_complex(
    pts: [(Scalar, Scalar); 6],
    left_c: [f64; 4],
    right_c: [f64; 4],
    accent_c: [f64; 4],
    softness: f64,
    fill_primary: FillStyle,
    fill_secondary: FillStyle,
) -> CurveComplex {
    let mut cc = CurveComplex::new();
    for (idx, &(x, y)) in pts.iter().enumerate() {
        cc.vertices.push(Vertex::new((idx + 1) as u32, x, y, 200));
    }
    let w1 = PosWeight::new(1.0).expect("valid pos weight");
    let c_main = BilateralColor::new(left_c, right_c, softness).expect("valid bilateral");
    let c_seam = BilateralColor::new(right_c, accent_c, softness * 1.4).expect("valid bilateral");
    let c_acc = BilateralColor::new(accent_c, [0.08, 0.11, 0.17, 1.0], softness).expect("valid");

    let edge_defs: [(u32, u32, u32, Scalar, Scalar, BilateralColor); 7] = [
        (1, 1, 2, (pts[0].0 + pts[1].0) / 2, (pts[0].1 + pts[1].1) / 2 - 220, c_main.clone()),
        (2, 2, 3, (pts[1].0 + pts[2].0) / 2 + 120, (pts[1].1 + pts[2].1) / 2, c_seam.clone()),
        (3, 3, 4, (pts[2].0 + pts[3].0) / 2, (pts[2].1 + pts[3].1) / 2 + 220, c_main.clone()),
        (4, 4, 1, (pts[3].0 + pts[0].0) / 2 - 140, (pts[3].1 + pts[0].1) / 2, c_main),
        (5, 2, 5, (pts[1].0 + pts[4].0) / 2, (pts[1].1 + pts[4].1) / 2 - 140, c_acc.clone()),
        (6, 5, 6, (pts[4].0 + pts[5].0) / 2 + 160, (pts[4].1 + pts[5].1) / 2, c_acc.clone()),
        (7, 6, 3, (pts[5].0 + pts[2].0) / 2, (pts[5].1 + pts[2].1) / 2 + 140, c_acc),
    ];

    for (id, vs, ve, cx, cy, col) in edge_defs {
        cc.edges.push(CurveEdge {
            id,
            v_start: vs,
            v_end: ve,
            ctrl_x: cx,
            ctrl_y: cy,
            ctrl_rho: 200,
            pos_weight: w1,
            color_start: col.clone(),
            color_end: col,
            topo_epoch: 1,
        });
    }

    // Face 1: 1 -> 2 -> 3 -> 4 -> 1
    cc.faces.push(Face {
        id: 1,
        half_edges: vec![
            HalfEdge::new(1, true),
            HalfEdge::new(2, true),
            HalfEdge::new(3, true),
            HalfEdge::new(4, true),
        ],
        fill: fill_primary,
        topo_epoch: 1,
    });
    // Face 2 (shares edge 2 in reverse!): 2 -> 5 -> 6 -> 3 -> 2
    cc.faces.push(Face {
        id: 2,
        half_edges: vec![
            HalfEdge::new(5, true),
            HalfEdge::new(6, true),
            HalfEdge::new(7, true),
            HalfEdge::new(2, false),
        ],
        fill: fill_secondary,
        topo_epoch: 1,
    });
    cc
}

/// Build one of the 8 canonical `@std/*` starter `EncapsulatedAsset` presets (RFC-003 §5).
pub fn create_starter_asset(id: &str) -> Result<EncapsulatedAsset, String> {
    let mut port_values = BTreeMap::new();
    let asset = match id {
        "@std/portrait_diffusion_canvas" => {
            port_values.insert(1, 380);
            port_values.insert(2, 620);
            EncapsulatedAsset {
                asset_id: 101,
                name: id.to_string(),
                private_complex: build_shared_two_face_complex(
                    [(-900, -700), (150, -820), (180, 780), (-860, 700), (960, -560), (920, 620)],
                    [0.95, 0.78, 0.68, 1.0],
                    [0.82, 0.56, 0.48, 1.0],
                    [0.29, 0.36, 0.56, 0.9],
                    14.0,
                    FillStyle::DiffusionHarmonic,
                    FillStyle::DiffusionHarmonic,
                ),
                private_matters: Vec::new(),
                public_ports: vec![
                    port_cont(1, "shading.softness", 0, 1000),
                    port_cont(2, "shadow.opacity", 0, 1000),
                ],
                port_values,
            }
        }
        "@std/avatar_sphere_head" => {
            for (pid, val) in [(1, 180), (2, -80), (3, 0), (4, 150), (5, 0), (6, 0)] {
                port_values.insert(pid, val);
            }
            let init_sel = sphere_to_dual_selectors(180, -80, 1000, 1000);
            EncapsulatedAsset {
                asset_id: 102,
                name: id.to_string(),
                private_complex: build_shared_two_face_complex(
                    [(-780, -760), (100, -880), (100, 820), (-740, 680), (880, -680), (820, 640)],
                    [0.96, 0.82, 0.72, 1.0],
                    [0.88, 0.66, 0.58, 1.0],
                    [0.24, 0.64, 0.88, 1.0],
                    10.0,
                    FillStyle::DiffusionHarmonic,
                    FillStyle::DiffusionHarmonic,
                ),
                private_matters: vec![
                    Matter::SphereRig(SphereRigMatter {
                        id: 10,
                        yaw: 180,
                        pitch: -80,
                        roll: 0,
                        anchor_count: 4,
                        blend_mode: BlendDomain::Isomorphic(sphere_rig_simplex_weights(180, -80)),
                    }),
                    Matter::ActionTimeline(ActionTimelineMatter {
                        id: 11,
                        name: "turn.horizontal".to_string(),
                        parent_origin: None,
                        is_main_default: false,
                        cursor_tick: init_sel.frame_h,
                        duration_ticks: 1000,
                        looping: false,
                        topo_epoch: 1,
                        tracks: Vec::new(),
                    }),
                    Matter::ActionTimeline(ActionTimelineMatter {
                        id: 12,
                        name: "tilt.vertical".to_string(),
                        parent_origin: None,
                        is_main_default: false,
                        cursor_tick: init_sel.frame_v,
                        duration_ticks: 1000,
                        looping: false,
                        topo_epoch: 1,
                        tracks: Vec::new(),
                    }),
                    Matter::FrameSelector(FrameSelectorMatter {
                        id: 13,
                        name: "selector.head".to_string(),
                        target_timeline: 11,
                        frame_tick: init_sel.frame_h,
                        weight: init_sel.weight_h,
                        min_tick: 0,
                        max_tick: 1000,
                        entries: vec![
                            FrameSelectorEntry {
                                timeline_id: 11,
                                frame_tick: init_sel.frame_h,
                                weight: init_sel.weight_h,
                                min_tick: Some(0),
                                max_tick: Some(1000),
                            },
                            FrameSelectorEntry {
                                timeline_id: 12,
                                frame_tick: init_sel.frame_v,
                                weight: init_sel.weight_v,
                                min_tick: Some(0),
                                max_tick: Some(1000),
                            },
                        ],
                    }),
                ],
                public_ports: vec![
                    port_cont(1, "head.yaw", -1000, 1000),
                    port_cont(2, "head.pitch", -1000, 1000),
                    port_cont(3, "head.roll", -1000, 1000),
                    port_cont(4, "mouth.open", 0, 1000),
                    port_cont(5, "blink.left", 0, 1000),
                    port_cont(6, "blink.right", 0, 1000),
                ],
                port_values,
            }
        }
        "@std/character_multiskeleton" => {
            port_values.insert(1, 320);
            port_values.insert(2, -120);
            port_values.insert(3, 0);
            EncapsulatedAsset {
                asset_id: 103,
                name: id.to_string(),
                private_complex: build_shared_two_face_complex(
                    [(-820, -640), (60, -680), (80, 680), (-780, 640), (920, -340), (880, 460)],
                    [0.24, 0.56, 0.86, 1.0],
                    [0.16, 0.34, 0.60, 1.0],
                    [0.95, 0.72, 0.36, 1.0],
                    8.0,
                    FillStyle::DiffusionHarmonic,
                    FillStyle::Solid([0.92, 0.68, 0.32, 1.0]),
                ),
                private_matters: vec![Matter::Skeleton(SkeletonMatter {
                    id: 20,
                    num_variants: 3,
                    active_variant: 0,
                    joint_angles: vec![120, -240],
                    bone_radii: vec![220, 180],
                    bend_signs: vec![true, false],
                })],
                public_ports: vec![
                    port_cont(1, "arm.ik_x", -1000, 1000),
                    port_cont(2, "arm.ik_y", -1000, 1000),
                    port_fin(3, "body.pose_variant", 3),
                ],
                port_values,
            }
        }
        "@std/stage3d_parallax_camera" => {
            for (pid, val) in [(1, 140), (2, -60), (3, 950), (4, 600), (5, 750)] {
                port_values.insert(pid, val);
            }
            EncapsulatedAsset {
                asset_id: 104,
                name: id.to_string(),
                private_complex: build_shared_two_face_complex(
                    [(-980, -620), (140, -720), (140, 720), (-980, 620), (980, -480), (980, 480)],
                    [0.18, 0.30, 0.52, 1.0],
                    [0.26, 0.58, 0.82, 1.0],
                    [0.94, 0.62, 0.38, 1.0],
                    12.0,
                    FillStyle::DiffusionHarmonic,
                    FillStyle::DiffusionHarmonic,
                ),
                private_matters: vec![
                    Matter::Stage3D(Stage3DMatter {
                        id: 30,
                        cam_x: 140,
                        cam_y: -60,
                        cam_z: 950,
                        cam_yaw: 0,
                        cam_pitch: 0,
                        focus_dist: 750,
                        z_near: 10,
                    }),
                    Matter::SphereRig(SphereRigMatter {
                        id: 31,
                        yaw: 140,
                        pitch: -60,
                        roll: 0,
                        anchor_count: 4,
                        blend_mode: BlendDomain::Isomorphic(sphere_rig_simplex_weights(140, -60)),
                    }),
                ],
                public_ports: vec![
                    port_cont(1, "cam.x", -1000, 1000),
                    port_cont(2, "cam.y", -1000, 1000),
                    port_cont(3, "cam.z", 100, 2000),
                    port_cont(4, "cam.fov", 200, 1200),
                    port_cont(5, "cam.focus_dist", 100, 2000),
                ],
                port_values,
            }
        }
        "@std/timeline_clip_rig" => {
            port_values.insert(1, 250);
            port_values.insert(2, 0);
            port_values.insert(3, 1000);
            EncapsulatedAsset {
                asset_id: 105,
                name: id.to_string(),
                private_complex: build_shared_two_face_complex(
                    [(-760, -560), (0, -740), (0, 620), (-760, 560), (760, -560), (760, 560)],
                    [0.22, 0.72, 0.64, 1.0],
                    [0.16, 0.44, 0.56, 1.0],
                    [0.96, 0.78, 0.34, 1.0],
                    9.0,
                    FillStyle::DiffusionHarmonic,
                    FillStyle::DiffusionHarmonic,
                ),
                private_matters: vec![
                    Matter::ActionTimeline(ActionTimelineMatter {
                        id: 40,
                        name: "main.global".to_string(),
                        parent_origin: None,
                        is_main_default: true,
                        cursor_tick: TICKS_PER_SECOND / 4,
                        duration_ticks: TICKS_PER_SECOND,
                        looping: true,
                        topo_epoch: 1,
                        tracks: Vec::new(),
                    }),
                    Matter::ActionTimeline(ActionTimelineMatter {
                        id: 41,
                        name: "action.wave".to_string(),
                        parent_origin: Some((40, 0)),
                        is_main_default: false,
                        cursor_tick: TICKS_PER_SECOND / 4,
                        duration_ticks: TICKS_PER_SECOND,
                        looping: true,
                        topo_epoch: 1,
                        tracks: Vec::new(),
                    }),
                    Matter::ActionTimeline(ActionTimelineMatter {
                        id: 42,
                        name: "action.jump".to_string(),
                        parent_origin: Some((40, 0)),
                        is_main_default: false,
                        cursor_tick: 0,
                        duration_ticks: TICKS_PER_SECOND,
                        looping: false,
                        topo_epoch: 1,
                        tracks: Vec::new(),
                    }),
                    Matter::FrameSelector(FrameSelectorMatter {
                        id: 43,
                        name: "selector.clip".to_string(),
                        target_timeline: 40,
                        frame_tick: 250,
                        weight: 1000,
                        min_tick: 0,
                        max_tick: TICKS_PER_SECOND,
                        entries: vec![
                            FrameSelectorEntry {
                                timeline_id: 40,
                                frame_tick: 250,
                                weight: 1000,
                                min_tick: Some(0),
                                max_tick: Some(TICKS_PER_SECOND),
                            },
                            FrameSelectorEntry {
                                timeline_id: 41,
                                frame_tick: 250,
                                weight: 0,
                                min_tick: Some(0),
                                max_tick: Some(TICKS_PER_SECOND),
                            },
                            FrameSelectorEntry {
                                timeline_id: 42,
                                frame_tick: 0,
                                weight: 0,
                                min_tick: Some(0),
                                max_tick: Some(TICKS_PER_SECOND),
                            },
                        ],
                    }),
                ],
                public_ports: vec![
                    port_cont(1, "timeline.tick", 0, 1000),
                    port_fin(2, "clip.active", 3),
                    port_cont(3, "selector.weight", 0, 1000),
                ],
                port_values,
            }
        }
        "@std/bitmap_warp_card" => {
            port_values.insert(1, 180);
            port_values.insert(2, -120);
            port_values.insert(3, 920);
            EncapsulatedAsset {
                asset_id: 106,
                name: id.to_string(),
                private_complex: build_shared_two_face_complex(
                    [(-860, -640), (0, -640), (0, 640), (-860, 640), (860, -640), (860, 640)],
                    [0.28, 0.54, 0.88, 1.0],
                    [0.42, 0.76, 0.92, 1.0],
                    [0.64, 0.48, 0.90, 1.0],
                    6.0,
                    FillStyle::MatterTexture(50),
                    FillStyle::DiffusionHarmonic,
                ),
                private_matters: vec![Matter::Bitmap(BitmapMatter {
                    id: 50,
                    blob_ref: "blobs/std_bitmap_card_v1.rgba".to_string(),
                    width: 64,
                    height: 64,
                })],
                public_ports: vec![
                    port_cont(1, "warp.bend", -1000, 1000),
                    port_cont(2, "warp.twist", -1000, 1000),
                    port_cont(3, "opacity", 0, 1000),
                ],
                port_values,
            }
        }
        "@std/particle_fx_emitter" => {
            port_values.insert(1, 680);
            port_values.insert(2, 0);
            port_values.insert(3, 42);
            EncapsulatedAsset {
                asset_id: 107,
                name: id.to_string(),
                private_complex: build_shared_two_face_complex(
                    [(-620, -480), (0, -680), (0, 620), (-620, 480), (620, -480), (620, 480)],
                    [0.95, 0.52, 0.22, 1.0],
                    [0.98, 0.82, 0.34, 1.0],
                    [0.44, 0.24, 0.62, 1.0],
                    16.0,
                    FillStyle::DiffusionHarmonic,
                    FillStyle::DiffusionHarmonic,
                ),
                private_matters: vec![Matter::Particle(ParticleMatter {
                    id: 60,
                    seed: 42,
                    capacity: 48,
                    rate: 680.0,
                })],
                public_ports: vec![
                    port_cont(1, "emit.rate", 0, 1000),
                    port_cont(2, "emit.angle", -1000, 1000),
                    port_cont(3, "emit.seed", 1, 9999),
                ],
                port_values,
            }
        }
        "@std/hair_ribbon_physics" => {
            for (pid, val) in [(1, 260), (2, -40), (3, 860), (4, 240)] {
                port_values.insert(pid, val);
            }
            EncapsulatedAsset {
                asset_id: 108,
                name: id.to_string(),
                private_complex: build_shared_two_face_complex(
                    [(-740, -760), (120, -800), (160, 740), (-700, 660), (820, -640), (900, 780)],
                    [0.24, 0.34, 0.62, 1.0],
                    [0.36, 0.56, 0.88, 1.0],
                    [0.52, 0.78, 0.96, 1.0],
                    11.0,
                    FillStyle::DiffusionHarmonic,
                    FillStyle::DiffusionHarmonic,
                ),
                private_matters: vec![
                    Matter::Skeleton(SkeletonMatter {
                        id: 70,
                        num_variants: 2,
                        active_variant: 0,
                        joint_angles: vec![80, 140],
                        bone_radii: vec![160, 120],
                        bend_signs: vec![true, true],
                    }),
                    Matter::PhysicsStep(PhysicsStepMatter {
                        id: 71,
                        damping: 0.86,
                        checkpoint_tick: 240,
                    }),
                ],
                public_ports: vec![
                    port_cont(1, "wind.x", -1000, 1000),
                    port_cont(2, "wind.y", -1000, 1000),
                    port_cont(3, "sim.damping", 50, 980),
                    port_cont(4, "sim.bake_checkpoint", 0, 1000),
                ],
                port_values,
            }
        }
        other => return Err(format!("unknown @std starter asset '{}'", other)),
    };
    asset.validate()?;
    Ok(asset)
}

pub fn create_all_starter_assets() -> Result<Vec<EncapsulatedAsset>, String> {
    let mut out = Vec::with_capacity(STD_STARTER_IDS.len());
    for id in STD_STARTER_IDS {
        out.push(create_starter_asset(id)?);
    }
    Ok(out)
}

/// Materialize a canonical `@std/*` starter asset into a complete `WorldState` with
/// `SceneTree`, `clip_face`, 4-state `BlendMode`, `WarpDAG`, and `PublicInterface`.
pub fn materialize_starter_world(id: &str) -> Result<WorldState, String> {
    let asset = create_starter_asset(id)?;
    let mut w = WorldState::empty();
    w.complex = asset.private_complex.clone();
    w.matters = asset.private_matters.clone();
    w.public_ports = asset.public_ports.clone();
    w.port_values = asset.port_values.clone();
    w.assets = vec![asset.clone()];

    // Acyclic WarpDAG when 2+ matters compose (e.g., SphereRig -> Dual FrameSelectors,
    // Multiverse ActionTimeline -> FrameSelector, Stage3D -> SphereRig, or Skeleton -> PhysicsStep).
    if id == "@std/avatar_sphere_head" {
        w.warp_edges.push(WarpEdge { driver: 10, target: 13 });
        w.warp_edges.push(WarpEdge { driver: 10, target: 14 });
        w.warp_rank.insert(10, 1);
        w.warp_rank.insert(13, 2);
        w.warp_rank.insert(14, 2);
        w.warp_rank.insert(11, 3);
        w.warp_rank.insert(12, 3);
    } else if id == "@std/timeline_clip_rig" {
        w.warp_edges.push(WarpEdge { driver: 40, target: 41 });
        w.warp_edges.push(WarpEdge { driver: 43, target: 41 });
        w.warp_rank.insert(40, 1);
        w.warp_rank.insert(43, 1);
        w.warp_rank.insert(41, 2);
        w.warp_rank.insert(42, 2);
    } else if w.matters.len() >= 2 {
        let drv = w.matters[0].id();
        let tgt = w.matters[1].id();
        w.warp_edges.push(WarpEdge {
            driver: drv,
            target: tgt,
        });
        w.warp_rank.insert(drv, 1);
        w.warp_rank.insert(tgt, 2);
    }

    let secondary_blend = match id {
        "@std/portrait_diffusion_canvas" => BlendMode::Multiply,
        "@std/particle_fx_emitter" => BlendMode::Add,
        "@std/bitmap_warp_card" => BlendMode::Screen,
        _ => BlendMode::Normal,
    };
    let secondary_clip = if id == "@std/portrait_diffusion_canvas" {
        Some(1)
    } else {
        None
    };

    let mut children = vec![
        SceneNode {
            id: 1,
            visible: true,
            opacity: 1000,
            blend: BlendMode::Normal,
            clip_face: None,
            payload: DrawPayload::Faces(vec![1]),
            children: Vec::new(),
            asset_ref: None,
        asset_kind: None,
            sealed: false,
        },
        SceneNode {
            id: 2,
            visible: true,
            opacity: if id == "@std/portrait_diffusion_canvas" { 620 } else { 920 },
            blend: secondary_blend,
            clip_face: secondary_clip,
            payload: DrawPayload::Faces(vec![2]),
            children: Vec::new(),
            asset_ref: None,
        asset_kind: None,
            sealed: false,
        },
        SceneNode {
            id: 3,
            visible: true,
            opacity: 1000,
            blend: BlendMode::Normal,
            clip_face: None,
            payload: DrawPayload::Edges(w.complex.edges.iter().map(|e| e.id).collect()),
            children: Vec::new(),
            asset_ref: None,
        asset_kind: None,
            sealed: false,
        },
    ];
    for (idx, m) in w.matters.iter().enumerate() {
        children.push(SceneNode {
            id: 10 + idx as u32,
            visible: true,
            opacity: 1000,
            blend: BlendMode::Normal,
            clip_face: None,
            payload: DrawPayload::MatterVisual(m.id()),
            children: Vec::new(),
            asset_ref: None,
        asset_kind: None,
            sealed: false,
        });
    }
    w.scene = SceneNode {
        id: 0,
        visible: true,
        opacity: 1000,
        blend: BlendMode::Normal,
        clip_face: None,
        payload: DrawPayload::Empty,
        children,
        asset_ref: None,
        asset_kind: None,
        sealed: false,
    };
    w.sync_epochs_from_complex();
    w.validate_well_formed()?;
    Ok(w)
}

/// Builder v1 -> v2 artwork overhaul on an `EncapsulatedAsset`:
/// atomically splits the shared seam edge (`EdgeId 2`) via exact rational de Casteljau
/// subdivision (adding a new interior vertex `id = 99` and sub-edges `101, 102`),
/// while preserving the exact `public_ports` signature and current `port_values`.
/// Enables `worldUpgrade_preserves_driver_script` regression testing!
pub fn upgrade_starter_asset_v2(asset: &EncapsulatedAsset) -> Result<EncapsulatedAsset, String> {
    let orig = asset
        .private_complex
        .find_edge(2)
        .ok_or_else(|| format!("asset '{}' missing seam edge 2 for v2 upgrade", asset.name))?
        .clone();
    let split = asset.private_complex.compute_rational_split(2, 0.5, 99)?;
    let upgraded_complex = split_complex_edge(
        &asset.private_complex,
        &orig,
        split.v_mid,
        101,
        102,
        split.ctrl1,
        split.ctrl2,
        split.w1,
        split.w2,
        split.c_mid,
    );

    let upgraded = EncapsulatedAsset {
        asset_id: asset.asset_id,
        name: format!("{}@v2", asset.name),
        private_complex: upgraded_complex,
        private_matters: asset.private_matters.clone(),
        public_ports: asset.public_ports.clone(),
        port_values: asset.port_values.clone(),
    };
    upgraded.validate()?;
    Ok(upgraded)
}
