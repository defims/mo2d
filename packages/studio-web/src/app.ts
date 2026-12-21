// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * mo2d v9.0 Native Co-Creation Stage & Builder/Driver Studio Web Entry Point.
 *
 * Drives `StageControllerV9` directly on `<canvas id="stage">`:
 * - Renders deterministic M2 `DamageRenderer64x32` RGBA8 diffusion-curve & SVF frames
 * - Projects `Visualizable` 2D control lines for all 7 standard `Matter` modules
 * - Supports direct canvas Builder vertex dragging (-> lossless `SemanticDiff` + `humanProtected`),
 *   Shift+Click atomic `splitEdge`, Driver `LawfulLens` handle dragging, and dashed cyan
 *   MVCC candidate `Branch` overlays with `human_protected_safety` & `topoEpoch` merge guards
 * - Exposes RFC-004 Compact Topology Digest, live v1 -> v2 upgrade, `.mo2d/v9.0` JSON export,
 *   and the live OKF documentation viewer (`/api/docs` & `/api/doc`).
 */

import {
  evalMvcDiffusionColor,
  isVertexHumanProtected,
  SCALAR_UNIT,
  StageControllerV9,
  STD_STARTER_META,
  type AiProposalKind,
  type BlendMode,
  type EvaluatedComplex,
  type EvaluatedFace,
  type EvaluatedStageView,
  type InteractiveLensHandle,
  type SceneNode,
  type StdStarterId,
} from '../../mo2d-ts/src/index.ts';

type DrawerTab = 'cocreate' | 'ports' | 'docs';

interface DocEntry {
  readonly path: string;
  readonly title: string;
  readonly lang?: string;
}

const controller = new StageControllerV9('@std/avatar_sphere_head');

// DOM Elements
const canvas = document.getElementById('stage') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const feedbackBar = document.getElementById('feedback-bar') as HTMLDivElement;
const assetSelect = document.getElementById('asset-select') as HTMLSelectElement;
const btnUpgradeV2 = document.getElementById('btn-upgrade-v2') as HTMLButtonElement;
const btnReset = document.getElementById('btn-reset') as HTMLButtonElement;
const btnPlay = document.getElementById('btn-play') as HTMLButtonElement;
const capBuilderBtn = document.getElementById('cap-builder') as HTMLButtonElement;
const capDriverBtn = document.getElementById('cap-driver') as HTMLButtonElement;
const btnZoomIn = document.getElementById('btn-zoom-in') as HTMLButtonElement;
const btnZoomOut = document.getElementById('btn-zoom-out') as HTMLButtonElement;
const zoomReadout = document.getElementById('zoom-readout') as HTMLSpanElement;
const navGuides = document.getElementById('nav-guides') as HTMLButtonElement;
const navCoCreate = document.getElementById('nav-cocreate') as HTMLButtonElement;
const navPorts = document.getElementById('nav-ports') as HTMLButtonElement;
const navDocs = document.getElementById('nav-docs') as HTMLButtonElement;
const drawerEl = document.getElementById('studio-drawer') as HTMLElement;
const drawerTitle = document.getElementById('drawer-title') as HTMLHeadingElement;
const drawerBody = document.getElementById('drawer-body') as HTMLDivElement;
const btnCloseDrawer = document.getElementById('btn-close-drawer') as HTMLButtonElement;

// UI State
let showVisualGuides = true;
let activeTab: DrawerTab | null = 'cocreate';
let playing = true;
let zoom = 1.0;
let animTick = 0;
let needsRedraw = true;

// Reusable tiny offscreen canvas for ultra-fast smooth MVC harmonic diffusion fields
const mvcCanvas = document.createElement('canvas');
const mvcCtx = mvcCanvas.getContext('2d')!;
const texCanvas = document.createElement('canvas');
const texCtx = texCanvas.getContext('2d')!;
let lastRenderedView: EvaluatedStageView | null = null;
let lastRenderedEvalC: EvaluatedComplex | null = null;
let lastFeedbackText = '';
let lastFeedbackKind = '';

// Drag interaction state
let dragMode: 'none' | 'vertex' | 'lens' = 'none';
let activeLensHandle: InteractiveLensHandle | null = null;
let lastPointerWorld: [number, number] = [0, 0];

// Docs state
let docsIndex: DocEntry[] = [];
let selectedDocPath = 'whitepaper-v9.md';
let selectedDocContent = 'Loading documentation...';
let docsLoaded = false;

// Populate starter @std/* dropdown
for (const meta of STD_STARTER_META) {
  const opt = document.createElement('option');
  opt.value = meta.id;
  opt.textContent = meta.id;
  if (meta.id === controller.currentAssetId) opt.selected = true;
  assetSelect.appendChild(opt);
}

function getStageMetrics(): { cssW: number; cssH: number; pxPerUnit: number } {
  const rect = canvas.getBoundingClientRect();
  const cssW = Math.max(320, Math.floor(rect.width));
  const cssH = Math.max(240, Math.floor(rect.height));
  const pxPerUnit = Math.min(cssW, cssH) * 0.32 * zoom;
  return { cssW, cssH, pxPerUnit };
}

function worldMilliToCanvas(mx: number, my: number, cssW: number, cssH: number, pxPerUnit: number): [number, number] {
  return [cssW / 2 + (mx / SCALAR_UNIT) * pxPerUnit, cssH / 2 + (my / SCALAR_UNIT) * pxPerUnit];
}

function canvasToWorldMilli(cx: number, cy: number, cssW: number, cssH: number, pxPerUnit: number): [number, number] {
  return [((cx - cssW / 2) / pxPerUnit) * SCALAR_UNIT, ((cy - cssH / 2) / pxPerUnit) * SCALAR_UNIT];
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

/** Update port sliders & readouts in place without rebuilding the drawer DOM during drag. */
function syncPortControlsInPlace(): void {
  if (activeTab !== 'ports') return;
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
  navGuides.classList.toggle('active', showVisualGuides);
  navCoCreate.classList.toggle('active', activeTab === 'cocreate');
  navPorts.classList.toggle('active', activeTab === 'ports');
  navDocs.classList.toggle('active', activeTab === 'docs');

  capBuilderBtn.classList.toggle('active', controller.capability === 'builder');
  capDriverBtn.classList.toggle('active', controller.capability === 'driver');
  btnPlay.textContent = playing ? 'Pause' : 'Play';
  btnUpgradeV2.textContent = controller.upgradedV2 ? 'v2 Active' : 'Upgrade v2';
  btnUpgradeV2.disabled = controller.upgradedV2;
  zoomReadout.textContent = `${Math.round(zoom * 100)}%`;

  if (activeTab === null) {
    drawerEl.classList.add('hidden');
  } else {
    drawerEl.classList.remove('hidden');
    drawerTitle.textContent =
      activeTab === 'cocreate' ? 'Co-Create' : activeTab === 'ports' ? 'Ports & Scene' : 'Docs';
  }
  updateFeedback();
}

function renderDrawer(): void {
  if (activeTab === null) return;
  drawerBody.innerHTML = '';

  if (activeTab === 'cocreate') {
    renderCoCreatePanel();
  } else if (activeTab === 'ports') {
    renderPortsAndScenePanel();
  } else {
    renderDocsPanel();
  }
}

function renderCoCreatePanel(): void {
  const digest = controller.getDigest();
  const proposal = controller.getActiveProposal();

  // 1. Compact Scene Digest (RFC-004 §1)
  const digestSec = document.createElement('div');
  digestSec.className = 'panel-section';
  digestSec.innerHTML = `
    <div class="section-head">
      <h3 class="section-title">Topology Digest</h3>
      <button type="button" class="btn-subtle" id="btn-copy-digest">Copy JSON</button>
    </div>
    <div class="kv-grid">
      <div class="kv-cell"><span class="kv-label">Vertices</span><span class="kv-val">${digest.vertexCount}</span></div>
      <div class="kv-cell"><span class="kv-label">Edges</span><span class="kv-val">${digest.edgeCount}</span></div>
      <div class="kv-cell"><span class="kv-label">Faces</span><span class="kv-val">${digest.faceCount}</span></div>
      <div class="kv-cell"><span class="kv-label">Shared</span><span class="kv-val">${digest.sharedEdges.length}</span></div>
      <div class="kv-cell"><span class="kv-label">Locked</span><span class="kv-val">${digest.humanProtectedVertices.length}</span></div>
      <div class="kv-cell"><span class="kv-label">Ports</span><span class="kv-val">${digest.publicPorts.length}</span></div>
    </div>
    <pre class="code-pre">${escapeHtml(JSON.stringify(digest, null, 2))}</pre>
  `;
  drawerBody.appendChild(digestSec);

  digestSec.querySelector('#btn-copy-digest')?.addEventListener('click', () => {
    void copyToClipboard(JSON.stringify(digest, null, 2), 'Copied compact RFC-004 SceneDigest JSON.');
  });

  // 2. MVCC Candidate Branch Sandbox (RFC-004 §2-§3)
  const branchSec = document.createElement('div');
  branchSec.className = 'panel-section';
  branchSec.innerHTML = `
    <div class="section-head">
      <h3 class="section-title">MVCC Candidate Branch</h3>
    </div>
    <p class="section-hint">
      Fork an isolated AI proposal without mutating committed state. Locked vertices enforce human_protected_safety; edge splits bump topoEpoch.
    </p>
    <div class="btn-row">
      <button type="button" class="btn-subtle btn-accent-outline" data-prop="sculpt_safe">AI Polish (Safe)</button>
      <button type="button" class="btn-subtle btn-danger-outline" data-prop="touch_protected">AI Touch Locked</button>
      <button type="button" class="btn-subtle" data-prop="refine_seam">AI Seam Contour</button>
    </div>
  `;

  if (proposal) {
    const statusLabel =
      proposal.previewResult.kind === 'ok'
        ? 'Clean preview (dashed cyan on canvas)'
        : `Conflict detected: ${proposal.previewResult.kind}`;
    const box = document.createElement('div');
    box.className = 'proposal-box';
    box.innerHTML = `
      <div><strong>Branch #${proposal.branchId}</strong> · ${escapeHtml(proposal.label)}</div>
      <div class="proposal-meta">target v${proposal.targetVertex} · expected topoEpoch ${proposal.expectedEpoch} · ${escapeHtml(statusLabel)}</div>
      <div class="btn-row">
        <button type="button" class="btn-subtle btn-emerald-outline" id="btn-merge-branch">Check &amp; Merge</button>
        <button type="button" class="btn-subtle" id="btn-discard-branch">Discard</button>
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

  // 3. Lossless SemanticDiff Stream
  const diffSec = document.createElement('div');
  diffSec.className = 'panel-section';
  const itemsHtml =
    controller.semanticDiffLog.length > 0
      ? controller.semanticDiffLog
          .map((rec) => `<div class="diff-item">#${rec.seq} ${escapeHtml(rec.summary)}</div>`)
          .join('')
      : '<p class="section-hint">Drag any vertex in Builder mode to record a coalesced lossless SemanticDiff entry.</p>';
  diffSec.innerHTML = `
    <div class="section-head">
      <h3 class="section-title">SemanticDiff Stream</h3>
    </div>
    <div class="diff-list">${itemsHtml}</div>
  `;
  drawerBody.appendChild(diffSec);
}

function renderPortsAndScenePanel(): void {
  const world = controller.world;
  const meta = STD_STARTER_META.find((m) => m.id === controller.currentAssetId);
  const isDriver = controller.capability === 'driver';

  // 1. Typed PublicInterface Ports (Driver & Builder)
  const portsSec = document.createElement('div');
  portsSec.className = 'panel-section';
  portsSec.innerHTML = `
    <div class="section-head">
      <h3 class="section-title">PublicInterface Ports</h3>
    </div>
    <p class="section-hint">${escapeHtml(meta?.shortDesc ?? '')}</p>
    <div class="port-list" id="port-list"></div>
  `;
  const portList = portsSec.querySelector('#port-list') as HTMLDivElement;

  for (const port of world.publicPorts) {
    const val = world.portValues[port.portId] ?? port.minVal;
    const row = document.createElement('div');
    row.className = 'port-row';

    if (port.domain.kind === 'discreteFin') {
      const labels = meta?.discreteLabels?.[port.portId] ?? [];
      const btns = Array.from({ length: port.domain.count }, (_, idx) => {
        const text = labels[idx] ?? `Variant ${idx}`;
        const active = val === idx ? ' active' : '';
        return `<button type="button" class="seg-btn${active}" data-port="${port.portId}" data-val="${idx}">${escapeHtml(text)}</button>`;
      }).join('');
      row.innerHTML = `
        <div class="port-label-row">
          <span class="port-name">${escapeHtml(port.name)}</span>
          <span class="port-value">Fin(${port.domain.count}) = ${val}</span>
        </div>
        <div class="segmented">${btns}</div>
      `;
      row.querySelectorAll<HTMLButtonElement>('[data-port]').forEach((b) => {
        b.addEventListener('click', () => {
          controller.drivePort(Number(b.dataset.port), Number(b.dataset.val));
          needsRedraw = true;
          updateFeedback();
          renderDrawer();
        });
      });
    } else {
      row.innerHTML = `
        <div class="port-label-row">
          <span class="port-name">${escapeHtml(port.name)}</span>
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
    portList.appendChild(row);
  }
  drawerBody.appendChild(portsSec);

  // 2. Builder Topology & SceneTree Controls
  const topoSec = document.createElement('div');
  topoSec.className = 'panel-section';
  const selVid = controller.selectedVertexId ?? world.complex.vertices[0]?.id ?? 1;
  const isLocked = isVertexHumanProtected(world, selVid);
  topoSec.innerHTML = `
    <div class="section-head">
      <h3 class="section-title">Topology &amp; SceneTree</h3>
    </div>
    <p class="section-hint">${
      isDriver
        ? 'Driver capability active: private topology & SceneTree controls are guarded.'
        : 'Drag vertices directly on canvas, Shift+Click an edge to split, or adjust SceneTree blends.'
    }</p>
    <div class="btn-row">
      <button type="button" class="btn-subtle" id="btn-toggle-lock">${
        isLocked ? `Unlock v${selVid}` : `Lock v${selVid}`
      }</button>
      <button type="button" class="btn-subtle btn-accent-outline" id="btn-split-edge">Split Edge</button>
    </div>
    <div class="scene-list" id="scene-list"></div>
  `;

  const sceneList = topoSec.querySelector('#scene-list') as HTMLDivElement;
  for (const node of world.scene.children) {
    const label =
      node.payload.kind === 'faces'
        ? `Face ${node.payload.faceIds.join(',')}`
        : node.payload.kind === 'edges'
          ? `Edges (${node.payload.edgeIds.length})`
          : node.payload.kind === 'matterVisual'
            ? `Matter #${node.payload.matterId}`
            : `Node #${node.id}`;

    const row = document.createElement('div');
    row.className = 'scene-row';
    row.innerHTML = `
      <input type="checkbox" ${node.visible ? 'checked' : ''} aria-label="Toggle visibility ${label}" />
      <span class="scene-name">${escapeHtml(label)}</span>
      <select data-role="blend" aria-label="Blend mode ${label}">
        ${(['normal', 'multiply', 'screen', 'add'] as const)
          .map((m) => `<option value="${m}"${node.blend === m ? ' selected' : ''}>${m}</option>`)
          .join('')}
      </select>
      <select data-role="clip" aria-label="Clip face ${label}">
        <option value=""${node.clipFace === null ? ' selected' : ''}>no clip</option>
        ${world.complex.faces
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

  // 3. Canonical .mo2d/v9.0 Export
  const expSec = document.createElement('div');
  expSec.className = 'panel-section';
  expSec.innerHTML = `
    <div class="section-head">
      <h3 class="section-title">Canonical .mo2d/v9.0</h3>
    </div>
    <div class="btn-row">
      <button type="button" class="btn-subtle" id="btn-copy-mo2d">Copy .mo2d JSON</button>
      <button type="button" class="btn-subtle" id="btn-download-mo2d">Download .mo2d.json</button>
    </div>
  `;
  drawerBody.appendChild(expSec);

  expSec.querySelector('#btn-copy-mo2d')?.addEventListener('click', () => {
    void copyToClipboard(controller.exportMo2dJson(), 'Copied canonical .mo2d/v9.0 JSON.');
  });
  expSec.querySelector('#btn-download-mo2d')?.addEventListener('click', () => {
    const json = controller.exportMo2dJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${controller.currentAssetId.replace('@std/', '')}.mo2d.json`;
    a.click();
    URL.revokeObjectURL(url);
    controller.lastFeedback = { kind: 'ok', message: `Downloaded ${a.download}.` };
    updateFeedback();
  });
}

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
      <h3 class="section-title">OKF Documentation</h3>
    </div>
    <select class="select-input" id="doc-select" style="width:100%">${selectHtml || '<option>whitepaper-v9.md</option>'}</select>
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

async function initDocs(): Promise<void> {
  docsLoaded = true;
  try {
    const res = await fetch('/api/docs');
    if (res.ok) {
      const data = (await res.json()) as { docs?: DocEntry[] };
      docsIndex = data.docs ?? [];
    }
  } catch {
    docsIndex = [{ path: 'whitepaper-v9.md', title: 'Whitepaper v9.0' }];
  }
  await loadDocContent(selectedDocPath);
}

async function loadDocContent(path: string): Promise<void> {
  selectedDocContent = 'Loading...';
  if (activeTab === 'docs') renderDrawer();
  try {
    const res = await fetch(`/api/doc?path=${encodeURIComponent(path)}`);
    if (res.ok) {
      const data = (await res.json()) as { content?: string };
      selectedDocContent = data.content ?? '';
    } else {
      selectedDocContent = `Could not load ${path}.`;
    }
  } catch {
    selectedDocContent = `Network error loading ${path}.`;
  }
  if (activeTab === 'docs') renderDrawer();
}

async function copyToClipboard(text: string, okMsg: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    controller.lastFeedback = { kind: 'ok', message: okMsg };
  } catch {
    controller.lastFeedback = { kind: 'info', message: 'Clipboard unavailable in this context.' };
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
// Canvas Rendering (Full-DPR M2 evaluateComplex + Fast MVC Harmonic Field)
// ---------------------------------------------------------------------------

function blendModeToCanvasOp(mode: BlendMode): GlobalCompositeOperation {
  switch (mode) {
    case 'multiply':
      return 'multiply';
    case 'screen':
      return 'screen';
    case 'add':
      return 'lighter';
    default:
      return 'source-over';
  }
}

function rgbaToCss(c: readonly [number, number, number, number]): string {
  const r = Math.max(0, Math.min(255, Math.round(c[0] * 255)));
  const g = Math.max(0, Math.min(255, Math.round(c[1] * 255)));
  const b = Math.max(0, Math.min(255, Math.round(c[2] * 255)));
  const a = Math.max(0, Math.min(1, c[3]));
  return `rgba(${r},${g},${b},${a.toFixed(3)})`;
}

function traceFacePath(c: CanvasRenderingContext2D, face: EvaluatedFace): void {
  const pts = face.boundaryPts;
  if (pts.length < 3) return;
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    c.lineTo(pts[i][0], pts[i][1]);
  }
  c.closePath();
}

function fillEvaluatedFace(
  c: CanvasRenderingContext2D,
  face: EvaluatedFace,
  view: EvaluatedStageView,
  gridRes: number,
): void {
  if (face.boundaryPts.length < 3) return;
  const bb = face.screenBBox;
  const bw = bb.maxX - bb.minX;
  const bh = bb.maxY - bb.minY;
  if (bw <= 1 || bh <= 1) return;

  c.save();
  traceFacePath(c, face);

  if (face.fill.kind === 'solid') {
    c.fillStyle = rgbaToCss(face.fill.color);
    c.fill();
    c.restore();
    return;
  }

  c.clip();

  if (face.fill.kind === 'matterTexture') {
    const tex = view.textures.get(face.fill.matterId);
    if (tex) {
      if (texCanvas.width !== tex.width || texCanvas.height !== tex.height) {
        texCanvas.width = tex.width;
        texCanvas.height = tex.height;
      }
      const imgData = texCtx.createImageData(tex.width, tex.height);
      imgData.data.set(tex.rgba);
      texCtx.putImageData(imgData, 0, 0);
      c.imageSmoothingEnabled = true;
      c.drawImage(texCanvas, bb.minX, bb.minY, bw, bh);
    }
    c.restore();
    return;
  }

  // Bilateral MVC harmonic diffusion field sampled on a compact smooth grid (C^infinity interior)
  // and bilinearly upsampled inside the exact full-DPR vector face clip path (< 0.5 ms total).
  if (mvcCanvas.width !== gridRes || mvcCanvas.height !== gridRes) {
    mvcCanvas.width = gridRes;
    mvcCanvas.height = gridRes;
  }
  const imgData = mvcCtx.createImageData(gridRes, gridRes);
  const px = imgData.data;
  const invRes = 1 / gridRes;
  let offset = 0;
  for (let gy = 0; gy < gridRes; gy++) {
    const sy = bb.minY + (gy + 0.5) * invRes * bh;
    for (let gx = 0; gx < gridRes; gx++) {
      const sx = bb.minX + (gx + 0.5) * invRes * bw;
      const col = evalMvcDiffusionColor([sx, sy], face);
      px[offset++] = Math.max(0, Math.min(255, Math.round(col[0] * 255)));
      px[offset++] = Math.max(0, Math.min(255, Math.round(col[1] * 255)));
      px[offset++] = Math.max(0, Math.min(255, Math.round(col[2] * 255)));
      px[offset++] = Math.max(0, Math.min(255, Math.round(col[3] * 255)));
    }
  }
  mvcCtx.putImageData(imgData, 0, 0);
  c.imageSmoothingEnabled = true;
  c.drawImage(mvcCanvas, bb.minX, bb.minY, bw, bh);
  c.restore();
}

function drawSceneTreeFast(
  c: CanvasRenderingContext2D,
  node: SceneNode,
  evalC: EvaluatedComplex,
  view: EvaluatedStageView,
  mvcGridRes: number,
  parentAlpha: number,
): void {
  if (!node.visible || node.opacity <= 0) return;
  const effAlpha = parentAlpha * (node.opacity / 1000);
  if (effAlpha <= 0) return;

  c.save();
  if (node.clipFace !== null) {
    const clipIdx = evalC.faceIndex.get(node.clipFace);
    if (clipIdx === undefined) {
      c.restore();
      return;
    }
    traceFacePath(c, evalC.faces[clipIdx]);
    c.clip();
  }

  c.globalAlpha = effAlpha;
  c.globalCompositeOperation = blendModeToCanvasOp(node.blend);

  if (node.payload.kind === 'faces') {
    for (const fid of node.payload.faceIds) {
      const fi = evalC.faceIndex.get(fid);
      if (fi !== undefined) {
        fillEvaluatedFace(c, evalC.faces[fi], view, mvcGridRes);
      }
    }
  } else if (node.payload.kind === 'edges') {
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (const eid of node.payload.edgeIds) {
      const ei = evalC.edgeIndex.get(eid);
      if (ei === undefined) continue;
      const e = evalC.edges[ei];
      if (e.samples.length < 2) continue;
      const midW = e.radiiPx[Math.floor(e.radiiPx.length / 2)] ?? 2.2;
      c.strokeStyle = rgbaToCss(e.colorStart.left);
      c.lineWidth = Math.max(1.4, midW * 0.65);
      c.beginPath();
      c.moveTo(e.samples[0][0], e.samples[0][1]);
      for (let i = 1; i < e.samples.length; i++) {
        c.lineTo(e.samples[i][0], e.samples[i][1]);
      }
      c.stroke();
    }
  }

  // Children composite with their own blend & alpha inside any inherited clipFace
  c.globalCompositeOperation = 'source-over';
  c.globalAlpha = 1;
  for (const child of node.children) {
    drawSceneTreeFast(c, child, evalC, view, mvcGridRes, effAlpha);
  }
  c.restore();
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

  // Compact MVC grid: 14x14 during live drag (< 0.4ms total), 24x24 at rest (< 1.2ms total)
  const mvcGridRes = dragMode !== 'none' ? 14 : 24;

  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.fillStyle = '#0c111b';
  ctx.fillRect(0, 0, cssW, cssH);

  // Subtle geometric stage grid (pure hairline axes)
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, cssH / 2);
  ctx.lineTo(cssW, cssH / 2);
  ctx.moveTo(cssW / 2, 0);
  ctx.lineTo(cssW / 2, cssH);
  ctx.stroke();

  // 0. Full-DPR SceneTree + M2 RK4 SE(2) SVF + Bilateral MVC Harmonic Diffusion
  drawSceneTreeFast(ctx, frame.view.renderWorld.scene, frame.evalC, frame.view, mvcGridRes, 1.0);

  // 1. MVCC Candidate Proposal Overlay (dashed cyan wireframe showing zero-pollution diff)
  if (frame.proposalView && frame.proposalEvalC) {
    drawComplexOverlay(frame.proposalView, frame.proposalEvalC, {
      strokeStyle: '#38bdf8',
      dashed: true,
      drawVertices: false,
    });
  }

  // 2. Visualizable 2D Matter Control Lines (RFC-003 §4)
  if (showVisualGuides) {
    for (const g of frame.view.guideLines) {
      if (g.pts.length < 2) continue;
      ctx.save();
      ctx.strokeStyle = g.colorHex;
      ctx.lineWidth = g.tag.includes('gaze') || g.tag.includes('playhead') ? 2 : 1.35;
      ctx.globalAlpha = g.dashed ? 0.72 : 0.88;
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

    // Interactive 2D LawfulLens Handles (draggable in BOTH Builder & Driver modes)
    for (const h of frame.view.lensHandles) {
      const [hx, hy] = worldMilliToCanvas(h.worldX, h.worldY, cssW, cssH, pxPerUnit);
      ctx.save();
      ctx.fillStyle = '#f59e0b';
      ctx.strokeStyle = '#0c111b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(hx, hy, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.font = '500 11px "IBM Plex Mono", monospace';
      ctx.fillStyle = '#fbbf24';
      ctx.fillText(h.label, hx + 11, hy + 4);
      ctx.restore();
    }
  }

  // 3. CurveComplex Vertex & Shared-Edge Handles (exact SVF-warped positions)
  if (showVisualGuides) {
    drawComplexOverlay(frame.view, frame.evalC, {
      strokeStyle:
        controller.capability === 'builder'
          ? 'rgba(226, 232, 240, 0.42)'
          : 'rgba(148, 163, 184, 0.14)',
      dashed: false,
      drawVertices: true,
    });
  }

  ctx.restore();
}

function getWarpedVertexScreenPositions(
  view: EvaluatedStageView,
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
  view: EvaluatedStageView,
  evalC: EvaluatedComplex,
  style: { strokeStyle: string; dashed: boolean; drawVertices: boolean },
): void {
  ctx.save();
  ctx.strokeStyle = style.strokeStyle;
  ctx.lineWidth = style.dashed ? 2 : 1.1;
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
  for (const v of view.renderWorld.complex.vertices) {
    const pt = vPos.get(v.id);
    if (!pt) continue;
    const [vx, vy] = pt;
    const isSelected = v.id === controller.selectedVertexId;
    const isProtected = isVertexHumanProtected(controller.world, v.id);

    ctx.save();
    if (isProtected) {
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(vx, vy, 9, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle =
      controller.capability === 'driver'
        ? '#475569'
        : isSelected
          ? '#38bdf8'
          : '#e2e8f0';
    ctx.strokeStyle = '#0c111b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(vx, vy, isSelected ? 5.5 : 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (controller.capability === 'builder') {
      ctx.font = '500 10.5px "IBM Plex Mono", monospace';
      ctx.fillStyle = isProtected ? '#fbbf24' : '#94a3b8';
      ctx.fillText(`v${v.id}`, vx + 8, vy - 6);
    }
    ctx.restore();
  }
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
    if (Math.hypot(px - hx, py - hy) <= 14) {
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
  let bestDist = 18;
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
      // Trigger real WorldMachine capability rejection feedback immediately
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
      } else if (activeLensHandle.id === 'cam-pan') {
        valX = Math.round(-wx * 2);
      } else {
        valX = Math.round((wx / 700) * 1000);
      }
      controller.drivePort(pX.portId, Math.max(pX.minVal, Math.min(pX.maxVal, valX)));
    }
    if (activeLensHandle.portY !== undefined) {
      const pY = controller.world.publicPorts.find((p) => p.portId === activeLensHandle!.portY);
      if (pY) {
        const valY =
          activeLensHandle.id === 'cam-pan'
            ? Math.round(-wy * 2)
            : Math.round((wy / 700) * 1000);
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
    // Re-render once at higher MVC grid precision on pointer release
    needsRedraw = true;
  }
}

canvas.addEventListener('pointerup', finishPointerDrag);
canvas.addEventListener('pointercancel', finishPointerDrag);

// ---------------------------------------------------------------------------
// Wire Top Bar, Workspace Toolbar & Resize Controls
// ---------------------------------------------------------------------------

navGuides.addEventListener('click', () => {
  showVisualGuides = !showVisualGuides;
  needsRedraw = true;
  updateChrome();
});

function toggleDrawerTab(tab: DrawerTab): void {
  activeTab = activeTab === tab ? null : tab;
  needsRedraw = true;
  updateChrome();
  renderDrawer();
}

navCoCreate.addEventListener('click', () => toggleDrawerTab('cocreate'));
navPorts.addEventListener('click', () => toggleDrawerTab('ports'));
navDocs.addEventListener('click', () => toggleDrawerTab('docs'));
btnCloseDrawer.addEventListener('click', () => {
  activeTab = null;
  needsRedraw = true;
  updateChrome();
});

btnPlay.addEventListener('click', () => {
  playing = !playing;
  updateChrome();
});

assetSelect.addEventListener('change', () => {
  controller.selectAsset(assetSelect.value as StdStarterId);
  needsRedraw = true;
  updateChrome();
  renderDrawer();
});

btnUpgradeV2.addEventListener('click', () => {
  controller.upgradeAssetToV2();
  needsRedraw = true;
  updateChrome();
  renderDrawer();
});

btnReset.addEventListener('click', () => {
  controller.resetCurrentAsset();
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
  zoom = Math.min(2.2, Number((zoom + 0.15).toFixed(2)));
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

const animatedAssets = new Set<StdStarterId>([
  '@std/particle_fx_emitter',
  '@std/timeline_clip_rig',
  '@std/hair_ribbon_physics',
]);

function tick(): void {
  if (playing && animatedAssets.has(controller.currentAssetId)) {
    animTick += 1;
    needsRedraw = true;
  }
  if (needsRedraw) {
    needsRedraw = false;
    drawFrame();
  }
  requestAnimationFrame(tick);
}

updateChrome();
renderDrawer();
drawFrame();
requestAnimationFrame(tick);
