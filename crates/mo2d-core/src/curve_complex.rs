// SPDX-License-Identifier: MIT OR Apache-2.0
//! mo2d v9.0 Axiom 1 — Pure 2D Curve Complex (`CurveComplex`).
//!
//! 1:1 Rust zero-dependency mirror of `formal/Mo2dV9/CurveComplex.lean` and RFC-001 §2:
//! - Pure 2D `(V, E, F)` topology with zero layer-parent pointers, clip flags, or editor bits.
//! - Dual-buffered `Vertex` (`x, y, rho` + `prev_x, prev_y, prev_rho`) in exact integer
//!   milli-units (`Scalar = i64`), forming an exact Abelian snapshot-basis `Deform` group.
//! - Static strictly positive rational weight (`PosWeight > 0`) on quadratic rational Bézier edges.
//! - Unified `BilateralColor` optical fiber at edge endpoints (solid/gradient strokes & Diffusion Curves).
//! - Shared-edge oriented `HalfEdge` boundaries on closed `Face` regions (`StrictFaceClosed`).
//! - Atomic shared-edge splitting (`split_complex_edge`) and rational de Casteljau subdivision.

use std::collections::BTreeSet;

pub type VertexId = u32;
pub type EdgeId = u32;
pub type FaceId = u32;
pub type NodeId = u32;
pub type MatterId = u32;
pub type PortId = u32;
pub type AgentId = u32;
pub type BranchId = u32;
pub type Epoch = u64;

/// Exact fixed-point scalar (milli-units) for the bit-exact discrete kernel.
pub type Scalar = i64;

/// Bilateral optical fiber sample at an edge endpoint.
/// When `left == right`, degenerates to a standard gradient brushstroke;
/// when `left != right`, acts as a Diffusion Curve boundary across adjacent faces.
#[derive(Debug, Clone, PartialEq)]
pub struct BilateralColor {
    pub left: [f64; 4],
    pub right: [f64; 4],
    pub softness: f64,
}

impl BilateralColor {
    pub fn new(left: [f64; 4], right: [f64; 4], softness: f64) -> Result<Self, String> {
        let c = Self { left, right, softness };
        c.validate()?;
        Ok(c)
    }

    pub fn symmetric(rgba: [f64; 4], softness: f64) -> Result<Self, String> {
        Self::new(rgba, rgba, softness)
    }

    pub fn validate(&self) -> Result<(), String> {
        for (idx, &v) in self.left.iter().enumerate() {
            if !v.is_finite() || v < 0.0 {
                return Err(format!("BilateralColor.left[{}] must be finite and >= 0, got {}", idx, v));
            }
        }
        for (idx, &v) in self.right.iter().enumerate() {
            if !v.is_finite() || v < 0.0 {
                return Err(format!("BilateralColor.right[{}] must be finite and >= 0, got {}", idx, v));
            }
        }
        if !self.softness.is_finite() || self.softness < 0.0 {
            return Err(format!("BilateralColor.softness must be finite and >= 0, got {}", self.softness));
        }
        Ok(())
    }

    /// Linearly interpolate two bilateral colors at parameter `u` in `[0, 1]`.
    pub fn lerp(&self, other: &Self, u: f64) -> Self {
        let t = u.clamp(0.0, 1.0);
        let omt = 1.0 - t;
        let mut left = [0.0; 4];
        let mut right = [0.0; 4];
        for i in 0..4 {
            left[i] = self.left[i] * omt + other.left[i] * t;
            right[i] = self.right[i] * omt + other.right[i] * t;
        }
        Self {
            left,
            right,
            softness: self.softness * omt + other.softness * t,
        }
    }
}

/// Strictly positive rational weight (`w > 0.0`), static in dynamics and closed under
/// perspective camera homographies (for `layer_z > z_near`).
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct PosWeight(f64);

impl PosWeight {
    pub fn new(value: f64) -> Result<Self, String> {
        if !value.is_finite() || value <= 0.0 {
            return Err(format!("PosWeight must be finite and strictly > 0, got {}", value));
        }
        Ok(Self(value))
    }

    /// Mirrors Lean `PosWeight { posVal : Nat }` where `toNat = posVal + 1 > 0`.
    pub fn from_pos_val(pos_val: u64) -> Self {
        Self((pos_val.saturating_add(1)) as f64)
    }

    pub fn value(self) -> f64 {
        self.0
    }
}

/// Dual-buffered 2D topological vertex supporting T-junctions, Y-junctions, and shared-edge seams.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Vertex {
    pub id: VertexId,
    pub x: Scalar,
    pub y: Scalar,
    pub rho: Scalar,
    pub prev_x: Scalar,
    pub prev_y: Scalar,
    pub prev_rho: Scalar,
    pub topo_epoch: Epoch,
}

impl Vertex {
    pub fn new(id: VertexId, x: Scalar, y: Scalar, rho: Scalar) -> Self {
        Self {
            id,
            x,
            y,
            rho,
            prev_x: x,
            prev_y: y,
            prev_rho: rho,
            topo_epoch: 1,
        }
    }

    /// Exact Abelian snapshot-basis deform (`prev_only = false`: gauge-covariant;
    /// `prev_only = true`: contravariant slingshot).
    /// Mirrors `Vertex.deform` in `formal/Mo2dV9/CurveComplex.lean`.
    pub fn deform(&self, d: VertexDelta, prev_only: bool) -> Self {
        if prev_only {
            Self {
                prev_x: self.prev_x + d.dx,
                prev_y: self.prev_y + d.dy,
                prev_rho: self.prev_rho + d.drho,
                ..self.clone()
            }
        } else {
            Self {
                x: self.x + d.dx,
                y: self.y + d.dy,
                rho: self.rho + d.drho,
                prev_x: self.prev_x + d.dx,
                prev_y: self.prev_y + d.dy,
                prev_rho: self.prev_rho + d.drho,
                ..self.clone()
            }
        }
    }
}

/// Exact additive vertex displacement forming an Abelian group `(VertexDelta, zero, add, neg)`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct VertexDelta {
    pub dx: Scalar,
    pub dy: Scalar,
    pub drho: Scalar,
}

impl VertexDelta {
    pub const ZERO: Self = Self { dx: 0, dy: 0, drho: 0 };

    pub const fn new(dx: Scalar, dy: Scalar, drho: Scalar) -> Self {
        Self { dx, dy, drho }
    }

    pub const fn neg(self) -> Self {
        Self {
            dx: -self.dx,
            dy: -self.dy,
            drho: -self.drho,
        }
    }

    pub const fn add(self, other: Self) -> Self {
        Self {
            dx: self.dx + other.dx,
            dy: self.dy + other.dy,
            drho: self.drho + other.drho,
        }
    }

    pub const fn is_zero(self) -> bool {
        self.dx == 0 && self.dy == 0 && self.drho == 0
    }
}

/// Quadratic rational Bézier edge connecting `v_start -> v_end` with interior control handle
/// `(ctrl_x, ctrl_y, ctrl_rho)`, static positive weight `pos_weight > 0`, and bilateral colors.
#[derive(Debug, Clone, PartialEq)]
pub struct CurveEdge {
    pub id: EdgeId,
    pub v_start: VertexId,
    pub v_end: VertexId,
    pub ctrl_x: Scalar,
    pub ctrl_y: Scalar,
    pub ctrl_rho: Scalar,
    pub pos_weight: PosWeight,
    pub color_start: BilateralColor,
    pub color_end: BilateralColor,
    pub topo_epoch: Epoch,
}

/// Oriented edge traversal (`forward = true` means `v_start -> v_end`, else `v_end -> v_start`).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct HalfEdge {
    pub edge: EdgeId,
    pub forward: bool,
}

impl HalfEdge {
    pub const fn new(edge: EdgeId, forward: bool) -> Self {
        Self { edge, forward }
    }

    pub const fn flip(self) -> Self {
        Self {
            edge: self.edge,
            forward: !self.forward,
        }
    }

    pub fn start_vertex(&self, cc: &CurveComplex) -> Option<VertexId> {
        cc.find_edge(self.edge)
            .map(|e| if self.forward { e.v_start } else { e.v_end })
    }

    pub fn end_vertex(&self, cc: &CurveComplex) -> Option<VertexId> {
        cc.find_edge(self.edge)
            .map(|e| if self.forward { e.v_end } else { e.v_start })
    }
}

/// Fill appearance attached strictly to closed `Face` regions (never open edges).
#[derive(Debug, Clone, PartialEq)]
pub enum FillStyle {
    Solid([f64; 4]),
    DiffusionHarmonic,
    MatterTexture(MatterId),
}

/// Closed 2D region bounded by a non-empty cyclic chain of oriented half-edges.
#[derive(Debug, Clone, PartialEq)]
pub struct Face {
    pub id: FaceId,
    pub half_edges: Vec<HalfEdge>,
    pub fill: FillStyle,
    pub topo_epoch: Epoch,
}

/// Pure geometric Curve Complex (zero hierarchy, zero clip flags, zero editor bits).
#[derive(Debug, Clone, PartialEq, Default)]
pub struct CurveComplex {
    pub vertices: Vec<Vertex>,
    pub edges: Vec<CurveEdge>,
    pub faces: Vec<Face>,
}

/// Exact rational de Casteljau subdivision result for a quadratic rational Bézier edge at `u in (0, 1)`.
#[derive(Debug, Clone, PartialEq)]
pub struct RationalSplitData {
    pub v_mid: Vertex,
    pub ctrl1: [Scalar; 3],
    pub ctrl2: [Scalar; 3],
    pub w1: PosWeight,
    pub w2: PosWeight,
    pub c_mid: BilateralColor,
}

impl CurveComplex {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn find_vertex(&self, vid: VertexId) -> Option<&Vertex> {
        self.vertices.iter().find(|v| v.id == vid)
    }

    pub fn find_edge(&self, eid: EdgeId) -> Option<&CurveEdge> {
        self.edges.iter().find(|e| e.id == eid)
    }

    pub fn find_face(&self, fid: FaceId) -> Option<&Face> {
        self.faces.iter().find(|f| f.id == fid)
    }

    /// Deform a single vertex across the entire `CurveComplex`.
    pub fn deform_vertex(&self, vid: VertexId, d: VertexDelta, prev_only: bool) -> Self {
        Self {
            vertices: self
                .vertices
                .iter()
                .map(|v| if v.id == vid { v.deform(d, prev_only) } else { v.clone() })
                .collect(),
            edges: self.edges.clone(),
            faces: self.faces.clone(),
        }
    }

    /// Validate `StrictFaceClosed` for a single face (`Walk cc v0 v0 f.half_edges`).
    pub fn is_face_strict_closed(&self, f: &Face) -> bool {
        if f.half_edges.is_empty() {
            return false;
        }
        let first_start = match f.half_edges[0].start_vertex(self) {
            Some(v) => v,
            None => return false,
        };
        let mut cursor = match f.half_edges[0].end_vertex(self) {
            Some(v) => v,
            None => return false,
        };
        for he in &f.half_edges[1..] {
            let s = match he.start_vertex(self) {
                Some(v) => v,
                None => return false,
            };
            let e = match he.end_vertex(self) {
                Some(v) => v,
                None => return false,
            };
            if s != cursor {
                return false;
            }
            cursor = e;
        }
        cursor == first_start
    }

    /// Validate all Axiom 1 invariants on this `CurveComplex`:
    /// - unique vertex, edge, and face IDs;
    /// - every edge has valid `PosWeight > 0`, valid `BilateralColor`, and existing endpoints (`EdgesHaveValidVertices`);
    /// - every face is non-empty and strictly closed (`AllFacesStrictClosed`).
    pub fn validate(&self) -> Result<(), String> {
        let mut vids = BTreeSet::new();
        for v in &self.vertices {
            if !vids.insert(v.id) {
                return Err(format!("duplicate VertexId {}", v.id));
            }
        }

        let mut eids = BTreeSet::new();
        for e in &self.edges {
            if !eids.insert(e.id) {
                return Err(format!("duplicate EdgeId {}", e.id));
            }
            if !vids.contains(&e.v_start) {
                return Err(format!("edge {} references missing v_start {}", e.id, e.v_start));
            }
            if !vids.contains(&e.v_end) {
                return Err(format!("edge {} references missing v_end {}", e.id, e.v_end));
            }
            PosWeight::new(e.pos_weight.value())?;
            e.color_start.validate()?;
            e.color_end.validate()?;
        }

        let mut fids = BTreeSet::new();
        for f in &self.faces {
            if !fids.insert(f.id) {
                return Err(format!("duplicate FaceId {}", f.id));
            }
            if f.half_edges.is_empty() {
                return Err(format!("face {} has empty half_edges boundary", f.id));
            }
            if let FillStyle::Solid(rgba) = f.fill {
                for (i, &c) in rgba.iter().enumerate() {
                    if !c.is_finite() || c < 0.0 {
                        return Err(format!("face {} solid fill channel {} invalid: {}", f.id, i, c));
                    }
                }
            }
            if !self.is_face_strict_closed(f) {
                return Err(format!("face {} violates StrictFaceClosed invariant", f.id));
            }
        }
        Ok(())
    }

    /// Compute exact quadratic rational de Casteljau subdivision at parameter `u in (0, 1)`.
    /// Always yields strictly positive `w1 > 0` and `w2 > 0` because `orig.pos_weight > 0`.
    pub fn compute_rational_split(
        &self,
        edge_id: EdgeId,
        u: f64,
        new_vertex_id: VertexId,
    ) -> Result<RationalSplitData, String> {
        if !u.is_finite() || u <= 0.0 || u >= 1.0 {
            return Err(format!("split parameter u must be strictly in (0, 1), got {}", u));
        }
        let orig = self
            .find_edge(edge_id)
            .ok_or_else(|| format!("edge {} not found for rational split", edge_id))?;
        let p0 = self
            .find_vertex(orig.v_start)
            .ok_or_else(|| format!("vertex {} not found", orig.v_start))?;
        let p2 = self
            .find_vertex(orig.v_end)
            .ok_or_else(|| format!("vertex {} not found", orig.v_end))?;

        let w0 = 1.0_f64;
        let w1_orig = orig.pos_weight.value();
        let w2 = 1.0_f64;
        let omt = 1.0 - u;

        // Homogeneous degree-1 de Casteljau weights
        let qa_w = omt * w0 + u * w1_orig;
        let qb_w = omt * w1_orig + u * w2;
        let mid_w = omt * qa_w + u * qb_w;

        let lerp_h = |a0: f64, a1: f64, a2: f64| -> (Scalar, Scalar, Scalar) {
            let qa = (omt * w0 * a0 + u * w1_orig * a1) / qa_w;
            let qb = (omt * w1_orig * a1 + u * w2 * a2) / qb_w;
            let mid = (omt * qa_w * qa + u * qb_w * qb) / mid_w;
            (qa.round() as Scalar, mid.round() as Scalar, qb.round() as Scalar)
        };

        let (c1x, mx, c2x) = lerp_h(p0.x as f64, orig.ctrl_x as f64, p2.x as f64);
        let (c1y, my, c2y) = lerp_h(p0.y as f64, orig.ctrl_y as f64, p2.y as f64);
        let (c1r, mr, c2r) = lerp_h(p0.rho as f64, orig.ctrl_rho as f64, p2.rho as f64);

        // Previous snapshot interpolated linearly along the same rational basis
        let (_, prev_mx, _) = lerp_h(p0.prev_x as f64, orig.ctrl_x as f64, p2.prev_x as f64);
        let (_, prev_my, _) = lerp_h(p0.prev_y as f64, orig.ctrl_y as f64, p2.prev_y as f64);
        let (_, prev_mr, _) = lerp_h(p0.prev_rho as f64, orig.ctrl_rho as f64, p2.prev_rho as f64);

        // Standard normalized rational weights for the two child quadratic segments:
        // w_left = qa_w / sqrt(w0 * mid_w), w_right = qb_w / sqrt(mid_w * w2)
        let w_left = PosWeight::new(qa_w / (w0 * mid_w).sqrt())?;
        let w_right = PosWeight::new(qb_w / (mid_w * w2).sqrt())?;

        let v_mid = Vertex {
            id: new_vertex_id,
            x: mx,
            y: my,
            rho: mr,
            prev_x: prev_mx,
            prev_y: prev_my,
            prev_rho: prev_mr,
            topo_epoch: 1,
        };

        let c_mid = orig.color_start.lerp(&orig.color_end, u);

        Ok(RationalSplitData {
            v_mid,
            ctrl1: [c1x, c1y, c1r],
            ctrl2: [c2x, c2y, c2r],
            w1: w_left,
            w2: w_right,
            c_mid,
        })
    }
}

/// Rewrite a single oriented half-edge when `target_id` is split into `e1_id -> e2_id`.
/// Mirrors `rewriteHalfEdgeForSplit` in `formal/Mo2dV9/WorldMachine.lean`.
pub fn rewrite_half_edge_for_split(
    target_id: EdgeId,
    e1_id: EdgeId,
    e2_id: EdgeId,
    he: HalfEdge,
) -> Vec<HalfEdge> {
    if he.edge == target_id {
        if he.forward {
            vec![HalfEdge::new(e1_id, true), HalfEdge::new(e2_id, true)]
        } else {
            vec![HalfEdge::new(e2_id, false), HalfEdge::new(e1_id, false)]
        }
    } else {
        vec![he]
    }
}

/// Rewrite an entire face boundary for an edge split.
pub fn rewrite_boundary_for_split(
    target_id: EdgeId,
    e1_id: EdgeId,
    e2_id: EdgeId,
    boundary: &[HalfEdge],
) -> Vec<HalfEdge> {
    let mut out = Vec::with_capacity(boundary.len() + 1);
    for &he in boundary {
        out.extend(rewrite_half_edge_for_split(target_id, e1_id, e2_id, he));
    }
    out
}

/// Rewrite a `Face` for an edge split, incrementing its `topo_epoch`.
pub fn rewrite_face_for_split(target_id: EdgeId, e1_id: EdgeId, e2_id: EdgeId, f: &Face) -> Face {
    Face {
        id: f.id,
        half_edges: rewrite_boundary_for_split(target_id, e1_id, e2_id, &f.half_edges),
        fill: f.fill.clone(),
        topo_epoch: f.topo_epoch + 1,
    }
}

/// Concrete `CurveComplex` atomic shared-edge split builder.
/// Mirrors `splitComplexEdge` in `formal/Mo2dV9/WorldMachine.lean`.
#[allow(clippy::too_many_arguments)]
pub fn split_complex_edge(
    cc: &CurveComplex,
    orig: &CurveEdge,
    v_mid: Vertex,
    e1_id: EdgeId,
    e2_id: EdgeId,
    ctrl1: [Scalar; 3],
    ctrl2: [Scalar; 3],
    w1: PosWeight,
    w2: PosWeight,
    c_mid: BilateralColor,
) -> CurveComplex {
    let e1 = CurveEdge {
        id: e1_id,
        v_start: orig.v_start,
        v_end: v_mid.id,
        ctrl_x: ctrl1[0],
        ctrl_y: ctrl1[1],
        ctrl_rho: ctrl1[2],
        pos_weight: w1,
        color_start: orig.color_start.clone(),
        color_end: c_mid.clone(),
        topo_epoch: orig.topo_epoch + 1,
    };
    let e2 = CurveEdge {
        id: e2_id,
        v_start: v_mid.id,
        v_end: orig.v_end,
        ctrl_x: ctrl2[0],
        ctrl_y: ctrl2[1],
        ctrl_rho: ctrl2[2],
        pos_weight: w2,
        color_start: c_mid,
        color_end: orig.color_end.clone(),
        topo_epoch: orig.topo_epoch + 1,
    };

    let mut vertices = Vec::with_capacity(cc.vertices.len() + 1);
    vertices.push(v_mid);
    vertices.extend(cc.vertices.iter().cloned());

    let mut edges = Vec::with_capacity(cc.edges.len() + 1);
    edges.push(e1);
    edges.push(e2);
    for e in &cc.edges {
        if e.id != orig.id {
            edges.push(e.clone());
        }
    }

    let faces = cc
        .faces
        .iter()
        .map(|f| rewrite_face_for_split(orig.id, e1_id, e2_id, f))
        .collect();

    CurveComplex {
        vertices,
        edges,
        faces,
    }
}
