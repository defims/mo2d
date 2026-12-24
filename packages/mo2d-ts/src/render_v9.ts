// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * mo2d v9.0 RFC-002 Deterministic CPU Oracle Renderer + Clean-Room 64×32 Damage Engine.
 *
 * 1:1 isomorphic TypeScript mirror of `engine/src/v9/render_v9.rs`, implementing all three
 * deterministic stages of `docs/specs/02-diffusion-render-and-warp-gpu.md`:
 * - Stage 1: Acyclic `WarpDAG` topological evaluation + 16-step RK4 `SE(2)` SVF ODE flow
 *   (plus disclosed bounded-error 32×32 displacement cache when active handles > 16).
 * - Stage 2: 16×16 screen-space tile-culled quadratic rational Bézier SDF (with canal-surface
 *   `|dr/ds| >= 1` endpoint-disk clamp), zero-gap shared-edge `Face` fills (`solid`, bilateral
 *   MVC `diffusionHarmonic`, inverse-warped `matterTexture`), and single-pass gradient strokes.
 * - Stage 3: Structural pre-order `SceneTree` compositing with orthogonal `clipFace` masks,
 *   exact RFC-002 §5 linear premultiplied 4-state `BlendMode` (`normal | multiply | screen | add`),
 *   clean-room 64×32 incremental damage rendering (0% idle work, byte-identical to full render),
 *   and CPU/GPU pixel parity reporting.
 */

import {
  lerpBilateralColor,
  type BilateralColor,
  type CurveEdge,
  type EdgeId,
  type Face,
  type FaceId,
  type FillStyle,
  type MatterId,
  type RgbaF64,
  type Vertex,
  type VertexId,
} from './curve_complex.ts';
import { validateAndToposortWarpDag } from './matter_lens.ts';
import { type BlendMode, type DrawPayload, type SceneNode } from './scene_tree.ts';
import { getMo2dWasm } from './wasm_core.ts';
import { validateWorldWellFormed, type WorldStateV9 } from './world_machine.ts';

/** Fixed 16-step classical RK4 integration count for `SE(2)` SVF ODE flow (RFC-002 §2). */
export const RK4_STEPS = 16;
/** Active handle threshold before baking into the disclosed 32×32 bounded-error UV grid. */
export const MAX_DIRECT_SVF_HANDLES = 16;
/** Bounded-error GPU/CPU displacement cache grid resolution (32×32 cells). */
export const WARP_GRID_RES = 32;
/** Screen-space geometry culling tile size (16×16 px, RFC-002 §1). */
export const CULL_TILE_SIZE = 16;
/** Clean-room incremental damage tile dimensions (64×32 px, RFC-002 §5 & architecture.md §2). */
export const DAMAGE_TILE_W = 64;
export const DAMAGE_TILE_H = 32;
/** Fixed rational Bézier subdivision steps per edge (shared across CPU oracle & WGSL). */
export const CURVE_SUBDIV = 16;
/** Fixed 4×4 subpixel supersampling grid for zero-gap shared-edge coverage. */
export const AA_GRID = 4;
/** Milli-unit coordinate divisor matching integer `Scalar` in `CurveComplex`. */
export const SCALAR_UNIT = 1000.0;

export type Vec2 = [number, number];

/** Linear RGBA8 framebuffer (row-major, top-down). */
export interface ImageV9 {
  readonly width: number;
  readonly height: number;
  readonly px: Uint8Array;
}

export function createImageV9(
  width: number,
  height: number,
  bg: readonly [number, number, number, number] = [0, 0, 0, 0],
): ImageV9 {
  const px = new Uint8Array(width * height * 4);
  if (bg[0] !== 0 || bg[1] !== 0 || bg[2] !== 0 || bg[3] !== 0) {
    for (let i = 0; i < px.length; i += 4) {
      px[i] = bg[0];
      px[i + 1] = bg[1];
      px[i + 2] = bg[2];
      px[i + 3] = bg[3];
    }
  }
  return { width, height, px };
}

export function cloneImageV9(img: ImageV9): ImageV9 {
  return { width: img.width, height: img.height, px: new Uint8Array(img.px) };
}

export function getPixelV9(img: ImageV9, x: number, y: number): [number, number, number, number] {
  const idx = (y * img.width + x) * 4;
  return [img.px[idx], img.px[idx + 1], img.px[idx + 2], img.px[idx + 3]];
}

export function setPixelV9(
  img: ImageV9,
  x: number,
  y: number,
  rgba: readonly [number, number, number, number],
): void {
  const idx = (y * img.width + x) * 4;
  img.px[idx] = rgba[0];
  img.px[idx + 1] = rgba[1];
  img.px[idx + 2] = rgba[2];
  img.px[idx + 3] = rgba[3];
}

export function imagesEqualV9(a: ImageV9, b: ImageV9): boolean {
  if (a.width !== b.width || a.height !== b.height || a.px.length !== b.px.length) return false;
  for (let i = 0; i < a.px.length; i++) {
    if (a.px[i] !== b.px[i]) return false;
  }
  return true;
}

/** Optional read-only bitmap texture bound to a `BitmapMatter` (`FillStyle.kind === 'matterTexture'`). */
export interface BitmapTextureV9 {
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8Array;
}

export function sampleBitmapBilinear(tex: BitmapTextureV9, u: number, v: number): RgbaF64 {
  if (tex.width <= 0 || tex.height <= 0 || tex.rgba.length < tex.width * tex.height * 4) {
    return [0, 0, 0, 0];
  }
  const uc = Math.max(0, Math.min(1, u));
  const vc = Math.max(0, Math.min(1, v));
  const fx = uc * (tex.width - 1);
  const fy = vc * (tex.height - 1);
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(x0 + 1, tex.width - 1);
  const y1 = Math.min(y0 + 1, tex.height - 1);
  const tx = fx - x0;
  const ty = fy - y0;

  const fetch = (x: number, y: number): RgbaF64 => {
    const idx = (y * tex.width + x) * 4;
    return [
      tex.rgba[idx] / 255.0,
      tex.rgba[idx + 1] / 255.0,
      tex.rgba[idx + 2] / 255.0,
      tex.rgba[idx + 3] / 255.0,
    ];
  };

  const c00 = fetch(x0, y0);
  const c10 = fetch(x1, y0);
  const c01 = fetch(x0, y1);
  const c11 = fetch(x1, y1);
  const out: RgbaF64 = [0, 0, 0, 0];
  for (let i = 0; i < 4; i++) {
    const top = c00[i] * (1 - tx) + c10[i] * tx;
    const bot = c01[i] * (1 - tx) + c11[i] * tx;
    out[i] = top * (1 - ty) + bot * ty;
  }
  return out;
}

/** Stationary Velocity Field (`SE(2)` SVF) control handle contributed by a `Matter` driver. */
export interface SvfHandle {
  readonly center: readonly [number, number];
  readonly sigma: number;
  readonly omega: number;
  readonly trans: readonly [number, number];
  readonly weightScale: number;
}

export function createSvfHandle(
  center: readonly [number, number],
  sigma: number,
  omega: number,
  trans: readonly [number, number],
  weightScale = 1.0,
): SvfHandle {
  return {
    center: [center[0], center[1]],
    sigma: Math.max(sigma, 1e-4),
    omega,
    trans: [trans[0], trans[1]],
    weightScale,
  };
}

export interface SvfField {
  readonly handles: readonly SvfHandle[];
  readonly backgroundWeight: number;
}

export interface RenderOptsV9 {
  readonly width: number;
  readonly height: number;
  readonly originX: number;
  readonly originY: number;
  readonly pxPerUnit: number;
  readonly rUnitPx: number;
  readonly background: RgbaF64;
  readonly extraHandles: readonly SvfHandle[];
  readonly svfBackgroundWeight: number;
  readonly textures: ReadonlyMap<MatterId, BitmapTextureV9>;
  readonly enableTileCulling: boolean;
}

export function createRenderOptsV9(
  width: number,
  height: number,
  overrides: Partial<RenderOptsV9> = {},
): RenderOptsV9 {
  return {
    width,
    height,
    originX: 0.0,
    originY: 0.0,
    pxPerUnit: 100.0,
    rUnitPx: 4.0,
    background: [1.0, 1.0, 1.0, 1.0],
    extraHandles: [],
    svfBackgroundWeight: 0.0,
    textures: new Map(),
    enableTileCulling: true,
    ...overrides,
  };
}

export function worldToScreen(opts: RenderOptsV9, p: readonly [number, number]): Vec2 {
  return [(p[0] - opts.originX) * opts.pxPerUnit, (p[1] - opts.originY) * opts.pxPerUnit];
}

export function screenToWorld(opts: RenderOptsV9, p: readonly [number, number]): Vec2 {
  return [p[0] / opts.pxPerUnit + opts.originX, p[1] / opts.pxPerUnit + opts.originY];
}

// ---------------------------------------------------------------------------
// Stage 1: 16-Step RK4 SE(2) SVF ODE Flow & WarpDAG Topological Evaluator
// ---------------------------------------------------------------------------

/** Evaluate autonomous `SE(2)` Stationary Velocity Field at world point `p`. */
export function evalSvfVelocity(p: readonly [number, number], field: SvfField): Vec2 {
  if (field.handles.length === 0) return [0.0, 0.0];
  let sumW = Math.max(field.backgroundWeight, 0.0);
  let vx = 0.0;
  let vy = 0.0;

  for (const h of field.handles) {
    const dx = p[0] - h.center[0];
    const dy = p[1] - h.center[1];
    const inv2s2 = 1.0 / Math.max(2.0 * h.sigma * h.sigma, 1e-12);
    const w = Math.max(h.weightScale, 0.0) * Math.exp(-(dx * dx + dy * dy) * inv2s2);
    const rvx = -h.omega * dy + h.trans[0];
    const rvy = h.omega * dx + h.trans[1];
    vx += w * rvx;
    vy += w * rvy;
    sumW += w;
  }

  const inv = 1.0 / (sumW + 1e-12);
  return [vx * inv, vy * inv];
}

/**
 * Integrate autonomous `SE(2)` SVF ODE over `tau in [0, 1]` using exact 16-step classical RK4.
 * Pass `direction = 1.0` for forward warp, `-1.0` for inverse rest-pose lookup (`matterTexture`).
 */
export function se2OdeFlowRk4(
  p0: readonly [number, number],
  field: SvfField,
  direction = 1.0,
): Vec2 {
  if (field.handles.length === 0) return [p0[0], p0[1]];
  const h = direction / RK4_STEPS;
  let px = p0[0];
  let py = p0[1];
  for (let step = 0; step < RK4_STEPS; step++) {
    const k1 = evalSvfVelocity([px, py], field);
    const k2 = evalSvfVelocity([px + 0.5 * h * k1[0], py + 0.5 * h * k1[1]], field);
    const k3 = evalSvfVelocity([px + 0.5 * h * k2[0], py + 0.5 * h * k2[1]], field);
    const k4 = evalSvfVelocity([px + h * k3[0], py + h * k3[1]], field);
    px += (h / 6.0) * (k1[0] + 2.0 * k2[0] + 2.0 * k3[0] + k4[0]);
    py += (h / 6.0) * (k1[1] + 2.0 * k2[1] + 2.0 * k3[1] + k4[1]);
  }
  return [px, py];
}

/** Disclosed bounded-error 32×32 displacement cache (RFC-002 §2) used when active handles > 16. */
export class WarpGridCache32 {
  public readonly minWorld: Vec2;
  public readonly maxWorld: Vec2;
  public readonly disp: Vec2[];

  constructor(minWorld: Vec2, maxWorld: Vec2, disp: Vec2[]) {
    this.minWorld = minWorld;
    this.maxWorld = maxWorld;
    this.disp = disp;
  }

  static bake(
    field: SvfField,
    minWorld: Vec2,
    maxWorld: Vec2,
    direction = 1.0,
  ): WarpGridCache32 {
    const n = WARP_GRID_RES;
    const spanX = Math.max(maxWorld[0] - minWorld[0], 1e-6);
    const spanY = Math.max(maxWorld[1] - minWorld[1], 1e-6);
    const disp: Vec2[] = [];
    for (let iy = 0; iy <= n; iy++) {
      const v = iy / n;
      const wy = minWorld[1] + v * spanY;
      for (let ix = 0; ix <= n; ix++) {
        const u = ix / n;
        const wx = minWorld[0] + u * spanX;
        const warped = se2OdeFlowRk4([wx, wy], field, direction);
        disp.push([warped[0] - wx, warped[1] - wy]);
      }
    }
    return new WarpGridCache32(minWorld, maxWorld, disp);
  }

  sampleWarped(p: readonly [number, number]): Vec2 {
    const n = WARP_GRID_RES;
    const spanX = Math.max(this.maxWorld[0] - this.minWorld[0], 1e-6);
    const spanY = Math.max(this.maxWorld[1] - this.minWorld[1], 1e-6);
    const u = Math.max(0, Math.min(1, (p[0] - this.minWorld[0]) / spanX));
    const v = Math.max(0, Math.min(1, (p[1] - this.minWorld[1]) / spanY));
    const gx = u * n;
    const gy = v * n;
    const i0 = Math.min(Math.floor(gx), n - 1);
    const j0 = Math.min(Math.floor(gy), n - 1);
    const tx = gx - i0;
    const ty = gy - j0;
    const stride = n + 1;
    const d00 = this.disp[j0 * stride + i0];
    const d10 = this.disp[j0 * stride + i0 + 1];
    const d01 = this.disp[(j0 + 1) * stride + i0];
    const d11 = this.disp[(j0 + 1) * stride + i0 + 1];
    const dx =
      (1.0 - ty) * ((1.0 - tx) * d00[0] + tx * d10[0]) +
      ty * ((1.0 - tx) * d01[0] + tx * d11[0]);
    const dy =
      (1.0 - ty) * ((1.0 - tx) * d00[1] + tx * d10[1]) +
      ty * ((1.0 - tx) * d01[1] + tx * d11[1]);
    return [p[0] + dx, p[1] + dy];
  }
}

/** Extract ordered `SvfHandle`s from `WorldStateV9`'s acyclic `WarpDAG` and `Matter` modules. */
export function evaluateWarpDag(
  world: WorldStateV9,
  opts: RenderOptsV9,
): { topoOrder: MatterId[]; field: SvfField } {
  const ranksOpt = Object.keys(world.warpRank).length > 0 ? world.warpRank : undefined;
  const topoOrder = validateAndToposortWarpDag(world.warpEdges, ranksOpt);

  const seen = new Set<MatterId>(topoOrder);
  const extraIds = world.matters
    .map((m) => m.id)
    .filter((id) => !seen.has(id))
    .sort((a, b) => a - b);
  const orderedIds = [...topoOrder, ...extraIds];

  const handles: SvfHandle[] = [];
  for (const mid of orderedIds) {
    const m = world.matters.find((item) => item.id === mid);
    if (!m) continue;
    switch (m.kind) {
      case 'sphereRig': {
        if (m.yaw !== 0 || m.pitch !== 0 || m.roll !== 0) {
          const tx = (m.yaw / SCALAR_UNIT) * 0.25;
          const ty = (m.pitch / SCALAR_UNIT) * 0.25;
          const omega = m.roll / SCALAR_UNIT;
          handles.push(createSvfHandle([1.0, 1.0], 1.25, omega, [tx, ty]));
        }
        break;
      }
      case 'skeleton': {
        for (let idx = 0; idx < m.jointAngles.length; idx++) {
          const ang = m.jointAngles[idx];
          if (ang !== 0) {
            const rad = ang / SCALAR_UNIT;
            const rawR = idx < m.boneRadii.length ? m.boneRadii[idx] : 500;
            const sigma = Math.max(rawR, 50) / SCALAR_UNIT;
            handles.push(createSvfHandle([idx * 0.5, 0.0], sigma, rad, [0.0, 0.0]));
          }
        }
        break;
      }
      case 'stage3D': {
        if (m.camX !== 0 || m.camY !== 0) {
          handles.push(
            createSvfHandle([0.0, 0.0], 4.0, 0.0, [-m.camX / SCALAR_UNIT, -m.camY / SCALAR_UNIT]),
          );
        }
        break;
      }
      case 'timeline':
      case 'actionTimeline':
      case 'frameSelector':
      case 'particle':
      case 'bitmap':
      case 'physicsStep':
        break;
    }
  }
  for (const h of opts.extraHandles) {
    handles.push(h);
  }

  return {
    topoOrder,
    field: {
      handles,
      backgroundWeight: opts.svfBackgroundWeight,
    },
  };
}

// ---------------------------------------------------------------------------
// Stage 2: Rational Bézier SDF, Canal-Surface Clamp, Tile Culling & Faces
// ---------------------------------------------------------------------------

/** Evaluate quadratic rational Bézier point at `u in [0, 1]` with static `w > 0` (RFC-002 §3). */
export function evalRationalBezier(
  p0: readonly [number, number],
  p1: readonly [number, number],
  p2: readonly [number, number],
  w: number,
  u: number,
): Vec2 {
  const om = 1.0 - u;
  const b0 = om * om;
  const b1 = 2.0 * om * u * w;
  const b2 = u * u;
  const denom = b0 + b1 + b2;
  return [
    (b0 * p0[0] + b1 * p1[0] + b2 * p2[0]) / denom,
    (b0 * p0[1] + b1 * p1[1] + b2 * p2[1]) / denom,
  ];
}

/** Evaluate quadratic rational scalar (e.g. log-radius `rho`) at `u in [0, 1]`. */
export function evalRationalScalar(v0: number, v1: number, v2: number, w: number, u: number): number {
  const om = 1.0 - u;
  const b0 = om * om;
  const b1 = 2.0 * om * u * w;
  const b2 = u * u;
  const denom = b0 + b1 + b2;
  return (b0 * v0 + b1 * v1 + b2 * v2) / denom;
}

export interface ScreenBBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function emptyScreenBBox(): ScreenBBox {
  return {
    minX: Number.POSITIVE_INFINITY,
    minY: Number.POSITIVE_INFINITY,
    maxX: Number.NEGATIVE_INFINITY,
    maxY: Number.NEGATIVE_INFINITY,
  };
}

export function expandScreenBBox(bb: ScreenBBox, p: readonly [number, number], pad: number): void {
  if (p[0] - pad < bb.minX) bb.minX = p[0] - pad;
  if (p[1] - pad < bb.minY) bb.minY = p[1] - pad;
  if (p[0] + pad > bb.maxX) bb.maxX = p[0] + pad;
  if (p[1] + pad > bb.maxY) bb.maxY = p[1] + pad;
}

export function isValidScreenBBox(bb: ScreenBBox): boolean {
  return bb.minX <= bb.maxX && bb.minY <= bb.maxY;
}

export interface EvaluatedEdge {
  readonly id: EdgeId;
  readonly p0: Vec2;
  readonly p1: Vec2;
  readonly p2: Vec2;
  readonly w: number;
  readonly rho0: number;
  readonly rho1: number;
  readonly rho2: number;
  readonly colorStart: BilateralColor;
  readonly colorEnd: BilateralColor;
  readonly samples: readonly Vec2[];
  readonly radiiPx: readonly number[];
  readonly bbox: ScreenBBox;
}

export interface EvaluatedFace {
  readonly id: FaceId;
  readonly fill: FillStyle;
  readonly boundaryPts: readonly Vec2[];
  readonly boundaryColors: readonly RgbaF64[];
  readonly boundarySoftness: readonly number[];
  readonly restBBox: ScreenBBox;
  readonly screenBBox: ScreenBBox;
}

export interface EvaluatedComplex {
  readonly edges: readonly EvaluatedEdge[];
  readonly edgeIndex: ReadonlyMap<EdgeId, number>;
  readonly faces: readonly EvaluatedFace[];
  readonly faceIndex: ReadonlyMap<FaceId, number>;
  readonly svfField: SvfField;
  readonly usedGridCache: boolean;
  readonly gridCacheInv: WarpGridCache32 | null;
}

export interface CapsuleSdfHit {
  readonly dist: number;
  readonly uStar: number;
  readonly vRatio: number;
  readonly canalClamped: boolean;
}

/** Evaluate quadratic rational Bézier capsule SDF with canal-surface `|dr/ds| < 1` envelope guard (RFC-002 §3). */
export function evalEdgeCapsuleSdf(p: readonly [number, number], edge: EvaluatedEdge): CapsuleSdfHit {
  let bestDist = Number.POSITIVE_INFINITY;
  let bestU = 0.0;
  let bestV = 0.0;
  let canalClamped = false;

  for (let i = 0; i < CURVE_SUBDIV; i++) {
    const a = edge.samples[i];
    const b = edge.samples[i + 1];
    const ra = edge.radiiPx[i];
    const rb = edge.radiiPx[i + 1];
    const bax = b[0] - a[0];
    const bay = b[1] - a[1];
    const segLenSq = bax * bax + bay * bay;
    const segLen = Math.sqrt(segLenSq);
    const pax = p[0] - a[0];
    const pay = p[1] - a[1];

    const h =
      segLenSq > 1e-12 ? Math.max(0.0, Math.min(1.0, (pax * bax + pay * bay) / segLenSq)) : 0.0;
    const uLocal = (i + h) / CURVE_SUBDIV;
    const qx = a[0] + bax * h;
    const qy = a[1] + bay * h;
    const dx = p[0] - qx;
    const dy = p[1] - qy;
    const centerDist = Math.sqrt(dx * dx + dy * dy);
    const rInterp = ra + (rb - ra) * h;

    const drDs = segLen > 1e-6 ? Math.abs(rb - ra) / segLen : 0.0;
    let dSeg: number;
    let wasClamped: boolean;
    if (drDs >= 1.0) {
      const da = Math.sqrt(pax * pax + pay * pay) - ra;
      const dbx = p[0] - b[0];
      const dby = p[1] - b[1];
      const db = Math.sqrt(dbx * dbx + dby * dby) - rb;
      dSeg = Math.min(da, db);
      wasClamped = true;
    } else {
      dSeg = centerDist - rInterp;
      wasClamped = false;
    }

    if (dSeg < bestDist) {
      bestDist = dSeg;
      bestU = uLocal;
      const cross = bax * dy - bay * dx;
      const sign = cross >= 0.0 ? 1.0 : -1.0;
      bestV = (sign * centerDist) / Math.max(rInterp, 1e-6);
      canalClamped = wasClamped;
    }
  }

  return { dist: bestDist, uStar: bestU, vRatio: bestV, canalClamped };
}

/** Exact canonical point-in-polygon winding test with strict half-open edge tie-breaking. */
export function pointInFaceExact(px: number, py: number, poly: readonly Vec2[]): boolean {
  const n = poly.length;
  if (n < 3) return false;
  let winding = 0;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    if (a[1] <= py) {
      if (b[1] > py) {
        const cross = (b[0] - a[0]) * (py - a[1]) - (px - a[0]) * (b[1] - a[1]);
        if (cross > 0.0) winding += 1;
      }
    } else if (b[1] <= py) {
      const cross = (b[0] - a[0]) * (py - a[1]) - (px - a[0]) * (b[1] - a[1]);
      if (cross <= 0.0) winding -= 1;
    }
  }
  return winding !== 0;
}

/** 4×4 deterministic subpixel coverage of a closed `Face` at pixel `(pxX, pxY)`. */
export function evalFaceCoverage4x4(pxX: number, pxY: number, face: EvaluatedFace): number {
  if (
    pxX + 1.0 < face.screenBBox.minX ||
    pxX > face.screenBBox.maxX ||
    pxY + 1.0 < face.screenBBox.minY ||
    pxY > face.screenBBox.maxY
  ) {
    return 0.0;
  }
  let hits = 0;
  for (let sy = 0; sy < AA_GRID; sy++) {
    const py = pxY + (sy + 0.5) / AA_GRID;
    for (let sx = 0; sx < AA_GRID; sx++) {
      const px = pxX + (sx + 0.5) / AA_GRID;
      if (pointInFaceExact(px, py, face.boundaryPts)) {
        hits += 1;
      }
    }
  }
  return hits / (AA_GRID * AA_GRID);
}

/** Evaluate Mean Value Coordinates (MVC) harmonic Laplace color inside a closed `Face`. */
export function evalMvcDiffusionColor(p: readonly [number, number], face: EvaluatedFace): RgbaF64 {
  const n = face.boundaryPts.length;
  if (n === 0) return [0, 0, 0, 0];
  let wSum = 0.0;
  let acc0 = 0.0;
  let acc1 = 0.0;
  let acc2 = 0.0;
  let acc3 = 0.0;

  for (let i = 0; i < n; i++) {
    const prev = face.boundaryPts[(i + n - 1) % n];
    const curr = face.boundaryPts[i];
    const next = face.boundaryPts[(i + 1) % n];

    const dpx = prev[0] - p[0];
    const dpy = prev[1] - p[1];
    const dcx = curr[0] - p[0];
    const dcy = curr[1] - p[1];
    const dnx = next[0] - p[0];
    const dny = next[1] - p[1];

    const rCurr = Math.sqrt(dcx * dcx + dcy * dcy);
    if (rCurr < 1e-6) {
      const c = face.boundaryColors[i];
      return [c[0], c[1], c[2], c[3]];
    }

    const ang1 = Math.atan2(dpx * dcy - dpy * dcx, dpx * dcx + dpy * dcy);
    const ang2 = Math.atan2(dcx * dny - dcy * dnx, dcx * dnx + dcy * dny);
    const h1 = Math.min(Math.abs(ang1) * 0.5, 1.55);
    const h2 = Math.min(Math.abs(ang2) * 0.5, 1.55);
    const w = (Math.tan(h1) + Math.tan(h2)) / rCurr;
    const col = face.boundaryColors[i];
    acc0 += w * col[0];
    acc1 += w * col[1];
    acc2 += w * col[2];
    acc3 += w * col[3];
    wSum += w;
  }

  if (wSum <= 1e-12) {
    const c = face.boundaryColors[0];
    return [c[0], c[1], c[2], c[3]];
  }
  const inv = 1.0 / wSum;
  return [
    Math.max(0, Math.min(1, acc0 * inv)),
    Math.max(0, Math.min(1, acc1 * inv)),
    Math.max(0, Math.min(1, acc2 * inv)),
    Math.max(0, Math.min(1, acc3 * inv)),
  ];
}

/** Evaluate all vertices, rational edges, and closed faces after Stage 1 RK4 SVF `WarpDAG`. */
export function evaluateComplex(world: WorldStateV9, opts: RenderOptsV9): EvaluatedComplex {
  const { field: svfField } = evaluateWarpDag(world, opts);

  let minWx = Number.POSITIVE_INFINITY;
  let minWy = Number.POSITIVE_INFINITY;
  let maxWx = Number.NEGATIVE_INFINITY;
  let maxWy = Number.NEGATIVE_INFINITY;
  for (const v of world.complex.vertices) {
    const wx = v.x / SCALAR_UNIT;
    const wy = v.y / SCALAR_UNIT;
    if (wx - 1.0 < minWx) minWx = wx - 1.0;
    if (wy - 1.0 < minWy) minWy = wy - 1.0;
    if (wx + 1.0 > maxWx) maxWx = wx + 1.0;
    if (wy + 1.0 > maxWy) maxWy = wy + 1.0;
  }
  if (!Number.isFinite(minWx)) {
    minWx = 0.0;
    minWy = 0.0;
    maxWx = 1.0;
    maxWy = 1.0;
  }

  const usedGridCache = svfField.handles.length > MAX_DIRECT_SVF_HANDLES;
  const gridFwd = usedGridCache
    ? WarpGridCache32.bake(svfField, [minWx, minWy], [maxWx, maxWy], 1.0)
    : null;
  const gridInv = usedGridCache
    ? WarpGridCache32.bake(svfField, [minWx, minWy], [maxWx, maxWy], -1.0)
    : null;

  const warpPt = (p: Vec2): Vec2 =>
    gridFwd ? gridFwd.sampleWarped(p) : se2OdeFlowRk4(p, svfField, 1.0);

  const vRest = new Map<VertexId, { pt: Vec2; rho: number }>();
  const vScreen = new Map<VertexId, { pt: Vec2; rho: number }>();
  for (const v of world.complex.vertices) {
    const rest: Vec2 = [v.x / SCALAR_UNIT, v.y / SCALAR_UNIT];
    const rho = v.rho / SCALAR_UNIT;
    const warped = warpPt(rest);
    vRest.set(v.id, { pt: rest, rho });
    vScreen.set(v.id, { pt: worldToScreen(opts, warped), rho });
  }

  const edges: EvaluatedEdge[] = [];
  const edgeIndex = new Map<EdgeId, number>();
  for (let idx = 0; idx < world.complex.edges.length; idx++) {
    const e = world.complex.edges[idx];
    const s0 = vScreen.get(e.vStart);
    const s2 = vScreen.get(e.vEnd);
    if (!s0 || !s2) {
      throw new Error(`missing endpoint vertex for edge ${e.id}`);
    }
    const ctrlRest: Vec2 = [e.ctrlX / SCALAR_UNIT, e.ctrlY / SCALAR_UNIT];
    const p1 = worldToScreen(opts, warpPt(ctrlRest));
    const rho1 = e.ctrlRho / SCALAR_UNIT;
    const w = e.posWeight.value;

    const samples: Vec2[] = [];
    const radiiPx: number[] = [];
    const bbox = emptyScreenBBox();
    for (let s = 0; s <= CURVE_SUBDIV; s++) {
      const u = s / CURVE_SUBDIV;
      const pt = evalRationalBezier(s0.pt, p1, s2.pt, w, u);
      const rho = evalRationalScalar(s0.rho, rho1, s2.rho, w, u);
      const rad = Math.max(0.5, Math.min(256.0, opts.rUnitPx * Math.exp(rho)));
      expandScreenBBox(bbox, pt, rad + 2.0);
      samples.push(pt);
      radiiPx.push(rad);
    }

    edgeIndex.set(e.id, idx);
    edges.push({
      id: e.id,
      p0: s0.pt,
      p1,
      p2: s2.pt,
      w,
      rho0: s0.rho,
      rho1,
      rho2: s2.rho,
      colorStart: e.colorStart,
      colorEnd: e.colorEnd,
      samples,
      radiiPx,
      bbox,
    });
  }

  const faces: EvaluatedFace[] = [];
  const faceIndex = new Map<FaceId, number>();
  for (let idx = 0; idx < world.complex.faces.length; idx++) {
    const f = world.complex.faces[idx];
    const boundaryPts: Vec2[] = [];
    const boundaryColors: RgbaF64[] = [];
    const boundarySoftness: number[] = [];
    const screenBBox = emptyScreenBBox();
    const restBBox = emptyScreenBBox();

    for (const he of f.halfEdges) {
      const eIdx = edgeIndex.get(he.edge);
      if (eIdx === undefined) {
        throw new Error(`face ${f.id} references missing edge ${he.edge}`);
      }
      const evalE = edges[eIdx];
      const rawE = world.complex.edges[eIdx];
      const r0 = vRest.get(rawE.vStart);
      const r2 = vRest.get(rawE.vEnd);
      if (r0) expandScreenBBox(restBBox, r0.pt, 0.0);
      if (r2) expandScreenBBox(restBBox, r2.pt, 0.0);
      expandScreenBBox(restBBox, [rawE.ctrlX / SCALAR_UNIT, rawE.ctrlY / SCALAR_UNIT], 0.0);

      for (let step = 0; step < CURVE_SUBDIV; step++) {
        const sampleIdx = he.forward ? step : CURVE_SUBDIV - step;
        const u = sampleIdx / CURVE_SUBDIV;
        const pt = evalE.samples[sampleIdx];
        const bc = lerpBilateralColor(evalE.colorStart, evalE.colorEnd, u);
        const col = he.forward ? bc.left : bc.right;
        boundaryPts.push(pt);
        boundaryColors.push([col[0], col[1], col[2], col[3]]);
        boundarySoftness.push(bc.softness);
        expandScreenBBox(screenBBox, pt, 2.0 + bc.softness);
      }
    }

    faceIndex.set(f.id, idx);
    faces.push({
      id: f.id,
      fill: f.fill,
      boundaryPts,
      boundaryColors,
      boundarySoftness,
      restBBox,
      screenBBox,
    });
  }

  return {
    edges,
    edgeIndex,
    faces,
    faceIndex,
    svfField,
    usedGridCache,
    gridCacheInv: gridInv,
  };
}

/** 16×16 screen-space tile-culling acceleration grid (RFC-002 §1). */
export class TileGrid16 {
  public readonly tilesX: number;
  public readonly tilesY: number;
  public readonly tileEdges: number[][];
  public readonly tileFaces: number[][];

  constructor(tilesX: number, tilesY: number, tileEdges: number[][], tileFaces: number[][]) {
    this.tilesX = tilesX;
    this.tilesY = tilesY;
    this.tileEdges = tileEdges;
    this.tileFaces = tileFaces;
  }

  static build(width: number, height: number, evalC: EvaluatedComplex): TileGrid16 {
    const tilesX = Math.max(1, Math.ceil(width / CULL_TILE_SIZE));
    const tilesY = Math.max(1, Math.ceil(height / CULL_TILE_SIZE));
    const count = tilesX * tilesY;
    const tileEdges: number[][] = Array.from({ length: count }, () => []);
    const tileFaces: number[][] = Array.from({ length: count }, () => []);

    for (let ei = 0; ei < evalC.edges.length; ei++) {
      const bb = evalC.edges[ei].bbox;
      if (!isValidScreenBBox(bb)) continue;
      const tx0 = Math.min(tilesX - 1, Math.floor(Math.max(0, Math.floor(bb.minX)) / CULL_TILE_SIZE));
      const ty0 = Math.min(tilesY - 1, Math.floor(Math.max(0, Math.floor(bb.minY)) / CULL_TILE_SIZE));
      const tx1 = Math.min(tilesX - 1, Math.floor(Math.max(0, Math.ceil(bb.maxX)) / CULL_TILE_SIZE));
      const ty1 = Math.min(tilesY - 1, Math.floor(Math.max(0, Math.ceil(bb.maxY)) / CULL_TILE_SIZE));
      for (let ty = ty0; ty <= ty1; ty++) {
        for (let tx = tx0; tx <= tx1; tx++) {
          tileEdges[ty * tilesX + tx].push(ei);
        }
      }
    }

    for (let fi = 0; fi < evalC.faces.length; fi++) {
      const bb = evalC.faces[fi].screenBBox;
      if (!isValidScreenBBox(bb)) continue;
      const tx0 = Math.min(tilesX - 1, Math.floor(Math.max(0, Math.floor(bb.minX)) / CULL_TILE_SIZE));
      const ty0 = Math.min(tilesY - 1, Math.floor(Math.max(0, Math.floor(bb.minY)) / CULL_TILE_SIZE));
      const tx1 = Math.min(tilesX - 1, Math.floor(Math.max(0, Math.ceil(bb.maxX)) / CULL_TILE_SIZE));
      const ty1 = Math.min(tilesY - 1, Math.floor(Math.max(0, Math.ceil(bb.maxY)) / CULL_TILE_SIZE));
      for (let ty = ty0; ty <= ty1; ty++) {
        for (let tx = tx0; tx <= tx1; tx++) {
          tileFaces[ty * tilesX + tx].push(fi);
        }
      }
    }

    return new TileGrid16(tilesX, tilesY, tileEdges, tileFaces);
  }

  tileIndex(x: number, y: number): number {
    const tx = Math.min(this.tilesX - 1, Math.floor(x / CULL_TILE_SIZE));
    const ty = Math.min(this.tilesY - 1, Math.floor(y / CULL_TILE_SIZE));
    return ty * this.tilesX + tx;
  }
}

// ---------------------------------------------------------------------------
// Stage 3: SceneTree Pre-Order Compositing, Orthogonal clipFace & 4-State BlendMode
// ---------------------------------------------------------------------------

export function premulRgba(c: readonly [number, number, number, number]): RgbaF64 {
  const a = Math.max(0, Math.min(1, c[3]));
  return [
    Math.max(0, Math.min(1, c[0])) * a,
    Math.max(0, Math.min(1, c[1])) * a,
    Math.max(0, Math.min(1, c[2])) * a,
    a,
  ];
}

/**
 * Exact RFC-002 §5 minimal 4-state `BlendMode` in linear premultiplied RGBA:
 * - `normal`:   `S*alpha + D*(1 - Sa*alpha)`
 * - `multiply`: `(S*D)*alpha + S*alpha*(1 - Da) + D*(1 - Sa*alpha)`
 * - `screen`:   `(S + D - S*D)*alpha + D*(1 - alpha)`
 * - `add`:      `min(1, S*alpha + D)`
 */
export function blendPremul(
  src: readonly [number, number, number, number],
  dst: readonly [number, number, number, number],
  alpha: number,
  mode: BlendMode,
): RgbaF64 {
  const a = Math.max(0, Math.min(1, alpha));
  if (a <= 0 || (src[0] === 0 && src[1] === 0 && src[2] === 0 && src[3] === 0)) {
    return [dst[0], dst[1], dst[2], dst[3]];
  }
  const sa = src[3] * a;
  const da = dst[3];
  const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

  switch (mode) {
    case 'normal': {
      const inv = 1.0 - sa;
      return [
        clamp01(src[0] * a + dst[0] * inv),
        clamp01(src[1] * a + dst[1] * inv),
        clamp01(src[2] * a + dst[2] * inv),
        clamp01(sa + da * inv),
      ];
    }
    case 'multiply': {
      const invSa = 1.0 - sa;
      const invDa = 1.0 - da;
      return [
        clamp01(src[0] * dst[0] * a + src[0] * a * invDa + dst[0] * invSa),
        clamp01(src[1] * dst[1] * a + src[1] * a * invDa + dst[1] * invSa),
        clamp01(src[2] * dst[2] * a + src[2] * a * invDa + dst[2] * invSa),
        clamp01(sa + da * invSa),
      ];
    }
    case 'screen': {
      const oma = 1.0 - a;
      return [
        clamp01((src[0] + dst[0] - src[0] * dst[0]) * a + dst[0] * oma),
        clamp01((src[1] + dst[1] - src[1] * dst[1]) * a + dst[1] * oma),
        clamp01((src[2] + dst[2] - src[2] * dst[2]) * a + dst[2] * oma),
        clamp01((src[3] + da - src[3] * da) * a + da * oma),
      ];
    }
    case 'add':
      return [
        clamp01(src[0] * a + dst[0]),
        clamp01(src[1] * a + dst[1]),
        clamp01(src[2] * a + dst[2]),
        clamp01(sa + da),
      ];
  }
}

function shadeFaceAt(
  px: number,
  py: number,
  face: EvaluatedFace,
  evalC: EvaluatedComplex,
  opts: RenderOptsV9,
): RgbaF64 {
  switch (face.fill.kind) {
    case 'solid':
      return premulRgba(face.fill.color);
    case 'diffusionHarmonic':
      return premulRgba(evalMvcDiffusionColor([px, py], face));
    case 'matterTexture': {
      const tex = opts.textures.get(face.fill.matterId);
      if (!tex) return [0, 0, 0, 0];
      const wPt = screenToWorld(opts, [px, py]);
      const restPt = evalC.gridCacheInv
        ? evalC.gridCacheInv.sampleWarped(wPt)
        : se2OdeFlowRk4(wPt, evalC.svfField, -1.0);
      const spanX = Math.max(face.restBBox.maxX - face.restBBox.minX, 1e-6);
      const spanY = Math.max(face.restBBox.maxY - face.restBBox.minY, 1e-6);
      const u = (restPt[0] - face.restBBox.minX) / spanX;
      const v = (restPt[1] - face.restBBox.minY) / spanY;
      return premulRgba(sampleBitmapBilinear(tex, u, v));
    }
  }
}

function rgbaEq(a: RgbaF64, b: RgbaF64): boolean {
  return a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3];
}

function evalPayloadAtPixel(
  x: number,
  y: number,
  payload: DrawPayload,
  evalC: EvaluatedComplex,
  tileEdges: readonly number[] | null,
  tileFaces: readonly number[] | null,
  opts: RenderOptsV9,
): RgbaF64 {
  const cx = x + 0.5;
  const cy = y + 0.5;

  if (payload.kind === 'empty' || payload.kind === 'matterVisual') {
    return [0, 0, 0, 0];
  }

  if (payload.kind === 'faces') {
    const active: number[] = [];
    for (const fid of payload.faceIds) {
      const fi = evalC.faceIndex.get(fid);
      if (fi === undefined) continue;
      if (tileFaces && !tileFaces.includes(fi)) continue;
      const bb = evalC.faces[fi].screenBBox;
      if (x + 1.0 >= bb.minX && x <= bb.maxX && y + 1.0 >= bb.minY && y <= bb.maxY) {
        active.push(fi);
      }
    }
    if (active.length === 0) return [0, 0, 0, 0];

    let acc0 = 0.0;
    let acc1 = 0.0;
    let acc2 = 0.0;
    let acc3 = 0.0;
    const shadedCache: Array<RgbaF64 | null> = new Array(active.length).fill(null);

    for (let sy = 0; sy < AA_GRID; sy++) {
      const py = y + (sy + 0.5) / AA_GRID;
      for (let sx = 0; sx < AA_GRID; sx++) {
        const px = x + (sx + 0.5) / AA_GRID;
        let winner = -1;
        for (let localI = 0; localI < active.length; localI++) {
          if (pointInFaceExact(px, py, evalC.faces[active[localI]].boundaryPts)) {
            winner = localI;
          }
        }
        if (winner >= 0) {
          let col = shadedCache[winner];
          if (!col) {
            col = shadeFaceAt(cx, cy, evalC.faces[active[winner]], evalC, opts);
            shadedCache[winner] = col;
          }
          acc0 += col[0];
          acc1 += col[1];
          acc2 += col[2];
          acc3 += col[3];
        }
      }
    }
    const inv = 1.0 / (AA_GRID * AA_GRID);
    return [acc0 * inv, acc1 * inv, acc2 * inv, acc3 * inv];
  }

  // payload.kind === 'edges'
  let out: RgbaF64 = [0, 0, 0, 0];
  for (const eid of payload.edgeIds) {
    const ei = evalC.edgeIndex.get(eid);
    if (ei === undefined) continue;
    if (tileEdges && !tileEdges.includes(ei)) continue;
    const e = evalC.edges[ei];
    if (cx < e.bbox.minX || cx > e.bbox.maxX || cy < e.bbox.minY || cy > e.bbox.maxY) {
      continue;
    }
    const hit = evalEdgeCapsuleSdf([cx, cy], e);
    const cov = Math.max(0.0, Math.min(1.0, 0.5 - hit.dist));
    if (cov <= 0.0) continue;
    const bc = lerpBilateralColor(e.colorStart, e.colorEnd, hit.uStar);
    let colRaw: RgbaF64;
    if (rgbaEq(bc.left, bc.right)) {
      colRaw = bc.left;
    } else {
      const soft = Math.max(bc.softness, 0.5);
      const t = Math.max(0.0, Math.min(1.0, (hit.vRatio * 0.5) / Math.max(soft / 4.0, 0.25) + 0.5));
      colRaw = [
        bc.right[0] * (1.0 - t) + bc.left[0] * t,
        bc.right[1] * (1.0 - t) + bc.left[1] * t,
        bc.right[2] * (1.0 - t) + bc.left[2] * t,
        bc.right[3] * (1.0 - t) + bc.left[3] * t,
      ];
    }
    const src = premulRgba(colRaw);
    out = blendPremul(src, out, cov, 'normal');
  }
  return out;
}

function compositeSceneNode(
  x: number,
  y: number,
  node: SceneNode,
  parentClip: number,
  dst: RgbaF64,
  evalC: EvaluatedComplex,
  tileEdges: readonly number[] | null,
  tileFaces: readonly number[] | null,
  opts: RenderOptsV9,
): RgbaF64 {
  if (!node.visible || node.opacity === 0 || parentClip <= 0.0) return dst;

  let localClip = 1.0;
  if (node.clipFace !== null) {
    const fi = evalC.faceIndex.get(node.clipFace);
    localClip = fi !== undefined ? evalFaceCoverage4x4(x, y, evalC.faces[fi]) : 0.0;
  }
  const effClip = parentClip * localClip;
  if (effClip <= 0.0) return dst;

  const nodeAlpha = (node.opacity / 1000.0) * effClip;
  const payloadCol = evalPayloadAtPixel(x, y, node.payload, evalC, tileEdges, tileFaces, opts);
  let cur = blendPremul(payloadCol, dst, nodeAlpha, node.blend);

  for (const child of node.children) {
    cur = compositeSceneNode(x, y, child, effClip, cur, evalC, tileEdges, tileFaces, opts);
  }
  return cur;
}

export function linearToU8(v: number): number {
  const clamped = v < 0 ? 0 : v > 1 ? 1 : v;
  return Math.floor(clamped * 255.0 + 0.5);
}

function rasterizeRect(
  img: ImageV9,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  world: WorldStateV9,
  evalC: EvaluatedComplex,
  grid: TileGrid16 | null,
  opts: RenderOptsV9,
): void {
  const bg = premulRgba(opts.background);
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      let te: readonly number[] | null = null;
      let tf: readonly number[] | null = null;
      if (grid) {
        const ti = grid.tileIndex(x, y);
        te = grid.tileEdges[ti];
        tf = grid.tileFaces[ti];
      }
      const color = compositeSceneNode(x, y, world.scene, 1.0, bg, evalC, te, tf, opts);
      setPixelV9(img, x, y, [
        linearToU8(color[0]),
        linearToU8(color[1]),
        linearToU8(color[2]),
        linearToU8(color[3]),
      ]);
    }
  }
}

/** Full-frame deterministic CPU oracle render of a v9.0 `WorldStateV9`. */
export function renderWorldCpu(world: WorldStateV9, opts: RenderOptsV9): ImageV9 {
  const wasm = getMo2dWasm();
  if (wasm) {
    return wasm.renderWorldCpu(world, opts);
  }
  validateWorldWellFormed(world);
  const evalC = evaluateComplex(world, opts);
  const grid = opts.enableTileCulling ? TileGrid16.build(opts.width, opts.height, evalC) : null;
  const img = createImageV9(opts.width, opts.height);
  rasterizeRect(img, 0, 0, opts.width, opts.height, world, evalC, grid, opts);
  return img;
}

// ---------------------------------------------------------------------------
// Clean-Room 64×32 Incremental Damage Rendering (RFC-002 §5 & architecture.md §2)
// ---------------------------------------------------------------------------

export interface DamageRenderStats {
  readonly totalTiles: number;
  readonly dirtyTiles: number;
  readonly fullRedraw: boolean;
}

function optsKey(opts: RenderOptsV9): string {
  const texKeys = [...opts.textures.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([k, t]) => `${k}:${t.width}x${t.height}:${t.rgba.length}`);
  return JSON.stringify({
    w: opts.width,
    h: opts.height,
    ox: opts.originX,
    oy: opts.originY,
    ppu: opts.pxPerUnit,
    ru: opts.rUnitPx,
    bg: opts.background,
    eh: opts.extraHandles,
    sbw: opts.svfBackgroundWeight,
    tc: opts.enableTileCulling,
    tex: texKeys,
  });
}

function vertexEq(a: Vertex | undefined, b: Vertex): boolean {
  if (!a) return false;
  return (
    a.id === b.id &&
    a.x === b.x &&
    a.y === b.y &&
    a.rho === b.rho &&
    a.prevX === b.prevX &&
    a.prevY === b.prevY &&
    a.prevRho === b.prevRho &&
    a.topoEpoch === b.topoEpoch
  );
}

function edgeEq(a: CurveEdge | undefined, b: CurveEdge): boolean {
  if (!a) return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

function faceEq(a: Face | undefined, b: Face): boolean {
  if (!a) return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Clean-room 64×32 damage-tile tracker producing output **100% byte-identical**
 * to `renderWorldCpu`, while performing **0% work on idle frames**.
 */
export class DamageRenderer64x32 {
  private framebuffer: ImageV9 | null = null;
  private prevWorld: WorldStateV9 | null = null;
  private prevWorldJson: string | null = null;
  private prevOptsKey: string | null = null;
  private prevEdgeBBoxes: Map<EdgeId, ScreenBBox> = new Map();
  private prevFaceBBoxes: Map<FaceId, ScreenBBox> = new Map();

  renderDamaged(world: WorldStateV9, opts: RenderOptsV9): { image: ImageV9; stats: DamageRenderStats } {
    validateWorldWellFormed(world);
    const tilesX = Math.max(1, Math.ceil(opts.width / DAMAGE_TILE_W));
    const tilesY = Math.max(1, Math.ceil(opts.height / DAMAGE_TILE_H));
    const totalTiles = tilesX * tilesY;

    const curOptsKey = optsKey(opts);
    const curWorldJson = JSON.stringify(world);

    // Fast idle check: identical world + identical render options => 0% work!
    if (
      this.framebuffer &&
      this.prevWorldJson === curWorldJson &&
      this.prevOptsKey === curOptsKey
    ) {
      return {
        image: cloneImageV9(this.framebuffer),
        stats: { totalTiles, dirtyTiles: 0, fullRedraw: false },
      };
    }

    const evalC = evaluateComplex(world, opts);
    const grid = opts.enableTileCulling ? TileGrid16.build(opts.width, opts.height, evalC) : null;

    const curEdgeBBoxes = new Map<EdgeId, ScreenBBox>();
    for (const e of evalC.edges) curEdgeBBoxes.set(e.id, e.bbox);
    const curFaceBBoxes = new Map<FaceId, ScreenBBox>();
    for (const f of evalC.faces) curFaceBBoxes.set(f.id, f.screenBBox);

    const needFull =
      !this.framebuffer ||
      !this.prevWorld ||
      this.framebuffer.width !== opts.width ||
      this.framebuffer.height !== opts.height ||
      this.prevOptsKey !== curOptsKey ||
      JSON.stringify(this.prevWorld.matters) !== JSON.stringify(world.matters) ||
      JSON.stringify(this.prevWorld.warpEdges) !== JSON.stringify(world.warpEdges) ||
      JSON.stringify(this.prevWorld.scene) !== JSON.stringify(world.scene);

    if (needFull) {
      const img = createImageV9(opts.width, opts.height);
      rasterizeRect(img, 0, 0, opts.width, opts.height, world, evalC, grid, opts);
      this.framebuffer = cloneImageV9(img);
      this.prevWorld = world;
      this.prevWorldJson = curWorldJson;
      this.prevOptsKey = curOptsKey;
      this.prevEdgeBBoxes = curEdgeBBoxes;
      this.prevFaceBBoxes = curFaceBBoxes;
      return {
        image: img,
        stats: { totalTiles, dirtyTiles: totalTiles, fullRedraw: true },
      };
    }

    const pw = this.prevWorld!;
    const prevVertMap = new Map<VertexId, Vertex>(pw.complex.vertices.map((v) => [v.id, v]));
    const curVertMap = new Map<VertexId, Vertex>(world.complex.vertices.map((v) => [v.id, v]));
    const changedVerts = new Set<VertexId>();
    for (const v of world.complex.vertices) {
      if (!vertexEq(prevVertMap.get(v.id), v)) changedVerts.add(v.id);
    }
    for (const v of pw.complex.vertices) {
      if (!curVertMap.has(v.id)) changedVerts.add(v.id);
    }

    const prevEdgeMap = new Map<EdgeId, CurveEdge>(pw.complex.edges.map((e) => [e.id, e]));
    const curEdgeMap = new Map<EdgeId, CurveEdge>(world.complex.edges.map((e) => [e.id, e]));
    const dirtyBoxes: ScreenBBox[] = [];
    const changedEdges = new Set<EdgeId>();

    for (const e of world.complex.edges) {
      if (
        !edgeEq(prevEdgeMap.get(e.id), e) ||
        changedVerts.has(e.vStart) ||
        changedVerts.has(e.vEnd)
      ) {
        changedEdges.add(e.id);
        const cb = curEdgeBBoxes.get(e.id);
        if (cb) dirtyBoxes.push(cb);
        const pb = this.prevEdgeBBoxes.get(e.id);
        if (pb) dirtyBoxes.push(pb);
      }
    }
    for (const e of pw.complex.edges) {
      if (!curEdgeMap.has(e.id)) {
        changedEdges.add(e.id);
        const pb = this.prevEdgeBBoxes.get(e.id);
        if (pb) dirtyBoxes.push(pb);
      }
    }

    const prevFaceMap = new Map<FaceId, Face>(pw.complex.faces.map((f) => [f.id, f]));
    const curFaceMap = new Map<FaceId, Face>(world.complex.faces.map((f) => [f.id, f]));
    for (const f of world.complex.faces) {
      if (!faceEq(prevFaceMap.get(f.id), f) || f.halfEdges.some((he) => changedEdges.has(he.edge))) {
        const cb = curFaceBBoxes.get(f.id);
        if (cb) dirtyBoxes.push(cb);
        const pb = this.prevFaceBBoxes.get(f.id);
        if (pb) dirtyBoxes.push(pb);
      }
    }
    for (const f of pw.complex.faces) {
      if (!curFaceMap.has(f.id)) {
        const pb = this.prevFaceBBoxes.get(f.id);
        if (pb) dirtyBoxes.push(pb);
      }
    }

    const dirtyMask = new Uint8Array(totalTiles);
    for (const b of dirtyBoxes) {
      if (!isValidScreenBBox(b)) continue;
      const tx0 = Math.min(tilesX - 1, Math.floor(Math.max(0, Math.floor(b.minX)) / DAMAGE_TILE_W));
      const ty0 = Math.min(tilesY - 1, Math.floor(Math.max(0, Math.floor(b.minY)) / DAMAGE_TILE_H));
      const tx1 = Math.min(tilesX - 1, Math.floor(Math.max(0, Math.ceil(b.maxX)) / DAMAGE_TILE_W));
      const ty1 = Math.min(tilesY - 1, Math.floor(Math.max(0, Math.ceil(b.maxY)) / DAMAGE_TILE_H));
      for (let ty = ty0; ty <= ty1; ty++) {
        for (let tx = tx0; tx <= tx1; tx++) {
          dirtyMask[ty * tilesX + tx] = 1;
        }
      }
    }

    let dirtyTiles = 0;
    const fb = this.framebuffer!;
    for (let ty = 0; ty < tilesY; ty++) {
      for (let tx = 0; tx < tilesX; tx++) {
        if (dirtyMask[ty * tilesX + tx]) {
          dirtyTiles += 1;
          const x0 = tx * DAMAGE_TILE_W;
          const y0 = ty * DAMAGE_TILE_H;
          const x1 = Math.min(x0 + DAMAGE_TILE_W, opts.width);
          const y1 = Math.min(y0 + DAMAGE_TILE_H, opts.height);
          rasterizeRect(fb, x0, y0, x1, y1, world, evalC, grid, opts);
        }
      }
    }

    this.prevWorld = world;
    this.prevWorldJson = curWorldJson;
    this.prevOptsKey = curOptsKey;
    this.prevEdgeBBoxes = curEdgeBBoxes;
    this.prevFaceBBoxes = curFaceBBoxes;

    return {
      image: cloneImageV9(fb),
      stats: { totalTiles, dirtyTiles, fullRedraw: false },
    };
  }
}

// ---------------------------------------------------------------------------
// CPU / GPU Pixel Parity Metric (RFC-002 & architecture.md §2)
// ---------------------------------------------------------------------------

export interface ParityReportV9 {
  readonly checked: number;
  readonly withinTol: number;
  readonly worst: number;
  readonly diffs: readonly number[];
  readonly rateWithinTol: number;
  readonly p99: number;
}

export function parityReportV9(
  cpu: ImageV9,
  gpu: ImageV9,
  gridStep = 1,
  tol = 2,
): ParityReportV9 {
  const w = Math.min(cpu.width, gpu.width);
  const h = Math.min(cpu.height, gpu.height);
  const step = Math.max(1, gridStep);
  const diffs: number[] = [];
  let withinTol = 0;
  let worst = 0;

  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const a = getPixelV9(cpu, x, y);
      const b = getPixelV9(gpu, x, y);
      const sw = Math.max(
        Math.abs(a[0] - b[0]),
        Math.abs(a[1] - b[1]),
        Math.abs(a[2] - b[2]),
        Math.abs(a[3] - b[3]),
      );
      if (sw > worst) worst = sw;
      if (sw <= tol) withinTol += 1;
      diffs.push(sw);
    }
  }
  diffs.sort((a, b) => a - b);
  const checked = diffs.length;
  const p99 = checked > 0 ? diffs[Math.floor((99 * (checked - 1)) / 100)] : 0;
  return {
    checked,
    withinTol,
    worst,
    diffs,
    rateWithinTol: checked > 0 ? withinTol / checked : 0,
    p99,
  };
}
