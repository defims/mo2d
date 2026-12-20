-- SPDX-License-Identifier: MIT OR Apache-2.0
import Lake
open Lake DSL

package mo2d_formal where
  leanOptions := #[
    ⟨`autoImplicit, false⟩
  ]

@[default_target]
lean_lib Mo2d where
  roots := #[`Mo2d]

@[default_target]
lean_lib Mo2dV9 where
  roots := #[`Mo2dV9]
