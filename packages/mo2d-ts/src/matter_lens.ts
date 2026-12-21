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
