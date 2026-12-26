// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * Pure structural JS-object <-> `.mo2d/v9.0` wire mappers for the `mo2d-wasm` boundary.
 *
 * Intentionally contains ZERO domain validation or state-machine logic: all invariant
 * verification and state transitions execute inside the authoritative Rust `mo2d-wasm` core.
 * Browser-safe and dependency-cycle-free (type-only imports from `world_machine.ts`).
 */

import type { EncapsulatedAsset, PortDomain, PortSpec } from './cocreate_caps.ts';
import type {
  BilateralColor,
  CurveComplex,
  CurveEdge,
  Epoch,
  Face,
  FillStyle,
  HalfEdge,
  PosWeight,
  RgbaF64,
  Scalar,
  Vertex,
} from './curve_complex.ts';
import type {
  BlendDomain,
  KeyframeAddress,
  Matter,
  SimplexWeights,
  SparseKeyframe,
  SparseTrack,
  TrackDomain,
  TrackEasing,
  TrackKeyValue,
  TrackTarget,
  WarpEdge,
} from './matter_lens.ts';
import type { BlendMode, DrawPayload, SceneNode } from './scene_tree.ts';
import type {
  ProtectedResidualEntry,
  WorldOp,
  WorldStateV9,
  WorldStepResult,
} from './world_machine.ts';

export const WIRE_SCHEMA_V9 = 'mo2d/v9.0';
export const WIRE_TIME_UNIT_V9 = 'ticks_254016000000_per_sec';

const KNOWN_ENVELOPE_KEYS = new Set([
  'schema',
  'timeUnit',
  'complex',
  'scene',
  'matters',
  'warpDag',
  'warpRank',
  'publicPorts',
  'portValues',
  'assets',
  'humanProtected',
  'humanProtectedKeyframes',
  'exact3DResiduals',
  'opLog',
]);

function sortedNumericRecord(rec: Readonly<Record<number, number>>): Record<string, number> {
  const out: Record<string, number> = {};
  const keys = Object.keys(rec)
    .map((k) => Number(k))
    .sort((a, b) => a - b);
  for (const k of keys) {
    out[String(k)] = rec[k];
  }
  return out;
}

function parseNumericRecord(raw: unknown): Record<number, number> {
  const out: Record<number, number> = {};
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      out[Number(k)] = Number(v);
    }
  }
  return out;
}

function wireVertex(v: Vertex): Record<string, unknown> {
  return {
    id: v.id,
    x: v.x,
    y: v.y,
    rho: v.rho,
    prev: [v.prevX, v.prevY, v.prevRho],
    topoEpoch: v.topoEpoch,
  };
}

function unwireVertex(raw: Record<string, unknown>): Vertex {
  const prev = raw.prev as number[];
  return {
    id: raw.id as number,
    x: raw.x as number,
    y: raw.y as number,
    rho: raw.rho as number,
    prevX: prev[0],
    prevY: prev[1],
    prevRho: prev[2],
    topoEpoch: (raw.topoEpoch as number | undefined) ?? 1,
  };
}

function wireBilateral(c: BilateralColor): Record<string, unknown> {
  return {
    left: [...c.left],
    right: [...c.right],
    softness: c.softness,
  };
}

function unwireBilateral(raw: Record<string, unknown>): BilateralColor {
  const left = raw.left as number[];
  const right = raw.right as number[];
  return {
    left: [left[0], left[1], left[2], left[3]] as RgbaF64,
    right: [right[0], right[1], right[2], right[3]] as RgbaF64,
    softness: raw.softness as number,
  };
}

function wireEdge(e: CurveEdge): Record<string, unknown> {
  return {
    id: e.id,
    vStart: e.vStart,
    vEnd: e.vEnd,
    ctrl: [e.ctrlX, e.ctrlY, e.ctrlRho],
    posWeight: e.posWeight.value,
    colorStart: wireBilateral(e.colorStart),
    colorEnd: wireBilateral(e.colorEnd),
    topoEpoch: e.topoEpoch,
  };
}

function unwireEdge(raw: Record<string, unknown>): CurveEdge {
  const ctrl = raw.ctrl as number[];
  return {
    id: raw.id as number,
    vStart: raw.vStart as number,
    vEnd: raw.vEnd as number,
    ctrlX: ctrl[0],
    ctrlY: ctrl[1],
    ctrlRho: ctrl[2],
    posWeight: { value: raw.posWeight as number } as PosWeight,
    colorStart: unwireBilateral(raw.colorStart as Record<string, unknown>),
    colorEnd: unwireBilateral(raw.colorEnd as Record<string, unknown>),
    topoEpoch: (raw.topoEpoch as number | undefined) ?? 1,
  };
}

function wireFill(f: FillStyle): Record<string, unknown> {
  if (f.kind === 'solid') return { kind: 'solid', color: [...f.color] };
  if (f.kind === 'diffusionHarmonic') return { kind: 'diffusionHarmonic' };
  return { kind: 'matterTexture', matterId: f.matterId };
}

function unwireFill(raw: Record<string, unknown>): FillStyle {
  if (raw.kind === 'solid') {
    const color = raw.color as number[];
    return { kind: 'solid', color: [color[0], color[1], color[2], color[3]] };
  }
  if (raw.kind === 'diffusionHarmonic') {
    return { kind: 'diffusionHarmonic' };
  }
  return { kind: 'matterTexture', matterId: raw.matterId as number };
}

function wireComplex(cc: CurveComplex): Record<string, unknown> {
  return {
    vertices: cc.vertices.map(wireVertex),
    edges: cc.edges.map(wireEdge),
    faces: cc.faces.map((f: Face) => ({
      id: f.id,
      halfEdges: f.halfEdges.map((he: HalfEdge) => ({ edge: he.edge, forward: he.forward })),
      fill: wireFill(f.fill),
      topoEpoch: f.topoEpoch,
    })),
  };
}

function unwireComplex(raw: Record<string, unknown>): CurveComplex {
  const vertices = ((raw.vertices as Record<string, unknown>[]) ?? []).map(unwireVertex);
  const edges = ((raw.edges as Record<string, unknown>[]) ?? []).map(unwireEdge);
  const faces: Face[] = ((raw.faces as Record<string, unknown>[]) ?? []).map((f) => ({
    id: f.id as number,
    halfEdges: ((f.halfEdges as Record<string, unknown>[]) ?? []).map((he) => ({
      edge: he.edge as number,
      forward: he.forward as boolean,
    })),
    fill: unwireFill(f.fill as Record<string, unknown>),
    topoEpoch: (f.topoEpoch as number | undefined) ?? 1,
  }));
  return { vertices, edges, faces };
}

function wirePayload(p: DrawPayload): Record<string, unknown> {
  switch (p.kind) {
    case 'empty':
      return { kind: 'empty' };
    case 'edges':
      return { kind: 'edges', edgeIds: [...p.edgeIds] };
    case 'faces':
      return { kind: 'faces', faceIds: [...p.faceIds] };
    case 'matterVisual':
      return { kind: 'matterVisual', matterId: p.matterId };
  }
}

function unwirePayload(raw: Record<string, unknown>): DrawPayload {
  switch (raw.kind) {
    case 'edges':
      return { kind: 'edges', edgeIds: [...(raw.edgeIds as number[])] };
    case 'faces':
      return { kind: 'faces', faceIds: [...(raw.faceIds as number[])] };
    case 'matterVisual':
      return { kind: 'matterVisual', matterId: raw.matterId as number };
    default:
      return { kind: 'empty' };
  }
}

function wireScene(n: SceneNode): Record<string, unknown> {
  const out: Record<string, unknown> = {
    id: n.id,
    visible: n.visible,
    opacity: n.opacity,
    blend: n.blend,
    clipFace: n.clipFace,
    payload: wirePayload(n.payload),
    children: n.children.map(wireScene),
  };
  if (n.assetRef !== undefined) out.assetRef = n.assetRef;
  if (n.assetKind !== undefined) out.assetKind = n.assetKind;
  if (n.sealed) out.sealed = true;
  return out;
}

function unwireScene(raw: Record<string, unknown>): SceneNode {
  return {
    id: raw.id as number,
    visible: raw.visible as boolean,
    opacity: raw.opacity as number,
    blend: raw.blend as BlendMode,
    clipFace: raw.clipFace === null || raw.clipFace === undefined ? null : (raw.clipFace as number),
    payload: unwirePayload(raw.payload as Record<string, unknown>),
    children: ((raw.children as Record<string, unknown>[]) ?? []).map(unwireScene),
    ...(raw.assetRef !== undefined ? { assetRef: raw.assetRef as number } : {}),
    ...(raw.assetKind === 'owned' || raw.assetKind === 'external'
      ? { assetKind: raw.assetKind }
      : {}),
    ...(raw.sealed ? { sealed: true } : {}),
  };
}

function wireBlendDomain(bd: BlendDomain): Record<string, unknown> {
  if (bd.kind === 'isomorphic') {
    return { kind: 'isomorphic', weights: [...bd.weights.weights] };
  }
  return { kind: 'heteromorphic', count: bd.count, active: bd.active };
}

function unwireBlendDomain(raw: Record<string, unknown>): BlendDomain {
  if (raw.kind === 'isomorphic') {
    return {
      kind: 'isomorphic',
      weights: { weights: [...(raw.weights as number[])] } as SimplexWeights,
    };
  }
  return {
    kind: 'heteromorphic',
    count: raw.count as number,
    active: raw.active as number,
  };
}

function wireTrackTarget(t: TrackTarget): Record<string, unknown> {
  switch (t.kind) {
    case 'vertexDelta':
      return { kind: 'vertexDelta', vertexId: t.vertexId };
    case 'sceneVisible':
      return { kind: 'sceneVisible', nodeId: t.nodeId };
    case 'sceneOpacity':
      return { kind: 'sceneOpacity', nodeId: t.nodeId };
    case 'portValue':
      return { kind: 'portValue', portId: t.portId };
  }
}

function unwireTrackTarget(raw: Record<string, unknown>): TrackTarget {
  switch (raw.kind) {
    case 'vertexDelta':
      return { kind: 'vertexDelta', vertexId: raw.vertexId as number };
    case 'sceneVisible':
      return { kind: 'sceneVisible', nodeId: raw.nodeId as number };
    case 'sceneOpacity':
      return { kind: 'sceneOpacity', nodeId: raw.nodeId as number };
    default:
      return { kind: 'portValue', portId: raw.portId as string };
  }
}

function wireTrackEasing(e: TrackEasing): Record<string, unknown> {
  switch (e.kind) {
    case 'linear':
      return { kind: 'linear' };
    case 'step':
      return { kind: 'step' };
    case 'cubicBezier':
      return { kind: 'cubicBezier', x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2 };
  }
}

function unwireTrackEasing(raw: Record<string, unknown>): TrackEasing {
  if (raw.kind === 'step') return { kind: 'step' };
  if (raw.kind === 'cubicBezier') {
    return {
      kind: 'cubicBezier',
      x1: raw.x1 as number,
      y1: raw.y1 as number,
      x2: raw.x2 as number,
      y2: raw.y2 as number,
    };
  }
  return { kind: 'linear' };
}

function wireTrackValue(v: TrackKeyValue): Record<string, unknown> {
  switch (v.kind) {
    case 'scalar':
      return { kind: 'scalar', value: v.value };
    case 'vec3':
      return { kind: 'vec3', dx: v.dx, dy: v.dy, drho: v.drho };
    case 'bool':
      return { kind: 'bool', value: v.value };
  }
}

function unwireTrackValue(raw: Record<string, unknown>): TrackKeyValue {
  if (raw.kind === 'vec3') {
    return {
      kind: 'vec3',
      dx: raw.dx as number,
      dy: raw.dy as number,
      drho: raw.drho as number,
    };
  }
  if (raw.kind === 'bool') {
    return { kind: 'bool', value: raw.value as boolean };
  }
  return { kind: 'scalar', value: raw.value as number };
}

function wireSparseKeyframe(k: SparseKeyframe): Record<string, unknown> {
  return {
    tick: k.tick,
    value: wireTrackValue(k.value),
    easing: wireTrackEasing(k.easing),
  };
}

function unwireSparseKeyframe(raw: Record<string, unknown>): SparseKeyframe {
  return {
    tick: raw.tick as number,
    value: unwireTrackValue(raw.value as Record<string, unknown>),
    easing: unwireTrackEasing(raw.easing as Record<string, unknown>),
  };
}

function wireSparseTrack(tr: SparseTrack): Record<string, unknown> {
  return {
    target: wireTrackTarget(tr.target),
    domain: tr.domain,
    keys: tr.keys.map(wireSparseKeyframe),
  };
}

function unwireSparseTrack(raw: Record<string, unknown>): SparseTrack {
  return {
    target: unwireTrackTarget(raw.target as Record<string, unknown>),
    domain: raw.domain as TrackDomain,
    keys: ((raw.keys as Record<string, unknown>[]) ?? []).map(unwireSparseKeyframe),
  };
}

function wireKeyframeAddress(a: KeyframeAddress): Record<string, unknown> {
  return { timelineId: a.timelineId, targetKey: a.targetKey, tick: a.tick };
}

function unwireKeyframeAddress(raw: Record<string, unknown>): KeyframeAddress {
  return {
    timelineId: raw.timelineId as number,
    targetKey: raw.targetKey as string,
    tick: raw.tick as number,
  };
}

function wireMatter(m: Matter): Record<string, unknown> {
  switch (m.kind) {
    case 'sphereRig':
      return {
        kind: 'sphereRig',
        id: m.id,
        yaw: m.yaw,
        pitch: m.pitch,
        roll: m.roll,
        anchorCount: m.anchorCount,
        blendMode: wireBlendDomain(m.blendMode),
      };
    case 'skeleton':
      return {
        kind: 'skeleton',
        id: m.id,
        numVariants: m.numVariants,
        activeVariant: m.activeVariant,
        jointAngles: [...m.jointAngles],
        boneRadii: [...m.boneRadii],
        bendSigns: [...m.bendSigns],
      };
    case 'stage3D':
      return {
        kind: 'stage3D',
        id: m.id,
        camX: m.camX,
        camY: m.camY,
        camZ: m.camZ,
        camYaw: m.camYaw,
        camPitch: m.camPitch,
        focusDist: m.focusDist,
        zNear: m.zNear,
      };
    case 'timeline':
      return {
        kind: 'timeline',
        id: m.id,
        cursorTick: m.cursorTick,
        durationTicks: m.durationTicks,
        looping: m.looping,
      };
    case 'actionTimeline': {
      const out: Record<string, unknown> = {
        kind: 'actionTimeline',
        id: m.id,
        name: m.name,
        parentOrigin: m.parentOrigin === null ? null : [m.parentOrigin[0], m.parentOrigin[1]],
        isMainDefault: m.isMainDefault,
        cursorTick: m.cursorTick,
        durationTicks: m.durationTicks,
        looping: m.looping,
        topoEpoch: m.topoEpoch,
      };
      if (m.tracks && m.tracks.length > 0) {
        out.tracks = m.tracks.map(wireSparseTrack);
      }
      return out;
    }
    case 'frameSelector': {
      const out: Record<string, unknown> = {
        kind: 'frameSelector',
        id: m.id,
        name: m.name,
        targetTimeline: m.targetTimeline,
        frameTick: m.frameTick,
        weight: m.weight,
        minTick: m.minTick,
        maxTick: m.maxTick,
      };
      if (m.entries && m.entries.length > 0) {
        out.entries = m.entries.map((e) => ({
          timelineId: e.timelineId,
          frameTick: e.frameTick,
          weight: e.weight,
          ...(e.minTick !== undefined ? { minTick: e.minTick } : {}),
          ...(e.maxTick !== undefined ? { maxTick: e.maxTick } : {}),
          ...(e.blendMode !== undefined ? { blendMode: e.blendMode } : {}),
        }));
      }
      return out;
    }
    case 'particle':
      return {
        kind: 'particle',
        id: m.id,
        seed: m.seed,
        capacity: m.capacity,
        rate: m.rate,
      };
    case 'bitmap':
      return {
        kind: 'bitmap',
        id: m.id,
        blobRef: m.blobRef,
        width: m.width,
        height: m.height,
      };
    case 'physicsStep':
      return {
        kind: 'physicsStep',
        id: m.id,
        damping: m.damping,
        checkpointTick: m.checkpointTick,
      };
  }
}

function unwireMatter(raw: Record<string, unknown>): Matter {
  const id = raw.id as number;
  switch (raw.kind) {
    case 'sphereRig':
      return {
        kind: 'sphereRig',
        id,
        yaw: raw.yaw as number,
        pitch: raw.pitch as number,
        roll: raw.roll as number,
        anchorCount: raw.anchorCount as number,
        blendMode: unwireBlendDomain(raw.blendMode as Record<string, unknown>),
      };
    case 'skeleton':
      return {
        kind: 'skeleton',
        id,
        numVariants: raw.numVariants as number,
        activeVariant: raw.activeVariant as number,
        jointAngles: [...((raw.jointAngles as number[]) ?? [])],
        boneRadii: [...((raw.boneRadii as number[]) ?? [])],
        bendSigns: [...((raw.bendSigns as boolean[]) ?? [])],
      };
    case 'stage3D':
      return {
        kind: 'stage3D',
        id,
        camX: raw.camX as number,
        camY: raw.camY as number,
        camZ: raw.camZ as number,
        camYaw: raw.camYaw as number,
        camPitch: raw.camPitch as number,
        focusDist: raw.focusDist as number,
        zNear: raw.zNear as number,
      };
    case 'timeline':
      return {
        kind: 'timeline',
        id,
        cursorTick: raw.cursorTick as number,
        durationTicks: raw.durationTicks as number,
        looping: Boolean(raw.looping),
      };
    case 'actionTimeline': {
      const po = raw.parentOrigin as [number, number] | null | undefined;
      const tracks = Array.isArray(raw.tracks)
        ? (raw.tracks as Record<string, unknown>[]).map(unwireSparseTrack)
        : [];
      return {
        kind: 'actionTimeline',
        id,
        name: (raw.name as string | undefined) ?? 'action',
        parentOrigin: po ? [po[0], po[1]] : null,
        isMainDefault: Boolean(raw.isMainDefault),
        cursorTick: raw.cursorTick as number,
        durationTicks: raw.durationTicks as number,
        looping: Boolean(raw.looping),
        topoEpoch: (raw.topoEpoch as number | undefined) ?? 1,
        ...(tracks.length > 0 ? { tracks } : {}),
      };
    }
    case 'frameSelector': {
      const rawEntries = Array.isArray(raw.entries)
        ? (raw.entries as Record<string, unknown>[]).map((e) => ({
            timelineId: e.timelineId as number,
            frameTick: e.frameTick as number,
            weight: e.weight as number,
            ...(e.minTick !== undefined ? { minTick: e.minTick as number } : {}),
            ...(e.maxTick !== undefined ? { maxTick: e.maxTick as number } : {}),
            ...(e.blendMode === 'relative' || e.blendMode === 'absolute'
              ? { blendMode: e.blendMode as 'relative' | 'absolute' }
              : {}),
          }))
        : [];
      return {
        kind: 'frameSelector',
        id,
        name: (raw.name as string | undefined) ?? 'selector',
        targetTimeline: raw.targetTimeline as number,
        frameTick: raw.frameTick as number,
        weight: raw.weight as number,
        minTick: raw.minTick as number,
        maxTick: raw.maxTick as number,
        ...(rawEntries.length > 0 ? { entries: rawEntries } : {}),
      };
    }
    case 'particle':
      return {
        kind: 'particle',
        id,
        seed: raw.seed as number,
        capacity: raw.capacity as number,
        rate: raw.rate as number,
      };
    case 'bitmap':
      return {
        kind: 'bitmap',
        id,
        blobRef: raw.blobRef as string,
        width: raw.width as number,
        height: raw.height as number,
      };
    default:
      return {
        kind: 'physicsStep',
        id,
        damping: raw.damping as number,
        checkpointTick: raw.checkpointTick as number,
      };
  }
}

function wirePortSpec(p: PortSpec): Record<string, unknown> {
  return {
    portId: p.portId,
    name: p.name,
    minVal: p.minVal,
    maxVal: p.maxVal,
    domain:
      p.domain.kind === 'continuous'
        ? { kind: 'continuous' }
        : { kind: 'discreteFin', count: p.domain.count },
  };
}

function unwirePortSpec(raw: Record<string, unknown>): PortSpec {
  const dom = raw.domain as Record<string, unknown> | undefined;
  const domain: PortDomain =
    dom && dom.kind === 'discreteFin'
      ? { kind: 'discreteFin', count: dom.count as number }
      : { kind: 'continuous' };
  return {
    portId: raw.portId as number,
    name: raw.name as string,
    minVal: raw.minVal as number,
    maxVal: raw.maxVal as number,
    domain,
  };
}

function wireAsset(a: EncapsulatedAsset): Record<string, unknown> {
  return {
    assetId: a.assetId,
    name: a.name,
    publicPorts: a.publicPorts.map(wirePortSpec),
    portValues: sortedNumericRecord(a.portValues),
    privateComplex: wireComplex(a.privateComplex),
    privateMatters: a.privateMatters.map(wireMatter),
  };
}

function unwireAsset(raw: Record<string, unknown>): EncapsulatedAsset {
  return {
    assetId: raw.assetId as number,
    name: raw.name as string,
    publicPorts: ((raw.publicPorts as Record<string, unknown>[]) ?? []).map(unwirePortSpec),
    portValues: parseNumericRecord(raw.portValues),
    privateComplex: unwireComplex(raw.privateComplex as Record<string, unknown>),
    privateMatters: ((raw.privateMatters as Record<string, unknown>[]) ?? []).map(unwireMatter),
  };
}

export function opToWireJson(op: WorldOp): Record<string, unknown> {
  switch (op.kind) {
    case 'drivePort':
      return { kind: 'drivePort', portId: op.portId, val: op.val };
    case 'driveAssetPort':
      return { kind: 'driveAssetPort', assetId: op.assetId, portId: op.portId, val: op.val };
    case 'deformVertex':
      return {
        kind: 'deformVertex',
        author: op.author,
        vertexId: op.vertexId,
        expectedEpoch: op.expectedEpoch,
        delta: [op.delta.dx, op.delta.dy, op.delta.drho],
        prevOnly: op.prevOnly,
      };
    case 'splitEdge':
      return {
        kind: 'splitEdge',
        targetId: op.targetId,
        vMid: wireVertex(op.vMid),
        e1Id: op.e1Id,
        e2Id: op.e2Id,
        ctrl1: [...op.ctrl1],
        ctrl2: [...op.ctrl2],
        w1: op.w1.value,
        w2: op.w2.value,
        cMid: wireBilateral(op.cMid),
      };
    case 'setNodeVisible':
      return { kind: 'setNodeVisible', nodeId: op.nodeId, visible: op.visible };
    case 'setNodeBlend':
      return { kind: 'setNodeBlend', nodeId: op.nodeId, blend: op.blend };
    case 'setNodeClip':
      return { kind: 'setNodeClip', nodeId: op.nodeId, clipFace: op.clipFace };
    case 'setNodeSealed':
      return { kind: 'setNodeSealed', nodeId: op.nodeId, sealed: op.sealed };
    case 'addWarpEdge':
      return { kind: 'addWarpEdge', driver: op.edge.driver, target: op.edge.target };
    case 'protectVertex':
      return { kind: 'protectVertex', vertexId: op.vertexId };
    case 'unprotectVertex':
      return { kind: 'unprotectVertex', author: op.author, vertexId: op.vertexId };
    case 'setTrackKeyframe':
      return {
        kind: 'setTrackKeyframe',
        author: op.author,
        timelineId: op.timelineId,
        target: wireTrackTarget(op.target),
        domain: op.domain,
        keyframe: wireSparseKeyframe(op.keyframe),
      };
    case 'removeTrackKeyframe':
      return {
        kind: 'removeTrackKeyframe',
        author: op.author,
        timelineId: op.timelineId,
        targetKey: op.targetKey,
        tick: op.tick,
      };
    case 'protectKeyframe':
      return {
        kind: 'protectKeyframe',
        author: op.author,
        address: wireKeyframeAddress(op.address),
        protected: op.protected,
      };
  }
}

export function opFromWireJson(raw: Record<string, unknown>): WorldOp {
  switch (raw.kind) {
    case 'drivePort':
      return { kind: 'drivePort', portId: raw.portId as number, val: raw.val as number };
    case 'driveAssetPort':
      return {
        kind: 'driveAssetPort',
        assetId: raw.assetId as number,
        portId: raw.portId as number,
        val: raw.val as number,
      };
    case 'deformVertex': {
      const d = raw.delta as number[];
      return {
        kind: 'deformVertex',
        author: raw.author as 'human' | 'ai' | 'code',
        vertexId: raw.vertexId as number,
        expectedEpoch: raw.expectedEpoch as number,
        delta: { dx: d[0], dy: d[1], drho: d[2] },
        prevOnly: Boolean(raw.prevOnly),
      };
    }
    case 'splitEdge': {
      const c1 = raw.ctrl1 as number[];
      const c2 = raw.ctrl2 as number[];
      return {
        kind: 'splitEdge',
        targetId: raw.targetId as number,
        vMid: unwireVertex(raw.vMid as Record<string, unknown>),
        e1Id: raw.e1Id as number,
        e2Id: raw.e2Id as number,
        ctrl1: [c1[0], c1[1], c1[2]],
        ctrl2: [c2[0], c2[1], c2[2]],
        w1: { value: raw.w1 as number } as PosWeight,
        w2: { value: raw.w2 as number } as PosWeight,
        cMid: unwireBilateral(raw.cMid as Record<string, unknown>),
      };
    }
    case 'setNodeVisible':
      return { kind: 'setNodeVisible', nodeId: raw.nodeId as number, visible: Boolean(raw.visible) };
    case 'setNodeBlend':
      return { kind: 'setNodeBlend', nodeId: raw.nodeId as number, blend: raw.blend as BlendMode };
    case 'setNodeClip':
      return {
        kind: 'setNodeClip',
        nodeId: raw.nodeId as number,
        clipFace: raw.clipFace === null || raw.clipFace === undefined ? null : (raw.clipFace as number),
      };
    case 'setNodeSealed':
      return { kind: 'setNodeSealed', nodeId: raw.nodeId as number, sealed: Boolean(raw.sealed) };
    case 'addWarpEdge':
      return {
        kind: 'addWarpEdge',
        edge: { driver: raw.driver as number, target: raw.target as number },
      };
    case 'protectVertex':
      return { kind: 'protectVertex', vertexId: raw.vertexId as number };
    case 'unprotectVertex':
      return {
        kind: 'unprotectVertex',
        author: raw.author as 'human' | 'ai' | 'code',
        vertexId: raw.vertexId as number,
      };
    case 'setTrackKeyframe':
      return {
        kind: 'setTrackKeyframe',
        author: raw.author as 'human' | 'ai' | 'code',
        timelineId: raw.timelineId as number,
        target: unwireTrackTarget(raw.target as Record<string, unknown>),
        domain: raw.domain as TrackDomain,
        keyframe: unwireSparseKeyframe(raw.keyframe as Record<string, unknown>),
      };
    case 'removeTrackKeyframe':
      return {
        kind: 'removeTrackKeyframe',
        author: raw.author as 'human' | 'ai' | 'code',
        timelineId: raw.timelineId as number,
        targetKey: raw.targetKey as string,
        tick: raw.tick as number,
      };
    default:
      return {
        kind: 'protectKeyframe',
        author: raw.author as 'human' | 'ai' | 'code',
        address: unwireKeyframeAddress(raw.address as Record<string, unknown>),
        protected: Boolean(raw.protected),
      };
  }
}

/** Pure unvalidated structural serialization of `WorldStateV9` to `.mo2d/v9.0` wire JSON object. */
export function worldToWireJson(
  world: WorldStateV9,
  unknown: ReadonlyArray<readonly [string, unknown]> = [],
): Record<string, unknown> {
  const root: Record<string, unknown> = {
    schema: WIRE_SCHEMA_V9,
    timeUnit: WIRE_TIME_UNIT_V9,
    complex: wireComplex(world.complex),
    scene: wireScene(world.scene),
    matters: world.matters.map(wireMatter),
    warpDag: world.warpEdges.map((e: WarpEdge) => ({ driver: e.driver, target: e.target })),
  };
  if (Object.keys(world.warpRank).length > 0) {
    root.warpRank = sortedNumericRecord(world.warpRank);
  }
  if (world.publicPorts.length > 0) {
    root.publicPorts = world.publicPorts.map(wirePortSpec);
  }
  if (Object.keys(world.portValues).length > 0) {
    root.portValues = sortedNumericRecord(world.portValues);
  }
  root.assets = world.assets.map(wireAsset);
  root.humanProtected = [...world.humanProtected].sort((a, b) => a - b);
  if (world.humanProtectedKeyframes && world.humanProtectedKeyframes.length > 0) {
    root.humanProtectedKeyframes = world.humanProtectedKeyframes.map(wireKeyframeAddress);
  }
  if (world.exact3DResiduals && world.exact3DResiduals.length > 0) {
    root.exact3DResiduals = world.exact3DResiduals
      .filter((r) => r.dx !== 0 || r.dy !== 0)
      .map((r) => ({
        vertexId: r.vertexId,
        dx: r.dx,
        dy: r.dy,
        ...(r.yawDeg !== undefined && r.pitchDeg !== undefined
          ? { yawDeg: r.yawDeg, pitchDeg: r.pitchDeg }
          : {}),
      }));
  }
  root.opLog = world.opLog.map(opToWireJson);
  for (const [k, v] of unknown) {
    if (!(k in root)) {
      root[k] = v;
    }
  }
  return root;
}

/** Hydrate a Rust-validated `.mo2d/v9.0` wire JSON object back into `WorldStateV9` + unknown fields. */
export function worldFromWireJson(
  raw: Record<string, unknown>,
  vertexEpochsRaw?: unknown,
  edgeEpochsRaw?: unknown,
): {
  readonly world: WorldStateV9;
  readonly unknown: ReadonlyArray<readonly [string, unknown]>;
} {
  const complex = unwireComplex(raw.complex as Record<string, unknown>);
  const scene = unwireScene(raw.scene as Record<string, unknown>);
  const matters = ((raw.matters as Record<string, unknown>[]) ?? []).map(unwireMatter);
  const warpEdges: WarpEdge[] = ((raw.warpDag as Record<string, unknown>[]) ?? []).map((w) => ({
    driver: w.driver as number,
    target: w.target as number,
  }));
  const warpRank = parseNumericRecord(raw.warpRank);
  const publicPorts = ((raw.publicPorts as Record<string, unknown>[]) ?? []).map(unwirePortSpec);
  const portValues = parseNumericRecord(raw.portValues);
  const assets = ((raw.assets as Record<string, unknown>[]) ?? []).map(unwireAsset);
  const humanProtected = ((raw.humanProtected as number[]) ?? []).slice();
  const humanProtectedKeyframes = Array.isArray(raw.humanProtectedKeyframes)
    ? (raw.humanProtectedKeyframes as Record<string, unknown>[]).map(unwireKeyframeAddress)
    : [];
  const exact3DResiduals: ProtectedResidualEntry[] = Array.isArray(raw.exact3DResiduals)
    ? (raw.exact3DResiduals as Record<string, unknown>[]).map((r) => ({
        vertexId: r.vertexId as number,
        dx: r.dx as Scalar,
        dy: r.dy as Scalar,
        ...(r.yawDeg !== undefined && r.pitchDeg !== undefined
          ? { yawDeg: r.yawDeg as Scalar, pitchDeg: r.pitchDeg as Scalar }
          : {}),
      }))
    : [];
  const opLog = ((raw.opLog as Record<string, unknown>[]) ?? []).map(opFromWireJson);

  const vertexTopoEpoch: Record<number, Epoch> = parseNumericRecord(vertexEpochsRaw);
  const edgeTopoEpoch: Record<number, Epoch> = parseNumericRecord(edgeEpochsRaw);
  for (const v of complex.vertices) {
    if (vertexTopoEpoch[v.id] === undefined) vertexTopoEpoch[v.id] = v.topoEpoch;
  }
  for (const e of complex.edges) {
    if (edgeTopoEpoch[e.id] === undefined) edgeTopoEpoch[e.id] = e.topoEpoch;
  }

  const world: WorldStateV9 = {
    complex,
    scene,
    matters,
    warpEdges,
    warpRank,
    assets,
    publicPorts,
    portValues,
    vertexTopoEpoch,
    edgeTopoEpoch,
    humanProtected,
    ...(humanProtectedKeyframes.length > 0 ? { humanProtectedKeyframes } : {}),
    ...(exact3DResiduals.length > 0 ? { exact3DResiduals } : {}),
    opLog,
  };

  const unknown: Array<[string, unknown]> = [];
  for (const [k, v] of Object.entries(raw)) {
    if (!KNOWN_ENVELOPE_KEYS.has(k)) {
      unknown.push([k, v]);
    }
  }
  return { world, unknown };
}

/** Hydrate Rust `WorldStepResult` wire JSON into the exact TypeScript `WorldStepResult` union. */
export function stepResultFromWireJson(raw: Record<string, unknown>): WorldStepResult {
  switch (raw.kind) {
    case 'ok': {
      const { world } = worldFromWireJson(
        raw.world as Record<string, unknown>,
        raw.vertexTopoEpoch,
        raw.edgeTopoEpoch,
      );
      return { kind: 'ok', world };
    }
    case 'rejectedCapability':
      return { kind: 'rejectedCapability' };
    case 'rejectedUnknownPort':
      return { kind: 'rejectedUnknownPort', portId: raw.portId as number };
    case 'rejectedPortOutOfRange':
      return {
        kind: 'rejectedPortOutOfRange',
        portId: raw.portId as number,
        val: raw.val as number,
        min: raw.min as number,
        max: raw.max as number,
      };
    case 'rejectedUnknownAsset':
      return { kind: 'rejectedUnknownAsset', assetId: raw.assetId as number };
    case 'rejectedProtected':
      return { kind: 'rejectedProtected', vertexId: raw.vertexId as number };
    case 'rejectedProtectedKeyframe':
      return {
        kind: 'rejectedProtectedKeyframe',
        address: unwireKeyframeAddress(raw.address as Record<string, unknown>),
      };
    case 'rejectedStaleTopology':
      return {
        kind: 'rejectedStaleTopology',
        id: raw.id as number,
        expected: raw.expected as number,
        actual: raw.actual as number,
      };
    case 'rejectedInvalidSplit':
      return { kind: 'rejectedInvalidSplit', reason: raw.reason as string };
    case 'rejectedInvalidClipFace':
      return { kind: 'rejectedInvalidClipFace', faceId: raw.faceId as number };
    case 'rejectedWarpCycle': {
      const edge = raw.edge as Record<string, unknown>;
      return {
        kind: 'rejectedWarpCycle',
        edge: { driver: edge.driver as number, target: edge.target as number },
      };
    }
    case 'rejectedInvalidTrack':
      return { kind: 'rejectedInvalidTrack', reason: raw.reason as string };
    default:
      throw new Error(`mo2d-wasm: unknown WorldStepResult kind '${String(raw.kind)}'`);
  }
}
