// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * Driver-Mode Read-Only AE Filmstrip Thumbnail Cache (`O(1)` blitting during playback/scrubbing).
 *
 * Under Whitepaper v9.0 Axiom 4 (`driver_preserves_private_rig`), Driver capability cannot mutate
 * private geometry or keyframes. Each `FrameSelector` slot therefore produces a pure, deterministic
 * thumbnail sequence keyed ONLY by `(assetId, geometryFingerprint, selectorId, timelineId)` —
 * intentionally excluding `world.opLog.length` and live `portValues` so Driver scrubbing hits the
 * cache in `O(1)` without re-baking. Thumbnails are isolated (`weight=1000` for this slot, `0` for
 * siblings) and baked progressively across frames so multi-slot selectors never freeze the UI.
 */

import {
  type PortId,
  type Scalar,
  type StageControllerV9,
  type TimelineFilmstripSpec,
  type WorldStateV9,
} from '../../mo2d-ts/src/index.ts';
import { drawSceneTreeProduction } from './stage_renderer.ts';

interface CachedStrip {
  readonly canvas: HTMLCanvasElement;
  readonly cellCount: number;
  readonly cellW: number;
  readonly cellH: number;
  readonly dpr: number;
  nextCell: number;
}

const MAX_CACHE_ENTRIES = 20;
const CELLS_PER_FRAME_BUDGET = 2;

/**
 * Compute a deterministic fingerprint strictly over private topology & geometry.
 * Intentionally excludes `opLog.length` and live `portValues` so Driver-mode `drivePort`
 * scrubbing never invalidates cached AE filmstrip thumbnails.
 */
export function fingerprintWorldGeometry(world: WorldStateV9): string {
  let h = 2166136261 >>> 0;
  const mix = (n: number): void => {
    h ^= n | 0;
    h = Math.imul(h, 16777619) >>> 0;
  };
  mix(world.complex.vertices.length);
  mix(world.complex.edges.length);
  mix(world.complex.faces.length);
  for (const v of world.complex.vertices) {
    mix(v.x);
    mix(v.y);
    mix(v.rho);
    mix(v.topoEpoch);
  }
  for (const e of world.complex.edges) {
    mix(e.ctrlX);
    mix(e.ctrlY);
    mix(e.topoEpoch);
  }
  const mixNode = (n: WorldStateV9['scene']): void => {
    mix(n.id);
    mix(n.visible ? 1 : 0);
    mix(n.opacity);
    for (const c of n.children) mixNode(c);
  };
  mixNode(world.scene);
  return h.toString(36);
}

export class FilmstripCache {
  private readonly cache = new Map<string, CachedStrip>();
  private hasPendingWork = false;

  /** True if any requested strip still has cells waiting to be baked in subsequent frames. */
  public get isBaking(): boolean {
    return this.hasPendingWork;
  }

  public beginFrame(): void {
    this.hasPendingWork = false;
  }

  public getOrBakeStrip(
    controller: StageControllerV9,
    spec: TimelineFilmstripSpec,
    stripWidthPx: number,
    innerHeightPx: number,
    dpr: number,
  ): CachedStrip {
    const cellCount = Math.max(5, Math.min(9, Math.round(stripWidthPx / 62)));
    const cellW = Math.max(36, Math.round(stripWidthPx / cellCount));
    const cellH = Math.max(24, Math.round(innerHeightPx));
    const clampedDpr = Math.min(2, Math.max(1, dpr));
    const geomSig = fingerprintWorldGeometry(controller.world);
    const overridesKey = spec.sampleOverrides
      ? Object.entries(spec.sampleOverrides)
          .sort((a, b) => Number(a[0]) - Number(b[0]))
          .map(([k, v]) => `${k}=${v}`)
          .join(',')
      : '';
    const selKey = spec.selectorId !== undefined ? `s=${spec.selectorId}|` : '';
    const key = `${controller.currentAssetId}|${geomSig}|${selKey}tl=${spec.timelineId}|p=${spec.scrubPort}|${overridesKey}|${cellCount}x${cellW}x${cellH}@${clampedDpr}`;

    let entry = this.cache.get(key);
    if (entry) {
      // Refresh LRU order
      this.cache.delete(key);
      this.cache.set(key, entry);
    } else {
      const off = document.createElement('canvas');
      off.width = Math.round(cellCount * cellW * clampedDpr);
      off.height = Math.round(cellH * clampedDpr);
      const octx = off.getContext('2d')!;
      octx.scale(clampedDpr, clampedDpr);
      // Dark cinema emulsion background for unbaked placeholder cells
      octx.fillStyle = '#090e1a';
      octx.fillRect(0, 0, cellCount * cellW, cellH);

      entry = {
        canvas: off,
        cellCount,
        cellW,
        cellH,
        dpr: clampedDpr,
        nextCell: 0,
      };
      if (this.cache.size >= MAX_CACHE_ENTRIES) {
        const oldest = this.cache.keys().next().value;
        if (oldest !== undefined) this.cache.delete(oldest);
      }
      this.cache.set(key, entry);
    }

    // Progressive isolated baking: at most CELLS_PER_FRAME_BUDGET cells per frame so UI stays 60 FPS
    if (entry.nextCell < entry.cellCount) {
      const octx = entry.canvas.getContext('2d')!;
      octx.save();
      octx.setTransform(entry.dpr, 0, 0, entry.dpr, 0, 0);

      const scrubPortSpec = controller.world.publicPorts.find((p) => p.portId === spec.scrubPort);
      const minVal = scrubPortSpec?.minVal ?? 0;
      const maxVal = scrubPortSpec?.maxVal ?? 1000;
      const pxPerUnit = Math.min(entry.cellW, entry.cellH) * 0.42;

      const endCell = Math.min(entry.cellCount, entry.nextCell + CELLS_PER_FRAME_BUDGET);
      for (let i = entry.nextCell; i < endCell; i++) {
        const tNorm = entry.cellCount > 1 ? i / (entry.cellCount - 1) : 0;
        const sampleVal = Math.round(minVal + (maxVal - minVal) * tNorm);
        const overrides: Record<PortId, Scalar> = {
          ...(spec.sampleOverrides ?? {}),
          [spec.scrubPort]: sampleVal,
        };
        const isolatedSlot =
          spec.selectorId !== undefined
            ? {
                selectorId: spec.selectorId,
                timelineId: spec.timelineId,
                frameTick: Math.round(tNorm * 1000),
              }
            : undefined;
        const sample = controller.evaluateSampleFrame(
          overrides,
          entry.cellW,
          entry.cellH,
          pxPerUnit,
          isolatedSlot,
        );

        octx.save();
        octx.beginPath();
        octx.rect(i * entry.cellW + 1, 1, entry.cellW - 2, entry.cellH - 2);
        octx.clip();
        octx.translate(i * entry.cellW, 0);

        octx.fillStyle = '#0e1627';
        octx.fillRect(0, 0, entry.cellW, entry.cellH);

        drawSceneTreeProduction(
          octx,
          sample.view.renderWorld.scene,
          sample.evalC,
          sample.view,
          6,
          1.0,
        );
        octx.restore();

        if (i > 0) {
          octx.strokeStyle = 'rgba(2, 6, 23, 0.92)';
          octx.lineWidth = 1.5;
          octx.beginPath();
          octx.moveTo(i * entry.cellW, 0);
          octx.lineTo(i * entry.cellW, entry.cellH);
          octx.stroke();
        }
      }
      octx.restore();
      entry.nextCell = endCell;
      if (entry.nextCell < entry.cellCount) {
        this.hasPendingWork = true;
      }
    }

    return entry;
  }

  public clear(): void {
    this.cache.clear();
    this.hasPendingWork = false;
  }
}

export interface DrawFilmstripParams {
  readonly ctx: CanvasRenderingContext2D;
  readonly controller: StageControllerV9;
  readonly cache: FilmstripCache;
  readonly spec: TimelineFilmstripSpec;
  readonly x: number;
  readonly centerY: number;
  readonly width: number;
  readonly height: number;
  readonly colorHex: string;
  readonly keyframes?: readonly number[];
  readonly dpr: number;
  readonly drawInlineRingCursor: boolean;
  readonly effectiveWeight?: number;
}

/**
 * Draw an AE-style camera filmstrip (dark celluloid housing, top/bottom sprocket holes,
 * cached isolated thumbnail frames, keyframe dots, and viewfinder selection highlight).
 */
export function drawAeFilmstrip(params: DrawFilmstripParams): void {
  const {
    ctx,
    controller,
    cache,
    spec,
    x,
    centerY,
    width,
    height,
    colorHex,
    keyframes,
    dpr,
    drawInlineRingCursor,
    effectiveWeight,
  } = params;

  const topY = Math.round(centerY - height / 2);
  const sprocketBarH = 6;
  const innerY = topY + sprocketBarH;
  const innerH = Math.max(16, height - sprocketBarH * 2);
  const strip = cache.getOrBakeStrip(controller, spec, width, innerH, dpr);

  ctx.save();

  // 1. Dark cinema celluloid body
  ctx.fillStyle = 'rgba(6, 10, 18, 0.94)';
  ctx.strokeStyle = spec.weight > 0 ? colorHex : 'rgba(148, 163, 184, 0.42)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(x, topY, width, height, 4);
  ctx.fill();
  ctx.stroke();

  // 2. Top & bottom 35mm sprocket perforations
  const holeW = 4.5;
  const holeH = 2.6;
  const holeStep = 11;
  ctx.fillStyle = 'rgba(148, 163, 184, 0.34)';
  for (let hx = x + 6; hx < x + width - 8; hx += holeStep) {
    ctx.fillRect(hx, topY + 1.7, holeW, holeH);
    ctx.fillRect(hx, topY + height - sprocketBarH + 1.7, holeW, holeH);
  }

  // 3. Blit cached isolated thumbnails (`O(1)` drawImage)
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 1, innerY, width - 2, innerH);
  ctx.clip();
  ctx.globalAlpha = spec.weight > 0 ? 0.96 : 0.45;
  ctx.drawImage(strip.canvas, x + 1, innerY, width - 2, innerH);
  ctx.restore();

  // 4. Keyframe circle markers along the top celluloid margin
  if (keyframes && keyframes.length > 0) {
    for (const kf of keyframes) {
      const kx = x + Math.max(0, Math.min(1, kf)) * width;
      ctx.fillStyle = '#090e1a';
      ctx.strokeStyle = spec.weight > 0 ? colorHex : 'rgba(148, 163, 184, 0.65)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(kx, topY + 3, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  // 5. Current/selected frame viewfinder bracket on the filmstrip
  const clampedPhase = Math.max(0, Math.min(1, spec.phase));
  const cursorX = x + clampedPhase * width;
  const cellSpan = Math.max(20, width / strip.cellCount);
  const frameX = Math.max(x + 1, Math.min(x + width - cellSpan - 1, cursorX - cellSpan / 2));

  ctx.strokeStyle = spec.weight > 0 ? colorHex : 'rgba(148, 163, 184, 0.65)';
  ctx.lineWidth = 1.8;
  ctx.strokeRect(frameX, innerY + 0.5, cellSpan, innerH - 1);

  // Subtle vertical playhead hairline inside the viewfinder
  ctx.strokeStyle = spec.weight > 0 ? 'rgba(248, 250, 252, 0.85)' : 'rgba(148, 163, 184, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(cursorX, topY + 1);
  ctx.lineTo(cursorX, topY + height - 1);
  ctx.stroke();

  // 6. Optional inline selected-frame dot + 0°–360° weight ring (shows effective normalized weight when capped)
  if (drawInlineRingCursor) {
    const rawRatio = Math.max(0, Math.min(1, spec.weight / 1000));
    const effRatio = Math.max(0, Math.min(1, (effectiveWeight ?? spec.weight) / 1000));
    const ringR = 11.5;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.30)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(cursorX, centerY, ringR, 0, Math.PI * 2);
    ctx.stroke();

    // Faint outer indicator if raw weight exceeds normalized effective weight (simplex cap)
    if (rawRatio > effRatio + 0.01) {
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.25)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([2, 2]);
      ctx.beginPath();
      ctx.arc(cursorX, centerY, ringR + 3, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * rawRatio);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (effRatio > 0.001) {
      ctx.strokeStyle = colorHex;
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cursorX, centerY, ringR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * effRatio);
      ctx.stroke();
    }

    ctx.fillStyle = rawRatio <= 0.001 ? '#0f172a' : colorHex;
    ctx.strokeStyle = rawRatio <= 0.001 ? 'rgba(148, 163, 184, 0.72)' : '#0a0f19';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(cursorX, centerY, 5.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}
