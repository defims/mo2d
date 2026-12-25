// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * mo2d v9.1 Five Flagship High-Density Showcases + Unified Asset Registry.
 *
 * Replaces the earlier 8 shallow hardcoded showcases with 5 high-density, multi-system
 * flagship illustrations authored via `IllustrationBuilder` (100% `StrictFaceClosed`,
 * zero-gap shared edges, bilateral harmonic diffusion, semantic depth/lighting roles) and
 * evaluated through the single declarative `evaluateDeclarativeStage` pipeline alongside all
 * 8 normative RFC-003 `@std/*` starters.
 */

import {
  validateEncapsulatedAsset,
  type EncapsulatedAsset,
  type PortSpec,
} from './cocreate_caps.ts';
import {
  type EdgeId,
  type FaceId,
  type PortId,
  type Scalar,
  type VertexId,
} from './curve_complex.ts';
import {
  IllustrationBuilder,
  mixRgba,
  rgba,
  tintColor,
  type AnimeEyePalette,
} from './illustration_kit.ts';
import {
  oneHotSimplex,
  TICKS_PER_SECOND,
  type Matter,
  type WarpEdge,
} from './matter_lens.ts';
import { type SceneNode } from './scene_tree.ts';
import {
  evaluateWorldWithPorts,
  materializeStarterWorld,
  STD_STARTER_IDS,
  STD_STARTER_META,
  upgradeMaterializedWorldV2,
  type StdStarterId,
} from './std_library.ts';
import {
  type DeclarativeRigSpec,
  type Exact3DFaceMeta,
  type Exact3DLandmarkSpec,
  type Exact3DVertexDatum,
  type StageActionSpec,
  type UnifiedAssetDescriptor,
} from './unified_stage.ts';
import {
  createEmptyWorldV9,
  syncEpochsFromComplex,
  validateWorldWellFormed,
  type WorldStateV9,
} from './world_machine.ts';

// ---------------------------------------------------------------------------
// 1. Flagship Showcase Identifiers & Helpers
// ---------------------------------------------------------------------------

export const SHOWCASE_IDS = [
  'showcase/crimson_gallery',
  'showcase/sphere_doll',
  'showcase/multiverse_dance',
  'showcase/aegis_cocreate',
  'showcase/harmonic_wings',
  'showcase/exact_3d_proof',
] as const;

export type ShowcaseId = (typeof SHOWCASE_IDS)[number];

export type StageAssetId = ShowcaseId | StdStarterId;

export function isShowcaseId(id: string): id is ShowcaseId {
  return (SHOWCASE_IDS as readonly string[]).includes(id);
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

function finalizeFlagshipWorld(
  assetId: ShowcaseId,
  b: IllustrationBuilder,
  scene: SceneNode,
  publicPorts: readonly PortSpec[],
  defaultPortValues: Readonly<Record<PortId, Scalar>>,
  matters: readonly Matter[] = [],
  warpEdges: readonly WarpEdge[] = [],
  warpRank: Readonly<Record<number, number>> = {},
  humanProtected: readonly VertexId[] = [],
): WorldStateV9 {
  const complex = b.buildComplex();
  const numericAssetId = 200 + Math.max(0, SHOWCASE_IDS.indexOf(assetId));
  const asset: EncapsulatedAsset = {
    assetId: numericAssetId,
    name: assetId,
    privateComplex: complex,
    privateMatters: [...matters],
    publicPorts,
    portValues: { ...defaultPortValues },
  };
  validateEncapsulatedAsset(asset);

  const boundScene: SceneNode = { ...scene, assetRef: numericAssetId };
  const world = syncEpochsFromComplex({
    ...createEmptyWorldV9(),
    complex,
    scene: boundScene,
    matters,
    warpEdges,
    warpRank,
    publicPorts,
    portValues: { ...defaultPortValues },
    assets: [asset],
    humanProtected,
  });
  validateWorldWellFormed(world);
  return world;
}

// ---------------------------------------------------------------------------
// 2. Flagship 01: 绯夜画廊 — 高密笔触人物 + 2D 实时光追 & 2.5D 立体打光
// ---------------------------------------------------------------------------

function buildCrimsonGallery(): { world: WorldStateV9; rigSpec: DeclarativeRigSpec } {
  const b = new IllustrationBuilder();

  // --- Layer 0: Atmospheric Night Gallery Backdrop & Rain Glass ---
  const backdrop = b.addOrganicLoop(
    [
      { x: -1340, y: -1020, rho: -100, cL: rgba('#141c31') },
      { x: 0, y: -1020, rho: -100, cL: rgba('#1e2948') },
      { x: 1340, y: -1020, rho: -100, cL: rgba('#101729') },
      { x: 1340, y: 1020, rho: -100, cL: rgba('#0d1221') },
      { x: 0, y: 1020, rho: -100, cL: rgba('#182038') },
      { x: -1340, y: 1020, rho: -100, cL: rgba('#0e1424') },
    ],
    { kind: 'diffusionHarmonic' },
    { group: 'env.backdrop', depthZ: -1.0, tension: 0.04 },
  ).faceId;

  // Distant luminous gallery window arch
  const archWindow = b.addOrganicLoop(
    [
      { x: -490, y: 660, rho: -120, cL: rgba('#1c2a4d') },
      { x: -490, y: -380, rho: -120, cL: rgba('#2b4070') },
      { x: -320, y: -760, rho: -120, cL: rgba('#3f5b96') },
      { x: 0, y: -880, rho: -120, cL: rgba('#5876b8') },
      { x: 320, y: -760, rho: -120, cL: rgba('#3b558c') },
      { x: 490, y: -380, rho: -120, cL: rgba('#273b66') },
      { x: 490, y: 660, rho: -120, cL: rgba('#162240') },
    ],
    { kind: 'diffusionHarmonic' },
    { group: 'env.window', depthZ: -0.9, tension: 0.16 },
  ).faceId;

  // Subtle diagonal rain streak reflections inside the distant window
  const rainStreaks: EdgeId[] = [];
  for (let i = 0; i < 6; i++) {
    const rx = -340 + i * 135;
    const ry = -620 + (i % 3) * 160;
    rainStreaks.push(
      ...b.addTaperedStroke(
        [
          { x: rx, y: ry, rho: -180, c: rgba('#93c5fd', 0.25) },
          { x: rx - 48, y: ry + 210, rho: -210, c: rgba('#38bdf8', 0.08) },
        ],
        { group: 'env.rain', depthZ: -0.88 },
      ),
    );
  }

  // --- Layer 1: Architectural Fluted Columns & Canopy (Automatic `occluder` LightRole!) ---
  const pillarL = b.addArchitecturalPillar(
    {
      cx: -860,
      yTop: -940,
      yBot: 960,
      halfW: 112,
      litColor: rgba('#344668'),
      shadeColor: rgba('#1c2740'),
      trimColor: rgba('#647da8', 0.65),
    },
    { group: 'env.pillarL', depthZ: -0.6, lightRole: 'occluder' },
  );
  const pillarR = b.addArchitecturalPillar(
    {
      cx: 860,
      yTop: -940,
      yBot: 960,
      halfW: 112,
      litColor: rgba('#243352'),
      shadeColor: rgba('#141c30'),
      trimColor: rgba('#4e6591', 0.6),
    },
    { group: 'env.pillarR', depthZ: -0.6, lightRole: 'occluder' },
  );
  const canopy = b.addOrganicLoop(
    [
      { x: -1020, y: -960, rho: -90, cL: rgba('#263554') },
      { x: 1020, y: -960, rho: -90, cL: rgba('#192338') },
      { x: 960, y: -790, rho: -90, cL: rgba('#1d2a45') },
      { x: -960, y: -790, rho: -90, cL: rgba('#2e4066') },
    ],
    { kind: 'diffusionHarmonic' },
    { group: 'env.canopy', depthZ: -0.58, lightRole: 'occluder', tension: 0.04 },
  ).faceId;

  // Vertical Cyan Neon Architectural Tube (Automatic `emissive` edge!)
  const neonTube = b.addTaperedStroke(
    [
      { x: 730, y: -720, rho: 110, c: rgba('#67e8f9') },
      { x: 730, y: 0, rho: 125, c: rgba('#22d3ee') },
      { x: 730, y: 690, rho: 95, c: rgba('#06b6d4') },
    ],
    { group: 'env.neon', depthZ: -0.55, emissive: true },
  );

  // --- Layer 2: Character Back Hair Silhouette & Layered Side Locks ---
  const backHair = b.addOrganicLoop(
    [
      { x: 0, y: -820, rho: -60, cL: rgba('#4a3c7a') },
      { x: 340, y: -720, rho: -20, cL: rgba('#382b63') },
      { x: 540, y: -320, rho: 30, cL: rgba('#271e4a') },
      { x: 610, y: 240, rho: 50, cL: rgba('#1d173b') },
      { x: 560, y: 760, rho: -40, cL: rgba('#15112e') },
      { x: 240, y: 840, rho: -80, cL: rgba('#231b45') },
      { x: 0, y: 810, rho: -80, cL: rgba('#2a2152') },
      { x: -240, y: 840, rho: -80, cL: rgba('#231b45') },
      { x: -560, y: 760, rho: -40, cL: rgba('#191536') },
      { x: -610, y: 240, rho: 50, cL: rgba('#2a2254') },
      { x: -540, y: -320, rho: 30, cL: rgba('#3e3270') },
      { x: -340, y: -720, rho: -20, cL: rgba('#52448a') },
    ],
    { kind: 'diffusionHarmonic' },
    { group: 'char.hair.back', depthZ: -0.25, lightRole: 'receiver25D', tension: 0.22 },
  ).faceId;

  const sideLockL1 = b.addHairLock(
    {
      rootL: [-430, -340],
      rootR: [-310, -290],
      midL: [-520, 120],
      midR: [-365, 160],
      tip: [-455, 670],
      colorRoot: rgba('#564794'),
      colorMid: rgba('#362c66'),
      colorTip: rgba('#231c47'),
    },
    { group: 'char.hair.sway', depthZ: 0.15, lightRole: 'receiver25D' },
  );
  const sideLockR1 = b.addHairLock(
    {
      rootL: [310, -290],
      rootR: [430, -340],
      midL: [365, 160],
      midR: [520, 120],
      tip: [455, 670],
      colorRoot: rgba('#423578'),
      colorMid: rgba('#292052'),
      colorTip: rgba('#181336'),
    },
    { group: 'char.hair.sway', depthZ: 0.15, lightRole: 'receiver25D' },
  );

  // --- Layer 3: Ceremonial High-Collar Coat (EXACT Shared Center Lapel Seam!) ---
  const coat = b.addSharedSplitRegion(
    [
      { x: 0, y: 460, rho: 20, cL: rgba('#334469'), cR: rgba('#1f2c4a'), softness: 3.0 },
      { x: -12, y: 690, rho: 35, cL: rgba('#2c3c5e'), cR: rgba('#18233d'), softness: 3.0 },
      { x: 0, y: 980, rho: 25, cL: rgba('#212e4a'), cR: rgba('#121a30'), softness: 3.0 },
    ],
    [
      { x: -530, y: 980, rho: 35, cL: rgba('#243454') },
      { x: -610, y: 640, rho: 50, cL: rgba('#475f91') },
      { x: -390, y: 455, rho: 25, cL: rgba('#5873ab') },
      { x: -185, y: 375, rho: 15, cL: rgba('#4c6599') },
    ],
    [
      { x: 185, y: 375, rho: 15, cL: rgba('#2b3b5e') },
      { x: 390, y: 455, rho: 25, cL: rgba('#31446b') },
      { x: 610, y: 640, rho: 50, cL: rgba('#202e4d') },
      { x: 530, y: 980, rho: 35, cL: rgba('#131c33') },
    ],
    {
      groupLeft: 'char.coat',
      groupRight: 'char.coat',
      depthZ: 0.05,
      lightRole: 'receiver25D',
    },
  );

  // Crimson inner silk scarf & golden embroidery trim strokes
  const innerScarf = b.addOrganicLoop(
    [
      { x: -155, y: 390, rho: -40, cL: rgba('#be123c') },
      { x: 0, y: 465, rho: -30, cL: rgba('#e11d48') },
      { x: 155, y: 390, rho: -40, cL: rgba('#881337') },
      { x: 92, y: 620, rho: -50, cL: rgba('#9f1239') },
      { x: 0, y: 685, rho: -40, cL: rgba('#f43f5e') },
      { x: -92, y: 620, rho: -50, cL: rgba('#be123c') },
    ],
    { kind: 'diffusionHarmonic' },
    { group: 'char.coat', depthZ: 0.08, lightRole: 'receiver25D' },
  ).faceId;

  const goldTrim = [
    ...b.addTaperedStroke(
      [
        { x: -192, y: 382, rho: 90, c: rgba('#fde68a') },
        { x: -95, y: 470, rho: 125, c: rgba('#fbbf24') },
        { x: 0, y: 506, rho: 145, c: rgba('#fef08a') },
        { x: 95, y: 470, rho: 120, c: rgba('#f59e0b') },
        { x: 192, y: 382, rho: 85, c: rgba('#d97706') },
      ],
      { group: 'char.coat', depthZ: 0.1 },
    ),
    ...b.addTaperedStroke(
      [
        { x: -410, y: 470, rho: 70, c: rgba('#fcd34d') },
        { x: -540, y: 660, rho: 40, c: rgba('#d97706') },
      ],
      { group: 'char.coat', depthZ: 0.1 },
    ),
    ...b.addTaperedStroke(
      [
        { x: 410, y: 470, rho: 60, c: rgba('#d97706') },
        { x: 540, y: 660, rho: 35, c: rgba('#92400e') },
      ],
      { group: 'char.coat', depthZ: 0.1 },
    ),
  ];

  // --- Layer 4: Neck + Chin Cast Shadow + Ears ---
  const neck = b.addOrganicLoop(
    [
      { x: -118, y: 210, rho: -80, cL: rgba('#e8aa9c') },
      { x: 118, y: 210, rho: -80, cL: rgba('#c78379') },
      { x: 145, y: 430, rho: -70, cL: rgba('#d99b8e') },
      { x: 0, y: 485, rho: -70, cL: rgba('#fad4c5') },
      { x: -145, y: 430, rho: -70, cL: rgba('#ffe0d4') },
    ],
    { kind: 'diffusionHarmonic' },
    { group: 'char.neck', depthZ: 0.12, lightRole: 'receiver25D' },
  ).faceId;

  const neckShadow = b.addOrganicLoop(
    [
      { x: -112, y: 215, rho: -120, cL: rgba('#9f5a5c', 0.56) },
      { x: 112, y: 215, rho: -120, cL: rgba('#783a42', 0.65) },
      { x: 95, y: 332, rho: -120, cL: rgba('#9f5a5c', 0.22) },
      { x: 0, y: 358, rho: -120, cL: rgba('#b06568', 0.35) },
      { x: -95, y: 325, rho: -120, cL: rgba('#c47c7c', 0.16) },
    ],
    { kind: 'diffusionHarmonic' },
    { group: 'char.neck', depthZ: 0.14 },
  ).faceId;

  const earL = b.addSmoothOval(
    -352,
    18,
    54,
    88,
    { top: rgba('#ffe8de'), right: rgba('#f0b6a6'), bot: rgba('#d99689'), left: rgba('#ffdcd0') },
    { kind: 'diffusionHarmonic' },
    { group: 'char.head', depthZ: 0.18, lightRole: 'receiver25D' },
  );
  const earR = b.addSmoothOval(
    352,
    18,
    54,
    88,
    { top: rgba('#e8b2a2'), right: rgba('#c78579'), bot: rgba('#ad6d66'), left: rgba('#d99a8c') },
    { kind: 'diffusionHarmonic' },
    { group: 'char.head', depthZ: 0.18, lightRole: 'receiver25D' },
  );

  // --- Layer 5: High-Density Shared-Edge Bilateral Face Contour (Lit L / Shaded R!) ---
  const face = b.addSharedSplitRegion(
    [
      { x: 0, y: -510, rho: -110, cL: rgba('#fff1eb'), cR: rgba('#f5cfc2'), softness: 3.4 },
      { x: 12, y: -180, rho: -140, cL: rgba('#ffe8df'), cR: rgba('#ebc0b2'), softness: 3.6 },
      { x: 16, y: 78, rho: -150, cL: rgba('#ffdfd3'), cR: rgba('#e0ae9f'), softness: 3.6 },
      { x: 0, y: 306, rho: -80, cL: rgba('#f7c6b7'), cR: rgba('#d49589'), softness: 3.0 },
    ],
    [
      { x: -165, y: 248, rho: -50, cL: rgba('#fad1c3') },
      { x: -315, y: 108, rho: -20, cL: rgba('#ffe4da') },
      { x: -348, y: -158, rho: -30, cL: rgba('#fff0ea') },
      { x: -240, y: -425, rho: -60, cL: rgba('#fff5f0') },
    ],
    [
      { x: 240, y: -425, rho: -60, cL: rgba('#ebbfb0') },
      { x: 348, y: -158, rho: -30, cL: rgba('#dea99b') },
      { x: 315, y: 108, rho: -20, cL: rgba('#cf9386') },
      { x: 165, y: 248, rho: -50, cL: rgba('#c48378') },
    ],
    {
      groupLeft: 'char.face',
      groupRight: 'char.face',
      depthZ: 0.35,
      lightRole: 'receiver25D',
    },
  );

  // Soft cheek blushes (multiply harmonic diffusion)
  const blushL = b.addSmoothOval(
    -178,
    78,
    72,
    38,
    { top: rgba('#f472b6', 0.22), right: rgba('#fb7185', 0.28), bot: rgba('#fda4af', 0.16), left: rgba('#f472b6', 0.14) },
    { kind: 'diffusionHarmonic' },
    { group: 'char.face', depthZ: 0.38 },
  );
  const blushR = b.addSmoothOval(
    178,
    78,
    72,
    38,
    { top: rgba('#e11d48', 0.18), right: rgba('#be123c', 0.14), bot: rgba('#fb7185', 0.16), left: rgba('#fb7185', 0.26) },
    { kind: 'diffusionHarmonic' },
    { group: 'char.face', depthZ: 0.38 },
  );

  // Delicate nose ridge + shadow + sculpted two-tone lips
  const noseStroke = b.addTaperedStroke(
    [
      { x: 6, y: -10, rho: -175, c: rgba('#d49085') },
      { x: 14, y: 58, rho: -135, c: rgba('#b87068') },
      { x: -6, y: 76, rho: -185, c: rgba('#e2a59a') },
    ],
    { group: 'char.face', depthZ: 0.44 },
  );

  const upperLip = b.addOrganicLoop(
    [
      { x: -68, y: 174, rho: -180, cL: rgba('#c9686f') },
      { x: -24, y: 158, rho: -170, cL: rgba('#df7b82') },
      { x: 0, y: 165, rho: -170, cL: rgba('#c45e67') },
      { x: 24, y: 158, rho: -170, cL: rgba('#d46c74') },
      { x: 68, y: 174, rho: -180, cL: rgba('#b5555e') },
      { x: 0, y: 184, rho: -175, cL: rgba('#a34852') },
    ],
    { kind: 'diffusionHarmonic' },
    { group: 'char.face', depthZ: 0.45 },
  ).faceId;

  const lowerLip = b.addOrganicLoop(
    [
      { x: -54, y: 182, rho: -180, cL: rgba('#f0999d') },
      { x: 54, y: 182, rho: -180, cL: rgba('#d97d84') },
      { x: 26, y: 212, rho: -170, cL: rgba('#f5a6aa') },
      { x: -26, y: 212, rho: -170, cL: rgba('#fcbec0') },
    ],
    { kind: 'diffusionHarmonic' },
    { group: 'char.face', depthZ: 0.45 },
  ).faceId;

  // --- Layer 6: Dual Studio-Grade Clipped Anime Eye Rigs ---
  const eyePalette: AnimeEyePalette = {
    scleraTop: rgba('#dbe4f3'),
    scleraBot: rgba('#ffffff'),
    irisTop: rgba('#1e2959'),
    irisMid: rgba('#4361b8'),
    irisBot: rgba('#fbbf24'),
    pupil: rgba('#141833'),
    lash: rgba('#1a142d'),
    lashTip: rgba('#3b2c63'),
    brow: rgba('#372b5c'),
    crease: rgba('#b87e7a', 0.72),
  };
  const eyeL = b.addAnimeEyeRig({
    side: 'L',
    cx: -146,
    cy: -48,
    scale: 0.94,
    palette: eyePalette,
    scleraGroup: 'char.eye',
    irisGroup: 'char.eye',
    browGroup: 'char.eye',
    depthZ: 0.5,
  });
  const eyeR = b.addAnimeEyeRig({
    side: 'R',
    cx: 146,
    cy: -48,
    scale: 0.94,
    palette: eyePalette,
    scleraGroup: 'char.eye',
    irisGroup: 'char.eye',
    browGroup: 'char.eye',
    depthZ: 0.5,
  });

  // --- Layer 7: Multi-Layer Foreground Bangs + Specular Hair Halo + Hairpin ---
  const bangsShadow = b.addOrganicLoop(
    [
      { x: -325, y: -335, rho: -150, cL: rgba('#69456b', 0.34) },
      { x: 325, y: -335, rho: -150, cL: rgba('#523257', 0.38) },
      { x: 240, y: -125, rho: -150, cL: rgba('#69456b', 0.14) },
      { x: 0, y: -95, rho: -150, cL: rgba('#69456b', 0.24) },
      { x: -240, y: -125, rho: -150, cL: rgba('#69456b', 0.14) },
    ],
    { kind: 'diffusionHarmonic' },
    { group: 'char.hair.bangs', depthZ: 0.62 },
  ).faceId;

  const bangLocks: FaceId[] = [
    b.addHairLock(
      {
        rootL: [-385, -430],
        rootR: [-225, -490],
        midL: [-405, -135],
        midR: [-250, -165],
        tip: [-335, 175],
        colorRoot: rgba('#6554ad'),
        colorMid: rgba('#443680'),
        colorTip: rgba('#271e52'),
      },
      { group: 'char.hair.bangs', depthZ: 0.72, lightRole: 'receiver25D' },
    ),
    b.addHairLock(
      {
        rootL: [-260, -525],
        rootR: [-80, -560],
        midL: [-230, -260],
        midR: [-105, -245],
        tip: [-175, -60],
        colorRoot: rgba('#7361bf'),
        colorMid: rgba('#4d3e8f'),
        colorTip: rgba('#322666'),
      },
      { group: 'char.hair.bangs', depthZ: 0.74, lightRole: 'receiver25D' },
    ),
    b.addHairLock(
      {
        rootL: [-110, -575],
        rootR: [110, -575],
        midL: [-76, -295],
        midR: [84, -285],
        tip: [12, -32],
        colorRoot: rgba('#7e6bcc'),
        colorMid: rgba('#524296'),
        colorTip: rgba('#312563'),
      },
      { group: 'char.hair.bangs', depthZ: 0.78, lightRole: 'receiver25D' },
    ),
    b.addHairLock(
      {
        rootL: [85, -555],
        rootR: [265, -515],
        midL: [108, -245],
        midR: [236, -265],
        tip: [178, -68],
        colorRoot: rgba('#6554ad'),
        colorMid: rgba('#3f3178'),
        colorTip: rgba('#251c4d'),
      },
      { group: 'char.hair.bangs', depthZ: 0.74, lightRole: 'receiver25D' },
    ),
    b.addHairLock(
      {
        rootL: [225, -490],
        rootR: [385, -430],
        midL: [250, -165],
        midR: [405, -135],
        tip: [335, 175],
        colorRoot: rgba('#514291'),
        colorMid: rgba('#30255e'),
        colorTip: rgba('#1b143b'),
      },
      { group: 'char.hair.bangs', depthZ: 0.72, lightRole: 'receiver25D' },
    ),
  ];

  // Luminous arched anime hair highlight ribbons (`screen` blend)
  const hairHighlights = [
    ...b.addTaperedStroke(
      [
        { x: -245, y: -335, rho: -80, c: rgba('#c4b5fd', 0.2) },
        { x: -135, y: -395, rho: 115, c: rgba('#ede9fe', 0.85) },
        { x: -20, y: -415, rho: 85, c: rgba('#ddd6fe', 0.7) },
      ],
      { group: 'char.hair.bangs', depthZ: 0.8 },
    ),
    ...b.addTaperedStroke(
      [
        { x: 55, y: -408, rho: 80, c: rgba('#ddd6fe', 0.65) },
        { x: 175, y: -378, rho: 105, c: rgba('#c4b5fd', 0.78) },
        { x: 255, y: -322, rho: -80, c: rgba('#a78bfa', 0.18) },
      ],
      { group: 'char.hair.bangs', depthZ: 0.8 },
    ),
  ];

  // Golden crescent hairpin
  const hairpin = b.addTaperedStroke(
    [
      { x: 230, y: -355, rho: 120, c: rgba('#fef08a') },
      { x: 295, y: -325, rho: 145, c: rgba('#fbbf24') },
      { x: 350, y: -275, rho: 90, c: rgba('#f59e0b') },
    ],
    { group: 'char.hair.bangs', depthZ: 0.82 },
  );

  // Whitepaper v9.1 §2.5: `.heteromorphic` step-hidden fracture/crest stroke.
  // Exists from Frame 0 (`topoEpoch` stays 0 forever); hidden on [0, 500) and snaps visible at t_k = 500.
  const fractureStrokes = [
    ...b.addTaperedStroke(
      [
        { x: -115, y: 495, rho: 42, c: rgba('#fda4af', 0.92) },
        { x: -32, y: 556, rho: 62, c: rgba('#fef08a', 0.96) },
        { x: 0, y: 632, rho: 78, c: rgba('#fb7185', 0.98) },
        { x: 36, y: 562, rho: 60, c: rgba('#fef08a', 0.95) },
        { x: 115, y: 500, rho: 42, c: rgba('#f43f5e', 0.9) },
      ],
      { group: 'char.fracture.step', depthZ: 0.16, emissive: true },
    ),
    ...b.addTaperedStroke(
      [
        { x: 0, y: 632, rho: 58, c: rgba('#fde047', 0.95) },
        { x: -18, y: 745, rho: 46, c: rgba('#fb7185', 0.92) },
        { x: 14, y: 865, rho: 34, c: rgba('#f43f5e', 0.85) },
      ],
      { group: 'char.fracture.step', depthZ: 0.16, emissive: true },
    ),
  ];
  const fractureNode = b.edgeNode(fractureStrokes, { blend: 'screen', opacity: 920 });
  const hiddenFractureNode = { ...fractureNode, visible: false };

  // Build SceneTree in clean back-to-front visual hierarchy
  const scene = b.groupNode([
    b.faceNode([backdrop, archWindow]),
    b.edgeNode(rainStreaks, { blend: 'screen', opacity: 620 }),
    b.faceNode([pillarL.bodyFace, pillarR.bodyFace, canopy]),
    b.edgeNode([...pillarL.trimEdges, ...pillarR.trimEdges]),
    b.edgeNode(neonTube, { blend: 'add', opacity: 960 }),
    b.faceNode([backHair, sideLockL1, sideLockR1]),
    b.faceNode([coat.faceLeft, coat.faceRight, innerScarf]),
    b.edgeNode(goldTrim),
    hiddenFractureNode,
    b.faceNode([neck]),
    b.faceNode([neckShadow], { blend: 'multiply', opacity: 780 }),
    b.faceNode([earL, earR, face.faceLeft, face.faceRight]),
    b.faceNode([blushL, blushR], { blend: 'multiply', opacity: 720 }),
    b.faceNode([upperLip, lowerLip]),
    b.edgeNode(noseStroke),
    eyeL.node,
    eyeR.node,
    b.faceNode([bangsShadow], { blend: 'multiply', opacity: 700 }),
    b.faceNode(bangLocks),
    b.edgeNode(hairHighlights, { blend: 'screen', opacity: 820 }),
    b.edgeNode(hairpin),
  ]);

  const publicPorts: PortSpec[] = [
    portCont(1, 'light.key_x', -900, 900),
    portCont(2, 'light.key_y', -780, 620),
    portCont(3, 'light.rim_x', -900, 900),
    portCont(4, 'light.rim_y', -780, 620),
    portFin(5, 'scene.mood', 3),
    portCont(6, 'stroke.rho', -140, 200),
    portCont(7, 'diffusion.softness', 150, 1000),
    portCont(8, 'tear.gap', 0, 1000),
    portCont(9, 'topo.reveal_tick', 0, 1000),
  ];

  const defaultPorts: Record<PortId, Scalar> = {
    1: -560,
    2: -430,
    3: 610,
    4: -170,
    5: 0,
    6: 35,
    7: 620,
    8: 0,
    9: 240,
  };

  const revealTimeline: Matter = {
    kind: 'actionTimeline',
    id: 50,
    name: 'Crimson_TopoReveal',
    isMainDefault: true,
    parentOrigin: null,
    cursorTick: 240,
    durationTicks: 1000,
    looping: false,
    topoEpoch: 0,
    tracks: [
      {
        target: { kind: 'sceneVisible', nodeId: hiddenFractureNode.id },
        domain: 'heteromorphic',
        keys: [
          { tick: 0, value: { kind: 'bool', value: false }, easing: { kind: 'step' } },
          { tick: 500, value: { kind: 'bool', value: true }, easing: { kind: 'step' } },
        ],
      },
    ],
  };

  const world = finalizeFlagshipWorld(
    'showcase/crimson_gallery',
    b,
    scene,
    publicPorts,
    defaultPorts,
    [revealTimeline],
    [],
    { 50: 0 },
  );

  const rigSpec: DeclarativeRigSpec = {
    tags: b.buildTags(),
    lighting2D: {
      keyXPort: 1,
      keyYPort: 2,
      rimXPort: 3,
      rimYPort: 4,
      moodPort: 5,
      rhoPort: 6,
      softnessPort: 7,
      celTerminator: 0.44,
      rimStrength: 0.92,
      giBounceStrength: 0.42,
      breathGroups: ['char.coat', 'char.neck', 'char.face', 'char.head', 'char.eye', 'char.hair.bangs', 'char.hair.back'],
      swayGroups: ['char.hair.sway', 'char.hair.back'],
      tear: {
        tearPort: 8,
        revealTickPort: 9,
        revealThresholdTick: 500,
        leftFaceId: coat.faceLeft,
        rightFaceId: coat.faceRight,
        seamVertexIds: coat.seamVertexIds,
        seamEdgeIds: coat.seamEdgeIds,
        revealNodeId: hiddenFractureNode.id,
        revealTimelineId: 50,
      },
      moods: [
        {
          // 0: 雨夜绯廊
          keyColor: [1.0, 0.72, 0.36],
          rimColor: [0.16, 0.86, 0.98],
          ambient: [0.22, 0.25, 0.35],
          gradeKind: 'neutral',
        },
        {
          // 1: 琥珀剧场
          keyColor: [1.0, 0.76, 0.38],
          rimColor: [0.98, 0.42, 0.58],
          ambient: [0.28, 0.22, 0.24],
          gradeKind: 'warmSunset',
        },
        {
          // 2: 冷月青墨
          keyColor: [0.76, 0.9, 1.0],
          rimColor: [0.46, 0.68, 1.0],
          ambient: [0.2, 0.26, 0.36],
          gradeKind: 'coolInk',
        },
      ],
    },
  };

  return { world, rigSpec };
}

// ---------------------------------------------------------------------------
// 3. Flagship 02: 穹顶人偶 — 180° 球面双帧选择器转头 + Stage3D 景深视差
// ---------------------------------------------------------------------------

function buildSphereDoll(): { world: WorldStateV9; rigSpec: DeclarativeRigSpec } {
  const b = new IllustrationBuilder();

  // --- Depth -0.82: Flowing Multi-Lock Twin Tails (PhysicsStep Spring Inertia) ---
  // Shoulder-stabilized organic loops keep root tangents tucked cleanly inside tieL/tieR at all 360° angles.
  const tailLMain = b.addOrganicLoop(
    [
      { x: -416, y: -350, rho: -70, cL: rgba('#f472b6') },
      { x: -385, y: -270, rho: -65, cL: rgba('#db2777') },
      { x: -495, y: 210, rho: -55, cL: rgba('#be185d') },
      { x: -640, y: 880, rho: -220, cL: rgba('#831843') },
      { x: -765, y: 130, rho: -40, cL: rgba('#db2777') },
      { x: -468, y: -265, rho: -65, cL: rgba('#f472b6') },
    ],
    { kind: 'diffusionHarmonic' },
    { group: 'doll.tailL', depthZ: -0.82, tension: 0.14 },
  ).faceId;
  const tailLSub = b.addOrganicLoop(
    [
      { x: -424, y: -340, rho: -70, cL: rgba('#fbcfe8') },
      { x: -402, y: -245, rho: -65, cL: rgba('#ec4899') },
      { x: -655, y: 320, rho: -55, cL: rgba('#db2777') },
      { x: -770, y: 760, rho: -220, cL: rgba('#9d174d') },
      { x: -845, y: 240, rho: -40, cL: rgba('#ec4899') },
      { x: -485, y: -240, rho: -65, cL: rgba('#fbcfe8') },
    ],
    { kind: 'diffusionHarmonic' },
    { group: 'doll.tailL', depthZ: -0.85, tension: 0.14 },
  ).faceId;
  const tailRMain = b.addOrganicLoop(
    [
      { x: 416, y: -350, rho: -70, cL: rgba('#ec4899') },
      { x: 468, y: -265, rho: -65, cL: rgba('#db2777') },
      { x: 765, y: 130, rho: -40, cL: rgba('#be185d') },
      { x: 640, y: 880, rho: -220, cL: rgba('#500724') },
      { x: 495, y: 210, rho: -55, cL: rgba('#9d174d') },
      { x: 385, y: -270, rho: -65, cL: rgba('#db2777') },
    ],
    { kind: 'diffusionHarmonic' },
    { group: 'doll.tailR', depthZ: -0.82, tension: 0.14 },
  ).faceId;
  const tailRSub = b.addOrganicLoop(
    [
      { x: 424, y: -340, rho: -70, cL: rgba('#f472b6') },
      { x: 485, y: -240, rho: -65, cL: rgba('#ec4899') },
      { x: 845, y: 240, rho: -40, cL: rgba('#db2777') },
      { x: 770, y: 760, rho: -220, cL: rgba('#831843') },
      { x: 655, y: 320, rho: -55, cL: rgba('#be185d') },
      { x: 402, y: -245, rho: -65, cL: rgba('#ec4899') },
    ],
    { kind: 'diffusionHarmonic' },
    { group: 'doll.tailR', depthZ: -0.85, tension: 0.14 },
  ).faceId;

  // Twin-tail ribbon ties
  const tieL = b.addSmoothOval(
    -420,
    -355,
    68,
    52,
    { top: rgba('#7dd3fc'), right: rgba('#38bdf8'), bot: rgba('#0284c7'), left: rgba('#bae6fd') },
    { kind: 'diffusionHarmonic' },
    { group: 'doll.tailL', depthZ: -0.58, rotRad: -0.4 },
  );
  const tieR = b.addSmoothOval(
    420,
    -355,
    68,
    52,
    { top: rgba('#7dd3fc'), right: rgba('#0284c7'), bot: rgba('#0369a1'), left: rgba('#38bdf8') },
    { kind: 'diffusionHarmonic' },
    { group: 'doll.tailR', depthZ: -0.58, rotRad: 0.4 },
  );

  // --- Depth -0.55: Silky 12-Vertex Spherical Cranial Back Hair Dome ---
  const backDome = b.addOrganicLoop(
    [
      { x: 0, y: -700, rho: -30, cL: rgba('#f472b6') },
      { x: 245, y: -640, rho: -28, cL: rgba('#ec4899') },
      { x: 425, y: -465, rho: -26, cL: rgba('#db2777') },
      { x: 472, y: -215, rho: -25, cL: rgba('#be185d') },
      { x: 445, y: 40, rho: -28, cL: rgba('#9d174d') },
      { x: 315, y: 235, rho: -34, cL: rgba('#701a45') },
      { x: 0, y: 295, rho: -40, cL: rgba('#500724') },
      { x: -315, y: 235, rho: -34, cL: rgba('#831843') },
      { x: -445, y: 40, rho: -28, cL: rgba('#be185d') },
      { x: -472, y: -215, rho: -25, cL: rgba('#db2777') },
      { x: -425, y: -465, rho: -26, cL: rgba('#ec4899') },
      { x: -245, y: -640, rho: -28, cL: rgba('#f472b6') },
    ],
    { kind: 'diffusionHarmonic' },
    { group: 'doll.hairBack', depthZ: -0.55 },
  ).faceId;

  // --- Depth 0.10: Sailor Collar Torso & Layered Silk Bow ---
  const bodice = b.addSharedSplitRegion(
    [
      { x: 0, y: 505, rho: 15, cL: rgba('#f8fafc'), cR: rgba('#e2e8f0'), softness: 2.8 },
      { x: 0, y: 980, rho: 20, cL: rgba('#1e293b'), cR: rgba('#0f172a'), softness: 2.8 },
    ],
    [
      { x: -520, y: 980, rho: 30, cL: rgba('#334155') },
      { x: -495, y: 580, rho: 35, cL: rgba('#e2e8f0') },
      { x: -165, y: 405, rho: 15, cL: rgba('#ffffff') },
    ],
    [
      { x: 165, y: 405, rho: 15, cL: rgba('#e2e8f0') },
      { x: 495, y: 580, rho: 35, cL: rgba('#cbd5e1') },
      { x: 520, y: 980, rho: 30, cL: rgba('#1e293b') },
    ],
    { groupLeft: 'doll.torso', groupRight: 'doll.torso', depthZ: 0.12 },
  );

  const collarTrim = b.addTaperedStroke(
    [
      { x: -375, y: 490, rho: 60, c: rgba('#38bdf8') },
      { x: -145, y: 565, rho: 75, c: rgba('#0284c7') },
      { x: 0, y: 600, rho: 85, c: rgba('#38bdf8') },
      { x: 145, y: 565, rho: 75, c: rgba('#0284c7') },
      { x: 375, y: 490, rho: 60, c: rgba('#0369a1') },
    ],
    { group: 'doll.torso', depthZ: 0.16 },
  );

  const bowL = b.addOrganicLoop(
    [
      { x: -12, y: 590, rho: -50, cL: rgba('#7dd3fc') },
      { x: -175, y: 515, rho: 10, cL: rgba('#38bdf8') },
      { x: -225, y: 645, rho: 20, cL: rgba('#0284c7') },
      { x: -32, y: 665, rho: -50, cL: rgba('#0369a1') },
    ],
    { kind: 'diffusionHarmonic' },
    { group: 'doll.frontBow', depthZ: 0.2 },
  ).faceId;
  const bowR = b.addOrganicLoop(
    [
      { x: 12, y: 590, rho: -50, cL: rgba('#7dd3fc') },
      { x: 32, y: 665, rho: -50, cL: rgba('#0369a1') },
      { x: 225, y: 645, rho: 20, cL: rgba('#0284c7') },
      { x: 175, y: 515, rho: 10, cL: rgba('#38bdf8') },
    ],
    { kind: 'diffusionHarmonic' },
    { group: 'doll.frontBow', depthZ: 0.2 },
  ).faceId;
  const bowRibbonL = b.addHairLock(
    {
      rootL: [-42, 635],
      rootR: [-5, 640],
      midL: [-95, 765],
      midR: [-45, 775],
      tip: [-125, 920],
      colorRoot: rgba('#38bdf8'),
      colorMid: rgba('#0284c7'),
      colorTip: rgba('#075985'),
    },
    { group: 'doll.frontBow', depthZ: 0.19 },
  );
  const bowRibbonR = b.addHairLock(
    {
      rootL: [5, 640],
      rootR: [42, 635],
      midL: [45, 775],
      midR: [95, 765],
      tip: [125, 920],
      colorRoot: rgba('#38bdf8'),
      colorMid: rgba('#0284c7'),
      colorTip: rgba('#075985'),
    },
    { group: 'doll.frontBow', depthZ: 0.19 },
  );
  const bowKnot = b.addSmoothOval(
    0,
    622,
    42,
    38,
    { top: rgba('#bae6fd'), right: rgba('#38bdf8'), bot: rgba('#0284c7'), left: rgba('#7dd3fc') },
    { kind: 'diffusionHarmonic' },
    { group: 'doll.frontBow', depthZ: 0.22 },
  );

  // --- Rear Hemisphere 360° Torso Detail: Square Sailor Collar Flap + White Trim ---
  const backCollarFlap = b.addOrganicLoop(
    [
      { x: -340, y: 455, rho: 18, cL: rgba('#0284c7') },
      { x: 340, y: 455, rho: 18, cL: rgba('#0369a1') },
      { x: 375, y: 745, rho: 22, cL: rgba('#075985') },
      { x: 0, y: 765, rho: 22, cL: rgba('#0c4a6e') },
      { x: -375, y: 745, rho: 22, cL: rgba('#075985') },
    ],
    { kind: 'diffusionHarmonic' },
    { group: 'doll.backCollar', depthZ: -0.22 },
  ).faceId;
  const backCollarStripe = b.addTaperedStroke(
    [
      { x: -322, y: 505, rho: 32, c: rgba('#e0f2fe', 0.92) },
      { x: -346, y: 710, rho: 36, c: rgba('#f0f9ff', 0.94) },
      { x: 0, y: 728, rho: 38, c: rgba('#ffffff', 0.95) },
      { x: 346, y: 710, rho: 36, c: rgba('#f0f9ff', 0.94) },
      { x: 322, y: 505, rho: 32, c: rgba('#e0f2fe', 0.92) },
    ],
    { group: 'doll.backCollar', depthZ: -0.24 },
  );

  // --- Depth 0.20: Neck (tucked deep into cranial base & flared cleanly into collarbone) & Ears ---
  const neck = b.addOrganicLoop(
    [
      { x: 0, y: 120, rho: -85, cL: rgba('#cf8a7d') },
      { x: 84, y: 158, rho: -80, cL: rgba('#d49082') },
      { x: 90, y: 315, rho: -75, cL: rgba('#e8b0a1') },
      { x: 132, y: 462, rho: -70, cL: rgba('#fad3c5') },
      { x: 0, y: 524, rho: -70, cL: rgba('#ffe6dc') },
      { x: -132, y: 462, rho: -70, cL: rgba('#ffe6dc') },
      { x: -90, y: 315, rho: -75, cL: rgba('#f2beb0') },
      { x: -84, y: 158, rho: -80, cL: rgba('#e6a596') },
    ],
    { kind: 'diffusionHarmonic' },
    { group: 'doll.neck', depthZ: 0.22 },
  ).faceId;

  const earL = b.addSmoothOval(
    -358,
    8,
    52,
    88,
    { top: rgba('#ffe9e0'), right: rgba('#f2b9aa'), bot: rgba('#df9b8e'), left: rgba('#ffdcd0') },
    { kind: 'diffusionHarmonic' },
    { group: 'doll.earL', depthZ: -0.45 },
  );
  const pendantL = b.addSmoothOval(
    -368,
    118,
    22,
    22,
    { top: rgba('#fef08a'), right: rgba('#fbbf24'), bot: rgba('#d97706'), left: rgba('#fde68a') },
    { kind: 'diffusionHarmonic' },
    { group: 'doll.earL', depthZ: -0.44 },
  );
  const earR = b.addSmoothOval(
    358,
    8,
    52,
    88,
    { top: rgba('#f6ccbc'), right: rgba('#df9b8e'), bot: rgba('#cc8578'), left: rgba('#ebb1a2') },
    { kind: 'diffusionHarmonic' },
    { group: 'doll.earR', depthZ: -0.45 },
  );
  const pendantR = b.addSmoothOval(
    368,
    118,
    22,
    22,
    { top: rgba('#fef08a'), right: rgba('#f59e0b'), bot: rgba('#b45309'), left: rgba('#fbbf24') },
    { kind: 'diffusionHarmonic' },
    { group: 'doll.earR', depthZ: -0.44 },
  );

  // --- Depth 0.45: Shared-Edge Sculpted Anime Oval/Heart Face Contour ---
  const face = b.addSharedSplitRegion(
    [
      { x: 0, y: -525, rho: -100, cL: rgba('#fff4ef'), cR: rgba('#fae0d6'), softness: 3.2 },
      { x: 0, y: -20, rho: -150, cL: rgba('#ffebe3'), cR: rgba('#f5d0c3'), softness: 3.4 },
      { x: 0, y: 318, rho: -85, cL: rgba('#fad1c3'), cR: rgba('#eab4a6'), softness: 2.8 },
    ],
    [
      { x: -142, y: 256, rho: -45, cL: rgba('#fcd6c8') },
      { x: -282, y: 128, rho: -25, cL: rgba('#ffe6dc') },
      { x: -342, y: -32, rho: -20, cL: rgba('#ffede6') },
      { x: -348, y: -225, rho: -30, cL: rgba('#fff1eb') },
      { x: -248, y: -445, rho: -50, cL: rgba('#fff7f3') },
    ],
    [
      { x: 248, y: -445, rho: -50, cL: rgba('#fae2d8') },
      { x: 348, y: -225, rho: -30, cL: rgba('#f2c8ba') },
      { x: 342, y: -32, rho: -20, cL: rgba('#eec0b2') },
      { x: 282, y: 128, rho: -25, cL: rgba('#eab3a4') },
      { x: 142, y: 256, rho: -45, cL: rgba('#e5a597') },
    ],
    { groupLeft: 'doll.face', groupRight: 'doll.face', depthZ: 0.48 },
  );

  const cheekL = b.addSmoothOval(
    -182,
    88,
    64,
    32,
    { top: rgba('#fb7185', 0.24), right: rgba('#f43f5e', 0.28), bot: rgba('#fda4af', 0.14), left: rgba('#fda4af', 0.14) },
    { kind: 'diffusionHarmonic' },
    { group: 'doll.face', depthZ: 0.5 },
  );
  const cheekR = b.addSmoothOval(
    182,
    88,
    64,
    32,
    { top: rgba('#fb7185', 0.24), right: rgba('#fda4af', 0.14), bot: rgba('#fda4af', 0.14), left: rgba('#f43f5e', 0.28) },
    { kind: 'diffusionHarmonic' },
    { group: 'doll.face', depthZ: 0.5 },
  );

  const nose = b.addTaperedStroke(
    [
      { x: -4, y: 56, rho: -170, c: rgba('#d99386') },
      { x: 6, y: 84, rho: -145, c: rgba('#c77b70') },
    ],
    { group: 'doll.nose', depthZ: 0.68 },
  );

  // High-Density Clipped Lip-Sync Mouth Rig (Cavity + Clipped Upper Teeth + Clipped Tongue + Tapered Lips)
  const mouthCavity = b.addOrganicLoop(
    [
      { x: -68, y: 196, rho: -175, cL: rgba('#881337') },
      { x: -24, y: 184, rho: -175, cL: rgba('#500724') },
      { x: 24, y: 184, rho: -175, cL: rgba('#500724') },
      { x: 68, y: 196, rho: -175, cL: rgba('#881337') },
      { x: 40, y: 228, rho: -175, cL: rgba('#9f1239') },
      { x: -40, y: 228, rho: -175, cL: rgba('#9f1239') },
    ],
    { kind: 'diffusionHarmonic' },
    { group: 'doll.mouth', depthZ: 0.61 },
  ).faceId;

  const upperTeeth = b.addOrganicLoop(
    [
      { x: -50, y: 182, rho: -180, cL: rgba('#ffffff') },
      { x: 50, y: 182, rho: -180, cL: rgba('#f8fafc') },
      { x: 42, y: 198, rho: -180, cL: rgba('#e2e8f0') },
      { x: -42, y: 198, rho: -180, cL: rgba('#e2e8f0') },
    ],
    { kind: 'diffusionHarmonic' },
    { group: 'doll.mouth.teeth', depthZ: 0.62 },
  ).faceId;

  const tongue = b.addSmoothOval(
    0,
    220,
    46,
    20,
    { top: rgba('#fb7185'), right: rgba('#f43f5e'), bot: rgba('#e11d48'), left: rgba('#fda4af') },
    { kind: 'diffusionHarmonic' },
    { group: 'doll.mouth.tongue', depthZ: 0.62 },
  );

  const upperLip = b.addTaperedStroke(
    [
      { x: -72, y: 196, rho: -140, c: rgba('#be123c') },
      { x: -24, y: 183, rho: -90, c: rgba('#9f1239') },
      { x: 0, y: 186, rho: -105, c: rgba('#be123c') },
      { x: 24, y: 183, rho: -90, c: rgba('#9f1239') },
      { x: 72, y: 196, rho: -140, c: rgba('#be123c') },
    ],
    { group: 'doll.mouth.lips', depthZ: 0.63 },
  );

  const lowerLip = b.addTaperedStroke(
    [
      { x: -46, y: 227, rho: -155, c: rgba('#fb7185', 0.78) },
      { x: 0, y: 234, rho: -115, c: rgba('#f43f5e', 0.85) },
      { x: 46, y: 227, rho: -155, c: rgba('#fb7185', 0.78) },
    ],
    { group: 'doll.mouth.lips', depthZ: 0.63 },
  );

  // --- Depth 0.66: Dual Clipped Anime Eyes (Cyan-Violet Luminous Irises) ---
  const dollEyePalette: AnimeEyePalette = {
    scleraTop: rgba('#dbeafe'),
    scleraBot: rgba('#ffffff'),
    irisTop: rgba('#0f172a'),
    irisMid: rgba('#0284c7'),
    irisBot: rgba('#67e8f9'),
    pupil: rgba('#0c1226'),
    lash: rgba('#3b0764'),
    lashTip: rgba('#831843'),
    brow: rgba('#9d174d'),
    crease: rgba('#c77b82', 0.65),
  };
  const eyeL = b.addAnimeEyeRig({
    side: 'L',
    cx: -158,
    cy: -24,
    scale: 1.02,
    palette: dollEyePalette,
    scleraGroup: 'doll.eyeL.sclera',
    irisGroup: 'doll.eyeL.iris',
    browGroup: 'doll.brow',
    depthZ: 0.66,
  });
  const eyeR = b.addAnimeEyeRig({
    side: 'R',
    cx: 158,
    cy: -24,
    scale: 1.02,
    palette: dollEyePalette,
    scleraGroup: 'doll.eyeR.sclera',
    irisGroup: 'doll.eyeR.iris',
    browGroup: 'doll.brow',
    depthZ: 0.66,
  });

  // --- Depth 0.88: Cohesive Crown Cap + 7-Lock Layered Anime Bangs + Specular Halo + Star Hairpin ---
  const foreheadShadow = b.addOrganicLoop(
    [
      { x: -300, y: -335, rho: -140, cL: rgba('#9d174d', 0.18) },
      { x: 0, y: -355, rho: -140, cL: rgba('#831843', 0.2) },
      { x: 300, y: -335, rho: -140, cL: rgba('#9d174d', 0.18) },
      { x: 245, y: -155, rho: -140, cL: rgba('#9d174d', 0.05) },
      { x: 0, y: -125, rho: -140, cL: rgba('#9d174d', 0.1) },
      { x: -245, y: -155, rho: -140, cL: rgba('#9d174d', 0.05) },
    ],
    { kind: 'diffusionHarmonic' },
    { group: 'doll.bangs', depthZ: 0.78 },
  ).faceId;

  // Unified upper hairline crown cap bridging backDome smoothly into all foreground bangs locks (zero root gaps)
  const bangsCrown = b.addOrganicLoop(
    [
      { x: 0, y: -680, rho: -55, cL: rgba('#f472b6') },
      { x: 240, y: -625, rho: -50, cL: rgba('#ec4899') },
      { x: 395, y: -435, rho: -45, cL: rgba('#db2777') },
      { x: 355, y: -255, rho: -70, cL: rgba('#be185d') },
      { x: 165, y: -295, rho: -85, cL: rgba('#ec4899') },
      { x: 0, y: -315, rho: -85, cL: rgba('#f472b6') },
      { x: -165, y: -295, rho: -85, cL: rgba('#f472b6') },
      { x: -355, y: -255, rho: -70, cL: rgba('#db2777') },
      { x: -395, y: -435, rho: -45, cL: rgba('#ec4899') },
      { x: -240, y: -625, rho: -50, cL: rgba('#f472b6') },
    ],
    { kind: 'diffusionHarmonic' },
    { group: 'doll.bangs', depthZ: 0.84 },
  ).faceId;

  const bangs: FaceId[] = [
    bangsCrown,
    // Left cheek-framing side lock (slender contour hugging left cheek)
    b.addHairLock(
      {
        rootL: [-385, -425],
        rootR: [-285, -500],
        midL: [-386, -100],
        midR: [-302, -108],
        tip: [-298, 215],
        colorRoot: rgba('#f472b6'),
        colorMid: rgba('#db2777'),
        colorTip: rgba('#831843'),
      },
      { group: 'doll.bangs', depthZ: 0.86 },
    ),
    // Outer-left temple fringe lock
    b.addHairLock(
      {
        rootL: [-325, -515],
        rootR: [-185, -590],
        midL: [-288, -268],
        midR: [-194, -262],
        tip: [-252, -88],
        colorRoot: rgba('#f472b6'),
        colorMid: rgba('#ec4899'),
        colorTip: rgba('#be185d'),
      },
      { group: 'doll.bangs', depthZ: 0.88 },
    ),
    // Inner-left brow fringe lock
    b.addHairLock(
      {
        rootL: [-202, -600],
        rootR: [-52, -638],
        midL: [-166, -296],
        midR: [-72, -292],
        tip: [-112, -98],
        colorRoot: rgba('#f9a8d4'),
        colorMid: rgba('#f472b6'),
        colorTip: rgba('#db2777'),
      },
      { group: 'doll.bangs', depthZ: 0.9 },
    ),
    // Delicate center wispy fringe lock between the eyes
    b.addHairLock(
      {
        rootL: [-68, -642],
        rootR: [72, -642],
        midL: [-38, -304],
        midR: [44, -302],
        tip: [10, -74],
        colorRoot: rgba('#f9a8d4'),
        colorMid: rgba('#ec4899'),
        colorTip: rgba('#be185d'),
      },
      { group: 'doll.bangs', depthZ: 0.92 },
    ),
    // Inner-right brow fringe lock
    b.addHairLock(
      {
        rootL: [52, -638],
        rootR: [202, -600],
        midL: [72, -292],
        midR: [166, -296],
        tip: [116, -96],
        colorRoot: rgba('#f472b6'),
        colorMid: rgba('#ec4899'),
        colorTip: rgba('#be185d'),
      },
      { group: 'doll.bangs', depthZ: 0.9 },
    ),
    // Outer-right temple fringe lock
    b.addHairLock(
      {
        rootL: [185, -590],
        rootR: [325, -515],
        midL: [194, -262],
        midR: [288, -268],
        tip: [252, -88],
        colorRoot: rgba('#ec4899'),
        colorMid: rgba('#db2777'),
        colorTip: rgba('#9d174d'),
      },
      { group: 'doll.bangs', depthZ: 0.88 },
    ),
    // Right cheek-framing side lock (slender contour hugging right cheek)
    b.addHairLock(
      {
        rootL: [285, -500],
        rootR: [385, -425],
        midL: [302, -108],
        midR: [386, -100],
        tip: [298, 215],
        colorRoot: rgba('#ec4899'),
        colorMid: rgba('#be185d'),
        colorTip: rgba('#701a45'),
      },
      { group: 'doll.bangs', depthZ: 0.86 },
    ),
  ];

  const bangsHalo = b.addTaperedStroke(
    [
      { x: -245, y: -380, rho: -85, c: rgba('#fce7f3', 0.16) },
      { x: -95, y: -440, rho: 95, c: rgba('#ffffff', 0.82) },
      { x: 85, y: -442, rho: 98, c: rgba('#fdf2f8', 0.8) },
      { x: 240, y: -382, rho: -80, c: rgba('#fbcfe8', 0.18) },
    ],
    { group: 'doll.bangs', depthZ: 0.94 },
  );

  const starClip = b.addSmoothOval(
    -245,
    -312,
    42,
    22,
    { top: rgba('#fef08a'), right: rgba('#fbbf24'), bot: rgba('#d97706'), left: rgba('#fef9c3') },
    { kind: 'diffusionHarmonic' },
    { group: 'doll.bangs', depthZ: 0.95, rotRad: -0.32 },
  );

  // --- Rear Hemisphere 360° Head Anatomy: Round Occiput Dome ("后脑勺") + Nape Wisps + Crown Parting + Halo ---
  const backOcciput = b.addOrganicLoop(
    [
      { x: 0, y: -685, rho: -35, cL: rgba('#f9a8d4') },
      { x: 235, y: -625, rho: -32, cL: rgba('#f472b6') },
      { x: 405, y: -455, rho: -30, cL: rgba('#ec4899') },
      { x: 448, y: -205, rho: -28, cL: rgba('#db2777') },
      { x: 412, y: 45, rho: -30, cL: rgba('#be185d') },
      { x: 268, y: 225, rho: -38, cL: rgba('#9d174d') },
      { x: 0, y: 272, rho: -45, cL: rgba('#831843') },
      { x: -268, y: 225, rho: -38, cL: rgba('#9d174d') },
      { x: -412, y: 45, rho: -30, cL: rgba('#db2777') },
      { x: -448, y: -205, rho: -28, cL: rgba('#ec4899') },
      { x: -405, y: -455, rho: -30, cL: rgba('#f472b6') },
      { x: -235, y: -625, rho: -32, cL: rgba('#f9a8d4') },
    ],
    { kind: 'diffusionHarmonic' },
    { group: 'doll.backHead', depthZ: -0.76 },
  ).faceId;

  // Softly curved lower occipital hair layers framing the exposed nape & sailor collar
  const backHairLocks: FaceId[] = [
    backOcciput,
    b.addHairLock(
      {
        rootL: [-395, -180],
        rootR: [-225, -240],
        midL: [-375, 115],
        midR: [-235, 145],
        tip: [-265, 315],
        colorRoot: rgba('#db2777'),
        colorMid: rgba('#be185d'),
        colorTip: rgba('#701a45'),
      },
      { group: 'doll.backHead', depthZ: -0.82 },
    ),
    b.addHairLock(
      {
        rootL: [-240, -245],
        rootR: [-45, -280],
        midL: [-210, 145],
        midR: [-55, 165],
        tip: [-125, 340],
        colorRoot: rgba('#ec4899'),
        colorMid: rgba('#db2777'),
        colorTip: rgba('#831843'),
      },
      { group: 'doll.backHead', depthZ: -0.86 },
    ),
    b.addHairLock(
      {
        rootL: [-65, -285],
        rootR: [75, -285],
        midL: [-48, 165],
        midR: [58, 165],
        tip: [6, 355],
        colorRoot: rgba('#f472b6'),
        colorMid: rgba('#ec4899'),
        colorTip: rgba('#9d174d'),
      },
      { group: 'doll.backHead', depthZ: -0.88 },
    ),
    b.addHairLock(
      {
        rootL: [45, -280],
        rootR: [240, -245],
        midL: [55, 165],
        midR: [210, 145],
        tip: [128, 340],
        colorRoot: rgba('#ec4899'),
        colorMid: rgba('#db2777'),
        colorTip: rgba('#831843'),
      },
      { group: 'doll.backHead', depthZ: -0.86 },
    ),
    b.addHairLock(
      {
        rootL: [225, -240],
        rootR: [395, -180],
        midL: [235, 145],
        midR: [375, 115],
        tip: [265, 315],
        colorRoot: rgba('#db2777'),
        colorMid: rgba('#be185d'),
        colorTip: rgba('#701a45'),
      },
      { group: 'doll.backHead', depthZ: -0.82 },
    ),
  ];

  // Subtle curved crown whorl & parting groove (soft rose shade, not a bright white cross)
  const backCrownPart = b.addTaperedStroke(
    [
      { x: 0, y: -575, rho: -135, c: rgba('#9d174d', 0.42) },
      { x: -10, y: -455, rho: -145, c: rgba('#831843', 0.56) },
      { x: 0, y: -325, rho: -155, c: rgba('#9d174d', 0.25) },
    ],
    { group: 'doll.backHead', depthZ: -0.92 },
  );

  // Curved spherical angel-ring sheen across the upper occiput
  const backHalo = b.addTaperedStroke(
    [
      { x: -305, y: -305, rho: -90, c: rgba('#fce7f3', 0.14) },
      { x: -125, y: -385, rho: 92, c: rgba('#ffffff', 0.78) },
      { x: 125, y: -385, rho: 92, c: rgba('#fdf2f8', 0.78) },
      { x: 305, y: -305, rho: -90, c: rgba('#fbcfe8', 0.14) },
    ],
    { group: 'doll.backHead', depthZ: -0.94 },
  );

  const backHeadNode = b.groupNode([
    b.faceNode(backHairLocks),
    b.edgeNode(backCrownPart),
    b.edgeNode(backHalo, { blend: 'screen', opacity: 800 }),
  ]);
  const frontFaceNode = b.groupNode([
    b.faceNode([face.faceLeft, face.faceRight]),
    b.faceNode([cheekL, cheekR], { blend: 'multiply', opacity: 720 }),
    b.edgeNode(nose),
    b.groupNode([
      b.faceNode([mouthCavity]),
      b.faceNode([tongue, upperTeeth], { clipFace: mouthCavity }),
      b.edgeNode([...upperLip, ...lowerLip]),
    ]),
    eyeL.node,
    eyeR.node,
    b.faceNode([foreheadShadow], { blend: 'multiply', opacity: 640 }),
    b.faceNode(bangs),
    b.edgeNode(bangsHalo, { blend: 'screen', opacity: 820 }),
    b.faceNode([starClip]),
  ]);

  const scene = b.groupNode([
    b.faceNode([tailLSub, tailLMain, tieL]),
    b.faceNode([tailRSub, tailRMain, tieR]),
    b.faceNode([backDome]),
    backHeadNode,
    b.faceNode([bodice.faceLeft, bodice.faceRight]),
    b.edgeNode(collarTrim),
    b.faceNode([bowRibbonL, bowRibbonR, bowL, bowR, bowKnot]),
    b.groupNode([
      b.faceNode([backCollarFlap]),
      b.edgeNode(backCollarStripe),
    ]),
    b.faceNode([neck]),
    b.faceNode([earL, pendantL]),
    b.faceNode([earR, pendantR]),
    frontFaceNode,
  ]);

  const publicPorts: PortSpec[] = [
    portCont(1, 'head.yaw', -1000, 1000),
    portCont(2, 'head.pitch', -1000, 1000),
    portCont(3, 'gaze.follow', 0, 1000),
    portFin(4, 'avatar.expr', 4),
    portCont(5, 'hair.damping', 650, 960),
    portCont(6, 'stage3d.cam_z', 720, 1280),
    portFin(7, 'mouth.viseme', 6),
    portCont(8, 'mouth.open_weight', 0, 1000),
    portCont(9, 'face.blink', 0, 1000),
    portCont(10, 'face.smile', -1000, 1000),
    portCont(11, 'face.brow_mood', -1000, 1000),
  ];

  const defaultPorts: Record<PortId, Scalar> = {
    1: 240,
    2: -90,
    3: 840,
    4: 0,
    5: 840,
    6: 960,
    7: 0,
    8: 860,
    9: 0,
    10: 0,
    11: 0,
  };

  // Real v9.1 Axiom 3 Matters (RFC-003 §2.4 orthogonal decomposition):
  // 1 root Main_Idle timeline + 7 orthogonal 1D continuous manifolds (TurnH S^1, TurnV, JawOpen, LipShape, Blink, BrowMood, MouthSmile)
  // + 7 first-class FrameSelectors + SphereRig (heteromorphic Front/Back seam) + Stage3D camera + PhysicsStepMatter.
  const matters: Matter[] = [
    {
      kind: 'actionTimeline',
      id: 20,
      name: 'Main_Idle',
      isMainDefault: true,
      parentOrigin: null,
      cursorTick: 0,
      durationTicks: 1000,
      looping: true,
      topoEpoch: 0,
      tracks: [
        {
          target: { kind: 'portValue', portId: 'face.blink' },
          domain: 'isomorphic',
          keys: [
            { tick: 0, value: { kind: 'scalar', value: 0 }, easing: { kind: 'linear' } },
            { tick: 420, value: { kind: 'scalar', value: 0 }, easing: { kind: 'cubicBezier', x1: 420, y1: 0, x2: 580, y2: 1000 } },
            { tick: 480, value: { kind: 'scalar', value: 1000 }, easing: { kind: 'cubicBezier', x1: 420, y1: 0, x2: 580, y2: 1000 } },
            { tick: 540, value: { kind: 'scalar', value: 0 }, easing: { kind: 'linear' } },
          ],
        },
        {
          target: { kind: 'portValue', portId: 'face.smile' },
          domain: 'isomorphic',
          keys: [
            { tick: 0, value: { kind: 'scalar', value: 120 }, easing: { kind: 'cubicBezier', x1: 350, y1: 0, x2: 650, y2: 1000 } },
            { tick: 500, value: { kind: 'scalar', value: 640 }, easing: { kind: 'cubicBezier', x1: 350, y1: 0, x2: 650, y2: 1000 } },
            { tick: 1000, value: { kind: 'scalar', value: 120 }, easing: { kind: 'linear' } },
          ],
        },
      ],
    },
    {
      kind: 'sphereRig',
      id: 10,
      yaw: 240,
      pitch: -90,
      roll: 0,
      anchorCount: 2,
      blendMode: { kind: 'heteromorphic', count: 2, active: 0 },
    },
    {
      kind: 'actionTimeline',
      id: 11,
      name: 'HeadTurn_360',
      isMainDefault: false,
      parentOrigin: [20, 0],
      cursorTick: 620,
      durationTicks: 1000,
      looping: true,
      topoEpoch: 0,
      tracks: [
        {
          target: { kind: 'portValue', portId: 'head.yaw' },
          domain: 'isomorphic',
          keys: [
            { tick: 0, value: { kind: 'scalar', value: -1000 }, easing: { kind: 'cubicBezier', x1: 420, y1: 0, x2: 580, y2: 1000 } },
            { tick: 500, value: { kind: 'scalar', value: 0 }, easing: { kind: 'cubicBezier', x1: 420, y1: 0, x2: 580, y2: 1000 } },
            { tick: 1000, value: { kind: 'scalar', value: 1000 }, easing: { kind: 'linear' } },
          ],
        },
        {
          target: { kind: 'sceneVisible', nodeId: frontFaceNode.id },
          domain: 'heteromorphic',
          keys: [
            { tick: 0, value: { kind: 'bool', value: false }, easing: { kind: 'step' } },
            { tick: 250, value: { kind: 'bool', value: true }, easing: { kind: 'step' } },
            { tick: 750, value: { kind: 'bool', value: false }, easing: { kind: 'step' } },
          ],
        },
        {
          target: { kind: 'sceneVisible', nodeId: backHeadNode.id },
          domain: 'heteromorphic',
          keys: [
            { tick: 0, value: { kind: 'bool', value: true }, easing: { kind: 'step' } },
            { tick: 250, value: { kind: 'bool', value: false }, easing: { kind: 'step' } },
            { tick: 750, value: { kind: 'bool', value: true }, easing: { kind: 'step' } },
          ],
        },
      ],
    },
    { kind: 'actionTimeline', id: 12, name: 'HeadPitch_DU', isMainDefault: false, parentOrigin: [20, 0], cursorTick: 455, durationTicks: 1000, looping: false, topoEpoch: 0 },
    { kind: 'stage3D', id: 15, camX: 0, camY: 0, camZ: 960, camYaw: 0, camPitch: 0, focusDist: 960, zNear: 120 },
    // Orthogonal facial expression manifolds (contained inside ONE unified FrameSelector for multiverse collapse)
    { kind: 'actionTimeline', id: 16, name: 'Brow_Mood', isMainDefault: false, parentOrigin: [20, 0], cursorTick: 500, durationTicks: 1000, looping: false, topoEpoch: 0 },
    { kind: 'actionTimeline', id: 23, name: 'Blink', isMainDefault: false, parentOrigin: [20, 0], cursorTick: 0, durationTicks: 1000, looping: false, topoEpoch: 0 },
    { kind: 'actionTimeline', id: 25, name: 'Mouth_Smile', isMainDefault: false, parentOrigin: [20, 0], cursorTick: 750, durationTicks: 1000, looping: false, topoEpoch: 0 },
    // 2D orthogonal vowel basis (zero 1D sprite-sheet cross-through artifacts)
    { kind: 'actionTimeline', id: 18, name: 'Jaw_Open', isMainDefault: false, parentOrigin: [20, 0], cursorTick: 0, durationTicks: 1000, looping: false, topoEpoch: 0 },
    { kind: 'actionTimeline', id: 21, name: 'Lip_Shape', isMainDefault: false, parentOrigin: [20, 0], cursorTick: 500, durationTicks: 1000, looping: false, topoEpoch: 0 },
    // Single multi-timeline FrameSelector containing all 7 orthogonal 1D action timelines
    {
      kind: 'frameSelector',
      id: 13,
      name: 'Head_FrameSelector',
      targetTimeline: 11,
      frameTick: 620,
      minTick: 0,
      maxTick: 1000,
      weight: 980,
      entries: [
        { timelineId: 11, frameTick: 620, weight: 980, minTick: 0, maxTick: 1000 },
        { timelineId: 12, frameTick: 455, weight: 1000, minTick: 0, maxTick: 1000 },
        { timelineId: 16, frameTick: 500, weight: 1000, minTick: 0, maxTick: 1000 },
        { timelineId: 23, frameTick: 0, weight: 1000, minTick: 0, maxTick: 1000 },
        { timelineId: 25, frameTick: 750, weight: 1000, minTick: 0, maxTick: 1000 },
        { timelineId: 18, frameTick: 0, weight: 860, minTick: 0, maxTick: 1000 },
        { timelineId: 21, frameTick: 500, weight: 860, minTick: 0, maxTick: 1000 },
      ],
      collapseMode: 'additive',
    },
    // Explicit secondary twin-tail spring physics decoupled from O(1) timeline scrub
    { kind: 'physicsStep', id: 27, damping: 0.84, checkpointTick: 0 },
  ];
  // Strictly causal acyclic WarpDAG:
  // Main_Idle -> SphereRig -> single Head_FrameSelector -> all 7 timelines -> Stage3D & PhysicsStep downstream.
  const warpEdges: WarpEdge[] = [
    { driver: 20, target: 10 },
    { driver: 20, target: 13 },
    { driver: 10, target: 13 },
    { driver: 13, target: 11 },
    { driver: 13, target: 12 },
    { driver: 13, target: 16 },
    { driver: 13, target: 18 },
    { driver: 13, target: 21 },
    { driver: 13, target: 23 },
    { driver: 13, target: 25 },
    { driver: 11, target: 15 },
    { driver: 12, target: 15 },
    { driver: 11, target: 27 },
    { driver: 12, target: 27 },
  ];
  const warpRank: Record<number, number> = {
    20: 0,
    10: 1,
    13: 2,
    11: 3,
    12: 3,
    16: 3,
    18: 3,
    21: 3,
    23: 3,
    25: 3,
    15: 4,
    27: 4,
  };

  const world = finalizeFlagshipWorld(
    'showcase/sphere_doll',
    b,
    scene,
    publicPorts,
    defaultPorts,
    matters,
    warpEdges,
    warpRank,
  );

  const rigSpec: DeclarativeRigSpec = {
    tags: b.buildTags(),
    stage3DHeadTurn: {
      yawPort: 1,
      pitchPort: 2,
      gazePort: 3,
      exprPort: 4,
      dampPort: 5,
      camZPort: 6,
      lipSyncPort: 7,
      mouthWeightPort: 8,
      blinkPort: 9,
      smilePort: 10,
      browMoodPort: 11,
      tailGroups: ['doll.tailL', 'doll.tailR'],
      hairBackGroup: 'doll.hairBack',
      backHeadGroup: 'doll.backHead',
      torsoGroup: 'doll.torso',
      frontBowGroup: 'doll.frontBow',
      backCollarGroup: 'doll.backCollar',
      neckGroup: 'doll.neck',
      earLeftGroup: 'doll.earL',
      earRightGroup: 'doll.earR',
      faceGroups: ['doll.face'],
      noseGroup: 'doll.nose',
      eyeLeftScleraGroup: 'doll.eyeL.sclera',
      eyeRightScleraGroup: 'doll.eyeR.sclera',
      eyeLeftIrisGroup: 'doll.eyeL.iris',
      eyeRightIrisGroup: 'doll.eyeR.iris',
      browGroups: ['doll.brow'],
      mouthGroup: 'doll.mouth',
      teethGroup: 'doll.mouth.teeth',
      tongueGroup: 'doll.mouth.tongue',
      lipsGroup: 'doll.mouth.lips',
      bangsGroup: 'doll.bangs',
      eyeCenterY: -24,
      mouthCenterY: 202,
      tailAnchorL: [-415, -345],
      tailAnchorR: [415, -345],
    },
  };

  return { world, rigSpec };
}

// ---------------------------------------------------------------------------
// 4. Flagship 03: 多元舞律 — 0 帧分叉动作时间轴 + RK4 SVF 大弯折 + 帧精修
// ---------------------------------------------------------------------------

function buildMultiverseDance(): { world: WorldStateV9; rigSpec: DeclarativeRigSpec } {
  const b = new IllustrationBuilder();

  // Luminous perspective stage floor disk
  const stageRing = b.addSmoothOval(
    0,
    825,
    680,
    130,
    { top: rgba('#38bdf8', 0.25), right: rgba('#818cf8', 0.16), bot: rgba('#0f172a', 0.08), left: rgba('#38bdf8', 0.22) },
    { kind: 'diffusionHarmonic' },
    { group: 'dance.stage', depthZ: -0.9 },
  );

  // Flowing twin silk dance ribbons (behind dancer)
  const ribbonBackL = b.addTaperedStroke(
    [
      { x: -165, y: -180, rho: 110, c: rgba('#f472b6', 0.85) },
      { x: -460, y: -320, rho: 145, c: rgba('#a855f7', 0.85) },
      { x: -670, y: 120, rho: 125, c: rgba('#38bdf8', 0.8) },
      { x: -490, y: 540, rho: -80, c: rgba('#67e8f9', 0.25) },
    ],
    { group: 'dance.ribbon', depthZ: -0.4 },
  );
  const ribbonBackR = b.addTaperedStroke(
    [
      { x: 165, y: -180, rho: 110, c: rgba('#38bdf8', 0.85) },
      { x: 470, y: -270, rho: 145, c: rgba('#818cf8', 0.85) },
      { x: 660, y: 180, rho: 125, c: rgba('#f472b6', 0.8) },
      { x: 460, y: 580, rho: -80, c: rgba('#fda4af', 0.25) },
    ],
    { group: 'dance.ribbon', depthZ: -0.4 },
  );

  // Flowing high ponytail (behind head)
  const ponytail = b.addHairLock(
    {
      rootL: [15, -620],
      rootR: [115, -595],
      midL: [215, -455],
      midR: [345, -390],
      tip: [425, -80],
      colorRoot: rgba('#6366f1'),
      colorMid: rgba('#4338ca'),
      colorTip: rgba('#1e1b4b'),
    },
    { group: 'dance.hair', depthZ: -0.25 },
  );

  // Legs & Stylish Boots
  const legL = b.addOrganicLoop(
    [
      { x: -145, y: 315, rho: -20, cL: rgba('#ffe0d4') },
      { x: -42, y: 325, rho: -20, cL: rgba('#e8b2a2') },
      { x: -82, y: 635, rho: -35, cL: rgba('#f5c9bb') },
      { x: -176, y: 625, rho: -35, cL: rgba('#ffe0d4') },
    ],
    { kind: 'diffusionHarmonic' },
    { group: 'dance.legs', depthZ: 0.05 },
  ).faceId;
  const bootL = b.addOrganicLoop(
    [
      { x: -178, y: 610, rho: -10, cL: rgba('#1e293b') },
      { x: -80, y: 618, rho: -10, cL: rgba('#334155') },
      { x: -95, y: 825, rho: 10, cL: rgba('#0f172a') },
      { x: -235, y: 830, rho: 10, cL: rgba('#38bdf8') },
    ],
    { kind: 'diffusionHarmonic' },
    { group: 'dance.legs', depthZ: 0.08 },
  ).faceId;

  const legR = b.addOrganicLoop(
    [
      { x: 42, y: 325, rho: -20, cL: rgba('#f5c9bb') },
      { x: 145, y: 315, rho: -20, cL: rgba('#df9f90') },
      { x: 176, y: 625, rho: -35, cL: rgba('#e8b2a2') },
      { x: 82, y: 635, rho: -35, cL: rgba('#f5c9bb') },
    ],
    { kind: 'diffusionHarmonic' },
    { group: 'dance.legs', depthZ: 0.05 },
  ).faceId;
  const bootR = b.addOrganicLoop(
    [
      { x: 80, y: 618, rho: -10, cL: rgba('#334155') },
      { x: 178, y: 610, rho: -10, cL: rgba('#1e293b') },
      { x: 235, y: 830, rho: 10, cL: rgba('#38bdf8') },
      { x: 95, y: 825, rho: 10, cL: rgba('#0f172a') },
    ],
    { kind: 'diffusionHarmonic' },
    { group: 'dance.legs', depthZ: 0.08 },
  ).faceId;

  // Arms & Flared Sleeve Cuffs
  const armL = b.addOrganicLoop(
    [
      { x: -162, y: -255, rho: -15, cL: rgba('#ffe6dc') },
      { x: -135, y: -155, rho: -20, cL: rgba('#eab4a6') },
      { x: -535, y: -62, rho: -35, cL: rgba('#f5c9bb') },
      { x: -560, y: -146, rho: -30, cL: rgba('#ffe6dc') },
    ],
    { kind: 'diffusionHarmonic' },
    { group: 'dance.arms', depthZ: 0.14 },
  ).faceId;
  const sleeveL = b.addOrganicLoop(
    [
      { x: -325, y: -200, rho: 10, cL: rgba('#e0f2fe') },
      { x: -305, y: -110, rho: 10, cL: rgba('#38bdf8') },
      { x: -495, y: -35, rho: 20, cL: rgba('#0284c7') },
      { x: -518, y: -165, rho: 20, cL: rgba('#bae6fd') },
    ],
    { kind: 'diffusionHarmonic' },
    { group: 'dance.arms', depthZ: 0.18 },
  ).faceId;

  const armR = b.addOrganicLoop(
    [
      { x: 135, y: -155, rho: -20, cL: rgba('#eab4a6') },
      { x: 162, y: -255, rho: -15, cL: rgba('#f5c9bb') },
      { x: 560, y: -146, rho: -30, cL: rgba('#e8b2a2') },
      { x: 535, y: -62, rho: -35, cL: rgba('#d99b8e') },
    ],
    { kind: 'diffusionHarmonic' },
    { group: 'dance.arms', depthZ: 0.14 },
  ).faceId;
  const sleeveR = b.addOrganicLoop(
    [
      { x: 305, y: -110, rho: 10, cL: rgba('#0284c7') },
      { x: 325, y: -200, rho: 10, cL: rgba('#7dd3fc') },
      { x: 518, y: -165, rho: 20, cL: rgba('#38bdf8') },
      { x: 495, y: -35, rho: 20, cL: rgba('#0369a1') },
    ],
    { kind: 'diffusionHarmonic' },
    { group: 'dance.arms', depthZ: 0.18 },
  ).faceId;

  // Multi-Panel Shared-Edge Pleated Dance Skirt (Zero-Gap Center Seam!)
  const skirt = b.addSharedSplitRegion(
    [
      { x: 0, y: 118, rho: 10, cL: rgba('#67e8f9'), cR: rgba('#38bdf8'), softness: 2.8 },
      { x: -8, y: 295, rho: 20, cL: rgba('#38bdf8'), cR: rgba('#0284c7'), softness: 2.8 },
      { x: 0, y: 468, rho: 25, cL: rgba('#818cf8'), cR: rgba('#4f46e5'), softness: 2.8 },
    ],
    [
      { x: -345, y: 425, rho: 30, cL: rgba('#38bdf8') },
      { x: -240, y: 250, rho: 20, cL: rgba('#7dd3fc') },
      { x: -135, y: 112, rho: 10, cL: rgba('#bae6fd') },
    ],
    [
      { x: 135, y: 112, rho: 10, cL: rgba('#38bdf8') },
      { x: 240, y: 250, rho: 20, cL: rgba('#0284c7') },
      { x: 345, y: 425, rho: 30, cL: rgba('#4338ca') },
    ],
    { groupLeft: 'dance.skirt', groupRight: 'dance.skirt', depthZ: 0.28 },
  );

  // Luminous Skirt Hem Trim
  const skirtTrim = b.addTaperedStroke(
    [
      { x: -345, y: 425, rho: 90, c: rgba('#a5f3fc') },
      { x: -170, y: 465, rho: 110, c: rgba('#38bdf8') },
      { x: 0, y: 468, rho: 115, c: rgba('#c4b5fd') },
      { x: 170, y: 465, rho: 110, c: rgba('#818cf8') },
      { x: 345, y: 425, rho: 90, c: rgba('#f472b6') },
    ],
    { group: 'dance.skirt', depthZ: 0.32 },
  );

  // Tailored Shared-Edge Stage Bodice
  const bodice = b.addSharedSplitRegion(
    [
      { x: 0, y: -275, rho: 10, cL: rgba('#f8fafc'), cR: rgba('#cbd5e1'), softness: 2.4 },
      { x: 0, y: 122, rho: 15, cL: rgba('#38bdf8'), cR: rgba('#0284c7'), softness: 2.4 },
    ],
    [
      { x: -136, y: 114, rho: 15, cL: rgba('#0ea5e9') },
      { x: -165, y: -120, rho: 20, cL: rgba('#f1f5f9') },
      { x: -145, y: -268, rho: 15, cL: rgba('#ffffff') },
    ],
    [
      { x: 145, y: -268, rho: 15, cL: rgba('#e2e8f0') },
      { x: 165, y: -120, rho: 20, cL: rgba('#cbd5e1') },
      { x: 136, y: 114, rho: 15, cL: rgba('#0369a1') },
    ],
    { groupLeft: 'dance.torso', groupRight: 'dance.torso', depthZ: 0.34 },
  );

  const belt = b.addTaperedStroke(
    [
      { x: -142, y: 112, rho: 115, c: rgba('#fbbf24') },
      { x: 0, y: 130, rho: 135, c: rgba('#fef08a') },
      { x: 142, y: 112, rho: 115, c: rgba('#f59e0b') },
    ],
    { group: 'dance.torso', depthZ: 0.36 },
  );

  // Dancer Head + Sculpted Hair & Eyes
  const neck = b.addOrganicLoop(
    [
      { x: -45, y: -360, rho: -80, cL: rgba('#f2bfb0') },
      { x: 45, y: -360, rho: -80, cL: rgba('#dfa193') },
      { x: 56, y: -265, rho: -70, cL: rgba('#fad3c5') },
      { x: -56, y: -265, rho: -70, cL: rgba('#ffe6dc') },
    ],
    { kind: 'diffusionHarmonic' },
    { group: 'dance.head', depthZ: 0.38 },
  ).faceId;

  const head = b.addSmoothOval(
    0,
    -515,
    158,
    176,
    { top: rgba('#fff5f0'), right: rgba('#f2c2b4'), bot: rgba('#e5a79a'), left: rgba('#ffe7de') },
    { kind: 'diffusionHarmonic' },
    { group: 'dance.head', depthZ: 0.42 },
  );

  const dancerEyePal: AnimeEyePalette = {
    scleraTop: rgba('#e0f2fe'),
    scleraBot: rgba('#ffffff'),
    irisTop: rgba('#1e1b4b'),
    irisMid: rgba('#6366f1'),
    irisBot: rgba('#38bdf8'),
    pupil: rgba('#0f172a'),
    lash: rgba('#1e1b4b'),
    lashTip: rgba('#4338ca'),
    brow: rgba('#312e81'),
    crease: rgba('#b87e7a', 0.6),
  };
  const dEyeL = b.addAnimeEyeRig({
    side: 'L',
    cx: -56,
    cy: -512,
    scale: 0.4,
    palette: dancerEyePal,
    scleraGroup: 'dance.head',
    irisGroup: 'dance.head',
    browGroup: 'dance.head',
    depthZ: 0.48,
  });
  const dEyeR = b.addAnimeEyeRig({
    side: 'R',
    cx: 56,
    cy: -512,
    scale: 0.4,
    palette: dancerEyePal,
    scleraGroup: 'dance.head',
    irisGroup: 'dance.head',
    browGroup: 'dance.head',
    depthZ: 0.48,
  });

  const headBangs: FaceId[] = [
    b.addHairLock(
      {
        rootL: [-175, -625],
        rootR: [-35, -710],
        midL: [-185, -485],
        midR: [-75, -520],
        tip: [-148, -365],
        colorRoot: rgba('#818cf8'),
        colorMid: rgba('#4f46e5'),
        colorTip: rgba('#312e81'),
      },
      { group: 'dance.hair', depthZ: 0.56 },
    ),
    b.addHairLock(
      {
        rootL: [-55, -715],
        rootR: [75, -710],
        midL: [-28, -565],
        midR: [45, -560],
        tip: [12, -468],
        colorRoot: rgba('#a5b4fc'),
        colorMid: rgba('#6366f1'),
        colorTip: rgba('#3730a3'),
      },
      { group: 'dance.hair', depthZ: 0.58 },
    ),
    b.addHairLock(
      {
        rootL: [45, -708],
        rootR: [175, -620],
        midL: [85, -520],
        midR: [188, -485],
        tip: [148, -365],
        colorRoot: rgba('#6366f1'),
        colorMid: rgba('#4338ca'),
        colorTip: rgba('#1e1b4b'),
      },
      { group: 'dance.hair', depthZ: 0.56 },
    ),
  ];

  const scene = b.groupNode([
    b.faceNode([stageRing], { blend: 'screen', opacity: 750 }),
    b.edgeNode([...ribbonBackL, ...ribbonBackR], { blend: 'screen', opacity: 880 }),
    b.faceNode([ponytail]),
    b.faceNode([legL, bootL, legR, bootR]),
    b.faceNode([armL, sleeveL, armR, sleeveR]),
    b.faceNode([skirt.faceLeft, skirt.faceRight]),
    b.edgeNode(skirtTrim, { blend: 'add', opacity: 850 }),
    b.faceNode([bodice.faceLeft, bodice.faceRight]),
    b.edgeNode(belt),
    b.faceNode([neck, head]),
    dEyeL.node,
    dEyeR.node,
    b.faceNode(headBangs),
  ]);

  const publicPorts: PortSpec[] = [
    portCont(1, 'timeline.tick', 0, 1000),
    portCont(2, 'dance.amplitude', 200, 1000),
    portFin(3, 'multiverse.clip', 3),
    portCont(4, 'selector.weight', 0, 1000),
    portCont(5, 'stage3d.cam_follow', 0, 1000),
  ];
  const defaultPorts: Record<PortId, Scalar> = {
    1: 140,
    2: 860,
    3: 0,
    4: 900,
    5: 680,
  };

  // Real v9.1 Multiverse ActionTimelines forked from Frame 0 + First-Class FrameSelector!
  const matters: Matter[] = [
    { kind: 'actionTimeline', id: 40, name: 'MainTimeline', isMainDefault: true, parentOrigin: null, cursorTick: 140, durationTicks: TICKS_PER_SECOND * 2, looping: true, topoEpoch: 0 },
    {
      kind: 'actionTimeline',
      id: 41,
      name: 'Groove_Warmup',
      isMainDefault: false,
      parentOrigin: [40, 0],
      cursorTick: 140,
      durationTicks: 1000,
      looping: true,
      topoEpoch: 0,
      tracks: [
        {
          target: { kind: 'portValue', portId: 'dance.amp' },
          domain: 'isomorphic',
          keys: [
            { tick: 0, value: { kind: 'scalar', value: 420 }, easing: { kind: 'cubicBezier', x1: 250, y1: 100, x2: 250, y2: 1000 } },
            { tick: 500, value: { kind: 'scalar', value: 940 }, easing: { kind: 'cubicBezier', x1: 420, y1: 0, x2: 580, y2: 1000 } },
            { tick: 1000, value: { kind: 'scalar', value: 420 }, easing: { kind: 'linear' } },
          ],
        },
        {
          target: { kind: 'sceneVisible', nodeId: scene.children[0]?.id ?? scene.id },
          domain: 'heteromorphic',
          keys: [
            { tick: 0, value: { kind: 'bool', value: true }, easing: { kind: 'step' } },
            { tick: 650, value: { kind: 'bool', value: false }, easing: { kind: 'step' } },
            { tick: 850, value: { kind: 'bool', value: true }, easing: { kind: 'step' } },
          ],
        },
      ],
    },
    { kind: 'actionTimeline', id: 42, name: 'Spin_Sleeves', isMainDefault: false, parentOrigin: [40, 0], cursorTick: 140, durationTicks: 1000, looping: true, topoEpoch: 0 },
    { kind: 'actionTimeline', id: 43, name: 'Camera_HitBeat', isMainDefault: false, parentOrigin: [40, 0], cursorTick: 140, durationTicks: 1000, looping: true, topoEpoch: 0 },
    {
      kind: 'frameSelector',
      id: 44,
      name: 'Dance_Selector',
      targetTimeline: 41,
      frameTick: 140,
      minTick: 0,
      maxTick: 1000,
      weight: 900,
      entries: [
        { timelineId: 40, frameTick: 140, weight: 0, minTick: 0, maxTick: 1000 },
        { timelineId: 41, frameTick: 140, weight: 900, minTick: 0, maxTick: 1000 },
        { timelineId: 42, frameTick: 140, weight: 0, minTick: 0, maxTick: 1000 },
        { timelineId: 43, frameTick: 140, weight: 0, minTick: 0, maxTick: 1000 },
      ],
      collapseMode: 'simplex',
    },
    {
      kind: 'skeleton',
      id: 45,
      numVariants: 3,
      activeVariant: 0,
      jointAngles: [0, 0, 0, 0],
      boneRadii: [215, 205, 225, 225],
      bendSigns: [true, false, true, false],
    },
  ];
  const warpEdges: WarpEdge[] = [
    { driver: 40, target: 41 },
    { driver: 40, target: 42 },
    { driver: 40, target: 43 },
    { driver: 44, target: 41 },
    { driver: 44, target: 42 },
    { driver: 44, target: 43 },
    { driver: 44, target: 45 },
  ];
  const warpRank: Record<number, number> = { 40: 0, 44: 0, 41: 1, 42: 1, 43: 1, 45: 2 };

  const world = finalizeFlagshipWorld(
    'showcase/multiverse_dance',
    b,
    scene,
    publicPorts,
    defaultPorts,
    matters,
    warpEdges,
    warpRank,
  );

  const rigSpec: DeclarativeRigSpec = {
    tags: b.buildTags(),
    multiverseDance: {
      tickPort: 1,
      ampPort: 2,
      clipPort: 3,
      blendWeightPort: 4,
      camFollowPort: 5,
      skeletonMatterId: 45,
    },
  };

  return { world, rigSpec };
}

// ---------------------------------------------------------------------------
// 5. Flagship 04: 苍穹骑士 — 人机共创闭环 + 造车/开车权限 + v1→v2 圣羽重绘升级
// ---------------------------------------------------------------------------

function buildAegisKnightVariant(isV2: boolean): { world: WorldStateV9; rigSpec: DeclarativeRigSpec } {
  const b = new IllustrationBuilder();

  // Optional v2 Radiant Seraphic Wing Array (6 layered translucent plasma plumes!)
  const wingFaces: FaceId[] = [];
  const wingGlowStrokes: EdgeId[] = [];
  if (isV2) {
    const wingSpecs = [
      { side: -1, y0: -240, y1: -690, x1: -880, w: 120, c0: '#fef08a', c1: '#38bdf8' },
      { side: -1, y0: -140, y1: -410, x1: -960, w: 115, c0: '#fde047', c1: '#0284c7' },
      { side: -1, y0: -35, y1: -110, x1: -840, w: 100, c0: '#7dd3fc', c1: '#6366f1' },
      { side: 1, y0: -240, y1: -690, x1: 880, w: 120, c0: '#fef08a', c1: '#38bdf8' },
      { side: 1, y0: -140, y1: -410, x1: 960, w: 115, c0: '#fde047', c1: '#0284c7' },
      { side: 1, y0: -35, y1: -110, x1: 840, w: 100, c0: '#7dd3fc', c1: '#6366f1' },
    ];
    for (const ws of wingSpecs) {
      const mx = ws.x1 * 0.54;
      const my = (ws.y0 + ws.y1) * 0.5 - 65;
      wingFaces.push(
        b.addHairLock(
          {
            rootL: [ws.side * 120, ws.y0 - 45],
            rootR: [ws.side * 145, ws.y0 + 55],
            midL: [mx, my - ws.w * 0.6],
            midR: [mx * 0.92, my + ws.w * 0.7],
            tip: [ws.x1, ws.y1],
            colorRoot: rgba(ws.c0, 0.92),
            colorMid: rgba(ws.c1, 0.85),
            colorTip: rgba('#ffffff', 0.96),
          },
          { group: 'knight.wings', depthZ: -0.6 },
        ),
      );
      wingGlowStrokes.push(
        ...b.addTaperedStroke(
          [
            { x: ws.side * 130, y: ws.y0, rho: 95, c: rgba('#fef08a', 0.9) },
            { x: mx, y: my, rho: 75, c: rgba('#38bdf8', 0.85) },
            { x: ws.x1, y: ws.y1, rho: -110, c: rgba('#ffffff', 0.7) },
          ],
          { group: 'knight.wings', depthZ: -0.58 },
        ),
      );
    }
  }

  // Flowing Two-Layer Cloak (shared center fold seam)
  const cloak = b.addSharedSplitRegion(
    [
      { x: 0, y: -220, rho: 20, cL: rgba(isV2 ? '#b91c1c' : '#1e3a8a'), cR: rgba(isV2 ? '#7f1d1d' : '#172554'), softness: 3.0 },
      { x: -18, y: 310, rho: 35, cL: rgba(isV2 ? '#991b1b' : '#1e40af'), cR: rgba(isV2 ? '#450a0a' : '#0f172a'), softness: 3.0 },
      { x: 10, y: 880, rho: 40, cL: rgba(isV2 ? '#dc2626' : '#1d4ed8'), cR: rgba(isV2 ? '#7f1d1d' : '#1e1b4b'), softness: 3.0 },
    ],
    [
      { x: -560, y: 845, rho: 45, cL: rgba(isV2 ? '#ef4444' : '#2563eb') },
      { x: -495, y: 245, rho: 40, cL: rgba(isV2 ? '#b91c1c' : '#1d4ed8') },
      { x: -290, y: -230, rho: 25, cL: rgba(isV2 ? '#991b1b' : '#1e3a8a') },
    ],
    [
      { x: 290, y: -230, rho: 25, cL: rgba(isV2 ? '#7f1d1d' : '#172554') },
      { x: 495, y: 245, rho: 40, cL: rgba(isV2 ? '#7f1d1d' : '#1e3a8a') },
      { x: 560, y: 845, rho: 45, cL: rgba(isV2 ? '#450a0a' : '#0f172a') },
    ],
    { groupLeft: 'knight.cloak', groupRight: 'knight.cloak', depthZ: -0.35 },
  );

  // Sculpted Shared-Edge Chest Cuirass
  const armor = b.addSharedSplitRegion(
    [
      { x: 0, y: -275, rho: 25, cL: rgba(isV2 ? '#f8fafc' : '#cbd5e1'), cR: rgba(isV2 ? '#cbd5e1' : '#64748b'), softness: 2.2 },
      { x: 0, y: 35, rho: 35, cL: rgba(isV2 ? '#e2e8f0' : '#94a3b8'), cR: rgba(isV2 ? '#94a3b8' : '#475569'), softness: 2.2 },
      { x: 0, y: 365, rho: 25, cL: rgba(isV2 ? '#94a3b8' : '#64748b'), cR: rgba(isV2 ? '#475569' : '#334155'), softness: 2.2 },
    ],
    [
      { x: -188, y: 315, rho: 25, cL: rgba(isV2 ? '#cbd5e1' : '#64748b') },
      { x: -275, y: -25, rho: 35, cL: rgba(isV2 ? '#f1f5f9' : '#94a3b8') },
      { x: -255, y: -248, rho: 30, cL: rgba(isV2 ? '#ffffff' : '#cbd5e1') },
    ],
    [
      { x: 255, y: -248, rho: 30, cL: rgba(isV2 ? '#cbd5e1' : '#64748b') },
      { x: 275, y: -25, rho: 35, cL: rgba(isV2 ? '#94a3b8' : '#475569') },
      { x: 188, y: 315, rho: 25, cL: rgba(isV2 ? '#64748b' : '#334155') },
    ],
    { groupLeft: 'knight.armor', groupRight: 'knight.armor', depthZ: 0.1 },
  );

  // Chest Energy Core & Golden Trim
  const chestCore = b.addSmoothOval(
    0,
    -58,
    56,
    72,
    { top: rgba('#e0f2fe'), right: rgba('#38bdf8'), bot: rgba('#0284c7'), left: rgba('#7dd3fc') },
    { kind: 'diffusionHarmonic' },
    { group: 'knight.glow', depthZ: 0.25 },
  );

  // Armored Pauldrons (Left & Right — pre-tagged for humanProtected contour locks!)
  const pauldronL = b.addOrganicLoop(
    [
      { x: -215, y: -280, rho: 25, cL: rgba(isV2 ? '#fef08a' : '#e2e8f0') },
      { x: -460, y: -210, rho: 45, cL: rgba(isV2 ? '#f59e0b' : '#94a3b8') },
      { x: -500, y: -28, rho: 40, cL: rgba(isV2 ? '#b45309' : '#475569') },
      { x: -245, y: -58, rho: 20, cL: rgba(isV2 ? '#fde047' : '#cbd5e1') },
    ],
    { kind: 'diffusionHarmonic' },
    { group: 'knight.pauldron', depthZ: 0.2 },
  );
  const pauldronR = b.addOrganicLoop(
    [
      { x: 215, y: -280, rho: 25, cL: rgba(isV2 ? '#f59e0b' : '#94a3b8') },
      { x: 245, y: -58, rho: 20, cL: rgba(isV2 ? '#b45309' : '#475569') },
      { x: 500, y: -28, rho: 40, cL: rgba(isV2 ? '#78350f' : '#334155') },
      { x: 460, y: -210, rho: 45, cL: rgba(isV2 ? '#d97706' : '#64748b') },
    ],
    { kind: 'diffusionHarmonic' },
    { group: 'knight.pauldron', depthZ: 0.2 },
  );

  // Forged Energy Greatsword (Upgraded twin-core golden blade in v2!)
  const swordBlade = b.addOrganicLoop(
    [
      { x: 490, y: 120, rho: 15, cL: rgba(isV2 ? '#fef08a' : '#e0f2fe') },
      { x: 560, y: 120, rho: 15, cL: rgba(isV2 ? '#fbbf24' : '#38bdf8') },
      { x: 645, y: -565, rho: 10, cL: rgba(isV2 ? '#fde047' : '#7dd3fc') },
      { x: 590, y: -790, rho: -90, cL: rgba('#ffffff') },
      { x: 525, y: -575, rho: 10, cL: rgba(isV2 ? '#fef9c3' : '#bae6fd') },
    ],
    { kind: 'diffusionHarmonic' },
    { group: 'knight.sword', depthZ: 0.28 },
  ).faceId;
  const swordAura = b.addTaperedStroke(
    [
      { x: 525, y: 95, rho: 150, c: rgba(isV2 ? '#fbbf24' : '#38bdf8', 0.85) },
      { x: 585, y: -520, rho: 175, c: rgba(isV2 ? '#fef08a' : '#7dd3fc', 0.92) },
      { x: 590, y: -810, rho: -80, c: rgba('#ffffff', 0.95) },
    ],
    { group: 'knight.glow', depthZ: 0.32 },
  );
  const swordGuard = b.addTaperedStroke(
    [
      { x: 395, y: 112, rho: 115, c: rgba(isV2 ? '#f59e0b' : '#94a3b8') },
      { x: 525, y: 145, rho: 145, c: rgba(isV2 ? '#fef08a' : '#e2e8f0') },
      { x: 655, y: 112, rho: 115, c: rgba(isV2 ? '#d97706' : '#64748b') },
    ],
    { group: 'knight.sword', depthZ: 0.34 },
  );

  // Sculpted Shared-Edge Armored Helmet + Crown Crest + Glowing Visor
  const helm = b.addSharedSplitRegion(
    [
      { x: 0, y: -710, rho: 15, cL: rgba(isV2 ? '#fef08a' : '#f1f5f9'), cR: rgba(isV2 ? '#f59e0b' : '#94a3b8'), softness: 2.0 },
      { x: 0, y: -465, rho: 20, cL: rgba(isV2 ? '#ffffff' : '#cbd5e1'), cR: rgba(isV2 ? '#cbd5e1' : '#64748b'), softness: 2.0 },
      { x: 0, y: -275, rho: 15, cL: rgba(isV2 ? '#cbd5e1' : '#94a3b8'), cR: rgba(isV2 ? '#64748b' : '#475569'), softness: 2.0 },
    ],
    [
      { x: -135, y: -335, rho: 15, cL: rgba(isV2 ? '#e2e8f0' : '#94a3b8') },
      { x: -205, y: -510, rho: 25, cL: rgba(isV2 ? '#f8fafc' : '#cbd5e1') },
      { x: -145, y: -670, rho: 20, cL: rgba(isV2 ? '#fef08a' : '#f1f5f9') },
    ],
    [
      { x: 145, y: -670, rho: 20, cL: rgba(isV2 ? '#f59e0b' : '#94a3b8') },
      { x: 205, y: -510, rho: 25, cL: rgba(isV2 ? '#94a3b8' : '#64748b') },
      { x: 135, y: -335, rho: 15, cL: rgba(isV2 ? '#64748b' : '#475569') },
    ],
    { groupLeft: 'knight.helm', groupRight: 'knight.helm', depthZ: 0.4 },
  );

  const visor = b.addOrganicLoop(
    [
      { x: -158, y: -515, rho: -90, cL: rgba('#38bdf8') },
      { x: 0, y: -482, rho: -90, cL: rgba('#e0f2fe') },
      { x: 158, y: -515, rho: -90, cL: rgba('#0284c7') },
      { x: 122, y: -445, rho: -90, cL: rgba('#38bdf8') },
      { x: 0, y: -425, rho: -90, cL: rgba('#ffffff') },
      { x: -122, y: -445, rho: -90, cL: rgba('#7dd3fc') },
    ],
    { kind: 'diffusionHarmonic' },
    { group: 'knight.glow', depthZ: 0.48 },
  ).faceId;

  const crownFinL = b.addTaperedStroke(
    [
      { x: -135, y: -635, rho: 110, c: rgba(isV2 ? '#fef08a' : '#38bdf8') },
      { x: -245, y: -740, rho: 125, c: rgba(isV2 ? '#fbbf24' : '#7dd3fc') },
      { x: -335, y: -845, rho: -100, c: rgba('#ffffff') },
    ],
    { group: 'knight.helm', depthZ: 0.46 },
  );
  const crownFinR = b.addTaperedStroke(
    [
      { x: 135, y: -635, rho: 110, c: rgba(isV2 ? '#fbbf24' : '#0284c7') },
      { x: 245, y: -740, rho: 125, c: rgba(isV2 ? '#f59e0b' : '#38bdf8') },
      { x: 335, y: -845, rho: -100, c: rgba('#e0f2fe') },
    ],
    { group: 'knight.helm', depthZ: 0.46 },
  );

  const sceneChildren: SceneNode[] = [];
  if (isV2 && wingFaces.length > 0) {
    sceneChildren.push(b.faceNode(wingFaces, { blend: 'screen', opacity: 860 }));
    sceneChildren.push(b.edgeNode(wingGlowStrokes, { blend: 'add', opacity: 920 }));
  }
  sceneChildren.push(
    b.faceNode([cloak.faceLeft, cloak.faceRight]),
    b.faceNode([armor.faceLeft, armor.faceRight]),
    b.faceNode([chestCore], { blend: 'add', opacity: 900 }),
    b.faceNode([pauldronL.faceId, pauldronR.faceId]),
    b.faceNode([swordBlade]),
    b.edgeNode(swordAura, { blend: 'add', opacity: 880 }),
    b.edgeNode(swordGuard),
    b.faceNode([helm.faceLeft, helm.faceRight]),
    b.faceNode([visor], { blend: 'add', opacity: 950 }),
    b.edgeNode([...crownFinL, ...crownFinR]),
  );
  const scene = b.groupNode(sceneChildren);

  const publicPorts: PortSpec[] = [
    portCont(1, 'cape.wind', -800, 1000),
    portCont(2, 'visor.energy', 150, 1000),
    portFin(3, 'combat.stance', 3),
    portFin(4, 'armor.palette', 3),
    portCont(5, 'stage.tempo', 0, 1000),
  ];
  const defaultPorts: Record<PortId, Scalar> = {
    1: 420,
    2: 820,
    3: 0,
    4: 0,
    5: 620,
  };

  // Pre-lock 3 hero contour vertices (helm crest + L/R pauldrons) as humanProtected!
  const protectedVerts: VertexId[] = [
    helm.seamVertexIds[0],
    pauldronL.vertexIds[1],
    pauldronR.vertexIds[3],
  ];

  const world = finalizeFlagshipWorld(
    'showcase/aegis_cocreate',
    b,
    scene,
    publicPorts,
    defaultPorts,
    [],
    [],
    {},
    protectedVerts,
  );

  const rigSpec: DeclarativeRigSpec = {
    tags: b.buildTags(),
    knightCoCreate: {
      windPort: 1,
      energyPort: 2,
      stancePort: 3,
      themePort: 4,
      tempoPort: 5,
    },
  };

  return { world, rigSpec };
}

// ---------------------------------------------------------------------------
// 6. Flagship 05: 谐波羽翼 — 声明式无环 WarpDAG 代码联动 + CPU/GPU 同构压测
// ---------------------------------------------------------------------------

function buildHarmonicWings(densityTier = 0): { world: WorldStateV9; rigSpec: DeclarativeRigSpec } {
  const b = new IllustrationBuilder();
  const tier = Math.max(0, Math.min(2, Math.round(densityTier)));
  const featherCount = tier === 2 ? 15 : tier === 1 ? 11 : 7;
  const pivotX = -170;
  const pivotY = 0;

  // --- Driver Node 1: Master Tension Curve A (Left Arc — Drag to Drive Whole Wing!) ---
  const masterEdges = b.addTaperedStroke(
    [
      { x: -720, y: -580, rho: 145, c: rgba('#fbbf24') },
      { x: -640, y: 0, rho: 185, c: rgba('#fef08a') },
      { x: -720, y: 580, rho: 145, c: rgba('#f59e0b') },
    ],
    { group: 'dag.masterA', depthZ: 0.6 },
  );

  // --- Driven Node 2: Multi-Tier Symmetric Feather/Wing Array B ---
  const featherFaces: FaceId[] = [];
  const veinEdges: EdgeId[] = [];
  for (let i = 0; i < featherCount; i++) {
    const frac = i / (featherCount - 1);
    const angle = (-68 + frac * 136) * (Math.PI / 180);
    const distScale = 1 - Math.abs(frac - 0.5) * 0.42;
    const len = 840 * distScale;
    const halfSpread = (0.14 - tier * 0.025) * distScale;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);

    const tipX = pivotX + cosA * len;
    const tipY = pivotY + sinA * len;
    const midR = len * 0.54;
    const midLX = pivotX + Math.cos(angle - halfSpread) * midR;
    const midLY = pivotY + Math.sin(angle - halfSpread) * midR;
    const midRX = pivotX + Math.cos(angle + halfSpread) * midR;
    const midRY = pivotY + Math.sin(angle + halfSpread) * midR;

    const cRoot = mixRgba(rgba('#38bdf8'), rgba('#a855f7'), frac);
    const cMid = mixRgba(rgba('#0ea5e9'), rgba('#6366f1'), frac);
    const cTip = mixRgba(rgba('#bae6fd'), rgba('#f472b6'), frac);

    featherFaces.push(
      b.addHairLock(
        {
          rootL: [pivotX + Math.cos(angle - 0.14) * 105, pivotY + Math.sin(angle - 0.14) * 105],
          rootR: [pivotX + Math.cos(angle + 0.14) * 105, pivotY + Math.sin(angle + 0.14) * 105],
          midL: [midLX, midLY],
          midR: [midRX, midRY],
          tip: [tipX, tipY],
          colorRoot: cRoot,
          colorMid: cMid,
          colorTip: cTip,
        },
        { group: 'dag.drivenB', depthZ: 0.2 },
      ),
    );

    veinEdges.push(
      ...b.addTaperedStroke(
        [
          { x: pivotX + cosA * 125, y: pivotY + sinA * 125, rho: 50, c: rgba('#ffffff', 0.72) },
          { x: pivotX + cosA * (len * 0.62), y: pivotY + sinA * (len * 0.62), rho: 25, c: cTip },
          { x: tipX, y: tipY, rho: -140, c: rgba('#ffffff', 0.9) },
        ],
        { group: 'dag.drivenB', depthZ: 0.28 },
      ),
    );
  }

  // --- Driven Node 3: Concentric Harmonic Energy Halo C ---
  const coreOuter = b.addSmoothOval(
    pivotX,
    pivotY,
    132,
    132,
    { top: rgba('#7dd3fc'), right: rgba('#38bdf8'), bot: rgba('#818cf8'), left: rgba('#bae6fd') },
    { kind: 'diffusionHarmonic' },
    { group: 'dag.drivenB', depthZ: 0.4 },
  );
  const coreInner = b.addSmoothOval(
    pivotX,
    pivotY,
    66,
    66,
    { top: rgba('#ffffff'), right: rgba('#e0f2fe'), bot: rgba('#38bdf8'), left: rgba('#ffffff') },
    { kind: 'diffusionHarmonic' },
    { group: 'dag.drivenB', depthZ: 0.46 },
  );

  const scene = b.groupNode([
    b.faceNode(featherFaces),
    b.edgeNode(veinEdges, { blend: 'screen', opacity: 840 }),
    b.faceNode([coreOuter]),
    b.faceNode([coreInner], { blend: 'add', opacity: 920 }),
    b.edgeNode(masterEdges, { blend: 'add', opacity: 960 }),
  ]);

  const publicPorts: PortSpec[] = [
    portCont(1, 'curveA.bend', -1000, 1000),
    portCont(2, 'dag.thick_gain', 0, 1000),
    portCont(3, 'dag.fan_gain', 0, 1000),
    portCont(4, 'dag.hue_gain', 0, 1000),
    portFin(5, 'bench.density_tier', 3),
  ];
  const defaultPorts: Record<PortId, Scalar> = {
    1: 420,
    2: 740,
    3: 800,
    4: 620,
    5: tier,
  };

  // Strict Acyclic WarpDAG edges: CurveA(1) -> FeathersB(2) -> HaloC(3)
  const warpEdges: WarpEdge[] = [
    { driver: 1, target: 2 },
    { driver: 2, target: 3 },
  ];
  const warpRank: Record<number, number> = { 1: 0, 2: 1, 3: 2 };

  const world = finalizeFlagshipWorld(
    'showcase/harmonic_wings',
    b,
    scene,
    publicPorts,
    defaultPorts,
    [],
    warpEdges,
    warpRank,
  );

  const rigSpec: DeclarativeRigSpec = {
    tags: b.buildTags(),
    warpDagFormula: {
      bendPort: 1,
      thickPort: 2,
      fanPort: 3,
      huePort: 4,
      densityPort: 5,
      masterGroup: 'dag.masterA',
      drivenGroup: 'dag.drivenB',
      pivot: [pivotX, pivotY],
      particleCapacity: 96,
    },
  };

  return { world, rigSpec };
}

// ---------------------------------------------------------------------------
// 7. Flagship 06: 精确 3D · 刚体载波 ⊕ 协变残差（理论证明与实证）
// ---------------------------------------------------------------------------

function buildExact3DProof(): { world: WorldStateV9; rigSpec: DeclarativeRigSpec } {
  const b = new IllustrationBuilder();
  const vertices3D: Record<VertexId, Exact3DVertexDatum> = {};
  const edgeCtrls3D: Record<EdgeId, Exact3DVertexDatum> = {};
  const faces3D: Exact3DFaceMeta[] = [];
  const wireEdges: Array<readonly [VertexId, VertexId, string]> = [];
  const landmarks: Exact3DLandmarkSpec[] = [];

  // Smooth odd-symmetric artistic deformation field (0 at rest 0°; tests Thm 5.5 & 5.6)
  const makeArt = (x0: number, y0: number, z0: number): Exact3DVertexDatum => {
    const yn = y0 / 320;
    const xn = x0 / 320;
    return {
      x0,
      y0,
      z0,
      artHx: Number((0.45 * yn * yn - 0.15).toFixed(3)),
      artHy: Number((-0.65 * xn).toFixed(3)),
      artVx: Number((0.55 * yn).toFixed(3)),
      artVy: Number((0.42 * xn * xn - 0.2).toFixed(3)),
    };
  };

  // Helper to add a closed 3D planar quad/polygon face with exact 3D vertex tracking
  const addQuad3D = (
    corners: readonly (readonly [number, number, number])[],
    colors: readonly ReturnType<typeof rgba>[],
    group: string,
    normal3D: readonly [number, number, number],
    cullBackface = false,
    rho = -140,
  ): { faceId: FaceId; vids: VertexId[] } => {
    const pts = corners.map(([x, y], idx) => ({
      x,
      y,
      rho,
      cL: colors[idx % colors.length],
    }));
    const res = b.addOrganicLoop(
      pts,
      { kind: 'diffusionHarmonic' },
      { group, tension: 0.0 },
    );
    res.vertexIds.forEach((vid, idx) => {
      const [x0, y0, z0] = corners[idx];
      vertices3D[vid] = makeArt(x0, y0, z0);
    });
    const cx = corners.reduce((s, p) => s + p[0], 0) / corners.length;
    const cy = corners.reduce((s, p) => s + p[1], 0) / corners.length;
    const cz = corners.reduce((s, p) => s + p[2], 0) / corners.length;
    faces3D.push({
      faceId: res.faceId,
      group,
      center3D: [cx, cy, cz],
      normal3D,
      cullBackface,
    });
    for (let i = 0; i < res.vertexIds.length; i++) {
      const vA = res.vertexIds[i];
      const vB = res.vertexIds[(i + 1) % res.vertexIds.length];
      wireEdges.push([vA, vB, group]);
    }
    return { faceId: res.faceId, vids: res.vertexIds };
  };

  // --- A. Precision Architectural Cube Core (6 closed faces, side = 460) ---
  const S = 230;
  const frontFace = addQuad3D(
    [
      [-S, -S, S],
      [S, -S, S],
      [S, S, S],
      [-S, S, S],
    ],
    [rgba('#38bdf8', 0.9), rgba('#0ea5e9', 0.9), rgba('#1e3a5f', 0.92), rgba('#0f2744', 0.92)],
    'cube.front',
    [0, 0, 1],
    true,
    -135,
  );
  const backFace = addQuad3D(
    [
      [S, -S, -S],
      [-S, -S, -S],
      [-S, S, -S],
      [S, S, -S],
    ],
    [rgba('#1e293b', 0.92), rgba('#172554', 0.92), rgba('#0f172a', 0.94), rgba('#111827', 0.94)],
    'cube.back',
    [0, 0, -1],
    true,
    -135,
  );
  const rightFace = addQuad3D(
    [
      [S, -S, S],
      [S, -S, -S],
      [S, S, -S],
      [S, S, S],
    ],
    [rgba('#2dd4bf', 0.88), rgba('#0f766e', 0.9), rgba('#115e59', 0.92), rgba('#134e4a', 0.92)],
    'cube.right',
    [1, 0, 0],
    true,
    -135,
  );
  const leftFace = addQuad3D(
    [
      [-S, -S, -S],
      [-S, -S, S],
      [-S, S, S],
      [-S, S, -S],
    ],
    [rgba('#6366f1', 0.86), rgba('#4338ca', 0.88), rgba('#312e81', 0.92), rgba('#1e1b4b', 0.92)],
    'cube.left',
    [-1, 0, 0],
    true,
    -135,
  );
  const topFace = addQuad3D(
    [
      [-S, -S, -S],
      [S, -S, -S],
      [S, -S, S],
      [-S, -S, S],
    ],
    [rgba('#bae6fd', 0.9), rgba('#7dd3fc', 0.9), rgba('#38bdf8', 0.9), rgba('#0284c7', 0.9)],
    'cube.top',
    [0, -1, 0],
    true,
    -135,
  );
  const botFace = addQuad3D(
    [
      [-S, S, S],
      [S, S, S],
      [S, S, -S],
      [-S, S, -S],
    ],
    [rgba('#1e293b', 0.92), rgba('#0f172a', 0.94), rgba('#0a0f19', 0.95), rgba('#0f172a', 0.94)],
    'cube.bottom',
    [0, 1, 0],
    true,
    -135,
  );

  // Inner calibrated dial face recessed on +Z face (adds visual richness & exact 3D coplanarity)
  const dialR = 115;
  const frontDial = addQuad3D(
    [
      [0, -dialR, S + 16],
      [dialR, 0, S + 16],
      [0, dialR, S + 16],
      [-dialR, 0, S + 16],
    ],
    [rgba('#f8fafc', 0.92), rgba('#7dd3fc', 0.88), rgba('#0ea5e9', 0.88), rgba('#e0f2fe', 0.92)],
    'cube.dial',
    [0, 0, 1],
    true,
    -145,
  );

  // --- B. Asymmetric Brass Gnomon / Sundial Arm (Dramatic X0*sin(a)*sin(b) proof!) ---
  const gnomonBase = addQuad3D(
    [
      [90, -110, S + 18],
      [185, -110, S + 18],
      [185, -20, S + 18],
      [90, -20, S + 18],
    ],
    [rgba('#fbbf24', 0.94), rgba('#f59e0b', 0.94), rgba('#b45309', 0.94), rgba('#d97706', 0.94)],
    'gnomon.base',
    [0, 0, 1],
    false,
    -145,
  );
  const gnomonFinA = addQuad3D(
    [
      [135, -90, S + 20],
      [395, -285, 395],
      [185, -25, S + 20],
    ],
    [rgba('#fde68a', 0.95), rgba('#f59e0b', 0.96), rgba('#92400e', 0.94)],
    'gnomon.finA',
    [0.5, -0.5, 0.7],
    false,
    -150,
  );
  const gnomonFinB = addQuad3D(
    [
      [95, -105, S + 20],
      [395, -285, 395],
      [135, -90, S + 20],
    ],
    [rgba('#fef3c7', 0.95), rgba('#fbbf24', 0.96), rgba('#b45309', 0.94)],
    'gnomon.finB',
    [-0.4, -0.7, 0.6],
    false,
    -150,
  );

  // --- C. Secondary Counter-Beacon on (-X, +Y, -Z) so depth disparity is symmetric & unmistakable ---
  const beaconFin = addQuad3D(
    [
      [-S - 18, 60, -140],
      [-370, 195, -310],
      [-S - 18, 175, -60],
    ],
    [rgba('#a78bfa', 0.92), rgba('#7c3aed', 0.94), rgba('#4c1d95', 0.94)],
    'beacon.fin',
    [-0.7, 0.4, -0.6],
    false,
    -150,
  );

  // --- D. Stepped Architectural Base Plinths (under Y = +230) ---
  const plinthY1 = 278;
  const plinthS = 290;
  const plinthTop = addQuad3D(
    [
      [-plinthS, plinthY1, -plinthS],
      [plinthS, plinthY1, -plinthS],
      [plinthS, plinthY1, plinthS],
      [-plinthS, plinthY1, plinthS],
    ],
    [rgba('#334155', 0.85), rgba('#475569', 0.85), rgba('#1e293b', 0.88), rgba('#0f172a', 0.88)],
    'plinth.plate',
    [0, -1, 0],
    false,
    -150,
  );

  // --- E. 3D Faceted Equatorial Gyro Ring (12 segments at Y = 0, radius = 435) ---
  const ringR = 435;
  const ringW = 42;
  const ringSegs = 12;
  const ringFaceIds: FaceId[] = [];
  for (let i = 0; i < ringSegs; i++) {
    const a0 = (i / ringSegs) * Math.PI * 2;
    const a1 = ((i + 1) / ringSegs) * Math.PI * 2;
    const rIn = ringR - ringW * 0.5;
    const rOut = ringR + ringW * 0.5;
    const yBand = Math.sin(a0) * 18; // subtle tilt for architectural visual depth
    const yBand1 = Math.sin(a1) * 18;
    const cBright = i % 2 === 0 ? '#7dd3fc' : '#38bdf8';
    const cDark = i % 2 === 0 ? '#0284c7' : '#0369a1';
    const seg = addQuad3D(
      [
        [Math.cos(a0) * rIn, yBand, Math.sin(a0) * rIn],
        [Math.cos(a0) * rOut, yBand, Math.sin(a0) * rOut],
        [Math.cos(a1) * rOut, yBand1, Math.sin(a1) * rOut],
        [Math.cos(a1) * rIn, yBand1, Math.sin(a1) * rIn],
      ],
      [rgba(cBright, 0.82), rgba(cDark, 0.86), rgba(cDark, 0.86), rgba(cBright, 0.82)],
      `gyro.eq.${i}`,
      [0, -1, 0],
      false,
      -170,
    );
    ringFaceIds.push(seg.faceId);
  }

  // --- F. Register Key Landmark Vertices for Live Theorem Witness Readout ---
  landmarks.push(
    { id: 'gnomon_tip', label: '日晷尖端 (极大斜角)', vertexId: gnomonFinA.vids[1] },
    { id: 'cube_frt', label: '立方右上前角', vertexId: frontFace.vids[1] },
    { id: 'beacon_tip', label: '反置尾标', vertexId: beaconFin.vids[1] },
    { id: 'cube_flt', label: '立方左上前角', vertexId: frontFace.vids[0] },
    { id: 'dial_top', label: '前盘顶点', vertexId: frontDial.vids[0] },
  );

  // Build SceneTree where each 3D face sits inside its own single-face SceneNode
  // so Module F can dynamically sort them back-to-front by live rotated Z!
  const allSingleFaceEntries: Array<{ id: number; faceId: FaceId; blend?: 'normal' | 'add' }> = [
    { id: 10, faceId: plinthTop.faceId },
    { id: 11, faceId: backFace.faceId },
    { id: 12, faceId: botFace.faceId },
    { id: 13, faceId: leftFace.faceId },
    { id: 14, faceId: rightFace.faceId },
    { id: 15, faceId: topFace.faceId },
    { id: 16, faceId: frontFace.faceId },
    { id: 17, faceId: frontDial.faceId },
    { id: 18, faceId: gnomonBase.faceId },
    { id: 19, faceId: gnomonFinA.faceId },
    { id: 20, faceId: gnomonFinB.faceId },
    { id: 21, faceId: beaconFin.faceId },
  ];
  ringFaceIds.forEach((fid, idx) => {
    allSingleFaceEntries.push({ id: 30 + idx, faceId: fid });
  });

  const scene: SceneNode = {
    id: 1,
    visible: true,
    opacity: 1000,
    blend: 'normal',
    clipFace: null,
    payload: { kind: 'empty' },
    children: allSingleFaceEntries.map((entry) => ({
      id: entry.id,
      visible: true,
      opacity: 1000,
      blend: entry.blend ?? 'normal',
      clipFace: null,
      payload: { kind: 'faces', faceIds: [entry.faceId] },
      children: [],
    })),
  };

  const publicPorts: PortSpec[] = [
    portCont(1, 'view.yaw_deg', -1000, 1000),
    portCont(2, 'view.pitch_deg', -1000, 1000),
    portFin(3, 'proof.mode', 3),
    portCont(4, 'proof.artistic_delta', 0, 1000),
    portFin(5, 'proof.depth_mode', 3),
    portFin(6, 'proof.case_preset', 3),
    portCont(7, 'proof.perspective', 0, 1000),
  ];

  const defaultPorts: Record<PortId, Scalar> = {
    1: 520,  // ~46.8° yaw (oblique angle immediately exposes naive 2D cross-term error!)
    2: 480,  // ~36.0° pitch
    3: 0,    // Overlay Error Field
    4: 0,    // Pure rigid 3D projection (exact 0 error!)
    5: 0,    // Closed-form least-squares estZOrtho
    6: 0,    // Preset 0: Precision Orrery Cube
    7: 0,    // Pure orthographic matching Lean rotXYF / estZOrtho exactly
  };

  const matters: Matter[] = [
    {
      kind: 'stage3D',
      id: 1,
      camX: 0,
      camY: 0,
      camZ: 1400,
      camYaw: 520,
      camPitch: 480,
      focusDist: 1400,
      zNear: 200,
    },
    {
      kind: 'sphereRig',
      id: 2,
      yaw: 520,
      pitch: 480,
      roll: 0,
      anchorCount: 4,
      blendMode: { kind: 'isomorphic', weights: oneHotSimplex(4, 0) },
    },
    {
      kind: 'actionTimeline',
      id: 10,
      name: 'Main_Proof',
      parentOrigin: null,
      isMainDefault: true,
      cursorTick: 0,
      durationTicks: 1000,
      looping: true,
      topoEpoch: 0,
    },
    {
      kind: 'actionTimeline',
      id: 11,
      name: 'OrthoView_H',
      parentOrigin: [10, 0],
      isMainDefault: false,
      cursorTick: 520,
      durationTicks: 1000,
      looping: false,
      topoEpoch: 0,
    },
    {
      kind: 'actionTimeline',
      id: 12,
      name: 'OrthoView_V',
      parentOrigin: [10, 0],
      isMainDefault: false,
      cursorTick: 480,
      durationTicks: 1000,
      looping: false,
      topoEpoch: 0,
    },
    {
      kind: 'frameSelector',
      id: 21,
      name: 'Exact3D_FrameSelector',
      targetTimeline: 11,
      frameTick: 520,
      weight: 1000,
      minTick: 0,
      maxTick: 1000,
      entries: [
        { timelineId: 11, frameTick: 520, weight: 1000, minTick: 0, maxTick: 1000 },
        { timelineId: 12, frameTick: 480, weight: 1000, minTick: 0, maxTick: 1000 },
      ],
      collapseMode: 'additive',
    },
  ];

  const warpEdges: WarpEdge[] = [
    { driver: 2, target: 21 },
    { driver: 21, target: 11 },
    { driver: 21, target: 12 },
  ];
  const warpRank: Record<number, number> = { 2: 0, 21: 1, 11: 2, 12: 2 };

  const world = finalizeFlagshipWorld(
    'showcase/exact_3d_proof',
    b,
    scene,
    publicPorts,
    defaultPorts,
    matters,
    warpEdges,
    warpRank,
  );

  const rigSpec: DeclarativeRigSpec = {
    tags: b.buildTags(),
    exact3DProof: {
      yawPort: 1,
      pitchPort: 2,
      modePort: 3,
      artisticPort: 4,
      depthModePort: 5,
      presetPort: 6,
      perspPort: 7,
      vertices3D,
      edgeCtrls3D,
      faces3D,
      wireEdges,
      landmarks,
      hSampleAnglesRad: [-Math.PI / 3, -Math.PI / 6, Math.PI / 6, Math.PI / 3],
      vSampleAnglesRad: [-Math.PI / 4, Math.PI / 4],
      camDist: 1650,
      zNear: 260,
    },
  };

  return { world, rigSpec };
}

// ---------------------------------------------------------------------------
// 8. Unified Asset Registry (6 Flagship Showcases + 8 Normative @std/* Starters)
// ---------------------------------------------------------------------------

const STD_ANIMATED_SET = new Set<StdStarterId>([
  '@std/particle_fx_emitter',
  '@std/timeline_clip_rig',
  '@std/hair_ribbon_physics',
]);

export const FLAGSHIP_ASSETS: readonly UnifiedAssetDescriptor[] = [
  {
    id: 'showcase/crimson_gallery',
    category: 'flagship',
    index: '01',
    title: '绯夜画廊：高密笔触与 2D 光追',
    shortTitle: '绯夜画廊 · 笔触光追',
    subtitle: '百边共边扩散人物 + 统一 2D 风格化光影汇流 + 单一母线撕裂 (+c/-c ↔ T_L/T_R) + 阶跃显隐不改拓扑',
    axiomProof: '公理 1 + 公理 2 · shared_edge_deform_zero_gap / timeline_topo_invariant / 统一 2D 光追汇流',
    guideHint:
      '拖拽画布暖色主光与青色边缘光手柄观察 2D 软阴影与 2.5D 受光；调节「母线撕裂开合」观察同一条衣襟母线由共边 (+c/-c) 分离为互补双唇 (T_L/T_R)；拖动「阶跃显隐采样」越过 500 观察裂纹线瞬间显隐而 topoEpoch 恒定。',
    defaultCapability: 'builder',
    autoAnimate: true,
    defaultShowGuides: false,
    alwaysShowHandles: true,
    portLabels: {
      1: '暖主光 X',
      2: '暖主光 Y',
      3: '霓虹光 X',
      4: '霓虹光 Y',
      5: '光影画风预设',
      6: '笔触粗细 (ρ)',
      7: '扩散柔度',
      8: '母线撕裂开合 (T_L/T_R)',
      9: '阶跃显隐采样 (topo 不变)',
    },
    discreteLabels: {
      5: ['雨夜绯廊', '琥珀剧场', '冷月青墨'],
    },
    actions: [
      { kind: 'toggle_guides', label: '显示拓扑共边与光路', altLabel: '纯净成品画幅', tone: 'accent' },
      { kind: 'cycle_mood', label: '切换光影画风', tone: 'default', portId: 5, portCount: 3 },
      { kind: 'split_edge', label: '切分选定曲线边', tone: 'default' },
    ],
    quickAction: { kind: 'cycle_mood', label: '切换光影画风', tone: 'accent', portId: 5, portCount: 3 },
    liveReadout: 'lighting_boundary',
    materialize: () => buildCrimsonGallery(),
  },
  {
    id: 'showcase/sphere_doll',
    category: 'flagship',
    index: '02',
    title: '穹顶人偶：Stage3D 360° 全景转头 + 上下俯仰融合',
    shortTitle: '穹顶人偶 · 360°全景转头',
    subtitle: 'Main_Idle 根线分叉 7 条正交 1D 连续流形 + Stage3D 360° 透视 + 2D 正交元音基底 + 并发眨眼/眉/微笑',
    axiomProof: '公理 2 + 公理 3 · Stage3D 360° 透视 + 正交 ActionTimeline 线束 + BlendDomain 前后半球切换',
    guideHint:
      '拖动下方青色 360° H 轨道（-180°背 ← -90°左 ← 0°正 → +90°右 → +180°背）绕头旋转一整圈，拖动右侧绿色 V 轨道抬头/低头，或拖动琥珀色 3D 融合球自由合成任意球面视角。',
    defaultCapability: 'driver',
    autoAnimate: true,
    defaultShowGuides: true,
    alwaysShowHandles: true,
    portLabels: {
      1: '360° 绕头动画 H (-180°~+180°)',
      2: '上↔下抬头动画 V (Pitch)',
      3: '视线追踪强度',
      4: '表情预设 (映射至眉/笑/眨眼正交线)',
      5: '双马尾物理阻尼 (PhysicsStep)',
      6: 'Stage3D 3D 透视景距',
      7: '口型音素预设 (映射至 2D 颌/唇正交线)',
      8: '口型融合权重 (w)',
      9: '眨眼叠加 (Blink)',
      10: '嘴角扬抑叠加 (Mouth_Smile)',
      11: '眉弓情绪叠加 (Brow_Mood)',
    },
    discreteLabels: {
      4: ['微笑', '惊讶', '傲娇', '眨眼'],
      7: ['自动说话', 'A', 'I', 'U', 'E', 'O'],
    },
    actions: [
      { kind: 'toggle_guides', label: '显示 360° 3D 参考球与轨道', altLabel: '纯享直播视角', tone: 'accent' },
      { kind: 'reset_view', label: '复位正面 0° 视角', tone: 'default' },
    ],
    quickAction: { kind: 'toggle_guides', label: '显示 360° 参考球', altLabel: '纯享直播视角', tone: 'accent' },
    liveReadout: 'dual_selector',
    materialize: () => buildSphereDoll(),
  },
  {
    id: 'showcase/multiverse_dance',
    category: 'flagship',
    index: '03',
    title: '多元舞律：骨骼线条表达与分叉时间线',
    shortTitle: '多元舞律 · 骨骼与分叉',
    subtitle: '真实 SkeletonMatter 2D 线条 + 双骨解析 IK + 互斥变体 (oneHotSimplex) + 0 帧分叉融合 + RK4 SVF 大弯折',
    axiomProof: '公理 2 + 公理 3 · SkeletonMatter 线条投影 / evalSkeletonPose IK / oneHotSimplex / RK4 SE(2) SVF',
    guideHint:
      '画布展示由真实 SkeletonMatter 投影的脊柱与双骨解析 IK（肘/膝折向由 bendSigns 决定）；切换分叉舞步观察互斥变体 activeVariant 与帧选择器同步；随时点击「暂停并手修当前帧」。',
    defaultCapability: 'builder',
    autoAnimate: true,
    defaultShowGuides: true,
    alwaysShowHandles: true,
    portLabels: {
      1: '时间线采样帧',
      2: '律动幅度',
      3: '骨骼变体 / 分叉舞步',
      4: '选择器融合权重 (w)',
      5: 'Stage3D 运镜跟随',
    },
    discreteLabels: {
      3: ['v0 律动热身', 'v1 旋身甩袖', 'v2 推镜卡点'],
    },
    actions: [
      { kind: 'pause_sculpt', label: '暂停并手修当前帧', altLabel: '继续播放舞蹈', tone: 'amber' },
      { kind: 'open_cocreate', label: '查看 SemanticDiff 记录', tone: 'default' },
    ],
    quickAction: { kind: 'pause_sculpt', label: '暂停手修此帧', altLabel: '继续播放舞蹈', tone: 'amber' },
    liveReadout: 'multiverse_timelines',
    materialize: () => buildMultiverseDance(),
  },
  {
    id: 'showcase/aegis_cocreate',
    category: 'flagship',
    index: '04',
    title: '苍穹骑士：人机共创与 v2 无损换装',
    shortTitle: '苍穹骑士 · 共创换装',
    subtitle: '人类保护锁 + MVCC 零污染 AI 分支 + Driver 权限隔离 + v1→v2 圣羽重绘',
    axiomProof: '公理 4 · human_protected_safety & worldUpgrade_preserves_driver_script',
    guideHint:
      '头冠与双肩已加金圈保护锁。先在 Builder 下测试 AI 安全提案与锁定点拦截；再切入 Driver 验证几何只读，最后在演出中一键原地升级 v2 圣羽重甲。',
    defaultCapability: 'builder',
    autoAnimate: true,
    defaultShowGuides: true,
    alwaysShowHandles: true,
    showVerticesInDriver: true,
    portLabels: {
      1: '披风风场强度',
      2: '能量面甲 / 光翼亮度',
      3: '战斗姿态',
      4: '装甲涂装',
      5: '演出节奏',
    },
    discreteLabels: {
      3: ['警戒待机', '挥剑突刺', '圣盾格挡'],
      4: ['霜蓝原型', '赤金圣卫', '暗夜潜行'],
    },
    actions: [
      { kind: 'fork_ai_safe', label: 'AI 安全润色（MVCC 分支）', tone: 'accent' },
      { kind: 'fork_ai_protected', label: 'AI 尝试改锁定点', tone: 'danger' },
      { kind: 'upgrade_v2', label: '原地升级美术 v1 → v2', altLabel: 'v2 圣羽重绘已生效', tone: 'emerald' },
      { kind: 'test_driver_guard', label: '验证 Driver 拦截几何', tone: 'amber' },
    ],
    quickAction: { kind: 'upgrade_v2', label: '升级 v2 圣羽重甲', altLabel: '已升级 v2', tone: 'emerald' },
    liveReadout: 'cocreate_proposal',
    materialize: () => buildAegisKnightVariant(false),
    upgradeV2: (currentWorld) => {
      const upgraded = buildAegisKnightVariant(true);
      const pv = { ...currentWorld.portValues };
      const nextWorld: WorldStateV9 = {
        ...upgraded.world,
        portValues: pv,
        assets: upgraded.world.assets.map((a) => ({ ...a, portValues: pv })),
      };
      validateWorldWellFormed(nextWorld);
      return { world: nextWorld, rigSpec: upgraded.rigSpec };
    },
  },
  {
    id: 'showcase/harmonic_wings',
    category: 'flagship',
    index: '05',
    title: '谐波羽翼：代码联动与同构压测',
    shortTitle: '谐波羽翼 · 联动同构',
    subtitle: '无环 WarpDAG 弧长/曲率驱动百边羽翼 + 成环拦截 + CPU↔WGSL f32 同构校验',
    axiomProof: '公理 3 + 公理 5 · warpDag_no_cycle & RFC-002 CPU↔WGSL Parity',
    guideHint:
      '拖动左侧主控张力弦 A，观察羽翼阵列以无环纯函数实时联动粗细、开扇与色相；切换密度档位并现场执行成环拦截与 CPU↔WGSL 同构像素校验。',
    defaultCapability: 'driver',
    autoAnimate: true,
    defaultShowGuides: true,
    alwaysShowHandles: true,
    portLabels: {
      1: '主弦弯曲度 (A)',
      2: '曲率→粗细增益',
      3: '弧长→开扇增益',
      4: '耦合色相偏移',
      5: '羽翼密度档位',
    },
    discreteLabels: {
      5: ['标准 (7 羽)', '密集 (11 羽)', '压测 (15 羽)'],
    },
    actions: [
      { kind: 'test_dag_cycle', label: '测试成环拦截 (warpDag_no_cycle)', tone: 'amber' },
      { kind: 'run_wgsl_parity', label: '运行 CPU ↔ WGSL f32 校验', tone: 'accent' },
      { kind: 'toggle_wgsl_source', label: '查看同构 WGSL 着色器', altLabel: '收起 WGSL 源码', tone: 'default' },
    ],
    quickAction: { kind: 'run_wgsl_parity', label: 'CPU↔WGSL 校验', tone: 'accent' },
    liveReadout: 'warp_dag_and_parity',
    rebuildOnPort: 5,
    materialize: (tier = 0) => buildHarmonicWings(tier),
  },
  {
    id: 'showcase/exact_3d_proof',
    category: 'flagship',
    index: '06',
    title: '精确 3D：刚体载波 ⊕ 协变残差（理论与实证）',
    shortTitle: '精确3D · 理论与实证',
    subtitle: '纯 2D 时间线 OrthoView_H / V 实时采样融合 + 闭式提深 estZ + 零误差还原 SO(3)（Lean 4 定理 5.1–5.7）',
    axiomProof: '公理 3 · rotXYF_isometry / least_squares_depth_exact / carrier_exact_on_rigid_projections / naive_additive_exact_error',
    guideHint:
      '两侧实时播放两条纯 2D 时间线 OrthoView_H 与 OrthoView_V（含关键帧缩略胶片与 estZ 采样菱形标），游标 Selector_H / Selector_V 通过 WarpDAG 连线汇入中央 3D。暂停后可直接拖动任意时间线游标，或切换右上角「理论实证」查看完整证明与热力图。',
    defaultCapability: 'driver',
    autoAnimate: true,
    defaultShowGuides: true,
    alwaysShowHandles: true,
    portLabels: {
      1: '水平转角 α (-90°~+90°)',
      2: '俯仰转角 β (-75°~+75°)',
      3: '画布对照模式',
      4: '手绘非刚体艺术形变 (δ)',
      5: '深度来源 (estZ 反解验证)',
      6: '实证案例预设',
      7: 'Stage3D 透视强度',
    },
    discreteLabels: {
      3: ['叠合误差场', '并排三方对照', '纯享3D成品'],
      5: ['闭式最小二乘 estZ', '仅H双角提深', '扁平先验 zRef=0'],
      6: ['精密星仪立方', '非交换斜角极值', '手绘非刚体实测'],
    },
    actions: [
      { kind: 'toggle_guides', label: '显示对照线框与 2D 见证图', altLabel: '纯享 3D 成品', tone: 'accent' },
      { kind: 'reset_view', label: '复位斜角对照 (47°, 36°)', tone: 'default' },
    ],
    quickAction: { kind: 'toggle_guides', label: '显示/隐藏误差场', altLabel: '显示对照线框', tone: 'accent' },
    liveReadout: 'exact_3d_proof',
    materialize: () => buildExact3DProof(),
  },
];

export const STD_ASSETS: readonly UnifiedAssetDescriptor[] = STD_STARTER_META.map((meta, idx) => ({
  id: meta.id,
  category: 'std',
  index: `S${idx + 1}`,
  title: meta.id,
  shortTitle: meta.label,
  subtitle: meta.shortDesc,
  axiomProof: 'RFC-003 标准原件 · 底层规范与 CI 升级回归基准',
  guideHint: meta.shortDesc,
  defaultCapability: 'builder',
  autoAnimate: STD_ANIMATED_SET.has(meta.id),
  defaultShowGuides: true,
  alwaysShowHandles: true,
  portLabels: {},
  discreteLabels: meta.discreteLabels,
  actions: [
    { kind: 'toggle_guides', label: '显示辅助参考线', altLabel: '隐藏辅助参考线', tone: 'accent' },
    { kind: 'upgrade_v2', label: '验证标准 v1 → v2 升级', altLabel: '已完成 v2 升级', tone: 'emerald' },
  ],
  quickAction: { kind: 'upgrade_v2', label: '升级美术 v2', altLabel: '已升级 v2', tone: 'emerald' },
  liveReadout: 'multiverse_timelines',
  materialize: () => ({ world: materializeStarterWorld(meta.id) }),
  upgradeV2: (currentWorld) => ({ world: upgradeMaterializedWorldV2(currentWorld) }),
  evaluateCustom: (world, animTick) => evaluateWorldWithPorts(world, meta.id, animTick),
}));

export const UNIFIED_ASSETS: readonly UnifiedAssetDescriptor[] = [
  ...FLAGSHIP_ASSETS,
  ...STD_ASSETS,
];

const ASSET_REGISTRY_MAP = new Map<string, UnifiedAssetDescriptor>(
  UNIFIED_ASSETS.map((d) => [d.id, d]),
);

export function getUnifiedAssetDescriptor(id: string): UnifiedAssetDescriptor {
  const desc = ASSET_REGISTRY_MAP.get(id);
  if (!desc) {
    throw new Error(`Unknown mo2d asset id '${id}'`);
  }
  return desc;
}

/** Backwards-friendly alias for flagship showcase metadata list. */
export const SHOWCASE_META = FLAGSHIP_ASSETS;
export function getShowcaseMeta(id: ShowcaseId): UnifiedAssetDescriptor {
  return getUnifiedAssetDescriptor(id);
}

export function isValidStageAssetId(id: string): id is StageAssetId {
  return isShowcaseId(id) || (STD_STARTER_IDS as readonly string[]).includes(id);
}
