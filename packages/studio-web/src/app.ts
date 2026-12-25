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
 *   2. 代码契约 (PublicInterface ports + Boundary Seal & v1→v2 compatibility checks + .mo2d export)
 *   3. 结构真值 (SceneTree visibility/blend/clip + vertex lock/split + collapsible RFC-004 shared digest)
 */

import {
  evalSparseTrackAt,
  findSceneNode,
  FLAGSHIP_ASSETS,
  initMo2dWasm,
  isKeyframeHumanProtected,
  isVertexHumanProtected,
  runExact3DGridSweep,
  SCALAR_UNIT,
  StageControllerV9,
  STD_ASSETS,
  trackTargetCanonicalKey,
  type AiProposalKind,
  type BlendMode,
  type EvaluatedComplex,
  type EvaluatedShowcaseStageView,
  type Exact3DProofTelemetry,
  type InteractiveLensHandle,
  type KeyframeAddress,
  type SceneNode,
  type SparseTrack,
  type StageAssetId,
  type TrackEasing,
  type ZoomScope,
} from '../../mo2d-ts/src/index.ts';
import {
  canvasToWorldMilli,
  compositeLighting2DPass,
  drawSceneTreeProduction,
  worldMilliToCanvas,
} from './stage_renderer.ts';
import { drawAeFilmstrip, FilmstripCache } from './filmstrip_cache.ts';

type ReviewTab = 'proof' | 'ai' | 'code' | 'tree';

// Boot authoritative Rust `mo2d-wasm` core before initializing the stage controller.
try {
  await initMo2dWasm(new URL('../../mo2d_wasm.wasm', import.meta.url));
} catch (err) {
  console.warn('mo2d-wasm failed to initialize; running fallback runtime:', err);
}

const controller = new StageControllerV9('showcase/crimson_gallery');

// DOM Elements
const canvas = document.getElementById('stage') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const proofHud = document.getElementById('proof-hud') as HTMLDivElement;
const feedbackBar = document.getElementById('feedback-bar') as HTMLDivElement;
const proposalStrip = document.getElementById('proposal-strip') as HTMLDivElement;
const proposalStripText = document.getElementById('proposal-strip-text') as HTMLSpanElement;
const btnStageMerge = document.getElementById('btn-stage-merge') as HTMLButtonElement;
const btnStageDiscard = document.getElementById('btn-stage-discard') as HTMLButtonElement;
const assetSelect = document.getElementById('asset-select') as HTMLSelectElement;
const btnUndo = document.getElementById('btn-undo') as HTMLButtonElement;
const btnRedo = document.getElementById('btn-redo') as HTMLButtonElement;
const btnReset = document.getElementById('btn-reset') as HTMLButtonElement;
const btnPlay = document.getElementById('btn-play') as HTMLButtonElement;
const btnGuides = document.getElementById('btn-guides') as HTMLButtonElement;
const btnInteriorToggle = document.getElementById('btn-interior-toggle') as HTMLButtonElement;
const btnSealLock = document.getElementById('btn-seal-lock') as HTMLButtonElement;
const navProof = document.getElementById('nav-proof') as HTMLButtonElement;
const navTimeline = document.getElementById('nav-timeline') as HTMLButtonElement;
const navAi = document.getElementById('nav-ai') as HTMLButtonElement;
const navCode = document.getElementById('nav-code') as HTMLButtonElement;
const navTree = document.getElementById('nav-tree') as HTMLButtonElement;
const zoomBreadcrumb = document.getElementById('zoom-breadcrumb') as HTMLElement;
const btnZoomEsc = document.getElementById('btn-zoom-esc') as HTMLButtonElement;
const timelineTray = document.getElementById('timeline-tray') as HTMLElement;
const drawerEl = document.getElementById('studio-drawer') as HTMLElement;
const drawerTitle = document.getElementById('drawer-title') as HTMLHeadingElement;
const drawerBody = document.getElementById('drawer-body') as HTMLDivElement;
const btnCloseDrawer = document.getElementById('btn-close-drawer') as HTMLButtonElement;

// Collapsible SceneTree group node state (UI-only fold/unfold; root asset node starts expanded in panel)
const expandedSceneGroups = new Set<number>([controller.rootAssetNodeId]);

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
let dragMode: 'none' | 'vertex' | 'lens' | 'filmstrip' | 'slot_cursor' | 'slot_weight' | 'slot_label' = 'none';
let activeLensHandle: InteractiveLensHandle | null = null;
let lastPointerWorld: [number, number] = [0, 0];

interface TrackHitZone {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly portId?: number;
  readonly value?: number;
  readonly selectorId?: number;
  readonly timelineId?: number;
  readonly slotIndex?: number;
  readonly isRailBody?: boolean;
  readonly railX0?: number;
  readonly railX1?: number;
  readonly minTick?: number;
  readonly maxTick?: number;
  readonly weight?: number;
  readonly key: string;
}
interface FilmstripScrubZone {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly portId: number;
  readonly selectorId?: number;
  readonly timelineId?: number;
  readonly minTick?: number;
  readonly maxTick?: number;
}
interface SlotCursorHitZone {
  readonly selectorId: number;
  readonly timelineId: number;
  readonly cx: number;
  readonly cy: number;
  readonly railX0: number;
  readonly railX1: number;
  readonly minTick: number;
  readonly maxTick: number;
  readonly weight: number;
  readonly key: string;
}
interface SlotBlendToggleZone {
  readonly selectorId: number;
  readonly timelineId: number;
  readonly blendMode: 'relative' | 'absolute';
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly key: string;
}
interface ActiveSlotLabelDrag {
  readonly selectorId: number;
  readonly timelineId: number;
  readonly key: string;
  readonly startY: number;
  readonly altKey: boolean;
  slotIndex: number;
  moved: boolean;
}
const filmstripCache = new FilmstripCache();
let lastTrackHitZones: TrackHitZone[] = [];
let lastFilmstripScrubZones: FilmstripScrubZone[] = [];
let lastSlotCursorZones: SlotCursorHitZone[] = [];
let lastSlotBlendZones: SlotBlendToggleZone[] = [];
let activeFilmstripZone: FilmstripScrubZone | null = null;
let activeSlotZone: SlotCursorHitZone | null = null;
let activeSlotLabelDrag: ActiveSlotLabelDrag | null = null;
let lastHandleScreenPos = new Map<string, readonly [number, number]>();
let hoveredTrackKey: string | null = null;
let hoveredSlotKey: string | null = null;
let hoveredBlendKey: string | null = null;

// Pure UI weight-shortcut memory (Mute/Unmute preserves hand-tuned weights; Solo/Un-Solo restores mix)
const lastNonZeroSlotWeight = new Map<string, number>();
const preSoloWeights = new Map<number, ReadonlyMap<number, number>>();

function toggleSlotMute(selectorId: number, timelineId: number, slotKey: string): void {
  const slots = controller.getFrameSelectorSlots(selectorId);
  const target = slots.find((s) => s.timelineId === timelineId);
  if (!target) return;
  preSoloWeights.delete(selectorId);
  if (target.weight > 0) {
    lastNonZeroSlotWeight.set(slotKey, target.weight);
    controller.patchFrameSelectorSlots(selectorId, [{ timelineId, weight: 0 }]);
  } else {
    const restoreW = lastNonZeroSlotWeight.get(slotKey) ?? 1000;
    controller.patchFrameSelectorSlots(selectorId, [{ timelineId, weight: restoreW }]);
  }
}

function toggleSlotSolo(selectorId: number, timelineId: number): void {
  const slots = controller.getFrameSelectorSlots(selectorId);
  const target = slots.find((s) => s.timelineId === timelineId);
  if (!target) return;
  const alreadySolo =
    target.weight > 0 && slots.every((s) => s.timelineId === timelineId || s.weight === 0);
  const saved = preSoloWeights.get(selectorId);
  if (alreadySolo && saved) {
    controller.patchFrameSelectorSlots(
      selectorId,
      slots.map((s) => ({ timelineId: s.timelineId, weight: saved.get(s.timelineId) ?? s.weight })),
    );
    preSoloWeights.delete(selectorId);
    return;
  }
  const snapshot = new Map<number, number>();
  for (const s of slots) {
    snapshot.set(s.timelineId, s.weight);
    if (s.weight > 0) {
      lastNonZeroSlotWeight.set(`slot:${selectorId}:${s.timelineId}`, s.weight);
    }
  }
  preSoloWeights.set(selectorId, snapshot);
  controller.patchFrameSelectorSlots(
    selectorId,
    slots.map((s) => ({ timelineId: s.timelineId, weight: s.timelineId === timelineId ? 1000 : 0 })),
  );
}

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

interface CrumbMenuOption {
  readonly label: string;
  readonly tag?: string;
  readonly tagClass?: 'locked' | 'asset';
  readonly active?: boolean;
  readonly disabled?: boolean;
  readonly onSelect: () => void;
}

interface CrumbMenuSection {
  readonly heading: string;
  readonly items: readonly CrumbMenuOption[];
}

let openCrumbMenuEl: HTMLDivElement | null = null;
let openCrumbMenuIdx: number | null = null;

function closeCrumbMenu(restoreBtnClass = true): void {
  if (openCrumbMenuEl) {
    openCrumbMenuEl.remove();
    openCrumbMenuEl = null;
  }
  openCrumbMenuIdx = null;
  if (restoreBtnClass) {
    zoomBreadcrumb.querySelectorAll('.crumb-caret.open').forEach((el) => {
      el.classList.remove('open');
    });
  }
}

function applyCrumbNavigation(expandNodeId?: number): void {
  if (expandNodeId !== undefined) {
    expandedSceneGroups.add(expandNodeId);
  }
  closeCrumbMenu();
  syncFeedbackIfChanged(true);
  needsRedraw = true;
  updateChrome();
  renderTimelineTray();
  renderDrawer();
}

function describeNodeBadge(node: SceneNode): { text: string; cls?: 'locked' | 'asset' } {
  const sealedSelf = Boolean(node.sealed);
  const sealedInherited = !sealedSelf && controller.isNodeSealed(node.id);
  if (sealedSelf) return { text: '已封口', cls: 'locked' };
  if (sealedInherited) return { text: '继承封口', cls: 'locked' };
  if (node.assetRef !== undefined) return { text: `资产#${node.assetRef}`, cls: 'asset' };
  if (!node.visible) return { text: '隐藏' };
  if (node.payload.kind === 'empty') return { text: `${node.children.length} 子项` };
  if (node.payload.kind === 'faces') return { text: `${node.payload.faceIds.length} 面` };
  if (node.payload.kind === 'edges') return { text: `${node.payload.edgeIds.length} 线` };
  return { text: `M#${node.payload.matterId}` };
}

function buildCrumbMenuSections(scope: ZoomScope, idx: number): CrumbMenuSection[] {
  const stack = controller.zoomStack;
  const nextScope = stack[idx + 1];
  const sections: CrumbMenuSection[] = [];

  if (scope.domain === 'world') {
    const root = controller.world.scene;
    const rootBadge = describeNodeBadge(root);
    const rootSealed = controller.isNodeSealed(root.id);
    sections.push({
      heading: '场景根（钻入内部）',
      items: [
        {
          label: controller.describeSceneNode(root),
          tag: rootBadge.text,
          tagClass: rootBadge.cls,
          active: nextScope?.domain === 'sceneNode' && nextScope.nodeId === root.id,
          disabled: rootSealed,
          onSelect: () => {
            controller.diveInto({
              domain: 'sceneNode',
              nodeId: root.id,
              assetRef: root.assetRef,
              label: controller.describeSceneNode(root),
            });
            applyCrumbNavigation(root.id);
          },
        },
      ],
    });

    const tls = controller.getActionTimelines();
    if (tls.length > 0) {
      sections.push({
        heading: '时间线（直达 L1）',
        items: tls.map((tl) => ({
          label: tl.name,
          tag: rootSealed ? '已封口' : `${tl.tracks?.length ?? 0} 轨`,
          tagClass: rootSealed ? ('locked' as const) : undefined,
          active: nextScope?.domain === 'timeline' && nextScope.timelineId === tl.id,
          disabled: rootSealed,
          onSelect: () => {
            controller.openTimelineLevel(tl.id, 1);
            applyCrumbNavigation(root.id);
          },
        })),
      });
    }
    return sections;
  }

  if (scope.domain === 'sceneNode') {
    const node = findSceneNode(controller.world.scene, scope.nodeId);
    if (!node) return sections;
    const childItems: CrumbMenuOption[] = node.children.map((child) => {
      const badge = describeNodeBadge(child);
      const locked = controller.isNodeSealed(child.id);
      return {
        label: controller.describeSceneNode(child),
        tag: badge.text,
        tagClass: badge.cls,
        active: nextScope?.domain === 'sceneNode' && nextScope.nodeId === child.id,
        disabled: locked,
        onSelect: () => {
          controller.diveInto({
            domain: 'sceneNode',
            nodeId: child.id,
            assetRef: child.assetRef,
            label: controller.describeSceneNode(child),
          });
          applyCrumbNavigation(child.id);
        },
      };
    });
    if (childItems.length > 0) {
      sections.push({ heading: `子节点（${childItems.length}）`, items: childItems });
    }

    const tls = controller.getActionTimelines();
    if (tls.length > 0 && node.id === controller.rootAssetNodeId) {
      const rootSealed = controller.isNodeSealed(node.id);
      sections.push({
        heading: '时间线（直达 L1）',
        items: tls.map((tl) => ({
          label: tl.name,
          tag: rootSealed ? '已封口' : `${tl.tracks?.length ?? 0} 轨`,
          tagClass: rootSealed ? ('locked' as const) : undefined,
          active: nextScope?.domain === 'timeline' && nextScope.timelineId === tl.id,
          disabled: rootSealed,
          onSelect: () => {
            controller.openTimelineLevel(tl.id, 1);
            applyCrumbNavigation(node.id);
          },
        })),
      });
    }
    return sections;
  }

  if (scope.domain === 'timeline') {
    const tls = controller.getActionTimelines();
    const activeTl = tls.find((t) => t.id === scope.timelineId) ?? null;

    if (scope.level === 1 && tls.length > 0) {
      sections.push({
        heading: '切换时间线（L1）',
        items: tls.map((tl) => ({
          label: tl.name,
          tag: tl.id === scope.timelineId ? '当前' : `${tl.tracks?.length ?? 0} 轨`,
          active: tl.id === scope.timelineId,
          onSelect: () => {
            controller.openTimelineLevel(tl.id, 1);
            applyCrumbNavigation();
          },
        })),
      });
    }

    const tracks = activeTl?.tracks ?? [];
    if (activeTl && tracks.length > 0) {
      sections.push({
        heading: scope.level === 2 ? '切换轨道（L2）' : '展开轨道曲线（L2）',
        items: tracks.map((tr) => {
          const key = trackTargetCanonicalKey(tr.target);
          return {
            label: key,
            tag: tr.domain === 'isomorphic' ? '连续' : '离散',
            active:
              (scope.level === 2 && scope.trackTargetKey === key) ||
              (nextScope?.domain === 'timeline' &&
                nextScope.level === 2 &&
                nextScope.trackTargetKey === key),
            onSelect: () => {
              controller.openTimelineLevel(activeTl.id, 2, key);
              applyCrumbNavigation();
            },
          };
        }),
      });
    }
    return sections;
  }

  return sections;
}

function toggleCrumbMenu(anchor: HTMLElement, scope: ZoomScope, idx: number): void {
  if (openCrumbMenuIdx === idx) {
    closeCrumbMenu();
    return;
  }
  closeCrumbMenu();

  const sections = buildCrumbMenuSections(scope, idx);
  const totalItems = sections.reduce((sum, s) => sum + s.items.length, 0);

  const menu = document.createElement('div');
  menu.className = 'crumb-menu';
  menu.setAttribute('role', 'menu');

  const list = document.createElement('div');
  list.className = 'crumb-menu-list';

  const renderList = (query: string): void => {
    list.innerHTML = '';
    const q = query.trim().toLowerCase();
    let renderedSections = 0;

    for (const sec of sections) {
      const filtered = q
        ? sec.items.filter(
            (it) =>
              it.label.toLowerCase().includes(q) ||
              (it.tag ? it.tag.toLowerCase().includes(q) : false),
          )
        : sec.items;
      if (filtered.length === 0) continue;

      if (renderedSections > 0) {
        const sep = document.createElement('div');
        sep.className = 'crumb-menu-sep';
        list.appendChild(sep);
      }
      renderedSections += 1;

      const heading = document.createElement('div');
      heading.className = 'crumb-menu-heading';
      heading.textContent = sec.heading;
      list.appendChild(heading);

      for (const item of filtered) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `crumb-menu-item${item.active ? ' active' : ''}`;
        btn.disabled = Boolean(item.disabled);
        btn.setAttribute('role', 'menuitem');

        const lbl = document.createElement('span');
        lbl.className = 'crumb-menu-label';
        lbl.textContent = item.label;
        btn.appendChild(lbl);

        if (item.tag) {
          const tag = document.createElement('span');
          tag.className = `crumb-menu-tag${item.tagClass ? ` ${item.tagClass}` : ''}`;
          tag.textContent = item.tag;
          btn.appendChild(tag);
        }

        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          item.onSelect();
        });
        list.appendChild(btn);
      }
    }

    if (renderedSections === 0) {
      const empty = document.createElement('div');
      empty.className = 'crumb-menu-empty';
      empty.textContent = totalItems === 0 ? '无下级可选项' : '无匹配项';
      list.appendChild(empty);
    }
  };

  let filterInput: HTMLInputElement | null = null;
  if (totalItems > 6) {
    filterInput = document.createElement('input');
    filterInput.type = 'search';
    filterInput.className = 'crumb-menu-filter';
    filterInput.placeholder = '筛选节点 / 轨道…';
    filterInput.addEventListener('input', () => renderList(filterInput!.value));
    filterInput.addEventListener('click', (ev) => ev.stopPropagation());
    menu.appendChild(filterInput);
  }

  renderList('');
  menu.appendChild(list);
  document.body.appendChild(menu);

  const rect = anchor.getBoundingClientRect();
  const menuW = Math.min(320, Math.max(228, menu.offsetWidth));
  const left = Math.max(8, Math.min(window.innerWidth - menuW - 8, rect.left));
  menu.style.left = `${left}px`;
  menu.style.top = `${rect.bottom + 6}px`;

  anchor.classList.add('open');
  openCrumbMenuEl = menu;
  openCrumbMenuIdx = idx;

  if (filterInput) {
    requestAnimationFrame(() => filterInput?.focus());
  }
}

function renderBreadcrumb(): void {
  closeCrumbMenu();
  zoomBreadcrumb.innerHTML = '';
  const stack = controller.zoomStack;
  stack.forEach((scope, idx) => {
    if (idx > 0) {
      const sep = document.createElement('span');
      sep.className = 'crumb-sep';
      sep.textContent = '/';
      zoomBreadcrumb.appendChild(sep);
    }
    const seg = document.createElement('span');
    seg.className = 'crumb-seg';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `crumb-btn${idx === stack.length - 1 ? ' current' : ''}`;
    btn.textContent = scope.label;
    btn.title = `${scope.domain}: ${scope.label}`;
    if (idx < stack.length - 1) {
      btn.addEventListener('click', () => {
        controller.jumpToBreadcrumb(idx);
        applyCrumbNavigation();
      });
    }
    seg.appendChild(btn);

    const hasMenu = buildCrumbMenuSections(scope, idx).some((s) => s.items.length > 0);
    if (hasMenu) {
      const caret = document.createElement('button');
      caret.type = 'button';
      caret.className = 'crumb-caret';
      caret.textContent = '▾';
      caret.title = `选择「${scope.label}」下的目标`;
      caret.setAttribute('aria-haspopup', 'menu');
      caret.addEventListener('click', (ev) => {
        ev.stopPropagation();
        toggleCrumbMenu(caret, scope, idx);
      });
      seg.appendChild(caret);
    }

    zoomBreadcrumb.appendChild(seg);
  });
  btnZoomEsc.classList.toggle('hidden', stack.length <= 1);
}

function updateChrome(): void {
  const hasProof = controller.descriptor.liveReadout === 'exact_3d_proof';
  const hasTimelines = controller.getActionTimelines().length > 0;
  navProof.classList.toggle('hidden', !hasProof);
  navProof.classList.toggle('active', activeTab === 'proof');
  navTimeline.classList.toggle('hidden', !hasTimelines);
  navTimeline.classList.toggle('active', controller.timelineExpandLevel > 0);
  navAi.classList.toggle('active', activeTab === 'ai');
  navCode.classList.toggle('active', activeTab === 'code');
  navTree.classList.toggle('active', activeTab === 'tree');
  if (!hasProof && activeTab === 'proof') {
    activeTab = null;
  }

  btnGuides.classList.toggle('active', showVisualGuides);
  const inside = controller.isInsideAsset;
  btnInteriorToggle.textContent = inside ? '退回外部' : '展开内部';
  btnInteriorToggle.classList.toggle('active', inside);
  btnSealLock.textContent = controller.assetSealed ? '已封口' : '未封口';
  btnSealLock.classList.toggle('btn-amber-outline', controller.assetSealed);
  btnPlay.textContent = playing ? '暂停' : '播放';
  btnUndo.disabled = !controller.canUndo;
  btnRedo.disabled = !controller.canRedo;
  btnUndo.title = controller.nextUndoLabel
    ? `撤销：${controller.nextUndoLabel} (⌘/Ctrl+Z)`
    : '撤销 (⌘/Ctrl+Z)';
  btnRedo.title = controller.nextRedoLabel
    ? `重做：${controller.nextRedoLabel} (⌘/Ctrl+Shift+Z)`
    : '重做 (⌘/Ctrl+Shift+Z)';

  if (assetSelect.value !== controller.currentAssetId) {
    assetSelect.value = controller.currentAssetId;
  }

  if (activeTab === null) {
    drawerEl.classList.add('hidden');
  } else {
    drawerEl.classList.remove('hidden');
    drawerTitle.textContent =
      activeTab === 'proof'
        ? '精确 3D 理论与实证'
        : activeTab === 'ai'
          ? 'AI 审阅'
          : activeTab === 'code'
            ? '代码契约'
            : '结构真值';
  }

  timelineTray.classList.toggle('hidden', controller.timelineExpandLevel === 0);
  renderBreadcrumb();
  syncProposalStrip();
}

function selectStageAsset(id: StageAssetId): void {
  controller.selectAsset(id);
  lastNonZeroSlotWeight.clear();
  preSoloWeights.clear();
  expandedSceneGroups.clear();
  expandedSceneGroups.add(controller.rootAssetNodeId);
  lastNotifiedText = controller.lastFeedback.message;
  feedbackBar.classList.add('hidden');
  const desc = controller.descriptor;
  playing = desc.autoAnimate;
  showVisualGuides = desc.defaultShowGuides;
  if (desc.liveReadout === 'exact_3d_proof') {
    activeTab = 'proof';
  } else if (activeTab === 'proof') {
    activeTab = null;
  }
  animTick = 0;
  zoom = 1.0;
  needsRedraw = true;
  updateChrome();
  renderTimelineTray();
  renderDrawer();
}

function renderDrawer(): void {
  if (activeTab === null) return;
  drawerBody.innerHTML = '';

  if (activeTab === 'proof') {
    renderExact3DProofPanel();
  } else if (activeTab === 'ai') {
    renderAiReviewPanel();
  } else if (activeTab === 'code') {
    renderCodeContractPanel();
  } else {
    renderStructureTruthPanel();
  }
}

// ---------------------------------------------------------------------------
// Tab 0: 精确 3D 理论与实证 (Live Proof Ledger, Presets & 121-Point Sweep)
// ---------------------------------------------------------------------------

function fmtErr(n: number): string {
  if (!Number.isFinite(n)) return 'NaN';
  if (n === 0) return '0.000';
  if (Math.abs(n) < 1e-4) return n.toExponential(2);
  return n.toFixed(3);
}

interface Exact3DDemoState {
  phaseIndex: 1 | 2 | 3 | 4;
  phaseTitle: string;
  phaseSub: string;
  yawMilli: number;
  pitchMilli: number;
  activeH: boolean;
  activeV: boolean;
}

function getExact3DDemoState(tick: number): Exact3DDemoState {
  // 18-second (1080 frames @ 60fps) choreographed loop proving true multi-timeline fusion
  const t = ((tick % 1080) + 1080) % 1080;
  if (t < 240) {
    // Phase 1: OrthoView_H plays solo (β = 0°), proving H timeline is a pure 2D animation
    const u = t / 240;
    const yawMilli = Math.round(Math.sin(u * Math.PI * 2) * 800);
    return {
      phaseIndex: 1,
      phaseTitle: '阶段 1/4 · 仅播放时间线 OrthoView_H',
      phaseSub: 'Selector_V 锁定 0°（纯 2D 水平动画 · 误差均为 0）',
      yawMilli,
      pitchMilli: 0,
      activeH: true,
      activeV: false,
    };
  }
  if (t < 480) {
    // Phase 2: OrthoView_V plays solo (α = 0°), proving V timeline is a pure 2D animation
    const u = (t - 240) / 240;
    const pitchMilli = Math.round(Math.sin(u * Math.PI * 2) * 780);
    return {
      phaseIndex: 2,
      phaseTitle: '阶段 2/4 · 仅播放时间线 OrthoView_V',
      phaseSub: 'Selector_H 锁定 0°（纯 2D 俯仰动画 · 误差均为 0）',
      yawMilli: 0,
      pitchMilli,
      activeH: false,
      activeV: true,
    };
  }
  if (t < 900) {
    // Phase 3: Dual independent timelines playing asynchronously (Lissajous fusion)
    const u = (t - 480) / 420;
    const yawMilli = Math.round(Math.sin(u * Math.PI * 2 * 2) * 760);
    const pitchMilli = Math.round(Math.sin(u * Math.PI * 2 * 3 + 0.55) * 740);
    return {
      phaseIndex: 3,
      phaseTitle: '阶段 3/4 · 双时间线异步实时融合 H(t) ⊕ V(t)',
      phaseSub: '两条纯 2D 时间线独立播放，斜角处红虚线剧烈漂移而 mo2d 仍为零误差',
      yawMilli,
      pitchMilli,
      activeH: true,
      activeV: true,
    };
  }
  // Phase 4: Ease into dramatic oblique cross-term angle for clear visual inspection
  const u = (t - 900) / 180;
  const yawMilli = Math.round(680 + Math.sin(u * Math.PI * 2) * 80);
  const pitchMilli = Math.round(740 + Math.cos(u * Math.PI * 2) * 65);
  return {
    phaseIndex: 4,
    phaseTitle: '阶段 4/4 · 斜角极值对比停留',
    phaseSub: '直观核对红虚线误差箭头与定理 5.7 预测值 Δy',
    yawMilli,
    pitchMilli,
    activeH: true,
    activeV: true,
  };
}

function pauseExact3DAutoPlay(): void {
  if (playing && controller.descriptor.liveReadout === 'exact_3d_proof') {
    playing = false;
    updateChrome();
  }
}

function syncProofDrawerLiveReadouts(proof: Exact3DProofTelemetry): void {
  if (activeTab !== 'proof') return;
  const pv = controller.world.portValues;
  const yawSlider = drawerBody.querySelector<HTMLInputElement>('input[data-p-port="1"]');
  const pitchSlider = drawerBody.querySelector<HTMLInputElement>('input[data-p-port="2"]');
  if (yawSlider && document.activeElement !== yawSlider) yawSlider.value = String(pv[1] ?? 520);
  if (pitchSlider && document.activeElement !== pitchSlider) pitchSlider.value = String(pv[2] ?? 480);

  const roYaw = drawerBody.querySelector('[data-p-readout="yaw"]');
  const roPitch = drawerBody.querySelector('[data-p-readout="pitch"]');
  if (roYaw) roYaw.textContent = `${proof.yawDeg.toFixed(1)}°`;
  if (roPitch) roPitch.textContent = `${proof.pitchDeg.toFixed(1)}°`;

  const demo = getExact3DDemoState(animTick);
  const phTitle = drawerBody.querySelector('[data-proof-phase-title]');
  const phSub = drawerBody.querySelector('[data-proof-phase-sub]');
  const phBtn = drawerBody.querySelector<HTMLButtonElement>('[data-proof-play-toggle]');
  if (phTitle) phTitle.textContent = playing ? demo.phaseTitle : '手动拖拽时间线采样模式';
  if (phSub) {
    const hTick = proof.timelines.find((t) => t.id === 'H')?.tick ?? Math.round(((pv[1] ?? 0) + 1000) * 0.5);
    const vTick = proof.timelines.find((t) => t.id === 'V')?.tick ?? Math.round(((pv[2] ?? 0) + 1000) * 0.5);
    phSub.textContent = playing
      ? `${demo.phaseSub}`
      : `OrthoView_H: tick ${hTick} · OrthoView_V: tick ${vTick}`;
  }
  if (phBtn) {
    phBtn.textContent = playing ? '⏸ 暂停演示' : '▶ 播放融合';
    phBtn.classList.toggle('playing', playing);
  }

  const setText = (sel: string, txt: string, cls?: string) => {
    const el = drawerBody.querySelector(sel);
    if (!el) return;
    el.textContent = txt;
    if (cls) el.className = cls;
  };
  const rigidMode = proof.depthMode !== 2 && proof.artisticDelta === 0 && proof.perspStrength === 0;
  setText(
    '[data-thm-val="iso"]',
    `差 ${proof.isometryMaxErrSq.toExponential(1)}`,
    'theorem-val ok',
  );
  setText(
    '[data-thm-val="estz"]',
    `max|ẑ-z₀| = ${fmtErr(proof.estZMaxErr)}`,
    `theorem-val ${proof.estZMaxErr < 1e-4 ? 'ok' : proof.depthMode === 2 ? 'err' : 'warn'}`,
  );
  setText(
    '[data-thm-val="carrier"]',
    `err = ${fmtErr(proof.carrierMaxErr)}`,
    `theorem-val ${proof.carrierMaxErr < 1e-4 ? 'ok' : rigidMode ? 'err' : 'warn'}`,
  );
  setText(
    '[data-thm-val="axis"]',
    `轴差 ${fmtErr(Math.max(proof.axisErrH, proof.axisErrV))}`,
    'theorem-val ok',
  );
  setText(
    '[data-thm-val="bound"]',
    `比值 ${proof.boundRatio.toFixed(3)} ≤ 1`,
    `theorem-val ${proof.boundSatisfied ? 'ok' : 'err'}`,
  );
  setText(
    '[data-thm-val="naive"]',
    `吻合 ${fmtErr(proof.naiveFormulaMismatch)}`,
    'theorem-val ok',
  );
  if (proof.witness) {
    const w = proof.witness;
    setText('[data-wit="p0"]', `(${w.x0.toFixed(0)}, ${w.y0.toFixed(0)}, ${w.z0.toFixed(0)})`);
    setText('[data-wit="zhat"]', `${w.zHat.toFixed(2)} (${fmtErr(w.zErr)})`);
    setText('[data-wit="truth"]', `(${w.trueXY[0].toFixed(1)}, ${w.trueXY[1].toFixed(1)})`);
    setText('[data-wit="carrier"]', `(${w.carrierXY[0].toFixed(1)}, ${w.carrierXY[1].toFixed(1)}) · ${fmtErr(w.carrierErr)}`);
    setText('[data-wit="naive"]', `(${w.naiveXY[0].toFixed(1)}, ${w.naiveXY[1].toFixed(1)}) · ${fmtErr(w.naiveErr)}`);
    setText('[data-wit="formula"]', `${w.formulaErrY.toFixed(2)} (吻合差 ${fmtErr(w.formulaMismatch)})`);
  }
}

function syncProofHud(proof: Exact3DProofTelemetry | undefined): void {
  if (!proof) {
    proofHud.classList.add('hidden');
    return;
  }
  proofHud.classList.remove('hidden');
  const isRigidExact = proof.depthMode !== 2 && proof.artisticDelta === 0 && proof.perspStrength === 0;
  const carrierCls =
    proof.carrierMaxErr < 1e-5 ? 'ok' : isRigidExact ? 'err' : 'warn';
  const zCls = proof.estZMaxErr < 1e-5 ? 'ok' : proof.depthMode === 2 ? 'err' : 'warn';
  const boundCls = proof.boundSatisfied ? 'ok' : 'err';
  const hTick = proof.timelines.find((t) => t.id === 'H')?.tick ?? Math.round((proof.yawDeg / 90 + 1) * 500);
  const vTick = proof.timelines.find((t) => t.id === 'V')?.tick ?? Math.round((proof.pitchDeg / 75 + 1) * 500);

  proofHud.innerHTML = `
    <div class="proof-hud-head">
      <span class="proof-hud-title">实时误差对表（${proof.vertexCount} 顶点）</span>
      <span class="proof-hud-angles">H:${hTick} · V:${vTick}</span>
    </div>
    <div class="proof-hud-row">
      <span class="proof-hud-label">estZ 闭式提深误差</span>
      <span class="proof-hud-val ${zCls}">${fmtErr(proof.estZMaxErr)}${proof.depthMode === 2 ? ' (未提深)' : ''}</span>
    </div>
    <div class="proof-hud-row">
      <span class="proof-hud-label">mo2d 载波融合误差</span>
      <span class="proof-hud-val ${carrierCls}">${fmtErr(proof.carrierMaxErr)}${proof.carrierMaxErr < 1e-5 ? ' ✓ 精确' : ''}</span>
    </div>
    <div class="proof-hud-row">
      <span class="proof-hud-label">纯 2D 加法实测误差</span>
      <span class="proof-hud-val ${proof.naiveMaxErr > 5 ? 'err' : 'ok'}">${fmtErr(proof.naiveMaxErr)}</span>
    </div>
    <div class="proof-hud-row">
      <span class="proof-hud-label">定理 5.7 公式预测误差</span>
      <span class="proof-hud-val">${fmtErr(proof.naiveFormulaMaxErr)}</span>
    </div>
    <div class="proof-hud-row">
      <span class="proof-hud-label">主轴忠实 / 有界不等式</span>
      <span class="proof-hud-val ${boundCls}">${fmtErr(Math.max(proof.axisErrH, proof.axisErrV))} · ${proof.boundSatisfied ? '≤ 上界 ✓' : '越界'}</span>
    </div>
    <div class="proof-hud-foot">绿线=真值3D · 实体=mo2d · 红虚线=纯加法</div>
  `;
}

function applyExact3DPreset(presetIdx: 0 | 1 | 2): void {
  pauseExact3DAutoPlay();
  controller.runHistoryBatch(`切换精确 3D 预设 #${presetIdx + 1}`, () => {
    controller.drivePort(6, presetIdx);
    if (presetIdx === 0) {
      // Precision Orrery Cube — clean overlay proving zero rigid error
      controller.drivePort(1, 520);
      controller.drivePort(2, 480);
      controller.drivePort(3, 0);
      controller.drivePort(4, 0);
      controller.drivePort(5, 0);
      controller.drivePort(7, 0);
    } else if (presetIdx === 1) {
      // Extreme oblique cross-term angle — side-by-side 3-way proof
      controller.drivePort(1, 740);
      controller.drivePort(2, 760);
      controller.drivePort(3, 1);
      controller.drivePort(4, 0);
      controller.drivePort(5, 0);
      controller.drivePort(7, 0);
    } else {
      // Non-rigid hand-drawn artistic deviation — proves Thm 5.5 & 5.6
      controller.drivePort(1, 520);
      controller.drivePort(2, 480);
      controller.drivePort(3, 0);
      controller.drivePort(4, 720);
      controller.drivePort(5, 0);
      controller.drivePort(7, 0);
    }
  });
  needsRedraw = true;
  updateChrome();
  renderDrawer();
}

function renderSweepHeatmapSvg(
  cells: ReturnType<typeof runExact3DGridSweep>['cells'],
  yawDegs: readonly number[],
  pitchDegs: readonly number[],
  pick: 'carrier' | 'naive',
  maxScale: number,
  activeYawDeg: number,
  activePitchDeg: number,
): string {
  const cols = yawDegs.length;
  const rows = pitchDegs.length;
  const cellW = 14;
  const cellH = 11;
  const W = cols * cellW;
  const H = rows * cellH;
  const rects: string[] = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cell = cells[r * cols + c];
      const val = pick === 'carrier' ? cell.carrierMaxErr : cell.naiveMaxErr;
      const t = Math.max(0, Math.min(1, val / Math.max(1e-6, maxScale)));
      let fill: string;
      if (val < 1e-4) {
        fill = '#065f46'; // exact zero: deep emerald
      } else if (pick === 'carrier') {
        const lum = Math.round(52 + t * 140);
        fill = `rgba(245, 158, 11, ${(0.28 + t * 0.68).toFixed(2)})`;
        void lum;
      } else {
        fill = `rgba(244, 63, 94, ${(0.18 + t * 0.8).toFixed(2)})`;
      }
      const isCur =
        Math.abs(cell.yawDeg - activeYawDeg) < 7.6 &&
        Math.abs(cell.pitchDeg - activePitchDeg) < 6.1;
      const stroke = isCur ? ' stroke="#f8fafc" stroke-width="1.3"' : '';
      const tip = `α=${cell.yawDeg}°, β=${cell.pitchDeg}°: ${fmtErr(val)}`;
      rects.push(
        `<rect class="sweep-cell" data-yaw="${cell.yawDeg}" data-pitch="${cell.pitchDeg}" x="${c * cellW}" y="${r * cellH}" width="${cellW - 1}" height="${cellH - 1}" rx="1.5" fill="${fill}"${stroke}><title>${tip}</title></rect>`,
      );
    }
  }
  return `<svg class="sweep-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${pick === 'carrier' ? 'mo2d 载波误差热力图' : '纯加法误差热力图'}">${rects.join('')}</svg>`;
}

function renderExact3DProofPanel(): void {
  const frame = lastRenderedView;
  const proof = frame?.exact3DProof;
  if (!proof) {
    drawerBody.innerHTML = `<p class="section-hint">请切换到「06. 精确3D · 理论与实证」场景以查看实时数学证明与扫测对比。</p>`;
    return;
  }

  const pv = controller.world.portValues;
  const activePreset = pv[6] ?? 0;

  // Section 1: Multi-Timeline Playback & Practical Cases
  const demoState = getExact3DDemoState(animTick);
  const hTick = proof.timelines.find((t) => t.id === 'H')?.tick ?? Math.round(((pv[1] ?? 0) + 1000) * 0.5);
  const vTick = proof.timelines.find((t) => t.id === 'V')?.tick ?? Math.round(((pv[2] ?? 0) + 1000) * 0.5);
  const ctrlSec = document.createElement('div');
  ctrlSec.className = 'panel-section';
  ctrlSec.innerHTML = `
    <div class="section-head">
      <h3 class="section-title">多时间线融合演示</h3>
      <span class="section-meta">${proof.vertexCount} 顶点</span>
    </div>
    <div class="proof-playback-bar">
      <div class="proof-phase-info">
        <span class="proof-phase-title" data-proof-phase-title>${playing ? demoState.phaseTitle : '手动拖拽时间线采样模式'}</span>
        <span class="proof-phase-sub" data-proof-phase-sub>${playing ? demoState.phaseSub : `OrthoView_H: tick ${hTick} · OrthoView_V: tick ${vTick}`}</span>
      </div>
      <button type="button" class="proof-play-btn${playing ? ' playing' : ''}" data-proof-play-toggle>${playing ? '⏸ 暂停演示' : '▶ 播放融合'}</button>
    </div>
    <p class="section-hint">仅输入两条纯 2D 动画时间线 OrthoView_H 与 OrthoView_V，不直接传入 z₀；◆ 标记为 estZ 实际采样的关键帧。</p>
    <div class="segmented" role="group" aria-label="实证案例预设">
      <button type="button" class="seg-btn${activePreset === 0 ? ' active' : ''}" data-preset="0">精密星仪</button>
      <button type="button" class="seg-btn${activePreset === 1 ? ' active' : ''}" data-preset="1">斜角极值</button>
      <button type="button" class="seg-btn${activePreset === 2 ? ' active' : ''}" data-preset="2">手绘非刚体</button>
    </div>
    <div class="port-list">
      <div class="port-row">
        <div class="port-label-row"><span class="port-name">画布对照模式</span><span class="port-value">${proof.mode === 0 ? '叠合' : proof.mode === 1 ? '三方并排' : '纯享'}</span></div>
        <div class="segmented">
          <button type="button" class="seg-btn${proof.mode === 0 ? ' active' : ''}" data-pmode="0">叠合误差场</button>
          <button type="button" class="seg-btn${proof.mode === 1 ? ' active' : ''}" data-pmode="1">并排三方对照</button>
          <button type="button" class="seg-btn${proof.mode === 2 ? ' active' : ''}" data-pmode="2">纯享3D</button>
        </div>
      </div>
      <div class="port-row">
        <div class="port-label-row"><span class="port-name">深度来源（验证 estZ 反解）</span><span class="port-value">${proof.estZSampleCount} 视图</span></div>
        <div class="segmented">
          <button type="button" class="seg-btn${proof.depthMode === 0 ? ' active' : ''}" data-dmode="0">最小二乘 estZ</button>
          <button type="button" class="seg-btn${proof.depthMode === 1 ? ' active' : ''}" data-dmode="1">单角 H 提深</button>
          <button type="button" class="seg-btn${proof.depthMode === 2 ? ' active' : ''}" data-dmode="2">扁平 zRef=0</button>
        </div>
      </div>
      <div class="port-row">
        <div class="port-label-row"><span class="port-name">OrthoView_H 游标 (α)</span><span class="port-value" data-p-readout="yaw">${proof.yawDeg.toFixed(1)}°</span></div>
        <input type="range" class="port-slider" min="-1000" max="1000" step="1" value="${pv[1] ?? 520}" data-p-port="1" />
      </div>
      <div class="port-row">
        <div class="port-label-row"><span class="port-name">OrthoView_V 游标 (β)</span><span class="port-value" data-p-readout="pitch">${proof.pitchDeg.toFixed(1)}°</span></div>
        <input type="range" class="port-slider" min="-1000" max="1000" step="1" value="${pv[2] ?? 480}" data-p-port="2" />
      </div>
      <div class="port-row">
        <div class="port-label-row"><span class="port-name">手绘非刚体艺术形变 (δ)</span><span class="port-value" data-p-readout="art">${proof.artisticDelta}</span></div>
        <input type="range" class="port-slider" min="0" max="1000" step="10" value="${pv[4] ?? 0}" data-p-port="4" />
      </div>
      <div class="port-row">
        <div class="port-label-row"><span class="port-name">Stage3D 透视强度</span><span class="port-value" data-p-readout="persp">${proof.perspStrength}</span></div>
        <input type="range" class="port-slider" min="0" max="1000" step="10" value="${pv[7] ?? 0}" data-p-port="7" />
      </div>
    </div>
  `;
  drawerBody.appendChild(ctrlSec);

  ctrlSec.querySelector<HTMLButtonElement>('[data-proof-play-toggle]')?.addEventListener('click', () => {
    playing = !playing;
    updateChrome();
    needsRedraw = true;
    renderDrawer();
  });
  ctrlSec.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((b) => {
    b.addEventListener('click', () => applyExact3DPreset(Number(b.dataset.preset) as 0 | 1 | 2));
  });
  ctrlSec.querySelectorAll<HTMLButtonElement>('[data-pmode]').forEach((b) => {
    b.addEventListener('click', () => {
      controller.drivePort(3, Number(b.dataset.pmode));
      needsRedraw = true;
      window.requestAnimationFrame(() => renderDrawer());
    });
  });
  ctrlSec.querySelectorAll<HTMLButtonElement>('[data-dmode]').forEach((b) => {
    b.addEventListener('click', () => {
      controller.drivePort(5, Number(b.dataset.dmode));
      needsRedraw = true;
      window.requestAnimationFrame(() => renderDrawer());
    });
  });
  ctrlSec.querySelectorAll<HTMLInputElement>('input[data-p-port]').forEach((input) => {
    input.addEventListener('input', () => {
      const pid = Number(input.dataset.pPort);
      if (pid === 1 || pid === 2) pauseExact3DAutoPlay();
      const val = Number(input.value);
      controller.drivePort(pid, val);
      const roYaw = ctrlSec.querySelector('[data-p-readout="yaw"]');
      const roPitch = ctrlSec.querySelector('[data-p-readout="pitch"]');
      const roArt = ctrlSec.querySelector('[data-p-readout="art"]');
      const roPersp = ctrlSec.querySelector('[data-p-readout="persp"]');
      if (pid === 1 && roYaw) roYaw.textContent = `${((val / 1000) * 90).toFixed(1)}°`;
      if (pid === 2 && roPitch) roPitch.textContent = `${((val / 1000) * 75).toFixed(1)}°`;
      if (pid === 4 && roArt) roArt.textContent = String(val);
      if (pid === 7 && roPersp) roPersp.textContent = String(val);
      needsRedraw = true;
    });
    input.addEventListener('change', () => renderDrawer());
  });

  // Section 2: Worst-Case Landmark Witness Table
  if (proof.witness) {
    const w = proof.witness;
    const witSec = document.createElement('div');
    witSec.className = 'panel-section';
    witSec.innerHTML = `
      <div class="section-head">
        <h3 class="section-title">最劣误差特征点现场举证</h3>
        <span class="section-meta">${escapeHtml(w.label)}</span>
      </div>
      <table class="witness-table">
        <tr><th>真值 P₀ = (x₀, y₀, z₀)</th><td data-wit="p0">(${w.x0.toFixed(0)}, ${w.y0.toFixed(0)}, ${w.z0.toFixed(0)})</td></tr>
        <tr><th>纯 2D 反解 ẑ（误差）</th><td data-wit="zhat" style="color:${w.zErr < 1e-4 ? '#6ee7b7' : '#fda4af'}">${w.zHat.toFixed(2)} (${fmtErr(w.zErr)})</td></tr>
        <tr><th>真值 3D 投影</th><td data-wit="truth">(${w.trueXY[0].toFixed(1)}, ${w.trueXY[1].toFixed(1)})</td></tr>
        <tr><th>mo2d 载波融合（误差）</th><td data-wit="carrier" style="color:${w.carrierErr < 1e-4 ? '#6ee7b7' : '#fcd34d'}">(${w.carrierXY[0].toFixed(1)}, ${w.carrierXY[1].toFixed(1)}) · ${fmtErr(w.carrierErr)}</td></tr>
        <tr><th>纯 2D 加法（误差）</th><td data-wit="naive" style="color:${w.naiveErr > 2 ? '#fda4af' : '#6ee7b7'}">(${w.naiveXY[0].toFixed(1)}, ${w.naiveXY[1].toFixed(1)}) · ${fmtErr(w.naiveErr)}</td></tr>
        <tr><th>定理 5.7 预测 Δy</th><td data-wit="formula">${w.formulaErrY.toFixed(2)} (吻合差 ${fmtErr(w.formulaMismatch)})</td></tr>
      </table>
    `;
    drawerBody.appendChild(witSec);
  }

  // Section 3: Constructive Lean 4.14.0 Theoretical Proof Ledger
  const thmSec = document.createElement('div');
  thmSec.className = 'panel-section';
  const rigidMode = proof.depthMode !== 2 && proof.artisticDelta === 0 && proof.perspStrength === 0;
  thmSec.innerHTML = `
    <div class="section-head">
      <h3 class="section-title">形式化理论证明账本</h3>
      <span class="section-meta">Lean 4.14.0 · 0 sorry</span>
    </div>
    <pre class="proof-formula">P(α,β) = Φ(α,β) + diag(1,cos β)·δ_H(α) + diag(cos α,1)·δ_V(β)
Φ(α,β) = proj(R_x(β)·R_y(α)·(x₀, y₀, ẑ))
ẑ = [Σ sin α(x_H - x₀cos α) - Σ sin β(y_V - y₀cos β)] / (Σ sin²α + Σ sin²β)</pre>
    <div class="theorem-list">
      <div class="theorem-item">
        <div class="theorem-head">
          <span class="theorem-name">5.1 刚体旋转等距律 <span class="theorem-id">rotXYF_isometry</span></span>
          <span class="theorem-val ok" data-thm-val="iso">差 ${proof.isometryMaxErrSq.toExponential(1)}</span>
        </div>
        <div class="theorem-eq">‖R_x(β)·R_y(α)·P₀‖² = ‖P₀‖²（任意 α, β 无缩放漂移）</div>
      </div>
      <div class="theorem-item">
        <div class="theorem-head">
          <span class="theorem-name">5.2/5.3 闭式深度反解 <span class="theorem-id">least_squares_depth_exact</span></span>
          <span class="theorem-val ${proof.estZMaxErr < 1e-4 ? 'ok' : proof.depthMode === 2 ? 'err' : 'warn'}" data-thm-val="estz">max|ẑ-z₀| = ${fmtErr(proof.estZMaxErr)}</span>
        </div>
        <div class="theorem-eq">仅凭 2D 正交视图 H/V（分母 Σsin² = ${proof.estZDenom.toFixed(2)}）唯一还原隐藏深度 z₀。</div>
      </div>
      <div class="theorem-item">
        <div class="theorem-head">
          <span class="theorem-name">5.4 刚体零误差还原 <span class="theorem-id">carrier_exact_on_rigid_projections</span></span>
          <span class="theorem-val ${proof.carrierMaxErr < 1e-4 ? 'ok' : rigidMode ? 'err' : 'warn'}" data-thm-val="carrier">err = ${fmtErr(proof.carrierMaxErr)}</span>
        </div>
        <div class="theorem-eq">刚体投影输入下 δ_H = δ_V = 0 ⇒ 对所有 (α, β) 恒有 P(α,β) ≡ Φ(α,β)。</div>
      </div>
      <div class="theorem-item">
        <div class="theorem-head">
          <span class="theorem-name">5.5 双主轴忠实插值 <span class="theorem-id">carrier_interpolates_artistic_axes</span></span>
          <span class="theorem-val ok" data-thm-val="axis">轴差 ${fmtErr(Math.max(proof.axisErrH, proof.axisErrV))}</span>
        </div>
        <div class="theorem-eq">即便含非刚体手绘形变 δ &gt; 0，仍保证 P(α,0) = P_H(α) 且 P(0,β) = P_V(β)。</div>
      </div>
      <div class="theorem-item">
        <div class="theorem-head">
          <span class="theorem-name">5.6 斜角偏差严格有界 <span class="theorem-id">carrier_diagonal_residual_bound_sq</span></span>
          <span class="theorem-val ${proof.boundSatisfied ? 'ok' : 'err'}" data-thm-val="bound">比值 ${proof.boundRatio.toFixed(3)} ≤ 1</span>
        </div>
        <div class="theorem-eq">‖P - Φ‖² (${proof.boundLhsSq.toFixed(1)}) ≤ 2(‖δ_H‖² + ‖δ_V‖²) (${proof.boundRhsSq.toFixed(1)})，与物体半径无关。</div>
      </div>
      <div class="theorem-item">
        <div class="theorem-head">
          <span class="theorem-name">5.7 纯加法失真闭式解 <span class="theorem-id">naive_additive_exact_error</span></span>
          <span class="theorem-val ok" data-thm-val="naive">吻合 ${fmtErr(proof.naiveFormulaMismatch)}</span>
        </div>
        <div class="theorem-eq">Δ_err = (0, sin β·(sin α·x₀ + (1-cos α)·z₀))，精准解释红线斜角漂移。</div>
      </div>
    </div>
  `;
  drawerBody.appendChild(thmSec);

  // Section 4: Live 121-Point Grid Sweep Dual Heatmap (Click any cell to jump!)
  const sweep = runExact3DGridSweep(
    proof.rigRef,
    proof.depthMode,
    proof.artisticDelta,
    proof.perspStrength,
  );
  const heatScale = Math.max(10, sweep.worstNaiveErr, sweep.worstCarrierErr);
  const sweepSec = document.createElement('div');
  sweepSec.className = 'panel-section';
  sweepSec.innerHTML = `
    <div class="section-head">
      <h3 class="section-title">121 点半球扫测热力图</h3>
      <span class="section-meta" style="color:${sweep.allPassed ? '#6ee7b7' : '#fcd34d'}">${sweep.allPassed ? '全部定理通过 ✓' : '有偏置/非正交'}</span>
    </div>
    <p class="section-hint">遍历 α ∈ [-75°, +75°] × β ∈ [-60°, +60°] 共 121 组视角 × ${proof.vertexCount} 顶点。点击任意色块直接跳转该角度：</p>
    <div class="sweep-pair">
      <div class="sweep-box">
        <div class="sweep-cap"><span>mo2d 载波融合</span><span>max ${fmtErr(sweep.worstCarrierErr)}</span></div>
        ${renderSweepHeatmapSvg(sweep.cells, sweep.yawDegs, sweep.pitchDegs, 'carrier', heatScale, proof.yawDeg, proof.pitchDeg)}
      </div>
      <div class="sweep-box">
        <div class="sweep-cap"><span>纯 2D 加法混合</span><span>max ${fmtErr(sweep.worstNaiveErr)}</span></div>
        ${renderSweepHeatmapSvg(sweep.cells, sweep.yawDegs, sweep.pitchDegs, 'naive', heatScale, proof.yawDeg, proof.pitchDeg)}
      </div>
    </div>
    <div class="meta-line">平均误差：mo2d ${fmtErr(sweep.meanCarrierErr)} vs 纯加法 ${fmtErr(sweep.meanNaiveErr)} · 公式最大偏差 ${fmtErr(sweep.worstFormulaMismatch)}</div>
  `;
  drawerBody.appendChild(sweepSec);

  sweepSec.querySelectorAll<SVGRectElement>('.sweep-cell').forEach((rect) => {
    rect.addEventListener('click', () => {
      pauseExact3DAutoPlay();
      const yDeg = Number(rect.dataset.yaw);
      const pDeg = Number(rect.dataset.pitch);
      controller.drivePort(1, Math.round((yDeg / 90) * 1000));
      controller.drivePort(2, Math.round((pDeg / 75) * 1000));
      needsRedraw = true;
      window.requestAnimationFrame(() => renderDrawer());
    });
  });

  // Section 5: Workflow B — Human-Protected Residual Refinement surviving H/V Carrier Motion
  const wfSec = document.createElement('div');
  wfSec.className = 'panel-section';
  const resList = proof.protectedResiduals;
  const worstVid = proof.witness
    ? proof.rigRef.landmarks.find((l) => l.id === proof.witness!.id)?.vertexId
    : proof.rigRef.landmarks[0]?.vertexId;
  const resRowsHtml =
    resList.length === 0
      ? `<p class="section-hint">当前尚未锁定精修点。直接在画布拖拽任意 3D 顶点或点击下方按钮，锁定后的 (dx, dy) 残差会绑定当前视角 (α, β) 并在旋转时按高斯权重平滑过渡，禁止 AI 覆盖。</p>`
      : resList
          .map((r) => {
            const anchorMeta =
              r.yawDeg !== undefined && r.pitchDeg !== undefined
                ? ` · 锚点 (${r.yawDeg}°, ${r.pitchDeg}°) · 当前权重 ${r.weightPct}%`
                : ` · 全局 ${r.weightPct}%`;
            return `<div class="meta-line">🔒 ${escapeHtml(r.label)} (v${r.vertexId})：(${r.dx >= 0 ? '+' : ''}${r.dx}, ${r.dy >= 0 ? '+' : ''}${r.dy})${anchorMeta}</div>`;
          })
          .join('');
  wfSec.innerHTML = `
    <div class="section-head">
      <h3 class="section-title">工作流 B · 人类保护精修残差</h3>
      <span class="section-meta">${resList.length} 锁定点</span>
    </div>
    ${resRowsHtml}
    <div class="btn-row">
      <button type="button" class="btn-subtle btn-accent-outline" data-wfb-pin>锚定当前视角精修 (+48, -36)</button>
      <button type="button" class="btn-subtle btn-danger-outline" data-wfb-ai>AI 尝试覆盖</button>
      <button type="button" class="btn-subtle" data-wfb-clear${resList.length === 0 ? ' disabled' : ''}>清除残差</button>
    </div>
  `;
  drawerBody.appendChild(wfSec);

  wfSec.querySelector<HTMLButtonElement>('[data-wfb-pin]')?.addEventListener('click', () => {
    if (worstVid === undefined) return;
    pauseExact3DAutoPlay();
    controller.pinExact3DResidual(worstVid, 48, -36, {
      yawDeg: Math.round(proof.yawDeg),
      pitchDeg: Math.round(proof.pitchDeg),
    });
    syncFeedbackIfChanged();
    needsRedraw = true;
    renderDrawer();
  });
  wfSec.querySelector<HTMLButtonElement>('[data-wfb-ai]')?.addEventListener('click', () => {
    controller.forkAiProposal('touch_protected');
    controller.checkMergeProposal();
    syncFeedbackIfChanged();
    needsRedraw = true;
    renderDrawer();
  });
  wfSec.querySelector<HTMLButtonElement>('[data-wfb-clear]')?.addEventListener('click', () => {
    controller.clearExact3DResiduals();
    syncFeedbackIfChanged();
    needsRedraw = true;
    renderDrawer();
  });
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
      : '<p class="section-hint">双击展开资产内部后直接拖拽画布顶点，手修结果会自动折叠为净增量并锁定保护，供 AI 准确读取。</p>';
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

  // Contextual one-click demo buttons aligned with Whitepaper v9.1 showcases
  if (controller.currentAssetId === 'showcase/crimson_gallery') {
    const isTorn = (world.portValues[8] ?? 0) > 0;
    const isShown = (world.portValues[9] ?? 0) >= 500;
    const demoSec = document.createElement('div');
    demoSec.className = 'panel-section';
    demoSec.innerHTML = `
      <div class="section-head">
        <h3 class="section-title">快捷演示 · 母线绑定与阶跃显隐</h3>
      </div>
      <div class="btn-row">
        <button type="button" class="btn-subtle btn-accent-outline" data-demo-tear>${isTorn ? '合缝共边 (+c/-c)' : '撕开母线 (T_L/T_R)'}</button>
        <button type="button" class="btn-subtle" data-demo-reveal>${isShown ? '隐藏阶跃裂纹线' : '显现阶跃裂纹线'}</button>
      </div>
    `;
    demoSec.querySelector<HTMLButtonElement>('[data-demo-tear]')?.addEventListener('click', () => {
      controller.runHistoryBatch(isTorn ? '合缝共边 (+c/-c)' : '撕开母线 (T_L/T_R)', () => {
        controller.drivePort(8, isTorn ? 0 : 720);
      });
      needsRedraw = true;
      updateChrome();
      renderDrawer();
    });
    demoSec.querySelector<HTMLButtonElement>('[data-demo-reveal]')?.addEventListener('click', () => {
      controller.runHistoryBatch(isShown ? '隐藏阶跃裂纹线' : '显现阶跃裂纹线', () => {
        controller.drivePort(9, isShown ? 240 : 750);
      });
      needsRedraw = true;
      updateChrome();
      renderDrawer();
    });
    drawerBody.appendChild(demoSec);
  } else if (controller.currentAssetId === 'showcase/multiverse_dance') {
    const skel = world.matters.find((m) => m.kind === 'skeleton');
    const signStr = skel && skel.kind === 'skeleton' ? skel.bendSigns.map((s) => (s ? '+' : '-')).join(' ') : '+ - + -';
    const demoSec = document.createElement('div');
    demoSec.className = 'panel-section';
    demoSec.innerHTML = `
      <div class="section-head">
        <h3 class="section-title">快捷演示 · 骨骼 2 骨解析 IK</h3>
        <span class="section-meta">${escapeHtml(signStr)}</span>
      </div>
      <div class="btn-row">
        <button type="button" class="btn-subtle btn-accent-outline" data-demo-ik-flip>翻转肘/膝 IK 折向 (bendSigns)</button>
      </div>
    `;
    demoSec.querySelector<HTMLButtonElement>('[data-demo-ik-flip]')?.addEventListener('click', () => {
      controller.flipSkeletonBendSigns();
      syncFeedbackIfChanged();
      needsRedraw = true;
      renderDrawer();
    });
    drawerBody.appendChild(demoSec);
  }

  const verifySec = document.createElement('div');
  verifySec.className = 'panel-section';
  verifySec.innerHTML = `
    <div class="section-head">
      <h3 class="section-title">契约与权限验证</h3>
    </div>
    <p class="section-hint">核对封口资产边界后外部只读（不可钻入或篡改私有几何）、循环依赖会被拦截，以及美术升级后旧脚本零报错。</p>
    <div class="btn-row">
      <button type="button" class="btn-subtle btn-danger-outline" id="btn-test-driver">测试封口边界拦截</button>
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
    controller.setAssetSealed(true);
    const v0 = controller.world.complex.vertices[0]?.id ?? 1;
    controller.beginVertexDrag(v0);
    controller.stepVertexDrag(40, -25);
    controller.endVertexDrag();
    syncFeedbackIfChanged();
    needsRedraw = true;
    updateChrome();
    renderTimelineTray();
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
      <button type="button" class="btn-subtle btn-accent-outline" id="btn-import-mo2d">导入 .mo2d.json</button>
      <button type="button" class="btn-subtle" id="btn-export-png">导出 PNG 快照</button>
      <input type="file" id="input-import-mo2d" accept=".json,.mo2d.json,application/json" hidden />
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

  expSec.querySelector('#btn-export-png')?.addEventListener('click', () => {
    const fileName = `${controller.currentAssetId.replace(/^(showcase|@std)\//, '')}.png`;
    canvas.toBlob((blob) => {
      if (!blob) {
        showTransientNotice('导出 PNG 失败：画布暂不可读取。', 'rejected');
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);
      showTransientNotice(`已导出 ${fileName}`, 'ok');
    }, 'image/png');
  });

  const fileInput = expSec.querySelector('#input-import-mo2d') as HTMLInputElement | null;
  expSec.querySelector('#btn-import-mo2d')?.addEventListener('click', () => {
    fileInput?.click();
  });
  fileInput?.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    void file.text().then((text) => {
      const res = controller.importMo2dJson(text);
      showTransientNotice(res.message, res.ok ? 'ok' : 'rejected');
      needsRedraw = true;
      updateChrome();
      renderDrawer();
      fileInput.value = '';
    });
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
  const appendSceneRows = (
    nodes: readonly SceneNode[],
    depth: number,
    ancestorSealed: boolean,
  ): void => {
    for (const node of nodes) {
      const hasChildren = node.children.length > 0;
      const isExpanded = expandedSceneGroups.has(node.id);
      const isSelected = controller.selectedNodeId === node.id;
      const selfSealed = Boolean(node.sealed);
      const effectiveSealed = ancestorSealed || selfSealed;
      const baseLabel = controller.describeSceneNode(node);
      const label = node.assetRef !== undefined ? `[资产] ${baseLabel}` : baseLabel;

      const row = document.createElement('div');
      row.className = `scene-row${isSelected ? ' selected' : ''}`;
      row.style.paddingLeft = `${depth * 14}px`;
      row.innerHTML = `
        <div style="display:inline-flex;align-items:center;gap:4px;">
          ${
            hasChildren
              ? `<button type="button" class="scene-fold-btn" data-fold="${node.id}" aria-label="折叠或展开子节点">${isExpanded ? '▾' : '▸'}</button>`
              : '<span style="display:inline-block;width:18px;"></span>'
          }
          <input type="checkbox" ${node.visible ? 'checked' : ''} ${effectiveSealed ? 'disabled' : ''} aria-label="可见性 ${escapeHtml(label)}" />
        </div>
        <span class="scene-name" title="单击选中同步轨道 · 双击钻入该节点内部">${escapeHtml(label)}</span>
        <button type="button" class="scene-seal-btn${effectiveSealed ? ' sealed' : ''}" data-seal="${node.id}" ${ancestorSealed ? 'disabled' : ''} title="${
          ancestorSealed
            ? '父级节点已封口，该子节点继承只读边界'
            : selfSealed
              ? '点击解封该节点边界，允许双击进入内部编辑'
              : '点击封口该节点边界（仅该子树只读，父级与兄弟节点仍可编辑）'
        }">${ancestorSealed ? '继承封口' : selfSealed ? '已封口' : '封口'}</button>
        <select data-role="blend" ${effectiveSealed ? 'disabled' : ''} aria-label="混合模式 ${escapeHtml(label)}">
          ${(['normal', 'multiply', 'screen', 'add'] as const)
            .map((m) => `<option value="${m}"${node.blend === m ? ' selected' : ''}>${m}</option>`)
            .join('')}
        </select>
        <select data-role="clip" ${effectiveSealed ? 'disabled' : ''} aria-label="裁剪面 ${escapeHtml(label)}">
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

      row.querySelector<HTMLButtonElement>('[data-fold]')?.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (expandedSceneGroups.has(node.id)) expandedSceneGroups.delete(node.id);
        else expandedSceneGroups.add(node.id);
        renderDrawer();
      });

      row.querySelector<HTMLButtonElement>('[data-seal]')?.addEventListener('click', (ev) => {
        ev.stopPropagation();
        controller.setNodeSealed(node.id, !selfSealed);
        syncFeedbackIfChanged(true);
        needsRedraw = true;
        updateChrome();
        renderTimelineTray();
        renderDrawer();
      });

      const nameSpan = row.querySelector('.scene-name') as HTMLSpanElement;
      nameSpan.addEventListener('click', () => {
        controller.selectSceneNode(node.id);
        renderDrawer();
        renderTimelineTray();
      });
      nameSpan.addEventListener('dblclick', () => {
        const res = controller.diveInto({
          domain: 'sceneNode',
          nodeId: node.id,
          assetRef: node.assetRef,
          label: baseLabel,
        });
        if (res.ok && hasChildren) expandedSceneGroups.add(node.id);
        syncFeedbackIfChanged(true);
        updateChrome();
        renderDrawer();
        renderTimelineTray();
      });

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
      if (hasChildren && isExpanded) {
        appendSceneRows(node.children, depth + 1, effectiveSealed);
      }
    }
  };
  appendSceneRows([world.scene], 0, false);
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
// Progressive ActionTimeline Drawer: Level 1 (Sparse Dope Sheet) & Level 2 (Bezier / Step Bar)
// ---------------------------------------------------------------------------

function formatTrackValueShort(tr: SparseTrack, tick: number): string {
  const val = evalSparseTrackAt(tr, tick);
  if (!val) return '—';
  if (val.kind === 'bool') return val.value ? 'ON' : 'OFF';
  if (val.kind === 'scalar') return String(val.value);
  return `(${val.dx}, ${val.dy})`;
}

function renderTimelineTray(): void {
  if (controller.timelineExpandLevel === 0) {
    timelineTray.classList.add('hidden');
    timelineTray.innerHTML = '';
    return;
  }
  const tls = controller.getActionTimelines();
  const activeTl = controller.getActiveTimeline();
  if (!activeTl) {
    timelineTray.classList.add('hidden');
    timelineTray.innerHTML = '';
    return;
  }
  timelineTray.classList.remove('hidden');
  const duration = Math.max(1, activeTl.durationTicks);
  const clampedCursor = Math.min(duration, Math.max(0, activeTl.cursorTick));
  const activeTrack = controller.getActiveTrack();
  const level = controller.timelineExpandLevel;

  timelineTray.innerHTML = `
    <div class="tl-head">
      <div class="tl-head-left">
        <select class="select-input" id="tl-select" style="padding:3px 8px;font-size:11.5px;max-width:170px;" aria-label="选择动作时间轴">
          ${tls
            .map(
              (t) =>
                `<option value="${t.id}"${t.id === activeTl.id ? ' selected' : ''}>${escapeHtml(t.name)} (${t.tracks?.length ?? 0})</option>`,
            )
            .join('')}
        </select>
        <div class="segmented" role="group" aria-label="时间轴展开层级">
          <button type="button" class="seg-btn${level === 1 ? ' active' : ''}" id="tl-lvl-1">L1 轨道表</button>
          <button type="button" class="seg-btn${level === 2 ? ' active' : ''}" id="tl-lvl-2"${activeTrack ? '' : ' disabled'}>L2 曲线/阶跃</button>
        </div>
        <button type="button" class="btn-subtle${controller.filterTracksBySelection ? ' active' : ''}" id="tl-filter-btn" style="padding:4px 8px;font-size:11px;">${
          controller.filterTracksBySelection ? '仅选中项' : '全部轨道'
        }</button>
      </div>
      <div class="tl-head-right">
        <span class="tl-tick-readout" id="tl-tick-readout">tick ${clampedCursor} / ${duration}</span>
        <input type="range" class="tl-scrubber" id="tl-scrubber" min="0" max="${duration}" step="1" value="${clampedCursor}" aria-label="拖动时间轴游标" />
        <button type="button" class="btn-subtle" id="tl-test-ai-kf" style="padding:4px 8px;font-size:11px;">测 AI 锁帧</button>
        <button type="button" class="drawer-close" id="tl-close-btn" aria-label="收起时间轴">&times;</button>
      </div>
    </div>
    <div class="tl-body" id="tl-body"></div>
  `;

  timelineTray.querySelector('#tl-select')?.addEventListener('change', (ev) => {
    const nextId = Number((ev.target as HTMLSelectElement).value);
    controller.openTimelineLevel(nextId, 1);
    updateChrome();
    renderTimelineTray();
  });

  timelineTray.querySelector('#tl-lvl-1')?.addEventListener('click', () => {
    controller.openTimelineLevel(activeTl.id, 1);
    updateChrome();
    renderTimelineTray();
  });

  timelineTray.querySelector('#tl-lvl-2')?.addEventListener('click', () => {
    if (!activeTrack) return;
    controller.openTimelineLevel(activeTl.id, 2, trackTargetCanonicalKey(activeTrack.target));
    updateChrome();
    renderTimelineTray();
  });

  timelineTray.querySelector('#tl-filter-btn')?.addEventListener('click', () => {
    controller.filterTracksBySelection = !controller.filterTracksBySelection;
    renderTimelineTray();
  });

  timelineTray.querySelector('#tl-scrubber')?.addEventListener('input', (ev) => {
    const t = Number((ev.target as HTMLInputElement).value);
    playing = false;
    controller.scrubTimeline(activeTl.id, t);
    const ro = timelineTray.querySelector('#tl-tick-readout');
    if (ro) ro.textContent = `tick ${t} / ${duration}`;
    syncPortControlsInPlace();
    needsRedraw = true;
    // Move playhead lines in place without tearing down drag state
    const pct = `${(t / duration) * 100}%`;
    timelineTray.querySelectorAll<HTMLDivElement>('.tl-playhead-line').forEach((el) => {
      el.style.left = pct;
    });
  });

  timelineTray.querySelector('#tl-test-ai-kf')?.addEventListener('click', () => {
    controller.testAiOverwriteProtectedKeyframe();
    syncFeedbackIfChanged(true);
    renderTimelineTray();
  });

  timelineTray.querySelector('#tl-close-btn')?.addEventListener('click', () => {
    controller.openTimelineLevel(activeTl.id, 0);
    updateChrome();
    renderTimelineTray();
    needsRedraw = true;
  });

  const body = timelineTray.querySelector('#tl-body') as HTMLDivElement;
  if (level === 2 && activeTrack) {
    renderTimelineLevel2(body, activeTl.id, duration, clampedCursor, activeTrack);
  } else {
    renderTimelineLevel1(body, activeTl.id, duration, clampedCursor);
  }
}

function renderTimelineLevel1(
  body: HTMLDivElement,
  timelineId: number,
  duration: number,
  cursorTick: number,
): void {
  const tracks = controller.getVisibleTracksForActiveTimeline();
  if (tracks.length === 0) {
    body.innerHTML = `<p class="section-hint">该时间轴当前没有稀疏轨道。可在下方快速创建端口或节点关键帧轨道，遵循“无关键帧不展开轨道”原则。</p>`;
    const addRow = document.createElement('div');
    addRow.className = 'btn-row';
    const firstPort = controller.world.publicPorts[0];
    if (firstPort) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-subtle btn-accent-outline';
      btn.textContent = `+ 为 ${firstPort.name} 打首个关键帧`;
      btn.addEventListener('click', () => {
        const curVal = controller.world.portValues[firstPort.portId] ?? firstPort.minVal;
        controller.setTrackKeyframe(
          timelineId,
          { kind: 'portValue', portId: firstPort.name },
          'isomorphic',
          { tick: cursorTick, value: { kind: 'scalar', value: curVal }, easing: { kind: 'linear' } },
        );
        syncFeedbackIfChanged();
        renderTimelineTray();
      });
      addRow.appendChild(btn);
    }
    body.appendChild(addRow);
    return;
  }

  for (const tr of tracks) {
    const tk = trackTargetCanonicalKey(tr.target);
    const isSelTrack = tk === controller.selectedTrackKey;
    const isHetero = tr.domain === 'heteromorphic';
    const curValText = formatTrackValueShort(tr, cursorTick);

    const row = document.createElement('div');
    row.className = `tl-track-row${isSelTrack ? ' selected' : ''}`;
    row.innerHTML = `
      <div class="tl-track-name" title="${escapeHtml(tk)} · 双击进入曲线/阶跃编辑器">${escapeHtml(tk)} <span style="color:var(--accent);">· ${escapeHtml(curValText)}</span></div>
      <div class="tl-track-domain${isHetero ? ' hetero' : ''}">${isHetero ? '离散 · step' : '连续 · iso'}</div>
      <div class="tl-lane">
        <div class="tl-playhead-line" style="left:${(cursorTick / duration) * 100}%"></div>
      </div>
      <div class="btn-row" style="gap:5px;flex-wrap:nowrap;">
        <button type="button" class="btn-subtle" data-act="add" style="padding:3px 7px;font-size:11px;">+ 帧</button>
        <button type="button" class="btn-subtle" data-act="l2" style="padding:3px 7px;font-size:11px;">${isHetero ? '阶跃 ▸' : '曲线 ▸'}</button>
      </div>
    `;

    const lane = row.querySelector('.tl-lane') as HTMLDivElement;
    for (const k of tr.keys) {
      const addr: KeyframeAddress = { timelineId, targetKey: tk, tick: k.tick };
      const locked = isKeyframeHumanProtected(controller.world, addr);
      const isSelKey = isSelTrack && controller.selectedKeyframeTick === k.tick;
      const kb = document.createElement('button');
      kb.type = 'button';
      kb.className = `tl-key-btn${isHetero || k.easing.kind === 'step' ? ' step-key' : ''}${
        isSelKey ? ' selected' : ''
      }${locked ? ' locked' : ''}`;
      kb.style.left = `${(k.tick / duration) * 100}%`;
      kb.title = `tick ${k.tick} · ${k.easing.kind}${locked ? ' · 已钉住锁定' : ''}`;
      kb.addEventListener('click', (ev) => {
        ev.stopPropagation();
        controller.selectedTrackKey = tk;
        controller.selectedKeyframeTick = k.tick;
        playing = false;
        controller.scrubTimeline(timelineId, k.tick);
        needsRedraw = true;
        renderTimelineTray();
      });
      lane.appendChild(kb);
    }

    row.addEventListener('click', () => {
      controller.selectedTrackKey = tk;
      if (tr.keys.length > 0) controller.selectedKeyframeTick = tr.keys[0].tick;
      renderTimelineTray();
    });
    row.addEventListener('dblclick', () => {
      controller.openTimelineLevel(timelineId, 2, tk);
      updateChrome();
      renderTimelineTray();
    });

    row.querySelector('[data-act="add"]')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const curEval = evalSparseTrackAt(tr, cursorTick);
      const value =
        curEval ??
        (isHetero
          ? { kind: 'bool' as const, value: true }
          : { kind: 'scalar' as const, value: 0 });
      controller.setTrackKeyframe(timelineId, tr.target, tr.domain, {
        tick: cursorTick,
        value,
        easing: isHetero ? { kind: 'step' } : { kind: 'cubicBezier', x1: 420, y1: 0, x2: 580, y2: 1000 },
      });
      syncFeedbackIfChanged();
      renderTimelineTray();
    });

    row.querySelector('[data-act="l2"]')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      controller.openTimelineLevel(timelineId, 2, tk);
      updateChrome();
      renderTimelineTray();
    });

    body.appendChild(row);
  }
}

function renderTimelineLevel2(
  body: HTMLDivElement,
  timelineId: number,
  duration: number,
  cursorTick: number,
  track: SparseTrack,
): void {
  const tk = trackTargetCanonicalKey(track.target);
  const selectedKey =
    track.keys.find((k) => k.tick === controller.selectedKeyframeTick) ?? track.keys[0];

  if (!selectedKey) {
    body.innerHTML = '<p class="section-hint">该轨道暂无关键帧。</p>';
    return;
  }

  const addr: KeyframeAddress = { timelineId, targetKey: tk, tick: selectedKey.tick };
  const isLocked = isKeyframeHumanProtected(controller.world, addr);

  if (track.domain === 'heteromorphic') {
    const wrap = document.createElement('div');
    wrap.className = 'step-bar-wrap';
    wrap.innerHTML = `
      <div class="section-head">
        <span class="tl-track-name">${escapeHtml(tk)} · 离散阶跃条（Step Bar）</span>
        <span class="tl-track-domain hetero">异构域 · 仅允许阶跃切换（禁止连续插值）</span>
      </div>
      <div class="step-bar" id="step-bar">
        <div class="tl-playhead-line" style="left:${(cursorTick / duration) * 100}%"></div>
      </div>
      <div class="btn-row">
        <button type="button" class="btn-subtle btn-emerald-outline" id="step-write-on">tick ${cursorTick} 写入显示 ON</button>
        <button type="button" class="btn-subtle" id="step-write-off">tick ${cursorTick} 写入隐藏 OFF</button>
        <button type="button" class="btn-subtle${isLocked ? ' active' : ''}" id="l2-pin-kf">${
          isLocked ? `解除钉住 @ ${selectedKey.tick}` : `钉住关键帧 @ ${selectedKey.tick}`
        }</button>
        <button type="button" class="btn-subtle btn-danger-outline" id="step-test-reject">测试连续插值拦截</button>
      </div>
    `;
    const bar = wrap.querySelector('#step-bar') as HTMLDivElement;
    for (let i = 0; i < track.keys.length; i++) {
      const k = track.keys[i];
      const nextTick = i + 1 < track.keys.length ? track.keys[i + 1].tick : duration;
      const isOn = k.value.kind === 'bool' ? k.value.value : true;
      const seg = document.createElement('div');
      seg.className = `step-seg ${isOn ? 'on' : 'off'}`;
      seg.style.left = `${(k.tick / duration) * 100}%`;
      seg.style.width = `${Math.max(2, ((nextTick - k.tick) / duration) * 100)}%`;
      seg.textContent = `${isOn ? 'ON' : 'OFF'} (${k.tick})`;
      seg.addEventListener('click', () => {
        controller.selectedKeyframeTick = k.tick;
        controller.scrubTimeline(timelineId, k.tick);
        needsRedraw = true;
        renderTimelineTray();
      });
      bar.appendChild(seg);
    }

    wrap.querySelector('#step-write-on')?.addEventListener('click', () => {
      controller.setTrackKeyframe(timelineId, track.target, 'heteromorphic', {
        tick: cursorTick,
        value: { kind: 'bool', value: true },
        easing: { kind: 'step' },
      });
      controller.scrubTimeline(timelineId, cursorTick);
      syncFeedbackIfChanged();
      needsRedraw = true;
      renderTimelineTray();
    });
    wrap.querySelector('#step-write-off')?.addEventListener('click', () => {
      controller.setTrackKeyframe(timelineId, track.target, 'heteromorphic', {
        tick: cursorTick,
        value: { kind: 'bool', value: false },
        easing: { kind: 'step' },
      });
      controller.scrubTimeline(timelineId, cursorTick);
      syncFeedbackIfChanged();
      needsRedraw = true;
      renderTimelineTray();
    });
    wrap.querySelector('#l2-pin-kf')?.addEventListener('click', () => {
      controller.toggleProtectKeyframe(addr);
      syncFeedbackIfChanged(true);
      renderTimelineTray();
    });
    wrap.querySelector('#step-test-reject')?.addEventListener('click', () => {
      controller.setTrackKeyframe(timelineId, track.target, 'heteromorphic', {
        tick: selectedKey.tick,
        value: selectedKey.value,
        easing: { kind: 'linear' },
      });
      syncFeedbackIfChanged(true);
    });
    body.appendChild(wrap);
    return;
  }

  // Continuous `.isomorphic` track — Level 2 Interactive Cubic Bézier Curve Editor
  const easing: TrackEasing = selectedKey.easing;
  const bz =
    easing.kind === 'cubicBezier'
      ? { x1: easing.x1, y1: easing.y1, x2: easing.x2, y2: easing.y2 }
      : easing.kind === 'linear'
        ? { x1: 333, y1: 333, x2: 667, y2: 667 }
        : { x1: 0, y1: 0, x2: 0, y2: 0 };

  const W = 240;
  const H = 156;
  const PAD = 20;
  const plotW = W - PAD * 2;
  const plotH = H - PAD * 2;
  const toSvgX = (x: number): number => PAD + (x / 1000) * plotW;
  const toSvgY = (y: number): number => PAD + (1 - y / 1000) * plotH;

  const p0x = toSvgX(0);
  const p0y = toSvgY(0);
  const p3x = toSvgX(1000);
  const p3y = toSvgY(1000);
  const p1x = toSvgX(bz.x1);
  const p1y = toSvgY(bz.y1);
  const p2x = toSvgX(bz.x2);
  const p2y = toSvgY(bz.y2);

  const curvePath =
    easing.kind === 'step'
      ? `M ${p0x} ${p0y} L ${p3x} ${p0y} L ${p3x} ${p3y}`
      : `M ${p0x} ${p0y} C ${p1x} ${p1y}, ${p2x} ${p2y}, ${p3x} ${p3y}`;

  const grid = document.createElement('div');
  grid.className = 'tl-level2-grid';
  grid.innerHTML = `
    <svg class="bezier-svg" id="bezier-svg" viewBox="0 0 ${W} ${H}" aria-label="贝塞尔缓动曲线编辑器">
      <rect x="${PAD}" y="${PAD}" width="${plotW}" height="${plotH}" fill="none" stroke="#1e293b" stroke-width="1" />
      <line x1="${p0x}" y1="${p0y}" x2="${p3x}" y2="${p3y}" stroke="#334155" stroke-dasharray="4 3" stroke-width="1" />
      ${
        easing.kind !== 'step'
          ? `<line x1="${p0x}" y1="${p0y}" x2="${p1x}" y2="${p1y}" stroke="#38bdf8" stroke-opacity="0.55" stroke-width="1.2" />
             <line x1="${p3x}" y1="${p3y}" x2="${p2x}" y2="${p2y}" stroke="#10b981" stroke-opacity="0.55" stroke-width="1.2" />`
          : ''
      }
      <path d="${curvePath}" fill="none" stroke="#38bdf8" stroke-width="2.2" />
      ${
        easing.kind !== 'step'
          ? `<circle data-handle="p1" cx="${p1x}" cy="${p1y}" r="6" fill="#38bdf8" stroke="#0a0f19" stroke-width="1.8" style="cursor:grab;" />
             <circle data-handle="p2" cx="${p2x}" cy="${p2y}" r="6" fill="#10b981" stroke="#0a0f19" stroke-width="1.8" style="cursor:grab;" />`
          : ''
      }
    </svg>
    <div style="display:flex;flex-direction:column;gap:8px;">
      <div class="section-head">
        <span class="tl-track-name">${escapeHtml(tk)} @ tick ${selectedKey.tick}</span>
        <span class="section-meta">${
          easing.kind === 'cubicBezier'
            ? `P1(${easing.x1},${easing.y1}) · P2(${easing.x2},${easing.y2})`
            : easing.kind
        }</span>
      </div>
      <div class="btn-row">
        <button type="button" class="btn-subtle${easing.kind === 'linear' ? ' active' : ''}" data-preset="linear">Linear</button>
        <button type="button" class="btn-subtle" data-preset="easeInOut">Ease In-Out</button>
        <button type="button" class="btn-subtle" data-preset="easeOut">Ease Out</button>
        <button type="button" class="btn-subtle${easing.kind === 'step' ? ' active' : ''}" data-preset="step">Step</button>
      </div>
      <div class="btn-row">
        <button type="button" class="btn-subtle${isLocked ? ' active' : ''}" id="l2-pin-kf">${
          isLocked ? '已钉住（解锁）' : '钉住关键帧'
        }</button>
        <button type="button" class="btn-subtle btn-danger-outline" id="l2-del-kf"${
          track.keys.length <= 1 ? ' disabled' : ''
        }>删除关键帧</button>
      </div>
      <div class="meta-line">拖拽青/绿切线手柄调整缓动曲线；按 Esc 返回 Level 1 轨道表。</div>
    </div>
  `;

  const svg = grid.querySelector('#bezier-svg') as SVGSVGElement;
  const bzState = { x1: bz.x1, y1: bz.y1, x2: bz.x2, y2: bz.y2 };
  const pathEl = svg.querySelector('path');
  const lines = svg.querySelectorAll('line');
  const p1Line = lines[1];
  const p2Line = lines[2];
  const p1Circle = svg.querySelector('circle[data-handle="p1"]');
  const p2Circle = svg.querySelector('circle[data-handle="p2"]');
  const metaEl = grid.querySelector('.section-meta');
  let draggingHandle: 'p1' | 'p2' | null = null;
  svg.addEventListener('pointerdown', (ev) => {
    const target = ev.target as Element;
    const h = target.getAttribute('data-handle');
    if (h === 'p1' || h === 'p2') {
      draggingHandle = h;
      svg.setPointerCapture(ev.pointerId);
    }
  });
  svg.addEventListener('pointermove', (ev) => {
    if (!draggingHandle) return;
    const rect = svg.getBoundingClientRect();
    const sx = ((ev.clientX - rect.left) / rect.width) * W;
    const sy = ((ev.clientY - rect.top) / rect.height) * H;
    const nx = Math.max(0, Math.min(1000, Math.round(((sx - PAD) / plotW) * 1000)));
    const ny = Math.max(-250, Math.min(1250, Math.round((1 - (sy - PAD) / plotH) * 1000)));
    if (draggingHandle === 'p1') {
      bzState.x1 = nx;
      bzState.y1 = ny;
    } else {
      bzState.x2 = nx;
      bzState.y2 = ny;
    }
    const nextEasing: TrackEasing = {
      kind: 'cubicBezier',
      x1: bzState.x1,
      y1: bzState.y1,
      x2: bzState.x2,
      y2: bzState.y2,
    };
    controller.updateSelectedKeyframeEasing(nextEasing);
    controller.scrubTimeline(timelineId, cursorTick);
    needsRedraw = true;

    const c1x = toSvgX(bzState.x1);
    const c1y = toSvgY(bzState.y1);
    const c2x = toSvgX(bzState.x2);
    const c2y = toSvgY(bzState.y2);
    pathEl?.setAttribute('d', `M ${p0x} ${p0y} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${p3x} ${p3y}`);
    p1Line?.setAttribute('x2', String(c1x));
    p1Line?.setAttribute('y2', String(c1y));
    p2Line?.setAttribute('x2', String(c2x));
    p2Line?.setAttribute('y2', String(c2y));
    p1Circle?.setAttribute('cx', String(c1x));
    p1Circle?.setAttribute('cy', String(c1y));
    p2Circle?.setAttribute('cx', String(c2x));
    p2Circle?.setAttribute('cy', String(c2y));
    if (metaEl) {
      metaEl.textContent = `P1(${bzState.x1},${bzState.y1}) · P2(${bzState.x2},${bzState.y2})`;
    }
  });
  svg.addEventListener('pointerup', () => {
    if (draggingHandle) {
      draggingHandle = null;
      renderTimelineTray();
    }
  });

  grid.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = btn.dataset.preset;
      const nextEasing: TrackEasing =
        p === 'linear'
          ? { kind: 'linear' }
          : p === 'step'
            ? { kind: 'step' }
            : p === 'easeOut'
              ? { kind: 'cubicBezier', x1: 200, y1: 0, x2: 200, y2: 1000 }
              : { kind: 'cubicBezier', x1: 420, y1: 0, x2: 580, y2: 1000 };
      controller.updateSelectedKeyframeEasing(nextEasing);
      controller.scrubTimeline(timelineId, cursorTick);
      syncFeedbackIfChanged();
      needsRedraw = true;
      renderTimelineTray();
    });
  });

  grid.querySelector('#l2-pin-kf')?.addEventListener('click', () => {
    controller.toggleProtectKeyframe(addr);
    syncFeedbackIfChanged(true);
    renderTimelineTray();
  });

  grid.querySelector('#l2-del-kf')?.addEventListener('click', () => {
    controller.removeTrackKeyframe(timelineId, tk, selectedKey.tick);
    syncFeedbackIfChanged(true);
    needsRedraw = true;
    renderTimelineTray();
  });

  body.appendChild(grid);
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

  // 2. Visualizable 2D Control Lines, Reference Slots, Keyframe Circles, Driver AE Filmstrips & Interactive LawfulLens Handles
  lastTrackHitZones = [];
  lastFilmstripScrubZones = [];
  lastSlotCursorZones = [];
  lastSlotBlendZones = [];
  lastHandleScreenPos = new Map();
  filmstripCache.beginFrame();

  const isDriverPreview = controller.capability === 'driver';
  // Pure Single World Coordinate System (RFC-004 §5.2):
  // Never remap timeline/filmstrip Y into screen-pixel space. Derive filmstrip row height
  // strictly from world-space lane spacing and let camera zoom drive semantic LOD in place.
  const driverFilmstripWorldHeight = new Map<number, number>();
  const isTimelineRailTag = (tag: string): boolean =>
    tag === 'frameSelector.slot' ||
    tag === 'actionTimeline.main' ||
    tag === 'actionTimeline.branch';

  if (showVisualGuides && isDriverPreview) {
    const timelineLines = frame.view.guideLines
      .map((g, idx) => ({ g, idx }))
      .filter(({ g }) => isTimelineRailTag(g.tag) && g.pts.length >= 2)
      .sort((a, b) => a.g.pts[0][1] - b.g.pts[0][1]);
    let expandedUsed = 0;
    for (let i = 0; i < timelineLines.length; i++) {
      const { g, idx } = timelineLines[i];
      if (!g.filmstrip) continue;
      const slotKey = g.slotMeta
        ? `slot:${g.slotMeta.selectorId}:${g.slotMeta.timelineId}`
        : g.selectPort
          ? `${g.selectPort.portId}:${g.selectPort.value}`
          : null;
      const isHovered =
        slotKey !== null && (slotKey === hoveredTrackKey || slotKey === hoveredSlotKey);
      if ((!g.dashed || isHovered) && expandedUsed < 3) {
        const prevDy =
          i > 0 ? Math.abs(g.pts[0][1] - timelineLines[i - 1].g.pts[0][1]) : Infinity;
        const nextDy =
          i + 1 < timelineLines.length
            ? Math.abs(timelineLines[i + 1].g.pts[0][1] - g.pts[0][1])
            : Infinity;
        const minGap = Math.min(prevDy, nextDy);
        const worldStep = Number.isFinite(minGap) && minGap > 0 ? minGap : 56;
        const worldH = Math.max(24, worldStep * 0.86);
        const projH = (worldH / SCALAR_UNIT) * pxPerUnit;
        // Semantic LOD: reveal cached filmstrip frames in place only when zoomed close enough
        if (projH >= 14) {
          driverFilmstripWorldHeight.set(idx, worldH);
          expandedUsed += 1;
        }
      }
    }
  }

  if (showVisualGuides) {
    for (let gIdx = 0; gIdx < frame.view.guideLines.length; gIdx++) {
      const g = frame.view.guideLines[gIdx];
      if (g.pts.length < 2) continue;

      const slotMeta = g.slotMeta;
      const slotKey = slotMeta
        ? `slot:${slotMeta.selectorId}:${slotMeta.timelineId}`
        : null;
      const trackKey =
        slotKey ?? (g.selectPort ? `${g.selectPort.portId}:${g.selectPort.value}` : null);
      const isHoveredTrack = trackKey !== null && trackKey === hoveredTrackKey;
      const isHoveredSlot = slotKey !== null && slotKey === hoveredSlotKey;
      const filmWorldH = driverFilmstripWorldHeight.get(gIdx);
      const filmProjH =
        filmWorldH !== undefined ? (filmWorldH / SCALAR_UNIT) * pxPerUnit : undefined;

      ctx.save();
      let sx0 = 0;
      let sy0 = 0;
      let sx1 = 0;
      let sy1 = 0;

      if (filmProjH !== undefined && g.filmstrip) {
        const [rawX0, rawY0] = worldMilliToCanvas(g.pts[0][0], g.pts[0][1], cssW, cssH, pxPerUnit);
        const [rawX1, rawY1] = worldMilliToCanvas(
          g.pts[g.pts.length - 1][0],
          g.pts[g.pts.length - 1][1],
          cssW,
          cssH,
          pxPerUnit,
        );
        sx0 = Math.min(rawX0, rawX1);
        sx1 = Math.max(rawX0, rawX1);
        sy0 = rawY0;
        sy1 = rawY1;
        const stripW = Math.max(1, sx1 - sx0);

        drawAeFilmstrip({
          ctx,
          controller,
          cache: filmstripCache,
          spec: g.filmstrip,
          x: sx0,
          centerY: sy0,
          width: stripW,
          height: filmProjH,
          colorHex: g.colorHex,
          keyframes: g.keyframes,
          dpr,
          drawInlineRingCursor: false,
        });

        lastFilmstripScrubZones.push({
          x: sx0,
          y: sy0 - filmProjH / 2,
          w: stripW,
          h: filmProjH,
          portId: g.filmstrip.scrubPort,
          selectorId: slotMeta?.selectorId,
          timelineId: slotMeta?.timelineId,
          minTick: slotMeta?.minTick,
          maxTick: slotMeta?.maxTick,
        });
      } else {
        // Vector timeline / reference slot / guide line: continuous weight visual encoding
        const isSlot = Boolean(slotMeta);
        const slotWeightRatio = slotMeta ? Math.max(0, Math.min(1, slotMeta.weight / 1000)) : 0;
        if (slotMeta && slotKey && slotMeta.weight > 0) {
          lastNonZeroSlotWeight.set(slotKey, slotMeta.weight);
        }
        if (isSlot) {
          if (slotWeightRatio <= 0.001) {
            ctx.strokeStyle = isHoveredTrack ? 'rgba(226, 232, 240, 0.72)' : 'rgba(148, 163, 184, 0.38)';
            ctx.lineWidth = isHoveredTrack ? 1.6 : 1.15;
            ctx.globalAlpha = isHoveredTrack ? 0.85 : 0.62;
            ctx.setLineDash([5, 4]);
          } else {
            ctx.strokeStyle = g.colorHex;
            ctx.lineWidth = (1.25 + 1.55 * slotWeightRatio) + (isHoveredTrack ? 0.35 : 0);
            ctx.globalAlpha = Math.min(1, 0.36 + 0.60 * slotWeightRatio + (isHoveredTrack ? 0.08 : 0));
          }
        } else {
          ctx.strokeStyle = isHoveredTrack && g.dashed ? 'rgba(226, 232, 240, 0.85)' : g.colorHex;
          ctx.lineWidth =
            g.tag.includes('weight') || g.tag.includes('cursor')
              ? 2.6
              : g.tag.includes('playhead') || g.tag.includes('dag') || g.tag === 'actionTimeline.main'
                ? 2.1
                : isHoveredTrack
                  ? 1.9
                  : 1.3;
          ctx.globalAlpha = g.dashed ? (isHoveredTrack ? 0.92 : 0.72) : 0.92;
          if (g.dashed) ctx.setLineDash([5, 4]);
        }
        ctx.beginPath();
        for (let i = 0; i < g.pts.length; i++) {
          const [sx, sy] = worldMilliToCanvas(g.pts[i][0], g.pts[i][1], cssW, cssH, pxPerUnit);
          if (i === 0) {
            sx0 = sx;
            sy0 = sy;
            ctx.moveTo(sx, sy);
          } else {
            if (i === g.pts.length - 1) {
              sx1 = sx;
              sy1 = sy;
            }
            ctx.lineTo(sx, sy);
          }
        }
        if (g.closed) ctx.closePath();
        ctx.stroke();

        // Keyframe circles along the timeline rail (radius & alpha scale continuously with weight)
        if (g.keyframes && g.keyframes.length > 0) {
          ctx.setLineDash([]);
          const weightScale = isSlot ? (slotWeightRatio <= 0.001 ? 0 : slotWeightRatio) : (g.dashed ? 0 : 1);
          const kfR = 2.4 + 1.25 * weightScale;
          ctx.globalAlpha = weightScale > 0 ? 0.45 + 0.55 * weightScale : (isHoveredTrack ? 0.82 : 0.56);
          for (const kf of g.keyframes) {
            const t = Math.max(0, Math.min(1, kf));
            const kx = sx0 + (sx1 - sx0) * t;
            const ky = sy0 + (sy1 - sy0) * t;
            ctx.fillStyle = weightScale > 0 ? '#0a0f19' : '#0f172a';
            ctx.strokeStyle =
              weightScale > 0
                ? g.colorHex
                : isHoveredTrack
                  ? 'rgba(226, 232, 240, 0.82)'
                  : 'rgba(148, 163, 184, 0.56)';
            ctx.lineWidth = 1.15 + 0.55 * weightScale;
            ctx.beginPath();
            ctx.arc(kx, ky, kfR, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
        }
      }

      // Per-slot interactive cursor dot + 0°–360° outer weight ring (single truth: slotMeta.weight)
      if (slotMeta && slotKey) {
        if (slotMeta.weight > 0) {
          lastNonZeroSlotWeight.set(slotKey, slotMeta.weight);
        }
        const cx = sx0 + Math.max(0, Math.min(1, slotMeta.phase)) * (sx1 - sx0);
        const cy = sy0;
        const weightRatio = Math.max(0, Math.min(1, slotMeta.weight / 1000));
        const ringR = isHoveredSlot ? 12.2 : 10.8;
        const activeColor = weightRatio > 0.001 ? g.colorHex : 'rgba(148, 163, 184, 0.62)';

        ctx.setLineDash([]);
        ctx.globalAlpha = 1;

        // Subtle 360° track ring
        ctx.strokeStyle = isHoveredSlot
          ? 'rgba(226, 232, 240, 0.42)'
          : 'rgba(148, 163, 184, 0.26)';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
        ctx.stroke();

        // Weight arc starting at 12 o'clock
        if (weightRatio > 0.001) {
          ctx.strokeStyle = activeColor;
          ctx.lineWidth = isHoveredSlot ? 3.0 : 2.5;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(cx, cy, ringR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * weightRatio);
          ctx.stroke();
        }

        // Center frame cursor dot (hollow when weight === 0)
        ctx.fillStyle = weightRatio <= 0.001 ? '#0f172a' : activeColor;
        ctx.strokeStyle = weightRatio <= 0.001 ? 'rgba(148, 163, 184, 0.78)' : '#0a0f19';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(cx, cy, isHoveredSlot ? 6.2 : 5.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Show compact live percentage readout while hovering or dragging this slot
        const isDraggingThis =
          activeSlotZone?.key === slotKey &&
          (dragMode === 'slot_cursor' || dragMode === 'slot_weight');
        if (isHoveredSlot || isDraggingThis) {
          const pctLabel = `${Math.round(weightRatio * 100)}%`;
          ctx.font = '600 9.5px "JetBrains Mono", monospace';
          ctx.textAlign = 'left';
          ctx.fillStyle = 'rgba(248, 250, 252, 0.92)';
          ctx.fillText(pctLabel, cx + ringR + 6, cy + 3);
        }

        lastSlotCursorZones.push({
          selectorId: slotMeta.selectorId,
          timelineId: slotMeta.timelineId,
          cx,
          cy,
          railX0: sx0,
          railX1: sx1,
          minTick: slotMeta.minTick,
          maxTick: slotMeta.maxTick,
          weight: slotMeta.weight,
          key: slotKey,
        });
      }

      // Left-end right-aligned action name label (Click=Mute/Unmute weight, DblClick/Alt+Click=Solo)
      if (g.label) {
        ctx.setLineDash([]);
        const weightRatio = slotMeta
          ? Math.max(0, Math.min(1, slotMeta.weight / 1000))
          : g.dashed
            ? 0
            : 1;
        const rawWeight = slotMeta ? slotMeta.weight : g.dashed ? 0 : 1000;
        const pct = Math.round(weightRatio * 100);
        const displayLabel =
          slotMeta && rawWeight > 0 && pct < 100 ? `${g.label} ${pct}%` : g.label;
        // Inline aligned `+` (relative Frame-0 delta) / `=` (absolute override) micro-toggle column
        if (slotMeta && slotKey) {
          const isAbs = slotMeta.blendMode === 'absolute';
          const isHoveredBlend = hoveredBlendKey === slotKey;
          const btnW = 14;
          const btnH = 14;
          const btnX = sx0 - 20;
          const btnY = sy0 - btnH / 2;
          ctx.fillStyle = isAbs
            ? isHoveredBlend
              ? 'rgba(56, 189, 248, 0.30)'
              : 'rgba(56, 189, 248, 0.18)'
            : isHoveredBlend
              ? 'rgba(226, 232, 240, 0.14)'
              : 'rgba(15, 23, 42, 0.55)';
          ctx.strokeStyle = isAbs
            ? isHoveredBlend
              ? 'rgba(125, 211, 252, 0.92)'
              : 'rgba(56, 189, 248, 0.65)'
            : isHoveredBlend
              ? 'rgba(226, 232, 240, 0.55)'
              : 'rgba(148, 163, 184, 0.32)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(btnX, btnY, btnW, btnH, 3);
          ctx.fill();
          ctx.stroke();

          ctx.font = '700 10px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillStyle = isAbs
            ? 'rgba(186, 230, 253, 0.98)'
            : isHoveredBlend
              ? 'rgba(248, 250, 252, 0.95)'
              : 'rgba(148, 163, 184, 0.78)';
          ctx.fillText(isAbs ? '=' : '+', btnX + btnW / 2, sy0 + 3.5);

          lastSlotBlendZones.push({
            selectorId: slotMeta.selectorId,
            timelineId: slotMeta.timelineId,
            blendMode: slotMeta.blendMode,
            x: btnX - 2,
            y: btnY - 2,
            w: btnW + 4,
            h: btnH + 4,
            key: slotKey,
          });
        }

        const isReorderingThis =
          dragMode === 'slot_label' &&
          activeSlotLabelDrag?.moved &&
          activeSlotLabelDrag.key === slotKey;
        ctx.font =
          rawWeight > 0 || isReorderingThis
            ? '600 11px "Plus Jakarta Sans", sans-serif'
            : '500 10.5px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'right';
        ctx.globalAlpha = isReorderingThis ? 1 : rawWeight > 0 ? 0.55 + 0.45 * weightRatio : 1;
        ctx.fillStyle = isReorderingThis
          ? '#f8fafc'
          : rawWeight > 0
            ? g.colorHex
            : isHoveredTrack
              ? 'rgba(226, 232, 240, 0.96)'
              : 'rgba(148, 163, 184, 0.62)';
        const labelX = slotMeta ? sx0 - 26 : sx0 - 10;
        const labelY = sy0 + 3.5;
        ctx.fillText(displayLabel, labelX, labelY);
        ctx.globalAlpha = 1;

        const tw = ctx.measureText(displayLabel).width;

        if ((g.selectPort || slotMeta) && trackKey) {
          if (isHoveredTrack || isReorderingThis) {
            ctx.strokeStyle = isReorderingThis
              ? 'rgba(56, 189, 248, 0.85)'
              : rawWeight > 0
                ? 'rgba(226, 232, 240, 0.45)'
                : 'rgba(226, 232, 240, 0.55)';
            ctx.lineWidth = isReorderingThis ? 1.5 : 1;
            ctx.beginPath();
            ctx.moveTo(labelX - tw, sy0 + 6.5);
            ctx.lineTo(labelX, sy0 + 6.5);
            ctx.stroke();
          }
          lastTrackHitZones.push({
            x: labelX - tw - 6,
            y: sy0 - 9,
            w: tw + 12,
            h: 18,
            portId: g.selectPort?.portId,
            value: g.selectPort?.value,
            selectorId: slotMeta?.selectorId,
            timelineId: slotMeta?.timelineId,
            slotIndex: slotMeta?.slotIndex,
            key: trackKey,
          });
          if (filmProjH === undefined) {
            lastTrackHitZones.push({
              x: Math.min(sx0, sx1),
              y: Math.min(sy0, sy1) - 9,
              w: Math.max(12, Math.abs(sx1 - sx0)),
              h: Math.max(18, Math.abs(sy1 - sy0) + 18),
              portId: g.selectPort?.portId,
              value: g.selectPort?.value,
              selectorId: slotMeta?.selectorId,
              timelineId: slotMeta?.timelineId,
              slotIndex: slotMeta?.slotIndex,
              isRailBody: Boolean(slotMeta),
              railX0: sx0,
              railX1: sx1,
              minTick: slotMeta?.minTick,
              maxTick: slotMeta?.maxTick,
              weight: slotMeta?.weight,
              key: trackKey,
            });
          }
        }
      }

      ctx.restore();
    }
  }

  // Schedule next progressive bake step if any filmstrip still has pending cells
  if (filmstripCache.isBaking) {
    needsRedraw = true;
  }

  if (showVisualGuides || desc.alwaysShowHandles) {
    for (const h of frame.view.lensHandles) {
      const [hx, hy] = worldMilliToCanvas(h.worldX, h.worldY, cssW, cssH, pxPerUnit);
      lastHandleScreenPos.set(h.id, [hx, hy]);

      const colors = handleAccentColors(h.accent);
      const hasRing = h.weightRing !== undefined;
      const ratio = hasRing ? Math.max(0, Math.min(1, h.weightRing! / 1000)) : 1;
      ctx.save();
      if (hasRing) {
        const ringR = 12.5;
        // Subtle 360° reference ring track
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(hx, hy, ringR, 0, Math.PI * 2);
        ctx.stroke();

        // Active 0°–360° weight gauge arc starting at 12 o'clock
        if (ratio > 0.001) {
          ctx.strokeStyle = colors.fill;
          ctx.lineWidth = 2.8;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(hx, hy, ringR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
          ctx.stroke();
        }
      }

      // Draggable cursor dot (hollow center when weightRing === 0)
      ctx.fillStyle = hasRing && ratio <= 0.001 ? '#0f172a' : colors.fill;
      ctx.strokeStyle = hasRing && ratio <= 0.001 ? 'rgba(148, 163, 184, 0.72)' : '#0a0f19';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(hx, hy, 7.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.font = '500 11.5px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = hasRing && ratio <= 0.001 ? 'rgba(148, 163, 184, 0.78)' : colors.label;
      ctx.fillText(h.label, hx + (hasRing ? 18 : 12), hy + 4);
      ctx.restore();
    }
  }

  // Highlight canonical mother curve knot when coat tear seam is parted (`T_L(c) / T_R(c)`)
  const tearInfo = frame.view.tearInfo;
  if (tearInfo && tearInfo.gapFrac > 0.001) {
    const [mx, my] = worldMilliToCanvas(
      tearInfo.motherMidPt[0],
      tearInfo.motherMidPt[1],
      cssW,
      cssH,
      pxPerUnit,
    );
    ctx.save();
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(mx, my - 8);
    ctx.lineTo(mx + 8, my);
    ctx.lineTo(mx, my + 8);
    ctx.lineTo(mx - 8, my);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.font = '500 11px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#e2e8f0';
    ctx.textAlign = 'center';
    ctx.fillText('母线 c · 拖我同步 T_L / T_R', mx, my - 14);
    ctx.restore();
  }

  // 3. Exact 3D Proof Arrows, Multi-Timeline Filmstrips, WarpDAG Fusion Beams & Live HUD Sync
  const proofData = frame.view.exact3DProof;
  syncProofHud(proofData);
  if (proofData) syncProofDrawerLiveReadouts(proofData);
  if (proofData && showVisualGuides) {
    // 3a. Multi-timeline filmstrip thumbnails, active scrubber rail & estZ keyframe diamonds
    const demoState = getExact3DDemoState(animTick);
    for (const tl of proofData.timelines) {
      const [lx, ty] = worldMilliToCanvas(tl.xLeft, tl.yTrack, cssW, cssH, pxPerUnit);
      const [rx] = worldMilliToCanvas(tl.xRight, tl.yTrack, cssW, cssH, pxPerUnit);
      const tNorm = Math.max(0, Math.min(1, tl.tick / 1000));
      const curX = lx + (rx - lx) * tNorm;
      const isTlActive = !playing || (tl.id === 'H' ? demoState.activeH : demoState.activeV);

      // Authentic 2D orthographic keyframe filmstrip right below the live viewport
      if (tl.filmFrames.length > 0) {
        const frameW = (rx - lx - 16) / tl.filmFrames.length;
        const [, fCy] = worldMilliToCanvas(tl.boxCenterX, tl.filmY, cssW, cssH, pxPerUnit);
        const fH = Math.max(24, 54 * (pxPerUnit / 0.35));
        const fScale = (fH * 0.42) / 480;
        tl.filmFrames.forEach((kf, idx) => {
          const fx = lx + idx * (frameW + 8);
          const fy = fCy - fH * 0.5;
          const distTick = Math.abs(kf.tick - tl.tick);
          const isNear = distTick < 110;
          ctx.save();
          ctx.fillStyle = isNear ? 'rgba(30, 41, 59, 0.92)' : 'rgba(15, 23, 42, 0.72)';
          ctx.strokeStyle = isNear ? tl.color : 'rgba(148, 163, 184, 0.24)';
          ctx.lineWidth = isNear ? 1.5 : 1;
          ctx.beginPath();
          ctx.roundRect(fx, fy, frameW, fH, 4);
          ctx.fill();
          ctx.stroke();

          ctx.strokeStyle = isNear ? tl.color : 'rgba(148, 163, 184, 0.55)';
          ctx.lineWidth = 0.85;
          ctx.globalAlpha = isNear ? 0.95 : 0.6;
          ctx.beginPath();
          const cxFrame = fx + frameW * 0.5;
          const cyFrame = fy + fH * 0.47;
          for (const [ax, ay, bx, by] of kf.segments) {
            ctx.moveTo(cxFrame + ax * fScale, cyFrame + ay * fScale);
            ctx.lineTo(cxFrame + bx * fScale, cyFrame + by * fScale);
          }
          ctx.stroke();

          ctx.globalAlpha = 1;
          ctx.font = '600 9px "IBM Plex Mono", monospace';
          ctx.fillStyle = isNear ? '#f8fafc' : '#94a3b8';
          ctx.textAlign = 'center';
          ctx.fillText(`${kf.deg > 0 ? '+' : ''}${kf.deg}°`, cxFrame, fy + fH - 4);
          ctx.restore();
        });
      }

      // Timeline scrubber track rail + active progress fill + tick graduations
      ctx.save();
      ctx.globalAlpha = isTlActive ? 1 : 0.5;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(lx, ty - 4, rx - lx, 8, 4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = tl.color;
      ctx.globalAlpha = isTlActive ? 0.42 : 0.22;
      ctx.beginPath();
      ctx.roundRect(lx, ty - 3.5, Math.max(2, curX - lx), 7, 3.5);
      ctx.fill();

      ctx.globalAlpha = 0.45;
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1;
      for (let i = 0; i <= 10; i++) {
        const tx = lx + (rx - lx) * (i / 10);
        ctx.beginPath();
        ctx.moveTo(tx, ty + 5);
        ctx.lineTo(tx, ty + (i % 5 === 0 ? 11 : 8));
        ctx.stroke();
      }

      // Gold diamond markers for actual estZ keyframe samples used in least-squares lift
      for (const sTick of tl.sampleTicks) {
        const sx = lx + (rx - lx) * (sTick / 1000);
        const r = 4.5;
        ctx.globalAlpha = 0.96;
        ctx.fillStyle = '#fbbf24';
        ctx.strokeStyle = '#0a0f19';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(sx, ty - r - 6);
        ctx.lineTo(sx + r, ty - 6);
        ctx.lineTo(sx, ty + r - 6);
        ctx.lineTo(sx - r, ty - 6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3b. Curved WarpDAG fusion beams with traveling sample pulses
    for (const beam of proofData.flowBeams) {
      const [x0, y0] = worldMilliToCanvas(beam.fromX, beam.fromY, cssW, cssH, pxPerUnit);
      const [c1x, c1y] = worldMilliToCanvas(beam.ctrl1X, beam.ctrl1Y, cssW, cssH, pxPerUnit);
      const [c2x, c2y] = worldMilliToCanvas(beam.ctrl2X, beam.ctrl2Y, cssW, cssH, pxPerUnit);
      const [x1, y1] = worldMilliToCanvas(beam.toX, beam.toY, cssW, cssH, pxPerUnit);
      const isBeamActive = !playing || (beam.id === 'H' ? demoState.activeH : demoState.activeV);

      ctx.save();
      ctx.strokeStyle = beam.color;
      ctx.globalAlpha = isBeamActive ? 0.56 : 0.16;
      ctx.lineWidth = isBeamActive ? 1.9 : 1.1;
      ctx.setLineDash([6, 5]);
      ctx.lineDashOffset = playing && isBeamActive ? -animTick * 0.9 : 0;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.bezierCurveTo(c1x, c1y, c2x, c2y, x1, y1);
      ctx.stroke();
      ctx.setLineDash([]);

      // Traveling dataflow pulse dots showing active timeline frame sampling -> central 3D fusion
      if (isBeamActive) {
        const pulseCount = playing ? 2 : 1;
        for (let p = 0; p < pulseCount; p++) {
          const u = ((playing ? animTick * 0.015 : 0.48) + p * 0.5) % 1;
          const omt = 1 - u;
          const px = omt * omt * omt * x0 + 3 * omt * omt * u * c1x + 3 * omt * u * u * c2x + u * u * u * x1;
          const py = omt * omt * omt * y0 + 3 * omt * omt * u * c1y + 3 * omt * u * u * c2y + u * u * u * y1;
          ctx.globalAlpha = 0.95;
          ctx.fillStyle = beam.color;
          ctx.beginPath();
          ctx.arc(px, py, 3.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#0a0f19';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 3c. Top-center subtle playback phase caption
    if (proofData.mode === 0) {
      ctx.save();
      const bannerText = playing
        ? `● 正在实时融合播放 · ${demoState.phaseTitle}`
        : '❚❚ 已暂停 · 拖动两侧时间线游标 Selector_H / Selector_V 实时采样';
      ctx.font = '600 11.5px "IBM Plex Mono", "Plus Jakarta Sans", monospace';
      const tw = ctx.measureText(bannerText).width;
      const bx = cssW * 0.5 - tw * 0.5 - 12;
      const by = 18;
      ctx.fillStyle = 'rgba(10, 15, 25, 0.78)';
      ctx.strokeStyle = playing ? 'rgba(56, 189, 248, 0.35)' : 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(bx, by, tw + 24, 24, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = playing ? '#7dd3fc' : '#cbd5e1';
      ctx.textAlign = 'center';
      ctx.fillText(bannerText, cssW * 0.5, by + 16);
      ctx.restore();
    }

    for (const ar of proofData.arrows) {
      const [x1, y1] = worldMilliToCanvas(ar.x1, ar.y1, cssW, cssH, pxPerUnit);
      const [x2, y2] = worldMilliToCanvas(ar.x2, ar.y2, cssW, cssH, pxPerUnit);
      const ang = Math.atan2(y2 - y1, x2 - x1);
      const head = 7;
      ctx.save();
      ctx.strokeStyle = ar.color;
      ctx.fillStyle = ar.color;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - head * Math.cos(ang - 0.45), y2 - head * Math.sin(ang - 0.45));
      ctx.lineTo(x2 - head * Math.cos(ang + 0.45), y2 - head * Math.sin(ang + 0.45));
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    for (const lb of proofData.labels) {
      const [lx, ly] = worldMilliToCanvas(lb.worldX, lb.worldY, cssW, cssH, pxPerUnit);
      ctx.save();
      ctx.font = `600 ${lb.size ?? 11}px "IBM Plex Mono", "Plus Jakarta Sans", monospace`;
      ctx.fillStyle = lb.color;
      ctx.textAlign = lb.align ?? 'center';
      ctx.fillText(lb.text, lx, ly);
      ctx.restore();
    }
  }

  // 4. CurveComplex Vertex & Shared-Edge Handles (Builder Sculpting)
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
    const pos = lastHandleScreenPos.get(h.id) ?? worldMilliToCanvas(h.worldX, h.worldY, cssW, cssH, pxPerUnit);
    if (Math.hypot(px - pos[0], py - pos[1]) <= 18) {
      dragMode = 'lens';
      activeLensHandle = h;
      canvas.setPointerCapture(ev.pointerId);
      return;
    }
  }

  // 1.15 Hit-test per-slot cursor dot (scrub frameTick) vs outer weight ring (drag weight 0..1000)
  for (const sz of lastSlotCursorZones) {
    const dist = Math.hypot(px - sz.cx, py - sz.cy);
    if (dist <= 11 && !ev.shiftKey) {
      if (sz.weight <= 0) {
        const wakeW = lastNonZeroSlotWeight.get(sz.key) ?? 1000;
        preSoloWeights.delete(sz.selectorId);
        controller.patchFrameSelectorSlots(sz.selectorId, [{ timelineId: sz.timelineId, weight: wakeW }]);
        syncPortControlsInPlace();
      }
      dragMode = 'slot_cursor';
      activeSlotZone = sz;
      canvas.setPointerCapture(ev.pointerId);
      needsRedraw = true;
      return;
    }
    if (dist <= 22) {
      const angle = Math.atan2(py - sz.cy, px - sz.cx);
      let norm = (angle + Math.PI / 2) / (Math.PI * 2);
      if (norm < 0) norm += 1;
      const nextW = Math.max(0, Math.min(1000, Math.round(norm * 1000)));
      if (nextW > 0) lastNonZeroSlotWeight.set(sz.key, nextW);
      preSoloWeights.delete(sz.selectorId);
      controller.patchFrameSelectorSlots(sz.selectorId, [{ timelineId: sz.timelineId, weight: nextW }]);
      dragMode = 'slot_weight';
      activeSlotZone = sz;
      canvas.setPointerCapture(ev.pointerId);
      syncPortControlsInPlace();
      needsRedraw = true;
      return;
    }
  }

  // 1.25 Hit-test Driver-mode AE filmstrip scrub bar (click or drag anywhere on filmstrip)
  for (const fz of lastFilmstripScrubZones) {
    if (px >= fz.x && px <= fz.x + fz.w && py >= fz.y && py <= fz.y + fz.h) {
      const t = Math.max(0, Math.min(1, (px - fz.x) / Math.max(1, fz.w)));
      if (fz.selectorId !== undefined && fz.timelineId !== undefined) {
        const lo = fz.minTick ?? 0;
        const hi = fz.maxTick ?? 1000;
        const frameTick = Math.round(lo + (hi - lo) * t);
        controller.patchFrameSelectorSlots(fz.selectorId, [{ timelineId: fz.timelineId, frameTick }]);
      } else {
        const portSpec = controller.world.publicPorts.find((p) => p.portId === fz.portId);
        if (portSpec) {
          const val = Math.round(portSpec.minVal + (portSpec.maxVal - portSpec.minVal) * t);
          controller.drivePort(portSpec.portId, val);
        }
      }
      dragMode = 'filmstrip';
      activeFilmstripZone = fz;
      canvas.setPointerCapture(ev.pointerId);
      syncPortControlsInPlace();
      needsRedraw = true;
      return;
    }
  }

  // 1.4 Hit-test per-slot `+` (relative) / `=` (absolute) blendMode micro-toggle
  for (const bz of lastSlotBlendZones) {
    if (px >= bz.x && px <= bz.x + bz.w && py >= bz.y && py <= bz.y + bz.h) {
      if (controller.descriptor.liveReadout === 'exact_3d_proof') pauseExact3DAutoPlay();
      const nextMode = bz.blendMode === 'absolute' ? 'relative' : 'absolute';
      controller.setFrameSelectorSlot(bz.selectorId, bz.timelineId, { blendMode: nextMode });
      syncPortControlsInPlace();
      syncFeedbackIfChanged();
      updateChrome();
      needsRedraw = true;
      if (activeTab !== null) renderDrawer();
      return;
    }
  }

  // 1.5 Hit-test slot rails (default additive scrub) & labels (Click=Mute/Unmute, Alt+Click/DblClick=Solo, Vertical Drag=Reorder)
  for (const z of lastTrackHitZones) {
    if (px >= z.x && px <= z.x + z.w && py >= z.y && py <= z.y + z.h) {
      if (controller.descriptor.liveReadout === 'exact_3d_proof') pauseExact3DAutoPlay();
      if (
        z.isRailBody &&
        z.selectorId !== undefined &&
        z.timelineId !== undefined &&
        z.railX0 !== undefined &&
        z.railX1 !== undefined
      ) {
        const lo = z.minTick ?? 0;
        const hi = z.maxTick ?? 1000;
        const t = Math.max(0, Math.min(1, (px - z.railX0) / Math.max(1, z.railX1 - z.railX0)));
        const frameTick = Math.round(lo + (hi - lo) * t);
        const wakeWeight =
          (z.weight ?? 0) <= 0 ? (lastNonZeroSlotWeight.get(z.key) ?? 1000) : undefined;
        if (wakeWeight !== undefined) preSoloWeights.delete(z.selectorId);
        controller.patchFrameSelectorSlots(z.selectorId, [
          {
            timelineId: z.timelineId,
            frameTick,
            ...(wakeWeight !== undefined ? { weight: wakeWeight } : {}),
          },
        ]);
        dragMode = 'slot_cursor';
        activeSlotZone = {
          selectorId: z.selectorId,
          timelineId: z.timelineId,
          cx: px,
          cy: z.y + z.h / 2,
          railX0: z.railX0,
          railX1: z.railX1,
          minTick: lo,
          maxTick: hi,
          weight: wakeWeight ?? z.weight ?? 1000,
          key: z.key,
        };
        canvas.setPointerCapture(ev.pointerId);
      } else if (z.selectorId !== undefined && z.timelineId !== undefined) {
        dragMode = 'slot_label';
        activeSlotLabelDrag = {
          selectorId: z.selectorId,
          timelineId: z.timelineId,
          key: z.key,
          startY: py,
          altKey: ev.altKey,
          slotIndex: z.slotIndex ?? 0,
          moved: false,
        };
        canvas.setPointerCapture(ev.pointerId);
        needsRedraw = true;
        return;
      } else if (z.portId !== undefined && z.value !== undefined) {
        controller.drivePort(z.portId, z.value);
      }
      syncPortControlsInPlace();
      syncFeedbackIfChanged();
      updateChrome();
      needsRedraw = true;
      if (activeTab !== null) renderDrawer();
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

  // 2.5 Hit-test canonical mother curve c midpoint/lips when parted so user drags single truth
  if (lastRenderedView.tearInfo && lastRenderedView.tearInfo.gapFrac > 0.001) {
    const [mx, my] = worldMilliToCanvas(
      lastRenderedView.tearInfo.motherMidPt[0],
      lastRenderedView.tearInfo.motherMidPt[1],
      cssW,
      cssH,
      pxPerUnit,
    );
    if (Math.hypot(px - mx, py - my) <= 28) {
      dragMode = 'vertex';
      lastPointerWorld = canvasToWorldMilli(px, py, cssW, cssH, pxPerUnit);
      controller.beginVertexDrag(lastRenderedView.tearInfo.seamMidVertexId);
      canvas.setPointerCapture(ev.pointerId);
      needsRedraw = true;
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
    if (controller.descriptor.liveReadout === 'exact_3d_proof') pauseExact3DAutoPlay();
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
  const rect = canvas.getBoundingClientRect();
  const px = ev.clientX - rect.left;
  const py = ev.clientY - rect.top;
  const { cssW, cssH, pxPerUnit } = getStageMetrics();

  if (dragMode === 'none') {
    let overHandle = false;
    if (lastRenderedView) {
      for (const h of lastRenderedView.lensHandles) {
        const pos =
          lastHandleScreenPos.get(h.id) ?? worldMilliToCanvas(h.worldX, h.worldY, cssW, cssH, pxPerUnit);
        if (Math.hypot(px - pos[0], py - pos[1]) <= 18) {
          overHandle = true;
          break;
        }
      }
    }
    let nextHoveredSlotKey: string | null = null;
    let overSlotRing = false;
    if (!overHandle) {
      for (const sz of lastSlotCursorZones) {
        const dist = Math.hypot(px - sz.cx, py - sz.cy);
        if (dist <= 22) {
          nextHoveredSlotKey = sz.key;
          overSlotRing = dist > 11;
          break;
        }
      }
    }
    let overFilmstrip = false;
    if (!overHandle && !nextHoveredSlotKey) {
      for (const fz of lastFilmstripScrubZones) {
        if (px >= fz.x && px <= fz.x + fz.w && py >= fz.y && py <= fz.y + fz.h) {
          overFilmstrip = true;
          break;
        }
      }
    }
    let nextHoveredBlendKey: string | null = null;
    if (!overHandle && !nextHoveredSlotKey && !overFilmstrip) {
      for (const bz of lastSlotBlendZones) {
        if (px >= bz.x && px <= bz.x + bz.w && py >= bz.y && py <= bz.y + bz.h) {
          nextHoveredBlendKey = bz.key;
          break;
        }
      }
    }
    let nextHoveredKey: string | null = null;
    let overRailBody = false;
    if (!overHandle && !nextHoveredSlotKey && !overFilmstrip && !nextHoveredBlendKey) {
      for (const z of lastTrackHitZones) {
        if (px >= z.x && px <= z.x + z.w && py >= z.y && py <= z.y + z.h) {
          nextHoveredKey = z.key;
          overRailBody = Boolean(z.isRailBody);
          break;
        }
      }
    }
    canvas.style.cursor = overHandle
      ? 'grab'
      : nextHoveredSlotKey
        ? overSlotRing
          ? 'ns-resize'
          : 'ew-resize'
        : overFilmstrip || overRailBody
          ? 'ew-resize'
          : nextHoveredBlendKey || nextHoveredKey
            ? 'pointer'
            : '';
    if (
      nextHoveredKey !== hoveredTrackKey ||
      nextHoveredSlotKey !== hoveredSlotKey ||
      nextHoveredBlendKey !== hoveredBlendKey
    ) {
      hoveredTrackKey = nextHoveredKey;
      hoveredSlotKey = nextHoveredSlotKey;
      hoveredBlendKey = nextHoveredBlendKey;
      needsRedraw = true;
    }
    return;
  }

  if (dragMode === 'slot_label' && activeSlotLabelDrag) {
    if (!activeSlotLabelDrag.moved && Math.abs(py - activeSlotLabelDrag.startY) >= 8) {
      activeSlotLabelDrag.moved = true;
      canvas.style.cursor = 'grabbing';
      needsRedraw = true;
    }
    if (activeSlotLabelDrag.moved) {
      const siblingLabels = lastTrackHitZones.filter(
        (z) =>
          !z.isRailBody &&
          z.selectorId === activeSlotLabelDrag!.selectorId &&
          z.slotIndex !== undefined,
      );
      let bestIdx = activeSlotLabelDrag.slotIndex;
      let bestDist = Infinity;
      for (const sib of siblingLabels) {
        const cy = sib.y + sib.h / 2;
        const d = Math.abs(py - cy);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = sib.slotIndex!;
        }
      }
      if (bestIdx !== activeSlotLabelDrag.slotIndex) {
        controller.reorderFrameSelectorSlot(
          activeSlotLabelDrag.selectorId,
          activeSlotLabelDrag.timelineId,
          bestIdx,
        );
        activeSlotLabelDrag.slotIndex = bestIdx;
        needsRedraw = true;
      }
    }
    return;
  }

  if (dragMode === 'slot_cursor' && activeSlotZone) {
    const t = Math.max(
      0,
      Math.min(1, (px - activeSlotZone.railX0) / Math.max(1, activeSlotZone.railX1 - activeSlotZone.railX0)),
    );
    const frameTick = Math.round(
      activeSlotZone.minTick + (activeSlotZone.maxTick - activeSlotZone.minTick) * t,
    );
    controller.setFrameSelectorSlot(activeSlotZone.selectorId, activeSlotZone.timelineId, { frameTick });
    syncPortControlsInPlace();
    needsRedraw = true;
    return;
  }

  if (dragMode === 'slot_weight' && activeSlotZone) {
    const angle = Math.atan2(py - activeSlotZone.cy, px - activeSlotZone.cx);
    let norm = (angle + Math.PI / 2) / (Math.PI * 2);
    if (norm < 0) norm += 1;
    const nextW = Math.max(0, Math.min(1000, Math.round(norm * 1000)));
    if (nextW > 0) lastNonZeroSlotWeight.set(activeSlotZone.key, nextW);
    preSoloWeights.delete(activeSlotZone.selectorId);
    controller.setFrameSelectorSlot(activeSlotZone.selectorId, activeSlotZone.timelineId, { weight: nextW });
    syncPortControlsInPlace();
    needsRedraw = true;
    return;
  }

  if (dragMode === 'filmstrip' && activeFilmstripZone) {
    const t = Math.max(0, Math.min(1, (px - activeFilmstripZone.x) / Math.max(1, activeFilmstripZone.w)));
    if (activeFilmstripZone.selectorId !== undefined && activeFilmstripZone.timelineId !== undefined) {
      const lo = activeFilmstripZone.minTick ?? 0;
      const hi = activeFilmstripZone.maxTick ?? 1000;
      const frameTick = Math.round(lo + (hi - lo) * t);
      controller.setFrameSelectorSlot(
        activeFilmstripZone.selectorId,
        activeFilmstripZone.timelineId,
        { frameTick },
      );
    } else {
      const portSpec = controller.world.publicPorts.find((p) => p.portId === activeFilmstripZone!.portId);
      if (portSpec) {
        const val = Math.round(portSpec.minVal + (portSpec.maxVal - portSpec.minVal) * t);
        controller.drivePort(portSpec.portId, val);
      }
    }
    syncPortControlsInPlace();
    needsRedraw = true;
    return;
  }

  const [wx, wy] = canvasToWorldMilli(px, py, cssW, cssH, pxPerUnit);

  if (dragMode === 'lens' && activeLensHandle) {
    if (controller.descriptor.liveReadout === 'exact_3d_proof') pauseExact3DAutoPlay();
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
  const prevLabelDrag = activeSlotLabelDrag;
  dragMode = 'none';
  activeLensHandle = null;
  activeFilmstripZone = null;
  activeSlotZone = null;
  activeSlotLabelDrag = null;
  if (prevMode === 'slot_label' && prevLabelDrag) {
    canvas.style.cursor = '';
    if (!prevLabelDrag.moved) {
      if (prevLabelDrag.altKey) {
        toggleSlotSolo(prevLabelDrag.selectorId, prevLabelDrag.timelineId);
      } else {
        toggleSlotMute(prevLabelDrag.selectorId, prevLabelDrag.timelineId, prevLabelDrag.key);
      }
    }
    syncPortControlsInPlace();
    syncFeedbackIfChanged();
    updateChrome();
    needsRedraw = true;
    if (activeTab !== null) renderDrawer();
    return;
  }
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
    if (prevMode === 'lens' && activeTab === 'proof') {
      window.requestAnimationFrame(() => renderDrawer());
    }
  }
}

canvas.addEventListener('pointerup', finishPointerDrag);
canvas.addEventListener('pointercancel', finishPointerDrag);
canvas.addEventListener('pointerleave', () => {
  if (hoveredTrackKey !== null || hoveredSlotKey !== null || hoveredBlendKey !== null) {
    hoveredTrackKey = null;
    hoveredSlotKey = null;
    hoveredBlendKey = null;
    needsRedraw = true;
  }
  if (dragMode === 'none') canvas.style.cursor = '';
});

// Native mouse-wheel: fine-adjust slot weight when hovering a slot ring/dot, otherwise zoom stage
canvas.addEventListener(
  'wheel',
  (ev) => {
    ev.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    for (const sz of lastSlotCursorZones) {
      if (Math.hypot(px - sz.cx, py - sz.cy) <= 22) {
        const deltaW = ev.deltaY < 0 ? 50 : -50;
        const nextW = Math.max(0, Math.min(1000, sz.weight + deltaW));
        if (nextW > 0) lastNonZeroSlotWeight.set(sz.key, nextW);
        preSoloWeights.delete(sz.selectorId);
        controller.setFrameSelectorSlot(sz.selectorId, sz.timelineId, { weight: nextW });
        syncPortControlsInPlace();
        needsRedraw = true;
        return;
      }
    }
    const factor = ev.deltaY < 0 ? 1.08 : 1 / 1.08;
    zoom = Math.max(0.55, Math.min(2.4, Number((zoom * factor).toFixed(3))));
    needsRedraw = true;
  },
  { passive: false },
);

// Canvas-First Four-Domain Semantic Zoom: Double-Click Dive (Handle/Timeline -> L1, Vertex -> CurveComplex, Empty -> Zoom Reset)
canvas.addEventListener('dblclick', (ev) => {
  if (lastRenderedView && lastRenderedEvalC) {
    const rect = canvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    const { cssW, cssH, pxPerUnit } = getStageMetrics();

    // 0. Double-clicking a FrameSelector slot label toggles reversible Solo (one-hot weight shortcut)
    for (const z of lastTrackHitZones) {
      if (
        !z.isRailBody &&
        z.selectorId !== undefined &&
        z.timelineId !== undefined &&
        px >= z.x &&
        px <= z.x + z.w &&
        py >= z.y &&
        py <= z.y + z.h
      ) {
        toggleSlotSolo(z.selectorId, z.timelineId);
        syncPortControlsInPlace();
        updateChrome();
        needsRedraw = true;
        if (activeTab !== null) renderDrawer();
        return;
      }
    }

    // 1. Double-clicking near a LensHandle or Timeline guide dives into ActionTimeline Level 1
    for (const h of lastRenderedView.lensHandles) {
      const [hx, hy] = worldMilliToCanvas(h.worldX, h.worldY, cssW, cssH, pxPerUnit);
      if (Math.hypot(px - hx, py - hy) <= 24) {
        const tl = controller.getActiveTimeline();
        if (tl) {
          controller.openTimelineLevel(tl.id, 1);
          syncFeedbackIfChanged(true);
          updateChrome();
          renderTimelineTray();
          needsRedraw = true;
          return;
        }
      }
    }

    // 2. Double-clicking near a CurveComplex vertex dives into CurveComplex anatomy
    const vPos = getWarpedVertexScreenPositions(lastRenderedView, lastRenderedEvalC);
    for (const [vid, [vx, vy]] of vPos.entries()) {
      if (Math.hypot(px - vx, py - vy) <= 20) {
        const res = controller.diveInto({
          domain: 'curveComplex',
          edgeId: controller.selectedEdgeId,
          vertexId: vid,
          label: `CurveComplex · v${vid}`,
        });
        if (res.ok) {
          showVisualGuides = true;
          activeTab = 'tree';
        }
        syncFeedbackIfChanged(true);
        updateChrome();
        renderDrawer();
        needsRedraw = true;
        return;
      }
    }
    // 3. Double-clicking anywhere while outside the asset boundary expands cleanly into its interior
    if (!controller.isInsideAsset) {
      const res = controller.expandAssetInterior();
      if (res.ok) {
        showVisualGuides = true;
      }
      syncFeedbackIfChanged(true);
      updateChrome();
      renderTimelineTray();
      renderDrawer();
      needsRedraw = true;
      return;
    }
  }

  if (zoom !== 1.0) {
    zoom = 1.0;
    needsRedraw = true;
  }
});

function performHistoryAction(kind: 'undo' | 'redo'): void {
  const changed = kind === 'undo' ? controller.undo() : controller.redo();
  if (!changed) return;
  syncFeedbackIfChanged(true);
  updateChrome();
  renderTimelineTray();
  renderDrawer();
  needsRedraw = true;
}

// Uniform `Esc` Collapse across all Four Domains + Undo/Redo Shortcuts (Cmd/Ctrl+Z, Cmd/Ctrl+Shift+Z, Ctrl+Y)
window.addEventListener('keydown', (ev) => {
  const target = ev.target as HTMLElement | null;
  const isTextInput =
    target !== null &&
    (target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.tagName === 'SELECT' ||
      target.isContentEditable);

  if (!isTextInput && (ev.metaKey || ev.ctrlKey)) {
    const key = ev.key.toLowerCase();
    if (key === 'z' && !ev.altKey) {
      ev.preventDefault();
      performHistoryAction(ev.shiftKey ? 'redo' : 'undo');
      return;
    }
    if (key === 'y' && ev.ctrlKey && !ev.metaKey && !ev.shiftKey && !ev.altKey) {
      ev.preventDefault();
      performHistoryAction('redo');
      return;
    }
  }

  if (ev.key !== 'Escape') return;
  if (openCrumbMenuEl) {
    closeCrumbMenu();
    return;
  }
  if (controller.collapseZoom()) {
    syncFeedbackIfChanged(true);
    updateChrome();
    renderTimelineTray();
    renderDrawer();
    needsRedraw = true;
  } else if (activeTab !== null) {
    activeTab = null;
    updateChrome();
    needsRedraw = true;
  }
});

window.addEventListener('click', (ev) => {
  if (openCrumbMenuEl && !openCrumbMenuEl.contains(ev.target as Node)) {
    closeCrumbMenu();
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

navTimeline.addEventListener('click', () => {
  const tl = controller.getActiveTimeline();
  if (!tl) return;
  if (controller.timelineExpandLevel === 0) {
    controller.openTimelineLevel(tl.id, 1);
  } else {
    controller.openTimelineLevel(tl.id, 0);
  }
  syncFeedbackIfChanged(true);
  updateChrome();
  renderTimelineTray();
  needsRedraw = true;
});

btnZoomEsc.addEventListener('click', () => {
  if (controller.collapseZoom()) {
    syncFeedbackIfChanged(true);
    updateChrome();
    renderTimelineTray();
    renderDrawer();
    needsRedraw = true;
  }
});

navProof.addEventListener('click', () => toggleDrawerTab('proof'));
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

btnUndo.addEventListener('click', () => {
  performHistoryAction('undo');
});

btnRedo.addEventListener('click', () => {
  performHistoryAction('redo');
});

btnReset.addEventListener('click', () => {
  controller.resetCurrentAsset();
  lastNonZeroSlotWeight.clear();
  preSoloWeights.clear();
  expandedSceneGroups.clear();
  expandedSceneGroups.add(controller.rootAssetNodeId);
  lastNotifiedText = controller.lastFeedback.message;
  zoom = 1.0;
  needsRedraw = true;
  updateChrome();
  renderTimelineTray();
  renderDrawer();
});

btnInteriorToggle.addEventListener('click', () => {
  if (controller.isInsideAsset) {
    controller.collapseToAssetBoundary();
  } else {
    const res = controller.expandAssetInterior();
    if (res.ok) {
      showVisualGuides = true;
    }
  }
  syncFeedbackIfChanged(true);
  needsRedraw = true;
  updateChrome();
  renderTimelineTray();
  if (activeTab === 'tree' || activeTab === 'code') renderDrawer();
});

btnSealLock.addEventListener('click', () => {
  controller.setAssetSealed(!controller.assetSealed);
  syncFeedbackIfChanged(true);
  needsRedraw = true;
  updateChrome();
  renderTimelineTray();
  if (activeTab === 'tree' || activeTab === 'code') renderDrawer();
});

window.addEventListener('resize', () => {
  closeCrumbMenu();
  needsRedraw = true;
});

// ---------------------------------------------------------------------------
// Main Animation Loop (Zero Idle Redraw when Paused)
// ---------------------------------------------------------------------------

function tick(): void {
  if (playing && controller.descriptor.autoAnimate) {
    animTick += 1;
    if (controller.descriptor.liveReadout === 'exact_3d_proof' && dragMode === 'none') {
      const demo = getExact3DDemoState(animTick);
      controller.drivePort(1, demo.yawMilli);
      controller.drivePort(2, demo.pitchMilli);
    }
    needsRedraw = true;
  }
  if (needsRedraw) {
    needsRedraw = false;
    drawFrame();
  }
  requestAnimationFrame(tick);
}

// Initial bootstrap (drawer & timeline tray start collapsed at Level 0 — stage owns 100% viewport)
updateChrome();
renderTimelineTray();
drawFrame();
requestAnimationFrame(tick);
