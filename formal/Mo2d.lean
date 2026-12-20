-- SPDX-License-Identifier: MIT OR Apache-2.0
import Mo2d.Ontology
import Mo2d.Primitives
import Mo2d.Reduction
import Mo2d.Mvcc
import Mo2d.WhitepaperAudit

/-!
# mo2d Formal Axiom Kernel (Root Module)

Zero `sorry`, zero extra `axiom` discrete kernel verifying:
- `Mo2d.Ontology`: complete substance signature (incl. optical color & log-parameterized `(rho, logW)`)
- `Mo2d.Primitives`: exact operation-layer reversibility (`push`/`-push`, open `split`/`join` + pin migration,
  closed-loop `openClosedLoop`/`closeOpenLoop`, `snap`/`unsnap`)
- `Mo2d.Reduction`: Phase-1 commutativity, Phase-3A absorbing-zero law, Phase-3B total-order confluence
- `Mo2d.Mvcc`: overlay zero-pollution and checked merge `WellFormedWorld` preservation
- `Mo2d.WhitepaperAudit`: full whitepaper §2–§5 formal audit (positive theorems + machine-checked counterexamples)
-/
