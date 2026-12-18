// SPDX-License-Identifier: MIT OR Apache-2.0
import { computeArrangement } from '../core/geometry.ts';
import { makeReferenceContour } from '../core/physics.ts';
import type {
  CurveSkinningRig,
  EffectHandlerKind,
  GhostStroke,
  ManifoldFiberBundle,
  ManifoldFiberSnapshot,
  Mesh3DEdge,
  Mesh3DTensorSpec,
  RbfWarpOp,
  ReferenceGeometrySpec,
  SplineNode,
  Stroke,
  TensorBuffer,
  WastFn,
  WorldState,
} from '../core/types.ts';

function makeNode(
  x: number,
  y: number,
  r = 4,
  w = 1,
  pinned = false,
  vx = 0,
  vy = 0
): SplineNode {
  return {
    x,
    y,
    prevX: x - vx,
    prevY: y - vy,
    r,
    w,
    pinned,
  };
}

function makeLoopNodes(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  segments: number,
  radius = 4,
  ccw = false
): SplineNode[] {
  const nodes: SplineNode[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const angle = (ccw ? -1 : 1) * t * Math.PI * 2 - Math.PI * 0.5;
    const x = cx + Math.cos(angle) * rx;
    const y = cy + Math.sin(angle) * ry;
    nodes.push(makeNode(x, y, radius, 1, false));
  }
  nodes[nodes.length - 1].x = nodes[0].x;
  nodes[nodes.length - 1].y = nodes[0].y;
  nodes[nodes.length - 1].prevX = nodes[0].x;
  nodes[nodes.length - 1].prevY = nodes[0].y;
  return nodes;
}

function makeTriangleLoop(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  radius = 3.2,
  ccw = false
): SplineNode[] {
  const pts: Array<[number, number]> = [
    [cx, cy - ry],
    [cx + rx, cy + ry * 0.85],
    [cx - rx, cy + ry * 0.85],
  ];
  if (ccw) pts.reverse();
  pts.push(pts[0]);
  return pts.map(([x, y]) => makeNode(x, y, radius, 0.96, false));
}

function makeRoundedBoxLoop(
  cx: number,
  cy: number,
  w: number,
  h: number,
  radius = 3.5,
  ccw = false
): SplineNode[] {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const pts: Array<[number, number]> = [
    [cx - hw, cy - hh],
    [cx, cy - hh],
    [cx + hw, cy - hh],
    [cx + hw, cy],
    [cx + hw, cy + hh],
    [cx, cy + hh],
    [cx - hw, cy + hh],
    [cx - hw, cy],
    [cx - hw, cy - hh],
  ];
  if (ccw) pts.reverse();
  return pts.map(([x, y]) => makeNode(x, y, radius, 0.92, false));
}

function makeWire(
  id: string,
  order: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color = '#38bdf8',
  opts: { isRewriteRuleWire?: boolean; bendY?: number; label?: string } = {}
): Stroke {
  const mx = (x0 + x1) * 0.5;
  const my = (y0 + y1) * 0.5 + (opts.bendY ?? -14);
  return {
    id,
    createdOrder: order,
    nodes: [makeNode(x0, y0, 3, 1, false), makeNode(mx, my, 2.6, 1, false), makeNode(x1, y1, 3, 1, false)],
    stiffness: 0.94,
    color,
    label: opts.label,
    dynamic: false,
    isRewriteRuleWire: opts.isRewriteRuleWire,
  };
}

function makeStroke(
  id: string,
  order: number,
  nodes: SplineNode[],
  stiffness: number,
  color: string,
  opts: {
    fillColor?: string;
    label?: string;
    dynamic?: boolean;
    blendRadius?: number;
    morphAlpha?: number;
    rbfWarps?: RbfWarpOp[];
    tensor?: TensorBuffer;
    wastFn?: WastFn;
    manifoldBundle?: ManifoldFiberBundle;
    curveSkinning?: CurveSkinningRig;
    handler?: EffectHandlerKind;
    forceGuideStrokeId?: string;
    protoId?: string;
  } = {}
): Stroke {
  return {
    id,
    createdOrder: order,
    nodes,
    stiffness,
    color,
    fillColor: opts.fillColor,
    label: opts.label,
    dynamic: opts.dynamic ?? false,
    blendRadius: opts.blendRadius,
    morphAlpha: opts.morphAlpha,
    rbfWarps: opts.rbfWarps,
    tensor: opts.tensor,
    wastFn: opts.wastFn,
    manifoldBundle: opts.manifoldBundle,
    curveSkinning: opts.curveSkinning,
    handler: opts.handler,
    forceGuideStrokeId: opts.forceGuideStrokeId,
    protoId: opts.protoId,
  };
}

/**
 * Helper to construct a 2D Fiber-Bundle Atlas (RFC-004 / Section 4.5):
 * SphericalCompassLoop (SO(3) 4-pole RBF + ±22° ear ZOrderDelta + contour clip) or Manifold4DRig (3D x w).
 */
function buildManifoldAtlas(
  idPrefix: string,
  cx: number,
  cy: number,
  boxW: number,
  boxH: number,
  startOrder: number,
  dim: 3 | 4,
  scale = 1,
  enableActions = false
): Stroke[] {
  const sphereR = 38 * scale;
  const contourId = `${idPrefix}_shell`;

  const shellPts: Array<[number, number]> = Array.from({ length: 13 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2 - Math.PI * 0.5;
    return [Math.cos(a) * 34 * scale, Math.sin(a) * 38 * scale] as [number, number];
  });

  const fiberDefs: Array<{
    suffix: string;
    label: string;
    color: string;
    pts: Array<[number, number]>;
    r: number;
    stiffness?: number;
    depthZ: number;
    viewRole: ManifoldFiberSnapshot['viewRole'];
    clipToContour?: boolean;
    conditionalAnchorId?: string;
    secondaryPhysics?: boolean;
    actionDeltas?: ManifoldFiberSnapshot['actionDeltas'];
    actionDepthOffsets?: ManifoldFiberSnapshot['actionDepthOffsets'];
    poleDeltas?: ManifoldFiberSnapshot['poleDeltas'];
    w1PoleDeltas?: ManifoldFiberSnapshot['w1PoleDeltas'];
  }> = [
    {
      suffix: 'back_crest',
      label: 'Back Emblem (z=-0.88)',
      color: '#a78bfa',
      pts: [
        [-12 * scale, -14 * scale],
        [0, -24 * scale],
        [12 * scale, -14 * scale],
        [0, 12 * scale],
        [-12 * scale, -14 * scale],
      ],
      r: 3.0 * scale,
      depthZ: -0.88,
      viewRole: 'back-crest',
      poleDeltas: {
        right: [
          { dx: -18 * scale, dy: 0 },
          { dx: -22 * scale, dy: 0 },
          { dx: -16 * scale, dy: 0 },
          { dx: -22 * scale, dy: 0 },
          { dx: -18 * scale, dy: 0 },
        ],
        up: [
          { dx: 0, dy: 18 * scale },
          { dx: 0, dy: 16 * scale },
          { dx: 0, dy: 18 * scale },
          { dx: 0, dy: 20 * scale },
          { dx: 0, dy: 18 * scale },
        ],
        down: [
          { dx: 0, dy: -18 * scale },
          { dx: 0, dy: -20 * scale },
          { dx: 0, dy: -18 * scale },
          { dx: 0, dy: -16 * scale },
          { dx: 0, dy: -18 * scale },
        ],
      },
    },
    {
      suffix: 'ear_l',
      label: 'Left Ear (Z-flip @ ±22°)',
      color: '#7dd3fc',
      pts: [
        [-34 * scale, -7 * scale],
        [-43 * scale, 0],
        [-34 * scale, 9 * scale],
      ],
      r: 3.0 * scale,
      depthZ: -0.37,
      viewRole: 'ear',
      poleDeltas: {
        right: [
          { dx: -5 * scale, dy: 0 },
          { dx: -8 * scale, dy: 0 },
          { dx: -5 * scale, dy: 0 },
        ],
        left: [
          { dx: 12 * scale, dy: 0 },
          { dx: 14 * scale, dy: 0 },
          { dx: 12 * scale, dy: 0 },
        ],
        up: [
          { dx: 0, dy: 9 * scale },
          { dx: 0, dy: 10 * scale },
          { dx: 0, dy: 9 * scale },
        ],
        down: [
          { dx: 0, dy: -9 * scale },
          { dx: 0, dy: -10 * scale },
          { dx: 0, dy: -9 * scale },
        ],
      },
    },
    {
      suffix: 'ear_r',
      label: 'Right Ear (Z-flip @ ±22°)',
      color: '#7dd3fc',
      pts: [
        [34 * scale, -7 * scale],
        [43 * scale, 0],
        [34 * scale, 9 * scale],
      ],
      r: 3.0 * scale,
      depthZ: -0.37,
      viewRole: 'ear',
      poleDeltas: {
        right: [
          { dx: -12 * scale, dy: 0 },
          { dx: -14 * scale, dy: 0 },
          { dx: -12 * scale, dy: 0 },
        ],
        left: [
          { dx: 5 * scale, dy: 0 },
          { dx: 8 * scale, dy: 0 },
          { dx: 5 * scale, dy: 0 },
        ],
        up: [
          { dx: 0, dy: 9 * scale },
          { dx: 0, dy: 10 * scale },
          { dx: 0, dy: 9 * scale },
        ],
        down: [
          { dx: 0, dy: -9 * scale },
          { dx: 0, dy: -10 * scale },
          { dx: 0, dy: -9 * scale },
        ],
      },
    },
    {
      suffix: 'shell',
      label: 'Cranial Contour (l_face)',
      color: '#38bdf8',
      pts: shellPts,
      r: 3.0 * scale,
      depthZ: 0.0,
      viewRole: 'shell',
      poleDeltas: {
        right: shellPts.map(([dx]) => ({
          dx: dx >= 0 ? 4 * scale : 6 * scale,
          dy: 0,
        })),
        up: shellPts.map(([, dy]) => ({
          dx: 0,
          dy: dy < 0 ? 4 * scale : -3 * scale,
        })),
        down: shellPts.map(([, dy]) => ({
          dx: 0,
          dy: dy > 0 ? 4 * scale : -3 * scale,
        })),
      },
      w1PoleDeltas:
        dim === 4
          ? {
              right: shellPts.map(([dx, dy]) => ({
                dx: (dx >= 0 ? 9 : 4) * scale,
                dy: dy * 0.08,
              })),
              up: shellPts.map(([, dy]) => ({ dx: 0, dy: (dy < 0 ? 7 : -6) * scale })),
              down: shellPts.map(([, dy]) => ({ dx: 0, dy: (dy > 0 ? 7 : -6) * scale })),
            }
          : undefined,
    },
    {
      suffix: 'eye_l',
      label: 'Left Eye (Clipped)',
      color: '#f8fafc',
      pts: [
        [-16 * scale, -8 * scale],
        [-12 * scale, -11 * scale],
        [-8 * scale, -8 * scale],
        [-12 * scale, -5 * scale],
        [-16 * scale, -8 * scale],
      ],
      r: 2.6 * scale,
      depthZ: 0.72,
      viewRole: 'feature',
      clipToContour: true,
      actionDeltas: enableActions
        ? {
            blink: [
              { dx: 0, dy: 0 },
              { dx: 0, dy: 3.1 * scale },
              { dx: 0, dy: 0 },
              { dx: 0, dy: -3.1 * scale },
              { dx: 0, dy: 0 },
            ],
          }
        : undefined,
      poleDeltas: {
        right: [
          { dx: 24 * scale, dy: -1 * scale },
          { dx: 24 * scale, dy: -1 * scale },
          { dx: 24 * scale, dy: -1 * scale },
          { dx: 24 * scale, dy: -1 * scale },
          { dx: 24 * scale, dy: -1 * scale },
        ],
        up: Array.from({ length: 5 }, () => ({ dx: 0, dy: -16 * scale })),
        down: Array.from({ length: 5 }, () => ({ dx: 0, dy: 16 * scale })),
      },
      w1PoleDeltas:
        dim === 4
          ? {
              right: Array.from({ length: 5 }, () => ({ dx: 26 * scale, dy: -4 * scale })),
              up: Array.from({ length: 5 }, () => ({ dx: 0, dy: -20 * scale })),
              down: Array.from({ length: 5 }, () => ({ dx: 0, dy: 19 * scale })),
            }
          : undefined,
    },
    {
      suffix: 'eye_r',
      label: 'Right Eye (Clipped)',
      color: '#f8fafc',
      pts: [
        [8 * scale, -8 * scale],
        [12 * scale, -11 * scale],
        [16 * scale, -8 * scale],
        [12 * scale, -5 * scale],
        [8 * scale, -8 * scale],
      ],
      r: 2.6 * scale,
      depthZ: 0.72,
      viewRole: 'feature',
      clipToContour: true,
      actionDeltas: enableActions
        ? {
            blink: [
              { dx: 0, dy: 0 },
              { dx: 0, dy: 3.1 * scale },
              { dx: 0, dy: 0 },
              { dx: 0, dy: -3.1 * scale },
              { dx: 0, dy: 0 },
            ],
          }
        : undefined,
      poleDeltas: {
        right: [
          { dx: 18 * scale, dy: -1 * scale },
          { dx: 17 * scale, dy: -1 * scale },
          { dx: 16 * scale, dy: -1 * scale },
          { dx: 17 * scale, dy: -1 * scale },
          { dx: 18 * scale, dy: -1 * scale },
        ],
        up: Array.from({ length: 5 }, () => ({ dx: 0, dy: -16 * scale })),
        down: Array.from({ length: 5 }, () => ({ dx: 0, dy: 16 * scale })),
      },
      w1PoleDeltas:
        dim === 4
          ? {
              right: Array.from({ length: 5 }, () => ({ dx: 19 * scale, dy: -4 * scale })),
              up: Array.from({ length: 5 }, () => ({ dx: 0, dy: -20 * scale })),
              down: Array.from({ length: 5 }, () => ({ dx: 0, dy: 19 * scale })),
            }
          : undefined,
    },
    {
      suffix: 'visor_crest',
      label: 'Nose / Front Crest (Clipped)',
      color: '#34d399',
      pts: [
        [-9 * scale, 9 * scale],
        [0, 15 * scale],
        [9 * scale, 9 * scale],
      ],
      r: 2.9 * scale,
      depthZ: 0.92,
      viewRole: 'feature',
      clipToContour: true,
      poleDeltas: {
        right: [
          { dx: 26 * scale, dy: 0 },
          { dx: 30 * scale, dy: 0 },
          { dx: 22 * scale, dy: 0 },
        ],
        up: Array.from({ length: 3 }, () => ({ dx: 0, dy: -20 * scale })),
        down: Array.from({ length: 3 }, () => ({ dx: 0, dy: 18 * scale })),
      },
      w1PoleDeltas:
        dim === 4
          ? {
              right: [
                { dx: 28 * scale, dy: -3 * scale },
                { dx: 33 * scale, dy: -3 * scale },
                { dx: 24 * scale, dy: -3 * scale },
              ],
              up: Array.from({ length: 3 }, () => ({ dx: 0, dy: -24 * scale })),
              down: Array.from({ length: 3 }, () => ({ dx: 0, dy: 21 * scale })),
            }
          : undefined,
    },
    ...(enableActions
      ? [
          {
            suffix: 'mouth',
            label: 'Mouth (Local Action + PSD)',
            color: '#f472b6',
            pts: [
              [-11 * scale, 21 * scale] as [number, number],
              [-5 * scale, 21 * scale] as [number, number],
              [0, 21 * scale] as [number, number],
              [5 * scale, 21 * scale] as [number, number],
              [11 * scale, 21 * scale] as [number, number],
            ],
            r: 2.3 * scale,
            depthZ: 0.86,
            viewRole: 'feature' as const,
            clipToContour: true,
            actionDeltas: {
              smile: [
                { dx: -1.8 * scale, dy: -5.0 * scale },
                { dx: 0, dy: 1.5 * scale },
                { dx: 0, dy: 3.4 * scale },
                { dx: 0, dy: 1.5 * scale },
                { dx: 1.8 * scale, dy: -5.0 * scale },
              ],
              mouth: [
                { dx: 0, dy: 0 },
                { dx: 0, dy: 4.5 * scale },
                { dx: 0, dy: 8.5 * scale },
                { dx: 0, dy: 4.5 * scale },
                { dx: 0, dy: 0 },
              ],
            },
            actionDepthOffsets: { mouth: 0.08, smile: 0.05 },
            poleDeltas: {
              right: Array.from({ length: 5 }, () => ({ dx: 22 * scale, dy: 0 })),
              up: Array.from({ length: 5 }, () => ({ dx: 0, dy: -16 * scale })),
              down: Array.from({ length: 5 }, () => ({ dx: 0, dy: 14 * scale })),
            },
          },
          {
            suffix: 'laugh_crinkle',
            label: 'Laugh Crinkle (Combo PSD)',
            color: '#fbbf24',
            pts: [
              [15 * scale, 11 * scale] as [number, number],
              [20 * scale, 16 * scale] as [number, number],
              [17 * scale, 22 * scale] as [number, number],
            ],
            r: 1.8 * scale,
            depthZ: 0.9,
            viewRole: 'feature' as const,
            clipToContour: true,
            conditionalAnchorId: 'psd_laugh_combo',
            poleDeltas: {
              right: Array.from({ length: 3 }, () => ({ dx: 12 * scale, dy: 0 })),
              up: Array.from({ length: 3 }, () => ({ dx: 0, dy: -14 * scale })),
              down: Array.from({ length: 3 }, () => ({ dx: 0, dy: 12 * scale })),
            },
          },
          {
            suffix: 'hair_tassel',
            label: 'Hair Tassel (Verlet Secondary k=0.24)',
            color: '#38bdf8',
            pts: [
              [-8 * scale, -35 * scale] as [number, number],
              [-16 * scale, -47 * scale] as [number, number],
              [-27 * scale, -39 * scale] as [number, number],
              [-34 * scale, -25 * scale] as [number, number],
            ],
            r: 2.5 * scale,
            stiffness: 0.24,
            depthZ: 0.16,
            viewRole: 'ear' as const,
            secondaryPhysics: true,
            poleDeltas: {
              right: Array.from({ length: 4 }, () => ({ dx: 10 * scale, dy: 0 })),
              up: Array.from({ length: 4 }, () => ({ dx: 0, dy: -10 * scale })),
              down: Array.from({ length: 4 }, () => ({ dx: 0, dy: 10 * scale })),
            },
          },
        ]
      : []),
  ];

  const restStrokes: ManifoldFiberSnapshot[] = [];
  const childStrokes: Stroke[] = [];

  for (let idx = 0; idx < fiberDefs.length; idx++) {
    const def = fiberDefs[idx];
    const sid = `${idPrefix}_${def.suffix}`;
    const order = startOrder + 1 + idx;
    const stiff = def.stiffness ?? 0.95;
    const nodes = def.pts.map(([dx, dy]) => makeNode(cx + dx, cy - 14 + dy, def.r, stiff, false));
    restStrokes.push({
      id: sid,
      baseOrder: order,
      restNodes: def.pts.map(([dx, dy]) => ({ dx, dy, r: def.r })),
      poleDeltas: def.poleDeltas,
      w1PoleDeltas: def.w1PoleDeltas,
      actionDeltas: def.actionDeltas,
      actionDepthOffsets: def.actionDepthOffsets,
      conditionalAnchorId: def.conditionalAnchorId,
      secondaryPhysics: def.secondaryPhysics,
      depthZ: def.depthZ,
      viewRole: def.viewRole,
      clipToContour: def.clipToContour,
    });
    childStrokes.push(
      makeStroke(sid, order, nodes, stiff, def.color, {
        label: def.label,
        fillColor: def.suffix === 'shell' ? 'rgba(56, 189, 248, 0.1)' : undefined,
      })
    );
  }

  const initYaw = 0.22;
  const initPitch = -0.08;
  const compassR = 24;
  const refGeometry: ReferenceGeometrySpec = {
    preset: 'circle',
    contour: makeReferenceContour('circle', compassR, compassR, 12),
    profileGamma: 0.5,
    anchors: [
      { id: 'r', label: 'R', pos: { x: compassR, y: 0 }, radius: 4, color: '#38bdf8', kind: 'ortho' },
      { id: 'l', label: 'L', pos: { x: -compassR, y: 0 }, radius: 4, color: '#7dd3fc', kind: 'ortho' },
      { id: 'u', label: 'U', pos: { x: 0, y: -compassR }, radius: 4, color: '#a78bfa', kind: 'ortho' },
      { id: 'd', label: 'D', pos: { x: 0, y: compassR }, radius: 4, color: '#f472b6', kind: 'ortho' },
    ],
    cursor: { x: initYaw * compassR * 0.72, y: initPitch * compassR * 0.72 },
  };

  let simplexCage: ReferenceGeometrySpec | undefined;
  if (enableActions) {
    const cageR = 26;
    const cageVerts = makeReferenceContour('circle', cageR, cageR, 5);
    const cageDefs = [
      { id: 'joy', label: 'Joy', color: '#34d399', channelId: 'smile' },
      { id: 'surp', label: 'Surp', color: '#f472b6', channelId: 'mouth' },
      { id: 'blink', label: 'Blink', color: '#38bdf8', channelId: 'blink' },
      { id: 'shy', label: 'Shy', color: '#a78bfa', channelId: 'smile' },
      { id: 'grump', label: 'Grump', color: '#fbbf24', channelId: 'blink' },
    ];
    simplexCage = {
      preset: 'circle',
      contour: cageVerts,
      profileGamma: 0.5,
      anchors: cageDefs.map((d, idx) => ({
        id: d.id,
        label: d.label,
        pos: { x: cageVerts[idx].x, y: cageVerts[idx].y },
        radius: 4.0,
        color: d.color,
        kind: 'geodesic' as const,
        channelId: d.channelId,
      })),
      cursor: { x: cageVerts[0].x * 0.35, y: cageVerts[0].y * 0.35 },
    };
  }

  const atlasLoop = makeStroke(
    `${idPrefix}_atlas`,
    startOrder,
    makeRoundedBoxLoop(cx, cy, boxW, boxH, 3.4, false),
    0.96,
    dim === 4 ? '#a78bfa' : '#38bdf8',
    {
      fillColor: dim === 4 ? 'rgba(167, 139, 250, 0.08)' : 'rgba(56, 189, 248, 0.07)',
      label:
        dim === 4
          ? 'Manifold4DRig (RefLoop + w Rail)'
          : enableActions
          ? 'ReferenceWeightField + SimplexCage + PSD'
          : 'SphericalCompassLoop (SO(3) RefLoop)',
      manifoldBundle: {
        dim,
        mode: dim === 4 ? 'manifold-4d' : 'spherical-so3',
        lieGroup: dim === 4 ? 'SO(4)' : 'SO(3)',
        yaw: initYaw,
        pitch: initPitch,
        wPhase: 0.25,
        actionChannels: enableActions
          ? [
              { id: 'blink', label: 'Blink', value: 0, color: '#38bdf8' },
              { id: 'mouth', label: 'Mouth', value: 0, color: '#f472b6' },
              { id: 'smile', label: 'Smile', value: 0.35, color: '#34d399' },
            ]
          : undefined,
        refGeometry,
        simplexCage,
        psdAnchors: enableActions
          ? [
              {
                id: 'psd_laugh_combo',
                label: 'Laugh Combo (Yaw+Pitch+Smile)',
                pose: [0.65, -0.45, 0, 0.25, 0.85],
                sigma: 0.36,
                deltas: {
                  [`${idPrefix}_mouth`]: [
                    { dx: 1.2 * scale, dy: -2.0 * scale },
                    { dx: 0.8 * scale, dy: 0.5 * scale },
                    { dx: 0.4 * scale, dy: 2.2 * scale },
                    { dx: 1.0 * scale, dy: 0.2 * scale },
                    { dx: 2.4 * scale, dy: -3.2 * scale },
                  ],
                },
              },
            ]
          : undefined,
        cursorPos: { x: initYaw, y: initPitch },
        cursorPrev: { x: initYaw, y: initPitch },
        verletInertia: true,
        centeringSpring: false,
        fovPersp: 0.42,
        depthBulge: 0.85,
        maxAngleRad: Math.PI / 3,
        autoOrbit: true,
        compassOffset: { x: 0, y: boxH * 0.5 - 48 },
        compassRadius: compassR,
        sphereRadius: sphereR,
        contourStrokeId: contourId,
        restStrokes,
      },
    }
  );

  return [atlasLoop, ...childStrokes];
}

/**
 * RFC-004 v2.0 @seed/ref_volume_squash: Constant-area Volume Squash loop (area = pi * a * b = pi).
 */
function buildVolumeSquashAtlas(
  idPrefix: string,
  cx: number,
  cy: number,
  boxW: number,
  boxH: number,
  startOrder: number
): Stroke[] {
  const jellyPts: Array<[number, number]> = Array.from({ length: 13 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2 - Math.PI * 0.5;
    return [Math.cos(a) * 32, Math.sin(a) * 24] as [number, number];
  });
  const sid = `${idPrefix}_jelly`;
  const jellyStroke = makeStroke(
    sid,
    startOrder + 1,
    jellyPts.map(([dx, dy]) => makeNode(cx + dx, cy - 14 + dy, 3.0, 0.94, false)),
    0.94,
    '#34d399',
    {
      label: 'Constant-Area Squash Jelly (πab ≡ π)',
      fillColor: 'rgba(52, 211, 153, 0.14)',
    }
  );

  const compassR = 26;
  const squashLoop = makeStroke(
    `${idPrefix}_atlas`,
    startOrder,
    makeRoundedBoxLoop(cx, cy, boxW, boxH, 3.4, false),
    0.96,
    '#34d399',
    {
      fillColor: 'rgba(16, 185, 129, 0.08)',
      label: '@seed/ref_volume_squash (Area-Conserving)',
      manifoldBundle: {
        dim: 3,
        mode: 'volume-squash',
        lieGroup: 'S(1)',
        yaw: 0.35,
        pitch: 0,
        wPhase: 0,
        refGeometry: {
          preset: 'volume-squash',
          contour: makeReferenceContour('circle', compassR, 12, 12),
          profileGamma: 0.5,
          anchors: [
            { id: 'stretch', label: 'Stretch', pos: { x: compassR, y: 0 }, radius: 4, color: '#34d399', kind: 'volume' },
            { id: 'squash', label: 'Squash', pos: { x: -compassR, y: 0 }, radius: 4, color: '#38bdf8', kind: 'volume' },
          ],
          cursor: { x: 0.35 * compassR, y: 0 },
          lastWeights: { stretchA: 1.2, squashB: 1 / 1.2, area: 1 },
        },
        cursorPos: { x: 0.35, y: 0 },
        cursorPrev: { x: 0.35, y: 0 },
        verletInertia: false,
        fovPersp: 0,
        depthBulge: 0.85,
        autoOrbit: true,
        compassOffset: { x: 0, y: boxH * 0.5 - 38 },
        compassRadius: compassR,
        sphereRadius: 32,
        restStrokes: [
          {
            id: sid,
            baseOrder: startOrder + 1,
            restNodes: jellyPts.map(([dx, dy]) => ({ dx, dy, r: 3.0 })),
            depthZ: 0,
            viewRole: 'shell',
          },
        ],
      },
    }
  );
  return [squashLoop, jellyStroke];
}

/**
 * RFC-004 §2.2 & §5.1: CyclicOrbitLoop (S^1 360° Hermite SDF cross-topology turnaround).
 */
function buildCyclicOrbitAtlas(
  idPrefix: string,
  cx: number,
  cy: number,
  boxW: number,
  boxH: number,
  startOrder: number,
  scale = 1
): Stroke[] {
  const sphereR = 36 * scale;
  const shellPts: Array<[number, number]> = Array.from({ length: 13 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2 - Math.PI * 0.5;
    return [Math.cos(a) * 32 * scale, Math.sin(a) * 36 * scale] as [number, number];
  });
  const sdfFrontPts: Array<[number, number]> = [
    [-18 * scale, -14 * scale],
    [18 * scale, -14 * scale],
    [0, 22 * scale],
    [-18 * scale, -14 * scale],
  ];
  const sdfBackPts: Array<[number, number]> = [
    [-22 * scale, -18 * scale],
    [22 * scale, -18 * scale],
    [22 * scale, 18 * scale],
    [-22 * scale, 18 * scale],
    [-22 * scale, -18 * scale],
  ];

  const defs: Array<{
    suffix: string;
    label: string;
    color: string;
    pts: Array<[number, number]>;
    r: number;
    depthZ: number;
    viewRole: ManifoldFiberSnapshot['viewRole'];
  }> = [
    {
      suffix: 'sdf_front',
      label: 'Front SDF Shape (α→0)',
      color: '#38bdf8',
      pts: sdfFrontPts,
      r: 2.2 * scale,
      depthZ: 0.45,
      viewRole: 'feature',
    },
    {
      suffix: 'sdf_back',
      label: 'Back SDF Shape (α→1)',
      color: '#a78bfa',
      pts: sdfBackPts,
      r: 2.2 * scale,
      depthZ: -0.45,
      viewRole: 'back-crest',
    },
    {
      suffix: 'shell',
      label: '360° Head Shell',
      color: '#7dd3fc',
      pts: shellPts,
      r: 3.0 * scale,
      depthZ: 0,
      viewRole: 'shell',
    },
    {
      suffix: 'front_visor',
      label: 'Front Face Features',
      color: '#f8fafc',
      pts: [
        [-14 * scale, -8 * scale],
        [-6 * scale, -8 * scale],
        [0, 8 * scale],
        [6 * scale, -8 * scale],
        [14 * scale, -8 * scale],
      ],
      r: 2.5 * scale,
      depthZ: 0.85,
      viewRole: 'feature',
    },
    {
      suffix: 'back_hair',
      label: 'Rear Hair Crest',
      color: '#c4b5fd',
      pts: [
        [-16 * scale, -16 * scale],
        [0, -24 * scale],
        [16 * scale, -16 * scale],
        [0, 14 * scale],
        [-16 * scale, -16 * scale],
      ],
      r: 2.8 * scale,
      depthZ: -0.85,
      viewRole: 'back-crest',
    },
  ];

  const restStrokes: ManifoldFiberSnapshot[] = [];
  const childStrokes: Stroke[] = [];
  defs.forEach((def, idx) => {
    const sid = `${idPrefix}_${def.suffix}`;
    const order = startOrder + 1 + idx;
    restStrokes.push({
      id: sid,
      baseOrder: order,
      restNodes: def.pts.map(([dx, dy]) => ({ dx, dy, r: def.r })),
      depthZ: def.depthZ,
      viewRole: def.viewRole,
    });
    childStrokes.push(
      makeStroke(
        sid,
        order,
        def.pts.map(([dx, dy]) => makeNode(cx + dx, cy - 14 + dy, def.r, 0.95, false)),
        0.95,
        def.color,
        {
          label: def.label,
          fillColor: def.suffix === 'shell' ? 'rgba(56, 189, 248, 0.08)' : undefined,
        }
      )
    );
  });

  const loop = makeStroke(
    `${idPrefix}_atlas`,
    startOrder,
    makeRoundedBoxLoop(cx, cy, boxW, boxH, 3.4, false),
    0.96,
    '#38bdf8',
    {
      fillColor: 'rgba(56, 189, 248, 0.07)',
      label: 'CyclicOrbitLoop (S¹ 360° SDF Relay)',
      morphAlpha: 0,
      manifoldBundle: {
        dim: 3,
        mode: 'cyclic-orbit',
        lieGroup: 'S(1)',
        yaw: 0,
        pitch: 0,
        wPhase: 0.06,
        cursorPos: { x: 0, y: 0 },
        cursorPrev: { x: 0, y: 0 },
        verletInertia: false,
        fovPersp: 0.35,
        depthBulge: 0.85,
        cyclicAlpha: 0,
        autoOrbit: true,
        compassOffset: { x: 0, y: boxH * 0.5 - 48 },
        compassRadius: 24,
        sphereRadius: sphereR,
        restStrokes,
      },
    }
  );

  return [loop, ...childStrokes];
}

/**
 * RFC-004 §2.3 & §5.2: Rotor4D.wast 16-vertex / 32-edge 4D Tesseract Dual-Compass Rig.
 */
function buildTesseract4DRig(
  idPrefix: string,
  cx: number,
  cy: number,
  boxW: number,
  boxH: number,
  startOrder: number,
  scale = 1
): Stroke[] {
  const vertices: Array<[number, number, number, number]> = [];
  for (let mask = 0; mask < 16; mask++) {
    vertices.push([
      mask & 1 ? 1 : -1,
      mask & 2 ? 1 : -1,
      mask & 4 ? 1 : -1,
      mask & 8 ? 1 : -1,
    ]);
  }

  const axisColors = ['#38bdf8', '#34d399', '#f472b6', '#a78bfa'];
  const restStrokes: ManifoldFiberSnapshot[] = [];
  const childStrokes: Stroke[] = [];
  let edgeIdx = 0;

  for (let a = 0; a < 16; a++) {
    for (let bit = 0; bit < 4; bit++) {
      const b = a ^ (1 << bit);
      if (b <= a) continue;
      const vA = vertices[a];
      const vB = vertices[b];
      const sid = `${idPrefix}_edge_${edgeIdx}`;
      const order = startOrder + 1 + edgeIdx;
      const radius = bit === 3 ? 2.6 * scale : 2.1 * scale;
      restStrokes.push({
        id: sid,
        baseOrder: order,
        restNodes: [
          { dx: vA[0] * 18, dy: vA[1] * 18, r: radius },
          { dx: vB[0] * 18, dy: vB[1] * 18, r: radius },
        ],
        tesseractEdge: [vA, vB],
        depthZ: (vA[2] + vB[2]) * 0.5,
        viewRole: 'tesseract-edge',
      });
      childStrokes.push(
        makeStroke(
          sid,
          order,
          [
            makeNode(cx + vA[0] * 18, cy - 18 + vA[1] * 18, radius, 1, false),
            makeNode(cx + (vA[0] + vB[0]) * 9, cy - 18 + (vA[1] + vB[1]) * 9, radius, 1, false),
            makeNode(cx + vB[0] * 18, cy - 18 + vB[1] * 18, radius, 1, false),
          ],
          0.95,
          axisColors[bit],
          { label: `4D Edge (${['X', 'Y', 'Z', 'W'][bit]}-axis)` }
        )
      );
      edgeIdx++;
    }
  }

  const loop = makeStroke(
    `${idPrefix}_atlas`,
    startOrder,
    makeRoundedBoxLoop(cx, cy, boxW, boxH, 3.4, false),
    0.96,
    '#a78bfa',
    {
      fillColor: 'rgba(167, 139, 250, 0.08)',
      label: 'Rotor4D Tesseract (16v / 32e SO(4))',
      manifoldBundle: {
        dim: 4,
        mode: 'rotor-4d-tesseract',
        lieGroup: 'SO(4)',
        yaw: 0.32,
        pitch: 0.24,
        yaw2: 0.18,
        pitch2: -0.14,
        wPhase: 0,
        cursorPos: { x: 0.32, y: 0.24 },
        cursorPrev: { x: 0.32, y: 0.24 },
        verletInertia: true,
        centeringSpring: false,
        fovPersp: 0.45,
        depthBulge: 0.85,
        autoOrbit: true,
        compassOffset: { x: -46, y: boxH * 0.5 - 48 },
        compass2Offset: { x: 46, y: boxH * 0.5 - 48 },
        compassRadius: 22,
        sphereRadius: 34 * scale,
        restStrokes,
      },
    }
  );

  return [loop, ...childStrokes];
}

/**
 * RFC-004 v2.1 Zero-Flag Seed 6: @seed/guide_loomis_head_sphere
 * Combines deformable @seed/ref_sphere + 6 analytic rational quadratic Bézier 3D reference strokes
 * (outer shell, vertical facial meridian, hairline/brow/nose latitudes, ±0.84R temporal cuts),
 * exposed guideRadiusScale wire, and automatic sketch-on-sphere 3D binding.
 */
function buildLoomisHeadSeed(
  idPrefix: string,
  cx: number,
  cy: number,
  boxW: number,
  boxH: number,
  startOrder: number
): Stroke[] {
  const sphereR = 44;
  const centerY = cy - 14;
  const compassR = 23;

  const defs: Array<{
    suffix: string;
    label: string;
    color: string;
    kind: 'sphere-shell' | 'meridian' | 'latitude' | 'temporal-ellipse';
    param: number;
    side?: -1 | 1;
    count: number;
    r: number;
    clipToContour?: boolean;
  }> = [
    {
      suffix: 'shell',
      label: 'Loomis Sphere Shell (Contour)',
      color: '#38bdf8',
      kind: 'sphere-shell',
      param: 0,
      count: 13,
      r: 1.4,
    },
    {
      suffix: 'temporal_l',
      label: 'Left Temporal Cut (-0.84R)',
      color: '#22d3ee',
      kind: 'temporal-ellipse',
      param: 0.84,
      side: -1,
      count: 13,
      r: 1.0,
      clipToContour: true,
    },
    {
      suffix: 'temporal_r',
      label: 'Right Temporal Cut (+0.84R)',
      color: '#22d3ee',
      kind: 'temporal-ellipse',
      param: 0.84,
      side: 1,
      count: 13,
      r: 1.0,
      clipToContour: true,
    },
    {
      suffix: 'lat_hair',
      label: 'Hairline Latitude',
      color: '#67e8f9',
      kind: 'latitude',
      param: -0.5,
      count: 11,
      r: 0.9,
      clipToContour: true,
    },
    {
      suffix: 'lat_brow',
      label: 'Brow Bridge Latitude',
      color: '#a5f3fc',
      kind: 'latitude',
      param: -0.04,
      count: 11,
      r: 1.15,
      clipToContour: true,
    },
    {
      suffix: 'lat_nose',
      label: 'Nose Base Latitude',
      color: '#67e8f9',
      kind: 'latitude',
      param: 0.42,
      count: 11,
      r: 0.9,
      clipToContour: true,
    },
    {
      suffix: 'meridian',
      label: 'Facial Center Meridian',
      color: '#a5f3fc',
      kind: 'meridian',
      param: 0,
      count: 11,
      r: 1.2,
      clipToContour: true,
    },
  ];

  const restStrokes: ManifoldFiberSnapshot[] = [];
  const childStrokes: Stroke[] = [];

  defs.forEach((def, idx) => {
    const sid = `${idPrefix}_${def.suffix}`;
    const order = startOrder + 1 + idx;
    const pts = Array.from({ length: def.count }, (_, k) => {
      const a = (k / Math.max(1, def.count - 1)) * Math.PI * 2;
      return {
        dx: Math.cos(a) * sphereR,
        dy: Math.sin(a) * sphereR,
        r: def.r,
      };
    });
    restStrokes.push({
      id: sid,
      baseOrder: order,
      restNodes: pts,
      analyticConic: {
        kind: def.kind,
        param: def.param,
        side: def.side,
      },
      featureKey: `loomis:${def.suffix}`,
      depthZ: 0,
      viewRole: def.kind === 'sphere-shell' ? 'shell' : 'feature',
      clipToContour: def.clipToContour,
    });
    childStrokes.push(
      makeStroke(
        sid,
        order,
        pts.map((p) => makeNode(cx + p.dx, centerY + p.dy, def.r, 0.95, false)),
        0.95,
        def.color,
        {
          label: def.label,
          fillColor: def.kind === 'sphere-shell' ? 'rgba(34, 211, 238, 0.05)' : undefined,
        }
      )
    );
  });

  const loop = makeStroke(
    `${idPrefix}_atlas`,
    startOrder,
    makeRoundedBoxLoop(cx, cy, boxW, boxH, 3.2, false),
    0.96,
    '#22d3ee',
    {
      fillColor: 'rgba(14, 116, 144, 0.09)',
      label: '@seed/guide_loomis_head_sphere (Drag Line for CoW Δ)',
      manifoldBundle: {
        dim: 3,
        mode: 'spherical-so3',
        lieGroup: 'SO(3)',
        yaw: 0.34,
        pitch: -0.14,
        wPhase: 0,
        cowStyleDeltas: {},
        refGeometry: {
          preset: 'circle',
          contour: makeReferenceContour('circle', compassR, compassR, 12),
          profileGamma: 0.5,
          anchors: [
            { id: 'r', label: 'R', pos: { x: compassR, y: 0 }, radius: 4, color: '#38bdf8', kind: 'ortho' },
            { id: 'l', label: 'L', pos: { x: -compassR, y: 0 }, radius: 4, color: '#38bdf8', kind: 'ortho' },
            { id: 'u', label: 'U', pos: { x: 0, y: -compassR }, radius: 4, color: '#f472b6', kind: 'ortho' },
            { id: 'd', label: 'D', pos: { x: 0, y: compassR }, radius: 4, color: '#fbbf24', kind: 'ortho' },
          ],
          cursor: { x: 0.34 * compassR, y: -0.14 * compassR },
          lastWeights: { orthoYaw: 0.34, orthoPitch: -0.14 },
        },
        cursorPos: { x: 0.34, y: -0.14 },
        cursorPrev: { x: 0.34, y: -0.14 },
        verletInertia: true,
        centeringSpring: false,
        fovPersp: 0.35,
        depthBulge: 0.85,
        maxAngleRad: Math.PI * 0.42,
        autoOrbit: true,
        guideRadiusScale: 1.0,
        compassOffset: { x: -24, y: boxH * 0.5 - 48 },
        compassRadius: compassR,
        sphereRadius: sphereR,
        contourStrokeId: `${idPrefix}_shell`,
        restStrokes,
      },
    }
  );

  return [loop, ...childStrokes];
}

/**
 * RFC-004 v2.1 Zero-Flag Seed 7: @seed/guide_perspective_vanish
 * Dynamic multi-vanishing-point horizon and cross-ratio perspective ray bundle.
 * Rays are ordinary unwired strokes; long-pressing any ray Forks thickened architectural geometry.
 */
function buildPerspectiveVanishSeed(
  idPrefix: string,
  cx: number,
  cy: number,
  boxW: number,
  boxH: number,
  startOrder: number
): Stroke[] {
  const rigCy = cy - 14;
  const horizonY = -26;
  const restStrokes: ManifoldFiberSnapshot[] = [];
  const childStrokes: Stroke[] = [];

  const rayCount = 11; // 1 horizon + 5 VP1 rays + 5 VP2 rays
  for (let i = 0; i < rayCount; i++) {
    const isHorizon = i === 0;
    const isVp1 = i >= 1 && i <= 5;
    const sid = isHorizon
      ? `${idPrefix}_horizon`
      : isVp1
      ? `${idPrefix}_vp1_ray_${i - 1}`
      : `${idPrefix}_vp2_ray_${i - 6}`;
    const order = startOrder + 1 + i;
    const baseR = isHorizon ? 1.55 : 1.05;
    const color = isHorizon ? '#f8fafc' : isVp1 ? '#38bdf8' : '#a78bfa';

    restStrokes.push({
      id: sid,
      baseOrder: order,
      restNodes: [
        { dx: -95, dy: horizonY, r: baseR },
        { dx: 0, dy: horizonY, r: baseR },
        { dx: 95, dy: horizonY, r: baseR },
      ],
      depthZ: 0,
      viewRole: 'feature',
    });

    childStrokes.push(
      makeStroke(
        sid,
        order,
        [
          makeNode(cx - 95, rigCy + horizonY, baseR, 1, false),
          makeNode(cx, rigCy + horizonY, baseR, 1, false),
          makeNode(cx + 95, rigCy + horizonY, baseR, 1, false),
        ],
        0.96,
        color,
        {
          label: isHorizon ? 'Horizon Line' : isVp1 ? `VP1 Ray #${i}` : `VP2 Ray #${i - 5}`,
        }
      )
    );
  }

  const loop = makeStroke(
    `${idPrefix}_atlas`,
    startOrder,
    makeRoundedBoxLoop(cx, cy, boxW, boxH, 3.2, false),
    0.96,
    '#67e8f9',
    {
      fillColor: 'rgba(15, 23, 42, 0.25)',
      label: '@seed/guide_perspective_vanish (2-VP Cross-Ratio)',
      manifoldBundle: {
        dim: 3,
        mode: 'perspective-vanish',
        lieGroup: 'SO(3)',
        yaw: 0,
        pitch: 0,
        wPhase: 0,
        cursorPos: { x: 0, y: 0 },
        cursorPrev: { x: 0, y: 0 },
        verletInertia: false,
        fovPersp: 0,
        depthBulge: 0,
        autoOrbit: false,
        guideRadiusScale: 1.0,
        perspectiveRig: {
          horizonY,
          raySpan: 112,
          vanishingPoints: [
            { id: 'vp1', label: 'VP1', pos: { x: -96, y: horizonY }, color: '#38bdf8' },
            { id: 'vp2', label: 'VP2', pos: { x: 96, y: horizonY }, color: '#a78bfa' },
          ],
        },
        compassOffset: { x: 0, y: boxH * 0.5 - 42 },
        compassRadius: 20,
        sphereRadius: 48,
        restStrokes,
      },
    }
  );

  return [loop, ...childStrokes];
}

/**
 * RFC-003 v2.0 + RFC-004 v3.0 Seed 8: @seed/chip_3d_lineart_projector
 * 10-vertex / 16-triangle / 24-edge Winged-Edge 3D Mecha Visor Prism TensorBuffer<1, f32>
 * projected via Project3DLineArt.wast with silhouette/crease extraction, hidden-line removal,
 * exposed xrayAlpha wire, and Frenet Copy-on-Write Soul Styling Delta_style(f_k).
 */
function buildChip3DLineArtSeed(
  idPrefix: string,
  cx: number,
  cy: number,
  boxW: number,
  boxH: number,
  startOrder: number
): Stroke[] {
  const sphereR = 46;
  const centerY = cy - 14;
  const compassR = 23;

  const vertices: Array<[number, number, number]> = [
    [0, -0.92, 0.28], // 0: Crown Front Peak
    [0, -0.92, -0.36], // 1: Crown Rear Peak
    [0, -0.18, 0.88], // 2: Visor Center Prow
    [0.78, -0.26, 0.22], // 3: Right Temple
    [0, -0.3, -0.78], // 4: Rear Occiput
    [-0.78, -0.26, 0.22], // 5: Left Temple
    [0, 0.58, 0.72], // 6: Chin Prow
    [0.62, 0.42, 0.14], // 7: Right Jaw
    [0, 0.44, -0.62], // 8: Nape
    [-0.62, 0.42, 0.14], // 9: Left Jaw
  ];

  const faces: Array<[number, number, number]> = [
    [0, 5, 1],
    [0, 1, 3],
    [0, 2, 5],
    [0, 3, 2],
    [1, 5, 4],
    [1, 4, 3],
    [2, 3, 7],
    [2, 7, 6],
    [3, 4, 8],
    [3, 8, 7],
    [4, 5, 9],
    [4, 9, 8],
    [5, 2, 6],
    [5, 6, 9],
    [6, 7, 8],
    [6, 8, 9],
  ];

  const diagSeams = new Set(['2-7', '3-8', '4-9', '5-6']);
  const edgeMap = new Map<string, { v0: number; v1: number; f0: number; f1: number }>();
  faces.forEach((tri, fIdx) => {
    const pairs: Array<[number, number]> = [
      [tri[0], tri[1]],
      [tri[1], tri[2]],
      [tri[2], tri[0]],
    ];
    for (const [a, b] of pairs) {
      const lo = Math.min(a, b);
      const hi = Math.max(a, b);
      const key = `${lo}-${hi}`;
      const existing = edgeMap.get(key);
      if (!existing) {
        edgeMap.set(key, { v0: lo, v1: hi, f0: fIdx, f1: -1 });
      } else {
        existing.f1 = fIdx;
      }
    }
  });

  const edges: Mesh3DEdge[] = Array.from(edgeMap.entries()).map(([pairKey, info], idx) => {
    const isCrease = !diagSeams.has(pairKey);
    return {
      featureKey: `visor3d:edge_${pairKey}`,
      v0: info.v0,
      v1: info.v1,
      f0: info.f0,
      f1: info.f1,
      isCrease,
      baseR: info.v0 <= 1 || pairKey === '2-6' ? 1.85 : 1.55,
      label: isCrease ? `Crease Edge ${pairKey}` : `Tri Seam ${idx}`,
    };
  });

  const mesh3d: Mesh3DTensorSpec = {
    title: '@seed/chip_3d_lineart_projector',
    vertices,
    faces,
    edges,
  };

  const restStrokes: ManifoldFiberSnapshot[] = [];
  const childStrokes: Stroke[] = [];

  edges.forEach((edge, idx) => {
    const sid = `${idPrefix}_edge_${idx}`;
    const order = startOrder + 1 + idx;
    const pA = vertices[edge.v0];
    const pB = vertices[edge.v1];
    const restNodes = Array.from({ length: 5 }, (_, k) => {
      const t = k / 4;
      return {
        dx: (pA[0] + (pB[0] - pA[0]) * t) * sphereR,
        dy: (pA[1] + (pB[1] - pA[1]) * t) * sphereR,
        r: edge.baseR,
      };
    });
    restStrokes.push({
      id: sid,
      baseOrder: order,
      restNodes,
      featureKey: edge.featureKey,
      meshEdgeIndex: idx,
      depthZ: (pA[2] + pB[2]) * 0.5,
      viewRole: 'feature',
    });
    childStrokes.push(
      makeStroke(
        sid,
        order,
        restNodes.map((n) => makeNode(cx + n.dx, centerY + n.dy, n.r, 1, false)),
        0.95,
        edge.v0 === 2 || edge.v1 === 2 ? '#34d399' : '#7dd3fc',
        { label: `${edge.label} [${edge.featureKey}]` }
      )
    );
  });

  const loop = makeStroke(
    `${idPrefix}_atlas`,
    startOrder,
    makeRoundedBoxLoop(cx, cy, boxW, boxH, 3.2, false),
    0.96,
    '#34d399',
    {
      fillColor: 'rgba(16, 185, 129, 0.08)',
      label: '@seed/chip_3d_lineart_projector (Drag Edge for CoW Δ)',
      tensor: {
        dim: 1,
        channels: 3,
        shape: [vertices.length, 3],
        role: 'mesh-3d',
        title: '@seed/chip_3d_lineart_projector',
        mesh3d,
      },
      wastFn: {
        title: 'Project3DLineArt.wast',
        source: '(+ (* (cos yaw) 0.5) (* fov 0.25))',
        lastValue: 0,
        pulseFlash: 0,
      },
      manifoldBundle: {
        dim: 3,
        mode: 'mesh-lineart',
        lieGroup: 'SO(3)',
        yaw: 0.42,
        pitch: -0.2,
        wPhase: 0,
        cowStyleDeltas: {},
        refGeometry: {
          preset: 'circle',
          contour: makeReferenceContour('circle', compassR, compassR, 12),
          profileGamma: 0.5,
          anchors: [
            { id: 'r', label: 'R', pos: { x: compassR, y: 0 }, radius: 4, color: '#38bdf8', kind: 'ortho' },
            { id: 'l', label: 'L', pos: { x: -compassR, y: 0 }, radius: 4, color: '#38bdf8', kind: 'ortho' },
            { id: 'u', label: 'U', pos: { x: 0, y: -compassR }, radius: 4, color: '#f472b6', kind: 'ortho' },
            { id: 'd', label: 'D', pos: { x: 0, y: compassR }, radius: 4, color: '#fbbf24', kind: 'ortho' },
          ],
          cursor: { x: 0.42 * compassR, y: -0.2 * compassR },
          lastWeights: { orthoYaw: 0.42, orthoPitch: -0.2 },
        },
        cursorPos: { x: 0.42, y: -0.2 },
        cursorPrev: { x: 0.42, y: -0.2 },
        verletInertia: true,
        centeringSpring: false,
        fovPersp: 0.42,
        depthBulge: 0.85,
        maxAngleRad: Math.PI * 0.65,
        autoOrbit: false,
        guideRadiusScale: 1.0,
        xrayAlpha: 0.25,
        compassOffset: { x: -24, y: boxH * 0.5 - 48 },
        compassRadius: compassR,
        sphereRadius: sphereR,
        restStrokes,
      },
    }
  );

  return [loop, ...childStrokes];
}

function buildCurveSkinningSeed(
  idPrefix: string,
  cx: number,
  cy: number,
  boxW: number,
  boxH: number,
  startOrder: number
): Stroke[] {
  const spineBonePts = [
    { dx: -56, dy: 88, r: 9.5, w: 1, pinned: true },
    { dx: -58, dy: 28, r: 8.8, w: 1, pinned: false },
    { dx: -52, dy: -38, r: 8.2, w: 1, pinned: false },
  ];
  const armBonePts = [
    { dx: -52, dy: -38, r: 8.5, w: 1, pinned: true },
    { dx: -12, dy: -34, r: 7.2, w: 1, pinned: false },
    { dx: 28, dy: -26, r: 6.2, w: 1, pinned: false },
    { dx: 72, dy: -24, r: 5.0, w: 1, pinned: false },
    { dx: 114, dy: -28, r: 4.2, w: 1, pinned: false },
  ];

  const skinSpecs: Array<{
    key: string;
    label: string;
    color: string;
    stiffness: number;
    secondaryVerlet?: boolean;
    pts: Array<[number, number, number]>;
  }> = [
    {
      key: 'torso_front',
      label: 'Chest & Torso Front (G₀)',
      color: '#e2e8f0',
      stiffness: 0.92,
      pts: [
        [-28, -58, 2.6],
        [-22, -16, 2.6],
        [-22, 34, 2.6],
        [-24, 84, 2.6],
      ],
    },
    {
      key: 'torso_back',
      label: 'Torso Back Contour (G₀)',
      color: '#e2e8f0',
      stiffness: 0.92,
      pts: [
        [-84, -44, 2.6],
        [-88, 16, 2.6],
        [-82, 84, 2.6],
      ],
    },
    {
      key: 'collar',
      label: 'Collar Arc (G₀)',
      color: '#7dd3fc',
      stiffness: 0.92,
      pts: [
        [-74, -62, 2.3],
        [-50, -48, 2.4],
        [-28, -58, 2.3],
      ],
    },
    {
      key: 'upper_arm',
      label: 'Upper Arm & Bicep Silhouette (G₀)',
      color: '#f8fafc',
      stiffness: 0.92,
      pts: [
        [-46, -56, 2.6],
        [-10, -52, 2.6],
        [28, -42, 2.5],
        [74, -37, 2.4],
        [114, -38, 2.3],
      ],
    },
    {
      key: 'lower_arm',
      label: 'Inner Elbow & Forearm Contour (G₀)',
      color: '#f8fafc',
      stiffness: 0.92,
      pts: [
        [-32, -18, 2.6],
        [-6, -15, 2.5],
        [28, -10, 2.5],
        [72, -11, 2.4],
        [112, -17, 2.3],
      ],
    },
    {
      key: 'sleeve_cuff',
      label: 'Sleeve Seam (G₀)',
      color: '#7dd3fc',
      stiffness: 0.92,
      pts: [
        [6, -50, 2.1],
        [12, -30, 2.2],
        [6, -12, 2.1],
      ],
    },
    {
      key: 'hand_arc',
      label: 'Hand Contour (G₀)',
      color: '#f8fafc',
      stiffness: 0.92,
      pts: [
        [114, -38, 2.2],
        [136, -34, 2.2],
        [140, -22, 2.2],
        [124, -14, 2.2],
        [112, -17, 2.2],
      ],
    },
    {
      key: 'scarf_verlet',
      label: 'Verlet Scarf Ribbon (k=0.22)',
      color: '#f472b6',
      stiffness: 0.22,
      secondaryVerlet: true,
      pts: [
        [-68, -46, 3.6],
        [-90, -10, 3.3],
        [-106, 30, 3.0],
        [-116, 70, 2.6],
      ],
    },
  ];

  const spineId = `${idPrefix}_bone_spine`;
  const armId = `${idPrefix}_bone_arm`;
  const rig: CurveSkinningRig = {
    jointSmoothness: 0.72,
    baseFalloff: 44,
    bones: [
      {
        id: spineId,
        label: 'Torso Spine Bone (S_bone)',
        restNodes: spineBonePts.map((p) => ({ dx: p.dx, dy: p.dy, r: p.r, w: p.w })),
      },
      {
        id: armId,
        label: 'Arm Curve Bone (S_bone)',
        restNodes: armBonePts.map((p) => ({ dx: p.dx, dy: p.dy, r: p.r, w: p.w })),
      },
    ],
    restStrokes: [],
    cowStyleDeltas: {},
  };

  const childStrokes: Stroke[] = [];
  let order = startOrder + 1;

  // Skin strokes + secondary Verlet ribbon
  for (const spec of skinSpecs) {
    const sid = `${idPrefix}_${spec.key}`;
    rig.restStrokes.push({
      id: sid,
      featureKey: `skin:${spec.key}`,
      baseOrder: order,
      secondaryVerlet: spec.secondaryVerlet,
      restNodes: spec.pts.map(([dx, dy, r]) => ({ dx, dy, r, w: 1 })),
    });
    childStrokes.push(
      makeStroke(
        sid,
        order,
        spec.pts.map(([dx, dy, r], idx) =>
          makeNode(cx + dx, cy + dy, r, 1, Boolean(spec.secondaryVerlet && idx === 0))
        ),
        spec.stiffness,
        spec.color,
        {
          label: spec.label,
          dynamic: Boolean(spec.secondaryVerlet),
        }
      )
    );
    order++;
  }

  // High-stiffness k=1.0 Bone Splines (S_bone)
  childStrokes.push(
    makeStroke(
      spineId,
      order++,
      spineBonePts.map((p) => makeNode(cx + p.dx, cy + p.dy, p.r, p.w, p.pinned)),
      1.0,
      '#f59e0b',
      { label: 'Torso Spine Bone (k=1.0)', dynamic: true }
    )
  );
  childStrokes.push(
    makeStroke(
      armId,
      order++,
      armBonePts.map((p) => makeNode(cx + p.dx, cy + p.dy, p.r, p.w, p.pinned)),
      1.0,
      '#fbbf24',
      { label: 'Arm Curve Bone (k=1.0 · Drag Tip = IK / Halo = Weight)', dynamic: true }
    )
  );

  const loop = makeStroke(
    `${idPrefix}_capsule`,
    startOrder,
    makeRoundedBoxLoop(cx, cy, boxW, boxH, 3.4, false),
    0.96,
    '#f59e0b',
    {
      fillColor: 'rgba(245, 158, 11, 0.07)',
      label: '@seed/chip_curve_skinning (Drag Bone Tip = IK · Pinch Halo = Weight r_b · Drag Skin = CoW Δ)',
      wastFn: {
        title: 'CurveSkinning.wast',
        source: '(+ (* s_smooth 0.5) 0.36)',
        lastValue: 0.72,
        pulseFlash: 0,
      },
      curveSkinning: rig,
    }
  );

  return [loop, ...childStrokes];
}

function buildUniversalFieldGuideLab(): Stroke[] {
  // 1. @seed/binder_universal_field_guide (Top-Left)
  const skinStrokes = buildCurveSkinningSeed('fg_skin', -235, -75, 420, 290, 1);
  if (skinStrokes[0]) {
    skinStrokes[0].label = '@seed/binder_universal_field_guide (IK · Halo Weight · Verlet)';
  }

  // 2. @seed/guide_3d_projection_armature (Top-Right)
  const loomisStrokes = buildLoomisHeadSeed('fg_loomis', 210, -75, 340, 290, 40);
  if (loomisStrokes[0]?.manifoldBundle) {
    loomisStrokes[0].manifoldBundle.autoOrbit = false;
    loomisStrokes[0].label = '@seed/guide_3d_projection_armature (Drag Crosshairs Directly)';
  }

  // 3. @seed/env_force_streamline (Bottom-Left)
  const forceStrokes: Stroke[] = [
    makeStroke(
      'fg_force_loop',
      80,
      makeRoundedBoxLoop(-235, 225, 420, 235, 3.4, false),
      0.95,
      '#34d399',
      {
        fillColor: 'rgba(16, 185, 129, 0.08)',
        label: '@seed/env_force_streamline (Bend S-Wave = Wind · Shrink <14px = Zero-G)',
        handler: 'gravity',
        blendRadius: 20,
        forceGuideStrokeId: 'fg_force_guide',
      }
    ),
    makeStroke(
      'fg_force_guide',
      81,
      [
        makeNode(-400, 168, 2.8, 1, false),
        makeNode(-295, 160, 2.8, 1, false),
        makeNode(-235, 235, 2.8, 1, false),
        makeNode(-150, 290, 2.8, 1, false),
        makeNode(-65, 260, 2.8, 1, false),
      ],
      0.72,
      '#34d399',
      { label: 'Streamline Vector Guide (Drag to Bend / Shrink)', dynamic: false }
    ),
    makeStroke(
      'fg_force_drop_a',
      82,
      makeLoopNodes(-370, 170, 16, 16, 8, 2.2, false),
      0.3,
      '#38bdf8',
      { label: 'Streamline Droplet A', dynamic: true }
    ),
    makeStroke(
      'fg_force_drop_b',
      83,
      makeLoopNodes(-290, 195, 14, 14, 8, 2.2, false),
      0.3,
      '#7dd3fc',
      { label: 'Streamline Droplet B', dynamic: true }
    ),
    makeStroke(
      'fg_force_ribbon',
      84,
      [
        makeNode(-330, 155, 3.8, 1, true),
        makeNode(-295, 162, 3.4, 1, false),
        makeNode(-260, 176, 3.0, 1, false),
        makeNode(-225, 198, 2.6, 1, false),
      ],
      0.22,
      '#fbbf24',
      { label: 'Wind-Driven Ribbon (k=0.22)', dynamic: true }
    ),
  ];

  // 4. @seed/text_shaper_flow (Middle-Right)
  const textStrokes: Stroke[] = [
    makeStroke(
      'fg_text_loop',
      90,
      makeRoundedBoxLoop(210, 175, 340, 138, 3.2, false),
      0.95,
      '#7dd3fc',
      {
        fillColor: 'rgba(125, 211, 252, 0.08)',
        label: '@seed/text_shaper_flow (Bend Baseline / Topline)',
        tensor: {
          dim: 1,
          channels: 1,
          shape: [65536],
          role: 'font-bytes',
          title: 'VariableSans.ttf',
          fontShaper: {
            text: 'MO2D FLOW',
            wght: 700,
            slnt: -6,
            fontSize: 28,
            expanded: false,
            baselineStrokeId: 'fg_text_base',
            toplineStrokeId: 'fg_text_top',
          },
        },
      }
    ),
    makeStroke(
      'fg_text_base',
      91,
      [
        makeNode(72, 206, 2.4, 1, false),
        makeNode(165, 184, 2.4, 1, false),
        makeNode(255, 196, 2.4, 1, false),
        makeNode(348, 212, 2.4, 1, false),
      ],
      0.7,
      '#38bdf8',
      { label: 'Text Flow Baseline Guide', dynamic: false }
    ),
    makeStroke(
      'fg_text_top',
      92,
      [
        makeNode(72, 146, 2.0, 1, false),
        makeNode(165, 138, 2.0, 1, false),
        makeNode(255, 130, 2.0, 1, false),
        makeNode(348, 122, 2.0, 1, false),
      ],
      0.7,
      '#f472b6',
      { label: 'Text Flow Topline Perspective Guide', dynamic: false }
    ),
  ];

  // 5. @seed/synth_pitch_envelope (Bottom-Right)
  const audioStrokes: Stroke[] = [
    makeStroke(
      'fg_audio_loop',
      95,
      makeRoundedBoxLoop(210, 326, 340, 114, 3.2, false),
      0.95,
      '#a78bfa',
      {
        fillColor: 'rgba(167, 139, 250, 0.09)',
        label: '@seed/synth_pitch_envelope (Y=Pitch · Radius=Amp)',
        handler: 'audio-bus',
        tensor: {
          dim: 1,
          channels: 1,
          shape: [24],
          role: 'audio-pcm',
          title: 'Envelope Synth',
          baseFreq: 261.63,
          waveform: 'triangle',
          cursorU: 0.1,
          rate: 0.35,
          audioGuideStrokeId: 'fg_audio_guide',
          samples: Array.from({ length: 24 }, (_, i) => 0.3 + 0.4 * Math.abs(Math.sin(i * 0.45))),
        },
      }
    ),
    makeStroke(
      'fg_audio_guide',
      96,
      [
        makeNode(68, 348, 3.6, 1, false),
        makeNode(158, 294, 8.8, 1, false),
        makeNode(256, 352, 4.4, 1, false),
        makeNode(352, 298, 10.2, 1, false),
      ],
      0.68,
      '#c084fc',
      { label: 'Audio Pitch & Radius Envelope Guide', dynamic: false }
    ),
  ];

  return [...skinStrokes, ...loomisStrokes, ...forceStrokes, ...textStrokes, ...audioStrokes];
}

export const SEED_PRESETS = [
  { id: 'genesis-v4', label: 'Genesis v4.3 Ecosystem' },
  { id: 'field-guide-v43', label: 'Universal Field-Guide Lab (v4.3)' },
  { id: 'manifold-atlas', label: 'RFC-004 Manifold & Rotor4D Lab' },
  { id: 'curve-skinning', label: 'Curve-Bone Skinning Lab (Seed 9)' },
  { id: 'liquid-sdf', label: 'Liquid SDF & Morph Lab' },
  { id: 'type-rbf', label: 'Typography & RBF Warp Lab' },
] as const;

export type SeedPresetId = (typeof SEED_PRESETS)[number]['id'];

export function createSeedWorld(preset: SeedPresetId = 'genesis-v4'): WorldState {
  let strokes: Stroke[] = [];
  let ghosts: GhostStroke[] = [];

  if (preset === 'genesis-v4') {
    const atlasStrokes = buildManifoldAtlas('atlas4d', 560, -14, 195, 224, 23, 4, 0.85);
    strokes = [
      // 1. Liquid Smooth-Blend Gravity Loop (smin=30) + Dynamic Droplet Loops + Slingshot Ribbon
      makeStroke(
        'env_liquid_gravity',
        1,
        makeRoundedBoxLoop(-245, -18, 300, 265, 3.6, false),
        0.94,
        '#38bdf8',
        {
          fillColor: 'rgba(14, 165, 233, 0.08)',
          label: 'Liquid Gravity Mold',
          handler: 'gravity',
          blendRadius: 30,
        }
      ),
      makeStroke(
        'liquid_orb_a',
        2,
        makeLoopNodes(-295, -75, 28, 28, 10, 2.2, false),
        0.35,
        '#38bdf8',
        { label: 'Metaball Orb A', dynamic: true }
      ),
      makeStroke(
        'liquid_orb_b',
        3,
        makeLoopNodes(-240, -45, 24, 24, 10, 2.2, false),
        0.32,
        '#f472b6',
        { label: 'Metaball Orb B', dynamic: true }
      ),
      makeStroke(
        'slingshot_ribbon',
        4,
        [
          makeNode(-190, -108, 5.2, 1, true),
          makeNode(-160, -68, 4.6, 1, false, 6.2, -1.0),
          makeNode(-136, -24, 4.0, 1, false, 9.5, -1.5),
          makeNode(-122, 18, 3.4, 1, false, 12.0, -2.0),
        ],
        0.2,
        '#fbbf24',
        { label: 'Slingshot Ribbon (drag dashed tail)', dynamic: true }
      ),

      // 2. Membrane Locality & Portal Pin Showcase
      makeStroke(
        'membrane_host',
        5,
        makeRoundedBoxLoop(-245, 195, 260, 115, 3.5, false),
        0.95,
        '#0ea5e9',
        {
          fillColor: 'rgba(14, 165, 233, 0.08)',
          label: 'Membrane Portal Host',
          handler: 'underwater',
        }
      ),
      makeStroke(
        'portal_kelp',
        6,
        [
          makeNode(-295, 232, 4.5, 1, true),
          makeNode(-275, 196, 4.0, 1, false, 2.5, 0),
          makeNode(-255, 164, 3.4, 1, false, -2.0, 0),
        ],
        0.18,
        '#2dd4bf',
        { label: 'Inner Oscillator', dynamic: true }
      ),
      makeWire('wire_portal_in', 7, -255, 164, -115, 195, '#34d399', {
        bendY: -8,
        label: 'Inner Membrane Wire',
      }),
      makeStroke(
        'chip_portal_relay',
        8,
        makeRoundedBoxLoop(42, 195, 168, 72, 3.2, false),
        0.96,
        '#34d399',
        {
          fillColor: 'rgba(16, 185, 129, 0.12)',
          label: 'WastFn Portal Receiver',
          wastFn: {
            title: 'portal->tone',
            source: '(if (> speed 90) (effect \'sound (+ 240 (* speed 0.6)) 0.1 \'triangle) speed)',
            lastValue: 0,
            pulseFlash: 0,
          },
        }
      ),
      makeWire('wire_portal_out', 9, -115, 195, -42, 195, '#34d399', {
        bendY: -10,
        label: 'Portal Pin Outer Relay',
      }),

      // 3. Modern Two-State Typography Shaper Loop + Variable-Font wght Wire
      makeStroke(
        'loop_typography',
        10,
        makeRoundedBoxLoop(70, -108, 225, 102, 3.2, false),
        0.95,
        '#7dd3fc',
        {
          fillColor: 'rgba(125, 211, 252, 0.08)',
          label: 'Modern Font Shaper (Zoom >=215% or Expand)',
          tensor: {
            dim: 1,
            channels: 1,
            shape: [65536],
            role: 'font-bytes',
            title: 'Inter-VF.ttf',
            fontShaper: {
              text: 'MO2D',
              wght: 620,
              slnt: -5,
              fontSize: 32,
              expanded: false,
            },
          },
        }
      ),
      makeWire('wire_font_wght', 11, -18, -212, -42, -159, '#7dd3fc', {
        bendY: -6,
        label: 'wght Axis Wire',
      }),

      // 4. Cross-Topology SDF Morph Loop
      makeStroke(
        'loop_cross_morph',
        12,
        makeRoundedBoxLoop(70, 50, 215, 128, 3.4, false),
        0.95,
        '#a78bfa',
        {
          fillColor: 'rgba(167, 139, 250, 0.08)',
          label: 'Cross-Topology SDF Morph',
          morphAlpha: 0.5,
        }
      ),
      makeStroke(
        'morph_shape_a',
        13,
        makeTriangleLoop(22, 50, 32, 30, 2.2, false),
        0.94,
        '#38bdf8',
        { label: 'Morph Source (Triangle)' }
      ),
      makeStroke(
        'morph_shape_b',
        14,
        makeRoundedBoxLoop(116, 50, 58, 52, 2.2, false),
        0.94,
        '#f472b6',
        { label: 'Morph Target (Box)' }
      ),

      // 5. Singularity-Free RBF Diffeomorphic Image Tensor Loop
      makeStroke(
        'loop_rbf_image',
        15,
        makeLoopNodes(325, -78, 96, 86, 14, 3.4, false),
        0.92,
        '#f472b6',
        {
          fillColor: 'rgba(244, 114, 182, 0.08)',
          label: 'RBF Diffeomorphic Tensor<2,RGBA>',
          rbfWarps: [
            { center: { x: 325, y: -78 }, delta: { x: 24, y: -16 }, sigma: 42 },
          ],
          tensor: {
            dim: 2,
            channels: 4,
            shape: [256, 256],
            role: 'image-rgba',
            title: 'RBF Prism Grid',
            imageSpec: {
              motif: 'checker',
              restCenter: { x: 325, y: -78 },
              restRadius: 84,
            },
          },
        }
      ),
      makeStroke(
        'rbf_hole',
        16,
        makeLoopNodes(358, -54, 24, 24, 10, 2.6, true),
        0.94,
        '#fbcfe8',
        { label: 'CCW Hole (-1)' }
      ),

      // 6. Visual Rewrite Rule (L => R) + Algebraic Sandbox + Audio + 4D Manifold Atlas
      makeStroke(
        'rule_left_loop',
        17,
        makeRoundedBoxLoop(260, 74, 62, 46, 2.8, false),
        0.94,
        '#fbbf24',
        { fillColor: 'rgba(251, 191, 36, 0.1)', label: 'Pattern L' }
      ),
      makeStroke(
        'rule_right_loop',
        18,
        makeRoundedBoxLoop(388, 74, 62, 46, 2.8, false),
        0.94,
        '#34d399',
        { fillColor: 'rgba(52, 211, 153, 0.1)', label: 'Template R' }
      ),
      makeWire('wire_rewrite_lr', 19, 291, 74, 357, 74, '#fbbf24', {
        isRewriteRuleWire: true,
        bendY: -12,
        label: 'Visual Rewrite Rule (L => R)',
      }),
      makeStroke(
        'env_sandbox',
        20,
        makeRoundedBoxLoop(325, 190, 215, 122, 3.6, false),
        0.95,
        '#f59e0b',
        {
          fillColor: 'rgba(245, 158, 11, 0.08)',
          label: 'Sandbox Effect Membrane',
          handler: 'sandbox',
        }
      ),
      makeStroke(
        'chip_sandbox',
        21,
        makeRoundedBoxLoop(325, 190, 140, 62, 3.0, false),
        0.96,
        '#fbbf24',
        {
          fillColor: 'rgba(251, 191, 36, 0.12)',
          label: 'Sandboxed WastFn',
          wastFn: {
            title: 'untrusted-pulse',
            source: '(if (> (sin (* t 2.2)) 0.96) (effect \'impulse! 0 -180) (sin (* t 2.2)))',
            lastValue: 0,
            pulseFlash: 0,
          },
        }
      ),
      makeStroke(
        'loop_audio_pcm',
        22,
        makeLoopNodes(-245, -210, 110, 44, 12, 3.2, false),
        0.94,
        '#a78bfa',
        {
          fillColor: 'rgba(167, 139, 250, 0.1)',
          label: 'Audio Tensor<1,PCM>',
          handler: 'audio-bus',
          tensor: {
            dim: 1,
            channels: 1,
            shape: [28],
            role: 'audio-pcm',
            title: '440Hz Wavetable',
            baseFreq: 261.63,
            waveform: 'triangle',
            cursorU: 0.1,
            rate: 0.35,
            samples: Array.from(
              { length: 28 },
              (_, i) => Math.sin(i * 0.65) * 0.6 + Math.cos(i * 1.4) * 0.35
            ),
          },
        }
      ),
      ...atlasStrokes,
    ];

    ghosts = [
      {
        id: 'ghost_collapse_smin_drop',
        nodes: makeLoopNodes(-195, -80, 22, 22, 10, 2.4, false),
        stiffness: 0.3,
        color: '#34d399',
        reason: 'Inject 3rd Liquid Droplet',
      },
      {
        id: 'ghost_collapse_lfo',
        nodes: makeLoopNodes(215, -206, 68, 30, 10, 3.0, false),
        stiffness: 0.92,
        color: '#7dd3fc',
        reason: 'Add Zero-G LFO WastFn',
        handler: 'zero-g',
        wastFn: {
          title: 'lfo',
          source: '(* 0.5 (+ 1 (sin (* t 3))))',
          lastValue: 0,
          pulseFlash: 0,
        },
      },
    ];
  } else if (preset === 'manifold-atlas') {
    const so3 = buildManifoldAtlas('so3_head', -290, -24, 268, 278, 1, 3, 1.12, true);
    const cyclic = buildCyclicOrbitAtlas('cyclic_head', 0, -24, 244, 278, 20, 1.1);
    const rotor4d = buildTesseract4DRig('rotor4d_cube', 290, -24, 244, 278, 40, 1.12);
    const volumeSquash = buildVolumeSquashAtlas('ref_squash', 0, 305, 290, 128, 100);
    const loomisHead = buildLoomisHeadSeed('loomis_guide', -305, 315, 270, 235, 110);
    const perspVanish = buildPerspectiveVanishSeed('persp_vanish', 305, 315, 270, 235, 130);
    const chip3dLineArt = buildChip3DLineArtSeed('chip_3d_lineart', 0, 505, 296, 240, 160);
    strokes = [
      ...so3,
      ...cyclic,
      ...rotor4d,
      makeStroke(
        'atlas_guide_chip',
        90,
        makeRoundedBoxLoop(0, 185, 290, 72, 3.0, false),
        0.96,
        '#34d399',
        {
          fillColor: 'rgba(16, 185, 129, 0.12)',
          label: 'ReferenceWeightField / Project3DLineArt WastFn',
          wastFn: {
            title: 'ref-weight-field',
            source: '(+ (* (sin (* yaw 1.047)) (cos (* pitch 1.047))) (* fov 0.25))',
            lastValue: 0,
            pulseFlash: 0,
          },
        }
      ),
      makeWire('wire_so3_guide', 91, -280, 110, -145, 185, '#38bdf8', {
        bendY: 14,
        label: 'Pin_Out_Yaw / Pitch Relay',
      }),
      makeWire('wire_rotor4d_guide', 92, 280, 110, 145, 185, '#a78bfa', {
        bendY: 14,
        label: 'Rotor4D Clifford Relay',
      }),
      ...volumeSquash,
      ...loomisHead,
      ...perspVanish,
      ...chip3dLineArt,
    ];
    ghosts = [];
  } else if (preset === 'field-guide-v43') {
    strokes = buildUniversalFieldGuideLab();
    ghosts = [];
  } else if (preset === 'curve-skinning') {
    strokes = buildCurveSkinningSeed('curve_skin', 0, 0, 470, 350, 1);
    ghosts = [];
  } else if (preset === 'liquid-sdf') {
    strokes = [
      makeStroke(
        'liquid_lab_mold',
        1,
        makeRoundedBoxLoop(-145, 0, 320, 290, 3.6, false),
        0.94,
        '#38bdf8',
        {
          fillColor: 'rgba(56, 189, 248, 0.08)',
          label: 'Smooth-Min Liquid Mold (smin=36)',
          handler: 'zero-g',
          blendRadius: 36,
        }
      ),
      makeStroke(
        'blob_alpha',
        2,
        makeLoopNodes(-205, -20, 42, 42, 12, 2.4, false),
        0.28,
        '#38bdf8',
        { label: 'Droplet Alpha', dynamic: true }
      ),
      makeStroke(
        'blob_beta',
        3,
        makeLoopNodes(-110, 18, 38, 38, 12, 2.4, false),
        0.28,
        '#34d399',
        { label: 'Droplet Beta', dynamic: true }
      ),
      makeStroke(
        'blob_gamma',
        4,
        makeTriangleLoop(-155, -80, 34, 30, 2.4, false),
        0.35,
        '#f472b6',
        { label: 'Sharp Triangle Blob', dynamic: true }
      ),
      makeStroke(
        'morph_lab_loop',
        5,
        makeRoundedBoxLoop(210, 0, 280, 260, 3.6, false),
        0.95,
        '#a78bfa',
        {
          fillColor: 'rgba(167, 139, 250, 0.08)',
          label: 'Cross-Topology SDF Morph Field',
          morphAlpha: 0.5,
        }
      ),
      makeStroke(
        'morph_ring_outer',
        6,
        makeLoopNodes(150, -10, 46, 46, 12, 2.4, false),
        0.94,
        '#7dd3fc',
        { label: 'Circle Shape' }
      ),
      makeStroke(
        'morph_tri_target',
        7,
        makeTriangleLoop(265, 10, 48, 44, 2.4, false),
        0.94,
        '#fbbf24',
        { label: 'Triangle Shape' }
      ),
    ];
    ghosts = [];
  } else {
    strokes = [
      makeStroke(
        'type_lab_font',
        1,
        makeRoundedBoxLoop(-155, -20, 290, 165, 3.4, false),
        0.95,
        '#7dd3fc',
        {
          fillColor: 'rgba(125, 211, 252, 0.08)',
          label: 'OpenType Shaper (Zoom >=215% to Expand)',
          tensor: {
            dim: 1,
            channels: 1,
            shape: [131072],
            role: 'font-bytes',
            title: 'VariableSans.ttf',
            fontShaper: {
              text: 'A O D',
              wght: 540,
              slnt: -8,
              fontSize: 42,
              expanded: false,
            },
          },
        }
      ),
      makeWire('wire_type_wght', 2, -260, -155, -225, -102, '#7dd3fc', {
        bendY: -10,
        label: 'wght Control Wire',
      }),
      makeStroke(
        'rbf_lab_image',
        3,
        makeLoopNodes(205, -10, 138, 122, 16, 3.6, false),
        0.92,
        '#f472b6',
        {
          fillColor: 'rgba(244, 114, 182, 0.08)',
          label: 'RBF Inverse Warp Canvas (Drag Inside)',
          rbfWarps: [
            { center: { x: 185, y: -30 }, delta: { x: 28, y: -18 }, sigma: 54 },
            { center: { x: 235, y: 20 }, delta: { x: -22, y: 18 }, sigma: 48 },
          ],
          tensor: {
            dim: 2,
            channels: 4,
            shape: [512, 512],
            role: 'image-rgba',
            title: 'Diffeomorphic Checker Field',
            imageSpec: {
              motif: 'checker',
              restCenter: { x: 205, y: -10 },
              restRadius: 120,
            },
          },
        }
      ),
      makeStroke(
        'rbf_lab_cutout',
        4,
        makeLoopNodes(245, 22, 32, 32, 10, 2.6, true),
        0.94,
        '#fbcfe8',
        { label: 'CCW Hole (-1)' }
      ),
    ];
    ghosts = [];
  }

  return {
    seedName: preset,
    time: 0,
    prevDt: 1 / 60,
    nextOrder: strokes.length + 1,
    strokes,
    ghosts,
    sandboxPending: new Map(),
    recentEffects: [],
    arrangement: computeArrangement(strokes, 1),
  };
}

/**
 * Generates deterministic topological Ghost Stroke suggestions when ghosts are scarce.
 */
export function refreshGhostSuggestions(state: WorldState): void {
  if (state.ghosts.length >= 2) return;
  for (const s of state.strokes) {
    if (s.nodes.length >= 4 && !state.arrangement.loops.has(s.id)) {
      const first = s.nodes[0];
      const last = s.nodes[s.nodes.length - 1];
      const d = Math.hypot(last.x - first.x, last.y - first.y);
      if (d > 20 && d < 140) {
        const exists = state.ghosts.some((g) => g.sourceStrokeId === s.id);
        if (!exists) {
          state.ghosts.push({
            id: `ghost_close_${s.id}`,
            sourceStrokeId: s.id,
            nodes: [
              makeNode(last.x, last.y, last.r, 1),
              makeNode((first.x + last.x) * 0.5, (first.y + last.y) * 0.5, 3.2, 1),
              makeNode(first.x, first.y, first.r, 1),
            ],
            stiffness: 0.9,
            color: '#7dd3fc',
            reason: `Close "${s.label || s.id}" into Jordan Loop`,
          });
          return;
        }
      }
    }
  }
}
