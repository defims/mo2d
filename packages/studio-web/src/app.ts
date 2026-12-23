// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * mo2d v9.1 Minimal Stage-First Studio Web Entry Point.
 *
 * First-principles layout:
 * - Full-viewport interactive 2D stage by default (drawer collapsed on arrival).
 * - Direct on-canvas visual verification for AI & Code:
 *   - AI proposals overlay as dashed cyan geometry with explicit red conflict rings + text on canvas.
 *   - Code-driven rigs & timelines project directly as draggable 2D control lines.
 * - On-demand Collaboration Review drawer with 3 focused truth views:
 *   1. AI 审阅 (MVCC Branch review + Human SemanticDiff stream)
 *   2. 代码契约 (PublicInterface ports + Builder/Driver & v1→v2 compatibility checks + .mo2d export)
 *   3. 结构真值 (SceneTree visibility/blend/clip + vertex lock/split + collapsible RFC-004 shared digest)
 */

import {
  FLAGSHIP_ASSETS,
  isVertexHumanProtected,
  StageControllerV9,
  STD_ASSETS,
  type AiProposalKind,
  type BlendMode,
  type EvaluatedComplex,
  type EvaluatedShowcaseStageView,
  type InteractiveLensHandle,
  type StageAssetId,
} from '../../mo2d-ts/src/index.ts';
import {
  canvasToWorldMilli,
  compositeLighting2DPass,
  drawSceneTreeProduction,
  worldMilliToCanvas,
} from './stage_renderer.ts';

type ReviewTab = 'ai' | 'code' | 'tree';

const controller = new StageControllerV9('showcase/crimson_gallery');

// DOM Elements
const canvas = document.getElementById('stage') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const feedbackBar = document.getElementById('feedback-bar') as HTMLDivElement;
const proposalStrip = document.getElementById('proposal-strip') as HTMLDivElement;
const proposalStripText = document.getElementById('proposal-strip-text') as HTMLSpanElement;
const btnStageMerge = document.getElementById('btn-stage-merge') as HTMLButtonElement;
const btnStageDiscard = document.getElementById('btn-stage-discard') as HTMLButtonElement;
const assetSelect = document.getElementById('asset-select') as HTMLSelectElement;
const btnReset = document.getElementById('btn-reset') as HTMLButtonElement;
const btnPlay = document.getElementById('btn-play') as HTMLButtonElement;
const btnGuides = document.getElementById('btn-guides') as HTMLButtonElement;
const capBuilderBtn = document.getElementById('cap-builder') as HTMLButtonElement;
const capDriverBtn = document.getElementById('cap-driver') as HTMLButtonElement;
const navAi = document.getElementById('nav-ai') as HTMLButtonElement;
const navCode = document.getElementById('nav-code') as HTMLButtonElement;
const navTree = document.getElementById('nav-tree') as HTMLButtonElement;
const drawerEl = document.getElementById('studio-drawer') as HTMLElement;
const drawerTitle = document.getElementById('drawer-title') as HTMLHeadingElement;
const drawerBody = document.getElementById('drawer-body') as HTMLDivElement;
const btnCloseDrawer = document.getElementById('btn-close-drawer') as HTMLButtonElement;

// UI State — Drawer collapsed by default so the stage owns 100% of the viewport
let showVisualGuides = controller.descriptor.defaultShowGuides;
let activeTab: ReviewTab | null = null;
let playing = controller.descriptor.autoAnimate;
let zoom = 1.0;
let animTick = 0;
let needsRedraw = true;

let lastRenderedView: EvaluatedShowcaseStageView | null = null;
let lastRenderedEvalC: EvaluatedComplex | null = null;
let lastNotifiedText = controller.lastFeedback.message;
let feedbackTimer: number | null = null;

// Drag interaction state
let dragMode: 'none' | 'vertex' | 'lens' = 'none';
let activeLensHandle: InteractiveLensHandle | null = null;
let lastPointerWorld: [number, number] = [0, 0];

// Populate single non-redundant scene selector
function populateAssetSelect(): void {
  assetSelect.innerHTML = '';

  const flagshipGroup = document.createElement('optgroup');
  flagshipGroup.label = '综合示例';
  for (const desc of FLAGSHIP_ASSETS) {
    const opt = document.createElement('option');
    opt.value = desc.id;
    opt.textContent = `${desc.index}. ${desc.shortTitle}`;
    if (desc.id === controller.currentAssetId) opt.selected = true;
    flagshipGroup.appendChild(opt);
  }
  assetSelect.appendChild(flagshipGroup);

  const stdGroup = document.createElement('optgroup');
  stdGroup.label = '标准原件 (@std/*)';
  for (const desc of STD_ASSETS) {
    const opt = document.createElement('option');
    opt.value = desc.id;
    opt.textContent = desc.id;
    if (desc.id === controller.currentAssetId) opt.selected = true;
    stdGroup.appendChild(opt);
  }
  assetSelect.appendChild(stdGroup);
}
populateAssetSelect();

function getStageMetrics(): { cssW: number; cssH: number; pxPerUnit: number } {
  const rect = canvas.getBoundingClientRect();
  const cssW = Math.max(320, Math.floor(rect.width));
  const cssH = Math.max(240, Math.floor(rect.height));
  const pxPerUnit = Math.min(cssW, cssH) * 0.36 * zoom;
  return { cssW, cssH, pxPerUnit };
}

function showTransientNotice(message: string, kind: 'info' | 'ok' | 'rejected'): void {
  if (controller.getActiveProposal()) {
    // When an AI proposal strip is visible at top center, avoid overlapping notices unless rejected.
    if (kind !== 'rejected') return;
  }
  feedbackBar.textContent = message;
  feedbackBar.dataset.kind = kind;
  feedbackBar.classList.remove('hidden');
  if (feedbackTimer !== null) {
    window.clearTimeout(feedbackTimer);
  }
  const duration = kind === 'rejected' ? 4200 : 2400;
  feedbackTimer = window.setTimeout(() => {
    feedbackBar.classList.add('hidden');
    feedbackTimer = null;
  }, duration);
}

function syncFeedbackIfChanged(allowInfo = false): void {
  const msg = controller.lastFeedback.message;
  const kind = controller.lastFeedback.kind;
  if (msg === lastNotifiedText) return;
  lastNotifiedText = msg;
  if (kind === 'rejected' || kind === 'ok' || allowInfo) {
    showTransientNotice(msg, kind);
  }
}

function describeConflictReason(kind: string): string {
  switch (kind) {
    case 'humanProtectedConflict':
      return '冲突：触碰人类锁定点';
    case 'staleTopoEpoch':
      return '冲突：拓扑已变更（分支过期）';
    default:
      return `冲突：${kind}`;
  }
}

function syncProposalStrip(): void {
  const prop = controller.getActiveProposal();
  if (!prop) {
    proposalStrip.classList.add('hidden');
    return;
  }
  const isConflict = prop.previewResult.kind !== 'ok';
  proposalStrip.classList.remove('hidden');
  proposalStrip.dataset.state = isConflict ? 'conflict' : 'ready';
  const stateLabel = isConflict ? describeConflictReason(prop.previewResult.kind) : 'AI 分支预览（青色虚线）';
  proposalStripText.innerHTML = `<span class="proposal-strip-state">${escapeHtml(stateLabel)}</span>${escapeHtml(prop.label)}`;
  btnStageMerge.textContent = isConflict ? '验证拦截' : '合入';
}

function syncPortControlsInPlace(): void {
  const pv = controller.world.portValues;
  drawerBody.querySelectorAll<HTMLInputElement>('input.port-slider[data-port]').forEach((input) => {
    const pid = Number(input.dataset.port);
    const val = pv[pid];
    if (val !== undefined && input.value !== String(val)) {
      input.value = String(val);
    }
  });
  drawerBody.querySelectorAll<HTMLSpanElement>('[data-readout]').forEach((span) => {
    const pid = Number(span.dataset.readout);
    const val = pv[pid];
    if (val !== undefined && span.textContent !== String(val)) {
      span.textContent = String(val);
    }
  });
}

function updateChrome(): void {
  navAi.classList.toggle('active', activeTab === 'ai');
  navCode.classList.toggle('active', activeTab === 'code');
  navTree.classList.toggle('active', activeTab === 'tree');

  btnGuides.classList.toggle('active', showVisualGuides);
  capBuilderBtn.classList.toggle('active', controller.capability === 'builder');
  capDriverBtn.classList.toggle('active', controller.capability === 'driver');
  btnPlay.textContent = playing ? '暂停' : '播放';

  if (assetSelect.value !== controller.currentAssetId) {
    assetSelect.value = controller.currentAssetId;
  }

  if (activeTab === null) {
    drawerEl.classList.add('hidden');
  } else {
    drawerEl.classList.remove('hidden');
    drawerTitle.textContent =
      activeTab === 'ai' ? 'AI 审阅' : activeTab === 'code' ? '代码契约' : '结构真值';
  }

  syncProposalStrip();
}

function selectStageAsset(id: StageAssetId): void {
  controller.selectAsset(id);
  lastNotifiedText = controller.lastFeedback.message;
  feedbackBar.classList.add('hidden');
  const desc = controller.descriptor;
  playing = desc.autoAnimate;
  showVisualGuides = desc.defaultShowGuides;
  animTick = 0;
  zoom = 1.0;
  needsRedraw = true;
  updateChrome();
  renderDrawer();
}

function renderDrawer(): void {
  if (activeTab === null) return;
  drawerBody.innerHTML = '';

  if (activeTab === 'ai') {
    renderAiReviewPanel();
  } else if (activeTab === 'code') {
    renderCodeContractPanel();
  } else {
    renderStructureTruthPanel();
  }
}

// ---------------------------------------------------------------------------
// Tab 1: AI 审阅 (MVCC Candidate Branch Review & Human SemanticDiff Feedback)
// ---------------------------------------------------------------------------

function renderAiReviewPanel(): void {
  const proposal = controller.getActiveProposal();

  const branchSec = document.createElement('div');
  branchSec.className = 'panel-section';
  branchSec.innerHTML = `
    <div class="section-head">
      <h3 class="section-title">AI 分支审阅（MVCC 隔离叠层）</h3>
    </div>
    <p class="section-hint">AI 改动以青色虚线叠加在舞台上，冲突顶点会在画布标红拦截，确认无误后再合入主画布。</p>
    <div class="btn-row">
      <button type="button" class="btn-subtle btn-accent-outline" data-prop="sculpt_safe">模拟 AI 安全润色</button>
      <button type="button" class="btn-subtle btn-danger-outline" data-prop="touch_protected">模拟 AI 触碰锁定点</button>
      <button type="button" class="btn-subtle" data-prop="refine_seam">模拟 AI 精修共边</button>
    </div>
  `;

  if (proposal) {
    const isConflict = proposal.previewResult.kind !== 'ok';
    const block = document.createElement('div');
    block.className = 'review-block';
    block.dataset.state = isConflict ? 'conflict' : 'ready';
    block.innerHTML = `
      <div class="review-state ${isConflict ? 'conflict' : 'ok'}">${escapeHtml(
        isConflict ? describeConflictReason(proposal.previewResult.kind) : '可安全合入 · 主画布零污染',
      )}</div>
      <div>${escapeHtml(proposal.label)}</div>
      <div class="meta-line">分支 #${proposal.branchId} · 目标顶点 v${proposal.targetVertex}</div>
      <div class="btn-row">
        <button type="button" class="btn-subtle btn-emerald-outline" id="btn-merge-branch">${
          isConflict ? '测试合入拦截' : '合入主画布'
        }</button>
        <button type="button" class="btn-subtle" id="btn-discard-branch">丢弃</button>
      </div>
    `;
    branchSec.appendChild(block);
  }
  drawerBody.appendChild(branchSec);

  branchSec.querySelectorAll<HTMLButtonElement>('[data-prop]').forEach((btn) => {
    btn.addEventListener('click', () => {
      controller.forkAiProposal(btn.dataset.prop as AiProposalKind);
      needsRedraw = true;
      updateChrome();
      renderDrawer();
    });
  });

  branchSec.querySelector('#btn-merge-branch')?.addEventListener('click', () => {
    controller.checkMergeProposal();
    syncFeedbackIfChanged();
    needsRedraw = true;
    updateChrome();
    renderDrawer();
  });

  branchSec.querySelector('#btn-discard-branch')?.addEventListener('click', () => {
    controller.discardProposal();
    syncFeedbackIfChanged();
    needsRedraw = true;
    updateChrome();
    renderDrawer();
  });

  const diffSec = document.createElement('div');
  diffSec.className = 'panel-section';
  const rowsHtml =
    controller.semanticDiffLog.length > 0
      ? `<div class="diff-list">${controller.semanticDiffLog
          .map((rec) => `<div class="diff-row">#${rec.seq} ${escapeHtml(rec.summary)}</div>`)
          .join('')}</div>`
      : '<p class="section-hint">在 Builder 模式下直接拖拽画布顶点，手修结果会自动折叠为净增量并锁定保护，供 AI 准确读取。</p>';
  diffSec.innerHTML = `
    <div class="section-head">
      <h3 class="section-title">给 AI 的人类手修增量（SemanticDiff）</h3>
      <span class="section-meta">${controller.semanticDiffLog.length} 条</span>
    </div>
    ${rowsHtml}
  `;
  drawerBody.appendChild(diffSec);
}

// ---------------------------------------------------------------------------
// Tab 2: 代码契约 (PublicInterface Ports, Permissions, v1→v2 Upgrade, .mo2d Export)
// ---------------------------------------------------------------------------

function appendPortControls(container: HTMLElement): void {
  const world = controller.world;
  const desc = controller.descriptor;

  for (const port of world.publicPorts) {
    const val = world.portValues[port.portId] ?? port.minVal;
    const label = desc.portLabels[port.portId] ?? port.name;
    const row = document.createElement('div');
    row.className = 'port-row';

    if (port.domain.kind === 'discreteFin') {
      const labels = desc.discreteLabels?.[port.portId] ?? [];
      const btns = Array.from({ length: port.domain.count }, (_, idx) => {
        const text = labels[idx] ?? `方案 ${idx + 1}`;
        const active = val === idx ? ' active' : '';
        return `<button type="button" class="seg-btn${active}" data-port="${port.portId}" data-val="${idx}">${escapeHtml(text)}</button>`;
      }).join('');
      row.innerHTML = `
        <div class="port-label-row">
          <span class="port-name">${escapeHtml(label)}</span>
          <span class="port-value">${escapeHtml(port.name)}</span>
        </div>
        <div class="segmented">${btns}</div>
      `;
      row.querySelectorAll<HTMLButtonElement>('[data-port]').forEach((b) => {
        b.addEventListener('click', () => {
          controller.drivePort(Number(b.dataset.port), Number(b.dataset.val));
          needsRedraw = true;
          updateChrome();
          renderDrawer();
        });
      });
    } else {
      row.innerHTML = `
        <div class="port-label-row">
          <span class="port-name">${escapeHtml(label)}</span>
          <span class="port-value" data-readout="${port.portId}">${val}</span>
        </div>
        <input type="range" class="port-slider" min="${port.minVal}" max="${port.maxVal}" step="1" value="${val}" data-port="${port.portId}" />
      `;
      const slider = row.querySelector('input') as HTMLInputElement;
      const readout = row.querySelector(`[data-readout="${port.portId}"]`) as HTMLSpanElement;
      slider.addEventListener('input', () => {
        const nextVal = Number(slider.value);
        controller.drivePort(port.portId, nextVal);
        readout.textContent = String(nextVal);
        needsRedraw = true;
      });
    }
    container.appendChild(row);
  }
}

function renderCodeContractPanel(): void {
  const world = controller.world;
  const hasUpgradeV2 = Boolean(controller.descriptor.upgradeV2) || controller.descriptor.category === 'std';

  const portsSec = document.createElement('div');
  portsSec.className = 'panel-section';
  portsSec.innerHTML = `
    <div class="section-head">
      <h3 class="section-title">公开端口（PublicInterface）</h3>
      <span class="section-meta">${world.publicPorts.length} 端口</span>
    </div>
    <div class="port-list" id="port-list"></div>
  `;
  appendPortControls(portsSec.querySelector('#port-list') as HTMLDivElement);
  drawerBody.appendChild(portsSec);

  const verifySec = document.createElement('div');
  verifySec.className = 'panel-section';
  verifySec.innerHTML = `
    <div class="section-head">
      <h3 class="section-title">契约与权限验证</h3>
    </div>
    <p class="section-hint">核对驱动代码无法越权修改私有几何、循环依赖会被拦截，以及美术升级后旧脚本零报错。</p>
    <div class="btn-row">
      <button type="button" class="btn-subtle btn-danger-outline" id="btn-test-driver">测试 Driver 越权拦截</button>
      <button type="button" class="btn-subtle" id="btn-test-cycle">测试循环依赖拦截</button>
      ${
        hasUpgradeV2
          ? `<button type="button" class="btn-subtle btn-emerald-outline" id="btn-upgrade-v2"${
              controller.upgradedV2 ? ' disabled' : ''
            }>${controller.upgradedV2 ? '已升级至 v2（脚本兼容）' : '升级 v2 资产验证兼容'}</button>`
          : ''
      }
    </div>
  `;
  drawerBody.appendChild(verifySec);

  verifySec.querySelector('#btn-test-driver')?.addEventListener('click', () => {
    controller.setCapability('driver');
    const v0 = controller.world.complex.vertices[0]?.id ?? 1;
    controller.beginVertexDrag(v0);
    controller.stepVertexDrag(40, -25);
    controller.endVertexDrag();
    syncFeedbackIfChanged();
    needsRedraw = true;
    updateChrome();
    renderDrawer();
  });

  verifySec.querySelector('#btn-test-cycle')?.addEventListener('click', () => {
    controller.testWarpDagCycleRejection();
    syncFeedbackIfChanged();
    needsRedraw = true;
    updateChrome();
  });

  verifySec.querySelector('#btn-upgrade-v2')?.addEventListener('click', () => {
    controller.upgradeAssetToV2();
    syncFeedbackIfChanged();
    needsRedraw = true;
    updateChrome();
    renderDrawer();
  });

  const expSec = document.createElement('div');
  expSec.className = 'panel-section';
  expSec.innerHTML = `
    <div class="section-head">
      <h3 class="section-title">规范资产导出（.mo2d/v9.0）</h3>
    </div>
    <div class="btn-row">
      <button type="button" class="btn-subtle" id="btn-copy-mo2d">复制 .mo2d JSON</button>
      <button type="button" class="btn-subtle" id="btn-download-mo2d">下载 .mo2d.json</button>
    </div>
  `;
  drawerBody.appendChild(expSec);

  expSec.querySelector('#btn-copy-mo2d')?.addEventListener('click', () => {
    void copyToClipboard(controller.exportMo2dJson(), '已复制规范 .mo2d/v9.0 JSON。');
  });

  expSec.querySelector('#btn-download-mo2d')?.addEventListener('click', () => {
    const json = controller.exportMo2dJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${controller.currentAssetId.replace(/^(showcase|@std)\//, '')}.mo2d.json`;
    a.click();
    URL.revokeObjectURL(url);
    showTransientNotice(`已下载 ${a.download}`, 'ok');
  });
}

// ---------------------------------------------------------------------------
// Tab 3: 结构真值 (SceneTree + Protection Lock + Collapsible Shared Digest)
// ---------------------------------------------------------------------------

function renderStructureTruthPanel(): void {
  const world = controller.world;
  const digest = controller.getDigest();
  const selVid = controller.selectedVertexId ?? world.complex.vertices[0]?.id ?? 1;
  const isLocked = isVertexHumanProtected(world, selVid);

  const treeSec = document.createElement('div');
  treeSec.className = 'panel-section';
  treeSec.innerHTML = `
    <div class="section-head">
      <h3 class="section-title">场景树（SceneTree）</h3>
      <span class="section-meta">${world.scene.children.length} 顶层节点</span>
    </div>
    <div class="btn-row">
      <button type="button" class="btn-subtle" id="btn-toggle-lock">${
        isLocked ? `解锁顶点 v${selVid}` : `锁定保护 v${selVid}`
      }</button>
      <button type="button" class="btn-subtle btn-accent-outline" id="btn-split-edge">切分曲线边</button>
    </div>
    <div class="scene-list" id="scene-list"></div>
  `;

  const sceneList = treeSec.querySelector('#scene-list') as HTMLDivElement;
  for (const node of world.scene.children) {
    const label =
      node.payload.kind === 'faces'
        ? `Faces (${node.payload.faceIds.length})`
        : node.payload.kind === 'edges'
          ? `Strokes (${node.payload.edgeIds.length})`
          : node.payload.kind === 'matterVisual'
            ? `Matter #${node.payload.matterId}`
            : `Group #${node.id} (${node.children.length})`;

    const row = document.createElement('div');
    row.className = 'scene-row';
    row.innerHTML = `
      <input type="checkbox" ${node.visible ? 'checked' : ''} aria-label="可见性 ${label}" />
      <span class="scene-name">${escapeHtml(label)}</span>
      <select data-role="blend" aria-label="混合模式 ${label}">
        ${(['normal', 'multiply', 'screen', 'add'] as const)
          .map((m) => `<option value="${m}"${node.blend === m ? ' selected' : ''}>${m}</option>`)
          .join('')}
      </select>
      <select data-role="clip" aria-label="裁剪面 ${label}">
        <option value=""${node.clipFace === null ? ' selected' : ''}>无裁剪</option>
        ${world.complex.faces
          .slice(0, 16)
          .map(
            (f) =>
              `<option value="${f.id}"${node.clipFace === f.id ? ' selected' : ''}>clip f${f.id}</option>`,
          )
          .join('')}
      </select>
    `;

    const chk = row.querySelector('input[type="checkbox"]') as HTMLInputElement;
    const blendSel = row.querySelector('select[data-role="blend"]') as HTMLSelectElement;
    const clipSel = row.querySelector('select[data-role="clip"]') as HTMLSelectElement;

    chk.addEventListener('change', () => {
      const res = controller.setSceneNodeVisible(node.id, chk.checked);
      if (res.kind !== 'ok') chk.checked = node.visible;
      syncFeedbackIfChanged();
      needsRedraw = true;
    });
    blendSel.addEventListener('change', () => {
      const res = controller.setSceneNodeBlend(node.id, blendSel.value as BlendMode);
      if (res.kind !== 'ok') blendSel.value = node.blend;
      syncFeedbackIfChanged();
      needsRedraw = true;
    });
    clipSel.addEventListener('change', () => {
      const fid = clipSel.value === '' ? null : Number(clipSel.value);
      const res = controller.setSceneNodeClip(node.id, fid);
      if (res.kind !== 'ok') clipSel.value = node.clipFace === null ? '' : String(node.clipFace);
      syncFeedbackIfChanged();
      needsRedraw = true;
    });
    sceneList.appendChild(row);
  }
  drawerBody.appendChild(treeSec);

  treeSec.querySelector('#btn-toggle-lock')?.addEventListener('click', () => {
    controller.toggleProtectVertex(selVid);
    syncFeedbackIfChanged();
    needsRedraw = true;
    updateChrome();
    renderDrawer();
  });

  treeSec.querySelector('#btn-split-edge')?.addEventListener('click', () => {
    controller.splitEdge();
    syncFeedbackIfChanged();
    needsRedraw = true;
    updateChrome();
    renderDrawer();
  });

  // Collapsible shared truth digest for Human ↔ AI / Code alignment
  const digestSec = document.createElement('div');
  digestSec.className = 'panel-section';
  digestSec.innerHTML = `
    <div class="section-head">
      <h3 class="section-title">共享拓扑摘要（人 / AI / 代码对表）</h3>
      <button type="button" class="btn-subtle" id="btn-copy-digest">复制 JSON</button>
    </div>
    <div class="meta-line">${digest.vertexCount} 顶点 · ${digest.edgeCount} 曲线边 · ${digest.faceCount} 封闭面 · ${digest.humanProtectedVertices.length} 锁定点</div>
    <details class="summary-details">
      <summary class="summary-toggle"><span>展开原始摘要 JSON</span><span>▸</span></summary>
      <pre class="code-pre">${escapeHtml(JSON.stringify(digest, null, 2))}</pre>
    </details>
  `;
  drawerBody.appendChild(digestSec);

  digestSec.querySelector('#btn-copy-digest')?.addEventListener('click', () => {
    void copyToClipboard(JSON.stringify(digest, null, 2), '已复制共享拓扑摘要 JSON。');
  });
}

async function copyToClipboard(text: string, okMsg: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    showTransientNotice(okMsg, 'ok');
  } catch {
    showTransientNotice('当前环境不支持剪贴板写入。', 'rejected');
  }
}

function escapeHtml(str: string): string {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

// ---------------------------------------------------------------------------
// Production Canvas Frame Pipeline (Direct Visual Verification for AI & Code)
// ---------------------------------------------------------------------------

function getWarpedVertexScreenPositions(
  view: EvaluatedShowcaseStageView,
  evalC: EvaluatedComplex,
): Map<number, readonly [number, number]> {
  const pos = new Map<number, readonly [number, number]>();
  for (let i = 0; i < view.renderWorld.complex.edges.length; i++) {
    const rawE = view.renderWorld.complex.edges[i];
    const evalE = evalC.edges[i];
    if (!evalE) continue;
    if (!pos.has(rawE.vStart)) pos.set(rawE.vStart, evalE.p0);
    if (!pos.has(rawE.vEnd)) pos.set(rawE.vEnd, evalE.p2);
  }
  return pos;
}

function handleAccentColors(accent?: InteractiveLensHandle['accent']): {
  fill: string;
  label: string;
} {
  switch (accent) {
    case 'cyan':
      return { fill: '#22d3ee', label: '#67e8f9' };
    case 'violet':
      return { fill: '#a78bfa', label: '#c4b5fd' };
    case 'emerald':
      return { fill: '#34d399', label: '#6ee7b7' };
    default:
      return { fill: '#f59e0b', label: '#fbbf24' };
  }
}

function drawComplexOverlay(
  view: EvaluatedShowcaseStageView,
  evalC: EvaluatedComplex,
  style: { strokeStyle: string; dashed: boolean; drawVertices: boolean },
): void {
  ctx.save();
  ctx.strokeStyle = style.strokeStyle;
  ctx.lineWidth = style.dashed ? 2 : 1.05;
  if (style.dashed) ctx.setLineDash([6, 4]);

  for (const e of evalC.edges) {
    if (e.samples.length < 2) continue;
    ctx.beginPath();
    ctx.moveTo(e.samples[0][0], e.samples[0][1]);
    for (let i = 1; i < e.samples.length; i++) {
      ctx.lineTo(e.samples[i][0], e.samples[i][1]);
    }
    ctx.stroke();
  }
  ctx.restore();

  if (!style.drawVertices) return;

  const vPos = getWarpedVertexScreenPositions(view, evalC);
  const showLabels = view.renderWorld.complex.vertices.length <= 28;
  for (const v of view.renderWorld.complex.vertices) {
    const pt = vPos.get(v.id);
    if (!pt) continue;
    const [vx, vy] = pt;
    const isSelected = v.id === controller.selectedVertexId;
    const isProtected = isVertexHumanProtected(controller.world, v.id);

    ctx.save();
    if (isProtected) {
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(vx, vy, 8.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle =
      controller.capability === 'driver'
        ? '#475569'
        : isSelected
          ? '#38bdf8'
          : isProtected
            ? '#fbbf24'
            : '#e2e8f0';
    ctx.strokeStyle = '#0a0f19';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(vx, vy, isSelected ? 5.2 : isProtected ? 4.6 : 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (controller.capability === 'builder' && (showLabels || isSelected || isProtected)) {
      ctx.font = '500 10.5px "IBM Plex Mono", monospace';
      ctx.fillStyle = isProtected ? '#fbbf24' : '#94a3b8';
      ctx.fillText(`v${v.id}`, vx + 8, vy - 6);
    }
    ctx.restore();
  }
}

function drawFrame(): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const { cssW, cssH, pxPerUnit } = getStageMetrics();

  if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
  }

  const frame = controller.evaluateInteractiveFrame(cssW, cssH, pxPerUnit, animTick);
  lastRenderedView = frame.view;
  lastRenderedEvalC = frame.evalC;

  const desc = controller.descriptor;
  const faceCount = frame.evalC.faces.length;
  const mvcGridRes = dragMode !== 'none' ? 12 : faceCount > 24 ? 14 : faceCount > 14 ? 16 : 22;

  ctx.save();
  ctx.scale(dpr, dpr);

  // Clean obsidian radial backdrop
  const bgGrad = ctx.createRadialGradient(
    cssW * 0.5,
    cssH * 0.45,
    20,
    cssW * 0.5,
    cssH * 0.5,
    Math.max(cssW, cssH) * 0.72,
  );
  bgGrad.addColorStop(0, '#131c2e');
  bgGrad.addColorStop(1, '#090d16');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, cssW, cssH);

  // Subtle hairline studio axis
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.055)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, cssH / 2);
  ctx.lineTo(cssW, cssH / 2);
  ctx.moveTo(cssW / 2, 0);
  ctx.lineTo(cssW / 2, cssH);
  ctx.stroke();

  // 0. Production SceneTree + RK4 SE(2) SVF + Bilateral MVC Diffusion + Tapered Gradient Brushes
  drawSceneTreeProduction(ctx, frame.view.renderWorld.scene, frame.evalC, frame.view, mvcGridRes, 1.0);

  // 0.5 Analytical 2D Raytraced Soft Shadows + 2.5D Normal-Dome Lighting
  if (frame.view.lighting2D?.enabled) {
    compositeLighting2DPass(
      ctx,
      frame.view.lighting2D,
      frame.evalC,
      cssW,
      cssH,
      pxPerUnit,
      dragMode !== 'none',
    );
  }

  // 1. Direct On-Stage AI Candidate Branch Diff (Dashed Cyan + Explicit Red Conflict Marker)
  const activeProposal = controller.getActiveProposal();
  if (frame.proposalView && frame.proposalEvalC && activeProposal) {
    const isConflict = activeProposal.previewResult.kind !== 'ok';
    drawComplexOverlay(frame.proposalView, frame.proposalEvalC, {
      strokeStyle: isConflict ? '#fb7185' : '#38bdf8',
      dashed: true,
      drawVertices: false,
    });

    if (isConflict) {
      const vPos = getWarpedVertexScreenPositions(frame.view, frame.evalC);
      const conflictPt = vPos.get(activeProposal.targetVertex);
      if (conflictPt) {
        const [cx, cy] = conflictPt;
        ctx.save();
        ctx.strokeStyle = '#f43f5e';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(cx, cy, 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#fda4af';
        ctx.font = '600 11.5px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(`冲突 v${activeProposal.targetVertex}`, cx + 18, cy + 4);
        ctx.restore();
      }
    }
  }

  // 2. Visualizable 2D Control Lines & Interactive LawfulLens Handles
  if (showVisualGuides) {
    for (const g of frame.view.guideLines) {
      if (g.pts.length < 2) continue;
      ctx.save();
      ctx.strokeStyle = g.colorHex;
      ctx.lineWidth =
        g.tag.includes('weight') || g.tag.includes('cursor')
          ? 2.6
          : g.tag.includes('playhead') || g.tag.includes('dag') || g.tag.includes('actionTimeline.main')
            ? 2.1
            : 1.3;
      ctx.globalAlpha = g.dashed ? 0.72 : 0.9;
      if (g.dashed) ctx.setLineDash([5, 4]);
      ctx.beginPath();
      for (let i = 0; i < g.pts.length; i++) {
        const [sx, sy] = worldMilliToCanvas(g.pts[i][0], g.pts[i][1], cssW, cssH, pxPerUnit);
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      if (g.closed) ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }
  }

  if (showVisualGuides || desc.alwaysShowHandles) {
    for (const h of frame.view.lensHandles) {
      const [hx, hy] = worldMilliToCanvas(h.worldX, h.worldY, cssW, cssH, pxPerUnit);
      const colors = handleAccentColors(h.accent);
      ctx.save();
      ctx.fillStyle = colors.fill;
      ctx.strokeStyle = '#0a0f19';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(hx, hy, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.font = '500 11.5px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = colors.label;
      ctx.fillText(h.label, hx + 12, hy + 4);
      ctx.restore();
    }
  }

  // 3. CurveComplex Vertex & Shared-Edge Handles (Builder Sculpting)
  if (showVisualGuides && (controller.capability === 'builder' || Boolean(desc.showVerticesInDriver))) {
    drawComplexOverlay(frame.view, frame.evalC, {
      strokeStyle:
        controller.capability === 'builder'
          ? 'rgba(226, 232, 240, 0.24)'
          : 'rgba(148, 163, 184, 0.12)',
      dashed: false,
      drawVertices: true,
    });
  }

  ctx.restore();
}

// ---------------------------------------------------------------------------
// Direct Canvas Pointer & Wheel Interaction
// ---------------------------------------------------------------------------

canvas.addEventListener('pointerdown', (ev) => {
  if (!lastRenderedView) return;
  const rect = canvas.getBoundingClientRect();
  const px = ev.clientX - rect.left;
  const py = ev.clientY - rect.top;
  const { cssW, cssH, pxPerUnit } = getStageMetrics();

  // 1. Hit-test 2D LawfulLens handles first (active in BOTH Builder & Driver modes)
  for (const h of lastRenderedView.lensHandles) {
    const [hx, hy] = worldMilliToCanvas(h.worldX, h.worldY, cssW, cssH, pxPerUnit);
    if (Math.hypot(px - hx, py - hy) <= 18) {
      dragMode = 'lens';
      activeLensHandle = h;
      canvas.setPointerCapture(ev.pointerId);
      return;
    }
  }

  // 2. Shift+Click splits nearest edge atomically (`splitEdge`)
  if (ev.shiftKey && lastRenderedEvalC) {
    let bestEdgeId: number | null = null;
    let bestDist = 28;
    for (const e of lastRenderedEvalC.edges) {
      const midPt = e.samples[Math.floor(e.samples.length / 2)];
      if (!midPt) continue;
      const d = Math.hypot(px - midPt[0], py - midPt[1]);
      if (d < bestDist) {
        bestDist = d;
        bestEdgeId = e.id;
      }
    }
    if (bestEdgeId !== null) {
      controller.splitEdge(bestEdgeId, 0.5);
      syncFeedbackIfChanged();
      needsRedraw = true;
      updateChrome();
      renderDrawer();
      return;
    }
  }

  // 3. Hit-test CurveComplex vertex at exact warped screen positions
  let hitVid: number | null = null;
  let bestDist = 20;
  if (lastRenderedEvalC) {
    const vPos = getWarpedVertexScreenPositions(lastRenderedView, lastRenderedEvalC);
    for (const [vid, [vx, vy]] of vPos.entries()) {
      const d = Math.hypot(px - vx, py - vy);
      if (d < bestDist) {
        bestDist = d;
        hitVid = vid;
      }
    }
  }

  if (hitVid !== null) {
    dragMode = 'vertex';
    lastPointerWorld = canvasToWorldMilli(px, py, cssW, cssH, pxPerUnit);
    controller.beginVertexDrag(hitVid);
    canvas.setPointerCapture(ev.pointerId);
    if (controller.capability === 'driver') {
      controller.stepVertexDrag(1, 0);
      syncFeedbackIfChanged();
    } else {
      needsRedraw = true;
      if (activeTab === 'tree') renderDrawer();
    }
  }
});

canvas.addEventListener('pointermove', (ev) => {
  if (dragMode === 'none') return;
  const rect = canvas.getBoundingClientRect();
  const px = ev.clientX - rect.left;
  const py = ev.clientY - rect.top;
  const { cssW, cssH, pxPerUnit } = getStageMetrics();
  const [wx, wy] = canvasToWorldMilli(px, py, cssW, cssH, pxPerUnit);

  if (dragMode === 'lens' && activeLensHandle) {
    if (activeLensHandle.portX !== undefined) {
      const pX = controller.world.publicPorts.find((p) => p.portId === activeLensHandle!.portX);
      if (pX) {
        const mX = activeLensHandle.mapX ?? { offset: 0, scale: 1000 / 560 };
        const valX = Math.round((wx + mX.offset) * mX.scale);
        controller.drivePort(pX.portId, Math.max(pX.minVal, Math.min(pX.maxVal, valX)));
      }
    }
    if (activeLensHandle.portY !== undefined) {
      const pY = controller.world.publicPorts.find((p) => p.portId === activeLensHandle!.portY);
      if (pY) {
        const mY = activeLensHandle.mapY ?? { offset: 0, scale: 1000 / 650 };
        const valY = Math.round((wy + mY.offset) * mY.scale);
        controller.drivePort(pY.portId, Math.max(pY.minVal, Math.min(pY.maxVal, valY)));
      }
    }
    needsRedraw = true;
    syncPortControlsInPlace();
    return;
  }

  if (dragMode === 'vertex') {
    const dx = Math.round(wx - lastPointerWorld[0]);
    const dy = Math.round(wy - lastPointerWorld[1]);
    if (dx !== 0 || dy !== 0) {
      lastPointerWorld = [wx, wy];
      controller.stepVertexDrag(dx, dy);
      needsRedraw = true;
      syncFeedbackIfChanged();
    }
  }
});

function finishPointerDrag(): void {
  const prevMode = dragMode;
  dragMode = 'none';
  activeLensHandle = null;
  if (prevMode === 'vertex') {
    const diff = controller.endVertexDrag();
    if (diff) {
      syncFeedbackIfChanged();
      updateChrome();
      if (activeTab === 'ai' || activeTab === 'tree') renderDrawer();
    }
  }
  if (prevMode !== 'none') {
    needsRedraw = true;
  }
}

canvas.addEventListener('pointerup', finishPointerDrag);
canvas.addEventListener('pointercancel', finishPointerDrag);

// Native mouse-wheel zoom + double-click reset (replaces bottom - 100% + clutter)
canvas.addEventListener(
  'wheel',
  (ev) => {
    ev.preventDefault();
    const factor = ev.deltaY < 0 ? 1.08 : 1 / 1.08;
    zoom = Math.max(0.55, Math.min(2.4, Number((zoom * factor).toFixed(3))));
    needsRedraw = true;
  },
  { passive: false },
);

canvas.addEventListener('dblclick', () => {
  if (zoom !== 1.0) {
    zoom = 1.0;
    needsRedraw = true;
  }
});

// ---------------------------------------------------------------------------
// Wire Top Bar, Minimal Stage Controls & On-Stage AI Proposal Actions
// ---------------------------------------------------------------------------

function toggleDrawerTab(tab: ReviewTab): void {
  activeTab = activeTab === tab ? null : tab;
  needsRedraw = true;
  updateChrome();
  renderDrawer();
}

navAi.addEventListener('click', () => toggleDrawerTab('ai'));
navCode.addEventListener('click', () => toggleDrawerTab('code'));
navTree.addEventListener('click', () => toggleDrawerTab('tree'));

btnCloseDrawer.addEventListener('click', () => {
  activeTab = null;
  needsRedraw = true;
  updateChrome();
});

btnStageMerge.addEventListener('click', () => {
  controller.checkMergeProposal();
  syncFeedbackIfChanged();
  needsRedraw = true;
  updateChrome();
  renderDrawer();
});

btnStageDiscard.addEventListener('click', () => {
  controller.discardProposal();
  syncFeedbackIfChanged();
  needsRedraw = true;
  updateChrome();
  renderDrawer();
});

btnGuides.addEventListener('click', () => {
  showVisualGuides = !showVisualGuides;
  needsRedraw = true;
  updateChrome();
});

btnPlay.addEventListener('click', () => {
  playing = !playing;
  updateChrome();
});

assetSelect.addEventListener('change', () => {
  selectStageAsset(assetSelect.value as StageAssetId);
});

btnReset.addEventListener('click', () => {
  controller.resetCurrentAsset();
  lastNotifiedText = controller.lastFeedback.message;
  zoom = 1.0;
  needsRedraw = true;
  updateChrome();
  renderDrawer();
});

capBuilderBtn.addEventListener('click', () => {
  controller.setCapability('builder');
  needsRedraw = true;
  updateChrome();
  if (activeTab === 'tree') renderDrawer();
});

capDriverBtn.addEventListener('click', () => {
  controller.setCapability('driver');
  needsRedraw = true;
  updateChrome();
  if (activeTab === 'tree') renderDrawer();
});

window.addEventListener('resize', () => {
  needsRedraw = true;
});

// ---------------------------------------------------------------------------
// Main Animation Loop (Zero Idle Redraw when Paused)
// ---------------------------------------------------------------------------

function tick(): void {
  if (playing && controller.descriptor.autoAnimate) {
    animTick += 1;
    needsRedraw = true;
  }
  if (needsRedraw) {
    needsRedraw = false;
    drawFrame();
  }
  requestAnimationFrame(tick);
}

// Initial bootstrap (drawer starts collapsed — stage owns 100% viewport)
updateChrome();
drawFrame();
requestAnimationFrame(tick);
