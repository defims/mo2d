// SPDX-License-Identifier: MIT OR Apache-2.0
import {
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
  GhostStroke,
  Stroke,
  Vec2,
  WorldState,
} from '../core/types.ts';

export interface Camera {
  x: number;
  y: number;
  zoom: number;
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

    // v4.1 Liquid Smooth-Min SDF Union OR Cross-Topology SDF Morph inside loop
    if ((loop.blendRadius ?? 0) > 0 || loop.morphAlpha !== undefined) {
      renderLiquidSdfInsideLoop(ctx, loop, state);
    }

    // Binary Primitive #1: TensorBuffer<D, C> rendering
    if (loop.tensor) {
      renderTensorBuffer(ctx, loop, state);
    }

    // Binary Primitive #2: WastFn chip readout
    if (loop.wastFn) {
      renderWastChip(ctx, loop, state, cam.zoom);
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

  // 3. Render Ribbon Capsule Strokes sorted by partial order createdOrder (dynamic occlusion flip!)
  const sortedStrokes = [...state.strokes].sort((a, b) => a.createdOrder - b.createdOrder);
  for (const s of sortedStrokes) {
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

  // 5b. Render v4.2 Base Space B^D Spherical Compass (u_yaw, u_pitch) & 4D Phase Arc (u_w)
  for (const loop of sortedLoops) {
    if (loop.manifoldBundle) {
      renderManifoldCompass(ctx, loop, state);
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
      const keff = state.arrangement.effectiveStiffness.get(s.id) ?? s.stiffness;
      if (keff < 0.96 || s.id === selectedId) {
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
    ctx.fillStyle = 'rgba(167, 139, 250, 0.55)';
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
  void state;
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

  const baseCx = (box.minX + box.maxX) * 0.5;
  const baseCy = (box.minY + box.maxY) * 0.5;
  const cx = baseCx + bundle.compassOffset.x;
  const cy = baseCy + bundle.compassOffset.y;
  const r = bundle.compassRadius;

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

  // Primary SphericalCompassLoop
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

  // Membrane Portal Pins (Pin_Out_Yaw @ 0°, Pin_Out_Pitch @ -90°, Pin_Param_FoV @ +90° wire)
  drawPortalPin(ctx, cx + r, cy, 'yaw');
  drawPortalPin(ctx, cx, cy - r, 'pitch');

  // Pin_Param_FoV bottom arc-length wire controlling eta_persp in [0, 1]
  const fovPinX = cx;
  const fovPinY = cy + r;
  const wireLen = 10 + clamp(bundle.fovPersp, 0, 1) * 34;
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(fovPinX, fovPinY);
  ctx.lineTo(fovPinX + wireLen, fovPinY + 8);
  ctx.stroke();
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.arc(fovPinX + wireLen, fovPinY + 8, 3.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(253, 230, 138, 0.85)';
  ctx.font = '500 8.5px "IBM Plex Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`η=${bundle.fovPersp.toFixed(2)}`, fovPinX + wireLen + 6, fovPinY + 11);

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

  // Mode B: Secondary Rotor4D Compass (theta_xz, theta_yw)
  if (bundle.mode === 'rotor-4d-tesseract' && bundle.compass2Offset) {
    const cx2 = baseCx + bundle.compass2Offset.x;
    const cy2 = baseCy + bundle.compass2Offset.y;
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
  ctx.font = '500 9.5px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  const readoutY = cy + r + (bundle.mode === 'manifold-4d' ? 24 : 21);
  const label =
    bundle.mode === 'rotor-4d-tesseract'
      ? `Rotor4D xy=${bundle.yaw.toFixed(2)} zw=${bundle.pitch.toFixed(2)} xz=${(bundle.yaw2 ?? 0).toFixed(2)}`
      : bundle.dim === 4
      ? `SO(4) u=${bundle.yaw.toFixed(2)} v=${bundle.pitch.toFixed(2)} w=${bundle.wPhase.toFixed(2)}`
      : `SO(3) u=${bundle.yaw.toFixed(2)} v=${bundle.pitch.toFixed(2)} η=${bundle.fovPersp.toFixed(2)}`;
  ctx.fillText(label, baseCx, readoutY);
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

  ctx.strokeStyle = isForbidden ? '#ef4444' : s.color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (isForbidden) ctx.setLineDash([6, 4]);
  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i];
    const b = samples[i + 1];
    ctx.lineWidth = Math.max(1.2, a.r + b.r);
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
