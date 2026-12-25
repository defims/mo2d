// SPDX-License-Identifier: MIT OR Apache-2.0
//! mo2d v9.0 Unified World State Machine (`WorldMachine`) & MVCC Branching.
//!
//! 1:1 Rust zero-dependency mirror of `formal/Mo2dV9/WorldMachine.lean`:
//! - `WorldState` uniting `CurveComplex`, `SceneNode`, `Matter`, `WarpDAG`,
//!   `EncapsulatedAsset`, `public_ports`, `topoEpoch`, and `human_protected`.
//! - `validate_world_well_formed` checking all cross-module invariants (`WorldWellFormed`).
//! - `world_step` / `world_run` preserving `WorldWellFormed` end-to-end (`worldRun_preserves_wf`).
//! - Confluent descending multi-split (`split_edge_multi_descending`).
//! - `MvccWorld` with isolated candidate branches (`worldBranch_zero_pollution`,
//!   `worldBranch_merge_preserves_wf`, `worldStep_human_protected_safety`).
//! - Compact v9.0 Scene Digest (RFC-004 §1).

use std::collections::{BTreeMap, BTreeSet};

use super::cocreate_caps::{
    apply_asset_op, AgentKind, AssetOp, Capability, EncapsulatedAsset, PortSpec,
};
use super::curve_complex::{
    split_complex_edge, BilateralColor, CurveComplex, EdgeId, Epoch, FaceId, MatterId, NodeId,
    PortId, PosWeight, Scalar, Vertex, VertexDelta, VertexId,
};
use super::matter_lens::{
    validate_and_toposort_warp_dag, KeyframeAddress, Matter, SparseKeyframe, SparseTrack,
    TrackDomain, TrackTarget, WarpEdge,
};
use super::scene_tree::{BlendMode, SceneNode};

/// Optional human-protected 2D residual offset anchored to a 3D view angle `(yaw_deg, pitch_deg)`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ProtectedResidual {
    pub dx: Scalar,
    pub dy: Scalar,
    pub yaw_deg: Option<Scalar>,
    pub pitch_deg: Option<Scalar>,
}

impl ProtectedResidual {
    pub fn global(dx: Scalar, dy: Scalar) -> Self {
        Self { dx, dy, yaw_deg: None, pitch_deg: None }
    }

    pub fn anchored(dx: Scalar, dy: Scalar, yaw_deg: Scalar, pitch_deg: Scalar) -> Self {
        Self { dx, dy, yaw_deg: Some(yaw_deg), pitch_deg: Some(pitch_deg) }
    }
}

/// Complete unified mo2d v9.0 World uniting all 4 orthogonal axiom layers.
#[derive(Debug, Clone, PartialEq)]
pub struct WorldState {
    pub complex: CurveComplex,
    pub scene: SceneNode,
    pub matters: Vec<Matter>,
    pub warp_edges: Vec<WarpEdge>,
    pub warp_rank: BTreeMap<MatterId, u32>,
    pub assets: Vec<EncapsulatedAsset>,
    pub public_ports: Vec<PortSpec>,
    pub port_values: BTreeMap<PortId, Scalar>,
    pub vertex_topo_epoch: BTreeMap<VertexId, Epoch>,
    pub edge_topo_epoch: BTreeMap<EdgeId, Epoch>,
    pub human_protected: BTreeSet<VertexId>,
    pub human_protected_keyframes: BTreeSet<KeyframeAddress>,
    pub exact_3d_residuals: BTreeMap<VertexId, ProtectedResidual>,
    pub op_log: Vec<WorldOp>,
}

impl WorldState {
    pub fn empty() -> Self {
        Self {
            complex: CurveComplex::new(),
            scene: SceneNode::empty_root(0),
            matters: Vec::new(),
            warp_edges: Vec::new(),
            warp_rank: BTreeMap::new(),
            assets: Vec::new(),
            public_ports: Vec::new(),
            port_values: BTreeMap::new(),
            vertex_topo_epoch: BTreeMap::new(),
            edge_topo_epoch: BTreeMap::new(),
            human_protected: BTreeSet::new(),
            human_protected_keyframes: BTreeSet::new(),
            exact_3d_residuals: BTreeMap::new(),
            op_log: Vec::new(),
        }
    }

    pub fn find_port(&self, pid: PortId) -> Option<&PortSpec> {
        self.public_ports.iter().find(|p| p.port_id == pid)
    }

    pub fn has_port(&self, pid: PortId) -> bool {
        self.find_port(pid).is_some()
    }

    pub fn vertex_epoch(&self, vid: VertexId) -> Epoch {
        self.vertex_topo_epoch
            .get(&vid)
            .copied()
            .or_else(|| self.complex.find_vertex(vid).map(|v| v.topo_epoch))
            .unwrap_or(0)
    }

    pub fn edge_epoch(&self, eid: EdgeId) -> Epoch {
        self.edge_topo_epoch
            .get(&eid)
            .copied()
            .or_else(|| self.complex.find_edge(eid).map(|e| e.topo_epoch))
            .unwrap_or(0)
    }

    pub fn is_human_protected(&self, vid: VertexId) -> bool {
        self.human_protected.contains(&vid)
    }

    pub fn is_keyframe_human_protected(&self, addr: &KeyframeAddress) -> bool {
        self.human_protected_keyframes.contains(addr)
    }

    /// Synchronize `vertex_topo_epoch` and `edge_topo_epoch` tables from `complex` entries.
    pub fn sync_epochs_from_complex(&mut self) {
        for v in &self.complex.vertices {
            self.vertex_topo_epoch.entry(v.id).or_insert(v.topo_epoch);
        }
        for e in &self.complex.edges {
            self.edge_topo_epoch.entry(e.id).or_insert(e.topo_epoch);
        }
    }

    /// Validate global `WorldWellFormed` invariant across all 4 axiom layers:
    /// 1. `CurveComplex`: `PosWeight > 0`, `EdgesHaveValidVertices`, `AllFacesStrictClosed`.
    /// 2. `SceneTree`: inductive acyclicity, valid opacity, `SceneRefsValid`.
    /// 3. `Matter` & `WarpDAG`: valid matters, unique IDs, `WarpDagAcyclic` (`k >= 1`).
    /// 4. `PublicInterface` & `EncapsulatedAsset`: valid ports and well-formed private complexes.
    pub fn validate_well_formed(&self) -> Result<(), String> {
        self.complex.validate()?;
        self.scene.validate_refs(&self.complex)?;

        let mut matter_ids = BTreeSet::new();
        let mut timeline_ids = BTreeSet::new();
        let mut main_default_count: usize = 0;
        for m in &self.matters {
            m.validate()?;
            if !matter_ids.insert(m.id()) {
                return Err(format!("duplicate MatterId {}", m.id()));
            }
            match m {
                Matter::Timeline(tl) => {
                    timeline_ids.insert(tl.id);
                }
                Matter::ActionTimeline(atl) => {
                    timeline_ids.insert(atl.id);
                    if atl.is_main_default {
                        main_default_count += 1;
                    }
                }
                _ => {}
            }
        }
        if main_default_count > 1 {
            return Err(format!(
                "World has {} default main ActionTimelines (at most 1 allowed)",
                main_default_count
            ));
        }

        // Verify v9.1 multiverse timeline parent references and FrameSelector targets,
        // and verify combined WarpDAG + cross-timeline dependency acyclicity (`warpDag_no_cycle`).
        let mut combined_edges = self.warp_edges.clone();
        for m in &self.matters {
            match m {
                Matter::ActionTimeline(atl) => {
                    if let Some((pid, _)) = atl.parent_origin {
                        if !timeline_ids.contains(&pid) {
                            return Err(format!(
                                "ActionTimeline {} parent_origin {} does not reference a timeline",
                                atl.id, pid
                            ));
                        }
                        combined_edges.push(WarpEdge::new(pid, atl.id));
                    }
                }
                Matter::FrameSelector(fs) => {
                    let mut targets = BTreeSet::new();
                    targets.insert(fs.target_timeline);
                    for e in &fs.entries {
                        targets.insert(e.timeline_id);
                    }
                    for tid in targets {
                        if !timeline_ids.contains(&tid) {
                            return Err(format!(
                                "FrameSelector {} target_timeline {} does not reference a timeline",
                                fs.id, tid
                            ));
                        }
                        combined_edges.push(WarpEdge::new(fs.id, tid));
                    }
                }
                _ => {}
            }
        }

        let ranks_opt = if self.warp_rank.is_empty() {
            None
        } else {
            Some(&self.warp_rank)
        };
        validate_and_toposort_warp_dag(&self.warp_edges, ranks_opt)?;
        if combined_edges.len() > self.warp_edges.len() {
            validate_and_toposort_warp_dag(&combined_edges, None)?;
        }

        let mut port_ids = BTreeSet::new();
        for p in &self.public_ports {
            p.validate()?;
            if !port_ids.insert(p.port_id) {
                return Err(format!("duplicate World public PortId {}", p.port_id));
            }
        }

        let mut asset_ids = BTreeSet::new();
        for a in &self.assets {
            a.validate()?;
            if !asset_ids.insert(a.asset_id) {
                return Err(format!("duplicate EncapsulatedAsset id {}", a.asset_id));
            }
        }
        Ok(())
    }
}

/// Atomic state-transition operations on `WorldState` (mirrors `WorldOp` in `WorldMachine.lean`).
#[derive(Debug, Clone, PartialEq)]
pub enum WorldOp {
    DrivePort {
        port_id: PortId,
        val: Scalar,
    },
    DriveAssetPort {
        asset_id: u32,
        port_id: PortId,
        val: Scalar,
    },
    DeformVertex {
        author: AgentKind,
        vertex_id: VertexId,
        expected_epoch: Epoch,
        delta: VertexDelta,
        prev_only: bool,
    },
    SplitEdge {
        target_id: EdgeId,
        v_mid: Vertex,
        e1_id: EdgeId,
        e2_id: EdgeId,
        ctrl1: [Scalar; 3],
        ctrl2: [Scalar; 3],
        w1: PosWeight,
        w2: PosWeight,
        c_mid: BilateralColor,
    },
    SetNodeVisible {
        node_id: NodeId,
        visible: bool,
    },
    SetNodeBlend {
        node_id: NodeId,
        blend: BlendMode,
    },
    SetNodeClip {
        node_id: NodeId,
        clip_face: Option<FaceId>,
    },
    SetNodeSealed {
        node_id: NodeId,
        sealed: bool,
    },
    AddWarpEdge {
        edge: WarpEdge,
    },
    ProtectVertex {
        vertex_id: VertexId,
    },
    UnprotectVertex {
        author: AgentKind,
        vertex_id: VertexId,
    },
    SetTrackKeyframe {
        author: AgentKind,
        timeline_id: MatterId,
        target: TrackTarget,
        domain: TrackDomain,
        keyframe: SparseKeyframe,
    },
    RemoveTrackKeyframe {
        author: AgentKind,
        timeline_id: MatterId,
        target_key: String,
        tick: i64,
    },
    ProtectKeyframe {
        author: AgentKind,
        address: KeyframeAddress,
        protected: bool,
    },
}

#[derive(Debug, Clone, PartialEq)]
pub enum WorldStepResult {
    Ok(WorldState),
    RejectedCapability,
    RejectedUnknownPort(PortId),
    RejectedPortOutOfRange {
        port_id: PortId,
        val: Scalar,
        min: Scalar,
        max: Scalar,
    },
    RejectedUnknownAsset(u32),
    RejectedProtected(VertexId),
    RejectedProtectedKeyframe(KeyframeAddress),
    RejectedStaleTopology {
        id: u32,
        expected: Epoch,
        actual: Epoch,
    },
    RejectedInvalidSplit(String),
    RejectedInvalidClipFace(FaceId),
    RejectedWarpCycle(WarpEdge),
    RejectedInvalidTrack(String),
}

impl WorldStepResult {
    pub fn is_ok(&self) -> bool {
        matches!(self, WorldStepResult::Ok(_))
    }

    pub fn into_ok(self) -> Result<WorldState, Self> {
        match self {
            WorldStepResult::Ok(w) => Ok(w),
            err => Err(err),
        }
    }
}

/// Single atomic state transition on the unified mo2d v9.0 `WorldState`.
/// Mirrors `worldStep` in `formal/Mo2dV9/WorldMachine.lean`.
pub fn world_step(cap: Capability, w: &WorldState, op: WorldOp) -> WorldStepResult {
    match op.clone() {
        WorldOp::DrivePort { port_id, val } => {
            let spec = match w.find_port(port_id) {
                Some(p) => p,
                None => return WorldStepResult::RejectedUnknownPort(port_id),
            };
            if !spec.accepts_value(val) {
                return WorldStepResult::RejectedPortOutOfRange {
                    port_id,
                    val,
                    min: spec.min_val,
                    max: spec.max_val,
                };
            }
            let mut next = w.clone();
            next.port_values.insert(port_id, val);
            next.op_log.push(op);
            WorldStepResult::Ok(next)
        }
        WorldOp::DriveAssetPort {
            asset_id,
            port_id,
            val,
        } => {
            let idx = match w.assets.iter().position(|a| a.asset_id == asset_id) {
                Some(i) => i,
                None => return WorldStepResult::RejectedUnknownAsset(asset_id),
            };
            let asset = &w.assets[idx];
            let spec = match asset.find_port(port_id) {
                Some(p) => p,
                None => return WorldStepResult::RejectedUnknownPort(port_id),
            };
            if !spec.accepts_value(val) {
                return WorldStepResult::RejectedPortOutOfRange {
                    port_id,
                    val,
                    min: spec.min_val,
                    max: spec.max_val,
                };
            }
            let updated = match apply_asset_op(cap, asset, AssetOp::DrivePort { port_id, val }) {
                Some(a) => a,
                None => return WorldStepResult::RejectedCapability,
            };
            let mut next = w.clone();
            next.assets[idx] = updated;
            next.op_log.push(op);
            WorldStepResult::Ok(next)
        }
        WorldOp::DeformVertex {
            author,
            vertex_id,
            expected_epoch,
            delta,
            prev_only,
        } => {
            if cap != Capability::Builder {
                return WorldStepResult::RejectedCapability;
            }
            let actual = w.vertex_epoch(vertex_id);
            if actual != expected_epoch {
                return WorldStepResult::RejectedStaleTopology {
                    id: vertex_id,
                    expected: expected_epoch,
                    actual,
                };
            }
            if author == AgentKind::Ai && w.is_human_protected(vertex_id) {
                return WorldStepResult::RejectedProtected(vertex_id);
            }
            let mut next = w.clone();
            next.complex = next.complex.deform_vertex(vertex_id, delta, prev_only);
            next.op_log.push(op);
            WorldStepResult::Ok(next)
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
            if cap != Capability::Builder {
                return WorldStepResult::RejectedCapability;
            }
            let orig = match w.complex.find_edge(target_id) {
                Some(e) => e.clone(),
                None => {
                    return WorldStepResult::RejectedInvalidSplit(format!(
                        "target edge {} not found",
                        target_id
                    ));
                }
            };
            if e1_id == e2_id
                || w.complex.find_edge(e1_id).is_some()
                || w.complex.find_edge(e2_id).is_some()
                || w.complex.find_vertex(v_mid.id).is_some()
            {
                return WorldStepResult::RejectedInvalidSplit(
                    "split IDs must be fresh and distinct".into(),
                );
            }
            if let Err(e) = c_mid.validate() {
                return WorldStepResult::RejectedInvalidSplit(e);
            }
            if let Err(e) = PosWeight::new(w1.value()).and_then(|_| PosWeight::new(w2.value())) {
                return WorldStepResult::RejectedInvalidSplit(e);
            }
            let v_mid_id = v_mid.id;
            let v_mid_epoch = v_mid.topo_epoch;
            let old_start_epoch = w.vertex_epoch(orig.v_start);
            let old_end_epoch = w.vertex_epoch(orig.v_end);
            let cc_next = split_complex_edge(
                &w.complex, &orig, v_mid, e1_id, e2_id, ctrl1, ctrl2, w1, w2, c_mid,
            );
            let sc_next = w.scene.rewrite_for_split(orig.id, e1_id, e2_id);
            let mut next = w.clone();
            next.complex = cc_next;
            next.scene = sc_next;
            let bumped = next.edge_epoch(orig.id) + 1;
            next.edge_topo_epoch.insert(orig.id, bumped);
            next.edge_topo_epoch.insert(e1_id, orig.topo_epoch + 1);
            next.edge_topo_epoch.insert(e2_id, orig.topo_epoch + 1);
            next.vertex_topo_epoch.insert(orig.v_start, old_start_epoch + 1);
            next.vertex_topo_epoch.insert(orig.v_end, old_end_epoch + 1);
            next.vertex_topo_epoch.insert(v_mid_id, v_mid_epoch);
            next.op_log.push(op);
            WorldStepResult::Ok(next)
        }
        WorldOp::SetNodeVisible { node_id, visible } => {
            if cap != Capability::Builder {
                return WorldStepResult::RejectedCapability;
            }
            let mut next = w.clone();
            next.scene = next.scene.set_visible(node_id, visible);
            next.op_log.push(op);
            WorldStepResult::Ok(next)
        }
        WorldOp::SetNodeBlend { node_id, blend } => {
            if cap != Capability::Builder {
                return WorldStepResult::RejectedCapability;
            }
            let mut next = w.clone();
            next.scene = next.scene.set_blend(node_id, blend);
            next.op_log.push(op);
            WorldStepResult::Ok(next)
        }
        WorldOp::SetNodeClip { node_id, clip_face } => {
            if cap != Capability::Builder {
                return WorldStepResult::RejectedCapability;
            }
            if let Some(fid) = clip_face {
                if w.complex.find_face(fid).is_none() {
                    return WorldStepResult::RejectedInvalidClipFace(fid);
                }
            }
            let mut next = w.clone();
            next.scene = next.scene.set_clip(node_id, clip_face);
            next.op_log.push(op);
            WorldStepResult::Ok(next)
        }
        WorldOp::SetNodeSealed { node_id, sealed } => {
            if cap != Capability::Builder {
                return WorldStepResult::RejectedCapability;
            }
            let mut next = w.clone();
            next.scene = next.scene.set_sealed(node_id, sealed);
            next.op_log.push(op);
            WorldStepResult::Ok(next)
        }
        WorldOp::AddWarpEdge { edge } => {
            if cap != Capability::Builder {
                return WorldStepResult::RejectedCapability;
            }
            let mut candidate_edges = w.warp_edges.clone();
            candidate_edges.push(edge);
            let ranks_opt = if w.warp_rank.is_empty() {
                None
            } else {
                Some(&w.warp_rank)
            };
            if validate_and_toposort_warp_dag(&candidate_edges, ranks_opt).is_err() {
                return WorldStepResult::RejectedWarpCycle(edge);
            }
            let mut next = w.clone();
            next.warp_edges = candidate_edges;
            next.op_log.push(op);
            WorldStepResult::Ok(next)
        }
        WorldOp::ProtectVertex { vertex_id } => {
            if cap != Capability::Builder {
                return WorldStepResult::RejectedCapability;
            }
            let mut next = w.clone();
            next.human_protected.insert(vertex_id);
            next.op_log.push(op);
            WorldStepResult::Ok(next)
        }
        WorldOp::UnprotectVertex { author, vertex_id } => {
            if cap != Capability::Builder {
                return WorldStepResult::RejectedCapability;
            }
            if author == AgentKind::Ai && w.is_human_protected(vertex_id) {
                return WorldStepResult::RejectedProtected(vertex_id);
            }
            let mut next = w.clone();
            next.human_protected.remove(&vertex_id);
            next.op_log.push(op);
            WorldStepResult::Ok(next)
        }
        WorldOp::SetTrackKeyframe {
            author,
            timeline_id,
            target,
            domain,
            keyframe,
        } => {
            if cap != Capability::Builder {
                return WorldStepResult::RejectedCapability;
            }
            if let Err(e) = keyframe.easing.validate(domain) {
                return WorldStepResult::RejectedInvalidTrack(e);
            }
            let addr = KeyframeAddress {
                timeline_id,
                target_key: target.canonical_key(),
                tick: keyframe.tick,
            };
            if author == AgentKind::Ai && w.is_keyframe_human_protected(&addr) {
                return WorldStepResult::RejectedProtectedKeyframe(addr);
            }
            let mut next = w.clone();
            let tl = match next.matters.iter_mut().find_map(|m| match m {
                Matter::ActionTimeline(atl) if atl.id == timeline_id => Some(atl),
                _ => None,
            }) {
                Some(t) => t,
                None => {
                    return WorldStepResult::RejectedInvalidTrack(format!(
                        "ActionTimeline {} not found",
                        timeline_id
                    ));
                }
            };
            if let Some(tr) = tl
                .tracks
                .iter_mut()
                .find(|t| t.target.canonical_key() == addr.target_key)
            {
                if tr.domain != domain {
                    return WorldStepResult::RejectedInvalidTrack(format!(
                        "track '{}' domain mismatch",
                        addr.target_key
                    ));
                }
                if let Err(e) = tr.upsert_key(keyframe) {
                    return WorldStepResult::RejectedInvalidTrack(e);
                }
            } else {
                let mut tr = SparseTrack {
                    target,
                    domain,
                    keys: Vec::new(),
                };
                if let Err(e) = tr.upsert_key(keyframe) {
                    return WorldStepResult::RejectedInvalidTrack(e);
                }
                tl.tracks.push(tr);
            }
            next.op_log.push(op);
            WorldStepResult::Ok(next)
        }
        WorldOp::RemoveTrackKeyframe {
            author,
            timeline_id,
            target_key,
            tick,
        } => {
            if cap != Capability::Builder {
                return WorldStepResult::RejectedCapability;
            }
            let addr = KeyframeAddress {
                timeline_id,
                target_key: target_key.clone(),
                tick,
            };
            if author == AgentKind::Ai && w.is_keyframe_human_protected(&addr) {
                return WorldStepResult::RejectedProtectedKeyframe(addr);
            }
            let mut next = w.clone();
            let tl = match next.matters.iter_mut().find_map(|m| match m {
                Matter::ActionTimeline(atl) if atl.id == timeline_id => Some(atl),
                _ => None,
            }) {
                Some(t) => t,
                None => {
                    return WorldStepResult::RejectedInvalidTrack(format!(
                        "ActionTimeline {} not found",
                        timeline_id
                    ));
                }
            };
            if let Some(tr) = tl
                .tracks
                .iter_mut()
                .find(|t| t.target.canonical_key() == target_key)
            {
                tr.remove_key(tick);
            }
            next.op_log.push(op);
            WorldStepResult::Ok(next)
        }
        WorldOp::ProtectKeyframe {
            author,
            address,
            protected,
        } => {
            if cap != Capability::Builder {
                return WorldStepResult::RejectedCapability;
            }
            if !protected && author == AgentKind::Ai && w.is_keyframe_human_protected(&address) {
                return WorldStepResult::RejectedProtectedKeyframe(address);
            }
            let mut next = w.clone();
            if protected {
                next.human_protected_keyframes.insert(address);
            } else {
                next.human_protected_keyframes.remove(&address);
            }
            next.op_log.push(op);
            WorldStepResult::Ok(next)
        }
    }
}

/// Execute a finite script of `WorldOp`s sequentially (`worldRun`).
pub fn world_run(cap: Capability, w: &WorldState, ops: &[WorldOp]) -> WorldStepResult {
    let mut cur = w.clone();
    for op in ops {
        match world_step(cap, &cur, op.clone()) {
            WorldStepResult::Ok(next) => cur = next,
            err => return err,
        }
    }
    WorldStepResult::Ok(cur)
}

/// Confluent multi-split specification on a single edge at parameter `u in (0, 1)`.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct MultiSplitRequest {
    pub u: f64,
    pub v_mid_id: VertexId,
    pub e_left_id: EdgeId,
    pub e_right_id: EdgeId,
}

/// Execute concurrent multi-splits on `edge_id` in strictly descending `u` order!
/// Because each cut at `u_k` splits the surviving prefix `[0, u_{k+1}]` at normalized
/// parameter `u_k / u_{k+1}`, any permutation of `requests` yields the EXACT same
/// vertex/edge topology and strictly preserves `StrictFaceClosed` and `WorldWellFormed`!
pub fn split_edge_multi_descending(
    cap: Capability,
    w: &WorldState,
    edge_id: EdgeId,
    requests: &[MultiSplitRequest],
) -> WorldStepResult {
    if cap != Capability::Builder {
        return WorldStepResult::RejectedCapability;
    }
    if requests.is_empty() {
        return WorldStepResult::Ok(w.clone());
    }
    let mut sorted = requests.to_vec();
    for r in &sorted {
        if !r.u.is_finite() || r.u <= 0.0 || r.u >= 1.0 {
            return WorldStepResult::RejectedInvalidSplit(format!(
                "multi-split parameter u must be in (0, 1), got {}",
                r.u
            ));
        }
    }
    // Sort strictly descending by u (deterministic tie-break by v_mid_id)
    sorted.sort_by(|a, b| {
        b.u.total_cmp(&a.u)
            .then_with(|| b.v_mid_id.cmp(&a.v_mid_id))
    });
    for pair in sorted.windows(2) {
        if (pair[0].u - pair[1].u).abs() <= 1e-12 {
            return WorldStepResult::RejectedInvalidSplit(format!(
                "duplicate multi-split parameter u = {}",
                pair[0].u
            ));
        }
    }

    let mut cur = w.clone();
    let mut active_edge_id = edge_id;
    let mut prev_u_scale = 1.0_f64;

    for req in sorted {
        let local_u = req.u / prev_u_scale;
        let split_data = match cur
            .complex
            .compute_rational_split(active_edge_id, local_u, req.v_mid_id)
        {
            Ok(d) => d,
            Err(e) => return WorldStepResult::RejectedInvalidSplit(e),
        };
        let op = WorldOp::SplitEdge {
            target_id: active_edge_id,
            v_mid: split_data.v_mid,
            e1_id: req.e_left_id,
            e2_id: req.e_right_id,
            ctrl1: split_data.ctrl1,
            ctrl2: split_data.ctrl2,
            w1: split_data.w1,
            w2: split_data.w2,
            c_mid: split_data.c_mid,
        };
        match world_step(cap, &cur, op) {
            WorldStepResult::Ok(next) => {
                cur = next;
                // Because we process descending u, the next smaller cut lies on the left sub-edge!
                active_edge_id = req.e_left_id;
                prev_u_scale = req.u;
            }
            err => return err,
        }
    }

    WorldStepResult::Ok(cur)
}

// ---------------------------------------------------------------------------
// Global MVCC World with Isolated Candidate Branches (`MvccWorld`)
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, PartialEq)]
pub struct MvccWorld {
    pub committed: WorldState,
    pub branches: BTreeMap<u32, Vec<WorldOp>>,
}

impl MvccWorld {
    pub fn new(committed: WorldState) -> Self {
        Self {
            committed,
            branches: BTreeMap::new(),
        }
    }

    /// Fork a new isolated MVCC candidate branch (`worldBranch_zero_pollution`).
    pub fn fork_branch(&mut self, branch_id: u32) -> Result<(), String> {
        if self.branches.contains_key(&branch_id) {
            return Err(format!("branch {} already exists", branch_id));
        }
        self.branches.insert(branch_id, Vec::new());
        Ok(())
    }

    /// Stage an operation onto an isolated branch without touching `committed`.
    pub fn step_branch(&mut self, branch_id: u32, op: WorldOp) -> Result<(), String> {
        let ops = self
            .branches
            .get_mut(&branch_id)
            .ok_or_else(|| format!("branch {} not found", branch_id))?;
        ops.push(op);
        Ok(())
    }

    /// Preview a branch overlay against the current committed world (zero mutation).
    pub fn preview_branch(&self, cap: Capability, branch_id: u32) -> Result<WorldStepResult, String> {
        let ops = self
            .branches
            .get(&branch_id)
            .ok_or_else(|| format!("branch {} not found", branch_id))?;
        Ok(world_run(cap, &self.committed, ops))
    }

    /// Checked merge of a branch: replays all staged ops enforcing `topoEpoch`,
    /// `human_protected_safety`, `StrictFaceClosed`, and `WarpDagAcyclic`.
    /// On success, atomically replaces `committed` and closes the branch;
    /// on rejection, leaves `committed` untouched (`worldBranch_merge_preserves_wf`).
    pub fn check_merge_branch(&mut self, cap: Capability, branch_id: u32) -> Result<WorldStepResult, String> {
        let ops = self
            .branches
            .get(&branch_id)
            .ok_or_else(|| format!("branch {} not found", branch_id))?
            .clone();
        let res = world_run(cap, &self.committed, &ops);
        if let WorldStepResult::Ok(ref next_world) = res {
            self.committed = next_world.clone();
            self.branches.remove(&branch_id);
        }
        Ok(res)
    }

    /// Discard a speculative branch with zero effect on `committed`.
    pub fn discard_branch(&mut self, branch_id: u32) -> bool {
        self.branches.remove(&branch_id).is_some()
    }
}

// ---------------------------------------------------------------------------
// Compact v9.0 Scene Digest (RFC-004 §1)
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SceneDigest {
    pub vertex_count: usize,
    pub edge_count: usize,
    pub face_count: usize,
    pub shared_edges: Vec<(EdgeId, Vec<FaceId>)>,
    pub scene_node_count: usize,
    pub human_protected_vertices: Vec<VertexId>,
    pub public_port_names: Vec<(PortId, String, Scalar, Scalar)>,
    pub asset_summaries: Vec<(u32, String, usize)>,
}

pub fn build_scene_digest(w: &WorldState) -> SceneDigest {
    let mut edge_to_faces: BTreeMap<EdgeId, Vec<FaceId>> = BTreeMap::new();
    for f in &w.complex.faces {
        for he in &f.half_edges {
            let entry = edge_to_faces.entry(he.edge).or_default();
            if !entry.contains(&f.id) {
                entry.push(f.id);
            }
        }
    }
    let shared_edges = edge_to_faces
        .into_iter()
        .filter(|(_, faces)| faces.len() >= 2)
        .collect();

    SceneDigest {
        vertex_count: w.complex.vertices.len(),
        edge_count: w.complex.edges.len(),
        face_count: w.complex.faces.len(),
        shared_edges,
        scene_node_count: w.scene.size(),
        human_protected_vertices: w.human_protected.iter().copied().collect(),
        public_port_names: w
            .public_ports
            .iter()
            .map(|p| (p.port_id, p.name.clone(), p.min_val, p.max_val))
            .collect(),
        asset_summaries: w
            .assets
            .iter()
            .map(|a| (a.asset_id, a.name.clone(), a.public_ports.len()))
            .collect(),
    }
}
