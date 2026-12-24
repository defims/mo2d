-- SPDX-License-Identifier: MIT OR Apache-2.0
import Mo2dV9.CurveComplex

/-!
# mo2d v9.0 Orthogonal Formal Kernel — Axiom 2: Acyclic `SceneTree`, `Clip` & `BlendMode`

Replaces v8's cyclic-prone flat `parentLoop` pointer and 5-in-1 overloaded closed stroke:
1. **Intrinsic Acyclicity**: `SceneNode` is an inductive tree — parent cycles are
   **unrepresentable by construction** (eliminating Audit Counterexample 1.1 & 6.1).
2. **Orthogonal Compositing**: `BlendMode` (`normal | multiply | screen | add`) and
   `clipFace : Option FaceId` live on `SceneNode` cleanly separated from curve topology
   and physics collision walls.
3. **Visual Monism Without Ontological Conflation**: `class Visualizable` projects
   every entity (curves, tree nodes, lenses, cameras, boundaries) into unified 2D
   drawable strokes while preserving orthogonal algebraic laws.
-/

namespace Mo2dV9

/-- Minimal 4-state compositing blend mode for 2D vector animation & Live2D shading. -/
inductive BlendMode where
  | normal
  | multiply
  | screen
  | add
  deriving DecidableEq, Repr

/-- What geometric content a `SceneNode` draws from the `CurveComplex` or `Matter` layer. -/
inductive DrawPayload where
  | empty
  | edges (eids : List EdgeId)
  | faces (fids : List FaceId)
  | matterVisual (mid : MatterId)
  deriving DecidableEq, Repr

/-- Inductive Scene Tree: cycles are impossible to construct in Lean's type theory!
    `clipFace` references strictly a closed `FaceId` (never an open edge). -/
inductive SceneNode where
  | mk (id        : NodeId)
       (visible   : Bool)
       (opacity   : Nat)        -- 0..1000 fixed-point
       (blend     : BlendMode)
       (clipFace  : Option FaceId)
       (payload   : DrawPayload)
       (children  : List SceneNode)
  deriving Repr

mutual
  /-- Number of nodes in a `SceneNode` tree (pure structural recursion, guaranteed terminating!). -/
  def SceneNode.size : SceneNode → Nat
    | .mk _ _ _ _ _ _ cs => 1 + SceneNode.sizeList cs

  def SceneNode.sizeList : List SceneNode → Nat
    | []      => 0
    | c :: cs => c.size + SceneNode.sizeList cs
end

mutual
  /-- Check whether `target` exists in a `SceneNode` subtree (total, zero fuel needed). -/
  def SceneNode.contains (target : NodeId) : SceneNode → Bool
    | .mk nid _ _ _ _ _ cs => nid == target || SceneNode.containsList target cs

  def SceneNode.containsList (target : NodeId) : List SceneNode → Bool
    | []      => false
    | c :: cs => c.contains target || SceneNode.containsList target cs
end

mutual
  /-- Toggle visibility / switch discrete variant on a specific node ID without altering topology. -/
  def SceneNode.setVisible (target : NodeId) (vis : Bool) : SceneNode → SceneNode
    | .mk nid v op bl cl pay cs =>
        .mk nid (if nid == target then vis else v) op bl cl pay
            (SceneNode.setVisibleList target vis cs)

  def SceneNode.setVisibleList (target : NodeId) (vis : Bool) : List SceneNode → List SceneNode
    | []      => []
    | c :: cs => c.setVisible target vis :: SceneNode.setVisibleList target vis cs
end

mutual
  /-- Update blend mode on a node ID without touching children or clipping. -/
  def SceneNode.setBlend (target : NodeId) (newBlend : BlendMode) : SceneNode → SceneNode
    | .mk nid v op bl cl pay cs =>
        .mk nid v op (if nid == target then newBlend else bl) cl pay
            (SceneNode.setBlendList target newBlend cs)

  def SceneNode.setBlendList (target : NodeId) (newBlend : BlendMode) : List SceneNode → List SceneNode
    | []      => []
    | c :: cs => c.setBlend target newBlend :: SceneNode.setBlendList target newBlend cs
end

mutual
  /-- Update clip face on a node ID cleanly decoupled from geometry/physics. -/
  def SceneNode.setClip (target : NodeId) (newClip : Option FaceId) : SceneNode → SceneNode
    | .mk nid v op bl cl pay cs =>
        .mk nid v op bl (if nid == target then newClip else cl) pay
            (SceneNode.setClipList target newClip cs)

  def SceneNode.setClipList (target : NodeId) (newClip : Option FaceId) : List SceneNode → List SceneNode
    | []      => []
    | c :: cs => c.setClip target newClip :: SceneNode.setClipList target newClip cs
end

mutual
  /-- Collect all `NodeId`s in pre-order (pure structural recursion, zero fuel). -/
  def SceneNode.collectIds : SceneNode → List NodeId
    | .mk nid _ _ _ _ _ cs => nid :: SceneNode.collectIdsList cs

  def SceneNode.collectIdsList : List SceneNode → List NodeId
    | []      => []
    | c :: cs => c.collectIds ++ SceneNode.collectIdsList cs
end

/-- Global uniqueness of `NodeId` across an entire inductive `SceneNode` tree. -/
def SceneNode.idsNodup (n : SceneNode) : Prop :=
  n.collectIds.Nodup

mutual
  theorem SceneNode.setVisible_collectIds (target : NodeId) (vis : Bool) :
      ∀ n : SceneNode, (n.setVisible target vis).collectIds = n.collectIds
    | .mk _ _ _ _ _ _ cs => by
        simp only [SceneNode.setVisible, SceneNode.collectIds,
                   SceneNode.setVisible_collectIdsList target vis cs]

  theorem SceneNode.setVisible_collectIdsList (target : NodeId) (vis : Bool) :
      ∀ cs : List SceneNode,
        SceneNode.collectIdsList (SceneNode.setVisibleList target vis cs) =
          SceneNode.collectIdsList cs
    | []      => rfl
    | c :: cs => by
        simp only [SceneNode.setVisibleList, SceneNode.collectIdsList,
                   SceneNode.setVisible_collectIds target vis c,
                   SceneNode.setVisible_collectIdsList target vis cs]
end

mutual
  theorem SceneNode.setBlend_collectIds (target : NodeId) (nb : BlendMode) :
      ∀ n : SceneNode, (n.setBlend target nb).collectIds = n.collectIds
    | .mk _ _ _ _ _ _ cs => by
        simp only [SceneNode.setBlend, SceneNode.collectIds,
                   SceneNode.setBlend_collectIdsList target nb cs]

  theorem SceneNode.setBlend_collectIdsList (target : NodeId) (nb : BlendMode) :
      ∀ cs : List SceneNode,
        SceneNode.collectIdsList (SceneNode.setBlendList target nb cs) =
          SceneNode.collectIdsList cs
    | []      => rfl
    | c :: cs => by
        simp only [SceneNode.setBlendList, SceneNode.collectIdsList,
                   SceneNode.setBlend_collectIds target nb c,
                   SceneNode.setBlend_collectIdsList target nb cs]
end

mutual
  theorem SceneNode.setClip_collectIds (target : NodeId) (nc : Option FaceId) :
      ∀ n : SceneNode, (n.setClip target nc).collectIds = n.collectIds
    | .mk _ _ _ _ _ _ cs => by
        simp only [SceneNode.setClip, SceneNode.collectIds,
                   SceneNode.setClip_collectIdsList target nc cs]

  theorem SceneNode.setClip_collectIdsList (target : NodeId) (nc : Option FaceId) :
      ∀ cs : List SceneNode,
        SceneNode.collectIdsList (SceneNode.setClipList target nc cs) =
          SceneNode.collectIdsList cs
    | []      => rfl
    | c :: cs => by
        simp only [SceneNode.setClipList, SceneNode.collectIdsList,
                   SceneNode.setClip_collectIds target nc c,
                   SceneNode.setClip_collectIdsList target nc cs]
end

/-- Theorem 2.1: Changing visibility on a node preserves its clip mask, blend mode, and payload. -/
theorem SceneNode.setVisible_preserves_clip_blend (target : NodeId) (vis : Bool)
    (nid : NodeId) (v : Bool) (op : Nat) (bl : BlendMode) (cl : Option FaceId)
    (pay : DrawPayload) (cs : List SceneNode) :
    match SceneNode.setVisible target vis (.mk nid v op bl cl pay cs) with
    | .mk nid' _ op' bl' cl' pay' _ =>
        nid' = nid ∧ op' = op ∧ bl' = bl ∧ cl' = cl ∧ pay' = pay := by
  simp [SceneNode.setVisible]

/-- Theorem 2.2: Changing blend mode preserves visibility and clip mask. -/
theorem SceneNode.setBlend_preserves_clip (target : NodeId) (nb : BlendMode)
    (nid : NodeId) (v : Bool) (op : Nat) (bl : BlendMode) (cl : Option FaceId)
    (pay : DrawPayload) (cs : List SceneNode) :
    match SceneNode.setBlend target nb (.mk nid v op bl cl pay cs) with
    | .mk _ v' _ _ cl' _ _ => v' = v ∧ cl' = cl := by
  simp [SceneNode.setBlend]

/-! ### Visual Monism Typeclass (`Visualizable`) -/

/-- Unified 2D visual line projection emitted to human canvas & AI viewport. -/
structure VisualLine where
  tag    : Nat
  pts    : List (Scalar × Scalar)
  closed : Bool
  deriving DecidableEq, Repr

/-- Everything in mo2d projects cleanly to 2D lines for humans & AI ("Visual Monism"),
    WITHOUT conflating orthogonal runtime types into a single God-object! -/
class Visualizable (α : Type) where
  projectLines : α → List VisualLine

instance : Visualizable CurveEdge where
  projectLines e :=
    [{ tag := e.id, pts := [(e.ctrlX, e.ctrlY)], closed := false }]

instance : Visualizable Face where
  projectLines f :=
    [{ tag := f.id, pts := [], closed := true }]

mutual
  /-- Collect visual lines from an entire `SceneNode` tree (pure structural recursion). -/
  def collectSceneVisuals (resolve : DrawPayload → List VisualLine) : SceneNode → List VisualLine
    | .mk _ vis _ _ _ pay cs =>
        if !vis then []
        else resolve pay ++ collectSceneVisualsList resolve cs

  def collectSceneVisualsList (resolve : DrawPayload → List VisualLine) :
      List SceneNode → List VisualLine
    | []      => []
    | c :: cs => collectSceneVisuals resolve c ++ collectSceneVisualsList resolve cs
end

/-- Theorem 2.3: An invisible `SceneNode` emits zero visual lines (clean variant switching). -/
theorem invisible_node_emits_empty (resolve : DrawPayload → List VisualLine)
    (nid : NodeId) (op : Nat) (bl : BlendMode) (cl : Option FaceId)
    (pay : DrawPayload) (cs : List SceneNode) :
    collectSceneVisuals resolve (.mk nid false op bl cl pay cs) = [] := by
  simp [collectSceneVisuals]

end Mo2dV9
