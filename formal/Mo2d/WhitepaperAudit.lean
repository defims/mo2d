-- SPDX-License-Identifier: MIT OR Apache-2.0
import Mo2d.Ontology
import Mo2d.Primitives
import Mo2d.Reduction
import Mo2d.Mvcc

/-!
# mo2d Whitepaper v8.1 Full Formal Audit (Theorems & Machine-Checked Counterexamples)

This module formalizes the remaining architectural claims of `WHITEPAPER.md` (§2–§5)
directly in Lean 4 (zero `sorry`, zero extra `axiom`), separating:
- **Verified architectural strengths** (e.g., Phase-1 `push` commutes with Phase-2 `split`;
  rank-bounded effect bubbling terminates uniquely on an acyclic loop forest);
- **Machine-checked counterexamples** exposing real gaps, missing invariants, or
  contradictions in the whitepaper specification:
  1. §2.2: Local `WellFormedWorld` (`pid ≠ s.id`) admits parent cycles (not a tree forest).
  2. §2.2: `child_lineage_mask: u64` inevitably collides beyond 64 prototypes (pigeonhole),
     and naive bit-clearing on erasing one sibling badge corrupts the cached mask.
  3. §3:   Dimensionality-reducing field projection `Π` admits NO left-inverse `Π†`.
  4. §4.1: Naive single-stroke `erase` on a parent loop breaks `WellFormedWorld`.
  5. §4.1: Concurrent Phase-2 `split` operations are strictly NON-CONFLUENT without an
     explicit index-rebase / multi-cut rule.
  6. §4.2: Existence-only MVCC merge (`hasStroke`) silently tears a stroke that was
     concurrently `split` in `Committed` (requires `topoEpoch` checking).
  7. §5.1: Effect bubbling diverges on cyclic `parentLoop`, and sandbox suspension
     cannot be purely synchronous tail-resumptive without lifting into async/MVCC state.
-/

namespace Mo2d.Audit

open Mo2d

/-! ### Shared Concrete Fixtures for Constructive Counterexamples -/

private def k0 : ProjectiveKnot := { x := 0, y := 0, rho := 0, logW := 0, z := 0 }
private def k1 : ProjectiveKnot := { x := 10, y := 0, rho := 0, logW := 0, z := 0 }
private def k2 : ProjectiveKnot := { x := 20, y := 0, rho := 0, logW := 0, z := 0 }
private def segA : ProjectiveSegment := { p0 := k0, p1 := k0, p2 := k1 }
private def segB : ProjectiveSegment := { p0 := k1, p1 := k1, p2 := k2 }
private def segC : ProjectiveSegment := { p0 := k2, p1 := k2, p2 := k2 }
private def black : ColorRGBA := { r := 0, g := 0, b := 0, a := 255 }
private def closedFlags : GeomFlags := { isClosed := true, isClip := false }
private def openFlags : GeomFlags := { isClosed := false, isClip := false }

/-! ### Audit 1 (§2.2): Local `WellFormedWorld` Admits Parent Cycles vs. Strict Acyclic Forest -/

def HasParent2Cycle (w : World) : Prop :=
  ∃ s1 s2, s1 ∈ w.strokes ∧ s2 ∈ w.strokes ∧ s1.id ≠ s2.id ∧
    s1.parentLoop = some s2.id ∧ s2.parentLoop = some s1.id

private def cyclicLoop0 : Stroke :=
  { id := 0, currSegs := [segA], prevSegs := [segA], color := black,
    stiffnessK := 1, flags := closedFlags, parentLoop := some 1, protoId := none, fieldFn := none }

private def cyclicLoop1 : Stroke :=
  { id := 1, currSegs := [segA], prevSegs := [segA], color := black,
    stiffnessK := 1, flags := closedFlags, parentLoop := some 0, protoId := none, fieldFn := none }

private def cyclicWorld : World :=
  { epoch := 0, strokes := [cyclicLoop0, cyclicLoop1], pins := [], tombstones := [] }

/-- Counterexample 1.1 (§2.2):
    Local non-self-parenting (`pid ≠ s.id`) in `WellFormedWorld` is NOT sufficient to
    guarantee a fractal tree forest — it admits a 2-cycle between closed loops! -/
theorem counterexample_local_wf_admits_cycle :
    WellFormedWorld cyclicWorld ∧ HasParent2Cycle cyclicWorld := by
  refine ⟨⟨?_, ?_⟩, ?_⟩
  · intro s hs
    simp only [cyclicWorld, List.mem_cons, List.not_mem_nil, or_false] at hs
    rcases hs with rfl | rfl
    · refine ⟨by decide, rfl, by decide, ?_⟩
      intro pid hpid
      simp only [cyclicLoop0, Option.some.injEq] at hpid
      subst hpid
      exact ⟨by decide, by decide⟩
    · refine ⟨by decide, rfl, by decide, ?_⟩
      intro pid hpid
      simp only [cyclicLoop1, Option.some.injEq] at hpid
      subst hpid
      exact ⟨by decide, by decide⟩
  · intro p hp
    simp [cyclicWorld] at hp
  · exact ⟨cyclicLoop0, cyclicLoop1, by simp [cyclicWorld], by simp [cyclicWorld],
           by decide, rfl, rfl⟩

/-- Strengthened Forest Invariant: every child strictly outranks its `parentLoop`. -/
def AcyclicForest (w : World) (depth : StrokeId → Nat) : Prop :=
  WellFormedWorld w ∧
  ∀ s, s ∈ w.strokes → ∀ pid, s.parentLoop = some pid → depth pid < depth s.id

/-- Theorem 1.2 (Strengthened Forest Acyclicity):
    Any world equipped with a strict depth witness is guaranteed 2-cycle-free. -/
theorem acyclicForest_no_2cycle (w : World) (depth : StrokeId → Nat)
    (hAc : AcyclicForest w depth) : ¬ HasParent2Cycle w := by
  intro ⟨s1, s2, hs1, hs2, _, hp1, hp2⟩
  have h1 : depth s2.id < depth s1.id := hAc.2 s1 hs1 s2.id hp1
  have h2 : depth s1.id < depth s2.id := hAc.2 s2 hs2 s1.id hp2
  exact Nat.lt_asymm h1 h2

/-! ### Audit 2 (§2.2): `child_lineage_mask: u64` Pigeonhole Collision & Sibling Erase Corruption -/

/-- Constructive Pigeonhole Principle (zero Mathlib, zero extra axioms):
    Any map `Fin (n + 1) → Fin n` has two distinct inputs with identical output. -/
theorem pigeonhole : ∀ (n : Nat) (f : Fin (n + 1) → Fin n),
    ∃ i j : Fin (n + 1), i ≠ j ∧ f i = f j
  | 0, f => Fin.elim0 (f ⟨0, Nat.zero_lt_succ 0⟩)
  | n + 1, f => by
    let last : Fin (n + 2) := ⟨n + 1, Nat.lt_succ_self (n + 1)⟩
    let target : Fin (n + 1) := f last
    -- Check whether any earlier index `k : Fin (n + 1)` also maps to `target`
    by_cases hHit : ∃ k : Fin (n + 1), f ⟨k.val, Nat.lt_succ_of_lt k.isLt⟩ = target
    · obtain ⟨k, hk⟩ := hHit
      refine ⟨⟨k.val, Nat.lt_succ_of_lt k.isLt⟩, last, ?_, hk⟩
      intro hEq
      have hv : k.val = n + 1 := congrArg Fin.val hEq
      exact Nat.ne_of_lt k.isLt hv
    · -- Otherwise, every earlier index maps into `Fin (n + 1) \ {target} ≅ Fin n`
      let shrink (y : Fin (n + 1)) (hy : y ≠ target) : Fin n :=
        if hlt : y.val < target.val then
          ⟨y.val, Nat.lt_of_lt_of_le hlt (Nat.le_of_lt_succ target.isLt)⟩
        else
          ⟨y.val - 1, by
            have hne : y.val ≠ target.val := fun h => hy (Fin.ext h)
            have hgt : target.val < y.val := Nat.lt_of_le_of_ne (Nat.le_of_not_lt hlt) (Ne.symm hne)
            omega⟩
      have hNotHit : ∀ k : Fin (n + 1), f ⟨k.val, Nat.lt_succ_of_lt k.isLt⟩ ≠ target := by
        intro k hk
        exact hHit ⟨k, hk⟩
      let g : Fin (n + 1) → Fin n := fun k => shrink (f ⟨k.val, Nat.lt_succ_of_lt k.isLt⟩) (hNotHit k)
      obtain ⟨i, j, hij, hEqG⟩ := pigeonhole n g
      refine ⟨⟨i.val, Nat.lt_succ_of_lt i.isLt⟩, ⟨j.val, Nat.lt_succ_of_lt j.isLt⟩, ?_, ?_⟩
      · intro hEq
        exact hij (Fin.ext (congrArg (fun x : Fin (n + 2) => x.val) hEq))
      · -- Recover equality from `shrink` injectivity
        have hVal : (g i).val = (g j).val := congrArg Fin.val hEqG
        dsimp only [g, shrink] at hVal
        have hiNe : (f ⟨i.val, Nat.lt_succ_of_lt i.isLt⟩).val ≠ target.val :=
          fun h => hNotHit i (Fin.ext h)
        have hjNe : (f ⟨j.val, Nat.lt_succ_of_lt j.isLt⟩).val ≠ target.val :=
          fun h => hNotHit j (Fin.ext h)
        split at hVal <;> split at hVal <;> simp only at hVal
        · exact Fin.ext hVal
        · omega
        · omega
        · apply Fin.ext; omega

/-- Counterexample 2.1 (§2.2):
    Any 64-bit `child_lineage_mask` hash (`Fin 65 → Fin 64`) MUST collide once a world
    accumulates more than 64 distinct prototype badges. -/
theorem counterexample_u64_mask_collision (hash : Fin 65 → Fin 64) :
    ∃ p1 p2 : Fin 65, p1 ≠ p2 ∧ hash p1 = hash p2 :=
  pigeonhole 64 hash

/-- Compute exact lineage bitmask from a list of child badge prototype bits. -/
def computeMask (childBits : List Nat) : Nat :=
  childBits.foldl (fun acc b => acc ||| (1 <<< b)) 0

/-- Naive O(1) cache update: clears the erased child's bit directly from parent mask. -/
def naiveEraseMaskUpdate (cachedMask : Nat) (erasedBit : Nat) : Nat :=
  cachedMask &&& (cachedMask ^^^ (1 <<< erasedBit))

/-- Counterexample 2.2 (§2.2):
    If two sibling Active Badges share the same prototype bit `b = 3`, erasing one
    and clearing bit `3` in `child_lineage_mask` corrupts the cached mask (clears a
    still-active badge!). True coherence requires refcounts or full child re-scan. -/
theorem counterexample_bitclear_corrupts_sibling_badge :
    let siblingsBefore := [3, 3]
    let siblingsAfter  := [3]
    let maskBefore     := computeMask siblingsBefore
    naiveEraseMaskUpdate maskBefore 3 ≠ computeMask siblingsAfter := by
  decide

/-! ### Audit 3 (§3): Field Duality `Π : Field → Stroke` Admits No Exact Inverse `Π†` -/

/-- Counterexample 3.1 (§3):
    Whenever field projection `Π : F → S` is dimension-reducing (two distinct fields
    `f1 ≠ f2` project to identical reference strokes), NO inverse operator `Π† : S → F`
    can recover the field uniquely (`Π† ∘ Π ≠ id`). Hence `Π†` is necessarily a regularized
    section / pseudo-inverse, not an algebraic inverse or true categorical equivalence. -/
theorem counterexample_projection_no_left_inverse {F S : Type}
    (proj : F → S) (f1 f2 : F) (hNe : f1 ≠ f2) (hColl : proj f1 = proj f2) :
    ∀ inv : S → F, ¬ (∀ f, inv (proj f) = f) := by
  intro inv hLeft
  have h1 : inv (proj f1) = f1 := hLeft f1
  have h2 : inv (proj f2) = f2 := hLeft f2
  rw [hColl] at h1
  exact hNe (h1.symm.trans h2)

/-! ### Audit 4 (§4.1): World-Level `erase` Invariant Breakage & Phase-1/2 Confluence -/

private def parentLoop0 : Stroke :=
  { id := 0, currSegs := [segA], prevSegs := [segA], color := black,
    stiffnessK := 1, flags := closedFlags, parentLoop := none, protoId := none, fieldFn := none }

private def childStroke1 : Stroke :=
  { id := 1, currSegs := [segB], prevSegs := [segB], color := black,
    stiffnessK := 0, flags := openFlags, parentLoop := some 0, protoId := none, fieldFn := none }

private def parentChildWorld : World :=
  { epoch := 0, strokes := [parentLoop0, childStroke1], pins := [], tombstones := [] }

def naiveEraseStroke (w : World) (sid : StrokeId) : World :=
  { w with strokes := w.strokes.filter (fun s => s.id != sid) }

/-- Counterexample 4.1 (§4.1):
    Naive single-stroke `erase` on a parent loop leaves child `parentLoop` dangling and
    violates `WellFormedWorld`. Thus `erase` CANNOT be a purely local slot operation —
    it MUST cascade orphan-reparenting and pin archiving atomically. -/
theorem counterexample_naive_erase_breaks_wf :
    WellFormedWorld parentChildWorld ∧ ¬ WellFormedWorld (naiveEraseStroke parentChildWorld 0) := by
  constructor
  · refine ⟨?_, ?_⟩
    · intro s hs
      simp only [parentChildWorld, List.mem_cons, List.not_mem_nil, or_false] at hs
      rcases hs with rfl | rfl
      · refine ⟨by decide, rfl, by decide, ?_⟩
        intro pid hpid
        simp [parentLoop0] at hpid
      · refine ⟨by decide, rfl, by decide, ?_⟩
        intro pid hpid
        simp only [childStroke1, Option.some.injEq] at hpid
        subst hpid
        exact ⟨by decide, by decide⟩
    · intro p hp
      simp [parentChildWorld] at hp
  · intro hWf
    have hMem : childStroke1 ∈ (naiveEraseStroke parentChildWorld 0).strokes := by
      simp [naiveEraseStroke, parentChildWorld, parentLoop0, childStroke1]
    have hValid := hWf.1 childStroke1 hMem
    have hClosed := (hValid.2.2.2 0 rfl).2
    simp [World.isClosedLoop, World.findStroke, naiveEraseStroke, parentChildWorld,
          parentLoop0, childStroke1] at hClosed

/-- Positive Theorem 4.2 (§4.1 Stratification Strength):
    Running Phase-1 uniform `push` BEFORE Phase-2 `splitOpenStroke` produces the exact
    same geometry as splitting first and pushing both halves! This formally validates
    running Phase 1 ahead of Phase 2 for uniform metric perturbations. -/
theorem phase1_push_commutes_with_phase2_split (s : Stroke) (d : MetricDelta)
    (prevOnly : Bool) (k : Nat) (rightId : StrokeId) :
    let (l1, r1) := splitOpenStroke (s.applyPush d prevOnly) k rightId
    let (l0, r0) := splitOpenStroke s k rightId
    (l1, r1) = (l0.applyPush d prevOnly, r0.applyPush d prevOnly) := by
  cases prevOnly <;> cases s <;>
    simp [Stroke.applyPush, splitOpenStroke, List.map_take, List.map_drop]

/-- Counterexample 4.3 (§4.1 Phase-2 Concurrent Split Non-Confluence):
    Two concurrent Phase-2 splits (`k1 = 1` and `k2 = 2`) on the same 3-segment stroke
    are NOT confluent! Running `k1` then `k2` leaves `k2` out-of-bounds on the truncated
    prefix (`drop 2` of length 1 = `[]`, producing an empty invalid stroke!), whereas
    running `k2` then `k1` yields a non-empty suffix `[segC]`.
    Therefore Phase 2 MUST sort & rebase multi-cuts in descending index order per stroke. -/
theorem counterexample_concurrent_phase2_splits_nonconfluent :
    let s3 : Stroke :=
      { id := 10, currSegs := [segA, segB, segC], prevSegs := [segA, segB, segC],
        color := black, stiffnessK := 0, flags := openFlags,
        parentLoop := none, protoId := none, fieldFn := none }
    -- Order A: split at k1 = 1, then apply stale split at k2 = 2 to surviving prefix
    let (a1, _) := splitOpenStroke s3 1 11
    let (_, a2Right) := splitOpenStroke a1 2 12
    -- Order B: split at k2 = 2 first, then split surviving prefix at k1 = 1
    let (b1, b1Right) := splitOpenStroke s3 2 12
    let (_, _) := splitOpenStroke b1 1 11
    a2Right.currSegs.length = 0 ∧ b1Right.currSegs.length = 1 := by
  decide

/-! ### Audit 5 (§4.2): MVCC Existence-Only Merge Silent Split-Tear vs. `topoEpoch` Fix -/

private def twoSegStroke : Stroke :=
  { id := 20, currSegs := [segA, segB], prevSegs := [segA, segB], color := black,
    stiffnessK := 0, flags := openFlags, parentLoop := none, protoId := none, fieldFn := none }

private def shiftX : MetricDelta := { dx := 5, dy := 0, drho := 0, dlogW := 0, dz := 0 }

/-- Counterexample 5.1 (§4.2):
    If `Committed` executes `splitOpenStroke` on stroke `20` (yielding `20` and `21`),
    and a stale `Overlay` merges `.push 20 shiftX false` using only `hasStroke 20`,
    the merge SILENTLY SUCCEEDS and shifts `20` while leaving `21` unshifted — tearing
    the stroke apart! -/
theorem counterexample_mvcc_split_silent_tear :
    let (leftS, rightS) := splitOpenStroke twoSegStroke 1 21
    let committedAfterSplit : World :=
      { epoch := 1, strokes := [leftS, rightS], pins := [], tombstones := [] }
    let op := OverlayOp.push 20 shiftX false
    match applyOverlayOpChecked committedAfterSplit op with
    | .committed w' =>
        w'.findStroke 20 = some (leftS.applyPush shiftX false) ∧
        w'.findStroke 21 = some rightS ∧
        leftS.applyPush shiftX false ≠ leftS
    | .aborted _ => False := by
  dsimp only
  have hCheck :
      applyOverlayOpChecked
        { epoch := 1,
          strokes := [(splitOpenStroke twoSegStroke 1 21).1, (splitOpenStroke twoSegStroke 1 21).2],
          pins := [], tombstones := [] }
        (OverlayOp.push 20 shiftX false) =
      .committed
        { epoch := 2,
          strokes := [(splitOpenStroke twoSegStroke 1 21).1.applyPush shiftX false,
                      (splitOpenStroke twoSegStroke 1 21).2],
          pins := [], tombstones := [] } := by
    decide
  rw [hCheck]
  exact ⟨by decide, by decide, by decide⟩

/-- Versioned MVCC guard: attaches `expectedTopoEpoch` to every overlay op. -/
structure VersionedOverlayOp where
  op                : OverlayOp
  expectedTopoEpoch : Epoch
  deriving DecidableEq, Repr

inductive VersionedMergeResult where
  | committed (newWorld : World)
  | abortedErased (sid : StrokeId)
  | abortedStaleTopology (sid : StrokeId) (expected actual : Epoch)
  deriving DecidableEq, Repr

def applyOverlayOpVersioned (w : World) (topoEpochOf : StrokeId → Epoch)
    (vop : VersionedOverlayOp) : VersionedMergeResult :=
  let sid := vop.op.targetId
  if !w.hasStroke sid then
    .abortedErased sid
  else if topoEpochOf sid != vop.expectedTopoEpoch then
    .abortedStaleTopology sid vop.expectedTopoEpoch (topoEpochOf sid)
  else
    .committed { w with
      epoch   := w.epoch + 1
      strokes := w.strokes.map (applyOverlayOpToStroke vop.op) }

/-- Theorem 5.2 (Versioned MVCC Fix):
    Checking `topoEpochOf sid == expectedTopoEpoch` cleanly aborts a post-split stale
    overlay merge instead of silently tearing the stroke. -/
theorem versioned_mvcc_catches_split_tear :
    let (leftS, rightS) := splitOpenStroke twoSegStroke 1 21
    let committedAfterSplit : World :=
      { epoch := 1, strokes := [leftS, rightS], pins := [], tombstones := [] }
    let topoEpochOf : StrokeId → Epoch := fun sid => if sid == 20 then 1 else 0
    let vop : VersionedOverlayOp := { op := .push 20 shiftX false, expectedTopoEpoch := 0 }
    applyOverlayOpVersioned committedAfterSplit topoEpochOf vop =
      .abortedStaleTopology 20 0 1 := by
  decide

/-! ### Audit 6 (§5.1): Spatial Effect Bubbling & Tail-Resumptive vs. Sandbox Suspension -/

/-- Bounded upward lookup for the nearest enclosing Handler Loop in `w`. -/
def findHandler (w : World) (isHandler : StrokeId → Bool) : Nat → StrokeId → Option StrokeId
  | 0, _       => none
  | fuel + 1, cur =>
      if isHandler cur then
        some cur
      else
        match w.findStroke cur with
        | some s =>
            match s.parentLoop with
            | some pid => findHandler w isHandler fuel pid
            | none     => none
        | none => none

/-- Counterexample 6.1 (§5.1):
    Without `AcyclicForest`, effect bubbling on `cyclicWorld` runs out of arbitrary
    fuel `n` without ever resolving (diverges!). -/
theorem counterexample_cyclic_parent_diverges :
    ∀ n : Nat, findHandler cyclicWorld (fun _ => false) n 0 = none ∧
               findHandler cyclicWorld (fun _ => false) n 1 = none := by
  have h0 : cyclicWorld.findStroke 0 = some cyclicLoop0 := rfl
  have h1 : cyclicWorld.findStroke 1 = some cyclicLoop1 := rfl
  intro n
  induction n with
  | zero => exact ⟨rfl, rfl⟩
  | succ k ih =>
    constructor
    · simp only [findHandler, Bool.false_eq_true, ↓reduceIte, h0, cyclicLoop0]
      exact ih.2
    · simp only [findHandler, Bool.false_eq_true, ↓reduceIte, h1, cyclicLoop1]
      exact ih.1

/-- Positive Theorem 6.2 (§5.1):
    On an `AcyclicForest`, if the root ancestor (`depth = 0`) handles the effect,
    bubbling from any stroke `s` of depth `d` terminates in at most `d + 1` steps! -/
theorem acyclic_bubble_terminates_at_root (w : World) (depth : StrokeId → Nat)
    (isHandler : StrokeId → Bool)
    (hAc : AcyclicForest w depth)
    (hRootHandles : ∀ s, s ∈ w.strokes → s.parentLoop = none → isHandler s.id = true)
    (hFindMem : ∀ sid s, w.findStroke sid = some s → s ∈ w.strokes ∧ s.id = sid) :
    ∀ d sid s, w.findStroke sid = some s → depth sid ≤ d →
      (findHandler w isHandler (d + 1) sid).isSome = true := by
  intro d
  induction d with
  | zero =>
    intro sid s hFind hDepth
    have ⟨hMem, hId⟩ := hFindMem sid s hFind
    have hD0 : depth s.id = 0 := by rw [hId]; exact Nat.eq_zero_of_le_zero hDepth
    cases hPar : s.parentLoop with
    | none =>
      have hH : isHandler sid = true := by rw [← hId]; exact hRootHandles s hMem hPar
      simp [findHandler, hH]
    | some pid =>
      have hLt : depth pid < depth s.id := hAc.2 s hMem pid hPar
      omega
  | succ d' ih =>
    intro sid s hFind hDepth
    simp only [findHandler]
    cases hH : isHandler sid
    · simp only [Bool.false_eq_true, ↓reduceIte, hFind]
      have ⟨hMem, hId⟩ := hFindMem sid s hFind
      cases hPar : s.parentLoop with
      | none =>
        have hTrue : isHandler sid = true := by rw [← hId]; exact hRootHandles s hMem hPar
        rw [hH] at hTrue
        cases hTrue
      | some pid =>
        have hLt : depth pid < depth s.id := hAc.2 s hMem pid hPar
        rw [hId] at hLt
        have hPidDepth : depth pid ≤ d' := by omega
        have hPidClosed : w.isClosedLoop pid = true := (hAc.1.1 s hMem).2.2.2 pid hPar |>.2
        unfold World.isClosedLoop at hPidClosed
        cases hFindPid : w.findStroke pid with
        | none => rw [hFindPid] at hPidClosed; cases hPidClosed
        | some ps => exact ih pid ps hFindPid hPidDepth
    · simp

/-- Synchronous tail-resumptive handler vs. suspendable sandbox outcome. -/
inductive SandboxOutcome (Resp : Type) where
  | resumed (r : Resp)
  | suspendedForApproval
  deriving DecidableEq, Repr

/-- Counterexample 6.3 (§5.1):
    Any embedding of a pure synchronous `tail-resumptive` handler (`Req → Resp`) into
    `SandboxOutcome Resp` via `.resumed` is strictly disjoint from `.suspendedForApproval`.
    Therefore, "sandbox pause pending human approval" CANNOT be implemented as a pure
    tail-resumptive effect — it MUST either return an explicit `Draft/Pending` value or
    lift into an asynchronous MVCC transaction! -/
theorem counterexample_suspend_not_tail_resumptive {Req Resp : Type}
    (syncHandler : Req → Resp) (req : Req) :
    SandboxOutcome.resumed (syncHandler req) ≠ SandboxOutcome.suspendedForApproval := by
  intro h
  cases h

end Mo2d.Audit
