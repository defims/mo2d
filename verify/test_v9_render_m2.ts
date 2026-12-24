// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * Milestone M2 Acceptance & CPU/GPU-f32 Parity Gate — mo2d v9.0 Diffusion Curve & RK4 SE(2) SVF Renderer.
 *
 * Mirrors `engine/tests/gate_v9_render_m2.rs` and `docs/specs/02-diffusion-render-and-warp-gpu.md`:
 * 1. Stage 1: 16-step RK4 SE(2) SVF ODE flow (180° bend diffeomorphism det(J) > 0, exact inverse),
 *    acyclic WarpDAG topological evaluation, and disclosed 32×32 displacement cache (>16 handles).
 * 2. Stage 2: Rational quadratic Bézier (`PosWeight > 0`) & canal-surface `|dr/ds| >= 1` clamp,
 *    zero-gap shared-edge `Face` fills (0.0% background bleed), single-pass gradient strokes,
 *    bilateral MVC Diffusion Curves, inverse-warped `MatterTexture`, and 16×16 tile-culling parity.
 * 3. Stage 3: `SceneTree` orthogonal `clipFace`, exact RFC-002 §5 linear premultiplied 4-state
 *    `BlendMode`, clean-room 64×32 incremental damage rendering (0% idle work, byte-identical),
 *    WGSL shader/packing audit, and CPU-f64 vs GPU-f32 packed-buffer pixel parity (`>= 99.5%` <= 2 LSB).
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  blendPremul,
  createBilateralColor,
  createEmptyWorldV9,
  createPosWeight,
  createRenderOptsV9,
  createSvfHandle,
  createVertex,
  DamageRenderer64x32,
  DEPRECATED_V8_WGSL_TOKENS,
  evalEdgeCapsuleSdf,
  evalMvcDiffusionColor,
  evalRationalBezier,
  evaluateComplex,
  evaluateWarpDag,
  getPixelV9,
  GPU_STRUCT_BYTE_SIZES,
  imagesEqualV9,
  packWorldForGpuV9,
  parityReportV9,
  premulRgba,
  renderWorldCpu,
  renderWorldGpuSimF32,
  se2OdeFlowRk4,
  simulateTileBin16x16F32,
  simulateWarpRk4F32,
  syncEpochsFromComplex,
  V9_DIFFUSION_FRAGMENT_WGSL,
  V9_WARP_TILE_COMPUTE_WGSL,
  WarpGridCache32,
  worldStep,
  type BilateralColor,
  type BitmapTextureV9,
  type CurveEdge,
  type Face,
  type RgbaF64,
  type SvfField,
  type Vertex,
  type WorldStateV9,
} from '../packages/mo2d-ts/src/index.ts';

function solidBilateral(c: RgbaF64, softness = 2.0): BilateralColor {
  return createBilateralColor(c, c, softness);
}

function mkEdge(
  id: number,
  vStart: number,
  vEnd: number,
  ctrlX: number,
  ctrlY: number,
  ctrlRho: number,
  w: number,
  colorStart: BilateralColor,
  colorEnd: BilateralColor,
): CurveEdge {
  return {
    id,
    vStart,
    vEnd,
    ctrlX,
    ctrlY,
    ctrlRho,
    posWeight: createPosWeight(w),
    colorStart,
    colorEnd,
    topoEpoch: 1,
  };
}

function makeSharedSeamWorld(): WorldStateV9 {
  const bc = solidBilateral([0, 0, 0, 1], 2.0);
  const w: WorldStateV9 = {
    ...createEmptyWorldV9(),
    complex: {
      vertices: [
        createVertex(0, 200, 200, 0),
        createVertex(1, 1000, 200, 0),
        createVertex(2, 1800, 200, 0),
        createVertex(3, 1800, 1000, 0),
        createVertex(4, 1000, 1000, 0),
        createVertex(5, 200, 1000, 0),
      ],
      edges: [
        mkEdge(0, 0, 1, 600, 200, 0, 1.0, bc, bc),
        mkEdge(1, 1, 2, 1400, 200, 0, 1.0, bc, bc),
        mkEdge(2, 2, 3, 1800, 600, 0, 1.0, bc, bc),
        mkEdge(3, 3, 4, 1400, 1000, 0, 1.0, bc, bc),
        mkEdge(4, 4, 5, 600, 1000, 0, 1.0, bc, bc),
        mkEdge(5, 5, 0, 200, 600, 0, 1.0, bc, bc),
        mkEdge(6, 1, 4, 1280, 600, 0, 1.25, bc, bc), // Curved rational shared seam!
      ],
      faces: [
        {
          id: 0,
          halfEdges: [
            { edge: 0, forward: true },
            { edge: 6, forward: true },
            { edge: 4, forward: true },
            { edge: 5, forward: true },
          ],
          fill: { kind: 'solid', color: [1, 0, 0, 1] },
          topoEpoch: 1,
        },
        {
          id: 1,
          halfEdges: [
            { edge: 1, forward: true },
            { edge: 2, forward: true },
            { edge: 3, forward: true },
            { edge: 6, forward: false },
          ],
          fill: { kind: 'solid', color: [0, 0, 1, 1] },
          topoEpoch: 1,
        },
      ],
    },
    scene: {
      id: 0,
      visible: true,
      opacity: 1000,
      blend: 'normal',
      clipFace: null,
      payload: { kind: 'faces', faceIds: [0, 1] },
      children: [],
    },
  };
  return syncEpochsFromComplex(w);
}

function makeDiffusionSquareWorld(): WorldStateV9 {
  const red = createBilateralColor([1, 0, 0, 1], [0, 0, 0, 1], 4.0);
  const green = createBilateralColor([0, 1, 0, 1], [0, 0, 0, 1], 4.0);
  const blue = createBilateralColor([0, 0, 1, 1], [0, 0, 0, 1], 4.0);
  const yellow = createBilateralColor([1, 1, 0, 1], [0, 0, 0, 1], 4.0);
  const w: WorldStateV9 = {
    ...createEmptyWorldV9(),
    complex: {
      vertices: [
        createVertex(0, 150, 150, 0),
        createVertex(1, 1050, 150, 0),
        createVertex(2, 1050, 1050, 0),
        createVertex(3, 150, 1050, 0),
      ],
      edges: [
        mkEdge(0, 0, 1, 600, 150, 0, 1.0, red, red),
        mkEdge(1, 1, 2, 1050, 600, 0, 1.0, green, green),
        mkEdge(2, 2, 3, 600, 1050, 0, 1.0, blue, blue),
        mkEdge(3, 3, 0, 150, 600, 0, 1.0, yellow, yellow),
      ],
      faces: [
        {
          id: 0,
          halfEdges: [
            { edge: 0, forward: true },
            { edge: 1, forward: true },
            { edge: 2, forward: true },
            { edge: 3, forward: true },
          ],
          fill: { kind: 'diffusionHarmonic' },
          topoEpoch: 1,
        },
      ],
    },
    scene: {
      id: 0,
      visible: true,
      opacity: 1000,
      blend: 'normal',
      clipFace: null,
      payload: { kind: 'faces', faceIds: [0] },
      children: [],
    },
  };
  return syncEpochsFromComplex(w);
}

// ---------------------------------------------------------------------------
// Test 1: Stage 1 — 16-Step RK4 SE(2) SVF Diffeomorphism (180° Bend) & Inverse
// ---------------------------------------------------------------------------
function testStage1Rk4Svf(): void {
  const fieldRot: SvfField = {
    handles: [createSvfHandle([0, 0], 2.0, Math.PI, [0, 0])],
    backgroundWeight: 0.0,
  };
  const pRot = se2OdeFlowRk4([1, 0], fieldRot, 1.0);
  assert.ok(Math.abs(pRot[0] - -1.0) < 1e-4 && Math.abs(pRot[1]) < 1e-4, `180° RK4 mismatch: ${pRot}`);

  const fieldBend: SvfField = {
    handles: [
      createSvfHandle([-1.0, 0.0], 0.9, 0.0, [0, 0]),
      createSvfHandle([1.0, 0.0], 0.9, Math.PI, [0.2, 0.1]),
    ],
    backgroundWeight: 0.05,
  };
  const eps = 1e-4;
  let minDet = Number.POSITIVE_INFINITY;
  for (let iy = -4; iy <= 4; iy++) {
    for (let ix = -4; ix <= 4; ix++) {
      const x = ix * 0.35;
      const y = iy * 0.35;
      const px1 = se2OdeFlowRk4([x + eps, y], fieldBend, 1.0);
      const px0 = se2OdeFlowRk4([x - eps, y], fieldBend, 1.0);
      const py1 = se2OdeFlowRk4([x, y + eps], fieldBend, 1.0);
      const py0 = se2OdeFlowRk4([x, y - eps], fieldBend, 1.0);
      const j00 = (px1[0] - px0[0]) / (2 * eps);
      const j10 = (px1[1] - px0[1]) / (2 * eps);
      const j01 = (py1[0] - py0[0]) / (2 * eps);
      const j11 = (py1[1] - py0[1]) / (2 * eps);
      const det = j00 * j11 - j01 * j10;
      if (det < minDet) minDet = det;
      assert.ok(det > 0, `det(J) <= 0 at (${x},${y}): ${det}`);
    }
  }

  const start: [number, number] = [0.65, -0.45];
  const fwd = se2OdeFlowRk4(start, fieldBend, 1.0);
  const back = se2OdeFlowRk4(fwd, fieldBend, -1.0);
  const err = Math.hypot(back[0] - start[0], back[1] - start[1]);
  assert.ok(err < 1e-3, `forward->inverse roundtrip error ${err}`);
  console.log(`  [PASS] Stage 1 RK4 SE(2) SVF 180° bend diffeomorphism (min det(J)=${minDet.toFixed(4)}, inv_err=${err.toExponential(2)})`);
}

// ---------------------------------------------------------------------------
// Test 2: Stage 1 — Acyclic WarpDAG Topological Eval & 32×32 Grid Cache (>16 Handles)
// ---------------------------------------------------------------------------
function testStage1WarpDagAndGridCache(): void {
  const base = makeSharedSeamWorld();
  const w: WorldStateV9 = {
    ...base,
    matters: [
      {
        kind: 'skeleton',
        id: 10,
        numVariants: 1,
        activeVariant: 0,
        jointAngles: [300],
        boneRadii: [800],
        bendSigns: [true],
      },
      {
        kind: 'sphereRig',
        id: 20,
        yaw: 120,
        pitch: -80,
        roll: 200,
        anchorCount: 1,
        blendMode: { kind: 'heteromorphic', count: 1, active: 0 },
      },
      {
        kind: 'stage3D',
        id: 30,
        camX: 50,
        camY: 0,
        camZ: 1000,
        camYaw: 0,
        camPitch: 0,
        focusDist: 1000,
        zNear: 10,
      },
    ],
    warpEdges: [
      { driver: 10, target: 20 },
      { driver: 20, target: 30 },
    ],
    warpRank: { 10: 0, 20: 1, 30: 2 },
  };

  const opts0 = createRenderOptsV9(128, 96);
  const { topoOrder, field } = evaluateWarpDag(w, opts0);
  assert.deepEqual(topoOrder, [10, 20, 30]);
  assert.equal(field.handles.length, 3);

  const extraHandles = Array.from({ length: 18 }, (_, i) =>
    createSvfHandle([0.2 + i * 0.08, 0.5], 0.7, 0.05 * ((i % 3) - 1), [0.01, -0.005]),
  );
  const optsMany = createRenderOptsV9(128, 96, { extraHandles });
  const evalC = evaluateComplex(w, optsMany);
  assert.equal(evalC.usedGridCache, true);
  assert.ok(evalC.gridCacheInv !== null);

  const grid = WarpGridCache32.bake(evalC.svfField, [-0.5, -0.5], [2.5, 2.0], 1.0);
  const probe: [number, number] = [1.0, 0.6];
  const exact = se2OdeFlowRk4(probe, evalC.svfField, 1.0);
  const cached = grid.sampleWarped(probe);
  const cacheErr = Math.hypot(exact[0] - cached[0], exact[1] - cached[1]);
  assert.ok(cacheErr < 0.02, `32×32 cache error too large: ${cacheErr}`);
  console.log(`  [PASS] Stage 1 WarpDAG topo=[${topoOrder.join(',')}] & 32×32 cache (${evalC.svfField.handles.length} handles, err=${cacheErr.toExponential(2)})`);
}

// ---------------------------------------------------------------------------
// Test 3: Stage 2 — Rational Conic & Canal-Surface |dr/ds| >= 1 Clamp
// ---------------------------------------------------------------------------
function testStage2RationalAndCanalClamp(): void {
  const wArc = Math.SQRT1_2;
  for (let i = 0; i <= 20; i++) {
    const u = i / 20;
    const pt = evalRationalBezier([1, 0], [1, 1], [0, 1], wArc, u);
    const r = Math.hypot(pt[0], pt[1]);
    assert.ok(Math.abs(r - 1.0) < 1e-10, `rational arc error at u=${u}: ${r}`);
  }

  const bc = solidBilateral([0.1, 0.2, 0.3, 1.0], 1.0);
  const w = syncEpochsFromComplex({
    ...createEmptyWorldV9(),
    complex: {
      vertices: [createVertex(0, 200, 200, -500), createVertex(1, 240, 200, 2800)],
      edges: [mkEdge(0, 0, 1, 220, 200, 1200, 1.0, bc, bc)],
      faces: [],
    },
    scene: {
      id: 0,
      visible: true,
      opacity: 1000,
      blend: 'normal',
      clipFace: null,
      payload: { kind: 'edges', edgeIds: [0] },
      children: [],
    },
  });
  const evalC = evaluateComplex(w, createRenderOptsV9(128, 128));
  const hit = evalEdgeCapsuleSdf([22, 20], evalC.edges[0]);
  assert.equal(hit.canalClamped, true, 'expected canal-surface |dr/ds| >= 1 clamp');
  assert.ok(Number.isFinite(hit.dist) && hit.dist < 0);
  console.log(`  [PASS] Stage 2 Rational conic exactness (<1e-10) & canal-surface |dr/ds|>=1 clamp (dist=${hit.dist.toFixed(2)})`);
}

// ---------------------------------------------------------------------------
// Test 4: Stage 2 — Shared-Edge Zero-Gap Curved Seam (0.0% Background Bleed)
// ---------------------------------------------------------------------------
function testStage2SharedEdgeZeroGap(): void {
  const w = makeSharedSeamWorld();
  const opts = createRenderOptsV9(200, 120, { background: [0, 1, 0, 1] }); // Neon green bg!
  const img = renderWorldCpu(w, opts);

  let redPx = 0;
  let bluePx = 0;
  let seamMixed = 0;
  let greenBleed = 0;
  for (let y = 25; y < 95; y++) {
    for (let x = 25; x < 175; x++) {
      const p = getPixelV9(img, x, y);
      if (p[1] > 0) greenBleed += 1;
      if (p[0] === 255 && p[2] === 0) redPx += 1;
      else if (p[2] === 255 && p[0] === 0) bluePx += 1;
      else if (p[0] > 0 && p[2] > 0) {
        seamMixed += 1;
        assert.ok(Math.abs(p[0] + p[2] - 255) <= 1, `seam pixel (${x},${y}) lost coverage: ${p}`);
      }
    }
  }
  assert.equal(greenBleed, 0, `shared curved seam leaked ${greenBleed} background pixels`);
  assert.ok(redPx > 1000 && bluePx > 1000 && seamMixed > 20);
  console.log(`  [PASS] Stage 2 Shared-edge zero-gap curved seam (0 green bleed pixels across ${seamMixed} mixed seam pixels)`);
}

// ---------------------------------------------------------------------------
// Test 5: Stage 2 — Single-Pass Gradient Stroke & Bilateral MVC Diffusion Curve
// ---------------------------------------------------------------------------
function testStage2GradientStrokeAndDiffusion(): void {
  const ws = syncEpochsFromComplex({
    ...createEmptyWorldV9(),
    complex: {
      vertices: [createVertex(0, 100, 500, 400), createVertex(1, 1100, 500, 400)],
      edges: [
        mkEdge(
          0,
          0,
          1,
          600,
          500,
          400,
          1.0,
          solidBilateral([1, 0, 0, 1], 2.0),
          solidBilateral([0, 0, 1, 1], 2.0),
        ),
      ],
      faces: [],
    },
    scene: {
      id: 0,
      visible: true,
      opacity: 1000,
      blend: 'normal',
      clipFace: null,
      payload: { kind: 'edges', edgeIds: [0] },
      children: [],
    },
  });
  const imgS = renderWorldCpu(ws, createRenderOptsV9(128, 100));
  const pStart = getPixelV9(imgS, 15, 50);
  const pMid = getPixelV9(imgS, 60, 50);
  const pEnd = getPixelV9(imgS, 105, 50);
  assert.ok(pStart[0] > 200 && pStart[2] < 50, `start not red: ${pStart}`);
  assert.ok(pMid[0] > 90 && pMid[2] > 90, `mid not purple: ${pMid}`);
  assert.ok(pEnd[2] > 200 && pEnd[0] < 50, `end not blue: ${pEnd}`);

  const wd = makeDiffusionSquareWorld();
  const evalD = evaluateComplex(wd, createRenderOptsV9(128, 128));
  const topCol = evalMvcDiffusionColor([60, 20], evalD.faces[0]);
  const botCol = evalMvcDiffusionColor([60, 100], evalD.faces[0]);
  const midCol = evalMvcDiffusionColor([60, 60], evalD.faces[0]);
  assert.ok(topCol[0] > 0.75 && topCol[2] < 0.25, `top not red: ${topCol}`);
  assert.ok(botCol[2] > 0.75 && botCol[0] < 0.25, `bottom not blue: ${botCol}`);
  assert.ok(Math.abs(midCol[0] - 0.5) < 0.1 && Math.abs(midCol[1] - 0.5) < 0.1);
  console.log(`  [PASS] Stage 2 Gradient brushstroke (R->B) & bilateral MVC Diffusion Curve interior`);
}

// ---------------------------------------------------------------------------
// Test 6: Stage 2 — Inverse-Warped MatterTexture & 16×16 Tile-Culling Parity
// ---------------------------------------------------------------------------
function testStage2MatterTextureAndTileCulling(): void {
  const base = makeDiffusionSquareWorld();
  const w: WorldStateV9 = {
    ...base,
    complex: {
      ...base.complex,
      faces: [{ ...base.complex.faces[0], fill: { kind: 'matterTexture', matterId: 77 } }],
    },
    matters: [{ kind: 'bitmap', id: 77, blobRef: 'checker.rgba', width: 2, height: 2 }],
  };
  const tex: BitmapTextureV9 = {
    width: 2,
    height: 2,
    rgba: new Uint8Array([
      255, 0, 0, 255, 0, 255, 0, 255,
      0, 0, 255, 255, 255, 255, 0, 255,
    ]),
  };
  const textures = new Map<number, BitmapTextureV9>([[77, tex]]);
  const extraHandles = [createSvfHandle([0.6, 0.6], 1.2, 0.35, [0.05, 0.02])];

  const imgTiled = renderWorldCpu(
    w,
    createRenderOptsV9(128, 128, { textures, extraHandles, enableTileCulling: true }),
  );
  const imgUntiled = renderWorldCpu(
    w,
    createRenderOptsV9(128, 128, { textures, extraHandles, enableTileCulling: false }),
  );
  assert.equal(imagesEqualV9(imgTiled, imgUntiled), true, '16×16 tile culling diverged from untiled');
  const pxTl = getPixelV9(imgTiled, 30, 30);
  assert.notDeepEqual(pxTl, [255, 255, 255, 255]);
  console.log(`  [PASS] Stage 2 Inverse-warped MatterTexture & 16×16 tile-culling byte-identity`);
}

// ---------------------------------------------------------------------------
// Test 7: Stage 3 — Orthogonal clipFace & Exact 4-State Linear Premultiplied BlendMode
// ---------------------------------------------------------------------------
function testStage3ClipFaceAndBlendModes(): void {
  const s = premulRgba([0.6, 0.4, 0.2, 1.0]);
  const d = premulRgba([0.5, 0.5, 0.5, 1.0]);
  assert.ok(Math.abs(blendPremul(s, d, 0.5, 'normal')[0] - 0.55) < 1e-6);
  const bm = blendPremul(s, d, 1.0, 'multiply');
  assert.ok(Math.abs(bm[0] - 0.3) < 1e-6 && Math.abs(bm[1] - 0.2) < 1e-6);
  const bs = blendPremul(s, d, 1.0, 'screen');
  assert.ok(Math.abs(bs[0] - 0.8) < 1e-6 && Math.abs(bs[1] - 0.7) < 1e-6);
  const ba = blendPremul(s, d, 1.0, 'add');
  assert.ok(Math.abs(ba[0] - 1.0) < 1e-6 && Math.abs(ba[1] - 0.9) < 1e-6);

  const bc = solidBilateral([0, 0, 0, 1], 1.0);
  const w = syncEpochsFromComplex({
    ...createEmptyWorldV9(),
    complex: {
      vertices: [
        createVertex(0, 100, 100, 0),
        createVertex(1, 1100, 100, 0),
        createVertex(2, 1100, 1100, 0),
        createVertex(3, 100, 1100, 0),
        createVertex(4, 400, 400, 0),
        createVertex(5, 800, 400, 0),
        createVertex(6, 800, 800, 0),
        createVertex(7, 400, 800, 0),
      ],
      edges: [
        mkEdge(0, 0, 1, 600, 100, 0, 1.0, bc, bc),
        mkEdge(1, 1, 2, 1100, 600, 0, 1.0, bc, bc),
        mkEdge(2, 2, 3, 600, 1100, 0, 1.0, bc, bc),
        mkEdge(3, 3, 0, 100, 600, 0, 1.0, bc, bc),
        mkEdge(4, 4, 5, 600, 400, 0, 1.0, bc, bc),
        mkEdge(5, 5, 6, 800, 600, 0, 1.0, bc, bc),
        mkEdge(6, 6, 7, 600, 800, 0, 1.0, bc, bc),
        mkEdge(7, 7, 4, 400, 600, 0, 1.0, bc, bc),
      ],
      faces: [
        {
          id: 0,
          halfEdges: [
            { edge: 0, forward: true },
            { edge: 1, forward: true },
            { edge: 2, forward: true },
            { edge: 3, forward: true },
          ],
          fill: { kind: 'solid', color: [0.5, 0.5, 0.5, 1.0] },
          topoEpoch: 1,
        },
        {
          id: 1,
          halfEdges: [
            { edge: 4, forward: true },
            { edge: 5, forward: true },
            { edge: 6, forward: true },
            { edge: 7, forward: true },
          ],
          fill: { kind: 'solid', color: [0, 0, 0, 0] },
          topoEpoch: 1,
        },
      ],
    },
    scene: {
      id: 0,
      visible: true,
      opacity: 1000,
      blend: 'normal',
      clipFace: 1,
      payload: { kind: 'faces', faceIds: [0] },
      children: [
        {
          id: 1,
          visible: true,
          opacity: 1000,
          blend: 'multiply',
          clipFace: null,
          payload: { kind: 'faces', faceIds: [0] },
          children: [],
        },
      ],
    },
  });

  const img = renderWorldCpu(w, createRenderOptsV9(128, 128));
  assert.deepEqual(getPixelV9(img, 20, 20), [255, 255, 255, 255]);
  const inside = getPixelV9(img, 60, 60);
  assert.ok(Math.abs(inside[0] - 64) <= 1, `clipped Multiply expected ~64, got ${inside}`);
  console.log(`  [PASS] Stage 3 Orthogonal clipFace & 4-state linear premultiplied BlendMode (Normal/Multiply/Screen/Add)`);
}

// ---------------------------------------------------------------------------
// Test 8: Stage 3 — Clean-Room 64×32 Incremental Damage Rendering
// ---------------------------------------------------------------------------
function testStage3Damage64x32(): void {
  const bc = solidBilateral([0, 0, 0, 1], 1.0);
  const w = syncEpochsFromComplex({
    ...createEmptyWorldV9(),
    complex: {
      vertices: [
        createVertex(0, 50, 50, 0),
        createVertex(1, 350, 50, 0),
        createVertex(2, 200, 250, 0),
      ],
      edges: [
        mkEdge(0, 0, 1, 200, 50, 0, 1.0, bc, bc),
        mkEdge(1, 1, 2, 275, 150, 0, 1.0, bc, bc),
        mkEdge(2, 2, 0, 125, 150, 0, 1.0, bc, bc),
      ],
      faces: [
        {
          id: 0,
          halfEdges: [
            { edge: 0, forward: true },
            { edge: 1, forward: true },
            { edge: 2, forward: true },
          ],
          fill: { kind: 'solid', color: [0.9, 0.2, 0.1, 1.0] },
          topoEpoch: 1,
        },
      ],
    },
    scene: {
      id: 0,
      visible: true,
      opacity: 1000,
      blend: 'normal',
      clipFace: null,
      payload: { kind: 'faces', faceIds: [0] },
      children: [],
    },
  });

  const opts = createRenderOptsV9(256, 128); // 4×4 = 16 damage tiles (64×32)
  const dmg = new DamageRenderer64x32();

  const f1 = dmg.renderDamaged(w, opts);
  assert.equal(f1.stats.fullRedraw, true);
  assert.equal(f1.stats.totalTiles, 16);
  assert.equal(f1.stats.dirtyTiles, 16);
  assert.equal(imagesEqualV9(f1.image, renderWorldCpu(w, opts)), true);

  // Idle frame => 0% work!
  const f2 = dmg.renderDamaged(w, opts);
  assert.equal(f2.stats.fullRedraw, false);
  assert.equal(f2.stats.dirtyTiles, 0);
  assert.equal(imagesEqualV9(f2.image, f1.image), true);

  // Local vertex deform => strictly partial dirty tiles & 100% byte-identical!
  const stepRes = worldStep('builder', w, {
    kind: 'deformVertex',
    author: 'human',
    vertexId: 2,
    expectedEpoch: 1,
    delta: { dx: 40, dy: 30, drho: 0 },
    prevOnly: false,
  });
  assert.equal(stepRes.kind, 'ok');
  const f3 = dmg.renderDamaged(stepRes.world, opts);
  assert.equal(f3.stats.fullRedraw, false);
  assert.ok(f3.stats.dirtyTiles > 0 && f3.stats.dirtyTiles < f3.stats.totalTiles);
  assert.equal(imagesEqualV9(f3.image, renderWorldCpu(stepRes.world, opts)), true);
  console.log(
    `  [PASS] Stage 3 Clean-room 64×32 damage rendering (idle=0/${f2.stats.totalTiles}, local=${f3.stats.dirtyTiles}/${f3.stats.totalTiles}, 100% byte-identical)`,
  );
}

// ---------------------------------------------------------------------------
// Test 9 & 10: Single-Source WGSL Audit, 16-Byte Packing, Scalable Tile Culling,
//              MatterTexture Inverse-RK4 & CPU-f64 vs GPU-f32 Pixel Parity
// ---------------------------------------------------------------------------
function testWgslAndCpuGpuF32Parity(): void {
  assert.deepEqual(GPU_STRUCT_BYTE_SIZES, {
    uniforms: 80,
    svfHandle: 32,
    curveEdge: 128,
    faceHeader: 80,
    boundarySample: 32,
    sceneCmd: 32,
  });

  // Single-source shaders/*.wgsl verbatim match
  const computeFile = fs
    .readFileSync(path.join(process.cwd(), 'shaders', 'v9_warp_tile_compute.wgsl'), 'utf8')
    .replace(/\r\n/g, '\n');
  const fragmentFile = fs
    .readFileSync(path.join(process.cwd(), 'shaders', 'v9_diffusion_fragment.wgsl'), 'utf8')
    .replace(/\r\n/g, '\n');
  assert.equal(V9_WARP_TILE_COMPUTE_WGSL, computeFile, 'TS compute WGSL drifted from shaders/*.wgsl');
  assert.equal(V9_DIFFUSION_FRAGMENT_WGSL, fragmentFile, 'TS fragment WGSL drifted from shaders/*.wgsl');

  assert.ok(V9_WARP_TILE_COMPUTE_WGSL.includes('fn cs_warp_rk4'));
  assert.ok(V9_WARP_TILE_COMPUTE_WGSL.includes('fn cs_tile_bin_16x16'));
  assert.ok(V9_WARP_TILE_COMPUTE_WGSL.includes('tile_meta'));
  assert.ok(!V9_WARP_TILE_COMPUTE_WGSL.includes('min(u.counts.y, 16u)'));
  assert.ok(!V9_WARP_TILE_COMPUTE_WGSL.includes('min(u.counts.z, 16u)'));

  assert.ok(V9_DIFFUSION_FRAGMENT_WGSL.includes('fn vs_fullscreen'));
  assert.ok(V9_DIFFUSION_FRAGMENT_WGSL.includes('fn fs_diffusion_composite'));
  assert.ok(V9_DIFFUSION_FRAGMENT_WGSL.includes('fn tile_has_edge'));
  assert.ok(V9_DIFFUSION_FRAGMENT_WGSL.includes('fn tile_has_face'));
  assert.ok(V9_DIFFUSION_FRAGMENT_WGSL.includes('fn sample_matter_texture'));
  assert.ok(V9_DIFFUSION_FRAGMENT_WGSL.includes('fn se2_ode_flow_rk4_inv'));
  assert.ok(!V9_DIFFUSION_FRAGMENT_WGSL.includes('read_write'));
  const fragStorageBindings = V9_DIFFUSION_FRAGMENT_WGSL.match(/var<storage,\s*read>/g) ?? [];
  assert.equal(
    fragStorageBindings.length,
    8,
    `fragment WGSL must stay within <= 8 read-only storage buffers, found ${fragStorageBindings.length}`,
  );

  for (const banned of DEPRECATED_V8_WGSL_TOKENS) {
    assert.ok(!V9_WARP_TILE_COMPUTE_WGSL.includes(banned), `compute WGSL leaked ${banned}`);
    assert.ok(!V9_DIFFUSION_FRAGMENT_WGSL.includes(banned), `fragment WGSL leaked ${banned}`);
  }

  // Composite scene: shared-edge solid faces + bilateral MVC diffusion + gradient stroke + Multiply/Screen + SVF warp
  const seam = makeSharedSeamWorld();
  const extraEdge = mkEdge(
    7,
    0,
    3,
    1000,
    550,
    350,
    1.1,
    solidBilateral([1, 0.8, 0.1, 0.9], 2.0),
    solidBilateral([0.1, 0.9, 0.8, 0.9], 2.0),
  );
  const wComposite = syncEpochsFromComplex({
    ...seam,
    complex: {
      ...seam.complex,
      edges: [...seam.complex.edges, extraEdge],
      faces: [
        seam.complex.faces[0],
        { ...seam.complex.faces[1], fill: { kind: 'diffusionHarmonic' } },
      ],
    },
    scene: {
      id: 0,
      visible: true,
      opacity: 1000,
      blend: 'normal',
      clipFace: null,
      payload: { kind: 'faces', faceIds: [0, 1] },
      children: [
        {
          id: 1,
          visible: true,
          opacity: 850,
          blend: 'screen',
          clipFace: 0,
          payload: { kind: 'edges', edgeIds: [7] },
          children: [],
        },
        {
          id: 2,
          visible: true,
          opacity: 700,
          blend: 'add',
          clipFace: null,
          payload: { kind: 'edges', edgeIds: [6] },
          children: [],
        },
      ],
    },
  });

  const opts = createRenderOptsV9(128, 96, {
    extraHandles: [createSvfHandle([1.0, 0.6], 1.1, 0.45, [0.04, -0.02])],
  });
  const packed = packWorldForGpuV9(wComposite, opts);
  assert.equal(packed.uniforms.byteLength, 80);
  assert.equal(packed.edgeCount, 8);
  assert.equal(packed.faceCount, 2);
  assert.equal(packed.cmdCount, 3);
  assert.equal(packed.useGpuRk4Warp, true);

  // Verify cs_warp_rk4 (f32) matches CPU evaluateComplex control points and screen bboxes!
  const warpedEdges = simulateWarpRk4F32(packed);
  let maxWarpErr = 0;
  for (let ei = 0; ei < packed.edgeCount; ei++) {
    const b = ei * 32;
    for (const offset of [0, 1, 2, 3, 4, 5, 28, 29, 30, 31]) {
      const err = Math.abs(warpedEdges[b + offset] - packed.edges[b + offset]);
      if (err > maxWarpErr) maxWarpErr = err;
    }
  }
  assert.ok(maxWarpErr < 1e-3, `cs_warp_rk4 f32 error too high: ${maxWarpErr}`);

  const cpuImg = renderWorldCpu(wComposite, opts);
  const gpuSimImg = renderWorldGpuSimF32(wComposite, opts);
  const report = parityReportV9(cpuImg, gpuSimImg, 1, 2);
  assert.ok(
    report.rateWithinTol >= 0.995 && report.p99 <= 2,
    `CPU-f64 vs GPU-f32 parity failed: rate=${report.rateWithinTol.toFixed(4)} p99=${report.p99} worst=${report.worst}`,
  );

  // Verify inverse-RK4 bilinear MatterTexture GPU-f32 vs CPU-f64 parity!
  const diffBase = makeDiffusionSquareWorld();
  const wTex: WorldStateV9 = {
    ...diffBase,
    complex: {
      ...diffBase.complex,
      faces: [{ ...diffBase.complex.faces[0], fill: { kind: 'matterTexture', matterId: 77 } }],
    },
    matters: [{ kind: 'bitmap', id: 77, blobRef: 'checker.rgba', width: 2, height: 2 }],
  };
  const tex: BitmapTextureV9 = {
    width: 2,
    height: 2,
    rgba: new Uint8Array([
      255, 0, 0, 255, 0, 255, 0, 255,
      0, 0, 255, 255, 255, 255, 0, 255,
    ]),
  };
  const texOpts = createRenderOptsV9(128, 128, {
    textures: new Map<number, BitmapTextureV9>([[77, tex]]),
    extraHandles: [createSvfHandle([0.6, 0.6], 1.2, 0.35, [0.05, 0.02])],
  });
  const texCpu = renderWorldCpu(wTex, texOpts);
  const texGpuSim = renderWorldGpuSimF32(wTex, texOpts);
  const texReport = parityReportV9(texCpu, texGpuSim, 1, 2);
  assert.ok(
    texReport.rateWithinTol >= 0.995 && texReport.p99 <= 2,
    `MatterTexture GPU-f32 vs CPU-f64 parity failed: rate=${texReport.rateWithinTol.toFixed(4)} p99=${texReport.p99} worst=${texReport.worst}`,
  );

  // Verify scalable multi-word 16x16 tile culling with 36 faces & 144 edges (no 16/16 cap!)
  const bc = solidBilateral([0, 0, 0, 1], 1.0);
  const verts: Vertex[] = [];
  const edges: CurveEdge[] = [];
  const faces: Face[] = [];
  const faceIds: number[] = [];
  let vid = 0;
  let eid = 0;
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 6; col++) {
      const fid = row * 6 + col;
      const x0 = col * 200 + 40;
      const y0 = row * 200 + 40;
      const x1 = x0 + 160;
      const y1 = y0 + 160;
      const v0 = vid++;
      const v1 = vid++;
      const v2 = vid++;
      const v3 = vid++;
      verts.push(
        createVertex(v0, x0, y0, 0),
        createVertex(v1, x1, y0, 0),
        createVertex(v2, x1, y1, 0),
        createVertex(v3, x0, y1, 0),
      );
      const e0 = eid++;
      const e1 = eid++;
      const e2 = eid++;
      const e3 = eid++;
      edges.push(
        mkEdge(e0, v0, v1, (x0 + x1) / 2, y0, 0, 1.0, bc, bc),
        mkEdge(e1, v1, v2, x1, (y0 + y1) / 2, 0, 1.0, bc, bc),
        mkEdge(e2, v2, v3, (x0 + x1) / 2, y1, 0, 1.0, bc, bc),
        mkEdge(e3, v3, v0, x0, (y0 + y1) / 2, 0, 1.0, bc, bc),
      );
      faces.push({
        id: fid,
        halfEdges: [
          { edge: e0, forward: true },
          { edge: e1, forward: true },
          { edge: e2, forward: true },
          { edge: e3, forward: true },
        ],
        fill: { kind: 'solid', color: [(col + 1) / 7, (row + 1) / 7, 0.5, 1.0] },
        topoEpoch: 1,
      });
      faceIds.push(fid);
    }
  }
  const wMany = syncEpochsFromComplex({
    ...createEmptyWorldV9(),
    complex: { vertices: verts, edges, faces },
    scene: {
      id: 0,
      visible: true,
      opacity: 1000,
      blend: 'normal',
      clipFace: null,
      payload: { kind: 'faces', faceIds },
      children: [],
    },
  });
  const manyOptsTiled = createRenderOptsV9(128, 128, { enableTileCulling: true });
  const manyOptsUntiled = createRenderOptsV9(128, 128, { enableTileCulling: false });
  const manyPacked = packWorldForGpuV9(wMany, manyOptsTiled);
  assert.equal(manyPacked.edgeWords, 5);
  assert.equal(manyPacked.faceWords, 2);
  const masks = simulateTileBin16x16F32(manyPacked);
  const stride = manyPacked.edgeWords + manyPacked.faceWords;
  const tile66 = (6 * manyPacked.tilesX + 6) * stride;
  assert.notEqual(masks[tile66 + manyPacked.edgeWords + (35 >>> 5)] & (1 << (35 & 31)), 0);

  const manyGpuTiled = renderWorldGpuSimF32(wMany, manyOptsTiled);
  const manyGpuUntiled = renderWorldGpuSimF32(wMany, manyOptsUntiled);
  assert.equal(imagesEqualV9(manyGpuTiled, manyGpuUntiled), true, 'multi-word GPU tile culling diverged from untiled');
  const manyCpu = renderWorldCpu(wMany, manyOptsTiled);
  const manyReport = parityReportV9(manyCpu, manyGpuTiled, 1, 2);
  assert.ok(
    manyReport.rateWithinTol >= 0.995 && manyReport.p99 <= 2,
    `36-face GPU-f32 vs CPU-f64 parity failed: rate=${manyReport.rateWithinTol.toFixed(4)} p99=${manyReport.p99} worst=${manyReport.worst}`,
  );

  console.log(
    `  [PASS] Single-source WGSL + cs_warp_rk4 (err=${maxWarpErr.toExponential(2)}) + 36-face multi-word tile culling + MatterTexture (${(texReport.rateWithinTol * 100).toFixed(2)}% <= 2 LSB) + composite (${(report.rateWithinTol * 100).toFixed(2)}% <= 2 LSB)`,
  );
}

console.log('=== mo2d v9.0 Milestone M2 Acceptance & Parity Gate ===');
testStage1Rk4Svf();
testStage1WarpDagAndGridCache();
testStage2RationalAndCanalClamp();
testStage2SharedEdgeZeroGap();
testStage2GradientStrokeAndDiffusion();
testStage2MatterTextureAndTileCulling();
testStage3ClipFaceAndBlendModes();
testStage3Damage64x32();
testWgslAndCpuGpuF32Parity();
console.log('ALL MILESTONE M2 GATES PASSED (0 errors).');
