// SPDX-License-Identifier: MIT OR Apache-2.0
import {
  arcLength,
  clamp,
  evalCapsuleSDF,
  evalLoopSignedDistance,
  evalRbfInverseChain,
  evalSmoothMin,
  evalSplinePoint,
  lerp,
  sampleSpline,
} from '../core/geometry.ts';
import type {
  BBox,
  CurveSkinningRig,
  GhostStroke,
  ManifoldFiberBundle,
  Stroke,
  Vec2,
  WorldState,
} from '../core/types.ts';
import { evalAudioGuideEnvelope, evalBoneCurveFrame } from '../core/physics.ts';

export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

export interface ManifoldWidgetLayout {
  baseCx: number;
  baseCy: number;
  compassCenter: Vec2;
  compassRadius: number;
  compass2Center?: Vec2;
  refContourWorld?: Vec2[];
  refVertexHandles?: Vec2[];
  gammaPinOrigin?: Vec2;
  gammaPinTip?: Vec2;
  fovPinOrigin?: Vec2;
  fovPinTip?: Vec2;
  guideWireOrigin?: Vec2;
  guideWireTip?: Vec2;
  xrayWireOrigin?: Vec2;
  xrayWireTip?: Vec2;
  vanishingPoints?: Array<{
    vpIndex: number;
    id: string;
    label: string;
    worldPos: Vec2;
    color: string;
  }>;
  refAnchors?: Array<{
    anchorIndex: number;
    kind: 'ref' | 'psd';
    id: string;
    worldPos: Vec2;
    radius: number;
    label: string;
    color: string;
  }>;
  actionSliders: Array<{
    channelIndex: number;
    id: string;
    label: string;
    value: number;
    color: string;
    x0: number;
    x1: number;
    y: number;
  }>;
  simplexCage?: {
    center: Vec2;
    radius: number;
    contourWorld: Vec2[];
    anchorsWorld: Array<{
      anchorIndex: number;
      id: string;
      label: string;
      worldPos: Vec2;
      color: string;
      weight: number;
    }>;
  };
  simplexPad?: {
    center: Vec2;
    radius: number;
    vertices: [Vec2, Vec2, Vec2];
  };
}

export interface CurveSkinningLayout {
  center: Vec2;
  skinPin: Vec2;
  bonePin: Vec2;
  smoothWireOrigin: Vec2;
  smoothWireTip: Vec2;
  smoothWireEnd: Vec2;
}

export function getCurveSkinningLayout(
  rig: CurveSkinningRig,
  box: BBox
): CurveSkinningLayout {
  const cx = (box.minX + box.maxX) * 0.5;
  const cy = (box.minY + box.maxY) * 0.5;
  const smoothNorm = clamp((rig.jointSmoothness - 0.2) / 1.3, 0, 1);
  const smoothWireOrigin = { x: cx - 50, y: box.maxY + 16 };
  return {
    center: { x: cx, y: cy },
    skinPin: { x: box.minX, y: cy },
    bonePin: { x: box.maxX, y: cy },
    smoothWireOrigin,
    smoothWireTip: { x: smoothWireOrigin.x + 12 + smoothNorm * 88, y: smoothWireOrigin.y },
    smoothWireEnd: { x: smoothWireOrigin.x + 100, y: smoothWireOrigin.y },
  };
}

export function getManifoldWidgetLayout(
  bundle: ManifoldFiberBundle,
  box: BBox
): ManifoldWidgetLayout {
  const baseCx = (box.minX + box.maxX) * 0.5;
  const baseCy = (box.minY + box.maxY) * 0.5;
  const cx = baseCx + bundle.compassOffset.x;
  const cy = baseCy + bundle.compassOffset.y;
  const r = bundle.compassRadius;

  const actionSliders: ManifoldWidgetLayout['actionSliders'] = [];
  if (bundle.actionChannels && bundle.actionChannels.length > 0) {
    const x0 = box.minX + 12;
    const x1 = Math.max(x0 + 44, cx - r - 16);
    const totalH = (bundle.actionChannels.length - 1) * 19;
    const startY = cy - totalH * 0.5 - 2;
    bundle.actionChannels.forEach((ch, idx) => {
      actionSliders.push({
        channelIndex: idx,
        id: ch.id,
        label: ch.label,
        value: ch.value,
        color: ch.color,
        x0,
        x1,
        y: startY + idx * 19,
      });
    });
  }

  let refContourWorld: Vec2[] | undefined;
  let refVertexHandles: Vec2[] | undefined;
  let gammaPinOrigin: Vec2 | undefined;
  let gammaPinTip: Vec2 | undefined;
  let refAnchors: ManifoldWidgetLayout['refAnchors'];

  if (bundle.refGeometry) {
    refContourWorld = bundle.refGeometry.contour.map((p) => ({ x: cx + p.x, y: cy + p.y }));
    refVertexHandles = refContourWorld;
    if (bundle.mode !== 'volume-squash') {
      gammaPinOrigin = { x: cx - 6, y: cy + r };
      const gammaNorm = clamp((bundle.refGeometry.profileGamma - 0.12) / 1.48, 0, 1);
      const gammaLen = 10 + gammaNorm * 26;
      gammaPinTip = { x: gammaPinOrigin.x - gammaLen, y: gammaPinOrigin.y + 8 };
    }
    refAnchors = bundle.refGeometry.anchors.map((a, idx) => ({
      anchorIndex: idx,
      kind: 'ref' as const,
      id: a.id,
      worldPos: { x: cx + a.pos.x, y: cy + a.pos.y },
      radius: a.radius,
      label: a.label,
      color: a.color,
    }));
    if (bundle.psdAnchors) {
      bundle.psdAnchors.forEach((pa, pIdx) => {
        const ax = cx + clamp(pa.pose[0] ?? 0, -1, 1) * (r * 0.72);
        const ay = cy + clamp(pa.pose[1] ?? 0, -1, 1) * (r * 0.72);
        refAnchors!.push({
          anchorIndex: pIdx,
          kind: 'psd',
          id: pa.id,
          worldPos: { x: ax, y: ay },
          radius: 3.2,
          label: pa.label,
          color: '#fbbf24',
        });
      });
    }
  }

  let fovPinOrigin: Vec2 | undefined;
  let fovPinTip: Vec2 | undefined;
  if (
    bundle.mode !== 'cyclic-orbit' &&
    bundle.mode !== 'volume-squash' &&
    bundle.mode !== 'perspective-vanish'
  ) {
    fovPinOrigin = { x: bundle.refGeometry ? cx + 6 : cx, y: cy + r };
    const wireLen = 10 + clamp(bundle.fovPersp, 0, 1) * 30;
    fovPinTip = { x: fovPinOrigin.x + wireLen, y: fovPinOrigin.y + 8 };
  }

  let guideWireOrigin: Vec2 | undefined;
  let guideWireTip: Vec2 | undefined;
  if (bundle.guideRadiusScale !== undefined) {
    const scaleNorm = clamp(bundle.guideRadiusScale / 1.5, 0, 1);
    if (bundle.mode === 'perspective-vanish') {
      guideWireOrigin = { x: baseCx - 34, y: cy + 4 };
      guideWireTip = { x: guideWireOrigin.x + 8 + scaleNorm * 44, y: cy + 4 };
    } else {
      guideWireOrigin = { x: cx + r + 22, y: cy - 6 };
      guideWireTip = { x: guideWireOrigin.x + 8 + scaleNorm * 36, y: cy - 6 };
    }
  }

  let xrayWireOrigin: Vec2 | undefined;
  let xrayWireTip: Vec2 | undefined;
  if (bundle.xrayAlpha !== undefined) {
    const xNorm = clamp(bundle.xrayAlpha, 0, 1);
    xrayWireOrigin = { x: cx + r + 22, y: cy + 16 };
    xrayWireTip = { x: xrayWireOrigin.x + 8 + xNorm * 36, y: cy + 16 };
  }

  let vanishingPoints: ManifoldWidgetLayout['vanishingPoints'];
  if (bundle.mode === 'perspective-vanish' && bundle.perspectiveRig) {
    const rigCy = baseCy - 14;
    vanishingPoints = bundle.perspectiveRig.vanishingPoints.map((vp, vpIndex) => ({
      vpIndex,
      id: vp.id,
      label: vp.label,
      worldPos: { x: baseCx + vp.pos.x, y: rigCy + vp.pos.y },
      color: vp.color,
    }));
  }

  let simplexCage: ManifoldWidgetLayout['simplexCage'];
  if (bundle.simplexCage) {
    const leftBound = cx + r + 16;
    const rightBound = box.maxX - 10;
    const padCx = (leftBound + rightBound) * 0.5;
    const padCy = cy - 4;
    const padR = clamp((rightBound - leftBound) * 0.44, 18, 28);
    const scaleRatio = padR / 26;
    const lastW = bundle.simplexCage.lastWeights ?? {};
    simplexCage = {
      center: { x: padCx, y: padCy },
      radius: padR,
      contourWorld: bundle.simplexCage.contour.map((p) => ({
        x: padCx + p.x * scaleRatio,
        y: padCy + p.y * scaleRatio,
      })),
      anchorsWorld: bundle.simplexCage.anchors.map((a, idx) => ({
        anchorIndex: idx,
        id: a.id,
        label: a.label,
        worldPos: { x: padCx + a.pos.x * scaleRatio, y: padCy + a.pos.y * scaleRatio },
        color: a.color,
        weight: lastW[a.id] ?? 0,
      })),
    };
  }

  let simplexPad: ManifoldWidgetLayout['simplexPad'];
  if (bundle.barycentricPad && !bundle.simplexCage) {
    const leftBound = cx + r + 14;
    const rightBound = box.maxX - 10;
    const padCx = (leftBound + rightBound) * 0.5;
    const padCy = cy - 4;
    const padR = clamp((rightBound - leftBound) * 0.44, 16, 26);
    simplexPad = {
      center: { x: padCx, y: padCy },
      radius: padR,
      vertices: [
        { x: padCx, y: padCy - padR },
        { x: padCx + padR * 0.866, y: padCy + padR * 0.5 },
        { x: padCx - padR * 0.866, y: padCy + padR * 0.5 },
      ],
    };
  }

  return {
    baseCx,
    baseCy,
    compassCenter: { x: cx, y: cy },
    compassRadius: r,
    compass2Center:
      bundle.mode === 'rotor-4d-tesseract' && bundle.compass2Offset
        ? { x: baseCx + bundle.compass2Offset.x, y: baseCy + bundle.compass2Offset.y }
        : undefined,
    refContourWorld,
    refVertexHandles,
    gammaPinOrigin,
    gammaPinTip,
    fovPinOrigin,
    fovPinTip,
    guideWireOrigin,
    guideWireTip,
    xrayWireOrigin,
    xrayWireTip,
    vanishingPoints,
    refAnchors,
    actionSliders,
    simplexCage,
    simplexPad,
  };
}

export interface GesturePreview {
  kind: 'inject' | 'fork' | 'morph' | 'morph-afterimage' | 'splice';
  points: Vec2[];
  anchor?: Vec2;
  holdProgress?: number;
}

// Reusable scratch offscreen canvas for pixel-accurate Smooth-Min & RBF inverse warping
let scratchCanvas: HTMLCanvasElement | null = null;
let scratchCtx: CanvasRenderingContext2D | null = null;

function ensureScratch(w: number, h: number): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  if (!scratchCanvas) {
    scratchCanvas = document.createElement('canvas');
    scratchCtx = scratchCanvas.getContext('2d');
  }
  if (scratchCanvas.width !== w || scratchCanvas.height !== h) {
    scratchCanvas.width = w;
    scratchCanvas.height = h;
  }
  return scratchCtx;
}

export function worldToScreen(pt: Vec2, cam: Camera, w: number, h: number): Vec2 {
  return {
    x: (pt.x - cam.x) * cam.zoom + w * 0.5,
    y: (pt.y - cam.y) * cam.zoom + h * 0.5,
  };
}

export function screenToWorld(pt: Vec2, cam: Camera, w: number, h: number): Vec2 {
  return {
    x: (pt.x - w * 0.5) / cam.zoom + cam.x,
    y: (pt.y - h * 0.5) / cam.zoom + cam.y,
  };
}

function parseHexRgb(hex: string): [number, number, number] {
  if (hex.startsWith('#') && hex.length === 7) {
    return [
      parseInt(hex.slice(1, 3), 16),
      parseInt(hex.slice(3, 5), 16),
      parseInt(hex.slice(5, 7), 16),
    ];
  }
  return [56, 189, 248];
}

function withAlpha(hex: string, alpha: number): string {
  const [r, g, b] = parseHexRgb(hex);
  return `rgba(${r},${g},${b},${clamp(alpha, 0, 1).toFixed(3)})`;
}

/**
 * Core 2: Unified SDF, Smooth-Blend & RBF Diffeomorphic Renderer.
 */
export function renderStage(
  ctx: CanvasRenderingContext2D,
  state: WorldState,
  cam: Camera,
  width: number,
  height: number,
  selectedId: string | null,
  showHypergraph: boolean,
  preview: GesturePreview | null
): void {
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#0c111b';
  ctx.fillRect(0, 0, width, height);

  // Blueprint grid
  const gridWorld = 60;
  const gridPx = gridWorld * cam.zoom;
  if (gridPx >= 14) {
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
    ctx.lineWidth = 1;
    const topLeft = screenToWorld({ x: 0, y: 0 }, cam, width, height);
    const botRight = screenToWorld({ x: width, y: height }, cam, width, height);
    const startX = Math.floor(topLeft.x / gridWorld) * gridWorld;
    const startY = Math.floor(topLeft.y / gridWorld) * gridWorld;
    ctx.beginPath();
    for (let gx = startX; gx <= botRight.x; gx += gridWorld) {
      const sx = (gx - cam.x) * cam.zoom + width * 0.5;
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, height);
    }
    for (let gy = startY; gy <= botRight.y; gy += gridWorld) {
      const sy = (gy - cam.y) * cam.zoom + height * 0.5;
      ctx.moveTo(0, sy);
      ctx.lineTo(width, sy);
    }
    ctx.stroke();
  }

  ctx.save();
  ctx.translate(width * 0.5, height * 0.5);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);

  // 1. Winding Number Boolean Fills + Smooth-Min Liquid Blend Loops + TensorBuffer Payloads
  const sortedLoops = [...state.arrangement.loops]
    .map((id) => state.strokes.find((s) => s.id === id)!)
    .filter(Boolean)
    .sort((a, b) => a.createdOrder - b.createdOrder);

  for (const loop of sortedLoops) {
    const sign = state.arrangement.windingSign.get(loop.id) ?? 1;
    if (sign < 0) continue;
    const poly = state.arrangement.loopPolygons.get(loop.id);
    if (!poly || poly.length < 3) continue;

    ctx.beginPath();
    tracePoly(ctx, poly);
    for (const cid of state.arrangement.childrenOf.get(loop.id) || []) {
      const cSign = state.arrangement.windingSign.get(cid);
      if (cSign === -1) {
        const cPoly = state.arrangement.loopPolygons.get(cid);
        if (cPoly) tracePoly(ctx, cPoly);
      }
    }

    ctx.fillStyle = loop.fillColor || 'rgba(56, 189, 248, 0.08)';
    ctx.fill('nonzero');

    ctx.save();
    ctx.clip('nonzero');

    const isNyquistProxy = state.arrangement.nyquistProxyLoops?.has(loop.id) ?? false;
    if (!isNyquistProxy) {
      // v4.1 Liquid Smooth-Min SDF Union OR Cross-Topology SDF Morph inside loop
      if ((loop.blendRadius ?? 0) > 0 || loop.morphAlpha !== undefined) {
        renderLiquidSdfInsideLoop(ctx, loop, state);
      }

      // Binary Primitive #1: TensorBuffer<D, C> rendering
      if (loop.tensor) {
        renderTensorBuffer(ctx, loop, state);
      }

      // Binary Primitive #2: WastFn chip readout (skip centered overlay inside curveSkinning so character stays clear)
      if (loop.wastFn && !loop.curveSkinning) {
        renderWastChip(ctx, loop, state, cam.zoom);
      }

      // Seed 9: SDF Capsule gravitational aura behind character strokes
      if (loop.curveSkinning) {
        renderCurveSkinningAura(ctx, loop, state);
      }

      // v4.3 Curved Force Streamline directional field chevrons
      if (loop.forceGuideStrokeId) {
        renderForceStreamlineOverlay(ctx, loop, state);
      }
    }

    ctx.restore();
  }

  // 2. Render Double-Buffer Translucent Afterimage Trajectory gamma_{t-dt} (Contravariant Slingshot target)
  for (const s of state.strokes) {
    if (!s.dynamic || s.nodes.length < 2) continue;
    const currPts = sampleSpline(s, 28, false);
    const prevPts = sampleSpline(s, 28, true);
    let maxShift = 0;
    for (let i = 0; i < currPts.length; i++) {
      maxShift = Math.max(
        maxShift,
        Math.hypot(currPts[i].x - prevPts[i].x, currPts[i].y - prevPts[i].y)
      );
    }
    // Always draw subtle dashed afterimage silhouette for interactive slingshot clarity
    ctx.save();
    ctx.strokeStyle = withAlpha(s.color, maxShift > 0.35 ? 0.38 : 0.18);
    ctx.lineWidth = Math.max(2, s.nodes[0].r * 1.4);
    ctx.setLineDash([4 / Math.max(0.5, cam.zoom), 4 / Math.max(0.5, cam.zoom)]);
    ctx.lineCap = 'round';
    ctx.beginPath();
    prevPts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();
    ctx.restore();

    if (maxShift > 0.5) {
      for (let step = 2; step >= 1; step--) {
        ctx.strokeStyle = withAlpha(s.color, 0.09 * (3 - step));
        ctx.lineWidth = Math.max(1.8, s.nodes[0].r * 1.2);
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (let i = 0; i < currPts.length; i++) {
          const tx = currPts[i].x + (prevPts[i].x - currPts[i].x) * step * 1.7;
          const ty = currPts[i].y + (prevPts[i].y - currPts[i].y) * step * 1.7;
          if (i === 0) ctx.moveTo(tx, ty);
          else ctx.lineTo(tx, ty);
        }
        ctx.stroke();
      }
    }
  }

  // Build Jordan-loop membrane clipping map for RFC-004 interior facial features
  const clipContourByStrokeId = new Map<string, string>();
  for (const loop of sortedLoops) {
    const b = loop.manifoldBundle;
    if (!b?.contourStrokeId) continue;
    for (const snap of b.restStrokes) {
      if (snap.clipToContour) {
        clipContourByStrokeId.set(snap.id, b.contourStrokeId);
      }
    }
  }

  // 3. Render Ribbon Capsule Strokes sorted by partial order createdOrder (skip sub-pixel Nyquist proxy children)
  const nyquistProxies = state.arrangement.nyquistProxyLoops;
  const sortedStrokes = [...state.strokes].sort((a, b) => a.createdOrder - b.createdOrder);
  for (const s of sortedStrokes) {
    if (nyquistProxies && nyquistProxies.size > 0) {
      const parents = state.arrangement.containedBy.get(s.id);
      if (parents?.some((pid) => nyquistProxies.has(pid))) {
        continue;
      }
    }
    const maxR = s.nodes.reduce((acc, n) => Math.max(acc, n.r), 0);
    if (maxR <= 0.08) continue;
    const isForbidden = state.arrangement.forbiddenCrossWires.has(s.id);
    const clipContourId = clipContourByStrokeId.get(s.id);
    const clipPoly = clipContourId ? state.arrangement.loopPolygons.get(clipContourId) : undefined;
    if (clipPoly && clipPoly.length >= 3) {
      ctx.save();
      ctx.beginPath();
      tracePoly(ctx, clipPoly);
      ctx.clip('nonzero');
      renderRibbonStroke(ctx, s, s.id === selectedId, isForbidden);
      ctx.restore();
    } else {
      renderRibbonStroke(ctx, s, s.id === selectedId, isForbidden);
    }
    if (s.isRewriteRuleWire) {
      const mid = evalSplinePoint(s, 0.5).pos;
      ctx.save();
      ctx.fillStyle = '#0c111b';
      ctx.fillRect(mid.x - 18, mid.y - 9, 36, 18);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(mid.x - 18, mid.y - 9, 36, 18);
      ctx.fillStyle = '#fde68a';
      ctx.font = '600 10px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('L⇒R', mid.x, mid.y + 0.5);
      ctx.restore();
    }
  }

  // 4. Render Prototype Delta DAG links
  if (showHypergraph) {
    for (const s of state.strokes) {
      if (!s.protoId) continue;
      const proto = state.strokes.find((p) => p.id === s.protoId);
      if (!proto) continue;
      const a = evalSplinePoint(proto, 0.5).pos;
      const b = evalSplinePoint(s, 0.5).pos;
      ctx.save();
      ctx.strokeStyle = 'rgba(167, 139, 250, 0.45)';
      ctx.lineWidth = 1.4 / Math.max(0.5, cam.zoom);
      ctx.setLineDash([6 / cam.zoom, 4 / cam.zoom]);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo((a.x + b.x) * 0.5, Math.min(a.y, b.y) - 36, b.x, b.y);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 5. Render Attachment Ports & Membrane Portal Pins (u*)
  for (const att of state.arrangement.attachments) {
    const bad = state.arrangement.forbiddenCrossWires.has(att.wireId);
    ctx.fillStyle = bad ? '#ef4444' : '#38bdf8';
    ctx.beginPath();
    ctx.arc(att.point.x, att.point.y, 4.0, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const pin of state.arrangement.portalPins) {
    ctx.save();
    ctx.fillStyle = '#0c111b';
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(pin.point.x, pin.point.y, 6.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#34d399';
    ctx.beginPath();
    ctx.arc(pin.point.x, pin.point.y, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 5b. Render v4.2 Base Space B^D Spherical Compass & Seed 9 Curve Skinning HUD
  for (const loop of sortedLoops) {
    if (loop.manifoldBundle) {
      renderManifoldCompass(ctx, loop, state);
    }
    if (loop.curveSkinning) {
      renderCurveSkinningHud(ctx, loop, state);
    }
  }

  // 6. Sandbox pending membrane badges
  for (const [loopId, queue] of state.sandboxPending.entries()) {
    if (queue.length === 0) continue;
    const box = state.arrangement.loopBBoxes.get(loopId);
    if (!box) continue;
    const portX = (box.minX + box.maxX) * 0.5;
    const portY = box.maxY;
    const pulse = 1 + 0.16 * Math.sin(state.time * 8);

    ctx.save();
    ctx.fillStyle = 'rgba(245, 158, 11, 0.25)';
    ctx.beginPath();
    ctx.arc(portX, portY, 16 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(portX, portY, 6.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef3c7';
    ctx.font = '600 10.5px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`Sandbox (${queue.length}) · Tap to Approve`, portX, portY + 20);
    ctx.restore();
  }

  // 7. Effect Monoid Pulses
  for (const eff of state.recentEffects) {
    const src = state.strokes.find((s) => s.id === eff.sourceId);
    if (!src) continue;
    const c = evalSplinePoint(src, 0.5).pos;
    const rad = 14 + eff.age * 46;
    const alpha = clamp(1 - eff.age / 1.2, 0, 1) * 0.55;
    ctx.strokeStyle =
      eff.kind === 'sound'
        ? `rgba(167, 139, 250, ${alpha})`
        : `rgba(52, 211, 153, ${alpha})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(c.x, c.y, rad, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 8. Ghost Strokes (Collapse)
  for (const g of state.ghosts) {
    renderGhostStroke(ctx, g, cam.zoom);
  }

  // 9. Loop Labels & Knots
  for (const s of state.strokes) {
    const isLoop = state.arrangement.loops.has(s.id);
    if (isLoop && s.label) {
      const box = state.arrangement.loopBBoxes.get(s.id);
      if (box) {
        const keff = state.arrangement.effectiveStiffness.get(s.id) ?? s.stiffness;
        const lockedTag = keff > 0.92 && s.stiffness < 0.8 ? ' [Solidified]' : '';
        const blendTag = (s.blendRadius ?? 0) > 0 ? ` · smin=${Math.round(s.blendRadius!)}` : '';
        ctx.fillStyle = 'rgba(226, 232, 240, 0.84)';
        ctx.font = '500 11px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(`${s.label}${blendTag}${lockedTag}`, box.minX + 8, box.minY - 8);
      }
    }
    if (showHypergraph || s.id === selectedId) {
      const maxR = s.nodes.reduce((acc, n) => Math.max(acc, n.r), 0);
      const keff = state.arrangement.effectiveStiffness.get(s.id) ?? s.stiffness;
      if (maxR > 0.08 && (keff < 0.96 || s.id === selectedId)) {
        for (const n of s.nodes) {
          ctx.fillStyle = n.pinned ? '#f59e0b' : s.id === selectedId ? '#34d399' : '#94a3b8';
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.pinned ? 4.2 : 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  // 10. Gesture Preview
  if (preview && preview.points.length > 0) {
    ctx.save();
    if (preview.kind === 'splice') {
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2.6 / cam.zoom;
      ctx.beginPath();
      preview.points.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();
    } else if (preview.kind === 'inject') {
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      preview.points.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();
    } else if (preview.kind === 'morph-afterimage' && preview.anchor) {
      const end = preview.points[preview.points.length - 1];
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.2 / cam.zoom;
      ctx.setLineDash([4 / cam.zoom, 3 / cam.zoom]);
      ctx.beginPath();
      ctx.moveTo(preview.anchor.x, preview.anchor.y);
      ctx.lineTo(end.x, end.y);
      ctx.stroke();
    } else if (preview.kind === 'fork' && preview.anchor) {
      ctx.strokeStyle = '#a78bfa';
      ctx.lineWidth = 2 / cam.zoom;
      ctx.beginPath();
      ctx.arc(
        preview.anchor.x,
        preview.anchor.y,
        (22 + (preview.holdProgress ?? 0) * 14) / cam.zoom,
        0,
        Math.PI * 2 * clamp(preview.holdProgress ?? 1, 0, 1)
      );
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Evaluates v4.1 Smooth-Min Liquid Boolean Fusion & Cross-Topology SDF Field Interpolation
 * inside a loop's bounding box using an offscreen SDF field grid.
 */
function renderLiquidSdfInsideLoop(
  ctx: CanvasRenderingContext2D,
  loop: Stroke,
  state: WorldState
): void {
  const box = state.arrangement.loopBBoxes.get(loop.id);
  if (!box) return;
  const childIds = state.arrangement.childrenOf.get(loop.id) || [];
  let children = childIds
    .map((id) => state.strokes.find((s) => s.id === id)!)
    .filter((c) => Boolean(c) && c.nodes.length >= 2);
  if (loop.manifoldBundle?.mode === 'cyclic-orbit') {
    const front = children.find((c) => c.id.endsWith('_sdf_front'));
    const back = children.find((c) => c.id.endsWith('_sdf_back'));
    if (!front || !back) return;
    children = [front, back];
  } else if (loop.manifoldBundle) {
    return;
  }
  if (children.length < 2) return;

  const bw = Math.max(20, box.maxX - box.minX);
  const bh = Math.max(20, box.maxY - box.minY);
  const gw = 72;
  const gh = Math.max(36, Math.round((bh / bw) * gw));
  const off = ensureScratch(gw, gh);
  if (!off || !scratchCanvas) return;

  const img = off.createImageData(gw, gh);
  const data = img.data;
  const kb = loop.blendRadius ?? 0;
  const isMorphMode = loop.morphAlpha !== undefined;
  const morphAlpha = loop.morphAlpha ?? 0.5;

  // Precompute sampled segments/polygons for fast evaluation
  const childPolys = children.map((c) => ({
    stroke: c,
    isLoop: state.arrangement.loops.has(c.id),
    poly: state.arrangement.loopPolygons.get(c.id),
    rgb: parseHexRgb(c.color),
  }));

  for (let py = 0; py < gh; py++) {
    const wy = box.minY + ((py + 0.5) / gh) * bh;
    for (let px = 0; px < gw; px++) {
      const wx = box.minX + ((px + 0.5) / gw) * bw;
      const pt = { x: wx, y: wy };

      let dAcc = 1e6;
      let rAcc = 56;
      let gAcc = 189;
      let bAcc = 248;

      if (isMorphMode && childPolys.length >= 2) {
        const a = childPolys[0];
        const b = childPolys[1];
        const dA =
          a.isLoop && a.poly
            ? evalLoopSignedDistance(a.poly, a.stroke, pt)
            : evalCapsuleSDF(a.stroke, pt).dist;
        const dB =
          b.isLoop && b.poly
            ? evalLoopSignedDistance(b.poly, b.stroke, pt)
            : evalCapsuleSDF(b.stroke, pt).dist;
        dAcc = lerp(dA, dB, morphAlpha);
        rAcc = lerp(a.rgb[0], b.rgb[0], morphAlpha);
        gAcc = lerp(a.rgb[1], b.rgb[1], morphAlpha);
        bAcc = lerp(a.rgb[2], b.rgb[2], morphAlpha);
      } else {
        for (let i = 0; i < childPolys.length; i++) {
          const item = childPolys[i];
          const d =
            item.isLoop && item.poly
              ? evalLoopSignedDistance(item.poly, item.stroke, pt)
              : evalCapsuleSDF(item.stroke, pt).dist;
          if (i === 0) {
            dAcc = d;
            [rAcc, gAcc, bAcc] = item.rgb;
          } else {
            const res = evalSmoothMin(dAcc, d, kb);
            dAcc = res.d;
            rAcc = lerp(rAcc, item.rgb[0], res.blendFactor);
            gAcc = lerp(gAcc, item.rgb[1], res.blendFactor);
            bAcc = lerp(bAcc, item.rgb[2], res.blendFactor);
          }
        }
      }

      if (dAcc <= 2.2) {
        const idx = (py * gw + px) * 4;
        const aa = clamp(1 - dAcc / 2.2, 0, 1);
        data[idx] = Math.round(rAcc);
        data[idx + 1] = Math.round(gAcc);
        data[idx + 2] = Math.round(bAcc);
        data[idx + 3] = Math.round(aa * 205);
      }
    }
  }

  off.putImageData(img, 0, 0);
  ctx.drawImage(scratchCanvas, box.minX, box.minY, bw, bh);
}

/**
 * Renders Binary Primitive #1: TensorBuffer<D, C> (audio-pcm, font-bytes, image-rgba w/ RBF inverse map, video-vol).
 */
function renderTensorBuffer(
  ctx: CanvasRenderingContext2D,
  loop: Stroke,
  state: WorldState
): void {
  const t = loop.tensor;
  const box = state.arrangement.loopBBoxes.get(loop.id);
  if (!t || !box) return;
  const cx = (box.minX + box.maxX) * 0.5;
  const cy = (box.minY + box.maxY) * 0.5;
  const bw = box.maxX - box.minX;
  const bh = box.maxY - box.minY;

  if (t.role === 'font-bytes' && t.fontShaper) {
    if (t.fontShaper.expanded) {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.font = '500 10px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('Glyphs Expanded -> Quadratic Bezier Loops', cx, box.maxY - 12);
      return;
    }
    const wght = t.fontShaper.wght;
    const slnt = t.fontShaper.slnt;
    const baseStroke = t.fontShaper.baselineStrokeId
      ? state.strokes.find((s) => s.id === t.fontShaper!.baselineStrokeId)
      : undefined;
    const topStroke = t.fontShaper.toplineStrokeId
      ? state.strokes.find((s) => s.id === t.fontShaper!.toplineStrokeId)
      : undefined;

    if (baseStroke && baseStroke.nodes.length >= 2) {
      const chars = Array.from(t.fontShaper.text);
      const count = Math.max(1, chars.length);
      for (let i = 0; i < chars.length; i++) {
        const u = clamp((i + 0.5) / count, 0.06, 0.94);
        const basePt = evalSplinePoint(baseStroke, u).pos;
        const p0 = evalSplinePoint(baseStroke, Math.max(0, u - 0.025)).pos;
        const p1 = evalSplinePoint(baseStroke, Math.min(1, u + 0.025)).pos;
        const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x);
        const tx = Math.cos(ang);
        const ty = Math.sin(ang);
        const nx = ty;
        const ny = -tx;

        let scaleY = 1;
        if (topStroke && topStroke.nodes.length >= 2) {
          const topPt = evalSplinePoint(topStroke, u).pos;
          const span = Math.hypot(topPt.x - basePt.x, topPt.y - basePt.y);
          scaleY = clamp(span / Math.max(12, t.fontShaper.fontSize * 1.15), 0.42, 2.25);

          ctx.strokeStyle = 'rgba(125, 211, 252, 0.2)';
          ctx.lineWidth = 1;
          ctx.setLineDash([2, 3]);
          ctx.beginPath();
          ctx.moveTo(basePt.x, basePt.y);
          ctx.lineTo(topPt.x, topPt.y);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        const ch = chars[i];
        if (ch.trim().length === 0) continue;
        const lift = t.fontShaper.fontSize * 0.42 * scaleY;
        ctx.save();
        ctx.translate(basePt.x + nx * lift, basePt.y + ny * lift);
        ctx.rotate(ang);
        ctx.scale(1, scaleY);
        if (Math.abs(slnt) > 0.1) {
          ctx.transform(1, 0, Math.tan((slnt * Math.PI) / 180), 1, 0, 0);
        }
        ctx.fillStyle = '#f8fafc';
        ctx.font = `${wght} ${t.fontShaper.fontSize}px "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ch, 0, 0);
        ctx.restore();
      }

      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 9.5px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        `Tensor<1,u8> · Curved Flow${topStroke ? ' + Topline' : ''} · wght ${wght}`,
        cx,
        box.maxY - 10
      );
    } else {
      ctx.save();
      ctx.translate(cx, cy - 4);
      if (Math.abs(slnt) > 0.1) {
        ctx.transform(1, 0, Math.tan((slnt * Math.PI) / 180), 1, 0, 0);
      }
      ctx.fillStyle = '#f1f5f9';
      ctx.font = `${wght} ${t.fontShaper.fontSize}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(t.fontShaper.text, 0, 0);
      ctx.restore();

      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 10px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`Tensor<1,u8> · wght ${wght} · OpenType MSDF`, cx, box.maxY - 12);
    }
  } else if (t.role === 'image-rgba' && t.imageSpec) {
    // Singularity-free RBF Inverse Diffeomorphism Image Sampling
    const gw = 44;
    const gh = Math.max(28, Math.round((bh / bw) * gw));
    const off = ensureScratch(gw, gh);
    if (!off || !scratchCanvas) return;
    const img = off.createImageData(gw, gh);
    const data = img.data;
    const cellSize = 24;

    for (let py = 0; py < gh; py++) {
      const wy = box.minY + ((py + 0.5) / gh) * bh;
      for (let px = 0; px < gw; px++) {
        const wx = box.minX + ((px + 0.5) / gw) * bw;
        const src = evalRbfInverseChain({ x: wx, y: wy }, loop.rbfWarps);
        const cxCell = Math.floor((src.x - box.minX) / cellSize);
        const cyCell = Math.floor((src.y - box.minY) / cellSize);
        const even = (((cxCell + cyCell) % 2) + 2) % 2 === 0;
        const ring = Math.hypot(src.x - cx, src.y - cy) < Math.min(bw, bh) * 0.24;
        const idx = (py * gw + px) * 4;
        if (ring) {
          data[idx] = 56;
          data[idx + 1] = 189;
          data[idx + 2] = 248;
          data[idx + 3] = 185;
        } else if (even) {
          data[idx] = 244;
          data[idx + 1] = 114;
          data[idx + 2] = 182;
          data[idx + 3] = 135;
        } else {
          data[idx] = 167;
          data[idx + 1] = 139;
          data[idx + 2] = 250;
          data[idx + 3] = 85;
        }
      }
    }
    off.putImageData(img, 0, 0);
    ctx.drawImage(scratchCanvas, box.minX, box.minY, bw, bh);
  } else if (t.role === 'audio-pcm' && t.samples) {
    const samples = t.samples;
    const barW = (bw - 36) / samples.length;
    ctx.fillStyle = 'rgba(167, 139, 250, 0.48)';
    samples.forEach((amp, idx) => {
      const h = Math.abs(amp) * (bh * 0.45);
      const x = box.minX + 18 + idx * barW;
      ctx.fillRect(x, cy - h * 0.5, Math.max(2, barW - 2), h);
    });
    const nx = box.minX + 18 + (t.cursorU ?? 0) * (bw - 36);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(nx, box.minY + 14);
    ctx.lineTo(nx, box.maxY - 14);
    ctx.stroke();

    const audioGuide = t.audioGuideStrokeId
      ? state.strokes.find((s) => s.id === t.audioGuideStrokeId)
      : undefined;
    if (audioGuide && audioGuide.nodes.length >= 2) {
      const curU = t.cursorU ?? 0;
      const gp = evalSplinePoint(audioGuide, curU);
      const env = evalAudioGuideEnvelope(loop, audioGuide, curU, cy);
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.arc(gp.pos.x, gp.pos.y, Math.max(4.5, gp.r * 0.65), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ddd6fe';
      ctx.font = '500 9.5px "IBM Plex Mono", monospace';
      ctx.textAlign = 'right';
      ctx.fillText(
        `f=${env.freq.toFixed(0)}Hz · amp=${Math.round((env.gain / 0.14) * 100)}%`,
        box.maxX - 12,
        box.minY + 18
      );
    }
  } else if (t.role === 'video-vol' && t.videoSpec) {
    const activeFrame = Math.floor(t.videoSpec.phase);
    const cols = 6;
    const cellW = (bw - 28) / cols;
    for (let i = 0; i < cols; i++) {
      const active = i === activeFrame % cols;
      ctx.fillStyle = active ? 'rgba(96, 165, 250, 0.42)' : 'rgba(51, 65, 85, 0.4)';
      ctx.fillRect(box.minX + 14 + i * cellW, cy - 12, cellW - 4, 24);
    }
    ctx.fillStyle = '#dbeafe';
    ctx.font = '600 10px "IBM Plex Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`F${activeFrame + 1}/${t.videoSpec.frameCount}`, box.maxX - 12, cy + 4);
  }
}

function renderForceStreamlineOverlay(
  ctx: CanvasRenderingContext2D,
  loop: Stroke,
  state: WorldState
): void {
  const guide = loop.forceGuideStrokeId
    ? state.strokes.find((s) => s.id === loop.forceGuideStrokeId)
    : undefined;
  const box = state.arrangement.loopBBoxes.get(loop.id);
  if (!guide || !box || guide.nodes.length < 2) return;

  const L = arcLength(guide);
  ctx.save();
  if (L >= 14) {
    const chevrons = [0.2, 0.45, 0.7, 0.92];
    ctx.strokeStyle = 'rgba(110, 231, 183, 0.78)';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    for (const u of chevrons) {
      const pt = evalSplinePoint(guide, u).pos;
      const p0 = evalSplinePoint(guide, Math.max(0, u - 0.03)).pos;
      const p1 = evalSplinePoint(guide, Math.min(1, u + 0.03)).pos;
      const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x);
      ctx.beginPath();
      ctx.moveTo(pt.x - Math.cos(ang - 0.55) * 8, pt.y - Math.sin(ang - 0.55) * 8);
      ctx.lineTo(pt.x, pt.y);
      ctx.lineTo(pt.x - Math.cos(ang + 0.55) * 8, pt.y - Math.sin(ang + 0.55) * 8);
      ctx.stroke();
    }
  }
  ctx.fillStyle = L < 14 ? '#fde68a' : '#6ee7b7';
  ctx.font = '500 9.5px "IBM Plex Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText(
    L < 14 ? `Zero-G (L=${L.toFixed(0)}px < 14)` : `Streamline Field · L=${L.toFixed(0)}px`,
    box.maxX - 12,
    box.maxY - 10
  );
  ctx.restore();
}

/**
 * Renders Binary Primitive #2: WastFn Chip (collapses to lambda chip when zoomed out).
 */
function renderWastChip(
  ctx: CanvasRenderingContext2D,
  loop: Stroke,
  state: WorldState,
  zoom: number
): void {
  const fn = loop.wastFn;
  const box = state.arrangement.loopBBoxes.get(loop.id);
  if (!fn || !box) return;
  const cx = (box.minX + box.maxX) * 0.5;
  const cy = (box.minY + box.maxY) * 0.5;
  const screenSpan = Math.max(box.maxX - box.minX, box.maxY - box.minY) * zoom;

  if (fn.pulseFlash > 0.05) {
    ctx.fillStyle = `rgba(52, 211, 153, ${fn.pulseFlash * 0.28})`;
    ctx.fillRect(box.minX, box.minY, box.maxX - box.minX, box.maxY - box.minY);
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (screenSpan < 96) {
    ctx.fillStyle = '#a7f3d0';
    ctx.font = '600 11px "IBM Plex Mono", monospace';
    ctx.fillText(`λ ${fn.title}`, cx, cy);
  } else {
    ctx.fillStyle = '#6ee7b7';
    ctx.font = '600 11px "IBM Plex Mono", monospace';
    ctx.fillText(`${fn.title} => ${fn.lastValue.toFixed(1)}`, cx, cy - 10);
    ctx.fillStyle = fn.lastError ? '#fca5a5' : 'rgba(226, 232, 240, 0.78)';
    ctx.font = '400 9.5px "IBM Plex Mono", monospace';
    const snippet = fn.source.length > 34 ? fn.source.slice(0, 32) + '…' : fn.source;
    ctx.fillText(fn.lastError || snippet, cx, cy + 10);
  }
}

function drawCompassDisk(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  u: number,
  v: number,
  prevU: number,
  prevV: number,
  accent: string,
  title: string
): void {
  ctx.fillStyle = 'rgba(12, 17, 27, 0.88)';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Cross geodesic latitude/longitude arcs
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx - r, cy);
  ctx.lineTo(cx + r, cy);
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx, cy + r);
  ctx.ellipse(cx, cy, r * 0.52, r, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Double-buffered Verlet afterimage cursor ghost gamma_{t-dt}
  const px = cx + prevU * (r - 4);
  const py = cy + prevV * (r - 4);
  const kx = cx + u * (r - 4);
  const ky = cy + v * (r - 4);
  if (Math.hypot(kx - px, ky - py) > 0.4) {
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.35)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(kx, ky);
    ctx.stroke();

    ctx.fillStyle = 'rgba(52, 211, 153, 0.28)';
    ctx.beginPath();
    ctx.arc(px, py, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(52, 211, 153, 0.65)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(kx, ky);
  ctx.stroke();

  ctx.fillStyle = '#34d399';
  ctx.beginPath();
  ctx.arc(kx, ky, 5, 0, Math.PI * 2);
  ctx.fill();

  if (title) {
    ctx.fillStyle = 'rgba(148, 163, 184, 0.78)';
    ctx.font = '500 8.5px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(title, cx, cy - r - 5);
  }
}

function drawPortalPin(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tag: string
): void {
  ctx.fillStyle = '#0c111b';
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(x, y, 3.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.arc(x, y, 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(186, 230, 253, 0.8)';
  ctx.font = '500 8.5px "IBM Plex Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText(tag, x + 6, y + 3);
}

/**
 * Renders RFC-004 Base Space B^D Controllers:
 * 1. SphericalCompassLoop (SO(3) + Verlet cursor + Pin_Out_Yaw / Pin_Out_Pitch / Pin_Param_FoV)
 * 2. CyclicOrbitLoop (S^1 360° anchor ring + Hermite alpha readout)
 * 3. Manifold4DRig (3D x w ring OR Dual-Compass Rotor4D.wast Tesseract controller)
 */
function renderManifoldCompass(
  ctx: CanvasRenderingContext2D,
  loop: Stroke,
  state: WorldState
): void {
  const bundle = loop.manifoldBundle;
  const box = state.arrangement.loopBBoxes.get(loop.id);
  if (!bundle || !box) return;

  const layout = getManifoldWidgetLayout(bundle, box);
  const baseCx = layout.baseCx;
  const cx = layout.compassCenter.x;
  const cy = layout.compassCenter.y;
  const r = layout.compassRadius;

  ctx.save();

  if (bundle.mode === 'cyclic-orbit') {
    // CyclicOrbitLoop (S^1 360° turnaround track)
    ctx.fillStyle = 'rgba(12, 17, 27, 0.88)';
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 4 canonical keyframe anchor ticks: Front(0), Right(90), Back(180), Left(270)
    const anchors = [0, 0.25, 0.5, 0.75];
    for (const a of anchors) {
      const ang = a * Math.PI * 2 - Math.PI * 0.5;
      ctx.strokeStyle = a === 0.5 ? '#a78bfa' : '#38bdf8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * (r - 5), cy + Math.sin(ang) * (r - 5));
      ctx.lineTo(cx + Math.cos(ang) * (r + 3), cy + Math.sin(ang) * (r + 3));
      ctx.stroke();
    }

    const thetaAngle = bundle.wPhase * Math.PI * 2 - Math.PI * 0.5;
    const kx = cx + Math.cos(thetaAngle) * r;
    const ky = cy + Math.sin(thetaAngle) * r;
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(kx, ky);
    ctx.stroke();
    ctx.fillStyle = '#34d399';
    ctx.beginPath();
    ctx.arc(kx, ky, 5, 0, Math.PI * 2);
    ctx.fill();

    const deg = Math.round(bundle.wPhase * 360) % 360;
    const alpha = bundle.cyclicAlpha ?? 0;
    ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
    ctx.font = '500 9.5px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`S¹ θ=${deg}° · SDF α=${alpha.toFixed(2)}`, cx, cy + r + 15);
    ctx.restore();
    return;
  }

  if (bundle.mode === 'volume-squash') {
    const w = bundle.refGeometry?.lastWeights ?? { stretchA: 1, squashB: 1, area: 1 };
    const trackHalf = Math.max(24, r);
    const kx = cx + clamp(bundle.yaw, -1, 1) * trackHalf;
    const ky = cy + clamp(bundle.pitch, -1, 1) * 10;
    ctx.fillStyle = 'rgba(12, 17, 27, 0.88)';
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.65)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(cx, cy, trackHalf, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#34d399';
    ctx.beginPath();
    ctx.arc(kx, ky, 4.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
    ctx.font = '500 9px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      `Area πab=${w.area.toFixed(2)} · a=${w.stretchA.toFixed(2)} b=${w.squashB.toFixed(2)}`,
      baseCx,
      cy + 24
    );
    ctx.restore();
    return;
  }

  if (bundle.mode === 'perspective-vanish') {
    for (const vp of layout.vanishingPoints || []) {
      ctx.fillStyle = 'rgba(12, 17, 27, 0.9)';
      ctx.strokeStyle = vp.color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(vp.worldPos.x, vp.worldPos.y, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = vp.color;
      ctx.beginPath();
      ctx.arc(vp.worldPos.x, vp.worldPos.y, 2.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = vp.color;
      ctx.font = '600 8px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(vp.label, vp.worldPos.x, vp.worldPos.y - 10);
    }

    if (layout.guideWireOrigin && layout.guideWireTip) {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(layout.guideWireOrigin.x, layout.guideWireOrigin.y);
      ctx.lineTo(layout.guideWireOrigin.x + 52, layout.guideWireOrigin.y);
      ctx.stroke();

      ctx.strokeStyle = '#67e8f9';
      ctx.beginPath();
      ctx.moveTo(layout.guideWireOrigin.x, layout.guideWireOrigin.y);
      ctx.lineTo(layout.guideWireTip.x, layout.guideWireTip.y);
      ctx.stroke();

      ctx.fillStyle = '#67e8f9';
      ctx.beginPath();
      ctx.arc(layout.guideWireTip.x, layout.guideWireTip.y, 3.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(165, 243, 252, 0.85)';
      ctx.font = '500 8px "IBM Plex Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText(
        `ray r=${(bundle.guideRadiusScale ?? 1).toFixed(2)}`,
        layout.guideWireOrigin.x + 58,
        layout.guideWireOrigin.y + 3
      );
    }

    ctx.fillStyle = 'rgba(226, 232, 240, 0.8)';
    ctx.font = '500 8.5px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('Drag VP1/VP2 · Hold ray 0.3s to Fork geometry', baseCx, cy + 22);
    ctx.restore();
    return;
  }

  // Primary SphericalCompassLoop OR Deformable Reference Geometry Loop l_M
  if (bundle.refGeometry && layout.refContourWorld && layout.refContourWorld.length >= 3) {
    ctx.fillStyle = 'rgba(12, 17, 27, 0.88)';
    ctx.strokeStyle = bundle.dim === 4 ? 'rgba(167, 139, 250, 0.78)' : 'rgba(56, 189, 248, 0.78)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    tracePoly(ctx, layout.refContourWorld);
    ctx.fill();
    ctx.stroke();

    // Crosshairs anchored at origin (0,0)
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.75, cy);
    ctx.lineTo(cx + r * 0.75, cy);
    ctx.moveTo(cx, cy - r * 0.75);
    ctx.lineTo(cx, cy + r * 0.75);
    ctx.stroke();

    // Deformable perimeter vertex handles (Morph directly on canvas)
    for (const vh of layout.refVertexHandles || []) {
      ctx.fillStyle = 'rgba(125, 211, 252, 0.75)';
      ctx.beginPath();
      ctx.arc(vh.x, vh.y, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Reference anchors & miniature PSD a_fix anchor dots inside l_M
    for (const anc of layout.refAnchors || []) {
      if (anc.kind === 'psd') {
        ctx.fillStyle = anc.color;
        ctx.beginPath();
        ctx.arc(anc.worldPos.x, anc.worldPos.y, 3.0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = anc.color;
        ctx.strokeStyle = '#0c111b';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(anc.worldPos.x, anc.worldPos.y, 3.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Live cursor & Verlet afterimage trail inside l_M
    const kx = cx + bundle.refGeometry.cursor.x;
    const ky = cy + bundle.refGeometry.cursor.y;
    const px = cx + bundle.cursorPrev.x * r;
    const py = cy + bundle.cursorPrev.y * r;
    if (Math.hypot(kx - px, ky - py) > 0.6) {
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.35)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(kx, ky);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.65)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(kx, ky);
    ctx.stroke();

    ctx.fillStyle = '#34d399';
    ctx.beginPath();
    ctx.arc(kx, ky, 4.8, 0, Math.PI * 2);
    ctx.fill();

    // Pin_Profile_Gamma bottom-left wire controlling dome plateau gamma_profile
    if (layout.gammaPinOrigin && layout.gammaPinTip) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(layout.gammaPinOrigin.x, layout.gammaPinOrigin.y);
      ctx.lineTo(layout.gammaPinTip.x, layout.gammaPinTip.y);
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(layout.gammaPinTip.x, layout.gammaPinTip.y, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(186, 230, 253, 0.85)';
      ctx.font = '500 8px "IBM Plex Mono", monospace';
      ctx.textAlign = 'right';
      ctx.fillText(
        `γ=${bundle.refGeometry.profileGamma.toFixed(2)}`,
        layout.gammaPinTip.x - 5,
        layout.gammaPinTip.y + 3
      );
    }
  } else {
    drawCompassDisk(
      ctx,
      cx,
      cy,
      r,
      bundle.yaw,
      bundle.pitch,
      bundle.cursorPrev.x,
      bundle.cursorPrev.y,
      bundle.dim === 4 ? 'rgba(167, 139, 250, 0.65)' : 'rgba(56, 189, 248, 0.6)',
      bundle.mode === 'rotor-4d-tesseract' ? 'xy / zw' : ''
    );
  }

  // Membrane Portal Pins (Pin_Out_Yaw @ 0°, Pin_Out_Pitch @ -90°)
  drawPortalPin(ctx, cx + r, cy, 'yaw');
  drawPortalPin(ctx, cx, cy - r, 'pitch');

  // Pin_Param_FoV bottom arc-length wire controlling eta_persp in [0, 1]
  if (layout.fovPinOrigin && layout.fovPinTip) {
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(layout.fovPinOrigin.x, layout.fovPinOrigin.y);
    ctx.lineTo(layout.fovPinTip.x, layout.fovPinTip.y);
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(layout.fovPinTip.x, layout.fovPinTip.y, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(253, 230, 138, 0.85)';
    ctx.font = '500 8px "IBM Plex Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`η=${bundle.fovPersp.toFixed(2)}`, layout.fovPinTip.x + 5, layout.fovPinTip.y + 3);
  }

  // Exposed guideRadiusScale wire (0.0 hides zero-flag reference lines for clean export)
  if (layout.guideWireOrigin && layout.guideWireTip) {
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(layout.guideWireOrigin.x, layout.guideWireOrigin.y);
    ctx.lineTo(layout.guideWireOrigin.x + 44, layout.guideWireOrigin.y);
    ctx.stroke();

    ctx.strokeStyle = '#22d3ee';
    ctx.beginPath();
    ctx.moveTo(layout.guideWireOrigin.x, layout.guideWireOrigin.y);
    ctx.lineTo(layout.guideWireTip.x, layout.guideWireTip.y);
    ctx.stroke();

    ctx.fillStyle = '#67e8f9';
    ctx.beginPath();
    ctx.arc(layout.guideWireTip.x, layout.guideWireTip.y, 3.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(165, 243, 252, 0.85)';
    ctx.font = '500 8px "IBM Plex Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(
      `guide r=${(bundle.guideRadiusScale ?? 1).toFixed(2)}`,
      layout.guideWireOrigin.x,
      layout.guideWireOrigin.y - 8
    );
  }

  // Exposed xrayAlpha wire (0.0 hides occluded back-face lines cleanly; >0 shows X-ray wireframe)
  if (layout.xrayWireOrigin && layout.xrayWireTip && bundle.xrayAlpha !== undefined) {
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.32)';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(layout.xrayWireOrigin.x, layout.xrayWireOrigin.y);
    ctx.lineTo(layout.xrayWireOrigin.x + 44, layout.xrayWireOrigin.y);
    ctx.stroke();

    ctx.strokeStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(layout.xrayWireOrigin.x, layout.xrayWireOrigin.y);
    ctx.lineTo(layout.xrayWireTip.x, layout.xrayWireTip.y);
    ctx.stroke();

    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(layout.xrayWireTip.x, layout.xrayWireTip.y, 3.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(253, 230, 138, 0.85)';
    ctx.font = '500 8px "IBM Plex Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(
      `xray=${bundle.xrayAlpha.toFixed(2)}`,
      layout.xrayWireOrigin.x,
      layout.xrayWireOrigin.y - 7
    );
  }

  // Mode A: 4D outer phase ring u_w in [0, 1]
  if (bundle.mode === 'manifold-4d') {
    const outerR = r + 9;
    ctx.strokeStyle = 'rgba(167, 139, 250, 0.32)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
    ctx.stroke();

    const wAngle = bundle.wPhase * Math.PI * 2 - Math.PI * 0.5;
    const wx = cx + Math.cos(wAngle) * outerR;
    const wy = cy + Math.sin(wAngle) * outerR;
    ctx.strokeStyle = '#a78bfa';
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, -Math.PI * 0.5, wAngle);
    ctx.stroke();

    ctx.fillStyle = '#c4b5fd';
    ctx.beginPath();
    ctx.arc(wx, wy, 4.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Render ActionSliderBank micro-tracks (RFC-004 v1.1 §2.3)
  if (layout.actionSliders.length > 0) {
    for (const sl of layout.actionSliders) {
      const bx = sl.x0 + clamp(sl.value, 0, 1) * (sl.x1 - sl.x0);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sl.x0, sl.y);
      ctx.lineTo(sl.x1, sl.y);
      ctx.stroke();

      ctx.strokeStyle = sl.color;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(sl.x0, sl.y);
      ctx.lineTo(bx, sl.y);
      ctx.stroke();

      ctx.fillStyle = sl.color;
      ctx.beginPath();
      ctx.arc(bx, sl.y, 4.0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(226, 232, 240, 0.8)';
      ctx.font = '500 8px "IBM Plex Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`${sl.label} ${sl.value.toFixed(1)}`, sl.x0, sl.y - 6);
    }
  }

  // Render RFC-004 v2.0 5-vertex Pentagon SimplexCage (@seed/ref_simplex_cage)
  if (layout.simplexCage && bundle.simplexCage) {
    const cage = layout.simplexCage;
    const scaleRatio = cage.radius / 26;
    ctx.fillStyle = 'rgba(12, 17, 27, 0.82)';
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.6)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    tracePoly(ctx, cage.contourWorld);
    ctx.fill();
    ctx.stroke();

    for (const anc of cage.anchorsWorld) {
      ctx.fillStyle = anc.color;
      ctx.beginPath();
      ctx.arc(anc.worldPos.x, anc.worldPos.y, 2.8 + anc.weight * 2.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(226, 232, 240, 0.82)';
      ctx.font = '500 7px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      const ly = anc.worldPos.y < cage.center.y ? anc.worldPos.y - 6 : anc.worldPos.y + 10;
      ctx.fillText(anc.label, anc.worldPos.x, ly);
    }

    const ckx = cage.center.x + bundle.simplexCage.cursor.x * scaleRatio;
    const cky = cage.center.y + bundle.simplexCage.cursor.y * scaleRatio;
    ctx.fillStyle = '#f472b6';
    ctx.beginPath();
    ctx.arc(ckx, cky, 4.2, 0, Math.PI * 2);
    ctx.fill();

    const wSum = cage.anchorsWorld.reduce((acc, a) => acc + a.weight, 0);
    ctx.fillStyle = 'rgba(167, 243, 208, 0.82)';
    ctx.font = '500 7.5px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`Σw=${wSum.toFixed(2)}`, cage.center.x, cage.center.y + cage.radius + 17);
  }

  // Fallback legacy 2D SimplexPad triangle
  if (layout.simplexPad && bundle.barycentricPad) {
    const pad = layout.simplexPad;
    const [v0, v1, v2] = pad.vertices;
    ctx.fillStyle = 'rgba(12, 17, 27, 0.82)';
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(v0.x, v0.y);
    ctx.lineTo(v1.x, v1.y);
    ctx.lineTo(v2.x, v2.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const w = bundle.barycentricPad.weights;
    const kx = w[0] * v0.x + w[1] * v1.x + w[2] * v2.x;
    const ky = w[0] * v0.y + w[1] * v1.y + w[2] * v2.y;
    ctx.fillStyle = '#f472b6';
    ctx.beginPath();
    ctx.arc(kx, ky, 4.2, 0, Math.PI * 2);
    ctx.fill();

    const labels = bundle.barycentricPad.labels;
    ctx.fillStyle = 'rgba(186, 230, 253, 0.82)';
    ctx.font = '500 7.5px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(labels[0], v0.x, v0.y - 5);
    ctx.textAlign = 'left';
    ctx.fillText(labels[1], v1.x - 10, v1.y + 9);
    ctx.textAlign = 'right';
    ctx.fillText(labels[2], v2.x + 12, v2.y + 9);
  }

  // Mode B: Secondary Rotor4D Compass (theta_xz, theta_yw)
  if (bundle.mode === 'rotor-4d-tesseract' && layout.compass2Center) {
    const cx2 = layout.compass2Center.x;
    const cy2 = layout.compass2Center.y;
    drawCompassDisk(
      ctx,
      cx2,
      cy2,
      r,
      bundle.yaw2 ?? 0,
      bundle.pitch2 ?? 0,
      bundle.yaw2 ?? 0,
      bundle.pitch2 ?? 0,
      'rgba(52, 211, 153, 0.6)',
      'xz / yw'
    );
  }

  ctx.fillStyle = 'rgba(226, 232, 240, 0.82)';
  ctx.font = '500 9px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  const readoutY = cy + r + (bundle.mode === 'manifold-4d' ? 26 : 23);
  const psdTag = bundle.psdAnchors?.length ? ` · PSD=${bundle.psdAnchors.length}` : '';
  const cowCount = bundle.cowStyleDeltas ? Object.keys(bundle.cowStyleDeltas).length : 0;
  const cowTag = cowCount > 0 ? ` · CoWΔ=${cowCount}` : '';
  const gammaTag = bundle.refGeometry ? ` · γ=${bundle.refGeometry.profileGamma.toFixed(2)}` : '';
  const label =
    bundle.mode === 'rotor-4d-tesseract'
      ? `Rotor4D xy=${bundle.yaw.toFixed(2)} zw=${bundle.pitch.toFixed(2)} xz=${(bundle.yaw2 ?? 0).toFixed(2)}`
      : bundle.mode === 'mesh-lineart'
      ? `Mesh3D(${bundle.refGeometry?.preset ?? 'so3'}) u=${bundle.yaw.toFixed(2)} v=${bundle.pitch.toFixed(2)}${gammaTag}${cowTag}`
      : bundle.dim === 4
      ? `SO(4) u=${bundle.yaw.toFixed(2)} v=${bundle.pitch.toFixed(2)} w=${bundle.wPhase.toFixed(2)}${gammaTag}`
      : `Ref(${bundle.refGeometry?.preset ?? 'so3'}) u=${bundle.yaw.toFixed(2)} v=${bundle.pitch.toFixed(2)}${gammaTag}${psdTag}${cowTag}`;
  ctx.fillText(label, baseCx, readoutY);
  ctx.restore();
}

function renderCurveSkinningAura(
  ctx: CanvasRenderingContext2D,
  loop: Stroke,
  state: WorldState
): void {
  const rig = loop.curveSkinning;
  const box = state.arrangement.loopBBoxes.get(loop.id);
  if (!rig || !box) return;
  const smooth = clamp(rig.jointSmoothness, 0.2, 1.8);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const boneSpec of rig.bones) {
    const liveBone = state.strokes.find((s) => s.id === boneSpec.id);
    if (!liveBone || liveBone.nodes.length < 2) continue;
    const pts = liveBone.nodes.map((n) => ({ x: n.x, y: n.y, r: n.r, w: n.w }));
    const steps = 14;
    for (let i = 0; i < steps; i++) {
      const u0 = i / steps;
      const u1 = (i + 1) / steps;
      const f0 = evalBoneCurveFrame(pts, u0);
      const f1 = evalBoneCurveFrame(pts, u1);
      const rAvg = (f0.r + f1.r) * 0.5;
      const rEff = Math.max(18, rig.baseFalloff * smooth + rAvg * 2.8);

      // Outer SDF influence falloff capsule (translucent amber aura)
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.055)';
      ctx.lineWidth = rEff * 2;
      ctx.beginPath();
      ctx.moveTo(f0.pos.x, f0.pos.y);
      ctx.lineTo(f1.pos.x, f1.pos.y);
      ctx.stroke();

      // Inner solid bone core r_b(u) envelope
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.16)';
      ctx.lineWidth = Math.max(6, rAvg * 2);
      ctx.beginPath();
      ctx.moveTo(f0.pos.x, f0.pos.y);
      ctx.lineTo(f1.pos.x, f1.pos.y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function renderCurveSkinningHud(
  ctx: CanvasRenderingContext2D,
  loop: Stroke,
  state: WorldState
): void {
  const rig = loop.curveSkinning;
  const box = state.arrangement.loopBBoxes.get(loop.id);
  if (!rig || !box) return;
  const layout = getCurveSkinningLayout(rig, box);

  ctx.save();

  // Draggable bone radius halos & root pin markers
  for (const boneSpec of rig.bones) {
    const liveBone = state.strokes.find((s) => s.id === boneSpec.id);
    if (!liveBone) continue;
    liveBone.nodes.forEach((n, idx) => {
      const haloR = Math.max(8, n.r + 4);
      ctx.strokeStyle = n.pinned
        ? 'rgba(245, 158, 11, 0.72)'
        : idx === liveBone.nodes.length - 1
        ? 'rgba(52, 211, 153, 0.82)'
        : 'rgba(251, 191, 36, 0.55)';
      ctx.lineWidth = 1.3;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.arc(n.x, n.y, haloR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = n.pinned ? '#f59e0b' : idx === liveBone.nodes.length - 1 ? '#34d399' : '#fbbf24';
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.pinned ? 3.5 : 2.7, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // Left wall "G₀ Skin" & right wall "S_bone" portal pins
  drawPortalPin(ctx, layout.skinPin.x, layout.skinPin.y, 'G₀ Skin');
  drawPortalPin(ctx, layout.bonePin.x, layout.bonePin.y, 'S_bone');

  // Exposed belly wire s_smooth in [0.2, 1.5]
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(layout.smoothWireOrigin.x, layout.smoothWireOrigin.y);
  ctx.lineTo(layout.smoothWireEnd.x, layout.smoothWireEnd.y);
  ctx.stroke();

  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(layout.smoothWireOrigin.x, layout.smoothWireOrigin.y);
  ctx.lineTo(layout.smoothWireTip.x, layout.smoothWireTip.y);
  ctx.stroke();

  ctx.fillStyle = '#fde68a';
  ctx.beginPath();
  ctx.arc(layout.smoothWireTip.x, layout.smoothWireTip.y, 4.4, 0, Math.PI * 2);
  ctx.fill();

  const cowCount = rig.cowStyleDeltas ? Object.keys(rig.cowStyleDeltas).length : 0;
  ctx.fillStyle = 'rgba(253, 230, 138, 0.9)';
  ctx.font = '500 9px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(
    `s_smooth=${rig.jointSmoothness.toFixed(2)} · Bones=${rig.bones.length} · Skin=${rig.restStrokes.length}${cowCount > 0 ? ` · CoWΔ=${cowCount}` : ''}`,
    layout.center.x,
    layout.smoothWireOrigin.y + 16
  );

  ctx.restore();
}

function tracePoly(ctx: CanvasRenderingContext2D, pts: Vec2[]): void {
  if (pts.length === 0) return;
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].x, pts[i].y);
  }
  ctx.closePath();
}

function renderRibbonStroke(
  ctx: CanvasRenderingContext2D,
  s: Stroke,
  selected: boolean,
  isForbidden: boolean
): void {
  const samples = sampleSpline(s, 40);
  if (samples.length < 2) return;

  if (selected) {
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.35)';
    ctx.lineWidth = samples[0].r * 2 + 8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    samples.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();
  }

  const baseColor = isForbidden ? '#ef4444' : s.color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (isForbidden) ctx.setLineDash([6, 4]);
  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i];
    const b = samples[i + 1];
    const width = a.r + b.r;
    if (width <= 0.08) continue;
    ctx.strokeStyle = !isForbidden && width < 0.85 ? withAlpha(baseColor, 0.42) : baseColor;
    ctx.lineWidth = Math.max(0.55, width);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  if (isForbidden) ctx.setLineDash([]);
}

function renderGhostStroke(
  ctx: CanvasRenderingContext2D,
  g: GhostStroke,
  zoom: number
): void {
  const pts = sampleSpline(
    {
      id: g.id,
      createdOrder: 0,
      nodes: g.nodes,
      stiffness: g.stiffness,
      color: g.color,
      dynamic: false,
    },
    32
  );
  if (pts.length < 2) return;
  ctx.save();
  ctx.strokeStyle = withAlpha(g.color, 0.65);
  ctx.lineWidth = Math.max(2, pts[0].r * 1.6);
  ctx.setLineDash([7 / zoom, 5 / zoom]);
  ctx.lineCap = 'round';
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.stroke();
  ctx.setLineDash([]);
  const mid = pts[Math.floor(pts.length * 0.5)];
  ctx.fillStyle = '#bae6fd';
  ctx.font = '500 10px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`Tap Ghost: ${g.reason}`, mid.x, mid.y - 10);
  ctx.restore();
}
