// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * mo2d v9.0 Studio Web Production Renderer:
 * - Exact variable-width tapered log-radius (`rho`) single-pass gradient brush ribbons
 * - Smooth bilateral MVC harmonic diffusion faces with zero-gap shared-edge compositing
 * - Analytical 2D raytraced soft penumbra shadows, neon GI bounce & 2.5D normal-dome
 *   cel-terminator lighting (downstream optional pass over `CurveComplex` faces/edges).
 */

import {
  evalMvcDiffusionColor,
  SCALAR_UNIT,
  type BlendMode,
  type EvaluatedComplex,
  type EvaluatedEdge,
  type EvaluatedFace,
  type EvaluatedShowcaseStageView,
  type LightingScene2D,
  type SceneNode,
} from '../../mo2d-ts/src/index.ts';

const mvcCanvas = document.createElement('canvas');
const mvcCtx = mvcCanvas.getContext('2d')!;
const texCanvas = document.createElement('canvas');
const texCtx = texCanvas.getContext('2d')!;
const lightCanvas = document.createElement('canvas');
const lightCtx = lightCanvas.getContext('2d')!;

export function worldMilliToCanvas(
  mx: number,
  my: number,
  cssW: number,
  cssH: number,
  pxPerUnit: number,
): [number, number] {
  return [cssW / 2 + (mx / SCALAR_UNIT) * pxPerUnit, cssH / 2 + (my / SCALAR_UNIT) * pxPerUnit];
}

export function canvasToWorldMilli(
  cx: number,
  cy: number,
  cssW: number,
  cssH: number,
  pxPerUnit: number,
): [number, number] {
  return [((cx - cssW / 2) / pxPerUnit) * SCALAR_UNIT, ((cy - cssH / 2) / pxPerUnit) * SCALAR_UNIT];
}

export function rgbaToCss(c: readonly [number, number, number, number]): string {
  const r = Math.max(0, Math.min(255, Math.round(c[0] * 255)));
  const g = Math.max(0, Math.min(255, Math.round(c[1] * 255)));
  const b = Math.max(0, Math.min(255, Math.round(c[2] * 255)));
  const a = Math.max(0, Math.min(1, c[3]));
  return `rgba(${r},${g},${b},${a.toFixed(3)})`;
}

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

export function traceFacePath(c: CanvasRenderingContext2D, face: EvaluatedFace): void {
  const pts = face.boundaryPts;
  if (pts.length < 3) return;
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    c.lineTo(pts[i][0], pts[i][1]);
  }
  c.closePath();
}

/**
 * Draw a true variable-width tapered single-pass gradient brush stroke from
 * `e.samples` and `e.radiiPx` (`r = r_unit * exp(rho)`), eliminating stamp-overlap blobs.
 */
export function drawTaperedGradientEdge(c: CanvasRenderingContext2D, e: EvaluatedEdge): void {
  const pts = e.samples;
  const radii = e.radiiPx;
  const n = pts.length;
  if (n < 2) return;

  const leftSide: [number, number][] = [];
  const rightSide: [number, number][] = [];

  for (let i = 0; i < n; i++) {
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(n - 1, i + 1)];
    let tx = next[0] - prev[0];
    let ty = next[1] - prev[1];
    const len = Math.hypot(tx, ty);
    if (len > 1e-6) {
      tx /= len;
      ty /= len;
    } else {
      tx = 1;
      ty = 0;
    }
    const nx = -ty;
    const ny = tx;
    const r = Math.max(0.75, Math.min(28, (radii[i] ?? 2.2) * 0.62));
    leftSide.push([pts[i][0] + nx * r, pts[i][1] + ny * r]);
    rightSide.push([pts[i][0] - nx * r, pts[i][1] - ny * r]);
  }

  const pStart = pts[0];
  const pEnd = pts[n - 1];
  const grad = c.createLinearGradient(pStart[0], pStart[1], pEnd[0], pEnd[1]);
  grad.addColorStop(0, rgbaToCss(e.colorStart.left));
  grad.addColorStop(1, rgbaToCss(e.colorEnd.left));

  c.fillStyle = grad;
  c.beginPath();
  c.moveTo(leftSide[0][0], leftSide[0][1]);
  for (let i = 1; i < n; i++) {
    c.lineTo(leftSide[i][0], leftSide[i][1]);
  }
  for (let i = n - 1; i >= 0; i--) {
    c.lineTo(rightSide[i][0], rightSide[i][1]);
  }
  c.closePath();
  c.fill();

  // Clean round endcaps at p0 and p2
  const r0 = Math.max(0.75, Math.min(28, (radii[0] ?? 2.0) * 0.62));
  const rN = Math.max(0.75, Math.min(28, (radii[n - 1] ?? 2.0) * 0.62));
  c.fillStyle = rgbaToCss(e.colorStart.left);
  c.beginPath();
  c.arc(pStart[0], pStart[1], r0, 0, Math.PI * 2);
  c.fill();

  c.fillStyle = rgbaToCss(e.colorEnd.left);
  c.beginPath();
  c.arc(pEnd[0], pEnd[1], rN, 0, Math.PI * 2);
  c.fill();
}

export function fillEvaluatedFace(
  c: CanvasRenderingContext2D,
  face: EvaluatedFace,
  view: EvaluatedShowcaseStageView,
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

  // Bilateral MVC harmonic diffusion field sampled smoothly & bilinearly upsampled
  // inside the exact full-DPR vector clip path.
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

  // Sub-pixel seam sealing pass so Canvas2D polygon AA never introduces hairline gaps on shared seams
  if (face.boundaryColors.length > 0 && face.boundaryColors[0][3] > 0.92) {
    c.save();
    traceFacePath(c, face);
    c.strokeStyle = rgbaToCss(face.boundaryColors[0]);
    c.lineWidth = 0.75;
    c.lineJoin = 'round';
    c.stroke();
    c.restore();
  }
}

export function drawSceneTreeProduction(
  c: CanvasRenderingContext2D,
  node: SceneNode,
  evalC: EvaluatedComplex,
  view: EvaluatedShowcaseStageView,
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
    for (const eid of node.payload.edgeIds) {
      const ei = evalC.edgeIndex.get(eid);
      if (ei === undefined) continue;
      drawTaperedGradientEdge(c, evalC.edges[ei]);
    }
  }

  c.globalCompositeOperation = 'source-over';
  c.globalAlpha = 1;
  for (const child of node.children) {
    drawSceneTreeProduction(c, child, evalC, view, mvcGridRes, effAlpha);
  }
  c.restore();
}

// ---------------------------------------------------------------------------
// Analytical 2D Raytraced Soft Shadows + 2.5D Normal-Dome Cel-Terminator Pass
// ---------------------------------------------------------------------------

interface Seg2D {
  ax: number;
  ay: number;
  bx: number;
  by: number;
}

function segmentIntersectsRay(
  px: number,
  py: number,
  lx: number,
  ly: number,
  seg: Seg2D,
): boolean {
  const rdx = lx - px;
  const rdy = ly - py;
  const sdx = seg.bx - seg.ax;
  const sdy = seg.by - seg.ay;
  const denom = rdx * sdy - rdy * sdx;
  if (Math.abs(denom) < 1e-6) return false;
  const qpx = seg.ax - px;
  const qpy = seg.ay - py;
  const t = (qpx * sdy - qpy * sdx) / denom;
  const u = (qpx * rdy - qpy * rdx) / denom;
  return t > 0.015 && t < 0.985 && u >= 0 && u <= 1;
}

/**
 * Optional downstream 2D Raytraced GI & 2.5D Character Normal-Dome Lighting pass
 * querying the exact evaluated `CurveComplex` boundary segments (`evalC.faces`).
 * Composited cleanly via RFC-002 `multiply` + `screen` / `add`.
 */
export function compositeLighting2DPass(
  c: CanvasRenderingContext2D,
  lighting: LightingScene2D,
  evalC: EvaluatedComplex,
  cssW: number,
  cssH: number,
  pxPerUnit: number,
  isDragging: boolean,
): void {
  if (!lighting.enabled || lighting.lights.length === 0) return;

  // 1. Gather analytical occluder boundary segments directly from CurveComplex faces
  const occluders: Seg2D[] = [];
  for (const fid of lighting.occluderFaceIds) {
    const fi = evalC.faceIndex.get(fid);
    if (fi === undefined) continue;
    const pts = evalC.faces[fi].boundaryPts;
    // Subsample every 4th polyline point along each rational edge for fast exact occlusion
    const stride = Math.max(1, Math.floor(pts.length / 16));
    for (let i = 0; i < pts.length; i += stride) {
      const a = pts[i];
      const b = pts[(i + stride) % pts.length];
      occluders.push({ ax: a[0], ay: a[1], bx: b[0], by: b[1] });
    }
  }

  // Convert world lights to screen space
  const screenLights = lighting.lights.map((l) => {
    const [sx, sy] = worldMilliToCanvas(l.worldX, l.worldY, cssW, cssH, pxPerUnit);
    return {
      ...l,
      sx,
      sy,
      radiusPx: (l.radiusWorld / SCALAR_UNIT) * pxPerUnit,
      spreadPx: (l.softSpread / SCALAR_UNIT) * pxPerUnit,
    };
  });

  // 2. Raytrace 2D soft-shadow lightmap buffer (zero-noise multi-ray penumbra)
  const lw = isDragging ? 72 : 108;
  const lh = Math.max(48, Math.round((lw * cssH) / Math.max(1, cssW)));
  if (lightCanvas.width !== lw || lightCanvas.height !== lh) {
    lightCanvas.width = lw;
    lightCanvas.height = lh;
  }
  const img = lightCtx.createImageData(lw, lh);
  const px = img.data;
  const penumbraOffsets = isDragging ? [-0.8, 0, 0.8] : [-1.0, -0.5, 0, 0.5, 1.0];
  const invSamples = 1 / penumbraOffsets.length;

  let ptr = 0;
  for (let y = 0; y < lh; y++) {
    const sy = ((y + 0.5) / lh) * cssH;
    for (let x = 0; x < lw; x++) {
      const sx = ((x + 0.5) / lw) * cssW;
      let r = lighting.ambient[0];
      let g = lighting.ambient[1];
      let b = lighting.ambient[2];

      for (const l of screenLights) {
        const dx = l.sx - sx;
        const dy = l.sy - sy;
        const dist = Math.hypot(dx, dy);
        if (dist > l.radiusPx) continue;
        const falloff = Math.pow(Math.max(0, 1 - dist / l.radiusPx), 1.65) * l.intensity;

        let vis = 1.0;
        if (l.castsShadows && occluders.length > 0 && dist > 6) {
          const perpX = -dy / dist;
          const perpY = dx / dist;
          let unblocked = 0;
          for (let sIdx = 0; sIdx < penumbraOffsets.length; sIdx++) {
            const off = penumbraOffsets[sIdx] * l.spreadPx;
            const tlx = l.sx + perpX * off;
            const tly = l.sy + perpY * off;
            let hit = false;
            for (let oi = 0; oi < occluders.length; oi++) {
              if (segmentIntersectsRay(sx, sy, tlx, tly, occluders[oi])) {
                hit = true;
                break;
              }
            }
            if (!hit) unblocked += 1;
          }
          // Soft GI bounce keeps shadows softly colored instead of pitch black
          const rawVis = unblocked * invSamples;
          vis = lighting.giBounceStrength * 0.35 + (1 - lighting.giBounceStrength * 0.35) * rawVis;
        }

        const contrib = falloff * vis;
        r += l.color[0] * contrib;
        g += l.color[1] * contrib;
        b += l.color[2] * contrib;
      }

      px[ptr++] = Math.max(0, Math.min(255, Math.round(r * 255)));
      px[ptr++] = Math.max(0, Math.min(255, Math.round(g * 255)));
      px[ptr++] = Math.max(0, Math.min(255, Math.round(b * 255)));
      px[ptr++] = 255;
    }
  }
  lightCtx.putImageData(img, 0, 0);

  // Composite 2D GI shadow/illumination map orthogonally via RFC-002 Multiply
  c.save();
  c.globalCompositeOperation = 'multiply';
  c.imageSmoothingEnabled = true;
  c.drawImage(lightCanvas, 0, 0, cssW, cssH);
  c.restore();

  // 3. 2.5D Harmonic Normal-Dome Cel-Terminator & Rim Highlight on Character Faces
  for (const fid of lighting.characterFaceIds) {
    const fi = evalC.faceIndex.get(fid);
    if (fi === undefined) continue;
    const face = evalC.faces[fi];
    const bb = face.screenBBox;
    const cx = (bb.minX + bb.maxX) * 0.5;
    const cy = (bb.minY + bb.maxY) * 0.5;
    const rad = Math.max(18, Math.hypot(bb.maxX - bb.minX, bb.maxY - bb.minY) * 0.55);

    c.save();
    traceFacePath(c, face);
    c.clip();

    for (const l of screenLights) {
      const dx = l.sx - cx;
      const dy = l.sy - cy;
      const dist = Math.max(1, Math.hypot(dx, dy));
      const nx = dx / dist;
      const ny = dy / dist;
      const rimX = cx + nx * rad * 0.68;
      const rimY = cy + ny * rad * 0.68;

      const grad = c.createRadialGradient(rimX, rimY, rad * 0.06, cx, cy, rad * 1.12);
      const rc = Math.round(l.color[0] * 255);
      const gc = Math.round(l.color[1] * 255);
      const bc = Math.round(l.color[2] * 255);
      const alphaPeak = Math.min(0.55, 0.34 * lighting.rimStrength);
      grad.addColorStop(0, `rgba(${rc},${gc},${bc},${alphaPeak.toFixed(3)})`);
      grad.addColorStop(0.58, `rgba(${rc},${gc},${bc},${(alphaPeak * 0.25).toFixed(3)})`);
      grad.addColorStop(1, `rgba(${rc},${gc},${bc},0)`);

      c.globalCompositeOperation = 'screen';
      c.fillStyle = grad;
      c.fillRect(bb.minX - 4, bb.minY - 4, bb.maxX - bb.minX + 8, bb.maxY - bb.minY + 8);
    }
    c.restore();
  }

  // 4. Volumetric Radial Light Blooms & Emissive Neon Glow (RFC-002 Add)
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (const l of screenLights) {
    const glowR = Math.min(cssW, cssH) * 0.28;
    const rc = Math.round(l.color[0] * 255);
    const gc = Math.round(l.color[1] * 255);
    const bc = Math.round(l.color[2] * 255);
    const g = c.createRadialGradient(l.sx, l.sy, 2, l.sx, l.sy, glowR);
    g.addColorStop(0, `rgba(255,255,255,0.72)`);
    g.addColorStop(0.14, `rgba(${rc},${gc},${bc},0.42)`);
    g.addColorStop(0.5, `rgba(${rc},${gc},${bc},0.10)`);
    g.addColorStop(1, `rgba(${rc},${gc},${bc},0)`);
    c.fillStyle = g;
    c.beginPath();
    c.arc(l.sx, l.sy, glowR, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}
