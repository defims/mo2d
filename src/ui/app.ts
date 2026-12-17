// SPDX-License-Identifier: MIT OR Apache-2.0
import { audioDsp } from '../core/audio.ts';
import { commitThreePhase } from '../core/commit.ts';
import {
  clamp,
  clampRbfDelta,
  computeArrangement,
  evalCapsuleSDF,
  evalSplinePoint,
  pointInLoop,
  segmentIntersect,
} from '../core/geometry.ts';
import {
  applyApprovedDelta,
  resetStrokeRestLengths,
  stepManifoldBundles,
  stepWorld,
} from '../core/physics.ts';
import type {
  EffectHandlerKind,
  SplineNode,
  Stroke,
  Vec2,
  WorldState,
} from '../core/types.ts';
import {
  type Camera,
  type GesturePreview,
  renderStage,
  screenToWorld,
} from '../render/renderer.ts';
import { MO2D_V4_SDF_WGSL } from '../render/sdf_shader.wgsl.ts';
import { RFC004_WAST_ABI } from '../core/wast.ts';
import {
  createSeedWorld,
  refreshGhostSuggestions,
  SEED_PRESETS,
  type SeedPresetId,
} from '../world/genesis.ts';

const canvas = document.getElementById('stage') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;

const playBtn = document.getElementById('playBtn') as HTMLButtonElement;
const hypergraphNav = document.getElementById('hypergraphNav') as HTMLButtonElement;
const audioNav = document.getElementById('audioNav') as HTMLButtonElement;
const inspectNav = document.getElementById('inspectNav') as HTMLButtonElement;
const docsNav = document.getElementById('docsNav') as HTMLButtonElement;

const seedSelect = document.getElementById('seedSelect') as HTMLSelectElement;
const resetStageBtn = document.getElementById('resetStageBtn') as HTMLButtonElement;
const undoStageBtn = document.getElementById('undoStageBtn') as HTMLButtonElement;
const zoomOutBtn = document.getElementById('zoomOutBtn') as HTMLButtonElement;
const zoomInBtn = document.getElementById('zoomInBtn') as HTMLButtonElement;
const zoomReadout = document.getElementById('zoomReadout') as HTMLSpanElement;
const statusReadout = document.getElementById('statusReadout') as HTMLSpanElement;

const drawer = document.getElementById('drawer') as HTMLElement;
const drawerTitle = document.getElementById('drawerTitle') as HTMLSpanElement;
const closeDrawerBtn = document.getElementById('closeDrawerBtn') as HTMLButtonElement;
const docsPanel = document.getElementById('docsPanel') as HTMLDivElement;
const docSelect = document.getElementById('docSelect') as HTMLSelectElement;
const docContent = document.getElementById('docContent') as HTMLPreElement;
const inspectPanel = document.getElementById('inspectPanel') as HTMLDivElement;
const inspectMeta = document.getElementById('inspectMeta') as HTMLDivElement;
const v4ControlsWrap = document.getElementById('v4ControlsWrap') as HTMLDivElement;
const wastEditorWrap = document.getElementById('wastEditorWrap') as HTMLDivElement;
const wastInput = document.getElementById('wastInput') as HTMLTextAreaElement;
const applyWastBtn = document.getElementById('applyWastBtn') as HTMLButtonElement;
const sandboxList = document.getElementById('sandboxList') as HTMLDivElement;
const toggleWastAbiBtn = document.getElementById('toggleWastAbiBtn') as HTMLButtonElement;
const wastAbiCode = document.getElementById('wastAbiCode') as HTMLPreElement;
const toggleWgslBtn = document.getElementById('toggleWgslBtn') as HTMLButtonElement;
const wgslCode = document.getElementById('wgslCode') as HTMLPreElement;
const inspectTree = document.getElementById('inspectTree') as HTMLDivElement;

let world: WorldState = createSeedWorld('genesis-v4');
let camera: Camera = { x: 95, y: -5, zoom: 0.88 };
let playing = true;
let showHypergraph = true;
let selectedId: string | null = null;
let drawerMode: 'docs' | 'inspect' | null = null;
let spaceHeld = false;
let idCounter = 100;
const undoStack: string[] = [];

wastAbiCode.textContent = RFC004_WAST_ABI;
wgslCode.textContent = MO2D_V4_SDF_WGSL;
zoomReadout.textContent = `${Math.round(camera.zoom * 100)}%`;

function snapshotUndo(): void {
  const serialized = JSON.stringify({
    time: world.time,
    nextOrder: world.nextOrder,
    strokes: world.strokes,
    ghosts: world.ghosts,
    seedName: world.seedName,
  });
  undoStack.push(serialized);
  if (undoStack.length > 32) undoStack.shift();
}

function restoreUndo(): void {
  const snap = undoStack.pop();
  if (!snap) return;
  const parsed = JSON.parse(snap) as {
    time: number;
    nextOrder: number;
    strokes: Stroke[];
    ghosts: WorldState['ghosts'];
    seedName: string;
  };
  world.time = parsed.time;
  world.nextOrder = parsed.nextOrder;
  world.strokes = parsed.strokes;
  world.ghosts = parsed.ghosts;
  world.seedName = parsed.seedName;
  world.sandboxPending = new Map();
  world.recentEffects = [];
  world.arrangement = computeArrangement(world.strokes, camera.zoom);
  selectedId = null;
  refreshInspector();
}

type ActiveGesture =
  | {
      kind: 'pan';
      startScreen: Vec2;
      startCam: Vec2;
    }
  | {
      kind: 'manifold-compass';
      loopId: string;
      center: Vec2;
      radius: number;
      secondary?: boolean;
    }
  | {
      kind: 'manifold-phase';
      loopId: string;
      center: Vec2;
    }
  | {
      kind: 'manifold-fov';
      loopId: string;
      pinOriginX: number;
    }
  | {
      kind: 'afterimage-slingshot';
      strokeId: string;
      anchor: Vec2;
      startWorld: Vec2;
      currentWorld: Vec2;
      basePrevNodes: Array<{ prevX: number; prevY: number }>;
    }
  | {
      kind: 'rbf-warp';
      strokeId: string;
      startWorld: Vec2;
      currentWorld: Vec2;
      opIndex: number;
      sigma: number;
    }
  | {
      kind: 'pending-hit';
      strokeId: string;
      nodeIndex: number;
      hitLoopWhole: boolean;
      startWorld: Vec2;
      lastWorld: Vec2;
      startTime: number;
      holdTimer: number;
      didFork: boolean;
      snapshotNodes: SplineNode[];
      childSnapshots: Array<{ id: string; nodes: SplineNode[] }>;
    }
  | {
      kind: 'draw-or-splice';
      points: Array<{ x: number; y: number; r: number; t: number }>;
      peakSpeed: number;
    };

let activeGesture: ActiveGesture | null = null;

function resizeCanvas(): void {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.floor(rect.width * dpr));
  canvas.height = Math.max(1, Math.floor(rect.height * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function pointerWorld(ev: PointerEvent): { screen: Vec2; worldPt: Vec2 } {
  const rect = canvas.getBoundingClientRect();
  const screen = { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
  return {
    screen,
    worldPt: screenToWorld(screen, camera, rect.width, rect.height),
  };
}

function cloneNodes(nodes: SplineNode[]): SplineNode[] {
  return nodes.map((n) => ({ ...n }));
}

function maybeAutoExpandFontsOnZoom(): void {
  if (camera.zoom < 2.15) return;
  for (const s of world.strokes) {
    if (s.tensor?.role === 'font-bytes' && s.tensor.fontShaper && !s.tensor.fontShaper.expanded) {
      const box = world.arrangement.loopBBoxes.get(s.id);
      if (!box) continue;
      const cx = (box.minX + box.maxX) * 0.5;
      const cy = (box.minY + box.maxY) * 0.5;
      if (Math.hypot(cx - camera.x, cy - camera.y) <= 280) {
        snapshotUndo();
        commitThreePhase(world, { phase2ExpandFontLoopId: s.id }, camera.zoom);
        refreshInspector();
      }
    }
  }
}

function hitSandboxPort(pt: Vec2): string | null {
  for (const [loopId, queue] of world.sandboxPending.entries()) {
    if (queue.length === 0) continue;
    const box = world.arrangement.loopBBoxes.get(loopId);
    if (!box) continue;
    const portX = (box.minX + box.maxX) * 0.5;
    const portY = box.maxY;
    if (Math.hypot(pt.x - portX, pt.y - portY) <= 22 / camera.zoom) {
      return loopId;
    }
  }
  return null;
}

function hitGhostStroke(pt: Vec2): number {
  for (let i = 0; i < world.ghosts.length; i++) {
    const g = world.ghosts[i];
    const tmp: Stroke = {
      id: g.id,
      createdOrder: 0,
      nodes: g.nodes,
      stiffness: g.stiffness,
      color: g.color,
      dynamic: false,
    };
    if (evalCapsuleSDF(tmp, pt).dist <= 12 / camera.zoom) {
      return i;
    }
  }
  return -1;
}

function findHitAfterimage(pt: Vec2, forceSlingshot: boolean): { stroke: Stroke; anchor: Vec2 } | null {
  const pad = 12 / camera.zoom;
  let best: { stroke: Stroke; dist: number; anchor: Vec2 } | null = null;
  for (const s of world.strokes) {
    if (!s.dynamic || s.nodes.length < 2) continue;
    const prevView: Stroke = {
      ...s,
      nodes: s.nodes.map((n) => ({ ...n, x: n.prevX, y: n.prevY })),
    };
    const prevHit = evalCapsuleSDF(prevView, pt);
    const currHit = evalCapsuleSDF(s, pt);
    const match = forceSlingshot
      ? Math.min(prevHit.dist, currHit.dist) <= pad
      : prevHit.dist <= pad && prevHit.dist + 2.5 / camera.zoom < currHit.dist;
    if (match && (!best || prevHit.dist < best.dist)) {
      const anchor = evalSplinePoint(s, prevHit.u, false).pos;
      best = { stroke: s, dist: prevHit.dist, anchor };
    }
  }
  return best ? { stroke: best.stroke, anchor: best.anchor } : null;
}

function findHitManifoldBase(
  pt: Vec2
): {
  kind: 'manifold-compass' | 'manifold-compass-2' | 'manifold-phase' | 'manifold-fov';
  loop: Stroke;
  center: Vec2;
  radius: number;
} | null {
  for (const loop of world.strokes) {
    const bundle = loop.manifoldBundle;
    if (!bundle) continue;
    const box = world.arrangement.loopBBoxes.get(loop.id);
    if (!box) continue;
    const baseCx = (box.minX + box.maxX) * 0.5;
    const baseCy = (box.minY + box.maxY) * 0.5;
    const cx = baseCx + bundle.compassOffset.x;
    const cy = baseCy + bundle.compassOffset.y;
    const r = bundle.compassRadius;

    if (bundle.mode === 'cyclic-orbit') {
      const d = Math.hypot(pt.x - cx, pt.y - cy);
      if (d <= r + 10 / camera.zoom) {
        return { kind: 'manifold-phase', loop, center: { x: cx, y: cy }, radius: r };
      }
      continue;
    }

    // Check Pin_Param_FoV bottom arc-length wire bead
    const wireLen = 10 + clamp(bundle.fovPersp, 0, 1) * 34;
    const fovBeadX = cx + wireLen;
    const fovBeadY = cy + r + 8;
    if (Math.hypot(pt.x - fovBeadX, pt.y - fovBeadY) <= 10 / camera.zoom) {
      return { kind: 'manifold-fov', loop, center: { x: cx, y: cy }, radius: r };
    }

    if (bundle.mode === 'rotor-4d-tesseract' && bundle.compass2Offset) {
      const cx2 = baseCx + bundle.compass2Offset.x;
      const cy2 = baseCy + bundle.compass2Offset.y;
      if (Math.hypot(pt.x - cx2, pt.y - cy2) <= r + 4 / camera.zoom) {
        return { kind: 'manifold-compass-2', loop, center: { x: cx2, y: cy2 }, radius: r };
      }
    }

    const d = Math.hypot(pt.x - cx, pt.y - cy);
    if (d <= r + 4 / camera.zoom) {
      return { kind: 'manifold-compass', loop, center: { x: cx, y: cy }, radius: r };
    }
    if (bundle.mode === 'manifold-4d' && d <= r + 18 / camera.zoom) {
      return { kind: 'manifold-phase', loop, center: { x: cx, y: cy }, radius: r };
    }
  }
  return null;
}

function findHitRbfInterior(pt: Vec2): Stroke | null {
  for (const s of world.strokes) {
    if (s.tensor?.role !== 'image-rgba') continue;
    const poly = world.arrangement.loopPolygons.get(s.id);
    if (!poly) continue;
    if (!pointInLoop(poly, pt)) continue;
    // Let outer boundary clicks still select/move the loop itself
    if (evalCapsuleSDF(s, pt).dist <= 10 / camera.zoom) continue;
    return s;
  }
  return null;
}

function findHitStroke(pt: Vec2): {
  stroke: Stroke;
  nodeIndex: number;
  hitLoopWhole: boolean;
} | null {
  const hitPad = 10 / camera.zoom;
  let best: { stroke: Stroke; dist: number; nodeIndex: number; hitLoopWhole: boolean } | null = null;

  const ordered = [...world.strokes].sort((a, b) => {
    const aLoop = world.arrangement.loops.has(a.id) ? 1 : 0;
    const bLoop = world.arrangement.loops.has(b.id) ? 1 : 0;
    if (aLoop !== bLoop) return aLoop - bLoop;
    return b.createdOrder - a.createdOrder;
  });

  for (const s of ordered) {
    const sdf = evalCapsuleSDF(s, pt);
    if (sdf.dist <= hitPad) {
      let nearIdx = 0;
      let nearD = Infinity;
      for (let i = 0; i < s.nodes.length; i++) {
        const d = Math.hypot(s.nodes[i].x - pt.x, s.nodes[i].y - pt.y);
        if (d < nearD) {
          nearD = d;
          nearIdx = i;
        }
      }
      const keff = world.arrangement.effectiveStiffness.get(s.id) ?? s.stiffness;
      const isLoop = world.arrangement.loops.has(s.id);
      const hitLoopWhole = isLoop || (nearD > 16 / camera.zoom && keff > 0.85);
      if (!best || sdf.dist < best.dist) {
        best = { stroke: s, dist: sdf.dist, nodeIndex: nearIdx, hitLoopWhole };
      }
    }
  }
  return best ? { stroke: best.stroke, nodeIndex: best.nodeIndex, hitLoopWhole: best.hitLoopWhole } : null;
}

function cloneTensor(t: Stroke['tensor']): Stroke['tensor'] {
  if (!t) return undefined;
  return {
    ...t,
    shape: [...t.shape],
    samples: t.samples ? [...t.samples] : undefined,
    fontShaper: t.fontShaper ? { ...t.fontShaper } : undefined,
    imageSpec: t.imageSpec ? { ...t.imageSpec, restCenter: { ...t.imageSpec.restCenter } } : undefined,
    videoSpec: t.videoSpec ? { ...t.videoSpec } : undefined,
  };
}

function executeFork(
  source: Stroke,
  startWorld: Vec2
): { forked: Stroke; children: Array<{ id: string; nodes: SplineNode[] }> } {
  snapshotUndo();
  const forkId = `stroke_${idCounter++}`;
  const forked: Stroke = {
    ...source,
    id: forkId,
    createdOrder: world.nextOrder++,
    protoId: source.id,
    nodes: cloneNodes(source.nodes),
    rbfWarps: source.rbfWarps?.map((w) => ({
      center: { ...w.center },
      delta: { ...w.delta },
      sigma: w.sigma,
    })),
    tensor: cloneTensor(source.tensor),
    wastFn: source.wastFn ? { ...source.wastFn } : undefined,
    label: source.label ? `${source.label} (Fork)` : `Fork ${forkId}`,
  };

  const toInject: Stroke[] = [forked];
  const forkedChildren: Array<{ id: string; nodes: SplineNode[] }> = [];
  if (world.arrangement.loops.has(source.id)) {
    for (const cid of world.arrangement.childrenOf.get(source.id) || []) {
      const child = world.strokes.find((c) => c.id === cid);
      if (!child) continue;
      const childCloneId = `stroke_${idCounter++}`;
      const childClone: Stroke = {
        ...child,
        id: childCloneId,
        createdOrder: world.nextOrder++,
        protoId: child.id,
        nodes: cloneNodes(child.nodes),
        tensor: cloneTensor(child.tensor),
        wastFn: child.wastFn ? { ...child.wastFn } : undefined,
      };
      toInject.push(childClone);
      forkedChildren.push({ id: childCloneId, nodes: cloneNodes(childClone.nodes) });
    }
  }

  commitThreePhase(world, { phase2Inject: toInject }, camera.zoom);
  selectedId = forked.id;
  refreshInspector();
  void startWorld;
  return { forked, children: forkedChildren };
}

function approveSandboxLoop(loopId: string): void {
  const queue = world.sandboxPending.get(loopId);
  if (!queue || queue.length === 0) return;
  const loop = world.strokes.find((s) => s.id === loopId);
  if (!loop) return;
  const items = queue.splice(0, queue.length);
  for (const delta of items) {
    const src = world.strokes.find((s) => s.id === delta.sourceId) || loop;
    applyApprovedDelta({ ...delta, sandboxed: false }, src, world);
  }
  refreshInspector();
}

function collapseGhost(index: number): void {
  const g = world.ghosts[index];
  if (!g) return;
  snapshotUndo();
  world.ghosts.splice(index, 1);

  if (g.sourceStrokeId) {
    const src = world.strokes.find((s) => s.id === g.sourceStrokeId);
    if (src && src.nodes.length >= 2) {
      const first = src.nodes[0];
      const last = src.nodes[src.nodes.length - 1];
      last.x = first.x;
      last.y = first.y;
      last.prevX = first.x;
      last.prevY = first.y;
      world.arrangement = computeArrangement(world.strokes, camera.zoom);
      selectedId = src.id;
      refreshInspector();
      return;
    }
  }

  const id = `stroke_${idCounter++}`;
  const created: Stroke = {
    id,
    createdOrder: world.nextOrder++,
    nodes: cloneNodes(g.nodes),
    stiffness: g.stiffness,
    color: g.color,
    fillColor: g.wastFn || g.tensor ? 'rgba(52, 211, 153, 0.12)' : undefined,
    label: g.reason,
    dynamic: !g.wastFn && !g.tensor && g.stiffness < 0.55,
    blendRadius: g.blendRadius,
    tensor: cloneTensor(g.tensor),
    wastFn: g.wastFn ? { ...g.wastFn } : undefined,
    handler: g.handler,
  };
  commitThreePhase(world, { phase2Inject: [created] }, camera.zoom);
  selectedId = created.id;
  refreshInspector();
}

function executeSplice(slashPts: Vec2[]): boolean {
  if (slashPts.length < 2) return false;
  const start = slashPts[0];
  const end = slashPts[slashPts.length - 1];

  // Check if slashing a sandbox pending port -> drop pending deltas
  for (let i = 0; i < slashPts.length - 1; i++) {
    const mid = {
      x: (slashPts[i].x + slashPts[i + 1].x) * 0.5,
      y: (slashPts[i].y + slashPts[i + 1].y) * 0.5,
    };
    const sbId = hitSandboxPort(mid);
    if (sbId) {
      world.sandboxPending.set(sbId, []);
      refreshInspector();
      return true;
    }
  }

  const phase3Deletes: string[] = [];
  const phase3Cuts: Array<{ strokeId: string; u: number }> = [];

  for (const s of world.strokes) {
    const segCount = Math.max(1, s.nodes.length - 1);
    const hits: number[] = [];
    for (let i = 0; i < s.nodes.length - 1; i++) {
      const hit = segmentIntersect(start, end, s.nodes[i], s.nodes[i + 1]);
      if (hit) {
        const dx = s.nodes[i + 1].x - s.nodes[i].x;
        const dy = s.nodes[i + 1].y - s.nodes[i].y;
        const segLen = Math.hypot(dx, dy) || 1;
        const localT = clamp(Math.hypot(hit.x - s.nodes[i].x, hit.y - s.nodes[i].y) / segLen, 0.05, 0.95);
        hits.push(clamp((i + localT) / segCount, 0.06, 0.94));
      }
    }
    if (hits.length === 0) continue;
    const isLoop = world.arrangement.loops.has(s.id);
    if (!isLoop && s.nodes.length >= 4 && hits.length === 1) {
      // Slice long open ribbon cleanly using Three-Phase descending-u slicing
      phase3Cuts.push({ strokeId: s.id, u: hits[0] });
    } else {
      phase3Deletes.push(s.id);
    }
  }

  if (phase3Deletes.length === 0 && phase3Cuts.length === 0) return false;
  snapshotUndo();
  commitThreePhase(world, { phase3Deletes, phase3Cuts }, camera.zoom);
  if (selectedId && phase3Deletes.includes(selectedId)) selectedId = null;
  refreshInspector();
  return true;
}

canvas.addEventListener('pointerdown', (ev) => {
  canvas.setPointerCapture(ev.pointerId);
  const { screen, worldPt } = pointerWorld(ev);

  // Panning via Space+Drag, Middle click, or Right click
  if (spaceHeld || ev.button === 1 || ev.button === 2) {
    activeGesture = {
      kind: 'pan',
      startScreen: screen,
      startCam: { x: camera.x, y: camera.y },
    };
    return;
  }

  // 1. Check Sandbox pending approval membrane tap
  const sbLoop = hitSandboxPort(worldPt);
  if (sbLoop) {
    approveSandboxLoop(sbLoop);
    return;
  }

  // 2. Check Ghost Stroke Collapse tap
  const ghostIdx = hitGhostStroke(worldPt);
  if (ghostIdx >= 0) {
    collapseGhost(ghostIdx);
    return;
  }

  // 3. Check RFC-004 2D Fiber-Bundle Base Space Compass / Rotor4D / CyclicOrbit / FoV Wire hit
  const manifoldHit = findHitManifoldBase(worldPt);
  if (manifoldHit) {
    selectedId = manifoldHit.loop.id;
    const bundle = manifoldHit.loop.manifoldBundle!;
    bundle.autoOrbit = false;
    if (manifoldHit.kind === 'manifold-compass' || manifoldHit.kind === 'manifold-compass-2') {
      let u = clamp((worldPt.x - manifoldHit.center.x) / Math.max(8, manifoldHit.radius - 4), -1, 1);
      let v = clamp((worldPt.y - manifoldHit.center.y) / Math.max(8, manifoldHit.radius - 4), -1, 1);
      const mag = Math.hypot(u, v);
      if (mag > 1) {
        u /= mag;
        v /= mag;
      }
      if (manifoldHit.kind === 'manifold-compass-2') {
        bundle.yaw2 = u;
        bundle.pitch2 = v;
      } else {
        bundle.cursorPrev.x = u;
        bundle.cursorPrev.y = v;
        bundle.cursorPos.x = u;
        bundle.cursorPos.y = v;
        bundle.yaw = u;
        bundle.pitch = v;
      }
      activeGesture = {
        kind: 'manifold-compass',
        loopId: manifoldHit.loop.id,
        center: manifoldHit.center,
        radius: manifoldHit.radius,
        secondary: manifoldHit.kind === 'manifold-compass-2',
      };
    } else if (manifoldHit.kind === 'manifold-fov') {
      bundle.fovPersp = clamp((worldPt.x - manifoldHit.center.x - 10) / 34, 0, 1);
      activeGesture = {
        kind: 'manifold-fov',
        loopId: manifoldHit.loop.id,
        pinOriginX: manifoldHit.center.x,
      };
    } else {
      const ang = Math.atan2(worldPt.y - manifoldHit.center.y, worldPt.x - manifoldHit.center.x);
      bundle.wPhase = ((ang + Math.PI * 0.5) / (Math.PI * 2) + 1) % 1;
      activeGesture = {
        kind: 'manifold-phase',
        loopId: manifoldHit.loop.id,
        center: manifoldHit.center,
      };
    }
    stepManifoldBundles(world, 0, manifoldHit.loop.id);
    world.arrangement = computeArrangement(world.strokes, camera.zoom);
    refreshInspector();
    return;
  }

  // 4. Check Contravariant Afterimage Slingshot hit (or Shift+drag on any dynamic stroke)
  const afterHit = findHitAfterimage(worldPt, ev.shiftKey);
  if (afterHit) {
    snapshotUndo();
    selectedId = afterHit.stroke.id;
    refreshInspector();
    activeGesture = {
      kind: 'afterimage-slingshot',
      strokeId: afterHit.stroke.id,
      anchor: afterHit.anchor,
      startWorld: worldPt,
      currentWorld: worldPt,
      basePrevNodes: afterHit.stroke.nodes.map((n) => ({ prevX: n.prevX, prevY: n.prevY })),
    };
    return;
  }

  // 4. Check RBF Diffeomorphic Image Loop Interior Drag
  const rbfLoop = findHitRbfInterior(worldPt);
  if (rbfLoop) {
    snapshotUndo();
    selectedId = rbfLoop.id;
    if (!rbfLoop.rbfWarps) rbfLoop.rbfWarps = [];
    const sigma = 48;
    const opIndex = rbfLoop.rbfWarps.length;
    rbfLoop.rbfWarps.push({
      center: { x: worldPt.x, y: worldPt.y },
      delta: { x: 0, y: 0 },
      sigma,
    });
    refreshInspector();
    activeGesture = {
      kind: 'rbf-warp',
      strokeId: rbfLoop.id,
      startWorld: worldPt,
      currentWorld: worldPt,
      opIndex,
      sigma,
    };
    return;
  }

  // 5. Check hit on existing Ribbon Stroke / Loop (Covariant Edit or Hold-to-Fork)
  const hit = findHitStroke(worldPt);
  if (hit) {
    selectedId = hit.stroke.id;
    refreshInspector();

    const childSnapshots: Array<{ id: string; nodes: SplineNode[] }> = [];
    if (hit.hitLoopWhole && world.arrangement.loops.has(hit.stroke.id)) {
      for (const cid of world.arrangement.childrenOf.get(hit.stroke.id) || []) {
        const c = world.strokes.find((s) => s.id === cid);
        if (c) childSnapshots.push({ id: c.id, nodes: cloneNodes(c.nodes) });
      }
    }

    const gesture: ActiveGesture = {
      kind: 'pending-hit',
      strokeId: hit.stroke.id,
      nodeIndex: hit.nodeIndex,
      hitLoopWhole: hit.hitLoopWhole,
      startWorld: worldPt,
      lastWorld: worldPt,
      startTime: performance.now(),
      didFork: false,
      snapshotNodes: cloneNodes(hit.stroke.nodes),
      childSnapshots,
      holdTimer: window.setTimeout(() => {
        const cur = activeGesture;
        if (cur && cur.kind === 'pending-hit' && !cur.didFork) {
          const moved = Math.hypot(
            cur.lastWorld.x - cur.startWorld.x,
            cur.lastWorld.y - cur.startWorld.y
          );
          if (moved < 10 / camera.zoom) {
            const target = world.strokes.find((s) => s.id === cur.strokeId);
            if (target) {
              const { forked, children } = executeFork(target, cur.startWorld);
              cur.didFork = true;
              cur.strokeId = forked.id;
              cur.hitLoopWhole = true;
              cur.snapshotNodes = cloneNodes(forked.nodes);
              cur.childSnapshots = children;
            }
          }
        }
      }, 320),
    };
    activeGesture = gesture;
    return;
  }

  // 6. Empty space -> Inject (freehand ribbon) or Splice (fast straight cross-cut)
  selectedId = null;
  refreshInspector();
  activeGesture = {
    kind: 'draw-or-splice',
    points: [
      {
        x: worldPt.x,
        y: worldPt.y,
        r: ev.pressure > 0 ? 2.5 + ev.pressure * 4 : 3.8,
        t: performance.now(),
      },
    ],
    peakSpeed: 0,
  };
});

canvas.addEventListener('pointermove', (ev) => {
  if (!activeGesture) return;
  const { screen, worldPt } = pointerWorld(ev);

  if (activeGesture.kind === 'pan') {
    camera.x = activeGesture.startCam.x - (screen.x - activeGesture.startScreen.x) / camera.zoom;
    camera.y = activeGesture.startCam.y - (screen.y - activeGesture.startScreen.y) / camera.zoom;
    return;
  }

  if (activeGesture.kind === 'manifold-compass') {
    const cur = activeGesture;
    const loop = world.strokes.find((s) => s.id === cur.loopId);
    const bundle = loop?.manifoldBundle;
    if (!bundle) return;
    let u = clamp((worldPt.x - cur.center.x) / Math.max(8, cur.radius - 4), -1, 1);
    let v = clamp((worldPt.y - cur.center.y) / Math.max(8, cur.radius - 4), -1, 1);
    const mag = Math.hypot(u, v);
    if (mag > 1) {
      u /= mag;
      v /= mag;
    }
    if (cur.secondary) {
      bundle.yaw2 = u;
      bundle.pitch2 = v;
    } else {
      bundle.cursorPrev.x = bundle.cursorPos.x;
      bundle.cursorPrev.y = bundle.cursorPos.y;
      bundle.cursorPos.x = u;
      bundle.cursorPos.y = v;
      bundle.yaw = u;
      bundle.pitch = v;
    }
    stepManifoldBundles(world, 0, cur.loopId);
    world.arrangement = computeArrangement(world.strokes, camera.zoom);
    return;
  }

  if (activeGesture.kind === 'manifold-fov') {
    const cur = activeGesture;
    const loop = world.strokes.find((s) => s.id === cur.loopId);
    const bundle = loop?.manifoldBundle;
    if (!bundle) return;
    bundle.fovPersp = clamp((worldPt.x - cur.pinOriginX - 10) / 34, 0, 1);
    stepManifoldBundles(world, 0, cur.loopId);
    world.arrangement = computeArrangement(world.strokes, camera.zoom);
    return;
  }

  if (activeGesture.kind === 'manifold-phase') {
    const cur = activeGesture;
    const loop = world.strokes.find((s) => s.id === cur.loopId);
    const bundle = loop?.manifoldBundle;
    if (!bundle) return;
    const ang = Math.atan2(worldPt.y - cur.center.y, worldPt.x - cur.center.x);
    bundle.wPhase = ((ang + Math.PI * 0.5) / (Math.PI * 2) + 1) % 1;
    stepManifoldBundles(world, 0, cur.loopId);
    world.arrangement = computeArrangement(world.strokes, camera.zoom);
    return;
  }

  if (activeGesture.kind === 'afterimage-slingshot') {
    const cur = activeGesture;
    const stroke = world.strokes.find((s) => s.id === cur.strokeId);
    if (!stroke) return;
    cur.currentWorld = worldPt;
    const dx = worldPt.x - cur.startWorld.x;
    const dy = worldPt.y - cur.startWorld.y;
    for (let i = 0; i < stroke.nodes.length; i++) {
      const n = stroke.nodes[i];
      const base = cur.basePrevNodes[i];
      if (!n.pinned && base) {
        n.prevX = base.prevX + dx * 0.28;
        n.prevY = base.prevY + dy * 0.28;
      }
    }
    return;
  }

  if (activeGesture.kind === 'rbf-warp') {
    const cur = activeGesture;
    const loop = world.strokes.find((s) => s.id === cur.strokeId);
    const op = loop?.rbfWarps?.[cur.opIndex];
    if (!op) return;
    cur.currentWorld = worldPt;
    op.delta = clampRbfDelta(
      {
        x: worldPt.x - cur.startWorld.x,
        y: worldPt.y - cur.startWorld.y,
      },
      cur.sigma
    );
    return;
  }

  if (activeGesture.kind === 'pending-hit') {
    const cur = activeGesture;
    const movedSinceStart = Math.hypot(
      worldPt.x - cur.startWorld.x,
      worldPt.y - cur.startWorld.y
    );
    if (movedSinceStart > 8 / camera.zoom && !cur.didFork) {
      window.clearTimeout(cur.holdTimer);
    }

    const stroke = world.strokes.find((s) => s.id === cur.strokeId);
    if (!stroke) return;

    const dx = worldPt.x - cur.startWorld.x;
    const dy = worldPt.y - cur.startWorld.y;

    // Covariant translation/morph: shifts both gamma_t and gamma_{t-dt} symmetrically (zero spurious impulse!)
    if (cur.hitLoopWhole) {
      for (let i = 0; i < stroke.nodes.length; i++) {
        const base = cur.snapshotNodes[i];
        stroke.nodes[i].x = base.x + dx;
        stroke.nodes[i].y = base.y + dy;
        stroke.nodes[i].prevX = base.prevX + dx;
        stroke.nodes[i].prevY = base.prevY + dy;
      }
      for (const childSnap of cur.childSnapshots) {
        const ch = world.strokes.find((s) => s.id === childSnap.id);
        if (!ch) continue;
        for (let i = 0; i < ch.nodes.length; i++) {
          const base = childSnap.nodes[i];
          ch.nodes[i].x = base.x + dx;
          ch.nodes[i].y = base.y + dy;
          ch.nodes[i].prevX = base.prevX + dx;
          ch.nodes[i].prevY = base.prevY + dy;
        }
      }
    } else {
      const keff = world.arrangement.effectiveStiffness.get(stroke.id) ?? stroke.stiffness;
      const influenceRadius = 60 + (1 - keff) * 110;
      const anchor = cur.snapshotNodes[cur.nodeIndex];
      for (let i = 0; i < stroke.nodes.length; i++) {
        const base = cur.snapshotNodes[i];
        const distToHit = Math.hypot(base.x - anchor.x, base.y - anchor.y);
        const w = Math.exp(-(distToHit * distToHit) / (2 * influenceRadius * influenceRadius));
        stroke.nodes[i].x = base.x + dx * w;
        stroke.nodes[i].y = base.y + dy * w;
        stroke.nodes[i].prevX = base.prevX + dx * w;
        stroke.nodes[i].prevY = base.prevY + dy * w;
      }
      for (const clone of world.strokes) {
        if (clone.protoId !== stroke.id || clone.nodes.length !== stroke.nodes.length) continue;
        const deltaX = stroke.nodes[cur.nodeIndex].x - anchor.x;
        const deltaY = stroke.nodes[cur.nodeIndex].y - anchor.y;
        clone.nodes[cur.nodeIndex].x += deltaX * 0.06;
        clone.nodes[cur.nodeIndex].y += deltaY * 0.06;
        clone.nodes[cur.nodeIndex].prevX += deltaX * 0.06;
        clone.nodes[cur.nodeIndex].prevY += deltaY * 0.06;
      }
      resetStrokeRestLengths(stroke);
    }
    cur.lastWorld = worldPt;
    world.arrangement = computeArrangement(world.strokes, camera.zoom);
    return;
  }

  if (activeGesture.kind === 'draw-or-splice') {
    const pts = activeGesture.points;
    const prev = pts[pts.length - 1];
    const d = Math.hypot(worldPt.x - prev.x, worldPt.y - prev.y);
    if (d < 4 / camera.zoom) return;
    const now = performance.now();
    const dtSec = Math.max(0.004, (now - prev.t) / 1000);
    const speed = (d * camera.zoom) / dtSec;
    activeGesture.peakSpeed = Math.max(activeGesture.peakSpeed, speed);
    pts.push({
      x: worldPt.x,
      y: worldPt.y,
      r: ev.pressure > 0 ? 2.5 + ev.pressure * 4 : 3.8,
      t: now,
    });
  }
});

canvas.addEventListener('pointerup', () => {
  if (!activeGesture) return;
  if (
    activeGesture.kind === 'manifold-compass' ||
    activeGesture.kind === 'manifold-phase' ||
    activeGesture.kind === 'manifold-fov' ||
    activeGesture.kind === 'afterimage-slingshot' ||
    activeGesture.kind === 'rbf-warp'
  ) {
    activeGesture = null;
    refreshInspector();
    return;
  }
  if (activeGesture.kind === 'pending-hit') {
    window.clearTimeout(activeGesture.holdTimer);
    activeGesture = null;
    refreshInspector();
    return;
  }
  if (activeGesture.kind === 'draw-or-splice') {
    const pts = activeGesture.points;
    const peakSpeed = activeGesture.peakSpeed;
    activeGesture = null;
    if (pts.length < 2) return;

    const first = pts[0];
    const last = pts[pts.length - 1];
    const chord = Math.hypot(last.x - first.x, last.y - first.y);
    let totalLen = 0;
    for (let i = 1; i < pts.length; i++) {
      totalLen += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    }
    const straightness = totalLen > 1 ? chord / totalLen : 0;

    if (peakSpeed > 1150 && straightness > 0.85 && totalLen > 36) {
      if (executeSplice(pts)) return;
    }

    snapshotUndo();
    const sampled: SplineNode[] = [];
    const stride = Math.max(1, Math.floor(pts.length / 18));
    for (let i = 0; i < pts.length; i += stride) {
      const p = pts[i];
      sampled.push({ x: p.x, y: p.y, prevX: p.x, prevY: p.y, r: p.r, w: 1 });
    }
    if (sampled.length >= 2) {
      const end = pts[pts.length - 1];
      const tail = sampled[sampled.length - 1];
      if (Math.hypot(end.x - tail.x, end.y - tail.y) > 2) {
        sampled.push({ x: end.x, y: end.y, prevX: end.x, prevY: end.y, r: end.r, w: 1 });
      }
    }

    let closedLoop = false;
    if (sampled.length >= 4 && chord <= 22 / camera.zoom) {
      const tail = sampled[sampled.length - 1];
      tail.x = sampled[0].x;
      tail.y = sampled[0].y;
      tail.prevX = sampled[0].x;
      tail.prevY = sampled[0].y;
      closedLoop = true;
    }

    const stiffness = clamp(straightness * 0.85, 0.15, 0.94);
    const id = `stroke_${idCounter++}`;
    const newStroke: Stroke = {
      id,
      createdOrder: world.nextOrder++,
      nodes: sampled,
      stiffness,
      color: closedLoop ? '#38bdf8' : straightness > 0.8 ? '#34d399' : '#e2e8f0',
      fillColor: closedLoop ? 'rgba(56, 189, 248, 0.09)' : undefined,
      label: closedLoop ? `Loop ${id}` : `Ribbon ${id}`,
      dynamic: !closedLoop && stiffness < 0.55,
    };
    commitThreePhase(world, { phase2Inject: [newStroke] }, camera.zoom);
    selectedId = id;
    refreshGhostSuggestions(world);
    refreshInspector();
  }
  activeGesture = null;
});

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

canvas.addEventListener(
  'wheel',
  (ev) => {
    ev.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const sx = ev.clientX - rect.left;
    const sy = ev.clientY - rect.top;
    const before = screenToWorld({ x: sx, y: sy }, camera, rect.width, rect.height);
    const factor = ev.deltaY < 0 ? 1.1 : 0.91;
    camera.zoom = clamp(camera.zoom * factor, 0.25, 4.5);
    const after = screenToWorld({ x: sx, y: sy }, camera, rect.width, rect.height);
    camera.x += before.x - after.x;
    camera.y += before.y - after.y;
    zoomReadout.textContent = `${Math.round(camera.zoom * 100)}%`;
    maybeAutoExpandFontsOnZoom();
  },
  { passive: false }
);

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && document.activeElement?.tagName !== 'TEXTAREA') {
    spaceHeld = true;
    canvas.style.cursor = 'grab';
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    restoreUndo();
  }
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'Space') {
    spaceHeld = false;
    canvas.style.cursor = 'crosshair';
  }
});

playBtn.addEventListener('click', () => {
  playing = !playing;
  playBtn.textContent = playing ? 'Pause' : 'Play';
  playBtn.dataset.active = String(playing);
});

hypergraphNav.addEventListener('click', () => {
  showHypergraph = !showHypergraph;
  hypergraphNav.dataset.active = String(showHypergraph);
});

audioNav.addEventListener('click', () => {
  const on = audioDsp.toggle();
  audioNav.textContent = on ? 'Audio On' : 'Audio Off';
  audioNav.dataset.active = String(on);
});

function resetCameraForPreset(preset: SeedPresetId): void {
  if (preset === 'genesis-v4') {
    camera = { x: 95, y: -5, zoom: 0.88 };
  } else if (preset === 'manifold-atlas') {
    camera = { x: 0, y: 12, zoom: 0.86 };
  } else {
    camera = { x: 0, y: 0, zoom: 1.0 };
  }
  zoomReadout.textContent = `${Math.round(camera.zoom * 100)}%`;
}

resetStageBtn.addEventListener('click', () => {
  undoStack.length = 0;
  const preset = seedSelect.value as SeedPresetId;
  world = createSeedWorld(preset);
  selectedId = null;
  resetCameraForPreset(preset);
  refreshInspector();
});

undoStageBtn.addEventListener('click', restoreUndo);

zoomInBtn.addEventListener('click', () => {
  camera.zoom = clamp(camera.zoom * 1.2, 0.25, 4.5);
  zoomReadout.textContent = `${Math.round(camera.zoom * 100)}%`;
  maybeAutoExpandFontsOnZoom();
});

zoomOutBtn.addEventListener('click', () => {
  camera.zoom = clamp(camera.zoom / 1.2, 0.25, 4.5);
  zoomReadout.textContent = `${Math.round(camera.zoom * 100)}%`;
});

for (const preset of SEED_PRESETS) {
  const opt = document.createElement('option');
  opt.value = preset.id;
  opt.textContent = preset.label;
  seedSelect.appendChild(opt);
}

seedSelect.addEventListener('change', () => {
  undoStack.length = 0;
  const preset = seedSelect.value as SeedPresetId;
  world = createSeedWorld(preset);
  selectedId = null;
  resetCameraForPreset(preset);
  refreshInspector();
});

async function openDocs(): Promise<void> {
  if (drawerMode === 'docs') {
    closeDrawer();
    return;
  }
  drawerMode = 'docs';
  drawer.classList.add('open');
  drawerTitle.textContent = 'OKF v0.2 Documentation';
  docsPanel.style.display = 'flex';
  inspectPanel.style.display = 'none';
  docsNav.dataset.active = 'true';
  inspectNav.dataset.active = 'false';

  if (docSelect.options.length === 0) {
    try {
      const res = await fetch('/api/docs');
      const data = (await res.json()) as { docs?: Array<{ file: string; title: string }> };
      for (const d of data.docs || []) {
        const opt = document.createElement('option');
        opt.value = d.file;
        opt.textContent = `${d.file} — ${d.title}`;
        docSelect.appendChild(opt);
      }
      if (data.docs?.some((d) => d.file === 'whitepaper-v4.md')) {
        docSelect.value = 'whitepaper-v4.md';
      }
    } catch {
      docContent.textContent = 'Unable to load documentation list.';
      return;
    }
  }
  await loadDoc(docSelect.value || 'whitepaper-v4.md');
  resizeCanvas();
}

async function loadDoc(file: string): Promise<void> {
  try {
    const res = await fetch(`/api/doc?name=${encodeURIComponent(file)}`);
    const data = (await res.json()) as { content?: string; error?: string };
    docContent.textContent = data.content || data.error || '';
  } catch {
    docContent.textContent = 'Unable to load document.';
  }
}

docSelect.addEventListener('change', () => {
  void loadDoc(docSelect.value);
});

function openInspector(): void {
  if (drawerMode === 'inspect') {
    closeDrawer();
    return;
  }
  drawerMode = 'inspect';
  drawer.classList.add('open');
  drawerTitle.textContent = 'v4.2 Hypergraph & Manifold Inspector';
  docsPanel.style.display = 'none';
  inspectPanel.style.display = 'flex';
  inspectNav.dataset.active = 'true';
  docsNav.dataset.active = 'false';
  refreshInspector();
  resizeCanvas();
}

function closeDrawer(): void {
  drawerMode = null;
  drawer.classList.remove('open');
  docsNav.dataset.active = 'false';
  inspectNav.dataset.active = 'false';
  resizeCanvas();
}

docsNav.addEventListener('click', () => {
  void openDocs();
});
inspectNav.addEventListener('click', openInspector);
closeDrawerBtn.addEventListener('click', closeDrawer);

toggleWastAbiBtn.addEventListener('click', () => {
  const open = wastAbiCode.classList.toggle('open');
  toggleWastAbiBtn.textContent = open ? 'Hide WAST ABI' : 'View WAST ABI';
});

toggleWgslBtn.addEventListener('click', () => {
  const open = wgslCode.classList.toggle('open');
  toggleWgslBtn.textContent = open ? 'Hide WGSL' : 'View WGSL';
});

applyWastBtn.addEventListener('click', () => {
  if (!selectedId) return;
  const s = world.strokes.find((st) => st.id === selectedId);
  if (s?.wastFn) {
    s.wastFn.source = wastInput.value;
    refreshInspector();
  }
});

function refreshInspector(): void {
  const loopCount = world.arrangement.loops.size;
  const portalCount = world.arrangement.portalPins.length;
  const ruleCount = world.arrangement.rewriteRules.length;
  statusReadout.textContent = `${world.strokes.length} strokes · ${loopCount} loops · ${portalCount} portals · ${ruleCount} L⇒R rules`;

  if (drawerMode !== 'inspect') return;

  const sel = selectedId ? world.strokes.find((s) => s.id === selectedId) : null;
  if (sel) {
    const keff = world.arrangement.effectiveStiffness.get(sel.id) ?? sel.stiffness;
    const parents = world.arrangement.containedBy.get(sel.id) || [];
    const isLoop = world.arrangement.loops.has(sel.id);
    const role = isLoop
      ? `Jordan Loop (${world.arrangement.windingSign.get(sel.id) === -1 ? 'CCW -1' : 'CW +1'})`
      : 'Ribbon Stroke';
    inspectMeta.innerHTML = '';
    const titleEl = document.createElement('div');
    titleEl.className = 'inspect-name';
    titleEl.textContent = sel.label || sel.id;
    const metaEl = document.createElement('div');
    metaEl.className = 'inspect-sub';
    metaEl.textContent = `${role} · k=${sel.stiffness.toFixed(2)} · k_eff=${keff.toFixed(2)} · parents=${parents.join(', ') || 'root'}`;
    inspectMeta.append(titleEl, metaEl);

    const actionRow = document.createElement('div');
    actionRow.className = 'inspect-actions';
    const dynBtn = document.createElement('button');
    dynBtn.type = 'button';
    dynBtn.textContent = sel.dynamic ? 'Dynamic: On' : 'Dynamic: Off';
    dynBtn.addEventListener('click', () => {
      sel.dynamic = !sel.dynamic;
      refreshInspector();
    });
    const handlerSelect = document.createElement('select');
    const handlers: Array<{ v: string; label: string }> = [
      { v: '', label: 'Handler: None' },
      { v: 'gravity', label: 'Handler: Gravity' },
      { v: 'underwater', label: 'Handler: Underwater' },
      { v: 'zero-g', label: 'Handler: Zero-G' },
      { v: 'sandbox', label: 'Handler: Sandbox' },
    ];
    for (const h of handlers) {
      const o = document.createElement('option');
      o.value = h.v;
      o.textContent = h.label;
      handlerSelect.appendChild(o);
    }
    handlerSelect.value = sel.handler || '';
    handlerSelect.addEventListener('change', () => {
      sel.handler = (handlerSelect.value || undefined) as EffectHandlerKind | undefined;
      refreshInspector();
    });
    actionRow.append(dynBtn, handlerSelect);
    inspectMeta.appendChild(actionRow);

    // v4.1 Controls (Smooth-Min, Cross-Morph, Font CoW Expansion, RBF Reset)
    v4ControlsWrap.innerHTML = '';
    let hasV4Controls = false;

    if (isLoop) {
      hasV4Controls = true;
      const sminRow = document.createElement('div');
      sminRow.className = 'field-row';
      const sminLabel = document.createElement('span');
      const curKb = Math.round(sel.blendRadius ?? 0);
      sminLabel.textContent = `smin k_b: ${curKb}`;
      const sminRange = document.createElement('input');
      sminRange.type = 'range';
      sminRange.min = '0';
      sminRange.max = '60';
      sminRange.step = '2';
      sminRange.value = String(curKb);
      sminRange.addEventListener('input', () => {
        const val = Number(sminRange.value);
        sel.blendRadius = val > 0 ? val : undefined;
        sminLabel.textContent = `smin k_b: ${val}`;
      });
      sminRow.append(sminLabel, sminRange);
      v4ControlsWrap.appendChild(sminRow);

      const morphBtn = document.createElement('button');
      morphBtn.type = 'button';
      morphBtn.textContent =
        sel.morphAlpha !== undefined ? 'Cross-Morph: Active' : 'Enable Cross-Morph';
      morphBtn.addEventListener('click', () => {
        sel.morphAlpha = sel.morphAlpha === undefined ? 0.5 : undefined;
        refreshInspector();
      });
      v4ControlsWrap.appendChild(morphBtn);
    }

    if (sel.tensor?.role === 'font-bytes' && sel.tensor.fontShaper) {
      hasV4Controls = true;
      const shaper = sel.tensor.fontShaper;
      const info = document.createElement('div');
      info.className = 'inspect-sub';
      info.textContent = `Tensor<1,u8> · wght=${shaper.wght} · slnt=${shaper.slnt} · ${shaper.expanded ? 'Expanded Bézier Loops' : 'MSDF Macro Shaper'}`;
      const expandBtn = document.createElement('button');
      expandBtn.type = 'button';
      expandBtn.textContent = shaper.expanded ? 'Glyphs Expanded' : 'Expand Glyphs (CoW)';
      expandBtn.disabled = shaper.expanded;
      expandBtn.addEventListener('click', () => {
        snapshotUndo();
        commitThreePhase(world, { phase2ExpandFontLoopId: sel.id }, camera.zoom);
        refreshInspector();
      });
      v4ControlsWrap.append(info, expandBtn);
    }

    if (sel.tensor?.role === 'image-rgba') {
      hasV4Controls = true;
      const warpsCount = sel.rbfWarps?.length ?? 0;
      const rbfRow = document.createElement('div');
      rbfRow.className = 'field-row';
      const rbfInfo = document.createElement('span');
      rbfInfo.textContent = `RBF Warps: ${warpsCount} (det J > 0)`;
      const resetRbfBtn = document.createElement('button');
      resetRbfBtn.type = 'button';
      resetRbfBtn.textContent = 'Reset Warps';
      resetRbfBtn.addEventListener('click', () => {
        sel.rbfWarps = [];
        refreshInspector();
      });
      rbfRow.append(rbfInfo, resetRbfBtn);
      v4ControlsWrap.appendChild(rbfRow);
    }

    if (sel.manifoldBundle) {
      hasV4Controls = true;
      const b = sel.manifoldBundle;
      const bundleInfo = document.createElement('div');
      bundleInfo.className = 'inspect-sub';
      bundleInfo.textContent = `${b.lieGroup} (${b.mode}) · u=${b.yaw.toFixed(2)} · v=${b.pitch.toFixed(2)} · w=${b.wPhase.toFixed(2)} · η=${b.fovPersp.toFixed(2)}`;

      const fovRow = document.createElement('div');
      fovRow.className = 'field-row';
      const fovLabel = document.createElement('span');
      fovLabel.textContent = `FoV η_persp: ${b.fovPersp.toFixed(2)}`;
      const fovRange = document.createElement('input');
      fovRange.type = 'range';
      fovRange.min = '0';
      fovRange.max = '1';
      fovRange.step = '0.02';
      fovRange.value = String(b.fovPersp);
      fovRange.addEventListener('input', () => {
        b.fovPersp = Number(fovRange.value);
        fovLabel.textContent = `FoV η_persp: ${b.fovPersp.toFixed(2)}`;
        stepManifoldBundles(world, 0, sel.id);
      });
      fovRow.append(fovLabel, fovRange);

      const bundleActions = document.createElement('div');
      bundleActions.className = 'inspect-actions';
      const orbitBtn = document.createElement('button');
      orbitBtn.type = 'button';
      orbitBtn.textContent = b.autoOrbit ? 'Auto-Orbit: On' : 'Auto-Orbit: Off';
      orbitBtn.addEventListener('click', () => {
        b.autoOrbit = !b.autoOrbit;
        refreshInspector();
      });
      const verletBtn = document.createElement('button');
      verletBtn.type = 'button';
      verletBtn.textContent = b.verletInertia ? 'Verlet Cursor: On' : 'Verlet Cursor: Off';
      verletBtn.addEventListener('click', () => {
        b.verletInertia = !b.verletInertia;
        refreshInspector();
      });
      const springBtn = document.createElement('button');
      springBtn.type = 'button';
      springBtn.textContent = b.centeringSpring ? 'Spring Return: On' : 'Spring Return: Off';
      springBtn.addEventListener('click', () => {
        b.centeringSpring = !b.centeringSpring;
        refreshInspector();
      });
      bundleActions.append(orbitBtn, verletBtn, springBtn);

      if (b.mode === 'spherical-so3' || b.mode === 'manifold-4d') {
        const dimBtn = document.createElement('button');
        dimBtn.type = 'button';
        dimBtn.textContent = b.dim === 4 ? 'Mode: 4D SO(4)' : 'Mode: 3D SO(3)';
        dimBtn.addEventListener('click', () => {
          b.dim = b.dim === 4 ? 3 : 4;
          b.mode = b.dim === 4 ? 'manifold-4d' : 'spherical-so3';
          b.lieGroup = b.dim === 4 ? 'SO(4)' : 'SO(3)';
          refreshInspector();
        });
        bundleActions.append(dimBtn);
      }

      v4ControlsWrap.append(bundleInfo, fovRow, bundleActions);
    }

    v4ControlsWrap.style.display = hasV4Controls ? 'flex' : 'none';

    if (sel.wastFn) {
      wastEditorWrap.style.display = 'flex';
      wastInput.value = sel.wastFn.source;
    } else {
      wastEditorWrap.style.display = 'none';
    }
  } else {
    inspectMeta.textContent =
      'Select any stroke or loop on the stage to inspect ECS topology, Smooth-Min smin, RBF warps, font shaper, or WAST S-expressions.';
    v4ControlsWrap.style.display = 'none';
    wastEditorWrap.style.display = 'none';
  }

  inspectTree.innerHTML = '';
  for (const s of world.strokes) {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = `tree-item${s.id === selectedId ? ' selected' : ''}`;
    const isLoop = world.arrangement.loops.has(s.id);
    const depth = (world.arrangement.containedBy.get(s.id) || []).length;
    row.style.paddingLeft = `${10 + depth * 12}px`;
    const tag = isLoop
      ? s.tensor?.role || (s.wastFn ? 'wastFn' : s.handler || 'loop')
      : s.isRewriteRuleWire
      ? 'L⇒R'
      : s.dynamic
      ? 'verlet'
      : 'ribbon';
    row.textContent = `${s.label || s.id} · ${tag}`;
    row.addEventListener('click', () => {
      selectedId = s.id;
      refreshInspector();
    });
    inspectTree.appendChild(row);
  }

  sandboxList.innerHTML = '';
  let hasItems = false;
  if (world.arrangement.forbiddenCrossWires.size > 0) {
    hasItems = true;
    const warn = document.createElement('div');
    warn.className = 'inspect-sub';
    warn.style.color = '#fca5a5';
    warn.textContent = `Membrane Locality Alert: ${world.arrangement.forbiddenCrossWires.size} cross-boundary wire(s)`;
    sandboxList.appendChild(warn);
  }
  if (world.arrangement.portalPins.length > 0) {
    hasItems = true;
    const pinInfo = document.createElement('div');
    pinInfo.className = 'inspect-sub';
    pinInfo.style.color = '#6ee7b7';
    pinInfo.textContent = `Active Membrane Portal Pins: ${world.arrangement.portalPins.length}`;
    sandboxList.appendChild(pinInfo);
  }
  for (const [loopId, queue] of world.sandboxPending.entries()) {
    if (queue.length === 0) continue;
    hasItems = true;
    const item = document.createElement('div');
    item.className = 'sandbox-item';
    const label = document.createElement('span');
    label.textContent = `${loopId}: ${queue.length} pending delta(s)`;
    const approveBtn = document.createElement('button');
    approveBtn.type = 'button';
    approveBtn.textContent = 'Approve';
    approveBtn.addEventListener('click', () => approveSandboxLoop(loopId));
    item.append(label, approveBtn);
    sandboxList.appendChild(item);
  }
  if (!hasItems) {
    const empty = document.createElement('div');
    empty.className = 'inspect-sub';
    empty.textContent = 'No pending sandbox effects.';
    sandboxList.appendChild(empty);
  }
}

let lastFrameTime = performance.now();

function frame(now: number): void {
  const dt = (now - lastFrameTime) / 1000;
  lastFrameTime = now;

  const draggingLoopId =
    activeGesture &&
    (activeGesture.kind === 'manifold-compass' ||
      activeGesture.kind === 'manifold-phase' ||
      activeGesture.kind === 'manifold-fov')
      ? activeGesture.loopId
      : null;

  if (playing) {
    stepWorld(world, dt, camera.zoom, draggingLoopId);
  }

  let preview: GesturePreview | null = null;
  if (activeGesture?.kind === 'draw-or-splice') {
    const pts = activeGesture.points;
    const first = pts[0];
    const last = pts[pts.length - 1];
    const chord = Math.hypot(last.x - first.x, last.y - first.y);
    const isSlash = activeGesture.peakSpeed > 1150 && chord > 36;
    preview = {
      kind: isSlash ? 'splice' : 'inject',
      points: pts,
    };
  } else if (activeGesture?.kind === 'afterimage-slingshot') {
    preview = {
      kind: 'morph-afterimage',
      anchor: activeGesture.anchor,
      points: [activeGesture.currentWorld],
    };
  } else if (activeGesture?.kind === 'pending-hit' && !activeGesture.didFork) {
    const hold = clamp((performance.now() - activeGesture.startTime) / 320, 0, 1);
    const moved = Math.hypot(
      activeGesture.lastWorld.x - activeGesture.startWorld.x,
      activeGesture.lastWorld.y - activeGesture.startWorld.y
    );
    if (hold > 0.18 && moved < 10 / camera.zoom) {
      preview = {
        kind: 'fork',
        points: [],
        anchor: activeGesture.startWorld,
        holdProgress: hold,
      };
    }
  }

  const rect = canvas.getBoundingClientRect();
  renderStage(
    ctx,
    world,
    camera,
    rect.width,
    rect.height,
    selectedId,
    showHypergraph,
    preview
  );

  if (drawerMode === 'inspect' && Math.floor(now / 250) !== Math.floor((now - dt * 1000) / 250)) {
    const sel = selectedId ? world.strokes.find((s) => s.id === selectedId) : null;
    if (sel?.wastFn) {
      const keff = world.arrangement.effectiveStiffness.get(sel.id) ?? sel.stiffness;
      const sub = inspectMeta.querySelector('.inspect-sub');
      if (sub) {
        sub.textContent = `WastFn Chip · val=${sel.wastFn.lastValue.toFixed(2)} · k_eff=${keff.toFixed(2)}`;
      }
    }
  }

  requestAnimationFrame(frame);
}

window.addEventListener('resize', resizeCanvas);
resizeCanvas();
refreshInspector();
requestAnimationFrame(frame);
