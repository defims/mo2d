// SPDX-License-Identifier: MIT OR Apache-2.0
import { computeArrangement } from '../core/geometry.ts';
import type {
  EffectHandlerKind,
  GhostStroke,
  ManifoldFiberBundle,
  ManifoldFiberSnapshot,
  RbfWarpOp,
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
    handler?: EffectHandlerKind;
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
    handler: opts.handler,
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
  scale = 1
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
    depthZ: number;
    viewRole: ManifoldFiberSnapshot['viewRole'];
    clipToContour?: boolean;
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
  ];

  const restStrokes: ManifoldFiberSnapshot[] = [];
  const childStrokes: Stroke[] = [];

  for (let idx = 0; idx < fiberDefs.length; idx++) {
    const def = fiberDefs[idx];
    const sid = `${idPrefix}_${def.suffix}`;
    const order = startOrder + 1 + idx;
    const nodes = def.pts.map(([dx, dy]) => makeNode(cx + dx, cy - 14 + dy, def.r, 0.95, false));
    restStrokes.push({
      id: sid,
      baseOrder: order,
      restNodes: def.pts.map(([dx, dy]) => ({ dx, dy, r: def.r })),
      poleDeltas: def.poleDeltas,
      w1PoleDeltas: def.w1PoleDeltas,
      depthZ: def.depthZ,
      viewRole: def.viewRole,
      clipToContour: def.clipToContour,
    });
    childStrokes.push(
      makeStroke(sid, order, nodes, 0.95, def.color, {
        label: def.label,
        fillColor: def.suffix === 'shell' ? 'rgba(56, 189, 248, 0.1)' : undefined,
      })
    );
  }

  const initYaw = 0.22;
  const initPitch = -0.08;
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
          ? 'Manifold4DRig (3D × w Rail)'
          : 'SphericalCompassLoop (SO(3) 4-Pole RBF)',
      manifoldBundle: {
        dim,
        mode: dim === 4 ? 'manifold-4d' : 'spherical-so3',
        lieGroup: dim === 4 ? 'SO(4)' : 'SO(3)',
        yaw: initYaw,
        pitch: initPitch,
        wPhase: 0.25,
        cursorPos: { x: initYaw, y: initPitch },
        cursorPrev: { x: initYaw, y: initPitch },
        verletInertia: true,
        centeringSpring: false,
        fovPersp: 0.42,
        depthBulge: 0.85,
        maxAngleRad: Math.PI / 3,
        autoOrbit: true,
        compassOffset: { x: 0, y: boxH * 0.5 - 48 },
        compassRadius: 24,
        sphereRadius: sphereR,
        contourStrokeId: contourId,
        restStrokes,
      },
    }
  );

  return [atlasLoop, ...childStrokes];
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

export const SEED_PRESETS = [
  { id: 'genesis-v4', label: 'Genesis v4.2 Ecosystem' },
  { id: 'manifold-atlas', label: 'RFC-004 Manifold & Rotor4D Lab' },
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
    const so3 = buildManifoldAtlas('so3_head', -280, -24, 244, 268, 1, 3, 1.12);
    const cyclic = buildCyclicOrbitAtlas('cyclic_head', 0, -24, 244, 268, 20, 1.1);
    const rotor4d = buildTesseract4DRig('rotor4d_cube', 280, -24, 244, 268, 40, 1.12);
    strokes = [
      ...so3,
      ...cyclic,
      ...rotor4d,
      makeStroke(
        'atlas_guide_chip',
        90,
        makeRoundedBoxLoop(0, 195, 290, 74, 3.0, false),
        0.96,
        '#34d399',
        {
          fillColor: 'rgba(16, 185, 129, 0.12)',
          label: 'SphericalGuide / Rotor4D WastFn',
          wastFn: {
            title: 'spherical-guide',
            source: '(+ (* (sin (* yaw 1.047)) (cos (* pitch 1.047))) (* fov 0.25))',
            lastValue: 0,
            pulseFlash: 0,
          },
        }
      ),
      makeWire('wire_so3_guide', 91, -280, 110, -145, 195, '#38bdf8', {
        bendY: 14,
        label: 'Pin_Out_Yaw / Pitch Relay',
      }),
      makeWire('wire_rotor4d_guide', 92, 280, 110, 145, 195, '#a78bfa', {
        bendY: 14,
        label: 'Rotor4D Clifford Relay',
      }),
    ];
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
