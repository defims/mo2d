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

end Mo2dV9
