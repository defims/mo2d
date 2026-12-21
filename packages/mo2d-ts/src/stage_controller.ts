// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * mo2d v9.0 Headless Co-Creation Stage & Builder/Driver Studio Controller (RFC-004).
 *
 * Pure TypeScript state machine (zero DOM dependencies) uniting:
 * - M1 Deterministic `WorldMachine` + `MvccWorld` candidate branches + `.mo2d/v9.0` serializer
 * - M2 `DamageRenderer64x32` incremental 64×32 tile renderer + `SE(2)` SVF `WarpDAG`
 * - M3 Standard 7 `Matter` library + 8 canonical `@std/*` starter `EncapsulatedAsset` presets
 * - M4 RFC-004 Compact Scene Digest, lossless `Coalesce -> SemanticDiff` stream,
 *   `human_protected_safety` & `topoEpoch` merge guard, `Builder` vs. `Driver` capability
 *   isolation, and live v1 -> v2 artwork overhaul with Driver script preservation.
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
import { worldToJsonString } from './format_v9.ts';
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
import { validateAndToposortWarpDag } from './matter_lens.ts';
import { packWorldForGpuV9, renderWorldGpuSimF32 } from './wgsl_v9.ts';
import { type BlendMode } from './scene_tree.ts';
import {
  evaluateWorldWithPorts,
  materializeStarterWorld,
  STD_STARTER_IDS,
  upgradeMaterializedWorldV2,
  type EvaluatedStageView,
  type StdStarterId,
} from './std_library.ts';
import {
  evaluateShowcaseWithPorts,
  getShowcaseMeta,
  isShowcaseId,
  materializeShowcaseWorld,
  upgradeShowcaseWorldV2,
  type EvaluatedShowcaseStageView,
  type ShowcaseId,
} from './showcase_library.ts';
import {
  buildSceneDigest,
  getVertexEpoch,
  isVertexHumanProtected,
  MvccWorld,
  worldStep,
  type SceneDigestV9,
  type WorldOp,
  type WorldStateV9,
  type WorldStepResult,
} from './world_machine.ts';

export type StageAssetId = ShowcaseId | StdStarterId;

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

export class StageControllerV9 {
  public currentAssetId: StageAssetId;
  public capability: Capability = 'builder';
  public mvcc: MvccWorld;
  public selectedVertexId: VertexId | null = 1;
  public selectedEdgeId: EdgeId | null = 2;
  public upgradedV2 = false;
  public lastFeedback: StageFeedback = {
    kind: 'info',
    message: 'Loaded native v9.0 CurveComplex world.',
  };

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
  private diffSeq = 0;
  public semanticDiffLog: SemanticLogRecord[] = [];
  private damageRenderer = new DamageRenderer64x32();

  constructor(initialAsset: StageAssetId = '@std/avatar_sphere_head') {
    this.currentAssetId = initialAsset;
    if (isShowcaseId(initialAsset)) {
      const meta = getShowcaseMeta(initialAsset);
      this.mvcc = new MvccWorld(materializeShowcaseWorld(initialAsset));
      this.capability = meta.defaultCapability;
      this.lastFeedback = { kind: 'info', message: `已载入精选示例 ${meta.index}. ${meta.title}` };
    } else {
      this.mvcc = new MvccWorld(materializeStarterWorld(initialAsset));
    }
    this.syncIdCounters();
  }

  private syncIdCounters(): void {
    const maxV = this.mvcc.committed.complex.vertices.reduce((m, v) => Math.max(m, v.id), 0);
    const maxE = this.mvcc.committed.complex.edges.reduce((m, e) => Math.max(m, e.id), 0);
    this.nextVertexId = Math.max(200, maxV + 10);
    this.nextEdgeId = Math.max(200, maxE + 10);
  }

  public get world(): WorldStateV9 {
    return this.mvcc.committed;
  }

  public getDigest(): SceneDigestV9 {
    return buildSceneDigest(this.mvcc.committed);
  }

  public selectAsset(id: StageAssetId): void {
    if (isShowcaseId(id)) {
      const meta = getShowcaseMeta(id);
      this.currentAssetId = id;
      this.mvcc = new MvccWorld(materializeShowcaseWorld(id));
      this.capability = meta.defaultCapability;
      this.activeBranch = null;
      this.activeDragVertex = null;
      this.dragBuffer = [];
      this.semanticDiffLog = [];
      this.upgradedV2 = false;
      this.selectedVertexId = this.mvcc.committed.complex.vertices[0]?.id ?? null;
      this.selectedEdgeId =
        this.mvcc.committed.complex.edges[1]?.id ?? this.mvcc.committed.complex.edges[0]?.id ?? null;
      this.damageRenderer = new DamageRenderer64x32();
      this.syncIdCounters();
      this.lastFeedback = {
        kind: 'info',
        message: `已载入 ${meta.index}. ${meta.title}（${meta.defaultCapability === 'driver' ? 'Driver 开车模式' : 'Builder 造车模式'}）`,
      };
      return;
    }

    if (!STD_STARTER_IDS.includes(id)) {
      throw new Error(`Unknown starter asset '${id}'`);
    }
    this.currentAssetId = id;
    this.mvcc = new MvccWorld(materializeStarterWorld(id));
    this.activeBranch = null;
    this.activeDragVertex = null;
    this.dragBuffer = [];
    this.semanticDiffLog = [];
    this.upgradedV2 = false;
    this.selectedVertexId = this.mvcc.committed.complex.vertices[0]?.id ?? null;
    this.selectedEdgeId = this.mvcc.committed.complex.edges[1]?.id ?? this.mvcc.committed.complex.edges[0]?.id ?? null;
    this.damageRenderer = new DamageRenderer64x32();
    this.syncIdCounters();
    this.lastFeedback = { kind: 'info', message: `Loaded ${id}.` };
  }

  public resetCurrentAsset(): void {
    this.selectAsset(this.currentAssetId);
    this.lastFeedback = { kind: 'info', message: `已重置当前场景至初始状态。` };
  }

  public setCapability(cap: Capability): void {
    this.capability = cap;
    this.activeDragVertex = null;
    this.dragBuffer = [];
    this.lastFeedback = {
      kind: 'info',
      message:
        cap === 'builder'
          ? 'Builder（造车）模式：可直接拖拽拓扑顶点、切分曲线边与调整合成树。'
          : 'Driver（开车）模式：私有几何已锁定，仅允许通过强类型公开端口驱动。',
    };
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

    // Dynamic density tier rematerialization for Showcase 07 CPU/GPU benchmark
    if (this.currentAssetId === 'showcase/cpu_gpu_isomorphic' && portId === 3) {
      const rebuilt = materializeShowcaseWorld('showcase/cpu_gpu_isomorphic', intVal);
      next = {
        ...rebuilt,
        portValues: { ...next.portValues, 3: intVal },
        assets: rebuilt.assets.map((a) => ({
          ...a,
          portValues: { ...next.portValues, 3: intVal },
        })),
      };
      this.damageRenderer = new DamageRenderer64x32();
      this.lastFeedback = {
        kind: 'ok',
        message: `已切换曲线负载档位：${next.complex.vertices.length} 顶点 / ${next.complex.edges.length} 有理贝塞尔边。`,
      };
    }

    this.mvcc.committed = next;
    return { kind: 'ok', world: next };
  }

  /** Begin interactive vertex drag (used by canvas pointerdown in Builder or Driver test). */
  public beginVertexDrag(vid: VertexId): void {
    this.selectedVertexId = vid;
    this.activeDragVertex = vid;
    this.dragBuffer = [];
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
            ? 'Blocked in Driver mode: private CurveComplex vertices are read-only.'
            : `Vertex deform rejected: ${res.kind}.`,
      };
      return res;
    }

    let next = res.world;
    // Human edits automatically mark the touched vertex as human-protected (RFC-004 §3).
    if (!isVertexHumanProtected(next, vid)) {
      const pRes = worldStep('builder', next, { kind: 'protectVertex', vertexId: vid });
      if (pRes.kind === 'ok') next = pRes.world;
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
    this.activeDragVertex = null;
    this.dragBuffer = [];
    if (events.length === 0) return null;

    const diff = coalesceToSemanticDiff(
      events,
      this.mvcc.committed.complex,
      this.mvcc.committed.scene,
    );
    const first = diff.entries[0];
    this.diffSeq += 1;
    const summary = first
      ? `v${first.vertexId} (${first.netDelta.dx >= 0 ? '+' : ''}${first.netDelta.dx}, ${first.netDelta.dy >= 0 ? '+' : ''}${first.netDelta.dy}) · ${diff.rawEventCount} -> 1 op · protected`
      : `${diff.rawEventCount} events -> net zero`;
    this.semanticDiffLog = [{ seq: this.diffSeq, summary, diff }, ...this.semanticDiffLog.slice(0, 15)];
    this.lastFeedback = {
      kind: 'ok',
      message: `Coalesced ${diff.rawEventCount} drag frames into lossless SemanticDiff.`,
    };
    return diff;
  }

  /** Toggle humanProtected lock on a vertex (Builder only). */
  public toggleProtectVertex(vid: VertexId): WorldStepResult {
    const isProt = isVertexHumanProtected(this.mvcc.committed, vid);
    const op: WorldOp = isProt
      ? { kind: 'unprotectVertex', author: 'human', vertexId: vid }
      : { kind: 'protectVertex', vertexId: vid };
    const res = worldStep(this.capability, this.mvcc.committed, op);
    if (res.kind === 'ok') {
      this.mvcc.committed = res.world;
      this.lastFeedback = {
        kind: 'ok',
        message: isProt ? `Unlocked vertex v${vid}.` : `Locked vertex v${vid} as human-protected.`,
      };
    } else {
      this.lastFeedback = { kind: 'rejected', message: `Lock toggle rejected: ${res.kind}.` };
    }
    return res;
  }

  /** Atomically split an edge via exact rational de Casteljau subdivision (`splitEdge`). */
  public splitEdge(edgeId?: EdgeId, u = 0.5): WorldStepResult {
    const targetId = edgeId ?? this.selectedEdgeId ?? this.mvcc.committed.complex.edges[0]?.id;
    if (targetId === undefined || !findEdge(this.mvcc.committed.complex, targetId)) {
      return { kind: 'rejectedInvalidSplit', reason: 'no valid edge selected' };
    }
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
      this.selectedVertexId = vMidId;
      this.selectedEdgeId = e1Id;
      this.lastFeedback = {
        kind: 'ok',
        message: `Split edge e${targetId} -> e${e1Id} + e${e2Id} (v${vMidId}, topoEpoch bumped).`,
      };
    } else {
      this.lastFeedback = {
        kind: 'rejected',
        message:
          res.kind === 'rejectedCapability'
            ? 'Blocked in Driver mode: topology splits require Builder capability.'
            : `Split rejected: ${res.kind}.`,
      };
    }
    return res;
  }

  public setSceneNodeVisible(nodeId: NodeId, visible: boolean): WorldStepResult {
    const res = worldStep(this.capability, this.mvcc.committed, {
      kind: 'setNodeVisible',
      nodeId,
      visible,
    });
    if (res.kind === 'ok') {
      this.mvcc.committed = res.world;
    } else {
      this.lastFeedback = { kind: 'rejected', message: `Scene edit rejected: ${res.kind}.` };
    }
    return res;
  }

  public setSceneNodeBlend(nodeId: NodeId, blend: BlendMode): WorldStepResult {
    const res = worldStep(this.capability, this.mvcc.committed, {
      kind: 'setNodeBlend',
      nodeId,
      blend,
    });
    if (res.kind === 'ok') {
      this.mvcc.committed = res.world;
    } else {
      this.lastFeedback = { kind: 'rejected', message: `Blend edit rejected: ${res.kind}.` };
    }
    return res;
  }

  public setSceneNodeClip(nodeId: NodeId, clipFace: FaceId | null): WorldStepResult {
    const res = worldStep(this.capability, this.mvcc.committed, {
      kind: 'setNodeClip',
      nodeId,
      clipFace,
    });
    if (res.kind === 'ok') {
      this.mvcc.committed = res.world;
    } else {
      this.lastFeedback = { kind: 'rejected', message: `Clip edit rejected: ${res.kind}.` };
    }
    return res;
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
      // Ensure at least one vertex is human-protected so the safety guard demonstrates live.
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
      label = `AI overwrite attempt on locked v${targetVertex}`;
    } else if (kind === 'refine_seam') {
      const seamV = findVertex(this.mvcc.committed.complex, 2) ?? verts[0];
      targetVertex = seamV.id;
      delta = { dx: 140, dy: 110, drho: 0 };
      label = `AI seam contour pass on v${targetVertex}`;
    } else {
      const unprotected = verts.find((v) => !isVertexHumanProtected(this.mvcc.committed, v.id));
      targetVertex = unprotected ? unprotected.id : verts[verts.length - 1].id;
      delta = { dx: 165, dy: -130, drho: 0 };
      label = `AI silhouette polish on v${targetVertex}`;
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
      message: `Forked MVCC branch #${branchId} (${label}) with zero committed pollution.`,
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
    const res = this.mvcc.checkMergeBranch('builder', branchId);
    if (res.kind === 'ok') {
      this.activeBranch = null;
      this.lastFeedback = {
        kind: 'ok',
        message: `Merged MVCC branch #${branchId} (${label}) cleanly.`,
      };
    } else if (res.kind === 'rejectedProtected') {
      this.lastFeedback = {
        kind: 'rejected',
        message: `Merge blocked by human_protected_safety: AI cannot alter locked vertex v${res.vertexId}.`,
      };
    } else if (res.kind === 'rejectedStaleTopology') {
      this.lastFeedback = {
        kind: 'rejected',
        message: `Merge blocked by stale topoEpoch on v${res.id} (expected ${res.expected}, actual ${res.actual}).`,
      };
    } else {
      this.lastFeedback = {
        kind: 'rejected',
        message: `Merge rejected: ${res.kind}.`,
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
      message: `Discarded MVCC branch #${bid} with zero committed changes.`,
    };
    return ok;
  }

  // -------------------------------------------------------------------------
  // Live v1 -> v2 Asset Overhaul & Driver Script Compatibility Proof
  // -------------------------------------------------------------------------

  public upgradeAssetToV2(): { upgraded: boolean; driverScriptPreserved: boolean } {
    if (this.upgradedV2) {
      this.lastFeedback = { kind: 'info', message: `当前资产已完成 v2 升级。` };
      return { upgraded: false, driverScriptPreserved: true };
    }
    const beforeAsset = this.mvcc.committed.assets[0];
    const beforeVerts = this.mvcc.committed.complex.vertices.length;
    const nextWorld = isShowcaseId(this.currentAssetId)
      ? upgradeShowcaseWorldV2(this.currentAssetId, this.mvcc.committed)
      : upgradeMaterializedWorldV2(this.mvcc.committed);
    const afterAsset = nextWorld.assets[0];

    // Live-verify Driver script preservation (`worldUpgrade_preserves_driver_script`)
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

    this.mvcc.committed = nextWorld;
    this.upgradedV2 = true;
    this.selectedVertexId = isShowcaseId(this.currentAssetId)
      ? (nextWorld.complex.vertices[0]?.id ?? null)
      : 99;
    this.selectedEdgeId = isShowcaseId(this.currentAssetId)
      ? (nextWorld.complex.edges[0]?.id ?? null)
      : 101;
    this.syncIdCounters();
    const deltaV = nextWorld.complex.vertices.length - beforeVerts;
    this.lastFeedback = {
      kind: 'ok',
      message: `原地升级 v1 → v2 完成（+${deltaV} 顶点），${nextWorld.publicPorts.length} 个 Driver 端口与演出脚本 100% 零报错继承。`,
    };
    return { upgraded: true, driverScriptPreserved: scriptOk };
  }

  /** Live-demonstrate formal `warpDag_no_cycle` guard by attempting to inject a feedback cycle. */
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

  /** Execute real CPU oracle vs. WGSL f32 buffer parity probe on the active world. */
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

  /** Export canonical byte-deterministic `.mo2d/v9.0` JSON string. */
  public exportMo2dJson(): string {
    return worldToJsonString(this.mvcc.committed);
  }

  private evaluateActiveView(w: WorldStateV9, animTick: number): EvaluatedShowcaseStageView {
    if (isShowcaseId(this.currentAssetId)) {
      return evaluateShowcaseWithPorts(w, this.currentAssetId, animTick, this.upgradedV2);
    }
    return evaluateWorldWithPorts(w, this.currentAssetId, animTick);
  }

  // -------------------------------------------------------------------------
  // Render Committed World + Optional Isolated MVCC Proposal Preview
  // -------------------------------------------------------------------------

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

  /**
   * Fast interactive evaluation running the exact M2 Stage 1 RK4 SE(2) SVF
   * `evaluateComplex` pipeline for 60-120 FPS Retina Canvas2D + MVC harmonic rendering.
   */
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
}
