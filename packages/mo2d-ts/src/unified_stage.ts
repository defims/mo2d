// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * mo2d v9.1 Unified Declarative Stage Evaluator & Asset Registry.
 *
 * Eliminates the dual-track `isShowcaseId` evaluation fork and hardcoded per-asset `switch(id)`
 * scripts: every asset (both the 5 high-density Flagship Showcases and the 8 normative RFC-003
 * `@std/*` Starters) registers under one `UnifiedAssetDescriptor` contract and evaluates through
 * declarative `Matter` + `SemanticTagIndex` + `RenderExtension` rules.
 */

import { type Capability } from './cocreate_caps.ts';
import {
  createPosWeight,
  type CurveEdge,
  type EdgeId,
  type FaceId,
  type PortId,
  type RgbaF64,
  type Scalar,
  type Vertex,
  type VertexId,
} from './curve_complex.ts';
import {
  rotateHueRgba,
  tintColor,
  type SemanticTagIndex,
} from './illustration_kit.ts';
import {
  evalSphereDualSelector,
  evalWeightedDelta,
  oneHotSimplex,
  sphereToDualSelectors,
  type ActionTimelineMatter,
  type FrameSelectorMatter,
  type Matter,
} from './matter_lens.ts';
import { createSvfHandle, type BitmapTextureV9, type SvfHandle } from './render_v9.ts';
import { type SceneNode } from './scene_tree.ts';
import {
  evalParticlesSeeded,
  evalStage3DProjection,
  PhysicsRibbonState,
  projectMatterVisuals,
  type EvaluatedStageView,
  type InteractiveLensHandle,
  type VisualGuideLine,
} from './std_library.ts';
import { type WorldStateV9 } from './world_machine.ts';

// ---------------------------------------------------------------------------
// 1. Unified View & Declarative Studio Action Contracts
// ---------------------------------------------------------------------------

export interface ShowcasePointLight2D {
  readonly id: string;
  readonly worldX: number;
  readonly worldY: number;
  readonly color: readonly [number, number, number];
  readonly intensity: number;
  readonly radiusWorld: number;
  readonly softSpread: number;
  readonly castsShadows: boolean;
}

export interface LightingScene2D {
  readonly enabled: boolean;
  readonly ambient: readonly [number, number, number];
  readonly lights: readonly ShowcasePointLight2D[];
  readonly occluderFaceIds: readonly FaceId[];
  readonly characterFaceIds: readonly FaceId[];
  readonly emissiveEdgeIds: readonly EdgeId[];
  readonly celTerminator: number;
  readonly rimStrength: number;
  readonly giBounceStrength: number;
}

export interface WarpFormulaTelemetry {
  readonly masterArcLength: number;
  readonly masterCurvature: number;
  readonly masterBendRatio: number;
  readonly drivenThicknessRho: number;
  readonly drivenFanAngleDeg: number;
  readonly drivenHueShiftDeg: number;
  readonly dagEdgeSummary: string;
}

export interface EvaluatedShowcaseStageView extends EvaluatedStageView {
  readonly lighting2D?: LightingScene2D;
  readonly warpFormula?: WarpFormulaTelemetry;
}

export type StageActionKind =
  | 'toggle_guides'
  | 'split_edge'
  | 'reset_view'
  | 'cycle_mood'
  | 'pause_sculpt'
  | 'open_cocreate'
  | 'fork_ai_safe'
  | 'fork_ai_protected'
  | 'upgrade_v2'
  | 'test_driver_guard'
  | 'test_dag_cycle'
  | 'run_wgsl_parity'
  | 'toggle_wgsl_source';

export interface StageActionSpec {
  readonly kind: StageActionKind;
  readonly label: string;
  readonly altLabel?: string;
  readonly tone?: 'default' | 'accent' | 'amber' | 'emerald' | 'danger';
  readonly portId?: PortId;
  readonly portCount?: number;
}

export type LiveReadoutKind =
  | 'none'
  | 'lighting_boundary'
  | 'dual_selector'
  | 'multiverse_timelines'
  | 'cocreate_proposal'
  | 'warp_dag_and_parity';

// ---------------------------------------------------------------------------
// 2. Declarative Rig Specifications (Data-Driven — Zero Per-ID Code Branches)
// ---------------------------------------------------------------------------

export interface LightMoodPreset {
  readonly keyColor: readonly [number, number, number];
  readonly rimColor: readonly [number, number, number];
  readonly ambient: readonly [number, number, number];
  readonly gradeKind: 'neutral' | 'warmSunset' | 'coolInk';
}

export interface Lighting2DRigSpec {
  readonly keyXPort: PortId;
  readonly keyYPort: PortId;
  readonly rimXPort: PortId;
  readonly rimYPort: PortId;
  readonly moodPort: PortId;
  readonly rhoPort?: PortId;
  readonly softnessPort?: PortId;
  readonly celTerminator: number;
  readonly rimStrength: number;
  readonly giBounceStrength: number;
  readonly moods: readonly LightMoodPreset[];
  readonly breathGroups: readonly string[];
  readonly swayGroups: readonly string[];
}

export interface Stage3DHeadTurnRigSpec {
  readonly yawPort: PortId;
  readonly pitchPort: PortId;
  readonly gazePort: PortId;
  readonly exprPort: PortId;
  readonly dampPort: PortId;
  readonly camZPort?: PortId;
  readonly lipSyncPort?: PortId;
  readonly mouthWeightPort?: PortId;
  readonly tailGroups: readonly string[];
  readonly hairBackGroup?: string;
  readonly backHeadGroup?: string;
  readonly torsoGroup?: string;
  readonly frontBowGroup?: string;
  readonly backCollarGroup?: string;
  readonly neckGroup?: string;
  readonly earLeftGroup: string;
  readonly earRightGroup: string;
  readonly faceGroups: readonly string[];
  readonly noseGroup?: string;
  readonly eyeLeftScleraGroup: string;
  readonly eyeRightScleraGroup: string;
  readonly eyeLeftIrisGroup: string;
  readonly eyeRightIrisGroup: string;
  readonly browGroups: readonly string[];
  readonly mouthGroup: string;
  readonly teethGroup?: string;
  readonly tongueGroup?: string;
  readonly lipsGroup?: string;
  readonly bangsGroup: string;
  readonly eyeCenterY: number;
  readonly mouthCenterY: number;
  readonly tailAnchorL: readonly [number, number];
  readonly tailAnchorR: readonly [number, number];
}

export interface MultiverseDanceRigSpec {
  readonly tickPort: PortId;
  readonly ampPort: PortId;
  readonly clipPort: PortId;
  readonly blendWeightPort: PortId;
  readonly camFollowPort: PortId;
}

export interface CoCreateKnightRigSpec {
  readonly windPort: PortId;
  readonly energyPort: PortId;
  readonly stancePort: PortId;
  readonly themePort: PortId;
  readonly tempoPort: PortId;
}

export interface WarpDagFormulaRigSpec {
  readonly bendPort: PortId;
  readonly thickPort: PortId;
  readonly fanPort: PortId;
  readonly huePort: PortId;
  readonly densityPort: PortId;
  readonly masterGroup: string;
  readonly drivenGroup: string;
  readonly pivot: readonly [number, number];
  readonly particleCapacity: number;
}

export interface DeclarativeRigSpec {
  readonly tags: SemanticTagIndex;
  readonly lighting2D?: Lighting2DRigSpec;
  readonly stage3DHeadTurn?: Stage3DHeadTurnRigSpec;
  readonly multiverseDance?: MultiverseDanceRigSpec;
  readonly knightCoCreate?: CoCreateKnightRigSpec;
  readonly warpDagFormula?: WarpDagFormulaRigSpec;
}

export interface UnifiedAssetDescriptor {
  readonly id: string;
  readonly category: 'flagship' | 'std';
  readonly index: string;
  readonly title: string;
  readonly shortTitle: string;
  readonly subtitle: string;
  readonly axiomProof: string;
  readonly guideHint: string;
  readonly defaultCapability: Capability;
  readonly autoAnimate: boolean;
  readonly defaultShowGuides: boolean;
  readonly alwaysShowHandles: boolean;
  readonly showVerticesInDriver?: boolean;
  readonly portLabels: Readonly<Record<PortId, string>>;
  readonly discreteLabels?: Readonly<Record<PortId, readonly string[]>>;
  readonly actions: readonly StageActionSpec[];
  readonly quickAction?: StageActionSpec;
  readonly liveReadout: LiveReadoutKind;
  readonly rebuildOnPort?: PortId;
  readonly materialize: (variantParam?: number) => {
    world: WorldStateV9;
    rigSpec?: DeclarativeRigSpec;
  };
  readonly upgradeV2?: (currentWorld: WorldStateV9) => {
    world: WorldStateV9;
    rigSpec?: DeclarativeRigSpec;
  };
  readonly evaluateCustom?: (
    world: WorldStateV9,
    animTick: number,
    upgradedV2: boolean,
  ) => EvaluatedShowcaseStageView;
}

// ---------------------------------------------------------------------------
// 3. Helper: Vertex-to-Group Index Resolver (From SemanticTagIndex)
// ---------------------------------------------------------------------------

function buildVertexGroupMembership(
  tags: SemanticTagIndex,
): {
  inGroup: (vid: VertexId, group: string) => boolean;
  inAnyGroup: (vid: VertexId, groups: readonly string[]) => boolean;
  depthOf: (vid: VertexId) => number;
} {
  const groupSets = new Map<string, Set<VertexId>>();
  const vertDepth = new Map<VertexId, number>();

  for (const [gName, vids] of Object.entries(tags.vertexGroups)) {
    const s = new Set<VertexId>(vids);
    groupSets.set(gName, s);
    const z = tags.groupDepthZ[gName];
    if (z !== undefined) {
      for (const vid of vids) {
        const prev = vertDepth.get(vid);
        if (prev === undefined || z > prev) {
          vertDepth.set(vid, z);
        }
      }
    }
  }

  return {
    inGroup: (vid, group) => groupSets.get(group)?.has(vid) ?? false,
    inAnyGroup: (vid, groups) => groups.some((g) => groupSets.get(g)?.has(vid) ?? false),
    depthOf: (vid) => vertDepth.get(vid) ?? 0,
  };
}

function applyGrade(c: RgbaF64, kind: 'neutral' | 'warmSunset' | 'coolInk'): RgbaF64 {
  if (kind === 'warmSunset') {
    return tintColor(c, 1.12, 0.95, 0.84, 0.03, 0.01, -0.02);
  }
  if (kind === 'coolInk') {
    const lum = c[0] * 0.28 + c[1] * 0.56 + c[2] * 0.16;
    return [
      Math.max(0, Math.min(1, lum * 0.82 + c[0] * 0.18)),
      Math.max(0, Math.min(1, lum * 0.94 + c[1] * 0.09)),
      Math.max(0, Math.min(1, lum * 1.1 + c[2] * 0.14)),
      c[3],
    ];
  }
  return c;
}

// ---------------------------------------------------------------------------
// 4. Unified Declarative Stage Evaluator (Single Pure Engine Pipeline)
// ---------------------------------------------------------------------------

export function evaluateDeclarativeStage(
  world: WorldStateV9,
  rig: DeclarativeRigSpec,
  animTick: number,
  upgradedV2: boolean,
): EvaluatedShowcaseStageView {
  const pv = world.portValues;
  const svfHandles: SvfHandle[] = [];
  const textures = new Map<number, BitmapTextureV9>();
  const guideLines: VisualGuideLine[] = [];
  const lensHandles: InteractiveLensHandle[] = [];
  let lighting2D: LightingScene2D | undefined;
  let warpFormula: WarpFormulaTelemetry | undefined;

  let vertices: Vertex[] = world.complex.vertices.map((v) => ({ ...v }));
  let edges: CurveEdge[] = world.complex.edges.map((e) => ({ ...e }));
  let scene: SceneNode = world.scene;

  const tSec = animTick / 60;
  const mem = buildVertexGroupMembership(rig.tags);

  // Project baseline standard Matter visuals automatically (`Visualizable` Axiom 2)
  for (const m of world.matters) {
    if (
      rig.stage3DHeadTurn &&
      (m.kind === 'sphereRig' || m.kind === 'stage3D' || m.kind === 'frameSelector')
    ) {
      continue;
    }
    guideLines.push(...projectMatterVisuals(m, pv, animTick));
  }

  // -------------------------------------------------------------------------
  // Module A: High-Density Illustration + Analytical 2D Raytraced GI & 2.5D Lighting
  // -------------------------------------------------------------------------
  if (rig.lighting2D) {
    const spec = rig.lighting2D;
    const kx = (pv[spec.keyXPort] ?? -540) + Math.sin(tSec * 0.9) * 24;
    const ky = (pv[spec.keyYPort] ?? -420) + Math.cos(tSec * 0.75) * 16;
    const rx = (pv[spec.rimXPort] ?? 560) + Math.cos(tSec * 1.1) * 20;
    const ry = (pv[spec.rimYPort] ?? -160) + Math.sin(tSec * 0.95) * 16;
    const moodIdx = Math.max(0, Math.min(spec.moods.length - 1, pv[spec.moodPort] ?? 0));
    const mood = spec.moods[moodIdx];
    const rhoOffset = spec.rhoPort !== undefined ? (pv[spec.rhoPort] ?? 40) : 0;
    const softScale =
      spec.softnessPort !== undefined ? 0.45 + ((pv[spec.softnessPort] ?? 620) / 1000) * 1.85 : 1.0;

    const breath = Math.sin(tSec * 1.7) * 10;
    const sway = Math.sin(tSec * 1.25) * 14;
    const lightBiasX = Math.max(-1, Math.min(1, kx / 800)) * 0.14;

    vertices = vertices.map((v) => {
      const isBreath = mem.inAnyGroup(v.id, spec.breathGroups);
      const isSway = mem.inAnyGroup(v.id, spec.swayGroups);
      return {
        ...v,
        x: Math.round(v.x + (isSway ? sway * Math.max(0, (v.y + 300) / 900) : 0)),
        y: Math.round(v.y + (isBreath ? breath : 0)),
        rho: Math.round(v.rho + rhoOffset),
      };
    });

    edges = edges.map((e) => {
      const sideFactor = e.ctrlX > 0 ? -lightBiasX : lightBiasX;
      const adj = (c: RgbaF64): RgbaF64 =>
        tintColor(
          applyGrade(c, mood.gradeKind),
          1 + sideFactor,
          1 + sideFactor * 0.92,
          1 + sideFactor * 0.82,
        );
      return {
        ...e,
        ctrlRho: Math.round(e.ctrlRho + rhoOffset),
        colorStart: {
          left: adj(e.colorStart.left),
          right: adj(e.colorStart.right),
          softness: Math.max(0.5, e.colorStart.softness * softScale),
        },
        colorEnd: {
          left: adj(e.colorEnd.left),
          right: adj(e.colorEnd.right),
          softness: Math.max(0.5, e.colorEnd.softness * softScale),
        },
      };
    });

    // Automatically resolve occluder/receiver25D/emissive sets from semantic tags!
    lighting2D = {
      enabled: true,
      ambient: mood.ambient,
      lights: [
        {
          id: 'gi-key-light',
          worldX: kx,
          worldY: ky,
          color: mood.keyColor,
          intensity: 1.32,
          radiusWorld: 2150,
          softSpread: 82,
          castsShadows: true,
        },
        {
          id: 'gi-rim-light',
          worldX: rx,
          worldY: ry,
          color: mood.rimColor,
          intensity: 1.15,
          radiusWorld: 1900,
          softSpread: 68,
          castsShadows: true,
        },
      ],
      occluderFaceIds: rig.tags.occluderFaceIds,
      characterFaceIds: rig.tags.receiver25DFaceIds,
      emissiveEdgeIds: rig.tags.emissiveEdgeIds,
      celTerminator: spec.celTerminator,
      rimStrength: spec.rimStrength,
      giBounceStrength: spec.giBounceStrength,
    };

    guideLines.push(
      { tag: 'gi.key_ray', colorHex: 'rgba(251,191,36,0.52)', pts: [[kx, ky], [0, -80]], closed: false, dashed: true },
      { tag: 'gi.rim_ray', colorHex: 'rgba(34,211,238,0.52)', pts: [[rx, ry], [0, -80]], closed: false, dashed: true },
    );
    lensHandles.push(
      {
        id: 'gi-key-light',
        label: '暖色主光源',
        worldX: kx,
        worldY: ky,
        portX: spec.keyXPort,
        portY: spec.keyYPort,
        mapX: { offset: 0, scale: 1 },
        mapY: { offset: 0, scale: 1 },
        accent: 'amber',
      },
      {
        id: 'gi-rim-light',
        label: '霓虹边缘光',
        worldX: rx,
        worldY: ry,
        portX: spec.rimXPort,
        portY: spec.rimYPort,
        mapX: { offset: 0, scale: 1 },
        mapY: { offset: 0, scale: 1 },
        accent: 'cyan',
      },
    );
  }

  // -------------------------------------------------------------------------
  // Module B: Stage3D True-3D 360° Head Turn + Vertical Pitch Fusion
  // (`ActionTimeline #11 HeadTurn_360` looping S^1 + `ActionTimeline #12 HeadPitch_DU`
  // fused via `evalSphereDualSelector` + `.heteromorphic` Front/Back seam + 3D Z-sort)
  // -------------------------------------------------------------------------
  if (rig.stage3DHeadTurn) {
    const sp = rig.stage3DHeadTurn;
    const yawMilli = pv[sp.yawPort] ?? 240;
    const pitchMilli = pv[sp.pitchPort] ?? -90;
    const dualSel = sphereToDualSelectors(yawMilli, pitchMilli, 1000, 1000);
    const gazeFollow = (pv[sp.gazePort] ?? 840) / 1000;
    const expr = pv[sp.exprPort] ?? 0;
    const damp = (pv[sp.dampPort] ?? 840) / 1000;
    const camZ = sp.camZPort !== undefined ? (pv[sp.camZPort] ?? 960) : 960;

    const exprW = oneHotSimplex(4, expr);
    const idleBreath = Math.sin(tSec * 2.1) * 10;
    const autoBlink = expr === 3 ? 1 : Math.sin(tSec * 0.85) > 0.965 ? 0.88 : 0;

    // Action Set 3: LipSync_Visemes (`ActionTimeline #18` + `FrameSelector #19`)
    const lipMode = sp.lipSyncPort !== undefined ? (pv[sp.lipSyncPort] ?? 0) : 0;
    const mouthWeight =
      sp.mouthWeightPort !== undefined
        ? Math.max(0, Math.min(1000, pv[sp.mouthWeightPort] ?? 860))
        : 860;

    const visemePresets: readonly {
      readonly name: string;
      readonly tick: number;
      readonly sx: number;
      readonly sy: number;
      readonly drop: number;
      readonly tongueLift: number;
    }[] = [
      { name: 'M(闭)', tick: 0, sx: 0.88, sy: 0.06, drop: -6, tongueLift: 0 },
      { name: 'A(啊)', tick: 200, sx: 1.08, sy: 1.72, drop: 26, tongueLift: -8 },
      { name: 'I(衣)', tick: 400, sx: 1.38, sy: 0.68, drop: 8, tongueLift: -2 },
      { name: 'U(乌)', tick: 600, sx: 0.56, sy: 1.18, drop: 18, tongueLift: 4 },
      { name: 'E(鹅)', tick: 800, sx: 1.24, sy: 1.14, drop: 16, tongueLift: -4 },
      { name: 'O(哦)', tick: 1000, sx: 0.74, sy: 1.56, drop: 24, tongueLift: 2 },
    ];

    let liveLipTick = 0;
    let liveLipName = 'M(闭)';
    let targetSx = 1.0;
    let targetSy = 0.08;
    let targetDrop = 0;
    let targetTongueLift = 0;

    if (sp.lipSyncPort !== undefined) {
      if (lipMode === 0) {
        const seq = [1, 4, 2, 0, 5, 1, 3, 4, 1, 0, 2, 5] as const;
        const rate = 4.6;
        const fIdx = tSec * rate;
        const i0 = Math.floor(fIdx) % seq.length;
        const i1 = (i0 + 1) % seq.length;
        const frac = fIdx - Math.floor(fIdx);
        const smooth = 0.5 - 0.5 * Math.cos(frac * Math.PI);
        const p0 = visemePresets[seq[i0]];
        const p1 = visemePresets[seq[i1]];
        liveLipTick = Math.round(p0.tick + (p1.tick - p0.tick) * smooth);
        liveLipName = smooth < 0.5 ? p0.name : p1.name;
        targetSx = p0.sx + (p1.sx - p0.sx) * smooth;
        targetSy = p0.sy + (p1.sy - p0.sy) * smooth;
        targetDrop = p0.drop + (p1.drop - p0.drop) * smooth;
        targetTongueLift = p0.tongueLift + (p1.tongueLift - p0.tongueLift) * smooth;
      } else {
        const preset = visemePresets[Math.max(1, Math.min(5, lipMode))];
        liveLipTick = preset.tick;
        liveLipName = preset.name;
        targetSx = preset.sx;
        targetSy = preset.sy;
        targetDrop = preset.drop;
        targetTongueLift = preset.tongueLift;
      }
    } else {
      targetSx =
        (exprW.weights[0] * 1.0 + exprW.weights[1] * 0.65 + exprW.weights[2] * 0.82 + exprW.weights[3] * 1.15) /
        1000;
      targetSy =
        (exprW.weights[0] * 1.0 + exprW.weights[1] * 2.15 + exprW.weights[2] * 0.44 + exprW.weights[3] * 1.28) /
        1000;
    }

    const lipSx = evalWeightedDelta(920, Math.round((targetSx - 0.92) * 1000), mouthWeight) / 1000;
    const lipSy = evalWeightedDelta(70, Math.round((targetSy - 0.07) * 1000), mouthWeight) / 1000;
    const lipDrop = evalWeightedDelta(0, Math.round(targetDrop), mouthWeight);
    const exprCornerLift = expr === 0 ? -10 : expr === 1 ? 6 : expr === 2 ? 12 : -14;
    const exprMouthScaleX = expr === 0 ? 1.04 : expr === 1 ? 0.84 : expr === 2 ? 0.86 : 1.08;
    const exprMouthScaleY = expr === 1 ? 1.24 : expr === 2 ? 0.72 : 1.0;

    // Stage3DMatter pinhole perspective camera + `projectPositiveWeight_exact` near-plane guard
    const stageMatter = world.matters.find((m) => m.kind === 'stage3D');
    const zNear = stageMatter && stageMatter.kind === 'stage3D' ? Math.max(120, stageMatter.zNear) : 120;
    if (stageMatter && stageMatter.kind === 'stage3D') {
      evalStage3DProjection({ ...stageMatter, camZ }, 1500, [0, 0], createPosWeight(1000), 620);
    }
    const camDist = 920 + camZ * 1.45;
    const zoomNorm = 0.9 + ((1280 - camZ) / 560) * 0.16;

    // Full 360° Yaw S^1 (`yawMilli ∈ [-1000, 1000]` -> `[-180°, +180°]`) + Vertical Pitch (`[-33°, +33°]`)
    const theta360 = ((dualSel.frameH - 500) / 500) * Math.PI; // [-π, +π] full 360° circle!
    const yawDeg = Math.round((theta360 * 180) / Math.PI);
    const isBackView = Math.abs(yawMilli) > 500; // Heteromorphic Front ↔ Back hemisphere seam at ±90°

    const MAX_PITCH_RAD = 0.58;
    const phi = ((dualSel.frameV - 500) / 500) * MAX_PITCH_RAD;

    // Smooth hemisphere-bounded facial angle for Front complex (prevents polygon flip approaching ±90°)
    // and symmetric rear angle `backDelta` for Rear complex (`0` at ±180° back, `±90°` at profiles)
    const frontNorm = Math.max(-1, Math.min(1, yawMilli / 500));
    const thetaFront = frontNorm * 0.84; // smooth 0° -> ±48° facial turn up to ±90° profile seam
    const thetaNose = frontNorm * 1.08; // stronger 3D nose protrusion reaching true profile at ±90°
    const backDelta = yawMilli >= 0 ? theta360 - Math.PI : theta360 + Math.PI; // [-π/2, +π/2] around ±180°
    const thetaBack = Math.max(-0.84, Math.min(0.84, backDelta * 0.56));

    const headCy = -115;
    const Rx = 420;
    const Ry = 490;
    const Rz = 268;

    const cos360 = Math.cos(theta360);
    const sin360 = Math.sin(theta360);
    const cosP = Math.cos(phi);
    const sinP = Math.sin(phi);

    // Exact 3D rotation around cranial pivot `(0, headCy, 0)` + Stage3D pinhole perspective projection
    const project3D = (
      X0: number,
      Y0: number,
      Z0: number,
      cT: number,
      sT: number,
      cP: number,
      sP: number,
    ): [number, number, number] => {
      const x1 = X0 * cT + Z0 * sT;
      const z1 = -X0 * sT + Z0 * cT;
      const y1 = Y0;
      const y2 = y1 * cP + z1 * sP;
      const z2 = -y1 * sP + z1 * cP;
      const x2 = x1;
      const persp = camDist / Math.max(zNear, camDist - z2);
      return [x2 * persp, headCy + y2 * persp, z2];
    };

    // Fuse ActionTimeline H (360° Yaw) + ActionTimeline V (Down↔Up Pitch) via Lean-verified `evalSphereDualSelector`
    const fuseHead3D = (
      restX: number,
      restY: number,
      surfaceZ: number,
      yawRad: number,
    ): [number, number, number] => {
      const invPersp0 = Math.max(zNear, camDist - surfaceZ) / camDist;
      const X0 = restX * invPersp0;
      const Y0 = (restY - headCy) * invPersp0;
      const Z0 = surfaceZ;

      const cT = Math.cos(yawRad);
      const sT = Math.sin(yawRad);

      // Animation 1: Pure Horizontal Turn (`ActionTimeline #11 HeadTurn_360`)
      const [hx, hy] = project3D(X0, Y0, Z0, cT, sT, 1, 0);
      const dHx = Math.round(hx - restX);
      const dHy = Math.round(hy - restY);

      // Cervical-spine settling when tilting head up (`sinP < 0`): real head pitch pivots
      // near the skull base rather than levitating the chin into an elongated neck.
      const cervicalDropY = Math.max(0, -sinP) * 76;

      // Animation 2: Pure Vertical Pitch (`ActionTimeline #12 HeadPitch_DU`)
      const [vx, vyRaw] = project3D(X0, Y0, Z0, 1, 0, cosP, sinP);
      const vy = vyRaw + cervicalDropY;
      const dVx = Math.round(vx - restX);
      const dVy = Math.round(vy - restY);

      // Exact 3D spherical composition target for oblique cross-coupling residual `deltaCorr`
      const [fx, fyRaw, fz] = project3D(X0, Y0, Z0, cT, sT, cosP, sinP);
      const fy = fyRaw + cervicalDropY;

      const rx = Math.round(restX);
      const ry = Math.round(restY);
      const baseX = evalSphereDualSelector(rx, dHx, dualSel.weightH, dVx, dualSel.weightV, 0, 0);
      const baseY = evalSphereDualSelector(ry, dHy, dualSel.weightH, dVy, dualSel.weightV, 0, 0);

      let outX = baseX;
      let outY = baseY;
      if (dualSel.weightCorr > 0) {
        const dCorrX = Math.round(((fx - baseX) * 1000) / dualSel.weightCorr);
        const dCorrY = Math.round(((fy - baseY) * 1000) / dualSel.weightCorr);
        outX = evalSphereDualSelector(rx, dHx, dualSel.weightH, dVx, dualSel.weightV, dCorrX, dualSel.weightCorr);
        outY = evalSphereDualSelector(ry, dHy, dualSel.weightH, dVy, dualSel.weightV, dCorrY, dualSel.weightCorr);
      } else if (dualSel.weightH === 1000 && dualSel.weightV === 1000) {
        outX = Math.round(fx);
        outY = Math.round(fy);
      }
      return [outX, outY, fz];
    };

    const cranialDepthFront = (x: number, y: number, reliefZ = 0): number => {
      const nx = x / Rx;
      const ny = (y - headCy) / Ry;
      const s = Math.sqrt(Math.max(0.05, 1 - 0.76 * nx * nx - 0.74 * ny * ny));
      return Rz * s + reliefZ;
    };

    // Live 3D camera depth for full-360° orbiting ears & twin tails (drives SceneTree Z-order & occlusion!)
    const [, , zEarL] = fuseHead3D(-358, 8, -45, theta360);
    const [, , zEarR] = fuseHead3D(358, 8, -45, theta360);
    const tailRootL3D = fuseHead3D(sp.tailAnchorL[0], sp.tailAnchorL[1], -165, theta360);
    const tailRootR3D = fuseHead3D(sp.tailAnchorR[0], sp.tailAnchorR[1], -165, theta360);
    const zTailL = tailRootL3D[2];
    const zTailR = tailRootR3D[2];

    const windX = -sin360 * 440 + Math.sin(tSec * 2.4) * 95;
    const ribL = new PhysicsRibbonState([sp.tailAnchorL[0], sp.tailAnchorL[1]], 5, 290);
    const ribR = new PhysicsRibbonState([sp.tailAnchorR[0], sp.tailAnchorR[1]], 5, 290);
    for (let i = 0; i < 16; i++) {
      ribL.step([tailRootL3D[0], tailRootL3D[1]], [windX - 70 * cos360, 275], damp);
      ribR.step([tailRootR3D[0], tailRootR3D[1]], [windX + 70 * cos360, 275], damp);
    }
    const tailDragL = (ribL.positions[4][0] - tailRootL3D[0]) * 0.34;
    const tailDragR = (ribR.positions[4][0] - tailRootR3D[0]) * 0.34;

    const xformPt = (x: number, y: number, vid: VertexId | null): [number, number] => {
      const zHint = vid !== null ? mem.depthOf(vid) : 0.2;

      // 1. Stationary sailor-collar torso (gentle breath + subtle shoulder perspective)
      if (vid !== null && sp.torsoGroup !== undefined && mem.inGroup(vid, sp.torsoGroup)) {
        return [Math.round(x * zoomNorm), Math.round((y + idleBreath * 0.45) * zoomNorm)];
      }

      // 1b. Front silk bow (visible on Front Hemisphere, subtle chest parallax)
      if (vid !== null && sp.frontBowGroup !== undefined && mem.inGroup(vid, sp.frontBowGroup)) {
        const chestDx = Math.sin(thetaFront) * 58;
        const chestSx = Math.max(0.58, Math.cos(thetaFront * 0.8));
        return [
          Math.round((x * chestSx + chestDx) * zoomNorm),
          Math.round((y + idleBreath * 0.45) * zoomNorm),
        ];
      }

      // 1c. Back sailor collar flap (visible on Rear Hemisphere, subtle back-shoulder turn)
      if (vid !== null && sp.backCollarGroup !== undefined && mem.inGroup(vid, sp.backCollarGroup)) {
        const backDx = Math.sin(thetaBack) * 54;
        const backSx = Math.max(0.66, Math.cos(thetaBack * 0.72));
        return [
          Math.round((x * backSx + backDx) * zoomNorm),
          Math.round((y + idleBreath * 0.45) * zoomNorm),
        ];
      }

      // 2. Neck smoothly bridges stationary collarbone (`headBlend = 0`) to 3D cranial base (`headBlend = 1`)
      if (vid !== null && sp.neckGroup !== undefined && mem.inGroup(vid, sp.neckGroup)) {
        const headBlend = Math.max(0, Math.min(1, (455 - y) / 300));
        const neckShiftX = sin360 * (56 - sinP * 54) * headBlend;
        const neckScaleX = 1 - 0.16 * Math.abs(sin360) * headBlend + sinP * 0.05 * headBlend;
        const neckLiftY = sinP * 68 * headBlend + Math.max(0, -sinP) * 28 * headBlend;
        const nx = x * neckScaleX + neckShiftX;
        const ny = y + neckLiftY + idleBreath * 0.45;
        return [Math.round(nx * zoomNorm), Math.round(ny * zoomNorm)];
      }

      // 3. Full 360° orbiting twin tails (roots orbit smoothly around skull & swap sides cleanly at ±180°!)
      if (vid !== null && mem.inAnyGroup(vid, sp.tailGroups)) {
        const isLeft = mem.inGroup(vid, sp.tailGroups[0]);
        const rootAnchor = isLeft ? sp.tailAnchorL : sp.tailAnchorR;
        const root3D = isLeft ? tailRootL3D : tailRootR3D;
        const tWeight = Math.max(0, Math.min(1.15, (y - rootAnchor[1]) / 1180));
        const dxFromRoot = x - rootAnchor[0];
        const dyFromRoot = y - rootAnchor[1];
        // Separate rest-pose outward flare (rotates cleanly with cos360 + profile sweep sin360) from ribbon thickness
        const baseFlare = (isLeft ? -210 : 210) * Math.sin(Math.min(1, tWeight) * 1.45);
        const ribbonLocal = dxFromRoot - baseFlare;
        const backSpreadBoost = 1 + Math.max(0, -cos360) * 0.36;
        const rotFlareX = baseFlare * cos360 * backSpreadBoost - tWeight * 105 * sin360;
        const preservedRibbon = ribbonLocal * (0.58 + 0.42 * Math.abs(cos360));
        const perspScale = camDist / Math.max(zNear, camDist - root3D[2]);
        const nx =
          root3D[0] +
          (rotFlareX + preservedRibbon) * (0.85 + 0.15 * perspScale) +
          (isLeft ? tailDragL : tailDragR) * tWeight;
        const ny = root3D[1] + dyFromRoot * (0.94 + 0.06 * perspScale) + idleBreath * 0.3;
        return [Math.round(nx * zoomNorm), Math.round(ny * zoomNorm)];
      }

      // 4. Spherical cranial back hair dome (remains a cohesive 3D head volume across all 360°!)
      if (vid !== null && sp.hairBackGroup !== undefined && mem.inGroup(vid, sp.hairBackGroup)) {
        const domeShiftX = -sin360 * 32;
        const domeShiftY = -sinP * 36 + Math.max(0, -sinP) * 42;
        return [
          Math.round((x + domeShiftX) * zoomNorm),
          Math.round((y + domeShiftY + idleBreath * 0.3) * zoomNorm),
        ];
      }

      // 4b. Rear Hemisphere sculpted back-of-head ("后脑勺"), nape wisps, crown whorl & halo (`|yaw| > 90°`)
      // Uses inverted pitch (`-sinP`) because the occiput sits on the `-Z` rear of the cranial pivot.
      if (vid !== null && sp.backHeadGroup !== undefined && mem.inGroup(vid, sp.backHeadGroup)) {
        const tipWeight = Math.max(0, Math.min(1, (y + 120) / 480));
        const swayX = x + Math.sin(tSec * 2.0) * 5 * tipWeight;
        const bx = swayX / 540;
        const by = (y - headCy) / 620;
        const surfS = Math.sqrt(Math.max(0.16, 1 - 0.56 * bx * bx - 0.56 * by * by));
        const zBack = 215 * surfS + 18;
        const invPersp0 = Math.max(zNear, camDist - zBack) / camDist;
        const X0 = swayX * invPersp0;
        const Y0 = (y - headCy) * invPersp0;
        const cB = Math.cos(thetaBack);
        const sB = Math.sin(thetaBack);
        const [rx, ryRaw] = project3D(X0, Y0, zBack, cB, sB, cosP, -sinP);
        const cervicalDropY = Math.max(0, -sinP) * 54;
        return [
          Math.round(rx * zoomNorm),
          Math.round((ryRaw + cervicalDropY + idleBreath * 0.35) * zoomNorm),
        ];
      }

      // 5. Full 360° orbiting lateral ears (`Z = -45` behind pivot -> true 360° orbit + pitch counter-motion!)
      if (
        vid !== null &&
        (mem.inGroup(vid, sp.earLeftGroup) || mem.inGroup(vid, sp.earRightGroup))
      ) {
        const isLeft = mem.inGroup(vid, sp.earLeftGroup);
        const earCx = isLeft ? -358 : 358;
        const earCy = 8;
        const [ecX, ecY, ecZ] = fuseHead3D(earCx, earCy, -45, theta360);
        const perspEar = camDist / Math.max(zNear, camDist - ecZ);
        // Preserve readable ear oval width at ±90° profile (where ear faces camera directly!)
        const earWidthFactor = 0.68 + 0.48 * Math.abs(sin360);
        const nx = ecX + (x - earCx) * earWidthFactor * perspEar;
        const ny = ecY + (y - earCy) * perspEar + idleBreath * 0.35;
        return [Math.round(nx * zoomNorm), Math.round(ny * zoomNorm)];
      }

      // 6. Protruding 3D nose relief (uses un-clamped `thetaNose` so at ±90° it pokes cleanly into profile!)
      if (vid !== null && sp.noseGroup !== undefined && mem.inGroup(vid, sp.noseGroup)) {
        const tipFactor = Math.max(0, Math.min(1, (y - 52) / 36));
        const noseZ = cranialDepthFront(x, y, 78 + tipFactor * 46);
        const [nx, ny] = fuseHead3D(x, y, noseZ, thetaNose);
        return [Math.round(nx * zoomNorm), Math.round((ny + idleBreath * 0.35) * zoomNorm)];
      }

      // 7. Eyes (iris & sclera) lying flush on curved 3D orbital surface + eyeball gaze follow
      if (vid !== null && (mem.inGroup(vid, sp.eyeLeftIrisGroup) || mem.inGroup(vid, sp.eyeRightIrisGroup))) {
        const isRight = mem.inGroup(vid, sp.eyeRightIrisGroup);
        const blinkScale = isRight && expr === 3 ? 0.08 : 1 - autoBlink * 0.86;
        const localX = x + Math.sin(thetaFront) * gazeFollow * 42;
        const localY = sp.eyeCenterY + (y - sp.eyeCenterY) * blinkScale + sinP * gazeFollow * 28;
        const [nx, ny] = fuseHead3D(localX, localY, cranialDepthFront(localX, localY, 22), thetaFront);
        return [Math.round(nx * zoomNorm), Math.round((ny + idleBreath * 0.35) * zoomNorm)];
      }

      if (vid !== null && (mem.inGroup(vid, sp.eyeLeftScleraGroup) || mem.inGroup(vid, sp.eyeRightScleraGroup))) {
        const isRight = mem.inGroup(vid, sp.eyeRightScleraGroup);
        const openY = isRight && expr === 3 ? 0.1 : expr === 1 ? 1.18 : 1 - autoBlink * 0.86;
        const localY = sp.eyeCenterY + (y - sp.eyeCenterY) * openY;
        const [nx, ny] = fuseHead3D(x, localY, cranialDepthFront(x, localY, 18), thetaFront);
        return [Math.round(nx * zoomNorm), Math.round((ny + idleBreath * 0.35) * zoomNorm)];
      }

      // 8. Clipped lip-sync mouth riding organically on 3D jaw surface
      if (
        vid !== null &&
        (mem.inGroup(vid, sp.mouthGroup) ||
          (sp.teethGroup !== undefined && mem.inGroup(vid, sp.teethGroup)) ||
          (sp.tongueGroup !== undefined && mem.inGroup(vid, sp.tongueGroup)) ||
          (sp.lipsGroup !== undefined && mem.inGroup(vid, sp.lipsGroup)))
      ) {
        const isTeeth = sp.teethGroup !== undefined && mem.inGroup(vid, sp.teethGroup);
        const isTongue = sp.tongueGroup !== undefined && mem.inGroup(vid, sp.tongueGroup);
        const combinedSx = lipSx * exprMouthScaleX;
        const combinedSy = Math.max(0.06, lipSy * exprMouthScaleY);
        const cornerFactor = Math.min(1, Math.abs(x) / 68);
        const cornerY = exprCornerLift * cornerFactor;

        let localY = (y - sp.mouthCenterY) * combinedSy;
        if (isTeeth) {
          localY = (y - sp.mouthCenterY) * (0.45 + 0.55 * combinedSy) - Math.max(0, (combinedSy - 0.5) * 6);
        } else if (isTongue) {
          localY = (y - sp.mouthCenterY) * combinedSy + targetTongueLift * (mouthWeight / 1000);
        }
        const mX = x * combinedSx;
        const mY = sp.mouthCenterY + localY + lipDrop * 0.35 + cornerY;
        const [nx, ny] = fuseHead3D(mX, mY, cranialDepthFront(mX, mY, 28), thetaFront);
        return [Math.round(nx * zoomNorm), Math.round((ny + idleBreath * 0.35) * zoomNorm)];
      }

      // 9. Eyebrows on 3D brow ridge
      if (vid !== null && mem.inAnyGroup(vid, sp.browGroups)) {
        let localY = y;
        if (expr === 1) {
          localY -= 18;
        } else if (expr === 2) {
          localY += Math.abs(x) < 155 ? 24 : -14;
        }
        const [nx, ny] = fuseHead3D(x, localY, cranialDepthFront(x, localY, 26), thetaFront);
        return [Math.round(nx * zoomNorm), Math.round((ny + idleBreath * 0.35) * zoomNorm)];
      }

      // 10. Foreground bangs & side framing locks: gentle non-inverting cranial curvature (`bangsRx = 560`)
      // with crown Z tapering (keeps crown merged into backDome on downward pitch) and tip-weighted sway.
      if (vid !== null && mem.inGroup(vid, sp.bangsGroup)) {
        const tipWeight = Math.max(0, Math.min(1, (y + 420) / 520));
        const swayX = x + Math.sin(tSec * 2.1) * 5 * tipWeight;
        const bx = swayX / 560;
        const by = (y - headCy) / 640;
        const surfS = Math.sqrt(Math.max(0.18, 1 - 0.52 * bx * bx - 0.56 * by * by));
        const crownFade = Math.max(0, Math.min(1, (-360 - y) / 320));
        const sideFade = Math.max(0, Math.min(1, (Math.abs(swayX) - 240) / 200));
        const bangsRelief = 30 * (1 - 0.55 * crownFade) * (1 - 0.45 * sideFade);
        const bangsZ = (232 * surfS + bangsRelief) * (1 - 0.72 * crownFade);
        const [nx, ny] = fuseHead3D(swayX, y, bangsZ, thetaFront);
        return [Math.round(nx * zoomNorm), Math.round((ny + idleBreath * 0.36) * zoomNorm)];
      }

      // 11. Face cranial shell: true ellipsoidal depth (temples/rim sit near equatorial Z≈22 while
      // face center protrudes to Z≈237) + smooth near-side skull wrap & continuous far-cheek curve
      if (vid !== null && mem.inAnyGroup(vid, sp.faceGroups)) {
        const fxNorm = x / 356;
        const fyNorm = (y - headCy) / 455;
        const rimDist2 = Math.min(0.985, 0.96 * fxNorm * fxNorm + 0.86 * fyNorm * fyNorm);
        const faceZ = 22 + 215 * Math.sqrt(Math.max(0.015, 1 - rimDist2));
        const [nx0, ny0] = fuseHead3D(x, y, faceZ, thetaFront);
        const absSinT = Math.abs(Math.sin(thetaFront));
        const isNearSide = x * thetaFront < 0;
        const rimWeight = Math.max(0, Math.min(1, (Math.abs(x) - 110) / 240));
        const upperCheekW = Math.max(0, Math.min(1, (240 - y) / 360));
        const nearWrapX = isNearSide ? Math.sign(x) * absSinT * 115 * rimWeight * upperCheekW : 0;
        const cheekBell = Math.exp(-Math.pow((y - 75) / 145, 2));
        const farCheekCurve = !isNearSide ? Math.sign(x) * absSinT * 26 * rimWeight * cheekBell : 0;
        const rimShearFixY = isNearSide ? -sinP * absSinT * 58 * rimWeight : sinP * absSinT * 28 * rimWeight;
        return [
          Math.round((nx0 + nearWrapX + farCheekCurve) * zoomNorm),
          Math.round((ny0 + rimShearFixY + idleBreath * 0.35) * zoomNorm),
        ];
      }

      const fallbackZ = cranialDepthFront(x, y, zHint * 35);
      const [nx, ny] = fuseHead3D(x, y, fallbackZ, isBackView ? thetaBack : thetaFront);
      return [Math.round(nx * zoomNorm), Math.round((ny + idleBreath * 0.35) * zoomNorm)];
    };

    const vPosBefore = new Map(world.complex.vertices.map((v) => [v.id, v]));
    vertices = vertices.map((v) => {
      const [nx, ny] = xformPt(v.x, v.y, v.id);
      return { ...v, x: nx, y: ny };
    });
    edges = edges.map((e) => {
      const v0 = vPosBefore.get(e.vStart);
      const [cx, cy] = xformPt(e.ctrlX, e.ctrlY, v0 ? v0.id : null);
      return { ...e, ctrlX: cx, ctrlY: cy };
    });

    // Dynamic 360° Heteromorphic Hemisphere Visibility + 3D Camera-Depth SceneTree Layer Reordering!
    const facesIn = (g?: string): Set<FaceId> => new Set(g ? (rig.tags.faceGroups[g] ?? []) : []);
    const edgesIn = (g?: string): Set<EdgeId> => new Set(g ? (rig.tags.edgeGroups[g] ?? []) : []);

    const tailLFaces = facesIn(sp.tailGroups[0]);
    const tailRFaces = facesIn(sp.tailGroups[1]);
    const backDomeFaces = facesIn(sp.hairBackGroup);
    const backHeadFaces = facesIn(sp.backHeadGroup);
    const backHeadEdges = edgesIn(sp.backHeadGroup);
    const torsoFaces = facesIn(sp.torsoGroup);
    const torsoEdges = edgesIn(sp.torsoGroup);
    const frontBowFaces = facesIn(sp.frontBowGroup);
    const backCollarFaces = facesIn(sp.backCollarGroup);
    const backCollarEdges = edgesIn(sp.backCollarGroup);
    const neckFaces = facesIn(sp.neckGroup);
    const earLFaces = facesIn(sp.earLeftGroup);
    const earRFaces = facesIn(sp.earRightGroup);
    const eyeLFaces = new Set([
      ...(rig.tags.faceGroups[sp.eyeLeftScleraGroup] ?? []),
      ...(rig.tags.faceGroups[sp.eyeLeftIrisGroup] ?? []),
    ]);
    const eyeRFaces = new Set([
      ...(rig.tags.faceGroups[sp.eyeRightScleraGroup] ?? []),
      ...(rig.tags.faceGroups[sp.eyeRightIrisGroup] ?? []),
    ]);
    const faceFaces = facesIn(sp.faceGroups[0]);

    const nodeContainsAny = (node: SceneNode, fSet: Set<FaceId>, eSet?: Set<EdgeId>): boolean => {
      if (node.payload.kind === 'faces' && node.payload.faceIds.some((id) => fSet.has(id))) return true;
      if (eSet && node.payload.kind === 'edges' && node.payload.edgeIds.some((id) => eSet.has(id))) return true;
      return node.children.some((ch) => nodeContainsAny(ch, fSet, eSet));
    };

    const hideLeftEar = zEarL < -145;
    const hideRightEar = zEarR < -145;
    const hideFarLeftEye = !isBackView && yawMilli < -390; // past -70° profile
    const hideFarRightEye = !isBackView && yawMilli > 390; // past +70° profile

    const patchSubNodeVis = (node: SceneNode): SceneNode => {
      let vis = node.visible;
      if (hideFarLeftEye && nodeContainsAny(node, eyeLFaces) && !nodeContainsAny(node, faceFaces)) {
        vis = false;
      }
      if (hideFarRightEye && nodeContainsAny(node, eyeRFaces) && !nodeContainsAny(node, faceFaces)) {
        vis = false;
      }
      return { ...node, visible: vis, children: node.children.map(patchSubNodeVis) };
    };

    const sortedTopChildren = scene.children
      .map((child, origIdx) => {
        let vis = child.visible;
        let depthKey = origIdx * 10;
        let nextChild = child;

        if (nodeContainsAny(child, tailLFaces)) {
          depthKey = zTailL > 0 ? 160 + zTailL * 0.05 : -120 + zTailL * 0.05;
        } else if (nodeContainsAny(child, tailRFaces)) {
          depthKey = zTailR > 0 ? 160 + zTailR * 0.05 : -120 + zTailR * 0.05;
        } else if (nodeContainsAny(child, backHeadFaces, backHeadEdges)) {
          vis = isBackView;
          depthKey = 95;
        } else if (nodeContainsAny(child, backDomeFaces)) {
          depthKey = isBackView ? 60 : -60;
        } else if (nodeContainsAny(child, frontBowFaces)) {
          vis = !isBackView;
          depthKey = 5;
        } else if (nodeContainsAny(child, backCollarFaces, backCollarEdges)) {
          vis = isBackView;
          depthKey = 5;
        } else if (nodeContainsAny(child, torsoFaces, torsoEdges)) {
          depthKey = 0;
        } else if (nodeContainsAny(child, neckFaces)) {
          depthKey = 10;
        } else if (nodeContainsAny(child, earLFaces)) {
          vis = !hideLeftEar;
          depthKey = zEarL > 120 ? 130 : 35;
        } else if (nodeContainsAny(child, earRFaces)) {
          vis = !hideRightEar;
          depthKey = zEarR > 120 ? 130 : 35;
        } else if (nodeContainsAny(child, faceFaces)) {
          vis = !isBackView;
          depthKey = 100;
          nextChild = patchSubNodeVis(child);
        }

        return { node: { ...nextChild, visible: vis }, depthKey, origIdx };
      })
      .sort((a, b) => (a.depthKey !== b.depthKey ? a.depthKey - b.depthKey : a.origIdx - b.origIdx))
      .map((entry) => entry.node);

    scene = { ...scene, children: sortedTopChildren };

    // Project rotating 360° 3D Loomis cranial reference sphere (Equator H + Meridian V + Outer Horizon)
    const loomisR = 455;
    const equatorPts: [number, number][] = [];
    const meridianPts: [number, number][] = [];
    const horizonPts: [number, number][] = [];
    const segs = 36;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const [ex, ey] = project3D(Math.sin(a) * loomisR, 0, Math.cos(a) * loomisR, cos360, sin360, cosP, sinP);
      equatorPts.push([Math.round(ex * zoomNorm), Math.round(ey * zoomNorm)]);
      const [mx, my] = project3D(0, Math.sin(a) * loomisR, Math.cos(a) * loomisR, cos360, sin360, cosP, sinP);
      meridianPts.push([Math.round(mx * zoomNorm), Math.round(my * zoomNorm)]);
      horizonPts.push([
        Math.round(Math.cos(a) * loomisR * zoomNorm),
        Math.round((headCy + Math.sin(a) * loomisR) * zoomNorm),
      ]);
    }

    // Track coordinates for 360° H (-180°..+180°) and V (Down↔Up) independent animation selectors
    const hCursorX = -760 + (dualSel.frameH / 1000) * 1520;
    const vTrackTop = -520;
    const vTrackBot = 380;
    const vTrackX = 820;
    const vCursorY = vTrackTop + (dualSel.frameV / 1000) * (vTrackBot - vTrackTop);
    // 3D front-pole reticle on the rotating Loomis sphere (shows live 3D skull facing direction)
    const [poleX, poleY] = project3D(0, 0, loomisR, cos360, sin360, cosP, sinP);
    const poleCrossX = Math.round(poleX * zoomNorm);
    const poleCrossY = Math.round(poleY * zoomNorm);

    guideLines.push(
      { tag: 'stage3d.loomis.horizon', colorHex: 'rgba(148,163,184,0.28)', pts: horizonPts, closed: true, dashed: true },
      { tag: 'stage3d.loomis.equator', colorHex: 'rgba(56,189,248,0.58)', pts: equatorPts, closed: true, dashed: false },
      {
        tag: 'stage3d.loomis.meridian',
        colorHex: isBackView ? 'rgba(167,139,250,0.68)' : 'rgba(251,191,36,0.62)',
        pts: meridianPts,
        closed: true,
        dashed: isBackView,
      },
      {
        tag: 'stage3d.loomis.frontPole',
        colorHex: isBackView ? 'rgba(167,139,250,0.55)' : 'rgba(251,191,36,0.85)',
        pts: [
          [poleCrossX, poleCrossY - 34],
          [poleCrossX + 34, poleCrossY],
          [poleCrossX, poleCrossY + 34],
          [poleCrossX - 34, poleCrossY],
        ],
        closed: true,
        dashed: isBackView,
      },
      {
        tag: 'frameSelector.h.track',
        colorHex: 'rgba(56,189,248,0.48)',
        pts: [
          [-760, 830],
          [760, 830],
        ],
        closed: false,
        dashed: true,
      },
      // ±90° Front/Back seam tick marks on the 360° H track (-380 = -90°, 0 = 0°, +380 = +90°)
      { tag: 'frameSelector.h.seamL', colorHex: 'rgba(251,191,36,0.62)', pts: [[-380, 804], [-380, 856]], closed: false, dashed: false },
      { tag: 'frameSelector.h.center', colorHex: 'rgba(148,163,184,0.55)', pts: [[0, 812], [0, 848]], closed: false, dashed: false },
      { tag: 'frameSelector.h.seamR', colorHex: 'rgba(251,191,36,0.62)', pts: [[380, 804], [380, 856]], closed: false, dashed: false },
      {
        tag: 'frameSelector.v.track',
        colorHex: 'rgba(52,211,153,0.48)',
        pts: [
          [vTrackX, vTrackTop],
          [vTrackX, vTrackBot],
        ],
        closed: false,
        dashed: true,
      },
      { tag: 'physics.tailL', colorHex: 'rgba(244,114,182,0.55)', pts: ribL.positions, closed: false, dashed: true },
      { tag: 'physics.tailR', colorHex: 'rgba(244,114,182,0.55)', pts: ribR.positions, closed: false, dashed: true },
    );

    lensHandles.push(
      {
        id: 'sphere-gaze',
        label: `360° 3D 融合 ${yawDeg}° (${isBackView ? '背面 · 后脑勺' : '正面'})`,
        worldX: Math.round((yawMilli / 1000) * 380),
        worldY: Math.round(headCy + (pitchMilli / 1000) * 260),
        portX: sp.yawPort,
        portY: sp.pitchPort,
        mapX: { offset: 0, scale: 1000 / 380 },
        mapY: { offset: -headCy, scale: 1000 / 260 },
        accent: isBackView ? 'violet' : 'amber',
      },
      {
        id: 'selector-h',
        label: `360° 绕头 H ${yawDeg}° (${isBackView ? '背面' : '正面'} f=${dualSel.frameH})`,
        worldX: hCursorX,
        worldY: 830,
        portX: sp.yawPort,
        mapX: { offset: 0, scale: 1000 / 760 },
        accent: isBackView ? 'violet' : 'cyan',
      },
      {
        id: 'selector-v',
        label: `上↔下抬头 V f=${dualSel.frameV} w=${dualSel.weightV}`,
        worldX: vTrackX,
        worldY: vCursorY,
        portY: sp.pitchPort,
        mapY: { offset: -((vTrackTop + vTrackBot) / 2), scale: 2000 / (vTrackBot - vTrackTop) },
        accent: 'emerald',
      },
    );

    if (sp.mouthWeightPort !== undefined) {
      const lipTrackLeft = -760;
      const lipTrackRight = 760;
      const lipCursorX = lipTrackLeft + (mouthWeight / 1000) * (lipTrackRight - lipTrackLeft);
      guideLines.push(
        {
          tag: 'frameSelector.lipSync.track',
          colorHex: 'rgba(167,139,250,0.45)',
          pts: [
            [lipTrackLeft, 955],
            [lipTrackRight, 955],
          ],
          closed: false,
          dashed: true,
        },
        {
          tag: 'frameSelector.lipSync.weight',
          colorHex: '#a78bfa',
          pts: [
            [lipTrackLeft, 955],
            [lipCursorX, 955],
          ],
          closed: false,
          dashed: false,
        },
      );
      lensHandles.push({
        id: 'selector-lipsync',
        label: `口型 ${liveLipName} f=${liveLipTick} w=${mouthWeight}`,
        worldX: lipCursorX,
        worldY: 955,
        portX: sp.mouthWeightPort,
        mapX: { offset: 760, scale: 1000 / 1520 },
        accent: 'violet',
      });
    }
  }

  // -------------------------------------------------------------------------
  // Module C: Multiverse ActionTimeline + FrameSelector + RK4 SE(2) SVF Dance
  // -------------------------------------------------------------------------
  if (rig.multiverseDance) {
    const md = rig.multiverseDance;
    const baseTick = pv[md.tickPort] ?? 140;
    const amp = (pv[md.ampPort] ?? 860) / 1000;
    const clip = pv[md.clipPort] ?? 0;
    const blendW = Math.max(0, Math.min(1000, pv[md.blendWeightPort] ?? 880));
    const camFollow = (pv[md.camFollowPort] ?? 650) / 1000;

    const phaseNorm = ((baseTick / 1000) + (animTick / 230)) % 1;
    const theta = phaseNorm * Math.PI * 2;
    const beat2 = theta * 2;

    // Evaluate Multiverse weighted delta from Frame 0 rest pose (`evalWeightedDelta`)
    const rawHipX =
      (clip === 0 ? Math.sin(theta) * 145 : clip === 1 ? Math.sin(theta) * 215 : Math.cos(beat2) * 135) * amp;
    const rawBounceY = -Math.abs(Math.sin(beat2)) * 96 * amp;
    const hipX = evalWeightedDelta(0, Math.round(rawHipX), blendW);
    const bounceY = evalWeightedDelta(0, Math.round(rawBounceY), blendW);
    const wFrac = blendW / 1000;

    const torsoLean = (clip === 1 ? Math.sin(theta) * 0.25 : Math.sin(theta) * 0.15) * amp * wFrac;
    const armLAng =
      (clip === 0 ? Math.sin(beat2) * 0.78 : clip === 1 ? Math.sin(theta) * 1.18 : Math.cos(beat2) * 0.98) *
      amp *
      wFrac;
    const armRAng =
      (clip === 0 ? -Math.cos(beat2) * 0.78 : clip === 1 ? Math.sin(theta + 0.65) * 1.12 : -Math.sin(beat2) * 0.98) *
      amp *
      wFrac;
    const legKick = Math.sin(theta) * 0.36 * amp * wFrac;
    const ribbonWave = Math.sin(beat2 + 0.6) * 0.45 * amp * wFrac;

    // Single continuous operator: 16-step RK4 SE(2) SVF ODE flow (det(J) > 0 everywhere)
    svfHandles.push(
      createSvfHandle([0, -0.06], 0.96, torsoLean, [hipX / 1000, bounceY / 1000], 1.1),
      createSvfHandle([-0.44, -0.18], 0.5, armLAng, [0, -Math.sin(beat2) * 0.16 * amp * wFrac], 1.25),
      createSvfHandle([0.44, -0.18], 0.5, armRAng, [0, Math.cos(beat2) * 0.16 * amp * wFrac], 1.25),
      createSvfHandle([-0.16, 0.54], 0.48, legKick, [0, 0], 0.95),
      createSvfHandle([0.16, 0.54], 0.48, -legKick, [0, 0], 0.95),
      createSvfHandle([0, 0.32], 0.62, ribbonWave, [Math.sin(theta) * 0.1 * amp * wFrac, 0], 0.85),
    );

    // Stage3D camera dolly & pan
    const camZoom = 1 + (clip === 2 ? Math.sin(beat2) * 0.13 : Math.sin(theta) * 0.045) * camFollow;
    const camPanX = -hipX * 0.36 * camFollow;
    vertices = vertices.map((v) => ({
      ...v,
      x: Math.round(v.x * camZoom + camPanX),
      y: Math.round(v.y * camZoom),
    }));
    edges = edges.map((e) => ({
      ...e,
      ctrlX: Math.round(e.ctrlX * camZoom + camPanX),
      ctrlY: Math.round(e.ctrlY * camZoom),
    }));

    // Live skeleton + timeline playhead visual projection
    const sHead: [number, number] = [hipX * 0.9, -540 + bounceY];
    const sNeck: [number, number] = [hipX * 0.85, -310 + bounceY];
    const sPelvis: [number, number] = [hipX, 180 + bounceY * 0.6];
    const sHandL: [number, number] = [-540 + hipX, -120 - Math.sin(beat2) * 240 * amp * wFrac + bounceY];
    const sHandR: [number, number] = [540 + hipX, -120 + Math.cos(beat2) * 240 * amp * wFrac + bounceY];
    const sFootL: [number, number] = [-190 - Math.sin(theta) * 95 * amp * wFrac, 820];
    const sFootR: [number, number] = [190 + Math.sin(theta) * 95 * amp * wFrac, 820];
    const railY = 940;
    const px = -840 + phaseNorm * 1680;

    guideLines.push(
      { tag: 'dance.spine', colorHex: 'rgba(56,189,248,0.75)', pts: [sHead, sNeck, sPelvis], closed: false, dashed: true },
      { tag: 'dance.arms', colorHex: 'rgba(251,191,36,0.78)', pts: [sHandL, sNeck, sHandR], closed: false, dashed: false },
      { tag: 'dance.legs', colorHex: 'rgba(56,189,248,0.68)', pts: [sFootL, sPelvis, sFootR], closed: false, dashed: false },
      { tag: 'timeline.playhead', colorHex: '#f59e0b', pts: [[px, railY - 56], [px, railY + 56]], closed: false, dashed: false },
    );
    lensHandles.push({
      id: 'timeline-playhead',
      label: `多元动作帧选择器 w=${blendW}`,
      worldX: px,
      worldY: railY,
      portX: md.tickPort,
      mapX: { offset: 840, scale: 1000 / 1680 },
      accent: 'amber',
    });
  }

  // -------------------------------------------------------------------------
  // Module D: Co-Creation + Builder/Driver Knight v1 -> v2 Overhaul
  // -------------------------------------------------------------------------
  if (rig.knightCoCreate) {
    const kn = rig.knightCoCreate;
    const wind = (pv[kn.windPort] ?? 420) / 1000;
    const energy = (pv[kn.energyPort] ?? 780) / 1000;
    const stance = pv[kn.stancePort] ?? 0;
    const theme = pv[kn.themePort] ?? 0;
    const tempo = (pv[kn.tempoPort] ?? 650) / 1000;

    const phase = tSec * (1.1 + tempo * 2.1);
    const bob = Math.sin(phase * 2) * 24;
    const capeWave = wind * 0.44 + Math.sin(phase * 1.7) * 0.16;
    const stanceRot =
      stance === 1 ? -0.22 + Math.sin(phase * 2.4) * 0.16 : stance === 2 ? 0.14 : Math.sin(phase) * 0.05;

    svfHandles.push(
      createSvfHandle([0, -0.15], 1.15, stanceRot, [stance === 1 ? 0.13 : 0, bob / 1000], 1.0),
      createSvfHandle([0, 0.5], 0.74, capeWave * 0.46, [capeWave * 0.4, 0.04], 1.15),
      createSvfHandle(
        [0.54, -0.18],
        0.58,
        stance === 1 ? -0.56 : stance === 2 ? 0.44 : Math.sin(phase) * 0.12,
        [0, 0],
        1.2,
      ),
    );

    if (theme !== 0) {
      const grade = (c: RgbaF64): RgbaF64 =>
        theme === 1 ? tintColor(c, 1.24, 0.88, 0.64) : tintColor(c, 0.66, 0.72, 0.92);
      edges = edges.map((e) => ({
        ...e,
        colorStart: { ...e.colorStart, left: grade(e.colorStart.left), right: grade(e.colorStart.right) },
        colorEnd: { ...e.colorEnd, left: grade(e.colorEnd.left), right: grade(e.colorEnd.right) },
      }));
    }

    const patchGlow = (n: SceneNode): SceneNode => ({
      ...n,
      opacity: n.blend === 'add' || n.blend === 'screen' ? Math.round(320 + energy * 680) : n.opacity,
      children: n.children.map(patchGlow),
    });
    scene = patchGlow(scene);

    // Highlight human-protected contour hull automatically from `world.humanProtected`
    const lockedPts: [number, number][] = [];
    for (const vid of world.humanProtected) {
      const v = world.complex.vertices.find((item) => item.id === vid);
      if (v) lockedPts.push([v.x, v.y]);
    }
    if (lockedPts.length >= 2) {
      guideLines.push({
        tag: 'cocreate.protected_hull',
        colorHex: 'rgba(245,158,11,0.56)',
        pts: lockedPts,
        closed: true,
        dashed: true,
      });
    }

    const wx = -780 + wind * 360;
    guideLines.push({
      tag: 'knight.wind',
      colorHex: '#fbbf24',
      pts: [[-780, 440], [wx, 440 + Math.sin(phase * 2) * 32]],
      closed: false,
      dashed: true,
    });
    lensHandles.push({
      id: 'wind-vec',
      label: upgradedV2 ? 'v2 圣羽风场' : 'v1 披风风场',
      worldX: wx,
      worldY: 440,
      portX: kn.windPort,
      mapX: { offset: 780, scale: 1000 / 360 },
      accent: 'amber',
    });
  }

  // -------------------------------------------------------------------------
  // Module E: Declarative Acyclic WarpDAG Code Linkage + GPU-Parity Sparks
  // -------------------------------------------------------------------------
  if (rig.warpDagFormula) {
    const wf = rig.warpDagFormula;
    const bendPort = (pv[wf.bendPort] ?? 440) / 1000;
    const kThick = (pv[wf.thickPort] ?? 740) / 1000;
    const kFan = (pv[wf.fanPort] ?? 800) / 1000;
    const kHue = (pv[wf.huePort] ?? 620) / 1000;

    const wave = Math.sin(tSec * 1.8) * 135;
    const bendPx = bendPort * 360 + wave;

    const masterVerts = rig.tags.vertexGroups[wf.masterGroup] ?? [];
    const masterEdges = new Set(rig.tags.edgeGroups[wf.masterGroup] ?? []);
    const drivenVerts = new Set(rig.tags.vertexGroups[wf.drivenGroup] ?? []);
    const drivenEdges = new Set(rig.tags.edgeGroups[wf.drivenGroup] ?? []);

    // 1. Deform Master Tension Curve A center knot(s) cleanly
    const midVid = masterVerts[Math.floor(masterVerts.length / 2)];
    if (midVid !== undefined) {
      vertices = vertices.map((v) =>
        v.id === midVid ? { ...v, x: Math.round(v.x + bendPx) } : v,
      );
      edges = edges.map((e) =>
        masterEdges.has(e.id) ? { ...e, ctrlX: Math.round(e.ctrlX + bendPx * 0.68) } : e,
      );
    }

    // 2. Measure exact arc length & curvature invariants of Master Curve A
    const mStart = vertices.find((v) => v.id === masterVerts[0]);
    const mMid = vertices.find((v) => v.id === midVid);
    const mEnd = vertices.find((v) => v.id === masterVerts[masterVerts.length - 1]);
    const len1 = mStart && mMid ? Math.hypot(mMid.x - mStart.x, mMid.y - mStart.y) : 560;
    const len2 = mMid && mEnd ? Math.hypot(mEnd.x - mMid.x, mEnd.y - mMid.y) : 560;
    const chord = mStart && mEnd ? Math.max(1, Math.hypot(mEnd.x - mStart.x, mEnd.y - mStart.y)) : 1120;
    const arcLen = len1 + len2;
    const curvature = Math.max(0, (arcLen / chord - 1.0) * 6.5);
    const bendSigned = mMid && mStart ? (mMid.x - mStart.x) / 450 : 0;

    // 3. Pure Acyclic WarpDAG transfer: CurveA(1) -> FeathersB(2) -> HaloC(3)
    const drivenRho = Math.round(-110 + curvature * 560 * kThick);
    const fanExpand = 0.66 + (0.34 + curvature * 0.96) * kFan;
    const hueShiftDeg = bendSigned * 125 * kHue;
    const [ox, oy] = wf.pivot;

    vertices = vertices.map((v) => {
      if (!drivenVerts.has(v.id)) return v;
      const dx = v.x - ox;
      const dy = v.y - oy;
      const r = Math.hypot(dx, dy);
      if (r <= 125) return v;
      const newAng = Math.atan2(dy, dx) * fanExpand;
      const stretch = 1 + curvature * 0.22 * kFan;
      return {
        ...v,
        x: Math.round(ox + Math.cos(newAng) * r * stretch),
        y: Math.round(oy + Math.sin(newAng) * r * stretch),
        rho: Math.round(v.rho + drivenRho),
      };
    });

    edges = edges.map((e) => {
      if (!drivenEdges.has(e.id)) return e;
      const dx = e.ctrlX - ox;
      const dy = e.ctrlY - oy;
      const r = Math.hypot(dx, dy);
      let nx = e.ctrlX;
      let ny = e.ctrlY;
      if (r > 125) {
        const newAng = Math.atan2(dy, dx) * fanExpand;
        const stretch = 1 + curvature * 0.22 * kFan;
        nx = Math.round(ox + Math.cos(newAng) * r * stretch);
        ny = Math.round(oy + Math.sin(newAng) * r * stretch);
      }
      return {
        ...e,
        ctrlX: nx,
        ctrlY: ny,
        ctrlRho: Math.round(e.ctrlRho + drivenRho),
        colorStart: {
          ...e.colorStart,
          left: rotateHueRgba(e.colorStart.left, hueShiftDeg),
          right: rotateHueRgba(e.colorStart.right, hueShiftDeg),
        },
        colorEnd: {
          ...e.colorEnd,
          left: rotateHueRgba(e.colorEnd.left, hueShiftDeg),
          right: rotateHueRgba(e.colorEnd.right, hueShiftDeg),
        },
      };
    });

    // Seeded deterministic particle sparks (outside Op log)
    const sparks = evalParticlesSeeded(
      { id: 9, kind: 'particle', capacity: wf.particleCapacity, rate: 760, seed: 2026 },
      [ox, oy],
      Math.round(Math.sin(tSec * 1.4) * 500),
      Math.floor(animTick / 2) + 24,
    );
    for (const s of sparks.slice(0, 32)) {
      guideLines.push({
        tag: 'prism.spark',
        colorHex: 'rgba(125,211,252,0.72)',
        pts: [[s.x, s.y], [s.x - s.vx * 0.08, s.y - s.vy * 0.08]],
        closed: false,
        dashed: false,
      });
    }

    warpFormula = {
      masterArcLength: Number((arcLen / 1000).toFixed(3)),
      masterCurvature: Number(curvature.toFixed(3)),
      masterBendRatio: Number(bendSigned.toFixed(3)),
      drivenThicknessRho: drivenRho,
      drivenFanAngleDeg: Number((fanExpand * 98).toFixed(1)),
      drivenHueShiftDeg: Number(hueShiftDeg.toFixed(1)),
      dagEdgeSummary: 'CurveA(1) → FeathersB(2) → HaloC(3) · Acyclic Rank [0 < 1 < 2]',
    };

    if (mMid) {
      guideLines.push({
        tag: 'dag.edge_AB',
        colorHex: '#f59e0b',
        pts: [[mMid.x, mMid.y], [ox, oy]],
        closed: false,
        dashed: true,
      });
      lensHandles.push({
        id: 'curveA-bend',
        label: '主控张力弦 A (拖拽联动)',
        worldX: mMid.x,
        worldY: mMid.y,
        portX: wf.bendPort,
        mapX: { offset: 640, scale: 1000 / 360 },
        accent: 'amber',
      });
    }
  }

  return {
    renderWorld: {
      ...world,
      complex: { ...world.complex, vertices, edges },
      scene,
    },
    guideLines,
    svfHandles,
    textures,
    lensHandles,
    lighting2D,
    warpFormula,
  };
}

/** Format a live native Axiom 3 (ActionTimeline / FrameSelector / WarpDAG) readout directly from world truth. */
export function formatMultiverseSummary(
  world: WorldStateV9,
  animTick = 0,
): string | null {
  const timelines = world.matters.filter((m): m is ActionTimelineMatter => m.kind === 'actionTimeline');
  const selectors = world.matters.filter((m): m is FrameSelectorMatter => m.kind === 'frameSelector');
  if (timelines.length === 0 && selectors.length === 0) return null;

  const pv = world.portValues;
  const isSphere = world.matters.some((m) => m.kind === 'sphereRig');
  const dual = isSphere ? sphereToDualSelectors(pv[1] ?? 240, pv[2] ?? -90, 1000, 1000) : null;

  const matterById = new Map(world.matters.map((m) => [m.id, m]));
  const selByTl = new Map<number, FrameSelectorMatter>();
  for (const fs of selectors) {
    selByTl.set(fs.targetTimeline, fs);
  }
  const driversOf = new Map<number, number[]>();
  for (const edge of world.warpEdges) {
    const list = driversOf.get(edge.target) ?? [];
    list.push(edge.driver);
    driversOf.set(edge.target, list);
  }

  const formatLineEntry = (tl: ActionTimelineMatter): string => {
    const origin = tl.isMainDefault
      ? '主时间线'
      : tl.parentOrigin === null
        ? '0帧分叉'
        : `分叉←#${tl.parentOrigin[0]}@f${tl.parentOrigin[1]}`;
    const fs = selByTl.get(tl.id);
    if (!fs) {
      return `#${tl.id} ${tl.name} (${origin})`;
    }
    let liveF = fs.frameTick;
    let liveW = fs.weight;
    let extraTag = '';
    if (dual && fs.targetTimeline === 11) {
      liveF = dual.frameH;
      liveW = dual.weightH;
    } else if (dual && fs.targetTimeline === 12) {
      liveF = dual.frameV;
      liveW = dual.weightV;
    } else if (fs.targetTimeline === 16) {
      const exprIdx = Math.max(0, Math.min(3, pv[4] ?? 0));
      const exprNames = ['微笑', '惊讶', '傲娇', '眨眼'];
      liveF = Math.round((exprIdx / 3) * 1000);
      liveW = 1000;
      extraTag = ` [${exprNames[exprIdx]}]`;
    } else if (fs.targetTimeline === 18) {
      const lipMode = pv[7] ?? 0;
      const visemeNames = ['M', 'A', 'I', 'U', 'E', 'O'];
      if (lipMode === 0) {
        const seq = [1, 4, 2, 0, 5, 1, 3, 4, 1, 0, 2, 5] as const;
        const idx = seq[Math.floor((animTick / 60) * 4.6) % seq.length];
        liveF = idx * 200;
        extraTag = ` [自动:${visemeNames[idx]}]`;
      } else {
        const idx = Math.max(1, Math.min(5, lipMode));
        liveF = idx * 200;
        extraTag = ` [${visemeNames[idx]}]`;
      }
      liveW = pv[8] ?? fs.weight;
    } else if (pv[1] !== undefined) {
      liveF = pv[1];
      liveW = pv[4] ?? pv[3] ?? fs.weight;
    }
    const selDrivers = driversOf.get(fs.id) ?? [];
    const upstreamTag = selDrivers
      .map((did) => {
        const dm = matterById.get(did);
        if (!dm) return '';
        return dm.kind === 'sphereRig' ? `SphereRig #${did}` : `${dm.kind} #${did}`;
      })
      .filter(Boolean)
      .join('+');
    const chain = upstreamTag ? `${upstreamTag} → ${fs.name}` : fs.name;
    return `${chain} → #${tl.id} ${tl.name} · f=${liveF}, w=${liveW}/1000${extraTag}`;
  };

  const lines: string[] = [
    `多元宇宙时间线 & WarpDAG (${timelines.length} Timelines · ${selectors.length} Selectors · ${world.warpEdges.length} DAG 边):`,
  ];
  for (const tl of timelines) {
    lines.push(`  ─ ${formatLineEntry(tl)}`);
  }

  return lines.join('\n');
}
