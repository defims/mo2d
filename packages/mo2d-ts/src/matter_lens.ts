// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * mo2d v9.0 Axiom 3 — Invisible `Matter`, Composable `LawfulLens`, Unified `BlendSpace` & Acyclic `WarpDAG`.
 *
 * 1:1 TypeScript mirror of `formal/Mo2dV9/MatterLens.lean` and `engine/src/v9/matter_lens.rs`.
 */

import {
  createPosWeight,
  type MatterId,
  type NodeId,
  type PosWeight,
  type Scalar,
  type VertexId,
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

// ---------------------------------------------------------------------------
// v9.1 M6 Sparse `Track<τ>` Keyframes & Keyframe Protection (`RFC-003 §2.5`)
// ---------------------------------------------------------------------------

/** Domain discipline for a sparse track: continuous `.isomorphic` vs discrete `.heteromorphic`. */
export type TrackDomain = 'isomorphic' | 'heteromorphic';

/** Interpolation easing leaving a sparse keyframe (`x1, x2 ∈ [0, 1000]`). */
export type TrackEasing =
  | { readonly kind: 'linear' }
  | {
      readonly kind: 'cubicBezier';
      readonly x1: number;
      readonly y1: number;
      readonly x2: number;
      readonly y2: number;
    }
  | { readonly kind: 'step' };

/** Canonical addressable target of a sparse `Track<τ>`. */
export type TrackTarget =
  | { readonly kind: 'vertexDelta'; readonly vertexId: VertexId }
  | { readonly kind: 'sceneVisible'; readonly nodeId: NodeId }
  | { readonly kind: 'sceneOpacity'; readonly nodeId: NodeId }
  | { readonly kind: 'portValue'; readonly portId: string };

/** Typed value stored at a sparse keyframe. */
export type TrackKeyValue =
  | { readonly kind: 'scalar'; readonly value: Scalar }
  | { readonly kind: 'vec3'; readonly dx: Scalar; readonly dy: Scalar; readonly drho: Scalar }
  | { readonly kind: 'bool'; readonly value: boolean };

/** Single sparse keyframe at `tick >= 0`. */
export interface SparseKeyframe {
  readonly tick: number;
  readonly value: TrackKeyValue;
  readonly easing: TrackEasing;
}

/** Unique canonical address of a keyframe for `humanProtectedKeyframes` protection. */
export interface KeyframeAddress {
  readonly timelineId: MatterId;
  readonly targetKey: string;
  readonly tick: number;
}

/** Sparse, strictly ascending keyframe track attached to an `ActionTimelineMatter`. */
export interface SparseTrack {
  readonly target: TrackTarget;
  readonly domain: TrackDomain;
  readonly keys: readonly SparseKeyframe[];
}

export function trackTargetCanonicalKey(target: TrackTarget): string {
  switch (target.kind) {
    case 'vertexDelta':
      return `vertexDelta:${target.vertexId}`;
    case 'sceneVisible':
      return `sceneVisible:${target.nodeId}`;
    case 'sceneOpacity':
      return `sceneOpacity:${target.nodeId}`;
    case 'portValue':
      return `portValue:${target.portId}`;
  }
}

export function compareKeyframeAddress(a: KeyframeAddress, b: KeyframeAddress): number {
  if (a.timelineId !== b.timelineId) return a.timelineId - b.timelineId;
  if (a.targetKey !== b.targetKey) return a.targetKey < b.targetKey ? -1 : 1;
  return a.tick - b.tick;
}

export function keyframeAddressEquals(a: KeyframeAddress, b: KeyframeAddress): boolean {
  return a.timelineId === b.timelineId && a.targetKey === b.targetKey && a.tick === b.tick;
}

export function validateTrackEasing(easing: TrackEasing, domain: TrackDomain): void {
  if (domain === 'heteromorphic' && easing.kind !== 'step') {
    throw new Error(
      `Heteromorphic track forbids continuous easing '${easing.kind}' (must be 'step')`,
    );
  }
  if (easing.kind === 'cubicBezier') {
    if (
      !Number.isSafeInteger(easing.x1) ||
      !Number.isSafeInteger(easing.x2) ||
      !Number.isSafeInteger(easing.y1) ||
      !Number.isSafeInteger(easing.y2) ||
      easing.x1 < 0 ||
      easing.x1 > SIMPLEX_SCALE ||
      easing.x2 < 0 ||
      easing.x2 > SIMPLEX_SCALE
    ) {
      throw new Error(
        `CubicBezier easing x1/x2 must be integers in [0, ${SIMPLEX_SCALE}], got (${easing.x1}, ${easing.x2})`,
      );
    }
  }
}

export function validateTrackKeyValue(
  target: TrackTarget,
  domain: TrackDomain,
  value: TrackKeyValue,
): void {
  switch (target.kind) {
    case 'vertexDelta':
      if (value.kind !== 'vec3') {
        throw new Error(`vertexDelta track requires 'vec3' value, got '${value.kind}'`);
      }
      break;
    case 'sceneVisible':
      if (domain !== 'heteromorphic') {
        throw new Error(`sceneVisible track must use 'heteromorphic' domain`);
      }
      if (value.kind !== 'bool') {
        throw new Error(`sceneVisible track requires 'bool' value, got '${value.kind}'`);
      }
      break;
    case 'sceneOpacity':
      if (value.kind !== 'scalar') {
        throw new Error(`sceneOpacity track requires 'scalar' value, got '${value.kind}'`);
      }
      if (value.value < 0 || value.value > SIMPLEX_SCALE) {
        throw new Error(`sceneOpacity key value ${value.value} out of [0, ${SIMPLEX_SCALE}]`);
      }
      break;
    case 'portValue':
      if (!target.portId) {
        throw new Error('portValue track portId must not be empty');
      }
      if (value.kind !== 'scalar' && value.kind !== 'bool') {
        throw new Error(`portValue track requires 'scalar' or 'bool' value, got '${value.kind}'`);
      }
      break;
  }
}

export function validateSparseTrack(track: SparseTrack): void {
  if (track.domain !== 'isomorphic' && track.domain !== 'heteromorphic') {
    throw new Error(`Unknown TrackDomain '${String(track.domain)}'`);
  }
  if (track.target.kind === 'sceneVisible' && track.domain !== 'heteromorphic') {
    throw new Error('sceneVisible track must be heteromorphic');
  }
  if (track.target.kind === 'portValue' && !track.target.portId) {
    throw new Error('portValue track portId must not be empty');
  }
  let prevTick = -1;
  for (let i = 0; i < track.keys.length; i++) {
    const k = track.keys[i];
    if (!Number.isSafeInteger(k.tick) || k.tick < 0) {
      throw new Error(`SparseTrack key[${i}] tick must be integer >= 0, got ${k.tick}`);
    }
    if (i > 0 && k.tick <= prevTick) {
      throw new Error(
        `SparseTrack keys must be strictly ascending: key[${i}] tick ${k.tick} <= ${prevTick}`,
      );
    }
    prevTick = k.tick;
    validateTrackEasing(k.easing, track.domain);
    validateTrackKeyValue(track.target, track.domain, k.value);
  }
}

/**
 * Solve unit cubic Bézier easing `y(t)` at horizontal progress `u ∈ [0, 1]`
 * with control handles `P1 = (x1/1000, y1/1000)`, `P2 = (x2/1000, y2/1000)`.
 * Exact 1:1 mirror of Rust `eval_cubic_bezier_easing`.
 */
export function evalCubicBezierEasing(
  u: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  const cx1 = x1 / SIMPLEX_SCALE;
  const cy1 = y1 / SIMPLEX_SCALE;
  const cx2 = x2 / SIMPLEX_SCALE;
  const cy2 = y2 / SIMPLEX_SCALE;

  const sampleX = (t: number): number => {
    const mt = 1 - t;
    return 3 * mt * mt * t * cx1 + 3 * mt * t * t * cx2 + t * t * t;
  };
  const sampleDX = (t: number): number => {
    const mt = 1 - t;
    return 3 * mt * mt * cx1 + 6 * mt * t * (cx2 - cx1) + 3 * t * t * (1 - cx2);
  };
  const sampleY = (t: number): number => {
    const mt = 1 - t;
    return 3 * mt * mt * t * cy1 + 3 * mt * t * t * cy2 + t * t * t;
  };

  let lo = 0;
  let hi = 1;
  let t = u;
  for (let i = 0; i < 8; i++) {
    const x = sampleX(t) - u;
    if (Math.abs(x) < 1e-7) break;
    const dx = sampleDX(t);
    if (Math.abs(dx) < 1e-7) break;
    const next = t - x / dx;
    if (next <= lo || next >= hi) {
      if (x < 0) lo = t;
      else hi = t;
      t = 0.5 * (lo + hi);
    } else {
      t = next;
    }
  }
  for (let i = 0; i < 12; i++) {
    const x = sampleX(t) - u;
    if (Math.abs(x) < 1e-7) break;
    if (x < 0) lo = t;
    else hi = t;
    t = 0.5 * (lo + hi);
  }
  return sampleY(t);
}

/**
 * O(log K) deterministic sparse track evaluator.
 * - Returns `null` when `track.keys.length === 0` (explicit empty sparse track).
 * - Clamps to first key before `keys[0].tick` and last key at/after `keys[last].tick`.
 * - `.heteromorphic` or `step` easing strictly holds left key value with zero intermediate blend.
 * - `.isomorphic` interpolates `linear` or `cubicBezier` between adjacent keys.
 */
export function evalSparseTrackAt(track: SparseTrack, tick: number): TrackKeyValue | null {
  const keys = track.keys;
  if (keys.length === 0) return null;
  if (tick <= keys[0].tick) return keys[0].value;
  if (tick >= keys[keys.length - 1].tick) return keys[keys.length - 1].value;

  // Binary search for greatest index `lo` such that `keys[lo].tick <= tick`
  let lo = 0;
  let hi = keys.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (keys[mid].tick <= tick) lo = mid;
    else hi = mid;
  }

  const k0 = keys[lo];
  const k1 = keys[hi];
  if (tick === k0.tick) return k0.value;
  if (tick === k1.tick) return k1.value;
  if (track.domain === 'heteromorphic' || k0.easing.kind === 'step') {
    return k0.value;
  }

  const span = k1.tick - k0.tick;
  if (span <= 0) return k0.value;
  const u = (tick - k0.tick) / span;
  const factor =
    k0.easing.kind === 'linear'
      ? u
      : evalCubicBezierEasing(u, k0.easing.x1, k0.easing.y1, k0.easing.x2, k0.easing.y2);

  if (k0.value.kind === 'scalar' && k1.value.kind === 'scalar') {
    return {
      kind: 'scalar',
      value: Math.round(k0.value.value + factor * (k1.value.value - k0.value.value)),
    };
  }
  if (k0.value.kind === 'vec3' && k1.value.kind === 'vec3') {
    return {
      kind: 'vec3',
      dx: Math.round(k0.value.dx + factor * (k1.value.dx - k0.value.dx)),
      dy: Math.round(k0.value.dy + factor * (k1.value.dy - k0.value.dy)),
      drho: Math.round(k0.value.drho + factor * (k1.value.drho - k0.value.drho)),
    };
  }
  return k0.value;
}

/** Insert or replace a keyframe in a `SparseTrack`, preserving strict ascending tick order. */
export function upsertSparseTrackKey(track: SparseTrack, key: SparseKeyframe): SparseTrack {
  validateTrackEasing(key.easing, track.domain);
  validateTrackKeyValue(track.target, track.domain, key.value);
  if (!Number.isSafeInteger(key.tick) || key.tick < 0) {
    throw new Error(`SparseKeyframe tick must be integer >= 0, got ${key.tick}`);
  }
  const filtered = track.keys.filter((k) => k.tick !== key.tick);
  const nextKeys = [...filtered, key].sort((a, b) => a.tick - b.tick);
  return { ...track, keys: nextKeys };
}

/** Remove the keyframe at `tick` from a `SparseTrack`. */
export function removeSparseTrackKey(track: SparseTrack, tick: number): SparseTrack {
  return {
    ...track,
    keys: track.keys.filter((k) => k.tick !== tick),
  };
}

/**
 * v9.1 Multiverse Action Timeline (`ActionTimeline`):
 * Every timeline — including the Main Timeline (`isMainDefault = true`) — is a branch
 * from the shared Frame-0 rest universe (`parentOrigin = null`) or a parent fork point.
 * Optionally carries sparse `Track<τ>` keyframe channels for human/AI animation overrides.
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
  readonly tracks?: readonly SparseTrack[];
}

export const actionTimelineScrubLens: LawfulLens<ActionTimelineMatter, number> = {
  get: (m) => m.cursorTick,
  put: (m, cursorTick) => ({ ...m, cursorTick }),
};

/**
 * Per-slot affine composition semantics inside a `FrameSelector` stack:
 * - `'relative'` (`+`): add delta relative to Frame 0 rest state (`S_k = S_{k-1} + w_k · (P_k - P_0)`).
 * - `'absolute'` (`=`): override/lerp toward current frame value (`S_k = (1 - w_k) · S_{k-1} + w_k · P_k`).
 */
export type SlotBlendMode = 'relative' | 'absolute';

/** Single timeline selection slot contained inside a multi-timeline `FrameSelectorMatter`. */
export interface FrameSelectorEntry {
  readonly timelineId: MatterId;
  readonly frameTick: number;
  readonly weight: number;
  readonly minTick?: number;
  readonly maxTick?: number;
  /** Composition mode for this reference slot (defaults to `'relative'`). */
  readonly blendMode?: SlotBlendMode;
}

export function getSlotBlendMode(entry: FrameSelectorEntry): SlotBlendMode {
  return entry.blendMode ?? 'relative';
}

/**
 * v9.1 First-Class `FrameSelector` Container (`Visualizable` + `LawfulLens`):
 * Ordered composition stack of parallel `ActionTimeline` reference slots `(timelineId, frameTick, weight, blendMode)`
 * evaluated via per-slot affine maps (relative Frame-0 delta superposition or absolute frame-value override).
 * `entries` is the single source of truth; legacy scalar fields (`targetTimeline`, `frameTick`,
 * `weight`, `minTick`, `maxTick`) are kept derived/synchronized for wire compatibility.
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
  /** Authoritative ordered stack of `ActionTimeline` reference slots inside this `FrameSelector`. */
  readonly entries?: readonly FrameSelectorEntry[];
}

export function getFrameSelectorEntries(m: FrameSelectorMatter): readonly FrameSelectorEntry[] {
  if (m.entries && m.entries.length > 0) return m.entries;
  return [
    {
      timelineId: m.targetTimeline,
      frameTick: m.frameTick,
      weight: m.weight,
      minTick: m.minTick,
      maxTick: m.maxTick,
    },
  ];
}

function syncPrimaryFieldsFromEntries(
  m: FrameSelectorMatter,
  nextEntries: readonly FrameSelectorEntry[],
): FrameSelectorMatter {
  const primary =
    nextEntries.find((e) => e.weight > 0) ??
    nextEntries[0] ?? {
      timelineId: m.targetTimeline,
      frameTick: m.frameTick,
      weight: m.weight,
      minTick: m.minTick,
      maxTick: m.maxTick,
    };
  return {
    ...m,
    targetTimeline: primary.timelineId,
    frameTick: primary.frameTick,
    weight: primary.weight,
    entries: nextEntries,
  };
}

export function putFrameSelectorEntry(
  m: FrameSelectorMatter,
  timelineId: MatterId,
  frameTick: number,
  weight: number,
): FrameSelectorMatter {
  const clampedTick = Math.max(m.minTick, Math.min(m.maxTick, Math.round(frameTick)));
  const clampedWeight = Math.max(0, Math.min(SIMPLEX_SCALE, Math.round(weight)));
  const curEntries = getFrameSelectorEntries(m);
  let found = false;
  const nextEntries = curEntries.map((e) => {
    if (e.timelineId === timelineId) {
      found = true;
      const lo = e.minTick ?? m.minTick;
      const hi = e.maxTick ?? m.maxTick;
      return {
        ...e,
        frameTick: Math.max(lo, Math.min(hi, Math.round(frameTick))),
        weight: clampedWeight,
      };
    }
    return e;
  });
  if (!found) {
    nextEntries.push({
      timelineId,
      frameTick: clampedTick,
      weight: clampedWeight,
      minTick: m.minTick,
      maxTick: m.maxTick,
    });
  }
  return syncPrimaryFieldsFromEntries(m, nextEntries);
}

/**
 * Indexed `LawfulLens` addressing ANY `timelineId` slot inside a multi-timeline `FrameSelector`.
 * Satisfies GetPut, PutGet, and PutPut across all timelines without touching sibling slots.
 */
export function frameSelectorEntryLens(
  timelineId: MatterId,
): LawfulLens<FrameSelectorMatter, readonly [number, number]> {
  return {
    get: (m) => {
      const entry = getFrameSelectorEntries(m).find((e) => e.timelineId === timelineId);
      return entry ? [entry.frameTick, entry.weight] : [m.frameTick, 0];
    },
    put: (m, [frameTick, weight]) => putFrameSelectorEntry(m, timelineId, frameTick, weight),
  };
}

/** Full-container `LawfulLens` over all reference slots in a `FrameSelector`. */
export const frameSelectorEntriesLens: LawfulLens<
  FrameSelectorMatter,
  readonly FrameSelectorEntry[]
> = {
  get: (m) => getFrameSelectorEntries(m),
  put: (m, nextEntries) => syncPrimaryFieldsFromEntries(m, nextEntries),
};

export const frameSelectorLens: LawfulLens<FrameSelectorMatter, readonly [number, number]> = {
  get: (m) => {
    const entries = getFrameSelectorEntries(m);
    const primary = entries.find((e) => e.timelineId === m.targetTimeline) ?? entries[0];
    return primary ? [primary.frameTick, primary.weight] : [m.frameTick, m.weight];
  },
  put: (m, [frameTick, weight]) => ({
    ...m,
    frameTick,
    weight,
    ...(m.entries && m.entries.length > 0
      ? {
          entries: m.entries.map((e, i) =>
            e.timelineId === m.targetTimeline ||
            (i === 0 && !m.entries!.some((x) => x.timelineId === m.targetTimeline))
              ? { ...e, frameTick, weight }
              : e,
          ),
        }
      : {}),
  }),
};

/** Weighted relative-delta superposition of a single parallel `ActionTimeline` branch over Frame 0. */
export function evalWeightedDelta(restVal: Scalar, delta: Scalar, weight: number): Scalar {
  return restVal + Math.trunc((Math.trunc(weight) * delta) / SIMPLEX_SCALE);
}

/**
 * Collapse an ordered `FrameSelector` slot stack over Frame 0 rest state via per-slot affine fold:
 * - `'relative'` (`+`): `S_k = S_{k-1} + trunc(w_k * delta_k / 1000)` (delta from Frame 0)
 * - `'absolute'` (`=`): `S_k = S_{k-1} + trunc(w_k * ((restVal + delta_k) - S_{k-1}) / 1000)` (lerp/override to current frame value)
 * Returning `undefined` from `evalDelta` indicates an unkeyed sparse channel, which passes `S_{k-1}` through untouched.
 */
export function evalFrameSelectorCollapse(
  restVal: Scalar,
  entries: readonly FrameSelectorEntry[],
  evalDelta: (timelineId: MatterId, frameTick: number) => Scalar | undefined,
): Scalar {
  let acc = restVal;
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const w = Math.max(0, Math.min(SIMPLEX_SCALE, Math.trunc(entry.weight)));
    if (w <= 0) continue;
    const delta = evalDelta(entry.timelineId, entry.frameTick);
    if (delta === undefined) continue;
    if (entry.blendMode === 'absolute') {
      const target = restVal + delta;
      acc += Math.trunc((w * (target - acc)) / SIMPLEX_SCALE);
    } else {
      acc += Math.trunc((w * delta) / SIMPLEX_SCALE);
    }
  }
  return acc;
}

/** Floating-point variant of `evalFrameSelectorCollapse` for continuous angular/SVF channels. */
export function evalFrameSelectorCollapseF64(
  restVal: number,
  entries: readonly FrameSelectorEntry[],
  evalDelta: (timelineId: MatterId, frameTick: number) => number | undefined,
): number {
  let acc = restVal;
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const w = Math.max(0, Math.min(SIMPLEX_SCALE, Math.trunc(entry.weight)));
    if (w <= 0) continue;
    const delta = evalDelta(entry.timelineId, entry.frameTick);
    if (delta === undefined) continue;
    const alpha = w / SIMPLEX_SCALE;
    if (entry.blendMode === 'absolute') {
      const target = restVal + delta;
      acc += alpha * (target - acc);
    } else {
      acc += alpha * delta;
    }
  }
  return acc;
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
    case 'actionTimeline': {
      if (!Number.isSafeInteger(m.durationTicks) || m.durationTicks < 0) {
        throw new Error(`ActionTimelineMatter ${m.id} durationTicks must be >= 0`);
      }
      if (m.parentOrigin !== null && m.parentOrigin[0] === m.id) {
        throw new Error(`ActionTimelineMatter ${m.id} cannot fork from itself`);
      }
      if (m.tracks && m.tracks.length > 0) {
        const seenTargets = new Set<string>();
        for (const tr of m.tracks) {
          validateSparseTrack(tr);
          const tk = trackTargetCanonicalKey(tr.target);
          if (seenTargets.has(tk)) {
            throw new Error(`ActionTimelineMatter ${m.id} has duplicate track target '${tk}'`);
          }
          seenTargets.add(tk);
        }
      }
      break;
    }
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
      if (m.entries) {
        const seenTl = new Set<number>();
        for (const e of m.entries) {
          if (e.timelineId === m.id) {
            throw new Error(`FrameSelectorMatter ${m.id} entry cannot select itself`);
          }
          if (seenTl.has(e.timelineId)) {
            throw new Error(`FrameSelectorMatter ${m.id} has duplicate timelineId ${e.timelineId}`);
          }
          seenTl.add(e.timelineId);
          if (!Number.isSafeInteger(e.weight) || e.weight < 0 || e.weight > SIMPLEX_SCALE) {
            throw new Error(
              `FrameSelectorMatter ${m.id} entry timeline ${e.timelineId} weight (${e.weight}) out of [0, ${SIMPLEX_SCALE}]`,
            );
          }
          const lo = e.minTick ?? m.minTick;
          const hi = e.maxTick ?? m.maxTick;
          if (!Number.isSafeInteger(lo) || !Number.isSafeInteger(hi) || lo > hi) {
            throw new Error(
              `FrameSelectorMatter ${m.id} entry timeline ${e.timelineId} minTick (${lo}) > maxTick (${hi})`,
            );
          }
          if (
            e.blendMode !== undefined &&
            e.blendMode !== 'relative' &&
            e.blendMode !== 'absolute'
          ) {
            throw new Error(
              `FrameSelectorMatter ${m.id} entry timeline ${e.timelineId} invalid blendMode: ${String(e.blendMode)}`,
            );
          }
        }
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
