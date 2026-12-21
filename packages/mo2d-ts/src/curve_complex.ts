// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * mo2d v9.0 Axiom 1 — Pure 2D Curve Complex (`CurveComplex`).
 *
 * 1:1 TypeScript mirror of `formal/Mo2dV9/CurveComplex.lean` and `engine/src/v9/curve_complex.rs`:
 * - Exact integer fixed-point coordinates (`Scalar` safe integers) forming an Abelian deform group.
 * - Static strictly positive rational weight (`PosWeight > 0`).
 * - Unified `BilateralColor` optical fiber at edge endpoints.
 * - Shared-edge oriented `HalfEdge` boundaries on closed `Face` regions (`StrictFaceClosed`).
 * - Exact quadratic rational de Casteljau subdivision & atomic shared-edge splitting.
 */

export type VertexId = number;
export type EdgeId = number;
export type FaceId = number;
export type NodeId = number;
export type MatterId = number;
export type PortId = number;
export type AgentId = number;
export type BranchId = number;
export type Epoch = number;
export type Scalar = number;

export type RgbaF64 = [number, number, number, number];

export interface BilateralColor {
  readonly left: RgbaF64;
  readonly right: RgbaF64;
  readonly softness: number;
}

export function validateBilateralColor(c: BilateralColor, ctx = 'BilateralColor'): void {
  if (!Array.isArray(c.left) || c.left.length !== 4) {
    throw new Error(`${ctx}.left must be [r,g,b,a]`);
  }
  if (!Array.isArray(c.right) || c.right.length !== 4) {
    throw new Error(`${ctx}.right must be [r,g,b,a]`);
  }
  for (let i = 0; i < 4; i++) {
    if (!Number.isFinite(c.left[i]) || c.left[i] < 0) {
      throw new Error(`${ctx}.left[${i}] must be finite and >= 0, got ${c.left[i]}`);
    }
    if (!Number.isFinite(c.right[i]) || c.right[i] < 0) {
      throw new Error(`${ctx}.right[${i}] must be finite and >= 0, got ${c.right[i]}`);
    }
  }
  if (!Number.isFinite(c.softness) || c.softness < 0) {
    throw new Error(`${ctx}.softness must be finite and >= 0, got ${c.softness}`);
  }
}

export function createBilateralColor(
  left: RgbaF64,
  right: RgbaF64,
  softness: number,
): BilateralColor {
  const c: BilateralColor = {
    left: [left[0], left[1], left[2], left[3]],
    right: [right[0], right[1], right[2], right[3]],
    softness,
  };
  validateBilateralColor(c);
  return c;
}

export function lerpBilateralColor(
  a: BilateralColor,
  b: BilateralColor,
  u: number,
): BilateralColor {
  const t = Math.max(0, Math.min(1, u));
  const omt = 1 - t;
  const left: RgbaF64 = [
    a.left[0] * omt + b.left[0] * t,
    a.left[1] * omt + b.left[1] * t,
    a.left[2] * omt + b.left[2] * t,
    a.left[3] * omt + b.left[3] * t,
  ];
  const right: RgbaF64 = [
    a.right[0] * omt + b.right[0] * t,
    a.right[1] * omt + b.right[1] * t,
    a.right[2] * omt + b.right[2] * t,
    a.right[3] * omt + b.right[3] * t,
  ];
  return { left, right, softness: a.softness * omt + b.softness * t };
}

/** Strictly positive rational weight (`w > 0`). */
export interface PosWeight {
  readonly value: number;
}

export function createPosWeight(value: number): PosWeight {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`PosWeight must be finite and strictly > 0, got ${value}`);
  }
  return { value };
}

export function posWeightFromPosVal(posVal: number): PosWeight {
  if (!Number.isSafeInteger(posVal) || posVal < 0) {
    throw new Error(`posVal must be non-negative integer, got ${posVal}`);
  }
  return { value: posVal + 1 };
}

export interface Vertex {
  readonly id: VertexId;
  readonly x: Scalar;
  readonly y: Scalar;
  readonly rho: Scalar;
  readonly prevX: Scalar;
  readonly prevY: Scalar;
  readonly prevRho: Scalar;
  readonly topoEpoch: Epoch;
}

export function createVertex(id: VertexId, x: Scalar, y: Scalar, rho: Scalar, topoEpoch = 1): Vertex {
  return { id, x, y, rho, prevX: x, prevY: y, prevRho: rho, topoEpoch };
}

export interface VertexDelta {
  readonly dx: Scalar;
  readonly dy: Scalar;
  readonly drho: Scalar;
}

export const VERTEX_DELTA_ZERO: VertexDelta = Object.freeze({ dx: 0, dy: 0, drho: 0 });

export function negVertexDelta(d: VertexDelta): VertexDelta {
  return { dx: -d.dx, dy: -d.dy, drho: -d.drho };
}

export function addVertexDelta(a: VertexDelta, b: VertexDelta): VertexDelta {
  return { dx: a.dx + b.dx, dy: a.dy + b.dy, drho: a.drho + b.drho };
}

export function isZeroVertexDelta(d: VertexDelta): boolean {
  return d.dx === 0 && d.dy === 0 && d.drho === 0;
}

/** Exact Abelian snapshot-basis deform on a single vertex (`Vertex.deform`). */
export function deformVertexRecord(v: Vertex, d: VertexDelta, prevOnly: boolean): Vertex {
  if (prevOnly) {
    return {
      ...v,
      prevX: v.prevX + d.dx,
      prevY: v.prevY + d.dy,
      prevRho: v.prevRho + d.drho,
    };
  }
  return {
    ...v,
    x: v.x + d.dx,
    y: v.y + d.dy,
    rho: v.rho + d.drho,
    prevX: v.prevX + d.dx,
    prevY: v.prevY + d.dy,
    prevRho: v.prevRho + d.drho,
  };
}

export interface CurveEdge {
  readonly id: EdgeId;
  readonly vStart: VertexId;
  readonly vEnd: VertexId;
  readonly ctrlX: Scalar;
  readonly ctrlY: Scalar;
  readonly ctrlRho: Scalar;
  readonly posWeight: PosWeight;
  readonly colorStart: BilateralColor;
  readonly colorEnd: BilateralColor;
  readonly topoEpoch: Epoch;
}

export interface HalfEdge {
  readonly edge: EdgeId;
  readonly forward: boolean;
}

export function flipHalfEdge(he: HalfEdge): HalfEdge {
  return { edge: he.edge, forward: !he.forward };
}

export type FillStyle =
  | { readonly kind: 'solid'; readonly color: RgbaF64 }
  | { readonly kind: 'diffusionHarmonic' }
  | { readonly kind: 'matterTexture'; readonly matterId: MatterId };

export interface Face {
  readonly id: FaceId;
  readonly halfEdges: readonly HalfEdge[];
  readonly fill: FillStyle;
  readonly topoEpoch: Epoch;
}

export interface CurveComplex {
  readonly vertices: readonly Vertex[];
  readonly edges: readonly CurveEdge[];
  readonly faces: readonly Face[];
}

export function emptyCurveComplex(): CurveComplex {
  return { vertices: [], edges: [], faces: [] };
}

export function findVertex(cc: CurveComplex, vid: VertexId): Vertex | undefined {
  return cc.vertices.find((v) => v.id === vid);
}

export function findEdge(cc: CurveComplex, eid: EdgeId): CurveEdge | undefined {
  return cc.edges.find((e) => e.id === eid);
}

export function findFace(cc: CurveComplex, fid: FaceId): Face | undefined {
  return cc.faces.find((f) => f.id === fid);
}

export function halfEdgeStartVertex(cc: CurveComplex, he: HalfEdge): VertexId | undefined {
  const e = findEdge(cc, he.edge);
  if (!e) return undefined;
  return he.forward ? e.vStart : e.vEnd;
}

export function halfEdgeEndVertex(cc: CurveComplex, he: HalfEdge): VertexId | undefined {
  const e = findEdge(cc, he.edge);
  if (!e) return undefined;
  return he.forward ? e.vEnd : e.vStart;
}

export function deformComplexVertex(
  cc: CurveComplex,
  vid: VertexId,
  d: VertexDelta,
  prevOnly: boolean,
): CurveComplex {
  return {
    vertices: cc.vertices.map((v) => (v.id === vid ? deformVertexRecord(v, d, prevOnly) : v)),
    edges: cc.edges,
    faces: cc.faces,
  };
}

/** Check `StrictFaceClosed` (`Walk cc v0 v0 f.halfEdges`). */
export function isFaceStrictClosed(cc: CurveComplex, f: Face): boolean {
  if (f.halfEdges.length === 0) return false;
  const firstStart = halfEdgeStartVertex(cc, f.halfEdges[0]);
  let cursor = halfEdgeEndVertex(cc, f.halfEdges[0]);
  if (firstStart === undefined || cursor === undefined) return false;

  for (let i = 1; i < f.halfEdges.length; i++) {
    const s = halfEdgeStartVertex(cc, f.halfEdges[i]);
    const e = halfEdgeEndVertex(cc, f.halfEdges[i]);
    if (s === undefined || e === undefined || s !== cursor) {
      return false;
    }
    cursor = e;
  }
  return cursor === firstStart;
}

/** Validate all Axiom 1 invariants on `CurveComplex`. */
export function validateCurveComplex(cc: CurveComplex): void {
  const vids = new Set<VertexId>();
  for (const v of cc.vertices) {
    if (!Number.isSafeInteger(v.id) || v.id < 0) {
      throw new Error(`invalid VertexId ${v.id}`);
    }
    if (vids.has(v.id)) {
      throw new Error(`duplicate VertexId ${v.id}`);
    }
    vids.add(v.id);
    for (const val of [v.x, v.y, v.rho, v.prevX, v.prevY, v.prevRho]) {
      if (!Number.isSafeInteger(val)) {
        throw new Error(`vertex ${v.id} coordinate must be safe integer, got ${val}`);
      }
    }
  }

  const eids = new Set<EdgeId>();
  for (const e of cc.edges) {
    if (!Number.isSafeInteger(e.id) || e.id < 0) {
      throw new Error(`invalid EdgeId ${e.id}`);
    }
    if (eids.has(e.id)) {
      throw new Error(`duplicate EdgeId ${e.id}`);
    }
    eids.add(e.id);
    if (!vids.has(e.vStart)) {
      throw new Error(`edge ${e.id} references missing vStart ${e.vStart}`);
    }
    if (!vids.has(e.vEnd)) {
      throw new Error(`edge ${e.id} references missing vEnd ${e.vEnd}`);
    }
    createPosWeight(e.posWeight.value);
    validateBilateralColor(e.colorStart, `edge[${e.id}].colorStart`);
    validateBilateralColor(e.colorEnd, `edge[${e.id}].colorEnd`);
  }

  const fids = new Set<FaceId>();
  for (const f of cc.faces) {
    if (!Number.isSafeInteger(f.id) || f.id < 0) {
      throw new Error(`invalid FaceId ${f.id}`);
    }
    if (fids.has(f.id)) {
      throw new Error(`duplicate FaceId ${f.id}`);
    }
    fids.add(f.id);
    if (f.halfEdges.length === 0) {
      throw new Error(`face ${f.id} has empty halfEdges boundary`);
    }
    if (f.fill.kind === 'solid') {
      for (let i = 0; i < 4; i++) {
        const ch = f.fill.color[i];
        if (!Number.isFinite(ch) || ch < 0) {
          throw new Error(`face ${f.id} invalid solid fill channel ${i}: ${ch}`);
        }
      }
    }
    if (!isFaceStrictClosed(cc, f)) {
      throw new Error(`face ${f.id} violates StrictFaceClosed invariant`);
    }
  }
}

export interface RationalSplitData {
  readonly vMid: Vertex;
  readonly ctrl1: [Scalar, Scalar, Scalar];
  readonly ctrl2: [Scalar, Scalar, Scalar];
  readonly w1: PosWeight;
  readonly w2: PosWeight;
  readonly cMid: BilateralColor;
}

/** Exact quadratic rational de Casteljau subdivision at `u in (0, 1)`. */
export function computeRationalSplit(
  cc: CurveComplex,
  edgeId: EdgeId,
  u: number,
  newVertexId: VertexId,
): RationalSplitData {
  if (!Number.isFinite(u) || u <= 0 || u >= 1) {
    throw new Error(`split parameter u must be strictly in (0, 1), got ${u}`);
  }
  const orig = findEdge(cc, edgeId);
  if (!orig) throw new Error(`edge ${edgeId} not found`);
  const p0 = findVertex(cc, orig.vStart);
  const p2 = findVertex(cc, orig.vEnd);
  if (!p0 || !p2) throw new Error(`endpoints of edge ${edgeId} missing`);

  const w0 = 1.0;
  const w1Orig = orig.posWeight.value;
  const w2 = 1.0;
  const omt = 1.0 - u;

  const qaW = omt * w0 + u * w1Orig;
  const qbW = omt * w1Orig + u * w2;
  const midW = omt * qaW + u * qbW;

  const lerpH = (a0: number, a1: number, a2: number): [Scalar, Scalar, Scalar] => {
    const qa = (omt * w0 * a0 + u * w1Orig * a1) / qaW;
    const qb = (omt * w1Orig * a1 + u * w2 * a2) / qbW;
    const mid = (omt * qaW * qa + u * qbW * qb) / midW;
    return [Math.round(qa), Math.round(mid), Math.round(qb)];
  };

  const [c1x, mx, c2x] = lerpH(p0.x, orig.ctrlX, p2.x);
  const [c1y, my, c2y] = lerpH(p0.y, orig.ctrlY, p2.y);
  const [c1r, mr, c2r] = lerpH(p0.rho, orig.ctrlRho, p2.rho);

  const [, prevMx] = lerpH(p0.prevX, orig.ctrlX, p2.prevX);
  const [, prevMy] = lerpH(p0.prevY, orig.ctrlY, p2.prevY);
  const [, prevMr] = lerpH(p0.prevRho, orig.ctrlRho, p2.prevRho);

  const wLeft = createPosWeight(qaW / Math.sqrt(w0 * midW));
  const wRight = createPosWeight(qbW / Math.sqrt(midW * w2));

  const vMid: Vertex = {
    id: newVertexId,
    x: mx,
    y: my,
    rho: mr,
    prevX: prevMx,
    prevY: prevMy,
    prevRho: prevMr,
    topoEpoch: 1,
  };

  return {
    vMid,
    ctrl1: [c1x, c1y, c1r],
    ctrl2: [c2x, c2y, c2r],
    w1: wLeft,
    w2: wRight,
    cMid: lerpBilateralColor(orig.colorStart, orig.colorEnd, u),
  };
}

/** Rewrite a single oriented half-edge when `targetId` splits into `e1Id -> e2Id`. */
export function rewriteHalfEdgeForSplit(
  targetId: EdgeId,
  e1Id: EdgeId,
  e2Id: EdgeId,
  he: HalfEdge,
): HalfEdge[] {
  if (he.edge === targetId) {
    return he.forward
      ? [{ edge: e1Id, forward: true }, { edge: e2Id, forward: true }]
      : [{ edge: e2Id, forward: false }, { edge: e1Id, forward: false }];
  }
  return [he];
}

export function rewriteBoundaryForSplit(
  targetId: EdgeId,
  e1Id: EdgeId,
  e2Id: EdgeId,
  boundary: readonly HalfEdge[],
): HalfEdge[] {
  const out: HalfEdge[] = [];
  for (const he of boundary) {
    out.push(...rewriteHalfEdgeForSplit(targetId, e1Id, e2Id, he));
  }
  return out;
}

export function rewriteFaceForSplit(
  targetId: EdgeId,
  e1Id: EdgeId,
  e2Id: EdgeId,
  f: Face,
): Face {
  return {
    id: f.id,
    halfEdges: rewriteBoundaryForSplit(targetId, e1Id, e2Id, f.halfEdges),
    fill: f.fill,
    topoEpoch: f.topoEpoch + 1,
  };
}

/** Concrete `CurveComplex` atomic shared-edge split builder (`splitComplexEdge`). */
export function splitComplexEdge(
  cc: CurveComplex,
  orig: CurveEdge,
  vMid: Vertex,
  e1Id: EdgeId,
  e2Id: EdgeId,
  ctrl1: readonly [Scalar, Scalar, Scalar],
  ctrl2: readonly [Scalar, Scalar, Scalar],
  w1: PosWeight,
  w2: PosWeight,
  cMid: BilateralColor,
): CurveComplex {
  const e1: CurveEdge = {
    id: e1Id,
    vStart: orig.vStart,
    vEnd: vMid.id,
    ctrlX: ctrl1[0],
    ctrlY: ctrl1[1],
    ctrlRho: ctrl1[2],
    posWeight: w1,
    colorStart: orig.colorStart,
    colorEnd: cMid,
    topoEpoch: orig.topoEpoch + 1,
  };
  const e2: CurveEdge = {
    id: e2Id,
    vStart: vMid.id,
    vEnd: orig.vEnd,
    ctrlX: ctrl2[0],
    ctrlY: ctrl2[1],
    ctrlRho: ctrl2[2],
    posWeight: w2,
    colorStart: cMid,
    colorEnd: orig.colorEnd,
    topoEpoch: orig.topoEpoch + 1,
  };

  return {
    vertices: [vMid, ...cc.vertices],
    edges: [e1, e2, ...cc.edges.filter((e) => e.id !== orig.id)],
    faces: cc.faces.map((f) => rewriteFaceForSplit(orig.id, e1Id, e2Id, f)),
  };
}
