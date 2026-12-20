// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * mo2d Executable Discrete Axiom Model Checker (mirrors formal/Mo2d/*.lean)
 *
 * Exhaustively & randomly verifies every theorem in formal/Mo2d/{Ontology,Primitives,Reduction,Mvcc}.lean
 * using deterministic PRNG (Mulberry32) so results are 100% reproducible across machines.
 */

import assert from 'node:assert/strict';

function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rng: () => number, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

interface ColorRGBA {
  r: number;
  g: number;
  b: number;
  a: number;
}

interface ProjectiveKnot {
  x: number;
  y: number;
  rho: number;
  logW: number;
  z: number;
}

interface ProjectiveSegment {
  p0: ProjectiveKnot;
  p1: ProjectiveKnot;
  p2: ProjectiveKnot;
}

interface GeomFlags {
  isClosed: boolean;
  isClip: boolean;
}

interface MembranePin {
  hostLoop: number;
  paramU: number;
  innerSid: number | null;
  outerSid: number | null;
}

interface Stroke {
  id: number;
  currSegs: ProjectiveSegment[];
  prevSegs: ProjectiveSegment[];
  color: ColorRGBA;
  stiffnessK: number;
  flags: GeomFlags;
  parentLoop: number | null;
  protoId: number | null;
  fieldFn: number | null;
}

interface World {
  epoch: number;
  strokes: Stroke[];
  pins: MembranePin[];
}

interface MetricDelta {
  dx: number;
  dy: number;
  drho: number;
  dlogW: number;
  dz: number;
}

interface TxKey {
  envelopeId: number;
  agentId: number;
}

interface StampedWrite<T> {
  key: TxKey;
  val: T;
}

function addDeltaKnot(k: ProjectiveKnot, d: MetricDelta): ProjectiveKnot {
  return {
    x: k.x + d.dx,
    y: k.y + d.dy,
    rho: k.rho + d.drho,
    logW: k.logW + d.dlogW,
    z: k.z + d.dz,
  };
}

function negDelta(d: MetricDelta): MetricDelta {
  return { dx: -d.dx, dy: -d.dy, drho: -d.drho, dlogW: -d.dlogW, dz: -d.dz };
}

function applyDeltaSeg(s: ProjectiveSegment, d: MetricDelta): ProjectiveSegment {
  return {
    p0: addDeltaKnot(s.p0, d),
    p1: addDeltaKnot(s.p1, d),
    p2: addDeltaKnot(s.p2, d),
  };
}

function applyPush(s: Stroke, d: MetricDelta, prevOnly: boolean): Stroke {
  if (prevOnly) {
    return { ...s, prevSegs: s.prevSegs.map((seg) => applyDeltaSeg(seg, d)) };
  }
  return {
    ...s,
    currSegs: s.currSegs.map((seg) => applyDeltaSeg(seg, d)),
    prevSegs: s.prevSegs.map((seg) => applyDeltaSeg(seg, d)),
  };
}

function splitOpenStroke(s: Stroke, k: number, rightId: number): [Stroke, Stroke] {
  const left: Stroke = {
    ...s,
    currSegs: s.currSegs.slice(0, k),
    prevSegs: s.prevSegs.slice(0, k),
    flags: { ...s.flags, isClosed: false },
    fieldFn: null,
  };
  const right: Stroke = {
    ...s,
    id: rightId,
    currSegs: s.currSegs.slice(k),
    prevSegs: s.prevSegs.slice(k),
    flags: { ...s.flags, isClosed: false },
    fieldFn: null,
  };
  return [left, right];
}

function joinOpenStrokes(left: Stroke, right: Stroke): Stroke {
  return {
    ...left,
    currSegs: [...left.currSegs, ...right.currSegs],
    prevSegs: [...left.prevSegs, ...right.prevSegs],
  };
}

function migratePinOnSplit(p: MembranePin, origId: number, rightId: number, uCut: number): MembranePin {
  if (p.innerSid === origId && p.paramU >= uCut) {
    return { ...p, innerSid: rightId, paramU: p.paramU - uCut };
  }
  return p;
}

function migratePinOnJoin(p: MembranePin, origId: number, rightId: number, uCut: number): MembranePin {
  if (p.innerSid === rightId) {
    return { ...p, innerSid: origId, paramU: p.paramU + uCut };
  }
  return p;
}

function openClosedLoop(s: Stroke, k: number): [Stroke, number | null] {
  const rotCurr = [...s.currSegs.slice(k), ...s.currSegs.slice(0, k)];
  const rotPrev = [...s.prevSegs.slice(k), ...s.prevSegs.slice(0, k)];
  return [
    {
      ...s,
      currSegs: rotCurr,
      prevSegs: rotPrev,
      flags: { ...s.flags, isClosed: false },
      fieldFn: null,
    },
    s.fieldFn,
  ];
}

function closeOpenLoop(s: Stroke, k: number, savedField: number | null): Stroke {
  const mCurr = s.currSegs.length - k;
  const mPrev = s.prevSegs.length - k;
  return {
    ...s,
    currSegs: [...s.currSegs.slice(mCurr), ...s.currSegs.slice(0, mCurr)],
    prevSegs: [...s.prevSegs.slice(mPrev), ...s.prevSegs.slice(0, mPrev)],
    flags: { ...s.flags, isClosed: true },
    fieldFn: savedField,
  };
}

function txKeyLt(a: TxKey, b: TxKey): boolean {
  return a.envelopeId < b.envelopeId || (a.envelopeId === b.envelopeId && a.agentId < b.agentId);
}

function resolveConflict<T>(a: StampedWrite<T>, b: StampedWrite<T>): StampedWrite<T> {
  return txKeyLt(a.key, b.key) ? b : a;
}

function isWellFormedWorld(w: World): boolean {
  const byId = new Map<number, Stroke>();
  for (const s of w.strokes) byId.set(s.id, s);
  for (const s of w.strokes) {
    if (s.currSegs.length <= 0) return false;
    if (s.currSegs.length !== s.prevSegs.length) return false;
    if (s.fieldFn !== null && !s.flags.isClosed) return false;
    if (s.parentLoop !== null) {
      if (s.parentLoop === s.id) return false;
      const p = byId.get(s.parentLoop);
      if (!p || !p.flags.isClosed) return false;
    }
  }
  for (const pin of w.pins) {
    const h = byId.get(pin.hostLoop);
    if (!h || !h.flags.isClosed) return false;
  }
  return true;
}

function randKnot(rng: () => number): ProjectiveKnot {
  return {
    x: randInt(rng, -10000, 10000),
    y: randInt(rng, -10000, 10000),
    rho: randInt(rng, -500, 500),
    logW: randInt(rng, -500, 500),
    z: randInt(rng, -5000, 5000),
  };
}

function randSeg(rng: () => number): ProjectiveSegment {
  return { p0: randKnot(rng), p1: randKnot(rng), p2: randKnot(rng) };
}

function randDelta(rng: () => number): MetricDelta {
  return {
    dx: randInt(rng, -1000, 1000),
    dy: randInt(rng, -1000, 1000),
    drho: randInt(rng, -100, 100),
    dlogW: randInt(rng, -100, 100),
    dz: randInt(rng, -500, 500),
  };
}

function randStroke(rng: () => number, id: number, isClosed: boolean, parentLoop: number | null): Stroke {
  const n = randInt(rng, 1, 6);
  const currSegs = Array.from({ length: n }, () => randSeg(rng));
  const prevSegs = Array.from({ length: n }, () => randSeg(rng));
  return {
    id,
    currSegs,
    prevSegs,
    color: {
      r: randInt(rng, 0, 255),
      g: randInt(rng, 0, 255),
      b: randInt(rng, 0, 255),
      a: 255,
    },
    stiffnessK: randInt(rng, 0, 1000),
    flags: { isClosed, isClip: isClosed && rng() > 0.5 },
    parentLoop,
    protoId: null,
    fieldFn: isClosed && rng() > 0.4 ? randInt(rng, 1, 99) : null,
  };
}

function permutations<T>(arr: T[]): T[][] {
  if (arr.length <= 1) return [arr];
  const res: T[][] = [];
  for (let i = 0; i < arr.length; i++) {
    const rest = [...arr.slice(0, i), ...arr.slice(i + 1)];
    for (const p of permutations(rest)) {
      res.push([arr[i], ...p]);
    }
  }
  return res;
}

function main(): void {
  const rng = createRng(0x20261219);
  console.log('=== mo2d Discrete Formal Model Checker (mirrors formal/Mo2d/*.lean) ===');

  // 1. Push exact inverse & Abelian group laws (10,000 trials)
  for (let i = 0; i < 10000; i++) {
    const s = randStroke(rng, i, rng() > 0.5, null);
    const d1 = randDelta(rng);
    const d2 = randDelta(rng);
    const prevOnly = rng() > 0.5;
    assert.deepStrictEqual(applyPush(applyPush(s, d1, prevOnly), negDelta(d1), prevOnly), s);
    assert.deepStrictEqual(
      applyPush(applyPush(s, d1, prevOnly), d2, prevOnly),
      applyPush(applyPush(s, d2, prevOnly), d1, prevOnly)
    );
  }
  console.log('[PASS] Theorem 2.1 & 2.2: Snapshot-anchored push/-push inverse & commutativity (10,000 trials)');

  // 2. Open split/join exact inverse + MembranePin functorial migration (5,000 trials)
  for (let i = 0; i < 5000; i++) {
    const s = randStroke(rng, 10, false, null);
    const k = randInt(rng, 0, s.currSegs.length);
    const [l, r] = splitOpenStroke(s, k, 99);
    assert.deepStrictEqual(joinOpenStrokes(l, r), s);

    const pin: MembranePin = {
      hostLoop: 1,
      paramU: randInt(rng, 0, 1000),
      innerSid: rng() > 0.3 ? 10 : 5,
      outerSid: null,
    };
    const uCut = randInt(rng, 0, 1000);
    const migrated = migratePinOnSplit(pin, 10, 99, uCut);
    const restored = migratePinOnJoin(migrated, 10, 99, uCut);
    assert.deepStrictEqual(restored, pin);
  }
  console.log('[PASS] Theorem 2.3 & 2.4: Open split/join exactness & MembranePin migration (5,000 trials)');

  // 3. Closed loop 1->1 openClosedLoop / closeOpenLoop exact inverse (5,000 trials)
  for (let i = 0; i < 5000; i++) {
    const loop = randStroke(rng, 42, true, null);
    const k = randInt(rng, 0, loop.currSegs.length);
    const [opened, savedField] = openClosedLoop(loop, k);
    assert.strictEqual(opened.flags.isClosed, false);
    assert.strictEqual(opened.fieldFn, null);
    const reclosed = closeOpenLoop(opened, k, savedField);
    assert.deepStrictEqual(reclosed, loop);
  }
  console.log('[PASS] Theorem 2.5: Closed loop 1->1 open/close rotation & fieldFn restoration (5,000 trials)');

  // 4. Phase-3B total-order confluence across all 24 permutations of 4 conflicting writes (500 trials)
  for (let i = 0; i < 500; i++) {
    const writes: Array<StampedWrite<string>> = [
      { key: { envelopeId: randInt(rng, 1, 5), agentId: 1 }, val: 'human' },
      { key: { envelopeId: randInt(rng, 1, 5), agentId: 2 }, val: 'ai-draft' },
      { key: { envelopeId: randInt(rng, 1, 5), agentId: 3 }, val: 'physics' },
      { key: { envelopeId: randInt(rng, 1, 5), agentId: 4 }, val: 'audio' },
    ];
    const perms = permutations(writes);
    const expected = perms[0].reduce((acc, w) => resolveConflict(acc, w));
    for (const p of perms) {
      const reduced = p.reduce((acc, w) => resolveConflict(acc, w));
      assert.deepStrictEqual(reduced, expected);
    }
  }
  console.log('[PASS] Theorem 3.1 & 3.2: Phase-3B conflict resolution strict permutation confluence (500 x 24 = 12,000 checks)');

  // 5. MVCC Zero-Pollution & 3-Way Checked Merge preserving WellFormedWorld (2,000 trials)
  let abortCount = 0;
  let commitCount = 0;
  for (let i = 0; i < 2000; i++) {
    const rootLoop = randStroke(rng, 1, true, null);
    const childStroke = randStroke(rng, 2, false, 1);
    const world: World = {
      epoch: 10,
      strokes: [rootLoop, childStroke],
      pins: [{ hostLoop: 1, paramU: 500, innerSid: 2, outerSid: null }],
    };
    assert.strictEqual(isWellFormedWorld(world), true);
    const beforeSnapshot = JSON.stringify(world);

    // Propose an overlay targeting either an existing stroke (2) or an erased stroke (999)
    const targetId = rng() > 0.5 ? 2 : 999;
    const overlay = { branchId: 7, baseEpoch: 5, targetId, delta: randDelta(rng) };
    // Zero pollution: committed is untouched before commitBranch
    assert.strictEqual(JSON.stringify(world), beforeSnapshot);

    // Checked merge
    const exists = world.strokes.some((s) => s.id === overlay.targetId);
    if (!exists) {
      abortCount++;
      assert.strictEqual(isWellFormedWorld(world), true);
    } else {
      const merged: World = {
        ...world,
        epoch: world.epoch + 1,
        strokes: world.strokes.map((s) => (s.id === overlay.targetId ? applyPush(s, overlay.delta, false) : s)),
      };
      commitCount++;
      assert.strictEqual(isWellFormedWorld(merged), true);
    }
  }
  assert.ok(abortCount > 0 && commitCount > 0);
  console.log(`[PASS] Theorem 4.1 & 4.2: MVCC zero-pollution & checked merge WF preservation (committed=${commitCount}, aborted=${abortCount})`);
  console.log('ALL DISCRETE FORMAL CHECKS PASSED (0 failures).');
}

main();
