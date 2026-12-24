-- SPDX-License-Identifier: MIT OR Apache-2.0
import Mo2dV9.CurveComplex
import Mo2dV9.SceneTree
import Mo2dV9.MatterLens
import Mo2dV9.CoCreateAndCaps
import Mo2dV9.WorldMachine
import Mo2dV9.V91Invariants

/-!
# mo2d v9.1 Orthogonal Formal Kernel (Root Module)

Zero `sorry`, zero extra `axiom` discrete kernel certifying the complete 5-Axiom
Orthogonal Architecture of `mo2d` Whitepaper v9.1:
- `Mo2dV9.CurveComplex`: Axiom 1 (Shared-edge Vertex/Edge/Face complex, static `PosWeight > 0`,
  log-radius `rho`, bilateral diffusion/gradient color fibers, Abelian `Deform` group)
- `Mo2dV9.SceneTree`: Axiom 2 (Intrinsically acyclic `SceneNode`, orthogonal `Clip`,
  4-state `BlendMode`, `Visualizable` projection typeclass)
- `Mo2dV9.MatterLens`: Axiom 3 (`LawfulLens` + composition, unified `SimplexWeights`
  `BlendSpace`, `oneHot_is_simplex`, `anchor_reproduction_exact`, concrete lawful lenses
  for `SphereRig`, `Skeleton` variants, `Stage3D` + near-plane guard, `Timeline`, `WarpDAG`)
- `Mo2dV9.CoCreateAndCaps`: Axiom 4 (Human↔AI lossless `coalesce_deform_exact`,
  `disjoint_human_ai_commute`, `human_protected_safety`, `topoEpoch` split guard,
  `descending_multi_split_exact`, Builder vs. Driver `driver_preserves_private_rig` &
  `upgrade_preserves_driver_script`)
- `Mo2dV9.WorldMachine`: Unified end-to-end state machine (`worldStep`/`worldRun`,
  arbitrary-length `warpDag_no_cycle`, atomic `splitEdge_preserves_shared_seam`,
  global `WorldWellFormed` preservation, MVCC zero-pollution & capability isolation)
- `Mo2dV9.V91Invariants`: Whitepaper v9.1 §6.4 constructive theorems
  (`binding_single_source_of_truth`, `timeline_topo_invariant`, `single_sink_no_direct_carrier_rgb`)
-/
