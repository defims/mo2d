-- SPDX-License-Identifier: MIT OR Apache-2.0
import Mo2dV9.MatterLens

/-!
# mo2d v9.0 Orthogonal Formal Kernel — Axiom 4: Tri-Equal `Op`, Human↔AI Co-Creation & Builder/Driver Capabilities

Machine-checks the full operational, collaborative, and ecosystem guarantees of v9.0:
1. **Human↔AI Round-Trip Co-Creation**:
   - `coalesce_deform_exact`: folding arbitrary continuous human drag frames (`List VertexDelta`)
     into a single net delta for AI `SemanticDiff` preserves vertex state bit-identically.
   - `disjoint_human_ai_commute`: concurrent human & AI edits on disjoint vertex sets
     strictly commute (lossless automatic Rebase).
   - `human_protected_safety`: protected human-authored entities can NEVER be silently
     overwritten by an AI branch merge.
   - `versioned_merge_catches_split`: per-entity `topoEpoch` catches concurrent topological
     `split` conflicts cleanly (eliminating v8 Audit Counterexample 5.1).
2. **Descending Multi-Split Confluence**:
   - `descending_multi_split_exact`: applying sorted descending cut indices avoids index
     drift and guarantees deterministic Phase-2 confluence (resolving v8 Counterexample 4.3).
3. **Builder vs. Driver ("造车 vs 开车") Capability Isolation**:
   - `PublicInterface` exposes stable named `PortId`s decoupled from private `CurveComplex`.
   - `driver_preserves_private_rig`: ANY sequence of legal `Driver` operations strictly
     leaves the private `CurveComplex` topology 100% untouched.
   - `upgrade_preserves_driver_script`: upgrading internal geometry while preserving the
     `PublicInterface` keeps all existing `Driver` animations & gameplay scripts 100% valid!
-/

namespace Mo2dV9

/-! ### 1. Lossless Human Drag Coalescing (`Coalesce` for AI SemanticDiff) -/

/-- Apply a raw stream of per-frame human `VertexDelta`s sequentially to a vertex. -/
def applyDeltaStream (v : Vertex) (ds : List VertexDelta) (prevOnly : Bool) : Vertex :=
  ds.foldl (fun cur d => cur.deform d prevOnly) v

/-- Coalesce a raw stream of `VertexDelta`s into a single net delta for AI `SemanticDiff`. -/
def coalesceDeltas (ds : List VertexDelta) : VertexDelta :=
  ds.foldl VertexDelta.add VertexDelta.zero

private theorem applyDeltaStream_acc (v : Vertex) (init : VertexDelta)
    (ds : List VertexDelta) (prevOnly : Bool) :
    ds.foldl (fun cur d => cur.deform d prevOnly) (v.deform init prevOnly) =
    v.deform (ds.foldl VertexDelta.add init) prevOnly := by
  induction ds generalizing init with
  | nil => rfl
  | cons d rest ih =>
    simp only [List.foldl_cons]
    rw [Vertex.deform_coalesce]
    exact ih (init.add d)

/-- Theorem 4.1 (`coalesce_deform_exact`):
    Compressing 240 continuous human drag frames into 1 net delta produces the EXACT
    same vertex state — guaranteeing AI's `SemanticDiff` is 100% faithful with zero drift. -/
theorem coalesce_deform_exact (v : Vertex) (ds : List VertexDelta) (prevOnly : Bool) :
    applyDeltaStream v ds prevOnly = v.deform (coalesceDeltas ds) prevOnly := by
  unfold applyDeltaStream coalesceDeltas
  have hAcc := applyDeltaStream_acc v VertexDelta.zero ds prevOnly
  rw [Vertex.deform_zero] at hAcc
  exact hAcc

/-! ### 2. Disjoint Human & AI Concurrent Edits Strictly Commute (Lossless Rebase) -/

/-- Theorem 4.2 (`disjoint_human_ai_commute`):
    When Human edits vertex `vH` and AI edits a distinct vertex `vA` (`vH ≠ vA`),
    applying Human's deform then AI's deform yields the exact same `CurveComplex`
    as applying AI's deform then Human's deform (automatic lossless Rebase!). -/
theorem disjoint_human_ai_commute (cc : CurveComplex)
    (vH vA : VertexId) (hDisjoint : vH ≠ vA)
    (dH dA : VertexDelta) (pH pA : Bool) :
    (cc.deformVertex vH dH pH).deformVertex vA dA pA =
    (cc.deformVertex vA dA pA).deformVertex vH dH pH := by
  cases cc with
  | mk verts edges faces =>
    simp only [CurveComplex.deformVertex, CurveComplex.mk.injEq, and_true]
    induction verts with
    | nil => rfl
    | cons v rest ih =>
      simp only [List.map_cons, List.cons.injEq]
      refine ⟨?_, ih⟩
      by_cases h1 : v.id = vH
      · subst h1
        have hNeA : (v.id == vA) = false := by
          cases h : (v.id == vA)
          · rfl
          · exact absurd (beq_iff_eq.mp h) hDisjoint
        have hDeformId : (v.deform dH pH).id = v.id := by
          cases pH <;> cases v <;> rfl
        simp [hNeA, hDeformId]
      · have hNeH : (v.id == vH) = false := by
          cases h : (v.id == vH)
          · rfl
          · exact absurd (beq_iff_eq.mp h) h1
        by_cases h2 : v.id = vA
        · subst h2
          have hDeformId : (v.deform dA pA).id = v.id := by
            cases pA <;> cases v <;> rfl
          simp [hNeH, hDeformId]
        · have hNeA : (v.id == vA) = false := by
            cases h : (v.id == vA)
            · rfl
            · exact absurd (beq_iff_eq.mp h) h2
          simp [hNeH, hNeA]

/-! ### 3. Human-Protected Merge Safety & `topoEpoch` Split-Conflict Guard -/

inductive AgentKind where
  | human
  | ai
  | code
  deriving DecidableEq, Repr

structure ProtectedOverlayOp where
  author            : AgentKind
  targetVertex      : VertexId
  expectedTopoEpoch : Epoch
  delta             : VertexDelta
  prevOnly          : Bool
  deriving DecidableEq, Repr

inductive CheckedMergeOutcome where
  | merged (cc' : CurveComplex)
  | rejectedProtected (vid : VertexId)
  | rejectedStaleTopology (vid : VertexId) (expected actual : Epoch)
  deriving DecidableEq, Repr

/-- Three-way checked merge enforcing BOTH `topoEpoch` freshness AND human-pin protection
    against silent AI overwrites. -/
def mergeProtectedOp (cc : CurveComplex)
    (topoEpochOf : VertexId → Epoch)
    (isHumanProtected : VertexId → Bool)
    (op : ProtectedOverlayOp) : CheckedMergeOutcome :=
  if topoEpochOf op.targetVertex != op.expectedTopoEpoch then
    .rejectedStaleTopology op.targetVertex op.expectedTopoEpoch (topoEpochOf op.targetVertex)
  else if op.author == .ai && isHumanProtected op.targetVertex then
    .rejectedProtected op.targetVertex
  else
    .merged (cc.deformVertex op.targetVertex op.delta op.prevOnly)

/-- Theorem 4.3 (`human_protected_safety`):
    Whenever a vertex `vid` is marked as human-protected (`isHumanProtected vid = true`),
    NO AI overlay operation targeting `vid` can ever return `.merged` — it is strictly
    intercepted before touching `CurveComplex`! -/
theorem human_protected_safety (cc : CurveComplex)
    (topoEpochOf : VertexId → Epoch)
    (isHumanProtected : VertexId → Bool)
    (op : ProtectedOverlayOp)
    (hAI : op.author = .ai)
    (hProt : isHumanProtected op.targetVertex = true) :
    ∀ cc', mergeProtectedOp cc topoEpochOf isHumanProtected op ≠ .merged cc' := by
  intro cc' hEq
  unfold mergeProtectedOp at hEq
  by_cases hTopo : (topoEpochOf op.targetVertex != op.expectedTopoEpoch) = true
  · simp [hTopo] at hEq
  · simp [hTopo, hAI, hProt] at hEq

/-- Theorem 4.4 (`versioned_merge_catches_split`):
    Whenever a vertex's `topoEpoch` advanced (e.g., due to a concurrent `split` or `erase`),
    a stale overlay op is deterministically rejected with `.rejectedStaleTopology`. -/
theorem versioned_merge_catches_split (cc : CurveComplex)
    (topoEpochOf : VertexId → Epoch)
    (isHumanProtected : VertexId → Bool)
    (op : ProtectedOverlayOp)
    (hStale : topoEpochOf op.targetVertex ≠ op.expectedTopoEpoch) :
    mergeProtectedOp cc topoEpochOf isHumanProtected op =
      .rejectedStaleTopology op.targetVertex op.expectedTopoEpoch (topoEpochOf op.targetVertex) := by
  have hBne : (topoEpochOf op.targetVertex != op.expectedTopoEpoch) = true := by
    cases h : (topoEpochOf op.targetVertex != op.expectedTopoEpoch)
    · exfalso
      simp only [bne_eq_false_iff_eq] at h
      exact hStale h
    · rfl
  simp [mergeProtectedOp, hBne]

/-! ### 4. Descending Multi-Split Exactness (Resolving v8 Phase-2 Non-Confluence) -/

/-- Exact descending multi-cut on a segment list: cutting at `k2` then `k1` (`k1 ≤ k2 ≤ len`)
    splits `xs` into 3 exact slices whose concatenation equals `xs` identically! -/
def splitTwoDescending {α : Type} (xs : List α) (k1 k2 : Nat) : List α × List α × List α :=
  let pref := xs.take k2
  let seg3 := xs.drop k2
  let seg1 := pref.take k1
  let seg2 := pref.drop k1
  (seg1, seg2, seg3)

/-- Theorem 4.5 (`descending_multi_split_exact`):
    Sorting concurrent Phase-2 cuts in descending order (`k2` before `k1`, with `k1 ≤ k2`)
    losslessly partitions any segment list into `(seg1, seg2, seg3)` with
    `seg1 ++ seg2 ++ seg3 = xs` identically! -/
theorem descending_multi_split_exact {α : Type} (xs : List α) (k1 k2 : Nat) :
    let (s1, s2, s3) := splitTwoDescending xs k1 k2
    s1 ++ s2 ++ s3 = xs := by
  dsimp only [splitTwoDescending]
  rw [List.take_append_drop, List.take_append_drop]

/-! ### 5. Builder vs. Driver ("造车 vs 开车") Encapsulation & Upgrade Compatibility -/

/-- Role capability controlling which `AssetOp`s an agent may commit. -/
inductive Capability where
  | builder
  | driver
  deriving DecidableEq, Repr

/-- Stable public lens port declared by the Builder (decoupled from internal `VertexId`s). -/
structure PortSpec where
  portId : PortId
  minVal : Scalar
  maxVal : Scalar
  deriving DecidableEq, Repr

/-- Exact range guard for a declared `PortSpec`: `minVal ≤ val ≤ maxVal`. -/
def PortSpec.accepts (p : PortSpec) (val : Scalar) : Bool :=
  decide (p.minVal ≤ val ∧ val ≤ p.maxVal)

/-- Backward-compatible port interface upgrade: every port in `oldPorts` still exists in
    `newPorts` with a range at least as wide (`new.minVal ≤ old.minVal` and `old.maxVal ≤ new.maxVal`). -/
def PortsBackwardCompatible (oldPorts newPorts : List PortSpec) : Prop :=
  ∀ pid oldSpec,
    oldPorts.find? (fun p => p.portId == pid) = some oldSpec →
    ∃ newSpec,
      newPorts.find? (fun p => p.portId == pid) = some newSpec ∧
      newSpec.minVal ≤ oldSpec.minVal ∧
      oldSpec.maxVal ≤ newSpec.maxVal

theorem PortsBackwardCompatible.refl (ports : List PortSpec) :
    PortsBackwardCompatible ports ports := by
  intro pid spec hFind
  exact ⟨spec, hFind, Int.le_refl _, Int.le_refl _⟩

theorem PortSpec.accepts_of_wider {oldSpec newSpec : PortSpec} {val : Scalar}
    (hMin : newSpec.minVal ≤ oldSpec.minVal)
    (hMax : oldSpec.maxVal ≤ newSpec.maxVal)
    (hAcc : oldSpec.accepts val = true) :
    newSpec.accepts val = true := by
  unfold PortSpec.accepts at hAcc ⊢
  have ⟨hLo, hHi⟩ := decide_eq_true_eq.mp hAcc
  exact decide_eq_true_eq.mpr ⟨Int.le_trans hMin hLo, Int.le_trans hHi hMax⟩

/-- Encapsulated Asset ("Car"): private geometry & rig + stable `publicPorts` + runtime port state. -/
structure EncapsulatedAsset where
  privateComplex : CurveComplex
  publicPorts    : List PortSpec
  portValues     : PortId → Scalar

def EncapsulatedAsset.findPort (a : EncapsulatedAsset) (pid : PortId) : Option PortSpec :=
  a.publicPorts.find? (fun p => p.portId == pid)

def EncapsulatedAsset.hasPort (a : EncapsulatedAsset) (pid : PortId) : Bool :=
  a.publicPorts.any (fun p => p.portId == pid)

def EncapsulatedAsset.acceptsPort (a : EncapsulatedAsset) (pid : PortId) (val : Scalar) : Bool :=
  match a.findPort pid with
  | some spec => spec.accepts val
  | none      => false

/-- Operations targeting an `EncapsulatedAsset`:
    - `drivePort`: public `Lens.put` allowed for BOTH `driver` and `builder` within `PortSpec` bounds.
    - `editPrivateVertex`: private geometry edit allowed ONLY for `builder`. -/
inductive AssetOp where
  | drivePort (pid : PortId) (val : Scalar)
  | editPrivateVertex (vid : VertexId) (d : VertexDelta) (prevOnly : Bool)
  deriving DecidableEq, Repr

def AssetOp.permitted (cap : Capability) (a : EncapsulatedAsset) : AssetOp → Bool
  | .drivePort pid val       => a.acceptsPort pid val
  | .editPrivateVertex _ _ _ => cap == .builder

def applyAssetOp (cap : Capability) (a : EncapsulatedAsset) (op : AssetOp) :
    Option EncapsulatedAsset :=
  if !op.permitted cap a then
    none
  else
    match op with
    | .drivePort pid val =>
        some { a with portValues := fun p => if p == pid then val else a.portValues p }
    | .editPrivateVertex vid d prevOnly =>
        some { a with privateComplex := a.privateComplex.deformVertex vid d prevOnly }

def applyAssetScript (cap : Capability) (a : EncapsulatedAsset) :
    List AssetOp → Option EncapsulatedAsset
  | []        => some a
  | op :: ops =>
      match applyAssetOp cap a op with
      | some a' => applyAssetScript cap a' ops
      | none    => none

/-- Theorem 4.6 (`driver_preserves_private_rig` — Single Step):
    Any legal `driver` operation strictly preserves BOTH `privateComplex` AND `publicPorts`! -/
theorem driver_preserves_private_rig_step (a a' : EncapsulatedAsset) (op : AssetOp)
    (hStep : applyAssetOp .driver a op = some a') :
    a'.privateComplex = a.privateComplex ∧ a'.publicPorts = a.publicPorts := by
  cases op with
  | drivePort pid val =>
    unfold applyAssetOp AssetOp.permitted at hStep
    cases hAcc : a.acceptsPort pid val
    · simp [hAcc] at hStep
    · simp only [hAcc, Bool.not_true, Bool.false_eq_true, ↓reduceIte, Option.some.injEq] at hStep
      subst hStep
      exact ⟨rfl, rfl⟩
  | editPrivateVertex vid d prevOnly =>
    simp [applyAssetOp, AssetOp.permitted] at hStep

/-- Theorem 4.7 (`driver_preserves_private_rig` — Arbitrary Script Induction):
    NO finite sequence of `driver` operations (human animator, VTuber performer,
    gameplay input, or downstream AI director) can EVER alter a single vertex, edge,
    or face of the Builder's private `CurveComplex`! -/
theorem driver_preserves_private_rig (script : List AssetOp) (a a' : EncapsulatedAsset)
    (hRun : applyAssetScript .driver a script = some a') :
    a'.privateComplex = a.privateComplex ∧ a'.publicPorts = a.publicPorts := by
  induction script generalizing a with
  | nil =>
    simp only [applyAssetScript, Option.some.injEq] at hRun
    subst hRun
    exact ⟨rfl, rfl⟩
  | cons op ops ih =>
    simp only [applyAssetScript] at hRun
    cases hStep : applyAssetOp .driver a op with
    | none => rw [hStep] at hRun; cases hRun
    | some aMid =>
      rw [hStep] at hRun
      have h1 := driver_preserves_private_rig_step a aMid op hStep
      have h2 := ih aMid hRun
      exact ⟨h2.1.trans h1.1, h2.2.trans h1.2⟩

/-- Theorem 4.8 (`upgrade_preserves_driver_script` — Backward-Compatible Engine Upgrade):
    If a Builder upgrades `aV1` to `aV2` (completely redrawing `privateComplex` with new
    curves/topology) while satisfying `PortsBackwardCompatible aV1.publicPorts aV2.publicPorts`
    (retaining every v1 port with equal or wider `[minVal, maxVal]` range), ANY `driver`
    animation or gameplay script that succeeds on `aV1` is GUARANTEED to succeed on `aV2`! -/
theorem upgrade_preserves_driver_script (script : List AssetOp)
    (aV1 aV2 : EncapsulatedAsset)
    (hCompat : PortsBackwardCompatible aV1.publicPorts aV2.publicPorts)
    (hValidV1 : (applyAssetScript .driver aV1 script).isSome = true) :
    (applyAssetScript .driver aV2 script).isSome = true := by
  induction script generalizing aV1 aV2 with
  | nil => rfl
  | cons op ops ih =>
    simp only [applyAssetScript] at hValidV1 ⊢
    cases hStep1 : applyAssetOp .driver aV1 op with
    | none => rw [hStep1] at hValidV1; cases hValidV1
    | some aV1Mid =>
      rw [hStep1] at hValidV1
      cases op with
      | editPrivateVertex _ _ _ =>
        simp [applyAssetOp, AssetOp.permitted] at hStep1
      | drivePort pid val =>
        unfold applyAssetOp AssetOp.permitted at hStep1
        cases hAcc1 : aV1.acceptsPort pid val
        · simp [hAcc1] at hStep1
        · simp only [hAcc1, Bool.not_true, Bool.false_eq_true, ↓reduceIte, Option.some.injEq] at hStep1
          unfold EncapsulatedAsset.acceptsPort EncapsulatedAsset.findPort at hAcc1
          cases hFind1 : aV1.publicPorts.find? (fun p => p.portId == pid) with
          | none => rw [hFind1] at hAcc1; cases hAcc1
          | some oldSpec =>
            rw [hFind1] at hAcc1
            obtain ⟨newSpec, hFind2, hMin, hMax⟩ := hCompat pid oldSpec hFind1
            have hAcc2 : aV2.acceptsPort pid val = true := by
              unfold EncapsulatedAsset.acceptsPort EncapsulatedAsset.findPort
              rw [hFind2]
              exact PortSpec.accepts_of_wider hMin hMax hAcc1
            have hStep2 : applyAssetOp .driver aV2 (.drivePort pid val) =
                some { aV2 with portValues := fun p => if p == pid then val else aV2.portValues p } := by
              simp [applyAssetOp, AssetOp.permitted, hAcc2]
            rw [hStep2]
            have hMidCompat : PortsBackwardCompatible aV1Mid.publicPorts aV2.publicPorts := by
              rw [← hStep1]
              exact hCompat
            exact ih aV1Mid
              { aV2 with portValues := fun p => if p == pid then val else aV2.portValues p }
              hMidCompat hValidV1

/-! ### 6. Keyframe-Level Human Protection Safety (`(timelineId, targetId, tick)`) -/

/-- Canonical sparse keyframe address inside a multiverse `ActionTimeline`. -/
structure KeyframeAddress where
  timelineId : TimelineId
  targetId   : Nat
  tick       : Nat
  deriving DecidableEq, Repr

/-- Tri-equal operation targeting a single sparse keyframe. -/
structure KeyframeOp (τ : Type) where
  author   : AgentKind
  address  : KeyframeAddress
  newValue : τ
  easing   : TrackEasing
  deriving DecidableEq, Repr

inductive KeyframeMergeOutcome (τ : Type) where
  | applied (val : τ)
  | rejectedProtected (addr : KeyframeAddress)
  | rejectedInvalidEasing (addr : KeyframeAddress)
  deriving DecidableEq, Repr

/-- Checked keyframe write enforcing BOTH `.heteromorphic => .step` AND
    keyframe-level `human_protected_safety`. -/
def applyProtectedKeyframeOp {τ : Type} (domain : TrackDomain)
    (isProtected : KeyframeAddress → Bool) (op : KeyframeOp τ) :
    KeyframeMergeOutcome τ :=
  if !trackEasingAllowed domain op.easing then
    .rejectedInvalidEasing op.address
  else if op.author == .ai && isProtected op.address then
    .rejectedProtected op.address
  else
    .applied op.newValue

/-- Theorem 4.9 (`keyframe_human_protected_safety`):
    Whenever a keyframe `(timelineId, targetId, tick)` is pinned in `HumanProtectionSet`,
    NO AI keyframe operation targeting that address can ever apply — it is deterministically
    intercepted before mutating the track. -/
theorem keyframe_human_protected_safety {τ : Type} (domain : TrackDomain)
    (isProtected : KeyframeAddress → Bool) (op : KeyframeOp τ)
    (hAI : op.author = .ai) (hProt : isProtected op.address = true) :
    ∀ v, applyProtectedKeyframeOp domain isProtected op ≠ .applied v := by
  intro v hEq
  unfold applyProtectedKeyframeOp at hEq
  cases hAllow : trackEasingAllowed domain op.easing
  · simp [hAllow] at hEq
  · simp [hAllow, hAI, hProt] at hEq

/-- Theorem 4.10 (`keyframe_heteromorphic_rejects_nonstep`):
    Any attempt to write non-`.step` easing onto a `.heteromorphic` track (e.g.,
    `SceneNode.visible`) is deterministically rejected with `.rejectedInvalidEasing`. -/
theorem keyframe_heteromorphic_rejects_nonstep {τ : Type}
    (isProtected : KeyframeAddress → Bool) (op : KeyframeOp τ)
    (hNotStep : op.easing ≠ .step) :
    applyProtectedKeyframeOp .heteromorphic isProtected op =
      .rejectedInvalidEasing op.address := by
  unfold applyProtectedKeyframeOp
  cases hE : op.easing with
  | step => exact absurd hE hNotStep
  | linear => simp [trackEasingAllowed]
  | cubicBezier x1 y1 x2 y2 => simp [trackEasingAllowed]

end Mo2dV9
