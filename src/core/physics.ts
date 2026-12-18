// SPDX-License-Identifier: MIT OR Apache-2.0
import { audioDsp } from './audio.ts';
import {
  arcLength,
  clamp,
  computeArrangement,
  computeBBox,
  evalSplinePoint,
  pointInLoop,
} from './geometry.ts';
import type {
  AnalyticConicKind,
  CowStyleNodeDelta,
  CurveSkinningBoneSpec,
  CurveSkinningRig,
  EffectDelta,
  EffectHandlerKind,
  ManifoldFiberBundle,
  ManifoldFiberSnapshot,
  Mesh3DTensorSpec,
  PsdResidualAnchor,
  ReferenceGeometrySpec,
  ReferenceShapePreset,
  Stroke,
  Vec2,
  WorldState,
} from './types.ts';
import { evaluateWast } from './wast.ts';

let effectSeq = 1;

function nextEffectId(): string {
  return `eff_${effectSeq++}`;
}

export function strokeMomentum(stroke: Stroke): number {
  let maxDelta = 0;
  for (const n of stroke.nodes) {
    const d = Math.hypot(n.x - n.prevX, n.y - n.prevY);
    if (d > maxDelta) maxDelta = d;
  }
  return maxDelta * 60;
}

/**
 * v4.3 Universal Field-Guide (@seed/env_force_streamline):
 * Evaluates continuous tangential acceleration + gentle streamline tube centering from a directed guide stroke.
 * - Straight downward line => classic uniform gravity
 * - Shrunk < 14px => zero-g floating
 * - Curved S-wave / spiral => swirling tangent wind vortex
 */
export function evalStreamlineForceField(
  guideStroke: Stroke,
  pt: Vec2
): {
  gx: number;
  gy: number;
  strength: number;
  arcLen: number;
  tangent: Vec2;
  nearestPt: Vec2;
} {
  const L = arcLength(guideStroke);
  if (L < 14 || guideStroke.nodes.length < 2) {
    const mid = evalSplinePoint(guideStroke, 0.5).pos;
    return {
      gx: 0,
      gy: 0,
      strength: 0,
      arcLen: L,
      tangent: { x: 0, y: 1 },
      nearestPt: mid,
    };
  }

  const strength = clamp((L - 14) * 3.8, 0, 680);
  const steps = 24;
  let bestU = 0;
  let bestDist = Infinity;
  let nearestPt = evalSplinePoint(guideStroke, 0).pos;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const p = evalSplinePoint(guideStroke, u).pos;
    const d = Math.hypot(pt.x - p.x, pt.y - p.y);
    if (d < bestDist) {
      bestDist = d;
      bestU = u;
      nearestPt = p;
    }
  }

  const pMinus = evalSplinePoint(guideStroke, Math.max(0, bestU - 0.025)).pos;
  const pPlus = evalSplinePoint(guideStroke, Math.min(1, bestU + 0.025)).pos;
  let tx = pPlus.x - pMinus.x;
  let ty = pPlus.y - pMinus.y;
  const tLen = Math.hypot(tx, ty);
  if (tLen > 1e-5) {
    tx /= tLen;
    ty /= tLen;
  } else {
    tx = 0;
    ty = 1;
  }

  const pStart = evalSplinePoint(guideStroke, 0).pos;
  const pEnd = evalSplinePoint(guideStroke, 1).pos;
  const chord = Math.hypot(pEnd.x - pStart.x, pEnd.y - pStart.y);
  const curviness = clamp(1 - chord / Math.max(1, L), 0, 1);

  let gx = tx * strength;
  let gy = ty * strength;

  if (bestDist > 16 && curviness > 0.04) {
    const pull = clamp((bestDist - 16) * (0.45 + curviness * 1.45), 0, strength * 0.55);
    gx += ((nearestPt.x - pt.x) / bestDist) * pull;
    gy += ((nearestPt.y - pt.y) / bestDist) * pull;
  }

  return {
    gx,
    gy,
    strength,
    arcLen: L,
    tangent: { x: tx, y: ty },
    nearestPt,
  };
}

/**
 * v4.3 Direct 3D Guide-Line Inverse Rotation (@seed/guide_3d_projection_armature):
 * Inversely solves spherical (yaw, pitch) deltas directly under the pointer when dragging
 * projected Loomis crosshairs/meridians or SO(3) shells on the canvas.
 */
export function applyDirectGuideInverseDrag(
  bundle: ManifoldFiberBundle,
  startYaw: number,
  startPitch: number,
  dx: number,
  dy: number
): void {
  const R = Math.max(12, bundle.sphereRadius);
  const maxAngle = bundle.maxAngleRad ?? Math.PI / 3;
  const denom = Math.max(12, R * Math.sin(maxAngle));
  let nextYaw = startYaw + dx / denom;
  let nextPitch = startPitch + dy / denom;
  const mag = Math.hypot(nextYaw, nextPitch);
  if (mag > 1) {
    nextYaw /= mag;
    nextPitch /= mag;
  }
  bundle.yaw = nextYaw;
  bundle.pitch = nextPitch;
  bundle.cursorPos = { x: nextYaw, y: nextPitch };
  bundle.cursorPrev = { x: nextYaw, y: nextPitch };
  if (bundle.refGeometry) {
    const cr = Math.max(10, bundle.compassRadius);
    bundle.refGeometry.cursor = clampPointInsideContour(bundle.refGeometry.contour, {
      x: nextYaw * cr,
      y: nextPitch * cr,
    });
  }
}

/**
 * v4.3 Audio Pitch & Radius Envelope Evaluator (@seed/synth_pitch_envelope):
 * Vertical deflection (cy - y) maps pitch frequency; capsule radius r(u) maps amplitude gain.
 */
export function evalAudioGuideEnvelope(
  loop: Stroke,
  guide: Stroke,
  u: number,
  cy: number
): { freq: number; gain: number; sampleAmp: number } {
  const pt = evalSplinePoint(guide, clamp(u, 0, 1));
  const dy = cy - pt.pos.y;
  const baseFreq = loop.tensor?.baseFreq ?? 261.63;
  const freq = clamp(baseFreq * Math.pow(2, dy / 48), 90, 1200);
  const gain = clamp(pt.r / 44, 0.015, 0.14);
  const sampleAmp = clamp(0.18 + (pt.r / 12) * 0.44 + Math.abs(dy) / 90, 0.1, 1.0);
  return { freq, gain, sampleAmp };
}

export function getEnvForStroke(
  stroke: Stroke,
  state: WorldState,
  samplePos?: Vec2
): { gx: number; gy: number; damping: number } {
  const parents = state.arrangement.containedBy.get(stroke.id) || [];
  for (const pid of parents) {
    const p = state.strokes.find((s) => s.id === pid);
    if (!p) continue;
    if (p.curveSkinning) {
      if (stroke.stiffness >= 0.85) return { gx: 0, gy: 0, damping: 0.72 };
      return { gx: 0, gy: 165, damping: 0.035 };
    }
    if (p.forceGuideStrokeId) {
      if (stroke.id === p.forceGuideStrokeId) {
        return { gx: 0, gy: 0, damping: 0.8 };
      }
      const guide = state.strokes.find((s) => s.id === p.forceGuideStrokeId);
      if (guide) {
        const pt = samplePos ?? stroke.nodes[0] ?? { x: 0, y: 0 };
        const field = evalStreamlineForceField(guide, pt);
        return {
          gx: field.gx,
          gy: field.gy,
          damping: field.strength <= 1e-3 ? 0.008 : 0.018,
        };
      }
    }
    if (!p.handler) continue;
    const h: EffectHandlerKind = p.handler;
    if (h === 'gravity') return { gx: 0, gy: 520, damping: 0.014 };
    if (h === 'underwater') return { gx: 0, gy: 65, damping: 0.095 };
    if (h === 'zero-g') return { gx: 0, gy: 0, damping: 0.005 };
  }
  return { gx: 0, gy: 240, damping: 0.02 };
}

/**
 * Spatial Algebraic Effect Handler Router (Kernel 3):
 * Routes EffectDelta pulses outward through T_loop containment forest and Membrane Portal Pins.
 */
function routeEffectDelta(
  raw: Omit<EffectDelta, 'id' | 'sourceId' | 'age'>,
  source: Stroke,
  state: WorldState
): void {
  const delta: EffectDelta = {
    ...raw,
    id: nextEffectId(),
    sourceId: source.id,
    age: 0,
  };

  const parents = state.arrangement.containedBy.get(source.id) || [];
  for (const pid of parents) {
    const loop = state.strokes.find((s) => s.id === pid);
    if (loop?.handler === 'sandbox' && delta.sandboxed) {
      const queue = state.sandboxPending.get(loop.id) || [];
      if (queue.length < 6) {
        queue.push(delta);
        state.sandboxPending.set(loop.id, queue);
      }
      return;
    }
  }

  applyApprovedDelta(delta, source, state);
}

/**
 * Resolves valid downstream targets honoring Membrane Locality (siblings + portal pins).
 */
function resolveLocalTargets(sourceId: string, state: WorldState): string[] {
  const targets = new Set<string>();
  const wirePairs = new Map<string, { start?: string; end?: string }>();
  for (const att of state.arrangement.attachments) {
    if (state.arrangement.forbiddenCrossWires.has(att.wireId)) continue;
    const pair = wirePairs.get(att.wireId) || {};
    if (att.endIndex === 0) pair.start = att.targetId;
    else pair.end = att.targetId;
    wirePairs.set(att.wireId, pair);
  }

  for (const pair of wirePairs.values()) {
    if (pair.start === sourceId && pair.end) {
      targets.add(pair.end);
    }
  }

  // Relay across Membrane Portal Pins when source connects to a parent loop's inner wall
  for (const pin of state.arrangement.portalPins) {
    const innerConnected = pin.innerWireIds.some((wid) => wirePairs.get(wid)?.start === sourceId);
    if (innerConnected) {
      for (const outerWid of pin.outerWireIds) {
        const endT = wirePairs.get(outerWid)?.end;
        if (endT && endT !== pin.loopId) targets.add(endT);
      }
    }
  }

  if (targets.size === 0) {
    const parent = state.arrangement.directParent.get(sourceId);
    if (parent) {
      for (const cid of state.arrangement.childrenOf.get(parent) || []) {
        if (cid !== sourceId) targets.add(cid);
      }
    }
  }
  return [...targets];
}

export function applyApprovedDelta(
  delta: EffectDelta,
  source: Stroke,
  state: WorldState
): void {
  state.recentEffects.unshift({ ...delta, age: 0 });
  if (state.recentEffects.length > 24) state.recentEffects.length = 24;

  const targets = delta.targetId ? [delta.targetId] : resolveLocalTargets(source.id, state);

  if (delta.kind === 'impulse') {
    const dx = (delta.dx ?? 0) * 0.016;
    const dy = (delta.dy ?? -120) * 0.016;
    for (const tid of targets) {
      const target = state.strokes.find((s) => s.id === tid);
      if (!target || !target.dynamic) continue;
      for (const n of target.nodes) {
        if (!n.pinned) {
          n.prevX -= dx * 0.35;
          n.prevY -= dy * 0.35;
        }
      }
    }
  } else if (delta.kind === 'sound') {
    audioDsp.triggerTone(delta.freq ?? 320, delta.dur ?? 0.12, delta.wave ?? 'triangle');
  } else if (delta.kind === 'color' && delta.color) {
    for (const tid of targets) {
      const target = state.strokes.find((s) => s.id === tid);
      if (target) target.color = delta.color;
    }
  }
}

const strokeRestLengths = new WeakMap<Stroke, number[]>();

export function resetStrokeRestLengths(stroke: Stroke): void {
  strokeRestLengths.delete(stroke);
}

function getRestLengths(s: Stroke): number[] {
  let cached = strokeRestLengths.get(s);
  if (!cached || cached.length !== Math.max(0, s.nodes.length - 1)) {
    cached = [];
    for (let i = 0; i < s.nodes.length - 1; i++) {
      const a = s.nodes[i];
      const b = s.nodes[i + 1];
      cached.push(Math.max(8, Math.hypot(b.x - a.x, b.y - a.y)));
    }
    strokeRestLengths.set(s, cached);
  }
  return cached;
}

/**
 * RFC-004 §3.2: Non-collapsing spherical coupling weights.
 * Normalized by sin(maxAngleRad) so exact cardinal poles (u = ±1, v = 0) and (u = 0, v = ±1)
 * yield weight 1.0 while oblique 45° motion preserves cosine foreshortening without bilinear collapse.
 */
export function evalSphericalGuideWeights(
  u: number,
  v: number,
  maxAngleRad = Math.PI / 3
): { wx: number; wy: number; theta: number; phi: number } {
  const mag = Math.hypot(u, v);
  const cu = mag > 1 ? u / mag : u;
  const cv = mag > 1 ? v / mag : v;
  const theta = cu * maxAngleRad;
  const phi = cv * maxAngleRad;
  const norm = Math.sin(maxAngleRad) || 1;
  return {
    wx: (Math.sin(theta) * Math.cos(phi)) / norm,
    wy: Math.sin(phi) / norm,
    theta,
    phi,
  };
}

/**
 * RFC-004 §5.1: Hermite smoothstep alpha(theta) = 3*tau^2 - 2*tau^3 for 360° cross-topology SDF relay.
 */
export function evalCyclicHermiteAlpha(thetaRad: number): number {
  const c = Math.cos(thetaRad);
  const tau = clamp((0.25 - c) / 0.5, 0, 1);
  return tau * tau * (3 - 2 * tau);
}

export interface AnalyticConicSample {
  dx: number;
  dy: number;
  z: number;
  vis: number;
  w: number;
}

function rotate3DVector(
  x: number,
  y: number,
  z: number,
  cosT: number,
  sinT: number,
  cosP: number,
  sinP: number
): { x: number; y: number; z: number } {
  const x1 = x * cosT + z * sinT;
  const z1 = -x * sinT + z * cosT;
  const y2 = y * cosP + z1 * sinP;
  const z2 = -y * sinP + z1 * cosP;
  return { x: x1, y: y2, z: z2 };
}

/**
 * RFC-004 v2.1 AnalyticConicProjector.wast evaluator:
 * Projects 3D sphere shell, facial meridian, latitude parallels, and temporal cranial-flattening
 * ellipses analytically with exact horizon intersection and rational Bézier weight w1 = cos(dPhi / 2).
 */
export function evalAnalyticSphereArc(
  kind: AnalyticConicKind,
  param: number,
  side: -1 | 1,
  sphereR: number,
  theta: number,
  phi: number,
  etaPersp: number,
  numSamples: number
): AnalyticConicSample[] {
  const R = Math.max(8, sphereR);
  const n = Math.max(3, numSamples);

  if (kind === 'sphere-shell') {
    const dPhi = (Math.PI * 2) / Math.max(1, n - 1);
    const w1 = Math.cos(dPhi * 0.5);
    const out: AnalyticConicSample[] = [];
    for (let i = 0; i < n; i++) {
      const a = (i / Math.max(1, n - 1)) * Math.PI * 2;
      out.push({
        dx: Math.cos(a) * R,
        dy: Math.sin(a) * R,
        z: 0,
        vis: 1,
        w: w1,
      });
    }
    return out;
  }

  let cx = 0;
  let cy = 0;
  let cz = 0;
  let ax = 0;
  let ay = 0;
  let az = 0;
  let bx = 0;
  let by = 0;
  let bz = 0;

  if (kind === 'meridian') {
    const azim = param * 0.5;
    az = R * Math.cos(azim);
    ax = R * Math.sin(azim);
    by = R;
  } else if (kind === 'latitude') {
    const y0 = clamp(param, -0.94, 0.94) * R;
    const rLat = Math.sqrt(Math.max(0, R * R - y0 * y0));
    cy = y0;
    az = rLat;
    bx = rLat;
  } else {
    // temporal-ellipse: cranial side flattening planes at +/- 0.84R
    const xOff = side * clamp(Math.abs(param || 0.84), 0.2, 0.95) * R;
    const rCut = Math.sqrt(Math.max(0, R * R - xOff * xOff));
    cx = xOff;
    az = rCut;
    by = rCut;
  }

  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);
  const cosP = Math.cos(phi);
  const sinP = Math.sin(phi);

  const Cr = rotate3DVector(cx, cy, cz, cosT, sinT, cosP, sinP);
  const Ar = rotate3DVector(ax, ay, az, cosT, sinT, cosP, sinP);
  const Br = rotate3DVector(bx, by, bz, cosT, sinT, cosP, sinP);

  const magZ = Math.hypot(Ar.z, Br.z);
  let aPeak = 0;
  let halfW = Math.PI * 0.5;
  if (magZ < 1e-6) {
    halfW = Cr.z >= 0 ? Math.PI : 0;
  } else {
    aPeak = Math.atan2(Br.z, Ar.z);
    const u = -Cr.z / magZ;
    halfW = u <= -1 ? Math.PI : u >= 1 ? 0 : Math.acos(u);
  }

  if (halfW <= 1e-4) {
    const persp = 1 + etaPersp * 0.08 * (Cr.z / R);
    return Array.from({ length: n }, () => ({
      dx: Cr.x * persp,
      dy: Cr.y * persp,
      z: Cr.z,
      vis: 0,
      w: 1,
    }));
  }

  const dPhi = (2 * halfW) / Math.max(1, n - 1);
  const w1 = Math.cos(dPhi * 0.5);
  const isFullEllipse = halfW >= Math.PI - 1e-4;
  const samples: AnalyticConicSample[] = [];
  for (let i = 0; i < n; i++) {
    const frac = i / Math.max(1, n - 1);
    const a = aPeak - halfW + frac * 2 * halfW;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const px = Cr.x + Ar.x * ca + Br.x * sa;
    const py = Cr.y + Ar.y * ca + Br.y * sa;
    const pz = Cr.z + Ar.z * ca + Br.z * sa;
    const persp = 1 + etaPersp * 0.08 * (pz / R);
    const vis = isFullEllipse ? 1 : clamp((pz / R + 0.04) * 3.5, 0.22, 1);
    samples.push({
      dx: px * persp,
      dy: py * persp,
      z: pz,
      vis,
      w: w1,
    });
  }
  return samples;
}

export interface Mesh3DProjectedEdge {
  featureKey: string;
  samples: Array<{ dx: number; dy: number; z: number; w: number; vis: number }>;
  depthZ: number;
  isSilhouette: boolean;
  occluded: boolean;
}

function pointInProjectedTriangle2D(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number
): { inside: boolean; u: number; v: number; w: number } {
  const v0x = bx - ax;
  const v0y = by - ay;
  const v1x = cx - ax;
  const v1y = cy - ay;
  const v2x = px - ax;
  const v2y = py - ay;
  const denom = v0x * v1y - v1x * v0y;
  if (Math.abs(denom) < 1e-6) return { inside: false, u: 0, v: 0, w: 0 };
  const inv = 1 / denom;
  const v = (v2x * v1y - v1x * v2y) * inv;
  const w = (v0x * v2y - v2x * v0y) * inv;
  const u = 1 - v - w;
  return {
    inside: u > 0.015 && v > 0.015 && w > 0.015,
    u,
    v,
    w,
  };
}

/**
 * RFC-003 v2.0 + RFC-004 v3.0 Module 5 (Project3DLineArt.wast):
 * Projects a 3D Winged-Edge mesh TensorBuffer<1, f32> onto 2D lines with:
 * - Outward normal orientation & silhouette detection: (n_a . v)(n_b . v) <= 0
 * - Hard crease angle extraction + coplanar triangulation seam suppression
 * - Analytic hidden-line removal against front-facing triangles + optional xrayAlpha back-face scale
 */
export function evalMesh3DLineArt(
  mesh: Mesh3DTensorSpec,
  sphereR: number,
  theta: number,
  phi: number,
  etaPersp: number,
  xrayAlpha = 0.25,
  numSamples = 5
): Mesh3DProjectedEdge[] {
  const R = Math.max(12, sphereR);
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);
  const cosP = Math.cos(phi);
  const sinP = Math.sin(phi);
  const nSamples = Math.max(2, numSamples);

  const projVerts = mesh.vertices.map(([vx, vy, vz]) => {
    const rot = rotate3DVector(vx * R, vy * R, vz * R, cosT, sinT, cosP, sinP);
    const persp = 1 + etaPersp * 0.16 * (rot.z / R);
    return {
      dx: rot.x * persp,
      dy: rot.y * persp,
      z: rot.z,
    };
  });

  const faceNormals = mesh.faces.map(([i0, i1, i2]) => {
    const rv0 = mesh.vertices[i0];
    const rv1 = mesh.vertices[i1];
    const rv2 = mesh.vertices[i2];
    const rAx = rv1[0] - rv0[0];
    const rAy = rv1[1] - rv0[1];
    const rAz = rv1[2] - rv0[2];
    const rBx = rv2[0] - rv0[0];
    const rBy = rv2[1] - rv0[1];
    const rBz = rv2[2] - rv0[2];
    const rNx = rAy * rBz - rAz * rBy;
    const rNy = rAz * rBx - rAx * rBz;
    const rNz = rAx * rBy - rAy * rBx;
    const rCx = (rv0[0] + rv1[0] + rv2[0]) / 3;
    const rCy = (rv0[1] + rv1[1] + rv2[1]) / 3;
    const rCz = (rv0[2] + rv1[2] + rv2[2]) / 3;
    const sign = rNx * rCx + rNy * rCy + rNz * rCz >= 0 ? 1 : -1;

    const p0 = rotate3DVector(rv0[0] * R, rv0[1] * R, rv0[2] * R, cosT, sinT, cosP, sinP);
    const p1 = rotate3DVector(rv1[0] * R, rv1[1] * R, rv1[2] * R, cosT, sinT, cosP, sinP);
    const p2 = rotate3DVector(rv2[0] * R, rv2[1] * R, rv2[2] * R, cosT, sinT, cosP, sinP);
    const ax = p1.x - p0.x;
    const ay = p1.y - p0.y;
    const az = p1.z - p0.z;
    const bx = p2.x - p0.x;
    const by = p2.y - p0.y;
    const bz = p2.z - p0.z;
    const nx = (ay * bz - az * by) * sign;
    const ny = (az * bx - ax * bz) * sign;
    const nz = (ax * by - ay * bx) * sign;
    return { nx, ny, nz };
  });

  const fFront = faceNormals.map((fn) => fn.nz > 0);
  const frontFaceIndices: number[] = [];
  for (let f = 0; f < fFront.length; f++) {
    if (fFront[f]) frontFaceIndices.push(f);
  }

  return mesh.edges.map((e) => {
    const p0 = projVerts[e.v0];
    const p1 = projVerts[e.v1];
    const frontA = fFront[e.f0];
    const frontB = e.f1 >= 0 ? fFront[e.f1] : false;
    const isSilhouette = e.f1 < 0 ? frontA : frontA !== frontB;
    const isVisibleCrease = e.isCrease && (frontA || frontB);

    const midX = (p0.dx + p1.dx) * 0.5;
    const midY = (p0.dy + p1.dy) * 0.5;
    const midZ = (p0.z + p1.z) * 0.5;

    let occluded = false;
    if (isSilhouette || isVisibleCrease || (e.isCrease && xrayAlpha > 0.02)) {
      const checkPts: Array<{ x: number; y: number; z: number }> = [
        { x: midX, y: midY, z: midZ },
        { x: p0.dx * 0.72 + p1.dx * 0.28, y: p0.dy * 0.72 + p1.dy * 0.28, z: p0.z * 0.72 + p1.z * 0.28 },
        { x: p0.dx * 0.28 + p1.dx * 0.72, y: p0.dy * 0.28 + p1.dy * 0.72, z: p0.z * 0.28 + p1.z * 0.72 },
      ];
      let occludedCount = 0;
      for (const cp of checkPts) {
        for (const fIdx of frontFaceIndices) {
          if (fIdx === e.f0 || fIdx === e.f1) continue;
          const [i0, i1, i2] = mesh.faces[fIdx];
          const ta = projVerts[i0];
          const tb = projVerts[i1];
          const tc = projVerts[i2];
          const hit = pointInProjectedTriangle2D(cp.x, cp.y, ta.dx, ta.dy, tb.dx, tb.dy, tc.dx, tc.dy);
          if (hit.inside) {
            const triZ = hit.u * ta.z + hit.v * tb.z + hit.w * tc.z;
            if (cp.z < triZ - 1.5) {
              occludedCount++;
              break;
            }
          }
        }
      }
      occluded = occludedCount >= 2;
    }

    let vis = 0;
    if (!isSilhouette && !e.isCrease) {
      // Internal coplanar triangulation seam: strictly invisible
      vis = 0;
    } else if (!isSilhouette && !isVisibleCrease) {
      // Pure back-face crease edge
      vis = xrayAlpha > 0.02 ? xrayAlpha * 0.36 : 0;
      occluded = true;
    } else if (occluded) {
      vis = xrayAlpha > 0.02 ? xrayAlpha * 0.42 : 0;
    } else {
      vis = isSilhouette ? 1.15 : 0.94;
    }

    const samples: Mesh3DProjectedEdge['samples'] = [];
    for (let k = 0; k < nSamples; k++) {
      const t = k / (nSamples - 1);
      samples.push({
        dx: p0.dx + (p1.dx - p0.dx) * t,
        dy: p0.dy + (p1.dy - p0.dy) * t,
        z: p0.z + (p1.z - p0.z) * t,
        w: 1,
        vis,
      });
    }

    return {
      featureKey: e.featureKey,
      samples,
      depthZ: midZ / R,
      isSilhouette,
      occluded,
    };
  });
}

function evalFrenetFrame(
  pts: ReadonlyArray<{ dx: number; dy: number }>,
  idx: number
): { tx: number; ty: number; nx: number; ny: number } {
  const i0 = Math.max(0, idx - 1);
  const i1 = Math.min(pts.length - 1, idx + 1);
  const vx = pts[i1].dx - pts[i0].dx;
  const vy = pts[i1].dy - pts[i0].dy;
  const len = Math.hypot(vx, vy);
  if (len <= 1e-4) {
    return { tx: 1, ty: 0, nx: 0, ny: 1 };
  }
  const tx = vx / len;
  const ty = vy / len;
  return { tx, ty, nx: -ty, ny: tx };
}

function computePolylineArcLen(pts: ReadonlyArray<{ dx: number; dy: number }>): number {
  let len = 0;
  for (let i = 1; i < pts.length; i++) {
    len += Math.hypot(pts[i].dx - pts[i - 1].dx, pts[i].dy - pts[i - 1].dy);
  }
  return len;
}

/**
 * RFC-003 v2.0 §2.1: Applies feature-keyed Copy-on-Write Soul Styling Delta_style(f_k)
 * in the local Frenet frame (t_hat, n_hat) of the baseline projected curve.
 * Automatically sleeps when vis === 0 (culled edge) without losing stored deltas.
 */
function applyCowStyleToPoints(
  basePts: Array<{ dx: number; dy: number; r: number; vis: number }>,
  cowDeltas: ReadonlyArray<CowStyleNodeDelta> | undefined,
  guideScale: number
): Array<{ dx: number; dy: number; r: number }> {
  if (!cowDeltas || cowDeltas.length !== basePts.length) {
    return basePts.map((p) => ({
      dx: p.dx,
      dy: p.dy,
      r: p.r * p.vis * guideScale,
    }));
  }

  const arcLen = computePolylineArcLen(basePts);
  const fadeScale = clamp(arcLen / 20, 0.22, 1);

  return basePts.map((p, i) => {
    const baseR = p.r * p.vis * guideScale;
    const d = cowDeltas[i];
    if (!d) return { dx: p.dx, dy: p.dy, r: baseR };
    const { tx, ty, nx, ny } = evalFrenetFrame(basePts, i);
    const dx = p.dx + (d.dt * tx + d.dn * nx) * fadeScale;
    const dy = p.dy + (d.dt * ty + d.dn * ny) * fadeScale;
    const r = baseR <= 1e-4 ? 0 : Math.max(0.25, baseR + d.dr * guideScale);
    return { dx, dy, r };
  });
}

/**
 * Evaluates un-styled world-space baseline points for a projected AnalyticConic or Mesh3D snapshot.
 */
export function evalProjectedBaselineForSnapshot(
  bundleLoop: Stroke,
  snap: ManifoldFiberSnapshot,
  cx: number,
  cy: number
): Array<{ x: number; y: number; dx: number; dy: number; r: number; vis: number }> | null {
  const bundle = bundleLoop.manifoldBundle;
  if (!bundle) return null;
  const maxAngle = bundle.maxAngleRad ?? Math.PI / 3;
  const weights = evalSphericalGuideWeights(bundle.yaw, bundle.pitch, maxAngle);
  const theta = bundle.mode === 'cyclic-orbit' ? bundle.wPhase * Math.PI * 2 : weights.theta;
  const phi = weights.phi;
  const R = Math.max(12, bundle.sphereRadius);
  const etaPersp = bundle.fovPersp ?? 0.38;

  if (snap.analyticConic) {
    const samples = evalAnalyticSphereArc(
      snap.analyticConic.kind,
      snap.analyticConic.param,
      snap.analyticConic.side ?? 1,
      R,
      theta,
      phi,
      etaPersp,
      snap.restNodes.length
    );
    return samples.map((pt, i) => ({
      x: cx + pt.dx,
      y: cy + pt.dy,
      dx: pt.dx,
      dy: pt.dy,
      r: snap.restNodes[i]?.r ?? 1.4,
      vis: pt.vis,
    }));
  }

  if (bundleLoop.tensor?.mesh3d && snap.meshEdgeIndex !== undefined) {
    const edges = evalMesh3DLineArt(
      bundleLoop.tensor.mesh3d,
      R,
      theta,
      phi,
      etaPersp,
      bundle.xrayAlpha ?? 0.25,
      snap.restNodes.length
    );
    const edge = edges[snap.meshEdgeIndex];
    if (!edge) return null;
    const baseEdgeR = bundleLoop.tensor.mesh3d.edges[snap.meshEdgeIndex]?.baseR ?? 1.5;
    return edge.samples.map((pt, i) => ({
      x: cx + pt.dx,
      y: cy + pt.dy,
      dx: pt.dx,
      dy: pt.dy,
      r: snap.restNodes[i]?.r ?? baseEdgeR,
      vis: pt.vis,
    }));
  }

  return null;
}

/**
 * RFC-003 v2.0 §2.1 Direct CoW Soul Styling:
 * Projects sculpted curve offsets onto the baseline edge's local Frenet frame (t_hat, n_hat)
 * and persists Delta_style(f_k) keyed by deterministic featureKey on bundle.cowStyleDeltas.
 */
export function recordCowStyleDelta(
  state: WorldState,
  bundleLoop: Stroke,
  strokeId: string,
  sculptedNodes: ReadonlyArray<{ x: number; y: number; r: number }>
): boolean {
  const bundle = bundleLoop.manifoldBundle;
  const box = state.arrangement.loopBBoxes.get(bundleLoop.id);
  if (!bundle || !box) return false;
  const snap = bundle.restStrokes.find((rs) => rs.id === strokeId);
  if (!snap || !snap.featureKey) return false;

  const cx = (box.minX + box.maxX) * 0.5;
  const cy = (box.minY + box.maxY) * 0.5 - (bundle.mode === 'rotor-4d-tesseract' ? 18 : 14);
  const basePts = evalProjectedBaselineForSnapshot(bundleLoop, snap, cx, cy);
  if (!basePts || basePts.length !== sculptedNodes.length) return false;

  const guideScale = clamp(bundle.guideRadiusScale ?? 1, 0, 2);
  const arcLen = computePolylineArcLen(basePts);
  const fadeScale = clamp(arcLen / 20, 0.22, 1);

  const deltas: CowStyleNodeDelta[] = [];
  for (let i = 0; i < basePts.length; i++) {
    const { tx, ty, nx, ny } = evalFrenetFrame(basePts, i);
    const vx = sculptedNodes[i].x - basePts[i].x;
    const vy = sculptedNodes[i].y - basePts[i].y;
    const baseR = basePts[i].r * basePts[i].vis * guideScale;
    deltas.push({
      dt: (vx * tx + vy * ty) / fadeScale,
      dn: (vx * nx + vy * ny) / fadeScale,
      dr: guideScale > 1e-4 ? (sculptedNodes[i].r - baseR) / guideScale : 0,
    });
  }

  if (!bundle.cowStyleDeltas) bundle.cowStyleDeltas = {};
  bundle.cowStyleDeltas[snap.featureKey] = deltas;
  return true;
}

/**
 * RFC-004 v2.1 Sketch-on-Sphere live rigging:
 * Inverts current (theta, phi) sphere rotation back into rest coordinates so strokes drawn
 * over @seed/guide_loomis_head_sphere rotate coherently in 3D without any rigging mode switch.
 */
export function bindStrokeToManifoldSphere(
  bundle: ManifoldFiberBundle,
  stroke: Stroke,
  cx: number,
  cy: number
): ManifoldFiberSnapshot | null {
  if (stroke.nodes.length < 2) return null;
  if (bundle.restStrokes.some((rs) => rs.id === stroke.id)) return null;

  const maxAngle = bundle.maxAngleRad ?? Math.PI * 0.42;
  const weights = evalSphericalGuideWeights(bundle.yaw, bundle.pitch, maxAngle);
  const cosT = Math.cos(weights.theta);
  const sinT = Math.sin(weights.theta);
  const cosP = Math.cos(weights.phi);
  const sinP = Math.sin(weights.phi);
  const R = Math.max(12, bundle.sphereRadius);

  const restNodes: Array<{ dx: number; dy: number; r: number }> = [];
  const restZ: number[] = [];
  let zSum = 0;

  for (const n of stroke.nodes) {
    const x2 = n.x - cx;
    const y2 = n.y - cy;
    const r2Sq = x2 * x2 + y2 * y2;
    const z2 = Math.sqrt(Math.max(0, R * R - r2Sq * 0.92));

    // Exact inverse R_y(-theta) R_x(-phi)
    const y1 = y2 * cosP - z2 * sinP;
    const z1 = y2 * sinP + z2 * cosP;
    const x0 = x2 * cosT - z1 * sinT;
    const z0 = x2 * sinT + z1 * cosT;

    restNodes.push({ dx: x0, dy: y1, r: n.r });
    restZ.push(z0);
    zSum += z0 / R;
  }

  const snap: ManifoldFiberSnapshot = {
    id: stroke.id,
    baseOrder: stroke.createdOrder,
    restNodes,
    restZ,
    depthZ: zSum / Math.max(1, restZ.length),
    viewRole: 'feature',
    clipToContour: true,
  };
  bundle.restStrokes.push(snap);
  return snap;
}

/**
 * RFC-004 v2.1 Multi-vanishing-point cross-ratio ray evaluator.
 */
export function evalPerspectiveVanishRays(
  rig: NonNullable<ManifoldFiberBundle['perspectiveRig']>
): {
  horizon: [Vec2, Vec2];
  raysByVp: Array<{ vpId: string; color: string; segments: Array<[Vec2, Vec2]> }>;
} {
  const vps = rig.vanishingPoints;
  const span = Math.max(40, rig.raySpan);
  let hLeft: Vec2 = { x: -span, y: rig.horizonY };
  let hRight: Vec2 = { x: span, y: rig.horizonY };

  if (vps.length >= 2) {
    const a = vps[0].pos;
    const b = vps[1].pos;
    const dx = b.x - a.x;
    if (Math.abs(dx) > 4) {
      const slope = (b.y - a.y) / dx;
      hLeft = { x: -span, y: a.y + slope * (-span - a.x) };
      hRight = { x: span, y: a.y + slope * (span - a.x) };
    }
  } else if (vps.length === 1) {
    hLeft = { x: -span, y: vps[0].pos.y };
    hRight = { x: span, y: vps[0].pos.y };
  }

  // Architectural target edge ticks near x = 0 for projective cross-ratio rays
  const yCenter = (hLeft.y + hRight.y) * 0.5 + 14;
  const targetOffsets = [-42, -21, 0, 21, 42];
  const raysByVp = vps.map((vp) => {
    const dirSign = vp.pos.x <= 0 ? 1 : -1;
    const segments: Array<[Vec2, Vec2]> = targetOffsets.map((dyOff) => {
      const tx = dirSign * 48;
      const ty = yCenter + dyOff;
      const vx = tx - vp.pos.x;
      const vy = ty - vp.pos.y;
      return [
        { x: vp.pos.x, y: vp.pos.y },
        { x: vp.pos.x + vx * 1.18, y: vp.pos.y + vy * 1.18 },
      ];
    });
    return { vpId: vp.id, color: vp.color, segments };
  });

  return { horizon: [hLeft, hRight], raysByVp };
}

/**
 * RFC-004 §5.2: SO(4) Clifford Double-Rotation + 4D -> 3D Stereographic Projection.
 */
export function projectClifford4D(
  v: readonly [number, number, number, number],
  thetaXY: number,
  thetaZW: number,
  thetaXZ: number,
  thetaYW: number,
  dCam = 2.8
): { x: number; y: number; z: number; w: number } {
  const [x0, y0, z0, w0] = v;
  const cXY = Math.cos(thetaXY);
  const sXY = Math.sin(thetaXY);
  const cZW = Math.cos(thetaZW);
  const sZW = Math.sin(thetaZW);
  const x1 = x0 * cXY - y0 * sXY;
  const y1 = x0 * sXY + y0 * cXY;
  const z1 = z0 * cZW - w0 * sZW;
  const w1 = z0 * sZW + w0 * cZW;

  const cXZ = Math.cos(thetaXZ);
  const sXZ = Math.sin(thetaXZ);
  const cYW = Math.cos(thetaYW);
  const sYW = Math.sin(thetaYW);
  const x2 = x1 * cXZ - z1 * sXZ;
  const z2 = x1 * sXZ + z1 * cXZ;
  const y2 = y1 * cYW - w1 * sYW;
  const w2 = y1 * sYW + w1 * cYW;

  const denom = Math.max(0.45, dCam - w2);
  const factor = dCam / denom;
  return {
    x: x2 * factor,
    y: y2 * factor,
    z: z2 * factor,
    w: w2,
  };
}

/**
 * Advances double-buffered Position Verlet inertia for SphericalCompassLoop cursor dots.
 */
export function stepCompassVerletCursor(
  bundle: NonNullable<Stroke['manifoldBundle']>,
  dt: number
): void {
  if (!bundle.verletInertia || dt <= 0) return;
  const damping = 0.88;
  let vx = (bundle.cursorPos.x - bundle.cursorPrev.x) * damping;
  let vy = (bundle.cursorPos.y - bundle.cursorPrev.y) * damping;

  if (bundle.centeringSpring) {
    const kSpring = 4.2 * dt * dt;
    vx -= bundle.cursorPos.x * kSpring;
    vy -= bundle.cursorPos.y * kSpring;
  }

  bundle.cursorPrev.x = bundle.cursorPos.x;
  bundle.cursorPrev.y = bundle.cursorPos.y;
  let nx = bundle.cursorPos.x + vx;
  let ny = bundle.cursorPos.y + vy;

  const mag = Math.hypot(nx, ny);
  if (mag > 1) {
    // Elastic boundary reflection inside unit disk u^2 + v^2 <= 1
    nx /= mag;
    ny /= mag;
    bundle.cursorPrev.x = nx + vx * 0.35;
    bundle.cursorPrev.y = ny + vy * 0.35;
  }
  bundle.cursorPos.x = nx;
  bundle.cursorPos.y = ny;
  bundle.yaw = nx;
  bundle.pitch = ny;
}

/**
 * RFC-004 v1.1 §2.2: Evaluates clamped barycentric weights [w0, w1, w2] summing to 1
 * inside a SimplexPad triangle with vertices v0, v1, v2.
 */
export function evalBarycentricTriangleWeights(
  px: number,
  py: number,
  v0: { x: number; y: number },
  v1: { x: number; y: number },
  v2: { x: number; y: number }
): [number, number, number] {
  const denom = (v1.y - v2.y) * (v0.x - v2.x) + (v2.x - v1.x) * (v0.y - v2.y);
  if (Math.abs(denom) < 1e-6) return [1, 0, 0];
  let l0 = ((v1.y - v2.y) * (px - v2.x) + (v2.x - v1.x) * (py - v2.y)) / denom;
  let l1 = ((v2.y - v0.y) * (px - v2.x) + (v0.x - v2.x) * (py - v2.y)) / denom;
  let l2 = 1 - l0 - l1;
  l0 = Math.max(0, l0);
  l1 = Math.max(0, l1);
  l2 = Math.max(0, l2);
  const sum = l0 + l1 + l2;
  if (sum <= 1e-6) return [1 / 3, 1 / 3, 1 / 3];
  return [l0 / sum, l1 / sum, l2 / sum];
}

/**
 * RFC-004 v2.0: Generates canonical deformable Reference Geometry Loop contours l_M.
 */
export function makeReferenceContour(
  preset: ReferenceShapePreset,
  rx?: number,
  ry?: number,
  count = 12
): Vec2[] {
  const ax = rx ?? (preset === 'tall-ellipse' ? 14 : 25);
  const ay = ry ?? (preset === 'tall-ellipse' ? 27 : ax);
  const pts: Vec2[] = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 - Math.PI * 0.5;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    if (preset === 'squircle') {
      // Superellipse |x/ax|^4 + |y/ay|^4 = 1 -> flat edges for anime snap turns
      pts.push({
        x: Math.sign(ca) * Math.sqrt(Math.abs(ca)) * ax,
        y: Math.sign(sa) * Math.sqrt(Math.abs(sa)) * ay,
      });
    } else {
      pts.push({ x: ca * ax, y: sa * ay });
    }
  }
  return pts;
}

/**
 * Exact polygon signed distance (negative inside, positive outside, 0 on boundary).
 */
export function evalPolygonSDF(contour: ReadonlyArray<Vec2>, pt: Vec2): number {
  if (contour.length < 3) return Math.hypot(pt.x, pt.y);
  let minEdgeDist = Infinity;
  const n = contour.length;
  for (let i = 0; i < n; i++) {
    const a = contour[i];
    const b = contour[(i + 1) % n];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l2 = dx * dx + dy * dy;
    const t = l2 > 1e-8 ? clamp(((pt.x - a.x) * dx + (pt.y - a.y) * dy) / l2, 0, 1) : 0;
    const d = Math.hypot(pt.x - (a.x + t * dx), pt.y - (a.y + t * dy));
    if (d < minEdgeDist) minEdgeDist = d;
  }
  const inside = pointInLoop(contour as Vec2[], pt);
  return inside ? -minEdgeDist : minEdgeDist;
}

/**
 * Clamps a cursor point inside or onto the boundary of a deformable Reference Geometry Loop l_M.
 */
export function clampPointInsideContour(contour: ReadonlyArray<Vec2>, pt: Vec2): Vec2 {
  if (contour.length < 3) return { x: pt.x, y: pt.y };
  if (evalPolygonSDF(contour, pt) <= 0) return { x: pt.x, y: pt.y };

  // Find interior seed (origin if inside, else vertex centroid)
  let seed: Vec2 = { x: 0, y: 0 };
  if (evalPolygonSDF(contour, seed) > 0) {
    seed = contour.reduce(
      (acc, p) => ({ x: acc.x + p.x / contour.length, y: acc.y + p.y / contour.length }),
      { x: 0, y: 0 }
    );
  }

  let lo = 0;
  let hi = 1;
  for (let iter = 0; iter < 18; iter++) {
    const mid = (lo + hi) * 0.5;
    const cand = {
      x: seed.x + (pt.x - seed.x) * mid,
      y: seed.y + (pt.y - seed.y) * mid,
    };
    if (evalPolygonSDF(contour, cand) <= 0) lo = mid;
    else hi = mid;
  }
  return {
    x: seed.x + (pt.x - seed.x) * lo,
    y: seed.y + (pt.y - seed.y) * lo,
  };
}

/**
 * RFC-004 v2.0 §2: Boundary-SDF Pseudo-Height Dome Lifting S_M(x) -> unit sphere s_hat(x).
 */
export function liftToReferenceDome(
  pt: Vec2,
  contour: ReadonlyArray<Vec2>,
  deltaMax: number,
  profileGamma: number
): {
  sHat: { x: number; y: number; z: number };
  delta: number;
  xTilde: number;
  yTilde: number;
  zTilde: number;
} {
  const sdf = evalPolygonSDF(contour, pt);
  const delta = Math.max(0, -sdf);
  const dMax = Math.max(1e-3, deltaMax);
  const xTilde = pt.x / dMax;
  const yTilde = pt.y / dMax;
  const ratio = clamp(delta / dMax, 0, 1);
  const gamma = clamp(profileGamma, 0.08, 2.5);
  const zTilde = ratio <= 0 ? 0 : Math.pow(ratio, gamma);
  const norm = Math.hypot(xTilde, yTilde, zTilde) || 1;
  return {
    sHat: { x: xTilde / norm, y: yTilde / norm, z: zTilde / norm },
    delta,
    xTilde,
    yTilde,
    zTilde,
  };
}

function estimateContourDeltaMax(contour: ReadonlyArray<Vec2>): number {
  if (contour.length < 3) return 25;
  let best = Math.max(0, -evalPolygonSDF(contour, { x: 0, y: 0 }));
  const box = computeBBox(contour as Vec2[]);
  const steps = 4;
  for (let iy = 1; iy < steps; iy++) {
    const y = box.minY + (iy / steps) * (box.maxY - box.minY);
    for (let ix = 1; ix < steps; ix++) {
      const x = box.minX + (ix / steps) * (box.maxX - box.minX);
      const d = -evalPolygonSDF(contour, { x, y });
      if (d > best) best = d;
    }
  }
  return Math.max(1e-3, best);
}

/**
 * RFC-004 v2.0 Unified Weight Field Evaluator:
 * Derives orthoYaw/orthoPitch (for 4-pole/axis rigs) AND geodesic Shepard-Voronoi normalized weights
 * W_i(u) with sum_{i=1..M} W_i <= 1 strictly from any deformable 2D Reference Geometry Loop l_M.
 */
export function evalReferenceWeightField(
  ref: ReferenceGeometrySpec,
  cursorPt?: Vec2
): {
  clampedCursor: Vec2;
  sCursor: { x: number; y: number; z: number };
  deltaMax: number;
  deltaRatio: number;
  orthoYaw: number;
  orthoPitch: number;
  weights: Record<string, number>;
} {
  const deltaMax = estimateContourDeltaMax(ref.contour);
  const clampedCursor = clampPointInsideContour(ref.contour, cursorPt ?? ref.cursor);
  const lifted = liftToReferenceDome(clampedCursor, ref.contour, deltaMax, ref.profileGamma);
  const sCursor = lifted.sHat;
  const deltaRatio = clamp(lifted.delta / deltaMax, 0, 1);

  const weights: Record<string, number> = {};

  // 1. Geodesic Shepard-Voronoi partition over geodesic anchors (plus implicit rest anchor a_0 at origin)
  const geoAnchors = ref.anchors.filter((a) => a.kind === 'geodesic');
  if (geoAnchors.length > 0) {
    const sRest = liftToReferenceDome({ x: 0, y: 0 }, ref.contour, deltaMax, ref.profileGamma).sHat;
    const cosTheta0 = Math.cos(0.95);
    const dot0 = sCursor.x * sRest.x + sCursor.y * sRest.y + sCursor.z * sRest.z;
    const phi0 = Math.pow(Math.max(0, dot0 - cosTheta0), 2);

    const phis = geoAnchors.map((anc) => {
      const clampedAnc = clampPointInsideContour(ref.contour, anc.pos);
      const sAnc = liftToReferenceDome(clampedAnc, ref.contour, deltaMax, ref.profileGamma).sHat;
      const thetaI = clamp(0.78 + (anc.radius - 3) * 0.085, 0.42, 1.48);
      const cosI = Math.cos(thetaI);
      const dotI = sCursor.x * sAnc.x + sCursor.y * sAnc.y + sCursor.z * sAnc.z;
      return Math.pow(Math.max(0, dotI - cosI), 2);
    });

    const totalPhi = phi0 + phis.reduce((acc, v) => acc + v, 0);
    if (totalPhi > 1e-8) {
      geoAnchors.forEach((anc, idx) => {
        weights[anc.id] = phis[idx] / totalPhi;
      });
    } else {
      // Smooth geodesic fallback if cones are tightly shrunk
      const ang0 = Math.acos(clamp(dot0, -1, 1));
      const fall0 = Math.exp(-(ang0 * ang0) / 0.35);
      const falls = geoAnchors.map((anc) => {
        const clampedAnc = clampPointInsideContour(ref.contour, anc.pos);
        const sAnc = liftToReferenceDome(clampedAnc, ref.contour, deltaMax, ref.profileGamma).sHat;
        const d = clamp(sCursor.x * sAnc.x + sCursor.y * sAnc.y + sCursor.z * sAnc.z, -1, 1);
        const ang = Math.acos(d);
        return Math.exp(-(ang * ang) / 0.35);
      });
      const denom = fall0 + falls.reduce((acc, v) => acc + v, 0) || 1;
      geoAnchors.forEach((anc, idx) => {
        weights[anc.id] = falls[idx] / denom;
      });
    }
  }

  // 2. Orthogonal / Pole-aligned weights for 'ortho' anchors (scaled when dragged closer to origin)
  const orthoAnchors = ref.anchors.filter((a) => a.kind === 'ortho');
  let orthoYaw = sCursor.x;
  let orthoPitch = sCursor.y;
  if (orthoAnchors.length > 0) {
    let posX = 0;
    let negX = 0;
    let posY = 0;
    let negY = 0;
    let hasR = false;
    let hasL = false;
    let hasD = false;
    let hasU = false;

    for (const anc of orthoAnchors) {
      const clampedAnc = clampPointInsideContour(ref.contour, anc.pos);
      const sAnc = liftToReferenceDome(clampedAnc, ref.contour, deltaMax, ref.profileGamma).sHat;
      const horiz = Math.hypot(sAnc.x, sAnc.y);
      const invScale = 1 / Math.max(0.25, horiz);
      const dirX = horiz > 1e-4 ? sAnc.x / horiz : Math.sign(anc.pos.x);
      const dirY = horiz > 1e-4 ? sAnc.y / horiz : Math.sign(anc.pos.y);
      const proj = clamp((sCursor.x * dirX + sCursor.y * dirY) * invScale, 0, 1);
      weights[anc.id] = proj;

      if (Math.abs(anc.pos.x) >= Math.abs(anc.pos.y)) {
        if (anc.pos.x >= 0) {
          posX = Math.max(posX, proj);
          hasR = true;
        } else {
          negX = Math.max(negX, proj);
          hasL = true;
        }
      } else if (anc.pos.y >= 0) {
        posY = Math.max(posY, proj);
        hasD = true;
      } else {
        negY = Math.max(negY, proj);
        hasU = true;
      }
    }

    if (hasR || hasL) orthoYaw = clamp(posX - negX, -1, 1);
    if (hasD || hasU) orthoPitch = clamp(posY - negY, -1, 1);
    const mag = Math.hypot(orthoYaw, orthoPitch);
    if (mag > 1) {
      orthoYaw /= mag;
      orthoPitch /= mag;
    }
  }

  ref.lastWeights = { ...weights, orthoYaw, orthoPitch, deltaRatio };
  return {
    clampedCursor,
    sCursor,
    deltaMax,
    deltaRatio,
    orthoYaw,
    orthoPitch,
    weights,
  };
}

export function getBundlePoseVector(bundle: ManifoldFiberBundle): number[] {
  const actions = bundle.actionChannels?.map((c) => c.value) ?? [];
  return [bundle.yaw, bundle.pitch, ...actions];
}

function poseDistSq(a: readonly number[], b: readonly number[]): number {
  const n = Math.max(a.length, b.length);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    sum += d * d;
  }
  return sum;
}

/**
 * RFC-004 v1.1 §3.2: Evaluates N-D scattered PSD RBF weights.
 * Solves K x K Gram matrix Psi_ab = exp(-||p_a - p_b||^2 / (2 * sigma^2)) via Gaussian elimination
 * so every sculpted anchor pose p_a achieves exact zero error, while returning raw Gaussian kernels
 * psi_c(p) for combo-conditional stroke radius modulation.
 */
export function evalPsdRbfWeights(
  pose: readonly number[],
  anchors: readonly PsdResidualAnchor[]
): { rawWeights: number[]; solvedWeights: number[] } {
  const K = anchors.length;
  if (K === 0) return { rawWeights: [], solvedWeights: [] };

  const rawWeights = anchors.map((anc) => {
    const sig = Math.max(0.08, anc.sigma);
    return Math.exp(-poseDistSq(pose, anc.pose) / (2 * sig * sig));
  });

  if (K === 1) {
    return { rawWeights, solvedWeights: [rawWeights[0]] };
  }

  // Solve Psi * alpha_c = e_c? Actually: sum_c psi_c(p) * beta_c such that at p_a, sum_c psi_c(p_a)*beta_c = Delta_a
  // Equivalently: w(p) = Psi^{-T} * raw(p) so w(p_a) = e_a (exact partition at every anchor)!
  const A: number[][] = Array.from({ length: K }, (_, r) =>
    Array.from({ length: K + 1 }, (_, c) => {
      if (c === K) return rawWeights[r];
      const sig = Math.max(0.08, anchors[r].sigma);
      // Transpose Psi: column r has anchor r's kernel evaluated at p_c
      return Math.exp(-poseDistSq(anchors[c].pose, anchors[r].pose) / (2 * sig * sig));
    })
  );
  // Tikhonov regularization for near-coincident anchors
  for (let i = 0; i < K; i++) A[i][i] += 1e-4;

  for (let col = 0; col < K; col++) {
    let pivotRow = col;
    let best = Math.abs(A[col][col]);
    for (let r = col + 1; r < K; r++) {
      const val = Math.abs(A[r][col]);
      if (val > best) {
        best = val;
        pivotRow = r;
      }
    }
    if (pivotRow !== col) {
      const tmp = A[col];
      A[col] = A[pivotRow];
      A[pivotRow] = tmp;
    }
    const diag = A[col][col];
    if (Math.abs(diag) < 1e-7) {
      return { rawWeights, solvedWeights: rawWeights };
    }
    for (let r = col + 1; r < K; r++) {
      const factor = A[r][col] / diag;
      for (let c = col; c <= K; c++) {
        A[r][c] -= factor * A[col][c];
      }
    }
  }

  const solvedWeights = new Array<number>(K).fill(0);
  for (let r = K - 1; r >= 0; r--) {
    let rhs = A[r][K];
    for (let c = r + 1; c < K; c++) {
      rhs -= A[r][c] * solvedWeights[c];
    }
    solvedWeights[r] = rhs / A[r][r];
  }
  return { rawWeights, solvedWeights };
}

/**
 * Evaluates Stage 1 + Stage 2 predicted offset (x_pred - cx, y_pred - cy) before PSD residuals:
 * x_pred = Phi_sphere(x_0 + sum q_m * Delta_expr,m(x_0) | u, v)
 */
function evalPredictedLocalNode(
  snap: ManifoldFiberSnapshot,
  nodeIdx: number,
  bundle: ManifoldFiberBundle,
  R: number,
  rhoDepth: number,
  etaPersp: number,
  weights: { wx: number; wy: number; theta: number; phi: number },
  cosT: number,
  sinT: number,
  cosP: number,
  sinP: number,
  psi: number
): { lx: number; ly: number; nz2: number } {
  const rn = snap.restNodes[nodeIdx];

  // RFC-004 v1.1 §3.2 Step 1: Hierarchical Local-Before-Manifold Abelian sum
  let exprDx = 0;
  let exprDy = 0;
  if (snap.actionDeltas && bundle.actionChannels) {
    for (const ch of bundle.actionChannels) {
      const deltaArr = snap.actionDeltas[ch.id];
      const d = deltaArr?.[nodeIdx];
      if (d && ch.value !== 0) {
        exprDx += ch.value * d.dx;
        exprDy += ch.value * d.dy;
      }
    }
  }

  const localX = rn.dx + exprDx;
  const localY = rn.dy + exprDy;
  const tx = localX / R;
  const ty = localY / R;
  const zEllip = Math.sqrt(Math.max(0, 1 - rhoDepth * (tx * tx + ty * ty)));
  const tz =
    snap.viewRole === 'ear'
      ? snap.depthZ
      : snap.viewRole === 'back-crest'
      ? snap.depthZ * Math.max(0.45, zEllip)
      : snap.viewRole === 'shell'
      ? snap.depthZ + zEllip * 0.12
      : Math.max(snap.depthZ, zEllip * 0.92);

  // RFC-004 §3.1 Ellipsoidal rotation R(theta, phi) n_tilde
  const nx1 = tx * cosT + tz * sinT;
  const nz1 = -tx * sinT + tz * cosT;
  const ny2 = ty * cosP - nz1 * sinP;
  const nz2 = ty * sinP + nz1 * cosP;

  let warpX: number;
  let warpY: number;

  if (snap.restZ && snap.restZ.length === snap.restNodes.length) {
    const z0 = snap.restZ[nodeIdx];
    const x1 = localX * cosT + z0 * sinT;
    const z1 = -localX * sinT + z0 * cosT;
    const y2 = localY * cosP + z1 * sinP;
    const z2 = -localY * sinP + z1 * cosP;
    const persp = 1 + etaPersp * 0.08 * (z2 / R);
    warpX = x1 * persp;
    warpY = y2 * persp;
    return { lx: warpX, ly: warpY, nz2: z2 / R };
  } else if (snap.poleDeltas) {
    const evalPoleDelta = (poles: NonNullable<typeof snap.poleDeltas>): { dx: number; dy: number } => {
      let pdx = 0;
      let pdy = 0;
      if (weights.wx >= 0) {
        const rPole = poles.right[nodeIdx];
        if (rPole) {
          pdx += weights.wx * rPole.dx;
          pdy += weights.wx * rPole.dy;
        }
      } else {
        const lPole = poles.left?.[nodeIdx];
        const rPole = poles.right[nodeIdx];
        if (lPole) {
          pdx += Math.abs(weights.wx) * lPole.dx;
          pdy += Math.abs(weights.wx) * lPole.dy;
        } else if (rPole) {
          pdx += Math.abs(weights.wx) * -rPole.dx;
          pdy += Math.abs(weights.wx) * rPole.dy;
        }
      }
      if (weights.wy >= 0) {
        const dPole = poles.down[nodeIdx];
        if (dPole) {
          pdx += weights.wy * dPole.dx;
          pdy += weights.wy * dPole.dy;
        }
      } else {
        const uPole = poles.up[nodeIdx];
        if (uPole) {
          pdx += Math.abs(weights.wy) * uPole.dx;
          pdy += Math.abs(weights.wy) * uPole.dy;
        }
      }
      return { dx: pdx, dy: pdy };
    };

    const d0 = evalPoleDelta(snap.poleDeltas);
    let dxPole = d0.dx;
    let dyPole = d0.dy;

    if (bundle.mode === 'manifold-4d' && snap.w1PoleDeltas) {
      const d1 = evalPoleDelta(snap.w1PoleDeltas);
      const wVal = bundle.wPhase;
      dxPole = (1 - wVal) * d0.dx + wVal * d1.dx;
      dyPole = (1 - wVal) * d0.dy + wVal * d1.dy;
    }

    const perspX = Math.max(0, tz) * etaPersp * R * (nx1 - tx) * 0.42;
    const perspY = Math.max(0, tz) * etaPersp * R * (ny2 - ty) * 0.42;
    warpX = localX + dxPole + perspX;
    warpY = localY + dyPole + perspY;
  } else {
    const baseZ = snap.depthZ * R;
    const x1 = localX * cosT + baseZ * sinT;
    const z1 = -localX * sinT + baseZ * cosT;
    const y2 = localY * cosP - z1 * sinP;
    const sigma = Math.max(24, R * 0.95);
    const r2 = localX * localX + localY * localY;
    const rbfWeight = Math.exp(-r2 / (2 * sigma * sigma));
    warpX = x1 + Math.sin(weights.theta) * rbfWeight * 6 * (0.4 + etaPersp);
    warpY = y2 + Math.sin(weights.phi) * rbfWeight * 4 * (0.4 + etaPersp);
    if (bundle.dim === 4 && bundle.mode === 'manifold-4d') {
      const spin = Math.sin(psi + localY * 0.03) * 10 * rbfWeight;
      const radial = 1 + 0.12 * Math.cos(psi) * rbfWeight;
      warpX = warpX * radial + spin * 0.45;
      warpY = warpY * radial - Math.cos(psi + localX * 0.025) * 5 * rbfWeight;
    }
  }

  return { lx: warpX, ly: warpY, nz2 };
}

/**
 * RFC-004 v1.1 §7.2 Direct Pose Sculpting:
 * Records/updates a scattered PSD residual anchor at the current pose p_c when a user
 * directly sculpts an interior stroke without switching into any special edit mode.
 */
export function recordPsdSculptDelta(
  bundle: ManifoldFiberBundle,
  strokeId: string,
  cx: number,
  cy: number,
  sculptWorldNodes: ReadonlyArray<{ x: number; y: number }>
): PsdResidualAnchor | null {
  const snap = bundle.restStrokes.find((rs) => rs.id === strokeId);
  if (!snap || snap.restNodes.length !== sculptWorldNodes.length) return null;

  const pose = getBundlePoseVector(bundle);
  const maxAngle = bundle.maxAngleRad ?? Math.PI / 3;
  const weights = evalSphericalGuideWeights(bundle.yaw, bundle.pitch, maxAngle);
  const R = Math.max(12, bundle.sphereRadius);
  const rhoDepth = bundle.depthBulge ?? 0.85;
  const etaPersp = bundle.fovPersp ?? 0.38;
  const cosT = Math.cos(weights.theta);
  const sinT = Math.sin(weights.theta);
  const cosP = Math.cos(weights.phi);
  const sinP = Math.sin(weights.phi);
  const psi = bundle.wPhase * Math.PI * 2;

  const residual: Array<{ dx: number; dy: number }> = [];
  for (let i = 0; i < snap.restNodes.length; i++) {
    const pred = evalPredictedLocalNode(
      snap,
      i,
      bundle,
      R,
      rhoDepth,
      etaPersp,
      weights,
      cosT,
      sinT,
      cosP,
      sinP,
      psi
    );
    residual.push({
      dx: sculptWorldNodes[i].x - (cx + pred.lx),
      dy: sculptWorldNodes[i].y - (cy + pred.ly),
    });
  }

  if (!bundle.psdAnchors) bundle.psdAnchors = [];
  // Reuse an existing anchor if pose is very close to avoid piling up redundant patches
  let existing = bundle.psdAnchors.find((a) => poseDistSq(a.pose, pose) < 0.04);
  if (!existing) {
    existing = {
      id: `psd_${Date.now().toString(36)}_${bundle.psdAnchors.length}`,
      label: `Sculpt (${bundle.yaw.toFixed(2)}, ${bundle.pitch.toFixed(2)})`,
      pose: [...pose],
      sigma: 0.42,
      deltas: {},
    };
    bundle.psdAnchors.push(existing);
  }
  existing.pose = [...pose];
  existing.deltas[strokeId] = residual;
  return existing;
}

/**
 * RFC-004 v1.1 / v4.2: Evaluates 2D Fiber-Bundle unfolding M^(2+N) ~= B^N x_g A(S_0).
 * Supports SphericalCompassLoop (SO(3) 4-pole RBF + ellipsoidal normal + ZOrderDelta),
 * ActionSliderBank & SimplexPad local-before-manifold Abelian composite,
 * N-D scattered PSD residual kernels with Gram-matrix interpolation,
 * secondary low-stiffness Verlet follow-through, CyclicOrbitLoop (S^1 360° Hermite SDF relay),
 * and Rotor4D.wast dual-compass Clifford Tesseract eversion (SO(4)).
 */
export function stepManifoldBundles(
  state: WorldState,
  dt: number,
  draggingLoopId?: string | null
): void {
  for (const loop of state.strokes) {
    const bundle = loop.manifoldBundle;
    if (!bundle) continue;
    const box = state.arrangement.loopBBoxes.get(loop.id);
    if (!box) continue;

    const cx = (box.minX + box.maxX) * 0.5;
    const cy = (box.minY + box.maxY) * 0.5 - (bundle.mode === 'rotor-4d-tesseract' ? 18 : 14);
    const refScale = Math.max(12, bundle.compassRadius);

    if (bundle.autoOrbit) {
      if (bundle.mode === 'cyclic-orbit') {
        bundle.wPhase = (bundle.wPhase + dt * 0.14) % 1;
        const thetaFull = bundle.wPhase * Math.PI * 2;
        bundle.yaw = Math.sin(thetaFull);
        bundle.pitch = Math.sin(thetaFull * 2) * 0.16;
      } else if (bundle.mode === 'rotor-4d-tesseract') {
        bundle.yaw = Math.sin(state.time * 0.68) * 0.72;
        bundle.pitch = Math.cos(state.time * 0.54) * 0.64;
        bundle.yaw2 = Math.sin(state.time * 0.41 + 0.8) * 0.58;
        bundle.pitch2 = Math.cos(state.time * 0.37) * 0.45;
      } else if (bundle.mode === 'volume-squash') {
        bundle.yaw = Math.sin(state.time * 1.15) * 0.82;
        bundle.pitch = Math.cos(state.time * 0.85) * 0.28;
      } else {
        const orbitU = Math.sin(state.time * 0.75) * 0.78;
        const orbitV = Math.cos(state.time * 0.52) * 0.34;
        if (bundle.refGeometry) {
          bundle.refGeometry.cursor = clampPointInsideContour(bundle.refGeometry.contour, {
            x: orbitU * refScale,
            y: orbitV * refScale,
          });
        } else {
          bundle.yaw = orbitU;
          bundle.pitch = orbitV;
        }
        if (bundle.dim === 4) {
          bundle.wPhase = (bundle.wPhase + dt * 0.16) % 1;
        }
      }
      bundle.cursorPos.x = bundle.refGeometry ? bundle.refGeometry.cursor.x / refScale : bundle.yaw;
      bundle.cursorPos.y = bundle.refGeometry ? bundle.refGeometry.cursor.y / refScale : bundle.pitch;
      bundle.cursorPrev.x = bundle.cursorPos.x;
      bundle.cursorPrev.y = bundle.cursorPos.y;
    } else if (draggingLoopId !== loop.id) {
      const prevCursorX = bundle.cursorPos.x;
      const prevCursorY = bundle.cursorPos.y;
      stepCompassVerletCursor(bundle, dt);
      if (
        bundle.refGeometry &&
        bundle.verletInertia &&
        (Math.hypot(bundle.cursorPos.x - prevCursorX, bundle.cursorPos.y - prevCursorY) > 1e-4 ||
          bundle.centeringSpring)
      ) {
        bundle.refGeometry.cursor = clampPointInsideContour(bundle.refGeometry.contour, {
          x: bundle.cursorPos.x * refScale,
          y: bundle.cursorPos.y * refScale,
        });
      }
    }

    // RFC-004 v2.0: Evaluate Deformable Reference Geometry Loop & SimplexCage weight fields
    if (bundle.refGeometry && bundle.mode !== 'volume-squash') {
      const field = evalReferenceWeightField(bundle.refGeometry, bundle.refGeometry.cursor);
      bundle.refGeometry.cursor = field.clampedCursor;
      bundle.yaw = clamp(field.orthoYaw, -1, 1);
      bundle.pitch = clamp(field.orthoPitch, -1, 1);
      bundle.cursorPos.x = clamp(field.clampedCursor.x / refScale, -1.2, 1.2);
      bundle.cursorPos.y = clamp(field.clampedCursor.y / refScale, -1.2, 1.2);
      if (bundle.autoOrbit) {
        bundle.cursorPrev.x = bundle.cursorPos.x;
        bundle.cursorPrev.y = bundle.cursorPos.y;
      }
    }
    if (bundle.simplexCage) {
      const cageField = evalReferenceWeightField(bundle.simplexCage, bundle.simplexCage.cursor);
      bundle.simplexCage.cursor = cageField.clampedCursor;
    }

    // RFC-004 v2.0 Mode: Constant-Area Volume Squash (@seed/ref_volume_squash: a*b === 1)
    if (bundle.mode === 'volume-squash') {
      const u = clamp(bundle.yaw, -1, 1);
      const v = clamp(bundle.pitch, -1, 1);
      const stretchA = Math.exp(u * 0.52);
      const squashB = 1 / stretchA;
      if (bundle.refGeometry) {
        bundle.refGeometry.cursor = { x: u * refScale, y: v * refScale * 0.5 };
        bundle.refGeometry.lastWeights = {
          stretchA,
          squashB,
          area: stretchA * squashB,
        };
      }
      for (const snap of bundle.restStrokes) {
        const s = state.strokes.find((st) => st.id === snap.id);
        if (!s || s.nodes.length !== snap.restNodes.length) continue;
        for (let i = 0; i < s.nodes.length; i++) {
          const rn = snap.restNodes[i];
          const nx = cx + rn.dx * stretchA + rn.dy * v * 0.22;
          const ny = cy + rn.dy * squashB;
          s.nodes[i].x = nx;
          s.nodes[i].y = ny;
          s.nodes[i].prevX = nx;
          s.nodes[i].prevY = ny;
          s.nodes[i].r = rn.r;
        }
      }
      continue;
    }

    // RFC-004 v2.1 Mode: Multi-Vanishing-Point Cross-Ratio Perspective Bundle (@seed/guide_perspective_vanish)
    if (bundle.mode === 'perspective-vanish' && bundle.perspectiveRig) {
      const guideScale = clamp(bundle.guideRadiusScale ?? 1, 0, 2);
      const { horizon, raysByVp } = evalPerspectiveVanishRays(bundle.perspectiveRig);
      const flatSegs: Array<[Vec2, Vec2]> = [horizon];
      for (const grp of raysByVp) {
        for (const seg of grp.segments) flatSegs.push(seg);
      }
      for (let idx = 0; idx < bundle.restStrokes.length && idx < flatSegs.length; idx++) {
        const snap = bundle.restStrokes[idx];
        const s = state.strokes.find((st) => st.id === snap.id);
        if (!s || s.nodes.length < 2) continue;
        const [pA, pB] = flatSegs[idx];
        const last = s.nodes.length - 1;
        for (let k = 0; k < s.nodes.length; k++) {
          const t = k / last;
          const nx = cx + pA.x + (pB.x - pA.x) * t;
          const ny = cy + pA.y + (pB.y - pA.y) * t;
          s.nodes[k].x = nx;
          s.nodes[k].y = ny;
          s.nodes[k].prevX = nx;
          s.nodes[k].prevY = ny;
          s.nodes[k].r = (snap.restNodes[k]?.r ?? 1.4) * guideScale;
        }
      }
      continue;
    }

    const maxAngle = bundle.maxAngleRad ?? Math.PI / 3;

    // CyclicOrbitLoop 360° mode computes full angle theta in [0, 2*pi) and Hermite alpha(theta)
    const fullTheta = bundle.wPhase * Math.PI * 2;
    const cyclicAlpha = bundle.mode === 'cyclic-orbit' ? evalCyclicHermiteAlpha(fullTheta) : 0;
    bundle.cyclicAlpha = cyclicAlpha;
    if (bundle.mode === 'cyclic-orbit') {
      loop.morphAlpha = cyclicAlpha;
    } else if (bundle.mode === 'manifold-4d') {
      loop.morphAlpha = bundle.wPhase;
    }

    const weights = evalSphericalGuideWeights(bundle.yaw, bundle.pitch, maxAngle);
    const theta = bundle.mode === 'cyclic-orbit' ? fullTheta : weights.theta;
    const phi = weights.phi;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    const cosP = Math.cos(phi);
    const sinP = Math.sin(phi);
    const psi = bundle.wPhase * Math.PI * 2;

    const R = Math.max(12, bundle.sphereRadius);
    const rhoDepth = bundle.depthBulge ?? 0.85;
    const etaPersp = bundle.fovPersp ?? 0.38;

    const poseVec = getBundlePoseVector(bundle);
    const psdEval =
      bundle.psdAnchors && bundle.psdAnchors.length > 0
        ? evalPsdRbfWeights(poseVec, bundle.psdAnchors)
        : { rawWeights: [], solvedWeights: [] };

    const projectedDepths: Array<{ stroke: Stroke; z: number; baseOrder: number }> = [];

    const meshEdges =
      bundle.mode === 'mesh-lineart' && loop.tensor?.mesh3d
        ? evalMesh3DLineArt(
            loop.tensor.mesh3d,
            R,
            theta,
            phi,
            etaPersp,
            bundle.xrayAlpha ?? 0.25,
            5
          )
        : null;

    for (const snap of bundle.restStrokes) {
      const s = state.strokes.find((st) => st.id === snap.id);
      if (!s) continue;

      // Mode B: Rotor4D.wast 16-vertex / 32-edge Tesseract Clifford Double-Rotation
      if (bundle.mode === 'rotor-4d-tesseract' && snap.tesseractEdge && s.nodes.length >= 2) {
        const thXY = bundle.yaw * Math.PI;
        const thZW = bundle.pitch * Math.PI;
        const thXZ = (bundle.yaw2 ?? 0) * Math.PI;
        const thYW = (bundle.pitch2 ?? 0) * Math.PI;
        const scale4D = R * 0.44;
        let zSum = 0;
        for (let i = 0; i < 2; i++) {
          const p3 = projectClifford4D(snap.tesseractEdge[i], thXY, thZW, thXZ, thYW, 2.8);
          const persp = 1 / Math.max(0.45, 1 - etaPersp * 0.16 * p3.z);
          const nx = cx + p3.x * scale4D * persp;
          const ny = cy + p3.y * scale4D * persp;
          const nr = clamp((snap.restNodes[i]?.r ?? 2.4) * (0.75 + 0.28 * persp), 1.4, 4.6);
          s.nodes[i].x = nx;
          s.nodes[i].y = ny;
          s.nodes[i].prevX = nx;
          s.nodes[i].prevY = ny;
          s.nodes[i].r = nr;
          zSum += p3.z;
        }
        if (s.nodes.length === 3) {
          const mx = (s.nodes[0].x + s.nodes[1].x) * 0.5;
          const my = (s.nodes[0].y + s.nodes[1].y) * 0.5;
          s.nodes[2].x = s.nodes[1].x;
          s.nodes[2].y = s.nodes[1].y;
          s.nodes[2].prevX = s.nodes[1].x;
          s.nodes[2].prevY = s.nodes[1].y;
          s.nodes[1].x = mx;
          s.nodes[1].y = my;
          s.nodes[1].prevX = mx;
          s.nodes[1].prevY = my;
        }
        projectedDepths.push({
          stroke: s,
          z: zSum * 0.5,
          baseOrder: snap.baseOrder,
        });
        continue;
      }

      // Mode C: AnalyticConicProjector.wast zero-flag quadratic rational Bezier 3D sphere conics + CoW Styling
      if (snap.analyticConic && s.nodes.length >= 3) {
        const guideScale = clamp(bundle.guideRadiusScale ?? 1, 0, 2);
        const samples = evalAnalyticSphereArc(
          snap.analyticConic.kind,
          snap.analyticConic.param,
          snap.analyticConic.side ?? 1,
          R,
          theta,
          phi,
          etaPersp,
          s.nodes.length
        );
        const basePts = samples.map((pt, i) => ({
          dx: pt.dx,
          dy: pt.dy,
          r: snap.restNodes[i]?.r ?? 1.4,
          vis: pt.vis,
        }));
        const styledPts = applyCowStyleToPoints(
          basePts,
          snap.featureKey ? bundle.cowStyleDeltas?.[snap.featureKey] : undefined,
          guideScale
        );
        let zSum = 0;
        for (let i = 0; i < s.nodes.length; i++) {
          const nx = cx + styledPts[i].dx;
          const ny = cy + styledPts[i].dy;
          s.nodes[i].x = nx;
          s.nodes[i].y = ny;
          s.nodes[i].prevX = nx;
          s.nodes[i].prevY = ny;
          s.nodes[i].w = samples[i].w;
          s.nodes[i].r = styledPts[i].r;
          zSum += samples[i].z / R;
        }
        projectedDepths.push({
          stroke: s,
          z: snap.analyticConic.kind === 'sphere-shell' ? -0.15 : zSum / s.nodes.length,
          baseOrder: snap.baseOrder,
        });
        continue;
      }

      // Mode D: Project3DLineArt.wast Winged-Edge Mesh Tensor<1, f32> -> Silhouette/Crease Strokes + CoW Styling
      if (meshEdges && snap.meshEdgeIndex !== undefined && s.nodes.length >= 2) {
        const edge = meshEdges[snap.meshEdgeIndex];
        if (edge && edge.samples.length === s.nodes.length) {
          const guideScale = clamp(bundle.guideRadiusScale ?? 1, 0, 2);
          const basePts = edge.samples.map((pt, i) => ({
            dx: pt.dx,
            dy: pt.dy,
            r: snap.restNodes[i]?.r ?? 1.5,
            vis: pt.vis,
          }));
          const styledPts = applyCowStyleToPoints(
            basePts,
            snap.featureKey ? bundle.cowStyleDeltas?.[snap.featureKey] : undefined,
            guideScale
          );
          for (let i = 0; i < s.nodes.length; i++) {
            const nx = cx + styledPts[i].dx;
            const ny = cy + styledPts[i].dy;
            s.nodes[i].x = nx;
            s.nodes[i].y = ny;
            s.nodes[i].prevX = nx;
            s.nodes[i].prevY = ny;
            s.nodes[i].w = edge.samples[i].w;
            s.nodes[i].r = styledPts[i].r;
          }
          projectedDepths.push({
            stroke: s,
            z: edge.isSilhouette ? edge.depthZ + 0.08 : edge.depthZ,
            baseOrder: snap.baseOrder,
          });
          continue;
        }
      }

      if (s.nodes.length !== snap.restNodes.length) continue;

      let condScale = 1;
      if (snap.conditionalAnchorId && bundle.psdAnchors) {
        const aIdx = bundle.psdAnchors.findIndex((a) => a.id === snap.conditionalAnchorId);
        condScale = aIdx >= 0 ? clamp(psdEval.rawWeights[aIdx], 0, 1) : 0;
      }

      let zSum = 0;
      for (let i = 0; i < s.nodes.length; i++) {
        const rn = snap.restNodes[i];
        const pred = evalPredictedLocalNode(
          snap,
          i,
          bundle,
          R,
          rhoDepth,
          etaPersp,
          weights,
          cosT,
          sinT,
          cosP,
          sinP,
          psi
        );

        // RFC-004 v1.1 §3.2 Step 2: Add N-D scattered PSD residual correction
        let psdDx = 0;
        let psdDy = 0;
        if (bundle.psdAnchors && psdEval.solvedWeights.length > 0) {
          for (let a = 0; a < bundle.psdAnchors.length; a++) {
            const dArr = bundle.psdAnchors[a].deltas[snap.id];
            const d = dArr?.[i];
            if (d) {
              psdDx += psdEval.solvedWeights[a] * d.dx;
              psdDy += psdEval.solvedWeights[a] * d.dy;
            }
          }
        }

        const targetX = cx + pred.lx + psdDx;
        const targetY = cy + pred.ly + psdDy;

        if (snap.secondaryPhysics && i > 0) {
          // Low-stiffness Verlet follow-through anchored at node 0
          const damping = 0.86;
          const vx = (s.nodes[i].x - s.nodes[i].prevX) * damping;
          const vy = (s.nodes[i].y - s.nodes[i].prevY) * damping;
          s.nodes[i].prevX = s.nodes[i].x;
          s.nodes[i].prevY = s.nodes[i].y;
          const springPull = clamp(0.18 + s.stiffness * 0.45, 0.14, 0.52);
          s.nodes[i].x = s.nodes[i].x + vx + (targetX - s.nodes[i].x) * springPull;
          s.nodes[i].y = s.nodes[i].y + vy + (targetY - s.nodes[i].y) * springPull;
        } else {
          s.nodes[i].x = targetX;
          s.nodes[i].y = targetY;
          s.nodes[i].prevX = targetX;
          s.nodes[i].prevY = targetY;
        }

        // Visibility & CyclicOrbit Hermite cross-topology alpha modulation
        if (bundle.mode === 'cyclic-orbit') {
          if (snap.viewRole === 'feature') {
            s.nodes[i].r = rn.r * clamp(1 - cyclicAlpha, 0, 1) * condScale;
          } else if (snap.viewRole === 'back-crest') {
            s.nodes[i].r = rn.r * clamp(cyclicAlpha, 0, 1) * condScale;
          } else {
            s.nodes[i].r = rn.r * condScale;
          }
        } else if (snap.viewRole === 'feature') {
          const vis = clamp((pred.nz2 * R + 16) / 20, 0, 1);
          s.nodes[i].r = rn.r * vis * condScale;
        } else if (snap.viewRole === 'back-crest') {
          const vis = clamp((pred.nz2 * R + 10) / 16, 0, 1);
          s.nodes[i].r = rn.r * vis * condScale;
        } else {
          s.nodes[i].r = rn.r * condScale;
        }
        zSum += pred.nz2;
      }

      // RFC-004 v1.1 §4 Pairwise pseudo-depth Z(l_k | theta, phi) + delta_z_action(q)
      let actionZ = 0;
      if (snap.actionDepthOffsets && bundle.actionChannels) {
        for (const ch of bundle.actionChannels) {
          actionZ += ch.value * (snap.actionDepthOffsets[ch.id] ?? 0);
        }
      }
      const avgZ = zSum / Math.max(1, s.nodes.length) + actionZ;
      projectedDepths.push({
        stroke: s,
        z: snap.viewRole === 'shell' ? 0 : avgZ,
        baseOrder: snap.baseOrder,
      });
    }

    // Reorder z-depth partial order dynamically without mutating rest baseOrder bands
    const orderSlots = projectedDepths.map((d) => d.baseOrder).sort((a, b) => a - b);
    projectedDepths.sort((a, b) => a.z - b.z);
    for (let i = 0; i < projectedDepths.length; i++) {
      projectedDepths[i].stroke.createdOrder = orderSlots[i];
    }
  }
}

// ---------------------------------------------------------------------------
// Seed 9: @seed/chip_curve_skinning (Brushless SDF Capsule + Frenet Skinning)
// ---------------------------------------------------------------------------

interface LocalCurvePt {
  x: number;
  y: number;
  r: number;
  w: number;
}

function evalOpenRationalPoint(pts: LocalCurvePt[], u: number): { pos: Vec2; r: number } {
  const count = pts.length;
  if (count === 0) return { pos: { x: 0, y: 0 }, r: 4 };
  if (count === 1) return { pos: { x: pts[0].x, y: pts[0].y }, r: pts[0].r };
  const clamped = clamp(u, 0, 1);
  if (count === 2) {
    return {
      pos: {
        x: pts[0].x + (pts[1].x - pts[0].x) * clamped,
        y: pts[0].y + (pts[1].y - pts[0].y) * clamped,
      },
      r: pts[0].r + (pts[1].r - pts[0].r) * clamped,
    };
  }
  const segCount = count - 1;
  const scaled = clamped * segCount;
  const segIdx = Math.min(segCount - 1, Math.floor(scaled));
  const localT = scaled - segIdx;

  if (segIdx === 0) {
    const p0 = pts[0];
    const p1 = pts[1];
    const midX = (p0.x + p1.x) * 0.5;
    const midY = (p0.y + p1.y) * 0.5;
    return {
      pos: { x: p0.x + (midX - p0.x) * localT, y: p0.y + (midY - p0.y) * localT },
      r: p0.r + (p1.r - p0.r) * (localT * 0.5),
    };
  }
  if (segIdx === segCount - 1) {
    const pPrev = pts[count - 2];
    const pLast = pts[count - 1];
    const midX = (pPrev.x + pLast.x) * 0.5;
    const midY = (pPrev.y + pLast.y) * 0.5;
    return {
      pos: { x: midX + (pLast.x - midX) * localT, y: midY + (pLast.y - midY) * localT },
      r: pPrev.r + (pLast.r - pPrev.r) * (0.5 + localT * 0.5),
    };
  }

  const pA = pts[segIdx - 1];
  const ctrl = pts[segIdx];
  const pB = pts[segIdx + 1];
  const a0x = (pA.x + ctrl.x) * 0.5;
  const a0y = (pA.y + ctrl.y) * 0.5;
  const a1x = (ctrl.x + pB.x) * 0.5;
  const a1y = (ctrl.y + pB.y) * 0.5;
  const w = ctrl.w > 0 ? ctrl.w : 1;
  const inv = 1 - localT;
  const b0 = inv * inv;
  const b1 = 2 * inv * localT * w;
  const b2 = localT * localT;
  const denom = b0 + b1 + b2 || 1;
  const r0 = (pA.r + ctrl.r) * 0.5;
  const r1 = (ctrl.r + pB.r) * 0.5;
  return {
    pos: {
      x: (b0 * a0x + b1 * ctrl.x + b2 * a1x) / denom,
      y: (b0 * a0y + b1 * ctrl.y + b2 * a1y) / denom,
    },
    r: (b0 * r0 + b1 * ctrl.r + b2 * r1) / denom,
  };
}

export function evalBoneCurveFrame(
  pts: LocalCurvePt[],
  u: number
): { pos: Vec2; r: number; tx: number; ty: number; nx: number; ny: number } {
  const cu = clamp(u, 0, 1);
  const center = evalOpenRationalPoint(pts, cu);
  const du = 0.015;
  const pMinus = evalOpenRationalPoint(pts, Math.max(0, cu - du));
  const pPlus = evalOpenRationalPoint(pts, Math.min(1, cu + du));
  let tx = pPlus.pos.x - pMinus.pos.x;
  let ty = pPlus.pos.y - pMinus.pos.y;
  const len = Math.hypot(tx, ty);
  if (len > 1e-6) {
    tx /= len;
    ty /= len;
  } else {
    tx = 1;
    ty = 0;
  }
  return { pos: center.pos, r: center.r, tx, ty, nx: -ty, ny: tx };
}

function boneSpecToLocalPts(bone: CurveSkinningBoneSpec): LocalCurvePt[] {
  return bone.restNodes.map((n) => ({ x: n.dx, y: n.dy, r: n.r, w: n.w }));
}

function liveStrokeToLocalPts(stroke: Stroke, cx: number, cy: number): LocalCurvePt[] {
  return stroke.nodes.map((n) => ({ x: n.x - cx, y: n.y - cy, r: n.r, w: n.w }));
}

export function computeCapsuleSdfWeights(
  x0: number,
  y0: number,
  rig: CurveSkinningRig
): {
  weights: Array<{ boneIndex: number; w: number; u0: number; dt0: number; dn0: number }>;
  wRest: number;
} {
  const samplesPerBone = 28;
  const raw: Array<{ boneIndex: number; a: number; u0: number; dt0: number; dn0: number }> = [];
  const smooth = clamp(rig.jointSmoothness, 0.2, 1.8);

  for (let b = 0; b < rig.bones.length; b++) {
    const restPts = boneSpecToLocalPts(rig.bones[b]);
    if (restPts.length < 2) continue;

    let bestU = 0;
    let bestDist = Infinity;
    let bestFrame = evalBoneCurveFrame(restPts, 0);

    for (let s = 0; s <= samplesPerBone; s++) {
      const u = s / samplesPerBone;
      const f = evalBoneCurveFrame(restPts, u);
      const d = Math.hypot(x0 - f.pos.x, y0 - f.pos.y);
      if (d < bestDist) {
        bestDist = d;
        bestU = u;
        bestFrame = f;
      }
    }

    const dOutside = Math.max(0, bestDist - bestFrame.r);
    const rEff = Math.max(18, rig.baseFalloff * smooth + bestFrame.r * 2.8);
    const t = Math.max(0, 1 - dOutside / rEff);
    const a = t * t;
    const rx = x0 - bestFrame.pos.x;
    const ry = y0 - bestFrame.pos.y;
    const dt0 = rx * bestFrame.tx + ry * bestFrame.ty;
    const dn0 = rx * bestFrame.nx + ry * bestFrame.ny;

    raw.push({ boneIndex: b, a, u0: bestU, dt0, dn0 });
  }

  let sumA = 0;
  for (const r of raw) sumA += r.a;

  if (sumA <= 1e-6) {
    return {
      weights: raw.map((r) => ({ boneIndex: r.boneIndex, w: 0, u0: r.u0, dt0: r.dt0, dn0: r.dn0 })),
      wRest: 1,
    };
  }

  const denom = sumA + 0.008;
  let sumW = 0;
  const weights = raw.map((r) => {
    const w = r.a / denom;
    sumW += w;
    return { boneIndex: r.boneIndex, w, u0: r.u0, dt0: r.dt0, dn0: r.dn0 };
  });
  return { weights, wRest: Math.max(0, 1 - sumW) };
}

function polylineTurningMeasure(pts: Array<{ x: number; y: number }>): number[] {
  const angles: number[] = [];
  for (let i = 1; i < pts.length - 1; i++) {
    const ax = pts[i].x - pts[i - 1].x;
    const ay = pts[i].y - pts[i - 1].y;
    const bx = pts[i + 1].x - pts[i].x;
    const by = pts[i + 1].y - pts[i].y;
    const la = Math.hypot(ax, ay);
    const lb = Math.hypot(bx, by);
    if (la < 1e-4 || lb < 1e-4) {
      angles.push(0);
      continue;
    }
    const cross = (ax * by - ay * bx) / (la * lb);
    const dot = (ax * bx + ay * by) / (la * lb);
    angles.push(Math.atan2(cross, dot));
  }
  return angles;
}

export function evalBoneBendMetric(rig: CurveSkinningRig, state: WorldState): number {
  let totalDelta = 0;
  let jointCount = 0;
  for (const bone of rig.bones) {
    const live = state.strokes.find((s) => s.id === bone.id);
    if (!live || live.nodes.length !== bone.restNodes.length || live.nodes.length < 3) continue;
    const restAngles = polylineTurningMeasure(bone.restNodes.map((n) => ({ x: n.dx, y: n.dy })));
    const liveAngles = polylineTurningMeasure(live.nodes.map((n) => ({ x: n.x, y: n.y })));
    for (let i = 0; i < restAngles.length; i++) {
      let diff = liveAngles[i] - restAngles[i];
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      totalDelta += Math.abs(diff);
      jointCount++;
    }
  }
  return jointCount > 0 ? totalDelta : 0;
}

function evalBaseSkinnedLocalPoints(
  snap: { restNodes: Array<{ dx: number; dy: number; r: number; w: number }> },
  rig: CurveSkinningRig,
  liveBoneFrames: Array<LocalCurvePt[] | null>
): Array<{ lx: number; ly: number; r: number }> {
  const out: Array<{ lx: number; ly: number; r: number }> = [];
  for (let i = 0; i < snap.restNodes.length; i++) {
    const rn = snap.restNodes[i];
    const { weights, wRest } = computeCapsuleSdfWeights(rn.dx, rn.dy, rig);
    let lx = wRest * rn.dx;
    let ly = wRest * rn.dy;
    for (const bw of weights) {
      if (bw.w <= 1e-6) continue;
      const livePts = liveBoneFrames[bw.boneIndex];
      if (!livePts) {
        lx += bw.w * rn.dx;
        ly += bw.w * rn.dy;
        continue;
      }
      const lf = evalBoneCurveFrame(livePts, bw.u0);
      lx += bw.w * (lf.pos.x + bw.dt0 * lf.tx + bw.dn0 * lf.nx);
      ly += bw.w * (lf.pos.y + bw.dt0 * lf.ty + bw.dn0 * lf.ny);
    }
    out.push({ lx, ly, r: rn.r });
  }
  return out;
}

function computeLocalPolylineFrames(
  pts: Array<{ lx: number; ly: number }>
): Array<{ tx: number; ty: number; nx: number; ny: number }> {
  const n = pts.length;
  const frames: Array<{ tx: number; ty: number; nx: number; ny: number }> = [];
  for (let i = 0; i < n; i++) {
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(n - 1, i + 1)];
    let tx = next.lx - prev.lx;
    let ty = next.ly - prev.ly;
    const len = Math.hypot(tx, ty);
    if (len > 1e-5) {
      tx /= len;
      ty /= len;
    } else {
      tx = 1;
      ty = 0;
    }
    frames.push({ tx, ty, nx: -ty, ny: tx });
  }
  return frames;
}

export function stepCurveSkinningLoops(state: WorldState): void {
  for (const loop of state.strokes) {
    const rig = loop.curveSkinning;
    if (!rig) continue;
    const box = state.arrangement.loopBBoxes.get(loop.id) ?? computeBBox(loop.nodes);
    const cx = (box.minX + box.maxX) * 0.5;
    const cy = (box.minY + box.maxY) * 0.5;

    // 1. Live sync bone pressure radius r_b(u) -> restNodes.r so pinching bone thickens weight field
    const liveBonePts: Array<LocalCurvePt[] | null> = [];
    for (let b = 0; b < rig.bones.length; b++) {
      const boneSpec = rig.bones[b];
      const liveBone = state.strokes.find((s) => s.id === boneSpec.id);
      if (!liveBone || liveBone.nodes.length < 2) {
        liveBonePts.push(null);
        continue;
      }
      const syncLen = Math.min(liveBone.nodes.length, boneSpec.restNodes.length);
      for (let k = 0; k < syncLen; k++) {
        boneSpec.restNodes[k].r = liveBone.nodes[k].r;
      }
      liveBonePts.push(liveStrokeToLocalPts(liveBone, cx, cy));
    }

    const curBend = evalBoneBendMetric(rig, state);

    // 2. Evaluate all skinned strokes G_0 and secondary Verlet attachments
    for (const snap of rig.restStrokes) {
      const s = state.strokes.find((st) => st.id === snap.id);
      if (!s || s.nodes.length !== snap.restNodes.length) continue;
      const basePts = evalBaseSkinnedLocalPoints(snap, rig, liveBonePts);
      const cow = rig.cowStyleDeltas?.[snap.featureKey];

      let poseWeight = 0;
      if (cow && cow.nodes.length === basePts.length) {
        poseWeight =
          cow.sculptBend < 0.08
            ? 1
            : Math.exp(-Math.pow(curBend - cow.sculptBend, 2) / (2 * 0.34 * 0.34));
      }
      const frames = poseWeight > 1e-4 ? computeLocalPolylineFrames(basePts) : null;

      const nodeLimit = snap.secondaryVerlet ? 1 : s.nodes.length;
      if (snap.secondaryVerlet && s.nodes.length > 0) {
        s.nodes[0].pinned = true;
      }

      for (let i = 0; i < nodeLimit; i++) {
        let lx = basePts[i].lx;
        let ly = basePts[i].ly;
        let r = basePts[i].r;
        if (cow && frames && poseWeight > 1e-4) {
          const d = cow.nodes[i];
          const fr = frames[i];
          lx += poseWeight * (d.dt * fr.tx + d.dn * fr.nx);
          ly += poseWeight * (d.dt * fr.ty + d.dn * fr.ny);
          r = Math.max(0.5, r + poseWeight * d.dr);
        }
        const wx = cx + lx;
        const wy = cy + ly;
        s.nodes[i].x = wx;
        s.nodes[i].y = wy;
        s.nodes[i].prevX = wx;
        s.nodes[i].prevY = wy;
        s.nodes[i].r = r;
      }
    }
  }
}

export function recordSkinningCowDelta(
  state: WorldState,
  skinLoop: Stroke,
  strokeId: string,
  sculptedNodes: Stroke['nodes']
): boolean {
  const rig = skinLoop.curveSkinning;
  if (!rig) return false;
  const snap = rig.restStrokes.find((rs) => rs.id === strokeId);
  if (!snap || snap.restNodes.length !== sculptedNodes.length) return false;

  const box = state.arrangement.loopBBoxes.get(skinLoop.id) ?? computeBBox(skinLoop.nodes);
  const cx = (box.minX + box.maxX) * 0.5;
  const cy = (box.minY + box.maxY) * 0.5;
  const liveBonePts = rig.bones.map((bone) => {
    const live = state.strokes.find((s) => s.id === bone.id);
    return live && live.nodes.length >= 2 ? liveStrokeToLocalPts(live, cx, cy) : null;
  });

  const basePts = evalBaseSkinnedLocalPoints(snap, rig, liveBonePts);
  const frames = computeLocalPolylineFrames(basePts);
  const deltas = sculptedNodes.map((sn, i) => {
    const ox = sn.x - cx - basePts[i].lx;
    const oy = sn.y - cy - basePts[i].ly;
    const fr = frames[i];
    return {
      dt: ox * fr.tx + oy * fr.ty,
      dn: ox * fr.nx + oy * fr.ny,
      dr: sn.r - basePts[i].r,
    };
  });

  if (!rig.cowStyleDeltas) rig.cowStyleDeltas = {};
  rig.cowStyleDeltas[snap.featureKey] = {
    sculptBend: evalBoneBendMetric(rig, state),
    nodes: deltas,
  };
  return true;
}

export function bindStrokeToCurveSkinning(
  state: WorldState,
  skinLoop: Stroke,
  stroke: Stroke,
  asBone = false
): boolean {
  const rig = skinLoop.curveSkinning;
  if (!rig || stroke.nodes.length < 2) return false;
  if (rig.bones.some((b) => b.id === stroke.id) || rig.restStrokes.some((rs) => rs.id === stroke.id)) {
    return false;
  }

  const box = state.arrangement.loopBBoxes.get(skinLoop.id) ?? computeBBox(skinLoop.nodes);
  const cx = (box.minX + box.maxX) * 0.5;
  const cy = (box.minY + box.maxY) * 0.5;

  if (asBone) {
    stroke.dynamic = true;
    stroke.stiffness = 1;
    stroke.nodes[0].pinned = true;
    resetStrokeRestLengths(stroke);
    rig.bones.push({
      id: stroke.id,
      label: stroke.label ?? `Bone ${rig.bones.length + 1}`,
      restNodes: stroke.nodes.map((n) => ({ dx: n.x - cx, dy: n.y - cy, r: n.r, w: n.w })),
    });
    return true;
  }

  // Invert dominant live bone Frenet transform back to rest G_0 so strokes drawn on bent poses stay bound cleanly
  const restNodes = stroke.nodes.map((n) => {
    const lx = n.x - cx;
    const ly = n.y - cy;
    let bestWeight = 0;
    let bestRestX = lx;
    let bestRestY = ly;
    const smooth = clamp(rig.jointSmoothness, 0.2, 1.8);

    for (const boneSpec of rig.bones) {
      const liveBone = state.strokes.find((s) => s.id === boneSpec.id);
      if (!liveBone || liveBone.nodes.length < 2) continue;
      const livePts = liveStrokeToLocalPts(liveBone, cx, cy);
      const restPts = boneSpecToLocalPts(boneSpec);
      let bestU = 0;
      let bestDist = Infinity;
      let bestLive = evalBoneCurveFrame(livePts, 0);
      for (let s = 0; s <= 24; s++) {
        const u = s / 24;
        const lf = evalBoneCurveFrame(livePts, u);
        const d = Math.hypot(lx - lf.pos.x, ly - lf.pos.y);
        if (d < bestDist) {
          bestDist = d;
          bestU = u;
          bestLive = lf;
        }
      }
      const dOutside = Math.max(0, bestDist - bestLive.r);
      const rEff = Math.max(18, rig.baseFalloff * smooth + bestLive.r * 2.8);
      const weight = Math.pow(Math.max(0, 1 - dOutside / rEff), 2);
      if (weight > bestWeight) {
        bestWeight = weight;
        const rf = evalBoneCurveFrame(restPts, bestU);
        const rx = lx - bestLive.pos.x;
        const ry = ly - bestLive.pos.y;
        const dt = rx * bestLive.tx + ry * bestLive.ty;
        const dn = rx * bestLive.nx + ry * bestLive.ny;
        bestRestX = rf.pos.x + dt * rf.tx + dn * rf.nx;
        bestRestY = rf.pos.y + dt * rf.ty + dn * rf.ny;
      }
    }

    return {
      dx: lx + (bestRestX - lx) * bestWeight,
      dy: ly + (bestRestY - ly) * bestWeight,
      r: n.r,
      w: n.w,
    };
  });

  const isVerlet = stroke.stiffness < 0.4;
  if (isVerlet) {
    stroke.dynamic = true;
    stroke.nodes[0].pinned = true;
    resetStrokeRestLengths(stroke);
  } else {
    stroke.dynamic = false;
  }

  rig.restStrokes.push({
    id: stroke.id,
    featureKey: `skin:${stroke.id}`,
    baseOrder: stroke.createdOrder,
    secondaryVerlet: isVerlet,
    restNodes,
  });
  return true;
}

/**
 * Kernel 3 + 4: Time-Corrected Position Verlet + XPBD + Binary Tensor/WastFn Step.
 */
export function stepWorld(
  state: WorldState,
  rawDt: number,
  zoom: number,
  draggingLoopId?: string | null
): void {
  const dt = clamp(rawDt, 1 / 240, 1 / 30);
  const prevDt = clamp(state.prevDt || dt, 1 / 240, 1 / 30);
  const dtRatio = dt / prevDt;
  const accelDt = 0.5 * (dt + prevDt) * dt;
  state.time += dt;
  state.prevDt = dt;

  for (const eff of state.recentEffects) eff.age += dt;
  state.recentEffects = state.recentEffects.filter((e) => e.age < 1.2);

  // 0. Step v4.2 / RFC-004 2D Fiber-Bundle 3D/4D Manifold Atlases & Seed 9 Curve Skinning
  stepManifoldBundles(state, dt, draggingLoopId);
  stepCurveSkinningLoops(state);

  // 1. Update Binary Primitives (TensorBuffer + WastFn)
  for (const s of state.strokes) {
    if (s.tensor) {
      if (s.tensor.role === 'audio-pcm' && s.tensor.cursorU !== undefined) {
        const prevU = s.tensor.cursorU;
        s.tensor.cursorU = (s.tensor.cursorU + dt * (s.tensor.rate ?? 0.35)) % 1;
        const audioGuide = s.tensor.audioGuideStrokeId
          ? state.strokes.find((st) => st.id === s.tensor!.audioGuideStrokeId)
          : undefined;
        if (audioGuide && audioGuide.nodes.length >= 2) {
          const box = state.arrangement.loopBBoxes.get(s.id) ?? computeBBox(s.nodes);
          const cy = (box.minY + box.maxY) * 0.5;
          const barCount = s.tensor.samples?.length || 24;
          s.tensor.samples = Array.from({ length: barCount }, (_, idx) => {
            const u = idx / Math.max(1, barCount - 1);
            return evalAudioGuideEnvelope(s, audioGuide, u, cy).sampleAmp;
          });
          if (Math.floor(prevU * 4) !== Math.floor(s.tensor.cursorU * 4)) {
            const env = evalAudioGuideEnvelope(s, audioGuide, s.tensor.cursorU, cy);
            audioDsp.triggerTone(
              env.freq,
              0.14,
              s.tensor.waveform ?? 'triangle',
              env.gain
            );
          }
        } else if (s.tensor.cursorU < prevU) {
          audioDsp.triggerTone(
            s.tensor.baseFreq ?? 261.63,
            0.18,
            s.tensor.waveform ?? 'triangle',
            0.05
          );
        }
      } else if (s.tensor.role === 'video-vol' && s.tensor.videoSpec) {
        const v = s.tensor.videoSpec;
        v.phase = (v.phase + dt * v.fps) % v.frameCount;
      } else if (s.tensor.role === 'font-bytes' && s.tensor.fontShaper) {
        // Variable font axis wire modulation: attached sibling wire length tunes wght live
        for (const att of state.arrangement.attachments) {
          if (att.targetId === s.id && att.endIndex === 1) {
            const wire = state.strokes.find((w) => w.id === att.wireId);
            if (wire) {
              const l = arcLength(wire);
              s.tensor.fontShaper.wght = Math.round(clamp(200 + l * 6.5, 200, 900));
            }
          }
        }
      }
    }

    // Update cross-topology SDF morph alpha smoothly inside standalone morph-enabled loops
    if (s.morphAlpha !== undefined && !s.manifoldBundle) {
      s.morphAlpha = 0.5 + 0.5 * Math.sin(state.time * 1.4);
    }

    if (s.wastFn) {
      s.wastFn.pulseFlash = Math.max(0, s.wastFn.pulseFlash - dt * 2.5);
      const incomingValues: number[] = [];
      let bundleRef = s.manifoldBundle;
      for (const att of state.arrangement.attachments) {
        if (state.arrangement.forbiddenCrossWires.has(att.wireId)) continue;
        if (att.targetId === s.id && att.endIndex === 1) {
          const srcAtt = state.arrangement.attachments.find(
            (o) => o.wireId === att.wireId && o.endIndex === 0
          );
          if (srcAtt) {
            const srcStroke = state.strokes.find((st) => st.id === srcAtt.targetId);
            if (srcStroke) {
              if (!bundleRef && srcStroke.manifoldBundle) bundleRef = srcStroke.manifoldBundle;
              incomingValues.push(
                srcStroke.wastFn ? srcStroke.wastFn.lastValue : strokeMomentum(srcStroke)
              );
            }
          }
        }
      }

      // Check Membrane Portal Pin incoming relay
      for (const pin of state.arrangement.portalPins) {
        const outerToChip = pin.outerWireIds.some((wid) =>
          state.arrangement.attachments.some(
            (a) => a.wireId === wid && a.endIndex === 1 && a.targetId === s.id
          )
        );
        if (outerToChip) {
          for (const inWid of pin.innerWireIds) {
            const inStart = state.arrangement.attachments.find(
              (a) => a.wireId === inWid && a.endIndex === 0
            );
            const inStroke = inStart
              ? state.strokes.find((st) => st.id === inStart.targetId)
              : null;
            if (inStroke) {
              incomingValues.push(
                inStroke.wastFn ? inStroke.wastFn.lastValue : strokeMomentum(inStroke)
              );
            }
          }
        }
      }

      let siblingSpeed = 0;
      const parent = state.arrangement.directParent.get(s.id);
      if (parent) {
        const pLoop = state.strokes.find((st) => st.id === parent);
        if (!bundleRef && pLoop?.manifoldBundle) bundleRef = pLoop.manifoldBundle;
        for (const cid of state.arrangement.childrenOf.get(parent) || []) {
          if (cid !== s.id) {
            const child = state.strokes.find((st) => st.id === cid);
            if (child) siblingSpeed = Math.max(siblingSpeed, strokeMomentum(child));
          }
        }
      }

      const res = evaluateWast(s.wastFn.source, {
        t: state.time,
        len: arcLength(s),
        speed: incomingValues[0] ?? siblingSpeed,
        in0: incomingValues[0] ?? siblingSpeed,
        in1: incomingValues[1] ?? 0,
        in2: incomingValues[2] ?? 0,
        yaw: bundleRef?.yaw ?? 0,
        pitch: bundleRef?.pitch ?? 0,
        yaw2: bundleRef?.yaw2 ?? 0,
        pitch2: bundleRef?.pitch2 ?? 0,
        w: bundleRef?.wPhase ?? 0,
        fov: bundleRef?.fovPersp ?? 0.38,
        q0: bundleRef?.actionChannels?.[0]?.value ?? 0,
        q1: bundleRef?.actionChannels?.[1]?.value ?? 0,
        q2: bundleRef?.actionChannels?.[2]?.value ?? 0,
      });
      s.wastFn.lastValue = res.value;
      s.wastFn.lastError = res.error;
      if (res.effects.length > 0) {
        s.wastFn.pulseFlash = 1;
        for (const eff of res.effects) {
          routeEffectDelta(eff, s, state);
        }
      }
    }
  }

  // 2. Time-Corrected Position Verlet (v4.3 formula with per-node streamline force sampling)
  for (const s of state.strokes) {
    if (!s.dynamic) continue;
    for (const n of s.nodes) {
      if (n.pinned) {
        n.prevX = n.x;
        n.prevY = n.y;
        continue;
      }
      const { gx, gy, damping } = getEnvForStroke(s, state, n);
      const vx = (n.x - n.prevX) * dtRatio * (1 - damping);
      const vy = (n.y - n.prevY) * dtRatio * (1 - damping);
      n.prevX = n.x;
      n.prevY = n.y;
      n.x = n.x + vx + gx * accelDt;
      n.y = n.y + vy + gy * accelDt;
    }
  }

  // 3. XPBD Distance + Containment + Attachment Pin Constraints
  for (let iter = 0; iter < 4; iter++) {
    for (const s of state.strokes) {
      if (!s.dynamic || s.nodes.length < 2) continue;
      const keff = state.arrangement.effectiveStiffness.get(s.id) ?? s.stiffness;
      const compliance = 0.28 + keff * 0.68;
      const restLens = getRestLengths(s);
      for (let i = 0; i < s.nodes.length - 1; i++) {
        const a = s.nodes[i];
        const b = s.nodes[i + 1];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d < 1e-4) continue;
        const targetLen = restLens[i] ?? d;
        const diff = ((d - targetLen) / d) * compliance * 0.5;
        if (!a.pinned && !b.pinned) {
          a.x += dx * diff * 0.5;
          a.y += dy * diff * 0.5;
          b.x -= dx * diff * 0.5;
          b.y -= dy * diff * 0.5;
        } else if (a.pinned && !b.pinned) {
          b.x -= dx * diff;
          b.y -= dy * diff;
        } else if (!a.pinned && b.pinned) {
          a.x += dx * diff;
          a.y += dy * diff;
        }
      }

      const parentId = state.arrangement.directParent.get(s.id);
      if (parentId) {
        const pBox = state.arrangement.loopBBoxes.get(parentId);
        if (pBox) {
          const pad = 18;
          for (const n of s.nodes) {
            if (n.pinned) continue;
            if (n.x < pBox.minX + pad) n.x = pBox.minX + pad;
            if (n.x > pBox.maxX - pad) n.x = pBox.maxX - pad;
            if (n.y < pBox.minY + pad) n.y = pBox.minY + pad;
            if (n.y > pBox.maxY - pad) n.y = pBox.maxY - pad;
          }
        }
      }
    }

    for (const att of state.arrangement.attachments) {
      const wire = state.strokes.find((s) => s.id === att.wireId);
      const target = state.strokes.find((s) => s.id === att.targetId);
      if (!wire || !target || wire.nodes.length < 2) continue;
      const endNode = att.endIndex === 0 ? wire.nodes[0] : wire.nodes[wire.nodes.length - 1];
      const anchor = evalSplinePoint(target, att.targetU);
      endNode.x = anchor.pos.x;
      endNode.y = anchor.pos.y;
      endNode.prevX = anchor.pos.x;
      endNode.prevY = anchor.pos.y;
    }
  }

  // Re-sync Seed 9 Curve Skinning G_0 strokes & Verlet root pin after XPBD bone constraints settle
  stepCurveSkinningLoops(state);

  state.arrangement = computeArrangement(state.strokes, zoom);
}
