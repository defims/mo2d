-- SPDX-License-Identifier: MIT OR Apache-2.0
import Mo2dV9.SceneTree

/-!
# mo2d v9.0 Orthogonal Formal Kernel — Axiom 3: `Matter`, `LawfulLens`, `BlendSpace` & `WarpDAG`

Replaces v8's non-existent field inverse `Π†` and fragmented deformation systems with:
1. **`LawfulLens M V`**: Bidirectional projection between invisible high-dimensional
   `Matter` (`M`) and visible editable control lines (`V`), strictly proving:
   - `GetPut`: `put m (get m) = m`
   - `PutGet`: `get (put m v) = v`
   - `PutPut`: `put (put m v1) v2 = put m v2`
   (Even when `dim(M) >> dim(V)`, `put` preserves orthogonal null-space DOFs cleanly!)
2. **Unified `BlendSpace` (`SimplexWeights k`)**:
   Single mathematical model covering:
   - Continuous isomorphic blending (3D `SphereRigMatter` head turn, pose morphs);
   - Discrete heteromorphic `oneHot` selection (page/cloth flip, mutually exclusive
     `SkeletonMatter` variants, Live2D discrete expression switching).
   Proves `oneHot_is_simplex` and `anchor_reproduction_exact`.
3. **Concrete Lawful Matter Instances**:
   - `SphereRigMatter` (`SphereLens`)
   - `SkeletonMatter` (`SkeletonLens` with `activeVariant : Fin n`)
   - `Stage3DMatter` (`Stage3DLens` + near-plane clipping positive weight theorem)
   - `TimelineMatter` (`TimelineLens` for O(1) scrubbing & game action playback)
4. **`WarpDAG` Acyclicity**: Strict topological rank guarantees single-pass deterministic
   SVF ODE flow evaluation with zero dependency cycles.
-/

namespace Mo2dV9

/-! ### 1. Lawful Bidirectional Lens (`Matter ↔ Control Lines`) -/

structure LawfulLens (M V : Type) where
  get    : M → V
  put    : M → V → M
  getPut : ∀ m : M, put m (get m) = m
  putGet : ∀ (m : M) (v : V), get (put m v) = v
  putPut : ∀ (m : M) (v1 v2 : V), put (put m v1) v2 = put m v2

/-- Theorem 3.1 (Lens Composition):
    Composing two lawful lenses (e.g., `Stage3D → CharacterRig → HeadSphere`) yields
    a strictly lawful lens! -/
def LawfulLens.compose {A B C : Type}
    (outer : LawfulLens A B) (inner : LawfulLens B C) : LawfulLens A C where
  get a := inner.get (outer.get a)
  put a c := outer.put a (inner.put (outer.get a) c)
  getPut a := by
    dsimp only
    rw [inner.getPut, outer.getPut]
  putGet a c := by
    dsimp only
    rw [outer.putGet, inner.putGet]
  putPut a c1 c2 := by
    dsimp only
    rw [outer.putGet, inner.putPut, outer.putPut]

/-! ### 2. Unified `BlendSpace` & `SimplexWeights` (Continuous + Discrete One-Hot) -/

/-- Fixed-point simplex weight sum constant (1000 = 1.000). -/
abbrev SIMPLEX_SCALE : Nat := 1000

/-- Pure-core enumeration of all `Fin k` indices (zero Mathlib dependency). -/
def allFins : (k : Nat) → List (Fin k)
  | 0     => []
  | k + 1 => ⟨0, Nat.zero_lt_succ k⟩ :: (allFins k).map Fin.succ

private theorem mem_allFins : ∀ {k : Nat} (i : Fin k), i ∈ allFins k
  | 0, i => Fin.elim0 i
  | _ + 1, ⟨0, _⟩ => List.Mem.head _
  | _ + 1, ⟨n + 1, hLt⟩ =>
      List.Mem.tail _ (List.mem_map_of_mem Fin.succ (mem_allFins ⟨n, Nat.lt_of_succ_lt_succ hLt⟩))

private theorem nodup_map_finSucc {k : Nat} {xs : List (Fin k)} (h : xs.Nodup) :
    (xs.map Fin.succ).Nodup := by
  induction xs with
  | nil => simp
  | cons x rest ih =>
    have hPair := List.nodup_cons.mp h
    rw [List.map_cons, List.nodup_cons]
    refine ⟨?_, ih hPair.2⟩
    intro hMem
    rw [List.mem_map] at hMem
    obtain ⟨y, hyMem, hyEq⟩ := hMem
    have hVal : y.val + 1 = x.val + 1 := congrArg Fin.val hyEq
    have hYX : y = x := Fin.ext (Nat.succ.inj hVal)
    subst hYX
    exact hPair.1 hyMem

private theorem nodup_allFins : ∀ (k : Nat), (allFins k).Nodup
  | 0 => List.nodup_nil
  | k + 1 => by
      rw [allFins, List.nodup_cons]
      refine ⟨?_, nodup_map_finSucc (nodup_allFins k)⟩
      intro hMem
      rw [List.mem_map] at hMem
      obtain ⟨y, _, hyEq⟩ := hMem
      have hVal : y.val + 1 = 0 := congrArg Fin.val hyEq
      exact Nat.succ_ne_zero y.val hVal

def sumWeights {k : Nat} (w : Fin k → Nat) : Nat :=
  (allFins k).foldl (fun acc i => acc + w i) 0

/-- Simplex weight vector `w ∈ Δ^{k-1}`: non-negative integers summing to `1000`. -/
structure SimplexWeights (k : Nat) where
  w      : Fin k → Nat
  sum_eq : sumWeights w = SIMPLEX_SCALE

/-- Discrete one-hot weight function: `1000` at `active`, `0` elsewhere. -/
def oneHotFn {k : Nat} (active : Fin k) (i : Fin k) : Nat :=
  if i == active then SIMPLEX_SCALE else 0

private theorem foldl_add_shift {α : Type} (xs : List α) (f : α → Nat) (init : Nat) :
    xs.foldl (fun acc x => acc + f x) init = init + xs.foldl (fun acc x => acc + f x) 0 := by
  induction xs generalizing init with
  | nil => simp
  | cons x rest ih =>
    simp only [List.foldl_cons, Nat.zero_add]
    rw [ih (init + f x), ih (f x), Nat.add_assoc]

private theorem foldl_oneHot_zero {k : Nat} (active : Fin k) (xs : List (Fin k))
    (hNotMem : active ∉ xs) :
    xs.foldl (fun acc i => acc + oneHotFn active i) 0 = 0 := by
  induction xs with
  | nil => rfl
  | cons x rest ih =>
    have hNe : x ≠ active := fun h => hNotMem (by subst h; exact List.Mem.head rest)
    have hRest : active ∉ rest := fun h => hNotMem (List.Mem.tail x h)
    have hBeq : (x == active) = false := by
      cases h : (x == active)
      · rfl
      · exact absurd (beq_iff_eq.mp h) hNe
    have hVal : oneHotFn active x = 0 := by simp [oneHotFn, hBeq]
    rw [List.foldl_cons, hVal, Nat.add_zero]
    exact ih hRest

private theorem foldl_oneHot_mem_nodup {k : Nat} (active : Fin k) (xs : List (Fin k))
    (hMem : active ∈ xs) (hNodup : xs.Nodup) :
    xs.foldl (fun acc i => acc + oneHotFn active i) 0 = SIMPLEX_SCALE := by
  induction xs with
  | nil => cases hMem
  | cons x rest ih =>
    have hPair := List.nodup_cons.mp hNodup
    rw [List.foldl_cons, Nat.zero_add]
    by_cases hEq : x = active
    · subst hEq
      have hVal : oneHotFn x x = SIMPLEX_SCALE := by simp [oneHotFn]
      rw [hVal, foldl_add_shift, foldl_oneHot_zero x rest hPair.1, Nat.add_zero]
    · have hBeq : (x == active) = false := by
        cases h : (x == active)
        · rfl
        · exact absurd (beq_iff_eq.mp h) hEq
      have hVal : oneHotFn active x = 0 := by simp [oneHotFn, hBeq]
      rw [hVal]
      cases hMem with
      | head => exact absurd rfl hEq
      | tail _ hInRest => exact ih hInRest hPair.2

/-- Theorem 3.2 (Unification of Discrete Flip/Switch & Continuous Simplex):
    Every discrete one-hot selection (`active : Fin k`) — covering page/cloth flips,
    mutually exclusive `SkeletonMatter` hot-swaps, and Live2D discrete expression
    switches — is strictly a valid vertex of `SimplexWeights k`! -/
def oneHotSimplex {k : Nat} (active : Fin k) : SimplexWeights k where
  w := oneHotFn active
  sum_eq := by
    unfold sumWeights
    exact foldl_oneHot_mem_nodup active (allFins k) (mem_allFins active) (nodup_allFins k)

/-- Weighted linear blend of scalar anchor values `anchors : Fin k → Scalar` by simplex weights. -/
def blendScalars {k : Nat} (sw : SimplexWeights k) (anchors : Fin k → Scalar) : Scalar :=
  ((allFins k).foldl (fun acc i => acc + Int.ofNat (sw.w i) * anchors i) 0) / Int.ofNat SIMPLEX_SCALE

private theorem foldl_int_add_shift {α : Type} (xs : List α) (f : α → Int) (init : Int) :
    xs.foldl (fun acc x => acc + f x) init = init + xs.foldl (fun acc x => acc + f x) 0 := by
  induction xs generalizing init with
  | nil => simp
  | cons x rest ih =>
    simp only [List.foldl_cons, Int.zero_add]
    rw [ih (init + f x), ih (f x), Int.add_assoc]

private theorem foldl_oneHot_blend_zero {k : Nat} (active : Fin k)
    (anchors : Fin k → Scalar) (xs : List (Fin k)) (hNotMem : active ∉ xs) :
    xs.foldl (fun acc i => acc + Int.ofNat (oneHotFn active i) * anchors i) 0 = 0 := by
  induction xs with
  | nil => rfl
  | cons x rest ih =>
    have hNe : x ≠ active := fun h => hNotMem (by subst h; exact List.Mem.head rest)
    have hRest : active ∉ rest := fun h => hNotMem (List.Mem.tail x h)
    have hBeq : (x == active) = false := by
      cases h : (x == active)
      · rfl
      · exact absurd (beq_iff_eq.mp h) hNe
    have hVal : oneHotFn active x = 0 := by simp [oneHotFn, hBeq]
    have hTerm : (0 : Int) + Int.ofNat 0 * anchors x = 0 := by
      rw [Int.zero_add]
      exact Int.zero_mul (anchors x)
    rw [List.foldl_cons, hVal, hTerm]
    exact ih hRest

private theorem foldl_oneHot_blend_mem_nodup {k : Nat} (active : Fin k)
    (anchors : Fin k → Scalar) (xs : List (Fin k))
    (hMem : active ∈ xs) (hNodup : xs.Nodup) :
    xs.foldl (fun acc i => acc + Int.ofNat (oneHotFn active i) * anchors i) 0 =
      Int.ofNat SIMPLEX_SCALE * anchors active := by
  induction xs with
  | nil => cases hMem
  | cons x rest ih =>
    have hPair := List.nodup_cons.mp hNodup
    rw [List.foldl_cons, Int.zero_add]
    by_cases hEq : x = active
    · subst hEq
      have hVal : oneHotFn x x = SIMPLEX_SCALE := by simp [oneHotFn]
      rw [hVal, foldl_int_add_shift, foldl_oneHot_blend_zero x anchors rest hPair.1, Int.add_zero]
    · have hBeq : (x == active) = false := by
        cases h : (x == active)
        · rfl
        · exact absurd (beq_iff_eq.mp h) hEq
      have hVal : oneHotFn active x = 0 := by simp [oneHotFn, hBeq]
      have hZero : Int.ofNat 0 * anchors x = 0 := Int.zero_mul (anchors x)
      rw [hVal, hZero]
      cases hMem with
      | head => exact absurd rfl hEq
      | tail _ hInRest => exact ih hInRest hPair.2

/-- Theorem 3.3 (Exact Anchor Reproduction Law):
    At any hand-drawn anchor pose `active` (e.g., front/left/right/up/down head views
    on `SphereRigMatter`), evaluating `blendScalars (oneHotSimplex active) anchors`
    reproduces `anchors active` **100% bit-identically** with zero blending blur! -/
theorem anchor_reproduction_exact {k : Nat} (active : Fin k) (anchors : Fin k → Scalar) :
    blendScalars (oneHotSimplex active) anchors = anchors active := by
  unfold blendScalars oneHotSimplex
  dsimp only
  rw [foldl_oneHot_blend_mem_nodup active anchors (allFins k)
        (mem_allFins active) (nodup_allFins k)]
  have hNe : (Int.ofNat SIMPLEX_SCALE) ≠ 0 := by decide
  rw [Int.mul_comm]
  exact Int.mul_ediv_cancel (anchors active) hNe

/-- Type-safe BlendDomain preventing linear vertex blending across heteromorphic topologies. -/
inductive BlendDomain (k : Nat) where
  | isomorphic    (weights : SimplexWeights k)
  | heteromorphic (active  : Fin k)

def BlendDomain.toSimplex {k : Nat} : BlendDomain k → SimplexWeights k
  | .isomorphic sw   => sw
  | .heteromorphic a => oneHotSimplex a

/-! ### 3. Concrete Lawful Matter Modules & Lenses -/

/-- 3A. Reference 3D Sphere Head Rig (`SphereRigMatter`):
    Control line projects `(yaw, pitch)`; orthogonal `roll` and key poses remain preserved. -/
structure SphereRigMatter (k : Nat) where
  yaw         : Scalar
  pitch       : Scalar
  roll        : Scalar          -- Unprojected orthogonal DOF preserved by Lens!
  anchorCount : Nat
  blendMode   : BlendDomain k

def sphereLens (k : Nat) : LawfulLens (SphereRigMatter k) (Scalar × Scalar) where
  get m := (m.yaw, m.pitch)
  put m vp := { m with yaw := vp.1, pitch := vp.2 }
  getPut m := by cases m; rfl
  putGet m vp := by cases vp; rfl
  putPut m v1 v2 := by cases m; rfl

/-- 3B. Reference Skeleton Rig (`SkeletonMatter`) with mutually exclusive bone variants `Fin n`:
    Supports dragging joint angles while preserving bone lengths, radii, and bend signs. -/
structure SkeletonMatter (numVariants : Nat) where
  activeVariant : Fin numVariants
  jointAngles   : List Scalar
  boneRadii     : List Scalar
  bendSigns     : List Bool

def skeletonAnglesLens (n : Nat) : LawfulLens (SkeletonMatter n) (List Scalar) where
  get m := m.jointAngles
  put m angles := { m with jointAngles := angles }
  getPut m := by cases m; rfl
  putGet m angles := rfl
  putPut m a1 a2 := by cases m; rfl

def skeletonVariantLens (n : Nat) : LawfulLens (SkeletonMatter n) (Fin n) where
  get m := m.activeVariant
  put m v := { m with activeVariant := v }
  getPut m := by cases m; rfl
  putGet m v := rfl
  putPut m v1 v2 := by cases m; rfl

/-- 3C. 3D Stage & Depth-of-Field Reference (`Stage3DMatter`):
    Guides pure-2D layers with 3D perspective homography & focus depth while keeping
    core Axiom 1/2 purely 2D. -/
structure Stage3DMatter where
  camX      : Scalar
  camY      : Scalar
  camZ      : Scalar
  camYaw    : Scalar
  camPitch  : Scalar
  focusDist : Nat
  zNear     : Nat

def stage3DCamPosLens : LawfulLens Stage3DMatter (Scalar × Scalar × Scalar) where
  get m := (m.camX, m.camY, m.camZ)
  put m p := { m with camX := p.1, camY := p.2.1, camZ := p.2.2 }
  getPut m := by cases m; rfl
  putGet m p := by cases p with | mk x yz => cases yz; rfl
  putPut m p1 p2 := by cases m; rfl

/-- Near-plane projective guard: when a 2D planar layer lies strictly in front of the
    camera near plane (`layerZ > zNear`), its perspective-projected rational weight
    remains strictly positive (`PosWeight`), preserving rational Bézier closure! -/
def projectPositiveWeight (wOrig : PosWeight) (layerZ zNear : Nat)
    (_hFront : zNear < layerZ) : PosWeight :=
  { posVal := wOrig.toNat * (layerZ - zNear) - 1 }

theorem projectPositiveWeight_exact (wOrig : PosWeight) (layerZ zNear : Nat)
    (hFront : zNear < layerZ) :
    (projectPositiveWeight wOrig layerZ zNear hFront).toNat =
      wOrig.toNat * (layerZ - zNear) ∧
    (projectPositiveWeight wOrig layerZ zNear hFront).toNat > 0 := by
  have hDiffPos : 0 < layerZ - zNear := Nat.sub_pos_of_lt hFront
  have hWPos : 0 < wOrig.toNat := wOrig.always_pos
  have hProdPos : 0 < wOrig.toNat * (layerZ - zNear) := Nat.mul_pos hWPos hDiffPos
  have hEq : (projectPositiveWeight wOrig layerZ zNear hFront).toNat =
      wOrig.toNat * (layerZ - zNear) := by
    exact Nat.sub_add_cancel hProdPos
  exact ⟨hEq, hEq ▸ hProdPos⟩

/-- 3D. Multiverse Action Timelines (`TimelineMatter` / `ActionTimeline`),
    First-Class `FrameSelector` Lines & 3D Sphere Dual-Selector Fusion:
    Every animation timeline — including the Main Timeline (simply the default global
    action) — is a branch from the shared Frame-0 rest universe (`W_0`). A `FrameSelector`
    is a first-class 2D control line (`LawfulLens`) selecting `(frameTick, weight)` on an
    `ActionTimeline` directly, without dummy proxy bones. Combining orthogonal Horizontal
    and Vertical `FrameSelector` lines with `SphereRigMatter` fuses a 180° free head turn
    via weighted relative-delta superposition plus optional diagonal corrective anchors. -/
structure TimelineMatter where
  cursorTick : Nat
  duration   : Nat
  looping    : Bool

def timelineScrubLens : LawfulLens TimelineMatter Nat where
  get m := m.cursorTick
  put m t := { m with cursorTick := t }
  getPut m := by cases m; rfl
  putGet m t := rfl
  putPut m t1 t2 := by cases m; rfl

abbrev TimelineId := Nat

/-- A multiverse timeline branch originating from Frame 0 (`parentOrigin = none`) or
    forking from `(parentId, forkTick)`. The Main Timeline is simply the default global
    `ActionTimeline` (`isMainDefault = true`). -/
structure ActionTimeline where
  id            : TimelineId
  parentOrigin  : Option (TimelineId × Nat)
  isMainDefault : Bool
  duration      : Nat
  looping       : Bool
  topoEpoch     : Epoch
  deriving DecidableEq, Repr

/-- Sampled frame and explicit fixed-point weight (`0..SIMPLEX_SCALE`) on an `ActionTimeline`. -/
structure FrameSelection where
  targetTimeline : TimelineId
  frameTick      : Nat
  weight         : Nat
  deriving DecidableEq, Repr

/-- First-class 2D control line (`Visualizable` + `LawfulLens`) directly selecting both
    the sampled frame and blend weight of a target `ActionTimeline` — eliminating dummy
    UI proxy bones. -/
structure FrameSelector where
  targetTimeline : TimelineId
  frameTick      : Nat
  weight         : Nat
  minTick        : Nat
  maxTick        : Nat
  deriving DecidableEq, Repr

def frameSelectorLens : LawfulLens FrameSelector (Nat × Nat) where
  get s := (s.frameTick, s.weight)
  put s fw := { s with frameTick := fw.1, weight := fw.2 }
  getPut s := by cases s; rfl
  putGet s fw := by cases fw; rfl
  putPut s fw1 fw2 := by cases s; rfl

/-- Weighted relative-delta superposition of a single parallel `ActionTimeline` branch
    over the Frame-0 rest value `restVal`. -/
def evalWeightedDelta (restVal delta : Scalar) (weight : Nat) : Scalar :=
  restVal + (Int.ofNat weight * delta) / Int.ofNat SIMPLEX_SCALE

/-- Theorem 3.5 (Zero-Weight Branch Invariance):
    An inactive multiverse action branch (`weight = 0`) leaves the Frame-0 rest pose
    bit-identically untouched. -/
theorem evalWeightedDelta_zero_weight (restVal delta : Scalar) :
    evalWeightedDelta restVal delta 0 = restVal := by
  unfold evalWeightedDelta
  have hMul : Int.ofNat 0 * delta = 0 := Int.zero_mul delta
  have hDiv : (0 : Int) / Int.ofNat SIMPLEX_SCALE = 0 := by decide
  rw [hMul, hDiv, Int.add_zero]

/-- Theorem 3.6 (Full-Weight Action Exactness):
    At full weight (`SIMPLEX_SCALE = 1000`, e.g., the Main Timeline bound to the global
    clock or a solo action), evaluating `evalWeightedDelta` reproduces `restVal + delta`
    100% bit-identically. -/
theorem evalWeightedDelta_full_weight (restVal delta : Scalar) :
    evalWeightedDelta restVal delta SIMPLEX_SCALE = restVal + delta := by
  unfold evalWeightedDelta
  have hNe : (Int.ofNat SIMPLEX_SCALE) ≠ 0 := by decide
  rw [Int.mul_comm, Int.mul_ediv_cancel delta hNe]

/-- 3D Sphere Dual-Selector Fusion for 180° Free Head Turn:
    Combines a Horizontal selector `(deltaH, wH)` (Left↔Right action), a Vertical selector
    `(deltaV, wV)` (Down↔Up action), and an optional spherical diagonal corrective anchor
    `(deltaCorr, wCorr)` relative to the shared Frame-0 rest value `restVal`. -/
def evalSphereDualSelector (restVal deltaH : Scalar) (wH : Nat)
    (deltaV : Scalar) (wV : Nat) (deltaCorr : Scalar) (wCorr : Nat) : Scalar :=
  restVal +
    (Int.ofNat wH * deltaH) / Int.ofNat SIMPLEX_SCALE +
    (Int.ofNat wV * deltaV) / Int.ofNat SIMPLEX_SCALE +
    (Int.ofNat wCorr * deltaCorr) / Int.ofNat SIMPLEX_SCALE

/-- Theorem 3.7 (3D Sphere Dual-Selector Rest & Principal-Axis Exact Reproduction):
    (1) At rest (`wH = wV = wCorr = 0`), Frame 0 `restVal` is bit-identically reproduced;
    (2) Along the pure horizontal equator (`wH = 1000, wV = 0, wCorr = 0`), the artist's
        Left↔Right action pose `restVal + deltaH` is 100% bit-identically reproduced;
    (3) Along the pure vertical meridian (`wH = 0, wV = 1000, wCorr = 0`), the artist's
        Down↔Up action pose `restVal + deltaV` is 100% bit-identically reproduced. -/
theorem sphereDualSelector_axis_exact (restVal deltaH deltaV deltaCorr : Scalar) :
    evalSphereDualSelector restVal deltaH 0 deltaV 0 deltaCorr 0 = restVal ∧
    evalSphereDualSelector restVal deltaH SIMPLEX_SCALE deltaV 0 deltaCorr 0 = restVal + deltaH ∧
    evalSphereDualSelector restVal deltaH 0 deltaV SIMPLEX_SCALE deltaCorr 0 = restVal + deltaV := by
  have hNe : (Int.ofNat SIMPLEX_SCALE) ≠ 0 := by decide
  have hDiv0 : (0 : Int) / Int.ofNat SIMPLEX_SCALE = 0 := by decide
  have hZH : Int.ofNat 0 * deltaH = 0 := Int.zero_mul deltaH
  have hZV : Int.ofNat 0 * deltaV = 0 := Int.zero_mul deltaV
  have hZC : Int.ofNat 0 * deltaCorr = 0 := Int.zero_mul deltaCorr
  refine ⟨?_, ?_, ?_⟩
  · unfold evalSphereDualSelector
    rw [hZH, hZV, hZC, hDiv0, Int.add_zero, Int.add_zero, Int.add_zero]
  · unfold evalSphereDualSelector
    rw [Int.mul_comm (Int.ofNat SIMPLEX_SCALE) deltaH, Int.mul_ediv_cancel deltaH hNe,
        hZV, hZC, hDiv0, Int.add_zero, Int.add_zero]
  · unfold evalSphereDualSelector
    rw [hZH, Int.mul_comm (Int.ofNat SIMPLEX_SCALE) deltaV, Int.mul_ediv_cancel deltaV hNe,
        hZC, hDiv0, Int.add_zero, Int.add_zero]

/-- Theorem 3.8 (Order-Independent Dual-Selector Superposition):
    Fusing Horizontal then Vertical selectors yields the exact same result as fusing
    Vertical then Horizontal selectors (commutativity of multiverse delta superposition). -/
theorem sphereDualSelector_commute (restVal deltaH : Scalar) (wH : Nat)
    (deltaV : Scalar) (wV : Nat) (deltaCorr : Scalar) (wCorr : Nat) :
    evalSphereDualSelector restVal deltaH wH deltaV wV deltaCorr wCorr =
    evalSphereDualSelector restVal deltaV wV deltaH wH deltaCorr wCorr := by
  unfold evalSphereDualSelector
  rw [Int.add_right_comm restVal]

/-! ### 4. `WarpDAG` Acyclicity (Single-Pass Deterministic SVF ODE Evaluation) -/

structure WarpEdge where
  driver : MatterId
  target : MatterId
  deriving DecidableEq, Repr

/-- A `WarpDAG` is strictly acyclic if every directed dependency strictly increases rank. -/
def WarpDagAcyclic (edges : List WarpEdge) (rank : MatterId → Nat) : Prop :=
  ∀ e, e ∈ edges → rank e.driver < rank e.target

/-- Theorem 3.4: No 2-cycle can exist in an acyclic `WarpDAG` (no oscillation/divergence). -/
theorem warpDag_no_2cycle (edges : List WarpEdge) (rank : MatterId → Nat)
    (hDag : WarpDagAcyclic edges rank) (a b : MatterId) :
    ¬ ({ driver := a, target := b } ∈ edges ∧ { driver := b, target := a } ∈ edges) := by
  intro ⟨hab, hba⟩
  exact Nat.lt_asymm (hDag _ hab) (hDag _ hba)

/-! ### 5. Rigid `SO(3)` Carrier + Covariant Artistic Residual Fusion (RFC-003 §2.3.1)

Constructive, zero-`Classical.choice`, zero-Mathlib proof over any decidable ordered
field with `sin`/`cos` satisfying the Pythagorean identity and values at `0`.
Right-handed y-up convention matches `crates/mo2d-core/src/matter_lens.rs` (`rot_xy_ortho`). -/

class TrigOrderedField (F : Type) where
  zero : F
  one : F
  add : F → F → F
  neg : F → F
  mul : F → F → F
  inv : F → F
  le : F → F → Prop
  sin : F → F
  cos : F → F
  decEq : DecidableEq F
  add_assoc : ∀ a b c, add (add a b) c = add a (add b c)
  add_comm : ∀ a b, add a b = add b a
  zero_add : ∀ a, add zero a = a
  add_neg_cancel : ∀ a, add a (neg a) = zero
  mul_assoc : ∀ a b c, mul (mul a b) c = mul a (mul b c)
  mul_comm : ∀ a b, mul a b = mul b a
  one_mul : ∀ a, mul one a = a
  left_distrib : ∀ a b c, mul a (add b c) = add (mul a b) (mul a c)
  mul_inv_cancel : ∀ a, a ≠ zero → mul a (inv a) = one
  le_refl : ∀ a, le a a
  le_trans : ∀ a b c, le a b → le b c → le a c
  le_total : ∀ a b, le a b ∨ le b a
  add_le_add_right : ∀ a b c, le a b → le (add a c) (add b c)
  mul_nonneg : ∀ a b, le zero a → le zero b → le zero (mul a b)
  sin_zero : sin zero = zero
  cos_zero : cos zero = one
  sin_sq_add_cos_sq : ∀ θ, add (mul (sin θ) (sin θ)) (mul (cos θ) (cos θ)) = one

section CarrierFusion

variable {F : Type} [TrigOrderedField F]

local notation "𝟘" => TrigOrderedField.zero (F := F)
local notation "𝟙" => TrigOrderedField.one (F := F)
local infixl:65 " ⊞ " => TrigOrderedField.add
local prefix:75 "⊖" => TrigOrderedField.neg
local infixl:70 " ⊠ " => TrigOrderedField.mul
abbrev fsub (a b : F) : F := TrigOrderedField.add a (TrigOrderedField.neg b)
abbrev fdiv (a b : F) : F := TrigOrderedField.mul a (TrigOrderedField.inv b)
local infixl:65 " ⊟ " => fsub
local infixl:70 " ⊘ " => fdiv
local infix:50 " ≼ " => TrigOrderedField.le
local notation "fsin(" θ ")" => TrigOrderedField.sin θ
local notation "fcos(" θ ")" => TrigOrderedField.cos θ

private abbrev f_add_assoc := @TrigOrderedField.add_assoc F _
private abbrev f_add_comm := @TrigOrderedField.add_comm F _
private abbrev f_zero_add := @TrigOrderedField.zero_add F _
private abbrev f_add_neg_cancel := @TrigOrderedField.add_neg_cancel F _
private abbrev f_mul_assoc := @TrigOrderedField.mul_assoc F _
private abbrev f_mul_comm := @TrigOrderedField.mul_comm F _
private abbrev f_one_mul := @TrigOrderedField.one_mul F _
private abbrev f_left_distrib := @TrigOrderedField.left_distrib F _
private abbrev f_mul_inv_cancel := @TrigOrderedField.mul_inv_cancel F _
private abbrev f_le_refl := @TrigOrderedField.le_refl F _
private abbrev f_le_trans := @TrigOrderedField.le_trans F _
private abbrev f_le_total := @TrigOrderedField.le_total F _
private abbrev f_add_le_add_right := @TrigOrderedField.add_le_add_right F _
private abbrev f_mul_nonneg := @TrigOrderedField.mul_nonneg F _
private abbrev f_sin_zero := @TrigOrderedField.sin_zero F _
private abbrev f_cos_zero := @TrigOrderedField.cos_zero F _
private abbrev f_pyth := @TrigOrderedField.sin_sq_add_cos_sq F _

private theorem f_add_zero (a : F) : a ⊞ 𝟘 = a := by rw [f_add_comm, f_zero_add]
private theorem f_neg_add_cancel (a : F) : (⊖a) ⊞ a = 𝟘 := by rw [f_add_comm, f_add_neg_cancel]
private theorem f_mul_one (a : F) : a ⊠ 𝟙 = a := by rw [f_mul_comm, f_one_mul]
private theorem f_right_distrib (a b c : F) : (a ⊞ b) ⊠ c = (a ⊠ c) ⊞ (b ⊠ c) := by
  rw [f_mul_comm, f_left_distrib, f_mul_comm c a, f_mul_comm c b]
private theorem f_add_left_cancel {a b c : F} (h : a ⊞ b = a ⊞ c) : b = c := by
  have h' := congrArg (fun x => (⊖a) ⊞ x) h
  simpa [← f_add_assoc, f_neg_add_cancel, f_zero_add] using h'
private theorem f_mul_zero (a : F) : a ⊠ 𝟘 = 𝟘 := by
  apply f_add_left_cancel (a := a ⊠ 𝟘)
  rw [← f_left_distrib, f_add_zero, f_add_zero]
private theorem f_zero_mul (a : F) : 𝟘 ⊠ a = 𝟘 := by rw [f_mul_comm, f_mul_zero]
private theorem f_neg_zero : (⊖𝟘) = 𝟘 := by
  have h := f_neg_add_cancel (F := F) 𝟘; rwa [f_add_zero] at h
private theorem f_mul_neg (a b : F) : a ⊠ (⊖b) = ⊖(a ⊠ b) := by
  apply f_add_left_cancel (a := a ⊠ b)
  rw [← f_left_distrib, f_add_neg_cancel, f_mul_zero, f_add_neg_cancel]
private theorem f_neg_mul (a b : F) : (⊖a) ⊠ b = ⊖(a ⊠ b) := by
  rw [f_mul_comm, f_mul_neg, f_mul_comm]
private theorem f_neg_neg (a : F) : ⊖(⊖a) = a := by
  apply f_add_left_cancel (a := ⊖a)
  rw [f_add_neg_cancel, f_neg_add_cancel]
private theorem f_neg_add (a b : F) : ⊖(a ⊞ b) = (⊖a) ⊞ (⊖b) := by
  symm; apply f_add_left_cancel (a := a ⊞ b); rw [f_add_neg_cancel]
  calc (a ⊞ b) ⊞ ((⊖a) ⊞ (⊖b))
      = (a ⊞ (⊖a)) ⊞ (b ⊞ (⊖b)) := by
          rw [f_add_assoc, ← f_add_assoc b (⊖a) (⊖b), f_add_comm b (⊖a),
              f_add_assoc (⊖a) b (⊖b), ← f_add_assoc]
    _ = 𝟘 := by rw [f_add_neg_cancel, f_add_neg_cancel, f_add_zero]
private theorem f_sub_self (a : F) : a ⊟ a = 𝟘 := f_add_neg_cancel a
private theorem f_add_sub_cancel (a b : F) : (a ⊞ b) ⊟ b = a := by
  change (a ⊞ b) ⊞ (⊖b) = a; rw [f_add_assoc, f_add_neg_cancel, f_add_zero]
private theorem f_sub_add_cancel (a b : F) : (a ⊟ b) ⊞ b = a := by
  change (a ⊞ (⊖b)) ⊞ b = a; rw [f_add_assoc, f_neg_add_cancel, f_add_zero]
private theorem f_mul_sub (a b c : F) : a ⊠ (b ⊟ c) = (a ⊠ b) ⊟ (a ⊠ c) := by
  change a ⊠ (b ⊞ (⊖c)) = (a ⊠ b) ⊞ (⊖(a ⊠ c)); rw [f_left_distrib, f_mul_neg]
private theorem f_sub_mul (a b c : F) : (a ⊟ b) ⊠ c = (a ⊠ c) ⊟ (b ⊠ c) := by
  change (a ⊞ (⊖b)) ⊠ c = (a ⊠ c) ⊞ (⊖(b ⊠ c)); rw [f_right_distrib, f_neg_mul]
private theorem f_neg_mul_neg (a b : F) : (⊖a) ⊠ (⊖b) = a ⊠ b := by
  rw [f_neg_mul, f_mul_neg, f_neg_neg]
private theorem f_add_left_comm (a b c : F) : a ⊞ (b ⊞ c) = b ⊞ (a ⊞ c) := by
  rw [← f_add_assoc, f_add_comm a b, f_add_assoc]
private theorem f_add_right_comm (a b c : F) : (a ⊞ b) ⊞ c = (a ⊞ c) ⊞ b := by
  rw [f_add_assoc, f_add_comm b c, ← f_add_assoc]
private theorem f_add4_comm (a b c d : F) : (a ⊞ b) ⊞ (c ⊞ d) = (a ⊞ c) ⊞ (b ⊞ d) := by
  rw [f_add_assoc, f_add_left_comm b c d, ← f_add_assoc]
private theorem f_mul_div_cancel (a b : F) (hb : b ≠ 𝟘) : (a ⊠ b) ⊘ b = a := by
  change (a ⊠ b) ⊠ TrigOrderedField.inv b = a
  rw [f_mul_assoc, f_mul_inv_cancel b hb, f_mul_one]
private theorem f_mul_sq_comm (a b : F) : (a ⊠ b) ⊠ (a ⊠ b) = (a ⊠ a) ⊠ (b ⊠ b) := by
  rw [f_mul_assoc, ← f_mul_assoc b a b, f_mul_comm b a, f_mul_assoc a b b, ← f_mul_assoc]
private theorem f_mul_cross_comm (a b c d : F) : (a ⊠ b) ⊠ (c ⊠ d) = (a ⊠ c) ⊠ (b ⊠ d) := by
  rw [f_mul_assoc, ← f_mul_assoc b c d, f_mul_comm b c, f_mul_assoc c b d, ← f_mul_assoc]
private theorem f_add_le_add_left (a b c : F) (h : a ≼ b) : (c ⊞ a) ≼ (c ⊞ b) := by
  rw [f_add_comm c a, f_add_comm c b]; exact f_add_le_add_right a b c h
private theorem f_add_le_add {a b c d : F} (h1 : a ≼ b) (h2 : c ≼ d) : (a ⊞ c) ≼ (b ⊞ d) :=
  f_le_trans _ _ _ (f_add_le_add_right a b c h1) (f_add_le_add_left c d b h2)
private theorem f_sq_nonneg (a : F) : 𝟘 ≼ (a ⊠ a) := by
  rcases f_le_total 𝟘 a with h | h
  · exact f_mul_nonneg a a h h
  · have hn : 𝟘 ≼ (⊖a) := by
      have h' := f_add_le_add_right a 𝟘 (⊖a) h
      rwa [f_add_neg_cancel, f_zero_add] at h'
    have h' := f_mul_nonneg (⊖a) (⊖a) hn hn
    rwa [f_neg_mul_neg] at h'
private theorem f_one_nonneg : 𝟘 ≼ 𝟙 := by
  have h := f_sq_nonneg (F := F) 𝟙; rwa [f_one_mul] at h
private theorem f_two_nonneg : 𝟘 ≼ (𝟙 ⊞ 𝟙) := by
  have h := f_add_le_add (f_one_nonneg (F := F)) (f_one_nonneg (F := F)); rwa [f_add_zero] at h
private theorem f_mul_le_mul_left_nonneg {k a b : F} (hk : 𝟘 ≼ k) (hab : a ≼ b) :
    (k ⊠ a) ≼ (k ⊠ b) := by
  have hdiff : 𝟘 ≼ (b ⊟ a) := by
    have h := f_add_le_add_right a b (⊖a) hab; rwa [f_add_neg_cancel] at h
  have hstep := f_add_le_add_right 𝟘 (k ⊠ (b ⊟ a)) (k ⊠ a) (f_mul_nonneg k (b ⊟ a) hk hdiff)
  rwa [f_zero_add, f_mul_sub, f_sub_add_cancel] at hstep
private theorem f_cos_sq_le_one (θ : F) : (fcos(θ) ⊠ fcos(θ)) ≼ 𝟙 := by
  have h := f_add_le_add_right 𝟘 (fsin(θ) ⊠ fsin(θ)) (fcos(θ) ⊠ fcos(θ)) (f_sq_nonneg fsin(θ))
  rw [f_zero_add, f_add_comm (fsin(θ) ⊠ fsin(θ)) (fcos(θ) ⊠ fcos(θ))] at h
  rwa [f_add_comm (fcos(θ) ⊠ fcos(θ)) (fsin(θ) ⊠ fsin(θ)), f_pyth] at h
private theorem f_mul_le_self_of_le_one {a w : F} (ha : 𝟘 ≼ a) (hw : w ≼ 𝟙) : (w ⊠ a) ≼ a := by
  have hdiff : 𝟘 ≼ (𝟙 ⊟ w) := by
    have h := f_add_le_add_right w 𝟙 (⊖w) hw; rwa [f_add_neg_cancel] at h
  have hstep := f_add_le_add_right 𝟘 ((𝟙 ⊟ w) ⊠ a) (w ⊠ a) (f_mul_nonneg (𝟙 ⊟ w) a hdiff ha)
  rwa [f_zero_add, f_sub_mul, f_one_mul, f_sub_add_cancel] at hstep
private theorem f_add_sq_le_two_sq_add (a b : F) :
    (a ⊞ b) ⊠ (a ⊞ b) ≼ (𝟙 ⊞ 𝟙) ⊠ ((a ⊠ a) ⊞ (b ⊠ b)) := by
  have hstep := f_add_le_add_left 𝟘 ((a ⊟ b) ⊠ (a ⊟ b)) ((a ⊞ b) ⊠ (a ⊞ b)) (f_sq_nonneg (a ⊟ b))
  rw [f_add_zero] at hstep
  have hid : ((a ⊞ b) ⊠ (a ⊞ b)) ⊞ ((a ⊟ b) ⊠ (a ⊟ b)) = (𝟙 ⊞ 𝟙) ⊠ ((a ⊠ a) ⊞ (b ⊠ b)) := by
    have h1 : (a ⊞ b) ⊠ (a ⊞ b) = ((a ⊠ a) ⊞ (b ⊠ b)) ⊞ ((a ⊠ b) ⊞ (a ⊠ b)) := by
      rw [f_left_distrib, f_right_distrib, f_right_distrib, f_mul_comm b a,
          f_add4_comm, f_add_comm (a ⊠ b) (b ⊠ b), f_add4_comm]
    have h2 : (a ⊟ b) ⊠ (a ⊟ b) = ((a ⊠ a) ⊞ (b ⊠ b)) ⊞ (⊖((a ⊠ b) ⊞ (a ⊠ b))) := by
      rw [f_mul_sub, f_sub_mul, f_sub_mul, f_mul_comm b a, f_neg_add]
      change ((a ⊠ a) ⊞ ⊖(a ⊠ b)) ⊞ (⊖((a ⊠ b) ⊞ ⊖(b ⊠ b))) =
        ((a ⊠ a) ⊞ (b ⊠ b)) ⊞ (⊖(a ⊠ b) ⊞ ⊖(a ⊠ b))
      rw [f_neg_add, f_neg_neg, f_add4_comm, f_add_comm (⊖(a ⊠ b)) (b ⊠ b), f_add4_comm]
    rw [h1, h2, f_add4_comm, f_add_neg_cancel, f_add_zero, f_right_distrib, f_one_mul]
  rwa [hid] at hstep

structure FVec2 (F : Type) where
  x : F
  y : F

structure FVec3 (F : Type) where
  x : F
  y : F
  z : F

def fadd2 (u v : FVec2 F) : FVec2 F := ⟨u.x ⊞ v.x, u.y ⊞ v.y⟩
def fsub2 (u v : FVec2 F) : FVec2 F := ⟨u.x ⊟ v.x, u.y ⊟ v.y⟩
def fzero2 : FVec2 F := ⟨𝟘, 𝟘⟩
def fnormSq2 (v : FVec2 F) : F := (v.x ⊠ v.x) ⊞ (v.y ⊠ v.y)
def fdistSq2 (u v : FVec2 F) : F := fnormSq2 (fsub2 u v)
def fnormSq3 (p : FVec3 F) : F := ((p.x ⊠ p.x) ⊞ (p.y ⊠ p.y)) ⊞ (p.z ⊠ p.z)
def projOrthoF (p : FVec3 F) : FVec2 F := ⟨p.x, p.y⟩

def rotYF (α : F) (p : FVec3 F) : FVec3 F :=
  ⟨(fcos(α) ⊠ p.x) ⊞ (fsin(α) ⊠ p.z), p.y, (⊖(fsin(α) ⊠ p.x)) ⊞ (fcos(α) ⊠ p.z)⟩

def rotXF (β : F) (p : FVec3 F) : FVec3 F :=
  ⟨p.x, (fcos(β) ⊠ p.y) ⊟ (fsin(β) ⊠ p.z), (fsin(β) ⊠ p.y) ⊞ (fcos(β) ⊠ p.z)⟩

def rotXYF (α β : F) (p : FVec3 F) : FVec3 F := rotXF β (rotYF α p)

theorem rotYF_zero (p : FVec3 F) : rotYF 𝟘 p = p := by
  cases p; simp [rotYF, f_sin_zero, f_cos_zero, f_one_mul, f_zero_mul, f_add_zero, f_zero_add, f_neg_zero]

theorem rotXF_zero (p : FVec3 F) : rotXF 𝟘 p = p := by
  cases p; simp [rotXF, fsub, f_sin_zero, f_cos_zero, f_one_mul, f_zero_mul, f_add_zero, f_zero_add, f_neg_zero]

theorem rotXYF_zero_beta (α : F) (p : FVec3 F) : rotXYF α 𝟘 p = rotYF α p := rotXF_zero _
theorem rotXYF_zero_alpha (β : F) (p : FVec3 F) : rotXYF 𝟘 β p = rotXF β p := by
  simp [rotXYF, rotYF_zero]

private theorem rot2F_norm_sq (θ a b : F) :
    (((fcos(θ) ⊠ a) ⊞ (fsin(θ) ⊠ b)) ⊠ ((fcos(θ) ⊠ a) ⊞ (fsin(θ) ⊠ b))) ⊞
    (((⊖(fsin(θ) ⊠ a)) ⊞ (fcos(θ) ⊠ b)) ⊠ ((⊖(fsin(θ) ⊠ a)) ⊞ (fcos(θ) ⊠ b)))
    = (a ⊠ a) ⊞ (b ⊠ b) := by
  have h1 :
      ((fcos(θ) ⊠ a) ⊞ (fsin(θ) ⊠ b)) ⊠ ((fcos(θ) ⊠ a) ⊞ (fsin(θ) ⊠ b)) =
      (((fcos(θ) ⊠ fcos(θ)) ⊠ (a ⊠ a)) ⊞ ((fsin(θ) ⊠ fsin(θ)) ⊠ (b ⊠ b))) ⊞
      (((fcos(θ) ⊠ fsin(θ)) ⊠ (a ⊠ b)) ⊞ ((fcos(θ) ⊠ fsin(θ)) ⊠ (a ⊠ b))) := by
    rw [f_left_distrib, f_right_distrib, f_right_distrib,
        f_mul_sq_comm fcos(θ) a, f_mul_sq_comm fsin(θ) b,
        f_mul_cross_comm fcos(θ) a fsin(θ) b,
        f_mul_comm (fsin(θ) ⊠ b) (fcos(θ) ⊠ a),
        f_mul_cross_comm fcos(θ) a fsin(θ) b,
        f_add4_comm,
        f_add_comm ((fcos(θ) ⊠ fsin(θ)) ⊠ (a ⊠ b)) ((fsin(θ) ⊠ fsin(θ)) ⊠ (b ⊠ b)),
        f_add4_comm]
  have h2 :
      ((⊖(fsin(θ) ⊠ a)) ⊞ (fcos(θ) ⊠ b)) ⊠ ((⊖(fsin(θ) ⊠ a)) ⊞ (fcos(θ) ⊠ b)) =
      (((fsin(θ) ⊠ fsin(θ)) ⊠ (a ⊠ a)) ⊞ ((fcos(θ) ⊠ fcos(θ)) ⊠ (b ⊠ b))) ⊞
      (⊖(((fcos(θ) ⊠ fsin(θ)) ⊠ (a ⊠ b)) ⊞ ((fcos(θ) ⊠ fsin(θ)) ⊠ (a ⊠ b)))) := by
    rw [f_left_distrib, f_right_distrib, f_right_distrib, f_neg_mul_neg, f_neg_mul, f_mul_neg,
        f_neg_add, f_mul_sq_comm fsin(θ) a, f_mul_sq_comm fcos(θ) b]
    have t3 : (fsin(θ) ⊠ a) ⊠ (fcos(θ) ⊠ b) = (fcos(θ) ⊠ fsin(θ)) ⊠ (a ⊠ b) := by
      rw [f_mul_cross_comm fsin(θ) a fcos(θ) b, f_mul_comm fsin(θ) fcos(θ)]
    have t4 : (fcos(θ) ⊠ b) ⊠ (fsin(θ) ⊠ a) = (fcos(θ) ⊠ fsin(θ)) ⊠ (a ⊠ b) := by
      rw [f_mul_comm (fcos(θ) ⊠ b) (fsin(θ) ⊠ a), t3]
    rw [t3, t4, f_add4_comm,
        f_add_comm (⊖((fcos(θ) ⊠ fsin(θ)) ⊠ (a ⊠ b))) ((fcos(θ) ⊠ fcos(θ)) ⊠ (b ⊠ b)),
        f_add4_comm]
  rw [h1, h2, f_add4_comm, f_add_neg_cancel, f_add_zero, f_add4_comm,
      ← f_right_distrib, ← f_right_distrib,
      f_add_comm (fcos(θ) ⊠ fcos(θ)) (fsin(θ) ⊠ fsin(θ)), f_pyth, f_one_mul, f_one_mul]

/-- Theorem 5.1: Composite turntable rotation `rotXYF` is an exact 3D Euclidean isometry. -/
theorem rotXYF_isometry (α β : F) (p : FVec3 F) : fnormSq3 (rotXYF α β p) = fnormSq3 p := by
  have hy : fnormSq3 (rotYF α p) = fnormSq3 p := by
    simp only [fnormSq3, rotYF]
    rw [f_add_right_comm, rot2F_norm_sq α p.x p.z, f_add_right_comm]
  have hx : ∀ q : FVec3 F, fnormSq3 (rotXF β q) = fnormSq3 q := by
    intro q
    simp only [fnormSq3, rotXF]
    rw [f_add_assoc]
    have hflip : ((fcos(β) ⊠ q.y) ⊟ (fsin(β) ⊠ q.z)) ⊠ ((fcos(β) ⊠ q.y) ⊟ (fsin(β) ⊠ q.z)) =
        ((fcos(β) ⊠ q.y) ⊞ (fsin(β) ⊠ (⊖q.z))) ⊠ ((fcos(β) ⊠ q.y) ⊞ (fsin(β) ⊠ (⊖q.z))) := by
      rw [f_mul_neg]
    have hswap : ((fsin(β) ⊠ q.y) ⊞ (fcos(β) ⊠ q.z)) ⊠ ((fsin(β) ⊠ q.y) ⊞ (fcos(β) ⊠ q.z)) =
        ((⊖(fsin(β) ⊠ q.y)) ⊞ (fcos(β) ⊠ (⊖q.z))) ⊠ ((⊖(fsin(β) ⊠ q.y)) ⊞ (fcos(β) ⊠ (⊖q.z))) := by
      have hneg : (⊖(fsin(β) ⊠ q.y)) ⊞ (fcos(β) ⊠ (⊖q.z)) = ⊖((fsin(β) ⊠ q.y) ⊞ (fcos(β) ⊠ q.z)) := by
        rw [f_mul_neg, f_neg_add]
      rw [hneg, f_neg_mul_neg]
    rw [hflip, hswap, rot2F_norm_sq β q.y (⊖q.z), f_neg_mul_neg, ← f_add_assoc]
  rw [rotXYF, hx, hy]

/-- Theorem 5.2: Closed-form 2-view orthographic depth recovery (`sin α ≠ 0`). -/
theorem dual_angle_lift_exact (p0 : FVec3 F) (α : F) (hsin : fsin(α) ≠ 𝟘) :
    ((projOrthoF (rotYF α p0)).x ⊟ (p0.x ⊠ fcos(α))) ⊘ fsin(α) = p0.z := by
  simp only [projOrthoF, rotYF]
  rw [f_mul_comm p0.x fcos(α), f_add_comm (fcos(α) ⊠ p0.x) (fsin(α) ⊠ p0.z),
      f_add_sub_cancel, f_mul_comm fsin(α) p0.z, f_mul_div_cancel p0.z fsin(α) hsin]

def lsNumH (x0 : F) : List (F × FVec2 F) → F
  | [] => 𝟘
  | (α, p) :: rest => (fsin(α) ⊠ (p.x ⊟ (x0 ⊠ fcos(α)))) ⊞ lsNumH x0 rest

def lsNumV (y0 : F) : List (F × FVec2 F) → F
  | [] => 𝟘
  | (β, p) :: rest => (⊖(fsin(β) ⊠ (p.y ⊟ (y0 ⊠ fcos(β))))) ⊞ lsNumV y0 rest

def lsDenH : List (F × FVec2 F) → F
  | [] => 𝟘
  | (α, _) :: rest => (fsin(α) ⊠ fsin(α)) ⊞ lsDenH rest

def lsDenV : List (F × FVec2 F) → F
  | [] => 𝟘
  | (β, _) :: rest => (fsin(β) ⊠ fsin(β)) ⊞ lsDenV rest

def lsNum (x0 y0 : F) (hS vS : List (F × FVec2 F)) : F := lsNumH x0 hS ⊞ lsNumV y0 vS
def lsDen (hS vS : List (F × FVec2 F)) : F := lsDenH hS ⊞ lsDenV vS

/-- Constructive closed-form depth estimator (uses `TrigOrderedField.decEq`, zero `Classical.choice`). -/
def estZ (x0 y0 zRef : F) (hS vS : List (F × FVec2 F)) : F :=
  letI := TrigOrderedField.decEq (F := F)
  if lsDen hS vS = 𝟘 then zRef else lsNum x0 y0 hS vS ⊘ lsDen hS vS

private theorem lsNumH_rigid (p0 : FVec3 F) (αs : List F) :
    lsNumH p0.x (αs.map (fun α => (α, projOrthoF (rotYF α p0)))) =
    p0.z ⊠ lsDenH (αs.map (fun α => (α, projOrthoF (rotYF α p0)))) := by
  induction αs with
  | nil => simp [lsNumH, lsDenH, f_mul_zero]
  | cons α rest ih =>
    rw [List.map_cons, lsNumH, lsDenH, ih, f_left_distrib p0.z]
    congr 1; simp only [projOrthoF, rotYF]
    rw [f_mul_comm p0.x fcos(α), f_add_comm (fcos(α) ⊠ p0.x) (fsin(α) ⊠ p0.z), f_add_sub_cancel,
        ← f_mul_assoc, f_mul_comm (fsin(α) ⊠ fsin(α)) p0.z]

private theorem lsNumV_rigid (p0 : FVec3 F) (βs : List F) :
    lsNumV p0.y (βs.map (fun β => (β, projOrthoF (rotXF β p0)))) =
    p0.z ⊠ lsDenV (βs.map (fun β => (β, projOrthoF (rotXF β p0)))) := by
  induction βs with
  | nil => simp [lsNumV, lsDenV, f_mul_zero]
  | cons β rest ih =>
    rw [List.map_cons, lsNumV, lsDenV, ih, f_left_distrib p0.z]
    congr 1; simp only [projOrthoF, rotXF]
    rw [f_mul_comm p0.y fcos(β)]
    have hsub : ((fcos(β) ⊠ p0.y) ⊟ (fsin(β) ⊠ p0.z)) ⊟ (fcos(β) ⊠ p0.y) = ⊖(fsin(β) ⊠ p0.z) := by
      change ((fcos(β) ⊠ p0.y) ⊞ ⊖(fsin(β) ⊠ p0.z)) ⊞ ⊖(fcos(β) ⊠ p0.y) = ⊖(fsin(β) ⊠ p0.z)
      rw [f_add_right_comm, f_add_neg_cancel, f_zero_add]
    rw [hsub, f_mul_neg, f_neg_neg, ← f_mul_assoc, f_mul_comm (fsin(β) ⊠ fsin(β)) p0.z]

/-- Theorem 5.3: Constructive exact least-squares depth recovery on rigid 3D projections. -/
theorem least_squares_depth_exact (p0 : FVec3 F) (zRef : F) (αs βs : List F)
    (hden : lsDen (αs.map (fun α => (α, projOrthoF (rotYF α p0))))
                  (βs.map (fun β => (β, projOrthoF (rotXF β p0)))) ≠ 𝟘) :
    estZ p0.x p0.y zRef
         (αs.map (fun α => (α, projOrthoF (rotYF α p0))))
         (βs.map (fun β => (β, projOrthoF (rotXF β p0)))) = p0.z := by
  letI := TrigOrderedField.decEq (F := F)
  unfold estZ
  rw [if_neg hden, lsNum, lsNumH_rigid, lsNumV_rigid, ← f_left_distrib, ← lsDen,
      f_mul_div_cancel p0.z _ hden]

def carrierF (x0 y0 zHat α β : F) : FVec2 F := projOrthoF (rotXYF α β ⟨x0, y0, zHat⟩)
def deltaHF (pH : F → FVec2 F) (x0 y0 zHat α : F) : FVec2 F := fsub2 (pH α) (carrierF x0 y0 zHat α 𝟘)
def deltaVF (pV : F → FVec2 F) (x0 y0 zHat β : F) : FVec2 F := fsub2 (pV β) (carrierF x0 y0 zHat 𝟘 β)
def transportHF (β : F) (v : FVec2 F) : FVec2 F := ⟨v.x, fcos(β) ⊠ v.y⟩
def transportVF (α : F) (v : FVec2 F) : FVec2 F := ⟨fcos(α) ⊠ v.x, v.y⟩

def fuseCarrierF (pH pV : F → FVec2 F) (x0 y0 zHat α β : F) : FVec2 F :=
  fadd2 (carrierF x0 y0 zHat α β)
        (fadd2 (transportHF β (deltaHF pH x0 y0 zHat α))
               (transportVF α (deltaVF pV x0 y0 zHat β)))

private theorem fadd2_zero_r (u : FVec2 F) : fadd2 u fzero2 = u := by
  cases u; simp only [fadd2, fzero2, f_add_zero]
private theorem fadd2_zero_l (u : FVec2 F) : fadd2 fzero2 u = u := by
  cases u; simp only [fadd2, fzero2, f_zero_add]
private theorem fadd2_sub2_cancel (u v : FVec2 F) : fadd2 u (fsub2 v u) = v := by
  cases u; cases v; simp only [fadd2, fsub2]; congr 1 <;> (rw [f_add_comm, f_sub_add_cancel])

/-- Theorem 5.4: Exact 3D reconstruction for ALL `(α, β)` when inputs are rigid 3D projections. -/
theorem carrier_exact_on_rigid_projections (p0 : FVec3 F) (zRef : F) (αs βs : List F)
    (hden : lsDen (αs.map (fun α => (α, projOrthoF (rotYF α p0))))
                  (βs.map (fun β => (β, projOrthoF (rotXF β p0)))) ≠ 𝟘)
    (α β : F) :
    let zHat := estZ p0.x p0.y zRef
                     (αs.map (fun α => (α, projOrthoF (rotYF α p0))))
                     (βs.map (fun β => (β, projOrthoF (rotXF β p0))))
    fuseCarrierF (fun a => projOrthoF (rotYF a p0))
                 (fun b => projOrthoF (rotXF b p0))
                 p0.x p0.y zHat α β
      = projOrthoF (rotXYF α β p0) := by
  intro zHat
  have hz : zHat = p0.z := least_squares_depth_exact p0 zRef αs βs hden
  rw [hz]
  have hdh : deltaHF (fun a => projOrthoF (rotYF a p0)) p0.x p0.y p0.z α = fzero2 := by
    simp [deltaHF, carrierF, rotXYF_zero_beta, fsub2, fzero2, f_sub_self]
  have hdv : deltaVF (fun b => projOrthoF (rotXF b p0)) p0.x p0.y p0.z β = fzero2 := by
    simp [deltaVF, carrierF, rotXYF_zero_alpha, fsub2, fzero2, f_sub_self]
  rw [fuseCarrierF, hdh, hdv]
  have hth : transportHF β (fzero2 : FVec2 F) = fzero2 := by simp [transportHF, fzero2, f_mul_zero]
  have htv : transportVF α (fzero2 : FVec2 F) = fzero2 := by simp [transportVF, fzero2, f_mul_zero]
  rw [hth, htv, fadd2_zero_r, fadd2_zero_r, carrierF]

/-- Theorem 5.5: Arbitrary artistic timelines are preserved 100% faithfully on both principal axes. -/
theorem carrier_interpolates_artistic_axes (pH pV : F → FVec2 F) (x0 y0 zHat α β : F)
    (hH0 : pH 𝟘 = ⟨x0, y0⟩) (hV0 : pV 𝟘 = ⟨x0, y0⟩) :
    fuseCarrierF pH pV x0 y0 zHat α 𝟘 = pH α ∧
    fuseCarrierF pH pV x0 y0 zHat 𝟘 β = pV β := by
  have hth0 : ∀ v : FVec2 F, transportHF 𝟘 v = v := by
    intro v; cases v; simp [transportHF, f_cos_zero, f_one_mul]
  have htv0 : ∀ v : FVec2 F, transportVF 𝟘 v = v := by
    intro v; cases v; simp [transportVF, f_cos_zero, f_one_mul]
  have hthz : transportHF β (fzero2 : FVec2 F) = fzero2 := by simp [transportHF, fzero2, f_mul_zero]
  have htvz : transportVF α (fzero2 : FVec2 F) = fzero2 := by simp [transportVF, fzero2, f_mul_zero]
  constructor
  · have hdv : deltaVF pV x0 y0 zHat 𝟘 = fzero2 := by
      simp [deltaVF, carrierF, hV0, rotXYF_zero_alpha, rotXF_zero, projOrthoF, fsub2, fzero2, f_sub_self]
    rw [fuseCarrierF, hdv, htvz, fadd2_zero_r, hth0, deltaHF, fadd2_sub2_cancel]
  · have hdh : deltaHF pH x0 y0 zHat 𝟘 = fzero2 := by
      simp [deltaHF, carrierF, hH0, rotXYF_zero_beta, rotYF_zero, projOrthoF, fsub2, fzero2, f_sub_self]
    rw [fuseCarrierF, hdh, hthz, fadd2_zero_l, htv0, deltaVF, fadd2_sub2_cancel]

/-- Theorem 5.6: Bounded diagonal deviation independent of object radius `‖P₀‖`. -/
theorem carrier_diagonal_residual_bound_sq (pH pV : F → FVec2 F) (x0 y0 zHat α β : F) :
    fdistSq2 (fuseCarrierF pH pV x0 y0 zHat α β) (carrierF x0 y0 zHat α β)
      ≼ (𝟙 ⊞ 𝟙) ⊠ (fnormSq2 (deltaHF pH x0 y0 zHat α) ⊞ fnormSq2 (deltaVF pV x0 y0 zHat β)) := by
  have hth_ne : ∀ v : FVec2 F, fnormSq2 (transportHF β v) ≼ fnormSq2 v := by
    intro v; simp only [fnormSq2, transportHF]; rw [f_mul_sq_comm fcos(β) v.y]
    exact f_add_le_add_left _ _ _ (f_mul_le_self_of_le_one (f_sq_nonneg v.y) (f_cos_sq_le_one β))
  have htv_ne : ∀ v : FVec2 F, fnormSq2 (transportVF α v) ≼ fnormSq2 v := by
    intro v; simp only [fnormSq2, transportVF]; rw [f_mul_sq_comm fcos(α) v.x]
    exact f_add_le_add_right _ _ _ (f_mul_le_self_of_le_one (f_sq_nonneg v.x) (f_cos_sq_le_one α))
  have hadd_le : ∀ u v : FVec2 F, fnormSq2 (fadd2 u v) ≼ (𝟙 ⊞ 𝟙) ⊠ (fnormSq2 u ⊞ fnormSq2 v) := by
    intro u v; simp only [fnormSq2, fadd2]
    have h := f_add_le_add (f_add_sq_le_two_sq_add u.x v.x) (f_add_sq_le_two_sq_add u.y v.y)
    rwa [← f_left_distrib, f_add4_comm] at h
  have hsub : fsub2 (fuseCarrierF pH pV x0 y0 zHat α β) (carrierF x0 y0 zHat α β) =
      fadd2 (transportHF β (deltaHF pH x0 y0 zHat α)) (transportVF α (deltaVF pV x0 y0 zHat β)) := by
    simp only [fuseCarrierF, fsub2, fadd2]; congr 1
    · rw [f_add_comm (carrierF x0 y0 zHat α β).x, f_add_sub_cancel]
    · rw [f_add_comm (carrierF x0 y0 zHat α β).y, f_add_sub_cancel]
  rw [fdistSq2, hsub]
  exact f_le_trans _ _ _ (hadd_le _ _)
    (f_mul_le_mul_left_nonneg f_two_nonneg (f_add_le_add (hth_ne _) (htv_ne _)))

/-- Theorem 5.7: Exact algebraic discrepancy of naive 2D additive blending even on exact rigid 3D inputs. -/
theorem naive_additive_exact_error (p0 : FVec3 F) (α β : F) :
    let p02 := projOrthoF p0
    let pH := fun a => projOrthoF (rotYF a p0)
    let pV := fun b => projOrthoF (rotXF b p0)
    let naive := fadd2 p02 (fadd2 (fsub2 (pH α) p02) (fsub2 (pV β) p02))
    fsub2 (projOrthoF (rotXYF α β p0)) naive
      = ⟨𝟘, fsin(β) ⊠ ((fsin(α) ⊠ p0.x) ⊞ ((𝟙 ⊟ fcos(α)) ⊠ p0.z))⟩ := by
  simp only [fsub2, fadd2, projOrthoF, rotXYF, rotXF, rotYF]; congr 1
  · have hx : p0.x ⊞ ((((fcos(α) ⊠ p0.x) ⊞ (fsin(α) ⊠ p0.z)) ⊟ p0.x) ⊞ (p0.x ⊟ p0.x))
              = (fcos(α) ⊠ p0.x) ⊞ (fsin(α) ⊠ p0.z) := by
      rw [f_sub_self, f_add_zero, f_add_comm, f_sub_add_cancel]
    rw [hx, f_sub_self]
  · have hy : p0.y ⊞ ((p0.y ⊟ p0.y) ⊞ (((fcos(β) ⊠ p0.y) ⊟ (fsin(β) ⊠ p0.z)) ⊟ p0.y))
              = (fcos(β) ⊠ p0.y) ⊟ (fsin(β) ⊠ p0.z) := by
      rw [f_sub_self, f_zero_add, f_add_comm, f_sub_add_cancel]
    rw [hy, f_left_distrib, f_mul_neg, f_sub_mul, f_one_mul, f_left_distrib, f_mul_sub]
    change ((fcos(β) ⊠ p0.y) ⊞ ⊖(⊖(fsin(β) ⊠ (fsin(α) ⊠ p0.x)) ⊞ (fsin(β) ⊠ (fcos(α) ⊠ p0.z)))) ⊞
           ⊖((fcos(β) ⊠ p0.y) ⊞ ⊖(fsin(β) ⊠ p0.z))
         = (fsin(β) ⊠ (fsin(α) ⊠ p0.x)) ⊞ ((fsin(β) ⊠ p0.z) ⊞ ⊖(fsin(β) ⊠ (fcos(α) ⊠ p0.z)))
    rw [f_neg_add, f_neg_neg, f_neg_add, f_neg_neg, f_add4_comm, f_add_neg_cancel, f_zero_add,
        f_add_assoc, f_add_comm (⊖(fsin(β) ⊠ (fcos(α) ⊠ p0.z))) (fsin(β) ⊠ p0.z)]

end CarrierFusion

/-! ### 6. Sparse Keyframe Tracks (`Track<τ>`) Inside `ActionTimeline` (RFC-003 §2.5) -/

/-- Domain discipline for sparse keyframe tracks:
    - `.isomorphic`: continuous parameter channels (Bézier easing + `evalWeightedDelta`);
    - `.heteromorphic`: discrete structural/visibility switches (`SceneNode.visible`,
      hemisphere handoffs, variant swaps) statically locked to `.step`. -/
inductive TrackDomain where
  | isomorphic
  | heteromorphic
  deriving DecidableEq, Repr

/-- Interpolation curve carried by a sparse keyframe. -/
inductive TrackEasing where
  | linear
  | cubicBezier (x1 y1 x2 y2 : Nat)
  | step
  deriving DecidableEq, Repr

/-- A single sparse keyframe at exact integer `tick`. -/
structure SparseKey (τ : Type) where
  tick   : Nat
  value  : τ
  easing : TrackEasing
  deriving DecidableEq, Repr

/-- Sparse keyframe track inside an `ActionTimeline`. -/
structure SparseTrack (τ : Type) where
  domain : TrackDomain
  keys   : List (SparseKey τ)
  deriving DecidableEq, Repr

/-- Constructive check enforcing `.heteromorphic => .step`. -/
def trackEasingAllowed (d : TrackDomain) (e : TrackEasing) : Bool :=
  match d, e with
  | .heteromorphic, .step => true
  | .heteromorphic, _     => false
  | .isomorphic,    _     => true

def trackWellFormed {τ : Type} (tr : SparseTrack τ) : Bool :=
  tr.keys.all (fun k => trackEasingAllowed tr.domain k.easing)

/-- Theorem 6.1 (`heteromorphic_track_forces_step`):
    Every keyframe in a well-formed `.heteromorphic` track (e.g., `SceneNode.visible`
    for 180° front/back hemisphere switches) is statically locked to `.step` easing. -/
theorem heteromorphic_track_forces_step {τ : Type} (tr : SparseTrack τ)
    (hDomain : tr.domain = .heteromorphic)
    (hWf : trackWellFormed tr = true)
    (k : SparseKey τ) (hMem : k ∈ tr.keys) :
    k.easing = .step := by
  unfold trackWellFormed at hWf
  rw [hDomain] at hWf
  have hKey : trackEasingAllowed .heteromorphic k.easing = true :=
    (List.all_eq_true.mp hWf) k hMem
  cases hE : k.easing with
  | step => rfl
  | linear => simp [trackEasingAllowed, hE] at hKey
  | cubicBezier x1 y1 x2 y2 => simp [trackEasingAllowed, hE] at hKey

/-- Step-hold evaluation over sorted sparse keyframes: returns `fallback` before the
    first keyframe, and holds the latest keyframe value with `k.tick ≤ t`. -/
def evalStepKeys {τ : Type} (fallback : τ) (keys : List (SparseKey τ)) (t : Nat) : τ :=
  match keys with
  | [] => fallback
  | k :: rest =>
      if t < k.tick then fallback
      else evalStepKeys k.value rest t

theorem evalStepKeys_empty {τ : Type} (fallback : τ) (t : Nat) :
    evalStepKeys fallback [] t = fallback := rfl

theorem evalStepKeys_before_first {τ : Type} (fallback : τ) (k : SparseKey τ)
    (rest : List (SparseKey τ)) (t : Nat) (hLt : t < k.tick) :
    evalStepKeys fallback (k :: rest) t = fallback := by
  simp [evalStepKeys, hLt]

theorem evalStepKeys_singleton_exact {τ : Type} (fallback : τ) (k : SparseKey τ) :
    evalStepKeys fallback [k] k.tick = k.value := by
  have hNotLt : ¬ (k.tick < k.tick) := Nat.lt_irrefl k.tick
  simp [evalStepKeys, hNotLt]

/-- Theorem 6.2 (`evalStepKeys_closed_on_anchors`):
    Step-hold evaluation of a discrete `.heteromorphic` track ALWAYS returns either the
    Frame-0 `fallback` or an exact authored keyframe value — never an interpolated hybrid. -/
theorem evalStepKeys_closed_on_anchors {τ : Type} (fallback : τ)
    (keys : List (SparseKey τ)) (t : Nat) :
    evalStepKeys fallback keys t = fallback ∨
      ∃ k, k ∈ keys ∧ evalStepKeys fallback keys t = k.value := by
  induction keys generalizing fallback with
  | nil => exact Or.inl rfl
  | cons k rest ih =>
    unfold evalStepKeys
    by_cases hLt : t < k.tick
    · rw [if_pos hLt]
      exact Or.inl rfl
    · rw [if_neg hLt]
      cases ih k.value with
      | inl hEq =>
        exact Or.inr ⟨k, List.Mem.head rest, hEq⟩
      | inr hEx =>
        rcases hEx with ⟨k', hMem, hEq⟩
        exact Or.inr ⟨k', List.Mem.tail k hMem, hEq⟩

end Mo2dV9
