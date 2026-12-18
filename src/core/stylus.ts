// SPDX-License-Identifier: MIT OR Apache-2.0
import { commitThreePhase } from './commit.ts';
import {
  arcLength,
  clamp,
  computeArrangement,
  evalCapsuleSDF,
  evalLoopSignedDistance,
  evalSplinePoint,
  isJordanLoop,
  sampleSpline,
  segmentIntersect,
} from './geometry.ts';
import {
  bindStrokeToCurveSkinning,
  bindStrokeToManifoldSphere,
  stepCurveSkinningLoops,
  stepManifoldBundles,
} from './physics.ts';
import type {
  GhostStroke,
  SplineNode,
  Stroke,
  StrokeOp,
  TransactionEnvelope,
  Vec2,
  WorldState,
} from './types.ts';
import { evaluateWast } from './wast.ts';

export interface StylusExecutionResult {
  applied: number;
  ghosts: number;
  messages: string[];
  errors: string[];
  envelopes: TransactionEnvelope[];
  lastStrokeId?: string;
}

const FRACTION_KEYWORDS: Record<string, number> = {
  start: 0,
  quarter: 0.25,
  mid: 0.5,
  three_quarter: 0.75,
  end: 1,
};

export function parseFractionToken(raw: string): number | null {
  const tok = raw.trim().toLowerCase();
  if (tok in FRACTION_KEYWORDS) return FRACTION_KEYWORDS[tok];
  const n = Number(tok);
  return Number.isFinite(n) ? n : null;
}

export function formatFractionKeyword(u: number): string {
  const clamped = clamp(u, 0, 1);
  for (const [k, v] of Object.entries(FRACTION_KEYWORDS)) {
    if (Math.abs(clamped - v) <= 0.035) return k;
  }
  return clamped.toFixed(2);
}

function makeNode(x: number, y: number, r = 2.4, w = 1): SplineNode {
  return { x, y, prevX: x, prevY: y, r, w, pinned: false };
}

function stripSigil(id: string): string {
  return id.trim().replace(/^[$@]/, '');
}

function strokeCentroid(s: Stroke): Vec2 {
  if (s.nodes.length === 0) return { x: 0, y: 0 };
  const pts = sampleSpline(s, 12);
  let sx = 0;
  let sy = 0;
  for (const p of pts) {
    sx += p.x;
    sy += p.y;
  }
  return { x: sx / pts.length, y: sy / pts.length };
}

export function evalFrenetAt(
  guide: Stroke,
  u: number
): { pos: Vec2; tangent: Vec2; normal: Vec2; radius: number } {
  const uc = clamp(u, 0, 1);
  const center = evalSplinePoint(guide, uc);
  const pMinus = evalSplinePoint(guide, Math.max(0, uc - 0.025)).pos;
  const pPlus = evalSplinePoint(guide, Math.min(1, uc + 0.025)).pos;
  let tx = pPlus.x - pMinus.x;
  let ty = pPlus.y - pMinus.y;
  const len = Math.hypot(tx, ty);
  if (len > 1e-5) {
    tx /= len;
    ty /= len;
  } else {
    tx = 1;
    ty = 0;
  }
  const normal = { x: -ty, y: tx };
  const radius = Math.max(6, center.r * 3.2);
  return { pos: center.pos, tangent: { x: tx, y: ty }, normal, radius };
}

function projectPointToFrenet(
  guide: Stroke,
  pt: Vec2
): { u: number; n: number; closest: Vec2; scaleR: number; dist: number } {
  const hit = evalCapsuleSDF(guide, pt);
  const frame = evalFrenetAt(guide, hit.u);
  const dx = pt.x - frame.pos.x;
  const dy = pt.y - frame.pos.y;
  const nSigned = (dx * frame.normal.x + dy * frame.normal.y) / Math.max(1, frame.radius);
  return {
    u: hit.u,
    n: nSigned,
    closest: hit.closest,
    scaleR: frame.radius,
    dist: Math.hypot(dx, dy),
  };
}

function findStrokeRef(
  state: WorldState,
  ref: string,
  focusLoopId?: string
): Stroke | undefined {
  const cleaned = ref.trim();
  if (!cleaned) return undefined;
  const bare = stripSigil(cleaned);

  const exact = state.strokes.find((s) => s.id === bare || s.id === cleaned);
  if (exact) return exact;

  // Support dotted alias path: $head.brow or $head.jaw or $head.center
  if (bare.includes('.')) {
    const [headPart, ...rest] = bare.split('.');
    const tail = rest.join('.').toLowerCase();
    const parent =
      state.strokes.find((s) => s.id === headPart) ||
      state.strokes.find((s) => (s.label || '').toLowerCase().includes(headPart.toLowerCase())) ||
      (focusLoopId ? state.strokes.find((s) => s.id === focusLoopId) : undefined);

    if (parent) {
      const childIds = state.arrangement.childrenOf.get(parent.id) || [];
      for (const cid of childIds) {
        const cs = state.strokes.find((s) => s.id === cid);
        if (!cs) continue;
        const lbl = (cs.label || '').toLowerCase();
        if (cs.id.toLowerCase().includes(tail) || lbl.includes(tail)) {
          return cs;
        }
      }
      if (
        tail === 'contour' ||
        tail === 'wall' ||
        tail === 'jaw' ||
        tail === 'center' ||
        tail === 'brow' ||
        tail === 'on_collide' ||
        tail.includes('trigger') ||
        tail.includes('synth')
      ) {
        return parent;
      }
    }
  }

  const lower = bare.toLowerCase();
  if (focusLoopId) {
    const childIds = state.arrangement.childrenOf.get(focusLoopId) || [];
    for (const cid of childIds) {
      const cs = state.strokes.find((s) => s.id === cid);
      if (cs && ((cs.label || '').toLowerCase().includes(lower) || cs.id.toLowerCase().includes(lower))) {
        return cs;
      }
    }
  }

  return state.strokes.find(
    (s) =>
      s.id.toLowerCase().includes(lower) ||
      (s.label || '').toLowerCase().includes(lower)
  );
}

function findCrossPoint(
  g1: Stroke,
  g2: Stroke
): { point: Vec2; u1: number; u2: number } | null {
  const pts1 = sampleSpline(g1, 28);
  const pts2 = sampleSpline(g2, 28);
  for (let i = 0; i < pts1.length - 1; i++) {
    for (let j = 0; j < pts2.length - 1; j++) {
      const hit = segmentIntersect(pts1[i], pts1[i + 1], pts2[j], pts2[j + 1]);
      if (hit) {
        const l1 = Math.hypot(pts1[i + 1].x - pts1[i].x, pts1[i + 1].y - pts1[i].y) || 1;
        const l2 = Math.hypot(pts2[j + 1].x - pts2[j].x, pts2[j + 1].y - pts2[j].y) || 1;
        const t1 = Math.hypot(hit.x - pts1[i].x, hit.y - pts1[i].y) / l1;
        const t2 = Math.hypot(hit.x - pts2[j].x, hit.y - pts2[j].y) / l2;
        return {
          point: hit,
          u1: pts1[i].u + t1 * (pts1[i + 1].u - pts1[i].u),
          u2: pts2[j].u + t2 * (pts2[j + 1].u - pts2[j].u),
        };
      }
    }
  }
  return null;
}

function reflectAcrossGuide(
  pt: Vec2,
  guide: Stroke,
  parentBundleYaw = 0
): Vec2 {
  const proj = projectPointToFrenet(guide, pt);
  const frame = evalFrenetAt(guide, proj.u);
  const dx = pt.x - frame.pos.x;
  const dy = pt.y - frame.pos.y;
  const alongT = dx * frame.tangent.x + dy * frame.tangent.y;
  const alongN = dx * frame.normal.x + dy * frame.normal.y;
  // Perspective foreshortening compression on mirrored side when inside a 3D manifold loop
  const foreshortenScale = clamp(1 - Math.abs(parentBundleYaw) * 0.24, 0.68, 1);
  return {
    x: frame.pos.x + alongT * frame.tangent.x - alongN * foreshortenScale * frame.normal.x,
    y: frame.pos.y + alongT * frame.tangent.y - alongN * foreshortenScale * frame.normal.y,
  };
}

function resolveAnchorExpr(
  state: WorldState,
  expr: string,
  focusLoopId?: string
): { pos: Vec2; mirrorGuide?: Stroke; foreshortenYaw: number } | null {
  const trimmed = expr.trim();

  // cross($g1, $g2)
  const crossMatch = trimmed.match(/^cross\(\s*([^,]+?)\s*,\s*([^)]+?)\s*\)$/i);
  if (crossMatch) {
    const g1 = findStrokeRef(state, crossMatch[1], focusLoopId);
    const g2 = findStrokeRef(state, crossMatch[2], focusLoopId);
    if (g1 && g2) {
      const hit = findCrossPoint(g1, g2);
      if (hit) return { pos: hit.point, foreshortenYaw: 0 };
      return { pos: evalSplinePoint(g1, 0.5).pos, foreshortenYaw: 0 };
    }
  }

  // mirror($target, across=$guide)
  const mirrorMatch = trimmed.match(/^mirror\(\s*([^,]+?)\s*,\s*across\s*=\s*([^)]+?)\s*\)$/i);
  if (mirrorMatch) {
    const target = findStrokeRef(state, mirrorMatch[1], focusLoopId);
    const guide = findStrokeRef(state, mirrorMatch[2], focusLoopId);
    if (target && guide) {
      const parentId = state.arrangement.directParent.get(guide.id) || focusLoopId;
      const parent = parentId ? state.strokes.find((s) => s.id === parentId) : undefined;
      const yaw = parent?.manifoldBundle?.yaw ?? 0;
      const c = strokeCentroid(target);
      return {
        pos: reflectAcrossGuide(c, guide, yaw),
        mirrorGuide: guide,
        foreshortenYaw: yaw,
      };
    }
  }

  // center_of($loop)
  const centerMatch = trimmed.match(/^center_of\(\s*([^)]+?)\s*\)$/i);
  if (centerMatch) {
    const loop = findStrokeRef(state, centerMatch[1], focusLoopId);
    if (loop) {
      const box = state.arrangement.loopBBoxes.get(loop.id);
      if (box) {
        return {
          pos: { x: (box.minX + box.maxX) * 0.5, y: (box.minY + box.maxY) * 0.5 },
          foreshortenYaw: 0,
        };
      }
      return { pos: strokeCentroid(loop), foreshortenYaw: 0 };
    }
  }

  // canvas(u, n)
  const canvasMatch = trimmed.match(/^canvas\(\s*([^,)]+?)(?:\s*,\s*([^)]+?))?\s*\)$/i);
  if (canvasMatch) {
    const uVal = parseFractionToken(canvasMatch[1]);
    const nVal = canvasMatch[2] !== undefined ? parseFractionToken(canvasMatch[2]) : 0.5;
    if (uVal !== null && nVal !== null) {
      return {
        pos: {
          x: (uVal - 0.5) * 480,
          y: (nVal - 0.5) * 320,
        },
        foreshortenYaw: 0,
      };
    }
  }

  // $guide(u, n) or $guide(u=quarter, n=0.0)
  const guideCoordMatch = trimmed.match(/^([^(]+)\(\s*([^)]+?)\s*\)$/);
  if (guideCoordMatch) {
    const guide = findStrokeRef(state, guideCoordMatch[1], focusLoopId);
    if (guide) {
      const parts = guideCoordMatch[2].split(',').map((p) => p.trim());
      let uVal = 0.5;
      let nVal = 0;
      for (let i = 0; i < parts.length; i++) {
        const part = parts[i];
        const kv = part.match(/^([un])\s*=\s*(.+)$/i);
        if (kv) {
          const parsed = parseFractionToken(kv[2]);
          if (parsed !== null) {
            if (kv[1].toLowerCase() === 'u') uVal = parsed;
            else nVal = parsed;
          }
        } else {
          const parsed = parseFractionToken(part);
          if (parsed !== null) {
            if (i === 0) uVal = parsed;
            else if (i === 1) nVal = parsed;
          }
        }
      }
      const frame = evalFrenetAt(guide, uVal);
      return {
        pos: {
          x: frame.pos.x + frame.normal.x * (nVal * frame.radius),
          y: frame.pos.y + frame.normal.y * (nVal * frame.radius),
        },
        foreshortenYaw: 0,
      };
    }
  }

  // Direct stroke center fallback
  const direct = findStrokeRef(state, trimmed, focusLoopId);
  if (direct) {
    return { pos: strokeCentroid(direct), foreshortenYaw: 0 };
  }
  return null;
}

function buildSeedTemplateNodes(seedName: string, center: Vec2): { nodes: SplineNode[]; stiffness: number; color: string; label: string; fillColor?: string } {
  const key = stripSigil(seedName).toLowerCase();
  if (key.includes('eye')) {
    const rx = 14;
    const ry = 8;
    const pts: Array<[number, number, number]> = [
      [-rx, 0, 2.2],
      [0, -ry, 2.8],
      [rx, 0, 2.2],
      [0, ry * 0.75, 1.8],
      [-rx, 0, 2.2],
    ];
    return {
      nodes: pts.map(([dx, dy, r]) => makeNode(center.x + dx, center.y + dy, r, 1.0)),
      stiffness: 0.72,
      color: '#e2e8f0',
      fillColor: 'rgba(248, 250, 252, 0.14)',
      label: `Forked ${seedName}`,
    };
  }
  if (key.includes('head') || key.includes('circle') || key.includes('loop')) {
    const rx = key.includes('head') ? 46 : 20;
    const ry = key.includes('head') ? 54 : 20;
    const nodes: SplineNode[] = [];
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      nodes.push(makeNode(center.x + Math.cos(a) * rx, center.y + Math.sin(a) * ry, 2.4, 1));
    }
    return {
      nodes,
      stiffness: key.includes('head') ? 0.78 : 0.65,
      color: '#38bdf8',
      fillColor: 'rgba(56, 189, 248, 0.1)',
      label: `Forked ${seedName}`,
    };
  }
  return {
    nodes: [
      makeNode(center.x - 16, center.y, 2.2, 1),
      makeNode(center.x, center.y - 6, 2.6, 1),
      makeNode(center.x + 16, center.y, 2.2, 1),
    ],
    stiffness: 0.45,
    color: '#34d399',
    label: `Forked ${seedName}`,
  };
}

function chooseFocusLoop(state: WorldState, focusId?: string): Stroke | undefined {
  if (focusId) {
    const direct = state.strokes.find((s) => s.id === focusId);
    if (direct && state.arrangement.loops.has(direct.id)) return direct;
    const parentId = state.arrangement.directParent.get(focusId);
    if (parentId) {
      const parent = state.strokes.find((s) => s.id === parentId);
      if (parent) return parent;
    }
  }
  const loops = state.strokes.filter((s) => state.arrangement.loops.has(s.id));
  return (
    loops.find((l) => l.manifoldBundle && (state.arrangement.childrenOf.get(l.id)?.length || 0) > 0) ||
    loops.find((l) => (state.arrangement.childrenOf.get(l.id)?.length || 0) > 0) ||
    loops[0]
  );
}

/**
 * RFC-005 §2 Input Side: Exports compact (<150 tokens) Textual Spatial Digest
 * so LLMs inspect topology, foreshortening, guide crossings, and clearances without raster pixels.
 */
export function generateTextualSpatialDigest(state: WorldState, focusId?: string): string {
  const focus = chooseFocusLoop(state, focusId);
  if (!focus) {
    return [
      `# Focus: root_canvas (strokes=${state.strokes.length}, loops=0)`,
      `# Field Guides: NONE`,
      `# Children: ${state.strokes.slice(0, 4).map((s) => `$${s.id}`).join(', ') || 'NONE'}`,
      `# Active Warnings: NONE`,
    ].join('\n');
  }

  const box = state.arrangement.loopBBoxes.get(focus.id);
  const loopWidth = box ? Math.max(24, box.maxX - box.minX) : 120;
  const loopHeight = box ? Math.max(24, box.maxY - box.minY) : 120;
  const loopRadius = 0.5 * Math.min(loopWidth, loopHeight);
  const childIds = state.arrangement.childrenOf.get(focus.id) || [];
  const children = childIds
    .map((id) => state.strokes.find((s) => s.id === id))
    .filter((s): s is Stroke => Boolean(s));

  const compassSuffix = focus.manifoldBundle
    ? `, compass=(yaw:${focus.manifoldBundle.yaw >= 0 ? '+' : ''}${focus.manifoldBundle.yaw.toFixed(2)}, pitch:${focus.manifoldBundle.pitch >= 0 ? '+' : ''}${focus.manifoldBundle.pitch.toFixed(2)})`
    : '';
  const lines: string[] = [
    `# Focus: loop $${focus.id} (${focus.label || focus.id}${compassSuffix})`,
  ];

  // Identify open curves as intrinsic basis guides (or use focus wall if none)
  const guides = children.filter((s) => !state.arrangement.loops.has(s.id)).slice(0, 4);
  if (guides.length === 0) guides.push(focus);

  lines.push(`# Field Guides (Intrinsic Basis - Math Pre-computed by Engine):`);
  const yaw = focus.manifoldBundle?.yaw ?? 0;
  const leftGain = clamp(1 + yaw * 0.32, 0.65, 1.35);
  const rightGain = clamp(1 - yaw * 0.32, 0.65, 1.35);
  for (let i = 0; i < guides.length; i++) {
    const g = guides[i];
    const len = arcLength(g, 16);
    const p0 = evalSplinePoint(g, 0).pos;
    const pMid = evalSplinePoint(g, 0.5).pos;
    const p1 = evalSplinePoint(g, 1).pos;
    const chord = Math.hypot(p1.x - p0.x, p1.y - p0.y) || 1;
    const signedBend =
      ((pMid.x - p0.x) * (p1.y - p0.y) - (pMid.y - p0.y) * (p1.x - p0.x)) / (chord * chord);
    let crossNote = '';
    if (i > 0) {
      const hit = findCrossPoint(guides[0], g);
      if (hit) {
        crossNote = `, cross($${guides[0].id}, $${g.id}) [u=${hit.u1.toFixed(2)}]`;
      }
    }
    lines.push(
      `  guide $${g.id} : arc_len=${len.toFixed(1)}, bend=${signedBend >= 0 ? '+' : ''}${signedBend.toFixed(2)}, foreshorten(L=${leftGain.toFixed(2)}x, R=${rightGain.toFixed(2)}x)${crossNote}`
    );
  }

  const warnings: string[] = [];
  const focusPoly = state.arrangement.loopPolygons.get(focus.id);
  const primaryGuide = guides[0];

  lines.push(`# Children (projected onto nearest guide (u, n)):`);
  const displayChildren = children.slice(0, 6);
  if (displayChildren.length === 0) {
    lines.push(`  (empty loop — draw or fork into $${focus.id})`);
  }
  for (const c of displayChildren) {
    const cCenter = strokeCentroid(c);
    const proj = projectPointToFrenet(primaryGuide, cCenter);
    const cPts = sampleSpline(c, 10);
    let minSpanX = Infinity;
    let maxSpanX = -Infinity;
    for (const p of cPts) {
      if (p.x < minSpanX) minSpanX = p.x;
      if (p.x > maxSpanX) maxSpanX = p.x;
    }
    const relScale = clamp((maxSpanX - minSpanX) / loopWidth, 0.05, 1.0);
    let clearanceTag = '[SAFE]';
    if (focusPoly) {
      let maxSdf = -Infinity;
      for (const p of cPts) {
        const sdf = evalLoopSignedDistance(focusPoly, focus, p);
        if (sdf > maxSdf) maxSdf = sdf;
      }
      const clearanceR = -maxSdf / Math.max(8, loopRadius * 0.25);
      if (clearanceR < 0) {
        clearanceTag = `[BREACH ${clearanceR.toFixed(2)}r]`;
        warnings.push(`[OVERLAP: $${c.id} breaches $${focus.id} at u=${proj.u.toFixed(2)}]`);
      } else {
        clearanceTag = `min_clearance=${clearanceR.toFixed(2)}r [SAFE]`;
      }
    }
    const kind = state.arrangement.loops.has(c.id) ? 'loop  ' : 'stroke';
    lines.push(
      `  ${kind} $${c.id} : at $${primaryGuide.id}(u=${formatFractionKeyword(proj.u)}, n=${proj.n >= 0 ? '+' : ''}${proj.n.toFixed(2)}), scale=${relScale.toFixed(2)}, ${clearanceTag}`
    );
  }

  if (state.arrangement.forbiddenCrossWires.size > 0) {
    warnings.push(`[MEMBRANE: ${state.arrangement.forbiddenCrossWires.size} cross-boundary wire(s)]`);
  }
  lines.push(`# Active Warnings: ${warnings.length > 0 ? warnings.join(' ') : 'NONE'}`);
  return lines.join('\n');
}

function nextUniqueStrokeId(state: WorldState, requested: string): string {
  const base = stripSigil(requested) || `stylus_${state.nextOrder}`;
  if (!state.strokes.some((s) => s.id === base)) return base;
  let k = 2;
  while (state.strokes.some((s) => s.id === `${base}_${k}`)) k++;
  return `${base}_${k}`;
}

function pushGhostProposal(
  state: WorldState,
  nodes: SplineNode[],
  stiffness: number,
  color: string,
  reason: string,
  opts?: {
    ghostTag?: string;
    envelope?: TransactionEnvelope;
    sourceStrokeId?: string;
  }
): void {
  const id = `ghost_stylus_${state.nextOrder++}`;
  const g: GhostStroke = {
    id,
    ghostTag: opts?.ghostTag,
    envelope: opts?.envelope,
    sourceStrokeId: opts?.sourceStrokeId,
    nodes: nodes.map((n) => ({ ...n })),
    stiffness,
    color,
    reason,
  };
  state.ghosts.push(g);
}

/**
 * Parses a single v6.0 SF stylus command (`push`/`-push`, `draw`, `fork`, `erase`, `snap`, `unsnap`, `split`, `join`,
 * plus legacy `cut` alias, with optional `?` and `#tag`) directly into a `TransactionEnvelope`.
 */
export function parseStylusLineToEnvelope(
  rawLine: string,
  envelopeId = 1
): { envelope?: TransactionEnvelope; error?: string } {
  const raw = rawLine.trim();
  if (!raw || raw.startsWith('#') || raw.startsWith('//')) {
    return { error: 'Empty or comment line' };
  }
  const isGhost = raw.startsWith('?');
  let line = (isGhost ? raw.slice(1) : raw).trim();
  let ghostTag: string | undefined;
  const tagMatch = line.match(/\s+#([A-Za-z0-9_.-]+)$/);
  if (tagMatch) {
    ghostTag = tagMatch[1];
    line = line.slice(0, tagMatch.index).trim();
  }
  const opWord = line.split(/\s+/)[0]?.toLowerCase();

  if (opWord === 'push' || opWord === '-push') {
    const sign = opWord === '-push' ? -1 : 1;
    const m = line.match(
      /^-?push\s+(\S+)\s+at\(\s*([^)]+?)\s*\)\s+vec\(\s*([^)]+?)\s*\)(?:\s+rad\s*=\s*([0-9.+-]+))?$/i
    );
    if (!m) return { error: 'Invalid push syntax' };
    const [, targetRaw, uRaw, vecRaw, radRaw] = m;
    const prevOnly = targetRaw.endsWith('.prev') || targetRaw.endsWith('.prev_ghost');
    const target = targetRaw.endsWith('.prev_ghost')
      ? targetRaw.slice(0, -'.prev_ghost'.length)
      : targetRaw.endsWith('.prev')
        ? targetRaw.slice(0, -'.prev'.length)
        : targetRaw;
    const uVal = parseFractionToken(uRaw);
    if (uVal === null) return { error: `Invalid u=${uRaw}` };
    let dtVal = 0;
    let dnVal = 0;
    let dzVal = 0;
    let drVal = 0;
    const vecParts = vecRaw.split(',').map((p) => p.trim());
    const hasFourPositional = vecParts.length >= 4 && !vecParts.some((p) => p.includes('='));
    for (let i = 0; i < vecParts.length; i++) {
      const kv = vecParts[i].match(/^(dt|dn|dz|dr)\s*=\s*(.+)$/i);
      if (kv) {
        const v = Number(kv[2]);
        if (Number.isFinite(v)) {
          const k = kv[1].toLowerCase();
          if (k === 'dt') dtVal = v;
          else if (k === 'dn') dnVal = v;
          else if (k === 'dz') dzVal = v;
          else drVal = v;
        }
      } else {
        const v = Number(vecParts[i]);
        if (Number.isFinite(v)) {
          if (i === 0) dtVal = v;
          else if (i === 1) dnVal = v;
          else if (hasFourPositional) {
            if (i === 2) dzVal = v;
            else if (i === 3) drVal = v;
          } else if (i === 2) {
            drVal = v;
          }
        }
      }
    }
    const sigmaRad = clamp(radRaw ? Number(radRaw) : 0.35, 0.08, 1.5);
    return {
      envelope: {
        envelopeId,
        isGhost,
        ghostTag,
        op: {
          kind: 'push',
          target,
          atU: uVal,
          deltaTnzr: [dtVal * sign, dnVal * sign, dzVal * sign, drVal * sign],
          sigmaRad,
          prevOnly,
        },
      },
    };
  }

  if (opWord === 'draw') {
    const m = line.match(
      /^draw\s+(\S+)(?:\s+into\s+(\S+))?\s+on\s+(\S+)\s+\[([^\]]+)\](\s+closed)?$/i
    );
    if (!m) return { error: 'Invalid draw syntax' };
    const [, rawId, intoRef, guideRef, ptsRaw, closedFlag] = m;
    const tupleMatches = [...ptsRaw.matchAll(/\(\s*([^,]+?)\s*,\s*([^,)]+?)(?:\s*,\s*([^)]+?))?\s*\)/g)];
    if (tupleMatches.length < 2) return { error: 'draw requires >= 2 (u, n) tuples' };
    const anchors: Array<{ u: number; n: number; r: number }> = [];
    for (const tm of tupleMatches) {
      const uVal = parseFractionToken(tm[1]);
      const nVal = parseFractionToken(tm[2]);
      const rVal = tm[3] !== undefined ? Number(tm[3]) : 2.2;
      if (uVal === null || nVal === null || !Number.isFinite(rVal)) {
        return { error: 'Invalid (u, n, r) tuple values' };
      }
      anchors.push({ u: uVal, n: nVal, r: clamp(rVal, 0.35, 24) });
    }
    return {
      envelope: {
        envelopeId,
        isGhost,
        ghostTag,
        op: {
          kind: 'draw',
          newId: stripSigil(rawId),
          parentLoop: intoRef,
          guideBasis: guideRef,
          anchors,
          closed: Boolean(closedFlag),
        },
      },
    };
  }

  if (opWord === 'fork') {
    const m = line.match(
      /^fork\s+(\S+)\s+as\s+(\S+)(?:\s+into\s+(\S+))?(?:\s+at\s+(.+))?$/i
    );
    if (!m) return { error: 'Invalid fork syntax' };
    const [, srcRef, newIdRaw, intoRef, anchorExpr] = m;
    return {
      envelope: {
        envelopeId,
        isGhost,
        ghostTag,
        op: {
          kind: 'fork',
          protoId: srcRef,
          newId: stripSigil(newIdRaw),
          parentLoop: intoRef,
          atAnchor: anchorExpr,
        },
      },
    };
  }

  if (opWord === 'erase') {
    const m = line.match(/^erase\s+(\S+)$/i);
    if (!m) return { error: 'Invalid erase syntax' };
    return {
      envelope: {
        envelopeId,
        isGhost,
        ghostTag,
        op: {
          kind: 'erase',
          target: m[1],
        },
      },
    };
  }

  if (opWord === 'snap') {
    const m = line.match(/^snap\s+(\S+)\s*->\s*(\S+)$/i);
    if (!m) return { error: 'Invalid snap syntax' };
    const [, leftRaw, rightRaw] = m;
    let source = leftRaw;
    let sourceEnd: 'start' | 'end' = 'end';
    if (leftRaw.toLowerCase().endsWith('.start')) {
      sourceEnd = 'start';
      source = leftRaw.slice(0, -'.start'.length);
    } else if (leftRaw.toLowerCase().endsWith('.end')) {
      sourceEnd = 'end';
      source = leftRaw.slice(0, -'.end'.length);
    }
    let target = rightRaw;
    let pinHint: number | undefined;
    const dotIdx = rightRaw.lastIndexOf('.');
    if (dotIdx > 0) {
      const candidateFrac = parseFractionToken(rightRaw.slice(dotIdx + 1));
      if (candidateFrac !== null) {
        target = rightRaw.slice(0, dotIdx);
        pinHint = candidateFrac;
      }
    }
    return {
      envelope: {
        envelopeId,
        isGhost,
        ghostTag,
        op: {
          kind: 'snap',
          source,
          sourceEnd,
          target,
          pinHint,
        },
      },
    };
  }

  if (opWord === 'unsnap') {
    const m = line.match(/^unsnap\s+(\S+)$/i);
    if (!m) return { error: 'Invalid unsnap syntax' };
    const leftRaw = m[1];
    let source = leftRaw;
    let sourceEnd: 'start' | 'end' = 'end';
    if (leftRaw.toLowerCase().endsWith('.start')) {
      sourceEnd = 'start';
      source = leftRaw.slice(0, -'.start'.length);
    } else if (leftRaw.toLowerCase().endsWith('.end')) {
      sourceEnd = 'end';
      source = leftRaw.slice(0, -'.end'.length);
    }
    return {
      envelope: {
        envelopeId,
        isGhost,
        ghostTag,
        op: {
          kind: 'unsnap',
          source,
          sourceEnd,
        },
      },
    };
  }

  if (opWord === 'split') {
    const m = line.match(/^split\s+(\S+)\s+at\(\s*([^)]+?)\s*\)$/i);
    if (!m) return { error: 'Invalid split syntax' };
    const parsedU = parseFractionToken(m[2]);
    if (parsedU === null) return { error: `Invalid split parameter u=${m[2]}` };
    return {
      envelope: {
        envelopeId,
        isGhost,
        ghostTag,
        op: {
          kind: 'split',
          target: m[1],
          atU: parsedU,
        },
      },
    };
  }

  if (opWord === 'join') {
    const m = line.match(/^join\s+(\S+)\s+(\S+)$/i);
    if (!m) return { error: 'Invalid join syntax' };
    return {
      envelope: {
        envelopeId,
        isGhost,
        ghostTag,
        op: {
          kind: 'join',
          first: m[1],
          second: m[2],
        },
      },
    };
  }

  // Backward-compatible v5.1 `cut` alias -> v6.0 `erase` (no at) or `split` (with at)
  if (opWord === 'cut') {
    const m = line.match(/^cut\s+(\S+)(?:\s+at\(\s*([^)]+?)\s*\))?$/i);
    if (!m) return { error: 'Invalid cut syntax' };
    if (m[2] === undefined) {
      return {
        envelope: {
          envelopeId,
          isGhost,
          ghostTag,
          op: { kind: 'erase', target: m[1] },
        },
      };
    }
    const parsedU = parseFractionToken(m[2]);
    if (parsedU === null) return { error: `Invalid cut parameter u=${m[2]}` };
    return {
      envelope: {
        envelopeId,
        isGhost,
        ghostTag,
        op: { kind: 'split', target: m[1], atU: parsedU },
      },
    };
  }

  return { error: `Unsupported StrokeOp '${opWord || raw}'` };
}

/**
 * Executes a single canonical `TransactionEnvelope` (`StrokeOp`) against `WorldState`.
 * Used identically by `executeAiStylusStream`, `pick #ghost_id`, and human ghost taps.
 */
export function applyTransactionEnvelope(
  state: WorldState,
  envelope: TransactionEnvelope,
  zoom = 1,
  focusId?: string
): { applied: boolean; ghostAdded: boolean; message: string; error?: string; lastStrokeId?: string } {
  const { op, isGhost, ghostTag } = envelope;

  if (op.kind === 'draw') {
    const focusLoop = op.parentLoop
      ? findStrokeRef(state, op.parentLoop, focusId)
      : chooseFocusLoop(state, focusId);
    const guide =
      (op.guideBasis ? findStrokeRef(state, op.guideBasis, focusLoop?.id ?? focusId) : undefined) ||
      focusLoop;
    if (!guide) {
      return { applied: false, ghostAdded: false, message: '', error: `Guide ${op.guideBasis || 'none'} not found` };
    }
    const rawWaypoints = op.anchors;
    const sampledWaypoints: Array<{ u: number; n: number; r: number }> = [];
    if (!op.closed && rawWaypoints.length < 4) {
      const segSubdivs = rawWaypoints.length === 2 ? 3 : 2;
      for (let i = 0; i < rawWaypoints.length - 1; i++) {
        const a = rawWaypoints[i];
        const b = rawWaypoints[i + 1];
        for (let s = 0; s < segSubdivs; s++) {
          const t = s / segSubdivs;
          sampledWaypoints.push({
            u: a.u + (b.u - a.u) * t,
            n: a.n + (b.n - a.n) * t,
            r: a.r + (b.r - a.r) * t,
          });
        }
      }
      sampledWaypoints.push(rawWaypoints[rawWaypoints.length - 1]);
    } else {
      sampledWaypoints.push(...rawWaypoints);
    }

    const nodes: SplineNode[] = sampledWaypoints.map((wp) => {
      const frame = evalFrenetAt(guide, wp.u);
      return makeNode(
        frame.pos.x + frame.normal.x * (wp.n * frame.radius),
        frame.pos.y + frame.normal.y * (wp.n * frame.radius),
        wp.r,
        1
      );
    });
    if (op.closed && nodes.length >= 3) {
      nodes.push(makeNode(nodes[0].x, nodes[0].y, nodes[0].r, nodes[0].w));
    }

    if (isGhost) {
      pushGhostProposal(state, nodes, op.closed ? 0.65 : 0.48, '#38bdf8', `AI ?draw ${op.newId}`, {
        ghostTag,
        envelope,
      });
      return { applied: false, ghostAdded: true, message: `?draw ${op.newId} -> ghost superposition` };
    }

    const id = nextUniqueStrokeId(state, op.newId);
    const created: Stroke = {
      id,
      createdOrder: state.nextOrder++,
      nodes,
      stiffness: op.closed ? 0.68 : 0.52,
      color: op.closed ? '#38bdf8' : '#f8fafc',
      fillColor: op.closed ? 'rgba(56, 189, 248, 0.10)' : undefined,
      label: stripSigil(op.newId),
      dynamic: !op.closed,
    };
    commitThreePhase(state, { phase2Inject: [created] }, zoom);

    if (focusLoop?.manifoldBundle) {
      const box = state.arrangement.loopBBoxes.get(focusLoop.id);
      if (box) {
        bindStrokeToManifoldSphere(
          focusLoop.manifoldBundle,
          created,
          (box.minX + box.maxX) * 0.5,
          (box.minY + box.maxY) * 0.5 - 14
        );
        stepManifoldBundles(state, 0, focusLoop.id);
        state.arrangement = computeArrangement(state.strokes, zoom);
      }
    } else if (focusLoop?.curveSkinning) {
      bindStrokeToCurveSkinning(state, focusLoop, created, false);
      stepCurveSkinningLoops(state);
      state.arrangement = computeArrangement(state.strokes, zoom);
    }

    return {
      applied: true,
      ghostAdded: false,
      lastStrokeId: created.id,
      message: `draw $${created.id} on $${guide.id}`,
    };
  }

  if (op.kind === 'fork') {
    const focusLoop = op.parentLoop
      ? findStrokeRef(state, op.parentLoop, focusId)
      : chooseFocusLoop(state, focusId);
    const anchor = op.atAnchor
      ? resolveAnchorExpr(state, op.atAnchor, focusLoop?.id ?? focusId)
      : null;
    if (op.atAnchor && !anchor) {
      return { applied: false, ghostAdded: false, message: '', error: `Unresolved anchor ${op.atAnchor}` };
    }

    const srcStroke = !op.protoId.startsWith('@')
      ? findStrokeRef(state, op.protoId, focusLoop?.id ?? focusId)
      : undefined;

    let forkedNodes: SplineNode[] = [];
    let stiffness = 0.68;
    let color = '#e2e8f0';
    let fillColor: string | undefined;
    const label = stripSigil(op.newId);
    let protoId: string | undefined;

    if (srcStroke) {
      const c = strokeCentroid(srcStroke);
      const targetPos = anchor?.pos ?? { x: c.x + 28, y: c.y };
      if (anchor?.mirrorGuide) {
        forkedNodes = srcStroke.nodes.map((n) => {
          const rp = reflectAcrossGuide(n, anchor.mirrorGuide!, anchor.foreshortenYaw);
          return makeNode(rp.x, rp.y, n.r, n.w);
        });
      } else {
        const dx = targetPos.x - c.x;
        const dy = targetPos.y - c.y;
        forkedNodes = srcStroke.nodes.map((n) => makeNode(n.x + dx, n.y + dy, n.r, n.w));
      }
      stiffness = srcStroke.stiffness;
      color = srcStroke.color;
      fillColor = srcStroke.fillColor;
      protoId = srcStroke.protoId || srcStroke.id;
    } else {
      const targetPos = anchor?.pos ?? (focusLoop ? strokeCentroid(focusLoop) : { x: 0, y: 0 });
      const tpl = buildSeedTemplateNodes(op.protoId, targetPos);
      forkedNodes = tpl.nodes;
      stiffness = tpl.stiffness;
      color = tpl.color;
      fillColor = tpl.fillColor;
      protoId = stripSigil(op.protoId);
    }

    // Phase-1 XPBD capsule repulsion if another sibling sits right on the same anchor
    const fc = forkedNodes.reduce(
      (acc, n) => ({ x: acc.x + n.x / forkedNodes.length, y: acc.y + n.y / forkedNodes.length }),
      { x: 0, y: 0 }
    );
    for (const existing of state.strokes) {
      if (existing.protoId && existing.protoId === protoId) {
        const ec = strokeCentroid(existing);
        const d = Math.hypot(fc.x - ec.x, fc.y - ec.y);
        if (d < 14) {
          for (const n of forkedNodes) {
            n.x += 18;
            n.prevX += 18;
          }
          break;
        }
      }
    }

    if (isGhost) {
      pushGhostProposal(state, forkedNodes, stiffness, color, `AI ?fork ${op.newId}`, {
        ghostTag,
        envelope,
      });
      return { applied: false, ghostAdded: true, message: `?fork ${op.newId} -> ghost superposition` };
    }

    const id = nextUniqueStrokeId(state, op.newId);
    const created: Stroke = {
      id,
      createdOrder: state.nextOrder++,
      nodes: forkedNodes,
      stiffness,
      color,
      fillColor,
      label,
      protoId,
      dynamic: !isJordanLoop({
        id,
        createdOrder: 0,
        nodes: forkedNodes,
        stiffness,
        color,
        dynamic: false,
      }),
    };
    commitThreePhase(state, { phase2Inject: [created] }, zoom);

    if (focusLoop?.manifoldBundle && focusLoop.id !== created.id) {
      const box = state.arrangement.loopBBoxes.get(focusLoop.id);
      if (box) {
        bindStrokeToManifoldSphere(
          focusLoop.manifoldBundle,
          created,
          (box.minX + box.maxX) * 0.5,
          (box.minY + box.maxY) * 0.5 - 14
        );
        stepManifoldBundles(state, 0, focusLoop.id);
        state.arrangement = computeArrangement(state.strokes, zoom);
      }
    }

    return { applied: true, ghostAdded: false, lastStrokeId: created.id, message: `fork $${created.id}` };
  }

  if (op.kind === 'push') {
    const target = findStrokeRef(state, op.target, focusId);
    if (!target) {
      return { applied: false, ghostAdded: false, message: '', error: `Target ${op.target} not found` };
    }
    const [dtVal, dnVal, dzVal, drVal] = op.deltaTnzr;
    const rad = clamp(op.sigmaRad, 0.08, 1.5);
    const frame = evalFrenetAt(target, op.atU);
    const dxWorld =
      frame.tangent.x * (dtVal * frame.radius) + frame.normal.x * (dnVal * frame.radius);
    const dyWorld =
      frame.tangent.y * (dtVal * frame.radius) + frame.normal.y * (dnVal * frame.radius);

    if (isGhost) {
      const previewNodes = target.nodes.map((n, idx) => {
        const nu = target.nodes.length > 1 ? idx / (target.nodes.length - 1) : 0.5;
        const w = Math.exp(-Math.pow((nu - op.atU) / rad, 2));
        if (op.prevOnly) {
          return makeNode(n.x - dxWorld * w, n.y - dyWorld * w, Math.max(0.4, n.r + drVal * w), n.w);
        }
        return makeNode(n.x + dxWorld * w, n.y + dyWorld * w, Math.max(0.4, n.r + drVal * w), n.w);
      });
      pushGhostProposal(
        state,
        previewNodes,
        target.stiffness,
        op.prevOnly ? '#a78bfa' : '#fbbf24',
        `AI ?push ${op.target}${op.prevOnly ? '.prev' : ''}`,
        { ghostTag, envelope, sourceStrokeId: target.id }
      );
      return {
        applied: false,
        ghostAdded: true,
        message: `?push ${op.target}${op.prevOnly ? '.prev' : ''} -> ghost superposition`,
      };
    }

    if (op.prevOnly) {
      target.dynamic = true;
      commitThreePhase(
        state,
        {
          phase1ContravariantAfterimage: [
            { strokeId: target.id, dvx: dxWorld, dvy: dyWorld },
          ],
        },
        zoom
      );
    } else {
      for (let idx = 0; idx < target.nodes.length; idx++) {
        const nu = target.nodes.length > 1 ? idx / (target.nodes.length - 1) : 0.5;
        const w = Math.exp(-Math.pow((nu - op.atU) / rad, 2));
        target.nodes[idx].x += dxWorld * w;
        target.nodes[idx].y += dyWorld * w;
        target.nodes[idx].prevX += dxWorld * w;
        target.nodes[idx].prevY += dyWorld * w;
        if (drVal !== 0) {
          target.nodes[idx].r = clamp(target.nodes[idx].r + drVal * w, 0.35, 32);
        }
      }
      if (dzVal !== 0) {
        target.depthZ = (target.depthZ ?? target.createdOrder * 0.01) + dzVal;
      }
      state.arrangement = computeArrangement(state.strokes, zoom);
    }

    return {
      applied: true,
      ghostAdded: false,
      lastStrokeId: target.id,
      message: `push $${target.id}${op.prevOnly ? '.prev' : ''}${dzVal !== 0 ? ` (dz=${dzVal >= 0 ? '+' : ''}${dzVal.toFixed(2)})` : ''}`,
    };
  }

  if (op.kind === 'erase') {
    const target = findStrokeRef(state, op.target, focusId);
    if (!target) {
      return { applied: false, ghostAdded: false, message: '', error: `Erase target ${op.target} not found` };
    }
    if (isGhost) {
      pushGhostProposal(state, target.nodes, target.stiffness, '#f87171', `AI ?erase ${op.target}`, {
        ghostTag,
        envelope,
        sourceStrokeId: target.id,
      });
      return { applied: false, ghostAdded: true, message: `?erase ${op.target} -> ghost superposition` };
    }
    commitThreePhase(state, { phase3Deletes: [target.id] }, zoom);
    return {
      applied: true,
      ghostAdded: false,
      message: `erase $${target.id}`,
    };
  }

  if (op.kind === 'split') {
    const target = findStrokeRef(state, op.target, focusId);
    if (!target) {
      return { applied: false, ghostAdded: false, message: '', error: `Split target ${op.target} not found` };
    }
    const u = clamp(op.atU, 0.05, 0.95);
    if (isGhost) {
      pushGhostProposal(
        state,
        target.nodes,
        target.stiffness,
        '#f87171',
        `AI ?split ${op.target} at(${u.toFixed(2)})`,
        { ghostTag, envelope, sourceStrokeId: target.id }
      );
      return { applied: false, ghostAdded: true, message: `?split ${op.target} -> ghost superposition` };
    }
    commitThreePhase(state, { phase3Cuts: [{ strokeId: target.id, u }] }, zoom);
    return {
      applied: true,
      ghostAdded: false,
      lastStrokeId: target.id,
      message: `split $${target.id} at ${u.toFixed(2)}`,
    };
  }

  if (op.kind === 'join') {
    const first = findStrokeRef(state, op.first, focusId);
    const second = findStrokeRef(state, op.second, focusId);
    if (!first || !second || first.id === second.id) {
      return { applied: false, ghostAdded: false, message: '', error: 'Invalid join targets' };
    }
    const lastA = first.nodes[first.nodes.length - 1];
    const firstB = second.nodes[0];
    const dist = Math.hypot(lastA.x - firstB.x, lastA.y - firstB.y);
    const tailNodes = dist <= 12 ? second.nodes.slice(1) : second.nodes;
    const weldedNodes = [...first.nodes.map((n) => ({ ...n })), ...tailNodes.map((n) => ({ ...n }))];
    if (isGhost) {
      pushGhostProposal(state, weldedNodes, first.stiffness, '#34d399', `AI ?join ${op.first} ${op.second}`, {
        ghostTag,
        envelope,
        sourceStrokeId: first.id,
      });
      return { applied: false, ghostAdded: true, message: `?join ${op.first} ${op.second} -> ghost superposition` };
    }
    first.nodes = weldedNodes;
    commitThreePhase(state, { phase3Deletes: [second.id] }, zoom);
    return {
      applied: true,
      ghostAdded: false,
      lastStrokeId: first.id,
      message: `join $${first.id} + $${second.id}`,
    };
  }

  if (op.kind === 'snap') {
    const a = findStrokeRef(state, op.source, focusId);
    const b = findStrokeRef(state, op.target, focusId);
    if (!a || !b || a.nodes.length < 2) {
      return { applied: false, ghostAdded: false, message: '', error: 'Invalid snap targets' };
    }
    if (a.id === b.id) {
      if (!a.handler && (op.target.toLowerCase().includes('synth') || op.target.toLowerCase().includes('audio'))) {
        a.handler = 'audio-bus';
      }
      return {
        applied: true,
        ghostAdded: false,
        lastStrokeId: a.id,
        message: `snap ${op.source} -> ${op.target}`,
      };
    }

    const endNode = op.sourceEnd === 'start' ? a.nodes[0] : a.nodes[a.nodes.length - 1];
    let snapPt: Vec2;
    if (op.pinHint !== undefined) {
      snapPt = evalSplinePoint(b, op.pinHint).pos;
    } else {
      const portal = state.arrangement.portalPins.find((p) => p.loopId === b.id);
      snapPt = portal ? portal.point : evalCapsuleSDF(b, endNode).closest;
    }
    if (isGhost) {
      const previewNodes = a.nodes.map((n) => ({ ...n }));
      const gn = op.sourceEnd === 'start' ? previewNodes[0] : previewNodes[previewNodes.length - 1];
      gn.x = snapPt.x;
      gn.y = snapPt.y;
      gn.prevX = snapPt.x;
      gn.prevY = snapPt.y;
      pushGhostProposal(state, previewNodes, a.stiffness, '#34d399', `AI ?snap ${op.source}`, {
        ghostTag,
        envelope,
        sourceStrokeId: a.id,
      });
      return { applied: false, ghostAdded: true, message: `?snap ${op.source} -> ghost superposition` };
    }
    endNode.x = snapPt.x;
    endNode.y = snapPt.y;
    endNode.prevX = snapPt.x;
    endNode.prevY = snapPt.y;
    state.arrangement = computeArrangement(state.strokes, zoom);
    return {
      applied: true,
      ghostAdded: false,
      lastStrokeId: a.id,
      message: `snap $${a.id}.${op.sourceEnd} -> $${b.id}`,
    };
  }

  if (op.kind === 'unsnap') {
    const a = findStrokeRef(state, op.source, focusId);
    if (!a || a.nodes.length < 2) {
      return { applied: false, ghostAdded: false, message: '', error: `Unsnap target ${op.source} not found` };
    }
    const endIdx = op.sourceEnd === 'start' ? 0 : a.nodes.length - 1;
    const neighborIdx = op.sourceEnd === 'start' ? 1 : a.nodes.length - 2;
    const endNode = a.nodes[endIdx];
    const neighbor = a.nodes[neighborIdx];
    const dx = neighbor.x - endNode.x;
    const dy = neighbor.y - endNode.y;
    const len = Math.hypot(dx, dy) || 1;
    const pull = Math.min(14, len * 0.35);
    const nx = endNode.x + (dx / len) * pull;
    const ny = endNode.y + (dy / len) * pull;
    if (isGhost) {
      const previewNodes = a.nodes.map((n) => ({ ...n }));
      previewNodes[endIdx].x = nx;
      previewNodes[endIdx].y = ny;
      previewNodes[endIdx].prevX = nx;
      previewNodes[endIdx].prevY = ny;
      pushGhostProposal(state, previewNodes, a.stiffness, '#f59e0b', `AI ?unsnap ${op.source}`, {
        ghostTag,
        envelope,
        sourceStrokeId: a.id,
      });
      return { applied: false, ghostAdded: true, message: `?unsnap ${op.source} -> ghost superposition` };
    }
    endNode.x = nx;
    endNode.y = ny;
    endNode.prevX = nx;
    endNode.prevY = ny;
    state.arrangement = computeArrangement(state.strokes, zoom);
    return {
      applied: true,
      ghostAdded: false,
      lastStrokeId: a.id,
      message: `unsnap $${a.id}.${op.sourceEnd}`,
    };
  }

  return { applied: false, ghostAdded: false, message: '', error: 'Unhandled StrokeOp' };
}

/**
 * v6.0 SF Output Side: Line-by-line Streaming Virtual Stylus Executor.
 * Parses strictly reversible `push`/`-push`, `draw`, `fork`, `erase`, `snap`, `unsnap`, `split`, `join`,
 * `?` superposition + `pick`, unary `field` (plus legacy `cut`/`wast` aliases).
 */
export function executeAiStylusStream(
  state: WorldState,
  stream: string,
  zoom = 1,
  focusId?: string
): StylusExecutionResult {
  const result: StylusExecutionResult = {
    applied: 0,
    ghosts: 0,
    messages: [],
    errors: [],
    envelopes: [],
  };

  const rawLines = stream.split(/\r?\n/);
  for (let lineIdx = 0; lineIdx < rawLines.length; lineIdx++) {
    const raw = rawLines[lineIdx].trim();
    if (!raw || raw.startsWith('#') || raw.startsWith('//')) continue;

    const isGhost = raw.startsWith('?');
    const lineNoQuestion = (isGhost ? raw.slice(1) : raw).trim();
    const op = lineNoQuestion.split(/\s+/)[0]?.toLowerCase();

    if (op === 'pick') {
      const m = lineNoQuestion.match(/^pick\s+(\S+)$/i);
      if (!m) {
        result.errors.push(`L${lineIdx + 1}: Invalid pick syntax`);
        continue;
      }
      const refRaw = m[1].trim();
      const bareRef = refRaw.replace(/^[#$]/, '');
      const gIdx = state.ghosts.findIndex(
        (g) => g.ghostTag === bareRef || g.id === bareRef || g.id === refRaw
      );
      if (gIdx < 0) {
        result.errors.push(`L${lineIdx + 1}: Ghost ${refRaw} not found`);
        continue;
      }
      const [picked] = state.ghosts.splice(gIdx, 1);
      if (picked.envelope) {
        const liveEnv: TransactionEnvelope = {
          ...picked.envelope,
          envelopeId: state.nextOrder++,
          isGhost: false,
        };
        result.envelopes.push(liveEnv);
        const exec = applyTransactionEnvelope(state, liveEnv, zoom, focusId);
        if (exec.error) {
          result.errors.push(`L${lineIdx + 1}: ${exec.error}`);
        } else {
          result.applied++;
          if (exec.lastStrokeId) result.lastStrokeId = exec.lastStrokeId;
          result.messages.push(`pick #${bareRef} -> ${exec.message}`);
        }
      } else if (picked.sourceStrokeId) {
        const src = state.strokes.find((s) => s.id === picked.sourceStrokeId);
        if (src && src.nodes.length >= 2) {
          const first = src.nodes[0];
          const last = src.nodes[src.nodes.length - 1];
          last.x = first.x;
          last.y = first.y;
          last.prevX = first.x;
          last.prevY = first.y;
          state.arrangement = computeArrangement(state.strokes, zoom);
          result.applied++;
          result.lastStrokeId = src.id;
          result.messages.push(`pick #${bareRef} -> closed $${src.id}`);
        }
      } else {
        const created: Stroke = {
          id: nextUniqueStrokeId(state, picked.ghostTag || picked.id),
          createdOrder: state.nextOrder++,
          nodes: picked.nodes.map((n) => ({ ...n })),
          stiffness: picked.stiffness,
          color: picked.color,
          label: picked.reason,
          dynamic: picked.stiffness < 0.55,
        };
        commitThreePhase(state, { phase2Inject: [created] }, zoom);
        result.applied++;
        result.lastStrokeId = created.id;
        result.messages.push(`pick #${bareRef} -> $${created.id}`);
      }
      continue;
    }

    if (op === 'field' || op === 'wast') {
      const m = lineNoQuestion.match(/^(?:field|wast)\s+(\S+)\s+"(.+)"$/i);
      if (!m) {
        result.errors.push(`L${lineIdx + 1}: Invalid ${op} syntax`);
        continue;
      }
      const host = findStrokeRef(state, m[1], focusId);
      if (!host) {
        result.errors.push(`L${lineIdx + 1}: Host loop ${m[1]} not found`);
        continue;
      }
      const source = m[2];
      const evalRes = evaluateWast(source, {
        t: state.time,
        len: arcLength(host, 12),
        speed: 0,
        in0: host.stiffness,
        in1: 0,
        in2: 0,
      });
      host.wastFn = {
        title: host.wastFn?.title || `FieldFn (${host.id})`,
        source,
        lastValue: evalRes.value,
        lastError: evalRes.error,
        pulseFlash: 1,
      };
      result.applied++;
      result.lastStrokeId = host.id;
      result.messages.push(`field $${host.id} = ${evalRes.value.toFixed(2)}`);
      continue;
    }

    const parsed = parseStylusLineToEnvelope(raw, state.nextOrder++);
    if (!parsed.envelope) {
      result.errors.push(`L${lineIdx + 1}: ${parsed.error || `Unknown stylus op '${op}'`}`);
      continue;
    }

    result.envelopes.push(parsed.envelope);
    const exec = applyTransactionEnvelope(state, parsed.envelope, zoom, focusId);
    if (exec.error) {
      result.errors.push(`L${lineIdx + 1}: ${exec.error}`);
      continue;
    }
    if (exec.ghostAdded) {
      result.ghosts++;
    } else if (exec.applied) {
      result.applied++;
    }
    if (exec.lastStrokeId) result.lastStrokeId = exec.lastStrokeId;
    if (exec.message) result.messages.push(exec.message);
  }

  return result;
}

/**
 * RFC-005 §5 Reverse Stylus Serializer:
 * Projects any human-drawn canvas stroke back onto the nearest guide's (u, n) Frenet frame
 * for zero-finetuning few-shot imitation.
 */
export function serializeStrokeToStylus(
  state: WorldState,
  stroke: Stroke,
  preferredGuideId?: string
): string {
  const parentId = state.arrangement.directParent.get(stroke.id) ?? null;
  let guide: Stroke | undefined = preferredGuideId
    ? state.strokes.find((s) => s.id === preferredGuideId)
    : undefined;

  if (!guide && parentId) {
    const siblings = (state.arrangement.childrenOf.get(parentId) || [])
      .map((id) => state.strokes.find((s) => s.id === id))
      .filter((s): s is Stroke => Boolean(s && s.id !== stroke.id && !state.arrangement.loops.has(s.id)));
    if (siblings.length > 0) {
      const c = strokeCentroid(stroke);
      let bestDist = Infinity;
      for (const cand of siblings) {
        const d = Math.abs(evalCapsuleSDF(cand, c).dist);
        if (d < bestDist) {
          bestDist = d;
          guide = cand;
        }
      }
    }
    if (!guide) {
      guide = state.strokes.find((s) => s.id === parentId);
    }
  }

  if (!guide) {
    const c = strokeCentroid(stroke);
    let bestDist = Infinity;
    for (const cand of state.strokes) {
      if (cand.id === stroke.id) continue;
      const d = Math.abs(evalCapsuleSDF(cand, c).dist);
      if (d < bestDist) {
        bestDist = d;
        guide = cand;
      }
    }
  }

  if (!guide) guide = stroke;

  const closed = isJordanLoop(stroke);
  const sampleCount = closed ? 4 : Math.min(4, Math.max(2, stroke.nodes.length));
  const tuples: string[] = [];
  for (let i = 0; i < sampleCount; i++) {
    const t = sampleCount === 1 ? 0 : i / (sampleCount - 1);
    const { pos, r } = evalSplinePoint(stroke, closed ? t * 0.85 : t);
    const proj = projectPointToFrenet(guide, pos);
    const nStr = `${proj.n >= 0 ? '+' : ''}${proj.n.toFixed(2)}`;
    tuples.push(`(${formatFractionKeyword(proj.u)}, ${nStr}, ${r.toFixed(1)})`);
  }

  const intoClause = parentId ? ` into $${parentId}` : '';
  return `draw $${stroke.id}${intoClause} on $${guide.id} [${tuples.join(' -> ')}]${closed ? ' closed' : ''}`;
}
