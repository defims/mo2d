// SPDX-License-Identifier: MIT OR Apache-2.0
//! mo2d v9.0 Axiom 4 — Tri-Equal `Op`, Human↔AI Co-Creation, `SemanticDiff`,
//! Descending Multi-Split Confluence & Builder/Driver `Capability` Isolation.
//!
//! 1:1 Rust zero-dependency mirror of `formal/Mo2dV9/CoCreateAndCaps.lean` and RFC-004:
//! - Lossless drag coalescing (`apply_delta_stream` == `deform(coalesce_deltas)`) -> `SemanticDiff`.
//! - Disjoint Human & AI concurrent edit commutativity (`disjoint_human_ai_commute`).
//! - Human-protected merge safety (`human_protected_safety`) & `topoEpoch` split-conflict guard.
//! - Descending multi-split confluence (`split_sequence_descending` / `split_two_descending`).
//! - `Capability (Builder | Driver)` & `EncapsulatedAsset` (`driver_preserves_private_rig`,
//!   `upgrade_preserves_driver_script`).

use std::collections::{BTreeMap, BTreeSet};

use super::curve_complex::{CurveComplex, Epoch, FaceId, NodeId, PortId, Scalar, Vertex, VertexDelta, VertexId};
use super::matter_lens::Matter;
use super::scene_tree::{DrawPayload, SceneNode};

// ---------------------------------------------------------------------------
// 1. Lossless Human Drag Coalescing -> SemanticDiff (`coalesce_deform_exact`)
// ---------------------------------------------------------------------------

/// Apply a raw stream of per-frame human `VertexDelta`s sequentially to a vertex.
pub fn apply_delta_stream(v: &Vertex, ds: &[VertexDelta], prev_only: bool) -> Vertex {
    ds.iter().fold(v.clone(), |cur, &d| cur.deform(d, prev_only))
}

/// Coalesce a raw stream of `VertexDelta`s into a single exact net delta.
pub fn coalesce_deltas(ds: &[VertexDelta]) -> VertexDelta {
    ds.iter().copied().fold(VertexDelta::ZERO, VertexDelta::add)
}

/// Author role for tri-equal Human / AI / Code operations.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AgentKind {
    Human,
    Ai,
    Code,
}

impl AgentKind {
    pub const fn as_str(self) -> &'static str {
        match self {
            AgentKind::Human => "human",
            AgentKind::Ai => "ai",
            AgentKind::Code => "code",
        }
    }

    pub fn parse(s: &str) -> Result<Self, String> {
        match s {
            "human" => Ok(AgentKind::Human),
            "ai" => Ok(AgentKind::Ai),
            "code" => Ok(AgentKind::Code),
            other => Err(format!("unknown AgentKind '{}'", other)),
        }
    }
}

/// A single raw frame-level vertex deform event before coalescing.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct DeformEvent {
    pub author: AgentKind,
    pub vertex_id: VertexId,
    pub delta: VertexDelta,
    pub prev_only: bool,
}

/// Coalesced net vertex displacement entry inside a `SemanticDiff`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CoalescedVertexDiff {
    pub vertex_id: VertexId,
    pub prev_only: bool,
    pub net_delta: VertexDelta,
    pub frame_count: usize,
    pub affected_faces: Vec<FaceId>,
    pub affected_nodes: Vec<NodeId>,
}

/// Compact, 100% algebraically lossless diff emitted from continuous human drags to AI (RFC-004 §2.1).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SemanticDiff {
    pub raw_event_count: usize,
    pub entries: Vec<CoalescedVertexDiff>,
}

fn collect_nodes_referencing_faces_or_edges(
    node: &SceneNode,
    edge_ids: &BTreeSet<u32>,
    face_ids: &BTreeSet<FaceId>,
    out: &mut BTreeSet<NodeId>,
) {
    let mut hits = false;
    if let Some(cf) = node.clip_face {
        if face_ids.contains(&cf) {
            hits = true;
        }
    }
    match &node.payload {
        DrawPayload::Edges(eids) if eids.iter().any(|e| edge_ids.contains(e)) => hits = true,
        DrawPayload::Faces(fids) if fids.iter().any(|f| face_ids.contains(f)) => hits = true,
        _ => {}
    }
    if hits {
        out.insert(node.id);
    }
    for child in &node.children {
        collect_nodes_referencing_faces_or_edges(child, edge_ids, face_ids, out);
    }
}

/// Coalesce a stream of same-mode per-frame `DeformEvent`s into a canonical `SemanticDiff`.
/// Drops zero-net deltas and annotates each vertex delta with affected `FaceId`s and `NodeId`s.
pub fn coalesce_to_semantic_diff(
    events: &[DeformEvent],
    cc: &CurveComplex,
    scene: &SceneNode,
) -> SemanticDiff {
    let mut grouped: BTreeMap<(VertexId, bool), (VertexDelta, usize)> = BTreeMap::new();
    for ev in events {
        let entry = grouped
            .entry((ev.vertex_id, ev.prev_only))
            .or_insert((VertexDelta::ZERO, 0));
        entry.0 = entry.0.add(ev.delta);
        entry.1 += 1;
    }

    let mut entries = Vec::new();
    for ((vid, prev_only), (net_delta, frame_count)) in grouped {
        if net_delta.is_zero() {
            continue;
        }
        let mut incident_edges: BTreeSet<u32> = BTreeSet::new();
        for e in &cc.edges {
            if e.v_start == vid || e.v_end == vid {
                incident_edges.insert(e.id);
            }
        }
        let mut affected_faces_set: BTreeSet<FaceId> = BTreeSet::new();
        for f in &cc.faces {
            if f.half_edges.iter().any(|he| incident_edges.contains(&he.edge)) {
                affected_faces_set.insert(f.id);
            }
        }
        let mut affected_nodes_set: BTreeSet<NodeId> = BTreeSet::new();
        collect_nodes_referencing_faces_or_edges(
            scene,
            &incident_edges,
            &affected_faces_set,
            &mut affected_nodes_set,
        );

        entries.push(CoalescedVertexDiff {
            vertex_id: vid,
            prev_only,
            net_delta,
            frame_count,
            affected_faces: affected_faces_set.into_iter().collect(),
            affected_nodes: affected_nodes_set.into_iter().collect(),
        });
    }

    SemanticDiff {
        raw_event_count: events.len(),
        entries,
    }
}

// ---------------------------------------------------------------------------
// 2. Human-Protected Merge Safety & `topoEpoch` Guard
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ProtectedOverlayOp {
    pub author: AgentKind,
    pub target_vertex: VertexId,
    pub expected_topo_epoch: Epoch,
    pub delta: VertexDelta,
    pub prev_only: bool,
}

#[derive(Debug, Clone, PartialEq)]
pub enum CheckedMergeOutcome {
    Merged(CurveComplex),
    RejectedProtected(VertexId),
    RejectedStaleTopology {
        vid: VertexId,
        expected: Epoch,
        actual: Epoch,
    },
}

/// Three-way checked merge enforcing BOTH `topoEpoch` freshness AND `human_protected_safety`.
/// Mirrors `mergeProtectedOp` in `formal/Mo2dV9/CoCreateAndCaps.lean`.
pub fn merge_protected_op<FEpoch, FProt>(
    cc: &CurveComplex,
    topo_epoch_of: FEpoch,
    is_human_protected: FProt,
    op: ProtectedOverlayOp,
) -> CheckedMergeOutcome
where
    FEpoch: Fn(VertexId) -> Epoch,
    FProt: Fn(VertexId) -> bool,
{
    let actual_epoch = topo_epoch_of(op.target_vertex);
    if actual_epoch != op.expected_topo_epoch {
        return CheckedMergeOutcome::RejectedStaleTopology {
            vid: op.target_vertex,
            expected: op.expected_topo_epoch,
            actual: actual_epoch,
        };
    }
    if op.author == AgentKind::Ai && is_human_protected(op.target_vertex) {
        return CheckedMergeOutcome::RejectedProtected(op.target_vertex);
    }
    CheckedMergeOutcome::Merged(cc.deform_vertex(op.target_vertex, op.delta, op.prev_only))
}

// ---------------------------------------------------------------------------
// 3. Descending Multi-Split Exactness (`descending_multi_split_exact`)
// ---------------------------------------------------------------------------

/// Exact descending 2-cut partition on a slice (`splitTwoDescending`).
pub fn split_two_descending<T: Clone>(xs: &[T], k1: usize, k2: usize) -> (Vec<T>, Vec<T>, Vec<T>) {
    let k2_c = k2.min(xs.len());
    let pref = &xs[..k2_c];
    let seg3 = xs[k2_c..].to_vec();
    let k1_c = k1.min(pref.len());
    let seg1 = pref[..k1_c].to_vec();
    let seg2 = pref[k1_c..].to_vec();
    (seg1, seg2, seg3)
}

/// Confluent arbitrary-arity descending multi-split: sorts cuts in strictly descending order
/// (deduplicating identical cut positions) and partitions `xs` cleanly so the concatenation
/// of all resulting slices equals `xs` identically regardless of input cut ordering!
pub fn split_sequence_descending<T: Clone>(xs: &[T], cuts: &[usize]) -> Vec<Vec<T>> {
    let mut sorted: Vec<usize> = cuts.iter().map(|&k| k.min(xs.len())).collect();
    sorted.sort_unstable_by(|a, b| b.cmp(a));
    sorted.dedup();

    let mut tail_slices: Vec<Vec<T>> = Vec::with_capacity(sorted.len() + 1);
    let mut rem = xs;
    for cut in sorted {
        let (left, right) = rem.split_at(cut);
        tail_slices.push(right.to_vec());
        rem = left;
    }
    tail_slices.push(rem.to_vec());
    tail_slices.reverse();
    tail_slices
}

// ---------------------------------------------------------------------------
// 4. Builder vs. Driver ("Build the Car vs. Drive the Car") Capability Isolation
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Capability {
    Builder,
    Driver,
}

impl Capability {
    pub const fn as_str(self) -> &'static str {
        match self {
            Capability::Builder => "builder",
            Capability::Driver => "driver",
        }
    }

    pub fn parse(s: &str) -> Result<Self, String> {
        match s {
            "builder" => Ok(Capability::Builder),
            "driver" => Ok(Capability::Driver),
            other => Err(format!("unknown Capability '{}'", other)),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PortDomain {
    Continuous,
    DiscreteFin(u32),
}

/// Stable public lens port declared by the Builder (decoupled from internal `VertexId`s).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PortSpec {
    pub port_id: PortId,
    pub name: String,
    pub min_val: Scalar,
    pub max_val: Scalar,
    pub domain: PortDomain,
}

impl PortSpec {
    pub fn validate(&self) -> Result<(), String> {
        if self.name.is_empty() {
            return Err(format!("PortSpec {} name must not be empty", self.port_id));
        }
        if self.min_val > self.max_val {
            return Err(format!(
                "PortSpec {} ('{}') min_val {} > max_val {}",
                self.port_id, self.name, self.min_val, self.max_val
            ));
        }
        if let PortDomain::DiscreteFin(k) = self.domain {
            if k == 0 {
                return Err(format!(
                    "PortSpec {} ('{}') DiscreteFin count must be >= 1",
                    self.port_id, self.name
                ));
            }
        }
        Ok(())
    }

    pub fn accepts_value(&self, val: Scalar) -> bool {
        if val < self.min_val || val > self.max_val {
            return false;
        }
        match self.domain {
            PortDomain::Continuous => true,
            PortDomain::DiscreteFin(k) => val >= 0 && (val as u64) < (k as u64),
        }
    }
}

/// Encapsulated Asset ("Car"): sealed private geometry & matters + stable `public_ports`.
#[derive(Debug, Clone, PartialEq)]
pub struct EncapsulatedAsset {
    pub asset_id: u32,
    pub name: String,
    pub private_complex: CurveComplex,
    pub private_matters: Vec<Matter>,
    pub public_ports: Vec<PortSpec>,
    pub port_values: BTreeMap<PortId, Scalar>,
}

impl EncapsulatedAsset {
    pub fn find_port(&self, pid: PortId) -> Option<&PortSpec> {
        self.public_ports.iter().find(|p| p.port_id == pid)
    }

    pub fn has_port(&self, pid: PortId) -> bool {
        self.find_port(pid).is_some()
    }

    pub fn validate(&self) -> Result<(), String> {
        self.private_complex.validate()?;
        for m in &self.private_matters {
            m.validate()?;
        }
        let mut seen_ids = BTreeSet::new();
        for p in &self.public_ports {
            p.validate()?;
            if !seen_ids.insert(p.port_id) {
                return Err(format!(
                    "EncapsulatedAsset {} duplicate PortId {}",
                    self.asset_id, p.port_id
                ));
            }
        }
        Ok(())
    }
}

/// Operations targeting an `EncapsulatedAsset`:
/// - `DrivePort`: allowed for BOTH `Driver` and `Builder`.
/// - `EditPrivateVertex`: allowed ONLY for `Builder`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AssetOp {
    DrivePort {
        port_id: PortId,
        val: Scalar,
    },
    EditPrivateVertex {
        vertex_id: VertexId,
        delta: VertexDelta,
        prev_only: bool,
    },
}

impl AssetOp {
    pub fn permitted(&self, cap: Capability, asset: &EncapsulatedAsset) -> bool {
        match *self {
            AssetOp::DrivePort { port_id, val } => asset
                .find_port(port_id)
                .map(|p| p.accepts_value(val))
                .unwrap_or(false),
            AssetOp::EditPrivateVertex { .. } => cap == Capability::Builder,
        }
    }
}

/// Apply a single `AssetOp` respecting `Capability` (`driver_preserves_private_rig`).
pub fn apply_asset_op(
    cap: Capability,
    asset: &EncapsulatedAsset,
    op: AssetOp,
) -> Option<EncapsulatedAsset> {
    if !op.permitted(cap, asset) {
        return None;
    }
    match op {
        AssetOp::DrivePort { port_id, val } => {
            let mut next = asset.clone();
            next.port_values.insert(port_id, val);
            Some(next)
        }
        AssetOp::EditPrivateVertex {
            vertex_id,
            delta,
            prev_only,
        } => {
            let mut next = asset.clone();
            next.private_complex = next.private_complex.deform_vertex(vertex_id, delta, prev_only);
            Some(next)
        }
    }
}

/// Execute a finite script of `AssetOp`s sequentially (`upgrade_preserves_driver_script`).
pub fn apply_asset_script(
    cap: Capability,
    asset: &EncapsulatedAsset,
    ops: &[AssetOp],
) -> Option<EncapsulatedAsset> {
    let mut cur = asset.clone();
    for &op in ops {
        cur = apply_asset_op(cap, &cur, op)?;
    }
    Some(cur)
}
