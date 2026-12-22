// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * mo2d v9.0 Production Interactive Studio Web Entry Point.
 *
 * Unifies all 8 Flagship Core-Selling-Point Showcases (`SHOWCASE_META`) and all 8 normative
 * RFC-003 `@std/*` starter assets (`STD_STARTER_META`) on top of the exact deterministic
 * `StageControllerV9` state machine:
 * - True variable-width tapered single-pass gradient brush strokes (`stage_renderer.ts`)
 * - Smooth bilateral MVC harmonic diffusion faces with zero-gap shared edges
 * - Analytical 2D raytraced soft shadows + 2.5D normal-dome cel-terminator lighting
 * - Direct canvas Builder vertex dragging (-> lossless `SemanticDiff` + `humanProtected`),
 *   Shift+Click atomic `splitEdge`, Driver 2D `LawfulLens` handles, MVCC zero-pollution
 *   candidate branches, live v1 -> v2 artwork overhaul, WarpDAG cycle guard, and live
 *   CPU <-> WGSL f32 parity probing.
 */

import {
  getShowcaseMeta,
  isShowcaseId,
  isVertexHumanProtected,
  sphereToDualSelectors,
  StageControllerV9,
  SHOWCASE_META,
  STD_STARTER_META,
  V9_WARP_TILE_COMPUTE_WGSL,
  type ActionTimelineMatter,
  type AiProposalKind,
  type BlendMode,
  type CpuGpuParityProbeResult,
  type EvaluatedComplex,
  type EvaluatedShowcaseStageView,
  type FrameSelectorMatter,
  type InteractiveLensHandle,
  type ShowcaseId,
  type StageAssetId,
  type StdStarterId,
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

const controller = new StageControllerV9('showcase/cel_portrait');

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
let showVisualGuides = true;
let activeTab: DrawerTab | null = 'showcase';
let playing = true;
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

// Docs state (defaults to Chinese Core Highlights overview!)
let docsIndex: DocEntry[] = [];
let selectedDocPath = 'overview.zh-CN.md';
let selectedDocContent = '正在加载文档...';
let docsLoaded = false;

// Populate grouped Showcase + @std/* dropdown
function populateAssetSelect(): void {
  assetSelect.innerHTML = '';

  const showcaseGroup = document.createElement('optgroup');
  showcaseGroup.label = '核心宣传点 · 旗舰示例 (01–08)';
  for (const sc of SHOWCASE_META) {
    const opt = document.createElement('option');
    opt.value = sc.id;
    opt.textContent = `${sc.index}. ${sc.shortTitle}`;
    if (sc.id === controller.currentAssetId) opt.selected = true;
    showcaseGroup.appendChild(opt);
  }
  assetSelect.appendChild(showcaseGroup);

  const stdGroup = document.createElement('optgroup');
  stdGroup.label = '底层 RFC-003 标准原件 (@std/*)';
  for (const meta of STD_STARTER_META) {
    const opt = document.createElement('option');
    opt.value = meta.id;
    opt.textContent = meta.id;
    if (meta.id === controller.currentAssetId) opt.selected = true;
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

function syncQuickActionButton(): void {
  const id = controller.currentAssetId;
  btnQuickAction.disabled = false;
  btnQuickAction.className = 'btn-subtle btn-accent-outline';

  if (id === 'showcase/dance_retarget') {
    btnQuickAction.textContent = playing ? '暂停手修此帧' : '继续播放舞蹈';
    if (!playing) btnQuickAction.className = 'btn-subtle btn-emerald-outline';
  } else if (id === 'showcase/cocreate_loop') {
    btnQuickAction.textContent = 'AI 尝试改锁定点';
    btnQuickAction.className = 'btn-subtle btn-danger-outline';
  } else if (id === 'showcase/code_warp_dag') {
    btnQuickAction.textContent = '测试成环拦截';
    btnQuickAction.className = 'btn-subtle btn-amber-outline';
  } else if (id === 'showcase/cpu_gpu_isomorphic') {
    btnQuickAction.textContent = 'CPU↔WGSL 校验';
  } else if (id === 'showcase/raytrace_2d_gi') {
    btnQuickAction.textContent = '切换光照氛围';
  } else {
    btnQuickAction.textContent = controller.upgradedV2 ? '已升级 v2' : '升级美术 v2';
    btnQuickAction.disabled = controller.upgradedV2;
  }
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
        ? '精选示例'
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
  if (isShowcaseId(id)) {
    playing = getShowcaseMeta(id).autoAnimate;
    // Show guides cleanly by default on technical/interactive showcases; crisp beauty look on portrait/GI
    showVisualGuides = id !== 'showcase/cel_portrait';
  } else {
    playing = true;
    showVisualGuides = true;
  }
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
// Shared Port Controls Renderer (Used in Both Showcase & Ports Tabs)
// ---------------------------------------------------------------------------

function appendPortControls(container: HTMLElement): void {
  const world = controller.world;
  const scMeta = isShowcaseId(controller.currentAssetId)
    ? getShowcaseMeta(controller.currentAssetId)
    : null;
  const stdMeta = !scMeta
    ? STD_STARTER_META.find((m) => m.id === controller.currentAssetId)
    : null;

  for (const port of world.publicPorts) {
    const val = world.portValues[port.portId] ?? port.minVal;
    const label = scMeta?.portLabels[port.portId] ?? port.name;
    const row = document.createElement('div');
    row.className = 'port-row';

    if (port.domain.kind === 'discreteFin') {
      const labels = scMeta?.discreteLabels?.[port.portId] ?? stdMeta?.discreteLabels?.[port.portId] ?? [];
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
      });
    }
    container.appendChild(row);
  }
}

// ---------------------------------------------------------------------------
// Tab 1: Flagship 8-Showcase Gallery + Contextual Interactive Guide
// ---------------------------------------------------------------------------

function renderShowcasePanel(): void {
  const id = controller.currentAssetId;

  // 1. Active Showcase Guide & Real Interactive Actions
  if (isShowcaseId(id)) {
    const meta = getShowcaseMeta(id);
    const activeSec = document.createElement('div');
    activeSec.className = 'panel-section';
    activeSec.innerHTML = `
      <div class="section-head">
        <h3 class="section-title">${meta.index}. ${escapeHtml(meta.title)}</h3>
      </div>
      <p class="section-meta">${escapeHtml(meta.axiomProof)}</p>
      <p class="section-hint">${escapeHtml(meta.guideHint)}</p>
      <div class="btn-row" id="showcase-actions"></div>
      <div id="showcase-live-extra"></div>
      <div class="port-list" id="showcase-ports"></div>
    `;

    const actionsEl = activeSec.querySelector('#showcase-actions') as HTMLDivElement;
    const extraEl = activeSec.querySelector('#showcase-live-extra') as HTMLDivElement;
    const portsEl = activeSec.querySelector('#showcase-ports') as HTMLDivElement;

    wireShowcaseGuidedActions(id, actionsEl, extraEl);
    appendPortControls(portsEl);
    drawerBody.appendChild(activeSec);
  } else {
    const stdMeta = STD_STARTER_META.find((m) => m.id === id);
    const activeSec = document.createElement('div');
    activeSec.className = 'panel-section';
    activeSec.innerHTML = `
      <div class="section-head">
        <h3 class="section-title">${escapeHtml(id)}</h3>
      </div>
      <p class="section-meta">RFC-003 标准原件 · 底层回归门禁资产</p>
      <p class="section-hint">${escapeHtml(stdMeta?.shortDesc ?? '')}</p>
      <div id="std-multiverse-extra"></div>
      <div class="port-list" id="showcase-ports"></div>
    `;
    appendMultiverseSelectorSummary(activeSec.querySelector('#std-multiverse-extra') as HTMLDivElement);
    appendPortControls(activeSec.querySelector('#showcase-ports') as HTMLDivElement);
    drawerBody.appendChild(activeSec);
  }

  // 2. All 8 Core Selling Point Flagship Showcases
  const listSec = document.createElement('div');
  listSec.className = 'panel-section';
  listSec.innerHTML = `
    <div class="section-head">
      <h3 class="section-title">8 大核心宣传点 · 生产级示例</h3>
      <span class="section-meta">${SHOWCASE_META.length} 场景</span>
    </div>
    <div class="showcase-list" id="showcase-list"></div>
  `;
  const listEl = listSec.querySelector('#showcase-list') as HTMLDivElement;
  for (const sc of SHOWCASE_META) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `showcase-item${sc.id === id ? ' active' : ''}`;
    btn.innerHTML = `
      <span class="showcase-item-head">
        <span class="showcase-idx">${sc.index}.</span>
        <span>${escapeHtml(sc.title)}</span>
      </span>
      <span class="showcase-sub">${escapeHtml(sc.subtitle)}</span>
    `;
    btn.addEventListener('click', () => selectStageAsset(sc.id));
    listEl.appendChild(btn);
  }
  drawerBody.appendChild(listSec);

  // 3. Underlying RFC-003 @std/* Normative Starters
  const stdSec = document.createElement('div');
  stdSec.className = 'panel-section';
  stdSec.innerHTML = `
    <div class="section-head">
      <h3 class="section-title">底层 RFC-003 标准原件</h3>
      <span class="section-meta">@std/*</span>
    </div>
    <div class="std-grid" id="std-grid"></div>
  `;
  const stdGrid = stdSec.querySelector('#std-grid') as HTMLDivElement;
  for (const m of STD_STARTER_META) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `std-btn${m.id === id ? ' active' : ''}`;
    btn.textContent = m.id.replace('@std/', '');
    btn.title = `${m.id} — ${m.shortDesc}`;
    btn.addEventListener('click', () => selectStageAsset(m.id));
    stdGrid.appendChild(btn);
  }
  drawerBody.appendChild(stdSec);
}

function wireShowcaseGuidedActions(
  id: ShowcaseId,
  actionsEl: HTMLDivElement,
  extraEl: HTMLDivElement,
): void {
  const addBtn = (text: string, cls: string, onClick: () => void, disabled = false): void => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `btn-subtle ${cls}`.trim();
    b.textContent = text;
    b.disabled = disabled;
    b.addEventListener('click', onClick);
    actionsEl.appendChild(b);
  };

  switch (id) {
    case 'showcase/cel_portrait': {
      addBtn(
        showVisualGuides ? '隐藏网格看成品' : '显示拓扑共边与顶点',
        'btn-accent-outline',
        () => {
          showVisualGuides = !showVisualGuides;
          needsRedraw = true;
          updateChrome();
          renderDrawer();
        },
      );
      addBtn('切分选定曲线边', '', () => {
        controller.setCapability('builder');
        controller.splitEdge();
        showVisualGuides = true;
        needsRedraw = true;
        updateChrome();
        renderDrawer();
      });
      break;
    }

    case 'showcase/live2d_avatar': {
      addBtn('复位正面视角', '', () => {
        controller.drivePort(1, 0);
        controller.drivePort(2, 0);
        needsRedraw = true;
        updateChrome();
        renderDrawer();
      });
      addBtn(showVisualGuides ? '纯享直播视角' : '显示 3D 球与双帧选择器', 'btn-accent-outline', () => {
        showVisualGuides = !showVisualGuides;
        needsRedraw = true;
        updateChrome();
        renderDrawer();
      });
      const pv = controller.world.portValues;
      const dual = sphereToDualSelectors(pv[1] ?? 260, pv[2] ?? -100, 1000, 1000);
      const box = document.createElement('pre');
      box.className = 'code-pre';
      box.id = 'dual-selector-readout';
      box.textContent =
        `双帧选择器 180° 球面融合 (v9.1 · 零代理废骨)\n` +
        `H(L↔R): f=${dual.frameH} · w=${dual.weightH}/1000 (cos φ 极点收敛)\n` +
        `V(D↔U): f=${dual.frameV} · w=${dual.weightV}/1000 · 45°修正: wC=${dual.weightCorr}/1000`;
      extraEl.appendChild(box);
      break;
    }

    case 'showcase/dance_retarget': {
      addBtn(
        playing ? '暂停并手修当前帧' : '继续播放舞蹈',
        playing ? 'btn-amber-outline' : 'btn-emerald-outline',
        () => {
          if (playing) {
            playing = false;
            controller.setCapability('builder');
            showVisualGuides = true;
            controller.lastFeedback = {
              kind: 'info',
              message: '已暂停舞蹈并进入 Builder 精修：直接拖拽衣摆或手臂顶点修改当前帧剪影。',
            };
          } else {
            playing = true;
            controller.lastFeedback = {
              kind: 'ok',
              message: '恢复播放：你刚手修的矢量轮廓已实时继承到后续所有舞步。',
            };
          }
          needsRedraw = true;
          updateChrome();
          renderDrawer();
        },
      );
      addBtn('查看 SemanticDiff 记录', '', () => {
        activeTab = 'cocreate';
        updateChrome();
        renderDrawer();
      });
      break;
    }

    case 'showcase/cocreate_loop': {
      const prop = controller.getActiveProposal();
      addBtn('AI 安全润色（分支）', 'btn-accent-outline', () => {
        controller.forkAiProposal('sculpt_safe');
        needsRedraw = true;
        updateChrome();
        renderDrawer();
      });
      addBtn('AI 尝试改锁定点', 'btn-danger-outline', () => {
        controller.forkAiProposal('touch_protected');
        needsRedraw = true;
        updateChrome();
        renderDrawer();
      });
      if (prop) {
        addBtn('检查并合入分支', 'btn-emerald-outline', () => {
          controller.checkMergeProposal();
          needsRedraw = true;
          updateChrome();
          renderDrawer();
        });
        addBtn('丢弃分支', '', () => {
          controller.discardProposal();
          needsRedraw = true;
          updateChrome();
          renderDrawer();
        });
        const box = document.createElement('div');
        box.className = 'proposal-box';
        box.innerHTML = `
          <div><strong>MVCC 隔离分支 #${prop.branchId}</strong> · ${escapeHtml(prop.label)}</div>
          <div class="proposal-meta">目标顶点 v${prop.targetVertex} · 预期 topoEpoch ${prop.expectedEpoch} · ${
            prop.previewResult.kind === 'ok' ? '主画布零污染（青色虚线预览）' : `冲突拦截: ${prop.previewResult.kind}`
          }</div>
        `;
        extraEl.appendChild(box);
      }
      break;
    }

    case 'showcase/builder_driver_v2': {
      addBtn(
        controller.upgradedV2 ? 'v2 圣羽重绘已生效' : '原地升级美术 v1 → v2',
        'btn-emerald-outline',
        () => {
          controller.upgradeAssetToV2();
          needsRedraw = true;
          updateChrome();
          renderDrawer();
        },
        controller.upgradedV2,
      );
      addBtn('验证 Driver 拦截几何修改', 'btn-danger-outline', () => {
        controller.setCapability('driver');
        const v0 = controller.world.complex.vertices[0]?.id ?? 1;
        controller.beginVertexDrag(v0);
        controller.stepVertexDrag(40, -25);
        controller.endVertexDrag();
        needsRedraw = true;
        updateChrome();
      });
      break;
    }

    case 'showcase/code_warp_dag': {
      addBtn('测试成环拦截 (warpDag_no_cycle)', 'btn-amber-outline', () => {
        controller.testWarpDagCycleRejection();
        updateChrome();
      });
      const wf = lastRenderedView?.warpFormula;
      if (wf) {
        const box = document.createElement('div');
        box.className = 'code-pre';
        box.textContent =
          `${wf.dagEdgeSummary}\n` +
          `arcLen(A) = ${wf.masterArcLength} · curvature(A) = ${wf.masterCurvature}\n` +
          `→ rho(B) = ${wf.drivenThicknessRho} · fanAngle(B) = ${wf.drivenFanAngleDeg}° · hue(C) = ${wf.drivenHueShiftDeg}°`;
        extraEl.appendChild(box);
      }
      break;
    }

    case 'showcase/cpu_gpu_isomorphic': {
      addBtn('运行 CPU ↔ WGSL f32 校验', 'btn-accent-outline', () => {
        lastParityProbe = controller.runCpuGpuParityProbe(animTick);
        updateChrome();
        renderDrawer();
      });
      addBtn(showWgslSource ? '收起 WGSL 源码' : '查看同构 WGSL 着色器', '', () => {
        showWgslSource = !showWgslSource;
        renderDrawer();
      });

      const d = controller.getDigest();
      const statsHtml = document.createElement('div');
      statsHtml.className = 'kv-grid';
      statsHtml.innerHTML = `
        <div class="kv-cell"><span class="kv-label">求值耗时</span><span class="kv-val">${lastEvalMs.toFixed(2)} ms</span></div>
        <div class="kv-cell"><span class="kv-label">有理曲线边</span><span class="kv-val">${d.edgeCount}</span></div>
        <div class="kv-cell"><span class="kv-label">拓扑顶点</span><span class="kv-val">${d.vertexCount}</span></div>
      `;
      extraEl.appendChild(statsHtml);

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
        extraEl.appendChild(pre);
      }

      if (showWgslSource) {
        const wgslPre = document.createElement('pre');
        wgslPre.className = 'code-pre';
        wgslPre.style.marginTop = '8px';
        wgslPre.textContent = V9_WARP_TILE_COMPUTE_WGSL.slice(0, 1450) + '\n// ... (crates/mo2d-gpu/ 同构 WGSL)';
        extraEl.appendChild(wgslPre);
      }
      break;
    }

    case 'showcase/raytrace_2d_gi': {
      addBtn('切换冷暖光源预设', 'btn-accent-outline', () => {
        const nextMood = ((controller.world.portValues[5] ?? 0) + 1) % 3;
        controller.drivePort(5, nextMood);
        needsRedraw = true;
        updateChrome();
        renderDrawer();
      });
      addBtn(showVisualGuides ? '隐藏光路辅助线' : '显示光路与手柄', '', () => {
        showVisualGuides = !showVisualGuides;
        needsRedraw = true;
        updateChrome();
        renderDrawer();
      });
      const note = document.createElement('p');
      note.className = 'section-meta';
      note.textContent = '口径说明：2D 解析边表光追软阴影 + 2.5D 法线穹顶打光（非三维体积网格路径追踪）。';
      extraEl.appendChild(note);
      break;
    }
  }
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
  appendMultiverseSelectorSummary(portsSec);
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
          .slice(0, 12)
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

function appendMultiverseSelectorSummary(container: HTMLElement): void {
  const world = controller.world;
  const timelines = world.matters.filter(
    (m): m is ActionTimelineMatter => m.kind === 'actionTimeline',
  );
  const selectors = world.matters.filter(
    (m): m is FrameSelectorMatter => m.kind === 'frameSelector',
  );
  if (timelines.length === 0 && selectors.length === 0) return;

  const pv = world.portValues;
  const lines: string[] = [];
  if (timelines.length > 0) {
    lines.push('多元宇宙动作时间线 (ActionTimeline):');
    for (const tl of timelines) {
      const originTag = tl.isMainDefault
        ? '主宇宙 (Main Default)'
        : tl.parentOrigin
          ? `分叉 ← #${tl.parentOrigin[0]}@t${tl.parentOrigin[1]}`
          : '独立宇宙 (W0)';
      lines.push(`  • #${tl.id} ${tl.name} · ${originTag}`);
    }
  }
  if (selectors.length > 0) {
    lines.push('一等帧选择器 (FrameSelector · LawfulLens):');
    const isSphere = world.matters.some((m) => m.kind === 'sphereRig');
    const dual = isSphere ? sphereToDualSelectors(pv[1] ?? 180, pv[2] ?? -80, 1000, 1000) : null;
    for (const fs of selectors) {
      let liveF = fs.frameTick;
      let liveW = fs.weight;
      if (dual && fs.targetTimeline === 11) {
        liveF = dual.frameH;
        liveW = dual.weightH;
      } else if (dual && fs.targetTimeline === 12) {
        liveF = dual.frameV;
        liveW = dual.weightV;
      } else if (pv[1] !== undefined) {
        liveF = pv[1];
        liveW = pv[3] ?? fs.weight;
      }
      lines.push(`  • #${fs.id} ${fs.name} → TL#${fs.targetTimeline} (f=${liveF}, w=${liveW}/1000)`);
    }
  }

  const pre = document.createElement('pre');
  pre.className = 'code-pre';
  pre.style.marginTop = '8px';
  pre.textContent = lines.join('\n');
  container.appendChild(pre);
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
    ctx.arc(vx, vy, isSelected ? 5.2 : isProtected ? 4.6 : 3.5, 0, Math.PI * 2);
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

  // Adaptive MVC harmonic grid precision
  const faceCount = frame.evalC.faces.length;
  const mvcGridRes = dragMode !== 'none' ? 12 : faceCount > 16 ? 16 : 24;

  ctx.save();
  ctx.scale(dpr, dpr);

  // Subtle studio radial vignette backdrop (deep obsidian studio stage)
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

  // Subtle hairline architectural crosshair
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

  // 0.5 Optional Analytical 2D Raytraced GI & 2.5D Normal-Dome Lighting Pass (Showcase 08)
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

  // Always show interactive LawfulLens handles on light/rig showcases when guides are on,
  // or subtle draggable handles on lighting/live2d even in clean view so users can grab immediately
  const showHandles =
    showVisualGuides ||
    controller.currentAssetId === 'showcase/live2d_avatar' ||
    controller.currentAssetId === 'showcase/raytrace_2d_gi';
  if (showHandles) {
    for (const h of frame.view.lensHandles) {
      const [hx, hy] = worldMilliToCanvas(h.worldX, h.worldY, cssW, cssH, pxPerUnit);
      const isCyanLight = h.id === 'gi-rim-light';
      ctx.save();
      ctx.fillStyle = isCyanLight ? '#22d3ee' : '#f59e0b';
      ctx.strokeStyle = '#0b101a';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(hx, hy, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.font = '500 11.5px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = isCyanLight ? '#67e8f9' : '#fbbf24';
      ctx.fillText(h.label, hx + 12, hy + 4);
      ctx.restore();
    }
  }

  // 3. CurveComplex Vertex & Shared-Edge Handles (visible when Guides enabled & in Builder or Co-Create)
  if (
    showVisualGuides &&
    (controller.capability === 'builder' || controller.currentAssetId === 'showcase/cocreate_loop')
  ) {
    drawComplexOverlay(frame.view, frame.evalC, {
      strokeStyle:
        controller.capability === 'builder'
          ? 'rgba(226, 232, 240, 0.28)'
          : 'rgba(148, 163, 184, 0.12)',
      dashed: false,
      drawVertices: true,
    });
  }

  ctx.restore();
}

// ---------------------------------------------------------------------------
// Direct Canvas Pointer Interaction (Builder Deform/Split + Driver Lens Drag)
// ---------------------------------------------------------------------------

canvas.addEventListener('pointerdown', (ev) => {
  if (!lastRenderedView) return;
  const rect = canvas.getBoundingClientRect();
  const px = ev.clientX - rect.left;
  const py = ev.clientY - rect.top;
  const { cssW, cssH, pxPerUnit } = getStageMetrics();

  // 1. Hit-test 2D LawfulLens handle first (active in BOTH Builder & Driver modes)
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
      let valX: number;
      if (activeLensHandle.id === 'timeline-playhead') {
        valX = Math.round(((wx + 840) / 1680) * 1000);
      } else if (activeLensHandle.id === 'selector-h') {
        valX = Math.round((wx / 760) * 1000);
      } else if (activeLensHandle.id === 'cam-pan') {
        valX = Math.round(-wx * 2);
      } else if (activeLensHandle.id === 'gi-key-light' || activeLensHandle.id === 'gi-rim-light') {
        valX = Math.round(wx);
      } else if (activeLensHandle.id === 'cel-light') {
        valX = Math.round((wx / 860) * 1000);
      } else if (activeLensHandle.id === 'curveA-bend') {
        valX = Math.round(((wx + 580) / 360) * 1000);
      } else if (activeLensHandle.id === 'wind-vec') {
        valX = Math.round(((wx + 740) / 320) * 1000);
      } else {
        valX = Math.round((wx / 560) * 1000);
      }
      controller.drivePort(pX.portId, Math.max(pX.minVal, Math.min(pX.maxVal, valX)));
    }
    if (activeLensHandle.portY !== undefined) {
      const pY = controller.world.publicPorts.find((p) => p.portId === activeLensHandle!.portY);
      if (pY) {
        let valY: number;
        if (activeLensHandle.id === 'cam-pan') {
          valY = Math.round(-wy * 2);
        } else if (activeLensHandle.id === 'gi-key-light' || activeLensHandle.id === 'gi-rim-light') {
          valY = Math.round(wy);
        } else if (activeLensHandle.id === 'sphere-gaze') {
          valY = Math.round(((wy + 100) / 460) * 1000);
        } else {
          valY = Math.round((wy / 650) * 1000);
        }
        controller.drivePort(pY.portId, Math.max(pY.minVal, Math.min(pY.maxVal, valY)));
      }
    }
    needsRedraw = true;
    syncPortControlsInPlace();
    const dualEl = drawerBody.querySelector('#dual-selector-readout');
    if (dualEl) {
      const pv = controller.world.portValues;
      const dual = sphereToDualSelectors(pv[1] ?? 0, pv[2] ?? 0, 1000, 1000);
      dualEl.textContent =
        `双帧选择器 180° 球面融合 (v9.1 · 零代理废骨)\n` +
        `H(L↔R): f=${dual.frameH} · w=${dual.weightH}/1000 (cos φ 极点收敛)\n` +
        `V(D↔U): f=${dual.frameV} · w=${dual.weightV}/1000 · 45°修正: wC=${dual.weightCorr}/1000`;
    }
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
  const id = controller.currentAssetId;
  if (id === 'showcase/dance_retarget') {
    playing = !playing;
    if (!playing) {
      controller.setCapability('builder');
      showVisualGuides = true;
      controller.lastFeedback = {
        kind: 'info',
        message: '已暂停舞蹈：现在可以直接拖拽衣摆或手臂顶点手修当前帧。',
      };
    } else {
      controller.lastFeedback = { kind: 'ok', message: '继续播放矢量舞蹈。' };
    }
  } else if (id === 'showcase/cocreate_loop') {
    controller.forkAiProposal('touch_protected');
  } else if (id === 'showcase/code_warp_dag') {
    controller.testWarpDagCycleRejection();
  } else if (id === 'showcase/cpu_gpu_isomorphic') {
    lastParityProbe = controller.runCpuGpuParityProbe(animTick);
  } else if (id === 'showcase/raytrace_2d_gi') {
    const nextMood = ((controller.world.portValues[5] ?? 0) + 1) % 3;
    controller.drivePort(5, nextMood);
  } else {
    controller.upgradeAssetToV2();
  }
  needsRedraw = true;
  updateChrome();
  renderDrawer();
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

const animatedStdAssets = new Set<StdStarterId>([
  '@std/particle_fx_emitter',
  '@std/timeline_clip_rig',
  '@std/hair_ribbon_physics',
]);

let warpFormulaUiCounter = 0;

function isCurrentAssetAnimated(): boolean {
  const id = controller.currentAssetId;
  if (isShowcaseId(id)) return getShowcaseMeta(id).autoAnimate;
  return animatedStdAssets.has(id);
}

function tick(): void {
  if (playing && isCurrentAssetAnimated()) {
    animTick += 1;
    needsRedraw = true;
  }
  if (needsRedraw) {
    needsRedraw = false;
    drawFrame();
    // Periodically refresh live WarpDAG formula readout or CPU eval ms if visible
    warpFormulaUiCounter += 1;
    if (
      activeTab === 'showcase' &&
      warpFormulaUiCounter % 15 === 0 &&
      (controller.currentAssetId === 'showcase/code_warp_dag' ||
        controller.currentAssetId === 'showcase/cpu_gpu_isomorphic')
    ) {
      const pre = drawerBody.querySelector('#showcase-live-extra .code-pre');
      const wf = lastRenderedView?.warpFormula;
      if (pre && wf && controller.currentAssetId === 'showcase/code_warp_dag') {
        pre.textContent =
          `${wf.dagEdgeSummary}\n` +
          `arcLen(A) = ${wf.masterArcLength} · curvature(A) = ${wf.masterCurvature}\n` +
          `→ rho(B) = ${wf.drivenThicknessRho} · fanAngle(B) = ${wf.drivenFanAngleDeg}° · hue(C) = ${wf.drivenHueShiftDeg}°`;
      }
      const firstKv = drawerBody.querySelector('#showcase-live-extra .kv-val');
      if (firstKv && controller.currentAssetId === 'showcase/cpu_gpu_isomorphic') {
        firstKv.textContent = `${lastEvalMs.toFixed(2)} ms`;
      }
    }
  }
  requestAnimationFrame(tick);
}

// Initial studio state: Showcase 01 crisp beauty mode (guides toggleable via button)
showVisualGuides = false;
updateChrome();
renderDrawer();
drawFrame();
requestAnimationFrame(tick);
