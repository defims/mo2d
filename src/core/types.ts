// SPDX-License-Identifier: MIT OR Apache-2.0

export interface Vec2 {
  x: number;
  y: number;
}

export interface BBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/**
 * Double-buffered knot of a quadratic rational Bézier ribbon stroke.
 * Momentum is losslessly encoded by (x - prevX, y - prevY) with zero hidden velocity registers.
 * Covariant edits move both (x,y) and (prevX,prevY); Contravariant slingshot drags only (prevX,prevY).
 */
export interface SplineNode {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  /** Non-negative capsule half-width radius r(u) >= 0 (pure mold loops may take r -> eps+) */
  r: number;
  /** Rational weight w > 0 for quadratic rational Bézier interpolation */
  w: number;
  pinned?: boolean;
}

export type EffectHandlerKind =
  | 'gravity'
  | 'underwater'
  | 'zero-g'
  | 'sandbox'
  | 'audio-bus';

export interface Mesh3DEdge {
  featureKey: string;
  v0: number;
  v1: number;
  f0: number;
  f1: number;
  isCrease: boolean;
  baseR: number;
  label: string;
}

export interface Mesh3DTensorSpec {
  title: string;
  vertices: Array<[number, number, number]>;
  faces: Array<[number, number, number]>;
  edges: Mesh3DEdge[];
}

export interface CowStyleNodeDelta {
  dt: number;
  dn: number;
  dr: number;
}

/**
 * Binary Primitive #1: Multi-dimensional Read-Only Sampling Field TensorBuffer<D, C>.
 * Collapses audio PCM, font tables (.ttf/.otf), RGBA images, video volumes, and 3D Winged-Edge meshes into one unified abstraction.
 */
export interface TensorBuffer {
  dim: 1 | 2 | 3;
  channels: number;
  shape: number[];
  role: 'audio-pcm' | 'font-bytes' | 'image-rgba' | 'video-vol' | 'mesh-3d';
  title: string;
  samples?: number[];
  cursorU?: number;
  rate?: number;
  baseFreq?: number;
  waveform?: OscillatorType;
  fontShaper?: {
    text: string;
    wght: number;
    slnt: number;
    fontSize: number;
    expanded: boolean;
    baselineStrokeId?: string;
    toplineStrokeId?: string;
  };
  audioGuideStrokeId?: string;
  imageSpec?: {
    motif: 'checker' | 'prism';
    restCenter: Vec2;
    restRadius: number;
  };
  videoSpec?: {
    frameCount: number;
    fps: number;
    phase: number;
  };
  mesh3d?: Mesh3DTensorSpec;
}

/**
 * Binary Primitive #2: Stateless Pure Function Operator WastFn.
 * Hosts algebraic expressions, font shaping, and compiled (L => R) visual rewrite rules.
 */
export interface WastFn {
  title: string;
  source: string;
  lastValue: number;
  lastError?: string;
  pulseFlash: number;
  compiledRule?: {
    leftLoopId: string;
    rightLoopId: string;
  };
}

/**
 * Edit-state Gaussian RBF displacement W_j(x) = x + delta * exp(-||x - center||^2 / (2 * sigma^2))
 * Strictly constrained to ||delta|| < sqrt(e) * sigma so det(J) > 0 (singularity-free diffeomorphism).
 */
export interface RbfWarpOp {
  center: Vec2;
  delta: Vec2;
  sigma: number;
}

export type ManifoldControllerMode =
  | 'spherical-so3'
  | 'cyclic-orbit'
  | 'manifold-4d'
  | 'rotor-4d-tesseract'
  | 'volume-squash'
  | 'perspective-vanish'
  | 'mesh-lineart';

export type AnalyticConicKind = 'meridian' | 'latitude' | 'temporal-ellipse' | 'sphere-shell';

export type ReferenceShapePreset = 'circle' | 'tall-ellipse' | 'squircle' | 'volume-squash';

export interface ReferenceAnchor {
  id: string;
  label: string;
  pos: Vec2;
  radius: number;
  color: string;
  kind: 'ortho' | 'geodesic' | 'volume';
  channelId?: string;
}

export interface ReferenceGeometrySpec {
  preset: ReferenceShapePreset;
  /** Deformable reference geometry loop l_M contour around local origin (0, 0) */
  contour: Vec2[];
  /** Boundary-SDF dome exponent gamma_profile (0.50 = spherical, 0.15 = anime snap plateau) */
  profileGamma: number;
  /** Reference anchors inside/on the loop contour */
  anchors: ReferenceAnchor[];
  /** Live cursor coordinate in local contour space */
  cursor: Vec2;
  /** Last evaluated normalized weights and scalar readouts */
  lastWeights?: Record<string, number>;
}

export interface ActionChannel {
  id: string;
  label: string;
  value: number;
  color: string;
}

export interface BarycentricPadState {
  /** Normalized cursor position inside unit simplex triangle */
  cursor: Vec2;
  labels: [string, string, string];
  weights: [number, number, number];
}

export interface PsdResidualAnchor {
  id: string;
  label: string;
  /** Pose vector [yaw, pitch, q0, q1, ...] */
  pose: number[];
  sigma: number;
  /** Per-stroke residual offsets (x_sculpt - x_pred) relative to bundle center */
  deltas: Record<string, Array<{ dx: number; dy: number }>>;
}

/**
 * Snapshot of a 2D key-view fiber stroke inside a higher-dimensional 2D Atlas loop.
 * Coordinates are stored in local loop-centered space so covariant whole-loop drags stay invariant.
 */
export interface ManifoldFiberSnapshot {
  id: string;
  baseOrder: number;
  restNodes: Array<{ dx: number; dy: number; r: number }>;
  /** Four canonical RBF pole delta fields (Δ_R, Δ_L, Δ_U, Δ_D) per node for SphericalGuide.wast */
  poleDeltas?: {
    right: Array<{ dx: number; dy: number }>;
    left?: Array<{ dx: number; dy: number }>;
    up: Array<{ dx: number; dy: number }>;
    down: Array<{ dx: number; dy: number }>;
  };
  /** Secondary w=1 pole delta fields for 4D tensor-product interpolation Δ(u,v,w) */
  w1PoleDeltas?: {
    right: Array<{ dx: number; dy: number }>;
    left?: Array<{ dx: number; dy: number }>;
    up: Array<{ dx: number; dy: number }>;
    down: Array<{ dx: number; dy: number }>;
  };
  /** Local-frame expression/action deltas evaluated BEFORE spherical manifold warp (RFC-004 v1.1 §3.2) */
  actionDeltas?: Record<string, Array<{ dx: number; dy: number }>>;
  /** Per-action pseudo-depth offsets delta_z_action(q) for pairwise ZOrderDelta DAG */
  actionDepthOffsets?: Record<string, number>;
  /** Combo-conditional stroke modulated by PSD kernel psi_c(p) * r_0 */
  conditionalAnchorId?: string;
  /** Low-stiffness secondary Verlet follow-through stroke tethered at node 0 */
  secondaryPhysics?: boolean;
  /** Endpoint 4D coordinates in {-1,+1}^4 for Rotor4D.wast 16-vertex / 32-edge Tesseract */
  tesseractEdge?: [[number, number, number, number], [number, number, number, number]];
  /** Optional per-node rest Z coordinates for exact 3D sketch-on-sphere binding */
  restZ?: number[];
  /** Analytic 3D conic projection descriptor (AnalyticConicProjector.wast) for zero-flag reference strokes */
  analyticConic?: {
    kind: AnalyticConicKind;
    param: number;
    side?: -1 | 1;
  };
  /** Deterministic topological feature key f_k (RFC-003 v2.0) for CoW Soul Styling inheritance */
  featureKey?: string;
  /** Index into TensorBuffer.mesh3d.edges for Project3DLineArt.wast */
  meshEdgeIndex?: number;
  depthZ: number;
  viewRole?: 'shell' | 'feature' | 'back-crest' | 'ear' | 'tesseract-edge';
  /** Enables Jordan-loop membrane clipping against the enclosing face contour */
  clipToContour?: boolean;
}

/**
 * v4.2 / RFC-004 v3.0 2D Fiber-Bundle Unfolding M^(2+N) ~= B^N x_g A(S_0).
 * Supports deformable ReferenceGeometryModel weight fields, 3D Tensor Lineart projection
 * (Project3DLineArt.wast + Frenet CoW styling), geodesic SimplexCage, constant-area VolumeSquash,
 * CyclicOrbitLoop (S^1 360°), Manifold4DRig, scattered PSD kernels, and Rotor4D Tesseract.
 */
export interface ManifoldFiberBundle {
  dim: 3 | 4;
  mode: ManifoldControllerMode;
  lieGroup: 'SO(3)' | 'SO(4)' | 'S(1)';
  yaw: number;
  pitch: number;
  /** Secondary compass coordinates (theta_xz, theta_yw) for dual-compass Rotor4D mode */
  yaw2?: number;
  pitch2?: number;
  /** Normalized 4D phase rail w in [0, 1] or CyclicOrbit angle theta/(2*pi) in [0, 1) */
  wPhase: number;
  /** Multi-action concurrent channels q_1..q_M in [0, 1] */
  actionChannels?: ActionChannel[];
  /** Optional 2D Simplex barycentric mood pad */
  barycentricPad?: BarycentricPadState;
  /** RFC-004 v2.0 deformable Reference Geometry Loop l_M weight field */
  refGeometry?: ReferenceGeometrySpec;
  /** RFC-004 v2.0 geodesic Shepard-Voronoi multi-action SimplexCage */
  simplexCage?: ReferenceGeometrySpec;
  /** N-D Pose-Space Deformation (PSD) scattered RBF residual anchors */
  psdAnchors?: PsdResidualAnchor[];
  /** RFC-003 v2.0 Feature-Keyed Copy-on-Write Soul Styling Delta_style(f_k) in Frenet frames */
  cowStyleDeltas?: Record<string, CowStyleNodeDelta[]>;
  /** Double-buffered Verlet inertia cursor state on unit disk u^2 + v^2 <= 1 */
  cursorPos: Vec2;
  cursorPrev: Vec2;
  verletInertia: boolean;
  centeringSpring?: boolean;
  /** Perspective normal bulge compensation eta_persp in [0, 1] (Pin_Param_FoV) */
  fovPersp: number;
  /** Ellipsoidal depth bulge curvature rho_depth (default 0.85) */
  depthBulge: number;
  /** Max spherical deflection angle in radians (default pi/3) */
  maxAngleRad?: number;
  /** Current Hermite smoothstep alpha(theta) in [0, 1] for CyclicOrbitLoop 360° SDF relay */
  cyclicAlpha?: number;
  autoOrbit?: boolean;
  /** Exposed pure-geometry thickness/visibility scale wire (0.0 vanishes guides without any IS_GUIDE flag) */
  guideRadiusScale?: number;
  /** Exposed X-ray back-face structural visibility scale in [0, 1] for Project3DLineArt.wast */
  xrayAlpha?: number;
  /** RFC-004 v2.1 Multi-vanishing-point cross-ratio perspective ray bundle */
  perspectiveRig?: {
    horizonY: number;
    vanishingPoints: Array<{ id: string; label: string; pos: Vec2; color: string }>;
    raySpan: number;
  };
  compassOffset: Vec2;
  compassRadius: number;
  /** Second compass offset for Rotor4D dual-compass control */
  compass2Offset?: Vec2;
  sphereRadius: number;
  contourStrokeId?: string;
  restStrokes: ManifoldFiberSnapshot[];
}

/**
 * Seed 9 (@seed/chip_curve_skinning): Brushless Curve-Bone SDF Frenet Skinning Machine.
 * Bone stroke radius r_b(u) acts directly as SDF capsule skinning weight falloff;
 * curved bone splines drive G_0 via Frenet-Serret frames with curvature-indexed CoW Delta_style.
 */
export interface CurveSkinningBoneSpec {
  id: string;
  label?: string;
  restNodes: Array<{ dx: number; dy: number; r: number; w: number }>;
}

export interface CurveSkinningRestStroke {
  id: string;
  featureKey: string;
  baseOrder: number;
  /** Low-stiffness strokes (k < 0.4) pin node 0 to skinned frame and trail via Position Verlet */
  secondaryVerlet?: boolean;
  restNodes: Array<{ dx: number; dy: number; r: number; w: number }>;
}

export interface CurveSkinningCowDelta {
  sculptBend: number;
  nodes: Array<{ dt: number; dn: number; dr: number }>;
}

export interface CurveSkinningRig {
  /** Exposed belly wire s_smooth in [0.2, 1.5] controlling capsule falloff blend smoothness */
  jointSmoothness: number;
  /** Base radial falloff distance beyond bone radius r_b(u) */
  baseFalloff: number;
  bones: CurveSkinningBoneSpec[];
  restStrokes: CurveSkinningRestStroke[];
  cowStyleDeltas?: Record<string, CurveSkinningCowDelta>;
}

/**
 * SF Architecture Binary External Field Payload (RFC-001 v5.0 SF / mo2d-stroke).
 */
export type FieldPayload =
  | { kind: 'none' }
  | { kind: 'tensor'; tensor: TensorBuffer }
  | { kind: 'wast'; wastFn: WastFn };

/**
 * The sole atomic substance in mo2d v6.0 SF (Stroke–Field Architecture):
 * s = (gamma_t, gamma_{t - dt}, z, r, k)
 */
export interface Stroke {
  id: string;
  createdOrder: number;
  /** Continuous lifted depth z in R (replaces discrete Z-order pulses via Phase-1 push(dz)) */
  depthZ?: number;
  nodes: SplineNode[];
  /** Semantic stiffness k in [0, 1] */
  stiffness: number;
  color: string;
  fillColor?: string;
  label?: string;
  /** Prototype Delta DAG parent stroke ID */
  protoId?: string;
  dynamic: boolean;
  /** Smooth-Min liquid boolean fusion radius k_b >= 0 for child shapes inside this loop */
  blendRadius?: number;
  /** Cross-topology SDF interpolation factor alpha in [0, 1] between children inside a morph loop */
  morphAlpha?: number;
  /** Singularity-free RBF diffeomorphic warp stack for TensorBuffer<2, RGBA> loops */
  rbfWarps?: RbfWarpOp[];
  /** Unified TensorBuffer<D, C> primitive */
  tensor?: TensorBuffer;
  /** Unified WastFn pure function primitive */
  wastFn?: WastFn;
  /** v4.2 2D Fiber-Bundle Atlas descriptor for 3D/4D manifold manipulation */
  manifoldBundle?: ManifoldFiberBundle;
  /** Seed 9 (@seed/chip_curve_skinning) brushless curve-bone SDF Frenet skinning rig */
  curveSkinning?: CurveSkinningRig;
  /** Spatial Algebraic Effect Handler role */
  handler?: EffectHandlerKind;
  /** v4.3 Universal Field-Guide: interior directed stroke driving continuous tangent force field */
  forceGuideStrokeId?: string;
  /** Marks a wire acting as a visual rewrite rule (L => R) */
  isRewriteRuleWire?: boolean;
}

export interface EffectDelta {
  id: string;
  sourceId: string;
  targetId?: string;
  kind: 'impulse' | 'sound' | 'color' | 'spawn-ghost';
  dx?: number;
  dy?: number;
  freq?: number;
  dur?: number;
  wave?: OscillatorType;
  color?: string;
  sandboxed?: boolean;
  age: number;
}

export interface GhostStroke {
  id: string;
  ghostTag?: string;
  envelope?: TransactionEnvelope;
  nodes: SplineNode[];
  stiffness: number;
  color: string;
  reason: string;
  sourceStrokeId?: string;
  tensor?: TensorBuffer;
  wastFn?: WastFn;
  handler?: EffectHandlerKind;
  blendRadius?: number;
}

export interface AttachmentEdge {
  wireId: string;
  endIndex: 0 | 1;
  targetId: string;
  targetU: number;
  point: Vec2;
}

/**
 * Membrane Portal Pin generated on loop l's outer wall at parameter u*
 * whenever an internal stroke attaches to l's inner wall at u*.
 */
export interface MembranePortalPin {
  loopId: string;
  u: number;
  point: Vec2;
  innerWireIds: string[];
  outerWireIds: string[];
}

export interface RewriteRuleBinding {
  wireId: string;
  leftLoopId: string;
  rightLoopId: string;
}

export type WastLoweringTarget = 'wgsl-compute-aot' | 'cpu-wasm-simd-jit';

export interface LineageBucketMeta {
  protoKey: string;
  bitIndex: number;
  instanceIds: string[];
  sharedSegCount: number;
}

export interface Arrangement {
  loops: Set<string>;
  loopPolygons: Map<string, Vec2[]>;
  loopBBoxes: Map<string, BBox>;
  windingSign: Map<string, 1 | -1>;
  /** Maps strokeId -> enclosing parent loop IDs sorted inner-to-outer */
  containedBy: Map<string, string[]>;
  /** Maps strokeId -> immediate enclosing loop ID (T_loop forest) */
  directParent: Map<string, string | null>;
  /** Maps loopId -> immediate child stroke IDs (s ⊏_1 l) */
  childrenOf: Map<string, string[]>;
  attachments: AttachmentEdge[];
  portalPins: MembranePortalPin[];
  /** Wires violating Membrane Locality Axiom by crossing loop boundaries directly */
  forbiddenCrossWires: Set<string>;
  rewriteRules: RewriteRuleBinding[];
  effectiveStiffness: Map<string, number>;
  loopScaleRatio: Map<string, number>;
  /** RFC-001 v1.2 Lineage-Bucketed Flat SoA buckets keyed by prototype lineage */
  lineageBuckets?: Map<string, LineageBucketMeta>;
  /** RFC-001 v1.2 64-bit child_lineage_mask (hex u64) per parent loop for O(1) ECS queries */
  childLineageMasks?: Map<string, string>;
  /** RFC-002 v1.1 Solidified loops short-circuited to Nyquist SDF Proxy Atlas (rho < 8px or dense >32 segs) */
  nyquistProxyLoops?: Set<string>;
  /** RFC-001 v1.2 Estimated incremental GPU DirtyBufferSlice byte footprint */
  dirtySliceBytes?: number;
}

/**
 * Full-stack strictly reversible atomic transaction primitives (v6.0 SF):
 * Human Gesture === AI Token === Kernel StrokeOp.
 * Forward / Adjoint Inverse pairs:
 *   push <-> -push | draw/fork <-> erase | snap <-> unsnap | split <-> join | ? <-> pick
 */
export type StrokeOp =
  | {
      kind: 'push';
      target: string;
      atU: number;
      /** (dt, dn, dz, dr) — tangential, normal, continuous depth lift, radius delta */
      deltaTnzr: [number, number, number, number];
      sigmaRad: number;
      prevOnly: boolean;
    }
  | {
      kind: 'draw';
      newId: string;
      parentLoop?: string;
      guideBasis?: string;
      anchors: Array<{ u: number; n: number; r: number }>;
      closed: boolean;
    }
  | {
      kind: 'fork';
      protoId: string;
      newId: string;
      parentLoop?: string;
      atAnchor?: string;
    }
  | {
      kind: 'erase';
      target: string;
    }
  | {
      kind: 'snap';
      source: string;
      sourceEnd: 'start' | 'end';
      target: string;
      pinHint?: number;
    }
  | {
      kind: 'unsnap';
      source: string;
      sourceEnd: 'start' | 'end';
    }
  | {
      kind: 'split';
      target: string;
      atU: number;
    }
  | {
      kind: 'join';
      first: string;
      second: string;
    };

export interface TransactionEnvelope {
  envelopeId: number;
  isGhost: boolean;
  ghostTag?: string;
  op: StrokeOp;
}

/**
 * Three-Phase Stratified Commit Transaction
 */
export interface StratifiedTx {
  phase1Covariant?: Array<{ strokeId: string; dx: number; dy: number }>;
  phase1ContravariantAfterimage?: Array<{ strokeId: string; dvx: number; dvy: number }>;
  phase2Inject?: Stroke[];
  phase2ExpandFontLoopId?: string;
  phase3Deletes?: string[];
  phase3Cuts?: Array<{ strokeId: string; u: number }>;
}

export interface WorldState {
  seedName: string;
  time: number;
  prevDt: number;
  nextOrder: number;
  strokes: Stroke[];
  ghosts: GhostStroke[];
  sandboxPending: Map<string, EffectDelta[]>;
  recentEffects: EffectDelta[];
  arrangement: Arrangement;
}
