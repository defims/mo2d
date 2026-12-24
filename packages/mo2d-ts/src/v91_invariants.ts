// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * mo2d v9.1 Runtime Invariant Guards & Type Boundaries (Whitepaper v9.1 §6.4).
 *
 * Executable TypeScript enforcement for the three proposed formal targets:
 *   1. `single_sink_no_direct_carrier_rgb` — 3D carrier emits pure geometry/normal/depth/light
 *      channels (`CarrierChannelOnly`, zero RGB) and may only turn into final RGBA through
 *      `evalSingleStylizedSink`.
 *   2. `binding_single_source_of_truth` — single mother curve `c` binds shared `+c / -c`
 *      zero-gap seams and separated complementary tear lips `T_L(c) / T_R(c)` with zero
 *      duplicated data-twin vertices/edges in stored `world.complex`.
 *   3. `timeline_topo_invariant` — scrubbing any `ActionTimeline` across `[0, T]`
 *      (including `.heteromorphic` step visibility switches) never mutates `CurveComplex`
 *      topology counts, `topoEpoch`, or protected keyframes.
 */

import { type EdgeId, type FaceId, type RgbaF64, type Scalar, type VertexId } from './curve_complex.ts';
import { type ActionTimelineMatter, type Matter } from './matter_lens.ts';
import { type WorldStateV9 } from './world_machine.ts';

// ---------------------------------------------------------------------------
// 1. `single_sink_no_direct_carrier_rgb`
// ---------------------------------------------------------------------------

/**
 * Pure 3D carrier output channel (`P, N_eff, Z, L`).
 * The forbidden `rgb?: never` / `rgba?: never` properties ensure TypeScript rejects
 * any attempt to pass direct carrier RGB lighting past the unified 2D stylized sink.
 */
export interface CarrierChannelOnly {
  readonly __brand: 'mo2d.carrier.no_direct_rgb';
  readonly posX: number;
  readonly posY: number;
  readonly depthZ: number;
  readonly normalX: number;
  readonly normalY: number;
  readonly normalZ: number;
  readonly lightFactor: number;
  readonly rgb?: never;
  readonly rgba?: never;
  readonly color?: never;
}

export function createCarrierChannel(
  posX: number,
  posY: number,
  depthZ: number,
  nx: number,
  ny: number,
  nz: number,
  lightFactor: number,
): CarrierChannelOnly {
  const len = Math.max(1e-6, Math.hypot(nx, ny, nz));
  return {
    __brand: 'mo2d.carrier.no_direct_rgb',
    posX,
    posY,
    depthZ,
    normalX: nx / len,
    normalY: ny / len,
    normalZ: nz / len,
    lightFactor: Math.max(0, Math.min(2, lightFactor)),
  };
}

export interface StylizedSinkParams {
  readonly baseStrokeRgba: RgbaF64;
  readonly shadowTint: readonly [number, number, number];
  readonly keyTint: readonly [number, number, number];
  readonly rimTint: readonly [number, number, number];
  readonly celTerminator: number;
  readonly rimStrength: number;
}

/**
 * Single unified 2D stylized rendering sink.
 * This is the sole path allowed to transform a `CarrierChannelOnly` signal into RGBA.
 */
export function evalSingleStylizedSink(
  carrier: CarrierChannelOnly,
  params: StylizedSinkParams,
): RgbaF64 {
  // Guard at runtime too in case untyped JS injects a direct color field
  const raw = carrier as unknown as Record<string, unknown>;
  if ('rgb' in raw || 'rgba' in raw || 'color' in raw) {
    throw new Error('single_sink_no_direct_carrier_rgb violated: carrier carried direct color payload');
  }
  const ndotl = Math.max(0, Math.min(1, carrier.lightFactor));
  const band = ndotl >= params.celTerminator ? 1.0 : 0.0;
  const fresnel = Math.pow(Math.max(0, 1 - Math.abs(carrier.normalZ)), 2.2) * params.rimStrength;
  const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));

  const r = clamp01(
    params.baseStrokeRgba[0] * (band * params.keyTint[0] + (1 - band) * params.shadowTint[0]) +
      fresnel * params.rimTint[0] * 0.35,
  );
  const g = clamp01(
    params.baseStrokeRgba[1] * (band * params.keyTint[1] + (1 - band) * params.shadowTint[1]) +
      fresnel * params.rimTint[1] * 0.35,
  );
  const b = clamp01(
    params.baseStrokeRgba[2] * (band * params.keyTint[2] + (1 - band) * params.shadowTint[2]) +
      fresnel * params.rimTint[2] * 0.35,
  );
  return [r, g, b, params.baseStrokeRgba[3]];
}

// ---------------------------------------------------------------------------
// 2. `binding_single_source_of_truth`
// ---------------------------------------------------------------------------

export interface BindingInvariantResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly sharedSeamEdgeCount: number;
  readonly maxComplementaryErr: number;
}

/**
 * Verify that `leftFaceId` and `rightFaceId` share the exact canonical mother-curve seam
 * (`+c / -c`, zero data-twin) inside stored `world.complex`, and when rendered parted as
 * `lipLeft` / `lipRight` relative to `motherPts`, both lips stay strictly complementary
 * around `c` (`(L_i + R_i) / 2 == c_i`).
 */
export function verifyBindingSingleSourceOfTruth(
  world: WorldStateV9,
  leftFaceId: FaceId,
  rightFaceId: FaceId,
  seamEdgeIds: readonly EdgeId[],
  seamVertexIds: readonly VertexId[],
  rendered?: {
    readonly motherPts: readonly (readonly [number, number])[];
    readonly lipLeft: readonly (readonly [number, number])[];
    readonly lipRight: readonly (readonly [number, number])[];
    readonly tolerance?: number;
  },
): BindingInvariantResult {
  const leftFace = world.complex.faces.find((f) => f.id === leftFaceId);
  const rightFace = world.complex.faces.find((f) => f.id === rightFaceId);
  if (!leftFace || !rightFace) {
    return { ok: false, reason: 'missing_left_or_right_face', sharedSeamEdgeCount: 0, maxComplementaryErr: Infinity };
  }

  const leftEdgeDir = new Map<EdgeId, boolean>();
  for (const he of leftFace.halfEdges) leftEdgeDir.set(he.edge, he.forward);
  const rightEdgeDir = new Map<EdgeId, boolean>();
  for (const he of rightFace.halfEdges) rightEdgeDir.set(he.edge, he.forward);

  let sharedCount = 0;
  for (const eid of seamEdgeIds) {
    const lDir = leftEdgeDir.get(eid);
    const rDir = rightEdgeDir.get(eid);
    if (lDir === undefined || rDir === undefined) {
      return {
        ok: false,
        reason: `edge_${eid}_not_shared_by_both_faces`,
        sharedSeamEdgeCount: sharedCount,
        maxComplementaryErr: Infinity,
      };
    }
    if (lDir === rDir) {
      return {
        ok: false,
        reason: `edge_${eid}_same_orientation_expected_opposite_plus_minus_c`,
        sharedSeamEdgeCount: sharedCount,
        maxComplementaryErr: Infinity,
      };
    }
    sharedCount++;
  }

  // Zero stored coordinate twin on seam vertices (unique IDs, no duplicate entries)
  const uniqueSeamV = new Set<VertexId>(seamVertexIds);
  if (uniqueSeamV.size !== seamVertexIds.length) {
    return {
      ok: false,
      reason: 'duplicate_seam_vertex_id_in_mother_curve',
      sharedSeamEdgeCount: sharedCount,
      maxComplementaryErr: Infinity,
    };
  }

  // When rendered separated as T_L(c) / T_R(c), verify strict midpoint complementarity around c
  let maxErr = 0;
  if (rendered) {
    const { motherPts, lipLeft, lipRight, tolerance = 1e-6 } = rendered;
    if (motherPts.length !== lipLeft.length || motherPts.length !== lipRight.length) {
      return {
        ok: false,
        reason: 'rendered_lip_length_mismatch',
        sharedSeamEdgeCount: sharedCount,
        maxComplementaryErr: Infinity,
      };
    }
    for (let i = 0; i < motherPts.length; i++) {
      const mx = (lipLeft[i][0] + lipRight[i][0]) * 0.5;
      const my = (lipLeft[i][1] + lipRight[i][1]) * 0.5;
      const err = Math.hypot(mx - motherPts[i][0], my - motherPts[i][1]);
      if (err > maxErr) maxErr = err;
    }
    if (maxErr > tolerance) {
      return {
        ok: false,
        reason: `complementary_lip_drift_${maxErr.toFixed(4)}`,
        sharedSeamEdgeCount: sharedCount,
        maxComplementaryErr: maxErr,
      };
    }
  }

  return { ok: true, sharedSeamEdgeCount: sharedCount, maxComplementaryErr: maxErr };
}

// ---------------------------------------------------------------------------
// 3. `timeline_topo_invariant`
// ---------------------------------------------------------------------------

export interface TimelineTopoInvariantResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly samplesChecked: number;
  readonly baseTopoEpochs: Readonly<Record<string, number>>;
}

function captureTopoSignature(world: WorldStateV9): string {
  const vEpochs = world.complex.vertices.map((v) => `${v.id}:${v.topoEpoch}`).join(',');
  const eEpochs = world.complex.edges.map((e) => `${e.id}:${e.topoEpoch}`).join(',');
  const fEpochs = world.complex.faces.map((f) => `${f.id}:${f.topoEpoch}`).join(',');
  const tEpochs = world.matters
    .filter((m): m is ActionTimelineMatter => m.kind === 'actionTimeline')
    .map((m) => `${m.id}:${m.topoEpoch}`)
    .join(',');
  const protectedKf = (world.humanProtectedKeyframes ?? [])
    .map((k) => `${k.timelineId}:${k.targetKey}:${k.tick}`)
    .sort()
    .join('|');
  return [
    `V=${world.complex.vertices.length}`,
    `E=${world.complex.edges.length}`,
    `F=${world.complex.faces.length}`,
    `VE=${vEpochs}`,
    `EE=${eEpochs}`,
    `FE=${fEpochs}`,
    `TE=${tEpochs}`,
    `PKF=${protectedKf}`,
  ].join(';');
}

/**
 * Verify `timeline_topo_invariant` across a set of sampled ticks on a world evaluator:
 * scrubbing timelines and toggling `.heteromorphic` step-visibility tracks must NEVER
 * alter `CurveComplex` topology counts, any `topoEpoch`, or `humanProtectedKeyframes`.
 */
export function verifyTimelineTopoInvariant(
  world: WorldStateV9,
  ticks: readonly Scalar[],
  stepAtTick: (tick: Scalar) => WorldStateV9,
): TimelineTopoInvariantResult {
  const baseSig = captureTopoSignature(world);
  const baseTopoEpochs: Record<string, number> = {};
  for (const m of world.matters) {
    if (m.kind === 'actionTimeline') {
      baseTopoEpochs[`timeline:${m.id}`] = m.topoEpoch;
    }
  }

  for (const tick of ticks) {
    const sampled = stepAtTick(tick);
    const sig = captureTopoSignature(sampled);
    if (sig !== baseSig) {
      return {
        ok: false,
        reason: `topology_or_protected_keyframe_mutated_at_tick_${tick}`,
        samplesChecked: ticks.indexOf(tick) + 1,
        baseTopoEpochs,
      };
    }
  }

  return { ok: true, samplesChecked: ticks.length, baseTopoEpochs };
}

/** Helper checking whether a matter list contains an actionTimeline matching `id` at `topoEpoch`. */
export function getTimelineTopoEpoch(matters: readonly Matter[], timelineId: number): number | undefined {
  const hit = matters.find((m): m is ActionTimelineMatter => m.kind === 'actionTimeline' && m.id === timelineId);
  return hit?.topoEpoch;
}
