//! Evaluation: relation DAG → topological order → per-frame evaluation.
//!
//! Pipeline per tick (docs/relations.md §4):
//!   1. working state = rest document state (positions/widths/colors)
//!   2. relations in topological order: track (sample at tick) → share → bind
//!   3. result feeds the renderer
//!
//! Determinism: Kahn's algorithm with stable (document-order) tie-breaking,
//! fixed iteration counts in the bezier solver, no hash-ordered iteration.

use crate::json::Value;
use crate::math::Vec3;
use crate::model::*;
use std::collections::{BTreeMap, BTreeSet};

/// An evaluated node as seen by the renderer.
#[derive(Debug, Clone, PartialEq)]
pub struct EvalNode {
    pub p: Vec3,
    pub width: f64,
    pub color: [u8; 4],
    /// Per-node fill color (B3): defaults to the line fill color; a gradient
    /// relation bound to the fill overwrites it per node.
    pub fill: [u8; 4],
    /// Texture anchor (B5).
    pub uv: Option<(f64, f64)>,
    pub handle_in: Option<Vec3>,
    pub handle_out: Option<Vec3>,
}

#[derive(Debug, Clone, PartialEq)]
pub struct EvalLine {
    pub id: String,
    pub tags: Vec<String>,
    pub closed: bool,
    pub stroke_on: bool,
    pub fill_on: bool,
    pub fill_color: [u8; 4],
    /// External texture path (B5); None = plain fill.
    pub texture: Option<String>,
    pub width: f64,
    /// False when a group/layer relation hides the line (B4).
    pub visible: bool,
    pub nodes: Vec<EvalNode>,
    pub segs: Vec<SegAttrs>,
}

impl EvalLine {
    pub fn seg(&self, i: usize) -> &SegAttrs {
        self.segs.get(i).unwrap_or(&STATIC_SEG)
    }
}

static STATIC_SEG: SegAttrs = SegAttrs {
    seg_type: SegType::Straight,
    visible: true,
    interp: None,
    unknown: Vec::new(),
};

/// Shared `Anchor` incidence index across geometric lines (anchors appearing on
/// ≥ 2 lines represent a single promoted ECS entity `(anchor_id, Point, pos)`).
#[derive(Debug, Default)]
struct SharedAnchorInfo {
    carriers: BTreeMap<String, Vec<(String, usize)>>,
    by_slot: BTreeMap<(String, usize), String>,
    directly_driven: BTreeSet<String>,
}

impl SharedAnchorInfo {
    fn build(doc: &Document) -> Self {
        let mut raw: BTreeMap<String, Vec<(String, usize)>> = BTreeMap::new();
        for l in &doc.lines {
            if !l.is_track() {
                for (idx, n) in l.nodes.iter().enumerate() {
                    if let Some(a) = &n.anchor {
                        raw.entry(a.clone()).or_default().push((l.id.clone(), idx));
                    }
                }
            }
        }
        let carriers: BTreeMap<String, Vec<(String, usize)>> =
            raw.into_iter().filter(|(_, v)| v.len() >= 2).collect();
        if carriers.is_empty() {
            return Self::default();
        }
        let mut by_slot = BTreeMap::new();
        for (aid, slots) in &carriers {
            for (lid, idx) in slots {
                by_slot.insert((lid.clone(), *idx), aid.clone());
            }
        }
        let mut info = SharedAnchorInfo {
            carriers,
            by_slot,
            directly_driven: BTreeSet::new(),
        };
        for r in &doc.relations {
            for aid in info.carriers.keys() {
                let direct = match r.kind {
                    RelationKind::Bind => info.carriers[aid].iter().any(|(l, _)| r.bind_target == *l),
                    RelationKind::Group => info.carriers[aid]
                        .iter()
                        .any(|(l, _)| r.group_members.iter().any(|m| m == l)),
                    RelationKind::Share => info.carriers[aid]
                        .iter()
                        .any(|(l, k)| r.share_driven.0 == *l && r.share_driven.1 == *k),
                    RelationKind::Track if r.track_attr == TrackAttr::Position => info.carriers[aid]
                        .iter()
                        .any(|(l, k)| {
                            r.track_target_line == *l
                                && (r.track_target_node == Some(*k) || r.track_target_node.is_none())
                        }),
                    RelationKind::Oscillate if r.osc_attr == TrackAttr::Position => info.carriers[aid]
                        .iter()
                        .any(|(l, k)| {
                            r.osc_target == *l && (r.osc_node == Some(*k) || r.osc_node.is_none())
                        }),
                    _ => false,
                };
                if direct {
                    info.directly_driven.insert(aid.clone());
                }
            }
        }
        info
    }

    fn anchors_on_line(&self, doc: &Document, line_id: &str) -> Vec<String> {
        if self.carriers.is_empty() {
            return Vec::new();
        }
        let Ok(l) = doc.line(line_id) else {
            return Vec::new();
        };
        l.nodes
            .iter()
            .filter_map(|n| n.anchor.as_ref())
            .filter(|a| self.carriers.contains_key(*a))
            .cloned()
            .collect()
    }

    fn relation_writes_anchor(&self, r: &Relation, aid: &str) -> bool {
        let Some(slots) = self.carriers.get(aid) else {
            return false;
        };
        match r.kind {
            RelationKind::Bind => slots.iter().any(|(l, _)| r.bind_target == *l),
            RelationKind::Group => slots
                .iter()
                .any(|(l, _)| r.group_members.iter().any(|m| m == l)),
            RelationKind::Share => slots
                .iter()
                .any(|(l, k)| r.share_driven.0 == *l && r.share_driven.1 == *k),
            RelationKind::Track => {
                r.track_attr == TrackAttr::Position
                    && slots.iter().any(|(l, k)| {
                        r.track_target_line == *l
                            && (r.track_target_node == Some(*k) || r.track_target_node.is_none())
                    })
            }
            RelationKind::Oscillate => {
                r.osc_attr == TrackAttr::Position
                    && slots.iter().any(|(l, k)| {
                        r.osc_target == *l && (r.osc_node == Some(*k) || r.osc_node.is_none())
                    })
            }
            RelationKind::Respond => r.resp_actions.iter().any(|a| match a {
                RespondAction::WritePosition { line, node, .. } => slots
                    .iter()
                    .any(|(l, k)| line == l && (*node == Some(*k) || node.is_none())),
                _ => false,
            }),
            RelationKind::Constraint => {
                !self.directly_driven.contains(aid)
                    && slots
                        .iter()
                        .any(|(l, k)| r.const_line == *l && !r.const_pins.contains(k))
            }
            RelationKind::Sim | RelationKind::Gradient | RelationKind::Particles => false,
        }
    }

    /// Resolve implicit shared-anchor welds on a `Sim` line: any knot on
    /// `sim_line` carrying a shared `Anchor` (not already overridden in
    /// `r.sim_anchors`) welds to the upstream carrier of that `Anchor`.
    fn sim_auto_anchors(&self, doc: &Document, r: &Relation) -> Vec<(usize, String, usize)> {
        if self.carriers.is_empty() {
            return Vec::new();
        }
        let Ok(sim_line) = doc.line(&r.sim_line) else {
            return Vec::new();
        };
        let mut out = Vec::new();
        for (idx, nd) in sim_line.nodes.iter().enumerate() {
            if r.sim_anchors.iter().any(|(n, _, _)| *n == idx) {
                continue;
            }
            let Some(aid) = nd.anchor.as_ref() else {
                continue;
            };
            let Some(slots) = self.carriers.get(aid) else {
                continue;
            };
            let preferred = slots
                .iter()
                .find(|(l, _)| {
                    *l != r.sim_line
                        && doc
                            .relations
                            .iter()
                            .any(|or| self.relation_writes_anchor(or, aid) && or.writes_all().contains(&l.as_str()))
                })
                .or_else(|| slots.iter().find(|(l, _)| *l != r.sim_line));
            if let Some((dl, dn)) = preferred {
                out.push((idx, dl.clone(), *dn));
            }
        }
        out
    }
}

/// True when `r` writes node positions on `line` (used by `topo_order` so
/// `constraint` runs after every position driver of its line while keeping
/// `Relation::reads()` free of self-edges).
fn writes_position_on(r: &Relation, line: &str) -> bool {
    match r.kind {
        RelationKind::Track => r.track_target_line == line && r.track_attr == TrackAttr::Position,
        RelationKind::Share => r.share_driven.0 == line,
        RelationKind::Oscillate => r.osc_target == line && r.osc_attr == TrackAttr::Position,
        RelationKind::Respond => r
            .resp_actions
            .iter()
            .any(|a| matches!(a, RespondAction::WritePosition { line: l, .. } if l == line)),
        RelationKind::Bind => r.bind_target == line,
        RelationKind::Group => r.group_members.iter().any(|m| m == line),
        RelationKind::Sim => r.sim_line == line,
        RelationKind::Constraint | RelationKind::Gradient | RelationKind::Particles => false,
    }
}

/// Topologically sort relations. Edge R1→R2 when R2 reads a line R1 writes,
/// when R2 reads/pins a shared `Anchor` entity R1 writes, or when R2 is a
/// `constraint` on a line whose positions R1 drives.
/// Returns the evaluation order (indices into doc.relations) or a cycle error.
pub fn topo_order(doc: &Document) -> Result<Vec<usize>, String> {
    let n = doc.relations.len();
    let sa = SharedAnchorInfo::build(doc);
    let mut order = Vec::with_capacity(n);
    let mut placed = vec![false; n];
    let mut remaining = n;

    // Deterministic multi-pass: each pass places every relation whose inputs
    // are already satisfied, in document order. O(n²) worst case — MVP scale.
    while remaining > 0 {
        let mut progress = false;
        for i in 0..n {
            if placed[i] {
                continue;
            }
            let r = &doc.relations[i];
            let reads_clear = r.reads().iter().copied().all(|read| {
                let line_writers_clear = doc
                    .relations
                    .iter()
                    .enumerate()
                    .all(|(j, other)| placed[j] || j == i || !other.writes_all().contains(&read));
                let anchor_writers_clear = sa.anchors_on_line(doc, read).iter().all(|aid| {
                    doc.relations
                        .iter()
                        .enumerate()
                        .all(|(j, other)| placed[j] || j == i || !sa.relation_writes_anchor(other, aid))
                });
                line_writers_clear && anchor_writers_clear
            });
            let drivers_clear = match r.kind {
                RelationKind::Constraint => {
                    let target = r.const_line.as_str();
                    let local_clear = doc
                        .relations
                        .iter()
                        .enumerate()
                        .all(|(j, other)| placed[j] || j == i || !writes_position_on(other, target));
                    let shared_clear = sa.anchors_on_line(doc, target).iter().all(|aid| {
                        if sa.relation_writes_anchor(r, aid) {
                            true
                        } else {
                            doc.relations
                                .iter()
                                .enumerate()
                                .all(|(j, other)| placed[j] || j == i || !sa.relation_writes_anchor(other, aid))
                        }
                    });
                    local_clear && shared_clear
                }
                RelationKind::Sim => sa.sim_auto_anchors(doc, r).iter().all(|(_, dl, _)| {
                    let line_clear = doc
                        .relations
                        .iter()
                        .enumerate()
                        .all(|(j, other)| placed[j] || j == i || !other.writes_all().contains(&dl.as_str()));
                    let anchor_clear = sa.anchors_on_line(doc, dl).iter().all(|aid| {
                        doc.relations
                            .iter()
                            .enumerate()
                            .all(|(j, other)| placed[j] || j == i || !sa.relation_writes_anchor(other, aid))
                    });
                    line_clear && anchor_clear
                }),
                _ => true,
            };
            if reads_clear && drivers_clear {
                order.push(i);
                placed[i] = true;
                remaining -= 1;
                progress = true;
            }
        }
        if !progress {
            let stuck: Vec<String> = doc
                .relations
                .iter()
                .enumerate()
                .filter(|(i, _)| !placed[*i])
                .map(|(_, r)| r.id.clone())
                .collect();
            return Err(format!("relation cycle detected among: {}", stuck.join(", ")));
        }
    }
    Ok(order)
}

/// Evaluate the document at `tick` — the time-driven entry point: folds the
/// document's recorded event prefix (empty prefix = pure time-driven behavior,
/// identical to pre-C7 evaluation, so every existing gate is untouched).
pub fn evaluate(doc: &Document, tick: i64) -> Result<Vec<EvalLine>, String> {
    evaluate_with_events(doc, tick, &[])
}

/// D21/D33 evaluation output: evaluated renderable lines, non-addressable
/// `DerivedPaths` geometry streams emitted by `Gen` / `Fold(particles)`,
/// plus the pure-data `Effects[]` outbox emitted by `Fold`.
#[derive(Debug, Clone, PartialEq)]
pub struct EvalFrame {
    pub lines: Vec<EvalLine>,
    pub derived_streams: Vec<DerivedPaths>,
    pub effects: Vec<EffectIntent>,
}

/// Evaluate with an extra event slice on top of the document's recorded
/// events (`doc.events` ++ `extra`, sorted by `(tick, seq)`) — the pure
/// decomposition `Frame(t) = Slice(doc, Fold(0 → t), t, All)` of
/// relations.md §4 / architecture §3.2–§3.3.
pub fn evaluate_with_events(doc: &Document, tick: i64, extra: &[MoEvent]) -> Result<Vec<EvalLine>, String> {
    Ok(evaluate_frame(doc, tick, extra)?.lines)
}

/// Canonical D21 evaluation entry point returning both evaluated lines and the
/// deterministic pure-data `Effects[]` outbox for external Host Effect Handlers.
/// D28 rendering policy controlling L1–L3 implicit bare-line painting.
/// `LegacyV1` preserves v1 bare-line auto-stroke/fill for backward compatibility
/// on frozen/legacy gates; `StrictRenderBindOnly` enforces zero bare-line implicit
/// shapes in L1–L3 so only explicit `RenderBind` (`"shape"`-tagged) or explicit
/// `RenderNode.derived` (`"particle"`-tagged) drawables paint.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RenderPolicy {
    LegacyV1,
    StrictRenderBindOnly,
}

fn evaluate_frame_inner(
    doc: &Document,
    tick: i64,
    extra: &[MoEvent],
    policy: RenderPolicy,
) -> Result<EvalFrame, String> {
    let owned: Vec<MoEvent>;
    let events: &[MoEvent] = if !doc.has_input_manifolds() {
        if extra.is_empty() {
            &doc.events
        } else {
            owned = doc.events.iter().cloned().chain(extra.iter().cloned()).collect();
            &owned
        }
    } else {
        let mut merged = doc.collect_input_manifold_events()?;
        if !extra.is_empty() {
            merged.extend(extra.iter().cloned());
            merged.sort_by_key(|e| (e.tick, e.seq));
        }
        owned = merged;
        &owned
    };
    let order = topo_order(doc)?;
    let doc_index = doc_line_index(doc);
    let sa = SharedAnchorInfo::build(doc);
    let sim_cones = build_sim_cones(doc, &order, &sa);
    let state = fold_causal_state(doc, &doc_index, &order, &sa, tick, events, &sim_cones)?;
    let mut derived_streams = Vec::new();
    let mut lines = slice_world(
        doc,
        &doc_index,
        &order,
        &sa,
        &state,
        tick,
        None,
        &sim_cones,
        Some(&mut derived_streams),
    )?;
    apply_paint_profiles(doc, &doc_index, &mut lines)?;
    materialize_render_binds(doc, &doc_index, &mut lines)?;
    if policy == RenderPolicy::StrictRenderBindOnly {
        for l in &mut lines {
            if !l.tags.iter().any(|t| t == "shape" || t == "particle") {
                l.stroke_on = false;
                l.fill_on = false;
            }
        }
    }
    Ok(EvalFrame { lines, derived_streams, effects: state.fold.effects })
}

pub fn evaluate_frame(doc: &Document, tick: i64, extra: &[MoEvent]) -> Result<EvalFrame, String> {
    evaluate_frame_inner(doc, tick, extra, RenderPolicy::LegacyV1)
}

/// Pure document-only frame evaluation (D28): consumes all input events directly from
/// the document's `Manifold<Time, Event>` (`doc.events` / `"input"`-tagged track lines)
/// with the supplied `RenderPolicy`.
pub fn evaluate_doc_frame_with_policy(
    doc: &Document,
    tick: i64,
    extra: &[MoEvent],
    policy: RenderPolicy,
) -> Result<EvalFrame, String> {
    evaluate_frame_inner(doc, tick, extra, policy)
}

pub fn evaluate_doc_frame(doc: &Document, tick: i64) -> Result<EvalFrame, String> {
    evaluate_frame_inner(doc, tick, &[], RenderPolicy::LegacyV1)
}

/// D28 strict kernel evaluation: consumes document `Manifold<Time, Event>` exclusively
/// and suppresses all un-bound bare-line implicit shapes in L1–L3.
pub fn evaluate_doc_frame_strict(doc: &Document, tick: i64) -> Result<EvalFrame, String> {
    evaluate_frame_inner(doc, tick, &[], RenderPolicy::StrictRenderBindOnly)
}

/// Deterministic surface hit test against `target_id` evaluated at `(tick, events)`
/// over `Cone({target_id})` (used by C8 `event.fire` / `rebuild_gesture_for_target`
/// so gesture containment tracks moving, bound, constrained, simulated, and
/// respond-displaced targets identically to `respond` evaluation).
pub fn hit_test_target_at(
    doc: &Document,
    events: &[MoEvent],
    tick: i64,
    target_id: &str,
    p: Vec3,
    radius: f64,
) -> bool {
    let Ok(rest_line) = doc.line(target_id) else {
        return false;
    };
    if rest_line.is_track() {
        return false;
    }
    let eval_try = (|| -> Result<Option<EvalLine>, String> {
        let order = topo_order(doc)?;
        let doc_index = doc_line_index(doc);
        let sa = SharedAnchorInfo::build(doc);
        let sim_cones = build_sim_cones(doc, &order, &sa);
        let state = fold_causal_state(doc, &doc_index, &order, &sa, tick, events, &sim_cones)?;
        let cone = ConeSpec::build(doc, &order, &sa, &[target_id], None);
        let mut sliced = slice_world(doc, &doc_index, &order, &sa, &state, tick, Some(&cone), &sim_cones, None)?;
        apply_paint_profiles(doc, &doc_index, &mut sliced)?;
        Ok(sliced.into_iter().find(|l| l.id == target_id))
    })();
    match eval_try {
        Ok(Some(el)) => point_hits_eval_line(&el, p, radius),
        _ => point_hits_eval_line(&eval_line_from_doc(rest_line), p, radius),
    }
}

pub(crate) fn eval_line_from_doc(l: &Line) -> EvalLine {
    EvalLine {
        id: l.id.clone(),
        tags: l.tags.clone(),
        closed: l.closed,
        stroke_on: l.stroke_on,
        fill_on: l.fill_on,
        fill_color: l.fill_color,
        texture: l.texture.clone(),
        width: l.width,
        visible: true,
        nodes: l
            .nodes
            .iter()
            .enumerate()
            .map(|(idx, n)| EvalNode {
                p: match n.pos {
                    NodePos::Geom(v) => v,
                    NodePos::Tick(t) => Vec3::new(t as f64, 0.0, 0.0), // placeholder, never rendered
                },
                // B2: width = node override | line width × pressure, brush-scaled;
                // color = line/node level, then brush tint.
                width: l.stroke_width(idx),
                color: l.stroke_color(idx),
                fill: l.fill_color,
                uv: n.uv.map(|uv| (uv[0], uv[1])),
                handle_in: n.handle_in,
                handle_out: n.handle_out,
            })
            .collect(),
        segs: l.segs.clone(),
    }
}

fn doc_line_index(doc: &Document) -> BTreeMap<&str, usize> {
    let mut map = BTreeMap::new();
    for (i, l) in doc.lines.iter().enumerate() {
        map.entry(l.id.as_str()).or_insert(i);
    }
    map
}

// ---------------------------------------------------------------------------
// Slice ∘ Fold causal state & upstream dependency cones
// ---------------------------------------------------------------------------

/// Canonical 240Hz Verlet state of a `Sim` relation, stepped strictly along
/// `k * SIM_SUBSTEP_TICKS` inside `Fold`.
#[derive(Debug, Clone)]
struct SimState {
    rest: Vec<Vec3>,
    rest_len: Vec<f64>,
    p: Vec<Vec3>,
    prev: Vec<Vec3>,
    anchored: BTreeMap<usize, (String, usize)>,
    /// Last committed substep index (`t_done = last_step * SIM_SUBSTEP_TICKS`).
    last_step: i64,
}

/// One alive particle tracked across `[t_spawn, target]` inside `Fold`.
#[derive(Debug, Clone)]
struct AliveParticle {
    k: i64,
    t_spawn: i64,
    pp: Vec3,
    pv: Vec3,
    base_dir: Vec3,
    steps_done: usize,
}

/// Unified causal state `Σ(t)` accumulated by `Fold(0 → t)`:
/// event-driven channels, edge sets, Verlet chain states, and alive particles.
#[derive(Debug, Default, Clone)]
struct CausalState {
    fold: Fold,
    sims: BTreeMap<usize, SimState>,
    particles: BTreeMap<usize, Vec<AliveParticle>>,
}

/// Minimal upstream dependency cone `Cone(Q)` for partial `Slice` queries:
/// materializes only the document lines and topological relation subsequence
/// required to evaluate target lines `Q`.
#[derive(Debug, Clone)]
struct ConeSpec {
    /// Sorted indices into `doc.lines`.
    line_indices: Vec<usize>,
    /// Subsequence of `topo_order(doc)` indices into `doc.relations`.
    rel_order: Vec<usize>,
}

impl ConeSpec {
    fn build(
        doc: &Document,
        order: &[usize],
        sa: &SharedAnchorInfo,
        targets: &[&str],
        exclude_rel: Option<usize>,
    ) -> ConeSpec {
        let mut needed: BTreeSet<String> = targets
            .iter()
            .copied()
            .filter(|id| !id.is_empty())
            .map(str::to_string)
            .collect();
        let mut needed_anchors: BTreeSet<String> = BTreeSet::new();
        for id in &needed {
            for aid in sa.anchors_on_line(doc, id) {
                needed_anchors.insert(aid);
            }
        }
        let mut rev_rels: Vec<usize> = Vec::new();
        for &ri in order.iter().rev() {
            if exclude_rel == Some(ri) {
                continue;
            }
            let r = &doc.relations[ri];
            if matches!(r.kind, RelationKind::Gradient | RelationKind::Particles) {
                continue;
            }
            let writes = r.writes_all();
            let writes_needed_line = writes.iter().any(|w| needed.contains(*w));
            let writes_needed_anchor = !needed_anchors.is_empty()
                && needed_anchors
                    .iter()
                    .any(|aid| sa.relation_writes_anchor(r, aid));
            if writes_needed_line || writes_needed_anchor {
                rev_rels.push(ri);
                for w in writes {
                    if !w.is_empty() && needed.insert(w.to_string()) {
                        for aid in sa.anchors_on_line(doc, w) {
                            needed_anchors.insert(aid);
                        }
                    }
                }
                // Track samples `doc.lines` directly by index, so its trackLine
                // need not be materialized into the working `EvalLine` slice.
                if r.kind != RelationKind::Track {
                    for read in r.reads() {
                        if !read.is_empty() && needed.insert(read.to_string()) {
                            for aid in sa.anchors_on_line(doc, read) {
                                needed_anchors.insert(aid);
                            }
                        }
                    }
                }
                if r.kind == RelationKind::Sim {
                    for (_, dl, _) in sa.sim_auto_anchors(doc, r) {
                        if needed.insert(dl.clone()) {
                            for aid in sa.anchors_on_line(doc, &dl) {
                                needed_anchors.insert(aid);
                            }
                        }
                    }
                }
            }
        }
        rev_rels.reverse();
        let line_indices: Vec<usize> = doc
            .lines
            .iter()
            .enumerate()
            .filter_map(|(i, l)| if needed.contains(&l.id) { Some(i) } else { None })
            .collect();
        ConeSpec { line_indices, rel_order: rev_rels }
    }

    fn has_continuous_position_driver(&self, doc: &Document) -> bool {
        self.rel_order.iter().any(|&ri| {
            let r = &doc.relations[ri];
            matches!(
                (&r.kind, &r.track_attr, &r.osc_attr),
                (RelationKind::Track, TrackAttr::Position, _)
                    | (RelationKind::Oscillate, _, TrackAttr::Position)
                    | (RelationKind::Sim, _, _)
            )
        })
    }
}

fn build_sim_cones(doc: &Document, order: &[usize], sa: &SharedAnchorInfo) -> BTreeMap<usize, ConeSpec> {
    let mut map = BTreeMap::new();
    for &ri in order {
        let r = &doc.relations[ri];
        if r.kind == RelationKind::Sim {
            let mut seeds: Vec<String> = r.reads().into_iter().map(str::to_string).collect();
            for (_, dl, _) in sa.sim_auto_anchors(doc, r) {
                if !seeds.contains(&dl) {
                    seeds.push(dl);
                }
            }
            let refs: Vec<&str> = seeds.iter().map(|s| s.as_str()).collect();
            map.insert(ri, ConeSpec::build(doc, order, sa, &refs, Some(ri)));
        }
    }
    map
}

fn broadcast_anchor_slot(
    sa: &SharedAnchorInfo,
    lines: &mut [EvalLine],
    src_line: &str,
    src_slot: usize,
    active_driven_anchors: &mut BTreeSet<String>,
) {
    if sa.carriers.is_empty() {
        return;
    }
    let Some(aid) = sa.by_slot.get(&(src_line.to_string(), src_slot)) else {
        return;
    };
    let Some(src_li) = lines.iter().position(|l| l.id == src_line) else {
        return;
    };
    let Some(nd) = lines[src_li].nodes.get(src_slot) else {
        return;
    };
    let p = nd.p;
    active_driven_anchors.insert(aid.clone());
    if let Some(carriers) = sa.carriers.get(aid) {
        for (dst_line, dst_slot) in carriers {
            if let Some(dst_li) = lines.iter().position(|l| l.id == *dst_line) {
                if *dst_slot < lines[dst_li].nodes.len() {
                    lines[dst_li].nodes[*dst_slot].p = p;
                }
            }
        }
    }
}

fn broadcast_all_line_anchors(
    sa: &SharedAnchorInfo,
    lines: &mut [EvalLine],
    src_line: &str,
    active_driven_anchors: &mut BTreeSet<String>,
) {
    if sa.carriers.is_empty() {
        return;
    }
    let Some(src_li) = lines.iter().position(|l| l.id == src_line) else {
        return;
    };
    let count = lines[src_li].nodes.len();
    for slot in 0..count {
        broadcast_anchor_slot(sa, lines, src_line, slot, active_driven_anchors);
    }
}

/// Instantaneous stateless slice `Slice(doc, Σ, tick, cone)`:
/// projects causal state `Σ` and evaluates pure algebraic relations over the
/// requested cone (`None` = full frame `All`).
#[allow(clippy::too_many_arguments)]
fn slice_world(
    doc: &Document,
    doc_index: &BTreeMap<&str, usize>,
    order: &[usize],
    sa: &SharedAnchorInfo,
    state: &CausalState,
    tick: i64,
    cone: Option<&ConeSpec>,
    sim_cones: &BTreeMap<usize, ConeSpec>,
    mut derived_streams: Option<&mut Vec<DerivedPaths>>,
) -> Result<Vec<EvalLine>, String> {
    let mut lines: Vec<EvalLine> = match cone {
        Some(c) => c.line_indices.iter().map(|&i| eval_line_from_doc(&doc.lines[i])).collect(),
        None => doc.lines.iter().map(eval_line_from_doc).collect(),
    };
    let find_line = |lines: &[EvalLine], id: &str| -> Option<usize> { lines.iter().position(|l| l.id == id) };
    let rels: &[usize] = match cone {
        Some(c) => &c.rel_order,
        None => order,
    };
    let mut active_driven_anchors: BTreeSet<String> = BTreeSet::new();

    for &ri in rels {
        let r = &doc.relations[ri];
        match r.kind {
            RelationKind::Track => {
                let Some(&tli) = doc_index.get(r.track_line.as_str()) else { continue };
                let values = sample_track(&doc.lines[tli], tick)?;
                let target_line = r.track_target_line.as_str();
                match r.track_attr {
                    TrackAttr::Position => {
                        if let Some(node_idx) = r.track_target_node {
                            if let Some(ti) = find_line(&lines, target_line) {
                                if node_idx < lines[ti].nodes.len() && values.len() == 3 {
                                    lines[ti].nodes[node_idx].p = Vec3::new(values[0], values[1], values[2]);
                                    broadcast_anchor_slot(sa, &mut lines, target_line, node_idx, &mut active_driven_anchors);
                                }
                            }
                        }
                    }
                    TrackAttr::Width => {
                        let v = values[0];
                        if let Some(node_idx) = r.track_target_node {
                            if let Some(ti) = find_line(&lines, target_line) {
                                if node_idx < lines[ti].nodes.len() {
                                    lines[ti].nodes[node_idx].width = v;
                                }
                            }
                        } else if let Some(ti) = find_line(&lines, target_line) {
                            lines[ti].width = v;
                            for node in &mut lines[ti].nodes {
                                node.width = v;
                            }
                        }
                    }
                    TrackAttr::Color => {
                        if let Some(node_idx) = r.track_target_node {
                            if let Some(ti) = find_line(&lines, target_line) {
                                if node_idx < lines[ti].nodes.len() {
                                    let prev_alpha = lines[ti].nodes[node_idx].color[3];
                                    if let Some(c) = color_from_track_values(&values, prev_alpha) {
                                        lines[ti].nodes[node_idx].color = c;
                                    }
                                }
                            }
                        }
                    }
                }
            }
            RelationKind::Share => {
                let (dl, dn) = (&r.share_driver.0, r.share_driver.1);
                let (rl, rn) = (&r.share_driven.0, r.share_driven.1);
                if let Some(di) = find_line(&lines, dl) {
                    if dn < lines[di].nodes.len() {
                        let p = lines[di].nodes[dn].p;
                        if let Some(ri2) = find_line(&lines, rl) {
                            if rn < lines[ri2].nodes.len() {
                                lines[ri2].nodes[rn].p = p;
                                broadcast_anchor_slot(sa, &mut lines, rl, rn, &mut active_driven_anchors);
                            }
                        }
                    }
                }
            }
            RelationKind::Bind => {
                apply_bind(doc, &mut lines, &r.bind_target, &r.bind_skeleton, r.bind_falloff, r.bind_stretch)?;
                broadcast_all_line_anchors(sa, &mut lines, &r.bind_target, &mut active_driven_anchors);
            }
            RelationKind::Gradient => {
                if cone.is_none() {
                    apply_gradient(&mut lines, &r.gradient_bar, &r.gradient_target, r.gradient_role);
                }
            }
            RelationKind::Group => {
                apply_group(doc, &mut lines, &r.group_box, &r.group_members, r.group_visible, cone.is_some())?;
                for m in &r.group_members {
                    broadcast_all_line_anchors(sa, &mut lines, m, &mut active_driven_anchors);
                }
            }
            RelationKind::Sim => {
                project_sim_slice(doc, doc_index, order, sa, state, &mut lines, ri, r, tick, cone.is_some(), sim_cones)?;
            }
            RelationKind::Particles => {
                if cone.is_none() {
                    let (generated, stream) = project_particles_slice(doc, state, ri, r)?;
                    lines.extend(generated);
                    if let Some(streams) = derived_streams.as_deref_mut() {
                        streams.push(stream);
                    }
                }
            }
            RelationKind::Oscillate => {
                apply_oscillate(&mut lines, r, tick);
                if r.osc_attr == TrackAttr::Position {
                    match r.osc_node {
                        Some(n) => broadcast_anchor_slot(sa, &mut lines, &r.osc_target, n, &mut active_driven_anchors),
                        None => broadcast_all_line_anchors(sa, &mut lines, &r.osc_target, &mut active_driven_anchors),
                    }
                }
            }
            RelationKind::Respond => {
                let written_pos = apply_respond_state(&mut lines, r, &state.fold);
                for (wline, wslot) in written_pos {
                    broadcast_anchor_slot(sa, &mut lines, &wline, wslot, &mut active_driven_anchors);
                }
            }
            RelationKind::Constraint => {
                apply_constraint(doc, &mut lines, r, &state.fold, sa, &active_driven_anchors)?;
                if !sa.carriers.is_empty() {
                    if let Ok(cl) = doc.line(&r.const_line) {
                        for (k, nd) in cl.nodes.iter().enumerate() {
                            if let Some(aid) = nd.anchor.as_ref() {
                                if sa.relation_writes_anchor(r, aid) {
                                    broadcast_anchor_slot(sa, &mut lines, &r.const_line, k, &mut active_driven_anchors);
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    Ok(lines)
}

// ---------------------------------------------------------------------------
// Surface hit geometry (`point_hits_eval_line` & `eval_lines_intersect`)
// ---------------------------------------------------------------------------

/// Flatten `line`'s segments in 2D (`z = 0`), subdividing cubic Bezier segments
/// into 16 deterministic steps (matching `render::flatten`), returning
/// `(p0_2d, p1_2d, half_stroke_width)` tuples.
fn flatten_eval_segments_2d(line: &EvalLine, include_hidden_contour: bool) -> Vec<(Vec3, Vec3, f64)> {
    let n = line.nodes.len();
    if n < 2 {
        return Vec::new();
    }
    let seg_count = if line.closed { n } else { n - 1 };
    let mut out = Vec::with_capacity(seg_count);
    let p2d = |v: Vec3| Vec3::new(v.x, v.y, 0.0);
    for k in 0..seg_count {
        let sa = line.seg(k);
        if !sa.visible && !include_hidden_contour {
            continue;
        }
        let stroke_active = line.stroke_on && sa.visible;
        let a = &line.nodes[k];
        let b = &line.nodes[(k + 1) % n];
        let curve = sa.seg_type == SegType::Curve && (a.handle_out.is_some() || b.handle_in.is_some());
        if curve {
            let p0 = a.p;
            let p1 = a.p.add(a.handle_out.unwrap_or(Vec3::ZERO));
            let p3 = b.p;
            let p2 = b.p.add(b.handle_in.unwrap_or(Vec3::ZERO));
            const STEPS: usize = 16;
            let mut prev_p = p2d(p0);
            let mut prev_w = a.width;
            for s in 1..=STEPS {
                let t = s as f64 / STEPS as f64;
                let m = 1.0 - t;
                let cur_p3 = p0
                    .scale(m * m * m)
                    .add(p1.scale(3.0 * m * m * t))
                    .add(p2.scale(3.0 * m * t * t))
                    .add(p3.scale(t * t * t));
                let cur_p = p2d(cur_p3);
                let cur_w = a.width + (b.width - a.width) * t;
                let half_w = if stroke_active { 0.25 * (prev_w + cur_w) } else { 0.0 };
                out.push((prev_p, cur_p, half_w.max(0.0)));
                prev_p = cur_p;
                prev_w = cur_w;
            }
        } else {
            let half_w = if stroke_active { 0.25 * (a.width + b.width) } else { 0.0 };
            out.push((p2d(a.p), p2d(b.p), half_w.max(0.0)));
        }
    }
    out
}

/// Flatten a closed contour into 2D vertices for even-odd polygon containment.
fn flatten_contour_2d(line: &EvalLine) -> Vec<(f64, f64)> {
    let n = line.nodes.len();
    if n < 3 {
        return Vec::new();
    }
    let mut pts = Vec::with_capacity(n);
    for k in 0..n {
        let a = &line.nodes[k];
        let b = &line.nodes[(k + 1) % n];
        let sa = line.seg(k);
        pts.push((a.p.x, a.p.y));
        if sa.seg_type == SegType::Curve && (a.handle_out.is_some() || b.handle_in.is_some()) {
            let p0 = a.p;
            let p1 = a.p.add(a.handle_out.unwrap_or(Vec3::ZERO));
            let p3 = b.p;
            let p2 = b.p.add(b.handle_in.unwrap_or(Vec3::ZERO));
            const STEPS: usize = 16;
            for s in 1..STEPS {
                let t = s as f64 / STEPS as f64;
                let m = 1.0 - t;
                let pos = p0
                    .scale(m * m * m)
                    .add(p1.scale(3.0 * m * m * t))
                    .add(p2.scale(3.0 * m * t * t))
                    .add(p3.scale(t * t * t));
                pts.push((pos.x, pos.y));
            }
        }
    }
    pts
}

fn point_in_polygon_2d(px: f64, py: f64, poly: &[(f64, f64)]) -> bool {
    if poly.len() < 3 {
        return false;
    }
    let mut inside = false;
    let n = poly.len();
    for i in 0..n {
        let (x0, y0) = poly[i];
        let (x1, y1) = poly[(i + 1) % n];
        if (y0 > py) != (y1 > py) {
            let x_int = x0 + (py - y0) * (x1 - x0) / (y1 - y0);
            if px < x_int {
                inside = !inside;
            }
        }
    }
    inside
}

/// Surface hit test on an evaluated line:
/// - Closed filled lines (`closed && fill_on`) contain their entire 2D interior
///   (even-odd rule → surface distance 0);
/// - Flattened stroke / contour segments hit within `radius.max(half_stroke_width)`.
pub fn point_hits_eval_line(line: &EvalLine, p: Vec3, radius: f64) -> bool {
    if !line.visible || line.nodes.len() < 2 {
        return false;
    }
    let filled_closed = line.closed && line.fill_on && line.nodes.len() >= 3;
    if filled_closed {
        let poly = flatten_contour_2d(line);
        if point_in_polygon_2d(p.x, p.y, &poly) {
            return true;
        }
    }
    let p2d = Vec3::new(p.x, p.y, 0.0);
    for (a, b, half_w) in flatten_eval_segments_2d(line, filled_closed) {
        let (_, d, _) = point_segment(p2d, a, b);
        if d <= radius.max(half_w) {
            return true;
        }
    }
    false
}

/// Deterministic 2D surface intersection between two evaluated lines:
/// segment-segment intersection across flattened curves/closing edges, plus
/// filled-polygon interior containment so small projectiles inside a filled
/// region never tunnel without overlap.
pub fn eval_lines_intersect(a: &EvalLine, b: &EvalLine) -> bool {
    if !a.visible || !b.visible || a.nodes.len() < 2 || b.nodes.len() < 2 {
        return false;
    }
    let filled_a = a.closed && a.fill_on && a.nodes.len() >= 3;
    let filled_b = b.closed && b.fill_on && b.nodes.len() >= 3;
    let segs_a = flatten_eval_segments_2d(a, filled_a);
    let segs_b = flatten_eval_segments_2d(b, filled_b);
    let orient = |p: Vec3, q: Vec3, r: Vec3| -> f64 { (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x) };
    let on_seg = |p: Vec3, q: Vec3, r: Vec3| -> bool {
        q.x >= p.x.min(r.x) - 1e-9
            && q.x <= p.x.max(r.x) + 1e-9
            && q.y >= p.y.min(r.y) - 1e-9
            && q.y <= p.y.max(r.y) + 1e-9
    };
    for &(p1, p2, _) in &segs_a {
        for &(q1, q2, _) in &segs_b {
            let d1 = orient(q1, q2, p1);
            let d2 = orient(q1, q2, p2);
            let d3 = orient(p1, p2, q1);
            let d4 = orient(p1, p2, q2);
            if ((d1 > 0.0 && d2 < 0.0) || (d1 < 0.0 && d2 > 0.0))
                && ((d3 > 0.0 && d4 < 0.0) || (d3 < 0.0 && d4 > 0.0))
            {
                return true;
            }
            if d1.abs() < 1e-9 && on_seg(q1, q2, p1) {
                return true;
            }
            if d2.abs() < 1e-9 && on_seg(q1, q2, p2) {
                return true;
            }
            if d3.abs() < 1e-9 && on_seg(p1, p2, q1) {
                return true;
            }
            if d4.abs() < 1e-9 && on_seg(p1, p2, q2) {
                return true;
            }
        }
    }
    if filled_a {
        let poly_a = flatten_contour_2d(a);
        if point_in_polygon_2d(b.nodes[0].p.x, b.nodes[0].p.y, &poly_a) {
            return true;
        }
    }
    if filled_b {
        let poly_b = flatten_contour_2d(b);
        if point_in_polygon_2d(a.nodes[0].p.x, a.nodes[0].p.y, &poly_b) {
            return true;
        }
    }
    false
}

// ---------------------------------------------------------------------------
// C7 respond — event-sourced interaction & causal Fold(0 → target)
// ---------------------------------------------------------------------------

/// Folded parameter state for one (line, node) key.
#[derive(Debug, Default, Clone)]
struct ChannelState {
    /// Final width (absolute) once any width write has happened.
    width: Option<f64>,
    /// Position: (absolute?, value) — add accumulates an offset from rest,
    /// set pins an absolute position.
    pos: Option<(bool, Vec3)>,
}

/// The fold result: per-parameter state + edge-tracking sets. All maps are
/// BTree — iteration order is deterministic.
#[derive(Debug, Default, Clone)]
struct Fold {
    channels: BTreeMap<(String, Option<usize>), ChannelState>,
    /// Parameter key → the first respond relation that wrote it (document
    /// order). Only the owner applies the folded state in eval, so multiple
    /// guarded responds composing one parameter land exactly once per frame.
    ownership: BTreeMap<(String, Option<usize>), String>,
    /// Overlap respond ids currently in the overlapping state (rising edges).
    overlapping: BTreeSet<String>,
    /// Synthetic event sequence counter (continues after the stored ones).
    synthetic_seq: i64,
    /// D21 pure-data side-effect intents emitted during causal fold.
    effects: Vec<EffectIntent>,
}

fn rest_width(doc: &Document, line: &str, node: Option<usize>) -> f64 {
    doc.line(line)
        .map(|l| match node {
            Some(n) if n < l.nodes.len() => l.stroke_width(n),
            _ => l.width,
        })
        .unwrap_or(0.0)
}

/// Deterministic 2D distance from p to the rest segments of `line`
/// (closed lines include the closing segment).
pub fn distance_to_line(line: &Line, p: Vec3) -> f64 {
    let pts: Vec<Vec3> = line.nodes.iter().filter_map(|n| n.pos.geom().ok()).collect();
    if pts.len() < 2 {
        return f64::INFINITY;
    }
    let mut best = f64::INFINITY;
    let n = pts.len();
    let segs = if line.closed { n } else { n - 1 };
    for k in 0..segs {
        let (_, d, _) = point_segment(p, pts[k], pts[(k + 1) % n]);
        if d < best {
            best = d;
        }
    }
    best
}

fn get_or_build_single_cone<'a>(
    cache: &'a mut BTreeMap<String, ConeSpec>,
    doc: &Document,
    order: &[usize],
    sa: &SharedAnchorInfo,
    line_id: &str,
) -> &'a ConeSpec {
    if !cache.contains_key(line_id) {
        let c = ConeSpec::build(doc, order, sa, &[line_id], None);
        cache.insert(line_id.to_string(), c);
    }
    cache.get(line_id).unwrap()
}

/// Evaluate a respond guard against the strictly prior causal state `Σ(m⁻)` at
/// `moment`: track lines (including `gesture/*` and scalar track lanes) sample
/// their value at `moment`, while geometric lines slice `Cone({guard.line})` to
/// read their live evaluated width (folding any prior respond/track/oscillate).
#[allow(clippy::too_many_arguments)]
fn guard_ok(
    doc: &Document,
    doc_index: &BTreeMap<&str, usize>,
    order: &[usize],
    sa: &SharedAnchorInfo,
    state: &CausalState,
    r: &Relation,
    moment: i64,
    single_cones: &mut BTreeMap<String, ConeSpec>,
    sim_cones: &BTreeMap<usize, ConeSpec>,
) -> bool {
    let Some(g) = &r.resp_guard else { return true };
    let cur = if g.line.starts_with("gesture/") {
        match doc_index.get(g.line.as_str()).map(|&i| &doc.lines[i]) {
            Some(l) if !l.nodes.is_empty() => sample_track(l, moment)
                .map(|v| g.node.and_then(|c| v.get(c).copied()).or_else(|| v.first().copied()).unwrap_or(0.0))
                .unwrap_or(0.0),
            _ => 0.0,
        }
    } else if let Some(l) = doc_index.get(g.line.as_str()).map(|&i| &doc.lines[i]) {
        if l.is_track() {
            if l.nodes.is_empty() {
                0.0
            } else {
                sample_track(l, moment)
                    .map(|v| g.node.and_then(|c| v.get(c).copied()).or_else(|| v.first().copied()).unwrap_or(0.0))
                    .unwrap_or(0.0)
            }
        } else {
            let cone = get_or_build_single_cone(single_cones, doc, order, sa, &g.line);
            match slice_world(doc, doc_index, order, sa, state, moment, Some(cone), sim_cones, None)
                .ok()
                .and_then(|ls| ls.into_iter().find(|el| el.id == g.line))
            {
                Some(el) => match g.node {
                    Some(n) => el.nodes.get(n).map(|nd| nd.width).unwrap_or(el.width),
                    None => el.width,
                },
                None => state
                    .fold
                    .channels
                    .get(&(g.line.clone(), g.node))
                    .and_then(|c| c.width)
                    .unwrap_or_else(|| rest_width(doc, &g.line, g.node)),
            }
        }
    } else {
        0.0
    };
    g.op.test(cur, g.value)
}

/// Hold discrimination (C8): a respond carrying minHold/maxHold fires only
/// when the delivered event pairs with a press in the prefix and the hold
/// length lies within the range.
fn hold_ok(r: &Relation, hold: Option<i64>) -> bool {
    if r.resp_min_hold.is_none() && r.resp_max_hold.is_none() {
        return true;
    }
    match hold {
        Some(h) => r.resp_min_hold.map(|m| h >= m).unwrap_or(true) && r.resp_max_hold.map(|m| h <= m).unwrap_or(true),
        None => false,
    }
}

/// Does recorded event `e` wake respond `r` under prior causal state `Σ(e⁻)`?
#[allow(clippy::too_many_arguments)]
fn event_matches(
    doc: &Document,
    doc_index: &BTreeMap<&str, usize>,
    order: &[usize],
    sa: &SharedAnchorInfo,
    state: &CausalState,
    r: &Relation,
    e: &MoEvent,
    moment: i64,
    single_cones: &mut BTreeMap<String, ConeSpec>,
    sim_cones: &BTreeMap<usize, ConeSpec>,
) -> bool {
    match &r.resp_event {
        RespondEvent::TimePoint(_) | RespondEvent::Overlap => false,
        RespondEvent::Named(n) => {
            e.name == *n && e.target.as_deref().map(|t| t == r.resp_trigger).unwrap_or(true)
        }
        kind => {
            let Some(want) = kind.listener_name() else { return false };
            if e.name != want {
                return false;
            }
            if !e.target.as_deref().map(|t| t == r.resp_trigger).unwrap_or(true) {
                return false;
            }
            if let (Some(x), Some(y)) = (e.x, e.y) {
                let cone = get_or_build_single_cone(single_cones, doc, order, sa, &r.resp_trigger);
                if let Ok(mut sliced) = slice_world(doc, doc_index, order, sa, state, moment, Some(cone), sim_cones, None) {
                    let _ = apply_paint_profiles(doc, doc_index, &mut sliced);
                    if let Some(el) = sliced.iter().find(|l| l.id == r.resp_trigger) {
                        return point_hits_eval_line(el, Vec3::new(x, y, 0.0), r.resp_radius);
                    }
                }
                if let Ok(l) = doc.line(&r.resp_trigger) {
                    return point_hits_eval_line(&eval_line_from_doc(l), Vec3::new(x, y, 0.0), r.resp_radius);
                }
            }
            true
        }
    }
}

/// Execute one respond's actions into the fold (state) and the synthetic
/// event queue (chain reactions).
fn execute_respond(
    doc: &Document,
    fold: &mut Fold,
    r: &Relation,
    moment: i64,
    queue: &mut std::collections::VecDeque<MoEvent>,
) {
    for a in &r.resp_actions {
        match a {
            RespondAction::WriteWidth { line, node, mode, value } => {
                let key = (line.clone(), *node);
                fold.ownership.entry(key.clone()).or_insert_with(|| r.id.clone());
                let st = fold.channels.entry(key).or_default();
                let cur = st.width.unwrap_or_else(|| rest_width(doc, line, *node));
                st.width = Some(match mode {
                    WriteMode::Set => *value,
                    WriteMode::Add => cur + value,
                });
            }
            RespondAction::WritePosition { line, node, mode, value } => {
                let key = (line.clone(), *node);
                fold.ownership.entry(key.clone()).or_insert_with(|| r.id.clone());
                let st = fold.channels.entry(key).or_default();
                st.pos = Some(match (mode, st.pos) {
                    (WriteMode::Set, _) => (true, *value),
                    (WriteMode::Add, Some((false, acc))) => (false, acc.add(*value)),
                    (WriteMode::Add, Some((true, base))) => (true, base.add(*value)),
                    (WriteMode::Add, None) => (false, *value),
                });
            }
            RespondAction::Fire { name } => {
                queue.push_back(MoEvent {
                    name: name.clone(),
                    tick: moment,
                    seq: fold.synthetic_seq,
                    target: None, // broadcast: named listeners on any line receive it
                    x: None,
                    y: None,
                });
                fold.synthetic_seq += 1;
            }
            RespondAction::EmitEffect { kind, payload } => {
                fold.effects.push(EffectIntent {
                    tick: moment,
                    seq: fold.synthetic_seq,
                    kind: kind.clone(),
                    payload: payload.clone(),
                });
                fold.synthetic_seq += 1;
            }
        }
    }
}

struct ParticlePlan {
    ri: usize,
    interval: i64,
    first_k: i64,
    last_k: i64,
    next_k: i64,
    base_dir: Vec3,
    spread_rad: f64,
    emitter_cone: ConeSpec,
    collider_cone: Option<ConeSpec>,
}

/// Deliver one atomic event `e` at moment `m`: evaluate matching & guards
/// against the strictly prior causal state `Σ(e⁻)`, mutate `Σ.fold → Σ(e⁺)`,
/// then drain FIFO synthetic `Fire` chain reactions in causal sequence.
#[allow(clippy::too_many_arguments)]
fn deliver_event(
    doc: &Document,
    doc_index: &BTreeMap<&str, usize>,
    order: &[usize],
    sa: &SharedAnchorInfo,
    state: &mut CausalState,
    stacks: &mut BTreeMap<String, Vec<i64>>,
    e: &MoEvent,
    m: i64,
    single_cones: &mut BTreeMap<String, ConeSpec>,
    sim_cones: &BTreeMap<usize, ConeSpec>,
) {
    let stack_key = e.target.clone().unwrap_or_else(|| "*".into());
    let hold = if e.name == "release" {
        stacks.entry(stack_key).or_default().pop().map(|p| m - p)
    } else {
        if e.name == "press" {
            stacks.entry(stack_key).or_default().push(m);
        }
        None
    };
    let mut fired_indices: Vec<usize> = Vec::new();
    for (ri, r) in doc.relations.iter().enumerate() {
        if r.kind == RelationKind::Respond
            && hold_ok(r, hold)
            && event_matches(doc, doc_index, order, sa, state, r, e, m, single_cones, sim_cones)
            && guard_ok(doc, doc_index, order, sa, state, r, m, single_cones, sim_cones)
        {
            fired_indices.push(ri);
        }
    }
    let mut queue = std::collections::VecDeque::new();
    for ri in fired_indices {
        execute_respond(doc, &mut state.fold, &doc.relations[ri], m, &mut queue);
    }
    while let Some(e2) = queue.pop_front() {
        deliver_event(doc, doc_index, order, sa, state, stacks, &e2, m, single_cones, sim_cones);
    }
}

/// Unified causal fold `Σ(target) = Fold(0 → target)` across the sparse hybrid
/// clock `M ⊆ [0, target]`:
///   1. Stored discrete events at `m` in `(tick, seq)` order (`Σ(e⁻) → Σ(e⁺)`)
///   2. Declared `TimePoint(m)` responds
///   3. Canonical 240Hz `Sim` substeps (`m > 0 && m % SIM_SUBSTEP_TICKS == 0`)
///      and alive `Particles` spawns/steps due at `m`
///   4. `Overlap` rising edges on evaluated `Slice(doc, Σ, m, Cone({A, B}))`
fn fold_causal_state(
    doc: &Document,
    doc_index: &BTreeMap<&str, usize>,
    order: &[usize],
    sa: &SharedAnchorInfo,
    target: i64,
    events_in: &[MoEvent],
    sim_cones: &BTreeMap<usize, ConeSpec>,
) -> Result<CausalState, String> {
    let mut state = CausalState {
        fold: Fold { synthetic_seq: events_in.len() as i64, ..Default::default() },
        ..Default::default()
    };

    // Initialize and validate Sim states upfront (runs even when target <= 0).
    let mut sim_rel_order: Vec<usize> = Vec::new();
    for &ri in order {
        let r = &doc.relations[ri];
        if r.kind == RelationKind::Sim {
            let sim_line = doc.line(&r.sim_line)?;
            let n = sim_line.nodes.len();
            if n < 2 {
                return Err(format!("sim: line '{}' needs ≥ 2 nodes", r.sim_line));
            }
            let rest: Vec<Vec3> = sim_line
                .nodes
                .iter()
                .map(|nd| nd.pos.geom().map_err(|_| format!("sim: line '{}' must be a geometric line", r.sim_line)))
                .collect::<Result<_, _>>()?;
            let rest_len: Vec<f64> = (0..n - 1).map(|i| rest[i + 1].sub(rest[i]).len()).collect();
            let mut anchored: BTreeMap<usize, (String, usize)> = BTreeMap::new();
            for (node, dl, dn) in &r.sim_anchors {
                if *node >= n {
                    return Err(format!("sim: anchor node {} out of range ({} nodes)", node, n));
                }
                anchored.insert(*node, (dl.clone(), *dn));
            }
            for (node, dl, dn) in sa.sim_auto_anchors(doc, r) {
                anchored.entry(node).or_insert((dl, dn));
            }
            state.sims.insert(
                ri,
                SimState {
                    p: rest.clone(),
                    prev: rest.clone(),
                    rest,
                    rest_len,
                    anchored,
                    last_step: 0,
                },
            );
            sim_rel_order.push(ri);
        }
    }

    // Initialize and validate Particles plans for particles alive at `target`.
    let mut particle_plans: Vec<ParticlePlan> = Vec::new();
    for &ri in order {
        let r = &doc.relations[ri];
        if r.kind == RelationKind::Particles {
            let emitter = doc.line(&r.part_emitter)?;
            if emitter.is_track() {
                return Err(format!("particles: emitter '{}' must be a geometric line", r.part_emitter));
            }
            if r.part_node >= emitter.nodes.len() {
                return Err(format!(
                    "particles: emitter node {} out of range ({} nodes)",
                    r.part_node,
                    emitter.nodes.len()
                ));
            }
            state.particles.insert(ri, Vec::new());
            if target > 0 && r.part_rate > 0.0 && r.part_life_s > 0.0 {
                let interval = ((TICKS_PER_SECOND as f64 / r.part_rate).round() as i64).max(1);
                let life_ticks = (r.part_life_s * TICKS_PER_SECOND as f64).round() as i64;
                if life_ticks > 0 {
                    let last_k = target / interval;
                    let first_k = if target < life_ticks {
                        0
                    } else {
                        (target - life_ticks) / interval + 1
                    };
                    if first_k <= last_k {
                        let dir_len = r.part_dir.len();
                        let base_dir = if dir_len > 1e-12 {
                            r.part_dir.normalize()
                        } else {
                            Vec3::new(0.0, 1.0, 0.0)
                        };
                        let emitter_cone = ConeSpec::build(doc, order, sa, &[r.part_emitter.as_str()], None);
                        let collider_cone = if r.part_radius > 0.0 && !r.part_collide_with.is_empty() {
                            let refs: Vec<&str> = r.part_collide_with.iter().map(|s| s.as_str()).collect();
                            Some(ConeSpec::build(doc, order, sa, &refs, None))
                        } else {
                            None
                        };
                        particle_plans.push(ParticlePlan {
                            ri,
                            interval,
                            first_k,
                            last_k,
                            next_k: first_k,
                            base_dir,
                            spread_rad: r.part_spread_deg.to_radians(),
                            emitter_cone,
                            collider_cone,
                        });
                    }
                }
            }
        }
    }

    // Precompute Overlap cones & check whether any Overlap pair moves continuously.
    let mut overlap_cones: BTreeMap<usize, ConeSpec> = BTreeMap::new();
    let mut has_dynamic_overlap = false;
    for (ri, r) in doc.relations.iter().enumerate() {
        if r.kind == RelationKind::Respond && r.resp_event == RespondEvent::Overlap {
            let c = ConeSpec::build(doc, order, sa, &[r.resp_trigger.as_str(), r.resp_other.as_str()], None);
            if c.has_continuous_position_driver(doc) {
                has_dynamic_overlap = true;
            }
            overlap_cones.insert(ri, c);
        }
    }

    // Normalize stored prefix ≤ target into deterministic (tick, seq) order.
    let mut stored: Vec<MoEvent> = events_in.iter().filter(|e| e.tick <= target).cloned().collect();
    stored.sort_by(|a, b| (a.tick, a.seq).cmp(&(b.tick, b.seq)));

    // Build sparse hybrid causal clock M ⊆ [0, target].
    let mut moments: Vec<i64> = stored.iter().map(|e| e.tick).collect();
    for r in &doc.relations {
        if let (RelationKind::Respond, RespondEvent::TimePoint(t)) = (&r.kind, &r.resp_event) {
            if *t >= 0 && *t <= target {
                moments.push(*t);
            }
        }
    }
    if target > 0 && (!sim_rel_order.is_empty() || !particle_plans.is_empty() || has_dynamic_overlap) {
        if has_dynamic_overlap {
            moments.push(0);
            moments.push(target);
        }
        if !particle_plans.is_empty() {
            moments.push(target);
            for plan in &particle_plans {
                for k in plan.first_k..=plan.last_k {
                    moments.push(k * plan.interval);
                }
            }
        }
        let max_substeps = target / SIM_SUBSTEP_TICKS;
        for s in 1..=max_substeps {
            moments.push(s * SIM_SUBSTEP_TICKS);
        }
    } else if target == 0 && has_dynamic_overlap {
        moments.push(0);
    }
    moments.sort_unstable();
    moments.dedup();

    let mut press_stacks: BTreeMap<String, Vec<i64>> = BTreeMap::new();
    let mut single_cones: BTreeMap<String, ConeSpec> = BTreeMap::new();
    let mut idx = 0usize;

    for &m in &moments {
        // 1) Stored events at moment `m` in (tick, seq) order.
        while idx < stored.len() && stored[idx].tick == m {
            let e = stored[idx].clone();
            idx += 1;
            deliver_event(
                doc,
                doc_index,
                order,
                sa,
                &mut state,
                &mut press_stacks,
                &e,
                m,
                &mut single_cones,
                sim_cones,
            );
        }

        // 2) Declared TimePoint(m) responds (evaluated against Σ entering phase 2).
        let mut tp_fired: Vec<usize> = Vec::new();
        for (ri, r) in doc.relations.iter().enumerate() {
            if r.kind == RelationKind::Respond {
                if let RespondEvent::TimePoint(t) = r.resp_event {
                    if t == m && guard_ok(doc, doc_index, order, sa, &state, r, m, &mut single_cones, sim_cones) {
                        tp_fired.push(ri);
                    }
                }
            }
        }
        if !tp_fired.is_empty() {
            let mut queue = std::collections::VecDeque::new();
            for ri in tp_fired {
                execute_respond(doc, &mut state.fold, &doc.relations[ri], m, &mut queue);
            }
            while let Some(e2) = queue.pop_front() {
                deliver_event(
                    doc,
                    doc_index,
                    order,
                    sa,
                    &mut state,
                    &mut press_stacks,
                    &e2,
                    m,
                    &mut single_cones,
                    sim_cones,
                );
            }
        }

        // 3a) Canonical 240Hz Sim substeps in topological order (so sim_A → bind → sim_B composes).
        if m > 0 && m % SIM_SUBSTEP_TICKS == 0 {
            let step_idx = m / SIM_SUBSTEP_TICKS;
            for &ri in &sim_rel_order {
                let r = &doc.relations[ri];
                let driver_lines = match sim_cones.get(&ri) {
                    Some(sc) => slice_world(doc, doc_index, order, sa, &state, m, Some(sc), sim_cones, None)?,
                    None => Vec::new(),
                };
                if let Some(sim_st) = state.sims.get_mut(&ri) {
                    let (next_p, next_prev) = sim_verlet_step(
                        r,
                        &sim_st.rest_len,
                        &sim_st.anchored,
                        &sim_st.p,
                        &sim_st.prev,
                        &driver_lines,
                    );
                    sim_st.p = next_p;
                    sim_st.prev = next_prev;
                    sim_st.last_step = step_idx;
                }
            }
        }

        // 3b) Alive Particles: spawn particles due at `t_spawn == m`, then advance
        // ballistic steps due up to `m` against evaluated moving colliders.
        for plan in &mut particle_plans {
            let r = &doc.relations[plan.ri];
            while plan.next_k <= plan.last_k && plan.next_k * plan.interval == m {
                let k = plan.next_k;
                plan.next_k += 1;
                let em_lines = slice_world(doc, doc_index, order, sa, &state, m, Some(&plan.emitter_cone), sim_cones, None)?;
                let spawn = em_lines
                    .iter()
                    .find(|l| l.id == r.part_emitter)
                    .and_then(|l| l.nodes.get(r.part_node).map(|nd| nd.p))
                    .unwrap_or(Vec3::ZERO);
                let rng = splitmix64((r.part_seed as u64) ^ (k as u64).wrapping_mul(0x9E37_79B9_7F4A_7C15));
                let frac = ((rng >> 11) as f64) / ((1u64 << 53) as f64);
                let theta = (frac * 2.0 - 1.0) * plan.spread_rad;
                let (s, c) = theta.sin_cos();
                let v0 = Vec3::new(
                    plan.base_dir.x * c - plan.base_dir.y * s,
                    plan.base_dir.x * s + plan.base_dir.y * c,
                    0.0,
                )
                .scale(r.part_speed);
                if let Some(list) = state.particles.get_mut(&plan.ri) {
                    list.push(AliveParticle {
                        k,
                        t_spawn: m,
                        pp: spawn,
                        pv: v0,
                        base_dir: plan.base_dir,
                        steps_done: 0,
                    });
                }
            }
            let any_steps_due = state
                .particles
                .get(&plan.ri)
                .map(|list| {
                    list.iter().any(|pt| {
                        m > pt.t_spawn && ((m - pt.t_spawn) / SIM_SUBSTEP_TICKS) as usize > pt.steps_done
                    })
                })
                .unwrap_or(false);
            if any_steps_due {
                let collider_segs = match &plan.collider_cone {
                    Some(cc) => {
                        let col_lines = slice_world(doc, doc_index, order, sa, &state, m, Some(cc), sim_cones, None)?;
                        resolve_colliders(&col_lines, &r.part_collide_with)
                    }
                    None => Vec::new(),
                };
                let collide = r.part_radius > 0.0 && !collider_segs.is_empty();
                if let Some(list) = state.particles.get_mut(&plan.ri) {
                    for pt in list.iter_mut() {
                        if m <= pt.t_spawn {
                            continue;
                        }
                        let want_steps = ((m - pt.t_spawn) / SIM_SUBSTEP_TICKS) as usize;
                        while pt.steps_done < want_steps {
                            pt.pv = pt.pv.add(r.part_gravity.scale(SIM_DT));
                            pt.pp = pt.pp.add(pt.pv.scale(SIM_DT));
                            pt.pv = pt.pv.scale(r.part_damping);
                            if collide {
                                for (a, b) in &collider_segs {
                                    let (_, d, closest) = point_segment(pt.pp, *a, *b);
                                    if d < r.part_radius {
                                        let n = if d > 1e-9 {
                                            pt.pp.sub(closest).scale(1.0 / d)
                                        } else {
                                            Vec3::new(0.0, 1.0, 0.0)
                                        };
                                        pt.pp = closest.add(n.scale(r.part_radius));
                                        let vn = pt.pv.dot(n);
                                        if vn < 0.0 {
                                            pt.pv = pt.pv.sub(n.scale((1.0 + r.part_bounce) * vn));
                                        }
                                    }
                                }
                            }
                            pt.steps_done += 1;
                        }
                    }
                }
            }
        }

        // 4) Overlap rising edges against evaluated geometry at moment `m`.
        if !overlap_cones.is_empty() {
            let mut ov_fired: Vec<usize> = Vec::new();
            let mut ov_now: Vec<(usize, bool)> = Vec::new();
            for (&ri, ov_cone) in &overlap_cones {
                let r = &doc.relations[ri];
                if doc_index.contains_key(r.resp_trigger.as_str()) && doc_index.contains_key(r.resp_other.as_str()) {
                    let mut sliced = slice_world(doc, doc_index, order, sa, &state, m, Some(ov_cone), sim_cones, None)?;
                    apply_paint_profiles(doc, doc_index, &mut sliced)?;
                    let a_opt = sliced.iter().find(|l| l.id == r.resp_trigger);
                    let b_opt = sliced.iter().find(|l| l.id == r.resp_other);
                    if let (Some(a_el), Some(b_el)) = (a_opt, b_opt) {
                        let now = eval_lines_intersect(a_el, b_el);
                        let was = state.fold.overlapping.contains(&r.id);
                        if now && !was && guard_ok(doc, doc_index, order, sa, &state, r, m, &mut single_cones, sim_cones) {
                            ov_fired.push(ri);
                        }
                        ov_now.push((ri, now));
                    }
                }
            }
            for (ri, now) in ov_now {
                let id = &doc.relations[ri].id;
                if now {
                    state.fold.overlapping.insert(id.clone());
                } else {
                    state.fold.overlapping.remove(id);
                }
            }
            if !ov_fired.is_empty() {
                let mut queue = std::collections::VecDeque::new();
                for ri in ov_fired {
                    execute_respond(doc, &mut state.fold, &doc.relations[ri], m, &mut queue);
                }
                while let Some(e2) = queue.pop_front() {
                    deliver_event(
                        doc,
                        doc_index,
                        order,
                        sa,
                        &mut state,
                        &mut press_stacks,
                        &e2,
                        m,
                        &mut single_cones,
                        sim_cones,
                    );
                }
            }
        }
    }

    Ok(state)
}

/// Apply one respond relation's folded parameter state to the working copy
/// (single writer — the folded value replaces what the rest state held).
/// Returns `(line_id, slot_idx)` pairs whose positions were written.
fn apply_respond_state(lines: &mut [EvalLine], r: &Relation, fold: &Fold) -> Vec<(String, usize)> {
    // Unique parameter keys of this relation (document order, deduped).
    let mut keys: Vec<(String, Option<usize>)> = Vec::new();
    for a in &r.resp_actions {
        if let RespondAction::WriteWidth { line, node, .. } | RespondAction::WritePosition { line, node, .. } = a {
            let key = (line.clone(), *node);
            if !keys.contains(&key) {
                keys.push(key);
            }
        }
    }
    let mut written_pos = Vec::new();
    for (line, node) in keys {
        // Only the owning respond applies this parameter's folded state —
        // later guarded responds composed it in the fold already.
        if fold.ownership.get(&(line.clone(), node)).map(|o| o != &r.id).unwrap_or(true) {
            continue;
        }
        let Some(st) = fold.channels.get(&(line.clone(), node)) else { continue };
        let li = match lines.iter().position(|l| l.id == line) {
            Some(li) => li,
            None => continue,
        };
        if let Some(w) = st.width {
            match node {
                Some(n) if n < lines[li].nodes.len() => lines[li].nodes[n].width = w,
                Some(_) => {}
                None => {
                    lines[li].width = w;
                    for nd in &mut lines[li].nodes {
                        nd.width = w;
                    }
                }
            }
        }
        if let Some((absolute, v)) = st.pos {
            let count = lines[li].nodes.len();
            let targets: Vec<usize> = match node {
                Some(n) if n < count => vec![n],
                Some(_) => vec![],
                None => (0..count).collect(),
            };
            for j in targets {
                let cur = lines[li].nodes[j].p;
                lines[li].nodes[j].p = if absolute { v } else { cur.add(v) };
                written_pos.push((line.clone(), j));
            }
        }
    }
    written_pos
}

// ---------------------------------------------------------------------------
// C7 oscillate — deterministic periodic driver
// ---------------------------------------------------------------------------

/// oscillate: writes `amplitude × wave(phase)` into the target attribute,
/// phase = ((tick − phaseTicks) mod periodTicks)/periodTicks ∈ [0, 1).
fn apply_oscillate(lines: &mut [EvalLine], r: &Relation, tick: i64) {
    let period = r.osc_period_ticks.max(1);
    let phase = (tick - r.osc_phase_ticks).rem_euclid(period) as f64 / period as f64;
    let delta = r.osc_amplitude * r.osc_wave.eval(phase);
    let Some(ti) = lines.iter().position(|l| l.id == r.osc_target) else {
        return;
    };
    match r.osc_attr {
        TrackAttr::Position => {
            let axis = r.osc_axis;
            let targets: Vec<usize> = match r.osc_node {
                Some(n) if n < lines[ti].nodes.len() => vec![n],
                Some(_) => vec![],
                None => (0..lines[ti].nodes.len()).collect(),
            };
            for j in targets {
                let cur = lines[ti].nodes[j].p;
                lines[ti].nodes[j].p = cur.add(axis.scale(delta));
            }
        }
        TrackAttr::Width => match r.osc_node {
            Some(n) if n < lines[ti].nodes.len() => {
                let w = lines[ti].nodes[n].width + delta;
                lines[ti].nodes[n].width = w.max(0.0);
            }
            Some(_) => {}
            None => {
                let w = (lines[ti].width + delta).max(0.0);
                lines[ti].width = w;
                for nd in &mut lines[ti].nodes {
                    nd.width = w;
                }
            }
        },
        TrackAttr::Color => {}
    }
}

// ---------------------------------------------------------------------------
// B6 simulation — deterministic dynamic relations (stepped in Fold, projected in Slice)
// ---------------------------------------------------------------------------

/// Simulation substep rate: 240 steps/second. Divides TICKS_PER_SECOND
/// exactly (254,016,000,000 / 240 = 1,058,400,000), so tick → substep is
/// exact integer math and every platform integrates the same discrete steps.
pub const SIM_HZ: i64 = 240;
pub const SIM_SUBSTEP_TICKS: i64 = TICKS_PER_SECOND / SIM_HZ;
pub const SIM_DT: f64 = 1.0 / SIM_HZ as f64;

/// Enforce PBD rest-length constraints + collider push-out + optional chain
/// self-collision on `p` (shared by `sim_verlet_step` and `tick = 0` anchor projection).
fn sim_project_constraints(
    r: &Relation,
    rest_len: &[f64],
    anchored: &BTreeMap<usize, (String, usize)>,
    p: &mut [Vec3],
    driver_lines: &[EvalLine],
) {
    let n = p.len();
    for _ in 0..r.sim_iterations {
        for i in 0..n - 1 {
            let d = p[i + 1].sub(p[i]);
            let len = d.len();
            if len <= 1e-12 {
                continue;
            }
            let diff = (len - rest_len[i]) / len;
            let a_anch = anchored.contains_key(&i);
            let b_anch = anchored.contains_key(&(i + 1));
            if a_anch && !b_anch {
                p[i + 1] = p[i + 1].sub(d.scale(diff));
            } else if b_anch && !a_anch {
                p[i] = p[i].add(d.scale(diff));
            } else if !a_anch && !b_anch {
                let half = d.scale(diff * 0.5);
                p[i] = p[i].add(half);
                p[i + 1] = p[i + 1].sub(half);
            }
        }
    }
    if r.sim_radius > 0.0 {
        let collider_segs = resolve_colliders(driver_lines, &r.sim_collide_with);
        for i in 0..n {
            if anchored.contains_key(&i) {
                continue;
            }
            p[i] = push_out_of_segments(p[i], &collider_segs, r.sim_radius);
        }
        if r.sim_self_collide {
            for i in 0..n {
                for j in (i + 2)..n {
                    let a_anch = anchored.contains_key(&i);
                    let b_anch = anchored.contains_key(&j);
                    if a_anch && b_anch {
                        continue;
                    }
                    let d = p[j].sub(p[i]);
                    let len = d.len();
                    if len >= r.sim_radius {
                        continue;
                    }
                    if len <= 1e-12 {
                        let half = Vec3::new(0.0, r.sim_radius * 0.5, 0.0);
                        if a_anch {
                            p[j] = p[j].add(half.scale(2.0));
                        } else if b_anch {
                            p[i] = p[i].sub(half.scale(2.0));
                        } else {
                            p[i] = p[i].sub(half);
                            p[j] = p[j].add(half);
                        }
                        continue;
                    }
                    let push = d.scale((r.sim_radius - len) / len);
                    if a_anch {
                        p[j] = p[j].add(push);
                    } else if b_anch {
                        p[i] = p[i].sub(push);
                    } else {
                        let half = push.scale(0.5);
                        p[i] = p[i].sub(half);
                        p[j] = p[j].add(half);
                    }
                }
            }
        }
    }
}

/// Pure single 240Hz Verlet substep from `(p_in, prev_in)` using the evaluated
/// `driver_lines` (anchors + colliders) at the target substep tick.
fn sim_verlet_step(
    r: &Relation,
    rest_len: &[f64],
    anchored: &BTreeMap<usize, (String, usize)>,
    p_in: &[Vec3],
    prev_in: &[Vec3],
    driver_lines: &[EvalLine],
) -> (Vec<Vec3>, Vec<Vec3>) {
    let n = p_in.len();
    let mut p = p_in.to_vec();
    let mut prev = prev_in.to_vec();
    let damp = r.sim_damping;
    let dt2 = SIM_DT * SIM_DT;

    for i in 0..n {
        if anchored.contains_key(&i) {
            continue;
        }
        let v = p[i].sub(prev[i]).scale(damp);
        prev[i] = p[i];
        p[i] = p[i].add(v).add(r.sim_gravity.scale(dt2));
    }
    for (&i, (dl, dn)) in anchored.iter() {
        let a = driver_lines
            .iter()
            .find(|l| l.id == *dl)
            .and_then(|l| l.nodes.get(*dn).map(|nd| nd.p))
            .unwrap_or(Vec3::ZERO);
        p[i] = a;
        prev[i] = a;
    }
    sim_project_constraints(r, rest_len, anchored, &mut p, driver_lines);
    (p, prev)
}

/// Project `state.sims[&ri]` into `lines` at `tick`:
/// - On exact 240Hz grid ticks (`tick == t_done`), writes `sim_st.p` verbatim;
/// - On sub-substep remainder ticks (`tick = t_done + rem`, `0 < rem <= Δ_sim`),
///   computes 1 read-only lookahead step to `t_done + Δ_sim` and interpolates
///   free nodes by `alpha = rem / Δ_sim` while welding anchored nodes to their
///   exact `Slice` driver positions at `tick`.
#[allow(clippy::too_many_arguments)]
fn project_sim_slice(
    doc: &Document,
    doc_index: &BTreeMap<&str, usize>,
    order: &[usize],
    sa: &SharedAnchorInfo,
    state: &CausalState,
    lines: &mut [EvalLine],
    ri: usize,
    r: &Relation,
    tick: i64,
    partial_cone: bool,
    sim_cones: &BTreeMap<usize, ConeSpec>,
) -> Result<(), String> {
    let Some(sim_st) = state.sims.get(&ri) else {
        return Ok(());
    };
    let Some(si) = lines.iter().position(|l| l.id == r.sim_line) else {
        if partial_cone {
            return Ok(());
        }
        return Err(format!("sim: line '{}' missing", r.sim_line));
    };
    let t_done = sim_st.last_step * SIM_SUBSTEP_TICKS;
    let p_out: Vec<Vec3> = if tick <= 0 || tick <= t_done {
        let mut p = if tick <= 0 { sim_st.rest.clone() } else { sim_st.p.clone() };
        let mut anchor_moved = false;
        for (&i, (dl, dn)) in &sim_st.anchored {
            if let Some(di) = lines.iter().position(|l| l.id == *dl) {
                if let Some(nd) = lines[di].nodes.get(*dn) {
                    if nd.p.sub(p[i]).len() > 1e-12 {
                        p[i] = nd.p;
                        anchor_moved = true;
                    }
                }
            }
        }
        if anchor_moved {
            sim_project_constraints(r, &sim_st.rest_len, &sim_st.anchored, &mut p, lines);
        }
        p
    } else {
        let t_next = t_done + SIM_SUBSTEP_TICKS;
        let driver_next = match sim_cones.get(&ri) {
            Some(sc) => slice_world(doc, doc_index, order, sa, state, t_next, Some(sc), sim_cones, None)?,
            None => Vec::new(),
        };
        let (p_next, _) = sim_verlet_step(
            r,
            &sim_st.rest_len,
            &sim_st.anchored,
            &sim_st.p,
            &sim_st.prev,
            &driver_next,
        );
        let alpha = ((tick - t_done) as f64 / SIM_SUBSTEP_TICKS as f64).clamp(0.0, 1.0);
        if (alpha - 1.0).abs() <= 1e-15 {
            p_next
        } else {
            let mut interp = Vec::with_capacity(p_next.len());
            for i in 0..p_next.len() {
                if let Some((dl, dn)) = sim_st.anchored.get(&i) {
                    let exact = lines
                        .iter()
                        .find(|l| l.id == *dl)
                        .and_then(|l| l.nodes.get(*dn).map(|nd| nd.p))
                        .unwrap_or_else(|| Vec3::lerp(sim_st.p[i], p_next[i], alpha));
                    interp.push(exact);
                } else {
                    interp.push(Vec3::lerp(sim_st.p[i], p_next[i], alpha));
                }
            }
            interp
        }
    };

    for (i, pos) in p_out.into_iter().enumerate() {
        if i < lines[si].nodes.len() {
            lines[si].nodes[i].p = pos;
        }
    }
    Ok(())
}

/// B6 collisions: collider segments from the evaluated working copy, in the
/// order the relation lists them (deterministic). Curve segments flatten with
/// the same 16-step Bezier subdivision as rendering and hit-testing.
fn resolve_colliders(lines: &[EvalLine], ids: &[String]) -> Vec<(Vec3, Vec3)> {
    let mut segs = Vec::new();
    for id in ids {
        let Some(li) = lines.iter().position(|l| &l.id == id) else { continue };
        let l = &lines[li];
        let n = l.nodes.len();
        if n < 2 {
            continue;
        }
        let seg_count = if l.closed { n } else { n - 1 };
        for k in 0..seg_count {
            let a = &l.nodes[k];
            let b = &l.nodes[(k + 1) % n];
            let sa = l.seg(k);
            if sa.seg_type == SegType::Curve && (a.handle_out.is_some() || b.handle_in.is_some()) {
                let p0 = a.p;
                let p1 = a.p.add(a.handle_out.unwrap_or(Vec3::ZERO));
                let p3 = b.p;
                let p2 = b.p.add(b.handle_in.unwrap_or(Vec3::ZERO));
                const STEPS: usize = 16;
                let mut prev = p0;
                for s in 1..=STEPS {
                    let t = s as f64 / STEPS as f64;
                    let m = 1.0 - t;
                    let cur = p0
                        .scale(m * m * m)
                        .add(p1.scale(3.0 * m * m * t))
                        .add(p2.scale(3.0 * m * t * t))
                        .add(p3.scale(t * t * t));
                    segs.push((prev, cur));
                    prev = cur;
                }
            } else {
                segs.push((a.p, b.p));
            }
        }
    }
    segs
}

/// Project a point out of every collider segment's clearance radius (single
/// deterministic pass in segment order; degenerate direction falls back to world-up).
fn push_out_of_segments(p: Vec3, segs: &[(Vec3, Vec3)], radius: f64) -> Vec3 {
    let mut out = p;
    for (a, b) in segs {
        let (_, d, closest) = point_segment(out, *a, *b);
        if d < radius {
            let n = if d > 1e-9 { out.sub(closest).scale(1.0 / d) } else { Vec3::new(0.0, 1.0, 0.0) };
            out = closest.add(n.scale(radius));
        }
    }
    out
}

/// splitmix64 — the explicit, documented deterministic RNG for seeds
/// (relations.md §2: the random seed must be made an explicit parameter).
fn splitmix64(x: u64) -> u64 {
    let mut z = x.wrapping_add(0x9E37_79B9_7F4A_7C15);
    z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
    z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
    z ^ (z >> 31)
}

/// Materialize alive particle `EvalLine`s and non-addressable `DerivedPaths` (D33)
/// accumulated in `state.particles[&ri]`.
fn project_particles_slice(
    doc: &Document,
    state: &CausalState,
    ri: usize,
    r: &Relation,
) -> Result<(Vec<EvalLine>, DerivedPaths), String> {
    let emitter = doc.line(&r.part_emitter)?;
    if emitter.is_track() {
        return Err(format!("particles: emitter '{}' must be a geometric line", r.part_emitter));
    }
    if r.part_node >= emitter.nodes.len() {
        return Err(format!(
            "particles: emitter node {} out of range ({} nodes)",
            r.part_node,
            emitter.nodes.len()
        ));
    }
    let Some(list) = state.particles.get(&ri) else {
        return Ok((
            Vec::new(),
            DerivedPaths {
                producer: r.id.clone(),
                paths: Vec::new(),
            },
        ));
    };
    let mut out = Vec::with_capacity(list.len());
    let mut paths = Vec::with_capacity(list.len());
    for pt in list {
        let vdir = if pt.pv.len() > 1e-9 { pt.pv.normalize() } else { pt.base_dir };
        let tail = pt.pp.sub(vdir.scale(r.part_len));
        paths.push(DerivedPath {
            closed: false,
            points: vec![pt.pp, tail],
            kernels: vec![SegmentKernel::Linear],
        });
        out.push(EvalLine {
            id: format!("{}#p{}", r.part_emitter, pt.k),
            tags: vec!["particle".to_string()],
            closed: false,
            stroke_on: true,
            fill_on: false,
            fill_color: r.part_color,
            texture: None,
            width: r.part_size,
            visible: true,
            nodes: vec![
                EvalNode {
                    p: pt.pp,
                    width: r.part_size,
                    color: r.part_color,
                    fill: r.part_color,
                    uv: None,
                    handle_in: None,
                    handle_out: None,
                },
                EvalNode {
                    p: tail,
                    width: r.part_size,
                    color: r.part_color,
                    fill: r.part_color,
                    uv: None,
                    handle_in: None,
                    handle_out: None,
                },
            ],
            segs: vec![SegAttrs::default()],
        });
    }
    Ok((
        out,
        DerivedPaths {
            producer: r.id.clone(),
            paths,
        },
    ))
}

/// B4 group: carry member lines through the transform box's rest→current
/// similarity. When `partial_cone` is true, members outside the requested
/// dependency cone are skipped cleanly.
fn apply_group(
    doc: &Document,
    lines: &mut [EvalLine],
    box_id: &str,
    members: &[String],
    visible: bool,
    partial_cone: bool,
) -> Result<(), String> {
    let box_line = doc.line(box_id)?;
    let rest_box: Vec<Vec3> = box_line
        .nodes
        .iter()
        .map(|n| n.pos.geom().map_err(|_| format!("group: box '{}' must be a geometric line", box_id)))
        .collect::<Result<_, _>>()?;
    if rest_box.len() < 2 {
        return Err(format!("group: box '{}' needs ≥ 2 nodes", box_id));
    }
    let mut index: BTreeMap<&str, usize> = BTreeMap::new();
    for (i, l) in lines.iter().enumerate() {
        index.entry(l.id.as_str()).or_insert(i);
    }
    let bi = *index.get(&box_id[..]).ok_or_else(|| format!("group: box '{}' missing", box_id))?;
    let cur_box: Vec<Vec3> = lines[bi].nodes.iter().map(|n| n.p).collect();

    let (r0, r1) = (rest_box[0], rest_box[rest_box.len() - 1]);
    let (c0, c1) = (cur_box[0], cur_box[box_len_min(cur_box.len())]);
    let d = r1.sub(r0);
    let dd = d.x * d.x + d.y * d.y;
    let (a, b, s) = if dd > 1e-12 {
        let dc = c1.sub(c0);
        let a = (dc.x * d.x + dc.y * d.y) / dd;
        let b = (dc.y * d.x - dc.x * d.y) / dd;
        (a, b, (a * a + b * b).sqrt())
    } else {
        (1.0, 0.0, 1.0)
    };
    let z0 = r0.z;
    let mut member_pairs: Vec<(&str, usize)> = Vec::with_capacity(members.len());
    for m in members {
        match index.get(&m[..]).copied() {
            Some(mi) => member_pairs.push((m.as_str(), mi)),
            None if partial_cone => continue,
            None => return Err(format!("group: member '{}' missing", m)),
        }
    }
    drop(index);
    let doc_index = doc_line_index(doc);
    for (m, mi) in member_pairs {
        let dli = *doc_index.get(m).ok_or_else(|| format!("group: member '{}' missing", m))?;
        let mline = &doc.lines[dli];
        for (i, n) in mline.nodes.iter().enumerate() {
            let p = n
                .pos
                .geom()
                .map_err(|_| format!("group: member '{}' has track nodes — cannot transform", m))?;
            let q = p.sub(r0);
            let qx = a * q.x - b * q.y;
            let qy = b * q.x + a * q.y;
            let np = Vec3::new(c0.x + qx, c0.y + qy, z0 + (p.z - z0) * s);
            if i < lines[mi].nodes.len() {
                lines[mi].nodes[i].p = np;
                lines[mi].nodes[i].width *= s;
            }
        }
        if !visible {
            lines[mi].visible = false;
        }
    }
    Ok(())
}

fn box_len_min(n: usize) -> usize {
    if n == 0 {
        0
    } else {
        n - 1
    }
}

/// B3 gradient: recolor the target's nodes by sampling the bar's stop ramp.
///
/// The bar is a control-bar line; each of its nodes is a color stop:
/// stop position = the node's projection parameter along the bar chord
/// (p_first → p_last), stop color = the node color override (else the bar
/// line color). Every target node is projected onto the same chord and its
/// fill (or stroke color, per role) becomes the interpolated stop color.
/// Deterministic: f64 projection + the shared color lerp, endpoints clamped.
fn apply_gradient(lines: &mut [EvalLine], bar_id: &str, target_id: &str, role: GradientRole) {
    let Some(bi) = lines.iter().position(|l| l.id == bar_id) else { return };
    let Some(ti) = lines.iter().position(|l| l.id == target_id) else { return };
    let bar = &lines[bi];
    if bar.nodes.len() < 2 {
        return;
    }
    let p0 = bar.nodes[0].p;
    let pn = bar.nodes[bar.nodes.len() - 1].p;
    let dir = pn.sub(p0);
    let len2 = dir.dot(dir);
    if len2 <= 1e-12 {
        return; // zero-length bar: no gradient
    }
    let param = |q: Vec3| -> f64 { q.sub(p0).dot(dir) / len2 };
    // Stops: (chord parameter, color) in node order.
    let mut stops: Vec<(f64, [u8; 4])> = bar
        .nodes
        .iter()
        .map(|n| (param(n.p), n.color))
        .collect();
    // Guard against a folded bar (non-monotone params): sort by parameter,
    // stable (node order preserved for equal params) → deterministic.
    stops.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap_or(std::cmp::Ordering::Equal));
    for node in &mut lines[ti].nodes {
        let u = param(node.p).clamp(stops[0].0, stops[stops.len() - 1].0);
        let c = sample_stops(&stops, u);
        match role {
            GradientRole::Fill => node.fill = c,
            GradientRole::Stroke => node.color = c,
        }
    }
}

/// Interpolate the stop ramp at parameter `u` (stops sorted by parameter).
fn sample_stops(stops: &[(f64, [u8; 4])], u: f64) -> [u8; 4] {
    if u <= stops[0].0 {
        return stops[0].1;
    }
    if u >= stops[stops.len() - 1].0 {
        return stops[stops.len() - 1].1;
    }
    for w in stops.windows(2) {
        let (u0, c0) = w[0];
        let (u1, c1) = w[1];
        if u >= u0 && u <= u1 {
            let t = if u1 > u0 { (u - u0) / (u1 - u0) } else { 0.0 };
            return lerp_color(c0, c1, t);
        }
    }
    stops[stops.len() - 1].1
}

/// Track values → color: [r,g,b] keeps the previous alpha, [r,g,b,a] is full.
/// Components are f64, rounded once on write (deterministic).
fn color_from_track_values(values: &[f64], prev_alpha: u8) -> Option<[u8; 4]> {
    let round = |x: f64| -> u8 { x.round().clamp(0.0, 255.0) as u8 };
    match values.len() {
        3 => Some([round(values[0]), round(values[1]), round(values[2]), prev_alpha]),
        4 => Some([round(values[0]), round(values[1]), round(values[2]), round(values[3])]),
        _ => None,
    }
}

/// Shared deterministic color lerp (eval-side gradient sampling and the
/// renderer's attribute interpolation must agree exactly).
pub(crate) fn lerp_color(a: [u8; 4], b: [u8; 4], t: f64) -> [u8; 4] {
    let mut c = [0u8; 4];
    for i in 0..4 {
        c[i] = (a[i] as f64 + (b[i] as f64 - a[i] as f64) * t).round().clamp(0.0, 255.0) as u8;
    }
    c
}

/// Sample a track line at `tick`: returns per-component f64 values.
/// Before the first key → first value; after the last → last value (clamped).
pub fn sample_track(track: &Line, tick: i64) -> Result<Vec<f64>, String> {
    if track.nodes.is_empty() {
        return Err(format!("track '{}' is empty", track.id));
    }
    let ticks: Vec<i64> = track.nodes.iter().map(|n| n.pos.tick().unwrap_or(0)).collect();
    let values: Vec<Vec<f64>> = track
        .nodes
        .iter()
        .map(|n| match &n.value {
            Some(Value::Num(x)) => Ok(vec![*x]),
            Some(Value::Int(x)) => Ok(vec![*x as f64]),
            Some(Value::Arr(a)) => Ok(a.iter().map(|v| v.as_f64().unwrap_or(0.0)).collect()),
            other => Err(format!("track '{}': keyframe value must be number or array, got {}", track.id, other.as_ref().map(|v| v.type_name()).unwrap_or("none"))),
        })
        .collect::<Result<_, _>>()?;

    if tick <= ticks[0] {
        return Ok(values[0].clone());
    }
    if tick >= *ticks.last().unwrap() {
        return Ok(values.last().unwrap().clone());
    }
    // Exact key hits return the keyframe value verbatim (no ulp drift).
    if let Some(i) = ticks.iter().position(|&t| t == tick) {
        return Ok(values[i].clone());
    }
    // Find segment [i, i+1] containing tick.
    let mut i = 0;
    for k in 0..ticks.len() - 1 {
        if ticks[k] <= tick && tick <= ticks[k + 1] {
            i = k;
            break;
        }
    }
    let t0 = ticks[i];
    let t1 = ticks[i + 1];
    let span = (t1 - t0) as f64;
    let u = if span > 0.0 { (tick - t0) as f64 / span } else { 0.0 };

    let interp = track.segs.get(i).and_then(|s| s.interp.clone());
    let comps = values[i].len();
    let mut out = Vec::with_capacity(comps);
    match interp {
        Some(Interp { im: 3, .. }) => {
            // Step (im=3, Moho INTERP_STEP): hold key i's value until key i+1
            // — discrete parameters (Switch layers / state machines, C7).
            for c in 0..comps {
                out.push(values[i][c]);
            }
        }
        Some(Interp { im: 9, b }) => {
            for c in 0..comps {
                let h = b.as_ref().map(|bb| bb.get(c).copied()).flatten().unwrap_or_else(BezierHandle::default_handle);
                let v0 = values[i][c];
                let v1 = values[i + 1][c];
                out.push(bezier_eval(v0, v1, u, &h));
            }
        }
        _ => {
            // Linear (im=0) and anything unset.
            for c in 0..comps {
                out.push(values[i][c] + (values[i + 1][c] - values[i][c]) * u);
            }
        }
    }
    Ok(out)
}

/// Cubic bezier between (0, v0) and (1, v1) with Moho-style handles.
/// Control points:
///   C1 = (po·cos(ao), v0 + po·sin(ao)·Δv)   (out of key i)
///   C2 = (1 − pi·cos(ai), v1 − pi·sin(ai)·Δv) (into key i+1)
/// x stays monotonic for po,pi ∈ [0,1]; solve x(s)=u by 48 bisection steps
/// (fixed count → deterministic on every platform).
fn bezier_eval(v0: f64, v1: f64, u: f64, h: &BezierHandle) -> f64 {
    let dv = v1 - v0;
    let c1x = h.po * h.ao.cos();
    let c1y = v0 + h.po * h.ao.sin() * dv;
    let c2x = 1.0 - h.pi * h.ai.cos();
    let c2y = v1 - h.pi * h.ai.sin() * dv;

    let bezier_x = |s: f64| -> f64 {
        let m = 1.0 - s;
        3.0 * m * m * s * c1x + 3.0 * m * s * s * c2x + s * s * s
    };
    let bezier_y = |s: f64| -> f64 {
        let m = 1.0 - s;
        3.0 * m * m * s * c1y + 3.0 * m * s * s * c2y + s * s * s * v1
    };

    let mut lo = 0.0f64;
    let mut hi = 1.0f64;
    for _ in 0..48 {
        let mid = (lo + hi) / 2.0;
        if bezier_x(mid) < u {
            lo = mid;
        } else {
            hi = mid;
        }
    }
    bezier_y((lo + hi) / 2.0)
}

/// Bind: body line follows skeleton polyline (3d-extension.md decision #4:
/// weights from point-to-segment **projection distance**, same formula in 2D/3D).
///
/// Rest state (the un-evaluated document) fixes, per body node:
///   - nearest skeleton segment k (by projection distance), parameter u ∈ [0,1]
///   - rest offset o = p_rest − lerp(A_rest, B_rest, u), rest distance d = |o|
/// At eval time, the offset rides the bone's local frame (rotate rest-dir →
/// cur-dir, Rodrigues; same formula in 2D and 3D):
///   follow = lerp(A', B', u) + R(θ)·o · (|A'B'|/|AB| if stretch else 1)
///   weight w = 1 − clamp(d / falloff, 0, 1)   (falloff ≤ 0 → rigid, w = 1)
///   p' = lerp(p_rest, follow, w)
fn apply_bind(
    doc: &Document,
    lines: &mut [EvalLine],
    target_id: &str,
    skeleton_id: &str,
    falloff: f64,
    stretch: bool,
) -> Result<(), String> {
    // Rest state comes from the document, never from the working copy
    // (bind offsets are constant per document edit — deterministic).
    let skel_line = doc.line(skeleton_id)?;
    let body_line = doc.line(target_id)?;

    let rest_skel: Vec<Vec3> = skel_line
        .nodes
        .iter()
        .map(|n| n.pos.geom().unwrap_or(Vec3::ZERO))
        .collect();
    if rest_skel.len() < 2 {
        return Err(format!("bind: skeleton '{}' needs ≥ 2 nodes", skeleton_id));
    }

    // Precompute per body node: (segment k, u, offset, dist).
    let mut binds: Vec<(usize, f64, Vec3, f64)> = Vec::with_capacity(body_line.nodes.len());
    for n in &body_line.nodes {
        let p = n.pos.geom().map_err(|_| format!("bind: target line '{}' has track nodes — cannot bind", target_id))?;
        binds.push(nearest_on_polyline(p, &rest_skel));
    }

    // Eval-time skeleton positions come from the working copy (post-track/share).
    let si = lines.iter().position(|l| l.id == skeleton_id).ok_or_else(|| format!("bind: skeleton '{}' missing", skeleton_id))?;
    let cur_skel: Vec<Vec3> = lines[si].nodes.iter().map(|n| n.p).collect();

    let ti = lines.iter().position(|l| l.id == target_id).ok_or_else(|| format!("bind: target '{}' missing", target_id))?;
    for (idx, (k, u, off, d)) in binds.iter().enumerate() {
        let a = cur_skel[*k];
        let b = cur_skel[*k + 1];
        let rest_a = rest_skel[*k];
        let rest_b = rest_skel[*k + 1];
        let rest_len = rest_b.sub(rest_a).len();
        let cur_len = b.sub(a).len();
        let scale = if stretch && rest_len > 1e-12 { cur_len / rest_len } else { 1.0 };
        let rotated = rotate_offset(rest_a, rest_b, a, b, *off);
        let follow = Vec3::lerp(a, b, *u).add(rotated.scale(scale));
        let w = if falloff > 0.0 { (1.0 - (d / falloff)).clamp(0.0, 1.0) } else { 1.0 };
        let rest_p = body_line.nodes[idx].pos.geom().unwrap_or(Vec3::ZERO);
        let new_p = Vec3::lerp(rest_p, follow, w);
        if idx < lines[ti].nodes.len() {
            lines[ti].nodes[idx].p = new_p;
        }
    }
    Ok(())
}

/// Rotate a rest-frame offset into the bone's current frame: the minimal
/// rotation taking the rest segment direction to the current one (Rodrigues).
/// Collinear directions → identity; anti-parallel → rotate 180° around any
/// perpendicular axis (deterministic pick: the rest-direction × world-up,
/// falling back to world-x when parallel to up).
fn rotate_offset(rest_a: Vec3, rest_b: Vec3, a: Vec3, b: Vec3, off: Vec3) -> Vec3 {
    let rest_dir = rest_b.sub(rest_a);
    let cur_dir = b.sub(a);
    if rest_dir.len() < 1e-12 || cur_dir.len() < 1e-12 || off.len() < 1e-12 {
        return off;
    }
    let rd = rest_dir.normalize();
    let cd = cur_dir.normalize();
    let c = rd.cross(cd);
    let sin_a = c.len();
    let cos_a = rd.dot(cd);
    if sin_a < 1e-12 {
        if cos_a > 0.0 {
            return off; // same direction — identity
        }
        // Anti-parallel: pick a stable perpendicular axis.
        let axis = {
            let up = Vec3::new(0.0, 0.0, 1.0);
            let candidate = if rd.cross(up).len() > 1e-9 { rd.cross(up) } else { rd.cross(Vec3::new(1.0, 0.0, 0.0)) };
            candidate.normalize()
        };
        // 180° rotation around `axis`: v' = 2(k·v)k − v.
        return axis.scale(off.dot(axis)).scale(2.0).sub(off);
    }
    let angle = sin_a.atan2(cos_a);
    let axis = c.scale(1.0 / sin_a);
    // Rodrigues: v·cosθ + (k×v)·sinθ + k·(k·v)·(1−cosθ)
    let k = axis;
    let term1 = off.scale(angle.cos());
    let term2 = k.cross(off).scale(angle.sin());
    let term3 = k.scale(k.dot(off)).scale(1.0 - angle.cos());
    term1.add(term2).add(term3)
}

/// Nearest point on a polyline: returns (segment index, u, offset vector, distance).
fn nearest_on_polyline(p: Vec3, pts: &[Vec3]) -> (usize, f64, Vec3, f64) {
    let mut best = (0usize, 0.0f64, p, f64::INFINITY);
    for k in 0..pts.len() - 1 {
        let (u, dist, closest) = point_segment(p, pts[k], pts[k + 1]);
        if dist < best.3 {
            best = (k, u, p.sub(closest), dist);
        }
    }
    best
}

/// Point-to-segment projection: returns (u, distance, closest point).
/// Works identically in 2D (z=0) and 3D — the frozen bind formula.
pub fn point_segment(p: Vec3, a: Vec3, b: Vec3) -> (f64, f64, Vec3) {
    let ab = b.sub(a);
    let len2 = ab.dot(ab);
    let u = if len2 <= 1e-12 { 0.0 } else { (p.sub(a).dot(ab) / len2).clamp(0.0, 1.0) };
    let closest = a.add(ab.scale(u));
    let d = p.sub(closest).len();
    (u, d, closest)
}

// ---------------------------------------------------------------------------
// Undirected Cartesian geometric constraint (`RelationKind::Constraint`)
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum NodeRole {
    /// Compliance 0: pinned anchor (held strictly at its rest or driven position).
    Pin,
    /// Compliance ε: actively driven by track / share / oscillate / respond.
    Driven,
    /// Compliance 1: unclaimed free joint or tail node.
    Free,
}

fn ccw_normal_2d(dir: Vec3) -> Vec3 {
    let xy2 = dir.x * dir.x + dir.y * dir.y;
    if xy2 > 1e-18 {
        Vec3::new(-dir.y, dir.x, 0.0).normalize()
    } else {
        Vec3::new(0.0, 1.0, 0.0)
    }
}

/// Deterministic fallback segment direction when two endpoints coincide
/// (e.g. exact 180° linear chord midpoint passing directly through a pin):
/// pick the 2D CCW normal to the rest segment so the limb sweeps through an
/// uninterrupted +90° semicircle rather than collapsing to zero length.
fn fallback_seg_dir(rest_a: Vec3, rest_b: Vec3) -> Vec3 {
    let rd = rest_b.sub(rest_a);
    if rd.len() > 1e-12 {
        ccw_normal_2d(rd)
    } else {
        Vec3::new(1.0, 0.0, 0.0)
    }
}

fn turn_angle_2d(u: Vec3, v: Vec3) -> f64 {
    (u.x * v.y - u.y * v.x).atan2(u.x * v.x + u.y * v.y)
}

fn wrap_pi(mut a: f64) -> f64 {
    let two_pi = 2.0 * std::f64::consts::PI;
    while a <= -std::f64::consts::PI {
        a += two_pi;
    }
    while a > std::f64::consts::PI {
        a -= two_pi;
    }
    a
}

fn rotate_xy(v: Vec3, angle: f64) -> Vec3 {
    let (s, c) = angle.sin_cos();
    Vec3::new(v.x * c - v.y * s, v.x * s + v.y * c, v.z)
}

/// Clamp the chord distance `|pos_b - pos_a|` into `[d_min, d_max]` weighted
/// by endpoint compliances `(wa, wb)`.
fn clamp_chord_interval(
    pos_a: &mut Vec3,
    pos_b: &mut Vec3,
    wa: f64,
    wb: f64,
    d_min: f64,
    d_max: f64,
    fallback_dir: Vec3,
) {
    let w_sum = wa + wb;
    if w_sum <= 0.0 {
        return;
    }
    let diff = pos_b.sub(*pos_a);
    let d = diff.len();
    if d >= d_min && d <= d_max {
        return;
    }
    let target_d = d.clamp(d_min, d_max);
    let dir = if d > 1e-12 { diff.scale(1.0 / d) } else { fallback_dir };
    let delta = target_d - d;
    *pos_a = pos_a.sub(dir.scale(delta * (wa / w_sum)));
    *pos_b = pos_b.add(dir.scale(delta * (wb / w_sum)));
}

/// Exact reachable chord interval `[d_min, d_max]` for a 2-segment bridge
/// `(l0, l1)` under optional relative turn-angle bounds `[min_rad, max_rad]`:
/// `|C - A|² = l0² + l1² + 2·l0·l1·cos(θ⁰ + Δθ)`.
fn two_seg_reach_bounds(
    l0: f64,
    l1: f64,
    rest_turn: f64,
    has_limits: bool,
    min_rad: f64,
    max_rad: f64,
) -> (f64, f64) {
    if !has_limits {
        return ((l0 - l1).abs(), l0 + l1);
    }
    let t_lo = rest_turn + min_rad;
    let t_hi = rest_turn + max_rad;
    let c_lo = t_lo.cos();
    let c_hi = t_hi.cos();
    let mut cos_min = c_lo.min(c_hi);
    let mut cos_max = c_lo.max(c_hi);
    let pi = std::f64::consts::PI;
    for k in -2..=2 {
        let even = (2 * k) as f64 * pi;
        if even >= t_lo && even <= t_hi {
            cos_max = 1.0;
        }
        let odd = (2 * k + 1) as f64 * pi;
        if odd >= t_lo && odd <= t_hi {
            cos_min = -1.0;
        }
    }
    let d_a = (l0 * l0 + l1 * l1 + 2.0 * l0 * l1 * cos_min).max(0.0).sqrt();
    let d_b = (l0 * l0 + l1 * l1 + 2.0 * l0 * l1 * cos_max).max(0.0).sqrt();
    (d_a.min(d_b), d_a.max(d_b))
}

/// Blend FK rest-angle offset with trailing drag offset according to
/// `angle_stiffness ∈ [0, 1]`, scaled to `seg_len`.
fn blend_tail_offset(fk_off: Vec3, drag_target: Vec3, anchor: Vec3, seg_len: f64, stiffness: f64) -> Vec3 {
    if seg_len <= 1e-12 {
        return Vec3::ZERO;
    }
    let fk_dir = if fk_off.len() > 1e-12 { fk_off.normalize() } else { Vec3::new(1.0, 0.0, 0.0) };
    if stiffness >= 1.0 - 1e-12 {
        return fk_dir.scale(seg_len);
    }
    let drag_vec = drag_target.sub(anchor);
    let drag_dir = if drag_vec.len() > 1e-12 { drag_vec.normalize() } else { fk_dir };
    let mixed = Vec3::lerp(drag_dir, fk_dir, stiffness.clamp(0.0, 1.0));
    let dir = if mixed.len() > 1e-12 { mixed.normalize() } else { fk_dir };
    dir.scale(seg_len)
}

/// Clamp outgoing vector `out_vec` (length `seg_len`) so the turn angle from
/// `in_vec` to `out_vec` lies within `rest_turn + [min_rad, max_rad]`.
fn clamp_outgoing_turn(
    in_vec: Vec3,
    out_vec: Vec3,
    seg_len: f64,
    rest_turn: f64,
    min_rad: f64,
    max_rad: f64,
) -> Vec3 {
    if in_vec.len() <= 1e-12 || out_vec.len() <= 1e-12 || seg_len <= 1e-12 {
        return out_vec;
    }
    let cur_turn = turn_angle_2d(in_vec, out_vec);
    let dt = wrap_pi(cur_turn - rest_turn);
    if dt >= min_rad && dt <= max_rad {
        return out_vec;
    }
    let clamped_dt = dt.clamp(min_rad, max_rad);
    let corr = wrap_pi((rest_turn + clamped_dt) - cur_turn);
    rotate_xy(out_vec, corr).normalize().scale(seg_len)
}

/// Clamp incoming vector `prev_to_joint = joint - prev` (so `offset = prev - joint = -in_vec`)
/// when sweeping backward `next -> joint -> prev`: the forward polyline turn at
/// `joint` is `turn(joint - prev, next - joint) = turn(-offset, out_vec)`.
fn clamp_backward_turn(
    offset_joint_to_prev: Vec3,
    out_vec_joint_to_next: Vec3,
    seg_len: f64,
    rest_turn: f64,
    min_rad: f64,
    max_rad: f64,
) -> Vec3 {
    let in_vec = offset_joint_to_prev.scale(-1.0);
    if in_vec.len() <= 1e-12 || out_vec_joint_to_next.len() <= 1e-12 || seg_len <= 1e-12 {
        return offset_joint_to_prev;
    }
    let cur_turn = turn_angle_2d(in_vec, out_vec_joint_to_next);
    let dt = wrap_pi(cur_turn - rest_turn);
    if dt >= min_rad && dt <= max_rad {
        return offset_joint_to_prev;
    }
    let clamped_dt = dt.clamp(min_rad, max_rad);
    // Increasing turn(in_vec, out_vec) by `corr` means rotating `in_vec` by `-corr`.
    let corr = wrap_pi((rest_turn + clamped_dt) - cur_turn);
    rotate_xy(offset_joint_to_prev, -corr).normalize().scale(seg_len)
}

/// Project `r.const_line` onto its rigid segment-length & optional joint-angle
/// manifold using 3-tier node compliance (`Pin (0) < Driven (ε) < Free (1)`).
fn apply_constraint(
    doc: &Document,
    lines: &mut [EvalLine],
    r: &Relation,
    fold: &Fold,
    sa: &SharedAnchorInfo,
    active_driven_anchors: &BTreeSet<String>,
) -> Result<(), String> {
    let doc_line = doc.line(&r.const_line)?;
    if doc_line.is_track() {
        return Err(format!("constraint: line '{}' must be a geometric line", r.const_line));
    }
    let rest: Vec<Vec3> = doc_line
        .nodes
        .iter()
        .map(|n| n.pos.geom())
        .collect::<Result<_, _>>()?;
    let n = rest.len();
    if n < 2 {
        return Ok(());
    }
    let Some(li) = lines.iter().position(|l| l.id == r.const_line) else {
        return Ok(());
    };
    if lines[li].nodes.len() != n {
        return Ok(());
    }
    let cur: Vec<Vec3> = lines[li].nodes.iter().map(|node| node.p).collect();
    let closed = doc_line.closed;
    let seg_count = if closed { n } else { n - 1 };
    let rest_len: Vec<f64> = (0..seg_count)
        .map(|k| rest[(k + 1) % n].sub(rest[k]).len())
        .collect();

    let has_limits = r.const_min_angle_deg.is_some() || r.const_max_angle_deg.is_some();
    let min_rad = r
        .const_min_angle_deg
        .map(|d| d.to_radians())
        .unwrap_or(-std::f64::consts::PI);
    let max_rad = r
        .const_max_angle_deg
        .map(|d| d.to_radians())
        .unwrap_or(std::f64::consts::PI);

    // Exact rest fast-path: zero ULP drift when nothing moved and rest angles are legal.
    let rest_angles_legal = !has_limits || (min_rad <= 0.0 && 0.0 <= max_rad);
    if rest_angles_legal && cur.iter().zip(&rest).all(|(c, r0)| c.sub(*r0).len() == 0.0) {
        return Ok(());
    }

    let line_wide_respond = fold
        .channels
        .get(&(r.const_line.clone(), None))
        .and_then(|c| c.pos)
        .is_some();
    let roles: Vec<NodeRole> = (0..n)
        .map(|i| {
            if r.const_pins.contains(&i) {
                return NodeRole::Pin;
            }
            let shared_driven = doc_line.nodes[i]
                .anchor
                .as_ref()
                .map(|aid| sa.directly_driven.contains(aid) || active_driven_anchors.contains(aid))
                .unwrap_or(false);
            let respond_hit = line_wide_respond
                || fold
                    .channels
                    .get(&(r.const_line.clone(), Some(i)))
                    .and_then(|c| c.pos)
                    .is_some();
            let driver_rel = doc.relations.iter().any(|other| match other.kind {
                RelationKind::Track => {
                    other.track_target_line == r.const_line
                        && other.track_attr == TrackAttr::Position
                        && other.track_target_node == Some(i)
                }
                RelationKind::Share => other.share_driven.0 == r.const_line && other.share_driven.1 == i,
                RelationKind::Oscillate => {
                    other.osc_target == r.const_line
                        && other.osc_attr == TrackAttr::Position
                        && (other.osc_node == Some(i) || other.osc_node.is_none())
                }
                _ => false,
            });
            if shared_driven || respond_hit || driver_rel || cur[i].sub(rest[i]).len() > 1e-12 {
                NodeRole::Driven
            } else {
                NodeRole::Free
            }
        })
        .collect();

    let non_free: Vec<usize> = (0..n).filter(|&i| roles[i] != NodeRole::Free).collect();
    let mut pos = cur.clone();
    let iters = r.const_iterations.max(1);

    // Helper: rest turn angle at joint `j` (`prev -> j -> next`).
    let rest_turn_at = |prev: usize, j: usize, next: usize| -> f64 {
        turn_angle_2d(rest[j].sub(rest[prev]), rest[next].sub(rest[j]))
    };

    if non_free.is_empty() {
        // Only reachable when rest angles violate explicit [minAngle, maxAngle].
        if !closed {
            pos[0] = rest[0];
            pos[1] = pos[0].add(rest[1].sub(rest[0]));
            for k in 2..n {
                let fk_off = rotate_offset(rest[k - 2], rest[k - 1], pos[k - 2], pos[k - 1], rest[k].sub(rest[k - 1]));
                let mut off = blend_tail_offset(fk_off, cur[k], pos[k - 1], rest_len[k - 1], r.const_angle_stiffness);
                if has_limits {
                    let rt = rest_turn_at(k - 2, k - 1, k);
                    off = clamp_outgoing_turn(pos[k - 1].sub(pos[k - 2]), off, rest_len[k - 1], rt, min_rad, max_rad);
                }
                pos[k] = pos[k - 1].add(off);
            }
        }
    } else if non_free.len() == 1 {
        let p = non_free[0];
        pos[p] = cur[p];
        if closed {
            let delta = pos[p].sub(rest[p]);
            for i in 0..n {
                if i != p {
                    let rigid = rest[i].add(delta);
                    pos[i] = Vec3::lerp(cur[i], rigid, r.const_angle_stiffness);
                }
            }
            if r.const_angle_stiffness < 1.0 - 1e-12 {
                for _ in 0..(iters + 4) {
                    for k in 0..seg_count {
                        let a = k;
                        let b = (k + 1) % n;
                        let wa = if a == p { 0.0 } else { 1.0 };
                        let wb = if b == p { 0.0 } else { 1.0 };
                        let (mut pa, mut pb) = (pos[a], pos[b]);
                        clamp_chord_interval(&mut pa, &mut pb, wa, wb, rest_len[k], rest_len[k], fallback_seg_dir(rest[a], rest[b]));
                        pos[a] = pa;
                        pos[b] = pb;
                    }
                    pos[p] = cur[p];
                }
            }
        } else {
            // Single non-free node on an open polyline: propagate right and left tails.
            for k in (p + 1)..n {
                let fk_off = if k >= p + 2 {
                    rotate_offset(rest[k - 2], rest[k - 1], pos[k - 2], pos[k - 1], rest[k].sub(rest[k - 1]))
                } else {
                    rest[k].sub(rest[k - 1])
                };
                let mut off = blend_tail_offset(fk_off, cur[k], pos[k - 1], rest_len[k - 1], r.const_angle_stiffness);
                if has_limits && k >= p + 2 {
                    let rt = rest_turn_at(k - 2, k - 1, k);
                    off = clamp_outgoing_turn(pos[k - 1].sub(pos[k - 2]), off, rest_len[k - 1], rt, min_rad, max_rad);
                }
                pos[k] = pos[k - 1].add(off);
            }
            for k in (0..p).rev() {
                let fk_off = if k + 2 <= n - 1 && (k + 2 <= p || p + 1 < n) {
                    rotate_offset(rest[k + 2], rest[k + 1], pos[k + 2], pos[k + 1], rest[k].sub(rest[k + 1]))
                } else {
                    rest[k].sub(rest[k + 1])
                };
                let mut off = blend_tail_offset(fk_off, cur[k], pos[k + 1], rest_len[k], r.const_angle_stiffness);
                if has_limits && k + 2 < n && (k + 2 <= p || p + 1 < n) {
                    let rt = rest_turn_at(k, k + 1, k + 2);
                    off = clamp_backward_turn(off, pos[k + 2].sub(pos[k + 1]), rest_len[k], rt, min_rad, max_rad);
                }
                pos[k] = pos[k + 1].add(off);
            }
        }
    } else {
        // >= 2 non-Free nodes: decompose into sub-spans between consecutive
        // non-Free anchors (cyclic on closed lines, core + dangling tails on open lines).
        struct SubSpan {
            nodes: Vec<usize>,
            segs: Vec<usize>,
            d_min: f64,
            d_max: f64,
        }
        let mut subspans: Vec<SubSpan> = Vec::new();
        let pair_count = if closed { non_free.len() } else { non_free.len() - 1 };
        for s in 0..pair_count {
            let start = non_free[s];
            let end = non_free[(s + 1) % non_free.len()];
            let mut span_nodes = vec![start];
            let mut span_segs = Vec::new();
            let mut idx = start;
            while idx != end {
                span_segs.push(idx);
                idx = (idx + 1) % n;
                span_nodes.push(idx);
            }
            let m_segs = span_segs.len();
            let (d_min, d_max) = if m_segs == 1 {
                let l = rest_len[span_segs[0]];
                (l, l)
            } else if m_segs == 2 {
                let l0 = rest_len[span_segs[0]];
                let l1 = rest_len[span_segs[1]];
                let rt = rest_turn_at(span_nodes[0], span_nodes[1], span_nodes[2]);
                two_seg_reach_bounds(l0, l1, rt, has_limits, min_rad, max_rad)
            } else {
                let sum_l: f64 = span_segs.iter().map(|&sg| rest_len[sg]).sum();
                let max_l: f64 = span_segs.iter().map(|&sg| rest_len[sg]).fold(0.0, f64::max);
                ((2.0 * max_l - sum_l).max(0.0), sum_l)
            };
            subspans.push(SubSpan { nodes: span_nodes, segs: span_segs, d_min, d_max });
        }

        let ep_w = |idx: usize| -> f64 {
            match roles[idx] {
                NodeRole::Pin => 0.0,
                NodeRole::Driven => 1.0,
                NodeRole::Free => 1.0,
            }
        };

        // Step A: project non-Free sub-span endpoints onto their mutual reach intervals.
        let ep_passes = if subspans.len() == 1 && !has_limits { 1 } else { iters };
        for pass in 0..ep_passes {
            if pass % 2 == 0 {
                for sp in &subspans {
                    let a = *sp.nodes.first().unwrap();
                    let b = *sp.nodes.last().unwrap();
                    let (mut pa, mut pb) = (pos[a], pos[b]);
                    clamp_chord_interval(&mut pa, &mut pb, ep_w(a), ep_w(b), sp.d_min, sp.d_max, fallback_seg_dir(rest[a], rest[b]));
                    pos[a] = pa;
                    pos[b] = pb;
                }
            } else {
                for sp in subspans.iter().rev() {
                    let a = *sp.nodes.first().unwrap();
                    let b = *sp.nodes.last().unwrap();
                    let (mut pa, mut pb) = (pos[a], pos[b]);
                    clamp_chord_interval(&mut pa, &mut pb, ep_w(a), ep_w(b), sp.d_min, sp.d_max, fallback_seg_dir(rest[a], rest[b]));
                    pos[a] = pa;
                    pos[b] = pb;
                }
            }
            // Enforce angle limits at direct non-Free hinges (two consecutive 1-seg sub-spans).
            if has_limits && subspans.len() >= 2 {
                let hinge_pairs = if closed { subspans.len() } else { subspans.len() - 1 };
                for h in 0..hinge_pairs {
                    let sp0 = &subspans[h];
                    let sp1 = &subspans[(h + 1) % subspans.len()];
                    if sp0.segs.len() == 1 && sp1.segs.len() == 1 {
                        let a = sp0.nodes[0];
                        let b = sp0.nodes[1];
                        let c = sp1.nodes[1];
                        if ep_w(c) > 0.0 {
                            let l1 = rest_len[sp1.segs[0]];
                            let rt = rest_turn_at(a, b, c);
                            let out = clamp_outgoing_turn(pos[b].sub(pos[a]), pos[c].sub(pos[b]), l1, rt, min_rad, max_rad);
                            pos[c] = pos[b].add(out);
                        } else if ep_w(a) > 0.0 {
                            let l0 = rest_len[sp0.segs[0]];
                            let rt = rest_turn_at(a, b, c);
                            let back = clamp_backward_turn(pos[a].sub(pos[b]), pos[c].sub(pos[b]), l0, rt, min_rad, max_rad);
                            pos[a] = pos[b].add(back);
                        }
                    }
                }
            }
            for &pin in &r.const_pins {
                if pin < n {
                    pos[pin] = cur[pin];
                }
            }
        }
        // Final forward chord pass to guarantee exact 1-segment / 2-segment endpoint reach.
        for sp in &subspans {
            let a = *sp.nodes.first().unwrap();
            let b = *sp.nodes.last().unwrap();
            let (mut pa, mut pb) = (pos[a], pos[b]);
            clamp_chord_interval(&mut pa, &mut pb, ep_w(a), ep_w(b), sp.d_min, sp.d_max, fallback_seg_dir(rest[a], rest[b]));
            pos[a] = pa;
            pos[b] = pb;
        }

        // Step B: solve interior `Free` bridge nodes inside each sub-span.
        for sp in &subspans {
            let m_segs = sp.segs.len();
            if m_segs <= 1 {
                continue;
            }
            if m_segs == 2 {
                let a_idx = sp.nodes[0];
                let b_idx = sp.nodes[1];
                let c_idx = sp.nodes[2];
                let l0 = rest_len[sp.segs[0]];
                let l1 = rest_len[sp.segs[1]];
                let a = pos[a_idx];
                let c = pos[c_idx];
                let diff = c.sub(a);
                let d = diff.len();
                let u_dir = if d > 1e-12 { diff.scale(1.0 / d) } else { fallback_seg_dir(rest[a_idx], rest[b_idx]) };
                if d >= l0 + l1 - 1e-12 {
                    pos[b_idx] = a.add(u_dir.scale(l0));
                } else if d <= (l0 - l1).abs() + 1e-12 {
                    pos[b_idx] = if l0 >= l1 { a.add(u_dir.scale(l0)) } else { c.sub(u_dir.scale(l1)) };
                } else {
                    let x = (l0 * l0 - l1 * l1 + d * d) / (2.0 * d);
                    let h = (l0 * l0 - x * x).max(0.0).sqrt();
                    let rest_off = rotate_offset(rest[a_idx], rest[c_idx], a, c, rest[b_idx].sub(rest[a_idx]));
                    let perp = rest_off.sub(u_dir.scale(rest_off.dot(u_dir)));
                    let n_dir = if perp.len() > 1e-9 { perp.normalize() } else { ccw_normal_2d(u_dir) };
                    let b_plus = a.add(u_dir.scale(x)).add(n_dir.scale(h));
                    let b_minus = a.add(u_dir.scale(x)).sub(n_dir.scale(h));
                    if has_limits {
                        let rt = rest_turn_at(a_idx, b_idx, c_idx);
                        let dt_plus = wrap_pi(turn_angle_2d(b_plus.sub(a), c.sub(b_plus)) - rt);
                        let dt_minus = wrap_pi(turn_angle_2d(b_minus.sub(a), c.sub(b_minus)) - rt);
                        let viol = |dt: f64| -> f64 {
                            if dt < min_rad {
                                min_rad - dt
                            } else if dt > max_rad {
                                dt - max_rad
                            } else {
                                0.0
                            }
                        };
                        let vp = viol(dt_plus);
                        let vm = viol(dt_minus);
                        pos[b_idx] = if vp <= 1e-9 || vp <= vm + 1e-9 { b_plus } else { b_minus };
                    } else {
                        pos[b_idx] = b_plus;
                    }
                }
            } else {
                // Multi-segment bridge (m_segs >= 3): rest-mapped arch seed + FABRIK + exact finish.
                let a_idx = *sp.nodes.first().unwrap();
                let c_idx = *sp.nodes.last().unwrap();
                let a_anchor = pos[a_idx];
                let c_anchor = pos[c_idx];
                let diff = c_anchor.sub(a_anchor);
                let d = diff.len();
                let u_dir = if d > 1e-12 {
                    diff.scale(1.0 / d)
                } else {
                    fallback_seg_dir(rest[sp.nodes[0]], rest[sp.nodes[1]])
                };
                if d >= sp.d_max - 1e-12 {
                    let mut cum = 0.0;
                    for m in 1..m_segs {
                        cum += rest_len[sp.segs[m - 1]];
                        pos[sp.nodes[m]] = a_anchor.add(u_dir.scale(cum));
                    }
                } else {
                    let mut max_perp = 0.0f64;
                    for m in 1..m_segs {
                        let idx = sp.nodes[m];
                        let mapped = rotate_offset(rest[a_idx], rest[c_idx], a_anchor, c_anchor, rest[idx].sub(rest[a_idx]));
                        let perp = mapped.sub(u_dir.scale(mapped.dot(u_dir))).len();
                        if perp > max_perp {
                            max_perp = perp;
                        }
                        pos[idx] = a_anchor.add(mapped);
                    }
                    if max_perp <= 1e-9 {
                        let arch_sign = if has_limits && max_rad < 0.0 { 1.0 } else if has_limits && min_rad > 0.0 { -1.0 } else { 1.0 };
                        let n_dir = ccw_normal_2d(u_dir).scale(arch_sign);
                        let mut cum = 0.0;
                        for m in 1..m_segs {
                            cum += rest_len[sp.segs[m - 1]];
                            let frac = cum / sp.d_max.max(1e-12);
                            let arch = (std::f64::consts::PI * frac).sin() * (0.02 * sp.d_max);
                            pos[sp.nodes[m]] = a_anchor.add(u_dir.scale(d * frac)).add(n_dir.scale(arch));
                        }
                    }
                    // FABRIK backward & forward sweeps between a_anchor and c_anchor.
                    for _ in 0..iters {
                        pos[c_idx] = c_anchor;
                        for m in (1..m_segs).rev() {
                            let cur_i = sp.nodes[m];
                            let next_i = sp.nodes[m + 1];
                            let l = rest_len[sp.segs[m]];
                            let v = pos[cur_i].sub(pos[next_i]);
                            let mut off = if v.len() > 1e-12 {
                                v.normalize().scale(l)
                            } else {
                                fallback_seg_dir(rest[next_i], rest[cur_i]).scale(l)
                            };
                            if has_limits && m + 2 <= m_segs {
                                let after_i = sp.nodes[m + 2];
                                let rt = rest_turn_at(cur_i, next_i, after_i);
                                off = clamp_backward_turn(off, pos[after_i].sub(pos[next_i]), l, rt, min_rad, max_rad);
                            }
                            pos[cur_i] = pos[next_i].add(off);
                        }
                        pos[a_idx] = a_anchor;
                        for m in 1..m_segs {
                            let prev_i = sp.nodes[m - 1];
                            let cur_i = sp.nodes[m];
                            let l = rest_len[sp.segs[m - 1]];
                            let v = pos[cur_i].sub(pos[prev_i]);
                            let mut off = if v.len() > 1e-12 {
                                v.normalize().scale(l)
                            } else {
                                fallback_seg_dir(rest[prev_i], rest[cur_i]).scale(l)
                            };
                            if has_limits && m >= 2 {
                                let before_i = sp.nodes[m - 2];
                                let rt = rest_turn_at(before_i, prev_i, cur_i);
                                off = clamp_outgoing_turn(pos[prev_i].sub(pos[before_i]), off, l, rt, min_rad, max_rad);
                            }
                            pos[cur_i] = pos[prev_i].add(off);
                        }
                    }
                    // Final segment-length polish (allowing Driven endpoint to yield if angle-clamped).
                    for pass in 0..8 {
                        for m in 0..m_segs {
                            let u_i = sp.nodes[m];
                            let v_i = sp.nodes[m + 1];
                            let wu = if m == 0 {
                                if has_limits { ep_w(u_i) * 0.25 } else { 0.0 }
                            } else {
                                1.0
                            };
                            let wv = if m + 1 == m_segs {
                                if has_limits { ep_w(v_i) * 0.25 } else { 0.0 }
                            } else {
                                1.0
                            };
                            let l = rest_len[sp.segs[m]];
                            let (mut pu, mut pv) = (pos[u_i], pos[v_i]);
                            clamp_chord_interval(&mut pu, &mut pv, wu, wv, l, l, fallback_seg_dir(rest[u_i], rest[v_i]));
                            pos[u_i] = pu;
                            pos[v_i] = pv;
                        }
                        if pass % 2 == 1 {
                            for m in (0..m_segs).rev() {
                                let u_i = sp.nodes[m];
                                let v_i = sp.nodes[m + 1];
                                let wu = if m == 0 {
                                    if has_limits { ep_w(u_i) * 0.25 } else { 0.0 }
                                } else {
                                    1.0
                                };
                                let wv = if m + 1 == m_segs {
                                    if has_limits { ep_w(v_i) * 0.25 } else { 0.0 }
                                } else {
                                    1.0
                                };
                                let l = rest_len[sp.segs[m]];
                                let (mut pu, mut pv) = (pos[u_i], pos[v_i]);
                                clamp_chord_interval(&mut pu, &mut pv, wu, wv, l, l, fallback_seg_dir(rest[u_i], rest[v_i]));
                                pos[u_i] = pu;
                                pos[v_i] = pv;
                            }
                        }
                    }
                }
            }
        }

        // Step C: propagate dangling `Free` tails on open polylines (emergent FK in both directions).
        if !closed {
            let first_nf = non_free[0];
            let last_nf = *non_free.last().unwrap();
            for k in (last_nf + 1)..n {
                let fk_off = rotate_offset(rest[k - 2], rest[k - 1], pos[k - 2], pos[k - 1], rest[k].sub(rest[k - 1]));
                let mut off = blend_tail_offset(fk_off, cur[k], pos[k - 1], rest_len[k - 1], r.const_angle_stiffness);
                if has_limits {
                    let rt = rest_turn_at(k - 2, k - 1, k);
                    off = clamp_outgoing_turn(pos[k - 1].sub(pos[k - 2]), off, rest_len[k - 1], rt, min_rad, max_rad);
                }
                pos[k] = pos[k - 1].add(off);
            }
            for k in (0..first_nf).rev() {
                let fk_off = rotate_offset(rest[k + 2], rest[k + 1], pos[k + 2], pos[k + 1], rest[k].sub(rest[k + 1]));
                let mut off = blend_tail_offset(fk_off, cur[k], pos[k + 1], rest_len[k], r.const_angle_stiffness);
                if has_limits {
                    let rt = rest_turn_at(k, k + 1, k + 2);
                    off = clamp_backward_turn(off, pos[k + 2].sub(pos[k + 1]), rest_len[k], rt, min_rad, max_rad);
                }
                pos[k] = pos[k + 1].add(off);
            }
        }
    }

    for (i, p) in pos.into_iter().enumerate() {
        lines[li].nodes[i].p = p;
    }
    Ok(())
}

// ---------------------------------------------------------------------------
// 1D Paint Profile Control Lines (`u ↦ width`, `u ↦ color`) & 1D Curve Slicing
// ---------------------------------------------------------------------------

/// Exact De Casteljau split of cubic Bezier `(c0, c1, c2, c3)` at `t ∈ [0, 1]`.
fn split_cubic_bezier(
    c0: Vec3,
    c1: Vec3,
    c2: Vec3,
    c3: Vec3,
    t: f64,
) -> ((Vec3, Vec3, Vec3, Vec3), (Vec3, Vec3, Vec3, Vec3)) {
    let m01 = Vec3::lerp(c0, c1, t);
    let m12 = Vec3::lerp(c1, c2, t);
    let m23 = Vec3::lerp(c2, c3, t);
    let n012 = Vec3::lerp(m01, m12, t);
    let n123 = Vec3::lerp(m12, m23, t);
    let mid = Vec3::lerp(n012, n123, t);
    ((c0, m01, n012, mid), (mid, n123, m23, c3))
}

/// Trim cubic Bezier `(c0, c1, c2, c3)` to `[t0, t1] ⊆ [0, 1]` (`t0 < t1`).
fn trim_cubic_bezier(c0: Vec3, c1: Vec3, c2: Vec3, c3: Vec3, t0: f64, t1: f64) -> (Vec3, Vec3, Vec3, Vec3) {
    let (q0, q1, q2, q3) = if t0 > 0.0 {
        split_cubic_bezier(c0, c1, c2, c3, t0.clamp(0.0, 1.0)).1
    } else {
        (c0, c1, c2, c3)
    };
    if t1 >= 1.0 {
        return (q0, q1, q2, q3);
    }
    let denom = 1.0 - t0.clamp(0.0, 1.0);
    let tau = if denom > 1e-15 {
        ((t1 - t0) / denom).clamp(0.0, 1.0)
    } else {
        1.0
    };
    split_cubic_bezier(q0, q1, q2, q3, tau).0
}

/// Evaluate optional 1D Paint Profile Control Lines (`widthProfile`, `colorProfile`)
/// along each geometric curve's 1D manifold coordinate `u`, subdividing segments
/// that span interior profile keys / Bezier ramps via exact De Casteljau splits.
/// D12/D16: materialize orthogonal `RenderBind` shape entities into evaluated
/// renderable lines sorted deterministically by `(z_order, doc_index)`.
///
/// When `doc.shapes` is empty (all legacy v1 documents), this is a zero-cost
/// no-op preserving 100% byte-identical output on all existing frozen gates.
fn materialize_render_binds(
    doc: &Document,
    doc_index: &BTreeMap<&str, usize>,
    lines: &mut Vec<EvalLine>,
) -> Result<(), String> {
    if doc.shapes.is_empty() {
        return Ok(());
    }
    let mut order: Vec<(i64, usize)> = doc
        .shapes
        .iter()
        .enumerate()
        .map(|(i, s)| (s.z_order, i))
        .collect();
    order.sort_by_key(|&(z, i)| (z, i));

    let mut materialized = Vec::with_capacity(order.len());
    for (_, si) in order {
        let sh = &doc.shapes[si];
        let paint = sh.resolve_paint(doc);
        let stroke_on = paint.stroke.is_some();
        let fill_on = paint.fill.is_some();
        if !sh.visible || (!stroke_on && !fill_on) {
            continue;
        }
        let (eff_width, eff_stroke_color, eff_wp, eff_cp) = match &paint.stroke {
            Some(st) => (
                st.width,
                st.color,
                st.width_profile.as_deref(),
                st.color_profile.as_deref(),
            ),
            None => (
                sh.width,
                sh.stroke_color,
                sh.width_profile.as_deref(),
                sh.color_profile.as_deref(),
            ),
        };
        let (eff_fill_color, eff_texture) = match &paint.fill {
            Some(crate::model::FillSource::Solid(c)) => (*c, None),
            Some(crate::model::FillSource::Media(asset)) => {
                (sh.fill_color, Some(asset.uri.clone()))
            }
            None => (sh.fill_color, sh.texture.clone()),
        };
        let Some(&dli) = doc_index.get(sh.curve.as_str()) else {
            continue;
        };
        let rest_curve = &doc.lines[dli];
        let Some(eval_curve) = lines.iter().find(|l| l.id == sh.curve) else {
            continue;
        };
        if !eval_curve.visible || eval_curve.nodes.is_empty() {
            continue;
        }

        // Build an evaluated geometric Line carrying live positions/handles + u.
        let mut geom = Line::new(&sh.id);
        geom.closed = eval_curve.closed;
        geom.segs = eval_curve.segs.clone();
        geom.nodes = eval_curve
            .nodes
            .iter()
            .enumerate()
            .map(|(idx, en)| {
                let u = if idx < rest_curve.nodes.len() {
                    rest_curve.knot_u(idx)
                } else {
                    (idx as i64).saturating_mul(KNOT_U_STEP)
                };
                let mut n = Node::geom_at(en.p, u);
                n.handle_in = en.handle_in;
                n.handle_out = en.handle_out;
                if let Some((u, v)) = en.uv {
                    n.uv = Some([u, v]);
                }
                n
            })
            .collect();

        // Optional D12 oriented 1D interval trim via De Casteljau slicing.
        let trimmed = match (sh.from_u, sh.to_u) {
            (Some(u0), Some(u1)) => slice_curve_interval(&geom, u0, u1, sh.dir)?,
            _ => geom,
        };

        let wp = eff_wp
            .and_then(|id| doc_index.get(id))
            .map(|&i| &doc.lines[i])
            .filter(|l| l.is_track() && !l.nodes.is_empty());
        let cp = eff_cp
            .and_then(|id| doc_index.get(id))
            .map(|&i| &doc.lines[i])
            .filter(|l| l.is_track() && !l.nodes.is_empty());

        let mut nodes = Vec::with_capacity(trimmed.nodes.len());
        for (idx, n) in trimmed.nodes.iter().enumerate() {
            let u = trimmed.knot_u(idx);
            let p = match n.pos {
                NodePos::Geom(v) => v,
                NodePos::Tick(_) => Vec3::new(0.0, 0.0, 0.0),
            };
            let width = match wp {
                Some(wpl) => sample_track(wpl, u)?[0].max(0.0),
                None => eff_width,
            };
            let color = match cp {
                Some(cpl) => {
                    let vals = sample_track(cpl, u)?;
                    color_from_track_values(&vals, eff_stroke_color[3]).unwrap_or(eff_stroke_color)
                }
                None => eff_stroke_color,
            };
            nodes.push(EvalNode {
                p,
                width,
                color,
                fill: eff_fill_color,
                uv: n.uv.map(|[u, v]| (u, v)),
                handle_in: n.handle_in,
                handle_out: n.handle_out,
            });
        }

        materialized.push(EvalLine {
            id: sh.id.clone(),
            tags: vec!["shape".into()],
            closed: trimmed.closed,
            stroke_on,
            fill_on,
            fill_color: eff_fill_color,
            texture: eff_texture,
            width: eff_width,
            visible: true,
            nodes,
            segs: trimmed.segs,
        });
    }

    lines.extend(materialized);
    Ok(())
}

fn apply_paint_profiles(
    doc: &Document,
    doc_index: &BTreeMap<&str, usize>,
    lines: &mut [EvalLine],
) -> Result<(), String> {
    for el in lines.iter_mut() {
        let Some(&dli) = doc_index.get(el.id.as_str()) else {
            continue;
        };
        let doc_line = &doc.lines[dli];
        if doc_line.is_track() || (doc_line.width_profile.is_none() && doc_line.color_profile.is_none()) {
            continue;
        }
        let n = doc_line.nodes.len();
        if n < 2 || el.nodes.len() != n {
            continue;
        }
        let wp = doc_line
            .width_profile
            .as_deref()
            .and_then(|id| doc_index.get(id))
            .map(|&i| &doc.lines[i])
            .filter(|l| l.is_track() && !l.nodes.is_empty());
        let cp = doc_line
            .color_profile
            .as_deref()
            .and_then(|id| doc_index.get(id))
            .map(|&i| &doc.lines[i])
            .filter(|l| l.is_track() && !l.nodes.is_empty());
        if wp.is_none() && cp.is_none() {
            continue;
        }

        let size_scale = doc_line.brush.as_ref().map(|b| b.size_scale()).unwrap_or(1.0);
        let sample_w = |u: i64, fallback: f64| -> Result<f64, String> {
            match wp {
                Some(wpl) => Ok((sample_track(wpl, u)?[0] * size_scale).max(0.0)),
                None => Ok(fallback),
            }
        };
        let sample_c = |u: i64, fallback: [u8; 4]| -> Result<[u8; 4], String> {
            match cp {
                Some(cpl) => {
                    let vals = sample_track(cpl, u)?;
                    let raw = color_from_track_values(&vals, fallback[3]).unwrap_or(fallback);
                    Ok(match &doc_line.brush {
                        Some(b) => b.tint_color(raw),
                        None => raw,
                    })
                }
                None => Ok(fallback),
            }
        };

        let orig_nodes = el.nodes.clone();
        let seg_count = if doc_line.closed { n } else { n - 1 };
        let mut new_nodes: Vec<EvalNode> = Vec::with_capacity(n);
        let mut new_segs: Vec<SegAttrs> = Vec::with_capacity(seg_count);

        let u0 = doc_line.knot_u(0);
        let mut first = orig_nodes[0].clone();
        first.width = sample_w(u0, first.width)?;
        first.color = sample_c(u0, first.color)?;
        new_nodes.push(first);

        for k in 0..seg_count {
            let next_idx = (k + 1) % n;
            let u_a = doc_line.knot_u(k);
            let u_b = if k + 1 < n {
                doc_line.knot_u(k + 1)
            } else {
                doc_line.loop_end_u()
            };
            let sa = el.seg(k).clone();
            let a_orig = &orig_nodes[k];
            let b_orig = &orig_nodes[next_idx];

            let mut stops: Vec<i64> = Vec::new();
            if u_b > u_a {
                for prof in [wp, cp].into_iter().flatten() {
                    let pticks: Vec<i64> = prof.nodes.iter().filter_map(|nd| nd.pos.tick().ok()).collect();
                    for &tk in &pticks {
                        if tk > u_a && tk < u_b {
                            stops.push(tk);
                        }
                    }
                    for si in 0..pticks.len().saturating_sub(1) {
                        let lo = pticks[si].max(u_a);
                        let hi = pticks[si + 1].min(u_b);
                        if hi <= lo {
                            continue;
                        }
                        let im = prof
                            .segs
                            .get(si)
                            .and_then(|s| s.interp.as_ref())
                            .map(|ip| ip.im)
                            .unwrap_or(0);
                        if im == 9 {
                            for sub in 1..8_i128 {
                                let us = lo as i128 + ((hi as i128 - lo as i128) * sub) / 8;
                                let us = us as i64;
                                if us > u_a && us < u_b {
                                    stops.push(us);
                                }
                            }
                        } else if im == 3 && pticks[si + 1] < u_b && pticks[si + 1] - 1 > lo {
                            stops.push(pticks[si + 1] - 1);
                        }
                    }
                }
                stops.sort_unstable();
                stops.dedup();
            }

            let is_curve = sa.seg_type == SegType::Curve && (a_orig.handle_out.is_some() || b_orig.handle_in.is_some());
            let mut q0 = a_orig.p;
            let mut q1 = q0.add(a_orig.handle_out.unwrap_or(Vec3::ZERO));
            let q3 = b_orig.p;
            let mut q2 = q3.add(b_orig.handle_in.unwrap_or(Vec3::ZERO));
            let mut t_prev = 0.0_f64;

            for &u_s in &stops {
                let t = ((u_s - u_a) as f64 / (u_b - u_a) as f64).clamp(0.0, 1.0);
                let denom = 1.0 - t_prev;
                let tau = if denom > 1e-15 {
                    ((t - t_prev) / denom).clamp(0.0, 1.0)
                } else {
                    0.0
                };
                let fallback_w = a_orig.width + (b_orig.width - a_orig.width) * t;
                let fallback_c = lerp_color(a_orig.color, b_orig.color, t);
                let fill = lerp_color(a_orig.fill, b_orig.fill, t);
                let uv = match (a_orig.uv, b_orig.uv) {
                    (Some(ua), Some(ub)) => Some((ua.0 + (ub.0 - ua.0) * t, ua.1 + (ub.1 - ua.1) * t)),
                    _ => None,
                };
                let (mid_p, mid_hi, mid_ho) = if is_curve {
                    let ((l0, l1, l2, mid), (_, r1, r2, _)) = split_cubic_bezier(q0, q1, q2, q3, tau);
                    new_nodes.last_mut().unwrap().handle_out = Some(l1.sub(l0));
                    q0 = mid;
                    q1 = r1;
                    q2 = r2;
                    (mid, Some(l2.sub(mid)), Some(r1.sub(mid)))
                } else {
                    new_nodes.last_mut().unwrap().handle_out = None;
                    (Vec3::lerp(a_orig.p, b_orig.p, t), None, None)
                };
                new_nodes.push(EvalNode {
                    p: mid_p,
                    width: sample_w(u_s, fallback_w)?,
                    color: sample_c(u_s, fallback_c)?,
                    fill,
                    uv,
                    handle_in: mid_hi,
                    handle_out: mid_ho,
                });
                new_segs.push(sa.clone());
                t_prev = t;
            }

            if is_curve && !stops.is_empty() {
                new_nodes.last_mut().unwrap().handle_out = Some(q1.sub(q0));
            }
            let final_hi = if is_curve && !stops.is_empty() {
                Some(q2.sub(q3))
            } else {
                b_orig.handle_in
            };
            new_segs.push(sa);

            if k + 1 < n {
                let mut end_nd = b_orig.clone();
                end_nd.handle_in = final_hi;
                end_nd.width = sample_w(u_b, end_nd.width)?;
                end_nd.color = sample_c(u_b, end_nd.color)?;
                new_nodes.push(end_nd);
            } else {
                new_nodes[0].handle_in = final_hi;
            }
        }

        el.nodes = new_nodes;
        el.segs = new_segs;
    }
    Ok(())
}

/// Extract an oriented 1D manifold arc `(u_from → u_to, dir: +1 | -1)` from a
/// geometric `Line` (open or closed, straight or cubic Bezier), preserving
/// exact geometry across arbitrary interior knot insertions/deletions and
/// trimming mid-segment endpoints via exact De Casteljau subdivision.
pub fn slice_curve_interval(line: &Line, u_from: i64, u_to: i64, dir: i8) -> Result<Line, String> {
    if line.is_track() {
        return Err(format!("slice_curve_interval: '{}' is a track line, expected geometric curve", line.id));
    }
    let n = line.nodes.len();
    if n < 2 {
        return Err(format!("slice_curve_interval: '{}' needs ≥ 2 nodes", line.id));
    }
    if dir != 1 && dir != -1 {
        return Err(format!("slice_curve_interval: dir must be +1 or -1, got {}", dir));
    }

    let u_min = line.knot_u(0);
    let (fwd_a, fwd_b, raw_spans): (i64, i64, Vec<(usize, usize, i64, i64, SegAttrs)>) = if !line.closed {
        let u_max = line.knot_u(n - 1);
        if u_from < u_min || u_from > u_max || u_to < u_min || u_to > u_max {
            return Err(format!(
                "slice_curve_interval: interval ({} → {}) outside open curve domain [{}..={}]",
                u_from, u_to, u_min, u_max
            ));
        }
        let (a, b) = if dir == 1 {
            if u_from >= u_to {
                return Err(format!("slice_curve_interval: dir=+1 on open curve requires from < to ({} vs {})", u_from, u_to));
            }
            (u_from, u_to)
        } else {
            if u_from <= u_to {
                return Err(format!("slice_curve_interval: dir=-1 on open curve requires from > to ({} vs {})", u_from, u_to));
            }
            (u_to, u_from)
        };
        let mut spans = Vec::with_capacity(n - 1);
        for k in 0..(n - 1) {
            spans.push((k, k + 1, line.knot_u(k), line.knot_u(k + 1), line.seg(k).clone()));
        }
        (a, b, spans)
    } else {
        let u_end = line.loop_end_u();
        let period = u_end - u_min;
        if period <= 0 {
            return Err(format!("slice_curve_interval: invalid closed loop period {}", period));
        }
        let norm = |u: i64| -> i64 { u_min + (u - u_min).rem_euclid(period) };
        let (start_u, end_u) = if dir == 1 { (u_from, u_to) } else { (u_to, u_from) };
        let a = norm(start_u);
        let b_raw = norm(end_u);
        let b = if b_raw > a { b_raw } else { b_raw + period };
        let mut spans = Vec::with_capacity(2 * n);
        for cycle in 0..2_i64 {
            let off = cycle * period;
            for k in 0..n {
                let u0 = line.knot_u(k) + off;
                let u1 = if k + 1 < n { line.knot_u(k + 1) + off } else { u_end + off };
                spans.push((k, (k + 1) % n, u0, u1, line.seg(k).clone()));
            }
        }
        (a, b, spans)
    };

    let lerp_opt = |a: Option<f64>, b: Option<f64>, t: f64| -> Option<f64> {
        match (a, b) {
            (Some(va), Some(vb)) => Some(va + (vb - va) * t),
            _ => None,
        }
    };
    let interp_node_attrs = |na: &Node, nb: &Node, p: Vec3, u_val: i64, exact_a: bool, exact_b: bool, t: f64| -> Node {
        let mut nd = if exact_a {
            let mut c = na.clone();
            c.pos = NodePos::Geom(p);
            c.handle_in = None;
            c.handle_out = None;
            c
        } else if exact_b {
            let mut c = nb.clone();
            c.pos = NodePos::Geom(p);
            c.handle_in = None;
            c.handle_out = None;
            c
        } else {
            let mut c = Node::geom(p);
            c.width = lerp_opt(na.width, nb.width, t);
            c.pressure = lerp_opt(na.pressure, nb.pressure, t);
            c.color = match (na.color, nb.color) {
                (Some(ca), Some(cb)) => Some(lerp_color(ca, cb, t)),
                _ => None,
            };
            c.uv = match (na.uv, nb.uv) {
                (Some(ua), Some(ub)) => Some([ua[0] + (ub[0] - ua[0]) * t, ua[1] + (ub[1] - ua[1]) * t]),
                _ => None,
            };
            c
        };
        nd.u = u_val;
        nd
    };

    let mut out = Line::new(&format!("{}#slice", line.id));
    out.tags = line.tags.clone();
    out.closed = false;
    out.width = line.width;
    out.color = line.color;
    out.fill_color = line.fill_color;
    out.stroke_on = line.stroke_on;
    out.fill_on = false;
    out.brush = line.brush.clone();

    for (ia, ib, u0, u1, sa) in raw_spans {
        let ua = fwd_a.max(u0);
        let ub = fwd_b.min(u1);
        if ub <= ua {
            continue;
        }
        let na = &line.nodes[ia];
        let nb = &line.nodes[ib];
        let pa = na.pos.geom()?;
        let pb = nb.pos.geom()?;
        let exact_a = ua == u0;
        let exact_b = ub == u1;
        let span = (u1 - u0) as f64;
        let t0 = if exact_a { 0.0 } else { ((ua - u0) as f64 / span).clamp(0.0, 1.0) };
        let t1 = if exact_b { 1.0 } else { ((ub - u0) as f64 / span).clamp(0.0, 1.0) };

        let is_curve = sa.seg_type == SegType::Curve && (na.handle_out.is_some() || nb.handle_in.is_some());
        let (p_start, ho_start, hi_end, p_end) = if is_curve {
            if exact_a && exact_b {
                (pa, na.handle_out, nb.handle_in, pb)
            } else {
                let c1 = pa.add(na.handle_out.unwrap_or(Vec3::ZERO));
                let c2 = pb.add(nb.handle_in.unwrap_or(Vec3::ZERO));
                let (s0, s1, s2, s3) = trim_cubic_bezier(pa, c1, c2, pb, t0, t1);
                (s0, Some(s1.sub(s0)), Some(s2.sub(s3)), s3)
            }
        } else {
            let s0 = if exact_a { pa } else { Vec3::lerp(pa, pb, t0) };
            let s3 = if exact_b { pb } else { Vec3::lerp(pa, pb, t1) };
            (s0, None, None, s3)
        };

        if out.nodes.is_empty() {
            let mut start_nd = interp_node_attrs(na, nb, p_start, ua, exact_a, false, t0);
            start_nd.handle_out = ho_start;
            out.nodes.push(start_nd);
        } else {
            out.nodes.last_mut().unwrap().handle_out = ho_start;
        }
        let mut end_nd = interp_node_attrs(na, nb, p_end, ub, false, exact_b, t1);
        end_nd.handle_in = hi_end;
        out.nodes.push(end_nd);
        out.segs.push(sa);
    }

    if out.nodes.len() < 2 {
        return Err(format!("slice_curve_interval: empty slice for ({} → {}, dir={})", u_from, u_to, dir));
    }

    if dir == -1 {
        let orig_us: Vec<i64> = out.nodes.iter().map(|nd| nd.u).collect();
        let u_top = *orig_us.last().unwrap();
        out.nodes.reverse();
        out.segs.reverse();
        for (idx, nd) in out.nodes.iter_mut().enumerate() {
            std::mem::swap(&mut nd.handle_in, &mut nd.handle_out);
            let old_u = orig_us[orig_us.len() - 1 - idx];
            nd.u = u_top - old_u;
        }
    }
    out.nodes[0].handle_in = None;
    out.nodes.last_mut().unwrap().handle_out = None;
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn build_doc() -> Document {
        let mut doc = Document::default();
        // skeleton: 3 nodes along x
        let mut skel = Line::new("skel");
        skel.tags = vec!["skeleton".into()];
        skel.nodes = vec![
            Node::geom_at(Vec3::new(0.0, 0.0, 0.0), 0),
            Node::geom_at(Vec3::new(50.0, 0.0, 0.0), KNOT_U_STEP),
            Node::geom_at(Vec3::new(100.0, 0.0, 0.0), 2 * KNOT_U_STEP),
        ];
        skel.sync_segs();
        // body: node above the middle of segment 1
        let mut body = Line::new("body");
        body.nodes = vec![
            Node::geom_at(Vec3::new(25.0, 10.0, 0.0), 0),
            Node::geom_at(Vec3::new(75.0, 10.0, 0.0), KNOT_U_STEP),
        ];
        body.sync_segs();
        // free line (unbound negative control)
        let mut free = Line::new("free");
        free.nodes = vec![
            Node::geom_at(Vec3::new(25.0, 10.0, 0.0), 0),
            Node::geom_at(Vec3::new(75.0, 10.0, 0.0), KNOT_U_STEP),
        ];
        free.sync_segs();
        doc.lines = vec![skel, body, free];
        doc.relations.push(Relation::new_bind("b", "body", "skel"));
        doc
    }

    #[test]
    fn bind_follows_skeleton() {
        // Deformation via a track on the skeleton (the rest state IS the
        // document — animation comes from relations, not rest edits).
        let mut doc = build_doc();
        let trk = r#"{"v":1,"cmds":[
          {"op":"line.create","id":"trk_skel_2_position","tags":["track"],
           "nodes":[{"p":[0],"v":[100,0,0]},{"p":[254016000000],"v":[100,50,0]}]},
          {"op":"relation.create","type":"track","trackLine":"trk_skel_2_position",
           "target":{"line":"skel","node":2,"attr":"position"}}
        ]}"#;
        let cmds = crate::command::parse_stream(trk).unwrap();
        crate::command::apply_stream(&mut doc, &cmds).unwrap();

        let at_rest = evaluate(&doc, 0).unwrap();
        let at_end = evaluate(&doc, 254016000000).unwrap();
        let body0 = at_rest.iter().find(|l| l.id == "body").unwrap();
        let body1 = at_end.iter().find(|l| l.id == "body").unwrap();
        let free = at_end.iter().find(|l| l.id == "free").unwrap();
        // Bound body deforms with the animated bone end.
        assert!(
            (body1.nodes[1].p.y - body0.nodes[1].p.y).abs() > 10.0,
            "bound body should deform, Dy={}",
            body1.nodes[1].p.y - body0.nodes[1].p.y
        );
        // Unbound control stays at rest.
        assert_eq!(free.nodes[1].p, Vec3::new(75.0, 10.0, 0.0), "unbound line must stay put");
    }

    #[test]
    fn track_sampling_linear_and_bezier() {
        let mut trk = Line::new("t");
        trk.nodes = vec![Node::track(0, Value::Num(0.0)), Node::track(100, Value::Num(10.0))];
        trk.sync_segs();
        let v = sample_track(&trk, 50).unwrap();
        assert_eq!(v[0], 5.0);
        // Out-of-range clamps.
        assert_eq!(sample_track(&trk, -10).unwrap()[0], 0.0);
        assert_eq!(sample_track(&trk, 1000).unwrap()[0], 10.0);

        // Bezier with horizontal handles (ao=ai=0, po=pi=1/3) eases in the middle.
        trk.segs[0].interp = Some(Interp { im: 9, b: Some(vec![BezierHandle { ao: 0.0, ai: 0.0, po: 1.0 / 3.0, pi: 1.0 / 3.0 }]) });
        let mid = sample_track(&trk, 50).unwrap()[0];
        // Symmetric ease: value at midpoint = 5 exactly for symmetric handles.
        assert!((mid - 5.0).abs() < 1e-9, "symmetric bezier midpoint = 5, got {}", mid);
        let q1 = sample_track(&trk, 25).unwrap()[0];
        assert!(q1 < 2.5, "eased start: expected < 2.5 at u=0.25, got {}", q1);
    }

    #[test]
    fn topo_detects_cycle_and_orders() {
        let mut doc = build_doc();
        // share driven body node ← driver skel: must come after nothing; bind reads skel writes body.
        // Make a cycle: track writing skel, with skel also... simplest cycle: share A→B and share B→A.
        doc.lines.push(Line::new("a2"));
        doc.relations.push(Relation::new_share("s1", ("body", 0), ("a2", 0)));
        doc.relations.push(Relation::new_share("s2", ("a2", 0), ("body", 0)));
        assert!(topo_order(&doc).is_err(), "cycle must be detected");
    }

    #[test]
    fn deterministic_evaluation() {
        let doc = build_doc();
        let a = evaluate(&doc, 0).unwrap();
        let b = evaluate(&doc, 0).unwrap();
        assert_eq!(format!("{:?}", a), format!("{:?}", b));
    }
}
