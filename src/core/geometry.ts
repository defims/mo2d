// SPDX-License-Identifier: MIT OR Apache-2.0
import type {
  Arrangement,
  AttachmentEdge,
  BBox,
  LineageBucketMeta,
  MembranePortalPin,
  RbfWarpOp,
  RewriteRuleBinding,
  SplineNode,
  Stroke,
  Vec2,
} from './types.ts';

export function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-clamp(x, -20, 20)));
}

/**
 * v4.1 Polynomial Corner-Preserving Smooth-Min (smin):
 * Preserves exact Bezier corners outside |dA - dB| < k_b while smoothly fusing contact zones.
 */
export function evalSmoothMin(dA: number, dB: number, kb: number): { d: number; blendFactor: number } {
  if (kb <= 1e-4) {
    return dA <= dB ? { d: dA, blendFactor: 0 } : { d: dB, blendFactor: 1 };
  }
  const diff = Math.abs(dA - dB);
  const h = Math.max(0, kb - diff);
  const d = Math.min(dA, dB) - (h * h) / (4 * kb);
  const t = clamp(0.5 + 0.5 * ((dB - dA) / kb), 0, 1);
  return { d, blendFactor: 1 - t };
}

/**
 * Enforces ||v_j|| < sqrt(e) * sigma_j so Gaussian RBF warp remains a fold-free diffeomorphism (det J > 0).
 */
export function clampRbfDelta(delta: Vec2, sigma: number): Vec2 {
  const maxMag = 0.85 * Math.sqrt(Math.E) * Math.max(8, sigma);
  const mag = Math.hypot(delta.x, delta.y);
  if (mag <= maxMag || mag < 1e-6) return delta;
  const s = maxMag / mag;
  return { x: delta.x * s, y: delta.y * s };
}

/**
 * Evaluates inverse RBF diffeomorphism chain (W_1^-1 o ... o W_m^-1)(x) via 3-step fixed-point inversion.
 */
export function evalRbfInverseChain(pt: Vec2, warps: RbfWarpOp[] | undefined): Vec2 {
  if (!warps || warps.length === 0) return pt;
  let cur = { x: pt.x, y: pt.y };
  for (let wIdx = warps.length - 1; wIdx >= 0; wIdx--) {
    const w = warps[wIdx];
    const twoSigma2 = 2 * w.sigma * w.sigma;
    let est = { x: cur.x, y: cur.y };
    for (let iter = 0; iter < 3; iter++) {
      const dx = est.x - w.center.x;
      const dy = est.y - w.center.y;
      const weight = Math.exp(-(dx * dx + dy * dy) / twoSigma2);
      est = {
        x: cur.x - w.delta.x * weight,
        y: cur.y - w.delta.y * weight,
      };
    }
    cur = est;
  }
  return cur;
}

export function evalQuadRational(
  p0: Vec2,
  p1: Vec2,
  p2: Vec2,
  w: number,
  t: number
): Vec2 {
  const u = 1 - t;
  const b0 = u * u;
  const b1 = 2 * u * t * w;
  const b2 = t * t;
  const denom = b0 + b1 + b2 || 1;
  return {
    x: (b0 * p0.x + b1 * p1.x + b2 * p2.x) / denom,
    y: (b0 * p0.y + b1 * p1.y + b2 * p2.y) / denom,
  };
}

function getNodePos(n: SplineNode, usePrev: boolean): Vec2 {
  return usePrev ? { x: n.prevX, y: n.prevY } : { x: n.x, y: n.y };
}

export function evalSplinePoint(
  stroke: Stroke,
  u: number,
  usePrev = false
): { pos: Vec2; r: number } {
  const nodes = stroke.nodes;
  const count = nodes.length;
  if (count === 0) return { pos: { x: 0, y: 0 }, r: 4 };
  if (count === 1) {
    return { pos: getNodePos(nodes[0], usePrev), r: nodes[0].r };
  }
  const clamped = clamp(u, 0, 1);
  if (count === 2) {
    const a = getNodePos(nodes[0], usePrev);
    const b = getNodePos(nodes[1], usePrev);
    return {
      pos: { x: lerp(a.x, b.x, clamped), y: lerp(a.y, b.y, clamped) },
      r: lerp(nodes[0].r, nodes[1].r, clamped),
    };
  }

  const closed = isJordanLoop(stroke);
  const segCount = closed ? count : count - 1;
  const scaled = clamped * segCount;
  const segIdx = Math.min(segCount - 1, Math.floor(scaled));
  const localT = scaled - segIdx;

  const getAnchor = (idx: number): Vec2 => {
    const nA = nodes[(idx + count) % count];
    const nB = nodes[(idx + 1 + count) % count];
    const pA = getNodePos(nA, usePrev);
    const pB = getNodePos(nB, usePrev);
    return { x: (pA.x + pB.x) * 0.5, y: (pA.y + pB.y) * 0.5 };
  };

  if (!closed) {
    if (segIdx === 0) {
      const p0 = getNodePos(nodes[0], usePrev);
      const p1 = getNodePos(nodes[1], usePrev);
      const mid = { x: (p0.x + p1.x) * 0.5, y: (p0.y + p1.y) * 0.5 };
      return {
        pos: { x: lerp(p0.x, mid.x, localT), y: lerp(p0.y, mid.y, localT) },
        r: lerp(nodes[0].r, nodes[1].r, localT * 0.5),
      };
    }
    if (segIdx === segCount - 1) {
      const nPrev = nodes[count - 2];
      const nLast = nodes[count - 1];
      const pPrev = getNodePos(nPrev, usePrev);
      const pLast = getNodePos(nLast, usePrev);
      const mid = { x: (pPrev.x + pLast.x) * 0.5, y: (pPrev.y + pLast.y) * 0.5 };
      return {
        pos: { x: lerp(mid.x, pLast.x, localT), y: lerp(mid.y, pLast.y, localT) },
        r: lerp(nPrev.r, nLast.r, 0.5 + localT * 0.5),
      };
    }
  }

  const ctrlNode = nodes[(segIdx + 1) % count];
  const prevAnchor = closed ? getAnchor(segIdx) : getAnchor(segIdx - 1);
  const nextAnchor = closed ? getAnchor(segIdx + 1) : getAnchor(segIdx);
  const ctrl = getNodePos(ctrlNode, usePrev);
  const w = ctrlNode.w > 0 ? ctrlNode.w : 1;

  return {
    pos: evalQuadRational(prevAnchor, ctrl, nextAnchor, w, localT),
    r: ctrlNode.r,
  };
}

export function sampleSpline(
  stroke: Stroke,
  steps = 36,
  usePrev = false
): Array<{ x: number; y: number; r: number; u: number }> {
  const out: Array<{ x: number; y: number; r: number; u: number }> = [];
  const total = Math.max(4, steps);
  for (let i = 0; i <= total; i++) {
    const u = i / total;
    const { pos, r } = evalSplinePoint(stroke, u, usePrev);
    out.push({ x: pos.x, y: pos.y, r, u });
  }
  return out;
}

export function arcLength(stroke: Stroke, steps = 32): number {
  const pts = sampleSpline(stroke, steps);
  let len = 0;
  for (let i = 1; i < pts.length; i++) {
    len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  }
  return len;
}

/**
 * Predicate 1 (v4.1 Axiomatic Jordan Loop):
 * ||gamma_t(1) - gamma_t(0)||_2 <= max(eps, min(r(0), r(1)))
 */
export function isJordanLoop(stroke: Stroke): boolean {
  if (stroke.nodes.length < 3) return false;
  const first = stroke.nodes[0];
  const last = stroke.nodes[stroke.nodes.length - 1];
  const d = Math.hypot(last.x - first.x, last.y - first.y);
  const threshold = Math.max(3.0, Math.min(first.r, last.r) * 1.15);
  return d <= threshold;
}

export function evalCapsuleSDF(
  stroke: Stroke,
  pt: Vec2
): { dist: number; u: number; closest: Vec2; radius: number } {
  const pts = sampleSpline(stroke, 28);
  let bestDist = Infinity;
  let bestU = 0;
  let bestClosest: Vec2 = { x: pts[0]?.x ?? 0, y: pts[0]?.y ?? 0 };
  let bestRadius = pts[0]?.r ?? 4;

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l2 = dx * dx + dy * dy;
    const segT = l2 > 1e-6 ? clamp(((pt.x - a.x) * dx + (pt.y - a.y) * dy) / l2, 0, 1) : 0;
    const cx = a.x + segT * dx;
    const cy = a.y + segT * dy;
    const r = lerp(a.r, b.r, segT);
    const sdf = Math.hypot(pt.x - cx, pt.y - cy) - r;
    if (sdf < bestDist) {
      bestDist = sdf;
      bestU = lerp(a.u, b.u, segT);
      bestClosest = { x: cx, y: cy };
      bestRadius = r;
    }
  }
  return { dist: bestDist, u: bestU, closest: bestClosest, radius: bestRadius };
}

/**
 * Signed distance to a closed Jordan Loop (negative inside, positive outside).
 */
export function evalLoopSignedDistance(
  poly: Vec2[],
  stroke: Stroke,
  pt: Vec2
): number {
  let minEdgeDist = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l2 = dx * dx + dy * dy;
    const t = l2 > 1e-6 ? clamp(((pt.x - a.x) * dx + (pt.y - a.y) * dy) / l2, 0, 1) : 0;
    const d = Math.hypot(pt.x - (a.x + t * dx), pt.y - (a.y + t * dy));
    if (d < minEdgeDist) minEdgeDist = d;
  }
  const rAvg = stroke.nodes[0]?.r ?? 2;
  const inside = pointInLoop(poly, pt);
  return (inside ? -minEdgeDist : minEdgeDist) - rAvg * 0.65;
}

export function signedArea(pts: Vec2[]): number {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    area += a.x * b.y - b.x * a.y;
  }
  return area * 0.5;
}

export function computeBBox(pts: Vec2[]): BBox {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY };
}

export function pointWinding(poly: Vec2[], pt: Vec2): number {
  let wn = 0;
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    if (a.y <= pt.y) {
      if (b.y > pt.y && (b.x - a.x) * (pt.y - a.y) - (pt.x - a.x) * (b.y - a.y) > 0) {
        wn++;
      }
    } else if (b.y <= pt.y && (b.x - a.x) * (pt.y - a.y) - (pt.x - a.x) * (b.y - a.y) < 0) {
      wn--;
    }
  }
  return wn;
}

export function pointInLoop(poly: Vec2[], pt: Vec2): boolean {
  return pointWinding(poly, pt) !== 0;
}

export function segmentIntersect(a1: Vec2, a2: Vec2, b1: Vec2, b2: Vec2): Vec2 | null {
  const dax = a2.x - a1.x;
  const day = a2.y - a1.y;
  const dbx = b2.x - b1.x;
  const dby = b2.y - b1.y;
  const denom = dax * dby - day * dbx;
  if (Math.abs(denom) < 1e-6) return null;
  const dx = b1.x - a1.x;
  const dy = b1.y - a1.y;
  const t = (dx * dby - dy * dbx) / denom;
  const u = (dx * day - dy * dax) / denom;
  if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
    return { x: a1.x + t * dax, y: a1.y + t * day };
  }
  return null;
}

function fnv1aLineageBit(protoKey: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < protoKey.length; i++) {
    hash ^= protoKey.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash & 63;
}

export function formatLineageMask64(bitIndices: Iterable<number>): string {
  let mask = 0n;
  for (const bit of bitIndices) {
    mask |= 1n << BigInt(bit & 63);
  }
  return '0x' + mask.toString(16).padStart(16, '0');
}

export function matchesLineageQuery(maskHex: string | undefined, queryHex: string): boolean {
  if (!maskHex) return false;
  const mask = BigInt(maskHex);
  const query = BigInt(queryHex);
  return (mask & query) === query;
}

/**
 * Extracts the complete 2D Planar Arrangement A(S) -> v4.4 ECS Hypergraph, Lineage SoA & Nyquist Proxies.
 */
export function computeArrangement(strokes: Stroke[], zoom: number): Arrangement {
  const loops = new Set<string>();
  const loopPolygons = new Map<string, Vec2[]>();
  const loopBBoxes = new Map<string, BBox>();
  const windingSign = new Map<string, 1 | -1>();
  const containedBy = new Map<string, string[]>();
  const directParent = new Map<string, string | null>();
  const childrenOf = new Map<string, string[]>();
  const attachments: AttachmentEdge[] = [];
  const effectiveStiffness = new Map<string, number>();
  const loopScaleRatio = new Map<string, number>();

  for (const s of strokes) {
    containedBy.set(s.id, []);
    directParent.set(s.id, null);
    if (isJordanLoop(s)) {
      loops.add(s.id);
      childrenOf.set(s.id, []);
      const poly = sampleSpline(s, 36).map((p) => ({ x: p.x, y: p.y }));
      loopPolygons.set(s.id, poly);
      const bbox = computeBBox(poly);
      loopBBoxes.set(s.id, bbox);
      const area = signedArea(poly);
      windingSign.set(s.id, area >= 0 ? 1 : -1);
      // rho(l, z) = z * sqrt(area)
      loopScaleRatio.set(s.id, zoom * Math.sqrt(Math.max(1, Math.abs(area))));
    }
  }

  const sortedLoops = [...loops].sort((a, b) => {
    const ba = loopBBoxes.get(a)!;
    const bb = loopBBoxes.get(b)!;
    return (ba.maxX - ba.minX) * (ba.maxY - ba.minY) - (bb.maxX - bb.minX) * (bb.maxY - bb.minY);
  });

  for (const s of strokes) {
    const samplePts = sampleSpline(s, 10);
    const centroid = samplePts.reduce(
      (acc, p) => ({ x: acc.x + p.x / samplePts.length, y: acc.y + p.y / samplePts.length }),
      { x: 0, y: 0 }
    );
    const parents: string[] = [];
    for (const lid of sortedLoops) {
      if (lid === s.id) continue;
      const lBox = loopBBoxes.get(lid)!;
      if (
        centroid.x < lBox.minX ||
        centroid.x > lBox.maxX ||
        centroid.y < lBox.minY ||
        centroid.y > lBox.maxY
      ) {
        continue;
      }
      const lPoly = loopPolygons.get(lid)!;
      let insideCount = 0;
      for (const p of samplePts) {
        if (pointInLoop(lPoly, p)) insideCount++;
      }
      if (pointInLoop(lPoly, centroid) && insideCount >= Math.ceil(samplePts.length * 0.6)) {
        parents.push(lid);
      }
    }
    containedBy.set(s.id, parents);
    const immediate = parents[0] ?? null;
    directParent.set(s.id, immediate);
    if (immediate) {
      childrenOf.get(immediate)?.push(s.id);
    }
  }

  // Endpoint attachments (gamma_a(tau) ⊢ s_b)
  for (const wire of strokes) {
    if (loops.has(wire.id) || wire.nodes.length < 2) continue;
    const ends: Array<{ endIndex: 0 | 1; pt: Vec2 }> = [
      { endIndex: 0, pt: { x: wire.nodes[0].x, y: wire.nodes[0].y } },
      {
        endIndex: 1,
        pt: {
          x: wire.nodes[wire.nodes.length - 1].x,
          y: wire.nodes[wire.nodes.length - 1].y,
        },
      },
    ];
    for (const end of ends) {
      let bestTarget: string | null = null;
      let bestDist = 6;
      let bestU = 0;
      let bestPt = end.pt;
      for (const target of strokes) {
        if (target.id === wire.id) continue;
        const hit = evalCapsuleSDF(target, end.pt);
        if (hit.dist <= bestDist) {
          bestDist = hit.dist;
          bestTarget = target.id;
          bestU = hit.u;
          bestPt = hit.closest;
        }
      }
      if (bestTarget) {
        attachments.push({
          wireId: wire.id,
          endIndex: end.endIndex,
          targetId: bestTarget,
          targetU: bestU,
          point: bestPt,
        });
      }
    }
  }

  // Membrane Locality & Membrane Portal Pins (u* in [0, 1])
  const portalPins: MembranePortalPin[] = [];
  const forbiddenCrossWires = new Set<string>();
  const rewriteRules: RewriteRuleBinding[] = [];

  const wirePairs = new Map<string, { start?: AttachmentEdge; end?: AttachmentEdge }>();
  for (const att of attachments) {
    const pair = wirePairs.get(att.wireId) || {};
    if (att.endIndex === 0) pair.start = att;
    else pair.end = att;
    wirePairs.set(att.wireId, pair);
  }

  for (const [wireId, pair] of wirePairs.entries()) {
    const wire = strokes.find((s) => s.id === wireId);
    if (!wire) continue;
    const wireParent = directParent.get(wireId) ?? null;

    if (wire.isRewriteRuleWire && pair.start && pair.end) {
      if (loops.has(pair.start.targetId) && loops.has(pair.end.targetId)) {
        rewriteRules.push({
          wireId,
          leftLoopId: pair.start.targetId,
          rightLoopId: pair.end.targetId,
        });
      }
    }

    // Check if an endpoint attaches directly to a loop wall
    for (const endAtt of [pair.start, pair.end]) {
      if (!endAtt || !loops.has(endAtt.targetId)) continue;
      const targetLoopId = endAtt.targetId;
      const isInternalToLoop = wireParent === targetLoopId;
      const isExternalToLoop = (containedBy.get(targetLoopId) || []).includes(wireParent || '') || wireParent === directParent.get(targetLoopId);
      if (isInternalToLoop || isExternalToLoop) {
        let pin = portalPins.find(
          (p) => p.loopId === targetLoopId && Math.abs(p.u - endAtt.targetU) < 0.08
        );
        if (!pin) {
          pin = {
            loopId: targetLoopId,
            u: endAtt.targetU,
            point: endAtt.point,
            innerWireIds: [],
            outerWireIds: [],
          };
          portalPins.push(pin);
        }
        if (isInternalToLoop) pin.innerWireIds.push(wireId);
        else pin.outerWireIds.push(wireId);
      }
    }

    // Detect Membrane Locality violations (cross-hierarchy flying wires bypassing boundary membrane)
    if (pair.start && pair.end) {
      const pA = directParent.get(pair.start.targetId) ?? null;
      const pB = directParent.get(pair.end.targetId) ?? null;
      const touchesOwnWall =
        pair.start.targetId === wireParent || pair.end.targetId === wireParent;
      const bothSiblings = pA === wireParent && pB === wireParent;
      const parentToChild =
        pair.start.targetId === wireParent && pB === wireParent;
      const childToParent =
        pA === wireParent && pair.end.targetId === wireParent;
      const externalToLoopWall =
        (loops.has(pair.start.targetId) && directParent.get(pair.start.targetId) === wireParent) ||
        (loops.has(pair.end.targetId) && directParent.get(pair.end.targetId) === wireParent);

      if (!bothSiblings && !touchesOwnWall && !parentToChild && !childToParent && !externalToLoopWall) {
        forbiddenCrossWires.add(wireId);
      }
    }
  }

  // Scale-dependent stiffness lock k_eff(s | z) + RFC-002 v1.1 Nyquist SDF Proxy fallback
  const rhoTh = 95;
  const eps = 22;
  const nyquistProxyLoops = new Set<string>();
  const strokeById = new Map<string, Stroke>();
  for (const s of strokes) strokeById.set(s.id, s);

  for (const s of strokes) {
    const immediate = directParent.get(s.id);
    if (!immediate) {
      effectiveStiffness.set(s.id, s.stiffness);
    } else {
      const parentRatio = loopScaleRatio.get(immediate) ?? 200;
      const unlock = sigmoid((parentRatio - rhoTh) / eps);
      effectiveStiffness.set(s.id, clamp(1 - (1 - s.stiffness) * unlock, 0, 1));
    }
  }

  for (const lid of loops) {
    const rho = loopScaleRatio.get(lid) ?? 200;
    const keff = effectiveStiffness.get(lid) ?? 1;
    const children = childrenOf.get(lid) || [];
    let childSegCount = 0;
    for (const cid of children) {
      const cs = strokeById.get(cid);
      if (cs) childSegCount += Math.max(0, cs.nodes.length - 1);
    }
    if (keff >= 0.85 && children.length > 0 && (rho < 8 || (rho < 26 && childSegCount > 32))) {
      nyquistProxyLoops.add(lid);
    }
  }

  // RFC-001 v1.2 Lineage-Bucketed Flat SoA & 64-bit child_lineage_mask per parent loop
  const lineageBuckets = new Map<string, LineageBucketMeta>();
  const childLineageMasks = new Map<string, string>();
  let totalSegs = 0;
  for (const s of strokes) {
    totalSegs += Math.max(0, s.nodes.length - 1);
    const protoKey = s.protoId || s.label?.split('(')[0]?.trim() || s.id;
    let bucket = lineageBuckets.get(protoKey);
    if (!bucket) {
      bucket = {
        protoKey,
        bitIndex: fnv1aLineageBit(protoKey),
        instanceIds: [],
        sharedSegCount: Math.max(0, s.nodes.length - 1),
      };
      lineageBuckets.set(protoKey, bucket);
    }
    bucket.instanceIds.push(s.id);
  }
  for (const lid of loops) {
    const bits: number[] = [];
    for (const cid of childrenOf.get(lid) || []) {
      const cs = strokeById.get(cid);
      if (!cs) continue;
      const key = cs.protoId || cs.label?.split('(')[0]?.trim() || cs.id;
      const b = lineageBuckets.get(key);
      if (b) bits.push(b.bitIndex);
    }
    childLineageMasks.set(lid, formatLineageMask64(bits));
  }

  return {
    loops,
    loopPolygons,
    loopBBoxes,
    windingSign,
    containedBy,
    directParent,
    childrenOf,
    attachments,
    portalPins,
    forbiddenCrossWires,
    rewriteRules,
    effectiveStiffness,
    loopScaleRatio,
    lineageBuckets,
    childLineageMasks,
    nyquistProxyLoops,
    dirtySliceBytes: Math.min(4096, Math.max(64, totalSegs * 12)),
  };
}
