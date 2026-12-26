// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * Canonical byte-deterministic `.mo2d/v9.0` serializer, load-time invariant gate,
 * and dual-container pack/unpack (`document.mo2d.json` + `assets/` <-> `--BLOBS--`).
 *
 * 1:1 TypeScript mirror of `docs/file-format.md` and `engine/src/v9/format_v9.rs`.
 * Pure ES2022 + Web/Node standard APIs (`Uint8Array`, `TextEncoder`, `TextDecoder`).
 */

import {
  isValidAgentKind,
  validateEncapsulatedAsset,
  validatePortSpec,
  type EncapsulatedAsset,
  type PortDomain,
  type PortSpec,
} from './cocreate_caps.ts';
import {
  createBilateralColor,
  createPosWeight,
  validateCurveComplex,
  type BilateralColor,
  type CurveComplex,
  type CurveEdge,
  type Face,
  type FillStyle,
  type HalfEdge,
  type RgbaF64,
  type Scalar,
  type Vertex,
} from './curve_complex.ts';
import {
  compareKeyframeAddress,
  createSimplexWeights,
  keyframeAddressEquals,
  validateBlendDomain,
  validateMatter,
  validateSparseTrack,
  type BlendDomain,
  type KeyframeAddress,
  type Matter,
  type SparseKeyframe,
  type SparseTrack,
  type TrackDomain,
  type TrackEasing,
  type TrackKeyValue,
  type TrackTarget,
  type WarpEdge,
} from './matter_lens.ts';
import {
  isValidBlendMode,
  type DrawPayload,
  type SceneNode,
} from './scene_tree.ts';
import {
  syncEpochsFromComplex,
  validateWorldWellFormed,
  type ProtectedResidualEntry,
  type WorldOp,
  type WorldStateV9,
} from './world_machine.ts';
import { getMo2dWasm } from './wasm_core.ts';

export const SCHEMA_V9 = 'mo2d/v9.0';
export const TIME_UNIT_V9 = 'ticks_254016000000_per_sec';
export const BLOB_MARKER = '--BLOBS--';
export const PROJECT_DOC_FILENAME = 'document.mo2d.json';

export type UnknownFields = ReadonlyArray<readonly [string, unknown]>;

export interface LoadedV9Package {
  readonly world: WorldStateV9;
  readonly blobs: ReadonlyArray<readonly [string, Uint8Array]>;
  readonly unknown: UnknownFields;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });

export function checkBlobName(name: string): void {
  if (
    !name ||
    name.includes('\t') ||
    name.includes('\n') ||
    name.includes('\r') ||
    name.includes('..') ||
    name.startsWith('/') ||
    name.startsWith('\\')
  ) {
    throw new Error(`invalid blob name '${name}'`);
  }
}

// ---------------------------------------------------------------------------
// Canonical JSON Serialization (2-space indent, sorted map keys, no NaN/Inf)
// ---------------------------------------------------------------------------

function formatCanonicalJson(val: unknown, indent = 0): string {
  if (val === null) return 'null';
  if (typeof val === 'boolean') return val ? 'true' : 'false';
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) {
      throw new Error(`non-finite number ${val} cannot be serialized`);
    }
    return Object.is(val, -0) ? '0' : String(val);
  }
  if (typeof val === 'string') return JSON.stringify(val);
  if (Array.isArray(val)) {
    if (val.length === 0) return '[]';
    const pad = '  '.repeat(indent + 1);
    const closePad = '  '.repeat(indent);
    const items = val.map((item) => `${pad}${formatCanonicalJson(item, indent + 1)}`);
    return `[\n${items.join(',\n')}\n${closePad}]`;
  }
  if (typeof val === 'object') {
    const entries = Object.entries(val as Record<string, unknown>);
    if (entries.length === 0) return '{}';
    const pad = '  '.repeat(indent + 1);
    const closePad = '  '.repeat(indent);
    const lines = entries.map(
      ([k, v]) => `${pad}${JSON.stringify(k)}: ${formatCanonicalJson(v, indent + 1)}`,
    );
    return `{\n${lines.join(',\n')}\n${closePad}}`;
  }
  throw new Error(`unsupported JSON value type ${typeof val}`);
}

function sortedNumericRecord<T>(rec: Readonly<Record<number, T>>): Record<string, T> {
  const out: Record<string, T> = {};
  const keys = Object.keys(rec)
    .map((k) => Number(k))
    .sort((a, b) => a - b);
  for (const k of keys) {
    out[String(k)] = rec[k];
  }
  return out;
}

function serializeBilateral(c: BilateralColor): Record<string, unknown> {
  return { left: [...c.left], right: [...c.right], softness: c.softness };
}

function serializeVertex(v: Vertex): Record<string, unknown> {
  return {
    id: v.id,
    x: v.x,
    y: v.y,
    rho: v.rho,
    prev: [v.prevX, v.prevY, v.prevRho],
    topoEpoch: v.topoEpoch,
  };
}

function serializeEdge(e: CurveEdge): Record<string, unknown> {
  return {
    id: e.id,
    vStart: e.vStart,
    vEnd: e.vEnd,
    ctrl: [e.ctrlX, e.ctrlY, e.ctrlRho],
    posWeight: e.posWeight.value,
    topoEpoch: e.topoEpoch,
    colorStart: serializeBilateral(e.colorStart),
    colorEnd: serializeBilateral(e.colorEnd),
  };
}

function serializeFace(f: Face): Record<string, unknown> {
  const fill =
    f.fill.kind === 'solid'
      ? { kind: 'solid', color: [...f.fill.color] }
      : f.fill.kind === 'diffusionHarmonic'
        ? { kind: 'diffusionHarmonic' }
        : { kind: 'matterTexture', matterId: f.fill.matterId };
  return {
    id: f.id,
    halfEdges: f.halfEdges.map((he) => ({ edge: he.edge, forward: he.forward })),
    fill,
    topoEpoch: f.topoEpoch,
  };
}

function serializeComplex(cc: CurveComplex): Record<string, unknown> {
  return {
    vertices: cc.vertices.map(serializeVertex),
    edges: cc.edges.map(serializeEdge),
    faces: cc.faces.map(serializeFace),
  };
}

function serializePayload(p: DrawPayload): Record<string, unknown> {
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

function serializeScene(n: SceneNode): Record<string, unknown> {
  const out: Record<string, unknown> = {
    id: n.id,
    visible: n.visible,
    opacity: n.opacity,
    blend: n.blend,
    clipFace: n.clipFace,
    payload: serializePayload(n.payload),
    children: n.children.map(serializeScene),
  };
  if (n.assetRef !== undefined) out.assetRef = n.assetRef;
  if (n.assetKind !== undefined) out.assetKind = n.assetKind;
  if (n.sealed) out.sealed = true;
  return out;
}

function serializeBlendDomain(bd: BlendDomain): Record<string, unknown> {
  return bd.kind === 'isomorphic'
    ? { kind: 'isomorphic', weights: [...bd.weights.weights] }
    : { kind: 'heteromorphic', count: bd.count, active: bd.active };
}

function serializeTrackTarget(t: TrackTarget): Record<string, unknown> {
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

function serializeTrackEasing(e: TrackEasing): Record<string, unknown> {
  switch (e.kind) {
    case 'linear':
      return { kind: 'linear' };
    case 'step':
      return { kind: 'step' };
    case 'cubicBezier':
      return { kind: 'cubicBezier', x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2 };
  }
}

function serializeTrackValue(v: TrackKeyValue): Record<string, unknown> {
  switch (v.kind) {
    case 'scalar':
      return { kind: 'scalar', value: v.value };
    case 'vec3':
      return { kind: 'vec3', dx: v.dx, dy: v.dy, drho: v.drho };
    case 'bool':
      return { kind: 'bool', value: v.value };
  }
}

function serializeSparseKeyframe(k: SparseKeyframe): Record<string, unknown> {
  return {
    tick: k.tick,
    value: serializeTrackValue(k.value),
    easing: serializeTrackEasing(k.easing),
  };
}

function serializeSparseTrack(tr: SparseTrack): Record<string, unknown> {
  return {
    target: serializeTrackTarget(tr.target),
    domain: tr.domain,
    keys: tr.keys.map(serializeSparseKeyframe),
  };
}

function serializeKeyframeAddress(a: KeyframeAddress): Record<string, unknown> {
  return {
    timelineId: a.timelineId,
    targetKey: a.targetKey,
    tick: a.tick,
  };
}

function serializeMatter(m: Matter): Record<string, unknown> {
  switch (m.kind) {
    case 'sphereRig':
      return {
        kind: 'sphereRig',
        id: m.id,
        yaw: m.yaw,
        pitch: m.pitch,
        roll: m.roll,
        anchorCount: m.anchorCount,
        blendMode: serializeBlendDomain(m.blendMode),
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
        out.tracks = m.tracks.map(serializeSparseTrack);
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

function serializePortSpec(p: PortSpec): Record<string, unknown> {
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

function serializeAsset(a: EncapsulatedAsset): Record<string, unknown> {
  return {
    assetId: a.assetId,
    name: a.name,
    publicPorts: a.publicPorts.map(serializePortSpec),
    portValues: sortedNumericRecord(a.portValues),
    privateComplex: serializeComplex(a.privateComplex),
    privateMatters: a.privateMatters.map(serializeMatter),
  };
}

function serializeOp(op: WorldOp): Record<string, unknown> {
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
        vMid: serializeVertex(op.vMid),
        e1Id: op.e1Id,
        e2Id: op.e2Id,
        ctrl1: [...op.ctrl1],
        ctrl2: [...op.ctrl2],
        w1: op.w1.value,
        w2: op.w2.value,
        cMid: serializeBilateral(op.cMid),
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
        target: serializeTrackTarget(op.target),
        domain: op.domain,
        keyframe: serializeSparseKeyframe(op.keyframe),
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
        address: serializeKeyframeAddress(op.address),
        protected: op.protected,
      };
  }
}

export function worldToJsonObject(
  world: WorldStateV9,
  unknown: UnknownFields = [],
): Record<string, unknown> {
  validateWorldWellFormed(world);
  const root: Record<string, unknown> = {
    schema: SCHEMA_V9,
    timeUnit: TIME_UNIT_V9,
    complex: serializeComplex(world.complex),
    scene: serializeScene(world.scene),
    matters: world.matters.map(serializeMatter),
    warpDag: world.warpEdges.map((e) => ({ driver: e.driver, target: e.target })),
  };
  if (Object.keys(world.warpRank).length > 0) {
    root.warpRank = sortedNumericRecord(world.warpRank);
  }
  if (world.publicPorts.length > 0) {
    root.publicPorts = world.publicPorts.map(serializePortSpec);
  }
  if (Object.keys(world.portValues).length > 0) {
    root.portValues = sortedNumericRecord(world.portValues);
  }
  root.assets = world.assets.map(serializeAsset);
  root.humanProtected = [...world.humanProtected].sort((a, b) => a - b);
  if (world.humanProtectedKeyframes && world.humanProtectedKeyframes.length > 0) {
    root.humanProtectedKeyframes = [...world.humanProtectedKeyframes]
      .sort(compareKeyframeAddress)
      .map(serializeKeyframeAddress);
  }
  if (world.exact3DResiduals && world.exact3DResiduals.length > 0) {
    root.exact3DResiduals = [...world.exact3DResiduals]
      .filter((r) => r.dx !== 0 || r.dy !== 0)
      .sort((a, b) => a.vertexId - b.vertexId)
      .map((r) => ({
        vertexId: r.vertexId,
        dx: r.dx,
        dy: r.dy,
        ...(r.yawDeg !== undefined && r.pitchDeg !== undefined
          ? { yawDeg: r.yawDeg, pitchDeg: r.pitchDeg }
          : {}),
      }));
  }
  root.opLog = world.opLog.map(serializeOp);

  for (const [k, v] of unknown) {
    if (!(k in root)) {
      root[k] = v;
    }
  }
  return root;
}

export function worldToJsonString(
  world: WorldStateV9,
  unknown: UnknownFields = [],
): string {
  const wasm = getMo2dWasm();
  if (wasm) {
    return wasm.worldToJsonString(world, unknown);
  }
  return `${formatCanonicalJson(worldToJsonObject(world, unknown))}\n`;
}

export function worldToJsonBytes(
  world: WorldStateV9,
  unknown: UnknownFields = [],
): Uint8Array {
  return encoder.encode(worldToJsonString(world, unknown));
}

// ---------------------------------------------------------------------------
// Strict Deserialization & Load-Time Invariant Validation
// ---------------------------------------------------------------------------

function asObj(v: unknown, ctx: string): Record<string, unknown> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) {
    throw new Error(`${ctx}: expected JSON object`);
  }
  return v as Record<string, unknown>;
}

function asInt(v: unknown, ctx: string): number {
  if (typeof v !== 'number' || !Number.isSafeInteger(v)) {
    throw new Error(`${ctx}: expected safe integer`);
  }
  return v;
}

function asUInt(v: unknown, ctx: string): number {
  const n = asInt(v, ctx);
  if (n < 0) throw new Error(`${ctx}: expected non-negative integer, got ${n}`);
  return n;
}

function asFinite(v: unknown, ctx: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) {
    throw new Error(`${ctx}: expected finite number`);
  }
  return v;
}

function asBool(v: unknown, ctx: string): boolean {
  if (typeof v !== 'boolean') throw new Error(`${ctx}: expected boolean`);
  return v;
}

function asStr(v: unknown, ctx: string): string {
  if (typeof v !== 'string') throw new Error(`${ctx}: expected string`);
  return v;
}

function parseRgba(v: unknown, ctx: string): RgbaF64 {
  if (!Array.isArray(v) || v.length !== 4) {
    throw new Error(`${ctx}: expected [r, g, b, a]`);
  }
  return [
    asFinite(v[0], `${ctx}[0]`),
    asFinite(v[1], `${ctx}[1]`),
    asFinite(v[2], `${ctx}[2]`),
    asFinite(v[3], `${ctx}[3]`),
  ];
}

function parseBilateral(v: unknown, ctx: string): BilateralColor {
  const o = asObj(v, ctx);
  return createBilateralColor(
    parseRgba(o.left, `${ctx}.left`),
    parseRgba(o.right, `${ctx}.right`),
    asFinite(o.softness, `${ctx}.softness`),
  );
}

function parseVertex(v: unknown, ctx: string): Vertex {
  const o = asObj(v, ctx);
  if (!Array.isArray(o.prev) || o.prev.length !== 3) {
    throw new Error(`${ctx}.prev must be [x,y,rho]`);
  }
  return {
    id: asUInt(o.id, `${ctx}.id`),
    x: asInt(o.x, `${ctx}.x`),
    y: asInt(o.y, `${ctx}.y`),
    rho: asInt(o.rho, `${ctx}.rho`),
    prevX: asInt(o.prev[0], `${ctx}.prev[0]`),
    prevY: asInt(o.prev[1], `${ctx}.prev[1]`),
    prevRho: asInt(o.prev[2], `${ctx}.prev[2]`),
    topoEpoch: o.topoEpoch !== undefined ? asUInt(o.topoEpoch, `${ctx}.topoEpoch`) : 1,
  };
}

function parseEdge(v: unknown, ctx: string): CurveEdge {
  const o = asObj(v, ctx);
  if (!Array.isArray(o.ctrl) || o.ctrl.length !== 3) {
    throw new Error(`${ctx}.ctrl must be [x,y,rho]`);
  }
  return {
    id: asUInt(o.id, `${ctx}.id`),
    vStart: asUInt(o.vStart, `${ctx}.vStart`),
    vEnd: asUInt(o.vEnd, `${ctx}.vEnd`),
    ctrlX: asInt(o.ctrl[0], `${ctx}.ctrl[0]`),
    ctrlY: asInt(o.ctrl[1], `${ctx}.ctrl[1]`),
    ctrlRho: asInt(o.ctrl[2], `${ctx}.ctrl[2]`),
    posWeight: createPosWeight(asFinite(o.posWeight, `${ctx}.posWeight`)),
    topoEpoch: o.topoEpoch !== undefined ? asUInt(o.topoEpoch, `${ctx}.topoEpoch`) : 1,
    colorStart: parseBilateral(o.colorStart, `${ctx}.colorStart`),
    colorEnd: parseBilateral(o.colorEnd, `${ctx}.colorEnd`),
  };
}

function parseFace(v: unknown, ctx: string): Face {
  const o = asObj(v, ctx);
  if (!Array.isArray(o.halfEdges)) throw new Error(`${ctx}.halfEdges must be array`);
  const halfEdges: HalfEdge[] = o.halfEdges.map((item, idx) => {
    const ho = asObj(item, `${ctx}.halfEdges[${idx}]`);
    return {
      edge: asUInt(ho.edge, `${ctx}.halfEdges[${idx}].edge`),
      forward: asBool(ho.forward, `${ctx}.halfEdges[${idx}].forward`),
    };
  });
  const fo = asObj(o.fill, `${ctx}.fill`);
  const kind = asStr(fo.kind, `${ctx}.fill.kind`);
  let fill: FillStyle;
  if (kind === 'solid') {
    fill = { kind: 'solid', color: parseRgba(fo.color, `${ctx}.fill.color`) };
  } else if (kind === 'diffusionHarmonic') {
    fill = { kind: 'diffusionHarmonic' };
  } else if (kind === 'matterTexture') {
    fill = { kind: 'matterTexture', matterId: asUInt(fo.matterId, `${ctx}.fill.matterId`) };
  } else {
    throw new Error(`${ctx}.fill: unknown kind '${kind}'`);
  }
  return {
    id: asUInt(o.id, `${ctx}.id`),
    halfEdges,
    fill,
    topoEpoch: o.topoEpoch !== undefined ? asUInt(o.topoEpoch, `${ctx}.topoEpoch`) : 1,
  };
}

function parseComplex(v: unknown, ctx: string): CurveComplex {
  const o = asObj(v, ctx);
  if (!Array.isArray(o.vertices) || !Array.isArray(o.edges) || !Array.isArray(o.faces)) {
    throw new Error(`${ctx}: must contain vertices, edges, and faces arrays`);
  }
  const cc: CurveComplex = {
    vertices: o.vertices.map((x, i) => parseVertex(x, `${ctx}.vertices[${i}]`)),
    edges: o.edges.map((x, i) => parseEdge(x, `${ctx}.edges[${i}]`)),
    faces: o.faces.map((x, i) => parseFace(x, `${ctx}.faces[${i}]`)),
  };
  validateCurveComplex(cc);
  return cc;
}

function parsePayload(v: unknown, ctx: string): DrawPayload {
  const o = asObj(v, ctx);
  const kind = asStr(o.kind, `${ctx}.kind`);
  if (kind === 'empty') return { kind: 'empty' };
  if (kind === 'edges') {
    if (!Array.isArray(o.edgeIds)) throw new Error(`${ctx}.edgeIds must be array`);
    return { kind: 'edges', edgeIds: o.edgeIds.map((x, i) => asUInt(x, `${ctx}.edgeIds[${i}]`)) };
  }
  if (kind === 'faces') {
    if (!Array.isArray(o.faceIds)) throw new Error(`${ctx}.faceIds must be array`);
    return { kind: 'faces', faceIds: o.faceIds.map((x, i) => asUInt(x, `${ctx}.faceIds[${i}]`)) };
  }
  if (kind === 'matterVisual') {
    return { kind: 'matterVisual', matterId: asUInt(o.matterId, `${ctx}.matterId`) };
  }
  throw new Error(`${ctx}: unknown payload kind '${kind}'`);
}

function parseScene(v: unknown, ctx: string): SceneNode {
  const o = asObj(v, ctx);
  if ('parentId' in o) {
    throw new Error(`${ctx}: flat 'parentId' pointers are forbidden in inductive v9.0 SceneTree`);
  }
  const blend = asStr(o.blend, `${ctx}.blend`);
  if (!isValidBlendMode(blend)) throw new Error(`${ctx}: unknown blend '${blend}'`);
  const opacity = asUInt(o.opacity, `${ctx}.opacity`);
  if (opacity > 1000) throw new Error(`${ctx}.opacity ${opacity} exceeds 1000`);
  const clipFace = o.clipFace === null || o.clipFace === undefined ? null : asUInt(o.clipFace, `${ctx}.clipFace`);
  if (!Array.isArray(o.children)) throw new Error(`${ctx}.children must be array`);
  return {
    id: asUInt(o.id, `${ctx}.id`),
    visible: asBool(o.visible, `${ctx}.visible`),
    opacity,
    blend,
    clipFace,
    payload: parsePayload(o.payload, `${ctx}.payload`),
    children: o.children.map((c, i) => parseScene(c, `${ctx}.children[${i}]`)),
    ...(o.assetRef !== undefined ? { assetRef: asUInt(o.assetRef, `${ctx}.assetRef`) } : {}),
    ...(o.assetKind !== undefined
      ? (() => {
          const ak = asStr(o.assetKind, `${ctx}.assetKind`);
          if (ak !== 'owned' && ak !== 'external') {
            throw new Error(`${ctx}.assetKind must be 'owned' or 'external', got '${ak}'`);
          }
          return { assetKind: ak };
        })()
      : {}),
    ...(o.sealed !== undefined && asBool(o.sealed, `${ctx}.sealed`) ? { sealed: true } : {}),
  };
}

function parseBlendDomain(v: unknown, ctx: string): BlendDomain {
  const o = asObj(v, ctx);
  const kind = asStr(o.kind, `${ctx}.kind`);
  if (kind === 'isomorphic') {
    if (!Array.isArray(o.weights)) throw new Error(`${ctx}.weights must be array`);
    const bd: BlendDomain = {
      kind: 'isomorphic',
      weights: createSimplexWeights(o.weights.map((w, i) => asUInt(w, `${ctx}.weights[${i}]`))),
    };
    validateBlendDomain(bd);
    return bd;
  }
  if (kind === 'heteromorphic') {
    const bd: BlendDomain = {
      kind: 'heteromorphic',
      count: asUInt(o.count, `${ctx}.count`),
      active: asUInt(o.active, `${ctx}.active`),
    };
    validateBlendDomain(bd);
    return bd;
  }
  throw new Error(`${ctx}: unknown BlendDomain '${kind}'`);
}

function parseMatter(v: unknown, ctx: string): Matter {
  const o = asObj(v, ctx);
  const kind = asStr(o.kind, `${ctx}.kind`);
  const id = asUInt(o.id, `${ctx}.id`);
  let m: Matter;
  switch (kind) {
    case 'sphereRig':
      m = {
        kind: 'sphereRig',
        id,
        yaw: asInt(o.yaw, `${ctx}.yaw`),
        pitch: asInt(o.pitch, `${ctx}.pitch`),
        roll: asInt(o.roll, `${ctx}.roll`),
        anchorCount: asUInt(o.anchorCount, `${ctx}.anchorCount`),
        blendMode: parseBlendDomain(o.blendMode, `${ctx}.blendMode`),
      };
      break;
    case 'skeleton':
      m = {
        kind: 'skeleton',
        id,
        numVariants: asUInt(o.numVariants, `${ctx}.numVariants`),
        activeVariant: asUInt(o.activeVariant, `${ctx}.activeVariant`),
        jointAngles: Array.isArray(o.jointAngles) ? o.jointAngles.map((x, i) => asInt(x, `${ctx}.jointAngles[${i}]`)) : [],
        boneRadii: Array.isArray(o.boneRadii) ? o.boneRadii.map((x, i) => asInt(x, `${ctx}.boneRadii[${i}]`)) : [],
        bendSigns: Array.isArray(o.bendSigns) ? o.bendSigns.map((x, i) => asBool(x, `${ctx}.bendSigns[${i}]`)) : [],
      };
      break;
    case 'stage3D':
      m = {
        kind: 'stage3D',
        id,
        camX: asInt(o.camX, `${ctx}.camX`),
        camY: asInt(o.camY, `${ctx}.camY`),
        camZ: asInt(o.camZ, `${ctx}.camZ`),
        camYaw: asInt(o.camYaw, `${ctx}.camYaw`),
        camPitch: asInt(o.camPitch, `${ctx}.camPitch`),
        focusDist: asUInt(o.focusDist, `${ctx}.focusDist`),
        zNear: asUInt(o.zNear, `${ctx}.zNear`),
      };
      break;
    case 'timeline':
      m = {
        kind: 'timeline',
        id,
        cursorTick: asInt(o.cursorTick, `${ctx}.cursorTick`),
        durationTicks: asInt(o.durationTicks, `${ctx}.durationTicks`),
        looping: o.looping !== undefined ? asBool(o.looping, `${ctx}.looping`) : false,
      };
      break;
    case 'actionTimeline': {
      let parentOrigin: readonly [number, number] | null = null;
      if (o.parentOrigin !== undefined && o.parentOrigin !== null) {
        if (!Array.isArray(o.parentOrigin) || o.parentOrigin.length !== 2) {
          throw new Error(`${ctx}.parentOrigin must be null or [parentId, forkTick]`);
        }
        parentOrigin = [
          asUInt(o.parentOrigin[0], `${ctx}.parentOrigin[0]`),
          asInt(o.parentOrigin[1], `${ctx}.parentOrigin[1]`),
        ];
      }
      const tracks: SparseTrack[] = Array.isArray(o.tracks)
        ? o.tracks.map((tr, ti) => parseSparseTrack(tr, `${ctx}.tracks[${ti}]`))
        : [];
      m = {
        kind: 'actionTimeline',
        id,
        name: o.name !== undefined ? asStr(o.name, `${ctx}.name`) : 'action',
        parentOrigin,
        isMainDefault: o.isMainDefault !== undefined ? asBool(o.isMainDefault, `${ctx}.isMainDefault`) : false,
        cursorTick: asInt(o.cursorTick, `${ctx}.cursorTick`),
        durationTicks: asInt(o.durationTicks, `${ctx}.durationTicks`),
        looping: o.looping !== undefined ? asBool(o.looping, `${ctx}.looping`) : false,
        topoEpoch: o.topoEpoch !== undefined ? asUInt(o.topoEpoch, `${ctx}.topoEpoch`) : 1,
        ...(tracks.length > 0 ? { tracks } : {}),
      };
      break;
    }
    case 'frameSelector': {
      let entries: {
        timelineId: number;
        frameTick: number;
        weight: number;
        minTick?: number;
        maxTick?: number;
      }[] = [];
      if (o.entries !== undefined) {
        if (!Array.isArray(o.entries)) {
          throw new Error(`${ctx}.entries must be an array`);
        }
        entries = o.entries.map((ev, ei) => {
          const eo = asObj(ev, `${ctx}.entries[${ei}]`);
          return {
            timelineId: asUInt(eo.timelineId, `${ctx}.entries[${ei}].timelineId`),
            frameTick: asInt(eo.frameTick, `${ctx}.entries[${ei}].frameTick`),
            weight: asUInt(eo.weight, `${ctx}.entries[${ei}].weight`),
            ...(eo.minTick !== undefined
              ? { minTick: asInt(eo.minTick, `${ctx}.entries[${ei}].minTick`) }
              : {}),
            ...(eo.maxTick !== undefined
              ? { maxTick: asInt(eo.maxTick, `${ctx}.entries[${ei}].maxTick`) }
              : {}),
            ...(eo.blendMode !== undefined
              ? (() => {
                  const bm = asStr(eo.blendMode, `${ctx}.entries[${ei}].blendMode`);
                  if (bm !== 'relative' && bm !== 'absolute') {
                    throw new Error(
                      `${ctx}.entries[${ei}].blendMode must be 'relative' or 'absolute', got '${bm}'`,
                    );
                  }
                  return { blendMode: bm as 'relative' | 'absolute' };
                })()
              : {}),
          };
        });
      }
      m = {
        kind: 'frameSelector',
        id,
        name: o.name !== undefined ? asStr(o.name, `${ctx}.name`) : 'selector',
        targetTimeline: asUInt(o.targetTimeline, `${ctx}.targetTimeline`),
        frameTick: asInt(o.frameTick, `${ctx}.frameTick`),
        weight: asUInt(o.weight, `${ctx}.weight`),
        minTick: asInt(o.minTick, `${ctx}.minTick`),
        maxTick: asInt(o.maxTick, `${ctx}.maxTick`),
        ...(entries.length > 0 ? { entries } : {}),
      };
      break;
    }
    case 'particle':
      m = {
        kind: 'particle',
        id,
        seed: asUInt(o.seed, `${ctx}.seed`),
        capacity: asUInt(o.capacity, `${ctx}.capacity`),
        rate: asFinite(o.rate, `${ctx}.rate`),
      };
      break;
    case 'bitmap':
      m = {
        kind: 'bitmap',
        id,
        blobRef: asStr(o.blobRef, `${ctx}.blobRef`),
        width: asUInt(o.width, `${ctx}.width`),
        height: asUInt(o.height, `${ctx}.height`),
      };
      break;
    case 'physicsStep':
      m = {
        kind: 'physicsStep',
        id,
        damping: asFinite(o.damping, `${ctx}.damping`),
        checkpointTick: asInt(o.checkpointTick, `${ctx}.checkpointTick`),
      };
      break;
    default:
      throw new Error(`${ctx}: unknown matter kind '${kind}'`);
  }
  validateMatter(m);
  return m;
}

function parsePortSpec(v: unknown, ctx: string): PortSpec {
  const o = asObj(v, ctx);
  let domain: PortDomain = { kind: 'continuous' };
  if (o.domain !== undefined) {
    const dObj = asObj(o.domain, `${ctx}.domain`);
    const dk = asStr(dObj.kind, `${ctx}.domain.kind`);
    if (dk === 'continuous') {
      domain = { kind: 'continuous' };
    } else if (dk === 'discreteFin') {
      domain = { kind: 'discreteFin', count: asUInt(dObj.count, `${ctx}.domain.count`) };
    } else {
      throw new Error(`${ctx}.domain: unknown kind '${dk}'`);
    }
  }
  const spec: PortSpec = {
    portId: asUInt(o.portId, `${ctx}.portId`),
    name: asStr(o.name, `${ctx}.name`),
    minVal: asInt(o.minVal, `${ctx}.minVal`),
    maxVal: asInt(o.maxVal, `${ctx}.maxVal`),
    domain,
  };
  validatePortSpec(spec);
  return spec;
}

function parseNumericIntRecord(v: unknown, ctx: string): Record<number, Scalar> {
  const o = asObj(v, ctx);
  const out: Record<number, Scalar> = {};
  for (const [k, val] of Object.entries(o)) {
    const id = Number(k);
    if (!Number.isSafeInteger(id) || id < 0 || String(id) !== k) {
      throw new Error(`${ctx}: invalid integer key '${k}'`);
    }
    out[id] = asInt(val, `${ctx}.${k}`);
  }
  return out;
}

function parseAsset(v: unknown, ctx: string): EncapsulatedAsset {
  const o = asObj(v, ctx);
  if (!Array.isArray(o.publicPorts)) throw new Error(`${ctx}.publicPorts must be array`);
  const asset: EncapsulatedAsset = {
    assetId: asUInt(o.assetId, `${ctx}.assetId`),
    name: asStr(o.name, `${ctx}.name`),
    publicPorts: o.publicPorts.map((p, i) => parsePortSpec(p, `${ctx}.publicPorts[${i}]`)),
    portValues: o.portValues !== undefined ? parseNumericIntRecord(o.portValues, `${ctx}.portValues`) : {},
    privateComplex: parseComplex(o.privateComplex, `${ctx}.privateComplex`),
    privateMatters: Array.isArray(o.privateMatters)
      ? o.privateMatters.map((m, i) => parseMatter(m, `${ctx}.privateMatters[${i}]`))
      : [],
  };
  validateEncapsulatedAsset(asset);
  return asset;
}

function parseTrackDomain(v: unknown, ctx: string): TrackDomain {
  const s = asStr(v, ctx);
  if (s === 'isomorphic' || s === 'heteromorphic') return s;
  throw new Error(`${ctx}: unknown TrackDomain '${s}'`);
}

function parseTrackTarget(v: unknown, ctx: string): TrackTarget {
  const o = asObj(v, ctx);
  const kind = asStr(o.kind, `${ctx}.kind`);
  switch (kind) {
    case 'vertexDelta':
      return { kind: 'vertexDelta', vertexId: asUInt(o.vertexId, `${ctx}.vertexId`) };
    case 'sceneVisible':
      return { kind: 'sceneVisible', nodeId: asUInt(o.nodeId, `${ctx}.nodeId`) };
    case 'sceneOpacity':
      return { kind: 'sceneOpacity', nodeId: asUInt(o.nodeId, `${ctx}.nodeId`) };
    case 'portValue':
      return { kind: 'portValue', portId: asStr(o.portId, `${ctx}.portId`) };
    default:
      throw new Error(`${ctx}: unknown TrackTarget kind '${kind}'`);
  }
}

function parseTrackEasing(v: unknown, ctx: string): TrackEasing {
  const o = asObj(v, ctx);
  const kind = asStr(o.kind, `${ctx}.kind`);
  switch (kind) {
    case 'linear':
      return { kind: 'linear' };
    case 'step':
      return { kind: 'step' };
    case 'cubicBezier':
      return {
        kind: 'cubicBezier',
        x1: asUInt(o.x1, `${ctx}.x1`),
        y1: asInt(o.y1, `${ctx}.y1`),
        x2: asUInt(o.x2, `${ctx}.x2`),
        y2: asInt(o.y2, `${ctx}.y2`),
      };
    default:
      throw new Error(`${ctx}: unknown TrackEasing kind '${kind}'`);
  }
}

function parseTrackValue(v: unknown, ctx: string): TrackKeyValue {
  const o = asObj(v, ctx);
  const kind = asStr(o.kind, `${ctx}.kind`);
  switch (kind) {
    case 'scalar':
      return { kind: 'scalar', value: asInt(o.value, `${ctx}.value`) };
    case 'vec3':
      return {
        kind: 'vec3',
        dx: asInt(o.dx, `${ctx}.dx`),
        dy: asInt(o.dy, `${ctx}.dy`),
        drho: asInt(o.drho, `${ctx}.drho`),
      };
    case 'bool':
      return { kind: 'bool', value: asBool(o.value, `${ctx}.value`) };
    default:
      throw new Error(`${ctx}: unknown TrackKeyValue kind '${kind}'`);
  }
}

function parseSparseKeyframe(v: unknown, ctx: string): SparseKeyframe {
  const o = asObj(v, ctx);
  return {
    tick: asUInt(o.tick, `${ctx}.tick`),
    value: parseTrackValue(o.value, `${ctx}.value`),
    easing: parseTrackEasing(o.easing, `${ctx}.easing`),
  };
}

function parseSparseTrack(v: unknown, ctx: string): SparseTrack {
  const o = asObj(v, ctx);
  const target = parseTrackTarget(o.target, `${ctx}.target`);
  const domain = parseTrackDomain(o.domain, `${ctx}.domain`);
  const keys = Array.isArray(o.keys)
    ? o.keys.map((k, ki) => parseSparseKeyframe(k, `${ctx}.keys[${ki}]`))
    : [];
  const tr: SparseTrack = { target, domain, keys };
  validateSparseTrack(tr);
  return tr;
}

function parseKeyframeAddress(v: unknown, ctx: string): KeyframeAddress {
  const o = asObj(v, ctx);
  return {
    timelineId: asUInt(o.timelineId, `${ctx}.timelineId`),
    targetKey: asStr(o.targetKey, `${ctx}.targetKey`),
    tick: asUInt(o.tick, `${ctx}.tick`),
  };
}

function parseOp(v: unknown, ctx: string): WorldOp {
  const o = asObj(v, ctx);
  const kind = asStr(o.kind, `${ctx}.kind`);
  switch (kind) {
    case 'drivePort':
      return { kind: 'drivePort', portId: asUInt(o.portId, `${ctx}.portId`), val: asInt(o.val, `${ctx}.val`) };
    case 'driveAssetPort':
      return {
        kind: 'driveAssetPort',
        assetId: asUInt(o.assetId, `${ctx}.assetId`),
        portId: asUInt(o.portId, `${ctx}.portId`),
        val: asInt(o.val, `${ctx}.val`),
      };
    case 'deformVertex': {
      const author = asStr(o.author, `${ctx}.author`);
      if (!isValidAgentKind(author)) throw new Error(`${ctx}: invalid author '${author}'`);
      if (!Array.isArray(o.delta) || o.delta.length !== 3) throw new Error(`${ctx}.delta must be [dx,dy,drho]`);
      return {
        kind: 'deformVertex',
        author,
        vertexId: asUInt(o.vertexId, `${ctx}.vertexId`),
        expectedEpoch: asUInt(o.expectedEpoch, `${ctx}.expectedEpoch`),
        delta: {
          dx: asInt(o.delta[0], `${ctx}.delta[0]`),
          dy: asInt(o.delta[1], `${ctx}.delta[1]`),
          drho: asInt(o.delta[2], `${ctx}.delta[2]`),
        },
        prevOnly: o.prevOnly !== undefined ? asBool(o.prevOnly, `${ctx}.prevOnly`) : false,
      };
    }
    case 'splitEdge': {
      if (!Array.isArray(o.ctrl1) || o.ctrl1.length !== 3 || !Array.isArray(o.ctrl2) || o.ctrl2.length !== 3) {
        throw new Error(`${ctx}: ctrl1/ctrl2 must be 3 ints`);
      }
      return {
        kind: 'splitEdge',
        targetId: asUInt(o.targetId, `${ctx}.targetId`),
        vMid: parseVertex(o.vMid, `${ctx}.vMid`),
        e1Id: asUInt(o.e1Id, `${ctx}.e1Id`),
        e2Id: asUInt(o.e2Id, `${ctx}.e2Id`),
        ctrl1: [asInt(o.ctrl1[0], ctx), asInt(o.ctrl1[1], ctx), asInt(o.ctrl1[2], ctx)],
        ctrl2: [asInt(o.ctrl2[0], ctx), asInt(o.ctrl2[1], ctx), asInt(o.ctrl2[2], ctx)],
        w1: createPosWeight(asFinite(o.w1, `${ctx}.w1`)),
        w2: createPosWeight(asFinite(o.w2, `${ctx}.w2`)),
        cMid: parseBilateral(o.cMid, `${ctx}.cMid`),
      };
    }
    case 'setNodeVisible':
      return {
        kind: 'setNodeVisible',
        nodeId: asUInt(o.nodeId, `${ctx}.nodeId`),
        visible: asBool(o.visible, `${ctx}.visible`),
      };
    case 'setNodeBlend': {
      const blend = asStr(o.blend, `${ctx}.blend`);
      if (!isValidBlendMode(blend)) throw new Error(`${ctx}: unknown blend '${blend}'`);
      return { kind: 'setNodeBlend', nodeId: asUInt(o.nodeId, `${ctx}.nodeId`), blend };
    }
    case 'setNodeClip':
      return {
        kind: 'setNodeClip',
        nodeId: asUInt(o.nodeId, `${ctx}.nodeId`),
        clipFace: o.clipFace === null || o.clipFace === undefined ? null : asUInt(o.clipFace, `${ctx}.clipFace`),
      };
    case 'setNodeSealed':
      return {
        kind: 'setNodeSealed',
        nodeId: asUInt(o.nodeId, `${ctx}.nodeId`),
        sealed: asBool(o.sealed, `${ctx}.sealed`),
      };
    case 'addWarpEdge':
      return {
        kind: 'addWarpEdge',
        edge: { driver: asUInt(o.driver, `${ctx}.driver`), target: asUInt(o.target, `${ctx}.target`) },
      };
    case 'protectVertex':
      return { kind: 'protectVertex', vertexId: asUInt(o.vertexId, `${ctx}.vertexId`) };

    case 'unprotectVertex': {
      const author = asStr(o.author, `${ctx}.author`);
      if (!isValidAgentKind(author)) throw new Error(`${ctx}: invalid author '${author}'`);
      return { kind: 'unprotectVertex', author, vertexId: asUInt(o.vertexId, `${ctx}.vertexId`) };
    }
    case 'setTrackKeyframe': {
      const author = asStr(o.author, `${ctx}.author`);
      if (!isValidAgentKind(author)) throw new Error(`${ctx}: invalid author '${author}'`);
      return {
        kind: 'setTrackKeyframe',
        author,
        timelineId: asUInt(o.timelineId, `${ctx}.timelineId`),
        target: parseTrackTarget(o.target, `${ctx}.target`),
        domain: parseTrackDomain(o.domain, `${ctx}.domain`),
        keyframe: parseSparseKeyframe(o.keyframe, `${ctx}.keyframe`),
      };
    }
    case 'removeTrackKeyframe': {
      const author = asStr(o.author, `${ctx}.author`);
      if (!isValidAgentKind(author)) throw new Error(`${ctx}: invalid author '${author}'`);
      return {
        kind: 'removeTrackKeyframe',
        author,
        timelineId: asUInt(o.timelineId, `${ctx}.timelineId`),
        targetKey: asStr(o.targetKey, `${ctx}.targetKey`),
        tick: asUInt(o.tick, `${ctx}.tick`),
      };
    }
    case 'protectKeyframe': {
      const author = asStr(o.author, `${ctx}.author`);
      if (!isValidAgentKind(author)) throw new Error(`${ctx}: invalid author '${author}'`);
      return {
        kind: 'protectKeyframe',
        author,
        address: parseKeyframeAddress(o.address, `${ctx}.address`),
        protected: asBool(o.protected, `${ctx}.protected`),
      };
    }
    default:
      throw new Error(`${ctx}: unknown op kind '${kind}'`);
  }
}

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

export function worldFromJsonString(text: string): {
  readonly world: WorldStateV9;
  readonly unknown: UnknownFields;
} {
  const wasm = getMo2dWasm();
  if (wasm) {
    return wasm.worldFromJsonString(text);
  }
  const parsed: unknown = JSON.parse(text);
  const o = asObj(parsed, 'document');
  if (o.schema !== SCHEMA_V9) {
    throw new Error(`unsupported schema '${String(o.schema)}', expected '${SCHEMA_V9}'`);
  }
  if (o.timeUnit !== TIME_UNIT_V9) {
    throw new Error(`unsupported timeUnit '${String(o.timeUnit)}', expected '${TIME_UNIT_V9}'`);
  }

  const complex = parseComplex(o.complex, 'complex');
  const scene = parseScene(o.scene, 'scene');
  const matters = Array.isArray(o.matters)
    ? o.matters.map((m, i) => parseMatter(m, `matters[${i}]`))
    : [];
  const warpEdges: WarpEdge[] = Array.isArray(o.warpDag)
    ? o.warpDag.map((w, i) => {
        const wo = asObj(w, `warpDag[${i}]`);
        return {
          driver: asUInt(wo.driver, `warpDag[${i}].driver`),
          target: asUInt(wo.target, `warpDag[${i}].target`),
        };
      })
    : [];
  const warpRank = o.warpRank !== undefined ? parseNumericIntRecord(o.warpRank, 'warpRank') : {};
  const publicPorts = Array.isArray(o.publicPorts)
    ? o.publicPorts.map((p, i) => parsePortSpec(p, `publicPorts[${i}]`))
    : [];
  const portValues = o.portValues !== undefined ? parseNumericIntRecord(o.portValues, 'portValues') : {};
  const assets = Array.isArray(o.assets)
    ? o.assets.map((a, i) => parseAsset(a, `assets[${i}]`))
    : [];
  const humanProtected = Array.isArray(o.humanProtected)
    ? [...new Set(o.humanProtected.map((v, i) => asUInt(v, `humanProtected[${i}]`)))].sort((a, b) => a - b)
    : [];
  const humanProtectedKeyframes: KeyframeAddress[] = [];
  if (Array.isArray(o.humanProtectedKeyframes)) {
    for (let i = 0; i < o.humanProtectedKeyframes.length; i++) {
      const addr = parseKeyframeAddress(
        o.humanProtectedKeyframes[i],
        `humanProtectedKeyframes[${i}]`,
      );
      if (!humanProtectedKeyframes.some((a) => keyframeAddressEquals(a, addr))) {
        humanProtectedKeyframes.push(addr);
      }
    }
    humanProtectedKeyframes.sort(compareKeyframeAddress);
  }
  const exact3DResiduals: ProtectedResidualEntry[] = [];
  if (Array.isArray(o.exact3DResiduals)) {
    const seen = new Map<number, ProtectedResidualEntry>();
    for (let i = 0; i < o.exact3DResiduals.length; i++) {
      const ro = asObj(o.exact3DResiduals[i], `exact3DResiduals[${i}]`);
      const vertexId = asUInt(ro.vertexId, `exact3DResiduals[${i}].vertexId`);
      const dx = asInt(ro.dx, `exact3DResiduals[${i}].dx`);
      const dy = asInt(ro.dy, `exact3DResiduals[${i}].dy`);
      const hasYaw = ro.yawDeg !== undefined;
      const hasPitch = ro.pitchDeg !== undefined;
      const yawDeg = hasYaw ? asInt(ro.yawDeg, `exact3DResiduals[${i}].yawDeg`) : undefined;
      const pitchDeg = hasPitch ? asInt(ro.pitchDeg, `exact3DResiduals[${i}].pitchDeg`) : undefined;
      if (dx !== 0 || dy !== 0) {
        seen.set(vertexId, {
          vertexId,
          dx,
          dy,
          ...(yawDeg !== undefined && pitchDeg !== undefined ? { yawDeg, pitchDeg } : {}),
        });
      }
    }
    exact3DResiduals.push(...[...seen.values()].sort((a, b) => a.vertexId - b.vertexId));
  }
  const opLog = Array.isArray(o.opLog)
    ? o.opLog.map((op, i) => parseOp(op, `opLog[${i}]`))
    : [];

  const world = syncEpochsFromComplex({
    complex,
    scene,
    matters,
    warpEdges,
    warpRank,
    assets,
    publicPorts,
    portValues,
    vertexTopoEpoch: {},
    edgeTopoEpoch: {},
    humanProtected,
    ...(humanProtectedKeyframes.length > 0 ? { humanProtectedKeyframes } : {}),
    ...(exact3DResiduals.length > 0 ? { exact3DResiduals } : {}),
    opLog,
  });
  validateWorldWellFormed(world);

  const unknown: Array<[string, unknown]> = [];
  for (const [k, val] of Object.entries(o)) {
    if (!KNOWN_ENVELOPE_KEYS.has(k)) {
      unknown.push([k, val]);
    }
  }
  return { world, unknown };
}

// ---------------------------------------------------------------------------
// Single-File `--BLOBS--` Binary Package Pack / Unpack
// ---------------------------------------------------------------------------

function concatBytes(chunks: readonly Uint8Array[]): Uint8Array {
  const total = chunks.reduce((acc, c) => acc + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

function indexOfBytes(haystack: Uint8Array, needle: Uint8Array): number {
  if (needle.length === 0 || haystack.length < needle.length) return -1;
  outer: for (let i = 0; i <= haystack.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) continue outer;
    }
    return i;
  }
  return -1;
}

export function packPackageBytes(
  world: WorldStateV9,
  blobs: ReadonlyArray<readonly [string, Uint8Array]> = [],
  unknown: UnknownFields = [],
): Uint8Array {
  const wasm = getMo2dWasm();
  if (wasm) {
    return wasm.packPackageBytes(world, blobs, unknown);
  }
  const chunks: Uint8Array[] = [worldToJsonBytes(world, unknown)];
  if (blobs.length > 0) {
    chunks.push(encoder.encode(`${BLOB_MARKER}\n`));
    const sorted = [...blobs].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    const seen = new Set<string>();
    for (const [name, data] of sorted) {
      checkBlobName(name);
      if (seen.has(name)) {
        throw new Error(`duplicate blob name '${name}'`);
      }
      seen.add(name);
      chunks.push(encoder.encode(`${name}\t${data.length}\n`));
      chunks.push(data);
    }
  }
  return concatBytes(chunks);
}

export function unpackPackageBytes(bytes: Uint8Array): LoadedV9Package {
  const wasm = getMo2dWasm();
  if (wasm) {
    return wasm.unpackPackageBytes(bytes);
  }
  const marker = encoder.encode(`\n${BLOB_MARKER}\n`);
  const split = indexOfBytes(bytes, marker);
  if (split < 0) {
    const text = decoder.decode(bytes);
    const { world, unknown } = worldFromJsonString(text);
    return { world, blobs: [], unknown };
  }

  const headerText = decoder.decode(bytes.subarray(0, split + 1));
  const { world, unknown } = worldFromJsonString(headerText);

  let pos = split + marker.length;
  const blobs: Array<[string, Uint8Array]> = [];
  const seen = new Set<string>();

  while (pos < bytes.length) {
    let lineEnd = -1;
    for (let i = pos; i < bytes.length; i++) {
      if (bytes[i] === 0x0a) {
        lineEnd = i;
        break;
      }
    }
    if (lineEnd < 0) {
      throw new Error('v9.0 package: truncated blob record header');
    }
    const line = decoder.decode(bytes.subarray(pos, lineEnd));
    const tabIdx = line.indexOf('\t');
    if (tabIdx < 0) {
      throw new Error(`v9.0 package: malformed blob header '${line}'`);
    }
    const name = line.slice(0, tabIdx);
    const lenStr = line.slice(tabIdx + 1);
    checkBlobName(name);
    if (seen.has(name)) {
      throw new Error(`v9.0 package: duplicate blob '${name}'`);
    }
    seen.add(name);
    if (!/^\d+$/.test(lenStr)) {
      throw new Error(`v9.0 package: invalid length '${lenStr}' for blob '${name}'`);
    }
    const len = Number(lenStr);
    pos = lineEnd + 1;
    if (pos + len > bytes.length) {
      throw new Error(
        `v9.0 package: blob '${name}' truncated (need ${len}, have ${bytes.length - pos})`,
      );
    }
    blobs.push([name, bytes.slice(pos, pos + len)]);
    pos += len;
  }

  blobs.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return { world, blobs, unknown };
}
