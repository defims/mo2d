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
  type NodeId,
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
  actionTimelineScrubLens,
  estZOrtho,
  evalFrameSelectorCollapse,
  evalFrameSelectorCollapseF64,
  evalSphereCarrierFusionF64,
  evalWeightedDelta,
  frameSelectorLens,
  getFrameSelectorCollapseMode,
  getFrameSelectorEntries,
  rotXYOrtho,
  skeletonAnglesLens,
  skeletonVariantLens,
  sphereLens,
  sphereToDualSelectors,
  stage3DCamPosLens,
  type ActionTimelineMatter,
  type FrameSelectorEntry,
  type FrameSelectorMatter,
  type Matter,
  type SkeletonMatter,
} from './matter_lens.ts';
import { createSvfHandle, type BitmapTextureV9, type SvfHandle } from './render_v9.ts';
import { type SceneNode } from './scene_tree.ts';
import {
  actionTimelineLaneY,
  computeCurveComplexBBox,
  evalParticlesSeeded,
  evalSkeletonPose,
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

export interface Exact3DVertexDatum {
  readonly x0: number;
  readonly y0: number;
  readonly z0: number;
  /** Optional smooth unit vector for non-rigid artistic axis deformation testing. */
  readonly artHx?: number;
  readonly artHy?: number;
  readonly artVx?: number;
  readonly artVy?: number;
}

export interface Exact3DFaceMeta {
  readonly faceId: FaceId;
  readonly group: string;
  readonly center3D: readonly [number, number, number];
  readonly normal3D: readonly [number, number, number];
  readonly cullBackface?: boolean;
  readonly nodeId?: NodeId;
}

export interface Exact3DLandmarkSpec {
  readonly id: string;
  readonly label: string;
  readonly vertexId: VertexId;
}

export interface Exact3DProofRigSpec {
  readonly yawPort: PortId;
  readonly pitchPort: PortId;
  readonly modePort: PortId;
  readonly artisticPort: PortId;
  readonly depthModePort: PortId;
  readonly presetPort: PortId;
  readonly perspPort: PortId;
  /** Ground-truth 3D coordinates keyed by CurveComplex VertexId (hidden from estZOrtho!). */
  readonly vertices3D: Readonly<Record<VertexId, Exact3DVertexDatum>>;
  /** Optional edge control point 3D coordinates keyed by EdgeId. */
  readonly edgeCtrls3D: Readonly<Record<EdgeId, Exact3DVertexDatum>>;
  /** Face metadata for dynamic depth sorting & shading. */
  readonly faces3D: readonly Exact3DFaceMeta[];
  /** Wireframe edges (vertex ID pairs) for clean overlay & side-by-side comparison. */
  readonly wireEdges: readonly (readonly [VertexId, VertexId, string])[];
  /** Landmark vertices for live theorem witness readout. */
  readonly landmarks: readonly Exact3DLandmarkSpec[];
  /** Sample angles (radians) for 2D orthographic H/V keyframe views fed to estZOrtho. */
  readonly hSampleAnglesRad: readonly number[];
  readonly vSampleAnglesRad: readonly number[];
  readonly camDist: number;
  readonly zNear: number;
}

export interface Exact3DLandmarkWitness {
  readonly id: string;
  readonly label: string;
  readonly x0: number;
  readonly y0: number;
  readonly z0: number;
  readonly zHat: number;
  readonly zErr: number;
  readonly trueXY: readonly [number, number];
  readonly carrierXY: readonly [number, number];
  readonly naiveXY: readonly [number, number];
  readonly carrierErr: number;
  readonly naiveErr: number;
  readonly formulaErrY: number;
  readonly formulaMismatch: number;
}

export interface Exact3DSweepCell {
  readonly yawDeg: number;
  readonly pitchDeg: number;
  readonly carrierMaxErr: number;
  readonly naiveMaxErr: number;
  readonly formulaMismatch: number;
  readonly boundOk: boolean;
}

export interface Exact3DSweepReport {
  readonly yawDegs: readonly number[];
  readonly pitchDegs: readonly number[];
  readonly cells: readonly Exact3DSweepCell[];
  readonly worstCarrierErr: number;
  readonly meanCarrierErr: number;
  readonly worstNaiveErr: number;
  readonly meanNaiveErr: number;
  readonly worstFormulaMismatch: number;
  readonly worstBoundRatio: number;
  readonly allPassed: boolean;
}

export interface Exact3DLabelAnnotation {
  readonly worldX: number;
  readonly worldY: number;
  readonly text: string;
  readonly color: string;
  readonly align?: 'left' | 'center' | 'right';
  readonly size?: number;
}

export interface Exact3DArrowAnnotation {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly color: string;
}

export interface Exact3DFilmFrame {
  readonly tick: number;
  readonly deg: number;
  readonly segments: readonly (readonly [number, number, number, number])[];
}

export interface Exact3DTimelineStrip {
  readonly id: 'H' | 'V';
  readonly name: 'OrthoView_H' | 'OrthoView_V';
  readonly selectorName: 'Selector_H' | 'Selector_V';
  readonly color: string;
  readonly tick: number;
  readonly deg: number;
  readonly minDeg: number;
  readonly maxDeg: number;
  readonly sampleTicks: readonly number[];
  readonly xLeft: number;
  readonly xRight: number;
  readonly yTrack: number;
  readonly boxCenterX: number;
  readonly boxCenterY: number;
  readonly boxHalfW: number;
  readonly boxHalfH: number;
  readonly filmY: number;
  readonly filmFrames: readonly Exact3DFilmFrame[];
}

export interface Exact3DFlowBeam {
  readonly id: 'H' | 'V';
  readonly fromX: number;
  readonly fromY: number;
  readonly ctrl1X: number;
  readonly ctrl1Y: number;
  readonly ctrl2X: number;
  readonly ctrl2Y: number;
  readonly toX: number;
  readonly toY: number;
  readonly color: string;
  readonly label: string;
}

export interface Exact3DProtectedResidualInfo {
  readonly vertexId: VertexId;
  readonly label: string;
  readonly dx: number;
  readonly dy: number;
  readonly yawDeg?: number;
  readonly pitchDeg?: number;
  readonly weightPct: number;
}

export interface Exact3DProofTelemetry {
  readonly yawDeg: number;
  readonly pitchDeg: number;
  readonly mode: 0 | 1 | 2;
  readonly depthMode: 0 | 1 | 2;
  readonly artisticDelta: number;
  readonly perspStrength: number;
  readonly vertexCount: number;
  readonly isometryMaxErrSq: number;
  readonly estZMaxErr: number;
  readonly estZDenom: number;
  readonly estZSampleCount: number;
  readonly carrierMaxErr: number;
  readonly carrierMeanErr: number;
  readonly naiveMaxErr: number;
  readonly naiveFormulaMaxErr: number;
  readonly naiveFormulaMismatch: number;
  readonly axisErrH: number;
  readonly axisErrV: number;
  readonly boundLhsSq: number;
  readonly boundRhsSq: number;
  readonly boundRatio: number;
  readonly boundSatisfied: boolean;
  readonly witness: Exact3DLandmarkWitness | null;
  readonly landmarks: readonly Exact3DLandmarkWitness[];
  readonly labels: readonly Exact3DLabelAnnotation[];
  readonly arrows: readonly Exact3DArrowAnnotation[];
  readonly timelines: readonly Exact3DTimelineStrip[];
  readonly flowBeams: readonly Exact3DFlowBeam[];
  readonly protectedResiduals: readonly Exact3DProtectedResidualInfo[];
  readonly rigRef: Exact3DProofRigSpec;
}

export interface MotherCurveTearViewInfo {
  readonly seamMidVertexId: VertexId;
  readonly seamVertexIds: readonly VertexId[];
  readonly motherMidPt: readonly [number, number];
  readonly gapFrac: number;
  readonly isRevealed: boolean;
}

export interface EvaluatedShowcaseStageView extends EvaluatedStageView {
  readonly lighting2D?: LightingScene2D;
  readonly warpFormula?: WarpFormulaTelemetry;
  readonly exact3DProof?: Exact3DProofTelemetry;
  readonly tearInfo?: MotherCurveTearViewInfo;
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
  | 'warp_dag_and_parity'
  | 'exact_3d_proof';

// ---------------------------------------------------------------------------
// 2. Declarative Rig Specifications (Data-Driven — Zero Per-ID Code Branches)
// ---------------------------------------------------------------------------

export interface LightMoodPreset {
  readonly keyColor: readonly [number, number, number];
  readonly rimColor: readonly [number, number, number];
  readonly ambient: readonly [number, number, number];
  readonly gradeKind: 'neutral' | 'warmSunset' | 'coolInk';
}

export interface MotherCurveTearRigSpec {
  readonly tearPort: PortId;
  readonly revealTickPort: PortId;
  readonly revealThresholdTick: number;
  readonly leftFaceId: FaceId;
  readonly rightFaceId: FaceId;
  readonly seamVertexIds: readonly VertexId[];
  readonly seamEdgeIds: readonly EdgeId[];
  readonly revealNodeId: NodeId;
  readonly revealTimelineId: number;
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
  readonly tear?: MotherCurveTearRigSpec;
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
  readonly blinkPort?: PortId;
  readonly smilePort?: PortId;
  readonly browMoodPort?: PortId;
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
  readonly skeletonMatterId?: number;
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
  readonly exact3DProof?: Exact3DProofRigSpec;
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
// 3b. Orthogonal Vowel & Expression Manifold Resolvers + LawfulLens Sync
// ---------------------------------------------------------------------------

/** 2D continuous vowel basis mapping (`Jaw_Open ∈ [0,1000]` × `Lip_Shape ∈ [0,1000]`, 500 = neutral). */
const ORTHOGONAL_VISEME_COORDS: readonly {
  readonly name: string;
  readonly jawTick: number;
  readonly lipTick: number;
  readonly tongueLift: number;
}[] = [
  { name: 'M(闭)', jawTick: 0, lipTick: 500, tongueLift: 0 },
  { name: 'A(啊)', jawTick: 1000, lipTick: 550, tongueLift: -8 },
  { name: 'I(衣)', jawTick: 360, lipTick: 960, tongueLift: -2 },
  { name: 'U(乌)', jawTick: 640, lipTick: 60, tongueLift: 4 },
  { name: 'E(鹅)', jawTick: 630, lipTick: 810, tongueLift: -4 },
  { name: 'O(哦)', jawTick: 900, lipTick: 210, tongueLift: 2 },
];

const AUTO_SPEAK_SEQ = [1, 4, 2, 0, 5, 1, 3, 4, 1, 0, 2, 5] as const;

export function resolveOrthogonalVowelCoords(
  lipMode: number,
  tSec: number,
): { name: string; jawTick: number; lipTick: number; tongueLift: number } {
  if (lipMode === 0) {
    const rate = 4.6;
    const fIdx = Math.max(0, tSec * rate);
    const i0 = Math.floor(fIdx) % AUTO_SPEAK_SEQ.length;
    const i1 = (i0 + 1) % AUTO_SPEAK_SEQ.length;
    const frac = fIdx - Math.floor(fIdx);
    const smooth = 0.5 - 0.5 * Math.cos(frac * Math.PI);
    const p0 = ORTHOGONAL_VISEME_COORDS[AUTO_SPEAK_SEQ[i0]];
    const p1 = ORTHOGONAL_VISEME_COORDS[AUTO_SPEAK_SEQ[i1]];
    return {
      name: smooth < 0.5 ? p0.name : p1.name,
      jawTick: Math.round(p0.jawTick + (p1.jawTick - p0.jawTick) * smooth),
      lipTick: Math.round(p0.lipTick + (p1.lipTick - p0.lipTick) * smooth),
      tongueLift: p0.tongueLift + (p1.tongueLift - p0.tongueLift) * smooth,
    };
  }
  const p = ORTHOGONAL_VISEME_COORDS[Math.max(1, Math.min(5, lipMode))];
  return { name: p.name, jawTick: p.jawTick, lipTick: p.lipTick, tongueLift: p.tongueLift };
}

/** Map ergonomic discrete expression preset + additive continuous orthogonal ports to `(browTick, smileTick, blinkTick)`. */
export function resolveOrthogonalExprCoords(
  exprPreset: number,
  blinkOverrideMilli = 0,
  smileOffsetMilli = 0,
  browOffsetMilli = 0,
  autoBlinkFrac = 0,
): { browTick: number; smileTick: number; blinkTick: number; winkRightOnly: boolean } {
  // Preset baseline offsets on orthogonal axes (500 = neutral for opposing-pole lines)
  const baseBrow = exprPreset === 1 ? 100 : exprPreset === 2 ? 900 : 500;
  const baseSmile = exprPreset === 0 ? 820 : exprPreset === 1 ? 360 : exprPreset === 2 ? 220 : 620;
  const winkRightOnly = exprPreset === 3 && blinkOverrideMilli < 200;
  const clamp1000 = (n: number): number => Math.max(0, Math.min(1000, Math.round(n)));

  const browTick = clamp1000(baseBrow + browOffsetMilli * 0.5);
  const smileTick = clamp1000(baseSmile + smileOffsetMilli * 0.5);
  const baseBlink = exprPreset === 3 ? 920 : Math.round(autoBlinkFrac * 860);
  const blinkTick = clamp1000(Math.max(baseBlink, blinkOverrideMilli));
  return { browTick, smileTick, blinkTick, winkRightOnly };
}

/** Sync `world.matters` state from `world.portValues` via `LawfulLens` so truth & exports never drift. */
export function syncMattersFromPorts(
  world: WorldStateV9,
  rig: DeclarativeRigSpec | undefined,
  animTick = 0,
): WorldStateV9 {
  if (world.matters.length === 0) return world;

  // Showcase 01: keep `.heteromorphic` step-visibility timeline cursor synced (topoEpoch stays untouched)
  if (rig?.lighting2D?.tear) {
    const tear = rig.lighting2D.tear;
    const tick = Math.max(0, Math.min(1000, world.portValues[tear.revealTickPort] ?? 0));
    const matters = world.matters.map((m): Matter =>
      m.kind === 'actionTimeline' && m.id === tear.revealTimelineId
        ? actionTimelineScrubLens.put(m, tick)
        : m,
    );
    return { ...world, matters };
  }

  // Showcase 03: keep SkeletonMatter variant (`oneHotSimplex`), FrameSelector & ActionTimelines synced via LawfulLens
  if (rig?.multiverseDance) {
    const md = rig.multiverseDance;
    const pv = world.portValues;
    const tick = Math.max(0, Math.min(1000, pv[md.tickPort] ?? 140));
    const clip = Math.max(0, Math.min(2, pv[md.clipPort] ?? 0));
    const blendW = Math.max(0, Math.min(1000, pv[md.blendWeightPort] ?? 900));
    const activeTlId = 41 + clip;
    const matters = world.matters.map((m): Matter => {
      if (m.kind === 'skeleton' && (md.skeletonMatterId === undefined || m.id === md.skeletonMatterId)) {
        const clamped = Math.max(0, Math.min(m.numVariants - 1, clip));
        return skeletonVariantLens.put(m, clamped);
      }
      if (m.kind === 'frameSelector' && m.id === 44) {
        const syncedEntries = getFrameSelectorEntries(m).map((e) => ({
          ...e,
          frameTick: tick,
          weight: e.timelineId === activeTlId ? blendW : 0,
        }));
        return {
          ...frameSelectorLens.put(m, [tick, blendW]),
          targetTimeline: activeTlId,
          entries: syncedEntries,
        };
      }
      if (m.kind === 'actionTimeline') {
        if (m.isMainDefault) {
          return actionTimelineScrubLens.put(m, (tick + animTick * 4) % Math.max(1, m.durationTicks));
        }
        return actionTimelineScrubLens.put(m, tick);
      }
      return m;
    });
    return { ...world, matters };
  }

  const sp = rig?.stage3DHeadTurn;
  if (!sp) return world;

  const pv = world.portValues;
  const yawMilli = pv[sp.yawPort] ?? 0;
  const pitchMilli = pv[sp.pitchPort] ?? 0;
  const dualSel = sphereToDualSelectors(yawMilli, pitchMilli, 1000, 1000);
  const isBackView = Math.abs(yawMilli) > 500;
  const camZ = sp.camZPort !== undefined ? (pv[sp.camZPort] ?? 960) : 960;
  const damp = Math.max(0, Math.min(1, (pv[sp.dampPort] ?? 840) / 1000));
  const expr = pv[sp.exprPort] ?? 0;
  const lipMode = sp.lipSyncPort !== undefined ? (pv[sp.lipSyncPort] ?? 0) : 0;
  const mouthWeight =
    sp.mouthWeightPort !== undefined ? Math.max(0, Math.min(1000, pv[sp.mouthWeightPort] ?? 860)) : 860;
  const blinkPortVal = sp.blinkPort !== undefined ? (pv[sp.blinkPort] ?? 0) : 0;
  const smilePortVal = sp.smilePort !== undefined ? (pv[sp.smilePort] ?? 0) : 0;
  const browPortVal = sp.browMoodPort !== undefined ? (pv[sp.browMoodPort] ?? 0) : 0;

  const vowel = resolveOrthogonalVowelCoords(lipMode, animTick / 60);
  const exprCoords = resolveOrthogonalExprCoords(expr, blinkPortVal, smilePortVal, browPortVal, 0);

  const tlTickById = new Map<number, { tick: number; weight: number }>([
    [11, { tick: dualSel.frameH, weight: dualSel.weightH }],
    [12, { tick: dualSel.frameV, weight: dualSel.weightV }],
    [16, { tick: exprCoords.browTick, weight: 1000 }],
    [18, { tick: vowel.jawTick, weight: mouthWeight }],
    [21, { tick: vowel.lipTick, weight: mouthWeight }],
    [23, { tick: exprCoords.blinkTick, weight: 1000 }],
    [25, { tick: exprCoords.smileTick, weight: 1000 }],
  ]);

  const matters = world.matters.map((m): Matter => {
    if (m.kind === 'sphereRig') {
      const updated = sphereLens.put(m, [yawMilli, pitchMilli]);
      return {
        ...updated,
        blendMode: { kind: 'heteromorphic', count: 2, active: isBackView ? 1 : 0 },
      };
    }
    if (m.kind === 'stage3D') {
      return stage3DCamPosLens.put(m, [m.camX, m.camY, camZ]);
    }
    if (m.kind === 'physicsStep') {
      return { ...m, damping: damp };
    }
    if (m.kind === 'frameSelector') {
      const syncedEntries = getFrameSelectorEntries(m).map((e) => {
        const target = tlTickById.get(e.timelineId);
        return target ? { ...e, frameTick: target.tick, weight: target.weight } : e;
      });
      const primary = syncedEntries[0];
      if (primary) {
        return {
          ...m,
          targetTimeline: primary.timelineId,
          frameTick: primary.frameTick,
          weight: primary.weight,
          entries: syncedEntries,
        };
      }
    }
    if (m.kind === 'actionTimeline') {
      if (m.isMainDefault) {
        return actionTimelineScrubLens.put(m, ((animTick * 8) % Math.max(1, m.durationTicks)));
      }
      const target = tlTickById.get(m.id);
      if (target) {
        return actionTimelineScrubLens.put(m, target.tick);
      }
    }
    return m;
  });

  return { ...world, matters };
}

// ---------------------------------------------------------------------------
// 4. Unified Declarative Stage Evaluator (Single Pure Engine Pipeline)
// ---------------------------------------------------------------------------

export function evaluateDeclarativeStage(
  world: WorldStateV9,
  rig: DeclarativeRigSpec,
  animTick: number,
  upgradedV2: boolean,
  exact3DResiduals?: ReadonlyMap<
    VertexId,
    { readonly dx: number; readonly dy: number; readonly yawDeg?: number; readonly pitchDeg?: number }
  >,
): EvaluatedShowcaseStageView {
  const pv = world.portValues;
  const svfHandles: SvfHandle[] = [];
  const textures = new Map<number, BitmapTextureV9>();
  const guideLines: VisualGuideLine[] = [];
  const lensHandles: InteractiveLensHandle[] = [];
  let lighting2D: LightingScene2D | undefined;
  let warpFormula: WarpFormulaTelemetry | undefined;
  let exact3DProof: Exact3DProofTelemetry | undefined;
  let tearInfo: MotherCurveTearViewInfo | undefined;

  let vertices: Vertex[] = world.complex.vertices.map((v) => ({ ...v }));
  let edges: CurveEdge[] = world.complex.edges.map((e) => ({ ...e }));
  let faces = world.complex.faces.map((f) => ({ ...f, halfEdges: [...f.halfEdges] }));
  let scene: SceneNode = world.scene;
  let matters: readonly Matter[] = world.matters;

  const tSec = animTick / 60;
  const mem = buildVertexGroupMembership(rig.tags);

  // Project baseline standard Matter visuals automatically (`Visualizable` Axiom 2)
  const danceBranches = rig.multiverseDance
    ? world.matters.filter(
        (m): m is ActionTimelineMatter => m.kind === 'actionTimeline' && !m.isMainDefault,
      )
    : [];
  const danceClipIdx = rig.multiverseDance
    ? Math.max(0, Math.min(danceBranches.length - 1, pv[rig.multiverseDance.clipPort] ?? 0))
    : 0;
  const danceActiveTl = rig.multiverseDance ? danceBranches[danceClipIdx] : undefined;
  const danceSelectPort =
    rig.multiverseDance && danceBranches.length > 0
      ? {
          portId: rig.multiverseDance.clipPort,
          valueByTimelineId: Object.fromEntries(danceBranches.map((b, idx) => [b.id, idx])),
        }
      : undefined;
  const danceFilmstrip =
    rig.multiverseDance && danceBranches.length > 0
      ? {
          defaultScrubPort: rig.multiverseDance.tickPort,
          defaultWeight: Math.max(0, Math.min(1000, pv[rig.multiverseDance.blendWeightPort] ?? 880)),
          sampleOverridesByTimelineId: Object.fromEntries(
            danceBranches.map((b, idx) => [
              b.id,
              { [rig.multiverseDance!.clipPort]: idx, [rig.multiverseDance!.blendWeightPort]: 1000 },
            ]),
          ),
        }
      : undefined;

  let headFilmstrip:
    | { defaultScrubPort: number; scrubPortByTimelineId: Record<number, number> }
    | undefined;
  if (rig.stage3DHeadTurn) {
    const scrubPortByTimelineId: Record<number, number> = {
      11: rig.stage3DHeadTurn.yawPort,
      12: rig.stage3DHeadTurn.pitchPort,
    };
    if (rig.stage3DHeadTurn.browMoodPort !== undefined) {
      scrubPortByTimelineId[16] = rig.stage3DHeadTurn.browMoodPort;
    }
    if (rig.stage3DHeadTurn.blinkPort !== undefined) {
      scrubPortByTimelineId[23] = rig.stage3DHeadTurn.blinkPort;
    }
    if (rig.stage3DHeadTurn.smilePort !== undefined) {
      scrubPortByTimelineId[25] = rig.stage3DHeadTurn.smilePort;
    }
    if (rig.stage3DHeadTurn.mouthWeightPort !== undefined) {
      scrubPortByTimelineId[18] = rig.stage3DHeadTurn.mouthWeightPort;
      scrubPortByTimelineId[21] = rig.stage3DHeadTurn.mouthWeightPort;
    }
    headFilmstrip = {
      defaultScrubPort: rig.stage3DHeadTurn.yawPort,
      scrubPortByTimelineId,
    };
  }

  const subjectLayoutBBox = computeCurveComplexBBox(world.complex);
  for (const m of world.matters) {
    if (rig.stage3DHeadTurn && (m.kind === 'sphereRig' || m.kind === 'stage3D')) {
      continue;
    }
    if (rig.multiverseDance && m.kind === 'skeleton') {
      continue;
    }
    guideLines.push(
      ...projectMatterVisuals(m, pv, animTick, {
        matters: world.matters,
        activeTimelineId: danceActiveTl?.id,
        hasInteractiveHandleOnTimeline: false,
        layoutBBox: subjectLayoutBBox,
        timelineSelectPort: danceSelectPort,
        timelineFilmstrip: danceFilmstrip ?? headFilmstrip,
      }),
    );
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

    // Whitepaper v9.1 §2.5: Single mother-curve view bindings (+c/-c vs T_L(c)/T_R(c))
    // and `.heteromorphic` step-hidden fracture stroke (`timeline_topo_invariant`).
    if (spec.tear) {
      const tear = spec.tear;
      const gapFrac = Math.max(0, Math.min(1, (pv[tear.tearPort] ?? 0) / 1000));
      const revealTick = Math.max(0, Math.min(1000, pv[tear.revealTickPort] ?? 0));
      const isRevealed = revealTick >= tear.revealThresholdTick;

      // Sync `.heteromorphic` step-visibility SceneNode without changing topoEpoch
      const patchReveal = (n: SceneNode): SceneNode =>
        n.id === tear.revealNodeId
          ? { ...n, visible: isRevealed }
          : { ...n, children: n.children.map(patchReveal) };
      scene = patchReveal(scene);

      matters = matters.map((m) =>
        m.kind === 'actionTimeline' && m.id === tear.revealTimelineId
          ? actionTimelineScrubLens.put(m, revealTick)
          : m,
      );

      // Record canonical mother curve c points before render-time T_L / T_R separation
      const vById = new Map<VertexId, Vertex>();
      for (const v of vertices) vById.set(v.id, v);
      const seamSetV = new Set<VertexId>(tear.seamVertexIds);
      const seamSetE = new Set<EdgeId>(tear.seamEdgeIds);
      const motherPts: [number, number][] = [];
      for (const vid of tear.seamVertexIds) {
        const sv = vById.get(vid);
        if (sv) motherPts.push([sv.x, sv.y]);
      }

      if (gapFrac > 0.001) {
        const seamYs = motherPts.map((p) => p[1]);
        const yTop = seamYs.length > 0 ? Math.min(...seamYs) : 460;
        const yBot = seamYs.length > 0 ? Math.max(...seamYs) : 980;
        const ySpan = Math.max(1, yBot - yTop);
        const maxShift = gapFrac * 145;
        const shiftAtY = (y: number): number => {
          const u = Math.max(0, Math.min(1, (y - yTop) / ySpan));
          return Math.round(maxShift * (0.28 + 0.72 * u));
        };

        // Allocate transient render-time vertex & edge IDs ONLY for the right view binding T_R(c)
        let nextVid = vertices.reduce((acc, v) => Math.max(acc, v.id), 0) + 1001;
        let nextEid = edges.reduce((acc, e) => Math.max(acc, e.id), 0) + 1001;

        const rightFace = faces.find((f) => f.id === tear.rightFaceId);
        const leftFace = faces.find((f) => f.id === tear.leftFaceId);

        if (rightFace && leftFace) {
          const rightVMap = new Map<VertexId, VertexId>();
          const rightEMap = new Map<EdgeId, EdgeId>();

          // 1) Create T_R(v) shifted right; keep left seam vertices as T_L(v) shifted left
          const addedVerts: Vertex[] = [];
          const addedEdges: CurveEdge[] = [];
          const seamLeftPts: [number, number][] = [];
          const seamRightPts: [number, number][] = [];

          for (const vid of tear.seamVertexIds) {
            const orig = vById.get(vid);
            if (!orig) continue;
            const dx = shiftAtY(orig.y);
            const clonedVid = nextVid++;
            rightVMap.set(vid, clonedVid);
            addedVerts.push({
              ...orig,
              id: clonedVid,
              x: orig.x + dx,
              prevX: orig.prevX + dx,
            });
            seamLeftPts.push([orig.x - dx, orig.y]);
            seamRightPts.push([orig.x + dx, orig.y]);
          }

          // Collect exterior vertices exclusive to left/right faces for smooth parting
          const leftFaceVids = new Set<VertexId>();
          const rightFaceVids = new Set<VertexId>();
          const eById = new Map<EdgeId, CurveEdge>();
          for (const e of edges) eById.set(e.id, e);
          for (const he of leftFace.halfEdges) {
            const e = eById.get(he.edge);
            if (e) {
              leftFaceVids.add(e.vStart);
              leftFaceVids.add(e.vEnd);
            }
          }
          for (const he of rightFace.halfEdges) {
            const e = eById.get(he.edge);
            if (e) {
              rightFaceVids.add(e.vStart);
              rightFaceVids.add(e.vEnd);
            }
          }

          // Shift left seam & left-only vertices by -dx; shift right-only vertices by +dx
          vertices = [
            ...vertices.map((v) => {
              if (seamSetV.has(v.id)) {
                const dx = shiftAtY(v.y);
                return { ...v, x: v.x - dx, prevX: v.prevX - dx };
              }
              if (leftFaceVids.has(v.id) && !rightFaceVids.has(v.id)) {
                const dx = Math.round(shiftAtY(v.y) * 0.52);
                return { ...v, x: v.x - dx, prevX: v.prevX - dx };
              }
              if (rightFaceVids.has(v.id) && !leftFaceVids.has(v.id)) {
                const dx = Math.round(shiftAtY(v.y) * 0.52);
                return { ...v, x: v.x + dx, prevX: v.prevX + dx };
              }
              return v;
            }),
            ...addedVerts,
          ];

          // Clone shared seam edges as T_R(c) view binding; shift T_L(c) ctrlX left
          const leftFaceEids = new Set(leftFace.halfEdges.map((h) => h.edge));
          const rightFaceEids = new Set(rightFace.halfEdges.map((h) => h.edge));

          for (const eid of tear.seamEdgeIds) {
            const orig = eById.get(eid);
            if (!orig) continue;
            const dx = shiftAtY(orig.ctrlY);
            const clonedEid = nextEid++;
            rightEMap.set(eid, clonedEid);
            addedEdges.push({
              ...orig,
              id: clonedEid,
              vStart: rightVMap.get(orig.vStart) ?? orig.vStart,
              vEnd: rightVMap.get(orig.vEnd) ?? orig.vEnd,
              ctrlX: orig.ctrlX + dx,
            });
          }

          edges = [
            ...edges.map((e) => {
              if (seamSetE.has(e.id)) {
                const dx = shiftAtY(e.ctrlY);
                return { ...e, ctrlX: e.ctrlX - dx };
              }
              if (rightFaceEids.has(e.id) && !leftFaceEids.has(e.id)) {
                const dx = Math.round(shiftAtY(e.ctrlY) * 0.52);
                return {
                  ...e,
                  vStart: rightVMap.get(e.vStart) ?? e.vStart,
                  vEnd: rightVMap.get(e.vEnd) ?? e.vEnd,
                  ctrlX: e.ctrlX + dx,
                };
              }
              if (leftFaceEids.has(e.id) && !rightFaceEids.has(e.id)) {
                const dx = Math.round(shiftAtY(e.ctrlY) * 0.52);
                return { ...e, ctrlX: e.ctrlX - dx };
              }
              return e;
            }),
            ...addedEdges,
          ];

          // Rewrite rightFace halfEdges to bind T_R(c) (world.complex stays zero-twin!)
          faces = faces.map((f) =>
            f.id === tear.rightFaceId
              ? {
                  ...f,
                  halfEdges: f.halfEdges.map((he) => ({
                    ...he,
                    edge: rightEMap.get(he.edge) ?? he.edge,
                  })),
                }
              : f,
          );

          guideLines.push(
            { tag: 'tear.mother_curve', colorHex: 'rgba(148,163,184,0.85)', pts: motherPts, closed: false, dashed: true },
            { tag: 'tear.lip_left', colorHex: '#38bdf8', pts: seamLeftPts, closed: false, dashed: false },
            { tag: 'tear.lip_right', colorHex: '#fbbf24', pts: seamRightPts, closed: false, dashed: false },
          );
          if (motherPts.length >= 1) {
            const midIdx = Math.floor(motherPts.length / 2);
            const [mx, my] = motherPts[midIdx];
            guideLines.push({
              tag: 'tear.mother_knot',
              colorHex: '#f8fafc',
              pts: [
                [mx, my - 22],
                [mx + 22, my],
                [mx, my + 22],
                [mx - 22, my],
              ],
              closed: true,
              dashed: false,
            });
          }
        }
      } else if (motherPts.length >= 2) {
        guideLines.push({
          tag: 'tear.shared_seam',
          colorHex: 'rgba(52,211,153,0.88)',
          pts: motherPts,
          closed: false,
          dashed: true,
        });
      }

      if (tear.seamVertexIds.length >= 1 && motherPts.length >= 1) {
        const midIdx = Math.floor(tear.seamVertexIds.length / 2);
        tearInfo = {
          seamMidVertexId: tear.seamVertexIds[midIdx],
          seamVertexIds: tear.seamVertexIds,
          motherMidPt: motherPts[Math.min(midIdx, motherPts.length - 1)],
          gapFrac,
          isRevealed,
        };
      }

      if (isRevealed) {
        guideLines.push({
          tag: 'tear.heteromorphic_revealed',
          colorHex: 'rgba(244,63,94,0.85)',
          pts: [
            [-95, 515],
            [-28, 565],
            [0, 620],
            [34, 570],
            [95, 518],
          ],
          closed: false,
          dashed: false,
        });
      }
    }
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

    const idleBreath = Math.sin(tSec * 2.1) * 10;
    const autoBlinkFrac = Math.sin(tSec * 0.85) > 0.965 ? 1 : 0;

    // Orthogonal Expression Manifolds: `Brow_Mood (#16)`, `Blink (#23)`, `Mouth_Smile (#25)`
    const blinkPortVal = sp.blinkPort !== undefined ? (pv[sp.blinkPort] ?? 0) : 0;
    const smilePortVal = sp.smilePort !== undefined ? (pv[sp.smilePort] ?? 0) : 0;
    const browPortVal = sp.browMoodPort !== undefined ? (pv[sp.browMoodPort] ?? 0) : 0;
    const exprCoords = resolveOrthogonalExprCoords(
      expr,
      blinkPortVal,
      smilePortVal,
      browPortVal,
      autoBlinkFrac,
    );
    const blinkAmt = exprCoords.blinkTick / 1000;
    const browNorm = (exprCoords.browTick - 500) / 500; // -1 (surprised raised) .. 0 .. +1 (tsundere angled)
    const smileNorm = (exprCoords.smileTick - 500) / 500; // -1 (pout/frown) .. 0 .. +1 (smile)

    // 2D Orthogonal Vowel Basis: `Jaw_Open (#18)` × `Lip_Shape (#21)`
    const lipMode = sp.lipSyncPort !== undefined ? (pv[sp.lipSyncPort] ?? 0) : 0;
    const mouthWeight =
      sp.mouthWeightPort !== undefined
        ? Math.max(0, Math.min(1000, pv[sp.mouthWeightPort] ?? 860))
        : 860;

    const vowel = resolveOrthogonalVowelCoords(lipMode, tSec);
    const liveJawTick = vowel.jawTick;
    const liveLipTick = vowel.lipTick;
    const liveLipName = vowel.name;
    const targetTongueLift = vowel.tongueLift;

    const jawNorm = liveJawTick / 1000; // 0 (closed M) .. 1 (open A)
    const lipShapeNorm = (liveLipTick - 500) / 500; // -1 (rounded U/O) .. 0 .. +1 (spread I/E)

    // Pure weighted-delta superposition over rest neutral mouth (zero cross-through sprite-sheet hacks!)
    const baseSxDelta = Math.round(lipShapeNorm * 420 + (jawNorm - 0.5) * 60);
    const baseSyDelta = Math.round(jawNorm * 1650 - Math.abs(lipShapeNorm) * 280);
    const baseDropDelta = Math.round(jawNorm * 30 - 6);
    const lipSx = evalWeightedDelta(940, baseSxDelta, mouthWeight) / 1000;
    const lipSy = Math.max(0.06, evalWeightedDelta(70, baseSyDelta, mouthWeight) / 1000);
    const lipDrop = evalWeightedDelta(0, baseDropDelta, mouthWeight);

    // Additive mouth-corner lift from independent `Mouth_Smile (#25)` line
    const exprCornerLift = Math.round(-smileNorm * 22);
    const exprMouthScaleX = 1 + smileNorm * 0.08;
    const exprMouthScaleY = 1;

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

    // Fuse ActionTimeline H (360° Yaw) + ActionTimeline V (Down↔Up Pitch) via RFC-003 §2.3.1
    // singularity-free Rigid 3D Carrier + Covariant Artistic Residual fusion (eliminates
    // `1 / weightCorr` division noise and keeps `deltaCorr` free for artist 45° fixes).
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

      // Pure 3D rigid carrier projection at (yawRad, phi)
      const [fx, fyRaw, fz] = project3D(X0, Y0, Z0, cT, sT, cosP, sinP);

      // Artistic non-rigid residual on the vertical axis: cervical-spine settling when
      // tilting head up (`sinP < 0`) so the chin pivots near the skull base.
      const cervicalDropY = Math.max(0, -sinP) * 76;

      // Exact principal-axis horizontal/vertical timelines carry zero extra horizontal residual
      // and `cervicalDropY` as vertical artistic residual; `deltaCorr` stays free for sculpting.
      const [outX, outY] = evalSphereCarrierFusionF64(
        [fx, fyRaw],
        [0, 0],
        [0, cervicalDropY],
        yawRad,
        phi,
        [0, 0],
        dualSel.weightCorr,
      );
      return [Math.round(outX), Math.round(outY), fz];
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

      // 7. Eyes (iris & sclera) lying flush on curved 3D orbital surface + eyeball gaze follow + independent `Blink` line
      if (vid !== null && (mem.inGroup(vid, sp.eyeLeftIrisGroup) || mem.inGroup(vid, sp.eyeRightIrisGroup))) {
        const isRight = mem.inGroup(vid, sp.eyeRightIrisGroup);
        const blinkScale = exprCoords.winkRightOnly ? (isRight ? 0.08 : 1) : 1 - blinkAmt * 0.9;
        const localX = x + Math.sin(thetaFront) * gazeFollow * 42;
        const localY = sp.eyeCenterY + (y - sp.eyeCenterY) * blinkScale + sinP * gazeFollow * 28;
        const [nx, ny] = fuseHead3D(localX, localY, cranialDepthFront(localX, localY, 22), thetaFront);
        return [Math.round(nx * zoomNorm), Math.round((ny + idleBreath * 0.35) * zoomNorm)];
      }

      if (vid !== null && (mem.inGroup(vid, sp.eyeLeftScleraGroup) || mem.inGroup(vid, sp.eyeRightScleraGroup))) {
        const isRight = mem.inGroup(vid, sp.eyeRightScleraGroup);
        const surpriseOpen = Math.max(0, -browNorm) * 0.2;
        const openY = exprCoords.winkRightOnly
          ? isRight
            ? 0.1
            : 1 + surpriseOpen
          : Math.max(0.08, (1 + surpriseOpen) * (1 - blinkAmt * 0.9));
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

      // 9. Eyebrows on 3D brow ridge (continuous opposing-pole `Brow_Mood` line: -1 raised ↔ 0 ↔ +1 angled)
      if (vid !== null && mem.inAnyGroup(vid, sp.browGroups)) {
        const raiseOffset = Math.min(0, browNorm) * 24; // negative raises both brows
        const angerTilt = Math.max(0, browNorm) * (Math.abs(x) < 155 ? 28 : -16);
        const localY = y + raiseOffset + angerTilt;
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
        weightRing: dualSel.weightH,
      },
      {
        id: 'selector-v',
        label: `上↔下抬头 V f=${dualSel.frameV} w=${dualSel.weightV}`,
        worldX: vTrackX,
        worldY: vCursorY,
        portY: sp.pitchPort,
        mapY: { offset: -((vTrackTop + vTrackBot) / 2), scale: 2000 / (vTrackBot - vTrackTop) },
        accent: 'emerald',
        weightRing: dualSel.weightV,
      },
    );

    if (sp.mouthWeightPort !== undefined) {
      const lipTrackLeft = -760;
      const lipTrackRight = 760;
      const lipCursorX = lipTrackLeft + (mouthWeight / 1000) * (lipTrackRight - lipTrackLeft);
      guideLines.push({
        tag: 'frameSelector.lipSync.track',
        colorHex: mouthWeight > 0 ? 'rgba(167,139,250,0.82)' : 'rgba(148,163,184,0.42)',
        pts: [
          [lipTrackLeft, 955],
          [lipTrackRight, 955],
        ],
        closed: false,
        dashed: mouthWeight <= 0,
      });
      lensHandles.push({
        id: 'selector-lipsync',
        label: `口型 ${liveLipName} jaw=${liveJawTick} lip=${liveLipTick} w=${mouthWeight}`,
        worldX: lipCursorX,
        worldY: 955,
        portX: sp.mouthWeightPort,
        mapX: { offset: 760, scale: 1000 / 1520 },
        accent: 'violet',
        weightRing: mouthWeight,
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

    // Evaluate Multiverse weighted collapse directly from Dance_Selector.entries (`CollapseMode`)
    const danceSel = world.matters.find(
      (m): m is FrameSelectorMatter => m.kind === 'frameSelector',
    );
    const collapseMode = danceSel ? getFrameSelectorCollapseMode(danceSel) : 'simplex';
    const rawEntries: readonly FrameSelectorEntry[] = danceSel
      ? getFrameSelectorEntries(danceSel)
      : [{ timelineId: 41 + clip, frameTick: baseTick, weight: blendW, minTick: 0, maxTick: 1000 }];

    // Per-timeline clip evaluator: maps `(timelineId, frameTick)` -> relative pose deltas from Frame 0
    const evalDanceSlot = (timelineId: number, frameTick: number) => {
      const slotPhase = ((frameTick / 1000) + (animTick / 230)) % 1;
      const th = slotPhase * Math.PI * 2;
      const b2 = th * 2;
      const styleIdx = timelineId === 41 ? 0 : timelineId === 42 ? 1 : timelineId === 43 ? 2 : 0;
      const styleScale = timelineId === 40 ? 0.55 : 1.0;
      const hipX =
        (styleIdx === 0
          ? Math.sin(th) * 145
          : styleIdx === 1
            ? Math.sin(th) * 215
            : Math.cos(b2) * 135) *
        amp *
        styleScale;
      const bounceY = -Math.abs(Math.sin(b2)) * 96 * amp * styleScale;
      const torsoLean = (styleIdx === 1 ? Math.sin(th) * 0.25 : Math.sin(th) * 0.15) * amp * styleScale;
      const armLAng =
        (styleIdx === 0
          ? Math.sin(b2) * 0.78
          : styleIdx === 1
            ? Math.sin(th) * 1.18
            : Math.cos(b2) * 0.98) *
        amp *
        styleScale;
      const armRAng =
        (styleIdx === 0
          ? -Math.cos(b2) * 0.78
          : styleIdx === 1
            ? Math.sin(th + 0.65) * 1.12
            : -Math.sin(b2) * 0.98) *
        amp *
        styleScale;
      const legKick = Math.sin(th) * 0.36 * amp * styleScale;
      const ribbonWave = Math.sin(b2 + 0.6) * 0.45 * amp * styleScale;
      const armShiftY = Math.sin(b2) * 0.16 * amp * styleScale;
      const armRShiftY = Math.cos(b2) * 0.16 * amp * styleScale;
      const ribbonShiftX = Math.sin(th) * 0.1 * amp * styleScale;
      const camZoomDelta =
        (styleIdx === 2 ? Math.sin(b2) * 0.13 : Math.sin(th) * 0.045) * camFollow * styleScale;
      const handLDx = Math.cos(th) * 55 * amp * styleScale;
      const handLDy = -Math.sin(b2) * 240 * amp * styleScale;
      const handRDx = -Math.cos(th) * 55 * amp * styleScale;
      const handRDy = Math.cos(b2) * 240 * amp * styleScale;
      const footDx = Math.sin(th) * 115 * amp * styleScale;
      return {
        hipX,
        bounceY,
        torsoLean,
        armLAng,
        armRAng,
        legKick,
        ribbonWave,
        armShiftY,
        armRShiftY,
        ribbonShiftX,
        camZoomDelta,
        handLDx,
        handLDy,
        handRDx,
        handRDy,
        footDx,
      };
    };

    const hipX = evalFrameSelectorCollapse(
      0,
      rawEntries,
      (tid, f) => Math.round(evalDanceSlot(tid, f).hipX),
      collapseMode,
    );
    const bounceY = evalFrameSelectorCollapse(
      0,
      rawEntries,
      (tid, f) => Math.round(evalDanceSlot(tid, f).bounceY),
      collapseMode,
    );
    const torsoLean = evalFrameSelectorCollapseF64(0, rawEntries, (tid, f) => evalDanceSlot(tid, f).torsoLean, collapseMode);
    const armLAng = evalFrameSelectorCollapseF64(0, rawEntries, (tid, f) => evalDanceSlot(tid, f).armLAng, collapseMode);
    const armRAng = evalFrameSelectorCollapseF64(0, rawEntries, (tid, f) => evalDanceSlot(tid, f).armRAng, collapseMode);
    const legKick = evalFrameSelectorCollapseF64(0, rawEntries, (tid, f) => evalDanceSlot(tid, f).legKick, collapseMode);
    const ribbonWave = evalFrameSelectorCollapseF64(0, rawEntries, (tid, f) => evalDanceSlot(tid, f).ribbonWave, collapseMode);
    const armShiftY = evalFrameSelectorCollapseF64(0, rawEntries, (tid, f) => evalDanceSlot(tid, f).armShiftY, collapseMode);
    const armRShiftY = evalFrameSelectorCollapseF64(0, rawEntries, (tid, f) => evalDanceSlot(tid, f).armRShiftY, collapseMode);
    const ribbonShiftX = evalFrameSelectorCollapseF64(0, rawEntries, (tid, f) => evalDanceSlot(tid, f).ribbonShiftX, collapseMode);
    const camZoom = 1 + evalFrameSelectorCollapseF64(0, rawEntries, (tid, f) => evalDanceSlot(tid, f).camZoomDelta, collapseMode);
    const handLDx = evalFrameSelectorCollapseF64(0, rawEntries, (tid, f) => evalDanceSlot(tid, f).handLDx, collapseMode);
    const handLDy = evalFrameSelectorCollapseF64(0, rawEntries, (tid, f) => evalDanceSlot(tid, f).handLDy, collapseMode);
    const handRDx = evalFrameSelectorCollapseF64(0, rawEntries, (tid, f) => evalDanceSlot(tid, f).handRDx, collapseMode);
    const handRDy = evalFrameSelectorCollapseF64(0, rawEntries, (tid, f) => evalDanceSlot(tid, f).handRDy, collapseMode);
    const footDx = evalFrameSelectorCollapseF64(0, rawEntries, (tid, f) => evalDanceSlot(tid, f).footDx, collapseMode);

    // Single continuous operator: 16-step RK4 SE(2) SVF ODE flow (det(J) > 0 everywhere)
    svfHandles.push(
      createSvfHandle([0, -0.06], 0.96, torsoLean, [hipX / 1000, bounceY / 1000], 1.1),
      createSvfHandle([-0.44, -0.18], 0.5, armLAng, [0, -armShiftY], 1.25),
      createSvfHandle([0.44, -0.18], 0.5, armRAng, [0, armRShiftY], 1.25),
      createSvfHandle([-0.16, 0.54], 0.48, legKick, [0, 0], 0.95),
      createSvfHandle([0.16, 0.54], 0.48, -legKick, [0, 0], 0.95),
      createSvfHandle([0, 0.32], 0.62, ribbonWave, [ribbonShiftX, 0], 0.85),
    );

    // Stage3D camera dolly & pan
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

    // Real SkeletonMatter (`kind: 'skeleton'`) projected purely as 2D lines + 2-bone analytic IK!
    const skelMatter = world.matters.find(
      (m): m is SkeletonMatter =>
        m.kind === 'skeleton' && (md.skeletonMatterId === undefined || m.id === md.skeletonMatterId),
    );
    const activeVariant = skelMatter
      ? Math.max(0, Math.min(skelMatter.numVariants - 1, clip))
      : clip;
    const activeBendSigns = skelMatter?.bendSigns ?? [true, false, true, false];
    const baseLengths: readonly [number, number] = [215, 205];
    const legLengths: readonly [number, number] = [225, 225];

    const projPt = (p: readonly [number, number]): [number, number] => [
      p[0] * camZoom + camPanX,
      p[1] * camZoom,
    ];

    const sHead: [number, number] = [hipX * 0.9, -540 + bounceY];
    const sNeck: [number, number] = [hipX * 0.85, -310 + bounceY];
    const sChest: [number, number] = [hipX * 0.92, -130 + bounceY * 0.85];
    const sPelvis: [number, number] = [hipX, 180 + bounceY * 0.6];
    const sShoulderL: [number, number] = [-190 + hipX * 0.88, -280 + bounceY];
    const sShoulderR: [number, number] = [190 + hipX * 0.88, -280 + bounceY];
    const sHipL: [number, number] = [-105 + hipX, 180 + bounceY * 0.6];
    const sHipR: [number, number] = [105 + hipX, 180 + bounceY * 0.6];

    const targetHandL: [number, number] = [-520 + hipX + handLDx, -120 + handLDy + bounceY];
    const targetHandR: [number, number] = [520 + hipX + handRDx, -120 + handRDy + bounceY];
    const targetFootL: [number, number] = [-195 - footDx, 600 + bounceY * 0.15];
    const targetFootR: [number, number] = [195 + footDx, 600 - bounceY * 0.15];

    const mkSkel = (bend: boolean): SkeletonMatter => ({
      kind: 'skeleton',
      id: skelMatter?.id ?? 45,
      numVariants: skelMatter?.numVariants ?? 3,
      activeVariant,
      jointAngles: skelMatter?.jointAngles ?? [0, 0, 0, 0],
      boneRadii: skelMatter?.boneRadii ?? [215, 205, 225, 225],
      bendSigns: [bend],
    });

    const armLPose = evalSkeletonPose(mkSkel(activeBendSigns[0] ?? true), sShoulderL, baseLengths, targetHandL);
    const armRPose = evalSkeletonPose(mkSkel(activeBendSigns[1] ?? false), sShoulderR, baseLengths, targetHandR);
    const legLPose = evalSkeletonPose(mkSkel(activeBendSigns[2] ?? true), sHipL, legLengths, targetFootL);
    const legRPose = evalSkeletonPose(mkSkel(activeBendSigns[3] ?? false), sHipR, legLengths, targetFootR);

    // Sync live SkeletonMatter (`activeVariant` + integer millidegree `jointAngles`) into renderWorld.matters
    const liveAngles = [
      Math.round(torsoLean * 1000),
      Math.round(armLAng * 1000),
      Math.round(armRAng * 1000),
      Math.round(legKick * 1000),
    ];
    matters = matters.map((m): Matter => {
      if (m.kind === 'skeleton' && (md.skeletonMatterId === undefined || m.id === md.skeletonMatterId)) {
        const vSynced = skeletonVariantLens.put(m, Math.max(0, Math.min(m.numVariants - 1, activeVariant)));
        return skeletonAnglesLens.put(vSynced, liveAngles);
      }
      return m;
    });

    const addJointRing = (tag: string, p: readonly [number, number], r: number, colorHex: string): void => {
      const [cx, cy] = projPt(p);
      const pts: [number, number][] = [];
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
      }
      guideLines.push({ tag, colorHex, pts, closed: true, dashed: false });
    };

    const addIkCross = (p: readonly [number, number], colorHex: string): void => {
      const [cx, cy] = projPt(p);
      const d = 24;
      guideLines.push(
        { tag: 'skeleton.ik_target', colorHex, pts: [[cx - d, cy], [cx + d, cy]], closed: false, dashed: true },
        { tag: 'skeleton.ik_target', colorHex, pts: [[cx, cy - d], [cx, cy + d]], closed: false, dashed: true },
      );
    };

    const armLProj = armLPose.joints.map(projPt);
    const armRProj = armRPose.joints.map(projPt);
    const legLProj = legLPose.joints.map(projPt);
    const legRProj = legRPose.joints.map(projPt);

    guideLines.push(
      { tag: 'skeleton.spine', colorHex: '#38bdf8', pts: [sHead, sNeck, sChest, sPelvis].map(projPt), closed: false, dashed: false },
      { tag: 'skeleton.clavicle', colorHex: 'rgba(56,189,248,0.82)', pts: [sShoulderL, sNeck, sShoulderR].map(projPt), closed: false, dashed: true },
      { tag: 'skeleton.pelvis', colorHex: 'rgba(52,211,153,0.82)', pts: [sHipL, sPelvis, sHipR].map(projPt), closed: false, dashed: true },
      { tag: 'skeleton.arm.L', colorHex: '#fbbf24', pts: armLProj, closed: false, dashed: false },
      { tag: 'skeleton.arm.R', colorHex: '#fbbf24', pts: armRProj, closed: false, dashed: false },
      { tag: 'skeleton.leg.L', colorHex: '#34d399', pts: legLProj, closed: false, dashed: false },
      { tag: 'skeleton.leg.R', colorHex: '#34d399', pts: legRProj, closed: false, dashed: false },
    );
    addJointRing('skeleton.joint', sHead, 22, '#38bdf8');
    addJointRing('skeleton.joint', sNeck, 16, '#38bdf8');
    addJointRing('skeleton.joint', sPelvis, 18, '#38bdf8');
    for (const jp of armLPose.joints) addJointRing('skeleton.joint', jp, 14, '#fbbf24');
    for (const jp of armRPose.joints) addJointRing('skeleton.joint', jp, 14, '#fbbf24');
    for (const jp of legLPose.joints) addJointRing('skeleton.joint', jp, 14, '#34d399');
    for (const jp of legRPose.joints) addJointRing('skeleton.joint', jp, 14, '#34d399');
    addIkCross(targetHandL, 'rgba(251,191,36,0.75)');
    addIkCross(targetHandR, 'rgba(251,191,36,0.75)');
    addIkCross(targetFootL, 'rgba(52,211,153,0.7)');
    addIkCross(targetFootR, 'rgba(52,211,153,0.7)');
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

  // -------------------------------------------------------------------------
  // Module F: Exact 3D SO(3) Carrier + Covariant Artistic Residual Proof
  // -------------------------------------------------------------------------
  if (rig.exact3DProof) {
    const ep = rig.exact3DProof;
    const yawMilli = Math.max(-1000, Math.min(1000, pv[ep.yawPort] ?? 480));
    const pitchMilli = Math.max(-1000, Math.min(1000, pv[ep.pitchPort] ?? 420));
    const rawMode = pv[ep.modePort] ?? 0;
    const mode = (rawMode === 1 ? 1 : rawMode === 2 ? 2 : 0) as 0 | 1 | 2;
    const artMilli = Math.max(0, Math.min(1000, pv[ep.artisticPort] ?? 0));
    const rawDepthMode = pv[ep.depthModePort] ?? 0;
    const depthMode = (rawDepthMode === 1 ? 1 : rawDepthMode === 2 ? 2 : 0) as 0 | 1 | 2;
    const perspMilli = Math.max(0, Math.min(1000, pv[ep.perspPort] ?? 0));

    // Gentle living orbit only when playing and pointer is not overriding angles dramatically
    const yawDeg = (yawMilli / 1000) * 90;
    const pitchDeg = (pitchMilli / 1000) * 75;
    const alpha = (yawDeg * Math.PI) / 180;
    const beta = (pitchDeg * Math.PI) / 180;
    const artScale = artMilli / 1000;
    const perspMix = perspMilli / 1000;
    const camDist = ep.camDist;
    const zNear = ep.zNear;

    const evalPointProof = (d: Exact3DVertexDatum) =>
      evaluateExact3DPoint(d, ep, alpha, beta, artScale, depthMode, perspMix, camDist, zNear);

    // Measure live mathematical invariants across ALL ground-truth 3D vertices
    let isometryMaxErrSq = 0;
    let estZMaxErr = 0;
    let estZDenom = 0;
    let carrierMaxErr = 0;
    let carrierSumErr = 0;
    let naiveMaxErr = 0;
    let naiveFormulaMaxErr = 0;
    let naiveFormulaMismatch = 0;
    let axisErrH = 0;
    let axisErrV = 0;
    let boundLhsSq = 0;
    let boundRhsSq = 0;
    let boundRatio = 0;
    let boundSatisfied = true;

    const vertEntries = Object.entries(ep.vertices3D);
    const evaluatedVerts = new Map<VertexId, ReturnType<typeof evalPointProof>>();
    for (const [k, d] of vertEntries) {
      const vid = Number(k);
      const r = evalPointProof(d);
      evaluatedVerts.set(vid, r);

      isometryMaxErrSq = Math.max(isometryMaxErrSq, r.isoErrSq);
      estZMaxErr = Math.max(estZMaxErr, r.zErr);
      estZDenom = Math.max(estZDenom, r.zDenom);
      carrierMaxErr = Math.max(carrierMaxErr, r.carrierErr);
      carrierSumErr += r.carrierErr;
      naiveMaxErr = Math.max(naiveMaxErr, r.naiveErr);
      naiveFormulaMaxErr = Math.max(naiveFormulaMaxErr, Math.abs(r.formulaErrY));
      naiveFormulaMismatch = Math.max(naiveFormulaMismatch, r.formulaMismatch);
      axisErrH = Math.max(axisErrH, r.axisErrH);
      axisErrV = Math.max(axisErrV, r.axisErrV);
      if (r.boundRatio > boundRatio) {
        boundRatio = r.boundRatio;
        boundLhsSq = r.boundLhsSq;
        boundRhsSq = r.boundRhsSq;
      }
      if (!r.boundOk) boundSatisfied = false;
    }

    const vertCount = Math.max(1, vertEntries.length);
    const carrierMeanErr = carrierSumErr / vertCount;
    const estZSampleCount =
      depthMode === 0
        ? ep.hSampleAnglesRad.length + ep.vSampleAnglesRad.length
        : depthMode === 1
          ? 1
          : 0;

    // Layout transform: overlay (mode 0), side-by-side 3-way (mode 1), clean 3D (mode 2)
    const centerScale = mode === 1 ? 0.56 : 1.0;
    const centerOx = 0;
    const truthOx = mode === 1 ? -860 : 0;
    const naiveOx = mode === 1 ? 860 : 0;
    const modelOy = mode === 1 ? -40 : -35;

    // Update CurveComplex vertices to exact mo2d Carrier + Covariant Residual projection
    const protectedResidualsList: Exact3DProtectedResidualInfo[] = [];
    const residualByVid = exact3DResiduals;
    const residualWeight = (r: { readonly yawDeg?: number; readonly pitchDeg?: number }): number => {
      if (r.yawDeg === undefined || r.pitchDeg === undefined) return 1.0;
      const dYaw = yawDeg - r.yawDeg;
      const dPitch = pitchDeg - r.pitchDeg;
      const sigma = 45;
      return Math.exp(-(dYaw * dYaw + dPitch * dPitch) / (2 * sigma * sigma));
    };
    const getRes = (vid: VertexId): { dx: number; dy: number; weight: number } => {
      const r = residualByVid?.get(vid);
      if (!r) return { dx: 0, dy: 0, weight: 0 };
      const w = residualWeight(r);
      return { dx: Math.round(r.dx * w), dy: Math.round(r.dy * w), weight: w };
    };

    vertices = vertices.map((v) => {
      const r = evaluatedVerts.get(v.id);
      if (!r) return v;
      const res = getRes(v.id);
      const cx = Math.round(centerOx + r.carrierXY[0] * centerScale);
      const cy = Math.round(modelOy + r.carrierXY[1] * centerScale);
      return {
        ...v,
        x: cx + res.dx,
        y: cy + res.dy,
      };
    });

    edges = edges.map((e) => {
      const cDatum = ep.edgeCtrls3D[e.id];
      const v0 = vertices.find((v) => v.id === e.vStart);
      const v1 = vertices.find((v) => v.id === e.vEnd);
      if (cDatum) {
        const r = evalPointProof(cDatum);
        return {
          ...e,
          ctrlX: Math.round(centerOx + r.carrierXY[0] * centerScale),
          ctrlY: Math.round(modelOy + r.carrierXY[1] * centerScale),
        };
      }
      if (v0 && v1) {
        return {
          ...e,
          ctrlX: Math.round((v0.x + v1.x) * 0.5),
          ctrlY: Math.round((v0.y + v1.y) * 0.5),
        };
      }
      return e;
    });

    // Dynamic back-to-front painter's sorting of 3D faces by rotated camera Z depth
    const sortedFaces = ep.faces3D
      .map((fm) => {
        const [, , zRot] = rotXYOrtho(fm.center3D[0], fm.center3D[1], fm.center3D[2], alpha, beta);
        const [, , nzRot] = rotXYOrtho(fm.normal3D[0], fm.normal3D[1], fm.normal3D[2], alpha, beta);
        return { fm, zRot, nzRot };
      })
      .sort((a, b) => a.zRot - b.zRot);

    // Rebuild SceneNode face order strictly preserving acyclic tree & clipping invariants
    if (scene.children.length >= 1) {
      const cubeFaceNodes: SceneNode[] = [];
      const otherNodes: SceneNode[] = [];
      const faceIdToNode = new Map<FaceId, SceneNode>();
      for (const ch of scene.children) {
        if (ch.payload.kind === 'faces' && ch.payload.faceIds.length === 1) {
          faceIdToNode.set(ch.payload.faceIds[0], ch);
        } else {
          otherNodes.push(ch);
        }
      }
      for (const entry of sortedFaces) {
        const node = faceIdToNode.get(entry.fm.faceId);
        if (node) {
          const isFront = !entry.fm.cullBackface || entry.nzRot >= -0.22;
          cubeFaceNodes.push({ ...node, visible: isFront });
        }
      }
      scene = {
        ...scene,
        children: [...cubeFaceNodes, ...otherNodes],
      };
    }

    // Build landmarks witness array (pick worst naive error landmark as headline witness)
    const landmarks: Exact3DLandmarkWitness[] = [];
    for (const lm of ep.landmarks) {
      const d = ep.vertices3D[lm.vertexId];
      const r = evaluatedVerts.get(lm.vertexId);
      if (!d || !r) continue;
      landmarks.push({
        id: lm.id,
        label: lm.label,
        x0: d.x0,
        y0: d.y0,
        z0: d.z0,
        zHat: r.zHat,
        zErr: r.zErr,
        trueXY: r.trueXY,
        carrierXY: r.carrierXY,
        naiveXY: r.naiveXY,
        carrierErr: r.carrierErr,
        naiveErr: r.naiveErr,
        formulaErrY: r.formulaErrY,
        formulaMismatch: r.formulaMismatch,
      });
    }
    const witness =
      landmarks.reduce<Exact3DLandmarkWitness | null>(
        (best, cur) => (!best || cur.naiveErr > best.naiveErr ? cur : best),
        null,
      ) ?? null;

    const labels: Exact3DLabelAnnotation[] = [];
    const arrows: Exact3DArrowAnnotation[] = [];

    // Helper to draw wireframe comparison geometry in any offset/scale
    const pushWire = (
      tag: string,
      colorHex: string,
      dashed: boolean,
      ox: number,
      oy: number,
      sc: number,
      pick: (r: ReturnType<typeof evalPointProof>) => readonly [number, number],
    ) => {
      for (const [vA, vB] of ep.wireEdges) {
        const rA = evaluatedVerts.get(vA);
        const rB = evaluatedVerts.get(vB);
        if (!rA || !rB) continue;
        const pA = pick(rA);
        const pB = pick(rB);
        guideLines.push({
          tag,
          colorHex,
          pts: [
            [Math.round(ox + pA[0] * sc), Math.round(oy + pA[1] * sc)],
            [Math.round(ox + pB[0] * sc), Math.round(oy + pB[1] * sc)],
          ],
          closed: false,
          dashed,
        });
      }
    };

    const tickH = Math.round(((yawMilli + 1000) / 2000) * 1000);
    const tickV = Math.round(((pitchMilli + 1000) / 2000) * 1000);
    // Keep underlying ActionTimeline & FrameSelector Matter nodes strictly synchronized
    matters = world.matters.map((m) => {
      if (m.kind === 'actionTimeline' && m.id === 11) {
        return { ...m, cursorTick: tickH };
      }
      if (m.kind === 'actionTimeline' && m.id === 12) {
        return { ...m, cursorTick: tickV };
      }
      if (m.kind === 'frameSelector' && m.id === 21) {
        const syncedEntries = getFrameSelectorEntries(m).map((e) =>
          e.timelineId === 11
            ? { ...e, frameTick: tickH }
            : e.timelineId === 12
              ? { ...e, frameTick: tickV }
              : e,
        );
        return { ...m, frameTick: tickH, entries: syncedEntries };
      }
      return m;
    });

    const degToTickH = (deg: number) => Math.max(0, Math.min(1000, Math.round(((deg / 90) + 1) * 500)));
    const degToTickV = (deg: number) => Math.max(0, Math.min(1000, Math.round(((deg / 75) + 1) * 500)));
    const sampleTicksH: number[] =
      depthMode === 0
        ? ep.hSampleAnglesRad.map((rad) => degToTickH((rad * 180) / Math.PI))
        : depthMode === 1
          ? [degToTickH(45)]
          : [];
    const sampleTicksV: number[] =
      depthMode === 0
        ? ep.vSampleAnglesRad.map((rad) => degToTickV((rad * 180) / Math.PI))
        : [];

    const buildFilmFrames = (
      axis: 'H' | 'V',
      degs: readonly number[],
    ): Exact3DFilmFrame[] =>
      degs.map((deg) => {
        const rad = (deg * Math.PI) / 180;
        const segments: (readonly [number, number, number, number])[] = [];
        for (const [vA, vB] of ep.wireEdges) {
          const dA = ep.vertices3D[vA];
          const dB = ep.vertices3D[vB];
          if (!dA || !dB) continue;
          const [ax, ay] =
            axis === 'H'
              ? rotXYOrtho(dA.x0, dA.y0, dA.z0, rad, 0)
              : rotXYOrtho(dA.x0, dA.y0, dA.z0, 0, rad);
          const [bx, by] =
            axis === 'H'
              ? rotXYOrtho(dB.x0, dB.y0, dB.z0, rad, 0)
              : rotXYOrtho(dB.x0, dB.y0, dB.z0, 0, rad);
          segments.push([ax, ay, bx, by]);
        }
        return {
          tick: axis === 'H' ? degToTickH(deg) : degToTickV(deg),
          deg,
          segments,
        };
      });

    const timelines: Exact3DTimelineStrip[] = [];
    const flowBeams: Exact3DFlowBeam[] = [];

    if (mode === 0) {
      // Overlay Error Field: Ground Truth (emerald) + Naive 2D Additive (rose dashed) + exact error arrows
      pushWire('proof.truth', 'rgba(16, 185, 129, 0.88)', false, centerOx, modelOy, centerScale, (r) => r.trueXY);
      pushWire('proof.naive', 'rgba(244, 63, 94, 0.82)', true, centerOx, modelOy, centerScale, (r) => r.naiveXY);
      for (const lm of landmarks) {
        const r = evaluatedVerts.get(
          ep.landmarks.find((l) => l.id === lm.id)?.vertexId ?? -1,
        );
        if (!r || r.naiveErr < 6) continue;
        arrows.push({
          x1: Math.round(centerOx + r.naiveXY[0] * centerScale),
          y1: Math.round(modelOy + r.naiveXY[1] * centerScale),
          x2: Math.round(centerOx + r.trueXY[0] * centerScale),
          y2: Math.round(modelOy + r.trueXY[1] * centerScale),
          color: '#fb7185',
        });
      }

      // Live dual 2D ActionTimeline cards with authentic filmstrip keyframes + Selector playheads
      const witScale = 0.255;
      const witHx = -1030;
      const witHy = -375;
      const witVx = 1030;
      const witVy = -375;
      const boxHalfW = 215;
      const boxHalfH = 185;
      const stripHalf = 215;
      const filmY = -125;
      const trackY = -15;

      for (const [wx, wy, caption, borderHex] of [
        [witHx, witHy, '时间线 1 · OrthoView_H (纯 2D X/Y)', 'rgba(56, 189, 248, 0.42)'],
        [witVx, witVy, '时间线 2 · OrthoView_V (纯 2D X/Y)', 'rgba(52, 211, 153, 0.42)'],
      ] as const) {
        guideLines.push({
          tag: 'proof.witness_box',
          colorHex: borderHex,
          pts: [
            [wx - boxHalfW, wy - boxHalfH],
            [wx + boxHalfW, wy - boxHalfH],
            [wx + boxHalfW, wy + boxHalfH],
            [wx - boxHalfW, wy + boxHalfH],
          ],
          closed: true,
          dashed: false,
        });
        labels.push({
          worldX: wx,
          worldY: wy - boxHalfH - 28,
          text: caption,
          color: '#cbd5e1',
          align: 'center',
          size: 10.5,
        });
      }

      pushWire('proof.witness_h', 'rgba(56, 189, 248, 0.88)', false, witHx, witHy, witScale, (r) => r.axisHXY);
      pushWire('proof.witness_v', 'rgba(52, 211, 153, 0.88)', false, witVx, witVy, witScale, (r) => r.axisVXY);

      const hLeft = witHx - stripHalf;
      const hRight = witHx + stripHalf;
      const vLeft = witVx - stripHalf;
      const vRight = witVx + stripHalf;
      const playheadHx = Math.round(hLeft + (tickH / 1000) * (hRight - hLeft));
      const playheadVx = Math.round(vLeft + (tickV / 1000) * (vRight - vLeft));

      timelines.push({
        id: 'H',
        name: 'OrthoView_H',
        selectorName: 'Selector_H',
        color: '#38bdf8',
        tick: tickH,
        deg: yawDeg,
        minDeg: -90,
        maxDeg: 90,
        sampleTicks: sampleTicksH,
        xLeft: hLeft,
        xRight: hRight,
        yTrack: trackY,
        boxCenterX: witHx,
        boxCenterY: witHy,
        boxHalfW,
        boxHalfH,
        filmY,
        filmFrames: buildFilmFrames('H', [-60, 0, 60]),
      });
      timelines.push({
        id: 'V',
        name: 'OrthoView_V',
        selectorName: 'Selector_V',
        color: '#34d399',
        tick: tickV,
        deg: pitchDeg,
        minDeg: -75,
        maxDeg: 75,
        sampleTicks: sampleTicksV,
        xLeft: vLeft,
        xRight: vRight,
        yTrack: trackY,
        boxCenterX: witVx,
        boxCenterY: witVy,
        boxHalfW,
        boxHalfH,
        filmY,
        filmFrames: buildFilmFrames('V', [-45, 0, 45]),
      });

      // WarpDAG fusion beams directly linking each timeline's active Selector playhead into the center 3D model
      flowBeams.push({
        id: 'H',
        fromX: playheadHx,
        fromY: trackY + 12,
        ctrl1X: playheadHx + 110,
        ctrl1Y: trackY + 150,
        ctrl2X: -430,
        ctrl2Y: 145,
        toX: -225,
        toY: 25,
        color: '#38bdf8',
        label: `Selector_H(${tickH})`,
      });
      flowBeams.push({
        id: 'V',
        fromX: playheadVx,
        fromY: trackY + 12,
        ctrl1X: playheadVx - 110,
        ctrl1Y: trackY + 150,
        ctrl2X: 430,
        ctrl2Y: 145,
        toX: 225,
        toY: 25,
        color: '#34d399',
        label: `Selector_V(${tickV})`,
      });

      // Draggable Selector_H & Selector_V playhead handles directly mounted on the timeline rails
      lensHandles.push({
        id: 'exact3d-h',
        label: `Selector_H · α ${yawDeg.toFixed(0)}°`,
        worldX: playheadHx,
        worldY: trackY,
        portX: ep.yawPort,
        mapX: { offset: -witHx, scale: 1000 / stripHalf },
        accent: 'cyan',
      });
      lensHandles.push({
        id: 'exact3d-v',
        label: `Selector_V · β ${pitchDeg.toFixed(0)}°`,
        worldX: playheadVx,
        worldY: trackY,
        portX: ep.pitchPort,
        mapX: { offset: -witVx, scale: 1000 / stripHalf },
        accent: 'emerald',
      });

      labels.push({
        worldX: witHx,
        worldY: trackY + 48,
        text: `tick ${tickH}/1000 · α = ${yawDeg.toFixed(1)}°`,
        color: '#38bdf8',
        align: 'center',
        size: 10,
      });
      labels.push({
        worldX: witVx,
        worldY: trackY + 48,
        text: `tick ${tickV}/1000 · β = ${pitchDeg.toFixed(1)}°`,
        color: '#34d399',
        align: 'center',
        size: 10,
      });
      labels.push({
        worldX: 0,
        worldY: 590,
        text: '中央 3D = WarpDAG 实时采样融合 OrthoView_H(tick_H) ⊕ OrthoView_V(tick_V)',
        color: '#94a3b8',
        align: 'center',
        size: 10.5,
      });

      // Secondary combined 3D fusion ball tucked neatly in the lower-left
      const ballOx = -1030;
      const ballOy = 365;
      const ballR = 160;
      const ringPts: [number, number][] = [];
      for (let i = 0; i <= 32; i++) {
        const a = (i / 32) * Math.PI * 2;
        ringPts.push([Math.round(ballOx + Math.cos(a) * ballR), Math.round(ballOy + Math.sin(a) * ballR)]);
      }
      guideLines.push({
        tag: 'proof.sphere_ring',
        colorHex: 'rgba(245, 158, 11, 0.36)',
        pts: ringPts,
        closed: true,
        dashed: true,
      });
      guideLines.push({
        tag: 'proof.sphere_axes',
        colorHex: 'rgba(245, 158, 11, 0.2)',
        pts: [
          [ballOx - ballR, ballOy],
          [ballOx + ballR, ballOy],
        ],
        closed: false,
        dashed: false,
      });
      guideLines.push({
        tag: 'proof.sphere_axes_v',
        colorHex: 'rgba(245, 158, 11, 0.2)',
        pts: [
          [ballOx, ballOy - ballR],
          [ballOx, ballOy + ballR],
        ],
        closed: false,
        dashed: false,
      });
      lensHandles.push({
        id: 'exact3d-ball',
        label: '联动双轴',
        worldX: Math.round(ballOx + (yawMilli / 1000) * ballR),
        worldY: Math.round(ballOy + (pitchMilli / 1000) * ballR),
        portX: ep.yawPort,
        portY: ep.pitchPort,
        mapX: { offset: -ballOx, scale: 1000 / ballR },
        mapY: { offset: -ballOy, scale: 1000 / ballR },
        accent: 'amber',
      });

      if (witness && witness.naiveErr >= 6) {
        labels.push({
          worldX: Math.round(centerOx + witness.naiveXY[0] * centerScale + 24),
          worldY: Math.round(modelOy + (witness.naiveXY[1] + witness.trueXY[1]) * 0.5 * centerScale),
          text: `Δerr = ${witness.naiveErr.toFixed(1)} (理论 ${Math.abs(witness.formulaErrY).toFixed(1)})`,
          color: '#fda4af',
          align: 'left',
          size: 10.5,
        });
      }
    } else if (mode === 1) {
      // Side-by-Side 3-Way Comparison
      for (const px of [truthOx, centerOx, naiveOx]) {
        guideLines.push({
          tag: 'proof.panel_box',
          colorHex: 'rgba(148, 163, 184, 0.2)',
          pts: [
            [px - 395, modelOy - 410],
            [px + 395, modelOy - 410],
            [px + 395, modelOy + 410],
            [px - 395, modelOy + 410],
          ],
          closed: true,
          dashed: false,
        });
      }
      pushWire('proof.sbs_truth', 'rgba(16, 185, 129, 0.92)', false, truthOx, modelOy, centerScale, (r) => r.trueXY);
      pushWire('proof.sbs_naive_ref', 'rgba(16, 185, 129, 0.35)', true, naiveOx, modelOy, centerScale, (r) => r.trueXY);
      pushWire('proof.sbs_naive', 'rgba(244, 63, 94, 0.92)', false, naiveOx, modelOy, centerScale, (r) => r.naiveXY);
      for (const lm of landmarks) {
        const r = evaluatedVerts.get(
          ep.landmarks.find((l) => l.id === lm.id)?.vertexId ?? -1,
        );
        if (!r || r.naiveErr < 5) continue;
        arrows.push({
          x1: Math.round(naiveOx + r.naiveXY[0] * centerScale),
          y1: Math.round(modelOy + r.naiveXY[1] * centerScale),
          x2: Math.round(naiveOx + r.trueXY[0] * centerScale),
          y2: Math.round(modelOy + r.trueXY[1] * centerScale),
          color: '#fb7185',
        });
      }
      labels.push({
        worldX: truthOx,
        worldY: modelOy - 455,
        text: '1. 真值 3D: R_x(β) · R_y(α) · P₀',
        color: '#6ee7b7',
        align: 'center',
        size: 12,
      });
      labels.push({
        worldX: truthOx,
        worldY: modelOy + 462,
        text: `等距误差 ${isometryMaxErrSq.toExponential(1)}`,
        color: '#94a3b8',
        align: 'center',
        size: 10.5,
      });
      labels.push({
        worldX: centerOx,
        worldY: modelOy - 455,
        text: '2. mo2d 刚体载波 ⊕ 协变残差',
        color: '#38bdf8',
        align: 'center',
        size: 12,
      });
      labels.push({
        worldX: centerOx,
        worldY: modelOy + 462,
        text:
          artScale === 0 && perspMix === 0
            ? `误差 ${carrierMaxErr.toExponential(2)} (零误差还原)`
            : `vs 真值 ${carrierMaxErr.toFixed(2)} · 轴误差 ${Math.max(axisErrH, axisErrV).toExponential(1)}`,
        color: carrierMaxErr < 1e-6 ? '#6ee7b7' : '#fbbf24',
        align: 'center',
        size: 10.5,
      });
      labels.push({
        worldX: naiveOx,
        worldY: modelOy - 455,
        text: '3. 纯 2D 加法: P₀ + Δ_H + Δ_V',
        color: '#fda4af',
        align: 'center',
        size: 12,
      });
      labels.push({
        worldX: naiveOx,
        worldY: modelOy + 462,
        text: `最大误差 ${naiveMaxErr.toFixed(1)} (公式 ${naiveFormulaMaxErr.toFixed(1)})`,
        color: '#fda4af',
        align: 'center',
        size: 10.5,
      });

      // Paired compact timeline scrubbers directly beneath the 3-way comparison
      const sbsTrackY = 580;
      const hCx = -520;
      const vCx = 520;
      const sbsHalf = 360;
      const hLeft = hCx - sbsHalf;
      const hRight = hCx + sbsHalf;
      const vLeft = vCx - sbsHalf;
      const vRight = vCx + sbsHalf;

      timelines.push({
        id: 'H',
        name: 'OrthoView_H',
        selectorName: 'Selector_H',
        color: '#38bdf8',
        tick: tickH,
        deg: yawDeg,
        minDeg: -90,
        maxDeg: 90,
        sampleTicks: sampleTicksH,
        xLeft: hLeft,
        xRight: hRight,
        yTrack: sbsTrackY,
        boxCenterX: hCx,
        boxCenterY: sbsTrackY,
        boxHalfW: 0,
        boxHalfH: 0,
        filmY: sbsTrackY,
        filmFrames: [],
      });
      timelines.push({
        id: 'V',
        name: 'OrthoView_V',
        selectorName: 'Selector_V',
        color: '#34d399',
        tick: tickV,
        deg: pitchDeg,
        minDeg: -75,
        maxDeg: 75,
        sampleTicks: sampleTicksV,
        xLeft: vLeft,
        xRight: vRight,
        yTrack: sbsTrackY,
        boxCenterX: vCx,
        boxCenterY: sbsTrackY,
        boxHalfW: 0,
        boxHalfH: 0,
        filmY: sbsTrackY,
        filmFrames: [],
      });
      lensHandles.push({
        id: 'exact3d-h',
        label: `Selector_H · α ${yawDeg.toFixed(0)}°`,
        worldX: Math.round(hLeft + (tickH / 1000) * (hRight - hLeft)),
        worldY: sbsTrackY,
        portX: ep.yawPort,
        mapX: { offset: -hCx, scale: 1000 / sbsHalf },
        accent: 'cyan',
      });
      lensHandles.push({
        id: 'exact3d-v',
        label: `Selector_V · β ${pitchDeg.toFixed(0)}°`,
        worldX: Math.round(vLeft + (tickV / 1000) * (vRight - vLeft)),
        worldY: sbsTrackY,
        portX: ep.pitchPort,
        mapX: { offset: -vCx, scale: 1000 / sbsHalf },
        accent: 'emerald',
      });
      labels.push({
        worldX: hCx,
        worldY: sbsTrackY + 46,
        text: `OrthoView_H · tick ${tickH}/1000`,
        color: '#38bdf8',
        align: 'center',
        size: 10,
      });
      labels.push({
        worldX: vCx,
        worldY: sbsTrackY + 46,
        text: `OrthoView_V · tick ${tickV}/1000`,
        color: '#34d399',
        align: 'center',
        size: 10,
      });
    }

    // Workflow B: visualize human-protected residual refinements surviving H/V carrier motion
    if (residualByVid && residualByVid.size > 0) {
      const lmByVid = new Map<VertexId, string>();
      for (const lm of ep.landmarks) lmByVid.set(lm.vertexId, lm.label);
      for (const [vid, res] of residualByVid.entries()) {
        if (Math.hypot(res.dx, res.dy) < 1) continue;
        const r = evaluatedVerts.get(vid);
        if (!r) continue;
        const cx = Math.round(centerOx + r.carrierXY[0] * centerScale);
        const cy = Math.round(modelOy + r.carrierXY[1] * centerScale);
        const w = residualWeight(res);
        const effDx = Math.round(res.dx * w);
        const effDy = Math.round(res.dy * w);
        const weightPct = Math.round(w * 100);
        const rx = cx + effDx;
        const ry = cy + effDy;
        const label = lmByVid.get(vid) ?? `v${vid}`;
        protectedResidualsList.push({
          vertexId: vid,
          label,
          dx: res.dx,
          dy: res.dy,
          ...(res.yawDeg !== undefined && res.pitchDeg !== undefined
            ? { yawDeg: res.yawDeg, pitchDeg: res.pitchDeg }
            : {}),
          weightPct,
        });
        arrows.push({ x1: cx, y1: cy, x2: rx, y2: ry, color: '#f59e0b' });
        guideLines.push({
          tag: 'proof.protected_residual',
          colorHex: '#f59e0b',
          pts: [
            [rx, ry - 26],
            [rx + 26, ry],
            [rx, ry + 26],
            [rx - 26, ry],
          ],
          closed: true,
          dashed: false,
        });
        const anchorTag =
          res.yawDeg !== undefined && res.pitchDeg !== undefined
            ? ` @${res.yawDeg}°/${res.pitchDeg}° · ${weightPct}%`
            : '';
        labels.push({
          worldX: rx,
          worldY: ry - 42,
          text: `🔒 ${label} (${effDx >= 0 ? '+' : ''}${effDx},${effDy >= 0 ? '+' : ''}${effDy})${anchorTag}`,
          color: '#fcd34d',
          align: 'center',
          size: 9.5,
        });
      }
    }

    exact3DProof = {
      yawDeg,
      pitchDeg,
      mode,
      depthMode,
      artisticDelta: artMilli,
      perspStrength: perspMilli,
      vertexCount: vertEntries.length,
      isometryMaxErrSq,
      estZMaxErr,
      estZDenom,
      estZSampleCount,
      carrierMaxErr,
      carrierMeanErr,
      naiveMaxErr,
      naiveFormulaMaxErr,
      naiveFormulaMismatch,
      axisErrH,
      axisErrV,
      boundLhsSq,
      boundRhsSq,
      boundRatio,
      boundSatisfied,
      witness,
      landmarks,
      labels,
      arrows,
      timelines,
      flowBeams,
      protectedResiduals: protectedResidualsList,
      rigRef: ep,
    };
  }

  return {
    renderWorld: {
      ...world,
      complex: { ...world.complex, vertices, edges, faces },
      scene,
      matters,
    },
    guideLines,
    svfHandles,
    textures,
    lensHandles,
    lighting2D,
    warpFormula,
    exact3DProof,
    tearInfo,
  };
}

// ---------------------------------------------------------------------------
// 5. Pure Exact 3D Point Proof Evaluator & 121-Point Grid Sweep Benchmark
// ---------------------------------------------------------------------------

function artisticOffset(
  d: Exact3DVertexDatum,
  angleRad: number,
  axis: 'h' | 'v',
  artScale: number,
): readonly [number, number] {
  if (artScale <= 0) return [0, 0];
  const s = Math.sin(angleRad);
  if (axis === 'h') {
    const wx = d.artHx ?? 0;
    const wy = d.artHy ?? 0;
    // Smooth odd-symmetric squash/bend anchored strictly at 0° (`sin(0) = 0`)
    const mag = artScale * 96 * s;
    return [wx * mag, wy * mag];
  }
  const wx = d.artVx ?? 0;
  const wy = d.artVy ?? 0;
  const mag = artScale * 96 * s;
  return [wx * mag, wy * mag];
}

function projectWithOptionalPersp(
  x: number,
  y: number,
  z: number,
  perspMix: number,
  camDist: number,
  zNear: number,
): readonly [number, number] {
  if (perspMix <= 0) return [x, y];
  const pScale = camDist / Math.max(zNear, camDist - z);
  const s = 1 + (pScale - 1) * perspMix;
  return [x * s, y * s];
}

function evaluateExact3DPoint(
  d: Exact3DVertexDatum,
  ep: Exact3DProofRigSpec,
  alpha: number,
  beta: number,
  artScale: number,
  depthMode: 0 | 1 | 2,
  perspMix: number,
  camDist: number,
  zNear: number,
) {
  const r0 = rotXYOrtho(d.x0, d.y0, d.z0, alpha, beta);
  const norm0Sq = d.x0 * d.x0 + d.y0 * d.y0 + d.z0 * d.z0;
  const normRotSq = r0[0] * r0[0] + r0[1] * r0[1] + r0[2] * r0[2];
  const isoErrSq = Math.abs(normRotSq - norm0Sq);

  const trueXY = projectWithOptionalPersp(r0[0], r0[1], r0[2], perspMix, camDist, zNear);

  // Build pure 2D orthographic H/V keyframe views (NO z0 passed into estZOrtho!)
  const hSamples: Array<readonly [number, number, number]> =
    depthMode === 0
      ? ep.hSampleAnglesRad.map((a) => {
          const [hx, hy] = rotXYOrtho(d.x0, d.y0, d.z0, a, 0);
          return [a, hx, hy] as const;
        })
      : depthMode === 1
        ? (() => {
            const a = Math.PI / 4;
            const [hx, hy] = rotXYOrtho(d.x0, d.y0, d.z0, a, 0);
            return [[a, hx, hy] as const];
          })()
        : [];
  const vSamples: Array<readonly [number, number, number]> =
    depthMode === 0
      ? ep.vSampleAnglesRad.map((b) => {
          const [vx, vy] = rotXYOrtho(d.x0, d.y0, d.z0, 0, b);
          return [b, vx, vy] as const;
        })
      : [];

  let zDenom = 0;
  for (const [a] of hSamples) zDenom += Math.sin(a) ** 2;
  for (const [b] of vSamples) zDenom += Math.sin(b) ** 2;

  const zHat = depthMode === 2 ? 0 : estZOrtho(d.x0, d.y0, 0, hSamples, vSamples);
  const zErr = Math.abs(zHat - d.z0);

  // Pure 2D artistic principal-axis keyframes P_H(α) and P_V(β)
  const rH = rotXYOrtho(d.x0, d.y0, d.z0, alpha, 0);
  const rV = rotXYOrtho(d.x0, d.y0, d.z0, 0, beta);
  const offH = artisticOffset(d, alpha, 'h', artScale);
  const offV = artisticOffset(d, beta, 'v', artScale);
  const pH: readonly [number, number] = [rH[0] + offH[0], rH[1] + offH[1]];
  const pV: readonly [number, number] = [rV[0] + offV[0], rV[1] + offV[1]];

  const axisHXY = projectWithOptionalPersp(pH[0], pH[1], rH[2], perspMix, camDist, zNear);
  const axisVXY = projectWithOptionalPersp(pV[0], pV[1], rV[2], perspMix, camDist, zNear);

  // Rigid carrier Φ(α, β) constructed ONLY from lifted depth zHat
  const phiAB = rotXYOrtho(d.x0, d.y0, zHat, alpha, beta);
  const phiA0 = rotXYOrtho(d.x0, d.y0, zHat, alpha, 0);
  const phi0B = rotXYOrtho(d.x0, d.y0, zHat, 0, beta);

  const deltaH: readonly [number, number] = [pH[0] - phiA0[0], pH[1] - phiA0[1]];
  const deltaV: readonly [number, number] = [pV[0] - phi0B[0], pV[1] - phi0B[1]];

  const fusedOrtho = evalSphereCarrierFusionF64(
    [phiAB[0], phiAB[1]],
    deltaH,
    deltaV,
    alpha,
    beta,
  );
  const carrierXY = projectWithOptionalPersp(
    fusedOrtho[0],
    fusedOrtho[1],
    phiAB[2],
    perspMix,
    camDist,
    zNear,
  );

  // Naive 2D additive blending: P₀ + (P_H(α) - P₀) + (P_V(β) - P₀)
  const naiveOrtho: readonly [number, number] = [
    d.x0 + (pH[0] - d.x0) + (pV[0] - d.x0),
    d.y0 + (pH[1] - d.y0) + (pV[1] - d.y0),
  ];
  const naiveXY = projectWithOptionalPersp(
    naiveOrtho[0],
    naiveOrtho[1],
    r0[2],
    perspMix,
    camDist,
    zNear,
  );

  // Lean Theorem 5.7 exact algebraic discrepancy: Δy = sin(β) * (sin(α)*x₀ + (1 - cos(α))*z₀)
  const formulaErrY = Math.sin(beta) * (Math.sin(alpha) * d.x0 + (1 - Math.cos(alpha)) * d.z0);
  const measuredErrY = r0[1] - (d.y0 + (rH[1] - d.y0) + (rV[1] - d.y0));
  const formulaMismatch = Math.abs(measuredErrY - formulaErrY);

  const carrierErr = Math.hypot(carrierXY[0] - trueXY[0], carrierXY[1] - trueXY[1]);
  const naiveErr = Math.hypot(naiveXY[0] - trueXY[0], naiveXY[1] - trueXY[1]);

  // Lean Theorem 5.5 principal-axis exact interpolation checks
  const fusedH0 = evalSphereCarrierFusionF64([phiA0[0], phiA0[1]], deltaH, [0, 0], alpha, 0);
  const fused0V = evalSphereCarrierFusionF64([phi0B[0], phi0B[1]], [0, 0], deltaV, 0, beta);
  const axisErrH = Math.hypot(fusedH0[0] - pH[0], fusedH0[1] - pH[1]);
  const axisErrV = Math.hypot(fused0V[0] - pV[0], fused0V[1] - pV[1]);

  // Lean Theorem 5.6 diagonal residual bound: ‖P - Φ‖² ≤ 2 (‖δH‖² + ‖δV‖²)
  const boundLhsSq = (fusedOrtho[0] - phiAB[0]) ** 2 + (fusedOrtho[1] - phiAB[1]) ** 2;
  const boundRhsSq = 2 * (deltaH[0] ** 2 + deltaH[1] ** 2 + deltaV[0] ** 2 + deltaV[1] ** 2);
  const boundOk = boundLhsSq <= boundRhsSq + 1e-6;
  const boundRatio = boundRhsSq > 1e-9 ? boundLhsSq / boundRhsSq : 0;

  return {
    trueXY,
    carrierXY,
    naiveXY,
    axisHXY,
    axisVXY,
    zHat,
    zErr,
    zDenom,
    isoErrSq,
    carrierErr,
    naiveErr,
    formulaErrY,
    formulaMismatch,
    axisErrH,
    axisErrV,
    boundLhsSq,
    boundRhsSq,
    boundOk,
    boundRatio,
  };
}

/** Run an exhaustive 121-point (11 × 11) (α, β) sweep proving accuracy across the whole hemisphere. */
export function runExact3DGridSweep(
  ep: Exact3DProofRigSpec,
  depthMode: 0 | 1 | 2 = 0,
  artisticDelta = 0,
  perspStrength = 0,
): Exact3DSweepReport {
  const yawDegs = [-75, -60, -45, -30, -15, 0, 15, 30, 45, 60, 75] as const;
  const pitchDegs = [-60, -48, -36, -24, -12, 0, 12, 24, 36, 48, 60] as const;
  const artScale = Math.max(0, Math.min(1000, artisticDelta)) / 1000;
  const perspMix = Math.max(0, Math.min(1000, perspStrength)) / 1000;
  const verts = Object.values(ep.vertices3D);

  const cells: Exact3DSweepCell[] = [];
  let worstCarrierErr = 0;
  let sumCarrierErr = 0;
  let worstNaiveErr = 0;
  let sumNaiveErr = 0;
  let worstFormulaMismatch = 0;
  let worstBoundRatio = 0;
  let allPassed = true;

  for (const pitchDeg of pitchDegs) {
    const beta = (pitchDeg * Math.PI) / 180;
    for (const yawDeg of yawDegs) {
      const alpha = (yawDeg * Math.PI) / 180;
      let cellCarrierMax = 0;
      let cellNaiveMax = 0;
      let cellMismatchMax = 0;
      let cellBoundOk = true;
      for (const d of verts) {
        const r = evaluateExact3DPoint(
          d,
          ep,
          alpha,
          beta,
          artScale,
          depthMode,
          perspMix,
          ep.camDist,
          ep.zNear,
        );
        if (r.carrierErr > cellCarrierMax) cellCarrierMax = r.carrierErr;
        if (r.naiveErr > cellNaiveMax) cellNaiveMax = r.naiveErr;
        if (r.formulaMismatch > cellMismatchMax) cellMismatchMax = r.formulaMismatch;
        if (r.boundRatio > worstBoundRatio) worstBoundRatio = r.boundRatio;
        if (!r.boundOk) cellBoundOk = false;
      }
      if (!cellBoundOk) allPassed = false;
      if (depthMode !== 2 && artScale === 0 && perspMix === 0 && cellCarrierMax > 1e-6) {
        allPassed = false;
      }
      worstCarrierErr = Math.max(worstCarrierErr, cellCarrierMax);
      sumCarrierErr += cellCarrierMax;
      worstNaiveErr = Math.max(worstNaiveErr, cellNaiveMax);
      sumNaiveErr += cellNaiveMax;
      worstFormulaMismatch = Math.max(worstFormulaMismatch, cellMismatchMax);
      cells.push({
        yawDeg,
        pitchDeg,
        carrierMaxErr: cellCarrierMax,
        naiveMaxErr: cellNaiveMax,
        formulaMismatch: cellMismatchMax,
        boundOk: cellBoundOk,
      });
    }
  }

  const n = Math.max(1, cells.length);
  return {
    yawDegs,
    pitchDegs,
    cells,
    worstCarrierErr,
    meanCarrierErr: sumCarrierErr / n,
    worstNaiveErr,
    meanNaiveErr: sumNaiveErr / n,
    worstFormulaMismatch,
    worstBoundRatio,
    allPassed,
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
    } else if (isSphere && (fs.targetTimeline === 18 || fs.targetTimeline === 21)) {
      const vowel = resolveOrthogonalVowelCoords(pv[7] ?? 0, animTick / 60);
      liveF = fs.targetTimeline === 18 ? vowel.jawTick : vowel.lipTick;
      liveW = pv[8] ?? fs.weight;
      extraTag = pv[7] === 0 ? ` [自动:${vowel.name}]` : ` [${vowel.name}]`;
    } else if (isSphere && (fs.targetTimeline === 16 || fs.targetTimeline === 23 || fs.targetTimeline === 25)) {
      const ec = resolveOrthogonalExprCoords(pv[4] ?? 0, pv[9] ?? 0, pv[10] ?? 0, pv[11] ?? 0, 0);
      liveF = fs.targetTimeline === 16 ? ec.browTick : fs.targetTimeline === 23 ? ec.blinkTick : ec.smileTick;
      liveW = fs.weight;
    } else if (!isSphere && pv[1] !== undefined) {
      liveF = pv[1];
      liveW = pv[4] ?? pv[3] ?? fs.weight;
    }
    const selDrivers = driversOf.get(fs.id) ?? [];
    const upstreamTag = selDrivers
      .map((did) => {
        const dm = matterById.get(did);
        if (!dm) return '';
        return dm.kind === 'sphereRig'
          ? `SphereRig #${did}`
          : dm.kind === 'actionTimeline'
            ? `${dm.name} #${did}`
            : `${dm.kind} #${did}`;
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
