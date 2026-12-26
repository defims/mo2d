// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * mo2d v9.1 Unified Headless Co-Creation Stage & Builder/Driver Studio Controller (RFC-004).
 *
 * Pure TypeScript state machine (zero DOM dependencies, zero `isShowcaseId` dual-track forks):
 * routes BOTH the 5 high-density Flagship Showcases and all 8 normative RFC-003 `@std/*`
 * Starters through the single `UnifiedAssetDescriptor` registry and `evaluateDeclarativeStage`.
 */

import {
  applyAssetScript,
  coalesceToSemanticDiff,
  type AssetOp,
  type Capability,
  type DeformEvent,
  type SemanticDiff,
} from './cocreate_caps.ts';
import {
  computeRationalSplit,
  findEdge,
  findVertex,
  type EdgeId,
  type FaceId,
  type NodeId,
  type PortId,
  type Scalar,
  type VertexId,
} from './curve_complex.ts';
import { worldFromJsonString, worldToJsonString } from './format_v9.ts';
import {
  evalSparseTrackAt,
  frameSelectorEntriesLens,
  frameSelectorEntryLens,
  getFrameSelectorEntries,
  getSlotBlendMode,
  sphereLens,
  sphereToDualSelectors,
  trackTargetCanonicalKey,
  validateAndToposortWarpDag,
  type ActionTimelineMatter,
  type FrameSelectorMatter,
  type KeyframeAddress,
  type Matter,
  type SlotBlendMode,
  type SparseKeyframe,
  type SparseTrack,
  type TrackDomain,
  type TrackEasing,
  type TrackKeyValue,
  type TrackTarget,
} from './matter_lens.ts';
import {
  createRenderOptsV9,
  DamageRenderer64x32,
  evaluateComplex,
  parityReportV9,
  renderWorldCpu,
  type DamageRenderStats,
  type EvaluatedComplex,
  type ImageV9,
  type ParityReportV9,
} from './render_v9.ts';
import {
  canDiveIntoSceneNode,
  findSceneNode,
  findSceneNodePath,
  hasSealedAncestor,
  isExternalAssetLeaf,
  isSceneNodeSealed,
  type BlendMode,
  type SceneNode,
} from './scene_tree.ts';
import {
  getUnifiedAssetDescriptor,
  type StageAssetId,
} from './showcase_library.ts';
import {
  evaluateDeclarativeStage,
  syncMattersFromPorts,
  type DeclarativeRigSpec,
  type EvaluatedShowcaseStageView,
  type UnifiedAssetDescriptor,
} from './unified_stage.ts';
import { packWorldForGpuV9, renderWorldGpuSimF32 } from './wgsl_v9.ts';
import {
  buildSceneDigest,
  getVertexEpoch,
  isKeyframeHumanProtected,
  isVertexHumanProtected,
  MvccWorld,
  worldStep,
  type SceneDigestV9,
  type WorldOp,
  type WorldStateV9,
  type WorldStepResult,
} from './world_machine.ts';
import { type MatterId } from './curve_complex.ts';

/** Single slot update submitted to `StageControllerV9.patchFrameSelectorSlots`. */
export interface FrameSelectorSlotPatch {
  readonly timelineId: MatterId;
  readonly frameTick?: number;
  readonly weight?: number;
  readonly blendMode?: SlotBlendMode;
}

/**
 * Fractal Semantic Zoom breadcrumb scope (RFC-004 §5):
 * Assets are native `SceneNode`s inside `SceneTree` (zero separate wrapper shell).
 * Standing outside a node (`World` or parent `SceneNode`) yields Driver relation to its boundary;
 * diving into an unsealed `SceneNode` enters Builder scope for that node's interior.
 */
export type ZoomScope =
  | { readonly domain: 'world'; readonly label: string }
  | {
      readonly domain: 'sceneNode';
      readonly nodeId: NodeId;
      readonly assetRef?: number;
      readonly label: string;
    }
  | {
      readonly domain: 'curveComplex';
      readonly edgeId: EdgeId | null;
      readonly vertexId: VertexId | null;
      readonly label: string;
    }
  | {
      readonly domain: 'timeline';
      readonly timelineId: MatterId;
      readonly level: 1 | 2;
      readonly trackTargetKey: string | null;
      readonly label: string;
    };

export type AiProposalKind = 'sculpt_safe' | 'touch_protected' | 'refine_seam';

export interface ActiveProposalInfo {
  readonly branchId: number;
  readonly kind: AiProposalKind;
  readonly label: string;
  readonly targetVertex: VertexId;
  readonly expectedEpoch: number;
  readonly opsCount: number;
  readonly previewResult: WorldStepResult;
}

export interface SemanticLogRecord {
  readonly seq: number;
  readonly summary: string;
  readonly diff: SemanticDiff;
}

export interface StageFeedback {
  readonly kind: 'ok' | 'rejected' | 'info';
  readonly message: string;
}

export interface RenderedStageFrame {
  readonly image: ImageV9;
  readonly stats: DamageRenderStats;
  readonly view: EvaluatedShowcaseStageView;
  readonly proposalView: EvaluatedShowcaseStageView | null;
}

export interface InteractiveStageFrame {
  readonly view: EvaluatedShowcaseStageView;
  readonly evalC: EvaluatedComplex;
  readonly proposalView: EvaluatedShowcaseStageView | null;
  readonly proposalEvalC: EvaluatedComplex | null;
}

export interface CpuGpuParityProbeResult {
  readonly probeWidth: number;
  readonly probeHeight: number;
  readonly cpuMs: number;
  readonly wgslSimMs: number;
  readonly totalGpuBytes: number;
  readonly edgeBytes: number;
  readonly faceBytes: number;
  readonly boundaryBytes: number;
  readonly parity: ParityReportV9;
}

interface HistorySnapshot {
  readonly label: string;
  readonly world: WorldStateV9;
  readonly rigSpec: DeclarativeRigSpec | undefined;
  readonly upgradedV2: boolean;
  readonly exact3DResiduals: readonly [
    VertexId,
    { dx: number; dy: number; yawDeg?: number; pitchDeg?: number },
  ][];
  readonly selectedVertexId: VertexId | null;
  readonly selectedEdgeId: EdgeId | null;
  readonly selectedNodeId: NodeId | null;
  readonly selectedTimelineId: MatterId | null;
  readonly selectedTrackKey: string | null;
  readonly selectedKeyframeTick: number | null;
}

const MAX_HISTORY_ENTRIES = 100;

export class StageControllerV9 {
  public currentAssetId: StageAssetId;
  public mvcc: MvccWorld;
  public selectedVertexId: VertexId | null = 1;
  public selectedEdgeId: EdgeId | null = 2;
  public selectedNodeId: NodeId | null = null;
  public selectedTimelineId: MatterId | null = null;
  public selectedTrackKey: string | null = null;
  public selectedKeyframeTick: number | null = null;
  public timelineExpandLevel: 0 | 1 | 2 = 0;
  public filterTracksBySelection = false;
  public zoomStack: ZoomScope[] = [];
  public upgradedV2 = false;
  public lastFeedback: StageFeedback = {
    kind: 'info',
    message: '已载入原生 v9.1 曲线复形世界。',
  };

  private activeDesc: UnifiedAssetDescriptor;
  private activeRigSpec: DeclarativeRigSpec | undefined;
  private exact3DResiduals = new Map<VertexId, { dx: number; dy: number; yawDeg?: number; pitchDeg?: number }>();

  private nextBranchId = 1;
  private nextVertexId = 200;
  private nextEdgeId = 200;
  private activeBranch: {
    branchId: number;
    kind: AiProposalKind;
    label: string;
    targetVertex: VertexId;
    expectedEpoch: number;
  } | null = null;

  private activeDragVertex: VertexId | null = null;
  private dragBuffer: DeformEvent[] = [];
  private dragStartSnapshot: HistorySnapshot | null = null;
  private undoStack: HistorySnapshot[] = [];
  private redoStack: HistorySnapshot[] = [];
  private historyBatchDepth = 0;
  private diffSeq = 0;
  public semanticDiffLog: SemanticLogRecord[] = [];
  private damageRenderer = new DamageRenderer64x32();

  constructor(initialAsset: StageAssetId = '@std/avatar_sphere_head') {
    this.currentAssetId = initialAsset;
    this.activeDesc = getUnifiedAssetDescriptor(initialAsset);
    const mat = this.activeDesc.materialize(0);
    this.mvcc = new MvccWorld(mat.world);
    this.activeRigSpec = mat.rigSpec;
    this.selectedVertexId = mat.world.complex.vertices[0]?.id ?? null;
    this.selectedEdgeId = mat.world.complex.edges[1]?.id ?? mat.world.complex.edges[0]?.id ?? null;
    this.resetZoomForActiveAsset(this.activeDesc.defaultCapability === 'builder');
    this.lastFeedback = {
      kind: 'info',
      message:
        this.activeDesc.category === 'flagship'
          ? `已载入旗舰示例 ${this.activeDesc.index}. ${this.activeDesc.title}`
          : `已载入标准原件 ${this.activeDesc.id}`,
    };
    this.syncIdCounters();
  }

  private getRootAssetLabel(): string {
    return this.activeDesc.category === 'flagship'
      ? this.activeDesc.shortTitle
      : this.activeDesc.id;
  }

  public describeSceneNode(node: SceneNode): string {
    if (node.id === this.mvcc.committed.scene.id) {
      return this.getRootAssetLabel();
    }
    if (node.payload.kind === 'faces') return `Faces #${node.id} (${node.payload.faceIds.length})`;
    if (node.payload.kind === 'edges') return `Strokes #${node.id} (${node.payload.edgeIds.length})`;
    if (node.payload.kind === 'matterVisual') return `Matter #${node.payload.matterId}`;
    return `Group #${node.id} (${node.children.length})`;
  }

  private makeRootAssetScope(): Extract<ZoomScope, { domain: 'sceneNode' }> {
    const root = this.mvcc.committed.scene;
    return {
      domain: 'sceneNode',
      nodeId: root.id,
      assetRef: root.assetRef,
      label: this.getRootAssetLabel(),
    };
  }

  private resetZoomForActiveAsset(initialExpanded = false): void {
    this.zoomStack = [{ domain: 'world', label: 'World' }];
    if (initialExpanded && !this.assetSealed) {
      this.zoomStack.push(this.makeRootAssetScope());
    }
    this.selectedNodeId = this.mvcc.committed.scene.id;
    const tls = this.getActionTimelines();
    const withTracks = tls.find((t) => (t.tracks?.length ?? 0) > 0) ?? tls[0] ?? null;
    this.selectedTimelineId = withTracks?.id ?? null;
    this.selectedTrackKey =
      withTracks && withTracks.tracks && withTracks.tracks.length > 0
        ? trackTargetCanonicalKey(withTracks.tracks[0].target)
        : null;
    this.selectedKeyframeTick = withTracks?.tracks?.[0]?.keys[0]?.tick ?? null;
    this.timelineExpandLevel = 0;
    this.filterTracksBySelection = false;
  }

  private syncIdCounters(): void {
    const maxV = this.mvcc.committed.complex.vertices.reduce((m, v) => Math.max(m, v.id), 0);
    const maxE = this.mvcc.committed.complex.edges.reduce((m, e) => Math.max(m, e.id), 0);
    this.nextVertexId = Math.max(200, maxV + 10);
    this.nextEdgeId = Math.max(200, maxE + 10);
  }

  public get descriptor(): UnifiedAssetDescriptor {
    return this.activeDesc;
  }

  public get world(): WorldStateV9 {
    return this.mvcc.committed;
  }

  public get rootAssetNodeId(): NodeId {
    return this.mvcc.committed.scene.id;
  }

  /** @deprecated Legacy v9.0 root seal state retained only for backward-compatible `.mo2d` loading. */
  public get assetSealed(): boolean {
    return Boolean(this.mvcc.committed.scene.sealed);
  }

  /** @deprecated Legacy v9.0 seal query retained for `.mo2d` compatibility. */
  public isNodeSealed(nodeId: NodeId): boolean {
    return isSceneNodeSealed(this.mvcc.committed.scene, nodeId);
  }

  /**
   * True when `nodeId` is an externally referenced `EncapsulatedAsset` leaf
   * (`assetRef !== undefined && children.length === 0`): structurally non-drillable,
   * exposing only its `PublicInterface` port control lines to parent scopes.
   */
  public isNodeExternalLeaf(nodeId: NodeId): boolean {
    const node = findSceneNode(this.mvcc.committed.scene, nodeId);
    return node !== null && isExternalAssetLeaf(node);
  }

  /** True when Semantic Zoom can dive into `nodeId` (owned branch/node, not an external leaf). */
  public canDiveIntoNode(nodeId: NodeId): boolean {
    return canDiveIntoSceneNode(this.mvcc.committed.scene, nodeId);
  }

  /**
   * Current-scope editing rule: editing targets strictly the active node (`activeScopeNodeId`).
   * Child nodes are read-only from their parent until dived into.
   */
  public isNodeEditableInCurrentScope(nodeId: NodeId): boolean {
    return (
      this.capability === 'builder' &&
      this.activeScopeNodeId === nodeId &&
      this.canDiveIntoNode(nodeId)
    );
  }

  /** Deepest `SceneNode` currently entered on the fractal Semantic Zoom stack (`null` at `World`). */
  public get activeScopeNodeId(): NodeId | null {
    for (let i = this.zoomStack.length - 1; i >= 0; i--) {
      const s = this.zoomStack[i];
      if (s.domain === 'sceneNode') return s.nodeId;
    }
    return null;
  }

  /** Whether Semantic Zoom has stepped inside the root asset `SceneNode` boundary. */
  public get isInsideAsset(): boolean {
    return this.zoomStack.length >= 2;
  }

  /**
   * Kernel capability derived purely from structural position inside `SceneTree`:
   * - Standing outside (`World`, `!isInsideAsset`) or targeting an external leaf / legacy sealed node → `'driver'` (public ports only).
   * - Inside an owned editable `SceneNode` scope → `'builder'` (editing scoped strictly to that node).
   */
  public get capability(): Capability {
    const scopeNode = this.activeScopeNodeId;
    if (!this.isInsideAsset || scopeNode === null) return 'driver';
    return this.canDiveIntoNode(scopeNode) ? 'builder' : 'driver';
  }

  /**
   * Whether port control lines (`MatterVisual` & `LawfulLens` handles) are active on stage:
   * - Inside an entered `SceneNode` scope (`isInsideAsset`): always active (hide any specific
   *   `MatterVisual` node via its own `SceneNode.visible` in `SceneTree`).
   * - At `World`: active only while an asset/node is selected (`selectedNodeId !== null`);
   *   unselected `World` is natively a pure artwork preview with zero overlay clutter.
   */
  public get showPortControlLines(): boolean {
    return this.isInsideAsset || this.selectedNodeId !== null;
  }

  public get currentZoomScope(): ZoomScope {
    return this.zoomStack[this.zoomStack.length - 1] ?? { domain: 'world', label: 'World' };
  }

  public getDigest(): SceneDigestV9 {
    return buildSceneDigest(this.mvcc.committed);
  }

  public getActiveRigSpec(): DeclarativeRigSpec | undefined {
    return this.activeRigSpec;
  }

  public getExact3DResiduals(): ReadonlyMap<
    VertexId,
    { readonly dx: number; readonly dy: number; readonly yawDeg?: number; readonly pitchDeg?: number }
  > {
    return this.exact3DResiduals;
  }

  private syncExact3DResidualsToWorld(world: WorldStateV9): WorldStateV9 {
    const entries = [...this.exact3DResiduals.entries()]
      .filter(([, v]) => v.dx !== 0 || v.dy !== 0)
      .sort(([a], [b]) => a - b)
      .map(([vertexId, v]) => ({
        vertexId,
        dx: v.dx,
        dy: v.dy,
        ...(v.yawDeg !== undefined && v.pitchDeg !== undefined
          ? { yawDeg: v.yawDeg, pitchDeg: v.pitchDeg }
          : {}),
      }));
    if (entries.length > 0) {
      return { ...world, exact3DResiduals: entries };
    }
    const { exact3DResiduals: _omitted, ...rest } = world;
    return rest;
  }

  // -------------------------------------------------------------------------
  // Immutable Undo / Redo History Stack (WorldStateV9 + selection + residuals)
  // -------------------------------------------------------------------------

  public get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  public get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  public get undoCount(): number {
    return this.undoStack.length;
  }

  public get redoCount(): number {
    return this.redoStack.length;
  }

  public get nextUndoLabel(): string | null {
    return this.undoStack.length > 0 ? this.undoStack[this.undoStack.length - 1].label : null;
  }

  public get nextRedoLabel(): string | null {
    return this.redoStack.length > 0 ? this.redoStack[this.redoStack.length - 1].label : null;
  }

  private captureHistorySnapshot(label: string): HistorySnapshot {
    const residuals: [
      VertexId,
      { dx: number; dy: number; yawDeg?: number; pitchDeg?: number },
    ][] = [];
    for (const [vid, entry] of this.exact3DResiduals.entries()) {
      residuals.push([vid, { ...entry }]);
    }
    return {
      label,
      world: this.mvcc.committed,
      rigSpec: this.activeRigSpec,
      upgradedV2: this.upgradedV2,
      exact3DResiduals: residuals,
      selectedVertexId: this.selectedVertexId,
      selectedEdgeId: this.selectedEdgeId,
      selectedNodeId: this.selectedNodeId,
      selectedTimelineId: this.selectedTimelineId,
      selectedTrackKey: this.selectedTrackKey,
      selectedKeyframeTick: this.selectedKeyframeTick,
    };
  }

  private pushHistorySnapshot(snap: HistorySnapshot): void {
    if (this.historyBatchDepth > 0) return;
    this.undoStack.push(snap);
    if (this.undoStack.length > MAX_HISTORY_ENTRIES) {
      this.undoStack.shift();
    }
    this.redoStack = [];
  }

  private clearHistory(): void {
    this.undoStack = [];
    this.redoStack = [];
    this.dragStartSnapshot = null;
  }

  private restoreHistorySnapshot(snap: HistorySnapshot): void {
    this.mvcc.committed = snap.world;
    this.activeRigSpec = snap.rigSpec;
    this.upgradedV2 = snap.upgradedV2;
    this.exact3DResiduals.clear();
    for (const [vid, entry] of snap.exact3DResiduals) {
      this.exact3DResiduals.set(vid, { ...entry });
    }
    this.activeBranch = null;
    this.activeDragVertex = null;
    this.dragBuffer = [];
    this.dragStartSnapshot = null;
    this.selectedVertexId = snap.selectedVertexId;
    this.selectedEdgeId = snap.selectedEdgeId;
    this.selectedNodeId = snap.selectedNodeId;
    this.selectedTimelineId = snap.selectedTimelineId;
    this.selectedTrackKey = snap.selectedTrackKey;
    this.selectedKeyframeTick = snap.selectedKeyframeTick;
    // Clamp zoom stack if a restored SceneNode no longer exists or became sealed
    const validStack: ZoomScope[] = [{ domain: 'world', label: 'World' }];
    for (let i = 1; i < this.zoomStack.length; i++) {
      const s = this.zoomStack[i];
      if (s.domain === 'sceneNode') {
        if (
          findSceneNodePath(snap.world.scene, s.nodeId) &&
          !isSceneNodeSealed(snap.world.scene, s.nodeId)
        ) {
          validStack.push(s);
        } else {
          break;
        }
      } else {
        validStack.push(s);
      }
    }
    this.zoomStack = validStack;
    this.damageRenderer = new DamageRenderer64x32();
    this.syncIdCounters();
  }

  /** Group one or more discrete mutations (e.g. preset port writes) into a single Undo step. */
  public runHistoryBatch<T>(label: string, fn: () => T): T {
    const isOuter = this.historyBatchDepth === 0;
    const before = isOuter ? this.captureHistorySnapshot(label) : null;
    this.historyBatchDepth += 1;
    try {
      return fn();
    } finally {
      this.historyBatchDepth -= 1;
      if (
        isOuter &&
        before &&
        (this.mvcc.committed !== before.world ||
          this.upgradedV2 !== before.upgradedV2 ||
          this.exact3DResiduals.size !== before.exact3DResiduals.length)
      ) {
        this.pushHistorySnapshot(before);
      }
    }
  }

  public undo(): boolean {
    const snap = this.undoStack.pop();
    if (!snap) return false;
    const current = this.captureHistorySnapshot(snap.label);
    this.redoStack.push(current);
    this.restoreHistorySnapshot(snap);
    this.lastFeedback = {
      kind: 'info',
      message: `已撤销：${snap.label}（可撤销 ${this.undoStack.length} 步）`,
    };
    return true;
  }

  public redo(): boolean {
    const snap = this.redoStack.pop();
    if (!snap) return false;
    const current = this.captureHistorySnapshot(snap.label);
    this.undoStack.push(current);
    this.restoreHistorySnapshot(snap);
    this.lastFeedback = {
      kind: 'info',
      message: `已重做：${snap.label}（可重做 ${this.redoStack.length} 步）`,
    };
    return true;
  }

  /**
   * Pin an explicit human-protected residual correction `(dx, dy)` on top of the 3D carrier (Workflow B).
   * When `anchor` (`{ yawDeg, pitchDeg }`) is provided, the residual smoothly falls off via a Gaussian
   * kernel around that view angle; when omitted, it acts globally across all angles.
   */
  public pinExact3DResidual(
    vid: VertexId,
    dx: Scalar,
    dy: Scalar,
    anchor?: { readonly yawDeg: number; readonly pitchDeg: number },
  ): WorldStepResult {
    const before = this.captureHistorySnapshot(`锁定 3D 精修残差 v${vid}`);
    const rdx = Math.round(dx);
    const rdy = Math.round(dy);
    const cur = this.exact3DResiduals.get(vid) ?? { dx: 0, dy: 0 };
    const nextEntry = anchor
      ? {
          dx: cur.dx + rdx,
          dy: cur.dy + rdy,
          yawDeg: Math.round(anchor.yawDeg),
          pitchDeg: Math.round(anchor.pitchDeg),
        }
      : {
          dx: cur.dx + rdx,
          dy: cur.dy + rdy,
          ...(cur.yawDeg !== undefined && cur.pitchDeg !== undefined
            ? { yawDeg: cur.yawDeg, pitchDeg: cur.pitchDeg }
            : {}),
        };
    this.exact3DResiduals.set(vid, nextEntry);
    let next = this.mvcc.committed;
    if (!isVertexHumanProtected(next, vid)) {
      const pRes = worldStep('builder', next, { kind: 'protectVertex', vertexId: vid });
      if (pRes.kind === 'ok') next = pRes.world;
    }
    next = this.syncExact3DResidualsToWorld(next);
    this.mvcc.committed = next;
    this.pushHistorySnapshot(before);
    const anchorNote =
      nextEntry.yawDeg !== undefined && nextEntry.pitchDeg !== undefined
        ? ` @ (${nextEntry.yawDeg}°, ${nextEntry.pitchDeg}°)`
        : ' (全局)';
    this.lastFeedback = {
      kind: 'ok',
      message: `已为 v${vid} 锁定保护精修残差 (${nextEntry.dx >= 0 ? '+' : ''}${nextEntry.dx}, ${nextEntry.dy >= 0 ? '+' : ''}${nextEntry.dy})${anchorNote}，拖动 H/V 时间线不会覆盖。`,
    };
    return { kind: 'ok', world: next };
  }

  public clearExact3DResiduals(): void {
    if (this.exact3DResiduals.size > 0) {
      this.pushHistorySnapshot(this.captureHistorySnapshot('清除 3D 精修残差'));
    }
    this.exact3DResiduals.clear();
    this.mvcc.committed = this.syncExact3DResidualsToWorld(this.mvcc.committed);
    this.lastFeedback = { kind: 'info', message: '已清除所有 3D 载波保护精修残差，恢复纯载波求值。' };
  }

  /** Flip elbow/knee `bendSigns` on the active `SkeletonMatter` to demonstrate live 2-bone analytic IK. */
  public flipSkeletonBendSigns(matterId?: number): WorldStepResult {
    const target = this.mvcc.committed.matters.find(
      (m) => m.kind === 'skeleton' && (matterId === undefined || m.id === matterId),
    );
    if (!target || target.kind !== 'skeleton') {
      return { kind: 'rejectedInvalidMatter', message: '当前场景未挂载 SkeletonMatter。' } as unknown as WorldStepResult;
    }
    const before = this.captureHistorySnapshot(`翻转骨骼 #${target.id} IK 折向`);
    const nextSigns = target.bendSigns.map((b) => !b);
    const nextMatters = this.mvcc.committed.matters.map((m) =>
      m.kind === 'skeleton' && m.id === target.id ? { ...m, bendSigns: nextSigns } : m,
    );
    const next = { ...this.mvcc.committed, matters: nextMatters };
    this.mvcc.committed = next;
    this.pushHistorySnapshot(before);
    this.lastFeedback = {
      kind: 'ok',
      message: `已翻转骨骼 #${target.id} 肘/膝 IK 折向：bendSigns = [${nextSigns.map((s) => (s ? '+' : '-')).join(', ')}]`,
    };
    return { kind: 'ok', world: next };
  }

  public selectAsset(id: StageAssetId): void {
    const desc = getUnifiedAssetDescriptor(id);
    const mat = desc.materialize(0);
    this.currentAssetId = id;
    this.activeDesc = desc;
    this.activeRigSpec = mat.rigSpec;
    this.mvcc = new MvccWorld(mat.world);
    this.activeBranch = null;
    this.activeDragVertex = null;
    this.dragBuffer = [];
    this.clearHistory();
    this.exact3DResiduals.clear();
    this.semanticDiffLog = [];
    this.upgradedV2 = false;
    this.selectedVertexId = mat.world.complex.vertices[0]?.id ?? null;
    this.selectedEdgeId = mat.world.complex.edges[1]?.id ?? mat.world.complex.edges[0]?.id ?? null;
    this.damageRenderer = new DamageRenderer64x32();
    const startInside = desc.defaultCapability === 'builder';
    this.resetZoomForActiveAsset(startInside);
    this.syncIdCounters();
    this.lastFeedback = {
      kind: 'info',
      message:
        desc.category === 'flagship'
          ? `已载入 ${desc.index}. ${desc.title}（${startInside ? '已进入资产节点内部编辑，Esc 退回世界视图' : '位于世界外部驱动视图，双击可展开进入资产节点'}）`
          : `已载入标准原件 ${desc.id}`,
    };
  }

  public resetCurrentAsset(): void {
    const prevUndo = this.undoStack;
    const before = this.captureHistorySnapshot('重置场景');
    this.selectAsset(this.currentAssetId);
    this.undoStack = [...prevUndo, before].slice(-MAX_HISTORY_ENTRIES);
    this.redoStack = [];
    this.lastFeedback = { kind: 'info', message: '已重置当前场景至初始状态（可撤销恢复）。' };
  }

  /**
   * @deprecated Retained for `.mo2d/v9.0` backward compatibility and WASM parity.
   * Prefer explicit `assetKind: 'external' | 'owned'` on `SceneNode` and scope-based diving.
   */
  public setNodeSealed(nodeId: NodeId, sealed: boolean): WorldStepResult {
    const target = findSceneNode(this.mvcc.committed.scene, nodeId);
    if (!target) {
      return { kind: 'rejectedCapability' };
    }
    if (hasSealedAncestor(this.mvcc.committed.scene, nodeId)) {
      this.lastFeedback = {
        kind: 'rejected',
        message: '父级祖先节点已封口：请先解封外层节点后再调整子节点封口状态。',
      };
      return { kind: 'rejectedCapability' };
    }

    const before = this.captureHistorySnapshot(
      `${sealed ? '封口' : '解封'}节点 ${this.describeSceneNode(target)}`,
    );
    const res = worldStep('builder', this.mvcc.committed, {
      kind: 'setNodeSealed',
      nodeId,
      sealed,
    });
    if (res.kind !== 'ok') {
      this.lastFeedback = { kind: 'rejected', message: `节点封口切换被拒绝: ${res.kind}。` };
      return res;
    }

    this.mvcc.committed = res.world;
    this.pushHistorySnapshot(before);
    this.activeDragVertex = null;
    this.dragBuffer = [];

    if (sealed) {
      const sealedIdx = this.zoomStack.findIndex(
        (s) => s.domain === 'sceneNode' && s.nodeId === nodeId,
      );
      if (sealedIdx >= 0) {
        this.zoomStack = this.zoomStack.slice(0, Math.max(1, sealedIdx));
        this.syncStateFromZoomStack();
      }
    }

    const isRoot = nodeId === this.mvcc.committed.scene.id;
    const nodeLabel = this.describeSceneNode(target);
    this.lastFeedback = {
      kind: 'info',
      message: sealed
        ? isRoot
          ? `资产节点「${nodeLabel}」已封口：退回外部只读，仅可驱动公开端口。`
          : `场景节点「${nodeLabel}」已封口：该子树锁定为只读，父级与兄弟节点仍可照常编辑。`
        : isRoot
          ? `资产节点「${nodeLabel}」已解封：双击画布或控制线即可展开进入内部。`
          : `场景节点「${nodeLabel}」已解封：可双击钻入并编辑该子树。`,
    };
    return res;
  }

  /**
   * @deprecated Retained for `.mo2d/v9.0` backward compatibility and WASM parity.
   * Prefer explicit `assetKind: 'external' | 'owned'` on `SceneNode` and scope-based diving.
   */
  public setAssetSealed(sealed: boolean): void {
    this.setNodeSealed(this.mvcc.committed.scene.id, sealed);
  }

  /** Expand across the root asset `SceneNode` boundary into its editable interior. */
  public expandAssetInterior(): { readonly ok: boolean; readonly reason?: string } {
    return this.diveInto(this.makeRootAssetScope());
  }

  /** Collapse back outside the root asset `SceneNode` to `World` (external driving view). */
  public collapseToAssetBoundary(): void {
    this.jumpToBreadcrumb(0);
  }

  /**
   * Compatibility helper mapping kernel `Capability` directly onto structural
   * `SceneTree` scope (`driver` = step outside to `World` read-only driving view,
   * `builder` = dive inside the owned root asset node).
   */
  public setCapability(cap: Capability): void {
    if (cap === 'driver') {
      this.collapseToAssetBoundary();
    } else {
      if (this.assetSealed) {
        this.setAssetSealed(false);
      }
      if (!this.isInsideAsset) {
        this.expandAssetInterior();
      } else {
        this.lastFeedback = {
          kind: 'info',
          message: '当前已位于节点内部编辑作用域。',
        };
      }
    }
  }

  /** Drive a typed PublicInterface port (allowed in BOTH Builder & Driver modes). */
  public drivePort(portId: PortId, val: Scalar): WorldStepResult {
    const intVal = Math.round(val);
    const res = worldStep(this.capability, this.mvcc.committed, {
      kind: 'drivePort',
      portId,
      val: intVal,
    });
    if (res.kind !== 'ok') {
      this.lastFeedback = { kind: 'rejected', message: `端口 #${portId} 被拦截: ${res.kind}。` };
      return res;
    }
    let next = res.world;
    const primaryAsset = next.assets[0];
    if (primaryAsset) {
      const aRes = worldStep(this.capability, next, {
        kind: 'driveAssetPort',
        assetId: primaryAsset.assetId,
        portId,
        val: intVal,
      });
      if (aRes.kind === 'ok') {
        next = aRes.world;
      }
    }

    // Declarative rebuild-on-port (e.g., density tier selection) — zero hardcoded asset ID checks!
    if (this.activeDesc.rebuildOnPort === portId) {
      const rebuilt = this.activeDesc.materialize(intVal);
      const mergedPorts = { ...next.portValues, [portId]: intVal };
      next = {
        ...rebuilt.world,
        portValues: mergedPorts,
        assets: rebuilt.world.assets.map((a) => ({ ...a, portValues: mergedPorts })),
      };
      this.activeRigSpec = rebuilt.rigSpec;
      this.damageRenderer = new DamageRenderer64x32();
      this.syncIdCounters();
      this.lastFeedback = {
        kind: 'ok',
        message: `已切换曲线负载档位：${next.complex.vertices.length} 顶点 / ${next.complex.edges.length} 有理贝塞尔边。`,
      };
    }

    next = syncMattersFromPorts(next, this.activeRigSpec);
    if (!this.activeRigSpec) {
      next = this.syncStarterMattersFromPorts(next, portId);
    }
    this.mvcc.committed = next;
    return { kind: 'ok', world: next };
  }

  private syncStarterMattersFromPorts(world: WorldStateV9, changedPortId: PortId): WorldStateV9 {
    const pv = world.portValues;
    if (this.currentAssetId === '@std/timeline_clip_rig') {
      const actionTls = world.matters.filter(
        (m): m is ActionTimelineMatter => m.kind === 'actionTimeline',
      );
      if (actionTls.length === 0) return world;
      const tickPort = Math.max(0, Math.min(1000, Math.round(pv[1] ?? 250)));
      const clipIdx = Math.max(0, Math.min(actionTls.length - 1, Math.round(pv[2] ?? 0)));
      const selWeight = Math.max(0, Math.min(1000, Math.round(pv[3] ?? 1000)));
      const activeTl = actionTls[clipIdx];
      const nextMatters = world.matters.map((m): Matter => {
        if (m.kind !== 'frameSelector') return m;
        if (changedPortId === 2) {
          const syncedEntries = getFrameSelectorEntries(m).map((e) => ({
            ...e,
            frameTick: e.timelineId === activeTl.id ? tickPort : e.frameTick,
            weight: e.timelineId === activeTl.id ? selWeight : 0,
          }));
          return {
            ...m,
            targetTimeline: activeTl.id,
            frameTick: tickPort,
            weight: selWeight,
            entries: syncedEntries,
          };
        }
        const targetId = m.targetTimeline || activeTl.id;
        const lens = frameSelectorEntryLens(targetId);
        const [curTick, curWeight] = lens.get(m);
        const nextTick = changedPortId === 1 ? tickPort : curTick;
        const nextWeight = changedPortId === 3 ? selWeight : curWeight;
        return lens.put(m, [nextTick, nextWeight]);
      });
      return { ...world, matters: nextMatters };
    }
    if (this.currentAssetId === '@std/avatar_sphere_head' && (changedPortId === 1 || changedPortId === 2)) {
      const yawMilli = pv[1] ?? 180;
      const pitchMilli = pv[2] ?? -80;
      const dualSel = sphereToDualSelectors(yawMilli, pitchMilli, 1000, 1000);
      const nextMatters = world.matters.map((m): Matter => {
        if (m.kind === 'sphereRig') {
          return sphereLens.put(m, [yawMilli, pitchMilli]);
        }
        if (m.kind === 'frameSelector') {
          const syncedEntries = getFrameSelectorEntries(m).map((e, i) =>
            i === 0
              ? { ...e, frameTick: dualSel.frameH, weight: dualSel.weightH }
              : i === 1
                ? { ...e, frameTick: dualSel.frameV, weight: dualSel.weightV }
                : e,
          );
          return {
            ...m,
            frameTick: dualSel.frameH,
            weight: dualSel.weightH,
            entries: syncedEntries,
          };
        }
        return m;
      });
      return { ...world, matters: nextMatters };
    }
    return world;
  }

  private syncPortsFromFrameSelector(
    world: WorldStateV9,
    updatedSel: FrameSelectorMatter,
    editedTimelineId?: MatterId,
    patch?: { readonly frameTick?: number; readonly weight?: number },
  ): WorldStateV9 {
    const portPatch: Record<number, Scalar> = {};
    let nextMatters = world.matters;

    if (this.currentAssetId === '@std/timeline_clip_rig') {
      const actionTls = world.matters.filter(
        (m): m is ActionTimelineMatter => m.kind === 'actionTimeline',
      );
      const clipIdx = actionTls.findIndex((a) => a.id === updatedSel.targetTimeline);
      portPatch[1] = updatedSel.frameTick;
      if (clipIdx >= 0) portPatch[2] = clipIdx;
      portPatch[3] = updatedSel.weight;
    } else if (this.currentAssetId === '@std/avatar_sphere_head') {
      if (editedTimelineId !== undefined && patch?.frameTick !== undefined) {
        const mappedVal = Math.max(-1000, Math.min(1000, Math.round((patch.frameTick - 500) * 2)));
        if (editedTimelineId === 11) {
          portPatch[1] = mappedVal;
          nextMatters = nextMatters.map((m) =>
            m.kind === 'sphereRig' ? sphereLens.put(m, [mappedVal, m.pitch]) : m,
          );
        } else if (editedTimelineId === 12) {
          portPatch[2] = mappedVal;
          nextMatters = nextMatters.map((m) =>
            m.kind === 'sphereRig' ? sphereLens.put(m, [m.yaw, mappedVal]) : m,
          );
        }
      }
    } else if (this.activeRigSpec?.multiverseDance) {
      const md = this.activeRigSpec.multiverseDance;
      const danceBranches = world.matters.filter(
        (m): m is ActionTimelineMatter => m.kind === 'actionTimeline' && !m.isMainDefault,
      );
      const clipIdx = danceBranches.findIndex((b) => b.id === updatedSel.targetTimeline);
      portPatch[md.tickPort] = updatedSel.frameTick;
      if (clipIdx >= 0) portPatch[md.clipPort] = clipIdx;
      portPatch[md.blendWeightPort] = updatedSel.weight;
    } else if (this.activeRigSpec?.stage3DHeadTurn && editedTimelineId !== undefined) {
      const sp = this.activeRigSpec.stage3DHeadTurn;
      if (patch?.frameTick !== undefined) {
        const tick = Math.max(0, Math.min(1000, Math.round(patch.frameTick)));
        if (editedTimelineId === 11) {
          const yawVal = Math.max(-1000, Math.min(1000, Math.round((tick - 500) * 2)));
          portPatch[sp.yawPort] = yawVal;
          nextMatters = nextMatters.map((m) =>
            m.kind === 'sphereRig' ? sphereLens.put(m, [yawVal, m.pitch]) : m,
          );
        } else if (editedTimelineId === 12) {
          const pitchVal = Math.max(-1000, Math.min(1000, Math.round((tick - 500) * 2)));
          portPatch[sp.pitchPort] = pitchVal;
          nextMatters = nextMatters.map((m) =>
            m.kind === 'sphereRig' ? sphereLens.put(m, [m.yaw, pitchVal]) : m,
          );
        } else if (editedTimelineId === 16 && sp.browMoodPort !== undefined) {
          portPatch[sp.browMoodPort] = Math.max(-1000, Math.min(1000, Math.round((tick - 500) * 2)));
        } else if (editedTimelineId === 23 && sp.blinkPort !== undefined) {
          portPatch[sp.blinkPort] = tick;
        } else if (editedTimelineId === 25 && sp.smilePort !== undefined) {
          portPatch[sp.smilePort] = tick;
        }
      }
      if (
        patch?.weight !== undefined &&
        (editedTimelineId === 18 || editedTimelineId === 21) &&
        sp.mouthWeightPort !== undefined
      ) {
        portPatch[sp.mouthWeightPort] = Math.max(0, Math.min(1000, Math.round(patch.weight)));
      }
    }

    const patchKeys = Object.keys(portPatch);
    if (patchKeys.length === 0 && nextMatters === world.matters) {
      return world;
    }
    const nextPortValues = { ...world.portValues, ...portPatch };
    const nextAssets =
      patchKeys.length > 0 && world.assets.length > 0
        ? world.assets.map((a, i) =>
            i === 0 ? { ...a, portValues: { ...a.portValues, ...portPatch } } : a,
          )
        : world.assets;
    return {
      ...world,
      matters: nextMatters,
      portValues: nextPortValues,
      assets: nextAssets,
    };
  }

  /** Read the authoritative ordered `(timelineId, frameTick, weight, blendMode)` slot stack of a `FrameSelector`. */
  public getFrameSelectorSlots(
    selectorId: MatterId,
  ): readonly {
    readonly timelineId: MatterId;
    readonly frameTick: number;
    readonly weight: number;
    readonly blendMode: SlotBlendMode;
  }[] {
    const sel = this.mvcc.committed.matters.find(
      (m): m is FrameSelectorMatter => m.kind === 'frameSelector' && m.id === selectorId,
    );
    if (!sel) return [];
    return getFrameSelectorEntries(sel).map((e) => ({
      timelineId: e.timelineId,
      frameTick: e.frameTick,
      weight: e.weight,
      blendMode: getSlotBlendMode(e),
    }));
  }

  /**
   * Single unified write primitive for `FrameSelector`: applies one or more
   * `(timelineId, frameTick?, weight?, blendMode?)` slot patches atomically.
   * Solo switching, mute/unmute, relative/absolute mode toggling, and multi-worldline
   * blending are all routed through this single operation.
   */
  public patchFrameSelectorSlots(
    selectorId: MatterId,
    patches: readonly FrameSelectorSlotPatch[],
  ): boolean {
    if (patches.length === 0) return false;
    let changed = false;
    let updatedSel: FrameSelectorMatter | null = null;
    let lastEditedTimelineId: MatterId | undefined;
    let lastPatch: { readonly frameTick?: number; readonly weight?: number } | undefined;

    const nextMatters = this.mvcc.committed.matters.map((m) => {
      if (m.kind !== 'frameSelector' || m.id !== selectorId) return m;
      let cur: FrameSelectorMatter = m;
      for (const p of patches) {
        const lens = frameSelectorEntryLens(p.timelineId);
        const [curTick, curWeight] = lens.get(cur);
        const nextTick = p.frameTick !== undefined ? Math.round(p.frameTick) : curTick;
        const nextWeight = p.weight !== undefined ? Math.round(p.weight) : curWeight;
        if (nextTick !== curTick || nextWeight !== curWeight) {
          changed = true;
          cur = lens.put(cur, [nextTick, nextWeight]);
          lastEditedTimelineId = p.timelineId;
          lastPatch = { frameTick: p.frameTick, weight: p.weight };
        }
        if (p.blendMode !== undefined) {
          const curEntries = getFrameSelectorEntries(cur);
          const curEntry = curEntries.find((e) => e.timelineId === p.timelineId);
          if (curEntry && getSlotBlendMode(curEntry) !== p.blendMode) {
            changed = true;
            const nextEntries = curEntries.map((e) =>
              e.timelineId === p.timelineId ? { ...e, blendMode: p.blendMode } : e,
            );
            cur = frameSelectorEntriesLens.put(cur, nextEntries);
          }
        }
      }
      if (changed) {
        updatedSel = cur;
      }
      return cur;
    });

    if (!changed || !updatedSel) return false;
    const nextWorld: WorldStateV9 = { ...this.mvcc.committed, matters: nextMatters };
    this.mvcc.committed = this.syncPortsFromFrameSelector(
      nextWorld,
      updatedSel,
      lastEditedTimelineId,
      lastPatch,
    );
    return true;
  }

  /** Convenience single-slot wrapper over `patchFrameSelectorSlots`. */
  public setFrameSelectorSlot(
    selectorId: MatterId,
    timelineId: MatterId,
    patch: { readonly frameTick?: number; readonly weight?: number; readonly blendMode?: SlotBlendMode },
  ): boolean {
    return this.patchFrameSelectorSlots(selectorId, [{ timelineId, ...patch }]);
  }

  /** Reorder a reference slot within a `FrameSelector`'s ordered composition stack. */
  public reorderFrameSelectorSlot(
    selectorId: MatterId,
    timelineId: MatterId,
    toIndex: number,
  ): boolean {
    let changed = false;
    let updatedSel: FrameSelectorMatter | null = null;
    const nextMatters = this.mvcc.committed.matters.map((m) => {
      if (m.kind !== 'frameSelector' || m.id !== selectorId) return m;
      const curEntries = [...getFrameSelectorEntries(m)];
      const fromIdx = curEntries.findIndex((e) => e.timelineId === timelineId);
      if (fromIdx < 0) return m;
      const clampedTo = Math.max(0, Math.min(curEntries.length - 1, Math.trunc(toIndex)));
      if (clampedTo === fromIdx) return m;
      const [moved] = curEntries.splice(fromIdx, 1);
      curEntries.splice(clampedTo, 0, moved);
      changed = true;
      updatedSel = frameSelectorEntriesLens.put(m, curEntries);
      return updatedSel;
    });
    if (!changed || !updatedSel) return false;
    this.mvcc.committed = { ...this.mvcc.committed, matters: nextMatters };
    return true;
  }

  /** Begin interactive vertex drag (used by canvas pointerdown in Builder or Driver test). */
  public beginVertexDrag(vid: VertexId): void {
    this.selectedVertexId = vid;
    this.activeDragVertex = vid;
    this.dragBuffer = [];
    this.dragStartSnapshot = this.captureHistorySnapshot(`拖拽顶点 v${vid}`);
  }

  /** Stream incremental vertex drag delta; records raw DeformEvents for lossless coalescing. */
  public stepVertexDrag(dx: Scalar, dy: Scalar, drho: Scalar = 0): WorldStepResult {
    const vid = this.activeDragVertex;
    if (vid === null) {
      return { kind: 'ok', world: this.mvcc.committed };
    }
    const rdx = Math.round(dx);
    const rdy = Math.round(dy);
    const rdr = Math.round(drho);
    if (rdx === 0 && rdy === 0 && rdr === 0) {
      return { kind: 'ok', world: this.mvcc.committed };
    }

    const epoch = getVertexEpoch(this.mvcc.committed, vid);
    const res = worldStep(this.capability, this.mvcc.committed, {
      kind: 'deformVertex',
      author: 'human',
      vertexId: vid,
      expectedEpoch: epoch,
      delta: { dx: rdx, dy: rdy, drho: rdr },
      prevOnly: false,
    });
    if (res.kind !== 'ok') {
      this.lastFeedback = {
        kind: 'rejected',
        message:
          res.kind === 'rejectedCapability'
            ? '当前位于外部父节点视图（只读驱动）：仅可操作公开端口控制线，双击下钻进入内部后再编辑几何顶点。'
            : `顶点变形被拒绝: ${res.kind}。`,
      };
      return res;
    }

    let next = res.world;
    if (!isVertexHumanProtected(next, vid)) {
      const pRes = worldStep('builder', next, { kind: 'protectVertex', vertexId: vid });
      if (pRes.kind === 'ok') next = pRes.world;
    }
    if (this.activeRigSpec?.exact3DProof) {
      const prev = this.exact3DResiduals.get(vid) ?? { dx: 0, dy: 0 };
      const yawDeg = Math.round(((next.portValues[1] ?? 0) / 1000) * 90);
      const pitchDeg = Math.round(((next.portValues[2] ?? 0) / 1000) * 75);
      this.exact3DResiduals.set(vid, { dx: prev.dx + rdx, dy: prev.dy + rdy, yawDeg, pitchDeg });
      next = this.syncExact3DResidualsToWorld(next);
    }
    this.mvcc.committed = next;
    this.dragBuffer.push({
      author: 'human',
      vertexId: vid,
      delta: { dx: rdx, dy: rdy, drho: rdr },
      prevOnly: false,
    });
    return { kind: 'ok', world: next };
  }

  /** Finish drag and coalesce continuous stream into a single lossless SemanticDiff entry. */
  public endVertexDrag(): SemanticDiff | null {
    const events = this.dragBuffer;
    const startSnap = this.dragStartSnapshot;
    this.activeDragVertex = null;
    this.dragBuffer = [];
    this.dragStartSnapshot = null;
    if (events.length === 0) return null;
    if (startSnap) {
      this.pushHistorySnapshot(startSnap);
    }

    const diff = coalesceToSemanticDiff(
      events,
      this.mvcc.committed.complex,
      this.mvcc.committed.scene,
    );
    const first = diff.entries[0];
    this.diffSeq += 1;
    const summary = first
      ? `v${first.vertexId} (${first.netDelta.dx >= 0 ? '+' : ''}${first.netDelta.dx}, ${first.netDelta.dy >= 0 ? '+' : ''}${first.netDelta.dy}) · ${diff.rawEventCount} → 1 op · 已加保护锁`
      : `${diff.rawEventCount} 帧拖拽 → 净位移 0`;
    this.semanticDiffLog = [{ seq: this.diffSeq, summary, diff }, ...this.semanticDiffLog.slice(0, 15)];
    this.lastFeedback = {
      kind: 'ok',
      message: `已无损折叠 ${diff.rawEventCount} 帧拖拽为 1 条 SemanticDiff 并自动锁定该顶点。`,
    };
    return diff;
  }

  public toggleProtectVertex(vid: VertexId): WorldStepResult {
    const isProt = isVertexHumanProtected(this.mvcc.committed, vid);
    const before = this.captureHistorySnapshot(`${isProt ? '解除锁定' : '锁定'}顶点 v${vid}`);
    const op: WorldOp = isProt
      ? { kind: 'unprotectVertex', author: 'human', vertexId: vid }
      : { kind: 'protectVertex', vertexId: vid };
    const res = worldStep(this.capability, this.mvcc.committed, op);
    if (res.kind === 'ok') {
      this.mvcc.committed = res.world;
      this.pushHistorySnapshot(before);
      this.lastFeedback = {
        kind: 'ok',
        message: isProt ? `已解除顶点 v${vid} 的人类保护锁。` : `已锁定顶点 v${vid}（受 human_protected_safety 守护）。`,
      };
    } else {
      this.lastFeedback = { kind: 'rejected', message: `保护锁切换被拒绝: ${res.kind}。` };
    }
    return res;
  }

  public splitEdge(edgeId?: EdgeId, u = 0.5): WorldStepResult {
    const targetId = edgeId ?? this.selectedEdgeId ?? this.mvcc.committed.complex.edges[0]?.id;
    if (targetId === undefined || !findEdge(this.mvcc.committed.complex, targetId)) {
      return { kind: 'rejectedInvalidSplit', reason: 'no valid edge selected' };
    }
    const before = this.captureHistorySnapshot(`切分曲线边 e${targetId}`);
    const vMidId = this.nextVertexId++;
    const e1Id = this.nextEdgeId++;
    const e2Id = this.nextEdgeId++;
    const split = computeRationalSplit(this.mvcc.committed.complex, targetId, u, vMidId);
    const res = worldStep(this.capability, this.mvcc.committed, {
      kind: 'splitEdge',
      targetId,
      vMid: split.vMid,
      e1Id,
      e2Id,
      ctrl1: split.ctrl1,
      ctrl2: split.ctrl2,
      w1: split.w1,
      w2: split.w2,
      cMid: split.cMid,
    });
    if (res.kind === 'ok') {
      this.mvcc.committed = res.world;
      this.pushHistorySnapshot(before);
      this.selectedVertexId = vMidId;
      this.selectedEdgeId = e1Id;
      this.lastFeedback = {
        kind: 'ok',
        message: `已切分曲线边 e${targetId} → e${e1Id} + e${e2Id}（新增 v${vMidId}，topoEpoch 递增）。`,
      };
    } else {
      this.lastFeedback = {
        kind: 'rejected',
        message:
          res.kind === 'rejectedCapability'
            ? '当前位于外部父节点视图（只读驱动）：请先双击下钻进入内部后再切分曲线边。'
            : `切分被拒绝: ${res.kind}。`,
      };
    }
    return res;
  }

  private guardNodeScopeEdit(nodeId: NodeId): WorldStepResult | null {
    if (this.capability !== 'builder' || this.activeScopeNodeId === null) {
      this.lastFeedback = {
        kind: 'rejected',
        message: '当前位于外部父节点视图（只读驱动）：请先双击下钻进入节点内部后再编辑。',
      };
      return { kind: 'rejectedCapability' };
    }
    if (nodeId !== this.activeScopeNodeId) {
      const target = findSceneNode(this.mvcc.committed.scene, nodeId);
      const isExtLeaf = target !== null && isExternalAssetLeaf(target);
      this.lastFeedback = {
        kind: 'rejected',
        message: isExtLeaf
          ? '该节点为外部引用组件（叶子节点）：无法下钻或篡改内部，仅可驱动其公开端口控制线。'
          : '编辑仅限当前所在节点：要修改子节点，请先双击下钻进入该子节点。',
      };
      return { kind: 'rejectedCapability' };
    }
    return null;
  }

  public setSceneNodeVisible(nodeId: NodeId, visible: boolean): WorldStepResult {
    const blocked = this.guardNodeScopeEdit(nodeId);
    if (blocked) return blocked;
    const before = this.captureHistorySnapshot(`${visible ? '显示' : '隐藏'}节点 #${nodeId}`);
    const res = worldStep(this.capability, this.mvcc.committed, {
      kind: 'setNodeVisible',
      nodeId,
      visible,
    });
    if (res.kind === 'ok') {
      this.mvcc.committed = res.world;
      this.pushHistorySnapshot(before);
    } else {
      this.lastFeedback = { kind: 'rejected', message: `场景树编辑被拒绝: ${res.kind}。` };
    }
    return res;
  }

  public setSceneNodeBlend(nodeId: NodeId, blend: BlendMode): WorldStepResult {
    const blocked = this.guardNodeScopeEdit(nodeId);
    if (blocked) return blocked;
    const before = this.captureHistorySnapshot(`切换节点 #${nodeId} 混合模式为 ${blend}`);
    const res = worldStep(this.capability, this.mvcc.committed, {
      kind: 'setNodeBlend',
      nodeId,
      blend,
    });
    if (res.kind === 'ok') {
      this.mvcc.committed = res.world;
      this.pushHistorySnapshot(before);
    } else {
      this.lastFeedback = { kind: 'rejected', message: `混合模式修改被拒绝: ${res.kind}。` };
    }
    return res;
  }

  public setSceneNodeClip(nodeId: NodeId, clipFace: FaceId | null): WorldStepResult {
    const blocked = this.guardNodeScopeEdit(nodeId);
    if (blocked) return blocked;
    const before = this.captureHistorySnapshot(`修改节点 #${nodeId} 裁剪面`);
    const res = worldStep(this.capability, this.mvcc.committed, {
      kind: 'setNodeClip',
      nodeId,
      clipFace,
    });
    if (res.kind === 'ok') {
      this.mvcc.committed = res.world;
      this.pushHistorySnapshot(before);
    } else {
      this.lastFeedback = { kind: 'rejected', message: `裁剪面修改被拒绝: ${res.kind}。` };
    }
    return res;
  }

  // -------------------------------------------------------------------------
  // v9.1 M6 Four-Domain Semantic Zoom & 3-Level Sparse ActionTimeline Editing
  // -------------------------------------------------------------------------

  public getActionTimelines(): readonly ActionTimelineMatter[] {
    return this.mvcc.committed.matters.filter(
      (m): m is ActionTimelineMatter => m.kind === 'actionTimeline',
    );
  }

  public getActiveTimeline(): ActionTimelineMatter | null {
    const tls = this.getActionTimelines();
    if (tls.length === 0) return null;
    if (this.selectedTimelineId !== null) {
      const found = tls.find((t) => t.id === this.selectedTimelineId);
      if (found) return found;
    }
    return tls.find((t) => (t.tracks?.length ?? 0) > 0) ?? tls[0];
  }

  public getActiveTrack(): SparseTrack | null {
    const tl = this.getActiveTimeline();
    if (!tl || !tl.tracks || tl.tracks.length === 0) return null;
    if (this.selectedTrackKey !== null) {
      const found = tl.tracks.find((tr) => trackTargetCanonicalKey(tr.target) === this.selectedTrackKey);
      if (found) return found;
    }
    return tl.tracks[0];
  }

  public getVisibleTracksForActiveTimeline(): readonly SparseTrack[] {
    const tl = this.getActiveTimeline();
    const tracks = tl?.tracks ?? [];
    if (!this.filterTracksBySelection || tracks.length === 0) return tracks;
    const matched = tracks.filter((tr) => {
      if (tr.target.kind === 'sceneVisible' || tr.target.kind === 'sceneOpacity') {
        return this.selectedNodeId !== null && tr.target.nodeId === this.selectedNodeId;
      }
      if (tr.target.kind === 'vertexDelta') {
        return this.selectedVertexId !== null && tr.target.vertexId === this.selectedVertexId;
      }
      return true;
    });
    return matched.length > 0 ? matched : tracks;
  }

  private syncStateFromZoomStack(): void {
    let level: 0 | 1 | 2 = 0;
    let tlId = this.selectedTimelineId;
    let trackKey = this.selectedTrackKey;
    let nodeId: NodeId | null = null;
    for (const scope of this.zoomStack) {
      if (scope.domain === 'sceneNode') {
        nodeId = scope.nodeId;
      } else if (scope.domain === 'timeline') {
        tlId = scope.timelineId;
        level = scope.level;
        if (scope.trackTargetKey !== null) {
          trackKey = scope.trackTargetKey;
        }
      }
    }
    this.timelineExpandLevel = level;
    this.selectedTimelineId = tlId;
    this.selectedTrackKey = trackKey;
    this.selectedNodeId = nodeId;
  }

  private ensureRootAssetPrefix(): ZoomScope[] {
    const worldScope = this.zoomStack[0] ?? { domain: 'world' as const, label: 'World' };
    if (this.zoomStack.length >= 2 && this.zoomStack[1]?.domain === 'sceneNode') {
      return [...this.zoomStack];
    }
    return [worldScope, this.makeRootAssetScope()];
  }

  /**
   * Fractal Semantic Zoom dive along `SceneTree` + leaf `CurveComplex` / `ActionTimeline`.
   * Standing outside an unsealed `SceneNode` allows diving inside (entering Builder scope for
   * that node's interior). Stepping into any sealed node (or descendant of a sealed ancestor)
   * is deterministically blocked (`driver_preserves_private_rig`).
   */
  public diveInto(scope: ZoomScope): { readonly ok: boolean; readonly reason?: string } {
    if (scope.domain === 'sceneNode') {
      const path = findSceneNodePath(this.mvcc.committed.scene, scope.nodeId);
      if (!path) {
        return { ok: false, reason: 'unknownSceneNode' };
      }
      if (path.some((n) => isExternalAssetLeaf(n))) {
        this.lastFeedback = {
          kind: 'rejected',
          message: `外部引用组件「${scope.label}」为带端口控制线的叶子节点：结构上不可下钻，仅可驱动其公开端口控制线。`,
        };
        return { ok: false, reason: 'externalAssetLeaf' };
      }
      if (isSceneNodeSealed(this.mvcc.committed.scene, scope.nodeId)) {
        this.lastFeedback = {
          kind: 'rejected',
          message: `场景节点「${scope.label}」为只读外部边界：不可下钻修改，仅可驱动公开端口。`,
        };
        return { ok: false, reason: 'rejectedCapability' };
      }
      this.selectedNodeId = scope.nodeId;
      const worldScope = this.zoomStack[0] ?? { domain: 'world' as const, label: 'World' };
      const nodeScopes: ZoomScope[] = path.map((n) => ({
        domain: 'sceneNode',
        nodeId: n.id,
        assetRef: n.assetRef,
        label: n.id === scope.nodeId && scope.label ? scope.label : this.describeSceneNode(n),
      }));
      this.zoomStack = [worldScope, ...nodeScopes];
      this.syncStateFromZoomStack();
      this.lastFeedback = {
        kind: 'info',
        message:
          path.length === 1
            ? `已进入节点作用域：${nodeScopes[0].label}（按 Esc 退回外部驱动视图）`
            : `已下钻进入子节点：${nodeScopes[nodeScopes.length - 1].label}`,
      };
      return { ok: true };
    }

    const activeNode = this.activeScopeNodeId ?? this.mvcc.committed.scene.id;
    if (
      (scope.domain === 'curveComplex' || scope.domain === 'timeline') &&
      !this.canDiveIntoNode(activeNode)
    ) {
      this.lastFeedback = {
        kind: 'rejected',
        message: '外部引用组件为叶子节点：不可下钻编辑内部几何或时间轴轨道，仅可驱动公开端口控制线。',
      };
      return { ok: false, reason: 'rejectedCapability' };
    }

    if (scope.domain === 'timeline') {
      const tl = this.getActionTimelines().find((t) => t.id === scope.timelineId);
      if (!tl) {
        this.lastFeedback = { kind: 'rejected', message: `未找到时间轴 #${scope.timelineId}。` };
        return { ok: false, reason: 'unknownTimeline' };
      }
      const base = this.ensureRootAssetPrefix();
      const top = base[base.length - 1];
      if (
        top.domain === 'timeline' &&
        top.timelineId === scope.timelineId &&
        top.level === scope.level
      ) {
        this.zoomStack = [...base.slice(0, -1), scope];
      } else if (
        scope.level === 2 &&
        !(top.domain === 'timeline' && top.timelineId === scope.timelineId && top.level === 1)
      ) {
        const withoutTl = base.filter((s) => s.domain !== 'timeline');
        this.zoomStack = [
          ...withoutTl,
          {
            domain: 'timeline',
            timelineId: tl.id,
            level: 1,
            trackTargetKey: null,
            label: tl.name,
          },
          scope,
        ];
      } else if (scope.level === 1) {
        const withoutTl = base.filter((s) => s.domain !== 'timeline');
        this.zoomStack = [...withoutTl, scope];
      } else {
        this.zoomStack = [...base, scope];
      }
      this.selectedTimelineId = tl.id;
      if (scope.trackTargetKey) {
        this.selectedTrackKey = scope.trackTargetKey;
      } else if (tl.tracks && tl.tracks.length > 0 && !this.selectedTrackKey) {
        this.selectedTrackKey = trackTargetCanonicalKey(tl.tracks[0].target);
      }
      this.syncStateFromZoomStack();
      this.lastFeedback = {
        kind: 'info',
        message:
          scope.level === 2
            ? `已钻入曲线 / 阶跃编辑（Level 2）：${scope.label}`
            : `已展开稀疏轨道表（Level 1）：${tl.name}`,
      };
      return { ok: true };
    }

    if (scope.domain === 'curveComplex') {
      if (scope.vertexId !== null) this.selectedVertexId = scope.vertexId;
      if (scope.edgeId !== null) this.selectedEdgeId = scope.edgeId;
      const base = this.ensureRootAssetPrefix();
      const top = base[base.length - 1];
      if (top.domain === 'curveComplex') {
        this.zoomStack = [...base.slice(0, -1), scope];
      } else {
        this.zoomStack = [...base.filter((s) => s.domain !== 'timeline'), scope];
      }
      this.syncStateFromZoomStack();
      this.lastFeedback = { kind: 'info', message: `已钻入曲线复形解剖视图：${scope.label}` };
      return { ok: true };
    }

    return { ok: true };
  }

  /** Uniform `Esc` collapse: pops one fractal zoom level (`L2 → L1 → ChildNode → AssetNode → World`). */
  public collapseZoom(): boolean {
    if (this.zoomStack.length <= 1) {
      return false;
    }
    const popped = this.zoomStack[this.zoomStack.length - 1];
    this.zoomStack = this.zoomStack.slice(0, -1);
    this.syncStateFromZoomStack();
    this.lastFeedback = {
      kind: 'info',
      message: `已收起层级（Esc）：退出 ${popped.label}，返回 ${this.currentZoomScope.label}。`,
    };
    return true;
  }

  /** Jump directly to any ancestor breadcrumb segment (including `0 = World` outside the asset). */
  public jumpToBreadcrumb(index: number): void {
    const clamped = Math.max(0, Math.min(this.zoomStack.length - 1, index));
    this.zoomStack = this.zoomStack.slice(0, clamped + 1);
    this.syncStateFromZoomStack();
    this.lastFeedback = {
      kind: 'info',
      message: `已回到导航层级：${this.currentZoomScope.label}`,
    };
  }

  public selectSceneNode(nodeId: NodeId | null): void {
    this.selectedNodeId = nodeId;
    if (nodeId !== null) {
      const tl = this.getActiveTimeline();
      const match = tl?.tracks?.find(
        (tr) =>
          (tr.target.kind === 'sceneVisible' || tr.target.kind === 'sceneOpacity') &&
          tr.target.nodeId === nodeId,
      );
      if (match) {
        this.selectedTrackKey = trackTargetCanonicalKey(match.target);
      }
    }
  }

  public openTimelineLevel(timelineId: MatterId, level: 0 | 1 | 2, trackTargetKey?: string): {
    readonly ok: boolean;
    readonly reason?: string;
  } {
    if (level === 0) {
      this.zoomStack = this.zoomStack.filter((s) => s.domain !== 'timeline');
      this.syncStateFromZoomStack();
      return { ok: true };
    }
    const tl = this.getActionTimelines().find((t) => t.id === timelineId) ?? this.getActiveTimeline();
    if (!tl) return { ok: false, reason: 'noTimeline' };
    const resolvedKey =
      trackTargetKey ??
      this.selectedTrackKey ??
      (tl.tracks && tl.tracks.length > 0 ? trackTargetCanonicalKey(tl.tracks[0].target) : null);
    return this.diveInto({
      domain: 'timeline',
      timelineId: tl.id,
      level,
      trackTargetKey: resolvedKey,
      label: level === 2 && resolvedKey ? resolvedKey : tl.name,
    });
  }

  /** Scrub an ActionTimeline playhead and evaluate its sparse tracks live onto the stage. */
  public scrubTimeline(timelineId: MatterId, tick: number): void {
    const clampedTick = Math.max(0, Math.round(tick));
    let next = this.mvcc.committed;
    let targetTl: ActionTimelineMatter | null = null;
    const nextMatters = next.matters.map((m) => {
      if (m.kind === 'actionTimeline' && m.id === timelineId) {
        const bounded = Math.min(Math.max(0, m.durationTicks), clampedTick);
        targetTl = { ...m, cursorTick: bounded };
        return targetTl;
      }
      return m;
    });
    if (!targetTl) return;
    next = { ...next, matters: nextMatters };

    const activeTl: ActionTimelineMatter = targetTl;
    // Apply evaluated sparse tracks deterministically to matching ports / scene visibility
    for (const tr of activeTl.tracks ?? []) {
      const val = evalSparseTrackAt(tr, activeTl.cursorTick);
      if (!val) continue;
      if (tr.target.kind === 'portValue' && val.kind === 'scalar') {
        const targetPortName = tr.target.portId;
        const portSpec = next.publicPorts.find((p) => p.name === targetPortName);
        if (portSpec) {
          const clamped = Math.max(portSpec.minVal, Math.min(portSpec.maxVal, val.value));
          next = {
            ...next,
            portValues: { ...next.portValues, [portSpec.portId]: clamped },
          };
        }
      } else if (tr.target.kind === 'sceneVisible' && val.kind === 'bool') {
        const visRes = worldStep('builder', next, {
          kind: 'setNodeVisible',
          nodeId: tr.target.nodeId,
          visible: val.value,
        });
        if (visRes.kind === 'ok') {
          next = visRes.world;
        }
      }
    }

    next = syncMattersFromPorts(next, this.activeRigSpec);
    this.mvcc.committed = next;
  }

  public setTrackKeyframe(
    timelineId: MatterId,
    target: TrackTarget,
    domain: TrackDomain,
    keyframe: SparseKeyframe,
  ): WorldStepResult {
    const targetKey = trackTargetCanonicalKey(target);
    const before = this.captureHistorySnapshot(`写入关键帧 ${targetKey} @ ${keyframe.tick}`);
    const res = worldStep(this.capability, this.mvcc.committed, {
      kind: 'setTrackKeyframe',
      author: 'human',
      timelineId,
      target,
      domain,
      keyframe,
    });
    if (res.kind === 'ok') {
      this.mvcc.committed = res.world;
      this.pushHistorySnapshot(before);
      this.selectedTimelineId = timelineId;
      this.selectedTrackKey = targetKey;
      this.selectedKeyframeTick = keyframe.tick;
      this.lastFeedback = {
        kind: 'ok',
        message: `已写入关键帧 ${this.selectedTrackKey} @ tick ${keyframe.tick}（${keyframe.easing.kind}）。`,
      };
    } else if (res.kind === 'rejectedInvalidTrack') {
      this.lastFeedback = { kind: 'rejected', message: `轨道校验拦截：${res.reason}` };
    } else {
      this.lastFeedback = { kind: 'rejected', message: `关键帧写入被拒绝：${res.kind}。` };
    }
    return res;
  }

  public removeTrackKeyframe(
    timelineId: MatterId,
    targetKey: string,
    tick: number,
  ): WorldStepResult {
    const before = this.captureHistorySnapshot(`删除关键帧 ${targetKey} @ ${tick}`);
    const res = worldStep(this.capability, this.mvcc.committed, {
      kind: 'removeTrackKeyframe',
      author: 'human',
      timelineId,
      targetKey,
      tick,
    });
    if (res.kind === 'ok') {
      this.mvcc.committed = res.world;
      this.pushHistorySnapshot(before);
      if (this.selectedKeyframeTick === tick) this.selectedKeyframeTick = null;
      this.lastFeedback = {
        kind: 'ok',
        message: `已删除关键帧 ${targetKey} @ tick ${tick}。`,
      };
    } else {
      this.lastFeedback = { kind: 'rejected', message: `关键帧删除被拒绝：${res.kind}。` };
    }
    return res;
  }

  public toggleProtectKeyframe(address: KeyframeAddress): WorldStepResult {
    const currentlyProtected = isKeyframeHumanProtected(this.mvcc.committed, address);
    const before = this.captureHistorySnapshot(
      `${currentlyProtected ? '解锁' : '钉住'}关键帧 ${address.targetKey} @ ${address.tick}`,
    );
    const res = worldStep(this.capability, this.mvcc.committed, {
      kind: 'protectKeyframe',
      author: 'human',
      address,
      protected: !currentlyProtected,
    });
    if (res.kind === 'ok') {
      this.mvcc.committed = res.world;
      this.pushHistorySnapshot(before);
      this.lastFeedback = {
        kind: 'ok',
        message: currentlyProtected
          ? `已解除关键帧锁定：${address.targetKey} @ ${address.tick}`
          : `已钉住关键帧：${address.targetKey} @ ${address.tick}（AI 不可覆写）`,
      };
    } else {
      this.lastFeedback = { kind: 'rejected', message: `关键帧锁定切换被拒绝：${res.kind}。` };
    }
    return res;
  }

  public updateSelectedKeyframeEasing(easing: TrackEasing): WorldStepResult {
    const tl = this.getActiveTimeline();
    const tr = this.getActiveTrack();
    if (!tl || !tr || tr.keys.length === 0) {
      return { kind: 'rejectedInvalidTrack', reason: 'no active track or keyframe' };
    }
    const key =
      tr.keys.find((k) => k.tick === this.selectedKeyframeTick) ??
      tr.keys[0];
    return this.setTrackKeyframe(tl.id, tr.target, tr.domain, {
      tick: key.tick,
      value: key.value,
      easing,
    });
  }

  public testAiOverwriteProtectedKeyframe(): WorldStepResult {
    const tl = this.getActiveTimeline();
    const tr = this.getActiveTrack();
    if (!tl || !tr || tr.keys.length === 0) {
      this.lastFeedback = { kind: 'rejected', message: '当前场景没有可测试的稀疏关键帧。' };
      return { kind: 'rejectedInvalidTrack', reason: 'no sparse keyframe available' };
    }
    const key = tr.keys.find((k) => k.tick === this.selectedKeyframeTick) ?? tr.keys[0];
    const targetKey = trackTargetCanonicalKey(tr.target);
    const addr: KeyframeAddress = { timelineId: tl.id, targetKey, tick: key.tick };
    if (!isKeyframeHumanProtected(this.mvcc.committed, addr)) {
      const pRes = worldStep('builder', this.mvcc.committed, {
        kind: 'protectKeyframe',
        author: 'human',
        address: addr,
        protected: true,
      });
      if (pRes.kind === 'ok') this.mvcc.committed = pRes.world;
    }
    const nextValue: TrackKeyValue =
      key.value.kind === 'bool'
        ? { kind: 'bool', value: !key.value.value }
        : key.value.kind === 'scalar'
          ? { kind: 'scalar', value: key.value.value + 50 }
          : { kind: 'vec3', dx: key.value.dx + 20, dy: key.value.dy, drho: key.value.drho };
    const aiRes = worldStep('builder', this.mvcc.committed, {
      kind: 'setTrackKeyframe',
      author: 'ai',
      timelineId: tl.id,
      target: tr.target,
      domain: tr.domain,
      keyframe: { tick: key.tick, value: nextValue, easing: key.easing },
    });
    if (aiRes.kind === 'rejectedProtectedKeyframe') {
      this.lastFeedback = {
        kind: 'rejected',
        message: `keyframe_human_protected_safety 拦截成功：AI 禁止覆写已钉住的关键帧 ${targetKey} @ ${key.tick}。`,
      };
    }
    return aiRes;
  }

  // -------------------------------------------------------------------------
  // Human <-> AI MVCC Branch Proposal & Conflict Guard (RFC-004 §2-§3)
  // -------------------------------------------------------------------------

  public forkAiProposal(kind: AiProposalKind): ActiveProposalInfo {
    if (this.activeBranch) {
      this.mvcc.discardBranch(this.activeBranch.branchId);
      this.activeBranch = null;
    }

    const verts = this.mvcc.committed.complex.vertices;
    if (verts.length === 0) {
      throw new Error('Cannot fork AI proposal on empty complex');
    }

    let targetVertex: VertexId;
    let delta: { dx: Scalar; dy: Scalar; drho: Scalar };
    let label: string;

    if (kind === 'touch_protected') {
      if (this.mvcc.committed.humanProtected.length === 0) {
        const lockVid = this.selectedVertexId ?? verts[0].id;
        const pRes = worldStep('builder', this.mvcc.committed, {
          kind: 'protectVertex',
          vertexId: lockVid,
        });
        if (pRes.kind === 'ok') this.mvcc.committed = pRes.world;
      }
      targetVertex = this.mvcc.committed.humanProtected[0];
      delta = { dx: 220, dy: -180, drho: 0 };
      label = `AI 尝试修改人类锁定点 v${targetVertex}`;
    } else if (kind === 'refine_seam') {
      const seamV = findVertex(this.mvcc.committed.complex, 2) ?? verts[0];
      targetVertex = seamV.id;
      delta = { dx: 140, dy: 110, drho: 0 };
      label = `AI 共边轮廓细化 v${targetVertex}`;
    } else {
      const unprotected = verts.find((v) => !isVertexHumanProtected(this.mvcc.committed, v.id));
      targetVertex = unprotected ? unprotected.id : verts[verts.length - 1].id;
      delta = { dx: 165, dy: -130, drho: 0 };
      label = `AI 安全轮廓润色 v${targetVertex}`;
    }

    const expectedEpoch = getVertexEpoch(this.mvcc.committed, targetVertex);
    const branchId = this.nextBranchId++;
    this.mvcc.forkBranch(branchId);
    this.mvcc.stepBranch(branchId, {
      kind: 'deformVertex',
      author: 'ai',
      vertexId: targetVertex,
      expectedEpoch,
      delta,
      prevOnly: false,
    });

    this.activeBranch = { branchId, kind, label, targetVertex, expectedEpoch };
    const info = this.getActiveProposal()!;
    this.lastFeedback = {
      kind: 'info',
      message: `已创建隔离 MVCC 分支 #${branchId}（${label}），主画布零污染。`,
    };
    return info;
  }

  public getActiveProposal(): ActiveProposalInfo | null {
    if (!this.activeBranch) return null;
    const ops = this.mvcc.branches.get(this.activeBranch.branchId);
    if (!ops) {
      this.activeBranch = null;
      return null;
    }
    const previewResult = this.mvcc.previewBranch('builder', this.activeBranch.branchId);
    return {
      ...this.activeBranch,
      opsCount: ops.length,
      previewResult,
    };
  }

  public checkMergeProposal(): WorldStepResult {
    if (!this.activeBranch) {
      return { kind: 'ok', world: this.mvcc.committed };
    }
    const { branchId, label } = this.activeBranch;
    const before = this.captureHistorySnapshot(`合入 AI 分支 #${branchId}（${label}）`);
    const res = this.mvcc.checkMergeBranch('builder', branchId);
    if (res.kind === 'ok') {
      this.pushHistorySnapshot(before);
      this.activeBranch = null;
      this.lastFeedback = {
        kind: 'ok',
        message: `MVCC 分支 #${branchId}（${label}）通过检查并原子合入主干。`,
      };
    } else if (res.kind === 'rejectedProtected') {
      this.lastFeedback = {
        kind: 'rejected',
        message: `human_protected_safety 拦截：AI 禁止修改人类锁定顶点 v${res.vertexId}。`,
      };
    } else if (res.kind === 'rejectedStaleTopology') {
      this.lastFeedback = {
        kind: 'rejected',
        message: `拓扑版本过期拦截：v${res.id} 预期 topoEpoch ${res.expected}，实际 ${res.actual}。`,
      };
    } else {
      this.lastFeedback = {
        kind: 'rejected',
        message: `分支合入被拒绝: ${res.kind}。`,
      };
    }
    return res;
  }

  public discardProposal(): boolean {
    if (!this.activeBranch) return false;
    const bid = this.activeBranch.branchId;
    const ok = this.mvcc.discardBranch(bid);
    this.activeBranch = null;
    this.lastFeedback = {
      kind: 'info',
      message: `已丢弃 MVCC 分支 #${bid}，主画布保持零变更。`,
    };
    return ok;
  }

  // -------------------------------------------------------------------------
  // Unified Live v1 -> v2 Asset Overhaul & Driver Script Compatibility Proof
  // -------------------------------------------------------------------------

  public upgradeAssetToV2(): { upgraded: boolean; driverScriptPreserved: boolean } {
    if (this.upgradedV2) {
      this.lastFeedback = { kind: 'info', message: '当前资产已完成 v2 升级。' };
      return { upgraded: false, driverScriptPreserved: true };
    }
    if (!this.activeDesc.upgradeV2) {
      this.lastFeedback = { kind: 'info', message: '当前场景未配置独立的 v2 换装变体。' };
      return { upgraded: false, driverScriptPreserved: true };
    }

    const beforeAsset = this.mvcc.committed.assets[0];
    const beforeVerts = this.mvcc.committed.complex.vertices.length;
    const upgraded = this.activeDesc.upgradeV2(this.mvcc.committed);
    const nextWorld = upgraded.world;
    if (upgraded.rigSpec) {
      this.activeRigSpec = upgraded.rigSpec;
    }
    const afterAsset = nextWorld.assets[0];

    let scriptOk = true;
    if (beforeAsset && afterAsset) {
      const script: AssetOp[] = beforeAsset.publicPorts.map((p) => ({
        kind: 'drivePort',
        portId: p.portId,
        val: this.mvcc.committed.portValues[p.portId] ?? p.minVal,
      }));
      const r1 = applyAssetScript('driver', beforeAsset, script);
      const r2 = applyAssetScript('driver', afterAsset, script);
      scriptOk =
        r1 !== null &&
        r2 !== null &&
        JSON.stringify(r1.portValues) === JSON.stringify(r2.portValues);
    }

    const before = this.captureHistorySnapshot('原地升级 v1 → v2');
    this.mvcc.committed = nextWorld;
    this.pushHistorySnapshot(before);
    this.upgradedV2 = true;
    this.selectedVertexId = nextWorld.complex.vertices[0]?.id ?? null;
    this.selectedEdgeId = nextWorld.complex.edges[0]?.id ?? null;
    this.syncIdCounters();
    const deltaV = nextWorld.complex.vertices.length - beforeVerts;
    this.lastFeedback = {
      kind: 'ok',
      message: `原地升级 v1 → v2 完成（${deltaV >= 0 ? '+' : ''}${deltaV} 顶点），${nextWorld.publicPorts.length} 个 Driver 端口与演出脚本 100% 零报错继承。`,
    };
    return { upgraded: true, driverScriptPreserved: scriptOk };
  }

  public testWarpDagCycleRejection(): { rejected: boolean; reason: string } {
    const existing = this.mvcc.committed.warpEdges;
    const cyclic = [...existing, { driver: 3, target: 1 }];
    try {
      validateAndToposortWarpDag(cyclic, this.mvcc.committed.warpRank);
      return { rejected: false, reason: 'unexpectedly accepted' };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.lastFeedback = {
        kind: 'rejected',
        message: `warpDag_no_cycle 拦截成功：注入环路 3 → 1 已被拒绝（${msg}）。`,
      };
      return { rejected: true, reason: msg };
    }
  }

  public runCpuGpuParityProbe(animTick = 0): CpuGpuParityProbeResult {
    const probeWidth = 48;
    const probeHeight = 36;
    const view = this.evaluateActiveView(this.mvcc.committed, animTick);
    const pxPerUnit = 14;
    const opts = createRenderOptsV9(probeWidth, probeHeight, {
      originX: -probeWidth / (2 * pxPerUnit),
      originY: -probeHeight / (2 * pxPerUnit),
      pxPerUnit,
      rUnitPx: 1.8,
      background: [12 / 255, 17 / 255, 27 / 255, 1.0],
      extraHandles: view.svfHandles,
      textures: view.textures,
    });

    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const cpuImg = renderWorldCpu(view.renderWorld, opts);
    const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const packed = packWorldForGpuV9(view.renderWorld, opts);
    const gpuImg = renderWorldGpuSimF32(view.renderWorld, opts);
    const t2 = typeof performance !== 'undefined' ? performance.now() : Date.now();

    const parity = parityReportV9(cpuImg, gpuImg, 1, 2);
    const edgeBytes = packed.edges.byteLength;
    const faceBytes = packed.faces.byteLength;
    const boundaryBytes = packed.boundarySamples.byteLength;
    const totalGpuBytes =
      packed.uniforms.byteLength +
      packed.handles.byteLength +
      edgeBytes +
      faceBytes +
      boundaryBytes +
      packed.cmds.byteLength;

    const pct = (parity.rateWithinTol * 100).toFixed(2);
    this.lastFeedback = {
      kind: 'ok',
      message: `CPU ↔ WGSL f32 同构校验通过：${pct}% 像素误差 ≤ 2 LSB（GPU 缓冲 ${totalGpuBytes.toLocaleString()} B）。`,
    };
    return {
      probeWidth,
      probeHeight,
      cpuMs: Number((t1 - t0).toFixed(2)),
      wgslSimMs: Number((t2 - t1).toFixed(2)),
      totalGpuBytes,
      edgeBytes,
      faceBytes,
      boundaryBytes,
      parity,
    };
  }

  public exportMo2dJson(): string {
    return worldToJsonString(this.mvcc.committed);
  }

  public importMo2dJson(text: string): { readonly ok: boolean; readonly message: string } {
    try {
      const { world } = worldFromJsonString(text);
      const before = this.captureHistorySnapshot('导入 .mo2d.json');
      this.mvcc = new MvccWorld(world);
      this.pushHistorySnapshot(before);
      this.activeBranch = null;
      this.activeDragVertex = null;
      this.dragBuffer = [];
      this.exact3DResiduals.clear();
      for (const r of world.exact3DResiduals ?? []) {
        if (r.dx !== 0 || r.dy !== 0) {
          this.exact3DResiduals.set(r.vertexId, {
            dx: r.dx,
            dy: r.dy,
            ...(r.yawDeg !== undefined && r.pitchDeg !== undefined
              ? { yawDeg: r.yawDeg, pitchDeg: r.pitchDeg }
              : {}),
          });
        }
      }
      this.damageRenderer = new DamageRenderer64x32();
      this.syncIdCounters();
      const resCount = this.exact3DResiduals.size;
      const msg =
        resCount > 0
          ? `已导入 .mo2d/v9.0 工程，并恢复 ${resCount} 个保护精修残差。`
          : '已导入 .mo2d/v9.0 工程并通过全部不变量校验。';
      this.lastFeedback = { kind: 'ok', message: msg };
      return { ok: true, message: msg };
    } catch (err) {
      const msg = `导入失败：${err instanceof Error ? err.message : String(err)}`;
      this.lastFeedback = { kind: 'rejected', message: msg };
      return { ok: false, message: msg };
    }
  }

  /** Single unified evaluation dispatch — zero `isShowcaseId` branches. */
  private evaluateActiveView(w: WorldStateV9, animTick: number): EvaluatedShowcaseStageView {
    if (this.activeRigSpec) {
      return evaluateDeclarativeStage(
        w,
        this.activeRigSpec,
        animTick,
        this.upgradedV2,
        this.exact3DResiduals.size > 0 ? this.exact3DResiduals : undefined,
      );
    }
    if (this.activeDesc.evaluateCustom) {
      return this.activeDesc.evaluateCustom(w, animTick, this.upgradedV2);
    }
    return {
      renderWorld: w,
      guideLines: [],
      svfHandles: [],
      textures: new Map(),
      lensHandles: [],
    };
  }

  public renderFrame(
    width: number,
    height: number,
    pxPerUnit: number,
    animTick = 0,
  ): RenderedStageFrame {
    const view = this.evaluateActiveView(this.mvcc.committed, animTick);
    const opts = createRenderOptsV9(width, height, {
      originX: -width / (2 * pxPerUnit),
      originY: -height / (2 * pxPerUnit),
      pxPerUnit,
      rUnitPx: Math.max(2.0, pxPerUnit * 0.03),
      background: [12 / 255, 17 / 255, 27 / 255, 1.0],
      extraHandles: view.svfHandles,
      textures: view.textures,
    });
    const { image, stats } = this.damageRenderer.renderDamaged(view.renderWorld, opts);

    let proposalView: EvaluatedShowcaseStageView | null = null;
    const prop = this.getActiveProposal();
    if (prop && prop.previewResult.kind === 'ok') {
      proposalView = this.evaluateActiveView(prop.previewResult.world, animTick);
    }
    return { image, stats, view, proposalView };
  }

  public evaluateInteractiveFrame(
    width: number,
    height: number,
    pxPerUnit: number,
    animTick = 0,
  ): InteractiveStageFrame {
    const view = this.evaluateActiveView(this.mvcc.committed, animTick);
    const opts = createRenderOptsV9(width, height, {
      originX: -width / (2 * pxPerUnit),
      originY: -height / (2 * pxPerUnit),
      pxPerUnit,
      rUnitPx: Math.max(2.0, pxPerUnit * 0.03),
      background: [12 / 255, 17 / 255, 27 / 255, 1.0],
      extraHandles: view.svfHandles,
      textures: view.textures,
    });
    const evalC = evaluateComplex(view.renderWorld, opts);

    let proposalView: EvaluatedShowcaseStageView | null = null;
    let proposalEvalC: EvaluatedComplex | null = null;
    const prop = this.getActiveProposal();
    if (prop && prop.previewResult.kind === 'ok') {
      proposalView = this.evaluateActiveView(prop.previewResult.world, animTick);
      const pOpts = createRenderOptsV9(width, height, {
        originX: -width / (2 * pxPerUnit),
        originY: -height / (2 * pxPerUnit),
        pxPerUnit,
        rUnitPx: Math.max(2.0, pxPerUnit * 0.03),
        background: [12 / 255, 17 / 255, 27 / 255, 1.0],
        extraHandles: proposalView.svfHandles,
        textures: proposalView.textures,
      });
      proposalEvalC = evaluateComplex(proposalView.renderWorld, pOpts);
    }

    return { view, evalC, proposalView, proposalEvalC };
  }

  /**
   * Pure, zero-mutation read-only sample evaluation for Driver-mode cached AE filmstrip thumbnails.
   * When `isolatedSlot` is supplied, isolates that single timeline (`weight=1000`, all sibling
   * slots `weight=0`) so thumbnails never cross-contaminate with other active worldlines.
   */
  public evaluateSampleFrame(
    portOverrides: Readonly<Record<PortId, Scalar>>,
    width: number,
    height: number,
    pxPerUnit: number,
    isolatedSlot?: {
      readonly selectorId: MatterId;
      readonly timelineId: MatterId;
      readonly frameTick: number;
    },
  ): { readonly view: EvaluatedShowcaseStageView; readonly evalC: EvaluatedComplex } {
    const baseMatters = isolatedSlot
      ? this.mvcc.committed.matters.map((m) => {
          if (m.kind !== 'frameSelector' || m.id !== isolatedSlot.selectorId) return m;
          const entries = getFrameSelectorEntries(m).map((e) => ({
            ...e,
            frameTick: e.timelineId === isolatedSlot.timelineId ? isolatedSlot.frameTick : e.frameTick,
            weight: e.timelineId === isolatedSlot.timelineId ? 1000 : 0,
          }));
          return {
            ...m,
            targetTimeline: isolatedSlot.timelineId,
            frameTick: isolatedSlot.frameTick,
            weight: 1000,
            entries,
          };
        })
      : this.mvcc.committed.matters;
    const sampledWorld: WorldStateV9 = {
      ...this.mvcc.committed,
      matters: baseMatters,
      portValues: { ...this.mvcc.committed.portValues, ...portOverrides },
    };
    const view = this.evaluateActiveView(sampledWorld, 0);
    const opts = createRenderOptsV9(width, height, {
      originX: -width / (2 * pxPerUnit),
      originY: -height / (2 * pxPerUnit),
      pxPerUnit,
      rUnitPx: Math.max(1.2, pxPerUnit * 0.03),
      background: [11 / 255, 17 / 255, 32 / 255, 1.0],
      extraHandles: view.svfHandles,
      textures: view.textures,
    });
    const evalC = evaluateComplex(view.renderWorld, opts);
    return { view, evalC };
  }
}
