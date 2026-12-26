// SPDX-License-Identifier: MIT OR Apache-2.0
//! mo2d v9.0 Axiom 2 — Intrinsically Acyclic `SceneTree`, `Clip`, `BlendMode` & `Visualizable`.
//!
//! 1:1 Rust zero-dependency mirror of `formal/Mo2dV9/SceneTree.lean` and RFC-001 §3:
//! - Parent-child cycles are unrepresentable by construction via owned recursive `children: Vec<SceneNode>`.
//! - Orthogonal `visible`, `opacity (0..=1000)`, `blend (Normal|Multiply|Screen|Add)`, and `clip_face: Option<FaceId>`.
//! - `Visualizable` trait projecting geometry and `SceneTree` nodes to unified 2D `VisualLine`s.

use super::curve_complex::{CurveComplex, CurveEdge, EdgeId, Face, FaceId, MatterId, NodeId, Scalar};

/// Minimal 4-state compositing blend mode for 2D vector animation & Live2D shading.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum BlendMode {
    Normal,
    Multiply,
    Screen,
    Add,
}

impl BlendMode {
    pub const fn as_str(self) -> &'static str {
        match self {
            BlendMode::Normal => "normal",
            BlendMode::Multiply => "multiply",
            BlendMode::Screen => "screen",
            BlendMode::Add => "add",
        }
    }

    pub fn parse(s: &str) -> Result<Self, String> {
        match s {
            "normal" => Ok(BlendMode::Normal),
            "multiply" => Ok(BlendMode::Multiply),
            "screen" => Ok(BlendMode::Screen),
            "add" => Ok(BlendMode::Add),
            other => Err(format!("unknown BlendMode '{}'", other)),
        }
    }
}

/// Geometric content drawn by a `SceneNode` from `CurveComplex` or `Matter`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum DrawPayload {
    Empty,
    Edges(Vec<EdgeId>),
    Faces(Vec<FaceId>),
    MatterVisual(MatterId),
}

impl DrawPayload {
    pub fn rewrite_for_split(&self, target_id: EdgeId, e1_id: EdgeId, e2_id: EdgeId) -> Self {
        match self {
            DrawPayload::Edges(eids) => {
                let mut out = Vec::with_capacity(eids.len());
                for &eid in eids {
                    if eid == target_id {
                        out.push(e1_id);
                        out.push(e2_id);
                    } else {
                        out.push(eid);
                    }
                }
                DrawPayload::Edges(out)
            }
            other => other.clone(),
        }
    }

    pub fn validate_refs(&self, cc: &CurveComplex) -> Result<(), String> {
        match self {
            DrawPayload::Empty | DrawPayload::MatterVisual(_) => Ok(()),
            DrawPayload::Edges(eids) => {
                for &eid in eids {
                    if cc.find_edge(eid).is_none() {
                        return Err(format!("DrawPayload::Edges references missing EdgeId {}", eid));
                    }
                }
                Ok(())
            }
            DrawPayload::Faces(fids) => {
                for &fid in fids {
                    if cc.find_face(fid).is_none() {
                        return Err(format!("DrawPayload::Faces references missing FaceId {}", fid));
                    }
                }
                Ok(())
            }
        }
    }
}

/// Explicit ownership discriminant for `SceneNode.asset_ref` boundaries.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AssetKind {
    Owned,
    External,
}

impl AssetKind {
    pub const fn as_str(self) -> &'static str {
        match self {
            AssetKind::Owned => "owned",
            AssetKind::External => "external",
        }
    }

    pub fn parse(s: &str) -> Result<Self, String> {
        match s {
            "owned" => Ok(AssetKind::Owned),
            "external" => Ok(AssetKind::External),
            other => Err(format!("unknown AssetKind '{}'", other)),
        }
    }
}

/// Inductive Scene Tree: cycles are impossible to represent in Rust's ownership tree.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SceneNode {
    pub id: NodeId,
    pub visible: bool,
    /// Fixed-point opacity in `0..=1000`.
    pub opacity: u16,
    pub blend: BlendMode,
    /// Must reference an existing closed `FaceId` when `Some`.
    pub clip_face: Option<FaceId>,
    pub payload: DrawPayload,
    pub children: Vec<SceneNode>,
    /// Optional reference to an encapsulated asset ID (omitted in canonical JSON when `None`).
    pub asset_ref: Option<u32>,
    /// Explicit ownership kind for `asset_ref` nodes (omitted in canonical JSON when `None`).
    pub asset_kind: Option<AssetKind>,
    /// Optional legacy `.mo2d/v9.0` per-node boundary seal lock (omitted in canonical JSON when `false`).
    pub sealed: bool,
}

impl SceneNode {
    pub fn empty_root(id: NodeId) -> Self {
        Self {
            id,
            visible: true,
            opacity: 1000,
            blend: BlendMode::Normal,
            clip_face: None,
            payload: DrawPayload::Empty,
            children: Vec::new(),
            asset_ref: None,
            asset_kind: None,
            sealed: false,
        }
    }

    /// True when this node is an externally referenced asset (prefers explicit `asset_kind`,
    /// falling back to `children.is_empty()` for legacy `.mo2d/v9.0` nodes).
    pub fn is_external_asset_leaf(&self) -> bool {
        if self.asset_ref.is_none() {
            return false;
        }
        match self.asset_kind {
            Some(kind) => kind == AssetKind::External,
            None => self.children.is_empty(),
        }
    }

    /// Total number of nodes in this subtree (pure structural recursion).
    pub fn size(&self) -> usize {
        1 + self.children.iter().map(SceneNode::size).sum::<usize>()
    }

    /// Check whether `target` exists in this subtree.
    pub fn contains(&self, target: NodeId) -> bool {
        self.id == target || self.children.iter().any(|c| c.contains(target))
    }

    /// Toggle visibility on `target` without altering clip mask, blend mode, opacity, or payload.
    /// Mirrors `SceneNode.setVisible` (`setVisible_preserves_clip_blend`).
    pub fn set_visible(&self, target: NodeId, vis: bool) -> Self {
        Self {
            id: self.id,
            visible: if self.id == target { vis } else { self.visible },
            opacity: self.opacity,
            blend: self.blend,
            clip_face: self.clip_face,
            payload: self.payload.clone(),
            children: self.children.iter().map(|c| c.set_visible(target, vis)).collect(),
            asset_ref: self.asset_ref,
            asset_kind: self.asset_kind,
            sealed: self.sealed,
        }
    }

    /// Update blend mode on `target` without altering visibility or clip mask.
    /// Mirrors `SceneNode.setBlend` (`setBlend_preserves_clip`).
    pub fn set_blend(&self, target: NodeId, new_blend: BlendMode) -> Self {
        Self {
            id: self.id,
            visible: self.visible,
            opacity: self.opacity,
            blend: if self.id == target { new_blend } else { self.blend },
            clip_face: self.clip_face,
            payload: self.payload.clone(),
            children: self.children.iter().map(|c| c.set_blend(target, new_blend)).collect(),
            asset_ref: self.asset_ref,
            asset_kind: self.asset_kind,
            sealed: self.sealed,
        }
    }

    /// Update clip face on `target` decoupled from geometry/physics.
    pub fn set_clip(&self, target: NodeId, new_clip: Option<FaceId>) -> Self {
        Self {
            id: self.id,
            visible: self.visible,
            opacity: self.opacity,
            blend: self.blend,
            clip_face: if self.id == target { new_clip } else { self.clip_face },
            payload: self.payload.clone(),
            children: self.children.iter().map(|c| c.set_clip(target, new_clip)).collect(),
            asset_ref: self.asset_ref,
            asset_kind: self.asset_kind,
            sealed: self.sealed,
        }
    }

    /// Update boundary seal lock on `target` decoupled from geometry/physics.
    pub fn set_sealed(&self, target: NodeId, new_sealed: bool) -> Self {
        Self {
            id: self.id,
            visible: self.visible,
            opacity: self.opacity,
            blend: self.blend,
            clip_face: self.clip_face,
            payload: self.payload.clone(),
            children: self
                .children
                .iter()
                .map(|c| c.set_sealed(target, new_sealed))
                .collect(),
            asset_ref: self.asset_ref,
            asset_kind: self.asset_kind,
            sealed: if self.id == target {
                new_sealed
            } else {
                self.sealed
            },
        }
    }

    /// Atomically rewrite edge references across the entire scene tree when `target_id` splits.
    pub fn rewrite_for_split(&self, target_id: EdgeId, e1_id: EdgeId, e2_id: EdgeId) -> Self {
        Self {
            id: self.id,
            visible: self.visible,
            opacity: self.opacity,
            blend: self.blend,
            clip_face: self.clip_face,
            payload: self.payload.rewrite_for_split(target_id, e1_id, e2_id),
            children: self
                .children
                .iter()
                .map(|c| c.rewrite_for_split(target_id, e1_id, e2_id))
                .collect(),
            asset_ref: self.asset_ref,
            asset_kind: self.asset_kind,
            sealed: self.sealed,
        }
    }

    /// Validate `SceneRefsValid` + `SceneNode.idsNodup`: every `NodeId` is globally unique,
    /// every `clip_face`, `EdgeId`, and `FaceId` exists in `cc`, and `opacity <= 1000`.
    pub fn validate_refs(&self, cc: &CurveComplex) -> Result<(), String> {
        let mut seen = std::collections::BTreeSet::new();
        self.validate_refs_inner(cc, &mut seen)
    }

    fn validate_refs_inner(
        &self,
        cc: &CurveComplex,
        seen: &mut std::collections::BTreeSet<NodeId>,
    ) -> Result<(), String> {
        if !seen.insert(self.id) {
            return Err(format!("duplicate SceneNode id {} in SceneTree", self.id));
        }
        if self.opacity > 1000 {
            return Err(format!(
                "SceneNode {} opacity {} exceeds fixed-point max 1000",
                self.id, self.opacity
            ));
        }
        if let Some(fid) = self.clip_face {
            if cc.find_face(fid).is_none() {
                return Err(format!(
                    "SceneNode {} clipFace references missing FaceId {}",
                    self.id, fid
                ));
            }
        }
        self.payload.validate_refs(cc)?;
        for child in &self.children {
            child.validate_refs_inner(cc, seen)?;
        }
        Ok(())
    }
}

/// Unified 2D visual line projection emitted to human canvas & AI viewport ("Visual Monism").
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct VisualLine {
    pub tag: u32,
    pub pts: Vec<(Scalar, Scalar)>,
    pub closed: bool,
}

/// Everything in mo2d projects cleanly to 2D lines without conflating orthogonal runtime types.
pub trait Visualizable {
    fn project_lines(&self) -> Vec<VisualLine>;
}

impl Visualizable for CurveEdge {
    fn project_lines(&self) -> Vec<VisualLine> {
        vec![VisualLine {
            tag: self.id,
            pts: vec![(self.ctrl_x, self.ctrl_y)],
            closed: false,
        }]
    }
}

impl Visualizable for Face {
    fn project_lines(&self) -> Vec<VisualLine> {
        vec![VisualLine {
            tag: self.id,
            pts: Vec::new(),
            closed: true,
        }]
    }
}

/// Collect visual lines from an entire `SceneNode` tree.
/// An invisible `SceneNode` emits an empty list (`invisible_node_emits_empty`).
pub fn collect_scene_visuals<F>(node: &SceneNode, resolve: &F) -> Vec<VisualLine>
where
    F: Fn(&DrawPayload) -> Vec<VisualLine>,
{
    if !node.visible {
        return Vec::new();
    }
    let mut out = resolve(&node.payload);
    for child in &node.children {
        out.extend(collect_scene_visuals(child, resolve));
    }
    out
}
