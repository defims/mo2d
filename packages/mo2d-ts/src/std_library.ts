// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * mo2d v9.0 Standard `Matter` Library & Starter `@std/*` `EncapsulatedAsset` Pack (RFC-003).
 *
 * 1:1 TypeScript mirror of `engine/src/v9/std_library.rs`, covering:
 * - RFC-003 §4: Runtime evaluators & `Visualizable` 2D control-line projections for all 7
 *   standard `Matter` modules (`SphereRig`, `Skeleton`, `Stage3D`, `Timeline`, `Particle`,
 *   `Bitmap`, and explicitly decoupled stateful `PhysicsStep` with checkpoint cache replay).
 * - RFC-003 §5: All 8 canonical `@std/*` starter `EncapsulatedAsset` presets with exact
 *   normative `PublicInterface` (`Driver` ports), `WorldStateV9` materialization, pure
 *   port-driven evaluation (`evaluateWorldWithPorts`), and v1 -> v2 artwork overhaul
 *   preserving `Driver` script compatibility (`worldUpgrade_preserves_driver_script`).
 */

import {
  validateEncapsulatedAsset,
  type EncapsulatedAsset,
  type PortSpec,
} from './cocreate_caps.ts';
import {
  computeRationalSplit,
  createBilateralColor,
  createPosWeight,
  createVertex,
  emptyCurveComplex,
  findEdge,
  splitComplexEdge,
  type BilateralColor,
  type CurveComplex,
  type CurveEdge,
  type FillStyle,
  type PortId,
  type PosWeight,
  type RgbaF64,
  type Scalar,
  type Vertex,
} from './curve_complex.ts';
import {
  blendScalars,
  composeLens,
  createSimplexWeights,
  evalFrameSelectorCollapse,
  evalFrameSelectorCollapseF64,
  evalSphereDualSelector,
  evalWeightedDelta,
  getFrameSelectorEntries,
  getSlotBlendMode,
  oneHotSimplex,
  projectPositiveWeight,
  SIMPLEX_SCALE,
  sphereToDualSelectors,
  stage3DCamPosLens,
  TICKS_PER_SECOND,
  type ActionTimelineMatter,
  type BitmapMatter,
  type FrameSelectorEntry,
  type FrameSelectorMatter,
  type LawfulLens,
  type Matter,
  type ParticleMatter,
  type SimplexWeights,
  type SkeletonMatter,
  type SlotBlendMode,
  type SphereDualSelectorOutput,
  type SphereRigMatter,
  type Stage3DMatter,
  type TimelineMatter,
  type WarpEdge,
} from './matter_lens.ts';
import { type BitmapTextureV9, createSvfHandle, type SvfHandle } from './render_v9.ts';
import {
  collectHiddenMatterVisualIds,
  rewriteSceneForSplit,
  type BlendMode,
  type SceneNode,
  type VisualLine,
} from './scene_tree.ts';
import {
  createEmptyWorldV9,
  syncEpochsFromComplex,
  validateWorldWellFormed,
  type WorldStateV9,
} from './world_machine.ts';

// ---------------------------------------------------------------------------
// 1. Visualizable 2D Control-Line Representation (RFC-003 §4)
// ---------------------------------------------------------------------------

/** Styled 2D control/guide line projected from an invisible `Matter` onto the 2D stage. */
export interface TimelineFilmstripSpec {
  readonly selectorId?: number;
  readonly timelineId: number;
  /** Port driven across `[minVal..maxVal]` to bake cached thumbnails along `[0..1]`. */
  readonly scrubPort: PortId;
  /** Optional port overrides applied while sampling this timeline (e.g. force `clip.active` and `weight=1000`). */
  readonly sampleOverrides?: Readonly<Record<PortId, Scalar>>;
  /** Current normalized selected frame position (`0..1`). */
  readonly phase: number;
  /** Current selector weight (`0..1000`) collapsing this worldline into the observed pose. */
  readonly weight: number;
}

/** Reference Slot metadata rendered inside a `FrameSelector` (non-owning reference to an `ActionTimeline`). */
export interface FrameSelectorSlotMeta {
  readonly selectorId: number;
  readonly selectorName: string;
  readonly timelineId: number;
  readonly slotIndex: number;
  readonly phase: number;
  readonly weight: number;
  readonly blendMode: SlotBlendMode;
  readonly minTick: number;
  readonly maxTick: number;
  readonly isPrimary: boolean;
}

export interface VisualGuideLine {
  readonly tag: string;
  readonly colorHex: string;
  readonly pts: readonly (readonly [number, number])[];
  readonly closed: boolean;
  readonly dashed: boolean;
  /** Optional left-end track header label rendered beside the rail start point. */
  readonly label?: string;
  /** Optional click action on the track label/rail to select this action via a discrete port. */
  readonly selectPort?: { readonly portId: PortId; readonly value: Scalar };
  /** Normalized `[0..1]` keyframe circle positions drawn directly along the timeline rail. */
  readonly keyframes?: readonly number[];
  /** Optional Driver-mode (read-only preview) AE filmstrip descriptor for cached thumbnail playback. */
  readonly filmstrip?: TimelineFilmstripSpec;
  /** Reference slot metadata when this rail is projected as a non-owning Slot inside a `FrameSelector`. */
  readonly slotMeta?: FrameSelectorSlotMeta;
  /** Owning `FrameSelector` container that groups and collapses this slot with its siblings. */
  readonly selectorGroup?: { readonly id: number; readonly name: string };
}

/** Declarative affine mapping from world milli-unit coordinate `w` to port scalar: `round((w + offset) * scale)`. */
export interface LensAxisMapping {
  readonly offset: number;
  readonly scale: number;
}

/** Interactive 2D LawfulLens handle projected on the canvas for direct Driver manipulation. */
export interface InteractiveLensHandle {
  readonly id: string;
  readonly label: string;
  readonly worldX: number; // milli-units (Scalar scale)
  readonly worldY: number; // milli-units (Scalar scale)
  readonly portX?: PortId;
  readonly portY?: PortId;
  readonly mapX?: LensAxisMapping;
  readonly mapY?: LensAxisMapping;
  readonly accent?: 'amber' | 'cyan' | 'violet' | 'emerald';
  /** Optional `FrameSelector` weight (`0..=1000`) rendered as an outer `0°–360°` ring gauge around the cursor dot. */
  readonly weightRing?: number;
}

/** Axis-aligned bounding box in world milli-unit space (`Scalar` coordinates). */
export interface WorldBBox {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

/** World-space timeline desk placement derived from a subject's rest bounding box. */
export interface TimelineWorldLayout {
  readonly x0: number;
  readonly x1: number;
  readonly baseY: number;
}

/** Optional sibling context so `ActionTimeline` & `FrameSelector` project onto shared rails without duplicate lines. */
export interface MatterVisualContext {
  readonly matters?: readonly Matter[];
  readonly activeTimelineId?: number;
  readonly hasInteractiveHandleOnTimeline?: boolean;
  /** Optional subject rest bounding box in world milli-units so timelines sit cleanly below artwork. */
  readonly layoutBBox?: WorldBBox;
  /** Optional discrete port mapping so clicking a timeline label/rail switches active action directly. */
  readonly timelineSelectPort?: {
    readonly portId: PortId;
    readonly valueByTimelineId: Readonly<Record<number, Scalar>>;
  };
  /** Optional Driver-mode filmstrip sampling rules per timeline. */
  readonly timelineFilmstrip?: {
    readonly defaultScrubPort: PortId;
    readonly scrubPortByTimelineId?: Readonly<Record<number, PortId>>;
    readonly weightByTimelineId?: Readonly<Record<number, number>>;
    readonly defaultWeight?: number;
    readonly sampleOverridesByTimelineId?: Readonly<
      Record<number, Readonly<Record<PortId, Scalar>>>
    >;
  };
  /** Optional MatterIds whose explicit MatterVisual SceneNode is hidden in the SceneTree. */
  readonly hiddenMatterIds?: ReadonlySet<number>;
  /** Optional explicit 3D pose & world placement for a `SphereRigMatter` Loomis reference globe. */
  readonly spherePose?: {
    readonly yaw: Scalar;
    readonly pitch: Scalar;
    readonly roll?: Scalar;
    readonly cx?: number;
    readonly cy?: number;
    readonly radius?: number;
  };
}

export function guideLineToVisualLine(g: VisualGuideLine, tagId: number): VisualLine {
  return {
    tag: tagId,
    pts: g.pts.map(([x, y]) => [Math.round(x), Math.round(y)] as const),
    closed: g.closed,
  };
}

// ---------------------------------------------------------------------------
// 2. Standard 7 Matter Evaluators (RFC-003 §4)
// ---------------------------------------------------------------------------

/**
 * Compute 4-corner isomorphic `SimplexWeights` from normalized `(yaw, pitch)` in `[-1000, 1000]`
 * so corners reproduce anchors 100% bit-identically via `blendScalars` (`anchor_reproduction_exact`).
 */
export function sphereRigSimplexWeights(yaw: Scalar, pitch: Scalar): SimplexWeights {
  const cy = Math.max(-1000, Math.min(1000, Math.trunc(yaw)));
  const cp = Math.max(-1000, Math.min(1000, Math.trunc(pitch)));
  const u = Math.trunc((cy + 1000) / 2); // 0..=1000
  const v = Math.trunc((cp + 1000) / 2); // 0..=1000
  const w00 = Math.trunc(((1000 - u) * (1000 - v)) / 1000);
  const w10 = Math.trunc((u * (1000 - v)) / 1000);
  const w01 = Math.trunc(((1000 - u) * v) / 1000);
  const w11 = SIMPLEX_SCALE - (w00 + w10 + w01);
  return createSimplexWeights([
    Math.max(0, w00),
    Math.max(0, w10),
    Math.max(0, w01),
    Math.max(0, w11),
  ]);
}

export function evalSphereRigAnchors(
  yaw: Scalar,
  pitch: Scalar,
  anchorsX: readonly [Scalar, Scalar, Scalar, Scalar],
  anchorsY: readonly [Scalar, Scalar, Scalar, Scalar],
): readonly [Scalar, Scalar] {
  const sw = sphereRigSimplexWeights(yaw, pitch);
  return [blendScalars(sw, anchorsX), blendScalars(sw, anchorsY)];
}

/** Result of v9.1 3D Sphere Dual-Selector 180° Head Turn evaluation (RFC-003 §4.1.2). */
export interface SphereDualHeadPoseEval {
  readonly x: Scalar;
  readonly y: Scalar;
  readonly selectors: SphereDualSelectorOutput;
}

/**
 * Evaluate a 180° free head turn by coupling Horizontal (Left<->Right) and Vertical (Down<->Up)
 * `FrameSelector` lines with `SphereRigMatter` latitude contraction (`cos(phi)`) and optional
 * 45° diagonal corrective delta (`evalSphereDualSelector`). Zero dummy proxy bones required.
 */
export function evalSphereDualHeadPose(
  yaw: Scalar,
  pitch: Scalar,
  restPos: readonly [Scalar, Scalar],
  deltaH: readonly [Scalar, Scalar],
  deltaV: readonly [Scalar, Scalar],
  deltaCorr: readonly [Scalar, Scalar] = [0, 0],
): SphereDualHeadPoseEval {
  const selectors = sphereToDualSelectors(yaw, pitch, 1000, 1000);
  const x = evalSphereDualSelector(
    restPos[0],
    deltaH[0],
    selectors.weightH,
    deltaV[0],
    selectors.weightV,
    deltaCorr[0],
    selectors.weightCorr,
  );
  const y = evalSphereDualSelector(
    restPos[1],
    deltaH[1],
    selectors.weightH,
    deltaV[1],
    selectors.weightV,
    deltaCorr[1],
    selectors.weightCorr,
  );
  return { x, y, selectors };
}

export interface SkeletonPoseEval {
  readonly activeVariant: number;
  readonly variantSimplex: SimplexWeights;
  readonly joints: readonly (readonly [number, number])[];
}

export function evalSkeletonPose(
  skel: SkeletonMatter,
  root: readonly [number, number],
  boneLengths: readonly [number, number],
  ikTarget: readonly [number, number],
): SkeletonPoseEval {
  const variantSimplex = oneHotSimplex(skel.numVariants, skel.activeVariant);
  const l1 = Math.max(1, boneLengths[0]);
  const l2 = Math.max(1, boneLengths[1]);
  const dx = ikTarget[0] - root[0];
  const dy = ikTarget[1] - root[1];
  const distRaw = Math.hypot(dx, dy);
  const maxReach = Math.max(1, l1 + l2 - 0.5);
  const minReach = Math.max(1, Math.abs(l1 - l2) + 0.5);
  const dist = Math.max(minReach, Math.min(maxReach, distRaw));

  const baseAngle = Math.atan2(dy, dx);
  const cosA = Math.max(-1, Math.min(1, (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist)));
  const bendDir = (skel.bendSigns[0] ?? true) ? 1 : -1;
  const shoulderAngle = baseAngle - bendDir * Math.acos(cosA);
  const elbow: readonly [number, number] = [
    root[0] + l1 * Math.cos(shoulderAngle),
    root[1] + l1 * Math.sin(shoulderAngle),
  ];
  const wdx = ikTarget[0] - elbow[0];
  const wdy = ikTarget[1] - elbow[1];
  const wlen = Math.max(1e-6, Math.hypot(wdx, wdy));
  const wrist: readonly [number, number] = [
    elbow[0] + (wdx / wlen) * l2,
    elbow[1] + (wdy / wlen) * l2,
  ];
  return {
    activeVariant: skel.activeVariant,
    variantSimplex,
    joints: [root, elbow, wrist],
  };
}

export interface StageAndSphereRig {
  readonly stage: Stage3DMatter;
  readonly rig: SphereRigMatter;
}

export const stageAndSphereCamPosLens: LawfulLens<
  StageAndSphereRig,
  readonly [Scalar, Scalar, Scalar]
> = composeLens(
  {
    get: (s) => s.stage,
    put: (s, stage) => ({ ...s, stage }),
  },
  stage3DCamPosLens,
);

export interface Stage3DProjection {
  readonly screenX: number;
  readonly screenY: number;
  readonly projectedWeight: PosWeight;
  readonly parallaxScale: number;
  readonly depthBlur: number;
}

export function evalStage3DProjection(
  stage: Stage3DMatter,
  layerZ: number,
  pt: readonly [number, number],
  wOrig: PosWeight,
  fovMilli: Scalar,
): Stage3DProjection {
  const projectedWeight = projectPositiveWeight(wOrig, layerZ, stage.zNear);
  const dz = layerZ - stage.zNear;
  const camZ = Math.max(100, stage.camZ);
  const fovFactor = Math.max(200, Math.min(1200, fovMilli)) / 600;
  const parallaxScale = (camZ / (dz + 200)) * fovFactor;
  const screenX = (pt[0] - stage.camX * 0.25) * parallaxScale;
  const screenY = (pt[1] - stage.camY * 0.25) * parallaxScale;
  const depthBlur = Math.max(0, Math.min(1, Math.abs(layerZ - stage.focusDist) / 1000));
  return { screenX, screenY, projectedWeight, parallaxScale, depthBlur };
}

export interface TimelineEval {
  readonly effectiveTick: number;
  readonly normalizedPhase: number;
  readonly activeClip: number;
  readonly waveX: number;
  readonly waveY: number;
}

export function evalTimelineO1(timeline: TimelineMatter, activeClip: number): TimelineEval {
  const dur = Math.max(1, timeline.durationTicks);
  const effectiveTick = timeline.looping
    ? ((timeline.cursorTick % dur) + dur) % dur
    : Math.max(0, Math.min(dur, timeline.cursorTick));
  const phase = effectiveTick / dur;
  const tau = Math.PI * 2;
  const clip = ((Math.trunc(activeClip) % 3) + 3) % 3;
  let waveX = 0;
  let waveY = 0;
  if (clip === 0) {
    waveX = Math.sin(phase * tau) * 260;
    waveY = Math.cos(phase * tau * 2) * 120;
  } else if (clip === 1) {
    waveX = Math.cos(phase * tau * 2) * 320;
    waveY = Math.sin(phase * tau) * 210;
  } else {
    waveX = Math.sin(phase * tau) * 180 + Math.sin(phase * tau * 3) * 90;
    waveY = -Math.abs(Math.sin(phase * tau)) * 280;
  }
  return { effectiveTick, normalizedPhase: phase, activeClip: clip, waveX, waveY };
}

export interface ParticleSample {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly life: number;
  readonly size: number;
}

function xorshift64Big(xIn: bigint): bigint {
  let x = xIn & 0xffff_ffff_ffff_ffffn;
  if (x === 0n) x = 0x9e37_79b9_7f4a_7c15n;
  x ^= x >> 12n;
  x ^= (x << 25n) & 0xffff_ffff_ffff_ffffn;
  x ^= x >> 27n;
  return (x * 0x2545_f491_4f6c_dd1dn) & 0xffff_ffff_ffff_ffffn;
}

export function evalParticlesSeeded(
  pm: ParticleMatter,
  origin: readonly [number, number],
  emitAngleMilli: Scalar,
  tick: number,
): ParticleSample[] {
  const rateClamped = Math.max(0, Math.min(1000, pm.rate));
  const count = Math.max(0, Math.min(pm.capacity, Math.round((pm.capacity * rateClamped) / 1000)));
  const baseAngle = (emitAngleMilli / 1000) * Math.PI - Math.PI / 2;
  const out: ParticleSample[] = [];
  const seedBig = BigInt(Math.max(1, Math.trunc(pm.seed)));

  for (let i = 0; i < count; i++) {
    const h1 = xorshift64Big(seedBig + BigInt(i + 1) * 0x9e37_79b9n);
    const h2 = xorshift64Big(h1 ^ 0xa076_1d64_78bd_642fn);
    const h3 = xorshift64Big(h2 ^ 0xe703_7ed1_a0b4_28dbn);
    const u1 = Number(h1 & 0xffffn) / 65535;
    const u2 = Number(h2 & 0xffffn) / 65535;
    const u3 = Number(h3 & 0xffffn) / 65535;

    const life = (((u1 + tick * 0.015) % 1) + 1) % 1;
    const spread = (u2 - 0.5) * 0.85;
    const speed = 420 + u3 * 520;
    const angle = baseAngle + spread;
    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed;
    const x = origin[0] + vx * life;
    const y = origin[1] + vy * life + 240 * life * life;
    const size = 2 + (1 - life) * 5;
    out.push({ id: i, x, y, vx, vy, life, size });
  }
  return out;
}

/** Deterministic procedural RGBA8 texture generator for `BitmapMatter` (RFC-003 §4.6). */
export function generateProceduralBitmap(bm: BitmapMatter): BitmapTextureV9 {
  const w = Math.max(1, Math.min(256, Math.trunc(bm.width)));
  const h = Math.max(1, Math.min(256, Math.trunc(bm.height)));
  const rgba = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const v = y / h;
      const checker = ((Math.floor(x / 4) + Math.floor(y / 4)) % 2 === 0) ? 1 : 0;
      const idx = (y * w + x) * 4;
      rgba[idx] = Math.max(0, Math.min(255, Math.floor(52 + u * 165 + checker * 18)));
      rgba[idx + 1] = Math.max(0, Math.min(255, Math.floor(96 + v * 125)));
      rgba[idx + 2] = Math.max(0, Math.min(255, Math.floor(165 + (1 - u) * 75)));
      rgba[idx + 3] = 255;
    }
  }
  return { width: w, height: h, rgba };
}

/**
 * Explicitly decoupled stateful `PhysicsStep` Verlet ribbon solver & checkpoint cache
 * (RFC-003 §4.7: never stored inside stateless `WorldStateV9`).
 */
export class PhysicsRibbonState {
  public tick: number;
  public positions: [number, number][];
  public prevPositions: [number, number][];
  public readonly segmentLength: number;

  constructor(anchor: readonly [number, number], nodes = 7, segmentLength = 180) {
    const n = Math.max(2, nodes);
    this.tick = 0;
    this.segmentLength = Math.max(20, segmentLength);
    this.positions = [];
    this.prevPositions = [];
    for (let i = 0; i < n; i++) {
      const p: [number, number] = [anchor[0], anchor[1] + i * this.segmentLength];
      this.positions.push([p[0], p[1]]);
      this.prevPositions.push([p[0], p[1]]);
    }
  }

  public clone(): PhysicsRibbonState {
    const c = new PhysicsRibbonState(this.positions[0], this.positions.length, this.segmentLength);
    c.tick = this.tick;
    c.positions = this.positions.map(([x, y]) => [x, y]);
    c.prevPositions = this.prevPositions.map(([x, y]) => [x, y]);
    return c;
  }

  public step(
    anchor: readonly [number, number],
    wind: readonly [number, number],
    damping: number,
  ): void {
    const damp = Math.max(0.05, Math.min(0.99, damping));
    const n = this.positions.length;
    this.positions[0] = [anchor[0], anchor[1]];
    this.prevPositions[0] = [anchor[0], anchor[1]];

    for (let i = 1; i < n; i++) {
      const [px, py] = this.positions[i];
      const [ox, oy] = this.prevPositions[i];
      const vx = (px - ox) * damp;
      const vy = (py - oy) * damp;
      this.prevPositions[i] = [px, py];
      this.positions[i] = [px + vx + wind[0] * 0.09, py + vy + 42 + wind[1] * 0.09];
    }

    for (let iter = 0; iter < 4; iter++) {
      this.positions[0] = [anchor[0], anchor[1]];
      for (let i = 1; i < n; i++) {
        const [ax, ay] = this.positions[i - 1];
        const [bx, by] = this.positions[i];
        const dx = bx - ax;
        const dy = by - ay;
        const dist = Math.max(1e-6, Math.hypot(dx, dy));
        const diff = (dist - this.segmentLength) / dist;
        if (i === 1) {
          this.positions[i] = [bx - dx * diff, by - dy * diff];
        } else {
          this.positions[i - 1] = [ax + dx * diff * 0.35, ay + dy * diff * 0.35];
          this.positions[i] = [bx - dx * diff * 0.65, by - dy * diff * 0.65];
        }
      }
    }
    this.tick += 1;
  }
}

export class PhysicsCheckpointCache {
  private readonly checkpoints = new Map<number, PhysicsRibbonState>();

  public bake(state: PhysicsRibbonState): void {
    this.checkpoints.set(state.tick, state.clone());
  }

  public hasCheckpoint(tick: number): boolean {
    return this.checkpoints.has(tick);
  }

  public checkpointTicks(): number[] {
    return [...this.checkpoints.keys()].sort((a, b) => a - b);
  }

  public replayTo(
    initial: PhysicsRibbonState,
    targetTick: number,
    anchor: readonly [number, number],
    wind: readonly [number, number],
    damping: number,
  ): PhysicsRibbonState {
    let bestTick = -1;
    for (const t of this.checkpoints.keys()) {
      if (t <= targetTick && t > bestTick) bestTick = t;
    }
    const cur = bestTick >= 0 ? this.checkpoints.get(bestTick)!.clone() : initial.clone();
    while (cur.tick < targetTick) {
      cur.step(anchor, wind, damping);
    }
    return cur;
  }
}

// ---------------------------------------------------------------------------
// 3. Unified `Visualizable` 2D Control-Line Projection (World Milli-Unit Space)
// ---------------------------------------------------------------------------

/**
 * Compute the rest axis-aligned bounding box of a `CurveComplex` in world milli-units.
 * Returns `undefined` when the complex has no vertices.
 */
export function computeCurveComplexBBox(complex: CurveComplex): WorldBBox | undefined {
  if (complex.vertices.length === 0) return undefined;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const v of complex.vertices) {
    if (v.x < minX) minX = v.x;
    if (v.y < minY) minY = v.y;
    if (v.x > maxX) maxX = v.x;
    if (v.y > maxY) maxY = v.y;
  }
  for (const e of complex.edges) {
    if (e.ctrlX < minX) minX = e.ctrlX;
    if (e.ctrlY < minY) minY = e.ctrlY;
    if (e.ctrlX > maxX) maxX = e.ctrlX;
    if (e.ctrlY > maxY) maxY = e.ctrlY;
  }
  if (!Number.isFinite(minX) || !Number.isFinite(minY)) return undefined;
  return { minX, minY, maxX, maxY };
}

/**
 * Resolve world-space timeline placement purely inside the unified `Scalar × Scalar` desk.
 * When `ctx?.layoutBBox` is provided, places timelines cleanly below the subject's rest
 * bounding box; otherwise falls back to `[-840, 840], baseY = 800`.
 */
export function resolveTimelineWorldLayout(ctx?: MatterVisualContext): TimelineWorldLayout {
  const bbox = ctx?.layoutBBox;
  if (!bbox) {
    return { x0: -840, x1: 840, baseY: 800 };
  }
  const spanX = Math.max(0, bbox.maxX - bbox.minX);
  const spanY = Math.max(0, bbox.maxY - bbox.minY);
  const cx = Math.round((bbox.minX + bbox.maxX) / 2);
  const halfW = Math.max(480, Math.min(920, Math.round(spanX * 0.56)));
  const gapY = Math.max(96, Math.round(spanY * 0.14));
  const baseY = Math.round(bbox.maxY + gapY);
  return { x0: cx - halfW, x1: cx + halfW, baseY };
}

/**
 * Project all invisible `Matter` modules onto pure 2D control lines in world milli-unit space
 * (`[-1000, 1000]` matching `CurveComplex` `Scalar` coordinates).
 */
export function actionTimelineLaneY(
  matter: ActionTimelineMatter,
  matters?: readonly Matter[],
  baseY = 800,
): number {
  if (matter.isMainDefault) return baseY;
  if (matters) {
    const ordered = matters.filter(
      (m): m is ActionTimelineMatter => m.kind === 'actionTimeline',
    );
    const hasMain = ordered.some((m) => m.isMainDefault);
    const branches = ordered.filter((m) => !m.isMainDefault);
    const idx = branches.findIndex((b) => b.id === matter.id);
    const step = ordered.length > 4 ? 42 : 56;
    if (idx >= 0) return baseY + (hasMain ? idx + 1 : idx) * step;
  }
  const laneIdx = (matter.id % 4) + 1;
  return baseY + laneIdx * 56;
}

const SLOT_PALETTE = ['#f59e0b', '#38bdf8', '#a78bfa', '#34d399', '#fb7185', '#f97316', '#22d3ee'] as const;

function formatActionTimelineLabel(matter: ActionTimelineMatter): string {
  if (matter.name === 'main.global') return 'Main';
  if (matter.name.startsWith('action.')) {
    const stem = matter.name.slice('action.'.length);
    return stem.length > 0 ? stem[0].toUpperCase() + stem.slice(1) : matter.name;
  }
  return matter.name;
}

function collectTimelineKeyframes(matter: ActionTimelineMatter): readonly number[] {
  const dur = Math.max(1, matter.durationTicks);
  const ticks = new Set<number>([0]);
  if (matter.tracks && matter.tracks.length > 0) {
    for (const tr of matter.tracks) {
      for (const kf of tr.keys) {
        ticks.add(Math.max(0, Math.min(1, kf.tick / dur)));
      }
    }
  }
  if (ticks.size <= 1) {
    return matter.looping ? [0, 0.25, 0.5, 0.75, 1] : [0, 0.5, 1];
  }
  return [...ticks].sort((a, b) => a - b);
}

export function projectMatterVisuals(
  matter: Matter,
  portValues: Readonly<Record<number, Scalar>>,
  animTick = 0,
  ctx?: MatterVisualContext,
): VisualGuideLine[] {
  const lines: VisualGuideLine[] = [];
  switch (matter.kind) {
    case 'sphereRig': {
      const cx = ctx?.spherePose?.cx ?? 0;
      const cy = ctx?.spherePose?.cy ?? 0;
      const r = ctx?.spherePose?.radius ?? 580;
      const yawMilli = ctx?.spherePose?.yaw ?? (portValues[1] ?? matter.yaw);
      const pitchMilli = ctx?.spherePose?.pitch ?? (portValues[2] ?? matter.pitch);
      const rollMilli = ctx?.spherePose?.roll ?? (portValues[3] ?? matter.roll);
      const yawRad = (Math.max(-1000, Math.min(1000, yawMilli)) / 1000) * (Math.PI * 0.48);
      const pitchRad = (Math.max(-1000, Math.min(1000, pitchMilli)) / 1000) * (Math.PI * 0.42);
      const rollRad = (Math.max(-1000, Math.min(1000, rollMilli)) / 1000) * (Math.PI * 0.28);

      // 1. Outer silhouette rim of the 3D Loomis reference sphere
      const ring: [number, number][] = [];
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * Math.PI * 2;
        ring.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
      }
      lines.push({ tag: 'sphere.rim', colorHex: '#38bdf8', pts: ring, closed: true, dashed: false });

      // Helper: project a 3D unit-sphere polyline via exact SO(3) rotation, splitting
      // cleanly into solid front hemisphere (z >= 0) and dashed back hemisphere (z < 0).
      const pushSphereArc = (
        pts3D: readonly (readonly [number, number, number])[],
        frontTag: string,
        frontColor: string,
        backTag: string,
        backColor: string,
      ): void => {
        if (pts3D.length < 2) return;
        const proj = pts3D.map(([ux, uy, uz]) =>
          rotLoomisSphere3D(ux * r, uy * r, uz * r, yawRad, pitchRad, rollRad),
        );
        let curFront: [number, number][] = [];
        let curBack: [number, number][] = [];
        const flushFront = () => {
          if (curFront.length >= 2) {
            lines.push({ tag: frontTag, colorHex: frontColor, pts: curFront, closed: false, dashed: false });
          }
          curFront = [];
        };
        const flushBack = () => {
          if (curBack.length >= 2) {
            lines.push({ tag: backTag, colorHex: backColor, pts: curBack, closed: false, dashed: true });
          }
          curBack = [];
        };

        for (let i = 0; i < proj.length; i++) {
          const [px, py, pz] = proj[i];
          const isFront = pz >= 0;
          if (i === 0) {
            if (isFront) curFront.push([cx + px, cy + py]);
            else curBack.push([cx + px, cy + py]);
            continue;
          }
          const [prevX, prevY, prevZ] = proj[i - 1];
          const prevFront = prevZ >= 0;
          if (isFront === prevFront) {
            if (isFront) curFront.push([cx + px, cy + py]);
            else curBack.push([cx + px, cy + py]);
          } else {
            const denom = prevZ - pz;
            const t = Math.abs(denom) > 1e-6 ? prevZ / denom : 0.5;
            const ix = cx + prevX + (px - prevX) * t;
            const iy = cy + prevY + (py - prevY) * t;
            if (prevFront) {
              curFront.push([ix, iy]);
              flushFront();
              curBack.push([ix, iy], [cx + px, cy + py]);
            } else {
              curBack.push([ix, iy]);
              flushBack();
              curFront.push([ix, iy], [cx + px, cy + py]);
            }
          }
        }
        flushFront();
        flushBack();
      };

      const steps = 48;
      // 2. Primary vertical meridian (face centerline through (0, 0, +1))
      const meridianPts: [number, number, number][] = [];
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        meridianPts.push([0, Math.sin(a), Math.cos(a)]);
      }
      pushSphereArc(
        meridianPts,
        'sphere.meridian',
        '#38bdf8',
        'sphere.meridian_back',
        'rgba(125, 211, 252, 0.30)',
      );

      // 3. Primary horizontal equator (eye-line through (0, 0, +1))
      const equatorPts: [number, number, number][] = [];
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        equatorPts.push([Math.sin(a), 0, Math.cos(a)]);
      }
      pushSphereArc(
        equatorPts,
        'sphere.equator',
        '#34d399',
        'sphere.equator_back',
        'rgba(52, 211, 153, 0.28)',
      );

      // 4. Loomis latitude rings (±36° brow/chin planes) & temple side rings (±54° longitude)
      for (const latDeg of [-36, 36]) {
        const latRad = (latDeg * Math.PI) / 180;
        const cosL = Math.cos(latRad);
        const sinL = Math.sin(latRad);
        const ringPts: [number, number, number][] = [];
        for (let i = 0; i <= 36; i++) {
          const a = (i / 36) * Math.PI * 2;
          ringPts.push([Math.sin(a) * cosL, sinL, Math.cos(a) * cosL]);
        }
        pushSphereArc(
          ringPts,
          'sphere.grid',
          'rgba(148, 163, 184, 0.42)',
          'sphere.grid_back',
          'rgba(148, 163, 184, 0.16)',
        );
      }
      for (const lonDeg of [-54, 54]) {
        const lonRad = (lonDeg * Math.PI) / 180;
        const sinLon = Math.sin(lonRad);
        const cosLon = Math.cos(lonRad);
        const sidePts: [number, number, number][] = [];
        for (let i = 0; i <= 36; i++) {
          const a = (i / 36) * Math.PI * 2;
          sidePts.push([Math.cos(a) * sinLon, Math.sin(a), Math.cos(a) * cosLon]);
        }
        pushSphereArc(
          sidePts,
          'sphere.grid',
          'rgba(148, 163, 184, 0.36)',
          'sphere.grid_back',
          'rgba(148, 163, 184, 0.14)',
        );
      }

      // 5. Forward gaze pole crosshair + subtle 3D normal vector stem
      const [gx, gy] = rotLoomisSphere3D(0, 0, r, yawRad, pitchRad, rollRad);
      const [nx, ny] = rotLoomisSphere3D(0, 0, r * 1.15, yawRad, pitchRad, rollRad);
      const cross = Math.max(24, Math.round(r * 0.085));
      lines.push({
        tag: 'sphere.gaze',
        colorHex: '#f59e0b',
        pts: [[cx + gx - cross, cy + gy], [cx + gx + cross, cy + gy]],
        closed: false,
        dashed: false,
      });
      lines.push({
        tag: 'sphere.gaze',
        colorHex: '#f59e0b',
        pts: [[cx + gx, cy + gy - cross], [cx + gx, cy + gy + cross]],
        closed: false,
        dashed: false,
      });
      lines.push({
        tag: 'sphere.normal',
        colorHex: '#fbbf24',
        pts: [[cx + gx, cy + gy], [cx + nx, cy + ny]],
        closed: false,
        dashed: false,
      });
      break;
    }
    case 'skeleton': {
      const ikX = (portValues[1] ?? 320) * 0.95;
      const ikY = (portValues[2] ?? -120) * 0.95;
      const pose = evalSkeletonPose(matter, [-380, 60], [520, 460], [320 + ikX * 0.6, ikY * 0.7]);
      lines.push({ tag: 'skeleton.chain', colorHex: '#38bdf8', pts: pose.joints, closed: false, dashed: false });
      for (const [jx, jy] of pose.joints) {
        const jr: [number, number][] = [];
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          jr.push([jx + Math.cos(a) * 52, jy + Math.sin(a) * 52]);
        }
        lines.push({ tag: 'skeleton.joint', colorHex: '#fbbf24', pts: jr, closed: true, dashed: false });
      }
      break;
    }
    case 'stage3D': {
      const cx = -(portValues[1] ?? matter.camX) * 0.5;
      const cy = -(portValues[2] ?? matter.camY) * 0.5;
      const camZ = Math.max(250, portValues[3] ?? matter.camZ);
      const halfW = 860 * Math.max(0.45, Math.min(1.4, 950 / camZ));
      const halfH = halfW * 0.62;
      lines.push({
        tag: 'stage3d.frustum',
        colorHex: '#38bdf8',
        pts: [
          [cx - halfW, cy - halfH],
          [cx + halfW, cy - halfH],
          [cx + halfW, cy + halfH],
          [cx - halfW, cy + halfH],
        ],
        closed: true,
        dashed: true,
      });
      lines.push({
        tag: 'stage3d.horizon',
        colorHex: '#94a3b8',
        pts: [[cx - halfW * 1.15, cy], [cx + halfW * 1.15, cy]],
        closed: false,
        dashed: true,
      });
      break;
    }
    case 'timeline': {
      const tickPort = portValues[1] ?? 250;
      const clipPort = portValues[2] ?? 0;
      const ev = evalTimelineO1(
        { ...matter, cursorTick: Math.round((tickPort / 1000) * matter.durationTicks) },
        clipPort,
      );
      const layout = resolveTimelineWorldLayout(ctx);
      const { x0, x1 } = layout;
      const y = layout.baseY + 40;
      lines.push({ tag: 'timeline.rail', colorHex: '#64748b', pts: [[x0, y], [x1, y]], closed: false, dashed: false });
      const px = x0 + (x1 - x0) * ev.normalizedPhase;
      lines.push({ tag: 'timeline.playhead', colorHex: '#f59e0b', pts: [[px, y - 90], [px, y + 90]], closed: false, dashed: false });
      lines.push({
        tag: 'timeline.orbit',
        colorHex: '#38bdf8',
        pts: [[0, 0], [ev.waveX, ev.waveY]],
        closed: false,
        dashed: true,
      });
      break;
    }
    case 'particle': {
      const rate = portValues[1] ?? matter.rate;
      const angle = portValues[2] ?? 0;
      const seed = portValues[3] ?? matter.seed;
      const samples = evalParticlesSeeded(
        { ...matter, rate, seed },
        [0, 140],
        angle,
        animTick + 24,
      );
      const base = (angle / 1000) * Math.PI - Math.PI / 2;
      lines.push({
        tag: 'particle.cone',
        colorHex: '#38bdf8',
        pts: [
          [Math.cos(base - 0.42) * 520, 140 + Math.sin(base - 0.42) * 520],
          [0, 140],
          [Math.cos(base + 0.42) * 520, 140 + Math.sin(base + 0.42) * 520],
        ],
        closed: false,
        dashed: true,
      });
      for (const s of samples.slice(0, 32)) {
        lines.push({
          tag: 'particle.spark',
          colorHex: '#fbbf24',
          pts: [[s.x, s.y], [s.x - s.vx * 0.09, s.y - s.vy * 0.09]],
          closed: false,
          dashed: false,
        });
      }
      break;
    }
    case 'bitmap': {
      const bend = (portValues[1] ?? 0) * 0.35;
      const twist = (portValues[2] ?? 0) * 0.25;
      lines.push({
        tag: 'bitmap.cage',
        colorHex: '#38bdf8',
        pts: [
          [-860 + twist, -640 + bend],
          [860 - twist, -640 - bend],
          [860 + twist, 640 - bend],
          [-860 - twist, 640 + bend],
        ],
        closed: true,
        dashed: true,
      });
      break;
    }
    case 'physicsStep': {
      const wx = (portValues[1] ?? 260) * 0.65;
      const wy = (portValues[2] ?? -40) * 0.65;
      const damp = (portValues[3] ?? 860) / 1000;
      const steps = Math.max(8, Math.min(36, 12 + Math.floor((portValues[4] ?? 240) / 40)));
      const ribbon = new PhysicsRibbonState([80, -640], 7, 195);
      for (let i = 0; i < steps; i++) {
        ribbon.step([80, -640], [wx, wy], damp);
      }
      lines.push({ tag: 'physics.ribbon', colorHex: '#38bdf8', pts: ribbon.positions, closed: false, dashed: false });
      lines.push({
        tag: 'physics.wind',
        colorHex: '#fbbf24',
        pts: [[-780, -560], [-780 + wx * 1.4, -560 + wy * 1.4]],
        closed: false,
        dashed: true,
      });
      break;
    }
    case 'actionTimeline': {
      // Pure autonomous ActionTimeline: if referenced by any FrameSelector, each referencing
      // FrameSelector renders its own non-owning Reference Slot (supporting many-to-many without
      // seizing ownership of the timeline or emitting duplicate colliding rails).
      const referencedBySelector = Boolean(
        ctx?.matters?.some(
          (o) =>
            o.kind === 'frameSelector' &&
            getFrameSelectorEntries(o).some((e) => e.timelineId === matter.id),
        ),
      );
      if (referencedBySelector) {
        break;
      }

      const phase =
        matter.durationTicks > 0
          ? Math.max(0, Math.min(1, matter.cursorTick / matter.durationTicks))
          : 0;
      const layout = resolveTimelineWorldLayout(ctx);
      const { x0, x1 } = layout;
      const y = actionTimelineLaneY(matter, ctx?.matters, layout.baseY);
      const isSelected =
        ctx?.activeTimelineId !== undefined
          ? matter.id === ctx.activeTimelineId
          : matter.isMainDefault;
      const activeColor = matter.isMainDefault ? '#f59e0b' : '#38bdf8';
      const trackColor = isSelected ? activeColor : 'rgba(148, 163, 184, 0.42)';
      const selectVal = ctx?.timelineSelectPort?.valueByTimelineId[matter.id];

      lines.push({
        tag: matter.isMainDefault ? 'actionTimeline.main' : 'actionTimeline.branch',
        colorHex: trackColor,
        pts: [[x0, y], [x1, y]],
        closed: false,
        dashed: !isSelected,
        label: formatActionTimelineLabel(matter),
        selectPort:
          ctx?.timelineSelectPort && selectVal !== undefined
            ? { portId: ctx.timelineSelectPort.portId, value: selectVal }
            : undefined,
        keyframes: collectTimelineKeyframes(matter),
      });

      if (matter.isMainDefault) {
        lines.push({
          tag: 'actionTimeline.origin',
          colorHex: isSelected ? '#e2e8f0' : 'rgba(148, 163, 184, 0.35)',
          pts: [[x0, y - 12], [x0, y + 12]],
          closed: false,
          dashed: false,
        });
      } else if (matter.parentOrigin !== null) {
        const forkX =
          x0 +
          Math.max(0, Math.min(1, matter.parentOrigin[1] / Math.max(1, matter.durationTicks))) *
            (x1 - x0);
        lines.push({
          tag: 'actionTimeline.fork',
          colorHex: isSelected ? 'rgba(56, 189, 248, 0.55)' : 'rgba(100, 116, 139, 0.35)',
          pts: [[forkX, layout.baseY], [forkX, y]],
          closed: false,
          dashed: true,
        });
      }

      if (isSelected && !ctx?.hasInteractiveHandleOnTimeline) {
        const px = x0 + (x1 - x0) * phase;
        lines.push({
          tag: 'actionTimeline.playhead',
          colorHex: matter.isMainDefault ? '#fbbf24' : '#34d399',
          pts: [[px, y - 18], [px, y + 18]],
          closed: false,
          dashed: false,
        });
      }
      break;
    }
    case 'frameSelector': {
      // Pure Slot Model (zero magic ID hardcoding, native many-to-many):
      // Each FrameSelector renders non-owning Reference Slots pointing to its referenced ActionTimelines.
      const entries = getFrameSelectorEntries(matter).filter(
        (e) => !ctx?.hiddenMatterIds?.has(e.timelineId),
      );
      if (entries.length === 0) break;
      const layout = resolveTimelineWorldLayout(ctx);
      const { x0, x1 } = layout;

      // Stack multiple FrameSelectors cleanly without colliding when two selectors share timelines
      let baseY = layout.baseY;
      if (ctx?.matters) {
        for (const prev of ctx.matters) {
          if (prev.kind !== 'frameSelector') continue;
          if (prev.id === matter.id) break;
          if (ctx?.hiddenMatterIds?.has(prev.id)) continue;
          const prevCount = getFrameSelectorEntries(prev).filter(
            (e) => !ctx?.hiddenMatterIds?.has(e.timelineId),
          ).length;
          if (prevCount === 0) continue;
          const prevStep = prevCount > 4 ? 42 : 56;
          baseY += prevCount * prevStep + 34;
        }
      }
      const laneStep = entries.length > 4 ? 42 : 56;

      for (let idx = 0; idx < entries.length; idx++) {
        const entry = entries[idx];
        const refTl = ctx?.matters?.find(
          (o): o is ActionTimelineMatter =>
            o.kind === 'actionTimeline' && o.id === entry.timelineId,
        );
        const lo = entry.minTick ?? matter.minTick;
        const hi = entry.maxTick ?? matter.maxTick;
        const span = Math.max(1, hi - lo);
        const phase = Math.max(0, Math.min(1, (entry.frameTick - lo) / span));
        const weight = Math.max(0, Math.min(1000, Math.round(entry.weight)));
        const isActive = weight > 0;
        const y = baseY + idx * laneStep;
        const activeColor =
          refTl?.isMainDefault
            ? '#f59e0b'
            : SLOT_PALETTE[(idx + (refTl ? 0 : 1)) % SLOT_PALETTE.length];
        const trackColor = isActive ? activeColor : 'rgba(148, 163, 184, 0.42)';

        const selectVal = ctx?.timelineSelectPort?.valueByTimelineId[entry.timelineId];
        const fsCfg = ctx?.timelineFilmstrip;
        const filmstrip: TimelineFilmstripSpec | undefined = fsCfg
          ? {
              selectorId: matter.id,
              timelineId: entry.timelineId,
              scrubPort: fsCfg.scrubPortByTimelineId?.[entry.timelineId] ?? fsCfg.defaultScrubPort,
              sampleOverrides: fsCfg.sampleOverridesByTimelineId?.[entry.timelineId],
              phase,
              weight,
            }
          : {
              selectorId: matter.id,
              timelineId: entry.timelineId,
              scrubPort: 1,
              phase,
              weight,
            };

        lines.push({
          tag: 'frameSelector.slot',
          colorHex: trackColor,
          pts: [[x0, y], [x1, y]],
          closed: false,
          dashed: !isActive,
          label: refTl ? formatActionTimelineLabel(refTl) : `TL #${entry.timelineId}`,
          selectPort:
            ctx?.timelineSelectPort && selectVal !== undefined
              ? { portId: ctx.timelineSelectPort.portId, value: selectVal }
              : undefined,
          keyframes: refTl ? collectTimelineKeyframes(refTl) : [0, 0.5, 1],
          filmstrip,
          slotMeta: {
            selectorId: matter.id,
            selectorName: matter.name,
            timelineId: entry.timelineId,
            slotIndex: idx,
            phase,
            weight,
            blendMode: getSlotBlendMode(entry),
            minTick: lo,
            maxTick: hi,
            isPrimary: idx === 0,
          },
          selectorGroup: { id: matter.id, name: matter.name },
        });
      }
      break;
    }
  }
  return lines;
}

// ---------------------------------------------------------------------------
// 4. All 8 Canonical `@std/*` Starter `EncapsulatedAsset` Presets (RFC-003 §5)
// ---------------------------------------------------------------------------

export const STD_STARTER_IDS = [
  '@std/portrait_diffusion_canvas',
  '@std/avatar_sphere_head',
  '@std/character_multiskeleton',
  '@std/stage3d_parallax_camera',
  '@std/timeline_clip_rig',
  '@std/bitmap_warp_card',
  '@std/particle_fx_emitter',
  '@std/hair_ribbon_physics',
] as const;

export type StdStarterId = (typeof STD_STARTER_IDS)[number];

export interface StdStarterMeta {
  readonly id: StdStarterId;
  readonly label: string;
  readonly zhLabel: string;
  readonly shortDesc: string;
  readonly discreteLabels?: Readonly<Record<number, readonly string[]>>;
}

export const STD_STARTER_META: readonly StdStarterMeta[] = [
  {
    id: '@std/portrait_diffusion_canvas',
    label: 'Portrait Diffusion Canvas',
    zhLabel: '扩散曲线人像',
    shortDesc: 'Shared-edge bilateral diffusion + Multiply shadow clipFace',
  },
  {
    id: '@std/avatar_sphere_head',
    label: 'Avatar Sphere Head',
    zhLabel: '3D 球面转头',
    shortDesc: 'Loomis 3D SphereRigMatter + Dual FrameSelector (H+V) 180° SO(3) head turn',
  },
  {
    id: '@std/character_multiskeleton',
    label: 'Character Multi-Skeleton',
    zhLabel: '多骨架 IK 角色',
    shortDesc: 'SkeletonMatter 2-bone IK + heteromorphic Fin(3) pose variants',
    discreteLabels: { 3: ['Front', '3/4', 'Side'] },
  },
  {
    id: '@std/stage3d_parallax_camera',
    label: 'Stage3D Spatial Camera',
    zhLabel: '3D 透视相机',
    shortDesc: 'Stage3DMatter 3D perspective camera driving SphereRig dual-axis 3D fusion + PosWeight guard',
  },
  {
    id: '@std/timeline_clip_rig',
    label: 'Timeline Clip Rig',
    zhLabel: '多元宇宙时间线',
    shortDesc: 'Articulated buddy rig: Main walk + sparse Wave + ballistic Jump via FrameSelector',
    discreteLabels: { 2: ['Main', 'Wave', 'Jump'] },
  },
  {
    id: '@std/bitmap_warp_card',
    label: 'Bitmap Warp Card',
    zhLabel: '位图 SVF 变形卡',
    shortDesc: 'BitmapMatter procedural texture + SE(2) SVF warp cage',
  },
  {
    id: '@std/particle_fx_emitter',
    label: 'Particle FX Emitter',
    zhLabel: '确定性粒子发射器',
    shortDesc: 'ParticleMatter deterministic seeded sparks outside opLog',
  },
  {
    id: '@std/hair_ribbon_physics',
    label: 'Hair Ribbon Physics',
    zhLabel: '发丝次级物理',
    shortDesc: 'SkeletonMatter + decoupled stateful PhysicsStep checkpoint replay',
  },
];

/** Exact 3D SO(3) rotation shared by `SphereRigMatter` Loomis reference globe and `@std/avatar_sphere_head`. */
function rotLoomisSphere3D(
  x: number,
  y: number,
  z: number,
  yawRad: number,
  pitchRad: number,
  rollRad: number,
): readonly [number, number, number] {
  const cy = Math.cos(yawRad);
  const sy = Math.sin(yawRad);
  const x1 = x * cy + z * sy;
  const y1 = y;
  const z1 = -x * sy + z * cy;
  const cp = Math.cos(pitchRad);
  const sp = Math.sin(pitchRad);
  const x2 = x1;
  const y2 = y1 * cp + z1 * sp;
  const z2 = -y1 * sp + z1 * cp;
  const cr = Math.cos(rollRad);
  const sr = Math.sin(rollRad);
  return [x2 * cr - y2 * sr, x2 * sr + y2 * cr, z2];
}

type AvatarHeadPart =
  | 'cranium'
  | 'neck'
  | 'earL'
  | 'earR'
  | 'hair'
  | 'eyeL'
  | 'eyeR'
  | 'mouth'
  | 'browL'
  | 'browR'
  | 'nose';

interface AvatarHeadPose {
  readonly yawRad: number;
  readonly pitchRad: number;
  readonly rollRad: number;
  readonly mouthOpen: number;
  readonly blinkLeft: number;
  readonly blinkRight: number;
  readonly wCorr: number;
  readonly yawSign: number;
  readonly pitchSign: number;
}

function avatarHeadPartForVertex(vid: number): AvatarHeadPart {
  if (vid >= 11 && vid <= 14) return 'neck';
  if (vid >= 15 && vid <= 18) return 'earL';
  if (vid >= 19 && vid <= 22) return 'earR';
  if (vid >= 23 && vid <= 28) return 'hair';
  if (vid >= 31 && vid <= 34) return 'eyeL';
  if (vid >= 35 && vid <= 38) return 'eyeR';
  if (vid >= 41 && vid <= 44) return 'mouth';
  if (vid >= 51 && vid <= 52) return 'browL';
  if (vid >= 53 && vid <= 54) return 'browR';
  if (vid >= 55 && vid <= 57) return 'nose';
  return 'cranium';
}

function avatarHeadRestDepth(part: AvatarHeadPart, x: number, y: number): number {
  const rSq = 435 * 435;
  const surfaceZ = Math.sqrt(Math.max(0, rSq - x * x - y * y * 0.88));
  switch (part) {
    case 'neck':
      return -95;
    case 'earL':
    case 'earR':
      return -35;
    case 'hair':
      return Math.max(45, surfaceZ * 0.78 + 38);
    case 'eyeL':
    case 'eyeR':
      return Math.max(260, surfaceZ * 0.94 + 28);
    case 'browL':
    case 'browR':
      return Math.max(270, surfaceZ * 0.95 + 34);
    case 'mouth':
      return Math.max(255, surfaceZ * 0.92 + 26);
    case 'nose':
      return y > 50 ? 485 : 445;
    case 'cranium':
    default:
      // Silhouette stays volumetric while centerline rides forward on the facial ellipsoid
      return Math.max(0, surfaceZ * 0.62);
  }
}

function deformAvatarSphereHeadPoint(
  part: AvatarHeadPart,
  x0: number,
  y0: number,
  pose: AvatarHeadPose,
): [Scalar, Scalar] {
  let x = x0;
  let y = y0;

  // Parametric local facial ports (blink.left, blink.right, mouth.open) before 3D SO(3) carrier
  if (part === 'eyeL') {
    const cy = -18;
    const closeScale = Math.max(0.08, 1 - pose.blinkLeft * 0.92);
    y = cy + (y - cy) * closeScale;
  } else if (part === 'eyeR') {
    const cy = -18;
    const closeScale = Math.max(0.08, 1 - pose.blinkRight * 0.92);
    y = cy + (y - cy) * closeScale;
  } else if (part === 'mouth') {
    const cy = 198;
    const openScale = 0.42 + pose.mouthOpen * 1.45;
    y = cy + (y - cy) * openScale;
  }

  const z0 = avatarHeadRestDepth(part, x, y);
  if (part === 'neck') {
    // Neck pivots softly beneath the cranium without swinging wildly upside down
    const [rx, ry] = rotLoomisSphere3D(x, y, z0, pose.yawRad * 0.35, pose.pitchRad * 0.25, pose.rollRad * 0.35);
    return [Math.round(rx), Math.round(ry)];
  }

  const [rx, ry] = rotLoomisSphere3D(x, y, z0, pose.yawRad, pose.pitchRad, pose.rollRad);
  // Subtle diagonal artistic residual term (zero on principal axes)
  const corrScale = part === 'cranium' || part === 'hair' ? 1 : 0.45;
  const corrDx = (pose.wCorr / SIMPLEX_SCALE) * pose.yawSign * 14 * corrScale;
  const corrDy = (pose.wCorr / SIMPLEX_SCALE) * pose.pitchSign * 10 * corrScale;
  return [Math.round(rx + corrDx), Math.round(ry + corrDy)];
}

/**
 * Pure `CurveComplex` Loomis 2D Avatar Head for `@std/avatar_sphere_head`:
 *   - Shared-edge bilateral diffusion cranium (`Faces 1 & 2`, shared seam `EdgeId 2`, vertex `v1`)
 *   - Depth-sortable Left/Right Ears (`Faces 4 & 5`), Neck (`Face 3`), Stylized Hair Cap (`Face 6`)
 *   - Expressive Eyes (`Faces 7 & 8`, blink ports), Mouth (`Face 9`, open port), Brows & 3D Nose (`Edges 51..54`)
 *   - All vertex/edge IDs < 99 so `upgradeStarterAssetV2` (`EdgeId 2` -> `v99, e101, e102`) works cleanly.
 */
function buildAvatarSphereHeadComplex(): CurveComplex {
  const w1 = createPosWeight(1.0);
  const wArc = createPosWeight(0.76);
  const ink: RgbaF64 = [0.09, 0.13, 0.22, 1.0];
  const skinLit: RgbaF64 = [0.97, 0.85, 0.76, 1.0];
  const skinMid: RgbaF64 = [0.92, 0.75, 0.65, 1.0];
  const skinShade: RgbaF64 = [0.81, 0.61, 0.54, 1.0];
  const earTone: RgbaF64 = [0.90, 0.72, 0.63, 1.0];
  const neckTone: RgbaF64 = [0.78, 0.60, 0.54, 1.0];
  const hairDark: RgbaF64 = [0.16, 0.22, 0.36, 1.0];
  const hairSheen: RgbaF64 = [0.27, 0.41, 0.64, 1.0];
  const eyeFill: RgbaF64 = [0.10, 0.17, 0.30, 1.0];
  const mouthFill: RgbaF64 = [0.84, 0.36, 0.44, 1.0];

  const col = (left: RgbaF64, right: RgbaF64, softness: number): BilateralColor =>
    createBilateralColor(left, right, softness);

  const vertices: Vertex[] = [];
  const edges: CurveEdge[] = [];
  const faces: {
    id: number;
    halfEdges: { edge: number; forward: boolean }[];
    fill: FillStyle;
    topoEpoch: number;
  }[] = [];

  const addV = (id: number, x: Scalar, y: Scalar, rho: Scalar): void => {
    vertices.push(createVertex(id, x, y, rho, 1));
  };
  const addE = (
    id: number,
    vStart: number,
    vEnd: number,
    ctrlX: Scalar,
    ctrlY: Scalar,
    ctrlRho: Scalar,
    posWeight: PosWeight,
    c: BilateralColor,
  ): void => {
    edges.push({
      id,
      vStart,
      vEnd,
      ctrlX,
      ctrlY,
      ctrlRho,
      posWeight,
      colorStart: c,
      colorEnd: c,
      topoEpoch: 1,
    });
  };
  const addEllipseFace = (
    faceId: number,
    baseId: number,
    cx: Scalar,
    cy: Scalar,
    rx: Scalar,
    ry: Scalar,
    rho: Scalar,
    edgeCol: BilateralColor,
    fill: FillStyle,
  ): void => {
    const v0 = baseId;
    const v1 = baseId + 1;
    const v2 = baseId + 2;
    const v3 = baseId + 3;
    addV(v0, cx, cy - ry, rho);
    addV(v1, cx + rx, cy, rho);
    addV(v2, cx, cy + ry, rho);
    addV(v3, cx - rx, cy, rho);
    addE(v0, v0, v1, cx + rx, cy - ry, rho, wArc, edgeCol);
    addE(v1, v1, v2, cx + rx, cy + ry, rho, wArc, edgeCol);
    addE(v2, v2, v3, cx - rx, cy + ry, rho, wArc, edgeCol);
    addE(v3, v3, v0, cx - rx, cy - ry, rho, wArc, edgeCol);
    faces.push({
      id: faceId,
      halfEdges: [
        { edge: v0, forward: true },
        { edge: v1, forward: true },
        { edge: v2, forward: true },
        { edge: v3, forward: true },
      ],
      fill,
      topoEpoch: 1,
    });
  };

  // 1. Cranium (v1..6, e1..7, Faces 1 & 2 sharing vertical centerline seam EdgeId 2)
  const craniumLitEdge = col(skinLit, ink, 7.5);
  const craniumShadeEdge = col(skinShade, ink, 7.5);
  const seamCol = col(skinLit, skinMid, 12.0);
  addV(1, -355, -235, 56);
  addV(2, 0, -455, 52);
  addV(3, 0, 445, 52);
  addV(4, -315, 225, 56);
  addV(5, 355, -235, 56);
  addV(6, 315, 225, 56);

  addE(1, 1, 2, -235, -445, 56, wArc, craniumLitEdge);
  addE(2, 2, 3, 0, -5, -140, w1, seamCol);
  addE(3, 3, 4, -205, 415, 56, wArc, craniumLitEdge);
  addE(4, 4, 1, -408, 0, 56, wArc, craniumLitEdge);
  addE(5, 2, 5, 235, -445, 56, wArc, craniumShadeEdge);
  addE(6, 5, 6, 408, 0, 56, wArc, craniumShadeEdge);
  addE(7, 6, 3, 205, 415, 56, wArc, craniumShadeEdge);

  faces.push(
    {
      id: 1,
      halfEdges: [
        { edge: 1, forward: true },
        { edge: 2, forward: true },
        { edge: 3, forward: true },
        { edge: 4, forward: true },
      ],
      fill: { kind: 'diffusionHarmonic' },
      topoEpoch: 1,
    },
    {
      id: 2,
      halfEdges: [
        { edge: 5, forward: true },
        { edge: 6, forward: true },
        { edge: 7, forward: true },
        { edge: 2, forward: false },
      ],
      fill: { kind: 'diffusionHarmonic' },
      topoEpoch: 1,
    },
  );

  // 2. Neck (v11..14, e11..14, Face 3)
  const neckEdge = col(neckTone, ink, 6.0);
  addV(11, -122, 365, 48);
  addV(12, 122, 365, 48);
  addV(13, 152, 555, 48);
  addV(14, -152, 555, 48);
  addE(11, 11, 12, 0, 385, 48, w1, neckEdge);
  addE(12, 12, 13, 142, 462, 48, w1, neckEdge);
  addE(13, 13, 14, 0, 580, 48, w1, neckEdge);
  addE(14, 14, 11, -142, 462, 48, w1, neckEdge);
  faces.push({
    id: 3,
    halfEdges: [
      { edge: 11, forward: true },
      { edge: 12, forward: true },
      { edge: 13, forward: true },
      { edge: 14, forward: true },
    ],
    fill: { kind: 'solid', color: neckTone },
    topoEpoch: 1,
  });

  // 3. Left & Right Ears (Faces 4 & 5 — depth-sorted dynamically with yaw)
  const earEdge = col(earTone, ink, 5.5);
  addEllipseFace(4, 15, -388, 22, 60, 102, 46, earEdge, { kind: 'solid', color: earTone });
  addEllipseFace(5, 19, 388, 22, 60, 102, 46, earEdge, { kind: 'solid', color: skinShade });

  // 4. Stylized Hair Cap & Swept Bangs (v23..28, e23..28, Face 6)
  const hairEdge = col(hairDark, ink, 7.0);
  const hairTopEdge = col(hairSheen, ink, 8.5);
  addV(23, -382, -142, 56);
  addV(24, -242, -418, 56);
  addV(25, 0, -492, 56);
  addV(26, 242, -418, 56);
  addV(27, 382, -142, 56);
  addV(28, 36, -238, 52);
  addE(23, 23, 24, -365, -315, 56, wArc, hairTopEdge);
  addE(24, 24, 25, -135, -495, 56, wArc, hairTopEdge);
  addE(25, 25, 26, 135, -495, 56, wArc, hairTopEdge);
  addE(26, 26, 27, 365, -315, 56, wArc, hairEdge);
  addE(27, 27, 28, 212, -252, 52, w1, hairEdge);
  addE(28, 28, 23, -182, -295, 52, w1, hairEdge);
  faces.push({
    id: 6,
    halfEdges: [
      { edge: 23, forward: true },
      { edge: 24, forward: true },
      { edge: 25, forward: true },
      { edge: 26, forward: true },
      { edge: 27, forward: true },
      { edge: 28, forward: true },
    ],
    fill: { kind: 'diffusionHarmonic' },
    topoEpoch: 1,
  });

  // 5. Left & Right Eyes (Faces 7 & 8) + Mouth (Face 9)
  const eyeEdge = col(eyeFill, ink, 4.0);
  addEllipseFace(7, 31, -152, -18, 54, 44, 42, eyeEdge, { kind: 'solid', color: eyeFill });
  addEllipseFace(8, 35, 152, -18, 54, 44, 42, eyeEdge, { kind: 'solid', color: eyeFill });

  const mouthEdge = col(mouthFill, ink, 4.5);
  addEllipseFace(9, 41, 0, 198, 74, 28, 42, mouthEdge, { kind: 'solid', color: mouthFill });

  // 6. Open Ink Features: Brows (e51, e52) + 3D Protruding Nose Bridge & Tip (e53, e54)
  const featureInk = col(ink, ink, 3.0);
  addV(51, -218, -102, 58);
  addV(52, -84, -108, 58);
  addV(53, 84, -108, 58);
  addV(54, 218, -102, 58);
  addV(55, 0, -54, 50);
  addV(56, 0, 74, 56);
  addV(57, -26, 96, 52);

  addE(51, 51, 52, -152, -132, 58, w1, featureInk);
  addE(52, 53, 54, 152, -132, 58, w1, featureInk);
  addE(53, 55, 56, 12, 12, 52, w1, featureInk);
  addE(54, 56, 57, -6, 98, 52, w1, featureInk);

  return { vertices, edges, faces };
}

function portCont(portId: PortId, name: string, minVal: Scalar, maxVal: Scalar): PortSpec {
  return { portId, name, minVal, maxVal, domain: { kind: 'continuous' } };
}

function portFin(portId: PortId, name: string, count: number): PortSpec {
  return {
    portId,
    name,
    minVal: 0,
    maxVal: Math.max(0, count - 1),
    domain: { kind: 'discreteFin', count },
  };
}

function buildSharedTwoFaceComplex(
  pts: readonly (readonly [Scalar, Scalar])[],
  leftC: RgbaF64,
  rightC: RgbaF64,
  accentC: RgbaF64,
  softness: number,
  fillPrimary: FillStyle,
  fillSecondary: FillStyle,
): CurveComplex {
  const vertices: Vertex[] = pts.map(([x, y], idx) => createVertex(idx + 1, x, y, 200, 1));
  const w1 = createPosWeight(1.0);
  const cMain = createBilateralColor(leftC, rightC, softness);
  const cSeam = createBilateralColor(rightC, accentC, softness * 1.4);
  const cAcc = createBilateralColor(accentC, [0.08, 0.11, 0.17, 1.0], softness);

  const edgeDefs: readonly (readonly [number, number, number, Scalar, Scalar, BilateralColor])[] = [
    [1, 1, 2, Math.trunc((pts[0][0] + pts[1][0]) / 2), Math.trunc((pts[0][1] + pts[1][1]) / 2) - 220, cMain],
    [2, 2, 3, Math.trunc((pts[1][0] + pts[2][0]) / 2) + 120, Math.trunc((pts[1][1] + pts[2][1]) / 2), cSeam],
    [3, 3, 4, Math.trunc((pts[2][0] + pts[3][0]) / 2), Math.trunc((pts[2][1] + pts[3][1]) / 2) + 220, cMain],
    [4, 4, 1, Math.trunc((pts[3][0] + pts[0][0]) / 2) - 140, Math.trunc((pts[3][1] + pts[0][1]) / 2), cMain],
    [5, 2, 5, Math.trunc((pts[1][0] + pts[4][0]) / 2), Math.trunc((pts[1][1] + pts[4][1]) / 2) - 140, cAcc],
    [6, 5, 6, Math.trunc((pts[4][0] + pts[5][0]) / 2) + 160, Math.trunc((pts[4][1] + pts[5][1]) / 2), cAcc],
    [7, 6, 3, Math.trunc((pts[5][0] + pts[2][0]) / 2), Math.trunc((pts[5][1] + pts[2][1]) / 2) + 140, cAcc],
  ];

  const edges: CurveEdge[] = edgeDefs.map(([id, vStart, vEnd, ctrlX, ctrlY, col]) => ({
    id,
    vStart,
    vEnd,
    ctrlX,
    ctrlY,
    ctrlRho: 200,
    posWeight: w1,
    colorStart: col,
    colorEnd: col,
    topoEpoch: 1,
  }));

  return {
    ...emptyCurveComplex(),
    vertices,
    edges,
    faces: [
      {
        id: 1,
        halfEdges: [
          { edge: 1, forward: true },
          { edge: 2, forward: true },
          { edge: 3, forward: true },
          { edge: 4, forward: true },
        ],
        fill: fillPrimary,
        topoEpoch: 1,
      },
      {
        id: 2,
        halfEdges: [
          { edge: 5, forward: true },
          { edge: 6, forward: true },
          { edge: 7, forward: true },
          { edge: 2, forward: false },
        ],
        fill: fillSecondary,
        topoEpoch: 1,
      },
    ],
  };
}

type TimelineRigPart = 'shadow' | 'torso' | 'legL' | 'legR' | 'armL' | 'armR' | 'head';

interface ClipRigPose {
  readonly bodyX: number;
  readonly bodyY: number;
  readonly squashY: number;
  readonly torsoRot: number;
  readonly headTilt: number;
  readonly armLAng: number;
  readonly armRAng: number;
  readonly legLAng: number;
  readonly legRAng: number;
}

const ZERO_CLIP_RIG_POSE: ClipRigPose = {
  bodyX: 0,
  bodyY: 0,
  squashY: 0,
  torsoRot: 0,
  headTilt: 0,
  armLAng: 0,
  armRAng: 0,
  legLAng: 0,
  legRAng: 0,
};

function timelineRigPartForVertex(vid: number): TimelineRigPart {
  if (vid >= 11 && vid <= 14) return 'shadow';
  if (vid >= 21 && vid <= 24) return 'legL';
  if (vid >= 25 && vid <= 28) return 'legR';
  if (vid >= 31 && vid <= 34) return 'armL';
  if (vid >= 35 && vid <= 38) return 'armR';
  if (vid >= 41 && vid <= 58) return 'head';
  return 'torso'; // covers v1..v6 and v2-split vertex 99
}

/**
 * Articulated vector character for `@std/timeline_clip_rig`:
 * - Ground shadow (Face 1, v11..14) anchored on baseline y=548
 * - Torso left/right harmonic diffusion halves (Faces 2 & 3, v1..6) sharing `EdgeId 2`
 *   down the centerline so v1->v2 atomic subdivision (`v99`, `e101..102`) stays valid
 * - Left & right legs (Faces 4 & 5, v21..28) pivoting from hips `(±72, 195)`
 * - Left arm (Face 6, v31..34) & golden hero waving right arm (Face 10, v35..38) pivoting from `(±148, -112)`
 * - Head + expressive eyes (Faces 7, 8, 9, v41..58) pivoting from neck `(0, -195)`
 */
function buildTimelineClipRigComplex(): CurveComplex {
  const vertices: Vertex[] = [];
  const edges: CurveEdge[] = [];
  const faces: {
    id: number;
    halfEdges: { edge: number; forward: boolean }[];
    fill: FillStyle;
    topoEpoch: number;
  }[] = [];

  const w1 = createPosWeight(1.0);
  const wArc = createPosWeight(Math.SQRT1_2);
  const ink: RgbaF64 = [0.07, 0.10, 0.18, 0.94];
  const litTeal: RgbaF64 = [0.20, 0.78, 0.72, 1.0];
  const shadedTeal: RgbaF64 = [0.11, 0.50, 0.58, 1.0];
  const seamCol = createBilateralColor(litTeal, shadedTeal, 10.0);
  const torsoLeftInk = createBilateralColor(litTeal, ink, 5.0);
  const torsoRightInk = createBilateralColor(shadedTeal, ink, 5.0);
  const solidInk = createBilateralColor(ink, ink, 3.0);
  const shadowCol = createBilateralColor([0.04, 0.08, 0.15, 0.55], [0.04, 0.08, 0.15, 0.55], 4.0);
  const eyeCol = createBilateralColor([0.08, 0.12, 0.22, 1.0], [0.08, 0.12, 0.22, 1.0], 2.0);

  const addV = (id: number, x: Scalar, y: Scalar, rho: Scalar): void => {
    vertices.push(createVertex(id, x, y, rho, 1));
  };
  const addE = (
    id: number,
    vStart: number,
    vEnd: number,
    ctrlX: Scalar,
    ctrlY: Scalar,
    ctrlRho: Scalar,
    posWeight: ReturnType<typeof createPosWeight>,
    col: BilateralColor,
  ): void => {
    edges.push({
      id,
      vStart,
      vEnd,
      ctrlX,
      ctrlY,
      ctrlRho,
      posWeight,
      colorStart: col,
      colorEnd: col,
      topoEpoch: 1,
    });
  };
  const addEllipseFace = (
    faceId: number,
    baseId: number,
    cx: Scalar,
    cy: Scalar,
    rx: Scalar,
    ry: Scalar,
    rho: Scalar,
    edgeCol: BilateralColor,
    fill: FillStyle,
  ): void => {
    const v0 = baseId;
    const v1 = baseId + 1;
    const v2 = baseId + 2;
    const v3 = baseId + 3;
    addV(v0, cx - rx, cy, rho);
    addV(v1, cx, cy - ry, rho);
    addV(v2, cx + rx, cy, rho);
    addV(v3, cx, cy + ry, rho);
    addE(v0, v0, v1, cx - rx, cy - ry, rho, wArc, edgeCol);
    addE(v1, v1, v2, cx + rx, cy - ry, rho, wArc, edgeCol);
    addE(v2, v2, v3, cx + rx, cy + ry, rho, wArc, edgeCol);
    addE(v3, v3, v0, cx - rx, cy + ry, rho, wArc, edgeCol);
    faces.push({
      id: faceId,
      halfEdges: [
        { edge: v0, forward: true },
        { edge: v1, forward: true },
        { edge: v2, forward: true },
        { edge: v3, forward: true },
      ],
      fill,
      topoEpoch: 1,
    });
  };
  const addQuadFace = (
    faceId: number,
    baseId: number,
    pts: readonly [
      readonly [Scalar, Scalar],
      readonly [Scalar, Scalar],
      readonly [Scalar, Scalar],
      readonly [Scalar, Scalar],
    ],
    ctrls: readonly [
      readonly [Scalar, Scalar],
      readonly [Scalar, Scalar],
      readonly [Scalar, Scalar],
      readonly [Scalar, Scalar],
    ],
    rho: Scalar,
    edgeCol: BilateralColor,
    fill: FillStyle,
  ): void => {
    for (let i = 0; i < 4; i++) {
      addV(baseId + i, pts[i][0], pts[i][1], rho);
    }
    for (let i = 0; i < 4; i++) {
      addE(
        baseId + i,
        baseId + i,
        baseId + ((i + 1) % 4),
        ctrls[i][0],
        ctrls[i][1],
        rho,
        w1,
        edgeCol,
      );
    }
    faces.push({
      id: faceId,
      halfEdges: [
        { edge: baseId, forward: true },
        { edge: baseId + 1, forward: true },
        { edge: baseId + 2, forward: true },
        { edge: baseId + 3, forward: true },
      ],
      fill,
      topoEpoch: 1,
    });
  };

  // 1. Torso (v1..6, e1..7, Faces 2 & 3 sharing centerline EdgeId 2)
  addV(1, -145, -165, 65);
  addV(2, 0, -185, 55);
  addV(3, 0, 215, 55);
  addV(4, -125, 205, 65);
  addV(5, 145, -165, 65);
  addV(6, 125, 205, 65);

  addE(1, 1, 2, -74, -188, 65, w1, torsoLeftInk);
  addE(2, 2, 3, 0, 15, -130, w1, seamCol);
  addE(3, 3, 4, -64, 224, 65, w1, torsoLeftInk);
  addE(4, 4, 1, -168, 22, 65, w1, torsoLeftInk);
  addE(5, 2, 5, 74, -188, 65, w1, torsoRightInk);
  addE(6, 5, 6, 168, 22, 65, w1, torsoRightInk);
  addE(7, 6, 3, 64, 224, 65, w1, torsoRightInk);

  faces.push(
    {
      id: 2,
      halfEdges: [
        { edge: 1, forward: true },
        { edge: 2, forward: true },
        { edge: 3, forward: true },
        { edge: 4, forward: true },
      ],
      fill: { kind: 'diffusionHarmonic' },
      topoEpoch: 1,
    },
    {
      id: 3,
      halfEdges: [
        { edge: 5, forward: true },
        { edge: 6, forward: true },
        { edge: 7, forward: true },
        { edge: 2, forward: false },
      ],
      fill: { kind: 'diffusionHarmonic' },
      topoEpoch: 1,
    },
  );

  // 2. Ground Shadow (Face 1, v11..14)
  addEllipseFace(1, 11, 0, 548, 190, 28, -220, shadowCol, {
    kind: 'solid',
    color: [0.04, 0.08, 0.16, 0.72],
  });

  // 3. Left Leg (Face 4, v21..24) & Right Leg (Face 5, v25..28)
  addQuadFace(
    4,
    21,
    [[-112, 195], [-34, 195], [-42, 534], [-124, 534]],
    [[-73, 176], [-32, 366], [-83, 558], [-128, 366]],
    60,
    solidInk,
    { kind: 'solid', color: [0.16, 0.25, 0.44, 1.0] },
  );
  addQuadFace(
    5,
    25,
    [[34, 195], [112, 195], [124, 534], [42, 534]],
    [[73, 176], [128, 366], [83, 558], [32, 366]],
    60,
    solidInk,
    { kind: 'solid', color: [0.24, 0.38, 0.62, 1.0] },
  );

  // 4. Left Arm (Face 6, v31..34) & Hero Waving Right Arm (Face 10, v35..38)
  addQuadFace(
    6,
    31,
    [[-182, -116], [-116, -98], [-186, 134], [-254, 118]],
    [[-146, -152], [-146, 20], [-234, 178], [-228, 4]],
    58,
    solidInk,
    { kind: 'solid', color: [0.20, 0.56, 0.66, 1.0] },
  );
  addQuadFace(
    10,
    35,
    [[116, -98], [182, -116], [254, 118], [186, 134]],
    [[146, -152], [228, 4], [234, 178], [146, 20]],
    62,
    solidInk,
    { kind: 'solid', color: [0.96, 0.74, 0.24, 1.0] },
  );

  // 5. Head (Face 7, v41..44) + Left Eye (Face 8, v51..54) + Right Eye (Face 9, v55..58)
  addEllipseFace(7, 41, 0, -338, 132, 128, 65, solidInk, {
    kind: 'solid',
    color: [0.97, 0.84, 0.72, 1.0],
  });
  addEllipseFace(8, 51, -42, -346, 15, 21, -240, eyeCol, {
    kind: 'solid',
    color: [0.09, 0.13, 0.24, 1.0],
  });
  addEllipseFace(9, 55, 42, -346, 15, 21, -240, eyeCol, {
    kind: 'solid',
    color: [0.09, 0.13, 0.24, 1.0],
  });

  return {
    ...emptyCurveComplex(),
    vertices,
    edges,
    faces,
  };
}

function smoothstep01(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Orthogonal semantic clip curves for `@std/timeline_clip_rig`:
 * - Strict `Δ(0) = 0` rest pose across every timeline at `frameTick = 0`.
 * - `Main` (40 / idx 0): full-body rhythmic walk cycle & bounce (all 9 channels keyed).
 * - `Wave` (41 / idx 1): SPARSE upper-body-only friendly wave (`armRAng` + `headTilt` only;
 *   all body/leg/left-arm channels return `undefined` so `=` absolute mode overrides only
 *   the waving arm & head tilt without freezing walking legs or jump height!).
 * - `Jump` (42 / idx 2): full-body ballistic jump (crouch squash -> parabolic leap -> landing cushion).
 */
export function evalTimelineClipRigSparse(
  timelineId: number,
  frameTick: number,
  timelineIdx: number,
): Partial<ClipRigPose> {
  const u = Math.max(0, Math.min(1000, frameTick)) / 1000;
  const clipKind =
    timelineId === 40
      ? 0
      : timelineId === 41
        ? 1
        : timelineId === 42
          ? 2
          : ((timelineIdx % 3) + 3) % 3;

  if (clipKind === 0) {
    // Main: Full-body walk & upbeat bounce
    if (u === 0) return { ...ZERO_CLIP_RIG_POSE };
    const phase = u * Math.PI * 2;
    const s = Math.sin(phase);
    const bounce = s * s; // 0 at u=0, 0.5, 1; peaks at u=0.25, 0.75
    return {
      bodyX: s * 78,
      bodyY: -bounce * 44,
      squashY: bounce * 0.055,
      torsoRot: s * 0.085,
      headTilt: -s * 0.055,
      armLAng: -s * 0.36,
      armRAng: s * 0.36,
      legLAng: s * 0.46,
      legRAng: -s * 0.46,
    };
  }

  if (clipKind === 1) {
    // Wave: SPARSE local action — ONLY armRAng & headTilt are keyed!
    if (u === 0) return { armRAng: 0, headTilt: 0 };
    const env = smoothstep01(0.0, 0.18, u) * (1 - smoothstep01(0.82, 1.0, u));
    const waveOsc = Math.sin(u * Math.PI * 6);
    return {
      armRAng: env * (-2.38 + waveOsc * 0.42),
      headTilt: env * (0.20 + waveOsc * 0.05),
    };
  }

  // Jump: Full-body ballistic crouch -> airborne star-leap -> landing cushion
  if (u === 0 || u >= 1) return { ...ZERO_CLIP_RIG_POSE };
  if (u <= 0.22) {
    const crouch = Math.sin((u / 0.22) * Math.PI);
    return {
      bodyX: 0,
      bodyY: 0,
      squashY: -crouch * 0.24,
      torsoRot: crouch * 0.13,
      headTilt: -crouch * 0.10,
      armLAng: -crouch * 0.52,
      armRAng: crouch * 0.52,
      legLAng: crouch * 0.22,
      legRAng: -crouch * 0.22,
    };
  }
  if (u < 0.78) {
    const s = (u - 0.22) / 0.56;
    const arc = 4 * s * (1 - s);
    const stretch = Math.sin(s * Math.PI);
    return {
      bodyX: 0,
      bodyY: -arc * 340,
      squashY: stretch * 0.14,
      torsoRot: Math.sin(s * Math.PI * 2) * -0.05,
      headTilt: -stretch * 0.14,
      armLAng: stretch * 2.18,
      armRAng: -stretch * 2.18,
      legLAng: stretch * 0.46,
      legRAng: -stretch * 0.46,
    };
  }
  const land = Math.sin(((u - 0.78) / 0.22) * Math.PI);
  return {
    bodyX: 0,
    bodyY: 0,
    squashY: -land * 0.18,
    torsoRot: land * 0.09,
    headTilt: -land * 0.08,
    armLAng: -land * 0.36,
    armRAng: land * 0.36,
    legLAng: land * 0.18,
    legRAng: -land * 0.18,
  };
}

function rotateAround(
  x: number,
  y: number,
  px: number,
  py: number,
  rad: number,
): [number, number] {
  if (rad === 0) return [x, y];
  const dx = x - px;
  const dy = y - py;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return [px + dx * c - dy * s, py + dx * s + dy * c];
}

function deformTimelineClipRigPoint(
  part: TimelineRigPart,
  x: number,
  y: number,
  pose: ClipRigPose,
): [Scalar, Scalar] {
  if (
    pose.bodyX === 0 &&
    pose.bodyY === 0 &&
    pose.squashY === 0 &&
    pose.torsoRot === 0 &&
    pose.headTilt === 0 &&
    pose.armLAng === 0 &&
    pose.armRAng === 0 &&
    pose.legLAng === 0 &&
    pose.legRAng === 0
  ) {
    return [x, y];
  }

  if (part === 'shadow') {
    const airRatio = Math.max(0, -pose.bodyY / 380);
    const sx = Math.max(0.36, Math.min(1.22, 1 - airRatio * 0.56 - pose.squashY * 0.45));
    const sy = Math.max(0.55, Math.min(1.15, 1 - airRatio * 0.35));
    return [Math.round(x * sx + pose.bodyX), Math.round(548 + (y - 548) * sy)];
  }

  let px = x;
  let py = y;
  switch (part) {
    case 'head':
      [px, py] = rotateAround(px, py, 0, -195, pose.headTilt);
      break;
    case 'armL':
      [px, py] = rotateAround(px, py, -148, -112, pose.armLAng);
      break;
    case 'armR':
      [px, py] = rotateAround(px, py, 148, -112, pose.armRAng);
      break;
    case 'legL':
      [px, py] = rotateAround(px, py, -72, 195, pose.legLAng);
      break;
    case 'legR':
      [px, py] = rotateAround(px, py, 72, 195, pose.legRAng);
      break;
    case 'torso':
      break;
  }

  // Upper body rotates coherently around the waist pivot (0, 200)
  if (part !== 'legL' && part !== 'legR') {
    [px, py] = rotateAround(px, py, 0, 200, pose.torsoRot);
  }

  // Volume-preserving squash & stretch anchored at ground baseline y=540
  const sy = Math.max(0.65, Math.min(1.35, 1 + pose.squashY));
  const sx = 1 / Math.sqrt(sy);
  const qx = px * sx + pose.bodyX;
  const qy = 540 + (py - 540) * sy + pose.bodyY;
  return [Math.round(qx), Math.round(qy)];
}

export function createStarterAsset(id: StdStarterId | string): EncapsulatedAsset {
  let asset: EncapsulatedAsset;
  switch (id) {
    case '@std/portrait_diffusion_canvas':
      asset = {
        assetId: 101,
        name: id,
        privateComplex: buildSharedTwoFaceComplex(
          [[-900, -700], [150, -820], [180, 780], [-860, 700], [960, -560], [920, 620]],
          [0.95, 0.78, 0.68, 1.0],
          [0.82, 0.56, 0.48, 1.0],
          [0.29, 0.36, 0.56, 0.9],
          14.0,
          { kind: 'diffusionHarmonic' },
          { kind: 'diffusionHarmonic' },
        ),
        privateMatters: [],
        publicPorts: [
          portCont(1, 'shading.softness', 0, 1000),
          portCont(2, 'shadow.opacity', 0, 1000),
        ],
        portValues: { 1: 380, 2: 620 },
      };
      break;

    case '@std/avatar_sphere_head': {
      const initSel = sphereToDualSelectors(180, -80, 1000, 1000);
      asset = {
        assetId: 102,
        name: id,
        privateComplex: buildAvatarSphereHeadComplex(),
        privateMatters: [
          {
            kind: 'sphereRig',
            id: 10,
            yaw: 180,
            pitch: -80,
            roll: 0,
            anchorCount: 4,
            blendMode: { kind: 'isomorphic', weights: sphereRigSimplexWeights(180, -80) },
          },
          {
            kind: 'actionTimeline',
            id: 11,
            name: 'turn.horizontal',
            parentOrigin: null,
            isMainDefault: false,
            cursorTick: initSel.frameH,
            durationTicks: 1000,
            looping: false,
            topoEpoch: 1,
          },
          {
            kind: 'actionTimeline',
            id: 12,
            name: 'tilt.vertical',
            parentOrigin: null,
            isMainDefault: false,
            cursorTick: initSel.frameV,
            durationTicks: 1000,
            looping: false,
            topoEpoch: 1,
          },
          {
            kind: 'frameSelector',
            id: 13,
            name: 'selector.head',
            targetTimeline: 11,
            frameTick: initSel.frameH,
            weight: initSel.weightH,
            minTick: 0,
            maxTick: 1000,
            entries: [
              { timelineId: 11, frameTick: initSel.frameH, weight: initSel.weightH, minTick: 0, maxTick: 1000 },
              { timelineId: 12, frameTick: initSel.frameV, weight: initSel.weightV, minTick: 0, maxTick: 1000 },
            ],
          },
        ],
        publicPorts: [
          portCont(1, 'head.yaw', -1000, 1000),
          portCont(2, 'head.pitch', -1000, 1000),
          portCont(3, 'head.roll', -1000, 1000),
          portCont(4, 'mouth.open', 0, 1000),
          portCont(5, 'blink.left', 0, 1000),
          portCont(6, 'blink.right', 0, 1000),
        ],
        portValues: { 1: 180, 2: -80, 3: 0, 4: 150, 5: 0, 6: 0 },
      };
      break;
    }

    case '@std/character_multiskeleton':
      asset = {
        assetId: 103,
        name: id,
        privateComplex: buildSharedTwoFaceComplex(
          [[-820, -640], [60, -680], [80, 680], [-780, 640], [920, -340], [880, 460]],
          [0.24, 0.56, 0.86, 1.0],
          [0.16, 0.34, 0.60, 1.0],
          [0.95, 0.72, 0.36, 1.0],
          8.0,
          { kind: 'diffusionHarmonic' },
          { kind: 'solid', color: [0.92, 0.68, 0.32, 1.0] },
        ),
        privateMatters: [
          {
            kind: 'skeleton',
            id: 20,
            numVariants: 3,
            activeVariant: 0,
            jointAngles: [120, -240],
            boneRadii: [220, 180],
            bendSigns: [true, false],
          },
        ],
        publicPorts: [
          portCont(1, 'arm.ik_x', -1000, 1000),
          portCont(2, 'arm.ik_y', -1000, 1000),
          portFin(3, 'body.pose_variant', 3),
        ],
        portValues: { 1: 320, 2: -120, 3: 0 },
      };
      break;

    case '@std/stage3d_parallax_camera':
      asset = {
        assetId: 104,
        name: id,
        privateComplex: buildSharedTwoFaceComplex(
          [[-980, -620], [140, -720], [140, 720], [-980, 620], [980, -480], [980, 480]],
          [0.18, 0.30, 0.52, 1.0],
          [0.26, 0.58, 0.82, 1.0],
          [0.94, 0.62, 0.38, 1.0],
          12.0,
          { kind: 'diffusionHarmonic' },
          { kind: 'diffusionHarmonic' },
        ),
        privateMatters: [
          {
            kind: 'stage3D',
            id: 30,
            camX: 140,
            camY: -60,
            camZ: 950,
            camYaw: 0,
            camPitch: 0,
            focusDist: 750,
            zNear: 10,
          },
          {
            kind: 'sphereRig',
            id: 31,
            yaw: 140,
            pitch: -60,
            roll: 0,
            anchorCount: 4,
            blendMode: { kind: 'isomorphic', weights: sphereRigSimplexWeights(140, -60) },
          },
        ],
        publicPorts: [
          portCont(1, 'cam.x', -1000, 1000),
          portCont(2, 'cam.y', -1000, 1000),
          portCont(3, 'cam.z', 100, 2000),
          portCont(4, 'cam.fov', 200, 1200),
          portCont(5, 'cam.focus_dist', 100, 2000),
        ],
        portValues: { 1: 140, 2: -60, 3: 950, 4: 600, 5: 750 },
      };
      break;

    case '@std/timeline_clip_rig':
      asset = {
        assetId: 105,
        name: id,
        privateComplex: buildTimelineClipRigComplex(),
        privateMatters: [
          {
            kind: 'actionTimeline',
            id: 40,
            name: 'main.global',
            parentOrigin: null,
            isMainDefault: true,
            cursorTick: Math.trunc(TICKS_PER_SECOND / 4),
            durationTicks: TICKS_PER_SECOND,
            looping: true,
            topoEpoch: 1,
          },
          {
            kind: 'actionTimeline',
            id: 41,
            name: 'action.wave',
            parentOrigin: [40, 0],
            isMainDefault: false,
            cursorTick: Math.trunc(TICKS_PER_SECOND / 4),
            durationTicks: TICKS_PER_SECOND,
            looping: true,
            topoEpoch: 1,
          },
          {
            kind: 'actionTimeline',
            id: 42,
            name: 'action.jump',
            parentOrigin: [40, 0],
            isMainDefault: false,
            cursorTick: 0,
            durationTicks: TICKS_PER_SECOND,
            looping: false,
            topoEpoch: 1,
          },
          {
            kind: 'frameSelector',
            id: 43,
            name: 'selector.clip',
            targetTimeline: 40,
            frameTick: 250,
            weight: 1000,
            minTick: 0,
            maxTick: 1000,
            entries: [
              { timelineId: 40, frameTick: 250, weight: 1000, minTick: 0, maxTick: 1000 },
              { timelineId: 41, frameTick: 250, weight: 0, minTick: 0, maxTick: 1000 },
              { timelineId: 42, frameTick: 0, weight: 0, minTick: 0, maxTick: 1000 },
            ],
          },
        ],
        publicPorts: [
          portCont(1, 'timeline.tick', 0, 1000),
          portFin(2, 'clip.active', 3),
          portCont(3, 'selector.weight', 0, 1000),
        ],
        portValues: { 1: 250, 2: 0, 3: 1000 },
      };
      break;

    case '@std/bitmap_warp_card':
      asset = {
        assetId: 106,
        name: id,
        privateComplex: buildSharedTwoFaceComplex(
          [[-860, -640], [0, -640], [0, 640], [-860, 640], [860, -640], [860, 640]],
          [0.28, 0.54, 0.88, 1.0],
          [0.42, 0.76, 0.92, 1.0],
          [0.64, 0.48, 0.90, 1.0],
          6.0,
          { kind: 'matterTexture', matterId: 50 },
          { kind: 'diffusionHarmonic' },
        ),
        privateMatters: [
          {
            kind: 'bitmap',
            id: 50,
            blobRef: 'blobs/std_bitmap_card_v1.rgba',
            width: 64,
            height: 64,
          },
        ],
        publicPorts: [
          portCont(1, 'warp.bend', -1000, 1000),
          portCont(2, 'warp.twist', -1000, 1000),
          portCont(3, 'opacity', 0, 1000),
        ],
        portValues: { 1: 180, 2: -120, 3: 920 },
      };
      break;

    case '@std/particle_fx_emitter':
      asset = {
        assetId: 107,
        name: id,
        privateComplex: buildSharedTwoFaceComplex(
          [[-620, -480], [0, -680], [0, 620], [-620, 480], [620, -480], [620, 480]],
          [0.95, 0.52, 0.22, 1.0],
          [0.98, 0.82, 0.34, 1.0],
          [0.44, 0.24, 0.62, 1.0],
          16.0,
          { kind: 'diffusionHarmonic' },
          { kind: 'diffusionHarmonic' },
        ),
        privateMatters: [
          {
            kind: 'particle',
            id: 60,
            seed: 42,
            capacity: 48,
            rate: 680,
          },
        ],
        publicPorts: [
          portCont(1, 'emit.rate', 0, 1000),
          portCont(2, 'emit.angle', -1000, 1000),
          portCont(3, 'emit.seed', 1, 9999),
        ],
        portValues: { 1: 680, 2: 0, 3: 42 },
      };
      break;

    case '@std/hair_ribbon_physics':
      asset = {
        assetId: 108,
        name: id,
        privateComplex: buildSharedTwoFaceComplex(
          [[-740, -760], [120, -800], [160, 740], [-700, 660], [820, -640], [900, 780]],
          [0.24, 0.34, 0.62, 1.0],
          [0.36, 0.56, 0.88, 1.0],
          [0.52, 0.78, 0.96, 1.0],
          11.0,
          { kind: 'diffusionHarmonic' },
          { kind: 'diffusionHarmonic' },
        ),
        privateMatters: [
          {
            kind: 'skeleton',
            id: 70,
            numVariants: 2,
            activeVariant: 0,
            jointAngles: [80, 140],
            boneRadii: [160, 120],
            bendSigns: [true, true],
          },
          {
            kind: 'physicsStep',
            id: 71,
            damping: 0.86,
            checkpointTick: 240,
          },
        ],
        publicPorts: [
          portCont(1, 'wind.x', -1000, 1000),
          portCont(2, 'wind.y', -1000, 1000),
          portCont(3, 'sim.damping', 50, 980),
          portCont(4, 'sim.bake_checkpoint', 0, 1000),
        ],
        portValues: { 1: 260, 2: -40, 3: 860, 4: 240 },
      };
      break;

    default:
      throw new Error(`unknown @std starter asset '${id}'`);
  }
  validateEncapsulatedAsset(asset);
  return asset;
}

export function createAllStarterAssets(): EncapsulatedAsset[] {
  return STD_STARTER_IDS.map((id) => createStarterAsset(id));
}

/** Materialize a canonical `@std/*` starter asset into a complete well-formed `WorldStateV9`. */
export function materializeStarterWorld(id: StdStarterId | string): WorldStateV9 {
  const asset = createStarterAsset(id);
  const warpEdges: WarpEdge[] = [];
  const warpRank: Record<number, number> = {};
  if (id === '@std/avatar_sphere_head') {
    // SphereRig(10) -> FrameSelector(13) -> Dual ActionTimelines(11,12)
    warpEdges.push({ driver: 10, target: 13 }, { driver: 13, target: 11 }, { driver: 13, target: 12 });
    warpRank[10] = 1;
    warpRank[13] = 2;
    warpRank[11] = 3;
    warpRank[12] = 3;
  } else if (id === '@std/timeline_clip_rig') {
    // Multiverse Main Timeline(40) forks Child Actions(41,42); FrameSelector(43) drives Action(41)
    warpEdges.push({ driver: 40, target: 41 }, { driver: 43, target: 41 });
    warpRank[40] = 1;
    warpRank[43] = 1;
    warpRank[41] = 2;
    warpRank[42] = 2;
  } else if (asset.privateMatters.length >= 2) {
    const drv = asset.privateMatters[0].id;
    const tgt = asset.privateMatters[1].id;
    warpEdges.push({ driver: drv, target: tgt });
    warpRank[drv] = 1;
    warpRank[tgt] = 2;
  }

  const secondaryBlend: BlendMode =
    id === '@std/portrait_diffusion_canvas'
      ? 'multiply'
      : id === '@std/particle_fx_emitter'
        ? 'add'
        : id === '@std/bitmap_warp_card'
          ? 'screen'
          : 'normal';

  const secondaryClip = id === '@std/portrait_diffusion_canvas' ? 1 : null;

  const children: SceneNode[] =
    id === '@std/timeline_clip_rig'
      ? [
          {
            id: 1,
            visible: true,
            opacity: 720,
            blend: 'normal',
            clipFace: null,
            payload: { kind: 'faces', faceIds: [1] },
            children: [],
          },
          {
            id: 2,
            visible: true,
            opacity: 1000,
            blend: 'normal',
            clipFace: null,
            payload: { kind: 'faces', faceIds: [4] },
            children: [],
          },
          {
            id: 3,
            visible: true,
            opacity: 1000,
            blend: 'normal',
            clipFace: null,
            payload: { kind: 'edges', edgeIds: [21, 22, 23, 24] },
            children: [],
          },
          {
            id: 4,
            visible: true,
            opacity: 1000,
            blend: 'normal',
            clipFace: null,
            payload: { kind: 'faces', faceIds: [6] },
            children: [],
          },
          {
            id: 5,
            visible: true,
            opacity: 1000,
            blend: 'normal',
            clipFace: null,
            payload: { kind: 'edges', edgeIds: [31, 32, 33, 34] },
            children: [],
          },
          {
            id: 6,
            visible: true,
            opacity: 1000,
            blend: 'normal',
            clipFace: null,
            payload: { kind: 'faces', faceIds: [5] },
            children: [],
          },
          {
            id: 7,
            visible: true,
            opacity: 1000,
            blend: 'normal',
            clipFace: null,
            payload: { kind: 'edges', edgeIds: [25, 26, 27, 28] },
            children: [],
          },
          {
            id: 8,
            visible: true,
            opacity: 1000,
            blend: 'normal',
            clipFace: null,
            payload: { kind: 'faces', faceIds: [2, 3] },
            children: [],
          },
          {
            id: 9,
            visible: true,
            opacity: 1000,
            blend: 'normal',
            clipFace: null,
            payload: { kind: 'edges', edgeIds: [1, 2, 3, 4, 5, 6, 7] },
            children: [],
          },
          {
            id: 10,
            visible: true,
            opacity: 1000,
            blend: 'normal',
            clipFace: null,
            payload: { kind: 'faces', faceIds: [7] },
            children: [],
          },
          {
            id: 11,
            visible: true,
            opacity: 1000,
            blend: 'normal',
            clipFace: null,
            payload: { kind: 'edges', edgeIds: [41, 42, 43, 44] },
            children: [],
          },
          {
            id: 12,
            visible: true,
            opacity: 1000,
            blend: 'normal',
            clipFace: null,
            payload: { kind: 'faces', faceIds: [8, 9] },
            children: [],
          },
          {
            id: 13,
            visible: true,
            opacity: 1000,
            blend: 'normal',
            clipFace: null,
            payload: { kind: 'faces', faceIds: [10] },
            children: [],
          },
          {
            id: 14,
            visible: true,
            opacity: 1000,
            blend: 'normal',
            clipFace: null,
            payload: { kind: 'edges', edgeIds: [35, 36, 37, 38] },
            children: [],
          },
          ...asset.privateMatters.map((m, idx): SceneNode => ({
            id: 20 + idx,
            visible: true,
            opacity: 1000,
            blend: 'normal',
            clipFace: null,
            payload: { kind: 'matterVisual', matterId: m.id },
            children: [],
          })),
        ]
      : id === '@std/avatar_sphere_head'
        ? [
            {
              id: 1,
              visible: true,
              opacity: 1000,
              blend: 'normal',
              clipFace: null,
              payload: { kind: 'faces', faceIds: [3] },
              children: [],
            },
            {
              id: 2,
              visible: true,
              opacity: 1000,
              blend: 'normal',
              clipFace: null,
              payload: { kind: 'faces', faceIds: [4] },
              children: [],
            },
            {
              id: 3,
              visible: true,
              opacity: 1000,
              blend: 'normal',
              clipFace: null,
              payload: { kind: 'faces', faceIds: [5] },
              children: [],
            },
            {
              id: 4,
              visible: true,
              opacity: 1000,
              blend: 'normal',
              clipFace: null,
              payload: { kind: 'faces', faceIds: [1] },
              children: [],
            },
            {
              id: 5,
              visible: true,
              opacity: 1000,
              blend: 'normal',
              clipFace: null,
              payload: { kind: 'faces', faceIds: [2] },
              children: [],
            },
            {
              id: 6,
              visible: true,
              opacity: 1000,
              blend: 'normal',
              clipFace: null,
              payload: { kind: 'edges', edgeIds: [1, 2, 3, 4, 5, 6, 7] },
              children: [],
            },
            {
              id: 7,
              visible: true,
              opacity: 1000,
              blend: 'normal',
              clipFace: null,
              payload: { kind: 'faces', faceIds: [6] },
              children: [],
            },
            {
              id: 8,
              visible: true,
              opacity: 1000,
              blend: 'normal',
              clipFace: null,
              payload: { kind: 'faces', faceIds: [7, 8, 9] },
              children: [],
            },
            {
              id: 9,
              visible: true,
              opacity: 1000,
              blend: 'normal',
              clipFace: null,
              payload: { kind: 'edges', edgeIds: [51, 52, 53, 54] },
              children: [],
            },
            ...asset.privateMatters.map((m, idx): SceneNode => ({
              id: 10 + idx,
              visible: true,
              opacity: 1000,
              blend: 'normal',
              clipFace: null,
              payload: { kind: 'matterVisual', matterId: m.id },
              children: [],
            })),
          ]
        : [
          {
            id: 1,
            visible: true,
            opacity: 1000,
            blend: 'normal',
            clipFace: null,
            payload: { kind: 'faces', faceIds: [1] },
            children: [],
          },
          {
            id: 2,
            visible: true,
            opacity: id === '@std/portrait_diffusion_canvas' ? 620 : 920,
            blend: secondaryBlend,
            clipFace: secondaryClip,
            payload: { kind: 'faces', faceIds: [2] },
            children: [],
          },
          {
            id: 3,
            visible: true,
            opacity: 1000,
            blend: 'normal',
            clipFace: null,
            payload: { kind: 'edges', edgeIds: asset.privateComplex.edges.map((e) => e.id) },
            children: [],
          },
          ...asset.privateMatters.map((m, idx): SceneNode => ({
            id: 10 + idx,
            visible: true,
            opacity: 1000,
            blend: 'normal',
            clipFace: null,
            payload: { kind: 'matterVisual', matterId: m.id },
            children: [],
          })),
        ];

  const base: WorldStateV9 = syncEpochsFromComplex({
    ...createEmptyWorldV9(),
    complex: asset.privateComplex,
    scene: {
      id: 0,
      visible: true,
      opacity: 1000,
      blend: 'normal',
      clipFace: null,
      payload: { kind: 'empty' },
      children,
      assetRef: asset.assetId,
    },
    matters: asset.privateMatters,
    warpEdges,
    warpRank,
    assets: [asset],
    publicPorts: asset.publicPorts,
    portValues: { ...asset.portValues },
  });
  validateWorldWellFormed(base);
  return base;
}

/**
 * Builder v1 -> v2 artwork overhaul on an `EncapsulatedAsset`:
 * atomically splits shared seam edge `EdgeId 2` via exact rational de Casteljau subdivision
 * (adding vertex `99` and sub-edges `101, 102`) while keeping `publicPorts` and `portValues`
 * strictly identical (`worldUpgrade_preserves_driver_script`).
 */
export function upgradeStarterAssetV2(asset: EncapsulatedAsset): EncapsulatedAsset {
  const orig = findEdge(asset.privateComplex, 2);
  if (!orig) {
    throw new Error(`asset '${asset.name}' missing seam edge 2 for v2 upgrade`);
  }
  const split = computeRationalSplit(asset.privateComplex, 2, 0.5, 99);
  const upgradedComplex = splitComplexEdge(
    asset.privateComplex,
    orig,
    split.vMid,
    101,
    102,
    split.ctrl1,
    split.ctrl2,
    split.w1,
    split.w2,
    split.cMid,
  );

  const upgraded: EncapsulatedAsset = {
    ...asset,
    name: asset.name.endsWith('@v2') ? asset.name : `${asset.name}@v2`,
    privateComplex: upgradedComplex,
    publicPorts: asset.publicPorts,
    portValues: { ...asset.portValues },
  };
  validateEncapsulatedAsset(upgraded);
  return upgraded;
}

/** Upgrade a materialized starter `WorldStateV9` in-place from v1 -> v2 preserving ports & scene refs. */
export function upgradeMaterializedWorldV2(w: WorldStateV9): WorldStateV9 {
  const targetEdge = findEdge(w.complex, 2);
  if (!targetEdge) return w; // already upgraded
  const split = computeRationalSplit(w.complex, 2, 0.5, 99);
  const complex = splitComplexEdge(
    w.complex,
    targetEdge,
    split.vMid,
    101,
    102,
    split.ctrl1,
    split.ctrl2,
    split.w1,
    split.w2,
    split.cMid,
  );
  const scene = rewriteSceneForSplit(w.scene, 2, 101, 102);
  const assets = w.assets.map((a) => (findEdge(a.privateComplex, 2) ? upgradeStarterAssetV2(a) : a));
  const next = syncEpochsFromComplex({
    ...w,
    complex,
    scene,
    assets,
    vertexTopoEpoch: { ...w.vertexTopoEpoch, [split.vMid.id]: split.vMid.topoEpoch },
    edgeTopoEpoch: {
      ...w.edgeTopoEpoch,
      101: targetEdge.topoEpoch + 1,
      102: targetEdge.topoEpoch + 1,
    },
  });
  validateWorldWellFormed(next);
  return next;
}

// ---------------------------------------------------------------------------
// 5. Pure Port-Driven Stage Evaluator (Feeds M2 Renderer + M4 Live Stage)
// ---------------------------------------------------------------------------

export interface EvaluatedStageView {
  readonly renderWorld: WorldStateV9;
  readonly guideLines: readonly VisualGuideLine[];
  readonly svfHandles: readonly SvfHandle[];
  readonly textures: ReadonlyMap<number, BitmapTextureV9>;
  readonly lensHandles: readonly InteractiveLensHandle[];
}

/**
 * Pure, deterministic projection of `WorldStateV9` + `portValues` + `animTick` into
 * a renderable `WorldStateV9` (with live port-driven vertex/color/opacity projection),
 * `VisualGuideLine[]`, `SvfHandle[]`, procedural `BitmapTextureV9` map, and interactive
 * 2D `LawfulLens` handles for direct canvas Driver manipulation.
 */
export function evaluateWorldWithPorts(
  world: WorldStateV9,
  assetId: StdStarterId | string,
  animTick = 0,
): EvaluatedStageView {
  const pv = world.portValues;
  const svfHandles: SvfHandle[] = [];
  const textures = new Map<number, BitmapTextureV9>();
  const lensHandles: InteractiveLensHandle[] = [];

  for (const m of world.matters) {
    if (m.kind === 'bitmap') {
      textures.set(m.id, generateProceduralBitmap(m));
    }
  }

  // Transform vertices & edges purely based on active asset ports (never mutating base `world`).
  let rotRad = 0;
  let tx = 0;
  let ty = 0;
  let scaleX = 1;
  let scaleY = 1;
  let bend = 0;
  let softnessScale = 1;
  let secondaryOpacityOverride: number | null = null;
  let timelineRigPose: ClipRigPose | null = null;
  let avatarHeadPose: AvatarHeadPose | null = null;
  let spherePoseOverride: MatterVisualContext['spherePose'];
  let layoutBBoxOverride: WorldBBox | undefined;

  switch (assetId) {
    case '@std/portrait_diffusion_canvas': {
      softnessScale = 0.25 + ((pv[1] ?? 380) / 1000) * 2.2;
      secondaryOpacityOverride = Math.max(0, Math.min(1000, Math.round(pv[2] ?? 620)));
      break;
    }
    case '@std/avatar_sphere_head': {
      const yawMilli = pv[1] ?? 180;
      const pitchMilli = pv[2] ?? -80;
      const rollMilli = pv[3] ?? 0;
      const mouth = Math.max(0, Math.min(1, (pv[4] ?? 150) / 1000));
      const blinkLeft = Math.max(0, Math.min(1, (pv[5] ?? 0) / 1000));
      const blinkRight = Math.max(0, Math.min(1, (pv[6] ?? 0) / 1000));
      const sphereMatter = world.matters.find(
        (m): m is SphereRigMatter => m.kind === 'sphereRig',
      );
      const headSel = world.matters.find(
        (m): m is FrameSelectorMatter => m.kind === 'frameSelector',
      );
      const portsMatchMatter =
        sphereMatter !== undefined &&
        sphereMatter.yaw === yawMilli &&
        sphereMatter.pitch === pitchMilli;
      const dualSel = sphereToDualSelectors(yawMilli, pitchMilli, 1000, 1000);
      const selEntries: readonly FrameSelectorEntry[] =
        headSel && portsMatchMatter
          ? getFrameSelectorEntries(headSel)
          : [
              { timelineId: 11, frameTick: dualSel.frameH, weight: dualSel.weightH, minTick: 0, maxTick: 1000 },
              { timelineId: 12, frameTick: dualSel.frameV, weight: dualSel.weightV, minTick: 0, maxTick: 1000 },
            ];
      const eH = selEntries.find((e) => e.timelineId === 11) ?? selEntries[0];
      const eV = selEntries.find((e) => e.timelineId === 12) ?? selEntries[1];
      const yawNorm = eH ? (eH.frameTick - 500) / 500 : yawMilli / 1000;
      const pitchNorm = eV ? (eV.frameTick - 500) / 500 : pitchMilli / 1000;
      const effYawMilli = Math.round(yawNorm * 1000);
      const effPitchMilli = Math.round(pitchNorm * 1000);
      const wCorr = Math.trunc(
        (Math.abs(effYawMilli) * Math.abs(effPitchMilli)) / SIMPLEX_SCALE,
      );
      const yawRad = yawNorm * (Math.PI * 0.48);
      const pitchRad = pitchNorm * (Math.PI * 0.42);
      const rollRad = (rollMilli / 1000) * (Math.PI * 0.28);

      avatarHeadPose = {
        yawRad,
        pitchRad,
        rollRad,
        mouthOpen: mouth,
        blinkLeft,
        blinkRight,
        wCorr,
        yawSign: Math.sign(yawNorm),
        pitchSign: Math.sign(pitchNorm),
      };

      const sphereR = 560;
      const sphereCy = -10;
      spherePoseOverride = {
        yaw: effYawMilli,
        pitch: effPitchMilli,
        roll: rollMilli,
        cx: 0,
        cy: sphereCy,
        radius: sphereR,
      };
      layoutBBoxOverride = {
        minX: -sphereR,
        maxX: sphereR,
        minY: sphereCy - sphereR,
        maxY: sphereCy + sphereR + 30,
      };

      const [gx, gy] = rotLoomisSphere3D(0, 0, sphereR, yawRad, pitchRad, rollRad);
      lensHandles.push({
        id: 'sphere-gaze',
        label: `3D 球面朝向 (yaw=${effYawMilli} pitch=${effPitchMilli})`,
        worldX: gx,
        worldY: sphereCy + gy,
        portX: 1,
        portY: 2,
        mapX: { offset: 0, scale: 1000 / sphereR },
        mapY: { offset: -sphereCy, scale: 1000 / sphereR },
        accent: 'amber',
      });
      break;
    }
    case '@std/character_multiskeleton': {
      const ikX = (pv[1] ?? 320) / 1000;
      const ikY = (pv[2] ?? -120) / 1000;
      const variant = pv[3] ?? 0;
      scaleX = variant === 2 ? 0.72 : variant === 1 ? 0.88 : 1.0;
      tx = variant === 2 ? 120 : variant === 1 ? 60 : 0;
      svfHandles.push(createSvfHandle([0.32, 0.0], 0.9, ikY * 0.4, [ikX * 0.24, ikY * 0.22], 1.0));
      lensHandles.push({
        id: 'arm-ik',
        label: 'arm.ik_x / ik_y',
        worldX: 320 + ikX * 570,
        worldY: ikY * 665,
        portX: 1,
        portY: 2,
        mapX: { offset: -320, scale: 1000 / 570 },
        mapY: { offset: 0, scale: 1000 / 665 },
        accent: 'amber',
      });
      break;
    }
    case '@std/stage3d_parallax_camera': {
      const camX = (pv[1] ?? 140) / 1000;
      const camY = (pv[2] ?? -60) / 1000;
      const camZ = Math.max(100, pv[3] ?? 950);
      const fov = Math.max(200, pv[4] ?? 600);
      tx = -camX * 280;
      ty = -camY * 220;
      const zScale = Math.max(0.65, Math.min(1.35, (950 / camZ) * (fov / 600)));
      scaleX = zScale;
      scaleY = zScale;
      // Offset cascaded SphereRig cleanly into the upper-right of the camera frustum so it never collides with cam-pan
      spherePoseOverride = {
        yaw: Math.max(-1000, Math.min(1000, Math.round(140 + camX * 420))),
        pitch: Math.max(-1000, Math.min(1000, Math.round(-60 + camY * 360))),
        roll: 0,
        cx: Math.round(-camX * 220 + 440 * zScale),
        cy: Math.round(-camY * 180 - 210 * zScale),
        radius: Math.round(210 * zScale),
      };
      lensHandles.push({
        id: 'cam-pan',
        label: 'cam.x / cam.y',
        worldX: -camX * 500,
        worldY: -camY * 500,
        portX: 1,
        portY: 2,
        mapX: { offset: 0, scale: -2 },
        mapY: { offset: 0, scale: -2 },
        accent: 'cyan',
      });
      break;
    }
    case '@std/timeline_clip_rig': {
      const actionTimelines = world.matters.filter(
        (m): m is ActionTimelineMatter => m.kind === 'actionTimeline',
      );
      const clipSel = world.matters.find(
        (m): m is FrameSelectorMatter => m.kind === 'frameSelector',
      );
      const tickPort = Math.max(0, Math.min(1000, Math.round(pv[1] ?? 250)));
      const clip = Math.max(0, Math.min(Math.max(0, actionTimelines.length - 1), Math.round(pv[2] ?? 0)));
      const selWeight = Math.max(0, Math.min(1000, Math.round(pv[3] ?? 1000)));
      const activeAction = actionTimelines[clip];

      if (clipSel && actionTimelines.length > 0) {
        const rawEntries = getFrameSelectorEntries(clipSel);
        const firstTlId = actionTimelines[0]?.id;
        const isPristineDefault =
          clipSel.targetTimeline === firstTlId &&
          clipSel.frameTick === 250 &&
          clipSel.weight === 1000 &&
          rawEntries.every((e) =>
            e.blendMode !== 'absolute' &&
            (e.timelineId === firstTlId
              ? e.frameTick === 250 && e.weight === 1000
              : e.weight === 0),
          );
        const hasStatelessPortOverride =
          isPristineDefault &&
          (tickPort !== 250 || clip !== 0 || selWeight !== 1000);
        const effectiveEntries: readonly FrameSelectorEntry[] = hasStatelessPortOverride
          ? rawEntries.map((e) => ({
              ...e,
              frameTick: e.timelineId === activeAction?.id ? tickPort : e.frameTick,
              weight: e.timelineId === activeAction?.id ? selWeight : 0,
            }))
          : rawEntries;
        const tlIdxById = new Map(actionTimelines.map((a, idx) => [a.id, idx]));
        const foldCh = (key: keyof ClipRigPose): number =>
          evalFrameSelectorCollapseF64(0, effectiveEntries, (tid, f) =>
            evalTimelineClipRigSparse(tid, f, tlIdxById.get(tid) ?? 0)[key],
          );
        timelineRigPose = {
          bodyX: foldCh('bodyX'),
          bodyY: foldCh('bodyY'),
          squashY: foldCh('squashY'),
          torsoRot: foldCh('torsoRot'),
          headTilt: foldCh('headTilt'),
          armLAng: foldCh('armLAng'),
          armRAng: foldCh('armRAng'),
          legLAng: foldCh('legLAng'),
          legRAng: foldCh('legRAng'),
        };
      } else {
        const tl = world.matters.find(
          (m): m is ActionTimelineMatter | TimelineMatter =>
            m.kind === 'actionTimeline' || m.kind === 'timeline',
        );
        if (tl) {
          const sparse = evalTimelineClipRigSparse(tl.id, tickPort, clip);
          const wFrac = selWeight / 1000;
          timelineRigPose = {
            bodyX: (sparse.bodyX ?? 0) * wFrac,
            bodyY: (sparse.bodyY ?? 0) * wFrac,
            squashY: (sparse.squashY ?? 0) * wFrac,
            torsoRot: (sparse.torsoRot ?? 0) * wFrac,
            headTilt: (sparse.headTilt ?? 0) * wFrac,
            armLAng: (sparse.armLAng ?? 0) * wFrac,
            armRAng: (sparse.armRAng ?? 0) * wFrac,
            legLAng: (sparse.legLAng ?? 0) * wFrac,
            legRAng: (sparse.legRAng ?? 0) * wFrac,
          };
        }
      }
      break;
    }
    case '@std/bitmap_warp_card': {
      bend = (pv[1] ?? 180) / 1000;
      const twist = (pv[2] ?? -120) / 1000;
      secondaryOpacityOverride = Math.max(0, Math.min(1000, Math.round(pv[3] ?? 920)));
      rotRad = twist * 0.35;
      svfHandles.push(createSvfHandle([0, 0], 1.1, twist * 0.55, [0, bend * 0.28], 1.0));
      lensHandles.push({
        id: 'warp-handle',
        label: 'warp.bend / twist',
        worldX: twist * 600,
        worldY: bend * 500,
        portX: 2,
        portY: 1,
        mapX: { offset: 0, scale: 1000 / 600 },
        mapY: { offset: 0, scale: 1000 / 500 },
        accent: 'violet',
      });
      break;
    }
    case '@std/particle_fx_emitter': {
      const angle = (pv[2] ?? 0) / 1000;
      const rate = (pv[1] ?? 680) / 1000;
      scaleX = 0.85 + rate * 0.25;
      scaleY = 0.85 + rate * 0.25;
      rotRad = angle * 0.4;
      const rad = angle * Math.PI - Math.PI / 2;
      lensHandles.push({
        id: 'emit-dir',
        label: 'emit.angle',
        worldX: Math.cos(rad) * 520,
        worldY: 140 + Math.sin(rad) * 520,
        portX: 2,
        mapX: { offset: 0, scale: 1000 / 520 },
        accent: 'amber',
      });
      break;
    }
    case '@std/hair_ribbon_physics': {
      const wx = (pv[1] ?? 260) / 1000;
      const wy = (pv[2] ?? -40) / 1000;
      svfHandles.push(createSvfHandle([0.1, 0.2], 1.15, wx * 0.25, [wx * 0.32, wy * 0.22], 1.0));
      lensHandles.push({
        id: 'wind-vec',
        label: 'wind.x / wind.y',
        worldX: -780 + wx * 650 * 1.4,
        worldY: -560 + wy * 650 * 1.4,
        portX: 1,
        portY: 2,
        mapX: { offset: 780, scale: 1000 / (650 * 1.4) },
        mapY: { offset: 560, scale: 1000 / (650 * 1.4) },
        accent: 'emerald',
      });
      break;
    }
  }

  const cosR = Math.cos(rotRad);
  const sinR = Math.sin(rotRad);
  const xform = (x: number, y: number): [Scalar, Scalar] => {
    const sx = x * scaleX;
    const sy = y * scaleY + bend * (x * x) * 0.00022;
    const rx = sx * cosR - sy * sinR + tx;
    const ry = sx * sinR + sy * cosR + ty;
    return [Math.round(rx), Math.round(ry)];
  };

  const vertices: Vertex[] = world.complex.vertices.map((v) => {
    const [nx, ny] = timelineRigPose
      ? deformTimelineClipRigPoint(timelineRigPartForVertex(v.id), v.x, v.y, timelineRigPose)
      : avatarHeadPose
        ? deformAvatarSphereHeadPoint(avatarHeadPartForVertex(v.id), v.x, v.y, avatarHeadPose)
        : xform(v.x, v.y);
    return { ...v, x: nx, y: ny };
  });
  const edges: CurveEdge[] = world.complex.edges.map((e) => {
    const [cx, cy] = timelineRigPose
      ? deformTimelineClipRigPoint(
          timelineRigPartForVertex(e.vStart),
          e.ctrlX,
          e.ctrlY,
          timelineRigPose,
        )
      : avatarHeadPose
        ? deformAvatarSphereHeadPoint(
            avatarHeadPartForVertex(e.vStart),
            e.ctrlX,
            e.ctrlY,
            avatarHeadPose,
          )
        : xform(e.ctrlX, e.ctrlY);
    const scaleCol = (c: BilateralColor): BilateralColor => ({
      ...c,
      softness: Math.max(0.5, c.softness * softnessScale),
    });
    return {
      ...e,
      ctrlX: cx,
      ctrlY: cy,
      colorStart: scaleCol(e.colorStart),
      colorEnd: scaleCol(e.colorEnd),
    };
  });

  const patchScene = (node: SceneNode): SceneNode => {
    let kids = node.children.map(patchScene);
    // Dynamic ear occlusion depth-sort for @std/avatar_sphere_head based on yaw rotation
    if (avatarHeadPose && node.id === 0) {
      const earL = kids.find((c) => c.id === 2);
      const earR = kids.find((c) => c.id === 3);
      if (earL && earR) {
        const rest = kids.filter((c) => c.id !== 2 && c.id !== 3);
        const craniumIdx = rest.findIndex((c) => c.id === 4);
        const outlineIdx = rest.findIndex((c) => c.id === 6);
        if (craniumIdx >= 0 && outlineIdx >= craniumIdx) {
          const nearEar = avatarHeadPose.yawRad > 0.12 ? earL : avatarHeadPose.yawRad < -0.12 ? earR : null;
          const backEars = nearEar === earL ? [earR] : nearEar === earR ? [earL] : [earL, earR];
          kids = [
            ...rest.slice(0, craniumIdx),
            ...backEars,
            ...rest.slice(craniumIdx, outlineIdx + 1),
            ...(nearEar ? [nearEar] : []),
            ...rest.slice(outlineIdx + 1),
          ];
        }
      }
    }
    return {
      ...node,
      opacity:
        secondaryOpacityOverride !== null && node.id === 2 ? secondaryOpacityOverride : node.opacity,
      children: kids,
    };
  };

  const renderWorld: WorldStateV9 = {
    ...world,
    complex: { ...world.complex, vertices, edges },
    scene: patchScene(world.scene),
  };

  // Keep FrameSelector matters synchronized with direct portValues overrides (e.g. headless calls)
  // while preserving explicit multi-slot blends edited via frameSelectorEntryLens / canvas rings.
  const effectiveMatters: readonly Matter[] = world.matters.map((m): Matter => {
    if (m.kind !== 'frameSelector') return m;
    if (assetId === '@std/timeline_clip_rig') {
      const actionTlsLocal = world.matters.filter(
        (x): x is ActionTimelineMatter => x.kind === 'actionTimeline',
      );
      if (actionTlsLocal.length === 0) return m;
      const rawEntries = getFrameSelectorEntries(m);
      const firstTlId = actionTlsLocal[0]?.id;
      const tickPort = Math.max(0, Math.min(1000, Math.round(pv[1] ?? 250)));
      const clipIdx = Math.max(0, Math.min(actionTlsLocal.length - 1, Math.round(pv[2] ?? 0)));
      const selWeight = Math.max(0, Math.min(1000, Math.round(pv[3] ?? 1000)));
      const isPristineDefault =
        m.targetTimeline === firstTlId &&
        m.frameTick === 250 &&
        m.weight === 1000 &&
        rawEntries.every((e) =>
          e.blendMode !== 'absolute' &&
          (e.timelineId === firstTlId
            ? e.frameTick === 250 && e.weight === 1000
            : e.weight === 0),
        );
      if (!isPristineDefault || (tickPort === 250 && clipIdx === 0 && selWeight === 1000)) {
        return m;
      }
      const activeTl = actionTlsLocal[clipIdx];
      const syncedEntries = rawEntries.map((e) => ({
        ...e,
        frameTick: e.timelineId === activeTl.id ? tickPort : e.frameTick,
        weight: e.timelineId === activeTl.id ? selWeight : 0,
      }));
      return {
        ...m,
        targetTimeline: activeTl.id,
        frameTick: tickPort,
        weight: selWeight,
        entries: syncedEntries,
      };
    }
    if (assetId === '@std/avatar_sphere_head') {
      const sphereMatter = world.matters.find((x): x is SphereRigMatter => x.kind === 'sphereRig');
      const yawMilli = pv[1] ?? 180;
      const pitchMilli = pv[2] ?? -80;
      if (sphereMatter && sphereMatter.yaw === yawMilli && sphereMatter.pitch === pitchMilli) {
        return m;
      }
      const dualSel = sphereToDualSelectors(yawMilli, pitchMilli, 1000, 1000);
      const rawEntries = getFrameSelectorEntries(m);
      const syncedEntries = rawEntries.map((e, i) =>
        i === 0
          ? { ...e, frameTick: dualSel.frameH, weight: dualSel.weightH }
          : i === 1
            ? { ...e, frameTick: dualSel.frameV, weight: dualSel.weightV }
            : e,
      );
      return {
        ...m,
        frameTick: dualSel.frameH,
        weight: dualSel.weightH,
        entries: syncedEntries,
      };
    }
    return m;
  });

  const guideLines: VisualGuideLine[] = [];
  const actionTls = effectiveMatters.filter(
    (m): m is ActionTimelineMatter => m.kind === 'actionTimeline',
  );
  const activeTimelineId =
    assetId === '@std/timeline_clip_rig' && actionTls.length > 0
      ? actionTls[Math.max(0, Math.min(actionTls.length - 1, pv[2] ?? 0))].id
      : undefined;
  const timelineSelectPort =
    assetId === '@std/timeline_clip_rig' && actionTls.length > 0
      ? {
          portId: 2,
          valueByTimelineId: Object.fromEntries(actionTls.map((tlItem, idx) => [tlItem.id, idx])),
        }
      : undefined;
  let timelineFilmstrip: MatterVisualContext['timelineFilmstrip'];
  if (assetId === '@std/timeline_clip_rig' && actionTls.length > 0) {
    timelineFilmstrip = {
      defaultScrubPort: 1,
      sampleOverridesByTimelineId: Object.fromEntries(
        actionTls.map((tlItem, idx) => [tlItem.id, { 2: idx, 3: 1000 }]),
      ),
    };
  } else if (assetId === '@std/avatar_sphere_head') {
    timelineFilmstrip = {
      defaultScrubPort: 1,
      scrubPortByTimelineId: { 11: 1, 12: 2 },
      sampleOverridesByTimelineId: { 11: { 2: 0 }, 12: { 1: 0 } },
    };
  }
  const hiddenMatterIds = collectHiddenMatterVisualIds(renderWorld.scene);
  const visualCtx: MatterVisualContext = {
    matters: effectiveMatters,
    activeTimelineId,
    hasInteractiveHandleOnTimeline: false,
    layoutBBox: layoutBBoxOverride,
    timelineSelectPort,
    timelineFilmstrip,
    hiddenMatterIds,
    spherePose: spherePoseOverride,
  };
  if (assetId === '@std/timeline_clip_rig') {
    guideLines.push({
      tag: 'rig.ground',
      colorHex: '#475569',
      pts: [[-480, 548], [480, 548]],
      closed: false,
      dashed: true,
    });
  }
  for (const m of effectiveMatters) {
    if (hiddenMatterIds.has(m.id)) continue;
    guideLines.push(...projectMatterVisuals(m, pv, animTick, visualCtx));
  }

  return { renderWorld, guideLines, svfHandles, textures, lensHandles };
}
