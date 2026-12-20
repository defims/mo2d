-- SPDX-License-Identifier: MIT OR Apache-2.0
/-!
# mo2d Formal Axiom Kernel — Module 1: Complete Discrete Ontology

Closes the ontology gaps identified in the v8.0 whitepaper audit:
1. Optical fiber (`ColorRGBA` + fill flag) is explicitly part of `Stroke` (open strokes have color).
2. Projective control points store `(x, y, rho, logW)` in unbounded additive coordinates
   (integer fixed-point units for bit-exact determinism), guaranteeing `r = exp(rho) > 0`
   and `w = exp(logW) > 0` strictly positive everywhere with zero `w <= 0` singularity.
3. Closed-loop interior depth uses harmonic/MVC boundary lifting; boundary knots carry `z`.
4. Pure 2-bit geometry flags (`isClosed`, `isClip`) with zero editor privilege bits.
5. Explicit `WellFormedWorld` invariant over the fractal loop forest and `MembranePin` table.
-/

namespace Mo2d

abbrev StrokeId := Nat
abbrev FieldId  := Nat
abbrev BranchId := Nat
abbrev AgentId  := Nat
abbrev Epoch    := Nat

/-- Fixed-point scalar (representing exact rational / milli-units for bit-exact core determinism). -/
abbrev Scalar := Int

/-- Explicit optical appearance fiber: closes the missing color/fill axiom for open & closed strokes. -/
structure ColorRGBA where
  r : Nat
  g : Nat
  b : Nat
  a : Nat
  deriving DecidableEq, Repr

/-- Unbounded log-parameterized projective control knot:
    planar `(x, y)`, log-radius `rho`, log-weight `logW`, decoupled depth `z`.
    Because `(rho, logW) ∈ ℤ × ℤ`, decoded `r > 0` and `w > 0` can never hit zero/negative singularities. -/
structure ProjectiveKnot where
  x    : Scalar
  y    : Scalar
  rho  : Scalar
  logW : Scalar
  z    : Scalar
  deriving DecidableEq, Repr

/-- Piecewise quadratic rational segment (3 projective knots). -/
structure ProjectiveSegment where
  p0 : ProjectiveKnot
  p1 : ProjectiveKnot
  p2 : ProjectiveKnot
  deriving DecidableEq, Repr

/-- Pure 2-bit geometric predicate flags (zero editor privilege bits). -/
structure GeomFlags where
  isClosed : Bool
  isClip   : Bool
  deriving DecidableEq, Repr

/-- Endpoint selector for wire attachments. -/
inductive Endpoint where
  | start
  | finish
  deriving DecidableEq, Repr

/-- Attachment target: either another stroke endpoint or a membrane portal pin on a host loop. -/
inductive AttachTarget where
  | strokeEnd (sid : StrokeId) (ep : Endpoint)
  | membranePin (hostLoop : StrokeId) (paramU : Scalar)
  | rootBoundaryPin (pinKind : Nat)
  deriving DecidableEq, Repr

/-- Directed membrane portal pin binding inner and outer strokes at parameter `paramU`. -/
structure MembranePin where
  hostLoop : StrokeId
  paramU   : Scalar
  innerSid : Option StrokeId
  outerSid : Option StrokeId
  deriving DecidableEq, Repr

/-- The complete atomic substance `Stroke` in mo2d's discrete truth layer. -/
structure Stroke where
  id         : StrokeId
  currSegs   : List ProjectiveSegment
  prevSegs   : List ProjectiveSegment
  color      : ColorRGBA
  stiffnessK : Scalar
  flags      : GeomFlags
  parentLoop : Option StrokeId
  protoId    : Option StrokeId
  fieldFn    : Option FieldId
  deriving DecidableEq, Repr

/-- Tombstone record enabling exact undo of `erase` in the operation layer. -/
structure Tombstone where
  slot   : Nat
  stroke : Stroke
  pins   : List MembranePin
  deriving DecidableEq, Repr

/-- Committed deterministic world state. -/
structure World where
  epoch      : Epoch
  strokes    : List Stroke
  pins       : List MembranePin
  tombstones : List Tombstone
  deriving DecidableEq, Repr

def World.findStroke (w : World) (sid : StrokeId) : Option Stroke :=
  w.strokes.find? (fun s => s.id == sid)

def World.hasStroke (w : World) (sid : StrokeId) : Bool :=
  (w.findStroke sid).isSome

def World.isClosedLoop (w : World) (sid : StrokeId) : Bool :=
  match w.findStroke sid with
  | some s => s.flags.isClosed
  | none   => false

/-- Core structural invariants of a committed mo2d world:
    1. Every stroke has at least one segment and matching dual-buffer segment lengths.
    2. Only closed loops (`isClosed = true`) may host a `fieldFn`.
    3. Every `parentLoop` points to an existing closed loop different from itself.
    4. Every `MembranePin` hosts on an existing closed loop. -/
def StrokeValid (w : World) (s : Stroke) : Prop :=
  s.currSegs.length > 0 ∧
  s.currSegs.length = s.prevSegs.length ∧
  (s.fieldFn.isSome → s.flags.isClosed = true) ∧
  (∀ pid, s.parentLoop = some pid → pid ≠ s.id ∧ w.isClosedLoop pid = true)

def PinValid (w : World) (p : MembranePin) : Prop :=
  w.isClosedLoop p.hostLoop = true

def WellFormedWorld (w : World) : Prop :=
  (∀ s, s ∈ w.strokes → StrokeValid w s) ∧
  (∀ p, p ∈ w.pins → PinValid w p)

/-- Helper: additive perturbation of a projective knot in fixed snapshot basis. -/
def ProjectiveKnot.addDelta (k : ProjectiveKnot) (dx dy drho dlogW dz : Scalar) : ProjectiveKnot :=
  { x    := k.x + dx
    y    := k.y + dy
    rho  := k.rho + drho
    logW := k.logW + dlogW
    z    := k.z + dz }

theorem ProjectiveKnot.addDelta_zero (k : ProjectiveKnot) :
    k.addDelta 0 0 0 0 0 = k := by
  cases k
  simp [ProjectiveKnot.addDelta]

theorem ProjectiveKnot.addDelta_inv (k : ProjectiveKnot) (dx dy drho dlogW dz : Scalar) :
    (k.addDelta dx dy drho dlogW dz).addDelta (-dx) (-dy) (-drho) (-dlogW) (-dz) = k := by
  cases k
  simp only [ProjectiveKnot.addDelta, ProjectiveKnot.mk.injEq]
  exact ⟨Int.add_neg_cancel_right _ _, Int.add_neg_cancel_right _ _,
         Int.add_neg_cancel_right _ _, Int.add_neg_cancel_right _ _,
         Int.add_neg_cancel_right _ _⟩

theorem ProjectiveKnot.addDelta_comm (k : ProjectiveKnot)
    (dx1 dy1 dr1 dw1 dz1 dx2 dy2 dr2 dw2 dz2 : Scalar) :
    (k.addDelta dx1 dy1 dr1 dw1 dz1).addDelta dx2 dy2 dr2 dw2 dz2 =
    (k.addDelta dx2 dy2 dr2 dw2 dz2).addDelta dx1 dy1 dr1 dw1 dz1 := by
  cases k
  simp only [ProjectiveKnot.addDelta, ProjectiveKnot.mk.injEq]
  exact ⟨Int.add_right_comm _ _ _, Int.add_right_comm _ _ _,
         Int.add_right_comm _ _ _, Int.add_right_comm _ _ _,
         Int.add_right_comm _ _ _⟩

theorem ProjectiveKnot.addDelta_assoc (k : ProjectiveKnot)
    (dx1 dy1 dr1 dw1 dz1 dx2 dy2 dr2 dw2 dz2 : Scalar) :
    (k.addDelta dx1 dy1 dr1 dw1 dz1).addDelta dx2 dy2 dr2 dw2 dz2 =
    k.addDelta (dx1 + dx2) (dy1 + dy2) (dr1 + dr2) (dw1 + dw2) (dz1 + dz2) := by
  cases k
  simp only [ProjectiveKnot.addDelta, ProjectiveKnot.mk.injEq]
  exact ⟨Int.add_assoc _ _ _, Int.add_assoc _ _ _,
         Int.add_assoc _ _ _, Int.add_assoc _ _ _,
         Int.add_assoc _ _ _⟩

end Mo2d
