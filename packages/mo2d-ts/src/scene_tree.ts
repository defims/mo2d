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
  /**
   * Optional `EncapsulatedAsset.assetId` binding this `SceneNode` as an asset boundary
   * directly inside the inductive `SceneTree` (zero extra wrapper shell outside `SceneTree`).
   */
  readonly assetRef?: number;
  /**
   * Explicit ownership kind for `assetRef` nodes:
   * - `'external'`: read-only externally referenced asset (`Capability::Driver`, non-drillable);
   * - `'owned'`: local drillable asset (remains editable even when `children` is initially empty).
   * When omitted (legacy `.mo2d/v9.0`), `isExternalAssetLeaf` falls back to `children.length === 0`.
   */
  readonly assetKind?: AssetKind;
  /**
   * @deprecated Legacy `.mo2d/v9.0` per-node read-only boundary seal (`Capability::Driver` lock).
   */
  readonly sealed?: boolean;
}

/** Explicit ownership discriminant for `SceneNode.assetRef` boundaries. */
export type AssetKind = 'owned' | 'external';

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

export function findSceneNode(node: SceneNode, target: NodeId): SceneNode | null {
  if (node.id === target) return node;
  for (const c of node.children) {
    const found = findSceneNode(c, target);
    if (found) return found;
  }
  return null;
}

/** Returns the inclusive ancestor path `[root, ..., target]` if `target` exists in `root`. */
export function findSceneNodePath(root: SceneNode, target: NodeId): readonly SceneNode[] | null {
  if (root.id === target) return [root];
  for (const c of root.children) {
    const sub = findSceneNodePath(c, target);
    if (sub) return [root, ...sub];
  }
  return null;
}

/**
 * True when `node` is an externally referenced `EncapsulatedAsset`:
 * - Uses explicit `assetKind` when present (`'external'` => true, `'owned'` => false even with empty `children`);
 * - Falls back to `children.length === 0` for legacy `.mo2d/v9.0` nodes omitting `assetKind`.
 */
export function isExternalAssetLeaf(node: SceneNode): boolean {
  if (node.assetRef === undefined) return false;
  if (node.assetKind !== undefined) return node.assetKind === 'external';
  return node.children.length === 0;
}

/**
 * True when Semantic Zoom can dive into `target` along `root`:
 * - `target` must exist in `root`;
 * - neither `target` nor any ancestor may be a non-drillable external asset leaf
 *   (or carry a legacy v9.0 `sealed` read-only flag).
 */
export function canDiveIntoSceneNode(root: SceneNode, target: NodeId): boolean {
  const path = findSceneNodePath(root, target);
  if (!path) return false;
  return !path.some((n) => isExternalAssetLeaf(n) || Boolean(n.sealed));
}

/**
 * @deprecated Retained for `.mo2d/v9.0` backward-compatible wire loading and WASM parity.
 * Prefer structural external-reference leaf nodes (`assetRef` + empty `children`) and scope-based diving.
 */
export function setSceneSealed(node: SceneNode, target: NodeId, sealed: boolean): SceneNode {
  const nextChildren = node.children.map((c) => setSceneSealed(c, target, sealed));
  if (node.id !== target) {
    return { ...node, children: nextChildren };
  }
  if (sealed) {
    return { ...node, sealed: true, children: nextChildren };
  }
  const { sealed: _removed, ...rest } = node;
  return { ...rest, children: nextChildren };
}

/** True if `target` itself or any ancestor along `root -> ... -> target` carries legacy `sealed: true`. */
export function isSceneNodeSealed(root: SceneNode, target: NodeId): boolean {
  const path = findSceneNodePath(root, target);
  if (!path) return Boolean(root.sealed);
  return path.some((n) => Boolean(n.sealed));
}

/** True if any strict ancestor of `target` (excluding `target` itself) carries legacy `sealed: true`. */
export function hasSealedAncestor(root: SceneNode, target: NodeId): boolean {
  const path = findSceneNodePath(root, target);
  if (!path || path.length <= 1) return false;
  return path.slice(0, -1).some((n) => Boolean(n.sealed));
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

export function validateSceneRefs(
  node: SceneNode,
  cc: CurveComplex,
  seenIds: Set<NodeId> = new Set<NodeId>(),
): void {
  if (seenIds.has(node.id)) {
    throw new Error(`duplicate SceneNode id ${node.id} in SceneTree`);
  }
  seenIds.add(node.id);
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
    validateSceneRefs(child, cc, seenIds);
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

/**
 * Returns the set of `MatterId`s explicitly mounted as `matterVisual` `SceneNode`s whose
 * effective visibility in `SceneTree` is `false` (either the node itself or an ancestor is hidden).
 * Matters without an explicit `matterVisual` node are not included (remain visible by default).
 */
export function collectHiddenMatterVisualIds(root: SceneNode): ReadonlySet<MatterId> {
  const all = new Set<MatterId>();
  const visible = new Set<MatterId>();
  const walk = (node: SceneNode, parentVisible: boolean): void => {
    const effVisible = parentVisible && node.visible;
    if (node.payload.kind === 'matterVisual') {
      all.add(node.payload.matterId);
      if (effVisible) visible.add(node.payload.matterId);
    }
    for (const child of node.children) {
      walk(child, effVisible);
    }
  };
  walk(root, true);
  const hidden = new Set<MatterId>();
  for (const id of all) {
    if (!visible.has(id)) hidden.add(id);
  }
  return hidden;
}
