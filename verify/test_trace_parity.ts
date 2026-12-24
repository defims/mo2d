// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * Lean 4 Golden Trace & 1,000-Step Differential Fuzz Parity Gate
 * (Lean 4 `formal/Mo2dV9/WorldMachine.lean` <-> TypeScript `mo2d-ts` <-> Rust `mo2d-core`).
 *
 * Replays every curated transition and all 1,000 deterministic pseudo-random transitions from
 * `verify/vectors/world_machine_trace.json` through:
 *   1. TypeScript `worldStep` (asserting 100% outcome + post-step state digest + WorldWellFormed parity)
 *   2. Rust `cargo test -p mo2d-core --test gate_lean_trace_parity`
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { AgentKind, Capability, PortSpec } from '../packages/mo2d-ts/src/cocreate_caps.ts';
import {
  createPosWeight,
  type BilateralColor,
  type CurveEdge,
  type Face,
  type FillStyle,
  type Vertex,
} from '../packages/mo2d-ts/src/curve_complex.ts';
import type { BlendMode, DrawPayload, SceneNode } from '../packages/mo2d-ts/src/scene_tree.ts';
import {
  getVertexEpoch,
  isVertexHumanProtected,
  syncEpochsFromComplex,
  validateWorldWellFormed,
  worldStep,
  type WorldOp,
  type WorldStateV9,
} from '../packages/mo2d-ts/src/world_machine.ts';

interface TraceJson {
  schemaVersion: string;
  seed: number;
  curatedCount: number;
  fuzzCount: number;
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

interface TraceStep {
  index: number;
  cap: Capability;
  op: Record<string, unknown>;
  result: Record<string, unknown>;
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
  for (const r of init.warpRanks) {
    warpRank[r.matterId] = r.rank;
  }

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

function decodeOp(raw: Record<string, unknown>): WorldOp {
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
      return {
        kind: 'setNodeVisible',
        nodeId: raw.nodeId as number,
        visible: raw.visible as boolean,
      };
    case 'setNodeBlend':
      return {
        kind: 'setNodeBlend',
        nodeId: raw.nodeId as number,
        blend: raw.blend as BlendMode,
      };
    case 'addWarpEdge':
      return {
        kind: 'addWarpEdge',
        edge: raw.edge as { driver: number; target: number },
      };
    case 'protectVertex':
      return {
        kind: 'protectVertex',
        vertexId: raw.vertexId as number,
      };
    default:
      throw new Error(`Unknown WorldOp kind '${String(raw.kind)}'`);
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

function worldDigest(w: WorldStateV9): unknown {
  const verts = [...w.complex.vertices].sort((a, b) => a.id - b.id);
  const edges = [...w.complex.edges].sort((a, b) => a.id - b.id);
  const faces = [...w.complex.faces].sort((a, b) => a.id - b.id);
  const ports = [...w.publicPorts].sort((a, b) => a.portId - b.portId);
  const warps = [...w.warpEdges].sort((a, b) =>
    a.driver !== b.driver ? a.driver - b.driver : a.target - b.target,
  );
  const protectedVertices = verts
    .map((v) => v.id)
    .filter((vid) => isVertexHumanProtected(w, vid));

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
    portValues: ports.map((p) => ({
      portId: p.portId,
      val: w.portValues[p.portId] ?? 0,
    })),
    warpEdges: warps.map((e) => ({ driver: e.driver, target: e.target })),
    protectedVertices,
  };
}

function replaySuite(name: string, init: WorldStateV9, steps: TraceStep[]): number {
  let w = init;
  let okCount = 0;

  for (const step of steps) {
    const op = decodeOp(step.op);
    const res = worldStep(step.cap, w, op);
    const exp = step.result;
    assert.equal(
      res.kind,
      exp.kind,
      `[${name} step ${step.index}] outcome mismatch: expected ${String(exp.kind)}, got ${res.kind}`,
    );

    switch (res.kind) {
      case 'ok':
        validateWorldWellFormed(res.world);
        assert.deepEqual(
          worldDigest(res.world),
          exp.digest,
          `[${name} step ${step.index}] post-step state digest diverged from Lean 4`,
        );
        w = res.world;
        okCount++;
        break;
      case 'rejectedUnknownPort':
        assert.equal(res.portId, exp.portId, `[${name} step ${step.index}]`);
        break;
      case 'rejectedPortOutOfRange':
        assert.equal(res.portId, exp.portId, `[${name} step ${step.index}]`);
        assert.equal(res.val, exp.val, `[${name} step ${step.index}]`);
        assert.equal(res.min, exp.minVal, `[${name} step ${step.index}]`);
        assert.equal(res.max, exp.maxVal, `[${name} step ${step.index}]`);
        break;
      case 'rejectedProtected':
        assert.equal(res.vertexId, exp.vertexId, `[${name} step ${step.index}]`);
        break;
      case 'rejectedStaleTopology':
        assert.equal(res.id, exp.id, `[${name} step ${step.index}]`);
        assert.equal(res.expected, exp.expected, `[${name} step ${step.index}]`);
        assert.equal(res.actual, exp.actual, `[${name} step ${step.index}]`);
        break;
      case 'rejectedWarpCycle':
        assert.deepEqual(res.edge, exp.edge, `[${name} step ${step.index}]`);
        break;
      case 'rejectedCapability':
      case 'rejectedInvalidSplit':
        break;
      default:
        assert.fail(`[${name} step ${step.index}] unexpected outcome ${res.kind}`);
    }
  }
  return okCount;
}

function findCargo(): string | null {
  const candidates = [
    process.env.HOME ? path.join(process.env.HOME, '.cargo', 'bin', 'cargo') : '',
    'cargo',
  ].filter(Boolean);
  for (const bin of candidates) {
    try {
      execFileSync(bin, ['--version'], { stdio: 'ignore' });
      return bin;
    } catch {
      // try next candidate
    }
  }
  return null;
}

console.log('=== mo2d v9.1 Lean 4 Golden Trace & 1,000-Step Differential Fuzz Parity Gate ===');

const tracePath = path.join(process.cwd(), 'verify', 'vectors', 'world_machine_trace.json');
assert.ok(fs.existsSync(tracePath), `Missing Lean 4 Golden Trace vector at ${tracePath}`);
const trace = JSON.parse(fs.readFileSync(tracePath, 'utf8')) as TraceJson;
assert.equal(trace.schemaVersion, 'mo2d-v9.1-lean-golden-trace-v1');
assert.equal(trace.randomFuzz.length, 1000);

const initWorld = buildInitialWorld(trace.initialWorld);
validateWorldWellFormed(initWorld);
assert.deepEqual(worldDigest(initWorld), trace.initialWorld.initialDigest, 'initialDigest mismatch');

const curatedOk = replaySuite('curated', initWorld, trace.curated);
const fuzzOk = replaySuite('randomFuzz', initWorld, trace.randomFuzz);
console.log(
  `[PASS] TS worldStep matched Lean 4 across ${trace.curated.length} curated (${curatedOk} ok) + ${trace.randomFuzz.length} fuzz (${fuzzOk} ok) steps`,
);

// Also verify duplicate SceneNode id rejection in TS validateWorldWellFormed
const dupSceneWorld: WorldStateV9 = {
  ...initWorld,
  scene: {
    ...initWorld.scene,
    children: [
      initWorld.scene.children[0],
      { ...initWorld.scene.children[1], id: initWorld.scene.children[0].id },
    ],
  },
};
assert.throws(
  () => validateWorldWellFormed(dupSceneWorld),
  /duplicate SceneNode id/,
  'validateWorldWellFormed must reject duplicate SceneNode ids',
);
console.log('[PASS] TS validateWorldWellFormed rejects duplicate SceneNode ids (SceneNode.idsNodup)');

const cargo = findCargo();
if (!cargo) {
  if (process.env.CI === '1' || process.env.MO2D_REQUIRE_CROSS_RUNTIME === '1') {
    throw new Error('cargo is required in CI / MO2D_REQUIRE_CROSS_RUNTIME mode for Rust trace parity');
  }
  console.log('[SKIP] cargo not available — skipped Rust gate_lean_trace_parity');
} else {
  execFileSync(cargo, ['test', '-p', 'mo2d-core', '--test', 'gate_lean_trace_parity', '--quiet'], {
    cwd: process.cwd(),
    stdio: 'inherit',
  });
  console.log('[PASS] Rust mo2d-core gate_lean_trace_parity matched Lean 4 across all 1,041 steps');
}
