// SPDX-License-Identifier: MIT OR Apache-2.0
import { computeArrangement, evalSplinePoint } from './geometry.ts';
import type { SplineNode, StratifiedTx, Stroke, WorldState } from './types.ts';

function makeNode(x: number, y: number, r = 2.6, w = 1): SplineNode {
  return { x, y, prevX: x, prevY: y, r, w, pinned: false };
}

/**
 * Generates deterministic quadratic rational Bézier Jordan loops for a glyph
 * during Copy-on-Write Outline Expansion (破壳转曲).
 */
function buildGlyphLoops(
  ch: string,
  cx: number,
  cy: number,
  size: number,
  startOrder: number,
  prefix: string
): Stroke[] {
  const hw = size * 0.36;
  const hh = size * 0.48;
  const upper = ch.toUpperCase();
  const out: Stroke[] = [];

  const mkLoop = (idSuffix: string, pts: Array<[number, number]>, color: string): Stroke => {
    const nodes = pts.map(([x, y]) => makeNode(cx + x, cy + y, 2.4, 0.95));
    nodes.push(makeNode(cx + pts[0][0], cy + pts[0][1], 2.4, 0.95));
    return {
      id: `${prefix}_${idSuffix}`,
      createdOrder: startOrder + out.length,
      nodes,
      stiffness: 0.35,
      color,
      fillColor: 'rgba(56, 189, 248, 0.2)',
      label: `Glyph '${ch}'`,
      dynamic: true,
    };
  };

  if (upper === 'O' || upper === '0' || upper === 'D') {
    out.push(
      mkLoop(
        'outer',
        [
          [-hw, -hh],
          [hw, -hh],
          [hw, hh],
          [-hw, hh],
        ],
        '#7dd3fc'
      )
    );
    // CCW inner cutout hole (-1 winding!)
    out.push(
      mkLoop(
        'hole',
        [
          [-hw * 0.45, -hh * 0.45],
          [-hw * 0.45, hh * 0.45],
          [hw * 0.45, hh * 0.45],
          [hw * 0.45, -hh * 0.45],
        ],
        '#f472b6'
      )
    );
  } else if (upper === 'A') {
    out.push(
      mkLoop(
        'outer',
        [
          [0, -hh],
          [hw, hh],
          [-hw, hh],
        ],
        '#7dd3fc'
      )
    );
    out.push(
      mkLoop(
        'hole',
        [
          [0, -hh * 0.3],
          [-hw * 0.34, hh * 0.35],
          [hw * 0.34, hh * 0.35],
        ],
        '#f472b6'
      )
    );
  } else {
    out.push(
      mkLoop(
        'outer',
        [
          [-hw, -hh],
          [hw * 0.9, -hh * 0.8],
          [hw, hh],
          [-hw * 0.85, hh],
        ],
        '#7dd3fc'
      )
    );
  }
  return out;
}

/**
 * Kernel 3: Three-Phase Stratified Algebraic Commit (U_t -> U_{t+dt}).
 * Phase 1: Abelian Group Geometry Displacements (Covariant & Contravariant Push).
 * Phase 2: Join-Semilattice Monotone Growth (Draw, Fork, Snap, Copy-on-Write Glyph Expansion).
 * Phase 3: Ordered Manifold Slicing (descending u) & Zero-Element Annihilation (Cut).
 */
export function commitThreePhase(
  state: WorldState,
  tx: StratifiedTx,
  zoom: number
): void {
  const deletedSet = new Set(tx.phase3Deletes || []);

  // Phase 1: Abelian Group continuous geometric shifts (skip annihilated targets)
  for (const d of tx.phase1Covariant || []) {
    if (deletedSet.has(d.strokeId)) continue;
    const s = state.strokes.find((st) => st.id === d.strokeId);
    if (!s) continue;
    for (const n of s.nodes) {
      n.x += d.dx;
      n.y += d.dy;
      n.prevX += d.dx;
      n.prevY += d.dy;
    }
  }

  for (const d of tx.phase1ContravariantAfterimage || []) {
    if (deletedSet.has(d.strokeId)) continue;
    const s = state.strokes.find((st) => st.id === d.strokeId);
    if (!s) continue;
    for (const n of s.nodes) {
      if (!n.pinned) {
        n.prevX -= d.dvx;
        n.prevY -= d.dvy;
      }
    }
  }

  // Phase 2: Join-Semilattice monotone growth (ACI union)
  for (const incoming of tx.phase2Inject || []) {
    if (deletedSet.has(incoming.id)) continue;
    if (!state.strokes.some((s) => s.id === incoming.id)) {
      state.strokes.push(incoming);
    }
  }

  if (tx.phase2ExpandFontLoopId && !deletedSet.has(tx.phase2ExpandFontLoopId)) {
    const loop = state.strokes.find((s) => s.id === tx.phase2ExpandFontLoopId);
    if (loop?.tensor?.fontShaper && !loop.tensor.fontShaper.expanded) {
      const shaper = loop.tensor.fontShaper;
      const box = state.arrangement.loopBBoxes.get(loop.id);
      if (box) {
        shaper.expanded = true;
        const text = shaper.text.slice(0, 8);
        const cx = (box.minX + box.maxX) * 0.5;
        const cy = (box.minY + box.maxY) * 0.5;
        const step = Math.min(34, (box.maxX - box.minX - 24) / Math.max(1, text.length));
        const startX = cx - ((text.length - 1) * step) * 0.5;
        for (let i = 0; i < text.length; i++) {
          const ch = text[i];
          if (ch === ' ') continue;
          const glyphLoops = buildGlyphLoops(
            ch,
            startX + i * step,
            cy,
            shaper.fontSize * (0.9 + (shaper.wght - 400) / 1400),
            state.nextOrder++,
            `${loop.id}_g${i}_${state.nextOrder}`
          );
          for (const g of glyphLoops) {
            state.strokes.push(g);
          }
        }
        // Turn enclosing loop into a Smooth-Blend fluid mold so expanded glyphs can fuse!
        loop.blendRadius = loop.blendRadius ?? 14;
      }
    }
  }

  // Phase 3: Zero-Element Annihilation & Descending-u Manifold Slicing
  if (deletedSet.size > 0) {
    state.strokes = state.strokes.filter((s) => !deletedSet.has(s.id));
  }

  if (tx.phase3Cuts && tx.phase3Cuts.length > 0) {
    const grouped = new Map<string, number[]>();
    for (const cut of tx.phase3Cuts) {
      if (deletedSet.has(cut.strokeId)) continue;
      const arr = grouped.get(cut.strokeId) || [];
      arr.push(cut.u);
      grouped.set(cut.strokeId, arr);
    }

    for (const [strokeId, us] of grouped.entries()) {
      const idx = state.strokes.findIndex((s) => s.id === strokeId);
      if (idx < 0) continue;
      const s = state.strokes[idx];
      if (s.nodes.length < 3) {
        state.strokes.splice(idx, 1);
        continue;
      }
      // Strictly sort descending 1 > u_(m) > ... > u_(1) > 0 from tail to head
      const desc = [...us].sort((a, b) => b - a);
      let current = s;
      const fragments: Stroke[] = [];
      for (const u of desc) {
        const splitPt = evalSplinePoint(current, u).pos;
        const cutNodeIdx = Math.max(
          1,
          Math.min(current.nodes.length - 2, Math.round(u * (current.nodes.length - 1)))
        );
        const rightNodes = [
          makeNode(splitPt.x, splitPt.y, current.nodes[cutNodeIdx].r),
          ...current.nodes.slice(cutNodeIdx + 1),
        ];
        const leftNodes = [
          ...current.nodes.slice(0, cutNodeIdx),
          makeNode(splitPt.x, splitPt.y, current.nodes[cutNodeIdx].r),
        ];
        if (rightNodes.length >= 2) {
          fragments.push({
            ...current,
            id: `${s.id}_frag_${state.nextOrder++}`,
            createdOrder: state.nextOrder++,
            nodes: rightNodes,
          });
        }
        current = {
          ...current,
          nodes: leftNodes,
        };
      }
      state.strokes.splice(idx, 1, current, ...fragments);
    }
  }

  state.arrangement = computeArrangement(state.strokes, zoom);
}
