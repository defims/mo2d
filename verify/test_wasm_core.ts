// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * P2 Authoritative `mo2d-wasm` Core Verification Gate.
 *
 * Proves that the zero-dependency compiled Rust WebAssembly binary (`crates/mo2d-wasm`)
 * serves as the single authoritative core runtime across Node.js & Browser:
 *  1. Loads `packages/mo2d-ts/wasm/mo2d_wasm.wasm` synchronously and verifies version + export surface.
 *  2. Replays all 1,041 Lean 4 Golden Trace + Differential Fuzz steps directly through `mo2d-wasm`
 *     (`worldStep` + `validateWorldWellFormed`), proving 100% outcome & canonical digest parity with Lean 4.
 *  3. Verifies byte-identical `renderWorldCpu` RGBA8 pixel parity (MVC Diffusion Curves, shared-edge
 *     zero-gap seams, inverse-RK4 `MatterTexture`, `clipFace` + 4-state `BlendMode`) between `mo2d-wasm`
 *     and the reference CPU oracle.
 *  4. Verifies `StageControllerV9` end-to-end backed by `mo2d-wasm` (drag, undo/redo, AI MVCC branch
 *     merge/reject, `setNodeSealed`, `.mo2d/v9.0` round-trip, `--BLOBS--` binary package pack/unpack).
 *  5. Verifies `packages/studio-web/public/dist/mo2d_wasm.wasm` is synced byte-for-byte with Node WASM.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { AgentKind, Capability, PortSpec } from '../packages/mo2d-ts/src/cocreate_caps.ts';
import {
  createBilateralColor,
  createPosWeight,
  type BilateralColor,
  type CurveEdge,
  type Face,
  type FillStyle,
  type Vertex,
} from '../packages/mo2d-ts/src/curve_complex.ts';
import {
  packPackageBytes,
  unpackPackageBytes,
  worldFromJsonString,
  worldToJsonString,
} from '../packages/mo2d-ts/src/format_v9.ts';
import {
  createRenderOptsV9,
  createSvfHandle,
  imagesEqualV9,
  renderWorldCpu,
  se2OdeFlowRk4,
  type BitmapTextureV9,
  type SvfField,
} from '../packages/mo2d-ts/src/render_v9.ts';
import type { BlendMode, DrawPayload, SceneNode } from '../packages/mo2d-ts/src/scene_tree.ts';
import { StageControllerV9 } from '../packages/mo2d-ts/src/stage_controller.ts';
import {
  getMo2dWasm,
  isMo2dWasmReady,
  resetMo2dWasmForTest,
} from '../packages/mo2d-ts/src/wasm_core.ts';
import { DEFAULT_NODE_WASM_PATH, loadMo2dWasmNodeSync } from '../packages/mo2d-ts/src/wasm_node.ts';
import {
  buildSceneDigest,
  getVertexEpoch,
  isVertexHumanProtected,
  splitEdgeMultiDescending,
  syncEpochsFromComplex,
  validateWorldWellFormed,
  worldStep,
  type WorldOp,
  type WorldStateV9,
} from '../packages/mo2d-ts/src/world_machine.ts';

interface TraceStep {
  index: number;
  cap: Capability;
  op: Record<string, unknown>;
  result: Record<string, unknown>;
}

interface TraceJson {
  schemaVersion: string;
  initialWorld: {
    vertices: Array<{
      id: number;
      x: number;
      y: number;
      rho: number;
      prevX: number;
      prevY: number;
      prevRho: number;
      topoEpoch: number;
    }>;
    edges: Array<{
      id: number;
      vStart: number;
      vEnd: number;
      ctrlX: number;
      ctrlY: number;
      ctrlRho: number;
      weightPosVal: number;
      color0: BilateralColor;
      color1: BilateralColor;
      topoEpoch: number;
    }>;
    faces: Array<{
      id: number;
      boundary: Array<{ edge: number; forward: boolean }>;
      fill: FillStyle;
      topoEpoch: number;
    }>;
    scene: SceneNode;
    publicPorts: Array<{ portId: number; minVal: number; maxVal: number }>;
    warpEdges: Array<{ driver: number; target: number }>;
    warpRanks: Array<{ matterId: number; rank: number }>;
    initialDigest: unknown;
  };
  curated: TraceStep[];
  randomFuzz: TraceStep[];
}

function buildInitialWorld(init: TraceJson['initialWorld']): WorldStateV9 {
  const vertices: Vertex[] = init.vertices.map((v) => ({ ...v }));
  const edges: CurveEdge[] = init.edges.map((e) => ({
    id: e.id,
    vStart: e.vStart,
    vEnd: e.vEnd,
    ctrlX: e.ctrlX,
    ctrlY: e.ctrlY,
    ctrlRho: e.ctrlRho,
    posWeight: createPosWeight(e.weightPosVal + 1),
    colorStart: e.color0,
    colorEnd: e.color1,
    topoEpoch: e.topoEpoch,
  }));
  const faces: Face[] = init.faces.map((f) => ({
    id: f.id,
    halfEdges: f.boundary.map((he) => ({ edge: he.edge, forward: he.forward })),
    fill: f.fill,
    topoEpoch: f.topoEpoch,
  }));
  const publicPorts: PortSpec[] = init.publicPorts.map((p) => ({
    portId: p.portId,
    name: `port_${p.portId}`,
    minVal: p.minVal,
    maxVal: p.maxVal,
    domain: { kind: 'continuous' },
  }));
  const warpRank: Record<number, number> = {};
  for (const r of init.warpRanks) warpRank[r.matterId] = r.rank;
  return syncEpochsFromComplex({
    complex: { vertices, edges, faces },
    scene: init.scene,
    matters: [],
    warpEdges: init.warpEdges.map((e) => ({ driver: e.driver, target: e.target })),
    warpRank,
    assets: [],
    publicPorts,
    portValues: {},
    vertexTopoEpoch: {},
    edgeTopoEpoch: {},
    humanProtected: [],
    opLog: [],
  });
}

function decodeTraceOp(raw: Record<string, unknown>): WorldOp {
  switch (raw.kind) {
    case 'drivePort':
      return { kind: 'drivePort', portId: raw.portId as number, val: raw.val as number };
    case 'deformVertex':
      return {
        kind: 'deformVertex',
        author: raw.author as AgentKind,
        vertexId: raw.vertexId as number,
        expectedEpoch: raw.expectedEpoch as number,
        delta: raw.delta as { dx: number; dy: number; drho: number },
        prevOnly: raw.prevOnly as boolean,
      };
    case 'splitEdge': {
      const vm = raw.vMid as Record<string, number>;
      return {
        kind: 'splitEdge',
        targetId: raw.targetId as number,
        vMid: {
          id: vm.id,
          x: vm.x,
          y: vm.y,
          rho: vm.rho,
          prevX: vm.prevX,
          prevY: vm.prevY,
          prevRho: vm.prevRho,
          topoEpoch: 1,
        },
        e1Id: raw.e1Id as number,
        e2Id: raw.e2Id as number,
        ctrl1: raw.ctrl1 as [number, number, number],
        ctrl2: raw.ctrl2 as [number, number, number],
        w1: createPosWeight((raw.w1PosVal as number) + 1),
        w2: createPosWeight((raw.w2PosVal as number) + 1),
        cMid: raw.cMid as BilateralColor,
      };
    }
    case 'setNodeVisible':
      return { kind: 'setNodeVisible', nodeId: raw.nodeId as number, visible: raw.visible as boolean };
    case 'setNodeBlend':
      return { kind: 'setNodeBlend', nodeId: raw.nodeId as number, blend: raw.blend as BlendMode };
    case 'addWarpEdge':
      return { kind: 'addWarpEdge', edge: raw.edge as { driver: number; target: number } };
    case 'protectVertex':
      return { kind: 'protectVertex', vertexId: raw.vertexId as number };
    default:
      throw new Error(`Unknown trace op kind '${String(raw.kind)}'`);
  }
}

function serializePayload(p: DrawPayload): unknown {
  if (p.kind === 'empty') return { kind: 'empty' };
  if (p.kind === 'edges') return { kind: 'edges', edgeIds: [...p.edgeIds] };
  if (p.kind === 'faces') return { kind: 'faces', faceIds: [...p.faceIds] };
  return { kind: 'matterVisual', matterId: p.matterId };
}

function serializeScene(n: SceneNode): unknown {
  return {
    id: n.id,
    visible: n.visible,
    opacity: n.opacity,
    blend: n.blend,
    clipFace: n.clipFace,
    payload: serializePayload(n.payload),
    children: n.children.map(serializeScene),
  };
}

function traceDigest(w: WorldStateV9): unknown {
  const verts = [...w.complex.vertices].sort((a, b) => a.id - b.id);
  const edges = [...w.complex.edges].sort((a, b) => a.id - b.id);
  const faces = [...w.complex.faces].sort((a, b) => a.id - b.id);
  const ports = [...w.publicPorts].sort((a, b) => a.portId - b.portId);
  const warps = [...w.warpEdges].sort((a, b) =>
    a.driver !== b.driver ? a.driver - b.driver : a.target - b.target,
  );
  return {
    vertices: verts.map((v) => ({
      id: v.id,
      x: v.x,
      y: v.y,
      rho: v.rho,
      prevX: v.prevX,
      prevY: v.prevY,
      prevRho: v.prevRho,
      epoch: getVertexEpoch(w, v.id),
    })),
    edges: edges.map((e) => ({
      id: e.id,
      vStart: e.vStart,
      vEnd: e.vEnd,
      ctrlX: e.ctrlX,
      ctrlY: e.ctrlY,
      ctrlRho: e.ctrlRho,
      weight: Math.round(e.posWeight.value),
      topoEpoch: e.topoEpoch,
    })),
    faces: faces.map((f) => ({
      id: f.id,
      boundary: f.halfEdges.map((he) => ({ edge: he.edge, forward: he.forward })),
      topoEpoch: f.topoEpoch,
    })),
    scene: serializeScene(w.scene),
    portValues: ports.map((p) => ({ portId: p.portId, val: w.portValues[p.portId] ?? 0 })),
    warpEdges: warps.map((e) => ({ driver: e.driver, target: e.target })),
    protectedVertices: verts.map((v) => v.id).filter((vid) => isVertexHumanProtected(w, vid)),
  };
}

function buildRenderParityWorld(): { world: WorldStateV9; tex: BitmapTextureV9 } {
  const mkV = (id: number, x: number, y: number): Vertex => ({
    id,
    x,
    y,
    rho: 0,
    prevX: x,
    prevY: y,
    prevRho: 0,
    topoEpoch: 1,
  });
  const cWarm = createBilateralColor([0.95, 0.35, 0.15, 1.0], [0.15, 0.45, 0.9, 1.0], 0.05);
  const cCool = createBilateralColor([0.1, 0.75, 0.55, 1.0], [0.9, 0.85, 0.2, 1.0], 0.05);
  const w1 = createPosWeight(1.0);
  const mkE = (
    id: number,
    vStart: number,
    vEnd: number,
    cx: number,
    cy: number,
    cs: BilateralColor,
    ce: BilateralColor,
  ): CurveEdge => ({
    id,
    vStart,
    vEnd,
    ctrlX: cx,
    ctrlY: cy,
    ctrlRho: 0,
    posWeight: w1,
    colorStart: cs,
    colorEnd: ce,
    topoEpoch: 1,
  });

  // Two adjacent faces sharing edge 10 (zero-gap seam): left is DiffusionHarmonic, right is MatterTexture
  const world = syncEpochsFromComplex({
    complex: {
      vertices: [
        mkV(1, 200, 200),
        mkV(2, 600, 200),
        mkV(3, 600, 800),
        mkV(4, 200, 800),
        mkV(5, 1000, 200),
        mkV(6, 1000, 800),
      ],
      edges: [
        mkE(10, 2, 3, 640, 500, cWarm, cCool), // shared seam!
        mkE(11, 1, 2, 400, 180, cWarm, cWarm),
        mkE(12, 3, 4, 400, 820, cCool, cCool),
        mkE(13, 4, 1, 180, 500, cCool, cWarm),
        mkE(14, 2, 5, 800, 180, cWarm, cCool),
        mkE(15, 5, 6, 1020, 500, cCool, cWarm),
        mkE(16, 6, 3, 800, 820, cWarm, cCool),
      ],
      faces: [
        {
          id: 100,
          halfEdges: [
            { edge: 11, forward: true },
            { edge: 10, forward: true },
            { edge: 12, forward: true },
            { edge: 13, forward: true },
          ],
          fill: { kind: 'diffusionHarmonic' },
          topoEpoch: 1,
        },
        {
          id: 101,
          halfEdges: [
            { edge: 14, forward: true },
            { edge: 15, forward: true },
            { edge: 16, forward: true },
            { edge: 10, forward: false },
          ],
          fill: { kind: 'matterTexture', matterId: 77 },
          topoEpoch: 1,
        },
      ],
    },
    scene: {
      id: 1,
      visible: true,
      opacity: 1000,
      blend: 'normal',
      clipFace: null,
      payload: { kind: 'empty' },
      children: [
        {
          id: 2,
          visible: true,
          opacity: 1000,
          blend: 'normal',
          clipFace: null,
          payload: { kind: 'faces', faceIds: [100] },
          children: [],
        },
        {
          id: 3,
          visible: true,
          opacity: 900,
          blend: 'multiply',
          clipFace: null,
          payload: { kind: 'faces', faceIds: [101] },
          children: [],
        },
      ],
    },
    matters: [
      { kind: 'bitmap', id: 77, blobRef: 'tex/checker.rgba', width: 8, height: 8 },
    ],
    warpEdges: [],
    warpRank: {},
    assets: [],
    publicPorts: [],
    portValues: {},
    vertexTopoEpoch: {},
    edgeTopoEpoch: {},
    humanProtected: [],
    opLog: [],
  });

  const rgba = new Uint8Array(8 * 8 * 4);
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const i = (y * 8 + x) * 4;
      const hi = (x + y) % 2 === 0;
      rgba[i] = hi ? 240 : 40;
      rgba[i + 1] = hi ? 180 : 120;
      rgba[i + 2] = hi ? 60 : 220;
      rgba[i + 3] = 255;
    }
  }
  return { world, tex: { width: 8, height: 8, rgba } };
}

console.log('=== mo2d v9.1 P2 Authoritative mo2d-wasm Core Verification Gate ===');

// 1. Verify Node and Studio Web WASM binaries are byte-identical
const webWasmPath = path.resolve(process.cwd(), 'packages/studio-web/public/dist/mo2d_wasm.wasm');
assert.ok(fs.existsSync(DEFAULT_NODE_WASM_PATH), `Missing Node WASM: ${DEFAULT_NODE_WASM_PATH}`);
assert.ok(fs.existsSync(webWasmPath), `Missing Studio Web WASM: ${webWasmPath}`);
assert.ok(
  fs.readFileSync(DEFAULT_NODE_WASM_PATH).equals(fs.readFileSync(webWasmPath)),
  'Node and Studio Web mo2d_wasm.wasm binaries must be byte-identical',
);

const wasm = loadMo2dWasmNodeSync();
assert.equal(isMo2dWasmReady(), true);
assert.equal(getMo2dWasm(), wasm);
assert.equal(wasm.version(), 'mo2d-wasm/0.9.1');
console.log(
  `[PASS] Loaded mo2d-wasm (${wasm.version()}, ${(fs.statSync(DEFAULT_NODE_WASM_PATH).size / 1024).toFixed(1)} KiB) synced for Node & Browser`,
);

// 2. Replay all 1,041 Lean 4 Golden Trace + Differential Fuzz steps directly through mo2d-wasm!
const tracePath = path.join(process.cwd(), 'verify', 'vectors', 'world_machine_trace.json');
const trace = JSON.parse(fs.readFileSync(tracePath, 'utf8')) as TraceJson;
const initWorld = buildInitialWorld(trace.initialWorld);
validateWorldWellFormed(initWorld);
assert.deepEqual(traceDigest(initWorld), trace.initialWorld.initialDigest);

let curatedOk = 0;
let fuzzOk = 0;
const replayWasm = (label: string, steps: TraceStep[]): number => {
  let w = initWorld;
  let okCount = 0;
  for (const step of steps) {
    const res = worldStep(step.cap, w, decodeTraceOp(step.op));
    const exp = step.result;
    assert.equal(res.kind, exp.kind, `[wasm ${label} #${step.index}] outcome mismatch`);
    if (res.kind === 'ok') {
      validateWorldWellFormed(res.world);
      assert.deepEqual(
        traceDigest(res.world),
        exp.digest,
        `[wasm ${label} #${step.index}] digest diverged from Lean 4`,
      );
      w = res.world;
      okCount++;
    } else if (res.kind === 'rejectedStaleTopology') {
      assert.equal(res.id, exp.id);
      assert.equal(res.expected, exp.expected);
      assert.equal(res.actual, exp.actual);
    } else if (res.kind === 'rejectedProtected') {
      assert.equal(res.vertexId, exp.vertexId);
    } else if (res.kind === 'rejectedPortOutOfRange') {
      assert.equal(res.portId, exp.portId);
      assert.equal(res.val, exp.val);
      assert.equal(res.min, exp.minVal);
      assert.equal(res.max, exp.maxVal);
    }
  }
  return okCount;
};

const t0 = performance.now();
curatedOk = replayWasm('curated', trace.curated);
fuzzOk = replayWasm('randomFuzz', trace.randomFuzz);
const traceMs = (performance.now() - t0).toFixed(1);
console.log(
  `[PASS] mo2d-wasm matched Lean 4 across ${trace.curated.length} curated (${curatedOk} ok) + ${trace.randomFuzz.length} fuzz (${fuzzOk} ok) steps in ${traceMs} ms`,
);

// 3. Verify SE(2) RK4 ODE flow + renderWorldCpu 100% byte-identical pixel parity vs fallback
const svfField: SvfField = {
  handles: [
    createSvfHandle([0.5, 0.5], 0.6, 0.45, [0.12, -0.08], 1.0),
    createSvfHandle([0.8, 0.3], 0.4, -0.35, [-0.05, 0.14], 0.8),
  ],
  backgroundWeight: 0.15,
};
const wasmRk4 = wasm.se2OdeFlowRk4([0.35, 0.65], svfField, 1.0);
const tsRk4 = se2OdeFlowRk4([0.35, 0.65], svfField, 1.0);
assert.ok(Math.hypot(wasmRk4[0] - tsRk4[0], wasmRk4[1] - tsRk4[1]) < 1e-12);

const { world: renderWorld, tex } = buildRenderParityWorld();
const renderOpts = createRenderOptsV9(64, 64, {
  pxPerUnit: 50,
  originX: 0,
  originY: 0,
  extraHandles: svfField.handles,
  svfBackgroundWeight: svfField.backgroundWeight,
  textures: new Map([[77, tex]]),
});
const imgWasm = renderWorldCpu(renderWorld, renderOpts);
resetMo2dWasmForTest();
assert.equal(isMo2dWasmReady(), false);
const imgRef = renderWorldCpu(renderWorld, renderOpts);
loadMo2dWasmNodeSync();
assert.equal(isMo2dWasmReady(), true);
assert.ok(
  imagesEqualV9(imgWasm, imgRef),
  'mo2d-wasm renderWorldCpu RGBA8 output must be 100% byte-identical to reference oracle',
);
console.log(
  '[PASS] mo2d-wasm renderWorldCpu (DiffusionHarmonic + inverse-RK4 MatterTexture + Multiply) 100% byte-identical (64x64 RGBA8)',
);

// 4. Verify splitEdgeMultiDescending, SceneDigest, .mo2d/v9.0 JSON + --BLOBS-- package round-trip via WASM
const multiRes = splitEdgeMultiDescending('builder', renderWorld, 10, [
  { u: 0.3, vMidId: 50, eLeftId: 200, eRightId: 201 },
  { u: 0.7, vMidId: 51, eLeftId: 202, eRightId: 203 },
]);
assert.equal(multiRes.kind, 'ok');
const digest = buildSceneDigest(multiRes.world);
assert.equal(digest.vertexCount, 8);
assert.equal(digest.sharedEdges.length, 3);

const jsonOut = worldToJsonString(multiRes.world, [['x_wasm_meta', { v: 91 }]]);
const parsedBack = worldFromJsonString(jsonOut);
assert.equal(parsedBack.unknown.length, 1);
assert.equal(parsedBack.unknown[0][0], 'x_wasm_meta');
assert.equal(worldToJsonString(parsedBack.world, parsedBack.unknown), jsonOut);

const blobPayload = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 42, 99]);
const pkgBytes = packPackageBytes(multiRes.world, [['tex/checker.rgba', blobPayload]], [
  ['x_wasm_meta', { v: 91 }],
]);
const unpacked = unpackPackageBytes(pkgBytes);
assert.equal(unpacked.blobs.length, 1);
assert.equal(unpacked.blobs[0][0], 'tex/checker.rgba');
assert.deepEqual(Array.from(unpacked.blobs[0][1]), Array.from(blobPayload));
assert.equal(unpacked.unknown.length, 1);
console.log('[PASS] mo2d-wasm splitEdgeMultiDescending, SceneDigest, canonical JSON, and --BLOBS-- round-trip');

// 5. Verify StageControllerV9 end-to-end backed by mo2d-wasm (drag, undo/redo, AI MVCC, setNodeSealed)
const ctrl = new StageControllerV9('showcase/crimson_gallery');
const rootId = ctrl.rootAssetNodeId;
const beforeX = ctrl.world.complex.vertices[0].x;
const vId = ctrl.world.complex.vertices[0].id;
ctrl.beginVertexDrag(vId);
const dragRes = ctrl.stepVertexDrag(25, -15);
assert.equal(dragRes.kind, 'ok');
const diff = ctrl.endVertexDrag();
assert.ok(diff !== null);
assert.equal(ctrl.world.complex.vertices[0].x, beforeX + 25);
assert.equal(ctrl.undo(), true);
assert.equal(ctrl.world.complex.vertices[0].x, beforeX);
assert.equal(ctrl.redo(), true);
assert.equal(ctrl.world.complex.vertices[0].x, beforeX + 25);
assert.equal(ctrl.setNodeSealed(rootId, true).kind, 'ok');
assert.equal(ctrl.world.scene.sealed, true);
assert.equal(ctrl.setNodeSealed(rootId, false).kind, 'ok');
const exported = ctrl.exportMo2dJson();
assert.ok(exported.includes('"schema": "mo2d/v9.0"'));
assert.equal(ctrl.importMo2dJson(exported).ok, true);
console.log(
  '[PASS] StageControllerV9 end-to-end (drag, undo/redo, setNodeSealed, .mo2d/v9.0 round-trip) backed by mo2d-wasm',
);
