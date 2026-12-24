-- SPDX-License-Identifier: MIT OR Apache-2.0
import Mo2dV9.WorldMachine

/-!
# mo2d v9.1 Formal Invariants — §6.4 Mechanical Verification (`V91Invariants`)

Constructive Lean 4.14.0 proofs (zero `sorry`, zero `Classical.choice`, zero custom `axiom`)
promoting the three Whitepaper v9.1 §6.4 engineering contracts from *Proposed* to machine-checked:

1. **`binding_single_source_of_truth`**:
   A single canonical mother-curve seam `c` serves both shared `+c / -c` zero-gap bindings
   and separated complementary tear lips `T_L(c) / T_R(c)` with zero stored data-twin drift:
   - Opposite half-edges share the exact same `EdgeId` (`he.edgeId = he.flip.edgeId`).
   - Exact midpoint complementarity: `T_L(c, δ) + T_R(c, δ) = 2 * c`.
   - Translation equivariance: dragging `c` by `Δ` shifts both lips identically and preserves
     complementarity around `c + Δ`.
   - Zero-gap closure: when `δ = (0, 0)`, `T_L(c, 0) = T_R(c, 0) = c`.
   - Splitting a shared seam preserves exact flip complementarity across both child sub-edges.

2. **`timeline_topo_invariant`**:
   Inside any `ActionTimeline` evaluation interval `[0, T]`, executing any arbitrary finite
   sequence of timeline-domain operations (`drivePort`, `setNodeVisible` including
   `.heteromorphic` step visibility switches):
   - Leaves `w.complex` (all vertices, edges, faces, and counts) 100% bit-identical.
   - Leaves `w.vertexTopoEpoch`, `w.edgeTopoEpoch`, and `w.isHumanProtected` 100% unchanged.
   - Rejects any AI overwrite against a protected keyframe (`keyframe_human_protected_safety`),
     and leaves `WorldWellFormed` intact.

3. **`single_sink_no_direct_carrier_rgb`**:
   Type-level isolation guaranteeing that 3D carrier channels `CarrierChannel`
   (`P, N_eff, Z, L`) contain NO `ColorRGBA` fields and can only reach final RGBA output
   through the single unified 2D stylized sink `evalSingleStylizedSink`:
   - Preserves authored 2D ink alpha verbatim (`(evalSingleStylizedSink c s).a = s.baseColor.a`).
   - Quantizes carrier lighting through `celTerminator`: any two carriers sharing `normalZ`
     whose `lightFactor` lies on the same side of `celTerminator` produce bit-identical RGB
     output — proving the carrier cannot smuggle arbitrary continuous RGB past the 2D sink.
   - Zero-rim degeneration: when `rimStrength = 0`, RGB depends solely on `(style, band)`.
-/

namespace Mo2dV9

/-! ### 1. `binding_single_source_of_truth` -/

/-- Canonical 2D integer point (milli-units) on a stored mother curve `c`. -/
abbrev Point2 := Scalar × Scalar

/-- Symmetric view-binding offset from mother curve `c` to opposing lips `T_L(c) / T_R(c)`. -/
def lipLeft (c d : Point2) : Point2 := (c.1 - d.1, c.2 - d.2)
def lipRight (c d : Point2) : Point2 := (c.1 + d.1, c.2 + d.2)

/-- Translate a 2D point by displacement `Δ`. -/
def translatePt (p delta : Point2) : Point2 := (p.1 + delta.1, p.2 + delta.2)

/-- Exact zero-gap shared seam when tear offset is zero (`+c / -c` collapse onto `c`). -/
theorem binding_zero_gap_at_closed_seam (c : Point2) :
    lipLeft c (0, 0) = c ∧ lipRight c (0, 0) = c ∧ lipLeft c (0, 0) = lipRight c (0, 0) := by
  cases c with
  | mk cx cy =>
    simp [lipLeft, lipRight]

/-- Opposite half-edges share a single canonical `EdgeId` (zero data-twin duplication). -/
theorem binding_shared_edge_single_id (he : HalfEdge) :
    he.flip.edgeId = he.edgeId ∧ he.flip.forward = !he.forward ∧ he.flip.flip = he := by
  exact ⟨rfl, rfl, HalfEdge.flip_inv he⟩

/-- Theorem 6.1 (`binding_single_source_of_truth`):
    For ANY mother curve point `c`, tear offset `d`, and drag displacement `Δ`:
    1. Opposing lips remain strictly midpoint-complementary (`L + R = 2 * c`).
    2. Dragging the canonical mother curve `c` by `Δ` moves `T_L(c)` and `T_R(c)` in locked
       sync without drift, preserving `L' + R' = 2 * (c + Δ)`.
    3. Splitting the canonical shared edge preserves opposite orientation sequences. -/
theorem binding_single_source_of_truth
    (c d delta : Point2) (targetId e1Id e2Id : EdgeId) (he : HalfEdge) :
    ((lipLeft c d).1 + (lipRight c d).1 = 2 * c.1 ∧
     (lipLeft c d).2 + (lipRight c d).2 = 2 * c.2) ∧
    (lipLeft (translatePt c delta) d = translatePt (lipLeft c d) delta ∧
     lipRight (translatePt c delta) d = translatePt (lipRight c d) delta) ∧
    ((rewriteHalfEdgeForSplit targetId e1Id e2Id he).reverse.map HalfEdge.flip =
     rewriteHalfEdgeForSplit targetId e1Id e2Id he.flip) := by
  cases c with
  | mk cx cy =>
    cases d with
    | mk dx dy =>
      cases delta with
      | mk sx sy =>
        refine ⟨⟨?_, ?_⟩, ⟨?_, ?_⟩, splitEdge_preserves_shared_seam targetId e1Id e2Id he⟩
        · simp only [lipLeft, lipRight, Scalar]; omega
        · simp only [lipLeft, lipRight, Scalar]; omega
        · simp only [lipLeft, translatePt, Scalar]; apply Prod.ext <;> dsimp only <;> omega
        · simp only [lipRight, translatePt, Scalar]; apply Prod.ext <;> dsimp only <;> omega

/-! ### 2. `timeline_topo_invariant` -/

/-- Non-structural operations allowed during `ActionTimeline` scrubbing / playback:
    driving public ports (cursors, selectors, tear gap) and switching conditional node
    visibility (`.heteromorphic` step tracks). Structural `splitEdge` is excluded by type. -/
inductive TimelineDomainOp where
  | drivePort (pid : PortId) (val : Scalar)
  | setNodeVisible (nid : NodeId) (vis : Bool)
  deriving DecidableEq, Repr

/-- Embed a timeline-domain operation into the unified `WorldOp` machine. -/
def TimelineDomainOp.toWorldOp : TimelineDomainOp → WorldOp
  | .drivePort pid val      => .drivePort pid val
  | .setNodeVisible nid vis => .setNodeVisible nid vis

/-- Single-step preservation of `CurveComplex`, all `topoEpoch` maps, and human protection. -/
theorem timeline_step_preserves_topo (cap : Capability) (w w' : World) (op : TimelineDomainOp)
    (hStep : worldStep cap w op.toWorldOp = .ok w') :
    w'.complex = w.complex ∧
    w'.vertexTopoEpoch = w.vertexTopoEpoch ∧
    w'.edgeTopoEpoch = w.edgeTopoEpoch ∧
    w'.isHumanProtected = w.isHumanProtected := by
  cases op with
  | drivePort pid val =>
    simp only [TimelineDomainOp.toWorldOp, worldStep] at hStep
    cases hFind : w.findPort pid with
    | none => rw [hFind] at hStep; cases hStep
    | some spec =>
      rw [hFind] at hStep
      cases hAcc : spec.accepts val
      · simp [hAcc] at hStep
      · simp only [hAcc, Bool.not_true, Bool.false_eq_true, ↓reduceIte,
                   WorldStepResult.ok.injEq] at hStep
        subst hStep
        exact ⟨rfl, rfl, rfl, rfl⟩
  | setNodeVisible nid vis =>
    simp only [TimelineDomainOp.toWorldOp, worldStep] at hStep
    cases hCap : (cap != .builder)
    · simp only [hCap, Bool.false_eq_true, ↓reduceIte, WorldStepResult.ok.injEq] at hStep
      subst hStep
      exact ⟨rfl, rfl, rfl, rfl⟩
    · simp [hCap] at hStep

/-- Theorem 6.2 (`timeline_topo_invariant`):
    Across ANY arbitrary finite sequence of timeline-domain operations (scrubbing selectors,
    toggling `.heteromorphic` step-hidden fracture strokes, driving ports):
    1. `CurveComplex` (all vertices, edges, faces, counts) is 100% unchanged.
    2. `vertexTopoEpoch` and `edgeTopoEpoch` are 100% unchanged.
    3. `isHumanProtected` is 100% unchanged.
    4. Any protected sparse keyframe remains strictly immune to AI overwrites.
    5. `WorldWellFormed` is preserved end-to-end. -/
theorem timeline_topo_invariant (cap : Capability) (ops : List TimelineDomainOp)
    (w w' : World) (hWf : WorldWellFormed w)
    (hRun : worldRun cap w (ops.map TimelineDomainOp.toWorldOp) = .ok w') :
    w'.complex = w.complex ∧
    w'.vertexTopoEpoch = w.vertexTopoEpoch ∧
    w'.edgeTopoEpoch = w.edgeTopoEpoch ∧
    w'.isHumanProtected = w.isHumanProtected ∧
    WorldWellFormed w' := by
  have hWf' : WorldWellFormed w' :=
    worldRun_preserves_wf cap (ops.map TimelineDomainOp.toWorldOp) w w' hWf hRun
  have hTopo :
      w'.complex = w.complex ∧
      w'.vertexTopoEpoch = w.vertexTopoEpoch ∧
      w'.edgeTopoEpoch = w.edgeTopoEpoch ∧
      w'.isHumanProtected = w.isHumanProtected := by
    induction ops generalizing w with
    | nil =>
      simp only [List.map_nil, worldRun, WorldStepResult.ok.injEq] at hRun
      subst hRun
      exact ⟨rfl, rfl, rfl, rfl⟩
    | cons op rest ih =>
      simp only [List.map_cons, worldRun] at hRun
      cases hStep : worldStep cap w op.toWorldOp with
      | ok wMid =>
        rw [hStep] at hRun
        have h1 := timeline_step_preserves_topo cap w wMid op hStep
        have h2 := ih wMid (worldStep_preserves_wf cap w wMid op.toWorldOp hWf hStep) hRun
        exact ⟨h2.1.trans h1.1, h2.2.1.trans h1.2.1, h2.2.2.1.trans h1.2.2.1, h2.2.2.2.trans h1.2.2.2⟩
      | rejectedCapability => rw [hStep] at hRun; cases hRun
      | rejectedUnknownPort _ => rw [hStep] at hRun; cases hRun
      | rejectedPortOutOfRange _ _ _ _ => rw [hStep] at hRun; cases hRun
      | rejectedProtected _ => rw [hStep] at hRun; cases hRun
      | rejectedStaleTopology _ _ _ => rw [hStep] at hRun; cases hRun
      | rejectedInvalidSplit => rw [hStep] at hRun; cases hRun
      | rejectedWarpCycle _ => rw [hStep] at hRun; cases hRun
  exact ⟨hTopo.1, hTopo.2.1, hTopo.2.2.1, hTopo.2.2.2, hWf'⟩

/-- Companion Corollary (`timeline_heteromorphic_step_preserves_protected_kf`):
    On any `.heteromorphic` step-visibility track, switching visibility never bypasses
    keyframe-level `human_protected_safety` and rejects non-step easing. -/
theorem timeline_heteromorphic_step_preserves_protected_kf
    (isProtected : KeyframeAddress → Bool) (op : KeyframeOp Bool)
    (hAI : op.author = .ai) (hProt : isProtected op.address = true) :
    (∀ v, applyProtectedKeyframeOp .heteromorphic isProtected op ≠ .applied v) ∧
    (op.easing ≠ .step →
      applyProtectedKeyframeOp .heteromorphic isProtected op = .rejectedInvalidEasing op.address) :=
  ⟨keyframe_human_protected_safety .heteromorphic isProtected op hAI hProt,
   keyframe_heteromorphic_rejects_nonstep isProtected op⟩

/-! ### 3. `single_sink_no_direct_carrier_rgb` -/

/-- Pure 3D carrier output channel `(P, N_eff, Z, L)`.
    Crucially contains NO `ColorRGBA` / RGB field: carriers are structurally prevented from
    emitting direct lit color outside `evalSingleStylizedSink`. -/
structure CarrierChannel where
  posX        : Scalar
  posY        : Scalar
  depthZ      : Scalar
  normalX     : Scalar
  normalY     : Scalar
  normalZ     : Scalar
  lightFactor : Nat
  deriving DecidableEq, Repr

/-- Unified 2D stylized sink parameters (milli-unit tint weights 0..1000). -/
structure StylizedStyle where
  baseColor     : ColorRGBA
  shadowTint    : Nat × Nat × Nat
  keyTint       : Nat × Nat × Nat
  rimTint       : Nat × Nat × Nat
  celTerminator : Nat
  rimStrength   : Nat
  deriving DecidableEq, Repr

/-- Quantize a single color channel cleanly through the 2D cel band + rim tint. -/
private def shadeChannel (base tint rim rimWeight : Nat) : Nat :=
  let lit := (base * tint) / 1000
  let rimAdd := (rim * rimWeight) / 1000
  Nat.min 255 (lit + rimAdd)

/-- The SOLE unified 2D stylized sink mapping a pure `CarrierChannel` into `ColorRGBA`. -/
def evalSingleStylizedSink (c : CarrierChannel) (s : StylizedStyle) : ColorRGBA :=
  let inKey := decide (s.celTerminator ≤ c.lightFactor)
  let tint := if inKey then s.keyTint else s.shadowTint
  let grazing := if c.normalZ < 0 then 1000 else Nat.min 1000 (1000 - c.normalZ.toNat)
  let rimWeight := (grazing * s.rimStrength) / 1000
  { r := shadeChannel s.baseColor.r tint.1 s.rimTint.1 rimWeight
    g := shadeChannel s.baseColor.g tint.2.1 s.rimTint.2.1 rimWeight
    b := shadeChannel s.baseColor.b tint.2.2 s.rimTint.2.2 rimWeight
    a := s.baseColor.a }

/-- Closed render command language for carrier-driven pixels: the ONLY constructor accepting
    a `CarrierChannel` routes it exclusively through `evalSingleStylizedSink`. -/
inductive StylizedRenderCmd where
  | stylizedSink (carrier : CarrierChannel) (style : StylizedStyle)
  deriving DecidableEq, Repr

def StylizedRenderCmd.emit : StylizedRenderCmd → ColorRGBA
  | .stylizedSink c s => evalSingleStylizedSink c s

/-- Theorem 6.3 (`single_sink_no_direct_carrier_rgb`):
    1. Every emitted RGBA pixel strictly factors through `evalSingleStylizedSink`.
    2. Authored 2D ink alpha is invariant (`emit.a = style.baseColor.a`).
    3. Band isolation: two carriers with the same `normalZ` whose `lightFactor` lies on the
       same side of `celTerminator` MUST emit bit-identical RGBA — proving no carrier can
       bypass the toon sink to smuggle arbitrary continuous RGB values into the frame buffer.
    4. Zero-rim factorization: when `rimStrength = 0`, output depends only on `(style, band)`,
       completely independent of `posX`, `posY`, `depthZ`, `normalX`, `normalY`, `normalZ`. -/
theorem single_sink_no_direct_carrier_rgb
    (c1 c2 : CarrierChannel) (s : StylizedStyle) :
    ((StylizedRenderCmd.stylizedSink c1 s).emit = evalSingleStylizedSink c1 s) ∧
    ((evalSingleStylizedSink c1 s).a = s.baseColor.a) ∧
    (c1.normalZ = c2.normalZ →
     decide (s.celTerminator ≤ c1.lightFactor) = decide (s.celTerminator ≤ c2.lightFactor) →
     evalSingleStylizedSink c1 s = evalSingleStylizedSink c2 s) ∧
    (s.rimStrength = 0 →
     decide (s.celTerminator ≤ c1.lightFactor) = decide (s.celTerminator ≤ c2.lightFactor) →
     evalSingleStylizedSink c1 s = evalSingleStylizedSink c2 s) := by
  refine ⟨rfl, rfl, ?_, ?_⟩
  · intro hNz hBand
    unfold evalSingleStylizedSink
    simp only [hNz, hBand]
  · intro hRim hBand
    unfold evalSingleStylizedSink
    simp only [hRim, hBand, Nat.mul_zero, Nat.zero_div]

end Mo2dV9
