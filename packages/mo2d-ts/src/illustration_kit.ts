// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * mo2d v9.1 High-Density Procedural Vector Illustration Kit (`CurveComplex` Authoring Layer).
 *
 * Constructs high-density, multi-layered vector illustrations directly on top of Axiom 1
 * (`CurveComplex`: shared-edge zero-gap `Face`s, positive rational weights `PosWeight > 0`,
 * unbounded log-radius `rho` tapered strokes, and bilateral harmonic diffusion curves) while
 * recording semantic group tags, 2.5D depth layers (`depthZ`), and lighting roles
 * (`occluder | receiver25D | emissive`) so downstream evaluation & lighting passes never rely
 * on brittle hardcoded numeric face/vertex indices.
 */

import {
  createBilateralColor,
  createPosWeight,
  createVertex,
  isFaceStrictClosed,
  type BilateralColor,
  type CurveComplex,
  type CurveEdge,
  type EdgeId,
  type Face,
  type FaceId,
  type FillStyle,
  type HalfEdge,
  type NodeId,
  type RgbaF64,
  type Scalar,
  type Vertex,
  type VertexId,
} from './curve_complex.ts';
import { type BlendMode, type SceneNode } from './scene_tree.ts';

// ---------------------------------------------------------------------------
// 1. Color Utilities (Pure Linear-Friendly RGBA Helpers)
// ---------------------------------------------------------------------------

export function rgba(hex: string, a = 1.0): RgbaF64 {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [r, g, b, a];
}

export function mixRgba(a: RgbaF64, b: RgbaF64, t: number): RgbaF64 {
  const u = Math.max(0, Math.min(1, t));
  return [
    a[0] + (b[0] - a[0]) * u,
    a[1] + (b[1] - a[1]) * u,
    a[2] + (b[2] - a[2]) * u,
    a[3] + (b[3] - a[3]) * u,
  ];
}

export function tintColor(
  c: RgbaF64,
  mulR: number,
  mulG: number,
  mulB: number,
  addR = 0,
  addG = 0,
  addB = 0,
): RgbaF64 {
  return [
    Math.max(0, Math.min(1, c[0] * mulR + addR)),
    Math.max(0, Math.min(1, c[1] * mulG + addG)),
    Math.max(0, Math.min(1, c[2] * mulB + addB)),
    c[3],
  ];
}

export function rotateHueRgba(c: RgbaF64, deg: number): RgbaF64 {
  const rad = (deg * Math.PI) / 180;
  const cosA = Math.cos(rad);
  const sinA = Math.sin(rad);
  const k = 1 / 3;
  const sq = Math.sqrt(k);
  const r = c[0];
  const g = c[1];
  const b = c[2];
  const m00 = cosA + (1 - cosA) * k;
  const m01 = k * (1 - cosA) - sq * sinA;
  const m02 = k * (1 - cosA) + sq * sinA;
  const m10 = k * (1 - cosA) + sq * sinA;
  const m11 = cosA + k * (1 - cosA);
  const m12 = k * (1 - cosA) - sq * sinA;
  const m20 = k * (1 - cosA) - sq * sinA;
  const m21 = k * (1 - cosA) + sq * sinA;
  const m22 = cosA + k * (1 - cosA);
  return [
    Math.max(0, Math.min(1, r * m00 + g * m01 + b * m02)),
    Math.max(0, Math.min(1, r * m10 + g * m11 + b * m12)),
    Math.max(0, Math.min(1, r * m20 + g * m21 + b * m22)),
    c[3],
  ];
}

// ---------------------------------------------------------------------------
// 2. Semantic Topology Registry (Eliminates Hardcoded Face/Vertex Indices)
// ---------------------------------------------------------------------------

export type LightRole = 'none' | 'occluder' | 'receiver25D';

export interface SemanticTagIndex {
  readonly faceGroups: Readonly<Record<string, readonly FaceId[]>>;
  readonly edgeGroups: Readonly<Record<string, readonly EdgeId[]>>;
  readonly vertexGroups: Readonly<Record<string, readonly VertexId[]>>;
  readonly groupDepthZ: Readonly<Record<string, number>>;
  readonly occluderFaceIds: readonly FaceId[];
  readonly receiver25DFaceIds: readonly FaceId[];
  readonly emissiveEdgeIds: readonly EdgeId[];
}

export interface TagOpts {
  readonly group?: string;
  readonly depthZ?: number;
  readonly lightRole?: LightRole;
  readonly emissive?: boolean;
}

export interface OrganicKnot {
  readonly x: number;
  readonly y: number;
  readonly rho?: number;
  readonly cx?: number;
  readonly cy?: number;
  readonly w?: number;
  readonly cL: RgbaF64;
  readonly cR?: RgbaF64;
  readonly softness?: number;
}

export interface StrokeKnot {
  readonly x: number;
  readonly y: number;
  readonly rho: number;
  readonly cx?: number;
  readonly cy?: number;
  readonly w?: number;
  readonly c: RgbaF64;
}

export interface SplitKnot {
  readonly x: number;
  readonly y: number;
  readonly rho?: number;
  readonly cL: RgbaF64;
  readonly cR?: RgbaF64;
  readonly softness?: number;
}

export interface AnimeEyePalette {
  readonly scleraTop: RgbaF64;
  readonly scleraBot: RgbaF64;
  readonly irisTop: RgbaF64;
  readonly irisMid: RgbaF64;
  readonly irisBot: RgbaF64;
  readonly pupil: RgbaF64;
  readonly lash: RgbaF64;
  readonly lashTip: RgbaF64;
  readonly brow: RgbaF64;
  readonly crease: RgbaF64;
}

export interface AnimeEyeRigResult {
  readonly node: SceneNode;
  readonly scleraFace: FaceId;
  readonly irisFace: FaceId;
  readonly pupilFace: FaceId;
  readonly browEdges: EdgeId[];
}

// ---------------------------------------------------------------------------
// 3. High-Density Topological Illustration Builder
// ---------------------------------------------------------------------------

export class IllustrationBuilder {
  private nextVid = 1;
  private nextEid = 1;
  private nextFid = 1;
  private nextNid = 1;

  public readonly vertices: Vertex[] = [];
  public readonly edges: CurveEdge[] = [];
  public readonly faces: Face[] = [];

  private readonly faceGroups = new Map<string, FaceId[]>();
  private readonly edgeGroups = new Map<string, EdgeId[]>();
  private readonly vertexGroups = new Map<string, Set<VertexId>>();
  private readonly groupDepthZ = new Map<string, number>();
  private readonly occluderFaces = new Set<FaceId>();
  private readonly receiver25DFaces = new Set<FaceId>();
  private readonly emissiveEdges = new Set<EdgeId>();

  public allocNodeId(): NodeId {
    return this.nextNid++;
  }

  public tagVertex(group: string | undefined, vid: VertexId, depthZ?: number): void {
    if (!group) return;
    let set = this.vertexGroups.get(group);
    if (!set) {
      set = new Set<VertexId>();
      this.vertexGroups.set(group, set);
    }
    set.add(vid);
    if (depthZ !== undefined) this.groupDepthZ.set(group, depthZ);
  }

  public tagEdge(group: string | undefined, eid: EdgeId, opts?: TagOpts): void {
    if (opts?.emissive) this.emissiveEdges.add(eid);
    if (!group) return;
    let arr = this.edgeGroups.get(group);
    if (!arr) {
      arr = [];
      this.edgeGroups.set(group, arr);
    }
    arr.push(eid);
    if (opts?.depthZ !== undefined) this.groupDepthZ.set(group, opts.depthZ);
    const e = this.edges.find((item) => item.id === eid);
    if (e) {
      this.tagVertex(group, e.vStart, opts?.depthZ);
      this.tagVertex(group, e.vEnd, opts?.depthZ);
    }
  }

  public tagFace(group: string | undefined, fid: FaceId, opts?: TagOpts): void {
    if (opts?.lightRole === 'occluder') this.occluderFaces.add(fid);
    if (opts?.lightRole === 'receiver25D') this.receiver25DFaces.add(fid);
    if (!group) return;
    let arr = this.faceGroups.get(group);
    if (!arr) {
      arr = [];
      this.faceGroups.set(group, arr);
    }
    arr.push(fid);
    if (opts?.depthZ !== undefined) this.groupDepthZ.set(group, opts.depthZ);
    const f = this.faces.find((item) => item.id === fid);
    if (f) {
      for (const he of f.halfEdges) {
        this.tagEdge(group, he.edge, { depthZ: opts?.depthZ });
      }
    }
  }

  public v(x: number, y: number, rho = 0, group?: string, depthZ?: number): VertexId {
    const id = this.nextVid++;
    this.vertices.push(createVertex(id, Math.round(x), Math.round(y), Math.round(rho)));
    this.tagVertex(group, id, depthZ);
    return id;
  }

  public e(
    vStart: VertexId,
    vEnd: VertexId,
    opts: {
      ctrlX?: number;
      ctrlY?: number;
      ctrlRho?: number;
      w?: number;
      cStartL: RgbaF64;
      cStartR?: RgbaF64;
      cEndL?: RgbaF64;
      cEndR?: RgbaF64;
      softness?: number;
      group?: string;
      depthZ?: number;
      emissive?: boolean;
    },
  ): EdgeId {
    const id = this.nextEid++;
    const a = this.vertices.find((item) => item.id === vStart)!;
    const b = this.vertices.find((item) => item.id === vEnd)!;
    const cx = opts.ctrlX ?? (a.x + b.x) / 2;
    const cy = opts.ctrlY ?? (a.y + b.y) / 2;
    const cRho = opts.ctrlRho ?? Math.round((a.rho + b.rho) / 2);
    const soft = opts.softness ?? 2.2;
    const cStartL = opts.cStartL;
    const cStartR = opts.cStartR ?? cStartL;
    const cEndL = opts.cEndL ?? cStartL;
    const cEndR = opts.cEndR ?? cEndL;

    this.edges.push({
      id,
      vStart,
      vEnd,
      ctrlX: Math.round(cx),
      ctrlY: Math.round(cy),
      ctrlRho: Math.round(cRho),
      posWeight: createPosWeight(opts.w ?? 1000),
      colorStart: createBilateralColor(cStartL, cStartR, soft),
      colorEnd: createBilateralColor(cEndL, cEndR, soft),
      topoEpoch: 0,
    });
    this.tagEdge(opts.group, id, {
      depthZ: opts.depthZ,
      emissive: opts.emissive,
    });
    return id;
  }

  public f(halfEdges: HalfEdge[], fill: FillStyle, opts?: TagOpts): FaceId {
    const id = this.nextFid++;
    const face: Face = { id, halfEdges, fill, topoEpoch: 0 };
    if (!isFaceStrictClosed({ vertices: this.vertices, edges: this.edges, faces: [] }, face)) {
      throw new Error(`IllustrationBuilder: face ${id} failed StrictFaceClosed check`);
    }
    this.faces.push(face);
    this.tagFace(opts?.group, id, opts);
    return id;
  }

  /**
   * Build a smooth organic closed curved face with automatic Catmull-Rom tangent-guided
   * quadratic Bézier control points when `cx/cy` are omitted.
   */
  public addOrganicLoop(
    knots: readonly OrganicKnot[],
    fill: FillStyle,
    opts?: TagOpts & { tension?: number },
  ): { faceId: FaceId; vertexIds: VertexId[]; edgeIds: EdgeId[] } {
    const n = knots.length;
    const tension = opts?.tension ?? 0.24;
    const vids = knots.map((k) => this.v(k.x, k.y, k.rho ?? 0, opts?.group, opts?.depthZ));
    const eids: EdgeId[] = [];
    const hes: HalfEdge[] = [];

    for (let i = 0; i < n; i++) {
      const prev = knots[(i - 1 + n) % n];
      const cur = knots[i];
      const next = knots[(i + 1) % n];
      const next2 = knots[(i + 2) % n];

      let cx = cur.cx;
      let cy = cur.cy;
      if (cx === undefined || cy === undefined) {
        // Compute smooth quadratic approximation of cubic Catmull-Rom midpoint handle
        const t1x = (next.x - prev.x) * tension;
        const t1y = (next.y - prev.y) * tension;
        const t2x = (next2.x - cur.x) * tension;
        const t2y = (next2.y - cur.y) * tension;
        const p1x = cur.x + t1x;
        const p1y = cur.y + t1y;
        const p2x = next.x - t2x;
        const p2y = next.y - t2y;
        // Optimal degree-reduced quadratic control point: 0.75*(p1+p2) - 0.25*(cur+next)
        cx = 0.75 * (p1x + p2x) - 0.25 * (cur.x + next.x);
        cy = 0.75 * (p1y + p2y) - 0.25 * (cur.y + next.y);
      }

      const eid = this.e(vids[i], vids[(i + 1) % n], {
        ctrlX: cx,
        ctrlY: cy,
        w: cur.w ?? 1000,
        cStartL: cur.cL,
        cStartR: cur.cR ?? cur.cL,
        cEndL: next.cL,
        cEndR: next.cR ?? next.cL,
        softness: cur.softness ?? 2.4,
        group: opts?.group,
        depthZ: opts?.depthZ,
        emissive: opts?.emissive,
      });
      eids.push(eid);
      hes.push({ edge: eid, forward: true });
    }

    const faceId = this.f(hes, fill, opts);
    return { faceId, vertexIds: vids, edgeIds: eids };
  }

  /** High-smoothness 8-segment rational oval (superior silhouette to 4-segment ovals). */
  public addSmoothOval(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    colors: { top: RgbaF64; right: RgbaF64; bot: RgbaF64; left: RgbaF64 },
    fill: FillStyle,
    opts?: TagOpts & { rho?: number; rotRad?: number },
  ): FaceId {
    const segs = 8;
    const rot = opts?.rotRad ?? 0;
    const cosR = Math.cos(rot);
    const sinR = Math.sin(rot);
    const k = Math.tan(Math.PI / segs);
    const knots: OrganicKnot[] = [];

    for (let i = 0; i < segs; i++) {
      const a0 = -Math.PI / 2 + (i / segs) * Math.PI * 2;
      const aMid = a0 + Math.PI / segs;
      const sec = 1 / Math.cos(Math.PI / segs);

      const lx = Math.cos(a0) * rx;
      const ly = Math.sin(a0) * ry;
      const mx = Math.cos(aMid) * rx * sec;
      const my = Math.sin(aMid) * ry * sec;

      const wx = cx + lx * cosR - ly * sinR;
      const wy = cy + lx * sinR + ly * cosR;
      const wcx = cx + mx * cosR - my * sinR;
      const wcy = cy + mx * sinR + my * cosR;

      // Smooth angular color interpolation across top -> right -> bot -> left
      const u = i / segs;
      const col =
        u < 0.25
          ? mixRgba(colors.top, colors.right, u * 4)
          : u < 0.5
            ? mixRgba(colors.right, colors.bot, (u - 0.25) * 4)
            : u < 0.75
              ? mixRgba(colors.bot, colors.left, (u - 0.5) * 4)
              : mixRgba(colors.left, colors.top, (u - 0.75) * 4);

      knots.push({
        x: wx,
        y: wy,
        rho: opts?.rho ?? -90,
        cx: wcx,
        cy: wcy,
        w: Math.round(Math.cos(Math.PI / segs) * 1000) || Math.round((1 - k * 0.1) * 1000),
        cL: col,
        softness: 2.2,
      });
    }
    return this.addOrganicLoop(knots, fill, opts).faceId;
  }

  /**
   * Build TWO adjacent zero-gap faces sharing an exact multi-segment curved seam
   * (`he` forward on Left face, `he.flip` reversed on Right face) with bilateral colors.
   *
   * `seamPts`: top-to-bottom shared curve `[S0, S1, ..., Sk]`.
   * `leftPts`: exterior contour from `Sk` back to `S0` (excluding endpoints `Sk` and `S0`).
   * `rightPts`: exterior contour from `S0` down to `Sk` (excluding endpoints `S0` and `Sk`).
   */
  public addSharedSplitRegion(
    seamPts: readonly SplitKnot[],
    leftOuterPts: readonly SplitKnot[],
    rightOuterPts: readonly SplitKnot[],
    opts: {
      fillLeft?: FillStyle;
      fillRight?: FillStyle;
      groupLeft?: string;
      groupRight?: string;
      depthZ?: number;
      lightRole?: LightRole;
      tension?: number;
    },
  ): {
    faceLeft: FaceId;
    faceRight: FaceId;
    seamVertexIds: VertexId[];
    seamEdgeIds: EdgeId[];
  } {
    const tension = opts.tension ?? 0.22;
    const seamVids = seamPts.map((p) => {
      const vid = this.v(p.x, p.y, p.rho ?? -40, opts.groupLeft, opts.depthZ);
      this.tagVertex(opts.groupRight, vid, opts.depthZ);
      return vid;
    });

    // Shared seam edges S0 -> S1 -> ... -> Sk
    const seamEids: EdgeId[] = [];
    for (let i = 0; i < seamPts.length - 1; i++) {
      const prev = seamPts[Math.max(0, i - 1)];
      const cur = seamPts[i];
      const next = seamPts[i + 1];
      const next2 = seamPts[Math.min(seamPts.length - 1, i + 2)];
      const cx =
        0.75 * (cur.x + (next.x - prev.x) * tension + (next.x - (next2.x - cur.x) * tension)) -
        0.25 * (cur.x + next.x);
      const cy =
        0.75 * (cur.y + (next.y - prev.y) * tension + (next.y - (next2.y - cur.y) * tension)) -
        0.25 * (cur.y + next.y);

      const eid = this.e(seamVids[i], seamVids[i + 1], {
        ctrlX: cx,
        ctrlY: cy,
        cStartL: cur.cL,
        cStartR: cur.cR ?? cur.cL,
        cEndL: next.cL,
        cEndR: next.cR ?? next.cL,
        softness: cur.softness ?? 2.8,
        group: opts.groupLeft,
        depthZ: opts.depthZ,
      });
      this.tagEdge(opts.groupRight, eid, { depthZ: opts.depthZ });
      seamEids.push(eid);
    }

    const buildChain = (
      startVid: VertexId,
      startKnot: SplitKnot,
      midPts: readonly SplitKnot[],
      endVid: VertexId,
      endKnot: SplitKnot,
      group: string | undefined,
    ): EdgeId[] => {
      const chainKnots = [startKnot, ...midPts, endKnot];
      const chainVids = [
        startVid,
        ...midPts.map((p) => this.v(p.x, p.y, p.rho ?? -20, group, opts.depthZ)),
        endVid,
      ];
      const eids: EdgeId[] = [];
      for (let i = 0; i < chainKnots.length - 1; i++) {
        const prev = chainKnots[Math.max(0, i - 1)];
        const cur = chainKnots[i];
        const next = chainKnots[i + 1];
        const next2 = chainKnots[Math.min(chainKnots.length - 1, i + 2)];
        const cx =
          0.75 * (cur.x + (next.x - prev.x) * tension + (next.x - (next2.x - cur.x) * tension)) -
          0.25 * (cur.x + next.x);
        const cy =
          0.75 * (cur.y + (next.y - prev.y) * tension + (next.y - (next2.y - cur.y) * tension)) -
          0.25 * (cur.y + next.y);

        eids.push(
          this.e(chainVids[i], chainVids[i + 1], {
            ctrlX: cx,
            ctrlY: cy,
            cStartL: cur.cL,
            cStartR: cur.cR ?? cur.cL,
            cEndL: next.cL,
            cEndR: next.cR ?? next.cL,
            softness: cur.softness ?? 2.4,
            group,
            depthZ: opts.depthZ,
          }),
        );
      }
      return eids;
    };

    // Left Face: S0 -> ... -> Sk (seam forward), then Sk -> leftOuterPts -> S0
    const leftOuterEids = buildChain(
      seamVids[seamVids.length - 1],
      seamPts[seamPts.length - 1],
      leftOuterPts,
      seamVids[0],
      seamPts[0],
      opts.groupLeft,
    );
    const leftHalfEdges: HalfEdge[] = [
      ...seamEids.map((edge) => ({ edge, forward: true })),
      ...leftOuterEids.map((edge) => ({ edge, forward: true })),
    ];
    const faceLeft = this.f(leftHalfEdges, opts.fillLeft ?? { kind: 'diffusionHarmonic' }, {
      group: opts.groupLeft,
      depthZ: opts.depthZ,
      lightRole: opts.lightRole,
    });

    // Right Face: S0 -> rightOuterPts -> Sk, then Sk -> ... -> S0 (seam REVERSED!)
    const rightStartKnot: SplitKnot = {
      ...seamPts[0],
      cL: seamPts[0].cR ?? seamPts[0].cL,
    };
    const rightEndKnot: SplitKnot = {
      ...seamPts[seamPts.length - 1],
      cL: seamPts[seamPts.length - 1].cR ?? seamPts[seamPts.length - 1].cL,
    };
    const rightOuterEids = buildChain(
      seamVids[0],
      rightStartKnot,
      rightOuterPts,
      seamVids[seamVids.length - 1],
      rightEndKnot,
      opts.groupRight,
    );
    const rightHalfEdges: HalfEdge[] = [
      ...rightOuterEids.map((edge) => ({ edge, forward: true })),
      ...[...seamEids].reverse().map((edge) => ({ edge, forward: false })),
    ];
    const faceRight = this.f(rightHalfEdges, opts.fillRight ?? { kind: 'diffusionHarmonic' }, {
      group: opts.groupRight,
      depthZ: opts.depthZ,
      lightRole: opts.lightRole,
    });

    return { faceLeft, faceRight, seamVertexIds: seamVids, seamEdgeIds: seamEids };
  }

  /**
   * Build a smooth open multi-segment variable-width gradient brush stroke (`rho` tapered).
   */
  public addTaperedStroke(knots: readonly StrokeKnot[], opts?: TagOpts): EdgeId[] {
    const vids = knots.map((k) => this.v(k.x, k.y, k.rho, opts?.group, opts?.depthZ));
    const eids: EdgeId[] = [];
    const tension = 0.22;

    for (let i = 0; i < knots.length - 1; i++) {
      const prev = knots[Math.max(0, i - 1)];
      const cur = knots[i];
      const next = knots[i + 1];
      const next2 = knots[Math.min(knots.length - 1, i + 2)];
      const cx =
        cur.cx ??
        0.75 * (cur.x + (next.x - prev.x) * tension + (next.x - (next2.x - cur.x) * tension)) -
          0.25 * (cur.x + next.x);
      const cy =
        cur.cy ??
        0.75 * (cur.y + (next.y - prev.y) * tension + (next.y - (next2.y - cur.y) * tension)) -
          0.25 * (cur.y + next.y);

      eids.push(
        this.e(vids[i], vids[i + 1], {
          ctrlX: cx,
          ctrlY: cy,
          ctrlRho: Math.round((cur.rho + next.rho) / 2),
          w: cur.w ?? 1000,
          cStartL: cur.c,
          cEndL: next.c,
          softness: 1.4,
          group: opts?.group,
          depthZ: opts?.depthZ,
          emissive: opts?.emissive,
        }),
      );
    }
    return eids;
  }

  /**
   * Build a sculpted tapered hair lock (root -> curved outer/inner edges -> razor-sharp tip)
   * with rich root-to-tip harmonic gradient and optional specular highlight ribbon.
   */
  public addHairLock(
    params: {
      rootL: [number, number];
      rootR: [number, number];
      midL: [number, number];
      midR: [number, number];
      tip: [number, number];
      colorRoot: RgbaF64;
      colorMid: RgbaF64;
      colorTip: RgbaF64;
      colorEdgeShade?: RgbaF64;
    },
    opts?: TagOpts,
  ): FaceId {
    const shade = params.colorEdgeShade ?? tintColor(params.colorMid, 0.72, 0.74, 0.85);
    return this.addOrganicLoop(
      [
        { x: params.rootL[0], y: params.rootL[1], rho: -80, cL: params.colorRoot },
        { x: params.rootR[0], y: params.rootR[1], rho: -80, cL: mixRgba(params.colorRoot, shade, 0.35) },
        { x: params.midR[0], y: params.midR[1], rho: -60, cL: shade },
        { x: params.tip[0], y: params.tip[1], rho: -240, cL: params.colorTip },
        { x: params.midL[0], y: params.midL[1], rho: -40, cL: params.colorMid },
      ],
      { kind: 'diffusionHarmonic' },
      { ...opts, tension: 0.2 },
    ).faceId;
  }

  /**
   * Build a high-detail multi-layer anime/cel eye `SceneNode` subtree with exact sclera clipping,
   * upper lid shadow (`multiply`), harmonic gradient iris, pupil, luminous lower crescent,
   * dual catchlights, winged variable-width eyelashes, lid crease, and sculpted brow.
   */
  public addAnimeEyeRig(params: {
    side: 'L' | 'R';
    cx: number;
    cy: number;
    scale?: number;
    palette: AnimeEyePalette;
    scleraGroup: string;
    irisGroup: string;
    browGroup: string;
    depthZ?: number;
  }): AnimeEyeRigResult {
    const s = params.scale ?? 1.0;
    const dir = params.side === 'L' ? -1 : 1;
    const cx = params.cx;
    const cy = params.cy;
    const pal = params.palette;
    const z = params.depthZ ?? 0.55;

    // 1. Almond Sclera (exact clipFace mask)
    const scleraFace = this.addOrganicLoop(
      [
        { x: cx - 96 * s, y: cy + 8 * s, rho: -160, cL: pal.scleraBot },
        { x: cx - 42 * s, y: cy - 52 * s, rho: -160, cL: pal.scleraTop },
        { x: cx + 42 * s, y: cy - 52 * s, rho: -160, cL: pal.scleraTop },
        { x: cx + 96 * s, y: cy + 8 * s, rho: -160, cL: pal.scleraBot },
        { x: cx + 38 * s, y: cy + 50 * s, rho: -160, cL: pal.scleraBot },
        { x: cx - 38 * s, y: cy + 50 * s, rho: -160, cL: pal.scleraBot },
      ],
      { kind: 'diffusionHarmonic' },
      { group: params.scleraGroup, depthZ: z },
    ).faceId;

    // 2. Upper sclera cast shadow (clipped inside sclera via multiply!)
    const lidShadow = this.addOrganicLoop(
      [
        { x: cx - 104 * s, y: cy - 62 * s, rho: -180, cL: rgba('#8fa0c7', 0.48) },
        { x: cx + 104 * s, y: cy - 62 * s, rho: -180, cL: rgba('#8fa0c7', 0.48) },
        { x: cx + 92 * s, y: cy - 6 * s, rho: -180, cL: rgba('#cbd5e1', 0.08) },
        { x: cx - 92 * s, y: cy - 6 * s, rho: -180, cL: rgba('#cbd5e1', 0.08) },
      ],
      { kind: 'diffusionHarmonic' },
      { group: params.scleraGroup, depthZ: z },
    ).faceId;

    // 3. Multi-tone Harmonic Gradient Iris
    const irisFace = this.addSmoothOval(
      cx + dir * 4 * s,
      cy + 4 * s,
      54 * s,
      58 * s,
      { top: pal.irisTop, right: pal.irisMid, bot: pal.irisBot, left: pal.irisMid },
      { kind: 'diffusionHarmonic' },
      { group: params.irisGroup, depthZ: z + 0.04 },
    );

    // 4. Deep Pupil
    const pupilFace = this.addSmoothOval(
      cx + dir * 4 * s,
      cy + 6 * s,
      24 * s,
      28 * s,
      { top: pal.pupil, right: pal.pupil, bot: pal.pupil, left: pal.pupil },
      { kind: 'solid', color: pal.pupil },
      { group: params.irisGroup, depthZ: z + 0.05 },
    );

    // 5. Lower luminous iris crescent bounce
    const irisGlow = this.addOrganicLoop(
      [
        { x: cx - 32 * s, y: cy + 28 * s, rho: -190, cL: rgba('#ffffff', 0.1) },
        { x: cx, y: cy + 38 * s, rho: -190, cL: tintColor(pal.irisBot, 1.3, 1.3, 1.35) },
        { x: cx + 32 * s, y: cy + 28 * s, rho: -190, cL: rgba('#ffffff', 0.1) },
        { x: cx, y: cy + 54 * s, rho: -190, cL: tintColor(pal.irisBot, 1.4, 1.4, 1.4) },
      ],
      { kind: 'diffusionHarmonic' },
      { group: params.irisGroup, depthZ: z + 0.06 },
    ).faceId;

    // 6. Dual Specular Catchlights
    const specMain = this.addSmoothOval(
      cx - 20 * s,
      cy - 18 * s,
      15 * s,
      13 * s,
      { top: rgba('#ffffff'), right: rgba('#ffffff'), bot: rgba('#f0f9ff'), left: rgba('#ffffff') },
      { kind: 'solid', color: rgba('#ffffff', 0.96) },
      { group: params.irisGroup, depthZ: z + 0.07 },
    );
    const specSmall = this.addSmoothOval(
      cx + 22 * s,
      cy + 20 * s,
      7 * s,
      6.5 * s,
      { top: rgba('#ffffff'), right: rgba('#ffffff'), bot: rgba('#e0f2fe'), left: rgba('#ffffff') },
      { kind: 'solid', color: rgba('#ffffff', 0.85) },
      { group: params.irisGroup, depthZ: z + 0.07 },
    );

    // 7. Winged Upper Eyelash Arch (variable-width tapered log-radius stroke)
    const upperLash = this.addTaperedStroke(
      [
        { x: cx - 102 * s, y: cy + 12 * s, rho: dir < 0 ? 180 : -60, c: pal.lashTip },
        { x: cx - 54 * s, y: cy - 48 * s, rho: 210, c: pal.lash },
        { x: cx + 4 * s, y: cy - 60 * s, rho: 230, c: pal.lash },
        { x: cx + 58 * s, y: cy - 46 * s, rho: 200, c: pal.lash },
        { x: cx + 106 * s, y: cy + 8 * s, rho: dir > 0 ? 180 : -60, c: pal.lashTip },
      ],
      { group: params.scleraGroup, depthZ: z + 0.08 },
    );

    // 8. Delicate Lower Eyelash + Double-Eyelid Crease
    const lowerLash = this.addTaperedStroke(
      [
        { x: cx - 64 * s, y: cy + 44 * s, rho: -140, c: pal.crease },
        { x: cx, y: cy + 54 * s, rho: -90, c: pal.lash },
        { x: cx + 64 * s, y: cy + 44 * s, rho: -140, c: pal.crease },
      ],
      { group: params.scleraGroup, depthZ: z + 0.08 },
    );
    const crease = this.addTaperedStroke(
      [
        { x: cx - 72 * s, y: cy - 64 * s, rho: -160, c: pal.crease },
        { x: cx, y: cy - 82 * s, rho: -110, c: pal.crease },
        { x: cx + 72 * s, y: cy - 66 * s, rho: -160, c: pal.crease },
      ],
      { group: params.scleraGroup, depthZ: z + 0.08 },
    );

    // 9. Sculpted Eyebrow
    const browEdges = this.addTaperedStroke(
      [
        { x: cx - 88 * s * dir, y: cy - 110 * s, rho: 80, c: pal.brow },
        { x: cx, y: cy - 126 * s, rho: 120, c: pal.brow },
        { x: cx + 96 * s * dir, y: cy - 102 * s, rho: -40, c: pal.brow },
      ],
      { group: params.browGroup, depthZ: z + 0.09 },
    );

    const node: SceneNode = {
      id: this.allocNodeId(),
      visible: true,
      opacity: 1000,
      blend: 'normal',
      clipFace: null,
      payload: { kind: 'empty' },
      children: [
        {
          id: this.allocNodeId(),
          visible: true,
          opacity: 1000,
          blend: 'normal',
          clipFace: null,
          payload: { kind: 'faces', faceIds: [scleraFace] },
          children: [],
        },
        {
          id: this.allocNodeId(),
          visible: true,
          opacity: 1000,
          blend: 'normal',
          clipFace: scleraFace,
          payload: { kind: 'faces', faceIds: [irisFace, pupilFace] },
          children: [
            {
              id: this.allocNodeId(),
              visible: true,
              opacity: 720,
              blend: 'screen',
              clipFace: scleraFace,
              payload: { kind: 'faces', faceIds: [irisGlow] },
              children: [],
            },
            {
              id: this.allocNodeId(),
              visible: true,
              opacity: 680,
              blend: 'multiply',
              clipFace: scleraFace,
              payload: { kind: 'faces', faceIds: [lidShadow] },
              children: [],
            },
            {
              id: this.allocNodeId(),
              visible: true,
              opacity: 1000,
              blend: 'add',
              clipFace: scleraFace,
              payload: { kind: 'faces', faceIds: [specMain, specSmall] },
              children: [],
            },
          ],
        },
        {
          id: this.allocNodeId(),
          visible: true,
          opacity: 1000,
          blend: 'normal',
          clipFace: null,
          payload: { kind: 'edges', edgeIds: [...upperLash, ...lowerLash, ...crease, ...browEdges] },
          children: [],
        },
      ],
    };

    return { node, scleraFace, irisFace, pupilFace, browEdges };
  }

  /** Build an architectural gallery pillar with fluted shading and automatic `occluder` lightRole. */
  public addArchitecturalPillar(
    params: {
      cx: number;
      yTop: number;
      yBot: number;
      halfW: number;
      litColor: RgbaF64;
      shadeColor: RgbaF64;
      trimColor: RgbaF64;
    },
    opts?: TagOpts,
  ): { bodyFace: FaceId; trimEdges: EdgeId[] } {
    const { cx, yTop, yBot, halfW, litColor, shadeColor, trimColor } = params;
    const bodyFace = this.addOrganicLoop(
      [
        { x: cx - halfW, y: yTop, rho: -80, cL: litColor },
        { x: cx + halfW, y: yTop, rho: -80, cL: shadeColor },
        { x: cx + halfW * 1.06, y: yBot, rho: -80, cL: tintColor(shadeColor, 0.72, 0.76, 0.84) },
        { x: cx - halfW * 1.06, y: yBot, rho: -80, cL: tintColor(litColor, 0.78, 0.82, 0.88) },
      ],
      { kind: 'diffusionHarmonic' },
      { ...opts, lightRole: opts?.lightRole ?? 'occluder', tension: 0.04 },
    ).faceId;

    const trimEdges = [
      ...this.addTaperedStroke(
        [
          { x: cx - halfW * 0.42, y: yTop + 40, rho: -60, c: trimColor },
          { x: cx - halfW * 0.42, y: yBot - 40, rho: -60, c: tintColor(trimColor, 0.6, 0.65, 0.8) },
        ],
        { group: opts?.group, depthZ: opts?.depthZ },
      ),
      ...this.addTaperedStroke(
        [
          { x: cx + halfW * 0.42, y: yTop + 40, rho: -80, c: tintColor(trimColor, 0.55, 0.6, 0.75) },
          { x: cx + halfW * 0.42, y: yBot - 40, rho: -80, c: tintColor(trimColor, 0.4, 0.45, 0.6) },
        ],
        { group: opts?.group, depthZ: opts?.depthZ },
      ),
    ];

    return { bodyFace, trimEdges };
  }

  /** Helper to create a clean SceneNode for faces or edges. */
  public faceNode(
    faceIds: FaceId[],
    opts?: { blend?: BlendMode; opacity?: number; clipFace?: FaceId | null; children?: SceneNode[] },
  ): SceneNode {
    return {
      id: this.allocNodeId(),
      visible: true,
      opacity: opts?.opacity ?? 1000,
      blend: opts?.blend ?? 'normal',
      clipFace: opts?.clipFace ?? null,
      payload: { kind: 'faces', faceIds },
      children: opts?.children ?? [],
    };
  }

  public edgeNode(
    edgeIds: EdgeId[],
    opts?: { blend?: BlendMode; opacity?: number; clipFace?: FaceId | null; children?: SceneNode[] },
  ): SceneNode {
    return {
      id: this.allocNodeId(),
      visible: true,
      opacity: opts?.opacity ?? 1000,
      blend: opts?.blend ?? 'normal',
      clipFace: opts?.clipFace ?? null,
      payload: { kind: 'edges', edgeIds },
      children: opts?.children ?? [],
    };
  }

  public groupNode(
    children: SceneNode[],
    opts?: { blend?: BlendMode; opacity?: number; clipFace?: FaceId | null },
  ): SceneNode {
    return {
      id: this.allocNodeId(),
      visible: true,
      opacity: opts?.opacity ?? 1000,
      blend: opts?.blend ?? 'normal',
      clipFace: opts?.clipFace ?? null,
      payload: { kind: 'empty' },
      children,
    };
  }

  public buildComplex(): CurveComplex {
    return {
      vertices: this.vertices,
      edges: this.edges,
      faces: this.faces,
    };
  }

  public buildTags(): SemanticTagIndex {
    const faceGroupsObj: Record<string, readonly FaceId[]> = {};
    for (const [k, v] of this.faceGroups.entries()) faceGroupsObj[k] = [...v];
    const edgeGroupsObj: Record<string, readonly EdgeId[]> = {};
    for (const [k, v] of this.edgeGroups.entries()) edgeGroupsObj[k] = [...v];
    const vertexGroupsObj: Record<string, readonly VertexId[]> = {};
    for (const [k, v] of this.vertexGroups.entries()) vertexGroupsObj[k] = [...v];
    const depthObj: Record<string, number> = {};
    for (const [k, v] of this.groupDepthZ.entries()) depthObj[k] = v;

    return {
      faceGroups: faceGroupsObj,
      edgeGroups: edgeGroupsObj,
      vertexGroups: vertexGroupsObj,
      groupDepthZ: depthObj,
      occluderFaceIds: [...this.occluderFaces],
      receiver25DFaceIds: [...this.receiver25DFaces],
      emissiveEdgeIds: [...this.emissiveEdges],
    };
  }
}
