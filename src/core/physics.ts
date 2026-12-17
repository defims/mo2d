// SPDX-License-Identifier: MIT OR Apache-2.0
import { audioDsp } from './audio.ts';
import {
  arcLength,
  clamp,
  computeArrangement,
  evalSplinePoint,
} from './geometry.ts';
import type {
  EffectDelta,
  EffectHandlerKind,
  Stroke,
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

function getEnvForStroke(
  stroke: Stroke,
  state: WorldState
): { gx: number; gy: number; damping: number } {
  const parents = state.arrangement.containedBy.get(stroke.id) || [];
  for (const pid of parents) {
    const p = state.strokes.find((s) => s.id === pid);
    if (!p?.handler) continue;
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
 * RFC-004 / v4.2: Evaluates 2D Fiber-Bundle unfolding M^(2+D) ~= B^D x_g A(S_0).
 * Supports SphericalCompassLoop (SO(3) 4-pole RBF + ellipsoidal normal + ZOrderDelta),
 * CyclicOrbitLoop (S^1 360° Hermite SDF relay), Manifold4DRig (3D x w tensor product),
 * and Rotor4D.wast dual-compass Clifford Tesseract eversion (SO(4)) with zero 3D meshes.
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
      } else {
        bundle.yaw = Math.sin(state.time * 0.75) * 0.78;
        bundle.pitch = Math.cos(state.time * 0.52) * 0.34;
        if (bundle.dim === 4) {
          bundle.wPhase = (bundle.wPhase + dt * 0.16) % 1;
        }
      }
      bundle.cursorPos.x = bundle.yaw;
      bundle.cursorPos.y = bundle.pitch;
      bundle.cursorPrev.x = bundle.yaw;
      bundle.cursorPrev.y = bundle.pitch;
    } else if (draggingLoopId !== loop.id) {
      stepCompassVerletCursor(bundle, dt);
    }

    const cx = (box.minX + box.maxX) * 0.5;
    const cy = (box.minY + box.maxY) * 0.5 - (bundle.mode === 'rotor-4d-tesseract' ? 18 : 14);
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

    const projectedDepths: Array<{ stroke: Stroke; z: number; baseOrder: number }> = [];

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

      if (s.nodes.length !== snap.restNodes.length) continue;

      let zSum = 0;
      for (let i = 0; i < s.nodes.length; i++) {
        const rn = snap.restNodes[i];
        const tx = rn.dx / R;
        const ty = rn.dy / R;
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

        if (snap.poleDeltas) {
          // Exact RFC-004 §3.2 4-Pole RBF interpolation (w_x, w_y) + perspective bulge
          const evalPoleDelta = (poles: NonNullable<typeof snap.poleDeltas>): { dx: number; dy: number } => {
            let pdx = 0;
            let pdy = 0;
            if (weights.wx >= 0) {
              const rPole = poles.right[i];
              if (rPole) {
                pdx += weights.wx * rPole.dx;
                pdy += weights.wx * rPole.dy;
              }
            } else {
              const lPole = poles.left?.[i];
              const rPole = poles.right[i];
              if (lPole) {
                pdx += Math.abs(weights.wx) * lPole.dx;
                pdy += Math.abs(weights.wx) * lPole.dy;
              } else if (rPole) {
                // Mirror symmetry M_x(Delta_R)
                pdx += Math.abs(weights.wx) * -rPole.dx;
                pdy += Math.abs(weights.wx) * rPole.dy;
              }
            }
            if (weights.wy >= 0) {
              const dPole = poles.down[i];
              if (dPole) {
                pdx += weights.wy * dPole.dx;
                pdy += weights.wy * dPole.dy;
              }
            } else {
              const uPole = poles.up[i];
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

          // Perspective normal bulge compensation: z_tilde * eta_persp * (R*n - n)_xy
          const perspX = Math.max(0, tz) * etaPersp * R * (nx1 - tx) * 0.42;
          const perspY = Math.max(0, tz) * etaPersp * R * (ny2 - ty) * 0.42;
          warpX = rn.dx + dxPole + perspX;
          warpY = rn.dy + dyPole + perspY;
        } else {
          // CyclicOrbitLoop / Geodesic SO(3) fallback
          const baseZ = snap.depthZ * R;
          const x1 = rn.dx * cosT + baseZ * sinT;
          const z1 = -rn.dx * sinT + baseZ * cosT;
          const y2 = rn.dy * cosP - z1 * sinP;
          const sigma = Math.max(24, R * 0.95);
          const r2 = rn.dx * rn.dx + rn.dy * rn.dy;
          const rbfWeight = Math.exp(-r2 / (2 * sigma * sigma));
          warpX = x1 + Math.sin(theta) * rbfWeight * 6 * (0.4 + etaPersp);
          warpY = y2 + Math.sin(phi) * rbfWeight * 4 * (0.4 + etaPersp);
          if (bundle.dim === 4 && bundle.mode === 'manifold-4d') {
            const spin = Math.sin(psi + rn.dy * 0.03) * 10 * rbfWeight;
            const radial = 1 + 0.12 * Math.cos(psi) * rbfWeight;
            warpX = warpX * radial + spin * 0.45;
            warpY = warpY * radial - Math.cos(psi + rn.dx * 0.025) * 5 * rbfWeight;
          }
        }

        const nx = cx + warpX;
        const ny = cy + warpY;
        s.nodes[i].x = nx;
        s.nodes[i].y = ny;
        s.nodes[i].prevX = nx;
        s.nodes[i].prevY = ny;

        // Visibility & CyclicOrbit Hermite cross-topology alpha modulation
        if (bundle.mode === 'cyclic-orbit') {
          if (snap.viewRole === 'feature') {
            s.nodes[i].r = rn.r * clamp(1 - cyclicAlpha, 0, 1);
          } else if (snap.viewRole === 'back-crest') {
            s.nodes[i].r = rn.r * clamp(cyclicAlpha, 0, 1);
          } else {
            s.nodes[i].r = rn.r;
          }
        } else if (snap.viewRole === 'feature') {
          const vis = clamp((nz2 * R + 16) / 20, 0, 1);
          s.nodes[i].r = rn.r * vis;
        } else if (snap.viewRole === 'back-crest') {
          const vis = clamp((nz2 * R + 10) / 16, 0, 1);
          s.nodes[i].r = rn.r * vis;
        } else {
          s.nodes[i].r = rn.r;
        }
        zSum += nz2;
      }

      // RFC-004 §4 Pseudo-depth Z(l_k | theta, phi) for dynamic ZOrderDelta swap
      const avgZ = zSum / Math.max(1, s.nodes.length);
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

  // 0. Step v4.2 / RFC-004 2D Fiber-Bundle 3D/4D Manifold Atlases
  stepManifoldBundles(state, dt, draggingLoopId);

  // 1. Update Binary Primitives (TensorBuffer + WastFn)
  for (const s of state.strokes) {
    if (s.tensor) {
      if (s.tensor.role === 'audio-pcm' && s.tensor.cursorU !== undefined) {
        const prevU = s.tensor.cursorU;
        s.tensor.cursorU = (s.tensor.cursorU + dt * (s.tensor.rate ?? 0.35)) % 1;
        if (s.tensor.cursorU < prevU) {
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

  // 2. Time-Corrected Position Verlet (v4.1 formula)
  for (const s of state.strokes) {
    if (!s.dynamic) continue;
    const { gx, gy, damping } = getEnvForStroke(s, state);
    for (const n of s.nodes) {
      if (n.pinned) {
        n.prevX = n.x;
        n.prevY = n.y;
        continue;
      }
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

  state.arrangement = computeArrangement(state.strokes, zoom);
}
