**English** | [简体中文](index.zh-CN.md)

# mo2d Engineering Specifications (`docs/specs/`)

Normative engineering and mathematical RFC specifications for `mo2d` standard-library seeds and runtime modules.

* [01-kernel-data-layout.md](01-kernel-data-layout.md) - **RFC-001**: Double-Buffered Topological Store & Three-Phase Algebraic Reduction Memory Spec (`#[repr(C)]` arena SoA, `MembranePin`, `LoopPayload`, `Three-Phase Stratified Commit`, Compact Prototype-Diff S-DSL).
* [02-unified-sdf-shader.md](02-unified-sdf-shader.md) - **RFC-002**: Unified Field, Liquid Fusion & RBF Inverse Manifold GPU Rendering Pipeline Spec ($16 \times 16$ tile culling, rational quadratic Bézier capsule SDF + winding, sharp-preserving `smin`, fold-free RBF inverse sampling, Verlet speedlines, AI ghosts).
* [03-wast-effect-abi.md](03-wast-effect-abi.md) - **RFC-003**: Pure WAST Sandbox ABI, Visual Rule Lowering & Spatial Algebraic Effect Protocol (static bytecode validation, geometric-to-WAST pin bindings, `(L => R)` rewrite lowering, `perform_spatial_effect` bubbling & sandbox gating).
* [04-manifold-guides-3d-4d.md](04-manifold-guides-3d-4d.md) - **RFC-004**: 3D/4D Manifold Unfolding Control Loops & Spherical Fusion Mathematical Specification (`SphericalCompassLoop`, `CyclicOrbitLoop`, `Manifold4DRig` / `Rotor4D.wast`, 4-pole RBF ellipsoidal coupling, $\eta_{\text{persp}}$ perspective bulge, `ZOrderDelta`, Jordan-loop clipping, and Hermite $360^\circ$ SDF relay).
