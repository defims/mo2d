// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * mo2d v9.0 Axiom 4 — Tri-Equal `Op`, Human↔AI Co-Creation, `SemanticDiff`,
 * Descending Multi-Split Confluence & Builder/Driver `Capability` Isolation.
 *
 * 1:1 TypeScript mirror of `formal/Mo2dV9/CoCreateAndCaps.lean` and `engine/src/v9/cocreate_caps.rs`.
 */

import {
  addVertexDelta,
  deformComplexVertex,
  deformVertexRecord,
  isZeroVertexDelta,
  validateCurveComplex,
  VERTEX_DELTA_ZERO,
  type CurveComplex,
  type Epoch,
  type FaceId,
  type NodeId,
  type PortId,
  type Scalar,
  type Vertex,
  type VertexDelta,
  type VertexId,
} from './curve_complex.ts';
import { validateMatter, type Matter } from './matter_lens.ts';
import type { SceneNode } from './scene_tree.ts';

// ---------------------------------------------------------------------------
// 1. Lossless Human Drag Coalescing -> SemanticDiff (`coalesce_deform_exact`)
// ---------------------------------------------------------------------------

export function applyDeltaStream(
  v: Vertex,
  ds: readonly VertexDelta[],
  prevOnly: boolean,
): Vertex {
  let cur = v;
  for (const d of ds) {
    cur = deformVertexRecord(cur, d, prevOnly);
  }
  return cur;
}

export function coalesceDeltas(ds: readonly VertexDelta[]): VertexDelta {
  let acc = VERTEX_DELTA_ZERO;
  for (const d of ds) {
    acc = addVertexDelta(acc, d);
  }
  return acc;
}

export type AgentKind = 'human' | 'ai' | 'code';

export function isValidAgentKind(s: string): s is AgentKind {
  return s === 'human' || s === 'ai' || s === 'code';
}

export interface DeformEvent {
  readonly author: AgentKind;
  readonly vertexId: VertexId;
  readonly delta: VertexDelta;
  readonly prevOnly: boolean;
}

export interface CoalescedVertexDiff {
  readonly vertexId: VertexId;
  readonly prevOnly: boolean;
  readonly netDelta: VertexDelta;
  readonly frameCount: number;
  readonly affectedFaces: readonly FaceId[];
  readonly affectedNodes: readonly NodeId[];
}

export interface SemanticDiff {
  readonly rawEventCount: number;
  readonly entries: readonly CoalescedVertexDiff[];
}

function collectNodesReferencing(
  node: SceneNode,
  edgeIds: Set<number>,
  faceIds: Set<FaceId>,
  out: Set<NodeId>,
): void {
  let hits = false;
  if (node.clipFace !== null && faceIds.has(node.clipFace)) {
    hits = true;
  }
  if (node.payload.kind === 'edges' && node.payload.edgeIds.some((e) => edgeIds.has(e))) {
    hits = true;
  } else if (node.payload.kind === 'faces' && node.payload.faceIds.some((f) => faceIds.has(f))) {
    hits = true;
  }
  if (hits) out.add(node.id);
  for (const child of node.children) {
    collectNodesReferencing(child, edgeIds, faceIds, out);
  }
}

export function coalesceToSemanticDiff(
  events: readonly DeformEvent[],
  cc: CurveComplex,
  scene: SceneNode,
): SemanticDiff {
  const grouped = new Map<string, { vid: VertexId; prevOnly: boolean; net: VertexDelta; count: number }>();
  for (const ev of events) {
    const key = `${ev.vertexId}:${ev.prevOnly ? 1 : 0}`;
    const existing = grouped.get(key);
    if (existing) {
      existing.net = addVertexDelta(existing.net, ev.delta);
      existing.count += 1;
    } else {
      grouped.set(key, {
        vid: ev.vertexId,
        prevOnly: ev.prevOnly,
        net: ev.delta,
        count: 1,
      });
    }
  }

  const sortedItems = [...grouped.values()].sort((a, b) => {
    if (a.vid !== b.vid) return a.vid - b.vid;
    return Number(a.prevOnly) - Number(b.prevOnly);
  });

  const entries: CoalescedVertexDiff[] = [];
  for (const item of sortedItems) {
    if (isZeroVertexDelta(item.net)) continue;
    const incidentEdges = new Set<number>();
    for (const e of cc.edges) {
      if (e.vStart === item.vid || e.vEnd === item.vid) {
        incidentEdges.add(e.id);
      }
    }
    const affectedFacesSet = new Set<FaceId>();
    for (const f of cc.faces) {
      if (f.halfEdges.some((he) => incidentEdges.has(he.edge))) {
        affectedFacesSet.add(f.id);
      }
    }
    const affectedNodesSet = new Set<NodeId>();
    collectNodesReferencing(scene, incidentEdges, affectedFacesSet, affectedNodesSet);

    entries.push({
      vertexId: item.vid,
      prevOnly: item.prevOnly,
      netDelta: item.net,
      frameCount: item.count,
      affectedFaces: [...affectedFacesSet].sort((a, b) => a - b),
      affectedNodes: [...affectedNodesSet].sort((a, b) => a - b),
    });
  }

  return { rawEventCount: events.length, entries };
}

// ---------------------------------------------------------------------------
// 2. Human-Protected Merge Safety & `topoEpoch` Guard
// ---------------------------------------------------------------------------

export interface ProtectedOverlayOp {
  readonly author: AgentKind;
  readonly targetVertex: VertexId;
  readonly expectedTopoEpoch: Epoch;
  readonly delta: VertexDelta;
  readonly prevOnly: boolean;
}

export type CheckedMergeOutcome =
  | { readonly kind: 'merged'; readonly complex: CurveComplex }
  | { readonly kind: 'rejectedProtected'; readonly vid: VertexId }
  | {
      readonly kind: 'rejectedStaleTopology';
      readonly vid: VertexId;
      readonly expected: Epoch;
      readonly actual: Epoch;
    };

export function mergeProtectedOp(
  cc: CurveComplex,
  topoEpochOf: (vid: VertexId) => Epoch,
  isHumanProtected: (vid: VertexId) => boolean,
  op: ProtectedOverlayOp,
): CheckedMergeOutcome {
  const actual = topoEpochOf(op.targetVertex);
  if (actual !== op.expectedTopoEpoch) {
    return {
      kind: 'rejectedStaleTopology',
      vid: op.targetVertex,
      expected: op.expectedTopoEpoch,
      actual,
    };
  }
  if (op.author === 'ai' && isHumanProtected(op.targetVertex)) {
    return { kind: 'rejectedProtected', vid: op.targetVertex };
  }
  return {
    kind: 'merged',
    complex: deformComplexVertex(cc, op.targetVertex, op.delta, op.prevOnly),
  };
}

// ---------------------------------------------------------------------------
// 3. Descending Multi-Split Exactness (`descending_multi_split_exact`)
// ---------------------------------------------------------------------------

export function splitTwoDescending<T>(
  xs: readonly T[],
  k1: number,
  k2: number,
): [T[], T[], T[]] {
  const k2c = Math.max(0, Math.min(k2, xs.length));
  const pref = xs.slice(0, k2c);
  const seg3 = xs.slice(k2c);
  const k1c = Math.max(0, Math.min(k1, pref.length));
  const seg1 = pref.slice(0, k1c);
  const seg2 = pref.slice(k1c);
  return [seg1, seg2, seg3];
}

export function splitSequenceDescending<T>(
  xs: readonly T[],
  cuts: readonly number[],
): T[][] {
  const uniqueDesc = [...new Set(cuts.map((k) => Math.max(0, Math.min(k, xs.length))))].sort(
    (a, b) => b - a,
  );
  const tailSlices: T[][] = [];
  let rem = xs.slice();
  for (const cut of uniqueDesc) {
    tailSlices.push(rem.slice(cut));
    rem = rem.slice(0, cut);
  }
  tailSlices.push(rem);
  tailSlices.reverse();
  return tailSlices;
}

// ---------------------------------------------------------------------------
// 4. Builder vs. Driver Capability Isolation & EncapsulatedAsset
// ---------------------------------------------------------------------------

export type Capability = 'builder' | 'driver';

export type PortDomain =
  | { readonly kind: 'continuous' }
  | { readonly kind: 'discreteFin'; readonly count: number };

export interface PortSpec {
  readonly portId: PortId;
  readonly name: string;
  readonly minVal: Scalar;
  readonly maxVal: Scalar;
  readonly domain: PortDomain;
}

export function validatePortSpec(p: PortSpec): void {
  if (!p.name) {
    throw new Error(`PortSpec ${p.portId} name must not be empty`);
  }
  if (!Number.isSafeInteger(p.minVal) || !Number.isSafeInteger(p.maxVal) || p.minVal > p.maxVal) {
    throw new Error(`PortSpec ${p.portId} ('${p.name}') invalid bounds [${p.minVal}, ${p.maxVal}]`);
  }
  if (p.domain.kind === 'discreteFin' && (!Number.isSafeInteger(p.domain.count) || p.domain.count < 1)) {
    throw new Error(`PortSpec ${p.portId} ('${p.name}') discreteFin count must be >= 1`);
  }
}

export function portAcceptsValue(p: PortSpec, val: Scalar): boolean {
  if (!Number.isSafeInteger(val) || val < p.minVal || val > p.maxVal) return false;
  if (p.domain.kind === 'discreteFin') {
    return val >= 0 && val < p.domain.count;
  }
  return true;
}

export interface EncapsulatedAsset {
  readonly assetId: number;
  readonly name: string;
  readonly privateComplex: CurveComplex;
  readonly privateMatters: readonly Matter[];
  readonly publicPorts: readonly PortSpec[];
  readonly portValues: Readonly<Record<number, Scalar>>;
}

export function findAssetPort(a: EncapsulatedAsset, pid: PortId): PortSpec | undefined {
  return a.publicPorts.find((p) => p.portId === pid);
}

export function validateEncapsulatedAsset(a: EncapsulatedAsset): void {
  validateCurveComplex(a.privateComplex);
  for (const m of a.privateMatters) {
    validateMatter(m);
  }
  const seen = new Set<PortId>();
  for (const p of a.publicPorts) {
    validatePortSpec(p);
    if (seen.has(p.portId)) {
      throw new Error(`EncapsulatedAsset ${a.assetId} duplicate PortId ${p.portId}`);
    }
    seen.add(p.portId);
  }
}

export type AssetOp =
  | { readonly kind: 'drivePort'; readonly portId: PortId; readonly val: Scalar }
  | {
      readonly kind: 'editPrivateVertex';
      readonly vertexId: VertexId;
      readonly delta: VertexDelta;
      readonly prevOnly: boolean;
    };

export function isAssetOpPermitted(
  cap: Capability,
  asset: EncapsulatedAsset,
  op: AssetOp,
): boolean {
  if (op.kind === 'drivePort') {
    const spec = findAssetPort(asset, op.portId);
    return spec !== undefined && portAcceptsValue(spec, op.val);
  }
  return cap === 'builder';
}

export function applyAssetOp(
  cap: Capability,
  asset: EncapsulatedAsset,
  op: AssetOp,
): EncapsulatedAsset | null {
  if (!isAssetOpPermitted(cap, asset, op)) return null;
  if (op.kind === 'drivePort') {
    return {
      ...asset,
      portValues: { ...asset.portValues, [op.portId]: op.val },
    };
  }
  return {
    ...asset,
    privateComplex: deformComplexVertex(asset.privateComplex, op.vertexId, op.delta, op.prevOnly),
  };
}

export function applyAssetScript(
  cap: Capability,
  asset: EncapsulatedAsset,
  ops: readonly AssetOp[],
): EncapsulatedAsset | null {
  let cur: EncapsulatedAsset = asset;
  for (const op of ops) {
    const next = applyAssetOp(cap, cur, op);
    if (!next) return null;
    cur = next;
  }
  return cur;
}
