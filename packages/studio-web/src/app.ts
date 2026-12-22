// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * mo2d v9.1 Production Interactive Studio Web Entry Point (Unified & Declarative).
 *
 * Renders all 5 Flagship High-Density Showcases (`FLAGSHIP_ASSETS`) and all 8 normative
 * RFC-003 `@std/*` Starters (`STD_ASSETS`) through a single data-driven `UnifiedAssetDescriptor`
 * contract and `StageControllerV9` state machine — zero per-asset `switch(id)` branches.
 */

import {
  FLAGSHIP_ASSETS,
  formatMultiverseSummary,
  isVertexHumanProtected,
  sphereToDualSelectors,
  StageControllerV9,
  STD_ASSETS,
  V9_WARP_TILE_COMPUTE_WGSL,
  type AiProposalKind,
  type BlendMode,
  type CpuGpuParityProbeResult,
  type EvaluatedComplex,
  type EvaluatedShowcaseStageView,
  type InteractiveLensHandle,
  type LiveReadoutKind,
  type StageActionSpec,
  type StageAssetId,
} from '../../mo2d-ts/src/index.ts';
import {
  canvasToWorldMilli,
  compositeLighting2DPass,
  drawSceneTreeProduction,
  worldMilliToCanvas,
} from './stage_renderer.ts';

type DrawerTab = 'showcase' | 'cocreate' | 'ports' | 'docs';

interface DocEntry {
  readonly path: string;
  readonly title: string;
  readonly lang?: string;
}

const controller = new StageControllerV9('showcase/crimson_gallery');

// DOM Elements
const canvas = document.getElementById('stage') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const feedbackBar = document.getElementById('feedback-bar') as HTMLDivElement;
const assetSelect = document.getElementById('asset-select') as HTMLSelectElement;
const btnQuickAction = document.getElementById('btn-quick-action') as HTMLButtonElement;
const btnReset = document.getElementById('btn-reset') as HTMLButtonElement;
const btnPlay = document.getElementById('btn-play') as HTMLButtonElement;
const btnGuides = document.getElementById('btn-guides') as HTMLButtonElement;
const capBuilderBtn = document.getElementById('cap-builder') as HTMLButtonElement;
const capDriverBtn = document.getElementById('cap-driver') as HTMLButtonElement;
const btnZoomIn = document.getElementById('btn-zoom-in') as HTMLButtonElement;
const btnZoomOut = document.getElementById('btn-zoom-out') as HTMLButtonElement;
const zoomReadout = document.getElementById('zoom-readout') as HTMLSpanElement;
const navShowcase = document.getElementById('nav-showcase') as HTMLButtonElement;
const navCoCreate = document.getElementById('nav-cocreate') as HTMLButtonElement;
const navPorts = document.getElementById('nav-ports') as HTMLButtonElement;
const navDocs = document.getElementById('nav-docs') as HTMLButtonElement;
const drawerEl = document.getElementById('studio-drawer') as HTMLElement;
const drawerTitle = document.getElementById('drawer-title') as HTMLHeadingElement;
const drawerBody = document.getElementById('drawer-body') as HTMLDivElement;
const btnCloseDrawer = document.getElementById('btn-close-drawer') as HTMLButtonElement;

// UI State
let showVisualGuides = controller.descriptor.defaultShowGuides;
let activeTab: DrawerTab | null = 'showcase';
let playing = controller.descriptor.autoAnimate;
let zoom = 1.0;
let animTick = 0;
let needsRedraw = true;
let lastEvalMs = 0;
let lastParityProbe: CpuGpuParityProbeResult | null = null;
let showWgslSource = false;

let lastRenderedView: EvaluatedShowcaseStageView | null = null;
let lastRenderedEvalC: EvaluatedComplex | null = null;
let lastFeedbackText = '';
let lastFeedbackKind = '';

// Drag interaction state
let dragMode: 'none' | 'vertex' | 'lens' = 'none';
let activeLensHandle: InteractiveLensHandle | null = null;
let lastPointerWorld: [number, number] = [0, 0];

// Docs state (defaults to Chinese Core Highlights overview)
let docsIndex: DocEntry[] = [];
let selectedDocPath = 'overview.zh-CN.md';
let selectedDocContent = '正在加载文档...';
let docsLoaded = false;

// Populate unified Flagship + Collapsible @std/* dropdown
function populateAssetSelect(): void {
  assetSelect.innerHTML = '';

  const flagshipGroup = document.createElement('optgroup');
  flagshipGroup.label = '旗舰综合示例 (01–05)';
  for (const desc of FLAGSHIP_ASSETS) {
    const opt = document.createElement('option');
    opt.value = desc.id;
    opt.textContent = `${desc.index}. ${desc.shortTitle}`;
    if (desc.id === controller.currentAssetId) opt.selected = true;
    flagshipGroup.appendChild(opt);
  }
  assetSelect.appendChild(flagshipGroup);

  const stdGroup = document.createElement('optgroup');
  stdGroup.label = '基础原件库 · RFC-003 (@std/*)';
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
  const pxPerUnit = Math.min(cssW, cssH) * 0.34 * zoom;
  return { cssW, cssH, pxPerUnit };
}

function updateFeedback(): void {
  const msg = controller.lastFeedback.message;
  const kind = controller.lastFeedback.kind;
  if (msg === lastFeedbackText && kind === lastFeedbackKind) return;
  lastFeedbackText = msg;
  lastFeedbackKind = kind;
  feedbackBar.textContent = msg;
  feedbackBar.dataset.kind = kind;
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

// ---------------------------------------------------------------------------
// Declarative Action Execution & UI Resolution (Zero Per-ID Switches)
// ---------------------------------------------------------------------------

function toneToClass(tone?: StageActionSpec['tone']): string {
  switch (tone) {
    case 'accent':
      return 'btn-accent-outline';
    case 'amber':
      return 'btn-amber-outline';
    case 'emerald':
      return 'btn-emerald-outline';
    case 'danger':
      return 'btn-danger-outline';
    default:
      return '';
  }
}

function resolveActionUi(spec: StageActionSpec): {
  text: string;
  toneClass: string;
  disabled: boolean;
} {
  let text = spec.label;
  let toneClass = toneToClass(spec.tone);
  let disabled = false;

  switch (spec.kind) {
    case 'toggle_guides':
      text = showVisualGuides ? (spec.altLabel ?? '隐藏辅助线') : spec.label;
      break;
    case 'pause_sculpt':
      text = playing ? spec.label : (spec.altLabel ?? '继续播放');
      toneClass = playing ? 'btn-amber-outline' : 'btn-emerald-outline';
      break;
    case 'upgrade_v2':
      text = controller.upgradedV2 ? (spec.altLabel ?? '已升级 v2') : spec.label;
      disabled = controller.upgradedV2;
      break;
    case 'toggle_wgsl_source':
      text = showWgslSource ? (spec.altLabel ?? '收起 WGSL 源码') : spec.label;
      break;
    default:
      break;
  }

  return { text, toneClass, disabled };
}

function executeStageAction(spec: StageActionSpec): void {
  switch (spec.kind) {
    case 'toggle_guides':
      showVisualGuides = !showVisualGuides;
      break;

    case 'split_edge':
      controller.setCapability('builder');
      controller.splitEdge();
      showVisualGuides = true;
      break;

    case 'reset_view':
      controller.drivePort(1, 0);
      controller.drivePort(2, 0);
      break;

    case 'cycle_mood': {
      const pid = spec.portId ?? 5;
      const count = spec.portCount ?? 3;
      const nextVal = ((controller.world.portValues[pid] ?? 0) + 1) % count;
      controller.drivePort(pid, nextVal);
      break;
    }

    case 'pause_sculpt':
      if (playing) {
        playing = false;
        controller.setCapability('builder');
        showVisualGuides = true;
        controller.lastFeedback = {
          kind: 'info',
          message: '已暂停舞蹈并进入 Builder 精修：直接拖拽衣袖或舞裙顶点修改当前帧剪影。',
        };
      } else {
        playing = true;
        controller.lastFeedback = {
          kind: 'ok',
          message: '恢复播放：你刚手修的矢量轮廓已实时继承到后续所有舞步。',
        };
      }
      break;

    case 'open_cocreate':
      activeTab = 'cocreate';
      break;

    case 'fork_ai_safe':
      controller.forkAiProposal('sculpt_safe');
      break;

    case 'fork_ai_protected':
      controller.forkAiProposal('touch_protected');
      break;

    case 'upgrade_v2':
      controller.upgradeAssetToV2();
      break;

    case 'test_driver_guard': {
      controller.setCapability('driver');
      const v0 = controller.world.complex.vertices[0]?.id ?? 1;
      controller.beginVertexDrag(v0);
      controller.stepVertexDrag(40, -25);
      controller.endVertexDrag();
      break;
    }

    case 'test_dag_cycle':
      controller.testWarpDagCycleRejection();
      break;

    case 'run_wgsl_parity':
      lastParityProbe = controller.runCpuGpuParityProbe(animTick);
      break;

    case 'toggle_wgsl_source':
      showWgslSource = !showWgslSource;
      break;
  }

  needsRedraw = true;
  updateChrome();
  renderDrawer();
}

function syncQuickActionButton(): void {
  const quick = controller.descriptor.quickAction;
  if (!quick) {
    btnQuickAction.style.display = 'none';
    return;
  }
  btnQuickAction.style.display = '';
  const ui = resolveActionUi(quick);
  btnQuickAction.textContent = ui.text;
  btnQuickAction.disabled = ui.disabled;
  btnQuickAction.className = `btn-subtle ${ui.toneClass || 'btn-accent-outline'}`.trim();
}

function updateChrome(): void {
  navShowcase.classList.toggle('active', activeTab === 'showcase');
  navCoCreate.classList.toggle('active', activeTab === 'cocreate');
  navPorts.classList.toggle('active', activeTab === 'ports');
  navDocs.classList.toggle('active', activeTab === 'docs');

  btnGuides.classList.toggle('active', showVisualGuides);
  capBuilderBtn.classList.toggle('active', controller.capability === 'builder');
  capDriverBtn.classList.toggle('active', controller.capability === 'driver');
  btnPlay.textContent = playing ? '暂停' : '播放';
  zoomReadout.textContent = `${Math.round(zoom * 100)}%`;

  if (assetSelect.value !== controller.currentAssetId) {
    assetSelect.value = controller.currentAssetId;
  }
  syncQuickActionButton();

  if (activeTab === null) {
    drawerEl.classList.add('hidden');
  } else {
    drawerEl.classList.remove('hidden');
    drawerTitle.textContent =
      activeTab === 'showcase'
        ? '旗舰示例'
        : activeTab === 'cocreate'
          ? '共创工作台'
          : activeTab === 'ports'
            ? '端口与场景'
            : '技术文档';
  }
  updateFeedback();
}

function selectStageAsset(id: StageAssetId): void {
  controller.selectAsset(id);
  lastParityProbe = null;
  showWgslSource = false;
  const desc = controller.descriptor;
  playing = desc.autoAnimate;
  showVisualGuides = desc.defaultShowGuides;
  animTick = 0;
  needsRedraw = true;
  updateChrome();
  renderDrawer();
}

function renderDrawer(): void {
  if (activeTab === null) return;
  drawerBody.innerHTML = '';

  if (activeTab === 'showcase') {
    renderShowcasePanel();
  } else if (activeTab === 'cocreate') {
    renderCoCreatePanel();
  } else if (activeTab === 'ports') {
    renderPortsAndScenePanel();
  } else {
    renderDocsPanel();
  }
}

// ---------------------------------------------------------------------------
// Shared Port Controls Renderer (Declarative from Descriptor + PublicPorts)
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
          <span class="port-value">Fin(${port.domain.count})</span>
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
        refreshLiveReadoutInPlace();
      });
    }
    container.appendChild(row);
  }
}

// ---------------------------------------------------------------------------
// Declarative Live Readout Panel (Driven by `desc.liveReadout`)
// ---------------------------------------------------------------------------

function formatDualSelectorText(): string {
  const pv = controller.world.portValues;
  const dual = sphereToDualSelectors(pv[1] ?? 240, pv[2] ?? -90, 1000, 1000);
  const qNames = ['UL 左上', 'UR 右上', 'DL 左下', 'DR 右下'];
  return (
    `双帧选择器 180° 球面融合 (v9.1 · 零代理废骨)\n` +
    `H(L↔R): f=${dual.frameH} · w=${dual.weightH}/1000 (cos φ 极点收敛)\n` +
    `V(D↔U): f=${dual.frameV} · w=${dual.weightV}/1000 · 45°修正: wC=${dual.weightCorr}/1000 (${qNames[dual.quadrant]})`
  );
}

function formatWarpFormulaText(): string | null {
  const wf = lastRenderedView?.warpFormula;
  if (!wf) return null;
  return (
    `${wf.dagEdgeSummary}\n` +
    `arcLen(A) = ${wf.masterArcLength} · curvature(A) = ${wf.masterCurvature}\n` +
    `→ rho(B) = ${wf.drivenThicknessRho} · fanAngle(B) = ${wf.drivenFanAngleDeg}° · hue(C) = ${wf.drivenHueShiftDeg}°`
  );
}

function refreshLiveReadoutInPlace(): void {
  const kind = controller.descriptor.liveReadout;
  if (kind === 'dual_selector') {
    const dualEl = drawerBody.querySelector('#dual-selector-readout');
    if (dualEl) dualEl.textContent = formatDualSelectorText();
    const mvEl = drawerBody.querySelector('#multiverse-readout');
    if (mvEl) {
      const txt = formatMultiverseSummary(controller.world);
      if (txt) mvEl.textContent = txt;
    }
  } else if (kind === 'multiverse_timelines' || kind === 'none') {
    const mvEl = drawerBody.querySelector('#multiverse-readout');
    if (mvEl) {
      const txt = formatMultiverseSummary(controller.world);
      if (txt) mvEl.textContent = txt;
    }
  } else if (kind === 'warp_dag_and_parity') {
    const wfEl = drawerBody.querySelector('#warp-formula-readout');
    const txt = formatWarpFormulaText();
    if (wfEl && txt) wfEl.textContent = txt;
    const msEl = drawerBody.querySelector('#eval-ms-readout');
    if (msEl) msEl.textContent = `${lastEvalMs.toFixed(2)} ms`;
  }
}

function renderLiveReadout(kind: LiveReadoutKind, container: HTMLElement): void {
  switch (kind) {
    case 'lighting_boundary': {
      const d = controller.getDigest();
      const stats = document.createElement('div');
      stats.className = 'kv-grid';
      stats.innerHTML = `
        <div class="kv-cell"><span class="kv-label">拓扑顶点</span><span class="kv-val">${d.vertexCount}</span></div>
        <div class="kv-cell"><span class="kv-label">有理曲线边</span><span class="kv-val">${d.edgeCount}</span></div>
        <div class="kv-cell"><span class="kv-label">共边闭合面</span><span class="kv-val">${d.faceCount}</span></div>
      `;
      container.appendChild(stats);

      const note = document.createElement('p');
      note.className = 'section-meta';
      note.style.marginTop = '8px';
      note.textContent = '口径说明：2D 解析边表光追软阴影 + 2.5D 法线穹顶受光（非三维体积网格路径追踪）。';
      container.appendChild(note);
      break;
    }

    case 'dual_selector': {
      const box = document.createElement('pre');
      box.className = 'code-pre';
      box.id = 'dual-selector-readout';
      box.textContent = formatDualSelectorText();
      container.appendChild(box);
      appendMultiverseSummaryBox(container);
      break;
    }

    case 'multiverse_timelines': {
      appendMultiverseSummaryBox(container);
      break;
    }

    case 'cocreate_proposal': {
      const prop = controller.getActiveProposal();
      if (prop) {
        const box = document.createElement('div');
        box.className = 'proposal-box';
        box.innerHTML = `
          <div><strong>MVCC 隔离分支 #${prop.branchId}</strong> · ${escapeHtml(prop.label)}</div>
          <div class="proposal-meta">目标顶点 v${prop.targetVertex} · 预期 topoEpoch ${prop.expectedEpoch} · ${
            prop.previewResult.kind === 'ok'
              ? '主画布零污染（青色虚线预览）'
              : `冲突拦截: ${prop.previewResult.kind}`
          }</div>
          <div class="btn-row">
            <button type="button" class="btn-subtle btn-emerald-outline" id="btn-inline-merge">检查并合入分支</button>
            <button type="button" class="btn-subtle" id="btn-inline-discard">丢弃分支</button>
          </div>
        `;
        box.querySelector('#btn-inline-merge')?.addEventListener('click', () => {
          controller.checkMergeProposal();
          needsRedraw = true;
          updateChrome();
          renderDrawer();
        });
        box.querySelector('#btn-inline-discard')?.addEventListener('click', () => {
          controller.discardProposal();
          needsRedraw = true;
          updateChrome();
          renderDrawer();
        });
        container.appendChild(box);
      }
      break;
    }

    case 'warp_dag_and_parity': {
      const d = controller.getDigest();
      const statsHtml = document.createElement('div');
      statsHtml.className = 'kv-grid';
      statsHtml.innerHTML = `
        <div class="kv-cell"><span class="kv-label">求值耗时</span><span class="kv-val" id="eval-ms-readout">${lastEvalMs.toFixed(2)} ms</span></div>
        <div class="kv-cell"><span class="kv-label">有理曲线边</span><span class="kv-val">${d.edgeCount}</span></div>
        <div class="kv-cell"><span class="kv-label">拓扑顶点</span><span class="kv-val">${d.vertexCount}</span></div>
      `;
      container.appendChild(statsHtml);

      const wfTxt = formatWarpFormulaText();
      const wfBox = document.createElement('pre');
      wfBox.className = 'code-pre';
      wfBox.id = 'warp-formula-readout';
      wfBox.style.marginTop = '8px';
      wfBox.textContent = wfTxt ?? 'CurveA(1) → FeathersB(2) → HaloC(3) · 等待首帧求值';
      container.appendChild(wfBox);

      if (lastParityProbe) {
        const p = lastParityProbe;
        const pct = (p.parity.rateWithinTol * 100).toFixed(2);
        const pre = document.createElement('pre');
        pre.className = 'code-pre';
        pre.style.marginTop = '8px';
        pre.textContent =
          `同构探测 (${p.probeWidth}×${p.probeHeight}): 像素一致率 ${pct}% (最大差 ${p.parity.worst} LSB)\n` +
          `16B 对齐 GPU 缓冲: 总计 ${p.totalGpuBytes.toLocaleString()} B (Edges ${p.edgeBytes} B · Faces ${p.faceBytes} B)\n` +
          `注：浏览器舞台采用同构 Canvas2D 预览；原生高性能管线见 crates/mo2d-gpu/ (wgpu)。`;
        container.appendChild(pre);
      }

      if (showWgslSource) {
        const wgslPre = document.createElement('pre');
        wgslPre.className = 'code-pre';
        wgslPre.style.marginTop = '8px';
        wgslPre.textContent =
          V9_WARP_TILE_COMPUTE_WGSL.slice(0, 1450) + '\n// ... (crates/mo2d-gpu/ 同构 WGSL)';
        container.appendChild(wgslPre);
      }
      break;
    }

    case 'none': {
      appendMultiverseSummaryBox(container);
      break;
    }
  }
}

function appendMultiverseSummaryBox(container: HTMLElement): void {
  const summary = formatMultiverseSummary(controller.world);
  if (!summary) return;
  const pre = document.createElement('pre');
  pre.className = 'code-pre';
  pre.id = 'multiverse-readout';
  pre.style.marginTop = '8px';
  pre.textContent = summary;
  container.appendChild(pre);
}

// ---------------------------------------------------------------------------
// Tab 1: Unified Flagship 5-Showcase Gallery + Collapsible @std/* Library
// ---------------------------------------------------------------------------

function renderShowcasePanel(): void {
  const desc = controller.descriptor;
  const headingText =
    desc.category === 'flagship' ? `${desc.index}. ${desc.title}` : desc.title;

  // 1. Active Asset Header, Declarative Actions, Live Readout & Public Ports
  const activeSec = document.createElement('div');
  activeSec.className = 'panel-section';
  activeSec.innerHTML = `
    <div class="section-head">
      <h3 class="section-title">${escapeHtml(headingText)}</h3>
    </div>
    <p class="section-meta">${escapeHtml(desc.axiomProof)}</p>
    <p class="section-hint">${escapeHtml(desc.guideHint)}</p>
    <div class="btn-row" id="showcase-actions"></div>
    <div id="showcase-live-extra"></div>
    <div class="port-list" id="showcase-ports"></div>
  `;

  const actionsEl = activeSec.querySelector('#showcase-actions') as HTMLDivElement;
  for (const act of desc.actions) {
    const ui = resolveActionUi(act);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `btn-subtle ${ui.toneClass}`.trim();
    btn.textContent = ui.text;
    btn.disabled = ui.disabled;
    btn.addEventListener('click', () => executeStageAction(act));
    actionsEl.appendChild(btn);
  }

  renderLiveReadout(desc.liveReadout, activeSec.querySelector('#showcase-live-extra') as HTMLDivElement);
  appendPortControls(activeSec.querySelector('#showcase-ports') as HTMLDivElement);
  drawerBody.appendChild(activeSec);

  // 2. Five Flagship High-Density Showcases (Editorial Numbered List)
  const listSec = document.createElement('div');
  listSec.className = 'panel-section';
  listSec.innerHTML = `
    <div class="section-head">
      <h3 class="section-title">5 大旗舰综合示例</h3>
      <span class="section-meta">${FLAGSHIP_ASSETS.length} 场景</span>
    </div>
    <div class="showcase-list" id="showcase-list"></div>
  `;
  const listEl = listSec.querySelector('#showcase-list') as HTMLDivElement;
  for (const sc of FLAGSHIP_ASSETS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `showcase-item${sc.id === desc.id ? ' active' : ''}`;
    btn.innerHTML = `
      <span class="showcase-item-head">
        <span class="showcase-idx">${sc.index}.</span>
        <span>${escapeHtml(sc.title)}</span>
      </span>
      <span class="showcase-sub">${escapeHtml(sc.subtitle)}</span>
    `;
    btn.addEventListener('click', () => selectStageAsset(sc.id as StageAssetId));
    listEl.appendChild(btn);
  }
  drawerBody.appendChild(listSec);

  // 3. Collapsible Underlying RFC-003 @std/* Normative Starters
  const stdSec = document.createElement('div');
  stdSec.className = 'panel-section';
  const details = document.createElement('details');
  details.className = 'std-details';
  if (desc.category === 'std') details.open = true;
  details.innerHTML = `
    <summary class="std-summary">
      <span class="section-title">基础原件库 · RFC-003</span>
      <span class="section-meta">${STD_ASSETS.length} 项 @std/*</span>
    </summary>
    <div class="std-grid" id="std-grid"></div>
  `;
  const stdGrid = details.querySelector('#std-grid') as HTMLDivElement;
  for (const m of STD_ASSETS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `std-btn${m.id === desc.id ? ' active' : ''}`;
    btn.textContent = m.shortTitle;
    btn.title = `${m.id} — ${m.subtitle}`;
    btn.addEventListener('click', () => selectStageAsset(m.id as StageAssetId));
    stdGrid.appendChild(btn);
  }
  stdSec.appendChild(details);
  drawerBody.appendChild(stdSec);
}

// ---------------------------------------------------------------------------
// Tab 2: Co-Create (RFC-004 Digest, MVCC Branches, SemanticDiff Stream)
// ---------------------------------------------------------------------------

function renderCoCreatePanel(): void {
  const digest = controller.getDigest();
  const proposal = controller.getActiveProposal();

  const digestSec = document.createElement('div');
  digestSec.className = 'panel-section';
  digestSec.innerHTML = `
    <div class="section-head">
      <h3 class="section-title">RFC-004 拓扑摘要</h3>
      <button type="button" class="btn-subtle" id="btn-copy-digest">复制 JSON</button>
    </div>
    <div class="kv-grid">
      <div class="kv-cell"><span class="kv-label">顶点</span><span class="kv-val">${digest.vertexCount}</span></div>
      <div class="kv-cell"><span class="kv-label">曲线边</span><span class="kv-val">${digest.edgeCount}</span></div>
      <div class="kv-cell"><span class="kv-label">闭合面</span><span class="kv-val">${digest.faceCount}</span></div>
      <div class="kv-cell"><span class="kv-label">共享共边</span><span class="kv-val">${digest.sharedEdges.length}</span></div>
      <div class="kv-cell"><span class="kv-label">人类锁定</span><span class="kv-val">${digest.humanProtectedVertices.length}</span></div>
      <div class="kv-cell"><span class="kv-label">公开端口</span><span class="kv-val">${digest.publicPorts.length}</span></div>
    </div>
    <pre class="code-pre">${escapeHtml(JSON.stringify(digest, null, 2))}</pre>
  `;
  drawerBody.appendChild(digestSec);

  digestSec.querySelector('#btn-copy-digest')?.addEventListener('click', () => {
    void copyToClipboard(JSON.stringify(digest, null, 2), '已复制 RFC-004 紧凑拓扑摘要 JSON。');
  });

  const branchSec = document.createElement('div');
  branchSec.className = 'panel-section';
  branchSec.innerHTML = `
    <div class="section-head">
      <h3 class="section-title">MVCC 隔离候选分支</h3>
    </div>
    <p class="section-hint">
      在隔离分支中预览 AI 提案，对主画布零污染；合入时强制校验 human_protected_safety 与逐实体 topoEpoch。
    </p>
    <div class="btn-row">
      <button type="button" class="btn-subtle btn-accent-outline" data-prop="sculpt_safe">AI 安全润色</button>
      <button type="button" class="btn-subtle btn-danger-outline" data-prop="touch_protected">AI 触碰锁定点</button>
      <button type="button" class="btn-subtle" data-prop="refine_seam">AI 精修共边</button>
    </div>
  `;

  if (proposal) {
    const statusLabel =
      proposal.previewResult.kind === 'ok'
        ? '零污染预览就绪（画布青色虚线）'
        : `检测到冲突: ${proposal.previewResult.kind}`;
    const box = document.createElement('div');
    box.className = 'proposal-box';
    box.innerHTML = `
      <div><strong>分支 #${proposal.branchId}</strong> · ${escapeHtml(proposal.label)}</div>
      <div class="proposal-meta">target v${proposal.targetVertex} · expected topoEpoch ${proposal.expectedEpoch} · ${escapeHtml(statusLabel)}</div>
      <div class="btn-row">
        <button type="button" class="btn-subtle btn-emerald-outline" id="btn-merge-branch">检查并合入</button>
        <button type="button" class="btn-subtle" id="btn-discard-branch">丢弃</button>
      </div>
    `;
    branchSec.appendChild(box);
  }
  drawerBody.appendChild(branchSec);

  branchSec.querySelectorAll<HTMLButtonElement>('[data-prop]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const kind = btn.dataset.prop as AiProposalKind;
      controller.forkAiProposal(kind);
      needsRedraw = true;
      updateChrome();
      renderDrawer();
    });
  });

  branchSec.querySelector('#btn-merge-branch')?.addEventListener('click', () => {
    controller.checkMergeProposal();
    needsRedraw = true;
    updateChrome();
    renderDrawer();
  });

  branchSec.querySelector('#btn-discard-branch')?.addEventListener('click', () => {
    controller.discardProposal();
    needsRedraw = true;
    updateChrome();
    renderDrawer();
  });

  const diffSec = document.createElement('div');
  diffSec.className = 'panel-section';
  const itemsHtml =
    controller.semanticDiffLog.length > 0
      ? controller.semanticDiffLog
          .map((rec) => `<div class="diff-item">#${rec.seq} ${escapeHtml(rec.summary)}</div>`)
          .join('')
      : '<p class="section-hint">在 Builder 模式下拖拽任意顶点，即可自动折叠为无损 SemanticDiff 并锁定保护。</p>';
  diffSec.innerHTML = `
    <div class="section-head">
      <h3 class="section-title">无损 SemanticDiff 流</h3>
    </div>
    <div class="diff-list">${itemsHtml}</div>
  `;
  drawerBody.appendChild(diffSec);
}

// ---------------------------------------------------------------------------
// Tab 3: Ports, SceneTree & .mo2d/v9.0 Export
// ---------------------------------------------------------------------------

function renderPortsAndScenePanel(): void {
  const world = controller.world;
  const isDriver = controller.capability === 'driver';

  const portsSec = document.createElement('div');
  portsSec.className = 'panel-section';
  portsSec.innerHTML = `
    <div class="section-head">
      <h3 class="section-title">PublicInterface 公开端口</h3>
      <span class="section-meta">${world.publicPorts.length} 端口</span>
    </div>
    <div class="port-list" id="port-list"></div>
  `;
  appendPortControls(portsSec.querySelector('#port-list') as HTMLDivElement);
  appendMultiverseSummaryBox(portsSec);
  drawerBody.appendChild(portsSec);

  const topoSec = document.createElement('div');
  topoSec.className = 'panel-section';
  const selVid = controller.selectedVertexId ?? world.complex.vertices[0]?.id ?? 1;
  const isLocked = isVertexHumanProtected(world, selVid);
  topoSec.innerHTML = `
    <div class="section-head">
      <h3 class="section-title">拓扑与 SceneTree 合成树</h3>
    </div>
    <p class="section-hint">${
      isDriver
        ? '当前为 Driver（开车）模式：私有几何顶点与 SceneTree 编辑已由内核权限拦截。'
        : 'Builder 模式：可直接拖拽画布顶点、Shift+点击曲线边进行精确有理细分，或调整四态混合模式。'
    }</p>
    <div class="btn-row">
      <button type="button" class="btn-subtle" id="btn-toggle-lock">${
        isLocked ? `解锁 v${selVid}` : `锁定保护 v${selVid}`
      }</button>
      <button type="button" class="btn-subtle btn-accent-outline" id="btn-split-edge">切分曲线边</button>
    </div>
    <div class="scene-list" id="scene-list"></div>
  `;

  const sceneList = topoSec.querySelector('#scene-list') as HTMLDivElement;
  for (const node of world.scene.children) {
    const label =
      node.payload.kind === 'faces'
        ? `Faces (${node.payload.faceIds.length})`
        : node.payload.kind === 'edges'
          ? `Strokes (${node.payload.edgeIds.length})`
          : node.payload.kind === 'matterVisual'
            ? `Matter #${node.payload.matterId}`
            : `Node #${node.id}`;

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
      needsRedraw = true;
      updateFeedback();
    });
    blendSel.addEventListener('change', () => {
      const res = controller.setSceneNodeBlend(node.id, blendSel.value as BlendMode);
      if (res.kind !== 'ok') blendSel.value = node.blend;
      needsRedraw = true;
      updateFeedback();
    });
    clipSel.addEventListener('change', () => {
      const fid = clipSel.value === '' ? null : Number(clipSel.value);
      const res = controller.setSceneNodeClip(node.id, fid);
      if (res.kind !== 'ok') clipSel.value = node.clipFace === null ? '' : String(node.clipFace);
      needsRedraw = true;
      updateFeedback();
    });
    sceneList.appendChild(row);
  }
  drawerBody.appendChild(topoSec);

  topoSec.querySelector('#btn-toggle-lock')?.addEventListener('click', () => {
    controller.toggleProtectVertex(selVid);
    needsRedraw = true;
    updateChrome();
    renderDrawer();
  });

  topoSec.querySelector('#btn-split-edge')?.addEventListener('click', () => {
    controller.splitEdge();
    needsRedraw = true;
    updateChrome();
    renderDrawer();
  });

  const expSec = document.createElement('div');
  expSec.className = 'panel-section';
  expSec.innerHTML = `
    <div class="section-head">
      <h3 class="section-title">规范 .mo2d/v9.0 序列化</h3>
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
    controller.lastFeedback = { kind: 'ok', message: `已下载 ${a.download}。` };
    updateFeedback();
  });
}

// ---------------------------------------------------------------------------
// Tab 4: Live OKF Documentation Browser
// ---------------------------------------------------------------------------

function renderDocsPanel(): void {
  const sec = document.createElement('div');
  sec.className = 'panel-section';
  const selectHtml = docsIndex
    .map(
      (d) =>
        `<option value="${escapeHtml(d.path)}"${d.path === selectedDocPath ? ' selected' : ''}>${escapeHtml(d.path)}</option>`,
    )
    .join('');
  sec.innerHTML = `
    <div class="section-head">
      <h3 class="section-title">OKF 双语技术文档</h3>
    </div>
    <select class="select-input" id="doc-select" style="width:100%;max-width:none">${selectHtml || '<option>overview.zh-CN.md</option>'}</select>
    <div class="doc-content" id="doc-content">${escapeHtml(selectedDocContent)}</div>
  `;
  drawerBody.appendChild(sec);

  const sel = sec.querySelector('#doc-select') as HTMLSelectElement;
  sel.addEventListener('change', () => {
    selectedDocPath = sel.value;
    void loadDocContent(selectedDocPath);
  });

  if (!docsLoaded) {
    void initDocs();
  }
}

let staticDocsMode = false;

async function initDocs(): Promise<void> {
  docsLoaded = true;
  try {
    const res = await fetch('/api/docs');
    const ct = res.headers.get('content-type') ?? '';
    if (res.ok && ct.includes('application/json')) {
      const data = (await res.json()) as { docs?: DocEntry[] };
      docsIndex = data.docs ?? [];
      staticDocsMode = false;
      await loadDocContent(selectedDocPath);
      return;
    }
  } catch {
    // Fall back to static GitHub Pages docs index
  }

  try {
    const res = await fetch('./docs-index.json');
    if (res.ok) {
      const data = (await res.json()) as { docs?: DocEntry[] };
      docsIndex = data.docs ?? [];
      staticDocsMode = true;
    }
  } catch {
    docsIndex = [{ path: 'overview.zh-CN.md', title: '产品全景与核心亮点' }];
    staticDocsMode = true;
  }
  await loadDocContent(selectedDocPath);
}

async function loadDocContent(path: string): Promise<void> {
  selectedDocContent = '正在加载...';
  if (activeTab === 'docs') renderDrawer();
  try {
    if (!staticDocsMode) {
      const res = await fetch(`/api/doc?path=${encodeURIComponent(path)}`);
      const ct = res.headers.get('content-type') ?? '';
      if (res.ok && ct.includes('application/json')) {
        const data = (await res.json()) as { content?: string };
        selectedDocContent = data.content ?? '';
        if (activeTab === 'docs') renderDrawer();
        return;
      }
      staticDocsMode = true;
    }

    const safeStaticPath = path
      .split('/')
      .map((seg) => encodeURIComponent(seg))
      .join('/');
    const staticRes = await fetch(`./docs/${safeStaticPath}`);
    if (staticRes.ok) {
      selectedDocContent = await staticRes.text();
    } else {
      selectedDocContent = `无法加载 ${path}。`;
    }
  } catch {
    selectedDocContent = `网络错误：无法读取 ${path}。`;
  }
  if (activeTab === 'docs') renderDrawer();
}

async function copyToClipboard(text: string, okMsg: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    controller.lastFeedback = { kind: 'ok', message: okMsg };
  } catch {
    controller.lastFeedback = { kind: 'info', message: '当前环境不支持剪贴板写入。' };
  }
  updateFeedback();
}

function escapeHtml(str: string): string {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

// ---------------------------------------------------------------------------
// Production Canvas Frame Pipeline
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
    ctx.strokeStyle = '#0b101a';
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

  const t0 = performance.now();
  const frame = controller.evaluateInteractiveFrame(cssW, cssH, pxPerUnit, animTick);
  lastEvalMs = performance.now() - t0;
  lastRenderedView = frame.view;
  lastRenderedEvalC = frame.evalC;

  const desc = controller.descriptor;

  // Adaptive MVC harmonic grid precision for high-density multi-face illustrations
  const faceCount = frame.evalC.faces.length;
  const mvcGridRes = dragMode !== 'none' ? 12 : faceCount > 24 ? 14 : faceCount > 14 ? 16 : 22;

  ctx.save();
  ctx.scale(dpr, dpr);

  // Studio obsidian radial vignette backdrop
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

  // Subtle hairline studio crosshair
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, cssH / 2);
  ctx.lineTo(cssW, cssH / 2);
  ctx.moveTo(cssW / 2, 0);
  ctx.lineTo(cssW / 2, cssH);
  ctx.stroke();

  // 0. Production SceneTree + RK4 SE(2) SVF + Bilateral MVC Diffusion + Tapered Gradient Brushes
  drawSceneTreeProduction(ctx, frame.view.renderWorld.scene, frame.evalC, frame.view, mvcGridRes, 1.0);

  // 0.5 Analytical 2D Raytraced Soft Shadows + 2.5D Normal-Dome Cel-Terminator Lighting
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

  // 1. MVCC Candidate Proposal Overlay (dashed cyan wireframe showing zero-pollution diff)
  if (frame.proposalView && frame.proposalEvalC) {
    drawComplexOverlay(frame.proposalView, frame.proposalEvalC, {
      strokeStyle: '#38bdf8',
      dashed: true,
      drawVertices: false,
    });
  }

  // 2. Visualizable 2D Matter Control Lines & Interactive LawfulLens Handles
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
      ctx.strokeStyle = '#0b101a';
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

  // 3. CurveComplex Vertex & Shared-Edge Handles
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
// Direct Canvas Pointer Interaction (Declarative Lens Drag + Builder Sculpt)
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
      updateFeedback();
    } else {
      needsRedraw = true;
      renderDrawer();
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
    const pX = controller.world.publicPorts.find((p) => p.portId === activeLensHandle!.portX);
    if (pX) {
      const mX = activeLensHandle.mapX ?? { offset: 0, scale: 1000 / 560 };
      const valX = Math.round((wx + mX.offset) * mX.scale);
      controller.drivePort(pX.portId, Math.max(pX.minVal, Math.min(pX.maxVal, valX)));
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
    refreshLiveReadoutInPlace();
    return;
  }

  if (dragMode === 'vertex') {
    const dx = Math.round(wx - lastPointerWorld[0]);
    const dy = Math.round(wy - lastPointerWorld[1]);
    if (dx !== 0 || dy !== 0) {
      lastPointerWorld = [wx, wy];
      controller.stepVertexDrag(dx, dy);
      needsRedraw = true;
      updateFeedback();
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
      updateChrome();
      renderDrawer();
    }
  }
  if (prevMode !== 'none') {
    needsRedraw = true;
  }
}

canvas.addEventListener('pointerup', finishPointerDrag);
canvas.addEventListener('pointercancel', finishPointerDrag);

// ---------------------------------------------------------------------------
// Wire Top Bar, Workspace Toolbars & Resize Controls
// ---------------------------------------------------------------------------

function toggleDrawerTab(tab: DrawerTab): void {
  activeTab = activeTab === tab ? null : tab;
  needsRedraw = true;
  updateChrome();
  renderDrawer();
}

navShowcase.addEventListener('click', () => toggleDrawerTab('showcase'));
navCoCreate.addEventListener('click', () => toggleDrawerTab('cocreate'));
navPorts.addEventListener('click', () => toggleDrawerTab('ports'));
navDocs.addEventListener('click', () => toggleDrawerTab('docs'));
btnCloseDrawer.addEventListener('click', () => {
  activeTab = null;
  needsRedraw = true;
  updateChrome();
});

btnGuides.addEventListener('click', () => {
  showVisualGuides = !showVisualGuides;
  needsRedraw = true;
  updateChrome();
  if (activeTab === 'showcase') renderDrawer();
});

btnPlay.addEventListener('click', () => {
  playing = !playing;
  updateChrome();
  if (activeTab === 'showcase') renderDrawer();
});

assetSelect.addEventListener('change', () => {
  selectStageAsset(assetSelect.value as StageAssetId);
});

btnQuickAction.addEventListener('click', () => {
  const quick = controller.descriptor.quickAction;
  if (quick) executeStageAction(quick);
});

btnReset.addEventListener('click', () => {
  controller.resetCurrentAsset();
  lastParityProbe = null;
  needsRedraw = true;
  updateChrome();
  renderDrawer();
});

capBuilderBtn.addEventListener('click', () => {
  controller.setCapability('builder');
  needsRedraw = true;
  updateChrome();
  renderDrawer();
});

capDriverBtn.addEventListener('click', () => {
  controller.setCapability('driver');
  needsRedraw = true;
  updateChrome();
  renderDrawer();
});

btnZoomIn.addEventListener('click', () => {
  zoom = Math.min(2.4, Number((zoom + 0.15).toFixed(2)));
  needsRedraw = true;
  updateChrome();
});

btnZoomOut.addEventListener('click', () => {
  zoom = Math.max(0.55, Number((zoom - 0.15).toFixed(2)));
  needsRedraw = true;
  updateChrome();
});

window.addEventListener('resize', () => {
  needsRedraw = true;
});

// ---------------------------------------------------------------------------
// Main Animation Loop (Zero Idle Redraw when Paused)
// ---------------------------------------------------------------------------

let liveUiRefreshCounter = 0;

function tick(): void {
  if (playing && controller.descriptor.autoAnimate) {
    animTick += 1;
    needsRedraw = true;
  }
  if (needsRedraw) {
    needsRedraw = false;
    drawFrame();
    liveUiRefreshCounter += 1;
    if (
      activeTab === 'showcase' &&
      liveUiRefreshCounter % 15 === 0 &&
      controller.descriptor.liveReadout === 'warp_dag_and_parity'
    ) {
      refreshLiveReadoutInPlace();
    }
  }
  requestAnimationFrame(tick);
}

// Initial studio bootstrap
updateChrome();
renderDrawer();
drawFrame();
requestAnimationFrame(tick);
