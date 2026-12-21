// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * mo2d v9.0 Axiom 2 — Intrinsically Acyclic `SceneTree`, `Clip`, `BlendMode` & `Visualizable`.
 *
 * 1:1 TypeScript mirror of `formal/Mo2dV9/SceneTree.lean` and `engine/src/v9/scene_tree.rs`.
 */

import {
  findEdge,
  findFace,
  type CurveComplex,
  type CurveEdge,
  type EdgeId,
  type Face,
  type FaceId,
  type MatterId,
  type NodeId,
  type Scalar,
} from './curve_complex.ts';

export type BlendMode = 'normal' | 'multiply' | 'screen' | 'add';

export function isValidBlendMode(s: string): s is BlendMode {
  return s === 'normal' || s === 'multiply' || s === 'screen' || s === 'add';
}

export type DrawPayload =
  | { readonly kind: 'empty' }
  | { readonly kind: 'edges'; readonly edgeIds: readonly EdgeId[] }
  | { readonly kind: 'faces'; readonly faceIds: readonly FaceId[] }
  | { readonly kind: 'matterVisual'; readonly matterId: MatterId };

export interface SceneNode {
  readonly id: NodeId;
  readonly visible: boolean;
  /** Fixed-point opacity in `0..=1000`. */
  readonly opacity: number;
  readonly blend: BlendMode;
  readonly clipFace: FaceId | null;
  readonly payload: DrawPayload;
  readonly children: readonly SceneNode[];
}

export function emptySceneRoot(id: NodeId = 0): SceneNode {
  return {
    id,
    visible: true,
    opacity: 1000,
    blend: 'normal',
    clipFace: null,
    payload: { kind: 'empty' },
    children: [],
  };
}

export function sceneNodeSize(node: SceneNode): number {
  let count = 1;
  for (const c of node.children) {
    count += sceneNodeSize(c);
  }
  return count;
}

export function sceneNodeContains(node: SceneNode, target: NodeId): boolean {
  if (node.id === target) return true;
  return node.children.some((c) => sceneNodeContains(c, target));
}

export function setSceneVisible(node: SceneNode, target: NodeId, visible: boolean): SceneNode {
  return {
    ...node,
    visible: node.id === target ? visible : node.visible,
    children: node.children.map((c) => setSceneVisible(c, target, visible)),
  };
}

export function setSceneBlend(node: SceneNode, target: NodeId, blend: BlendMode): SceneNode {
  return {
    ...node,
    blend: node.id === target ? blend : node.blend,
    children: node.children.map((c) => setSceneBlend(c, target, blend)),
  };
}

export function setSceneClip(
  node: SceneNode,
  target: NodeId,
  clipFace: FaceId | null,
): SceneNode {
  return {
    ...node,
    clipFace: node.id === target ? clipFace : node.clipFace,
    children: node.children.map((c) => setSceneClip(c, target, clipFace)),
  };
}

export function rewritePayloadForSplit(
  payload: DrawPayload,
  targetId: EdgeId,
  e1Id: EdgeId,
  e2Id: EdgeId,
): DrawPayload {
  if (payload.kind !== 'edges') return payload;
  const edgeIds: EdgeId[] = [];
  for (const eid of payload.edgeIds) {
    if (eid === targetId) {
      edgeIds.push(e1Id, e2Id);
    } else {
      edgeIds.push(eid);
    }
  }
  return { kind: 'edges', edgeIds };
}

export function rewriteSceneForSplit(
  node: SceneNode,
  targetId: EdgeId,
  e1Id: EdgeId,
  e2Id: EdgeId,
): SceneNode {
  return {
    ...node,
    payload: rewritePayloadForSplit(node.payload, targetId, e1Id, e2Id),
    children: node.children.map((c) => rewriteSceneForSplit(c, targetId, e1Id, e2Id)),
  };
}

export function validateSceneRefs(node: SceneNode, cc: CurveComplex): void {
  if (!Number.isSafeInteger(node.opacity) || node.opacity < 0 || node.opacity > 1000) {
    throw new Error(`SceneNode ${node.id} opacity must be integer in 0..=1000, got ${node.opacity}`);
  }
  if (!isValidBlendMode(node.blend)) {
    throw new Error(`SceneNode ${node.id} invalid blend '${String(node.blend)}'`);
  }
  if (node.clipFace !== null && !findFace(cc, node.clipFace)) {
    throw new Error(`SceneNode ${node.id} clipFace references missing FaceId ${node.clipFace}`);
  }
  if (node.payload.kind === 'edges') {
    for (const eid of node.payload.edgeIds) {
      if (!findEdge(cc, eid)) {
        throw new Error(`SceneNode ${node.id} payload references missing EdgeId ${eid}`);
      }
    }
  } else if (node.payload.kind === 'faces') {
    for (const fid of node.payload.faceIds) {
      if (!findFace(cc, fid)) {
        throw new Error(`SceneNode ${node.id} payload references missing FaceId ${fid}`);
      }
    }
  }
  for (const child of node.children) {
    validateSceneRefs(child, cc);
  }
}

export interface VisualLine {
  readonly tag: number;
  readonly pts: readonly (readonly [Scalar, Scalar])[];
  readonly closed: boolean;
}

export function projectEdgeVisual(e: CurveEdge): VisualLine[] {
  return [{ tag: e.id, pts: [[e.ctrlX, e.ctrlY]], closed: false }];
}

export function projectFaceVisual(f: Face): VisualLine[] {
  return [{ tag: f.id, pts: [], closed: true }];
}

/** Invisible `SceneNode` strictly emits empty visual lines (`invisible_node_emits_empty`). */
export function collectSceneVisuals(
  node: SceneNode,
  resolve: (payload: DrawPayload) => VisualLine[],
): VisualLine[] {
  if (!node.visible) return [];
  const out = [...resolve(node.payload)];
  for (const child of node.children) {
    out.push(...collectSceneVisuals(child, resolve));
  }
  return out;
}
