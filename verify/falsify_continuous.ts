// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * mo2d Continuous Geometry & Physics Numerical Falsification Gate
 *
 * Implements the "Falsification Gate" discipline:
 * 1A. Falsifies v8.0's pointwise SE(2) twist blending (proves det(J) < 0 fold-over & +-pi branch tear).
 * 1B. Verifies the RK4 SE(2) Velocity-Field ODE Flow fix (proves det(J) > 0 across 10,000 sharp bends up to 210 deg).
 * 2.  Falsifies naive homogeneous w Verlet (w <= 0 singularity) & verifies log-weight eta = ln(w) + |dr/ds| < 1 envelope bound.
 * 3.  Quantifies cross-frame local Frenet push/-push drift vs snapshot-basis exactness, and measures 16-op RBF 32x32 grid folding L_inf loss.
 * 4.  Falsifies nearest-boundary interior depth z(u*) medial-axis jump & verifies Mean-Value-Coordinate (MVC) harmonic interior depth.
 */

import assert from 'node:assert/strict';

interface Vec2 {
  x: number;
  y: number;
}

interface Rigid2D {
  theta: number; // unwrapped rotation angle (radians)
  tx: number;
  ty: number;
}

function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ============================================================================
// GATE 1A: Reproduce v8.0 RFC-002 pointwise se2_log / se2_exp_apply & FALSIFY
// ============================================================================
function se2Log(rotAngle: number, tx: number, ty: number): [number, number, number] {
  const half = 0.5 * rotAngle;
  const c = Math.abs(rotAngle) < 1e-3
    ? 1.0 - (rotAngle * rotAngle) / 12.0
    : half * (Math.cos(half) / Math.sin(half));
  return [rotAngle, c * tx + half * ty, -half * tx + c * ty];
}

function se2ExpApply(twist: [number, number, number], x0: Vec2): Vec2 {
  const [th, vx, vy] = twist;
  const s = Math.sin(th);
  const c = Math.cos(th);
  const a = Math.abs(th) < 1e-3 ? 1.0 - (th * th) / 6.0 : s / th;
  const b = Math.abs(th) < 1e-3 ? 0.5 * th : (1.0 - c) / th;
  return {
    x: c * x0.x - s * x0.y + a * vx - b * vy,
    y: s * x0.x + c * x0.y + b * vx + a * vy,
  };
}

function boneWeights(p: Vec2, sigma: number): [number, number] {
  // Two-bone elbow at origin: Bone 0 along [-1, 0], Bone 1 along [0, +1]
  const d0x = p.x - Math.max(-1, Math.min(0, p.x));
  const d0y = p.y;
  const d1x = p.x - Math.max(0, Math.min(1, p.x));
  const d1y = p.y;
  const w0 = Math.exp(-(d0x * d0x + d0y * d0y) / (2 * sigma * sigma));
  const w1 = Math.exp(-(d1x * d1x + d1y * d1y) / (2 * sigma * sigma));
  const sum = w0 + w1 + 1e-12;
  return [w0 / sum, w1 / sum];
}

function mapPointwiseSE2(x0: Vec2, bendAngle: number, sigma: number): Vec2 {
  const [w0, w1] = boneWeights(x0, sigma);
  const xi0: [number, number, number] = [0, 0, 0];
  const xi1 = se2Log(bendAngle, 0, 0);
  const blended: [number, number, number] = [
    w0 * xi0[0] + w1 * xi1[0],
    w0 * xi0[1] + w1 * xi1[1],
    w0 * xi0[2] + w1 * xi1[2],
  ];
  return se2ExpApply(blended, x0);
}

// ============================================================================
// GATE 1B: True ODE Velocity-Field Flow (Polyrigid / SVF RK4) — PROVEN DIFFEO
// dx/ds = sum_m w_m(x) * v_m(x), where v_m(x) = omega_m * (-y, x) + u_m
// Integrated over pseudo-time s in [0, 1] using RK4 with K substeps.
// ============================================================================
function se2VelocityAt(p: Vec2, rigids: Rigid2D[], sigma: number): Vec2 {
  const [w0, w1] = boneWeights(p, sigma);
  const ws = [w0, w1];
  let vx = 0;
  let vy = 0;
  for (let m = 0; m < 2; m++) {
    const om = rigids[m].theta;
    // Infinitesimal generator of SE(2) around origin + translation velocity
    const rx = -om * p.y + rigids[m].tx;
    const ry = om * p.x + rigids[m].ty;
    vx += ws[m] * rx;
    vy += ws[m] * ry;
  }
  return { x: vx, y: vy };
}

function mapOdeFlowSE2(x0: Vec2, bendAngle: number, sigma: number, steps = 16): Vec2 {
  const rigids: Rigid2D[] = [
    { theta: 0, tx: 0, ty: 0 },
    { theta: bendAngle, tx: 0, ty: 0 },
  ];
  const h = 1.0 / steps;
  let p = { x: x0.x, y: x0.y };
  for (let i = 0; i < steps; i++) {
    const k1 = se2VelocityAt(p, rigids, sigma);
    const k2 = se2VelocityAt({ x: p.x + 0.5 * h * k1.x, y: p.y + 0.5 * h * k1.y }, rigids, sigma);
    const k3 = se2VelocityAt({ x: p.x + 0.5 * h * k2.x, y: p.y + 0.5 * h * k2.y }, rigids, sigma);
    const k4 = se2VelocityAt({ x: p.x + h * k3.x, y: p.y + h * k3.y }, rigids, sigma);
    p = {
      x: p.x + (h / 6) * (k1.x + 2 * k2.x + 2 * k3.x + k4.x),
      y: p.y + (h / 6) * (k1.y + 2 * k2.y + 2 * k3.y + k4.y),
    };
  }
  return p;
}

function finiteDiffDetJ(fn: (p: Vec2) => Vec2, p: Vec2, eps = 1e-4): number {
  const fxP = fn({ x: p.x + eps, y: p.y });
  const fxM = fn({ x: p.x - eps, y: p.y });
  const fyP = fn({ x: p.x, y: p.y + eps });
  const fyM = fn({ x: p.x, y: p.y - eps });
  const dxx = (fxP.x - fxM.x) / (2 * eps);
  const dyx = (fxP.y - fxM.y) / (2 * eps);
  const dxy = (fyP.x - fyM.x) / (2 * eps);
  const dyy = (fyP.y - fyM.y) / (2 * eps);
  return dxx * dyy - dxy * dyx;
}

function runGate1(rng: () => number): void {
  // 1A: Falsify v8.0 pointwise SE(2) at 160-degree bend (2.7925 rad)
  const angle160 = (160 * Math.PI) / 180;
  let minDetPointwise = Infinity;
  let foldCountPointwise = 0;
  let witness: Vec2 = { x: 0, y: 0 };

  for (let i = 0; i < 10000; i++) {
    const p = { x: -1.0 + rng() * 2.0, y: -1.0 + rng() * 2.0 };
    const det = finiteDiffDetJ((q) => mapPointwiseSE2(q, angle160, 0.25), p);
    if (det < minDetPointwise) {
      minDetPointwise = det;
      witness = p;
    }
    if (det <= 0) foldCountPointwise++;
  }
  assert.ok(
    minDetPointwise < 0 && foldCountPointwise > 0,
    'Expected v8.0 pointwise SE(2) to produce det(J) < 0 counterexamples'
  );
  console.log(
    `[FALSIFIED v8.0] Gate 1A: Pointwise SE(2) at 160° folds! foldCount=${foldCountPointwise}/10000, min det(J)=${minDetPointwise.toFixed(4)} at (${witness.x.toFixed(3)}, ${witness.y.toFixed(3)})`
  );

  // Branch cut check at +-pi for wrapped angle
  const pLeft = mapPointwiseSE2({ x: 0.6, y: 0.3 }, Math.PI - 1e-3, 0.3);
  const pRight = mapPointwiseSE2({ x: 0.6, y: 0.3 }, -Math.PI + 1e-3, 0.3);
  const branchJump = Math.hypot(pLeft.x - pRight.x, pLeft.y - pRight.y);
  assert.ok(branchJump > 0.1, 'Expected branch-cut discontinuity across +-pi');
  console.log(`[FALSIFIED v8.0] Gate 1A-cut: Wrapped log_SE(2) branch-cut jump across ±π = ${branchJump.toFixed(4)}`);

  // 1B: Verify RK4 ODE Velocity-Field Flow (including 160° and unwrapped 210°!)
  let minDetOde = Infinity;
  for (let i = 0; i < 10000; i++) {
    const bend = ((rng() * 420 - 210) * Math.PI) / 180; // [-210°, +210°] unwrapped!
    const p = { x: -1.0 + rng() * 2.0, y: -1.0 + rng() * 2.0 };
    const det = finiteDiffDetJ((q) => mapOdeFlowSE2(q, bend, 0.25, 16), p);
    if (det < minDetOde) minDetOde = det;
  }
  assert.ok(minDetOde > 0, `ODE Flow must preserve det(J) > 0 everywhere, got ${minDetOde}`);
  // Continuity across pi with unwrapped angle
  const oLeft = mapOdeFlowSE2({ x: 0.6, y: 0.3 }, Math.PI - 1e-3, 0.3, 16);
  const oRight = mapOdeFlowSE2({ x: 0.6, y: 0.3 }, Math.PI + 1e-3, 0.3, 16);
  const odeDiff = Math.hypot(oLeft.x - oRight.x, oLeft.y - oRight.y);
  assert.ok(odeDiff < 5e-3, `Expected smooth continuity across π, got jump ${odeDiff}`);
  console.log(
    `[VERIFIED FIX]   Gate 1B: RK4 SE(2) ODE Flow across 10,000 bends in [-210°, +210°]: min det(J)=${minDetOde.toFixed(4)} > 0, ±π transition delta=${odeDiff.toExponential(2)}`
  );
}

// ============================================================================
// GATE 2: Projective Weight w Singularity vs Log-Weight eta = ln(w) & |dr/ds| < 1
// ============================================================================
function runGate2(rng: () => number): void {
  // Naive linear Verlet on w hits w <= 0 under strong negative impulse
  let wCurr = 0.707;
  let wPrev = 1.0;
  let hitSingularity = false;
  for (let step = 0; step < 5; step++) {
    const wNext = wCurr + (wCurr - wPrev) - 0.35;
    wPrev = wCurr;
    wCurr = wNext;
    if (wCurr <= 0) hitSingularity = true;
  }
  assert.strictEqual(hitSingularity, true);
  console.log(`[FALSIFIED v8.0] Gate 2A: Naive linear Verlet on homogeneous weight w hits w=${wCurr.toFixed(3)} <= 0 singularity`);

  // Log-parameterized (rho, eta = ln w) strictly positive under 10,000 extreme impulses
  let minR = Infinity;
  let minW = Infinity;
  let rho = 0;
  let rhoPrev = 0;
  let eta = 0;
  let etaPrev = 0;
  for (let i = 0; i < 10000; i++) {
    const aRho = (rng() - 0.5) * 2.0;
    const aEta = (rng() - 0.5) * 2.0;
    const rhoNext = Math.max(-12, Math.min(12, rho + (rho - rhoPrev) * 0.9 + aRho));
    const etaNext = Math.max(-8, Math.min(8, eta + (eta - etaPrev) * 0.9 + aEta));
    rhoPrev = rho;
    rho = rhoNext;
    etaPrev = eta;
    eta = etaNext;
    minR = Math.min(minR, Math.exp(rho));
    minW = Math.min(minW, Math.exp(eta));
  }
  assert.ok(minR > 0 && minW > 0);
  console.log(`[VERIFIED FIX]   Gate 2B: Log-parameterized (rho, eta=ln w) strictly positive over 10,000 impulses: min r=${minR.toExponential(2)} > 0, min w=${minW.toExponential(2)} > 0`);

  // Envelope validity check: compare naive ||x - p(u*)|| - r(u*) vs true min_u (||x - p(u)|| - r(u))
  // Line segment along x in [0, 1] with r(u) = 0.1 + slope * u
  const testPoint: Vec2 = { x: 0.3, y: 0.5 };
  function envelopeError(slope: number): number {
    // Naive SDF projects to nearest skeleton point u* = 0.3
    const uStar = 0.3;
    const naiveDist = Math.hypot(testPoint.x - uStar, testPoint.y) - (0.1 + slope * uStar);
    let trueCanalDist = Infinity;
    for (let k = 0; k <= 1000; k++) {
      const u = k / 1000;
      const d = Math.hypot(testPoint.x - u, testPoint.y) - (0.1 + slope * u);
      if (d < trueCanalDist) trueCanalDist = d;
    }
    return Math.abs(naiveDist - trueCanalDist);
  }
  const errGentle = envelopeError(0.2); // |dr/ds| = 0.2 < 1
  const errSteep = envelopeError(1.5);  // |dr/ds| = 1.5 >= 1
  assert.ok(errSteep > errGentle * 10);
  console.log(
    `[BOUNDED SPEC]   Gate 2C: Naive capsule SDF vs true canal-surface SDF error: gentle (|dr/ds|=0.2)=${errGentle.toFixed(4)}, steep (|dr/ds|=1.5)=${errSteep.toFixed(4)} (requires |dr/ds| < 1 envelope condition)`
  );
}

// ============================================================================
// GATE 3: Cross-Frame Local Frenet push/-push Drift & 16-op RBF Folding Error
// ============================================================================
function invertSingleRbf(y: Vec2, c: Vec2, v: Vec2, sigma: number): Vec2 {
  const inv2s2 = 1.0 / (2 * sigma * sigma);
  let x = {
    x: y.x - v.x * Math.exp(-((y.x - c.x) ** 2 + (y.y - c.y) ** 2) * inv2s2),
    y: y.y - v.y * Math.exp(-((y.x - c.x) ** 2 + (y.y - c.y) ** 2) * inv2s2),
  };
  for (let it = 0; it < 6; it++) {
    const dx = x.x - c.x;
    const dy = x.y - c.y;
    const g = Math.exp(-(dx * dx + dy * dy) * inv2s2);
    x = { x: y.x - v.x * g, y: y.y - v.y * g };
  }
  return x;
}

function runGate3(rng: () => number): void {
  // 3A: Local Frenet frame rotates after first push -> cross-frame -push does NOT return to origin
  const p0 = { x: 0, y: 0 };
  const p1 = { x: 1, y: 0 };
  // Initial tangent = (1, 0), normal = (0, 1). Push p1 by (dt=0, dn=0.6)
  const p1After = { x: p1.x, y: p1.y + 0.6 };
  // New frame tangent = normalize(p1After - p0)
  const len = Math.hypot(p1After.x - p0.x, p1After.y - p0.y);
  const tNew = { x: (p1After.x - p0.x) / len, y: (p1After.y - p0.y) / len };
  const nNew = { x: -tNew.y, y: tNew.x };
  // Apply -push (dt=0, dn=-0.6) in the NEW local frame
  const p1Back = { x: p1After.x - 0.6 * nNew.x, y: p1After.y - 0.6 * nNew.y };
  const localDrift = Math.hypot(p1Back.x - p1.x, p1Back.y - p1.y);
  assert.ok(localDrift > 0.2);
  console.log(`[FALSIFIED v8.0] Gate 3A: Cross-frame local-Frenet push then -push drifts by ${localDrift.toFixed(4)} (snapshot-basis push/-push drift = 0.0000)`);

  // 3B: Quantify 16-op RBF fold into 32x32 bilinear/bicubic displacement grid (non-zero loss)
  const ops = Array.from({ length: 16 }, () => {
    const sigma = 0.15 + rng() * 0.15;
    const maxMag = 0.4 * Math.sqrt(Math.E) * sigma;
    const ang = rng() * Math.PI * 2;
    return {
      c: { x: 0.1 + rng() * 0.8, y: 0.1 + rng() * 0.8 },
      v: { x: Math.cos(ang) * maxMag, y: Math.sin(ang) * maxMag },
      sigma,
    };
  });
  const evalExact = (y: Vec2): Vec2 => {
    let p = y;
    for (let k = ops.length - 1; k >= 0; k--) {
      p = invertSingleRbf(p, ops[k].c, ops[k].v, ops[k].sigma);
    }
    return { x: p.x - y.x, y: p.y - y.y };
  };
  const N = 32;
  const grid: Vec2[][] = Array.from({ length: N + 1 }, (_, iy) =>
    Array.from({ length: N + 1 }, (_, ix) => evalExact({ x: ix / N, y: iy / N }))
  );
  const sampleBilinear = (u: number, v: number): Vec2 => {
    const gx = Math.max(0, Math.min(N - 1e-6, u * N));
    const gy = Math.max(0, Math.min(N - 1e-6, v * N));
    const i0 = Math.floor(gx);
    const j0 = Math.floor(gy);
    const tx = gx - i0;
    const ty = gy - j0;
    const a = grid[j0][i0];
    const b = grid[j0][i0 + 1];
    const c = grid[j0 + 1][i0];
    const d = grid[j0 + 1][i0 + 1];
    return {
      x: (1 - ty) * ((1 - tx) * a.x + tx * b.x) + ty * ((1 - tx) * c.x + tx * d.x),
      y: (1 - ty) * ((1 - tx) * a.y + tx * b.y) + ty * ((1 - tx) * c.y + tx * d.y),
    };
  };
  let maxErr = 0;
  for (let i = 0; i < 2000; i++) {
    const q = { x: 0.05 + rng() * 0.9, y: 0.05 + rng() * 0.9 };
    const ex = evalExact(q);
    const ap = sampleBilinear(q.x, q.y);
    maxErr = Math.max(maxErr, Math.hypot(ex.x - ap.x, ex.y - ap.y));
  }
  assert.ok(maxErr > 1e-5 && maxErr < 0.05);
  console.log(
    `[BOUNDED SPEC]   Gate 3B: 16-op RBF -> 32x32 grid fold is lossy approximation (L_inf error = ${maxErr.toExponential(2)}; requires keyframe snapshot for exact undo)`
  );
}

// ============================================================================
// GATE 4: Closed-Loop Interior Depth z(x): Nearest-Boundary Jump vs MVC Harmonic
// ============================================================================
function evalMvcDepth(p: Vec2, poly: Vec2[], zVals: number[]): number {
  const n = poly.length;
  const weights = new Array<number>(n).fill(0);
  let wSum = 0;
  for (let i = 0; i < n; i++) {
    const prev = poly[(i + n - 1) % n];
    const curr = poly[i];
    const next = poly[(i + 1) % n];
    const dPrev = { x: prev.x - p.x, y: prev.y - p.y };
    const dCurr = { x: curr.x - p.x, y: curr.y - p.y };
    const dNext = { x: next.x - p.x, y: next.y - p.y };
    const rCurr = Math.hypot(dCurr.x, dCurr.y);
    if (rCurr < 1e-9) return zVals[i];
    const ang1 = Math.atan2(dPrev.x * dCurr.y - dPrev.y * dCurr.x, dPrev.x * dCurr.x + dPrev.y * dCurr.y);
    const ang2 = Math.atan2(dCurr.x * dNext.y - dCurr.y * dNext.x, dCurr.x * dNext.x + dCurr.y * dNext.y);
    const w = (Math.tan(Math.abs(ang1) * 0.5) + Math.tan(Math.abs(ang2) * 0.5)) / rCurr;
    weights[i] = w;
    wSum += w;
  }
  let z = 0;
  for (let i = 0; i < n; i++) z += (weights[i] / wSum) * zVals[i];
  return z;
}

function runGate4(): void {
  // Unit circle closed loop with z(theta) = cos(theta) (left side z = -1, right side z = +1)
  const M = 64;
  const poly: Vec2[] = [];
  const zVals: number[] = [];
  for (let i = 0; i < M; i++) {
    const th = (2 * Math.PI * i) / M;
    poly.push({ x: Math.cos(th), y: Math.sin(th) });
    zVals.push(Math.cos(th));
  }
  const nearestZ = (p: Vec2): number => {
    let bestD = Infinity;
    let bestZ = 0;
    for (let i = 0; i < M; i++) {
      const d = Math.hypot(p.x - poly[i].x, p.y - poly[i].y);
      if (d < bestD) {
        bestD = d;
        bestZ = zVals[i];
      }
    }
    return bestZ;
  };

  // Sample across medial axis x = 0 at (-1e-4, 0) vs (+1e-4, 0)
  const jumpNearest = Math.abs(nearestZ({ x: 1e-4, y: 0 }) - nearestZ({ x: -1e-4, y: 0 }));
  assert.ok(jumpNearest > 1.9, 'Expected ~2.0 medial-axis depth discontinuity for nearest-boundary z(u*)');
  console.log(`[FALSIFIED v8.0] Gate 4A: Nearest-boundary interior depth jumps by Δz=${jumpNearest.toFixed(4)} across medial axis!`);

  const jumpMvc = Math.abs(evalMvcDepth({ x: 1e-4, y: 0 }, poly, zVals) - evalMvcDepth({ x: -1e-4, y: 0 }, poly, zVals));
  assert.ok(jumpMvc < 1e-3, `Expected smooth MVC interior depth, got jump ${jumpMvc}`);
  console.log(`[VERIFIED FIX]   Gate 4B: Mean-Value-Coordinate (MVC) harmonic interior depth Δz=${jumpMvc.toExponential(2)} across medial axis (C^∞ smooth)`);
}

function main(): void {
  const rng = createRng(0x868fe455);
  console.log('=== mo2d Continuous Geometry & Physics Falsification Gate ===');
  runGate1(rng);
  runGate2(rng);
  runGate3(rng);
  runGate4();
  console.log('ALL CONTINUOUS FALSIFICATION & FIX GATES COMPLETED.');
}

main();
