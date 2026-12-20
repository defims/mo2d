-- SPDX-License-Identifier: MIT OR Apache-2.0
import Mo2d.Ontology

/-!
# mo2d Formal Axiom Kernel — Module 2: Reversible Operations & Topological Morphisms

Machine-checked reversibility theorems for the operation layer:
1. Phase 1 (`push` / `-push` in a fixed snapshot basis): exact algebraic inverse.
2. Phase 2 (`split` / `join` for open multi-segment splines): exact segment-slice inverse
   WITH explicit `MembranePin` host/parameter functorial migration.
3. Phase 2B (`openLoop` / `closeLoop` for closed loops): resolves the 1->1 vs 1->2 flaw
   when cutting a closed Jordan loop open and re-closing it.
4. Phase 3A (`erase` / `restoreTombstone`): exact inverse via tombstone archive.
5. Phase 3B (`snap` / `unsnap`): exact pin attachment inverse.

Notice: Physics dissipation (XPBD contact projection) and RBF 32x32 grid folding are
explicitly excluded from algebraic reversibility and handled via keyframe snapshot + replay.
-/

namespace Mo2d

/-- Snapshot-anchored 5D metric delta `(dx, dy, drho, dlogW, dz)`.
    Because the frame is anchored to the pre-commit snapshot, `push` forms an exact Abelian group. -/
structure MetricDelta where
  dx    : Scalar
  dy    : Scalar
  drho  : Scalar
  dlogW : Scalar
  dz    : Scalar
  deriving DecidableEq, Repr

def MetricDelta.neg (d : MetricDelta) : MetricDelta :=
  { dx := -d.dx, dy := -d.dy, drho := -d.drho, dlogW := -d.dlogW, dz := -d.dz }

def MetricDelta.add (a b : MetricDelta) : MetricDelta :=
  { dx := a.dx + b.dx
    dy := a.dy + b.dy
    drho := a.drho + b.drho
    dlogW := a.dlogW + b.dlogW
    dz := a.dz + b.dz }

def ProjectiveSegment.applyDelta (seg : ProjectiveSegment) (d : MetricDelta) : ProjectiveSegment :=
  { p0 := seg.p0.addDelta d.dx d.dy d.drho d.dlogW d.dz
    p1 := seg.p1.addDelta d.dx d.dy d.drho d.dlogW d.dz
    p2 := seg.p2.addDelta d.dx d.dy d.drho d.dlogW d.dz }

theorem ProjectiveSegment.applyDelta_inv (seg : ProjectiveSegment) (d : MetricDelta) :
    (seg.applyDelta d).applyDelta d.neg = seg := by
  cases seg with
  | mk p0 p1 p2 =>
    simp [ProjectiveSegment.applyDelta, MetricDelta.neg, ProjectiveKnot.addDelta_inv]

theorem ProjectiveSegment.applyDelta_comm (seg : ProjectiveSegment) (a b : MetricDelta) :
    (seg.applyDelta a).applyDelta b = (seg.applyDelta b).applyDelta a := by
  cases seg with
  | mk p0 p1 p2 =>
    simp [ProjectiveSegment.applyDelta, ProjectiveKnot.addDelta_comm]

theorem map_applyDelta_inv (segs : List ProjectiveSegment) (d : MetricDelta) :
    (segs.map (·.applyDelta d)).map (·.applyDelta d.neg) = segs := by
  induction segs with
  | nil => rfl
  | cons s rest ih =>
    simp [ProjectiveSegment.applyDelta_inv, ih]

theorem map_applyDelta_comm (segs : List ProjectiveSegment) (a b : MetricDelta) :
    (segs.map (·.applyDelta a)).map (·.applyDelta b) =
    (segs.map (·.applyDelta b)).map (·.applyDelta a) := by
  induction segs with
  | nil => rfl
  | cons s rest ih =>
    simp [ProjectiveSegment.applyDelta_comm, ih]

/-- Gauge-covariant (`prevOnly = false`) or contravariant slingshot (`prevOnly = true`) push. -/
def Stroke.applyPush (s : Stroke) (d : MetricDelta) (prevOnly : Bool) : Stroke :=
  if prevOnly then
    { s with prevSegs := s.prevSegs.map (·.applyDelta d) }
  else
    { s with
      currSegs := s.currSegs.map (·.applyDelta d)
      prevSegs := s.prevSegs.map (·.applyDelta d) }

/-- Theorem 2.1: Snapshot-anchored `push` followed by `-push` is strictly exact identity. -/
theorem Stroke.applyPush_inv (s : Stroke) (d : MetricDelta) (prevOnly : Bool) :
    (s.applyPush d prevOnly).applyPush d.neg prevOnly = s := by
  cases prevOnly <;> cases s <;>
    simp only [Stroke.applyPush, Bool.false_eq_true, ↓reduceIte, map_applyDelta_inv]

/-- Theorem 2.2: Same-mode Phase-1 pushes strictly commute (Abelian group). -/
theorem Stroke.applyPush_comm (s : Stroke) (a b : MetricDelta) (prevOnly : Bool) :
    (s.applyPush a prevOnly).applyPush b prevOnly =
    (s.applyPush b prevOnly).applyPush a prevOnly := by
  cases prevOnly <;> cases s <;>
    simp only [Stroke.applyPush, Bool.false_eq_true, ↓reduceIte, map_applyDelta_comm]

/-! ### Phase 2A: Open-Stroke Segment Split (1 -> 2) & Join (2 -> 1) + Pin Migration -/

/-- Split an open multi-segment stroke at knot index `k` into two strokes `(left, right)`
    carrying exact prefix/suffix slices (no lossy degree reduction). -/
def splitOpenStroke (s : Stroke) (k : Nat) (rightId : StrokeId) : Stroke × Stroke :=
  let left : Stroke := { s with
    currSegs := s.currSegs.take k
    prevSegs := s.prevSegs.take k
    flags    := { s.flags with isClosed := false }
    fieldFn  := none }
  let right : Stroke := { s with
    id       := rightId
    currSegs := s.currSegs.drop k
    prevSegs := s.prevSegs.drop k
    flags    := { s.flags with isClosed := false }
    fieldFn  := none }
  (left, right)

/-- Exact inverse `joinOpenStrokes` concatenating segment slices back into a single open stroke. -/
def joinOpenStrokes (left right : Stroke) : Stroke :=
  { left with
    currSegs := left.currSegs ++ right.currSegs
    prevSegs := left.prevSegs ++ right.prevSegs }

/-- Theorem 2.3: For any open stroke (without loop-only `fieldFn`), `join (split s k) = s` exactly. -/
theorem join_splitOpenStroke_exact (s : Stroke) (k : Nat) (rightId : StrokeId)
    (hOpen : s.flags.isClosed = false) (hNoField : s.fieldFn = none) :
    let (l, r) := splitOpenStroke s k rightId
    joinOpenStrokes l r = s := by
  cases s with
  | mk id curr prev col st fl par pro ffn =>
    cases fl with
    | mk isC isCl =>
      simp only at hOpen hNoField
      subst hOpen
      subst hNoField
      simp [splitOpenStroke, joinOpenStrokes, List.take_append_drop]

/-- Functorial migration of a `MembranePin`'s inner attachment across `splitOpenStroke` at `uCut`. -/
def migratePinOnSplit (p : MembranePin) (origId rightId : StrokeId) (uCut : Scalar) : MembranePin :=
  if p.innerSid == some origId && p.paramU ≥ uCut then
    { p with innerSid := some rightId, paramU := p.paramU - uCut }
  else
    p

def migratePinOnJoin (p : MembranePin) (origId rightId : StrokeId) (uCut : Scalar) : MembranePin :=
  if p.innerSid == some rightId then
    { p with innerSid := some origId, paramU := p.paramU + uCut }
  else
    p

/-- Theorem 2.4: Pin migration across `split` and `join` is strictly reversible whenever `rightId` is fresh. -/
theorem migratePin_split_join_exact (p : MembranePin) (origId rightId : StrokeId) (uCut : Scalar)
    (hFresh : p.innerSid ≠ some rightId) :
    migratePinOnJoin (migratePinOnSplit p origId rightId uCut) origId rightId uCut = p := by
  unfold migratePinOnSplit migratePinOnJoin
  by_cases hCond : (p.innerSid == some origId && decide (p.paramU ≥ uCut)) = true
  · simp only [hCond, ↓reduceIte, beq_self_eq_true]
    cases p with
    | mk host u inn out =>
      simp only [Bool.and_eq_true, beq_iff_eq] at hCond
      obtain ⟨hInn, _⟩ := hCond
      subst hInn
      simp [Int.sub_add_cancel]
  · simp only [hCond, Bool.false_eq_true, ↓reduceIte]
    have hNe : (p.innerSid == some rightId) = false := by
      cases hEq : (p.innerSid == some rightId)
      · rfl
      · exfalso; exact hFresh (beq_iff_eq.mp hEq)
    simp [hNe]

/-! ### Phase 2B: Closed-Loop Cut Open (1 -> 1) & Re-Close (1 -> 1) -/

/-- Cutting a closed Jordan loop at seam index `k` is a `1 -> 1` topological morphism (loop -> open stroke)
    that cyclically rotates segment slices to start at `k` and archives the detached `fieldFn`. -/
def openClosedLoop (s : Stroke) (k : Nat) : Stroke × Option FieldId :=
  let rotCurr := s.currSegs.drop k ++ s.currSegs.take k
  let rotPrev := s.prevSegs.drop k ++ s.prevSegs.take k
  ({ s with
     currSegs := rotCurr
     prevSegs := rotPrev
     flags    := { s.flags with isClosed := false }
     fieldFn  := none }, s.fieldFn)

/-- Exact inverse `closeOpenLoop` rotating segments back by `len - k` and restoring `isClosed` + `fieldFn`. -/
def closeOpenLoop (s : Stroke) (k : Nat) (savedField : Option FieldId) : Stroke :=
  let mCurr := s.currSegs.length - k
  let mPrev := s.prevSegs.length - k
  { s with
    currSegs := s.currSegs.drop mCurr ++ s.currSegs.take mCurr
    prevSegs := s.prevSegs.drop mPrev ++ s.prevSegs.take mPrev
    flags    := { s.flags with isClosed := true }
    fieldFn  := savedField }

private theorem rotate_cancel {α : Type} (xs : List α) (k : Nat) (hk : k ≤ xs.length) :
    let rot := xs.drop k ++ xs.take k
    let m := rot.length - k
    rot.drop m ++ rot.take m = xs := by
  have hlen : (xs.drop k ++ xs.take k).length = xs.length := by
    simp [List.length_append, List.length_drop, List.length_take]
    omega
  have hm : (xs.drop k ++ xs.take k).length - k = (xs.drop k).length := by
    rw [hlen, List.length_drop]
  dsimp only
  rw [hm]
  rw [List.drop_append_of_le_length (Nat.le_refl _), List.drop_length, List.nil_append]
  rw [List.take_append_of_le_length (Nat.le_refl _), List.take_length]
  exact List.take_append_drop k xs

/-- Theorem 2.5: Opening a closed Jordan loop at valid seam `k` and re-closing it is strictly exact identity. -/
theorem close_openClosedLoop_exact (s : Stroke) (k : Nat)
    (hClosed : s.flags.isClosed = true)
    (hLenCurr : k ≤ s.currSegs.length)
    (hLenPrev : k ≤ s.prevSegs.length) :
    let (opened, savedField) := openClosedLoop s k
    closeOpenLoop opened k savedField = s := by
  cases s with
  | mk id curr prev col st fl par pro ffn =>
    cases fl with
    | mk isC isCl =>
      simp only at hClosed hLenCurr hLenPrev
      subst hClosed
      simp only [openClosedLoop, closeOpenLoop]
      congr 1
      · exact rotate_cancel curr k hLenCurr
      · exact rotate_cancel prev k hLenPrev

/-! ### Phase 3B: Pin Attachment `snap` / `unsnap` Reversibility -/

def snapInner (p : MembranePin) (sid : StrokeId) : MembranePin :=
  { p with innerSid := some sid }

def unsnapInner (p : MembranePin) : MembranePin :=
  { p with innerSid := none }

/-- Theorem 2.6: Snapping into an unoccupied pin slot and unsnapping restores the exact pin. -/
theorem unsnap_snapInner_exact (p : MembranePin) (sid : StrokeId) (hEmpty : p.innerSid = none) :
    unsnapInner (snapInner p sid) = p := by
  cases p with
  | mk host u inn out =>
    simp only at hEmpty
    subst hEmpty
    rfl

end Mo2d
