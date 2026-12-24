// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * Milestone M1 Acceptance & Determinism Gate — mo2d v9.0 Core Runtime (`WorldMachine` + `.mo2d/v9.0`).
 *
 * Mirrors `formal/Mo2dV9/` (all 5 Lean 4.14.0 modules) and `engine/tests/gate_v9_world_machine.rs`:
 * 1. Axiom 1 (`CurveComplex`): Abelian deform group, `PosWeight > 0`, shared-edge zero-gap seam,
 *    atomic `splitEdge` preserving `StrictFaceClosed`, and descending multi-split confluence.
 * 2. Axiom 2 (`SceneTree`): Inductive acyclicity, orthogonal visibility/blend/clip, invisible emits empty.
 * 3. Axiom 3 (`MatterLens`): `LawfulLens` laws + composition, `SimplexWeights` + `anchor_reproduction_exact`,
 *    `projectPositiveWeight`, and arbitrary-length `WarpDAG` cycle rejection (`k = 1, 2, 3, 5`).
 * 4. Axiom 4 (`CoCreateAndCaps`): `Coalesce -> SemanticDiff` bit-exactness, disjoint Human/AI commutativity,
 *    `human_protected_safety`, `topoEpoch` split conflict guard, MVCC `Branch` zero-pollution & checked merge,
 *    and `Builder` vs `Driver` `EncapsulatedAsset` isolation & upgrade preservation.
 * 5. `.mo2d/v9.0` serializer/validator: canonical byte-determinism, unknown-key passthrough,
 *    strict load-time invariant gates, and real atomic on-disk project-dir <-> `--BLOBS--` package round-trips.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  actionTimelineScrubLens,
  addVertexDelta,
  applyAssetScript,
  applyDeltaStream,
  blendScalars,
  buildSceneDigest,
  checkBlobName,
  coalesceDeltas,
  coalesceToSemanticDiff,
  collectSceneVisuals,
  composeLens,
  computeRationalSplit,
  createBilateralColor,
  createPosWeight,
  createSimplexWeights,
  createVertex,
  deformComplexVertex,
  deformVertexRecord,
  evalSparseTrackAt,
  evalSphereDualSelector,
  evalWeightedDelta,
  findEdge,
  findFace,
  findVertex,
  flipHalfEdge,
  frameSelectorLens,
  isKeyframeHumanProtected,
  mergeProtectedOp,
  MvccWorld,
  negVertexDelta,
  oneHotSimplex,
  packPackageBytes,
  posWeightFromPosVal,
  PROJECT_DOC_FILENAME,
  projectEdgeVisual,
  projectFaceVisual,
  projectPositiveWeight,
  rewriteHalfEdgeForSplit,
  setSceneBlend,
  setSceneVisible,
  skeletonAnglesLens,
  sphereLens,
  sphereToDualSelectors,
  splitEdgeMultiDescending,
  splitSequenceDescending,
  splitTwoDescending,
  stage3DCamPosLens,
  syncEpochsFromComplex,
  TICKS_PER_SECOND,
  timelineScrubLens,
  unpackPackageBytes,
  validateAndToposortWarpDag,
  validateWorldWellFormed,
  VERTEX_DELTA_ZERO,
  worldFromJsonString,
  worldRun,
  worldStep,
  worldToJsonBytes,
  type ActionTimelineMatter,
  type AssetOp,
  type CurveComplex,
  type DeformEvent,
  type EncapsulatedAsset,
  type FrameSelectorMatter,
  type LawfulLens,
  type Matter,
  type MultiSplitRequest,
  type PortSpec,
  type SceneNode,
  type SkeletonMatter,
  type SphereRigMatter,
  type Stage3DMatter,
  type TimelineMatter,
  type UnknownFields,
  type VertexDelta,
  type VisualLine,
  type WorldOp,
  type WorldStateV9,
} from '../packages/mo2d-ts/src/index.ts';

let passed = 0;

function runTest(name: string, fn: () => void): void {
  fn();
  passed++;
  console.log(`[PASS] ${name}`);
}

function makeSharedEdgeWorld(): WorldStateV9 {
  const bc = createBilateralColor([0.95, 0.85, 0.8, 1.0], [0.85, 0.65, 0.62, 1.0], 4.0);
  const v0 = createVertex(0, 0, 0, 100);
  const v1 = createVertex(1, 1000, -500, 100);
  const v2 = createVertex(2, 2000, 0, 100);
  const v3 = createVertex(3, 1000, 500, 100);

  const mkEdge = (id: number, vStart: number, vEnd: number, ctrlX: number, ctrlY: number) => ({
    id,
    vStart,
    vEnd,
    ctrlX,
    ctrlY,
    ctrlRho: 100,
    posWeight: createPosWeight(1.0),
    colorStart: bc,
    colorEnd: bc,
    topoEpoch: 1,
  });

  const complex: CurveComplex = {
    vertices: [v0, v1, v2, v3],
    edges: [
      mkEdge(0, 0, 1, 500, -300),
      mkEdge(1, 1, 2, 1500, -300),
      mkEdge(2, 0, 2, 1000, 0), // shared seam!
      mkEdge(3, 2, 3, 1500, 300),
      mkEdge(4, 3, 0, 500, 300),
    ],
    faces: [
      {
        id: 0,
        halfEdges: [
          { edge: 0, forward: true },
          { edge: 1, forward: true },
          { edge: 2, forward: false },
        ],
        fill: { kind: 'diffusionHarmonic' },
        topoEpoch: 1,
      },
      {
        id: 1,
        halfEdges: [
          { edge: 2, forward: true },
          { edge: 3, forward: true },
          { edge: 4, forward: true },
        ],
        fill: { kind: 'solid', color: [0.2, 0.4, 0.8, 1.0] },
        topoEpoch: 1,
      },
    ],
  };

  const scene: SceneNode = {
    id: 0,
    visible: true,
    opacity: 1000,
    blend: 'normal',
    clipFace: null,
    payload: { kind: 'empty' },
    children: [
      {
        id: 1,
        visible: true,
        opacity: 900,
        blend: 'multiply',
        clipFace: 0,
        payload: { kind: 'faces', faceIds: [0, 1] },
        children: [],
      },
      {
        id: 2,
        visible: true,
        opacity: 1000,
        blend: 'normal',
        clipFace: null,
        payload: { kind: 'edges', edgeIds: [0, 2, 4] },
        children: [],
      },
    ],
  };

  const sphere: SphereRigMatter = {
    kind: 'sphereRig',
    id: 10,
    yaw: 0,
    pitch: 0,
    roll: 250,
    anchorCount: 3,
    blendMode: { kind: 'isomorphic', weights: oneHotSimplex(3, 0) },
  };
  const skel: SkeletonMatter = {
    kind: 'skeleton',
    id: 20,
    numVariants: 3,
    activeVariant: 0,
    jointAngles: [0, 450],
    boneRadii: [120, 90],
    bendSigns: [true, false],
  };
  const timeline: TimelineMatter = {
    kind: 'timeline',
    id: 30,
    cursorTick: 0,
    durationTicks: TICKS_PER_SECOND * 2,
    looping: true,
  };
  const bmp: Matter = {
    kind: 'bitmap',
    id: 40,
    blobRef: 'tex/diffuse.bin',
    width: 64,
    height: 64,
  };

  const publicPorts: PortSpec[] = [
    {
      portId: 1,
      name: 'head.yaw',
      minVal: -1000,
      maxVal: 1000,
      domain: { kind: 'continuous' },
    },
    {
      portId: 2,
      name: 'body.pose_variant',
      minVal: 0,
      maxVal: 2,
      domain: { kind: 'discreteFin', count: 3 },
    },
  ];

  const asset: EncapsulatedAsset = {
    assetId: 100,
    name: '@std/avatar_sphere_head',
    privateComplex: complex,
    privateMatters: [sphere],
    publicPorts,
    portValues: { 1: 0, 2: 0 },
  };

  const w = syncEpochsFromComplex({
    complex,
    scene,
    matters: [sphere, skel, timeline, bmp],
    warpEdges: [{ driver: 10, target: 20 }],
    warpRank: { 10: 1, 20: 2, 30: 3 },
    assets: [asset],
    publicPorts,
    portValues: { 1: 0, 2: 0 },
    vertexTopoEpoch: {},
    edgeTopoEpoch: {},
    humanProtected: [],
    opLog: [],
  });
  validateWorldWellFormed(w);
  return w;
}

// Atomic temp+rename helper for Node.js project directory round-trip tests
function writeAtomic(filePath: string, bytes: Uint8Array): void {
  const dir = path.dirname(filePath);
  const tmp = path.join(dir, `.${path.basename(filePath)}.tmp-${process.pid}`);
  fs.writeFileSync(tmp, bytes);
  fs.renameSync(tmp, filePath);
}

function saveProjectDir(
  dir: string,
  world: WorldStateV9,
  blobs: ReadonlyArray<readonly [string, Uint8Array]>,
  unknown: UnknownFields,
): void {
  fs.mkdirSync(dir, { recursive: true });
  writeAtomic(path.join(dir, PROJECT_DOC_FILENAME), worldToJsonBytes(world, unknown));
  if (blobs.length > 0) {
    const assetsDir = path.join(dir, 'assets');
    fs.mkdirSync(assetsDir, { recursive: true });
    const sorted = [...blobs].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    for (const [name, data] of sorted) {
      checkBlobName(name);
      const target = path.join(assetsDir, name);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      writeAtomic(target, data);
    }
  }
}

function loadProjectDir(dir: string): {
  world: WorldStateV9;
  blobs: Array<[string, Uint8Array]>;
  unknown: UnknownFields;
} {
  const text = fs.readFileSync(path.join(dir, PROJECT_DOC_FILENAME), 'utf8');
  const { world, unknown } = worldFromJsonString(text);
  const assetsDir = path.join(dir, 'assets');
  const blobs: Array<[string, Uint8Array]> = [];
  const walk = (cur: string): void => {
    if (!fs.existsSync(cur)) return;
    const entries = fs.readdirSync(cur, { withFileTypes: true }).sort((a, b) =>
      a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
    );
    for (const entry of entries) {
      const full = path.join(cur, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        const rel = path.relative(assetsDir, full).split(path.sep).join('/');
        checkBlobName(rel);
        blobs.push([rel, new Uint8Array(fs.readFileSync(full))]);
      }
    }
  };
  walk(assetsDir);
  blobs.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return { world, blobs, unknown };
}

console.log('=== mo2d v9.0 Milestone M1 Deterministic Core Runtime Gate ===');

runTest('Axiom 1: Abelian snapshot-basis deform group, PosWeight > 0, and shared-edge split', () => {
  const w = makeSharedEdgeWorld();
  const v0 = findVertex(w.complex, 0)!;
  const a: VertexDelta = { dx: 125, dy: -340, drho: 15 };
  const b: VertexDelta = { dx: -40, dy: 200, drho: -5 };

  for (const prevOnly of [false, true]) {
    assert.deepEqual(deformVertexRecord(v0, VERTEX_DELTA_ZERO, prevOnly), v0);
    assert.deepEqual(
      deformVertexRecord(deformVertexRecord(v0, a, prevOnly), negVertexDelta(a), prevOnly),
      v0,
    );
    assert.deepEqual(
      deformVertexRecord(deformVertexRecord(v0, a, prevOnly), b, prevOnly),
      deformVertexRecord(deformVertexRecord(v0, b, prevOnly), a, prevOnly),
    );
    assert.deepEqual(
      deformVertexRecord(deformVertexRecord(v0, a, prevOnly), b, prevOnly),
      deformVertexRecord(v0, addVertexDelta(a, b), prevOnly),
    );
  }

  assert.throws(() => createPosWeight(0));
  assert.throws(() => createPosWeight(-1.5));
  assert.throws(() => createPosWeight(Number.NaN));
  assert.throws(() => createPosWeight(Number.POSITIVE_INFINITY));
  assert.ok(posWeightFromPosVal(0).value > 0);

  // splitEdge_preserves_shared_seam
  const he = { edge: 2, forward: true };
  const fwd = rewriteHalfEdgeForSplit(2, 10, 11, he);
  const revFromFwd = [...fwd].reverse().map(flipHalfEdge);
  const rev = rewriteHalfEdgeForSplit(2, 10, 11, flipHalfEdge(he));
  assert.deepEqual(revFromFwd, rev);

  // Atomic shared-edge split via worldStep
  const sd = computeRationalSplit(w.complex, 2, 0.4, 99);
  const res = worldStep('builder', w, {
    kind: 'splitEdge',
    targetId: 2,
    vMid: sd.vMid,
    e1Id: 20,
    e2Id: 21,
    ctrl1: sd.ctrl1,
    ctrl2: sd.ctrl2,
    w1: sd.w1,
    w2: sd.w2,
    cMid: sd.cMid,
  });
  assert.equal(res.kind, 'ok');
  const w2 = res.world;
  validateWorldWellFormed(w2);
  assert.equal(findEdge(w2.complex, 2), undefined);
  assert.ok(findEdge(w2.complex, 20));
  assert.ok(findEdge(w2.complex, 21));
  assert.deepEqual(w2.scene.children[1].payload, { kind: 'edges', edgeIds: [0, 20, 21, 4] });
  assert.equal(findFace(w2.complex, 0)!.halfEdges.length, 4);
  assert.equal(findFace(w2.complex, 1)!.halfEdges.length, 4);
});

runTest('Axiom 1/4: Descending multi-split confluence (list & WorldState shared-edge)', () => {
  const seq = [10, 20, 30, 40, 50, 60];
  const [s1, s2, s3] = splitTwoDescending(seq, 2, 4);
  assert.deepEqual([...s1, ...s2, ...s3], seq);

  const pAsc = splitSequenceDescending(seq, [1, 3, 5]);
  const pDesc = splitSequenceDescending(seq, [5, 3, 1]);
  const pMix = splitSequenceDescending(seq, [3, 1, 5, 3]);
  assert.deepEqual(pAsc, pDesc);
  assert.deepEqual(pAsc, pMix);
  assert.deepEqual(pAsc.flat(), seq);

  const w = makeSharedEdgeWorld();
  const reqA: MultiSplitRequest = { u: 0.25, vMidId: 101, eLeftId: 201, eRightId: 202 };
  const reqB: MultiSplitRequest = { u: 0.75, vMidId: 102, eLeftId: 203, eRightId: 204 };
  const resAB = splitEdgeMultiDescending('builder', w, 2, [reqA, reqB]);
  const resBA = splitEdgeMultiDescending('builder', w, 2, [reqB, reqA]);
  assert.equal(resAB.kind, 'ok');
  assert.equal(resBA.kind, 'ok');
  validateWorldWellFormed(resAB.world);
  assert.deepEqual(resAB.world, resBA.world);
  assert.equal(findFace(resAB.world.complex, 0)!.halfEdges.length, 5);
  assert.equal(findFace(resAB.world.complex, 1)!.halfEdges.length, 5);
});

runTest('Axiom 2: Inductive SceneTree orthogonality & invisible_node_emits_empty', () => {
  const w = makeSharedEdgeWorld();
  const s1 = setSceneVisible(w.scene, 1, false);
  assert.equal(s1.children[0].visible, false);
  assert.equal(s1.children[0].blend, 'multiply');
  assert.equal(s1.children[0].clipFace, 0);

  const s2 = setSceneBlend(s1, 1, 'screen');
  assert.equal(s2.children[0].visible, false);
  assert.equal(s2.children[0].blend, 'screen');
  assert.equal(s2.children[0].clipFace, 0);

  const resolve = (payload: SceneNode['payload']): VisualLine[] => {
    if (payload.kind === 'edges') {
      return payload.edgeIds.flatMap((id) => {
        const e = findEdge(w.complex, id);
        return e ? projectEdgeVisual(e) : [];
      });
    }
    if (payload.kind === 'faces') {
      return payload.faceIds.flatMap((id) => {
        const f = findFace(w.complex, id);
        return f ? projectFaceVisual(f) : [];
      });
    }
    return [];
  };

  assert.ok(collectSceneVisuals(w.scene, resolve).length > 0);
  const hiddenRoot = setSceneVisible(w.scene, 0, false);
  assert.deepEqual(collectSceneVisuals(hiddenRoot, resolve), []);
});

runTest('Axiom 3: LawfulLens laws + composition, SimplexWeights anchor exactness, WarpDAG acyclicity', () => {
  const rig: SphereRigMatter = {
    kind: 'sphereRig',
    id: 1,
    yaw: 120,
    pitch: -45,
    roll: 777,
    anchorCount: 3,
    blendMode: { kind: 'isomorphic', weights: oneHotSimplex(3, 1) },
  };
  assert.deepEqual(sphereLens.put(rig, sphereLens.get(rig)), rig);
  assert.deepEqual(sphereLens.get(sphereLens.put(rig, [300, -100])), [300, -100]);
  assert.deepEqual(
    sphereLens.put(sphereLens.put(rig, [1, 2]), [3, 4]),
    sphereLens.put(rig, [3, 4]),
  );
  assert.equal(sphereLens.put(rig, [300, -100]).roll, 777);

  const firstOfPair: LawfulLens<readonly [number, number], number> = {
    get: ([a]) => a,
    put: ([, b], a) => [a, b],
  };
  const composed = composeLens(sphereLens, firstOfPair);
  assert.deepEqual(composed.put(rig, composed.get(rig)), rig);
  assert.equal(composed.get(composed.put(rig, 555)), 555);
  assert.equal(composed.put(rig, 555).pitch, -45);
  assert.equal(composed.put(rig, 555).roll, 777);

  const skel: SkeletonMatter = {
    kind: 'skeleton',
    id: 2,
    numVariants: 2,
    activeVariant: 0,
    jointAngles: [10, 20],
    boneRadii: [5, 5],
    bendSigns: [true, false],
  };
  assert.deepEqual(skeletonAnglesLens.put(skel, skeletonAnglesLens.get(skel)), skel);

  const cam: Stage3DMatter = {
    kind: 'stage3D',
    id: 3,
    camX: 1,
    camY: 2,
    camZ: 3,
    camYaw: 4,
    camPitch: 5,
    focusDist: 100,
    zNear: 10,
  };
  assert.deepEqual(stage3DCamPosLens.put(cam, stage3DCamPosLens.get(cam)), cam);

  const tl: TimelineMatter = {
    kind: 'timeline',
    id: 4,
    cursorTick: 1000,
    durationTicks: TICKS_PER_SECOND,
    looping: true,
  };
  assert.deepEqual(timelineScrubLens.put(tl, timelineScrubLens.get(tl)), tl);

  assert.ok(projectPositiveWeight(createPosWeight(1.5), 100, 10).value > 0);
  assert.throws(() => projectPositiveWeight(createPosWeight(1.5), 10, 10));

  const anchors = [-12345, 0, 987654, -42];
  for (let i = 0; i < anchors.length; i++) {
    assert.equal(blendScalars(oneHotSimplex(anchors.length, i), anchors), anchors[i]);
  }
  assert.throws(() => createSimplexWeights([500, 499]));

  // WarpDAG arbitrary-length cycle rejection (k = 1, 2, 3, 5)
  assert.throws(() => validateAndToposortWarpDag([{ driver: 1, target: 1 }]));
  assert.throws(() =>
    validateAndToposortWarpDag([
      { driver: 1, target: 2 },
      { driver: 2, target: 1 },
    ]),
  );
  assert.throws(() =>
    validateAndToposortWarpDag([
      { driver: 1, target: 2 },
      { driver: 2, target: 3 },
      { driver: 3, target: 1 },
    ]),
  );
  assert.throws(() =>
    validateAndToposortWarpDag([
      { driver: 1, target: 2 },
      { driver: 2, target: 3 },
      { driver: 3, target: 4 },
      { driver: 4, target: 5 },
      { driver: 5, target: 1 },
    ]),
  );
  assert.deepEqual(
    validateAndToposortWarpDag([
      { driver: 1, target: 2 },
      { driver: 2, target: 3 },
      { driver: 1, target: 3 },
    ]),
    [1, 2, 3],
  );
});

runTest('Axiom 4: Coalesce -> SemanticDiff, human_protected_safety, MVCC Branch, Builder/Driver caps', () => {
  const w = makeSharedEdgeWorld();

  // Lossless drag coalescing (240 frames -> 1 exact net delta)
  const frames: VertexDelta[] = Array.from({ length: 240 }, (_, i) => ({
    dx: i % 2 === 0 ? 3 : -1,
    dy: 2,
    drho: i % 10 === 0 ? 1 : 0,
  }));
  const v0 = findVertex(w.complex, 0)!;
  assert.deepEqual(
    applyDeltaStream(v0, frames, false),
    deformVertexRecord(v0, coalesceDeltas(frames), false),
  );
  const events: DeformEvent[] = frames.map((delta) => ({
    author: 'human',
    vertexId: 0,
    delta,
    prevOnly: false,
  }));
  const diff = coalesceToSemanticDiff(events, w.complex, w.scene);
  assert.equal(diff.rawEventCount, 240);
  assert.equal(diff.entries.length, 1);
  assert.deepEqual(diff.entries[0].netDelta, coalesceDeltas(frames));
  assert.deepEqual(diff.entries[0].affectedFaces, [0, 1]);

  // Disjoint Human/AI commute
  const dH: VertexDelta = { dx: 50, dy: 10, drho: 0 };
  const dA: VertexDelta = { dx: -30, dy: 80, drho: 5 };
  assert.deepEqual(
    deformComplexVertex(deformComplexVertex(w.complex, 0, dH, false), 3, dA, false),
    deformComplexVertex(deformComplexVertex(w.complex, 3, dA, false), 0, dH, false),
  );

  // Stale topoEpoch & human_protected_safety
  assert.deepEqual(
    mergeProtectedOp(w.complex, () => 2, () => false, {
      author: 'ai',
      targetVertex: 0,
      expectedTopoEpoch: 1,
      delta: dA,
      prevOnly: false,
    }),
    { kind: 'rejectedStaleTopology', vid: 0, expected: 1, actual: 2 },
  );
  assert.deepEqual(
    mergeProtectedOp(w.complex, () => 1, (vid) => vid === 0, {
      author: 'ai',
      targetVertex: 0,
      expectedTopoEpoch: 1,
      delta: dA,
      prevOnly: false,
    }),
    { kind: 'rejectedProtected', vid: 0 },
  );

  // MVCC zero-pollution + checked merge
  const protStep = worldStep('builder', w, { kind: 'protectVertex', vertexId: 0 });
  assert.equal(protStep.kind, 'ok');
  const wProt = protStep.world;

  const mvcc = new MvccWorld(wProt);
  mvcc.forkBranch(1);
  mvcc.stepBranch(1, {
    kind: 'deformVertex',
    author: 'ai',
    vertexId: 0,
    expectedEpoch: 1,
    delta: dA,
    prevOnly: false,
  });
  assert.deepEqual(mvcc.committed, wProt);
  assert.deepEqual(mvcc.checkMergeBranch('builder', 1), {
    kind: 'rejectedProtected',
    vertexId: 0,
  });
  assert.deepEqual(mvcc.committed, wProt);

  mvcc.forkBranch(2);
  mvcc.stepBranch(2, {
    kind: 'deformVertex',
    author: 'ai',
    vertexId: 3,
    expectedEpoch: 1,
    delta: dA,
    prevOnly: false,
  });
  const merged = mvcc.checkMergeBranch('builder', 2);
  assert.equal(merged.kind, 'ok');
  validateWorldWellFormed(merged.world);
  assert.equal(findVertex(merged.world.complex, 3)!.x, 1000 - 30);

  // Builder vs Driver capability isolation + upgrade preservation
  const driverScript: WorldOp[] = [
    { kind: 'drivePort', portId: 1, val: 420 },
    { kind: 'drivePort', portId: 2, val: 2 },
    { kind: 'driveAssetPort', assetId: 100, portId: 1, val: -300 },
  ];
  const driven = worldRun('driver', w, driverScript);
  assert.equal(driven.kind, 'ok');
  assert.deepEqual(driven.world.complex, w.complex);
  assert.deepEqual(driven.world.scene, w.scene);
  assert.deepEqual(driven.world.warpEdges, w.warpEdges);
  assert.deepEqual(driven.world.publicPorts, w.publicPorts);
  assert.deepEqual(driven.world.assets[0].privateComplex, w.assets[0].privateComplex);

  // Driver cannot deform geometry or mutate WarpDAG
  assert.deepEqual(
    worldStep('driver', w, {
      kind: 'deformVertex',
      author: 'human',
      vertexId: 1,
      expectedEpoch: 1,
      delta: dH,
      prevOnly: false,
    }),
    { kind: 'rejectedCapability' },
  );

  // Asset upgrade preserves driver script
  const assetV1 = w.assets[0];
  const assetV2: EncapsulatedAsset = {
    ...assetV1,
    privateComplex: deformComplexVertex(assetV1.privateComplex, 1, { dx: 500, dy: 500, drho: 0 }, false),
  };
  const assetScript: AssetOp[] = [
    { kind: 'drivePort', portId: 1, val: 500 },
    { kind: 'drivePort', portId: 2, val: 1 },
  ];
  assert.ok(applyAssetScript('driver', assetV1, assetScript) !== null);
  const drivenV2 = applyAssetScript('driver', assetV2, assetScript);
  assert.ok(drivenV2 !== null);
  assert.deepEqual(drivenV2.privateComplex, assetV2.privateComplex);

  // SceneDigest
  const digest = buildSceneDigest(w);
  assert.deepEqual(digest.sharedEdges, [[2, [0, 1]]]);
  assert.equal(digest.sceneNodeCount, 3);
});

runTest('.mo2d/v9.0: Byte-determinism, unknown-key passthrough, dual containers & load-time gates', () => {
  const w = makeSharedEdgeWorld();
  const unknown: UnknownFields = [['vendor.customMeta', 'keep-me']];
  const blobs: Array<[string, Uint8Array]> = [
    ['tex/z.bin', new Uint8Array([9, 8, 7, 6])],
    ['tex/diffuse.bin', new Uint8Array([0, 1, 2, 3, 4, 5])],
  ];

  // Canonical JSON save -> load -> save byte-identical
  const jsonBytes1 = worldToJsonBytes(w, unknown);
  const jsonText = new TextDecoder().decode(jsonBytes1);
  const parsed = worldFromJsonString(jsonText);
  assert.deepEqual(parsed.world, w);
  assert.deepEqual(parsed.unknown, unknown);
  const jsonBytes2 = worldToJsonBytes(parsed.world, parsed.unknown);
  assert.deepEqual(jsonBytes1, jsonBytes2);

  // Package `--BLOBS--` canonical sorting & byte-identical round-trip
  const pkg1 = packPackageBytes(w, blobs, unknown);
  const unpacked = unpackPackageBytes(pkg1);
  assert.deepEqual(unpacked.world, w);
  assert.equal(unpacked.blobs[0][0], 'tex/diffuse.bin');
  assert.equal(unpacked.blobs[1][0], 'tex/z.bin');
  const pkg2 = packPackageBytes(unpacked.world, unpacked.blobs, unpacked.unknown);
  assert.deepEqual(pkg1, pkg2);

  // Real on-disk project directory <-> single-file `--BLOBS--` package round-trip
  const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'mo2d-v9-m1-'));
  try {
    const dirA = path.join(tmpBase, 'proj_a');
    const pkgFile = path.join(tmpBase, 'packed.mo2d');
    const dirB = path.join(tmpBase, 'proj_b');

    saveProjectDir(dirA, w, blobs, unknown);
    const loadedA = loadProjectDir(dirA);
    const packedBytes = packPackageBytes(loadedA.world, loadedA.blobs, loadedA.unknown);
    writeAtomic(pkgFile, packedBytes);

    const unpackedFile = unpackPackageBytes(new Uint8Array(fs.readFileSync(pkgFile)));
    saveProjectDir(dirB, unpackedFile.world, unpackedFile.blobs, unpackedFile.unknown);
    const loadedB = loadProjectDir(dirB);
    assert.deepEqual(loadedA, loadedB);
  } finally {
    fs.rmSync(tmpBase, { recursive: true, force: true });
  }

  // Strict load-time invariant rejection gates
  assert.throws(() => worldFromJsonString(jsonText.replace('"posWeight": 1', '"posWeight": 0')));
  assert.throws(() => worldFromJsonString(jsonText.replace('"posWeight": 1', '"posWeight": -2')));
  assert.throws(() => worldFromJsonString(jsonText.replace('"forward": false', '"forward": true')));
  assert.throws(() =>
    worldFromJsonString(jsonText.replace('"visible": true,', '"visible": true, "parentId": 0,')),
  );
  assert.throws(() =>
    worldFromJsonString(
      jsonText.replace(
        '"driver": 10,\n      "target": 20',
        '"driver": 10,\n      "target": 20\n    },\n    {\n      "driver": 20,\n      "target": 10',
      ),
    ),
  );
  assert.throws(() => worldFromJsonString(jsonText.replace('"clipFace": 0', '"clipFace": 999')));
});

runTest('v9.1 Multiverse ActionTimeline, FrameSelector LawfulLens, Sphere Dual-Selector & Acyclicity', () => {
  // 1. ActionTimeline & FrameSelector LawfulLens laws (GetPut / PutGet / PutPut)
  const mainTl: ActionTimelineMatter = {
    kind: 'actionTimeline',
    id: 100,
    name: 'main.global',
    parentOrigin: null,
    isMainDefault: true,
    cursorTick: 120,
    durationTicks: TICKS_PER_SECOND,
    looping: true,
    topoEpoch: 1,
  };
  assert.deepEqual(actionTimelineScrubLens.put(mainTl, actionTimelineScrubLens.get(mainTl)), mainTl);
  assert.equal(actionTimelineScrubLens.get(actionTimelineScrubLens.put(mainTl, 777)), 777);
  assert.deepEqual(
    actionTimelineScrubLens.put(actionTimelineScrubLens.put(mainTl, 10), 20),
    actionTimelineScrubLens.put(mainTl, 20),
  );

  const fs: FrameSelectorMatter = {
    kind: 'frameSelector',
    id: 101,
    name: 'selector.horizontal',
    targetTimeline: 100,
    frameTick: 500,
    weight: 800,
    minTick: 0,
    maxTick: TICKS_PER_SECOND,
  };
  assert.deepEqual(frameSelectorLens.put(fs, frameSelectorLens.get(fs)), fs);
  assert.deepEqual(frameSelectorLens.get(frameSelectorLens.put(fs, [250, 950])), [250, 950]);
  assert.deepEqual(
    frameSelectorLens.put(frameSelectorLens.put(fs, [100, 200]), [300, 400]),
    frameSelectorLens.put(fs, [300, 400]),
  );

  // 2. Relative-delta weighted summation exactness
  assert.equal(evalWeightedDelta(120, 450, 0), 120);
  assert.equal(evalWeightedDelta(120, 450, 1000), 570);
  assert.equal(evalWeightedDelta(120, -400, 500), -80);

  // 3. 3D Sphere Dual-Selector 180° Head Turn exactness + spherical cos(phi) polar contraction
  const restSel = sphereToDualSelectors(0, 0, 1000, 1000);
  assert.equal(restSel.frameH, 500);
  assert.equal(restSel.frameV, 500);
  assert.equal(restSel.weightH, 1000);
  assert.equal(restSel.weightV, 1000);
  assert.equal(restSel.weightCorr, 0);

  // Equator (pitch = 0): pure horizontal turn, zero corrective weight
  const eqSel = sphereToDualSelectors(1000, 0, 1000, 1000);
  assert.equal(eqSel.frameH, 1000);
  assert.equal(eqSel.weightH, 1000);
  assert.equal(eqSel.weightCorr, 0);
  assert.equal(evalSphereDualSelector(100, 250, eqSel.weightH, 0, eqSel.weightV, 99, eqSel.weightCorr), 350);

  // Pole (pitch = ±1000): cos(±90°) = 0 extinguishes horizontal overshoot!
  const poleSel = sphereToDualSelectors(1000, 1000, 1000, 1000);
  assert.equal(poleSel.weightH, 0);
  assert.equal(poleSel.weightV, 1000);
  assert.equal(poleSel.weightCorr, 1000);
  assert.equal(evalSphereDualSelector(100, 250, poleSel.weightH, -120, poleSel.weightV, 40, poleSel.weightCorr), 20);

  // H/V commutativity (`sphereDualSelector_commute`)
  assert.equal(
    evalSphereDualSelector(50, 300, 700, -180, 1000, 40, 500),
    evalSphereDualSelector(50, -180, 1000, 300, 700, 40, 500),
  );

  // 4. Canonical .mo2d/v9.0 round-trip with ActionTimeline + FrameSelector
  const base = makeSharedEdgeWorld();
  const childTl: ActionTimelineMatter = {
    kind: 'actionTimeline',
    id: 102,
    name: 'action.turn',
    parentOrigin: [100, 0],
    isMainDefault: false,
    cursorTick: 500,
    durationTicks: 1000,
    looping: false,
    topoEpoch: 1,
  };
  const selChild: FrameSelectorMatter = {
    kind: 'frameSelector',
    id: 103,
    name: 'selector.turn',
    targetTimeline: 102,
    frameTick: 500,
    weight: 850,
    minTick: 0,
    maxTick: 1000,
  };
  const mvWorld: WorldStateV9 = {
    ...base,
    matters: [...base.matters, mainTl, childTl, selChild],
  };
  validateWorldWellFormed(mvWorld);
  const bytes1 = worldToJsonBytes(mvWorld);
  const reparsed = worldFromJsonString(new TextDecoder().decode(bytes1));
  assert.deepEqual(reparsed.world, mvWorld);
  assert.deepEqual(worldToJsonBytes(reparsed.world), bytes1);

  // 5. Reject duplicate isMainDefault ActionTimeline
  const dupMain: WorldStateV9 = {
    ...mvWorld,
    matters: [
      ...mvWorld.matters,
      { ...childTl, id: 104, name: 'second.main', isMainDefault: true, parentOrigin: null },
    ],
  };
  assert.throws(() => validateWorldWellFormed(dupMain));

  // 6. Reject dangling FrameSelector targetTimeline
  const badTarget: WorldStateV9 = {
    ...mvWorld,
    matters: [...mvWorld.matters, { ...selChild, id: 105, targetTimeline: 9999 }],
  };
  assert.throws(() => validateWorldWellFormed(badTarget));

  // 7. Reject cross-timeline cycle (A forks from B, B forks from A)
  const cycA: ActionTimelineMatter = {
    kind: 'actionTimeline',
    id: 201,
    name: 'cyc.a',
    parentOrigin: [202, 0],
    isMainDefault: false,
    cursorTick: 0,
    durationTicks: 1000,
    looping: false,
    topoEpoch: 1,
  };
  const cycB: ActionTimelineMatter = {
    kind: 'actionTimeline',
    id: 202,
    name: 'cyc.b',
    parentOrigin: [201, 0],
    isMainDefault: false,
    cursorTick: 0,
    durationTicks: 1000,
    looping: false,
    topoEpoch: 1,
  };
  assert.throws(() => validateWorldWellFormed({ ...base, matters: [...base.matters, cycA, cycB] }));
});

runTest('v9.1 M6: Sparse Track<τ>, .heteromorphic => step, keyframe protection & .mo2d round-trip', () => {
  const base = makeSharedEdgeWorld();
  const tl: ActionTimelineMatter = {
    kind: 'actionTimeline',
    id: 300,
    name: 'HeadTurn_360',
    parentOrigin: null,
    isMainDefault: true,
    cursorTick: 0,
    durationTicks: 1000,
    looping: true,
    topoEpoch: 1,
  };
  let w: WorldStateV9 = { ...base, matters: [...base.matters, tl] };

  // 1. Continuous .isomorphic track (cubicBezier easing)
  const yawTarget = { kind: 'portValue', portId: 'head.yaw' } as const;
  let r = worldStep('builder', w, {
    kind: 'setTrackKeyframe',
    author: 'human',
    timelineId: 300,
    target: yawTarget,
    domain: 'isomorphic',
    keyframe: { tick: 0, value: { kind: 'scalar', value: -1000 }, easing: { kind: 'cubicBezier', x1: 420, y1: 0, x2: 580, y2: 1000 } },
  });
  assert.equal(r.kind, 'ok');
  if (r.kind !== 'ok') throw new Error('expected ok');
  w = r.world;

  r = worldStep('builder', w, {
    kind: 'setTrackKeyframe',
    author: 'human',
    timelineId: 300,
    target: yawTarget,
    domain: 'isomorphic',
    keyframe: { tick: 1000, value: { kind: 'scalar', value: 1000 }, easing: { kind: 'linear' } },
  });
  assert.equal(r.kind, 'ok');
  if (r.kind !== 'ok') throw new Error('expected ok');
  w = r.world;

  // 2. Discrete .heteromorphic track (SceneNode.visible front/back 180° handoff)
  const visTarget = { kind: 'sceneVisible', nodeId: 1 } as const;
  // Non-step easing on .heteromorphic MUST be rejected (heteromorphic_track_forces_step)
  const badEasing = worldStep('builder', w, {
    kind: 'setTrackKeyframe',
    author: 'human',
    timelineId: 300,
    target: visTarget,
    domain: 'heteromorphic',
    keyframe: { tick: 250, value: { kind: 'bool', value: true }, easing: { kind: 'linear' } },
  });
  assert.equal(badEasing.kind, 'rejectedInvalidTrack');

  r = worldStep('builder', w, {
    kind: 'setTrackKeyframe',
    author: 'human',
    timelineId: 300,
    target: visTarget,
    domain: 'heteromorphic',
    keyframe: { tick: 0, value: { kind: 'bool', value: false }, easing: { kind: 'step' } },
  });
  assert.equal(r.kind, 'ok');
  if (r.kind !== 'ok') throw new Error('expected ok');
  w = r.world;

  r = worldStep('builder', w, {
    kind: 'setTrackKeyframe',
    author: 'human',
    timelineId: 300,
    target: visTarget,
    domain: 'heteromorphic',
    keyframe: { tick: 250, value: { kind: 'bool', value: true }, easing: { kind: 'step' } },
  });
  assert.equal(r.kind, 'ok');
  if (r.kind !== 'ok') throw new Error('expected ok');
  w = r.world;

  // 3. Sparse track evaluation: exact anchors, smooth cubicBezier midpoint, zero-blend step hold
  const updatedTl = w.matters.find((m) => m.kind === 'actionTimeline' && m.id === 300);
  assert.ok(updatedTl && updatedTl.kind === 'actionTimeline' && updatedTl.tracks?.length === 2);
  const yawTrack = updatedTl.tracks![0];
  const visTrack = updatedTl.tracks![1];
  assert.deepEqual(evalSparseTrackAt(yawTrack, 0), { kind: 'scalar', value: -1000 });
  assert.deepEqual(evalSparseTrackAt(yawTrack, 500), { kind: 'scalar', value: 0 });
  assert.deepEqual(evalSparseTrackAt(yawTrack, 1000), { kind: 'scalar', value: 1000 });
  assert.deepEqual(evalSparseTrackAt(visTrack, 249), { kind: 'bool', value: false });
  assert.deepEqual(evalSparseTrackAt(visTrack, 250), { kind: 'bool', value: true });

  // 4. Keyframe-level human_protected_safety
  const addr = { timelineId: 300, targetKey: 'portValue:head.yaw', tick: 1000 } as const;
  r = worldStep('builder', w, { kind: 'protectKeyframe', author: 'human', address: addr, protected: true });
  assert.equal(r.kind, 'ok');
  if (r.kind !== 'ok') throw new Error('expected ok');
  w = r.world;
  assert.equal(isKeyframeHumanProtected(w, addr), true);

  // AI cannot overwrite, remove, or unlock a human-protected keyframe
  assert.equal(
    worldStep('builder', w, {
      kind: 'setTrackKeyframe',
      author: 'ai',
      timelineId: 300,
      target: yawTarget,
      domain: 'isomorphic',
      keyframe: { tick: 1000, value: { kind: 'scalar', value: 42 }, easing: { kind: 'linear' } },
    }).kind,
    'rejectedProtectedKeyframe',
  );
  assert.equal(
    worldStep('builder', w, {
      kind: 'removeTrackKeyframe',
      author: 'ai',
      timelineId: 300,
      targetKey: 'portValue:head.yaw',
      tick: 1000,
    }).kind,
    'rejectedProtectedKeyframe',
  );
  assert.equal(
    worldStep('builder', w, { kind: 'protectKeyframe', author: 'ai', address: addr, protected: false }).kind,
    'rejectedProtectedKeyframe',
  );

  // 5. Canonical .mo2d/v9.0 JSON byte-deterministic round-trip with tracks & humanProtectedKeyframes
  const bytes1 = worldToJsonBytes(w);
  const parsed = worldFromJsonString(new TextDecoder().decode(bytes1));
  assert.deepEqual(parsed.world, w);
  assert.deepEqual(worldToJsonBytes(parsed.world), bytes1);

  // Human can update & unprotect cleanly
  r = worldStep('builder', w, {
    kind: 'setTrackKeyframe',
    author: 'human',
    timelineId: 300,
    target: yawTarget,
    domain: 'isomorphic',
    keyframe: { tick: 1000, value: { kind: 'scalar', value: 900 }, easing: { kind: 'linear' } },
  });
  assert.equal(r.kind, 'ok');
  if (r.kind !== 'ok') throw new Error('expected ok');
  r = worldStep('builder', r.world, { kind: 'protectKeyframe', author: 'human', address: addr, protected: false });
  assert.equal(r.kind, 'ok');
  if (r.kind !== 'ok') throw new Error('expected ok');
  assert.equal(isKeyframeHumanProtected(r.world, addr), false);
});

console.log(`ALL ${passed} MILESTONE M1+M6 v9.1 CORE RUNTIME & FORMAT GATES PASSED.`);
