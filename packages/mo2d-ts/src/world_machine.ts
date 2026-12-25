// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * mo2d v9.0 Unified World State Machine (`WorldMachine`) & MVCC Branching.
 *
 * 1:1 TypeScript mirror of `formal/Mo2dV9/WorldMachine.lean` and `engine/src/v9/world_machine.rs`.
 */

import {
  applyAssetOp,
  findAssetPort,
  portAcceptsValue,
  validateEncapsulatedAsset,
  validatePortSpec,
  type AgentKind,
  type Capability,
  type EncapsulatedAsset,
  type PortSpec,
} from './cocreate_caps.ts';
import {
  computeRationalSplit,
  createPosWeight,
  deformComplexVertex,
  emptyCurveComplex,
  findEdge,
  findFace,
  findVertex,
  splitComplexEdge,
  validateBilateralColor,
  validateCurveComplex,
  type BilateralColor,
  type CurveComplex,
  type EdgeId,
  type Epoch,
  type FaceId,
  type MatterId,
  type NodeId,
  type PortId,
  type PosWeight,
  type Scalar,
  type Vertex,
  type VertexDelta,
  type VertexId,
} from './curve_complex.ts';
import {
  compareKeyframeAddress,
  keyframeAddressEquals,
  removeSparseTrackKey,
  trackTargetCanonicalKey,
  upsertSparseTrackKey,
  validateAndToposortWarpDag,
  validateMatter,
  validateTrackEasing,
  validateTrackKeyValue,
  type KeyframeAddress,
  type Matter,
  type SparseKeyframe,
  type SparseTrack,
  type TrackDomain,
  type TrackTarget,
  type WarpEdge,
} from './matter_lens.ts';
import {
  emptySceneRoot,
  isSceneNodeSealed,
  rewriteSceneForSplit,
  sceneNodeSize,
  setSceneBlend,
  setSceneClip,
  setSceneSealed,
  setSceneVisible,
  validateSceneRefs,
  type BlendMode,
  type SceneNode,
} from './scene_tree.ts';
import { getMo2dWasm } from './wasm_core.ts';

export interface ProtectedResidualEntry {
  readonly vertexId: VertexId;
  readonly dx: Scalar;
  readonly dy: Scalar;
  readonly yawDeg?: Scalar;
  readonly pitchDeg?: Scalar;
}

export interface WorldStateV9 {
  readonly complex: CurveComplex;
  readonly scene: SceneNode;
  readonly matters: readonly Matter[];
  readonly warpEdges: readonly WarpEdge[];
  readonly warpRank: Readonly<Record<number, number>>;
  readonly assets: readonly EncapsulatedAsset[];
  readonly publicPorts: readonly PortSpec[];
  readonly portValues: Readonly<Record<number, Scalar>>;
  readonly vertexTopoEpoch: Readonly<Record<number, Epoch>>;
  readonly edgeTopoEpoch: Readonly<Record<number, Epoch>>;
  readonly humanProtected: readonly VertexId[];
  readonly humanProtectedKeyframes?: readonly KeyframeAddress[];
  readonly exact3DResiduals?: readonly ProtectedResidualEntry[];
  readonly opLog: readonly WorldOp[];
}

export function createEmptyWorldV9(): WorldStateV9 {
  return {
    complex: emptyCurveComplex(),
    scene: emptySceneRoot(0),
    matters: [],
    warpEdges: [],
    warpRank: {},
    assets: [],
    publicPorts: [],
    portValues: {},
    vertexTopoEpoch: {},
    edgeTopoEpoch: {},
    humanProtected: [],
    opLog: [],
  };
}

export function syncEpochsFromComplex(w: WorldStateV9): WorldStateV9 {
  const vertexTopoEpoch: Record<number, Epoch> = { ...w.vertexTopoEpoch };
  const edgeTopoEpoch: Record<number, Epoch> = { ...w.edgeTopoEpoch };
  for (const v of w.complex.vertices) {
    if (vertexTopoEpoch[v.id] === undefined) vertexTopoEpoch[v.id] = v.topoEpoch;
  }
  for (const e of w.complex.edges) {
    if (edgeTopoEpoch[e.id] === undefined) edgeTopoEpoch[e.id] = e.topoEpoch;
  }
  return { ...w, vertexTopoEpoch, edgeTopoEpoch };
}

export function getVertexEpoch(w: WorldStateV9, vid: VertexId): Epoch {
  if (w.vertexTopoEpoch[vid] !== undefined) return w.vertexTopoEpoch[vid];
  return findVertex(w.complex, vid)?.topoEpoch ?? 0;
}

export function getEdgeEpoch(w: WorldStateV9, eid: EdgeId): Epoch {
  if (w.edgeTopoEpoch[eid] !== undefined) return w.edgeTopoEpoch[eid];
  return findEdge(w.complex, eid)?.topoEpoch ?? 0;
}

export function isVertexHumanProtected(w: WorldStateV9, vid: VertexId): boolean {
  return w.humanProtected.includes(vid);
}

export function isKeyframeHumanProtected(w: WorldStateV9, addr: KeyframeAddress): boolean {
  const list = w.humanProtectedKeyframes;
  if (!list || list.length === 0) return false;
  return list.some((a) => keyframeAddressEquals(a, addr));
}

/** Validate global `WorldWellFormed` across all 4 axiom layers. */
export function validateWorldWellFormed(w: WorldStateV9): void {
  const wasm = getMo2dWasm();
  if (wasm) {
    wasm.validateWorldWellFormed(w);
    return;
  }
  validateCurveComplex(w.complex);
  validateSceneRefs(w.scene, w.complex);

  const matterIds = new Set<MatterId>();
  const timelineIds = new Set<MatterId>();
  let mainDefaultCount = 0;
  for (const m of w.matters) {
    validateMatter(m);
    if (matterIds.has(m.id)) {
      throw new Error(`duplicate MatterId ${m.id}`);
    }
    matterIds.add(m.id);
    if (m.kind === 'timeline') {
      timelineIds.add(m.id);
    } else if (m.kind === 'actionTimeline') {
      timelineIds.add(m.id);
      if (m.isMainDefault) mainDefaultCount++;
    }
  }
  if (mainDefaultCount > 1) {
    throw new Error(`World has ${mainDefaultCount} default main ActionTimelines (at most 1 allowed)`);
  }

  const combinedEdges: WarpEdge[] = [...w.warpEdges];
  for (const m of w.matters) {
    if (m.kind === 'actionTimeline' && m.parentOrigin !== null) {
      const [pid] = m.parentOrigin;
      if (!timelineIds.has(pid)) {
        throw new Error(`ActionTimeline ${m.id} parentOrigin ${pid} does not reference a timeline`);
      }
      combinedEdges.push({ driver: pid, target: m.id });
    } else if (m.kind === 'frameSelector') {
      const targetIds = new Set<number>([m.targetTimeline]);
      if (m.entries) {
        for (const e of m.entries) targetIds.add(e.timelineId);
      }
      for (const tid of targetIds) {
        if (!timelineIds.has(tid)) {
          throw new Error(
            `FrameSelector ${m.id} targetTimeline ${tid} does not reference a timeline`,
          );
        }
        combinedEdges.push({ driver: m.id, target: tid });
      }
    }
  }

  const ranksOpt = Object.keys(w.warpRank).length > 0 ? w.warpRank : undefined;
  validateAndToposortWarpDag(w.warpEdges, ranksOpt);
  if (combinedEdges.length > w.warpEdges.length) {
    validateAndToposortWarpDag(combinedEdges);
  }

  const portIds = new Set<PortId>();
  for (const p of w.publicPorts) {
    validatePortSpec(p);
    if (portIds.has(p.portId)) {
      throw new Error(`duplicate World public PortId ${p.portId}`);
    }
    portIds.add(p.portId);
  }

  const assetIds = new Set<number>();
  for (const a of w.assets) {
    validateEncapsulatedAsset(a);
    if (assetIds.has(a.assetId)) {
      throw new Error(`duplicate EncapsulatedAsset id ${a.assetId}`);
    }
    assetIds.add(a.assetId);
  }

  const checkSceneAssetRefs = (node: SceneNode): void => {
    if (node.assetRef !== undefined && !assetIds.has(node.assetRef)) {
      throw new Error(`SceneNode ${node.id} assetRef ${node.assetRef} does not reference an EncapsulatedAsset`);
    }
    for (const child of node.children) {
      checkSceneAssetRefs(child);
    }
  };
  checkSceneAssetRefs(w.scene);
}

export type WorldOp =
  | { readonly kind: 'drivePort'; readonly portId: PortId; readonly val: Scalar }
  | {
      readonly kind: 'driveAssetPort';
      readonly assetId: number;
      readonly portId: PortId;
      readonly val: Scalar;
    }
  | {
      readonly kind: 'deformVertex';
      readonly author: AgentKind;
      readonly vertexId: VertexId;
      readonly expectedEpoch: Epoch;
      readonly delta: VertexDelta;
      readonly prevOnly: boolean;
    }
  | {
      readonly kind: 'splitEdge';
      readonly targetId: EdgeId;
      readonly vMid: Vertex;
      readonly e1Id: EdgeId;
      readonly e2Id: EdgeId;
      readonly ctrl1: readonly [Scalar, Scalar, Scalar];
      readonly ctrl2: readonly [Scalar, Scalar, Scalar];
      readonly w1: PosWeight;
      readonly w2: PosWeight;
      readonly cMid: BilateralColor;
    }
  | { readonly kind: 'setNodeVisible'; readonly nodeId: NodeId; readonly visible: boolean }
  | { readonly kind: 'setNodeBlend'; readonly nodeId: NodeId; readonly blend: BlendMode }
  | { readonly kind: 'setNodeClip'; readonly nodeId: NodeId; readonly clipFace: FaceId | null }
  | { readonly kind: 'setNodeSealed'; readonly nodeId: NodeId; readonly sealed: boolean }
  | { readonly kind: 'addWarpEdge'; readonly edge: WarpEdge }
  | { readonly kind: 'protectVertex'; readonly vertexId: VertexId }
  | { readonly kind: 'unprotectVertex'; readonly author: AgentKind; readonly vertexId: VertexId }
  | {
      readonly kind: 'setTrackKeyframe';
      readonly author: AgentKind;
      readonly timelineId: MatterId;
      readonly target: TrackTarget;
      readonly domain: TrackDomain;
      readonly keyframe: SparseKeyframe;
    }
  | {
      readonly kind: 'removeTrackKeyframe';
      readonly author: AgentKind;
      readonly timelineId: MatterId;
      readonly targetKey: string;
      readonly tick: number;
    }
  | {
      readonly kind: 'protectKeyframe';
      readonly author: AgentKind;
      readonly address: KeyframeAddress;
      readonly protected: boolean;
    };

export type WorldStepResult =
  | { readonly kind: 'ok'; readonly world: WorldStateV9 }
  | { readonly kind: 'rejectedCapability' }
  | { readonly kind: 'rejectedUnknownPort'; readonly portId: PortId }
  | {
      readonly kind: 'rejectedPortOutOfRange';
      readonly portId: PortId;
      readonly val: Scalar;
      readonly min: Scalar;
      readonly max: Scalar;
    }
  | { readonly kind: 'rejectedUnknownAsset'; readonly assetId: number }
  | { readonly kind: 'rejectedProtected'; readonly vertexId: VertexId }
  | { readonly kind: 'rejectedProtectedKeyframe'; readonly address: KeyframeAddress }
  | { readonly kind: 'rejectedInvalidTrack'; readonly reason: string }
  | {
      readonly kind: 'rejectedStaleTopology';
      readonly id: number;
      readonly expected: Epoch;
      readonly actual: Epoch;
    }
  | { readonly kind: 'rejectedInvalidSplit'; readonly reason: string }
  | { readonly kind: 'rejectedInvalidClipFace'; readonly faceId: FaceId }
  | { readonly kind: 'rejectedWarpCycle'; readonly edge: WarpEdge };

/** Single atomic state transition (`worldStep`). */
export function worldStep(
  cap: Capability,
  w: WorldStateV9,
  op: WorldOp,
): WorldStepResult {
  const wasm = getMo2dWasm();
  if (wasm) {
    return wasm.worldStep(cap, w, op);
  }
  switch (op.kind) {
    case 'drivePort': {
      const spec = w.publicPorts.find((p) => p.portId === op.portId);
      if (!spec) return { kind: 'rejectedUnknownPort', portId: op.portId };
      if (!portAcceptsValue(spec, op.val)) {
        return {
          kind: 'rejectedPortOutOfRange',
          portId: op.portId,
          val: op.val,
          min: spec.minVal,
          max: spec.maxVal,
        };
      }
      return {
        kind: 'ok',
        world: {
          ...w,
          portValues: { ...w.portValues, [op.portId]: op.val },
          opLog: [...w.opLog, op],
        },
      };
    }
    case 'driveAssetPort': {
      const idx = w.assets.findIndex((a) => a.assetId === op.assetId);
      if (idx < 0) return { kind: 'rejectedUnknownAsset', assetId: op.assetId };
      const asset = w.assets[idx];
      const spec = findAssetPort(asset, op.portId);
      if (!spec) return { kind: 'rejectedUnknownPort', portId: op.portId };
      if (!portAcceptsValue(spec, op.val)) {
        return {
          kind: 'rejectedPortOutOfRange',
          portId: op.portId,
          val: op.val,
          min: spec.minVal,
          max: spec.maxVal,
        };
      }
      const updated = applyAssetOp(cap, asset, {
        kind: 'drivePort',
        portId: op.portId,
        val: op.val,
      });
      if (!updated) return { kind: 'rejectedCapability' };
      const nextAssets = [...w.assets];
      nextAssets[idx] = updated;
      return {
        kind: 'ok',
        world: { ...w, assets: nextAssets, opLog: [...w.opLog, op] },
      };
    }
    case 'deformVertex': {
      if (cap !== 'builder') return { kind: 'rejectedCapability' };
      const actual = getVertexEpoch(w, op.vertexId);
      if (actual !== op.expectedEpoch) {
        return {
          kind: 'rejectedStaleTopology',
          id: op.vertexId,
          expected: op.expectedEpoch,
          actual,
        };
      }
      if (op.author === 'ai' && isVertexHumanProtected(w, op.vertexId)) {
        return { kind: 'rejectedProtected', vertexId: op.vertexId };
      }
      return {
        kind: 'ok',
        world: {
          ...w,
          complex: deformComplexVertex(w.complex, op.vertexId, op.delta, op.prevOnly),
          opLog: [...w.opLog, op],
        },
      };
    }
    case 'splitEdge': {
      if (cap !== 'builder') return { kind: 'rejectedCapability' };
      const orig = findEdge(w.complex, op.targetId);
      if (!orig) {
        return { kind: 'rejectedInvalidSplit', reason: `target edge ${op.targetId} not found` };
      }
      if (
        op.e1Id === op.e2Id ||
        findEdge(w.complex, op.e1Id) !== undefined ||
        findEdge(w.complex, op.e2Id) !== undefined ||
        findVertex(w.complex, op.vMid.id) !== undefined
      ) {
        return { kind: 'rejectedInvalidSplit', reason: 'split IDs must be fresh and distinct' };
      }
      try {
        createPosWeight(op.w1.value);
        createPosWeight(op.w2.value);
        validateBilateralColor(op.cMid);
      } catch (err) {
        return {
          kind: 'rejectedInvalidSplit',
          reason: err instanceof Error ? err.message : 'invalid split parameters',
        };
      }
      const nextComplex = splitComplexEdge(
        w.complex,
        orig,
        op.vMid,
        op.e1Id,
        op.e2Id,
        op.ctrl1,
        op.ctrl2,
        op.w1,
        op.w2,
        op.cMid,
      );
      const nextScene = rewriteSceneForSplit(w.scene, orig.id, op.e1Id, op.e2Id);
      const oldStartEpoch = getVertexEpoch(w, orig.vStart);
      const oldEndEpoch = getVertexEpoch(w, orig.vEnd);
      return {
        kind: 'ok',
        world: {
          ...w,
          complex: nextComplex,
          scene: nextScene,
          edgeTopoEpoch: {
            ...w.edgeTopoEpoch,
            [orig.id]: getEdgeEpoch(w, orig.id) + 1,
            [op.e1Id]: orig.topoEpoch + 1,
            [op.e2Id]: orig.topoEpoch + 1,
          },
          vertexTopoEpoch: {
            ...w.vertexTopoEpoch,
            [orig.vStart]: oldStartEpoch + 1,
            [orig.vEnd]: oldEndEpoch + 1,
            [op.vMid.id]: op.vMid.topoEpoch,
          },
          opLog: [...w.opLog, op],
        },
      };
    }
    case 'setNodeVisible': {
      if (cap !== 'builder' || isSceneNodeSealed(w.scene, op.nodeId)) {
        return { kind: 'rejectedCapability' };
      }
      return {
        kind: 'ok',
        world: {
          ...w,
          scene: setSceneVisible(w.scene, op.nodeId, op.visible),
          opLog: [...w.opLog, op],
        },
      };
    }
    case 'setNodeBlend': {
      if (cap !== 'builder' || isSceneNodeSealed(w.scene, op.nodeId)) {
        return { kind: 'rejectedCapability' };
      }
      return {
        kind: 'ok',
        world: {
          ...w,
          scene: setSceneBlend(w.scene, op.nodeId, op.blend),
          opLog: [...w.opLog, op],
        },
      };
    }
    case 'setNodeClip': {
      if (cap !== 'builder' || isSceneNodeSealed(w.scene, op.nodeId)) {
        return { kind: 'rejectedCapability' };
      }
      if (op.clipFace !== null && !findFace(w.complex, op.clipFace)) {
        return { kind: 'rejectedInvalidClipFace', faceId: op.clipFace };
      }
      return {
        kind: 'ok',
        world: {
          ...w,
          scene: setSceneClip(w.scene, op.nodeId, op.clipFace),
          opLog: [...w.opLog, op],
        },
      };
    }
    case 'setNodeSealed': {
      if (cap !== 'builder') return { kind: 'rejectedCapability' };
      return {
        kind: 'ok',
        world: {
          ...w,
          scene: setSceneSealed(w.scene, op.nodeId, op.sealed),
          opLog: [...w.opLog, op],
        },
      };
    }
    case 'addWarpEdge': {
      if (cap !== 'builder') return { kind: 'rejectedCapability' };
      const candidate = [...w.warpEdges, op.edge];
      const ranksOpt = Object.keys(w.warpRank).length > 0 ? w.warpRank : undefined;
      try {
        validateAndToposortWarpDag(candidate, ranksOpt);
      } catch {
        return { kind: 'rejectedWarpCycle', edge: op.edge };
      }
      return {
        kind: 'ok',
        world: {
          ...w,
          warpEdges: candidate,
          opLog: [...w.opLog, op],
        },
      };
    }
    case 'protectVertex': {
      if (cap !== 'builder') return { kind: 'rejectedCapability' };
      const nextProtected = [...new Set([...w.humanProtected, op.vertexId])].sort((a, b) => a - b);
      return {
        kind: 'ok',
        world: {
          ...w,
          humanProtected: nextProtected,
          opLog: [...w.opLog, op],
        },
      };
    }
    case 'unprotectVertex': {
      if (cap !== 'builder') return { kind: 'rejectedCapability' };
      if (op.author === 'ai' && isVertexHumanProtected(w, op.vertexId)) {
        return { kind: 'rejectedProtected', vertexId: op.vertexId };
      }
      return {
        kind: 'ok',
        world: {
          ...w,
          humanProtected: w.humanProtected.filter((v) => v !== op.vertexId),
          opLog: [...w.opLog, op],
        },
      };
    }
    case 'setTrackKeyframe': {
      if (cap !== 'builder') return { kind: 'rejectedCapability' };
      try {
        validateTrackEasing(op.keyframe.easing, op.domain);
        validateTrackKeyValue(op.target, op.domain, op.keyframe.value);
        if (!Number.isSafeInteger(op.keyframe.tick) || op.keyframe.tick < 0) {
          throw new Error(`keyframe tick must be integer >= 0, got ${op.keyframe.tick}`);
        }
      } catch (err) {
        return {
          kind: 'rejectedInvalidTrack',
          reason: err instanceof Error ? err.message : String(err),
        };
      }
      const targetKey = trackTargetCanonicalKey(op.target);
      const addr: KeyframeAddress = {
        timelineId: op.timelineId,
        targetKey,
        tick: op.keyframe.tick,
      };
      if (op.author === 'ai' && isKeyframeHumanProtected(w, addr)) {
        return { kind: 'rejectedProtectedKeyframe', address: addr };
      }
      const mIdx = w.matters.findIndex(
        (m) => m.kind === 'actionTimeline' && m.id === op.timelineId,
      );
      if (mIdx < 0) {
        return {
          kind: 'rejectedInvalidTrack',
          reason: `ActionTimeline ${op.timelineId} not found`,
        };
      }
      const tl = w.matters[mIdx];
      if (tl.kind !== 'actionTimeline') {
        return {
          kind: 'rejectedInvalidTrack',
          reason: `Matter ${op.timelineId} is not an ActionTimeline`,
        };
      }
      const existingTracks = tl.tracks ?? [];
      const tIdx = existingTracks.findIndex(
        (tr) => trackTargetCanonicalKey(tr.target) === targetKey,
      );
      let nextTracks: SparseTrack[];
      if (tIdx >= 0) {
        if (existingTracks[tIdx].domain !== op.domain) {
          return {
            kind: 'rejectedInvalidTrack',
            reason: `Track '${targetKey}' domain mismatch (${existingTracks[tIdx].domain} vs ${op.domain})`,
          };
        }
        nextTracks = [...existingTracks];
        nextTracks[tIdx] = upsertSparseTrackKey(existingTracks[tIdx], op.keyframe);
      } else {
        const created: SparseTrack = {
          target: op.target,
          domain: op.domain,
          keys: [op.keyframe],
        };
        nextTracks = [...existingTracks, created].sort((a, b) => {
          const ka = trackTargetCanonicalKey(a.target);
          const kb = trackTargetCanonicalKey(b.target);
          return ka < kb ? -1 : ka > kb ? 1 : 0;
        });
      }
      const nextMatters = [...w.matters];
      nextMatters[mIdx] = { ...tl, tracks: nextTracks };
      return {
        kind: 'ok',
        world: {
          ...w,
          matters: nextMatters,
          opLog: [...w.opLog, op],
        },
      };
    }
    case 'removeTrackKeyframe': {
      if (cap !== 'builder') return { kind: 'rejectedCapability' };
      const addr: KeyframeAddress = {
        timelineId: op.timelineId,
        targetKey: op.targetKey,
        tick: op.tick,
      };
      if (op.author === 'ai' && isKeyframeHumanProtected(w, addr)) {
        return { kind: 'rejectedProtectedKeyframe', address: addr };
      }
      const mIdx = w.matters.findIndex(
        (m) => m.kind === 'actionTimeline' && m.id === op.timelineId,
      );
      if (mIdx < 0) {
        return {
          kind: 'rejectedInvalidTrack',
          reason: `ActionTimeline ${op.timelineId} not found`,
        };
      }
      const tl = w.matters[mIdx];
      if (tl.kind !== 'actionTimeline') {
        return {
          kind: 'rejectedInvalidTrack',
          reason: `Matter ${op.timelineId} is not an ActionTimeline`,
        };
      }
      const existingTracks = tl.tracks ?? [];
      const nextTracks = existingTracks
        .map((tr) =>
          trackTargetCanonicalKey(tr.target) === op.targetKey
            ? removeSparseTrackKey(tr, op.tick)
            : tr,
        )
        .filter((tr) => tr.keys.length > 0);
      const nextMatters = [...w.matters];
      nextMatters[mIdx] = { ...tl, tracks: nextTracks };
      return {
        kind: 'ok',
        world: {
          ...w,
          matters: nextMatters,
          opLog: [...w.opLog, op],
        },
      };
    }
    case 'protectKeyframe': {
      if (cap !== 'builder') return { kind: 'rejectedCapability' };
      if (op.author === 'ai' && !op.protected && isKeyframeHumanProtected(w, op.address)) {
        return { kind: 'rejectedProtectedKeyframe', address: op.address };
      }
      const existing = w.humanProtectedKeyframes ?? [];
      let nextProtected: KeyframeAddress[];
      if (op.protected) {
        const deduped = existing.filter((a) => !keyframeAddressEquals(a, op.address));
        nextProtected = [...deduped, op.address].sort(compareKeyframeAddress);
      } else {
        nextProtected = existing.filter((a) => !keyframeAddressEquals(a, op.address));
      }
      const nextWorld: WorldStateV9 = {
        ...w,
        opLog: [...w.opLog, op],
      };
      if (nextProtected.length > 0) {
        return {
          kind: 'ok',
          world: {
            ...nextWorld,
            humanProtectedKeyframes: nextProtected,
          },
        };
      }
      const { humanProtectedKeyframes: _omitted, ...withoutKeyframes } = nextWorld;
      return {
        kind: 'ok',
        world: withoutKeyframes,
      };
    }
  }
}

export function worldRun(
  cap: Capability,
  w: WorldStateV9,
  ops: readonly WorldOp[],
): WorldStepResult {
  const wasm = getMo2dWasm();
  if (wasm) {
    return wasm.worldRun(cap, w, ops);
  }
  let cur = w;
  for (const op of ops) {
    const res = worldStep(cap, cur, op);
    if (res.kind !== 'ok') return res;
    cur = res.world;
  }
  return { kind: 'ok', world: cur };
}

export interface MultiSplitRequest {
  readonly u: number;
  readonly vMidId: VertexId;
  readonly eLeftId: EdgeId;
  readonly eRightId: EdgeId;
}

/** Confluent descending multi-split on a single edge across `WorldStateV9`. */
export function splitEdgeMultiDescending(
  cap: Capability,
  w: WorldStateV9,
  edgeId: EdgeId,
  requests: readonly MultiSplitRequest[],
): WorldStepResult {
  const wasm = getMo2dWasm();
  if (wasm) {
    return wasm.splitEdgeMultiDescending(cap, w, edgeId, requests);
  }
  if (cap !== 'builder') return { kind: 'rejectedCapability' };
  if (requests.length === 0) return { kind: 'ok', world: w };

  const sorted = [...requests].sort((a, b) => {
    if (b.u !== a.u) return b.u - a.u;
    return b.vMidId - a.vMidId;
  });

  for (let i = 0; i < sorted.length; i++) {
    const u = sorted[i].u;
    if (!Number.isFinite(u) || u <= 0 || u >= 1) {
      return { kind: 'rejectedInvalidSplit', reason: `multi-split parameter u invalid: ${u}` };
    }
    if (i > 0 && Math.abs(sorted[i - 1].u - u) <= 1e-12) {
      return { kind: 'rejectedInvalidSplit', reason: `duplicate multi-split parameter u = ${u}` };
    }
  }

  let cur = w;
  let activeEdgeId = edgeId;
  let prevUScale = 1.0;

  for (const req of sorted) {
    const localU = req.u / prevUScale;
    let splitData;
    try {
      splitData = computeRationalSplit(cur.complex, activeEdgeId, localU, req.vMidId);
    } catch (err) {
      return {
        kind: 'rejectedInvalidSplit',
        reason: err instanceof Error ? err.message : 'rational split failed',
      };
    }
    const res = worldStep(cap, cur, {
      kind: 'splitEdge',
      targetId: activeEdgeId,
      vMid: splitData.vMid,
      e1Id: req.eLeftId,
      e2Id: req.eRightId,
      ctrl1: splitData.ctrl1,
      ctrl2: splitData.ctrl2,
      w1: splitData.w1,
      w2: splitData.w2,
      cMid: splitData.cMid,
    });
    if (res.kind !== 'ok') return res;
    cur = res.world;
    activeEdgeId = req.eLeftId;
    prevUScale = req.u;
  }
  return { kind: 'ok', world: cur };
}

// ---------------------------------------------------------------------------
// Global MVCC World with Isolated Candidate Branches
// ---------------------------------------------------------------------------

export class MvccWorld {
  public committed: WorldStateV9;
  public readonly branches: Map<number, WorldOp[]> = new Map();

  constructor(committed: WorldStateV9) {
    this.committed = committed;
  }

  forkBranch(branchId: number): void {
    if (this.branches.has(branchId)) {
      throw new Error(`branch ${branchId} already exists`);
    }
    this.branches.set(branchId, []);
  }

  stepBranch(branchId: number, op: WorldOp): void {
    const ops = this.branches.get(branchId);
    if (!ops) throw new Error(`branch ${branchId} not found`);
    ops.push(op);
  }

  previewBranch(cap: Capability, branchId: number): WorldStepResult {
    const ops = this.branches.get(branchId);
    if (!ops) throw new Error(`branch ${branchId} not found`);
    return worldRun(cap, this.committed, ops);
  }

  checkMergeBranch(cap: Capability, branchId: number): WorldStepResult {
    const ops = this.branches.get(branchId);
    if (!ops) throw new Error(`branch ${branchId} not found`);
    const res = worldRun(cap, this.committed, ops);
    if (res.kind === 'ok') {
      this.committed = res.world;
      this.branches.delete(branchId);
    }
    return res;
  }

  discardBranch(branchId: number): boolean {
    return this.branches.delete(branchId);
  }
}

// ---------------------------------------------------------------------------
// Compact v9.0 Scene Digest (RFC-004 §1)
// ---------------------------------------------------------------------------

export interface SceneDigestV9 {
  readonly vertexCount: number;
  readonly edgeCount: number;
  readonly faceCount: number;
  readonly sharedEdges: ReadonlyArray<readonly [EdgeId, readonly FaceId[]]>;
  readonly sceneNodeCount: number;
  readonly humanProtectedVertices: readonly VertexId[];
  readonly publicPorts: ReadonlyArray<{
    readonly portId: PortId;
    readonly name: string;
    readonly minVal: Scalar;
    readonly maxVal: Scalar;
  }>;
  readonly assets: ReadonlyArray<{
    readonly assetId: number;
    readonly name: string;
    readonly portCount: number;
  }>;
}

export function buildSceneDigest(w: WorldStateV9): SceneDigestV9 {
  const wasm = getMo2dWasm();
  if (wasm) {
    return wasm.buildSceneDigest(w);
  }
  const edgeToFaces = new Map<EdgeId, FaceId[]>();
  for (const f of w.complex.faces) {
    for (const he of f.halfEdges) {
      const list = edgeToFaces.get(he.edge) ?? [];
      if (!list.includes(f.id)) list.push(f.id);
      edgeToFaces.set(he.edge, list);
    }
  }
  const sharedEdges: Array<[EdgeId, FaceId[]]> = [...edgeToFaces.entries()]
    .filter(([, fids]) => fids.length >= 2)
    .sort((a, b) => a[0] - b[0]);

  return {
    vertexCount: w.complex.vertices.length,
    edgeCount: w.complex.edges.length,
    faceCount: w.complex.faces.length,
    sharedEdges,
    sceneNodeCount: sceneNodeSize(w.scene),
    humanProtectedVertices: [...w.humanProtected].sort((a, b) => a - b),
    publicPorts: w.publicPorts.map((p) => ({
      portId: p.portId,
      name: p.name,
      minVal: p.minVal,
      maxVal: p.maxVal,
    })),
    assets: w.assets.map((a) => ({
      assetId: a.assetId,
      name: a.name,
      portCount: a.publicPorts.length,
    })),
  };
}
