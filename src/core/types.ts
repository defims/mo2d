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

/**
 * Binary Primitive #1: Multi-dimensional Read-Only Sampling Field TensorBuffer<D, C>.
 * Collapses audio PCM, font tables (.ttf/.otf), RGBA images, and video volumes into one unified abstraction.
 */
export interface TensorBuffer {
  dim: 1 | 2 | 3;
  channels: number;
  shape: number[];
  role: 'audio-pcm' | 'font-bytes' | 'image-rgba' | 'video-vol';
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
  };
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
  | 'rotor-4d-tesseract';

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
  /** Endpoint 4D coordinates in {-1,+1}^4 for Rotor4D.wast 16-vertex / 32-edge Tesseract */
  tesseractEdge?: [[number, number, number, number], [number, number, number, number]];
  depthZ: number;
  viewRole?: 'shell' | 'feature' | 'back-crest' | 'ear' | 'tesseract-edge';
  /** Enables Jordan-loop membrane clipping against the enclosing face contour */
  clipToContour?: boolean;
}

/**
 * v4.2 / RFC-004 2D Fiber-Bundle Unfolding M^(2+D) ~= B^D x_g A(S_0).
 * Supports SphericalCompassLoop (SO(3)), CyclicOrbitLoop (S^1 360°), Manifold4DRig (3D x w),
 * and Dual-Compass Rotor4D.wast Tesseract eversion (SO(4)) with zero 3D mesh kernel primitives.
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
  compassOffset: Vec2;
  compassRadius: number;
  /** Second compass offset for Rotor4D dual-compass control */
  compass2Offset?: Vec2;
  sphereRadius: number;
  contourStrokeId?: string;
  restStrokes: ManifoldFiberSnapshot[];
}

/**
 * The sole atomic substance in mo2d v4.2:
 * s = (gamma_t, gamma_{t - dt}, r, k)
 */
export interface Stroke {
  id: string;
  createdOrder: number;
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
  /** Spatial Algebraic Effect Handler role */
  handler?: EffectHandlerKind;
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
