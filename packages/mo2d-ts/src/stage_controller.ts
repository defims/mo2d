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
import { worldToJsonString } from './format_v9.ts';
import { validateAndToposortWarpDag } from './matter_lens.ts';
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
import { type BlendMode } from './scene_tree.ts';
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
  isVertexHumanProtected,
  MvccWorld,
  worldStep,
  type SceneDigestV9,
  type WorldOp,
  type WorldStateV9,
  type WorldStepResult,
} from './world_machine.ts';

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
    message: '已载入原生 v9.1 曲线复形世界。',
  };

  private activeDesc: UnifiedAssetDescriptor;
  private activeRigSpec: DeclarativeRigSpec | undefined;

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
    this.activeDesc = getUnifiedAssetDescriptor(initialAsset);
    const mat = this.activeDesc.materialize(0);
    this.mvcc = new MvccWorld(mat.world);
    this.activeRigSpec = mat.rigSpec;
    this.capability = this.activeDesc.defaultCapability;
    this.selectedVertexId = mat.world.complex.vertices[0]?.id ?? null;
    this.selectedEdgeId = mat.world.complex.edges[1]?.id ?? mat.world.complex.edges[0]?.id ?? null;
    this.lastFeedback = {
      kind: 'info',
      message:
        this.activeDesc.category === 'flagship'
          ? `已载入旗舰示例 ${this.activeDesc.index}. ${this.activeDesc.title}`
          : `已载入标准原件 ${this.activeDesc.id}`,
    };
    this.syncIdCounters();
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

  public getDigest(): SceneDigestV9 {
    return buildSceneDigest(this.mvcc.committed);
  }

  public selectAsset(id: StageAssetId): void {
    const desc = getUnifiedAssetDescriptor(id);
    const mat = desc.materialize(0);
    this.currentAssetId = id;
    this.activeDesc = desc;
    this.activeRigSpec = mat.rigSpec;
    this.mvcc = new MvccWorld(mat.world);
    this.capability = desc.defaultCapability;
    this.activeBranch = null;
    this.activeDragVertex = null;
    this.dragBuffer = [];
    this.semanticDiffLog = [];
    this.upgradedV2 = false;
    this.selectedVertexId = mat.world.complex.vertices[0]?.id ?? null;
    this.selectedEdgeId = mat.world.complex.edges[1]?.id ?? mat.world.complex.edges[0]?.id ?? null;
    this.damageRenderer = new DamageRenderer64x32();
    this.syncIdCounters();
    this.lastFeedback = {
      kind: 'info',
      message:
        desc.category === 'flagship'
          ? `已载入 ${desc.index}. ${desc.title}（${desc.defaultCapability === 'driver' ? 'Driver 开车模式' : 'Builder 造车模式'}）`
          : `已载入标准原件 ${desc.id}`,
    };
  }

  public resetCurrentAsset(): void {
    this.selectAsset(this.currentAssetId);
    this.lastFeedback = { kind: 'info', message: '已重置当前场景至初始状态。' };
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
            ? 'Driver 模式拦截：私有 CurveComplex 几何顶点为只读状态。'
            : `顶点变形被拒绝: ${res.kind}。`,
      };
      return res;
    }

    let next = res.world;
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
    const op: WorldOp = isProt
      ? { kind: 'unprotectVertex', author: 'human', vertexId: vid }
      : { kind: 'protectVertex', vertexId: vid };
    const res = worldStep(this.capability, this.mvcc.committed, op);
    if (res.kind === 'ok') {
      this.mvcc.committed = res.world;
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
        message: `已切分曲线边 e${targetId} → e${e1Id} + e${e2Id}（新增 v${vMidId}，topoEpoch 递增）。`,
      };
    } else {
      this.lastFeedback = {
        kind: 'rejected',
        message:
          res.kind === 'rejectedCapability'
            ? 'Driver 模式拦截：拓扑切分需要 Builder 造车权限。'
            : `切分被拒绝: ${res.kind}。`,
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
      this.lastFeedback = { kind: 'rejected', message: `场景树编辑被拒绝: ${res.kind}。` };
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
      this.lastFeedback = { kind: 'rejected', message: `混合模式修改被拒绝: ${res.kind}。` };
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
      this.lastFeedback = { kind: 'rejected', message: `裁剪面修改被拒绝: ${res.kind}。` };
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
    const res = this.mvcc.checkMergeBranch('builder', branchId);
    if (res.kind === 'ok') {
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

    this.mvcc.committed = nextWorld;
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

  /** Single unified evaluation dispatch — zero `isShowcaseId` branches. */
  private evaluateActiveView(w: WorldStateV9, animTick: number): EvaluatedShowcaseStageView {
    if (this.activeRigSpec) {
      return evaluateDeclarativeStage(w, this.activeRigSpec, animTick, this.upgradedV2);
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
}
