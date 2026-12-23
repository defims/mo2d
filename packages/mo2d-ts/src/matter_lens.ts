// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * mo2d v9.0 Axiom 3 — Invisible `Matter`, Composable `LawfulLens`, Unified `BlendSpace` & Acyclic `WarpDAG`.
 *
 * 1:1 TypeScript mirror of `formal/Mo2dV9/MatterLens.lean` and `engine/src/v9/matter_lens.rs`.
 */

import {
  createPosWeight,
  type MatterId,
  type PosWeight,
  type Scalar,
} from './curve_complex.ts';

export const SIMPLEX_SCALE = 1000;
export const TICKS_PER_SECOND = 254_016_000_000;

export interface LawfulLens<M, V> {
  readonly get: (m: M) => V;
  readonly put: (m: M, v: V) => M;
}

/** Lens composition (`LawfulLens.compose`) preserving GetPut, PutGet, PutPut. */
export function composeLens<A, B, C>(
  outer: LawfulLens<A, B>,
  inner: LawfulLens<B, C>,
): LawfulLens<A, C> {
  return {
    get: (a) => inner.get(outer.get(a)),
    put: (a, c) => outer.put(a, inner.put(outer.get(a), c)),
  };
}

export interface SimplexWeights {
  readonly weights: readonly number[];
}

export function createSimplexWeights(weights: readonly number[]): SimplexWeights {
  if (weights.length === 0) {
    throw new Error('SimplexWeights must have at least 1 weight');
  }
  let sum = 0;
  for (const w of weights) {
    if (!Number.isSafeInteger(w) || w < 0) {
      throw new Error(`SimplexWeights entry must be non-negative integer, got ${w}`);
    }
    sum += w;
  }
  if (sum !== SIMPLEX_SCALE) {
    throw new Error(`SimplexWeights must sum to ${SIMPLEX_SCALE}, got ${sum}`);
  }
  return { weights: [...weights] };
}

export function oneHotSimplex(k: number, active: number): SimplexWeights {
  if (!Number.isSafeInteger(k) || k <= 0 || !Number.isSafeInteger(active) || active < 0 || active >= k) {
    throw new Error(`oneHotSimplex index ${active} out of bounds for k = ${k}`);
  }
  const weights = new Array<number>(k).fill(0);
  weights[active] = SIMPLEX_SCALE;
  return { weights };
}

/** Exact integer Euclidean floor division matching Lean `Int.ediv` / Rust `i128::div_euclid`. */
function divEuclidBigInt(a: bigint, b: bigint): bigint {
  let q = a / b;
  const r = a % b;
  if (r < 0n) {
    q -= 1n;
  }
  return q;
}

/** Weighted blend reproducing anchors 100% bit-identically for `oneHotSimplex` (`anchor_reproduction_exact`). */
export function blendScalars(sw: SimplexWeights, anchors: readonly Scalar[]): Scalar {
  if (anchors.length !== sw.weights.length) {
    throw new Error(`anchor count ${anchors.length} does not match simplex dim ${sw.weights.length}`);
  }
  let acc = 0n;
  for (let i = 0; i < sw.weights.length; i++) {
    acc += BigInt(sw.weights[i]) * BigInt(anchors[i]);
  }
  return Number(divEuclidBigInt(acc, BigInt(SIMPLEX_SCALE)));
}

export type BlendDomain =
  | { readonly kind: 'isomorphic'; readonly weights: SimplexWeights }
  | { readonly kind: 'heteromorphic'; readonly count: number; readonly active: number };

export function validateBlendDomain(bd: BlendDomain): void {
  if (bd.kind === 'isomorphic') {
    createSimplexWeights(bd.weights.weights);
  } else if (
    !Number.isSafeInteger(bd.count) ||
    bd.count <= 0 ||
    !Number.isSafeInteger(bd.active) ||
    bd.active < 0 ||
    bd.active >= bd.count
  ) {
    throw new Error(`Heteromorphic BlendDomain active ${bd.active} out of bounds for count ${bd.count}`);
  }
}

export function blendDomainToSimplex(bd: BlendDomain): SimplexWeights {
  return bd.kind === 'isomorphic' ? bd.weights : oneHotSimplex(bd.count, bd.active);
}

// ---------------------------------------------------------------------------
// Standard 7 Matter Modules + LawfulLenses (RFC-003 §4)
// ---------------------------------------------------------------------------

export interface SphereRigMatter {
  readonly kind: 'sphereRig';
  readonly id: MatterId;
  readonly yaw: Scalar;
  readonly pitch: Scalar;
  readonly roll: Scalar;
  readonly anchorCount: number;
  readonly blendMode: BlendDomain;
}

export const sphereLens: LawfulLens<SphereRigMatter, readonly [Scalar, Scalar]> = {
  get: (m) => [m.yaw, m.pitch],
  put: (m, [yaw, pitch]) => ({ ...m, yaw, pitch }),
};

export interface SkeletonMatter {
  readonly kind: 'skeleton';
  readonly id: MatterId;
  readonly numVariants: number;
  readonly activeVariant: number;
  readonly jointAngles: readonly Scalar[];
  readonly boneRadii: readonly Scalar[];
  readonly bendSigns: readonly boolean[];
}

export const skeletonAnglesLens: LawfulLens<SkeletonMatter, readonly Scalar[]> = {
  get: (m) => m.jointAngles,
  put: (m, jointAngles) => ({ ...m, jointAngles: [...jointAngles] }),
};

export const skeletonVariantLens: LawfulLens<SkeletonMatter, number> = {
  get: (m) => m.activeVariant,
  put: (m, activeVariant) => ({
    ...m,
    activeVariant: m.numVariants <= 0 ? 0 : Math.max(0, Math.min(m.numVariants - 1, activeVariant)),
  }),
};

export interface Stage3DMatter {
  readonly kind: 'stage3D';
  readonly id: MatterId;
  readonly camX: Scalar;
  readonly camY: Scalar;
  readonly camZ: Scalar;
  readonly camYaw: Scalar;
  readonly camPitch: Scalar;
  readonly focusDist: number;
  readonly zNear: number;
}

export const stage3DCamPosLens: LawfulLens<Stage3DMatter, readonly [Scalar, Scalar, Scalar]> = {
  get: (m) => [m.camX, m.camY, m.camZ],
  put: (m, [camX, camY, camZ]) => ({ ...m, camX, camY, camZ }),
};

/** Near-plane projective guard (`projectPositiveWeight_exact`). */
export function projectPositiveWeight(
  wOrig: PosWeight,
  layerZ: number,
  zNear: number,
): PosWeight {
  if (!Number.isSafeInteger(layerZ) || !Number.isSafeInteger(zNear) || layerZ <= zNear) {
    throw new Error(`layerZ (${layerZ}) must be strictly greater than zNear (${zNear})`);
  }
  return createPosWeight(wOrig.value * (layerZ - zNear));
}

export interface TimelineMatter {
  readonly kind: 'timeline';
  readonly id: MatterId;
  readonly cursorTick: number;
  readonly durationTicks: number;
  readonly looping: boolean;
}

export const timelineScrubLens: LawfulLens<TimelineMatter, number> = {
  get: (m) => m.cursorTick,
  put: (m, cursorTick) => ({ ...m, cursorTick }),
};

/**
 * v9.1 Multiverse Action Timeline (`ActionTimeline`):
 * Every timeline — including the Main Timeline (`isMainDefault = true`) — is a branch
 * from the shared Frame-0 rest universe (`parentOrigin = null`) or a parent fork point.
 */
export interface ActionTimelineMatter {
  readonly kind: 'actionTimeline';
  readonly id: MatterId;
  readonly name: string;
  readonly parentOrigin: readonly [MatterId, number] | null;
  readonly isMainDefault: boolean;
  readonly cursorTick: number;
  readonly durationTicks: number;
  readonly looping: boolean;
  readonly topoEpoch: number;
}

export const actionTimelineScrubLens: LawfulLens<ActionTimelineMatter, number> = {
  get: (m) => m.cursorTick,
  put: (m, cursorTick) => ({ ...m, cursorTick }),
};

/**
 * v9.1 First-Class `FrameSelector` Line (`Visualizable` + `LawfulLens`):
 * Directly maps a control line onto `(frameTick, weight)` of a target `ActionTimeline`
 * without dummy UI proxy bones.
 */
export interface FrameSelectorMatter {
  readonly kind: 'frameSelector';
  readonly id: MatterId;
  readonly name: string;
  readonly targetTimeline: MatterId;
  readonly frameTick: number;
  readonly weight: number;
  readonly minTick: number;
  readonly maxTick: number;
}

export const frameSelectorLens: LawfulLens<FrameSelectorMatter, readonly [number, number]> = {
  get: (m) => [m.frameTick, m.weight],
  put: (m, [frameTick, weight]) => ({ ...m, frameTick, weight }),
};

/** Weighted relative-delta superposition of a single parallel `ActionTimeline` branch over Frame 0. */
export function evalWeightedDelta(restVal: Scalar, delta: Scalar, weight: number): Scalar {
  return restVal + Math.trunc((Math.trunc(weight) * delta) / SIMPLEX_SCALE);
}

/** 3D Sphere Dual-Selector Fusion for 180° Free Head Turn (1:1 mirror of Lean 4 `evalSphereDualSelector`). */
export function evalSphereDualSelector(
  restVal: Scalar,
  deltaH: Scalar,
  wH: number,
  deltaV: Scalar,
  wV: number,
  deltaCorr: Scalar,
  wCorr: number,
): Scalar {
  return (
    restVal +
    Math.trunc((Math.trunc(wH) * deltaH) / SIMPLEX_SCALE) +
    Math.trunc((Math.trunc(wV) * deltaV) / SIMPLEX_SCALE) +
    Math.trunc((Math.trunc(wCorr) * deltaCorr) / SIMPLEX_SCALE)
  );
}

/** Right-handed composite turntable rotation `R_x(pitch) ∘ R_y(yaw)` (y-up). */
export function rotXYOrtho(
  x0: number,
  y0: number,
  z0: number,
  yawRad: number,
  pitchRad: number,
): readonly [number, number, number] {
  const sy = Math.sin(yawRad);
  const cy = Math.cos(yawRad);
  const sp = Math.sin(pitchRad);
  const cp = Math.cos(pitchRad);
  const x1 = cy * x0 + sy * z0;
  const y1 = y0;
  const z1 = -sy * x0 + cy * z0;
  return [x1, cp * y1 - sp * z1, sp * y1 + cp * z1];
}

/**
 * Closed-form least-squares orthographic depth lifting (`RFC-003 §2.3.1`).
 * Recovers the unique rigid depth `zHat` from H samples `[alphaRad, hx, hy]` and
 * V samples `[betaRad, vx, vy]` relative to rest `(x0, y0)`, falling back to `zRef`
 * when `sum(sin² α) + sum(sin² β) <= 1e-12`.
 */
export function estZOrtho(
  x0: number,
  y0: number,
  zRef: number,
  hSamples: ReadonlyArray<readonly [number, number, number]>,
  vSamples: ReadonlyArray<readonly [number, number, number]>,
): number {
  let num = 0;
  let den = 0;
  for (const [alpha, hx] of hSamples) {
    const sa = Math.sin(alpha);
    const ca = Math.cos(alpha);
    num += sa * (hx - x0 * ca);
    den += sa * sa;
  }
  for (const [beta, , vy] of vSamples) {
    const sb = Math.sin(beta);
    const cb = Math.cos(beta);
    num -= sb * (vy - y0 * cb);
    den += sb * sb;
  }
  return Math.abs(den) <= 1e-12 ? zRef : num / den;
}

/**
 * Singularity-free Rigid 3D Carrier + Covariant Artistic Residual Fusion (`RFC-003 §2.3.1`):
 * `p = carrierXY + diag(1, cos pitch) * deltaH + diag(cos yaw, 1) * deltaV + (wCorr / 1000) * deltaCorr`.
 * Eliminates the `1 / weightCorr` division singularity and frees `deltaCorr` for artist 45° fixes.
 */
export function evalSphereCarrierFusionF64(
  carrierXY: readonly [number, number],
  deltaH: readonly [number, number],
  deltaV: readonly [number, number],
  yawRad: number,
  pitchRad: number,
  deltaCorr: readonly [number, number] = [0, 0],
  weightCorr = 0,
): readonly [number, number] {
  const cy = Math.cos(yawRad);
  const cp = Math.cos(pitchRad);
  const wc = Math.max(0, Math.min(SIMPLEX_SCALE, weightCorr)) / SIMPLEX_SCALE;
  return [
    carrierXY[0] + deltaH[0] + cy * deltaV[0] + wc * deltaCorr[0],
    carrierXY[1] + cp * deltaH[1] + deltaV[1] + wc * deltaCorr[1],
  ];
}

/** Fixed-point integer version of `evalSphereCarrierFusionF64` matching `Scalar` coordinates. */
export function evalSphereCarrierFusion(
  carrierXY: readonly [Scalar, Scalar],
  deltaH: readonly [Scalar, Scalar],
  deltaV: readonly [Scalar, Scalar],
  yawRad: number,
  pitchRad: number,
  deltaCorr: readonly [Scalar, Scalar] = [0, 0],
  weightCorr = 0,
): readonly [Scalar, Scalar] {
  const wy = Math.round(Math.cos(yawRad) * SIMPLEX_SCALE);
  const wp = Math.round(Math.cos(pitchRad) * SIMPLEX_SCALE);
  const wc = Math.max(0, Math.min(SIMPLEX_SCALE, Math.trunc(weightCorr)));
  return [
    carrierXY[0] + deltaH[0] + Math.trunc((wy * deltaV[0]) / SIMPLEX_SCALE) + Math.trunc((wc * deltaCorr[0]) / SIMPLEX_SCALE),
    carrierXY[1] + Math.trunc((wp * deltaH[1]) / SIMPLEX_SCALE) + deltaV[1] + Math.trunc((wc * deltaCorr[1]) / SIMPLEX_SCALE),
  ];
}

export interface SphereDualSelectorOutput {
  readonly frameH: number;
  readonly weightH: number;
  readonly frameV: number;
  readonly weightV: number;
  readonly weightCorr: number;
  /** 0=UL (yaw<0,pitch>0), 1=UR (yaw>=0,pitch>0), 2=DL (yaw<0,pitch<=0), 3=DR (yaw>=0,pitch<=0) */
  readonly quadrant: 0 | 1 | 2 | 3;
}

/**
 * Derive coupled Horizontal & Vertical `FrameSelection`s from `SphereRigMatter` `(yaw, pitch)`
 * in `[-1000, 1000]` (mapping `[-90°, +90°]`), modulating horizontal weight by spherical `cos(phi)`.
 */
export function sphereToDualSelectors(
  yaw: Scalar,
  pitch: Scalar,
  durationH: number,
  durationV: number,
): SphereDualSelectorOutput {
  const cy = Math.max(-1000, Math.min(1000, Math.trunc(yaw)));
  const cp = Math.max(-1000, Math.min(1000, Math.trunc(pitch)));
  const u = (cy + 1000) / 2000;
  const v = (cp + 1000) / 2000;
  const frameH = Math.round(u * Math.max(0, durationH));
  const frameV = Math.round(v * Math.max(0, durationV));

  // Spherical latitude contraction: horizontal circumference contracts by cos(phi) toward ±90° poles
  const phiRad = (cp / 1000) * (Math.PI / 2);
  const cosPhi = Math.max(0, Math.cos(phiRad));
  const weightH = Math.min(SIMPLEX_SCALE, Math.round(SIMPLEX_SCALE * cosPhi));
  const weightV = SIMPLEX_SCALE;
  const weightCorr = Math.min(
    SIMPLEX_SCALE,
    Math.round(SIMPLEX_SCALE * (Math.abs(cy) / 1000) * (Math.abs(cp) / 1000)),
  );

  const quadrant: 0 | 1 | 2 | 3 =
    cy < 0 ? (cp > 0 ? 0 : 2) : cp > 0 ? 1 : 3;

  return { frameH, weightH, frameV, weightV, weightCorr, quadrant };
}

export interface ParticleMatter {
  readonly kind: 'particle';
  readonly id: MatterId;
  readonly seed: number;
  readonly capacity: number;
  readonly rate: number;
}

export interface BitmapMatter {
  readonly kind: 'bitmap';
  readonly id: MatterId;
  readonly blobRef: string;
  readonly width: number;
  readonly height: number;
}

export interface PhysicsStepMatter {
  readonly kind: 'physicsStep';
  readonly id: MatterId;
  readonly damping: number;
  readonly checkpointTick: number;
}

export type Matter =
  | SphereRigMatter
  | SkeletonMatter
  | Stage3DMatter
  | TimelineMatter
  | ActionTimelineMatter
  | FrameSelectorMatter
  | ParticleMatter
  | BitmapMatter
  | PhysicsStepMatter;

export function validateMatter(m: Matter): void {
  switch (m.kind) {
    case 'sphereRig':
      validateBlendDomain(m.blendMode);
      break;
    case 'skeleton':
      if (m.numVariants <= 0 || m.activeVariant < 0 || m.activeVariant >= m.numVariants) {
        throw new Error(`SkeletonMatter ${m.id} activeVariant ${m.activeVariant} out of bounds for ${m.numVariants}`);
      }
      break;
    case 'stage3D':
      break;
    case 'timeline':
      if (!Number.isSafeInteger(m.durationTicks) || m.durationTicks < 0) {
        throw new Error(`TimelineMatter ${m.id} durationTicks must be >= 0`);
      }
      break;
    case 'actionTimeline':
      if (!Number.isSafeInteger(m.durationTicks) || m.durationTicks < 0) {
        throw new Error(`ActionTimelineMatter ${m.id} durationTicks must be >= 0`);
      }
      if (m.parentOrigin !== null && m.parentOrigin[0] === m.id) {
        throw new Error(`ActionTimelineMatter ${m.id} cannot fork from itself`);
      }
      break;
    case 'frameSelector':
      if (!Number.isSafeInteger(m.minTick) || !Number.isSafeInteger(m.maxTick) || m.minTick > m.maxTick) {
        throw new Error(`FrameSelectorMatter ${m.id} minTick (${m.minTick}) > maxTick (${m.maxTick})`);
      }
      if (!Number.isSafeInteger(m.weight) || m.weight < 0 || m.weight > SIMPLEX_SCALE) {
        throw new Error(`FrameSelectorMatter ${m.id} weight (${m.weight}) out of [0, ${SIMPLEX_SCALE}]`);
      }
      if (m.targetTimeline === m.id) {
        throw new Error(`FrameSelectorMatter ${m.id} cannot select itself`);
      }
      break;
    case 'particle':
      if (!Number.isFinite(m.rate) || m.rate < 0) {
        throw new Error(`ParticleMatter ${m.id} rate invalid: ${m.rate}`);
      }
      break;
    case 'bitmap':
      if (!m.blobRef) {
        throw new Error(`BitmapMatter ${m.id} blobRef must not be empty`);
      }
      break;
    case 'physicsStep':
      if (!Number.isFinite(m.damping) || m.damping < 0 || m.damping > 1) {
        throw new Error(`PhysicsStepMatter ${m.id} damping must be in [0, 1]`);
      }
      break;
  }
}

// ---------------------------------------------------------------------------
// WarpDAG Acyclicity & Deterministic Topological Sort (`warpDag_no_cycle`)
// ---------------------------------------------------------------------------

export interface WarpEdge {
  readonly driver: MatterId;
  readonly target: MatterId;
}

export function validateAndToposortWarpDag(
  edges: readonly WarpEdge[],
  ranks?: Readonly<Record<number, number>>,
): MatterId[] {
  if (ranks && Object.keys(ranks).length > 0) {
    for (const e of edges) {
      const rDrv = ranks[e.driver] ?? 0;
      const rTgt = ranks[e.target] ?? 0;
      if (rDrv >= rTgt) {
        throw new Error(
          `WarpDAG rank violation on ${e.driver} -> ${e.target} (rank ${rDrv} >= ${rTgt})`,
        );
      }
    }
  }

  const nodes = new Set<MatterId>();
  const adj = new Map<MatterId, MatterId[]>();
  const inDeg = new Map<MatterId, number>();

  for (const e of edges) {
    if (e.driver === e.target) {
      throw new Error(`WarpDAG self-loop cycle on MatterId ${e.driver}`);
    }
    nodes.add(e.driver);
    nodes.add(e.target);
    const list = adj.get(e.driver) ?? [];
    list.push(e.target);
    adj.set(e.driver, list);
    inDeg.set(e.target, (inDeg.get(e.target) ?? 0) + 1);
    if (!inDeg.has(e.driver)) inDeg.set(e.driver, 0);
  }

  const ready: MatterId[] = [...nodes]
    .filter((id) => (inDeg.get(id) ?? 0) === 0)
    .sort((a, b) => a - b);

  const order: MatterId[] = [];
  while (ready.length > 0) {
    const cur = ready.shift()!;
    order.push(cur);
    const neighbors = [...(adj.get(cur) ?? [])].sort((a, b) => a - b);
    for (const v of neighbors) {
      const nextDeg = (inDeg.get(v) ?? 0) - 1;
      inDeg.set(v, nextDeg);
      if (nextDeg === 0) {
        ready.push(v);
        ready.sort((a, b) => a - b);
      }
    }
  }

  if (order.length !== nodes.size) {
    throw new Error('WarpDAG contains a directed cycle (violates warpDag_no_cycle)');
  }
  return order;
}
