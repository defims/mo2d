// SPDX-License-Identifier: MIT OR Apache-2.0
import { audioDsp } from '../core/audio.ts';
import { commitThreePhase } from '../core/commit.ts';
import {
  arcLength,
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
  applyDirectGuideInverseDrag,
  bindStrokeToCurveSkinning,
  bindStrokeToManifoldSphere,
  clampPointInsideContour,
  evalBarycentricTriangleWeights,
  evalPolygonSDF,
  evalReferenceWeightField,
  makeReferenceContour,
  recordCowStyleDelta,
  recordPsdSculptDelta,
  recordSkinningCowDelta,
  resetStrokeRestLengths,
  stepCurveSkinningLoops,
  stepManifoldBundles,
  stepWorld,
} from '../core/physics.ts';
import type {
  EffectHandlerKind,
  ManifoldFiberBundle,
  SplineNode,
  Stroke,
  Vec2,
  WorldState,
} from '../core/types.ts';
import {
  type Camera,
  type GesturePreview,
  getCurveSkinningLayout,
  getManifoldWidgetLayout,
  type ManifoldWidgetLayout,
  renderStage,
  screenToWorld,
} from '../render/renderer.ts';
import { MO2D_V4_SDF_WGSL } from '../render/sdf_shader.wgsl.ts';
import {
  applyTransactionEnvelope,
  executeAiStylusStream,
  generateTextualSpatialDigest,
  serializeStrokeToStylus,
} from '../core/stylus.ts';
import { classifyWastLoweringTarget, RFC004_WAST_ABI } from '../core/wast.ts';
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
const spatialDigestCode = document.getElementById('spatialDigestCode') as HTMLPreElement;
const copyDigestBtn = document.getElementById('copyDigestBtn') as HTMLButtonElement;
const stylusInput = document.getElementById('stylusInput') as HTMLTextAreaElement;
const applyStylusBtn = document.getElementById('applyStylusBtn') as HTMLButtonElement;
const demoStylusBtn = document.getElementById('demoStylusBtn') as HTMLButtonElement;
const stylusFeedback = document.getElementById('stylusFeedback') as HTMLSpanElement;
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
      kind: 'manifold-guide-radius';
      loopId: string;
      originX: number;
      trackSpan: number;
    }
  | {
      kind: 'manifold-xray';
      loopId: string;
      originX: number;
      trackSpan: number;
    }
  | {
      kind: 'manifold-vp';
      loopId: string;
      vpIndex: number;
      baseCx: number;
      rigCy: number;
    }
  | {
      kind: 'manifold-ref-gamma';
      loopId: string;
      originX: number;
    }
  | {
      kind: 'manifold-ref-vertex';
      loopId: string;
      center: Vec2;
      vertexIndex: number;
    }
  | {
      kind: 'manifold-ref-anchor';
      loopId: string;
      center: Vec2;
      anchorIndex: number;
    }
  | {
      kind: 'manifold-simplex-cage';
      loopId: string;
      center: Vec2;
      radius: number;
    }
  | {
      kind: 'manifold-action-slider';
      loopId: string;
      channelIndex: number;
      x0: number;
      x1: number;
    }
  | {
      kind: 'manifold-simplex-pad';
      loopId: string;
      center: Vec2;
      radius: number;
      vertices: [Vec2, Vec2, Vec2];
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
      psdBundleLoopId?: string;
      skinningLoopId?: string;
      directGuideLoopId?: string;
      startYaw?: number;
      startPitch?: number;
      skipPsdSculpt?: boolean;
      cowFeatureStroke?: boolean;
      startWorld: Vec2;
      lastWorld: Vec2;
      startTime: number;
      holdTimer: number;
      didFork: boolean;
      snapshotNodes: SplineNode[];
      childSnapshots: Array<{ id: string; nodes: SplineNode[] }>;
    }
  | {
      kind: 'skinning-smooth-wire';
      loopId: string;
      originX: number;
    }
  | {
      kind: 'skinning-bone-radius';
      loopId: string;
      boneId: string;
      nodeIndex: number;
      nodePos: Vec2;
      startR: number;
      startDist: number;
    }
  | {
      kind: 'skinning-bone-ik';
      loopId: string;
      boneId: string;
      nodeIndex: number;
      rootPos: Vec2;
      restLens: number[];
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

function applySimplexWeightsToChannels(
  bundle: ManifoldFiberBundle,
  weights: [number, number, number],
  pt: Vec2,
  center: Vec2,
  radius: number
): void {
  if (bundle.barycentricPad) {
    bundle.barycentricPad.weights = weights;
    bundle.barycentricPad.cursor = {
      x: clamp((pt.x - center.x) / Math.max(1, radius), -1, 1),
      y: clamp((pt.y - center.y) / Math.max(1, radius), -1, 1),
    };
  }
  if (!bundle.actionChannels) return;
  const [wJoy, wSurp, wGrump] = weights;
  const byId = new Map(bundle.actionChannels.map((c) => [c.id, c]));
  const smile = byId.get('smile');
  const mouth = byId.get('mouth');
  const blink = byId.get('blink');
  if (smile) smile.value = clamp(wJoy * 0.95 + wSurp * 0.1, 0, 1);
  if (mouth) mouth.value = clamp(wJoy * 0.25 + wSurp * 0.95 + wGrump * 0.05, 0, 1);
  if (blink) blink.value = clamp(wJoy * 0.15 + wGrump * 0.65, 0, 1);
}

function applySimplexCageWeightsToChannels(
  bundle: ManifoldFiberBundle,
  weights: Record<string, number>
): void {
  if (!bundle.actionChannels) return;
  const wJoy = weights.joy ?? 0;
  const wSurp = weights.surp ?? 0;
  const wBlink = weights.blink ?? 0;
  const wShy = weights.shy ?? 0;
  const wGrump = weights.grump ?? 0;
  const byId = new Map(bundle.actionChannels.map((c) => [c.id, c]));
  const smile = byId.get('smile');
  const mouth = byId.get('mouth');
  const blink = byId.get('blink');
  if (smile) smile.value = clamp(wJoy * 0.95 + wShy * 0.55 + wSurp * 0.1, 0, 1);
  if (mouth) mouth.value = clamp(wSurp * 0.95 + wJoy * 0.25 + wShy * 0.15, 0, 1);
  if (blink) blink.value = clamp(wBlink * 0.98 + wGrump * 0.72 + wShy * 0.45, 0, 1);
}

function findOwnerManifoldBundle(strokeId: string): Stroke | null {
  for (const s of world.strokes) {
    const b = s.manifoldBundle;
    if (!b) continue;
    const snap = b.restStrokes.find((rs) => rs.id === strokeId);
    if (snap && !snap.secondaryPhysics && snap.viewRole !== 'tesseract-edge') {
      return s;
    }
  }
  return null;
}

function findOwnerCurveSkinning(
  strokeId: string
): { loop: Stroke; isBone: boolean; isVerlet: boolean } | null {
  for (const s of world.strokes) {
    const rig = s.curveSkinning;
    if (!rig) continue;
    if (rig.bones.some((b) => b.id === strokeId)) {
      return { loop: s, isBone: true, isVerlet: false };
    }
    const snap = rig.restStrokes.find((rs) => rs.id === strokeId);
    if (snap) {
      return { loop: s, isBone: false, isVerlet: Boolean(snap.secondaryVerlet) };
    }
  }
  return null;
}

function findOwnerFieldGuide(strokeId: string): Stroke | null {
  for (const s of world.strokes) {
    if (
      s.forceGuideStrokeId === strokeId ||
      s.tensor?.fontShaper?.baselineStrokeId === strokeId ||
      s.tensor?.fontShaper?.toplineStrokeId === strokeId ||
      s.tensor?.audioGuideStrokeId === strokeId
    ) {
      return s;
    }
  }
  return null;
}

function getBoneRestSegmentLengths(loop: Stroke, bone: Stroke): number[] {
  const spec = loop.curveSkinning?.bones.find((b) => b.id === bone.id);
  const lens: number[] = [];
  if (spec && spec.restNodes.length === bone.nodes.length) {
    for (let i = 0; i < spec.restNodes.length - 1; i++) {
      const a = spec.restNodes[i];
      const b = spec.restNodes[i + 1];
      lens.push(Math.max(8, Math.hypot(b.dx - a.dx, b.dy - a.dy)));
    }
    return lens;
  }
  for (let i = 0; i < bone.nodes.length - 1; i++) {
    const a = bone.nodes[i];
    const b = bone.nodes[i + 1];
    lens.push(Math.max(8, Math.hypot(b.x - a.x, b.y - a.y)));
  }
  return lens;
}

function solveBoneIkDrag(
  bone: Stroke,
  nodeIndex: number,
  targetPt: Vec2,
  rootPos: Vec2,
  restLens: number[]
): void {
  const nCount = bone.nodes.length;
  if (nCount < 2) return;

  if (nodeIndex === 0) {
    const dx = targetPt.x - bone.nodes[0].x;
    const dy = targetPt.y - bone.nodes[0].y;
    for (const n of bone.nodes) {
      n.x += dx;
      n.y += dy;
      n.prevX = n.x;
      n.prevY = n.y;
    }
    return;
  }

  let maxReach = 0;
  for (let i = 0; i < nodeIndex; i++) maxReach += restLens[i] ?? 24;

  let tx = targetPt.x;
  let ty = targetPt.y;
  const rx = rootPos.x;
  const ry = rootPos.y;
  const dRoot = Math.hypot(tx - rx, ty - ry);
  if (bone.nodes[0].pinned && dRoot > maxReach && dRoot > 1e-4) {
    tx = rx + ((tx - rx) / dRoot) * maxReach;
    ty = ry + ((ty - ry) / dRoot) * maxReach;
  }

  // FABRIK + XPBD segment preservation passes on [0..nodeIndex]
  for (let iter = 0; iter < 12; iter++) {
    bone.nodes[nodeIndex].x = tx;
    bone.nodes[nodeIndex].y = ty;
    for (let i = nodeIndex - 1; i >= 0; i--) {
      const a = bone.nodes[i];
      const b = bone.nodes[i + 1];
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const d = Math.hypot(dx, dy) || 1;
      const len = restLens[i] ?? d;
      a.x = b.x + (dx / d) * len;
      a.y = b.y + (dy / d) * len;
    }
    if (bone.nodes[0].pinned) {
      bone.nodes[0].x = rx;
      bone.nodes[0].y = ry;
    }
    for (let i = 1; i <= nodeIndex; i++) {
      const a = bone.nodes[i - 1];
      const b = bone.nodes[i];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 1;
      const len = restLens[i - 1] ?? d;
      b.x = a.x + (dx / d) * len;
      b.y = a.y + (dy / d) * len;
    }
  }

  // Propagate distal nodes (e.g., forearm & hand when dragging elbow)
  for (let i = nodeIndex + 1; i < nCount; i++) {
    const a = bone.nodes[i - 1];
    const b = bone.nodes[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.hypot(dx, dy) || 1;
    const len = restLens[i - 1] ?? d;
    b.x = a.x + (dx / d) * len;
    b.y = a.y + (dy / d) * len;
  }

  for (const n of bone.nodes) {
    n.prevX = n.x;
    n.prevY = n.y;
  }
}

function findHitCurveSkinningBase(
  pt: Vec2,
  altKey: boolean
):
  | { kind: 'skinning-smooth-wire'; loop: Stroke; originX: number }
  | { kind: 'skinning-bone-radius'; loop: Stroke; bone: Stroke; nodeIndex: number; startDist: number }
  | { kind: 'skinning-bone-ik'; loop: Stroke; bone: Stroke; nodeIndex: number }
  | null {
  for (const loop of world.strokes) {
    const rig = loop.curveSkinning;
    if (!rig) continue;
    const box = world.arrangement.loopBBoxes.get(loop.id);
    if (!box) continue;
    const layout = getCurveSkinningLayout(rig, box);

    // 1. Check exposed bottom belly s_smooth wire
    if (
      pt.x >= layout.smoothWireOrigin.x - 8 / camera.zoom &&
      pt.x <= layout.smoothWireEnd.x + 12 / camera.zoom &&
      Math.abs(pt.y - layout.smoothWireOrigin.y) <= 12 / camera.zoom
    ) {
      return { kind: 'skinning-smooth-wire', loop, originX: layout.smoothWireOrigin.x };
    }

    // 2. Check bone node radius halos & bone IK joints
    for (let b = rig.bones.length - 1; b >= 0; b--) {
      const bone = world.strokes.find((s) => s.id === rig.bones[b].id);
      if (!bone) continue;
      let nearIdx = -1;
      let nearD = Infinity;
      for (let i = 0; i < bone.nodes.length; i++) {
        const n = bone.nodes[i];
        const d = Math.hypot(pt.x - n.x, pt.y - n.y);
        if (d < nearD) {
          nearD = d;
          nearIdx = i;
        }
      }
      if (nearIdx >= 0) {
        const n = bone.nodes[nearIdx];
        const haloR = Math.max(8, n.r + 4);
        const onHaloRing =
          nearD >= Math.max(3.5, haloR - 4.2 / camera.zoom) &&
          nearD <= haloR + 6.5 / camera.zoom;
        if ((altKey && nearD <= haloR + 8 / camera.zoom) || onHaloRing) {
          return {
            kind: 'skinning-bone-radius',
            loop,
            bone,
            nodeIndex: nearIdx,
            startDist: nearD,
          };
        }
        if (nearD <= haloR) {
          return { kind: 'skinning-bone-ik', loop, bone, nodeIndex: nearIdx };
        }
      }

      const sdf = evalCapsuleSDF(bone, pt);
      if (sdf.dist <= 8 / camera.zoom && bone.nodes.length >= 2) {
        const approxIdx = clamp(
          Math.round(sdf.u * (bone.nodes.length - 1)),
          0,
          bone.nodes.length - 1
        );
        return { kind: 'skinning-bone-ik', loop, bone, nodeIndex: approxIdx };
      }
    }
  }
  return null;
}

function findHitManifoldBase(
  pt: Vec2
): {
  kind:
    | 'manifold-compass'
    | 'manifold-compass-2'
    | 'manifold-phase'
    | 'manifold-fov'
    | 'manifold-guide-radius'
    | 'manifold-xray'
    | 'manifold-vp'
    | 'manifold-ref-gamma'
    | 'manifold-ref-vertex'
    | 'manifold-ref-anchor'
    | 'manifold-simplex-cage'
    | 'manifold-action-slider'
    | 'manifold-simplex-pad';
  loop: Stroke;
  center: Vec2;
  radius: number;
  vertexIndex?: number;
  anchorIndex?: number;
  vpIndex?: number;
  trackSpan?: number;
  baseCx?: number;
  rigCy?: number;
  slider?: ManifoldWidgetLayout['actionSliders'][number];
  cage?: NonNullable<ManifoldWidgetLayout['simplexCage']>;
  pad?: NonNullable<ManifoldWidgetLayout['simplexPad']>;
} | null {
  for (const loop of world.strokes) {
    const bundle = loop.manifoldBundle;
    if (!bundle) continue;
    const box = world.arrangement.loopBBoxes.get(loop.id);
    if (!box) continue;
    const layout = getManifoldWidgetLayout(bundle, box);
    const cx = layout.compassCenter.x;
    const cy = layout.compassCenter.y;
    const r = layout.compassRadius;

    if (layout.guideWireOrigin && layout.guideWireTip) {
      const trackSpan = bundle.mode === 'perspective-vanish' ? 44 : 36;
      if (
        pt.x >= layout.guideWireOrigin.x - 6 / camera.zoom &&
        pt.x <= layout.guideWireOrigin.x + trackSpan + 18 / camera.zoom &&
        Math.abs(pt.y - layout.guideWireOrigin.y) <= 10 / camera.zoom
      ) {
        return {
          kind: 'manifold-guide-radius',
          loop,
          center: layout.guideWireOrigin,
          radius: r,
          trackSpan,
        };
      }
    }

    if (layout.xrayWireOrigin && layout.xrayWireTip && bundle.xrayAlpha !== undefined) {
      const trackSpan = 36;
      if (
        pt.x >= layout.xrayWireOrigin.x - 6 / camera.zoom &&
        pt.x <= layout.xrayWireOrigin.x + trackSpan + 18 / camera.zoom &&
        Math.abs(pt.y - layout.xrayWireOrigin.y) <= 10 / camera.zoom
      ) {
        return {
          kind: 'manifold-xray',
          loop,
          center: layout.xrayWireOrigin,
          radius: r,
          trackSpan,
        };
      }
    }

    if (bundle.mode === 'perspective-vanish') {
      if (layout.vanishingPoints) {
        const rigCy = layout.baseCy - 14;
        for (const vp of layout.vanishingPoints) {
          if (Math.hypot(pt.x - vp.worldPos.x, pt.y - vp.worldPos.y) <= 11 / camera.zoom) {
            return {
              kind: 'manifold-vp',
              loop,
              center: vp.worldPos,
              radius: r,
              vpIndex: vp.vpIndex,
              baseCx: layout.baseCx,
              rigCy,
            };
          }
        }
      }
      continue;
    }

    if (bundle.mode === 'cyclic-orbit') {
      const d = Math.hypot(pt.x - cx, pt.y - cy);
      if (d <= r + 10 / camera.zoom) {
        return { kind: 'manifold-phase', loop, center: { x: cx, y: cy }, radius: r };
      }
      continue;
    }

    if (bundle.mode === 'volume-squash') {
      if (
        Math.abs(pt.x - cx) <= Math.max(24, r) + 8 / camera.zoom &&
        Math.abs(pt.y - cy) <= 18 / camera.zoom
      ) {
        return { kind: 'manifold-compass', loop, center: { x: cx, y: cy }, radius: r };
      }
      continue;
    }

    // Check ActionSliderBank micro-tracks
    for (const sl of layout.actionSliders) {
      if (
        pt.x >= sl.x0 - 8 / camera.zoom &&
        pt.x <= sl.x1 + 8 / camera.zoom &&
        Math.abs(pt.y - sl.y) <= 9 / camera.zoom
      ) {
        return {
          kind: 'manifold-action-slider',
          loop,
          center: { x: cx, y: cy },
          radius: r,
          slider: sl,
        };
      }
    }

    // Check RFC-004 v2.0 5-vertex Pentagon SimplexCage
    if (layout.simplexCage) {
      const cage = layout.simplexCage;
      if (Math.hypot(pt.x - cage.center.x, pt.y - cage.center.y) <= cage.radius + 9 / camera.zoom) {
        return {
          kind: 'manifold-simplex-cage',
          loop,
          center: cage.center,
          radius: cage.radius,
          cage,
        };
      }
    }

    // Check fallback 2D SimplexPad triangle
    if (layout.simplexPad) {
      const pad = layout.simplexPad;
      if (Math.hypot(pt.x - pad.center.x, pt.y - pad.center.y) <= pad.radius + 8 / camera.zoom) {
        return {
          kind: 'manifold-simplex-pad',
          loop,
          center: pad.center,
          radius: pad.radius,
          pad,
        };
      }
    }

    // Check Pin_Profile_Gamma wire bead
    if (layout.gammaPinOrigin && layout.gammaPinTip) {
      if (Math.hypot(pt.x - layout.gammaPinTip.x, pt.y - layout.gammaPinTip.y) <= 10 / camera.zoom) {
        return {
          kind: 'manifold-ref-gamma',
          loop,
          center: layout.gammaPinOrigin,
          radius: r,
        };
      }
    }

    // Check Pin_Param_FoV wire bead
    if (layout.fovPinOrigin && layout.fovPinTip) {
      if (Math.hypot(pt.x - layout.fovPinTip.x, pt.y - layout.fovPinTip.y) <= 10 / camera.zoom) {
        return { kind: 'manifold-fov', loop, center: layout.fovPinOrigin, radius: r };
      }
    }

    if (bundle.mode === 'rotor-4d-tesseract' && layout.compass2Center) {
      const cx2 = layout.compass2Center.x;
      const cy2 = layout.compass2Center.y;
      if (Math.hypot(pt.x - cx2, pt.y - cy2) <= r + 4 / camera.zoom) {
        return { kind: 'manifold-compass-2', loop, center: { x: cx2, y: cy2 }, radius: r };
      }
    }

    // Deformable Reference Geometry Loop hit checks (cursor dot -> vertex morph -> anchor move -> interior)
    if (bundle.refGeometry && layout.refContourWorld) {
      const cursorWorldX = cx + bundle.refGeometry.cursor.x;
      const cursorWorldY = cy + bundle.refGeometry.cursor.y;
      if (Math.hypot(pt.x - cursorWorldX, pt.y - cursorWorldY) <= 7.5 / camera.zoom) {
        return { kind: 'manifold-compass', loop, center: { x: cx, y: cy }, radius: r };
      }
      if (layout.refVertexHandles) {
        for (let vi = 0; vi < layout.refVertexHandles.length; vi++) {
          const vh = layout.refVertexHandles[vi];
          if (Math.hypot(pt.x - vh.x, pt.y - vh.y) <= 6.2 / camera.zoom) {
            return {
              kind: 'manifold-ref-vertex',
              loop,
              center: { x: cx, y: cy },
              radius: r,
              vertexIndex: vi,
            };
          }
        }
      }
      if (layout.refAnchors) {
        for (const anc of layout.refAnchors) {
          if (anc.kind === 'ref' && Math.hypot(pt.x - anc.worldPos.x, pt.y - anc.worldPos.y) <= 6 / camera.zoom) {
            return {
              kind: 'manifold-ref-anchor',
              loop,
              center: { x: cx, y: cy },
              radius: r,
              anchorIndex: anc.anchorIndex,
            };
          }
        }
      }
      const localPt = { x: pt.x - cx, y: pt.y - cy };
      if (evalPolygonSDF(bundle.refGeometry.contour, localPt) <= 6 / camera.zoom) {
        return { kind: 'manifold-compass', loop, center: { x: cx, y: cy }, radius: r };
      }
    } else {
      const d = Math.hypot(pt.x - cx, pt.y - cy);
      if (d <= r + 4 / camera.zoom) {
        return { kind: 'manifold-compass', loop, center: { x: cx, y: cy }, radius: r };
      }
    }
    if (bundle.mode === 'manifold-4d' && Math.hypot(pt.x - cx, pt.y - cy) <= r + 18 / camera.zoom) {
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
    mesh3d: t.mesh3d ? { ...t.mesh3d } : undefined,
  };
}

function executeFork(
  source: Stroke,
  startWorld: Vec2
): { forked: Stroke; children: Array<{ id: string; nodes: SplineNode[] }> } {
  snapshotUndo();
  const forkId = `stroke_${idCounter++}`;
  const ownerLoop = !source.manifoldBundle ? findOwnerManifoldBundle(source.id) : null;
  const ownerSnap = ownerLoop?.manifoldBundle?.restStrokes.find((rs) => rs.id === source.id);
  const isZeroFlagGuide =
    Boolean(ownerSnap?.analyticConic) ||
    ownerSnap?.meshEdgeIndex !== undefined ||
    ownerLoop?.manifoldBundle?.mode === 'perspective-vanish';

  const forkedNodes = cloneNodes(source.nodes);
  if (isZeroFlagGuide) {
    for (const n of forkedNodes) {
      n.r = Math.max(3.2, n.r * 2.2);
    }
  }

  const forked: Stroke = {
    ...source,
    id: forkId,
    createdOrder: world.nextOrder++,
    protoId: source.id,
    nodes: forkedNodes,
    stiffness: isZeroFlagGuide ? 0.94 : source.stiffness,
    color: isZeroFlagGuide ? '#f8fafc' : source.color,
    rbfWarps: source.rbfWarps?.map((w) => ({
      center: { ...w.center },
      delta: { ...w.delta },
      sigma: w.sigma,
    })),
    tensor: cloneTensor(source.tensor),
    wastFn: source.wastFn ? { ...source.wastFn } : undefined,
    label: isZeroFlagGuide
      ? `${source.label || source.id} (Promoted Geometry)`
      : source.label
      ? `${source.label} (Fork)`
      : `Fork ${forkId}`,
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

  if (g.envelope) {
    const exec = applyTransactionEnvelope(
      world,
      { ...g.envelope, isGhost: false, envelopeId: world.nextOrder++ },
      camera.zoom,
      selectedId ?? undefined
    );
    if (exec.lastStrokeId) selectedId = exec.lastStrokeId;
    refreshInspector();
    return;
  }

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

function executeCut(slashPts: Vec2[]): boolean {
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

  // Check if slashing a miniature PSD a_fix anchor dot inside any Reference Geometry Loop -> delete PSD patch
  let splicedPsd = false;
  for (const loop of world.strokes) {
    const b = loop.manifoldBundle;
    const box = b ? world.arrangement.loopBBoxes.get(loop.id) : undefined;
    if (!b || !b.psdAnchors || b.psdAnchors.length === 0 || !box) continue;
    const layout = getManifoldWidgetLayout(b, box);
    const psdDots = (layout.refAnchors || []).filter((a) => a.kind === 'psd');
    const toRemove = new Set<string>();
    for (const dot of psdDots) {
      for (let i = 0; i < slashPts.length; i++) {
        if (Math.hypot(slashPts[i].x - dot.worldPos.x, slashPts[i].y - dot.worldPos.y) <= 8 / camera.zoom) {
          toRemove.add(dot.id);
          break;
        }
      }
    }
    if (toRemove.size > 0) {
      snapshotUndo();
      b.psdAnchors = b.psdAnchors.filter((pa) => !toRemove.has(pa.id));
      stepManifoldBundles(world, 0, loop.id);
      splicedPsd = true;
    }
  }
  if (splicedPsd) {
    world.arrangement = computeArrangement(world.strokes, camera.zoom);
    refreshInspector();
    return true;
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
      if (bundle.mode === 'volume-squash') {
        const u = clamp((worldPt.x - manifoldHit.center.x) / Math.max(24, manifoldHit.radius), -1, 1);
        const v = clamp((worldPt.y - manifoldHit.center.y) / 14, -1, 1);
        bundle.yaw = u;
        bundle.pitch = v;
        bundle.cursorPos = { x: u, y: v };
        bundle.cursorPrev = { x: u, y: v };
      } else if (bundle.refGeometry && manifoldHit.kind === 'manifold-compass') {
        const localPt = clampPointInsideContour(bundle.refGeometry.contour, {
          x: worldPt.x - manifoldHit.center.x,
          y: worldPt.y - manifoldHit.center.y,
        });
        bundle.refGeometry.cursor = localPt;
        const sc = Math.max(12, manifoldHit.radius);
        bundle.cursorPrev = { x: localPt.x / sc, y: localPt.y / sc };
        bundle.cursorPos = { x: localPt.x / sc, y: localPt.y / sc };
      } else {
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
      }
      activeGesture = {
        kind: 'manifold-compass',
        loopId: manifoldHit.loop.id,
        center: manifoldHit.center,
        radius: manifoldHit.radius,
        secondary: manifoldHit.kind === 'manifold-compass-2',
      };
    } else if (manifoldHit.kind === 'manifold-ref-vertex' && bundle.refGeometry && manifoldHit.vertexIndex !== undefined) {
      snapshotUndo();
      bundle.refGeometry.contour[manifoldHit.vertexIndex] = {
        x: clamp(worldPt.x - manifoldHit.center.x, -42, 42),
        y: clamp(worldPt.y - manifoldHit.center.y, -42, 42),
      };
      activeGesture = {
        kind: 'manifold-ref-vertex',
        loopId: manifoldHit.loop.id,
        center: manifoldHit.center,
        vertexIndex: manifoldHit.vertexIndex,
      };
    } else if (manifoldHit.kind === 'manifold-ref-anchor' && bundle.refGeometry && manifoldHit.anchorIndex !== undefined) {
      snapshotUndo();
      bundle.refGeometry.anchors[manifoldHit.anchorIndex].pos = clampPointInsideContour(
        bundle.refGeometry.contour,
        {
          x: worldPt.x - manifoldHit.center.x,
          y: worldPt.y - manifoldHit.center.y,
        }
      );
      activeGesture = {
        kind: 'manifold-ref-anchor',
        loopId: manifoldHit.loop.id,
        center: manifoldHit.center,
        anchorIndex: manifoldHit.anchorIndex,
      };
    } else if (manifoldHit.kind === 'manifold-ref-gamma' && bundle.refGeometry) {
      const gammaNorm = clamp((manifoldHit.center.x - worldPt.x - 10) / 26, 0, 1);
      bundle.refGeometry.profileGamma = Number((0.12 + gammaNorm * 1.48).toFixed(2));
      activeGesture = {
        kind: 'manifold-ref-gamma',
        loopId: manifoldHit.loop.id,
        originX: manifoldHit.center.x,
      };
    } else if (manifoldHit.kind === 'manifold-guide-radius') {
      const span = manifoldHit.trackSpan ?? 36;
      const norm = clamp((worldPt.x - manifoldHit.center.x - 8) / span, 0, 1);
      bundle.guideRadiusScale = Number((norm * 1.5).toFixed(2));
      activeGesture = {
        kind: 'manifold-guide-radius',
        loopId: manifoldHit.loop.id,
        originX: manifoldHit.center.x,
        trackSpan: span,
      };
    } else if (manifoldHit.kind === 'manifold-xray') {
      const span = manifoldHit.trackSpan ?? 36;
      const norm = clamp((worldPt.x - manifoldHit.center.x - 8) / span, 0, 1);
      bundle.xrayAlpha = Number(norm.toFixed(2));
      activeGesture = {
        kind: 'manifold-xray',
        loopId: manifoldHit.loop.id,
        originX: manifoldHit.center.x,
        trackSpan: span,
      };
    } else if (
      manifoldHit.kind === 'manifold-vp' &&
      bundle.perspectiveRig &&
      manifoldHit.vpIndex !== undefined
    ) {
      snapshotUndo();
      const baseCx = manifoldHit.baseCx ?? manifoldHit.center.x;
      const rigCy = manifoldHit.rigCy ?? manifoldHit.center.y;
      const vp = bundle.perspectiveRig.vanishingPoints[manifoldHit.vpIndex];
      if (vp) {
        vp.pos = {
          x: clamp(worldPt.x - baseCx, -128, 128),
          y: clamp(worldPt.y - rigCy, -86, 54),
        };
      }
      activeGesture = {
        kind: 'manifold-vp',
        loopId: manifoldHit.loop.id,
        vpIndex: manifoldHit.vpIndex,
        baseCx,
        rigCy,
      };
    } else if (manifoldHit.kind === 'manifold-fov') {
      bundle.fovPersp = clamp((worldPt.x - manifoldHit.center.x - 10) / 30, 0, 1);
      activeGesture = {
        kind: 'manifold-fov',
        loopId: manifoldHit.loop.id,
        pinOriginX: manifoldHit.center.x,
      };
    } else if (manifoldHit.kind === 'manifold-action-slider' && manifoldHit.slider) {
      const sl = manifoldHit.slider;
      const val = clamp((worldPt.x - sl.x0) / Math.max(1, sl.x1 - sl.x0), 0, 1);
      if (bundle.actionChannels?.[sl.channelIndex]) {
        bundle.actionChannels[sl.channelIndex].value = val;
      }
      activeGesture = {
        kind: 'manifold-action-slider',
        loopId: manifoldHit.loop.id,
        channelIndex: sl.channelIndex,
        x0: sl.x0,
        x1: sl.x1,
      };
    } else if (manifoldHit.kind === 'manifold-simplex-cage' && manifoldHit.cage && bundle.simplexCage) {
      const cage = manifoldHit.cage;
      const scaleRatio = 26 / Math.max(12, cage.radius);
      const localPt = {
        x: (worldPt.x - cage.center.x) * scaleRatio,
        y: (worldPt.y - cage.center.y) * scaleRatio,
      };
      const res = evalReferenceWeightField(bundle.simplexCage, localPt);
      bundle.simplexCage.cursor = res.clampedCursor;
      applySimplexCageWeightsToChannels(bundle, res.weights);
      activeGesture = {
        kind: 'manifold-simplex-cage',
        loopId: manifoldHit.loop.id,
        center: cage.center,
        radius: cage.radius,
      };
    } else if (manifoldHit.kind === 'manifold-simplex-pad' && manifoldHit.pad) {
      const pad = manifoldHit.pad;
      const weights = evalBarycentricTriangleWeights(
        worldPt.x,
        worldPt.y,
        pad.vertices[0],
        pad.vertices[1],
        pad.vertices[2]
      );
      applySimplexWeightsToChannels(bundle, weights, worldPt, pad.center, pad.radius);
      activeGesture = {
        kind: 'manifold-simplex-pad',
        loopId: manifoldHit.loop.id,
        center: pad.center,
        radius: pad.radius,
        vertices: pad.vertices,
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

  // 3b. Check Seed 9 @seed/chip_curve_skinning (s_smooth wire, bone radius halo pinch, XPBD IK bone)
  const skinHit = findHitCurveSkinningBase(worldPt, ev.altKey);
  if (skinHit) {
    snapshotUndo();
    selectedId = skinHit.kind === 'skinning-smooth-wire' ? skinHit.loop.id : skinHit.bone.id;
    const rig = skinHit.loop.curveSkinning!;
    if (skinHit.kind === 'skinning-smooth-wire') {
      const norm = clamp((worldPt.x - skinHit.originX - 12) / 88, 0, 1);
      rig.jointSmoothness = Number((0.2 + norm * 1.3).toFixed(2));
      stepCurveSkinningLoops(world);
      activeGesture = {
        kind: 'skinning-smooth-wire',
        loopId: skinHit.loop.id,
        originX: skinHit.originX,
      };
    } else if (skinHit.kind === 'skinning-bone-radius') {
      const node = skinHit.bone.nodes[skinHit.nodeIndex];
      activeGesture = {
        kind: 'skinning-bone-radius',
        loopId: skinHit.loop.id,
        boneId: skinHit.bone.id,
        nodeIndex: skinHit.nodeIndex,
        nodePos: { x: node.x, y: node.y },
        startR: node.r,
        startDist: skinHit.startDist,
      };
    } else {
      const restLens = getBoneRestSegmentLengths(skinHit.loop, skinHit.bone);
      const rootPos = { x: skinHit.bone.nodes[0].x, y: skinHit.bone.nodes[0].y };
      solveBoneIkDrag(skinHit.bone, skinHit.nodeIndex, worldPt, rootPos, restLens);
      stepCurveSkinningLoops(world);
      activeGesture = {
        kind: 'skinning-bone-ik',
        loopId: skinHit.loop.id,
        boneId: skinHit.bone.id,
        nodeIndex: skinHit.nodeIndex,
        rootPos,
        restLens,
      };
    }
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

  // 5. Check hit on existing Ribbon Stroke / Loop (Direct Pose Sculpting, Covariant Edit, or Hold-to-Fork)
  const hit = findHitStroke(worldPt);
  if (hit) {
    selectedId = hit.stroke.id;
    const psdOwnerLoop = !hit.stroke.manifoldBundle ? findOwnerManifoldBundle(hit.stroke.id) : null;
    const skinOwner = !hit.stroke.curveSkinning ? findOwnerCurveSkinning(hit.stroke.id) : null;
    const fieldGuideOwner = findOwnerFieldGuide(hit.stroke.id);
    const isFieldGuide = Boolean(fieldGuideOwner);
    if (psdOwnerLoop?.manifoldBundle) {
      psdOwnerLoop.manifoldBundle.autoOrbit = false;
    }
    const hitSnap = psdOwnerLoop?.manifoldBundle?.restStrokes.find((rs) => rs.id === hit.stroke.id);
    const hasFeatureKey = Boolean(hitSnap?.featureKey);
    const isDirect3dGuide =
      !ev.altKey &&
      Boolean(
        psdOwnerLoop?.manifoldBundle &&
          (hitSnap?.analyticConic || hitSnap?.viewRole === 'shell')
      );
    const isZeroFlagGuideStroke =
      Boolean(hitSnap?.analyticConic) ||
      hitSnap?.meshEdgeIndex !== undefined ||
      psdOwnerLoop?.manifoldBundle?.mode === 'perspective-vanish';
    const isSkinnedRestStroke = Boolean(skinOwner && !skinOwner.isBone && !skinOwner.isVerlet);
    const allowHoldFork = (!psdOwnerLoop && !isSkinnedRestStroke && !isFieldGuide) || isZeroFlagGuideStroke;
    refreshInspector();

    const childSnapshots: Array<{ id: string; nodes: SplineNode[] }> = [];
    if (!psdOwnerLoop && !skinOwner && !isFieldGuide && hit.hitLoopWhole && world.arrangement.loops.has(hit.stroke.id)) {
      for (const cid of world.arrangement.childrenOf.get(hit.stroke.id) || []) {
        const c = world.strokes.find((s) => s.id === cid);
        if (c) childSnapshots.push({ id: c.id, nodes: cloneNodes(c.nodes) });
      }
    }

    const gesture: ActiveGesture = {
      kind: 'pending-hit',
      strokeId: hit.stroke.id,
      nodeIndex: hit.nodeIndex,
      hitLoopWhole: psdOwnerLoop || isSkinnedRestStroke || isFieldGuide ? false : hit.hitLoopWhole,
      psdBundleLoopId: psdOwnerLoop?.id,
      skinningLoopId: isSkinnedRestStroke ? skinOwner!.loop.id : undefined,
      directGuideLoopId: isDirect3dGuide ? psdOwnerLoop!.id : undefined,
      startYaw: isDirect3dGuide ? psdOwnerLoop!.manifoldBundle!.yaw : undefined,
      startPitch: isDirect3dGuide ? psdOwnerLoop!.manifoldBundle!.pitch : undefined,
      skipPsdSculpt: isZeroFlagGuideStroke && !hasFeatureKey,
      cowFeatureStroke: hasFeatureKey,
      startWorld: worldPt,
      lastWorld: worldPt,
      startTime: performance.now(),
      didFork: false,
      snapshotNodes: cloneNodes(hit.stroke.nodes),
      childSnapshots,
      holdTimer: !allowHoldFork
        ? 0
        : window.setTimeout(() => {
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
                  cur.psdBundleLoopId = undefined;
                  cur.skinningLoopId = undefined;
                  cur.directGuideLoopId = undefined;
                  cur.startYaw = undefined;
                  cur.startPitch = undefined;
                  cur.skipPsdSculpt = false;
                  cur.cowFeatureStroke = false;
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

  // 6. Empty space -> Draw (freehand ribbon) or Cut (fast straight cross-cut)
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
    if (bundle.mode === 'volume-squash') {
      const u = clamp((worldPt.x - cur.center.x) / Math.max(24, cur.radius), -1, 1);
      const v = clamp((worldPt.y - cur.center.y) / 14, -1, 1);
      bundle.yaw = u;
      bundle.pitch = v;
      bundle.cursorPrev = { x: bundle.cursorPos.x, y: bundle.cursorPos.y };
      bundle.cursorPos = { x: u, y: v };
    } else if (bundle.refGeometry && !cur.secondary) {
      const localPt = clampPointInsideContour(bundle.refGeometry.contour, {
        x: worldPt.x - cur.center.x,
        y: worldPt.y - cur.center.y,
      });
      bundle.refGeometry.cursor = localPt;
      const sc = Math.max(12, cur.radius);
      bundle.cursorPrev = { x: bundle.cursorPos.x, y: bundle.cursorPos.y };
      bundle.cursorPos = { x: localPt.x / sc, y: localPt.y / sc };
    } else {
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
    }
    stepManifoldBundles(world, 0, cur.loopId);
    world.arrangement = computeArrangement(world.strokes, camera.zoom);
    return;
  }

  if (activeGesture.kind === 'manifold-ref-vertex') {
    const cur = activeGesture;
    const loop = world.strokes.find((s) => s.id === cur.loopId);
    const bundle = loop?.manifoldBundle;
    if (!bundle?.refGeometry) return;
    bundle.refGeometry.contour[cur.vertexIndex] = {
      x: clamp(worldPt.x - cur.center.x, -42, 42),
      y: clamp(worldPt.y - cur.center.y, -42, 42),
    };
    stepManifoldBundles(world, 0, cur.loopId);
    world.arrangement = computeArrangement(world.strokes, camera.zoom);
    return;
  }

  if (activeGesture.kind === 'manifold-ref-anchor') {
    const cur = activeGesture;
    const loop = world.strokes.find((s) => s.id === cur.loopId);
    const bundle = loop?.manifoldBundle;
    if (!bundle?.refGeometry) return;
    bundle.refGeometry.anchors[cur.anchorIndex].pos = clampPointInsideContour(
      bundle.refGeometry.contour,
      {
        x: worldPt.x - cur.center.x,
        y: worldPt.y - cur.center.y,
      }
    );
    stepManifoldBundles(world, 0, cur.loopId);
    world.arrangement = computeArrangement(world.strokes, camera.zoom);
    return;
  }

  if (activeGesture.kind === 'manifold-ref-gamma') {
    const cur = activeGesture;
    const loop = world.strokes.find((s) => s.id === cur.loopId);
    const bundle = loop?.manifoldBundle;
    if (!bundle?.refGeometry) return;
    const gammaNorm = clamp((cur.originX - worldPt.x - 10) / 26, 0, 1);
    bundle.refGeometry.profileGamma = Number((0.12 + gammaNorm * 1.48).toFixed(2));
    stepManifoldBundles(world, 0, cur.loopId);
    world.arrangement = computeArrangement(world.strokes, camera.zoom);
    return;
  }

  if (activeGesture.kind === 'manifold-fov') {
    const cur = activeGesture;
    const loop = world.strokes.find((s) => s.id === cur.loopId);
    const bundle = loop?.manifoldBundle;
    if (!bundle) return;
    bundle.fovPersp = clamp((worldPt.x - cur.pinOriginX - 10) / 30, 0, 1);
    stepManifoldBundles(world, 0, cur.loopId);
    world.arrangement = computeArrangement(world.strokes, camera.zoom);
    return;
  }

  if (activeGesture.kind === 'manifold-guide-radius') {
    const cur = activeGesture;
    const loop = world.strokes.find((s) => s.id === cur.loopId);
    const bundle = loop?.manifoldBundle;
    if (!bundle) return;
    const norm = clamp((worldPt.x - cur.originX - 8) / cur.trackSpan, 0, 1);
    bundle.guideRadiusScale = Number((norm * 1.5).toFixed(2));
    stepManifoldBundles(world, 0, cur.loopId);
    world.arrangement = computeArrangement(world.strokes, camera.zoom);
    return;
  }

  if (activeGesture.kind === 'manifold-xray') {
    const cur = activeGesture;
    const loop = world.strokes.find((s) => s.id === cur.loopId);
    const bundle = loop?.manifoldBundle;
    if (!bundle) return;
    const norm = clamp((worldPt.x - cur.originX - 8) / cur.trackSpan, 0, 1);
    bundle.xrayAlpha = Number(norm.toFixed(2));
    stepManifoldBundles(world, 0, cur.loopId);
    world.arrangement = computeArrangement(world.strokes, camera.zoom);
    return;
  }

  if (activeGesture.kind === 'manifold-vp') {
    const cur = activeGesture;
    const loop = world.strokes.find((s) => s.id === cur.loopId);
    const bundle = loop?.manifoldBundle;
    const vp = bundle?.perspectiveRig?.vanishingPoints[cur.vpIndex];
    if (!bundle || !vp) return;
    vp.pos = {
      x: clamp(worldPt.x - cur.baseCx, -128, 128),
      y: clamp(worldPt.y - cur.rigCy, -86, 54),
    };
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

  if (activeGesture.kind === 'manifold-action-slider') {
    const cur = activeGesture;
    const loop = world.strokes.find((s) => s.id === cur.loopId);
    const bundle = loop?.manifoldBundle;
    if (!bundle?.actionChannels?.[cur.channelIndex]) return;
    bundle.actionChannels[cur.channelIndex].value = clamp(
      (worldPt.x - cur.x0) / Math.max(1, cur.x1 - cur.x0),
      0,
      1
    );
    stepManifoldBundles(world, 0, cur.loopId);
    world.arrangement = computeArrangement(world.strokes, camera.zoom);
    return;
  }

  if (activeGesture.kind === 'manifold-simplex-cage') {
    const cur = activeGesture;
    const loop = world.strokes.find((s) => s.id === cur.loopId);
    const bundle = loop?.manifoldBundle;
    if (!bundle?.simplexCage) return;
    const scaleRatio = 26 / Math.max(12, cur.radius);
    const localPt = {
      x: (worldPt.x - cur.center.x) * scaleRatio,
      y: (worldPt.y - cur.center.y) * scaleRatio,
    };
    const res = evalReferenceWeightField(bundle.simplexCage, localPt);
    bundle.simplexCage.cursor = res.clampedCursor;
    applySimplexCageWeightsToChannels(bundle, res.weights);
    stepManifoldBundles(world, 0, cur.loopId);
    world.arrangement = computeArrangement(world.strokes, camera.zoom);
    return;
  }

  if (activeGesture.kind === 'manifold-simplex-pad') {
    const cur = activeGesture;
    const loop = world.strokes.find((s) => s.id === cur.loopId);
    const bundle = loop?.manifoldBundle;
    if (!bundle) return;
    const weights = evalBarycentricTriangleWeights(
      worldPt.x,
      worldPt.y,
      cur.vertices[0],
      cur.vertices[1],
      cur.vertices[2]
    );
    applySimplexWeightsToChannels(bundle, weights, worldPt, cur.center, cur.radius);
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

  if (activeGesture.kind === 'skinning-smooth-wire') {
    const cur = activeGesture;
    const loop = world.strokes.find((s) => s.id === cur.loopId);
    if (!loop?.curveSkinning) return;
    const norm = clamp((worldPt.x - cur.originX - 12) / 88, 0, 1);
    loop.curveSkinning.jointSmoothness = Number((0.2 + norm * 1.3).toFixed(2));
    stepCurveSkinningLoops(world);
    world.arrangement = computeArrangement(world.strokes, camera.zoom);
    return;
  }

  if (activeGesture.kind === 'skinning-bone-radius') {
    const cur = activeGesture;
    const bone = world.strokes.find((s) => s.id === cur.boneId);
    if (!bone || !bone.nodes[cur.nodeIndex]) return;
    const curDist = Math.hypot(worldPt.x - cur.nodePos.x, worldPt.y - cur.nodePos.y);
    bone.nodes[cur.nodeIndex].r = Number(clamp(cur.startR + (curDist - cur.startDist), 2.5, 32).toFixed(2));
    stepCurveSkinningLoops(world);
    world.arrangement = computeArrangement(world.strokes, camera.zoom);
    return;
  }

  if (activeGesture.kind === 'skinning-bone-ik') {
    const cur = activeGesture;
    const bone = world.strokes.find((s) => s.id === cur.boneId);
    if (!bone) return;
    solveBoneIkDrag(bone, cur.nodeIndex, worldPt, cur.rootPos, cur.restLens);
    stepCurveSkinningLoops(world);
    world.arrangement = computeArrangement(world.strokes, camera.zoom);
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

    // v4.3 Direct 3D Guide-Line Inverse Rotation (no separate gizmo required)
    if (cur.directGuideLoopId && !cur.didFork) {
      const ownerLoop = world.strokes.find((s) => s.id === cur.directGuideLoopId);
      if (ownerLoop?.manifoldBundle && cur.startYaw !== undefined && cur.startPitch !== undefined) {
        applyDirectGuideInverseDrag(ownerLoop.manifoldBundle, cur.startYaw, cur.startPitch, dx, dy);
        stepManifoldBundles(world, 0, ownerLoop.id);
        world.arrangement = computeArrangement(world.strokes, camera.zoom);
      }
      cur.lastWorld = worldPt;
      return;
    }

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
      if (cur.skinningLoopId) {
        const skinLoop = world.strokes.find((s) => s.id === cur.skinningLoopId);
        if (skinLoop?.curveSkinning) {
          recordSkinningCowDelta(world, skinLoop, stroke.id, stroke.nodes);
          stepCurveSkinningLoops(world);
        }
      } else if (cur.psdBundleLoopId && cur.cowFeatureStroke) {
        const ownerLoop = world.strokes.find((s) => s.id === cur.psdBundleLoopId);
        if (ownerLoop?.manifoldBundle) {
          recordCowStyleDelta(world, ownerLoop, stroke.id, stroke.nodes);
          stepManifoldBundles(world, 0, ownerLoop.id);
        }
      } else if (cur.psdBundleLoopId && !cur.skipPsdSculpt) {
        const ownerLoop = world.strokes.find((s) => s.id === cur.psdBundleLoopId);
        const ownerBox = ownerLoop ? world.arrangement.loopBBoxes.get(ownerLoop.id) : undefined;
        if (ownerLoop?.manifoldBundle && ownerBox) {
          const cx = (ownerBox.minX + ownerBox.maxX) * 0.5;
          const cy =
            (ownerBox.minY + ownerBox.maxY) * 0.5 -
            (ownerLoop.manifoldBundle.mode === 'rotor-4d-tesseract' ? 18 : 14);
          recordPsdSculptDelta(ownerLoop.manifoldBundle, stroke.id, cx, cy, stroke.nodes);
          stepManifoldBundles(world, 0, ownerLoop.id);
        }
      } else {
        resetStrokeRestLengths(stroke);
      }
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

canvas.addEventListener('pointerup', (ev) => {
  if (!activeGesture) return;
  if (
    activeGesture.kind === 'manifold-compass' ||
    activeGesture.kind === 'manifold-phase' ||
    activeGesture.kind === 'manifold-fov' ||
    activeGesture.kind === 'manifold-guide-radius' ||
    activeGesture.kind === 'manifold-xray' ||
    activeGesture.kind === 'manifold-vp' ||
    activeGesture.kind === 'manifold-ref-gamma' ||
    activeGesture.kind === 'manifold-ref-vertex' ||
    activeGesture.kind === 'manifold-ref-anchor' ||
    activeGesture.kind === 'manifold-simplex-cage' ||
    activeGesture.kind === 'manifold-action-slider' ||
    activeGesture.kind === 'manifold-simplex-pad' ||
    activeGesture.kind === 'skinning-smooth-wire' ||
    activeGesture.kind === 'skinning-bone-radius' ||
    activeGesture.kind === 'skinning-bone-ik' ||
    activeGesture.kind === 'afterimage-slingshot' ||
    activeGesture.kind === 'rbf-warp'
  ) {
    activeGesture = null;
    refreshInspector();
    return;
  }
  if (activeGesture.kind === 'pending-hit') {
    if (activeGesture.holdTimer) window.clearTimeout(activeGesture.holdTimer);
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
      if (executeCut(pts)) return;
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

    // RFC-004 v2.1 Sketch-on-Sphere live auto-binding (zero mode switch)
    const strokeMid = evalSplinePoint(newStroke, 0.5).pos;
    for (const loop of world.strokes) {
      const b = loop.manifoldBundle;
      if (!b || (b.mode !== 'spherical-so3' && b.mode !== 'manifold-4d')) continue;
      if (b.guideRadiusScale === undefined) continue;
      const box = world.arrangement.loopBBoxes.get(loop.id);
      if (!box) continue;
      const cx = (box.minX + box.maxX) * 0.5;
      const cy = (box.minY + box.maxY) * 0.5 - 14;
      if (Math.hypot(strokeMid.x - cx, strokeMid.y - cy) <= b.sphereRadius * 1.15) {
        if (bindStrokeToManifoldSphere(b, newStroke, cx, cy)) {
          newStroke.color = '#f8fafc';
          newStroke.label = `Sphere Feature ${newStroke.id}`;
          stepManifoldBundles(world, 0, loop.id);
          world.arrangement = computeArrangement(world.strokes, camera.zoom);
        }
        break;
      }
    }

    // Seed 9: Draw-inside auto-binding into @seed/chip_curve_skinning (Shift+Draw = Bone, k<0.4 = Verlet, else Skin G_0)
    for (const loop of world.strokes) {
      if (!loop.curveSkinning) continue;
      const poly = world.arrangement.loopPolygons.get(loop.id);
      if (poly && pointInLoop(poly, strokeMid)) {
        const asBone = ev.shiftKey;
        if (bindStrokeToCurveSkinning(world, loop, newStroke, asBone)) {
          if (asBone) {
            newStroke.color = '#fbbf24';
            newStroke.label = `Curve Bone ${newStroke.id}`;
          } else if (newStroke.stiffness < 0.4) {
            newStroke.color = '#f472b6';
            newStroke.label = `Verlet Ribbon ${newStroke.id}`;
          } else {
            newStroke.color = '#f8fafc';
            newStroke.label = `Bound Skin (G₀) ${newStroke.id}`;
          }
          stepCurveSkinningLoops(world);
          world.arrangement = computeArrangement(world.strokes, camera.zoom);
        }
        break;
      }
    }

    const serializedStylus = serializeStrokeToStylus(world, newStroke);
    const existingLines = stylusInput.value
      .split(/\r?\n/)
      .filter((l) => l.trim().length > 0)
      .slice(-5);
    existingLines.push(serializedStylus);
    stylusInput.value = existingLines.join('\n');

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
    camera = { x: 0, y: 175, zoom: 0.56 };
  } else if (preset === 'curve-skinning') {
    camera = { x: 0, y: 8, zoom: 1.25 };
  } else if (preset === 'field-guide-v43') {
    camera = { x: -20, y: 120, zoom: 0.72 };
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
      if (data.docs?.some((d) => d.file === 'whitepaper-v9.md')) {
        docSelect.value = 'whitepaper-v9.md';
      } else if (data.docs?.some((d) => d.file === 'archive/whitepapers/whitepaper-v8.md')) {
        docSelect.value = 'archive/whitepapers/whitepaper-v8.md';
      }
    } catch {
      docContent.textContent = 'Unable to load documentation list.';
      return;
    }
  }
  await loadDoc(docSelect.value || 'whitepaper-v9.md');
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
  drawerTitle.textContent = 'v8.0 SF Tri-Agent Inspector';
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

copyDigestBtn.addEventListener('click', () => {
  const txt = spatialDigestCode.textContent || '';
  if (navigator.clipboard?.writeText) {
    void navigator.clipboard.writeText(txt);
    stylusFeedback.textContent = 'Digest copied';
  }
});

demoStylusBtn.addEventListener('click', () => {
  const focusLoop =
    (selectedId && world.arrangement.loops.has(selectedId)
      ? world.strokes.find((s) => s.id === selectedId)
      : undefined) ||
    world.strokes.find((s) => world.arrangement.loops.has(s.id));
  const targetId = focusLoop ? `$${focusLoop.id}` : `$${world.strokes[0]?.id || 'loop_0'}`;
  const children = focusLoop ? world.arrangement.childrenOf.get(focusLoop.id) || [] : [];
  const guideChild = children
    .map((cid) => world.strokes.find((s) => s.id === cid))
    .find((s) => s && !world.arrangement.loops.has(s.id));
  const guideRef = guideChild ? `$${guideChild.id}` : targetId;
  stylusInput.value = [
    `fork @seed/anime_eye as $eye_l into ${targetId} at ${guideRef}(quarter, -0.15)`,
    `fork $eye_l as $eye_r into ${targetId} at ${guideRef}(three_quarter, -0.15)`,
    `draw $scar into ${targetId} on ${guideRef} [(0.62, +0.25, 2.2) -> (three_quarter, -0.15, 0.4)]`,
    `push $scar at(mid) vec(0.0, +0.12, +0.5, 0.0) rad=0.35`,
    `?push ${guideRef}.prev at(mid) vec(-2.0, +4.2, 0.0, 0.0) rad=1.0 #ghost_high_arc`,
    `pick #ghost_high_arc`,
  ].join('\n');
  stylusFeedback.textContent = 'Loaded v8.0 SF Tri-Agent Reversible StrokeOp sample';
});

applyStylusBtn.addEventListener('click', () => {
  if (!stylusInput.value.trim()) return;
  snapshotUndo();
  const res = executeAiStylusStream(world, stylusInput.value, camera.zoom, selectedId ?? undefined);
  if (res.lastStrokeId) selectedId = res.lastStrokeId;
  refreshGhostSuggestions(world);
  refreshInspector();
  stylusFeedback.textContent =
    res.errors.length > 0
      ? res.errors[0]
      : `Applied ${res.applied} op(s) · ${res.ghosts} ghost(s)`;
});

function refreshInspector(): void {
  const loopCount = world.arrangement.loops.size;
  const portalCount = world.arrangement.portalPins.length;
  const ruleCount = world.arrangement.rewriteRules.length;
  statusReadout.textContent = `${world.strokes.length} strokes · ${loopCount} loops · ${portalCount} portals · ${ruleCount} L⇒R rules`;

  if (drawerMode !== 'inspect') return;

  spatialDigestCode.textContent = generateTextualSpatialDigest(world, selectedId ?? undefined);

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

    if (sel.forceGuideStrokeId) {
      const guide = world.strokes.find((s) => s.id === sel.forceGuideStrokeId);
      if (guide && guide.nodes.length >= 2) {
        hasV4Controls = true;
        const L = arcLength(guide);
        const isZeroG = L < 14;
        const forceInfo = document.createElement('div');
        forceInfo.className = 'inspect-sub';
        forceInfo.textContent = `Streamline Guide L=${L.toFixed(1)}px · ${isZeroG ? 'Zero-G (<14px)' : 'Active Tangent Wind Field'}`;
        const toggleGuideBtn = document.createElement('button');
        toggleGuideBtn.type = 'button';
        toggleGuideBtn.textContent = isZeroG ? 'Restore S-Wave Wind' : 'Shrink Guide (<14px Zero-G)';
        toggleGuideBtn.addEventListener('click', () => {
          snapshotUndo();
          const box = world.arrangement.loopBBoxes.get(sel.id);
          const cx = box ? (box.minX + box.maxX) * 0.5 : -235;
          const cy = box ? (box.minY + box.maxY) * 0.5 : 225;
          if (arcLength(guide) < 14) {
            const offsets = [
              { dx: -165, dy: -57 },
              { dx: -60, dy: -65 },
              { dx: 0, dy: 10 },
              { dx: 85, dy: 65 },
              { dx: 170, dy: 35 },
            ];
            guide.nodes = offsets.map((o) => ({
              x: cx + o.dx,
              y: cy + o.dy,
              prevX: cx + o.dx,
              prevY: cy + o.dy,
              r: 2.8,
              w: 1,
            }));
          } else {
            guide.nodes = [
              { x: cx - 4, y: cy, prevX: cx - 4, prevY: cy, r: 2.8, w: 1 },
              { x: cx + 4, y: cy, prevX: cx + 4, prevY: cy, r: 2.8, w: 1 },
            ];
          }
          refreshInspector();
        });
        v4ControlsWrap.append(forceInfo, toggleGuideBtn);
      }
    }

    if (sel.tensor?.role === 'font-bytes' && sel.tensor.fontShaper) {
      hasV4Controls = true;
      const shaper = sel.tensor.fontShaper;
      const info = document.createElement('div');
      info.className = 'inspect-sub';
      const guideNote = shaper.baselineStrokeId ? ' · Curved Baseline/Topline Active' : '';
      info.textContent = `Tensor<1,u8> · wght=${shaper.wght} · slnt=${shaper.slnt} · ${shaper.expanded ? 'Expanded Bézier Loops' : 'MSDF Macro Shaper'}${guideNote}`;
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

    if (sel.tensor?.role === 'audio-pcm' && sel.tensor.audioGuideStrokeId) {
      hasV4Controls = true;
      const audioInfo = document.createElement('div');
      audioInfo.className = 'inspect-sub';
      audioInfo.textContent = `Pitch/Radius Envelope Guide (${sel.tensor.audioGuideStrokeId}) · Drag curve Y=Pitch, radius=Gain`;
      v4ControlsWrap.appendChild(audioInfo);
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

      if (b.guideRadiusScale !== undefined) {
        const guideRow = document.createElement('div');
        guideRow.className = 'field-row';
        const guideLabel = document.createElement('span');
        guideLabel.textContent = `Guide Radius / Visibility: ${b.guideRadiusScale.toFixed(2)}`;
        const guideRange = document.createElement('input');
        guideRange.type = 'range';
        guideRange.min = '0';
        guideRange.max = '1.5';
        guideRange.step = '0.05';
        guideRange.value = String(b.guideRadiusScale);
        guideRange.addEventListener('input', () => {
          b.guideRadiusScale = Number(guideRange.value);
          guideLabel.textContent = `Guide Radius / Visibility: ${b.guideRadiusScale.toFixed(2)}`;
          stepManifoldBundles(world, 0, sel.id);
        });
        guideRow.append(guideLabel, guideRange);
        v4ControlsWrap.appendChild(guideRow);
      }

      if (b.xrayAlpha !== undefined) {
        const xrayRow = document.createElement('div');
        xrayRow.className = 'field-row';
        const xrayLabel = document.createElement('span');
        xrayLabel.textContent = `X-Ray Back Lines: ${b.xrayAlpha.toFixed(2)}`;
        const xrayRange = document.createElement('input');
        xrayRange.type = 'range';
        xrayRange.min = '0';
        xrayRange.max = '1';
        xrayRange.step = '0.05';
        xrayRange.value = String(b.xrayAlpha);
        xrayRange.addEventListener('input', () => {
          b.xrayAlpha = Number(xrayRange.value);
          xrayLabel.textContent = `X-Ray Back Lines: ${b.xrayAlpha.toFixed(2)}`;
          stepManifoldBundles(world, 0, sel.id);
        });
        xrayRow.append(xrayLabel, xrayRange);
        v4ControlsWrap.appendChild(xrayRow);
      }

      if (b.cowStyleDeltas !== undefined) {
        const cowCount = Object.keys(b.cowStyleDeltas).length;
        const cowRow = document.createElement('div');
        cowRow.className = 'field-row';
        const cowLabel = document.createElement('span');
        cowLabel.textContent = `CoW Soul Styling Δ_style(f_k): ${cowCount} feature(s)`;
        const resetCowBtn = document.createElement('button');
        resetCowBtn.type = 'button';
        resetCowBtn.textContent = 'Reset CoW Style Δ';
        resetCowBtn.disabled = cowCount === 0;
        resetCowBtn.addEventListener('click', () => {
          b.cowStyleDeltas = {};
          stepManifoldBundles(world, 0, sel.id);
          refreshInspector();
        });
        cowRow.append(cowLabel, resetCowBtn);
        v4ControlsWrap.appendChild(cowRow);
      }

      if (b.refGeometry && b.mode !== 'volume-squash') {
        const ref = b.refGeometry;
        const gammaRow = document.createElement('div');
        gammaRow.className = 'field-row';
        const gammaLabel = document.createElement('span');
        gammaLabel.textContent = `Ref Dome γ_profile: ${ref.profileGamma.toFixed(2)}`;
        const gammaRange = document.createElement('input');
        gammaRange.type = 'range';
        gammaRange.min = '0.12';
        gammaRange.max = '1.60';
        gammaRange.step = '0.02';
        gammaRange.value = String(ref.profileGamma);
        gammaRange.addEventListener('input', () => {
          ref.profileGamma = Number(gammaRange.value);
          gammaLabel.textContent = `Ref Dome γ_profile: ${ref.profileGamma.toFixed(2)}`;
          stepManifoldBundles(world, 0, sel.id);
        });
        gammaRow.append(gammaLabel, gammaRange);

        const shapeRow = document.createElement('div');
        shapeRow.className = 'inspect-actions';
        const applyRefPreset = (preset: 'circle' | 'tall-ellipse' | 'squircle', gamma: number) => {
          snapshotUndo();
          b.autoOrbit = false;
          ref.preset = preset;
          const baseR = Math.max(18, b.compassRadius);
          const rx = preset === 'tall-ellipse' ? Math.round(baseR * 0.56) : baseR;
          const ry = preset === 'tall-ellipse' ? Math.round(baseR * 1.08) : baseR;
          ref.contour = makeReferenceContour(preset, rx, ry, 12);
          ref.profileGamma = gamma;
          for (const anc of ref.anchors) {
            if (anc.kind !== 'ortho') continue;
            if (anc.id === 'r') anc.pos = { x: rx, y: 0 };
            if (anc.id === 'l') anc.pos = { x: -rx, y: 0 };
            if (anc.id === 'u') anc.pos = { x: 0, y: -ry };
            if (anc.id === 'd') anc.pos = { x: 0, y: ry };
          }
          stepManifoldBundles(world, 0, sel.id);
          refreshInspector();
        };

        const circleBtn = document.createElement('button');
        circleBtn.type = 'button';
        circleBtn.textContent = 'Circle (SO3)';
        circleBtn.addEventListener('click', () => applyRefPreset('circle', 0.5));

        const tallBtn = document.createElement('button');
        tallBtn.type = 'button';
        tallBtn.textContent = 'Tall Ellipse';
        tallBtn.addEventListener('click', () => applyRefPreset('tall-ellipse', 0.5));

        const squircleBtn = document.createElement('button');
        squircleBtn.type = 'button';
        squircleBtn.textContent = 'Squircle (Anime Snap)';
        squircleBtn.addEventListener('click', () => applyRefPreset('squircle', 0.15));

        const resetContourBtn = document.createElement('button');
        resetContourBtn.type = 'button';
        resetContourBtn.textContent = 'Reset Contour';
        resetContourBtn.addEventListener('click', () => applyRefPreset('circle', 0.5));

        shapeRow.append(circleBtn, tallBtn, squircleBtn, resetContourBtn);
        v4ControlsWrap.append(gammaRow, shapeRow);
      }

      if (b.actionChannels && b.actionChannels.length > 0) {
        for (const ch of b.actionChannels) {
          const chRow = document.createElement('div');
          chRow.className = 'field-row';
          const chLabel = document.createElement('span');
          chLabel.textContent = `${ch.label}: ${ch.value.toFixed(2)}`;
          const chRange = document.createElement('input');
          chRange.type = 'range';
          chRange.min = '0';
          chRange.max = '1';
          chRange.step = '0.02';
          chRange.value = String(ch.value);
          chRange.addEventListener('input', () => {
            b.autoOrbit = false;
            ch.value = Number(chRange.value);
            chLabel.textContent = `${ch.label}: ${ch.value.toFixed(2)}`;
            stepManifoldBundles(world, 0, sel.id);
          });
          chRow.append(chLabel, chRange);
          v4ControlsWrap.appendChild(chRow);
        }
      }

      if (b.psdAnchors !== undefined || b.actionChannels) {
        const psdInfo = document.createElement('div');
        psdInfo.className = 'inspect-sub';
        psdInfo.textContent = `PSD Scattered Anchors: ${b.psdAnchors?.length ?? 0} (Drag face stroke to push · Slash amber dot to cut)`;
        const psdRow = document.createElement('div');
        psdRow.className = 'inspect-actions';
        const snapPsdBtn = document.createElement('button');
        snapPsdBtn.type = 'button';
        snapPsdBtn.textContent = 'Snap to Laugh PSD Pose';
        snapPsdBtn.addEventListener('click', () => {
          b.autoOrbit = false;
          b.yaw = 0.65;
          b.pitch = -0.45;
          b.cursorPos = { x: 0.65, y: -0.45 };
          b.cursorPrev = { x: 0.65, y: -0.45 };
          if (b.refGeometry) {
            const sc = Math.max(12, b.compassRadius) / 25;
            b.refGeometry.cursor = clampPointInsideContour(b.refGeometry.contour, {
              x: 14.3 * sc,
              y: -9.9 * sc,
            });
          }
          for (const ch of b.actionChannels || []) {
            if (ch.id === 'blink') ch.value = 0;
            if (ch.id === 'mouth') ch.value = 0.25;
            if (ch.id === 'smile') ch.value = 0.85;
          }
          stepManifoldBundles(world, 0, sel.id);
          refreshInspector();
        });
        const clearPsdBtn = document.createElement('button');
        clearPsdBtn.type = 'button';
        clearPsdBtn.textContent = 'Clear PSD Patches';
        clearPsdBtn.addEventListener('click', () => {
          b.psdAnchors = [];
          stepManifoldBundles(world, 0, sel.id);
          refreshInspector();
        });
        psdRow.append(snapPsdBtn, clearPsdBtn);
        v4ControlsWrap.append(psdInfo, psdRow);
      }
    }

    if (sel.curveSkinning) {
      hasV4Controls = true;
      const rig = sel.curveSkinning;
      const cowCount = rig.cowStyleDeltas ? Object.keys(rig.cowStyleDeltas).length : 0;

      const skinInfo = document.createElement('div');
      skinInfo.className = 'inspect-sub';
      skinInfo.textContent = `SDF Capsule Skinning · Bones=${rig.bones.length} · Skin G₀=${rig.restStrokes.length} · CoW Δ=${cowCount}`;

      const smoothRow = document.createElement('div');
      smoothRow.className = 'field-row';
      const smoothLabel = document.createElement('span');
      smoothLabel.textContent = `s_smooth (Joint Blend): ${rig.jointSmoothness.toFixed(2)}`;
      const smoothRange = document.createElement('input');
      smoothRange.type = 'range';
      smoothRange.min = '0.20';
      smoothRange.max = '1.50';
      smoothRange.step = '0.02';
      smoothRange.value = String(rig.jointSmoothness);
      smoothRange.addEventListener('input', () => {
        rig.jointSmoothness = Number(smoothRange.value);
        smoothLabel.textContent = `s_smooth (Joint Blend): ${rig.jointSmoothness.toFixed(2)}`;
        stepCurveSkinningLoops(world);
      });
      smoothRow.append(smoothLabel, smoothRange);

      const skinActions = document.createElement('div');
      skinActions.className = 'inspect-actions';
      const resetPoseBtn = document.createElement('button');
      resetPoseBtn.type = 'button';
      resetPoseBtn.textContent = 'Reset Bone Pose';
      resetPoseBtn.addEventListener('click', () => {
        const box = world.arrangement.loopBBoxes.get(sel.id);
        if (!box) return;
        const cx = (box.minX + box.maxX) * 0.5;
        const cy = (box.minY + box.maxY) * 0.5;
        for (const bs of rig.bones) {
          const live = world.strokes.find((st) => st.id === bs.id);
          if (!live || live.nodes.length !== bs.restNodes.length) continue;
          for (let i = 0; i < bs.restNodes.length; i++) {
            live.nodes[i].x = cx + bs.restNodes[i].dx;
            live.nodes[i].y = cy + bs.restNodes[i].dy;
            live.nodes[i].prevX = live.nodes[i].x;
            live.nodes[i].prevY = live.nodes[i].y;
          }
        }
        stepCurveSkinningLoops(world);
        refreshInspector();
      });

      const resetCowBtn = document.createElement('button');
      resetCowBtn.type = 'button';
      resetCowBtn.textContent = 'Reset CoW Style Δ';
      resetCowBtn.disabled = cowCount === 0;
      resetCowBtn.addEventListener('click', () => {
        rig.cowStyleDeltas = {};
        stepCurveSkinningLoops(world);
        refreshInspector();
      });
      skinActions.append(resetPoseBtn, resetCowBtn);
      v4ControlsWrap.append(skinInfo, smoothRow, skinActions);
    }

    const selSkinOwner = !sel.curveSkinning ? findOwnerCurveSkinning(sel.id) : null;
    if (selSkinOwner?.isBone) {
      hasV4Controls = true;
      const avgR = sel.nodes.reduce((acc, n) => acc + n.r, 0) / Math.max(1, sel.nodes.length);
      const rootRow = document.createElement('div');
      rootRow.className = 'field-row';
      const rootLabel = document.createElement('span');
      rootLabel.textContent = `Root Weight Radius r_b[0]: ${sel.nodes[0].r.toFixed(1)} (avg ${avgR.toFixed(1)})`;
      const rootRange = document.createElement('input');
      rootRange.type = 'range';
      rootRange.min = '2.5';
      rootRange.max = '30';
      rootRange.step = '0.5';
      rootRange.value = String(sel.nodes[0].r);
      rootRange.addEventListener('input', () => {
        sel.nodes[0].r = Number(rootRange.value);
        const curAvg = sel.nodes.reduce((acc, n) => acc + n.r, 0) / Math.max(1, sel.nodes.length);
        rootLabel.textContent = `Root Weight Radius r_b[0]: ${sel.nodes[0].r.toFixed(1)} (avg ${curAvg.toFixed(1)})`;
        stepCurveSkinningLoops(world);
      });
      rootRow.append(rootLabel, rootRange);

      const scaleRow = document.createElement('div');
      scaleRow.className = 'field-row';
      const scaleLabel = document.createElement('span');
      scaleLabel.textContent = `All Nodes Thickness r_b(u): ${avgR.toFixed(1)}`;
      const scaleRange = document.createElement('input');
      scaleRange.type = 'range';
      scaleRange.min = '2.5';
      scaleRange.max = '28';
      scaleRange.step = '0.5';
      scaleRange.value = String(avgR);
      scaleRange.addEventListener('input', () => {
        const targetAvg = Number(scaleRange.value);
        const curAvg = Math.max(0.5, sel.nodes.reduce((acc, n) => acc + n.r, 0) / Math.max(1, sel.nodes.length));
        const ratio = targetAvg / curAvg;
        for (const n of sel.nodes) {
          n.r = Number(clamp(n.r * ratio, 2.5, 32).toFixed(2));
        }
        scaleLabel.textContent = `All Nodes Thickness r_b(u): ${targetAvg.toFixed(1)}`;
        rootRange.value = String(sel.nodes[0].r);
        rootLabel.textContent = `Root Weight Radius r_b[0]: ${sel.nodes[0].r.toFixed(1)} (avg ${targetAvg.toFixed(1)})`;
        stepCurveSkinningLoops(world);
      });
      scaleRow.append(scaleLabel, scaleRange);
      v4ControlsWrap.append(rootRow, scaleRow);
    }

    const lineageKey = sel.protoId || sel.label?.split('(')[0]?.trim() || sel.id;
    const bucketMeta = world.arrangement.lineageBuckets?.get(lineageKey);
    const maskHex = isLoop ? world.arrangement.childLineageMasks?.get(sel.id) : undefined;
    const nyquistActive = isLoop && (world.arrangement.nyquistProxyLoops?.has(sel.id) ?? false);
    if (bucketMeta || maskHex || nyquistActive) {
      hasV4Controls = true;
      const hwMeta = document.createElement('div');
      hwMeta.className = 'inspect-sub';
      const parts: string[] = [];
      if (bucketMeta) {
        parts.push(`LineageBucket[${bucketMeta.bitIndex}] n=${bucketMeta.instanceIds.length}`);
      }
      if (maskHex) {
        parts.push(`child_lineage_mask=${maskHex}`);
      }
      if (nyquistActive) {
        parts.push('Nyquist SDF Proxy Active');
      }
      if (world.arrangement.dirtySliceBytes !== undefined) {
        parts.push(`DirtySlice=${world.arrangement.dirtySliceBytes}B`);
      }
      hwMeta.textContent = parts.join(' · ');
      v4ControlsWrap.appendChild(hwMeta);
    }

    if (sel.wastFn) {
      hasV4Controls = true;
      const lowered = classifyWastLoweringTarget(sel.wastFn.source);
      const lowerInfo = document.createElement('div');
      lowerInfo.className = 'inspect-sub';
      lowerInfo.textContent = `Lowering: ${lowered.target} (${lowered.reason})`;
      v4ControlsWrap.appendChild(lowerInfo);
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
      activeGesture.kind === 'manifold-fov' ||
      activeGesture.kind === 'manifold-guide-radius' ||
      activeGesture.kind === 'manifold-xray' ||
      activeGesture.kind === 'manifold-vp' ||
      activeGesture.kind === 'manifold-ref-gamma' ||
      activeGesture.kind === 'manifold-ref-vertex' ||
      activeGesture.kind === 'manifold-ref-anchor' ||
      activeGesture.kind === 'manifold-simplex-cage' ||
      activeGesture.kind === 'manifold-action-slider' ||
      activeGesture.kind === 'manifold-simplex-pad')
      ? activeGesture.loopId
      : activeGesture?.kind === 'pending-hit' && activeGesture.directGuideLoopId
        ? activeGesture.directGuideLoopId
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
  } else if (activeGesture?.kind === 'pending-hit' && !activeGesture.didFork && activeGesture.holdTimer !== 0) {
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
