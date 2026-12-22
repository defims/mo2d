// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * mo2d v9.0 Production-Grade Flagship Showcases — 8 Core Selling Points (`docs/overview.zh-CN.md`).
 *
 * Every showcase materializes a genuine, `validateWorldWellFormed`-verified `WorldStateV9`
 * with rich multi-region shared-edge `CurveComplex` topology, orthogonal `clipFace` & 4-state
 * `BlendMode` `SceneTree`, typed `EncapsulatedAsset` `PublicInterface` ports, standard `Matter`
 * drivers, and interactive 2D `LawfulLens` handles — zero mock geometry, zero bypass of the
 * v9.0 formal state machine.
 */

import {
  validateEncapsulatedAsset,
  type Capability,
  type EncapsulatedAsset,
  type PortSpec,
} from './cocreate_caps.ts';
import {
  computeRationalSplit,
  createBilateralColor,
  createPosWeight,
  createVertex,
  findEdge,
  isFaceStrictClosed,
  splitComplexEdge,
  type BilateralColor,
  type CurveComplex,
  type CurveEdge,
  type EdgeId,
  type Face,
  type FaceId,
  type FillStyle,
  type HalfEdge,
  type PortId,
  type RgbaF64,
  type Scalar,
  type Vertex,
  type VertexId,
} from './curve_complex.ts';
import {
  createSimplexWeights,
  oneHotSimplex,
  sphereToDualSelectors,
  TICKS_PER_SECOND,
  type Matter,
  type WarpEdge,
} from './matter_lens.ts';
import { createSvfHandle, type BitmapTextureV9, type SvfHandle } from './render_v9.ts';
import { rewriteSceneForSplit, type BlendMode, type SceneNode } from './scene_tree.ts';
import {
  evalParticlesSeeded,
  PhysicsRibbonState,
  type EvaluatedStageView,
  type InteractiveLensHandle,
  type VisualGuideLine,
} from './std_library.ts';
import {
  createEmptyWorldV9,
  syncEpochsFromComplex,
  validateWorldWellFormed,
  type WorldStateV9,
} from './world_machine.ts';

// ---------------------------------------------------------------------------
// 1. Showcase Identifiers, Metadata & Extended Analytical View Contracts
// ---------------------------------------------------------------------------

export const SHOWCASE_IDS = [
  'showcase/cel_portrait',
  'showcase/live2d_avatar',
  'showcase/dance_retarget',
  'showcase/cocreate_loop',
  'showcase/builder_driver_v2',
  'showcase/code_warp_dag',
  'showcase/cpu_gpu_isomorphic',
  'showcase/raytrace_2d_gi',
] as const;

export type ShowcaseId = (typeof SHOWCASE_IDS)[number];

export interface ShowcasePointLight2D {
  readonly id: string;
  readonly worldX: number;
  readonly worldY: number;
  readonly color: readonly [number, number, number];
  readonly intensity: number;
  readonly radiusWorld: number;
  readonly softSpread: number;
  readonly castsShadows: boolean;
}

export interface LightingScene2D {
  readonly enabled: boolean;
  readonly ambient: readonly [number, number, number];
  readonly lights: readonly ShowcasePointLight2D[];
  readonly occluderFaceIds: readonly FaceId[];
  readonly characterFaceIds: readonly FaceId[];
  readonly emissiveEdgeIds: readonly EdgeId[];
  readonly celTerminator: number;
  readonly rimStrength: number;
  readonly giBounceStrength: number;
}

export interface WarpFormulaTelemetry {
  readonly masterArcLength: number;
  readonly masterCurvature: number;
  readonly masterBendRatio: number;
  readonly drivenThicknessRho: number;
  readonly drivenFanAngleDeg: number;
  readonly drivenHueShiftDeg: number;
  readonly dagEdgeSummary: string;
}

export interface ShowcaseMeta {
  readonly id: ShowcaseId;
  readonly index: string;
  readonly title: string;
  readonly shortTitle: string;
  readonly subtitle: string;
  readonly axiomProof: string;
  readonly guideHint: string;
  readonly defaultCapability: Capability;
  readonly autoAnimate: boolean;
  readonly portLabels: Readonly<Record<PortId, string>>;
  readonly discreteLabels?: Readonly<Record<PortId, readonly string[]>>;
}

export const SHOWCASE_META: readonly ShowcaseMeta[] = [
  {
    id: 'showcase/cel_portrait',
    index: '01',
    title: '复杂矢量渐变笔触人物',
    shortTitle: '渐变笔触人物',
    subtitle: '共边零缝隙双边扩散曲线 + 对数半径变宽笔刷 + 虹膜裁剪合成',
    axiomProof: '公理 1 · shared_edge_deform_zero_gap',
    guideHint: '直接拖拽面部或刘海共边顶点，验证相邻色块变形零白缝，并拖动光源手柄实时改变皮肤与发丝扩散过渡。',
    defaultCapability: 'builder',
    autoAnimate: true,
    portLabels: {
      1: '主光方向',
      2: '笔触粗细 (ρ)',
      3: '面颊扩散柔度',
      4: '风格色盘',
    },
    discreteLabels: {
      4: ['晨光赛璐璐', '暮色厚涂', '青黛水墨'],
    },
  },
  {
    id: 'showcase/live2d_avatar',
    index: '02',
    title: 'Live2D 式实时数字人',
    shortTitle: 'Live2D 数字人',
    subtitle: '3D 参考球 2.5D 转头 + 离散表情热切 + 双马尾弹簧次级物理',
    axiomProof: '公理 3 · anchor_reproduction_exact / oneHotSimplex',
    guideHint: '拖拽画布上的琥珀色视线手柄实现 2.5D 立体转头与发丝惯性跟随；一键热切 4 种离散表情。',
    defaultCapability: 'driver',
    autoAnimate: true,
    portLabels: {
      1: '头部水平转角 (Yaw)',
      2: '头部俯仰角 (Pitch)',
      3: '视线追踪强度',
      4: '表情热切',
      5: '发丝物理阻尼',
    },
    discreteLabels: {
      4: ['微笑', '惊讶', '傲娇', '眨眼'],
    },
  },
  {
    id: 'showcase/dance_retarget',
    index: '03',
    title: '跳舞视频 → 矢量动作迁移',
    shortTitle: '舞蹈动作迁移',
    subtitle: '参考舞蹈姿态轨迹落入时间轴 + RK4 SVF 骨架驱动 + 任意帧直接拽线精修',
    axiomProof: '公理 3 · 16-step RK4 SE(2) SVF (det J > 0)',
    guideHint: '先欣赏连续零闪烁的矢量舞蹈与运镜；随时点击「暂停并手修当前帧」，直接拖拽衣摆或手臂顶点精修剪影再继续播放。',
    defaultCapability: 'builder',
    autoAnimate: true,
    portLabels: {
      1: '时间轴进度',
      2: '节拍律动幅度',
      3: '参考舞段 / 运镜',
      4: '手修锁定保护',
    },
    discreteLabels: {
      3: ['律动热身', '侧身甩手', '推镜卡点'],
    },
  },
  {
    id: 'showcase/cocreate_loop',
    index: '04',
    title: '人机往复共创闭环',
    shortTitle: '人机往复共创',
    subtitle: '人类锁定关键轮廓 + 无损 SemanticDiff + MVCC 零污染 AI 分支预览与冲突守卫',
    axiomProof: '公理 4 · human_protected_safety / coalesce_deform_exact',
    guideHint: '画稿已锁定 3 个关键轮廓点（金圈）。拖拽任意点生成 SemanticDiff，再分别测试「AI 安全润色」与「AI 尝试修改锁定点」的分支拦截。',
    defaultCapability: 'builder',
    autoAnimate: false,
    portLabels: {
      1: '面甲能源光强',
      2: '战损阴影权重',
      3: '涂装方案',
    },
    discreteLabels: {
      3: ['霜蓝原型', '赤金警卫', '暗夜隐身'],
    },
  },
  {
    id: 'showcase/builder_driver_v2',
    index: '05',
    title: '造车 vs 开车 & v1→v2 零报废升级',
    shortTitle: '造车/开车分工',
    subtitle: 'Driver 模式严禁误改私有几何；动画播放中一键原地美术 v1→v2 换装且脚本零报错',
    axiomProof: '公理 4 · worldDriver_preserves_rig / worldUpgrade_preserves_driver_script',
    guideHint: '当前默认处于 Driver（开车）模式：尝试拖拽顶点会被内核拦截，而公开端口流畅驱动演出；点击「原地升级美术 v1→v2」查看实时换装且动作不断。',
    defaultCapability: 'driver',
    autoAnimate: true,
    portLabels: {
      1: '披风风场',
      2: '圣剑蓄能',
      3: '战斗姿态',
      4: '演出节奏',
    },
    discreteLabels: {
      3: ['警戒待机', '挥剑突刺', '圣盾格挡'],
    },
  },
  {
    id: 'showcase/code_warp_dag',
    index: '06',
    title: '代码自定义线与线联动',
    shortTitle: '代码线联动',
    subtitle: '主动曲线 A 的弧长与曲率经无环 WarpDAG 纯函数实时驱动从动羽翼 B/C 的粗细与色彩',
    axiomProof: '公理 3 · warpDag_no_cycle (任意长度循环依赖拦截)',
    guideHint: '拖动左侧主控弦 A（或调整联动系数），观察右侧从动羽翼的笔刷粗细、展开扇角与色相以纯函数实时联动；可点击「测试成环拦截」验证 DAG 守卫。',
    defaultCapability: 'builder',
    autoAnimate: true,
    portLabels: {
      1: '主弦弯曲度 (A)',
      2: '曲率→粗细增益',
      3: '弧长→开扇增益',
      4: '耦合色相偏移',
    },
  },
  {
    id: 'showcase/cpu_gpu_isomorphic',
    index: '07',
    title: '高性能与 CPU/GPU 同构加速',
    shortTitle: 'CPU/GPU 同构',
    subtitle: '高密度多段有理贝塞尔极光场 + 16 字节对齐 GPU 打包 + CPU↔WGSL f32 同构校验',
    axiomProof: '公理 5 · RFC-002 CPU Oracle ↔ WGSL f32 Parity',
    guideHint: '切换曲线密度档位，实测纯平坦 SoA 求值耗时与 16 字节 GPU 缓冲打包体积，并可原地运行真实 CPU↔WGSL f32 同构像素校验。',
    defaultCapability: 'driver',
    autoAnimate: true,
    portLabels: {
      1: '涡旋场强度',
      2: '流体相位速度',
      3: '曲线负载档位',
    },
    discreteLabels: {
      3: ['标准 (56 边)', '密集 (96 边)', '压测 (144 边)'],
    },
  },
  {
    id: 'showcase/raytrace_2d_gi',
    index: '08',
    title: '2D 实时光追全局光照 & 2.5D 打光',
    shortTitle: '2D 光追与打光',
    subtitle: '基于 CurveComplex 解析边表的 2D 软阴影光追、霓虹漫反射与 2.5D 角色立体明暗交界线',
    axiomProof: '公理 2 + RFC-002 下游解析边表光照扩展 (Multiply / Add / Screen)',
    guideHint: '直接在画布上拖动暖色主光源与青色霓虹边缘光手柄，观察遮挡柱实时投射 2D 软阴影，角色面颊随光源实时切换 2.5D 明暗交界线。',
    defaultCapability: 'driver',
    autoAnimate: true,
    portLabels: {
      1: '暖主光 X',
      2: '暖主光 Y',
      3: '青霓虹光 X',
      4: '青霓虹光 Y',
      5: '光照氛围预设',
    },
    discreteLabels: {
      5: ['雨夜霓虹', '琥珀剧场', '冷月侧逆光'],
    },
  },
];

export function isShowcaseId(id: string): id is ShowcaseId {
  return (SHOWCASE_IDS as readonly string[]).includes(id);
}

export function getShowcaseMeta(id: ShowcaseId): ShowcaseMeta {
  return SHOWCASE_META.find((m) => m.id === id) ?? SHOWCASE_META[0];
}

// ---------------------------------------------------------------------------
// 2. Topological ComplexBuilder (Guarantees Valid Shared-Edge CurveComplex)
// ---------------------------------------------------------------------------

function rgba(hex: string, a = 1.0): RgbaF64 {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [r, g, b, a];
}

function mixRgba(a: RgbaF64, b: RgbaF64, t: number): RgbaF64 {
  const u = Math.max(0, Math.min(1, t));
  return [
    a[0] + (b[0] - a[0]) * u,
    a[1] + (b[1] - a[1]) * u,
    a[2] + (b[2] - a[2]) * u,
    a[3] + (b[3] - a[3]) * u,
  ];
}

interface EdgeSpec {
  ctrlX?: number;
  ctrlY?: number;
  ctrlRho?: number;
  w?: number;
  cStartL: RgbaF64;
  cStartR?: RgbaF64;
  cEndL?: RgbaF64;
  cEndR?: RgbaF64;
  softness?: number;
}

class ComplexBuilder {
  public vertices: Vertex[] = [];
  public edges: CurveEdge[] = [];
  public faces: Face[] = [];
  private nextVid = 1;
  private nextEid = 1;
  private nextFid = 1;

  v(x: number, y: number, rho = 0): VertexId {
    const id = this.nextVid++;
    this.vertices.push(createVertex(id, Math.round(x), Math.round(y), Math.round(rho)));
    return id;
  }

  vPos(id: VertexId): readonly [number, number, number] {
    const v = this.vertices.find((item) => item.id === id);
    if (!v) throw new Error(`Missing vertex ${id}`);
    return [v.x, v.y, v.rho];
  }

  e(vStart: VertexId, vEnd: VertexId, spec: EdgeSpec): EdgeId {
    const [x0, y0, r0] = this.vPos(vStart);
    const [x2, y2, r2] = this.vPos(vEnd);
    const id = this.nextEid++;
    const cx = spec.ctrlX !== undefined ? Math.round(spec.ctrlX) : Math.round((x0 + x2) * 0.5);
    const cy = spec.ctrlY !== undefined ? Math.round(spec.ctrlY) : Math.round((y0 + y2) * 0.5);
    const cr = spec.ctrlRho !== undefined ? Math.round(spec.ctrlRho) : Math.round((r0 + r2) * 0.5);
    const soft = spec.softness ?? 2.5;
    const cSL = spec.cStartL;
    const cSR = spec.cStartR ?? cSL;
    const cEL = spec.cEndL ?? cSL;
    const cER = spec.cEndR ?? cSR;

    this.edges.push({
      id,
      vStart,
      vEnd,
      ctrlX: cx,
      ctrlY: cy,
      ctrlRho: cr,
      posWeight: createPosWeight(spec.w ?? 1.0),
      colorStart: createBilateralColor(cSL, cSR, soft),
      colorEnd: createBilateralColor(cEL, cER, soft),
      topoEpoch: 0,
    });
    return id;
  }

  /** Build a closed face from ordered HalfEdges and verify StrictFaceClosed immediately. */
  f(halfEdges: readonly HalfEdge[], fill: FillStyle): FaceId {
    const id = this.nextFid++;
    const face: Face = { id, halfEdges: [...halfEdges], fill, topoEpoch: 0 };
    const tmpComplex: CurveComplex = {
      vertices: this.vertices,
      edges: this.edges,
      faces: [...this.faces, face],
    };
    if (!isFaceStrictClosed(tmpComplex, face)) {
      throw new Error(`Showcase ComplexBuilder produced unclosed Face #${id}`);
    }
    this.faces.push(face);
    return id;
  }

  /** Helper: create a closed loop of curved segments from control points & return `{ faceId, edgeIds, vertexIds }`. */
  addCurvedLoop(
    pts: readonly {
      x: number;
      y: number;
      rho?: number;
      /** Control point for outgoing segment to next vertex */
      cx?: number;
      cy?: number;
      w?: number;
      cL: RgbaF64;
      cR?: RgbaF64;
      soft?: number;
    }[],
    fill: FillStyle,
  ): { faceId: FaceId; edgeIds: EdgeId[]; vertexIds: VertexId[] } {
    const vertexIds = pts.map((p) => this.v(p.x, p.y, p.rho ?? 0));
    const edgeIds: EdgeId[] = [];
    const halfEdges: HalfEdge[] = [];
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const curr = pts[i];
      const next = pts[(i + 1) % n];
      const eid = this.e(vertexIds[i], vertexIds[(i + 1) % n], {
        ctrlX: curr.cx,
        ctrlY: curr.cy,
        w: curr.w ?? 1.0,
        cStartL: curr.cL,
        cStartR: curr.cR ?? curr.cL,
        cEndL: next.cL,
        cEndR: next.cR ?? next.cL,
        softness: curr.soft ?? 2.8,
      });
      edgeIds.push(eid);
      halfEdges.push({ edge: eid, forward: true });
    }
    const faceId = this.f(halfEdges, fill);
    return { faceId, edgeIds, vertexIds };
  }

  /** Helper: build an open tapered calligraphy/accent stroke chain (not part of a face). */
  addOpenStroke(
    pts: readonly {
      x: number;
      y: number;
      rho: number;
      cx?: number;
      cy?: number;
      w?: number;
      c: RgbaF64;
    }[],
  ): { edgeIds: EdgeId[]; vertexIds: VertexId[] } {
    const vertexIds = pts.map((p) => this.v(p.x, p.y, p.rho));
    const edgeIds: EdgeId[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      edgeIds.push(
        this.e(vertexIds[i], vertexIds[i + 1], {
          ctrlX: a.cx,
          ctrlY: a.cy,
          w: a.w ?? 1.0,
          cStartL: a.c,
          cEndL: b.c,
          softness: 1.4,
        }),
      );
    }
    return { edgeIds, vertexIds };
  }

  /** Helper: ellipse/circle closed loop using 4 rational quadratic Bézier arcs (`w = sqrt(2)/2`). */
  addOval(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    colors: { top: RgbaF64; right: RgbaF64; bot: RgbaF64; left: RgbaF64 },
    fill: FillStyle,
    rho = -260,
  ): { faceId: FaceId; edgeIds: EdgeId[]; vertexIds: VertexId[] } {
    const w = 0.7071;
    return this.addCurvedLoop(
      [
        { x: cx, y: cy - ry, rho, cx: cx + rx, cy: cy - ry, w, cL: colors.top },
        { x: cx + rx, y: cy, rho, cx: cx + rx, cy: cy + ry, w, cL: colors.right },
        { x: cx, y: cy + ry, rho, cx: cx - rx, cy: cy + ry, w, cL: colors.bot },
        { x: cx - rx, y: cy, rho, cx: cx - rx, cy: cy - ry, w, cL: colors.left },
      ],
      fill,
    );
  }

  build(): CurveComplex {
    return {
      vertices: this.vertices,
      edges: this.edges,
      faces: this.faces,
    };
  }
}

function finalizeShowcaseWorld(
  assetId: ShowcaseId,
  complex: CurveComplex,
  sceneChildren: readonly SceneNode[],
  matters: readonly Matter[],
  warpEdges: readonly WarpEdge[],
  warpRank: Readonly<Record<number, number>>,
  publicPorts: readonly PortSpec[],
  portValues: Readonly<Record<PortId, Scalar>>,
  humanProtected: readonly VertexId[] = [],
): WorldStateV9 {
  const asset: EncapsulatedAsset = {
    assetId: 1,
    name: assetId,
    privateComplex: complex,
    privateMatters: matters,
    publicPorts,
    portValues,
  };
  validateEncapsulatedAsset(asset);

  const root: SceneNode = {
    id: 1,
    visible: true,
    opacity: 1000,
    blend: 'normal',
    clipFace: null,
    payload: { kind: 'empty' },
    children: sceneChildren,
  };

  const base = createEmptyWorldV9();
  const world = syncEpochsFromComplex({
    ...base,
    complex,
    scene: root,
    matters,
    warpEdges,
    warpRank,
    publicPorts,
    portValues,
    assets: [asset],
    humanProtected: [...humanProtected],
  });
  validateWorldWellFormed(world);
  return world;
}

// ---------------------------------------------------------------------------
// 3. Materialize All 8 Production-Grade Flagship Worlds
// ---------------------------------------------------------------------------

/**
 * Showcase 01: 复杂矢量渐变笔触人物 ("Sora · 苍羽")
 * Genuine multi-region cel-shaded & bilateral diffusion anime bust with:
 * - Shared topological seams between Left Cheek / Right Cheek / Jaw, Neck / Collar Shadow,
 *   and Crown Hair / Front Bangs (`shared_edge_deform_zero_gap`)
 * - Clipped iris + pupil + specular catchlights (`clipFace: sclera`)
 * - Tapered calligraphy brush hair locks and ink lineart (`rho` log-radius profile)
 */
function buildCelPortraitWorld(): WorldStateV9 {
  const b = new ComplexBuilder();

  // --- A. Layered Back Hair silhouette (deep indigo-to-violet diffusion) ---
  const backHair = b.addCurvedLoop(
    [
      { x: 0, y: -980, rho: -80, cx: 520, cy: -960, cL: rgba('#3b4a8f') },
      { x: 640, y: -380, rho: 40, cx: 790, cy: 140, cL: rgba('#282f66') },
      { x: 690, y: 740, rho: 80, cx: 460, cy: 960, cL: rgba('#191c42') },
      { x: 240, y: 780, rho: -60, cx: 0, cy: 860, cL: rgba('#252a5c') },
      { x: -240, y: 780, rho: -60, cx: -460, cy: 960, cL: rgba('#1a1f47') },
      { x: -690, y: 740, rho: 80, cx: -790, cy: 140, cL: rgba('#242b5e') },
      { x: -640, y: -380, rho: 40, cx: -520, cy: -960, cL: rgba('#4458a8') },
    ],
    { kind: 'diffusionHarmonic' },
  );

  // --- B. Shoulders & Stylized Mandarin Collar Jacket (shared collar seam!) ---
  const vCollarL = b.v(-190, 440, 20);
  const vCollarMid = b.v(0, 560, 40);
  const vCollarR = b.v(190, 440, 20);
  const vShldL = b.v(-620, 680, 60);
  const vHemL = b.v(-560, 1020, 40);
  const vHemMid = b.v(0, 1040, 30);
  const vHemR = b.v(560, 1020, 40);
  const vShldR = b.v(620, 680, 60);

  // Shared center lapel edge (vCollarMid -> vHemMid) separating Left Jacket & Right Jacket
  const eJacketSeam = b.e(vCollarMid, vHemMid, {
    ctrlX: -18,
    ctrlY: 800,
    cStartL: rgba('#293757'),
    cStartR: rgba('#1b253d'),
    cEndL: rgba('#384d78'),
    cEndR: rgba('#141c30'),
    softness: 3.0,
  });
  const eJ_L1 = b.e(vCollarL, vCollarMid, { ctrlX: -90, ctrlY: 530, cStartL: rgba('#475c8a'), cEndL: rgba('#2f3f63') });
  const eJ_L2 = b.e(vHemMid, vHemL, { ctrlX: -290, ctrlY: 1050, cStartL: rgba('#283654'), cEndL: rgba('#1e2942') });
  const eJ_L3 = b.e(vHemL, vShldL, { ctrlX: -640, ctrlY: 850, cStartL: rgba('#23304d'), cEndL: rgba('#3f5585') });
  const eJ_L4 = b.e(vShldL, vCollarL, { ctrlX: -430, ctrlY: 520, cStartL: rgba('#526ca3'), cEndL: rgba('#475c8a') });
  const fJacketL = b.f(
    [
      { edge: eJ_L1, forward: true },
      { edge: eJacketSeam, forward: true },
      { edge: eJ_L2, forward: true },
      { edge: eJ_L3, forward: true },
      { edge: eJ_L4, forward: true },
    ],
    { kind: 'diffusionHarmonic' },
  );

  const eJ_R1 = b.e(vCollarMid, vCollarR, { ctrlX: 90, ctrlY: 530, cStartL: rgba('#1c2640'), cEndL: rgba('#283657') });
  const eJ_R2 = b.e(vCollarR, vShldR, { ctrlX: 430, ctrlY: 520, cStartL: rgba('#2c3d63'), cEndL: rgba('#212e4d') });
  const eJ_R3 = b.e(vShldR, vHemR, { ctrlX: 640, ctrlY: 850, cStartL: rgba('#1b2540'), cEndL: rgba('#12182b') });
  const eJ_R4 = b.e(vHemR, vHemMid, { ctrlX: 290, ctrlY: 1050, cStartL: rgba('#131b30'), cEndL: rgba('#182138') });
  const fJacketR = b.f(
    [
      { edge: eJ_R1, forward: true },
      { edge: eJ_R2, forward: true },
      { edge: eJ_R3, forward: true },
      { edge: eJ_R4, forward: true },
      { edge: eJacketSeam, forward: false }, // EXACT shared seam reversed!
    ],
    { kind: 'diffusionHarmonic' },
  );

  // Golden collar trim stroke
  const goldTrim = b.addOpenStroke([
    { x: -195, y: 448, rho: 110, cx: -90, cy: 550, c: rgba('#f6c967') },
    { x: 0, y: 572, rho: 150, cx: 90, cy: 550, c: rgba('#fde6a6') },
    { x: 195, y: 448, rho: 100, c: rgba('#d99b38') },
  ]);

  // --- C. Neck + Cast Shadow (shared with collar!) ---
  const vNeckTL = b.v(-125, 250, -80);
  const vNeckTR = b.v(125, 250, -80);
  const eNeck1 = b.e(vNeckTL, vNeckTR, { ctrlX: 0, ctrlY: 280, cStartL: rgba('#e2a696'), cEndL: rgba('#cc887c') });
  const eNeck2 = b.e(vNeckTR, vCollarR, { ctrlX: 145, ctrlY: 360, cStartL: rgba('#d99b8d'), cEndL: rgba('#f0bfae') });
  const eNeck3 = b.e(vCollarL, vNeckTL, { ctrlX: -145, ctrlY: 360, cStartL: rgba('#ffe0d1'), cEndL: rgba('#f4c4b3') });
  const fNeck = b.f(
    [
      { edge: eNeck1, forward: true },
      { edge: eNeck2, forward: true },
      { edge: eJ_R1, forward: false },
      { edge: eJ_L1, forward: false },
      { edge: eNeck3, forward: true },
    ],
    { kind: 'diffusionHarmonic' },
  );

  // --- D. Sculpted Anime Face Split by Central Light/Shadow Shared Seam (Zero Gap!) ---
  // Left face = sunlit warm porcelain; Right face = cool soft lavender-peach shaded side
  const vForehead = b.v(0, -560, -140);
  const vNoseBridge = b.v(8, -60, -200);
  const vChin = b.v(0, 345, -40);
  const vTempleL = b.v(-410, -240, -60);
  const vCheekL = b.v(-375, 115, 20);
  const vTempleR = b.v(410, -240, -60);
  const vCheekR = b.v(375, 115, 20);

  // Shared vertical bilateral seam down face centerline (Left = warm light, Right = cool shadow)
  const eFaceMid1 = b.e(vForehead, vNoseBridge, {
    ctrlX: -10,
    ctrlY: -310,
    cStartL: rgba('#fff1e6'),
    cStartR: rgba('#f7d5c8'),
    cEndL: rgba('#ffebe0'),
    cEndR: rgba('#f0c5b9'),
    softness: 4.5,
  });
  const eFaceMid2 = b.e(vNoseBridge, vChin, {
    ctrlX: 16,
    ctrlY: 145,
    cStartL: rgba('#ffdfd1'),
    cStartR: rgba('#eab7ab'),
    cEndL: rgba('#fad1c3'),
    cEndR: rgba('#df9f95'),
    softness: 4.5,
  });

  const eFaceL1 = b.e(vChin, vCheekL, { ctrlX: -225, ctrlY: 305, cStartL: rgba('#fbd4c6'), cEndL: rgba('#ffcbc4') });
  const eFaceL2 = b.e(vCheekL, vTempleL, { ctrlX: -435, ctrlY: -60, cStartL: rgba('#ffc7c0'), cEndL: rgba('#ffe8dc') });
  const eFaceL3 = b.e(vTempleL, vForehead, { ctrlX: -280, ctrlY: -520, cStartL: rgba('#ffece2'), cEndL: rgba('#fff4eb') });
  const fFaceL = b.f(
    [
      { edge: eFaceMid1, forward: true },
      { edge: eFaceMid2, forward: true },
      { edge: eFaceL1, forward: true },
      { edge: eFaceL2, forward: true },
      { edge: eFaceL3, forward: true },
    ],
    { kind: 'diffusionHarmonic' },
  );

  const eFaceR1 = b.e(vForehead, vTempleR, { ctrlX: 280, ctrlY: -520, cStartL: rgba('#f6d4c7'), cEndL: rgba('#e8b8ad') });
  const eFaceR2 = b.e(vTempleR, vCheekR, { ctrlX: 435, ctrlY: -60, cStartL: rgba('#e5b0a5'), cEndL: rgba('#dba19b') });
  const eFaceR3 = b.e(vCheekR, vChin, { ctrlX: 225, ctrlY: 305, cStartL: rgba('#d89993'), cEndL: rgba('#df9f95') });
  const fFaceR = b.f(
    [
      { edge: eFaceR1, forward: true },
      { edge: eFaceR2, forward: true },
      { edge: eFaceR3, forward: true },
      { edge: eFaceMid2, forward: false },
      { edge: eFaceMid1, forward: false },
    ],
    { kind: 'diffusionHarmonic' },
  );

  // Soft blush diffusion ovals (composited with Multiply)
  const blushL = b.addOval(
    -215,
    105,
    92,
    48,
    { top: rgba('#ff949c', 0.45), right: rgba('#ff7a8a', 0.35), bot: rgba('#ff949c', 0.15), left: rgba('#ff8694', 0.4) },
    { kind: 'diffusionHarmonic' },
  );
  const blushR = b.addOval(
    215,
    105,
    92,
    48,
    { top: rgba('#f08291', 0.42), right: rgba('#e67085', 0.32), bot: rgba('#f08291', 0.15), left: rgba('#eb7a8c', 0.38) },
    { kind: 'diffusionHarmonic' },
  );

  // --- E. Expressive Anime Eyes (Sclera + Clipped Gradient Iris + Pupil + Add Specular!) ---
  const scleraL = b.addCurvedLoop(
    [
      { x: -285, y: -55, rho: -180, cx: -195, cy: -145, cL: rgba('#f5f7ff') },
      { x: -95, y: -42, rho: -180, cx: -120, cy: 38, cL: rgba('#e2e8f8') },
      { x: -195, y: 42, rho: -180, cx: -270, cy: 25, cL: rgba('#ffffff') },
    ],
    { kind: 'diffusionHarmonic' },
  );
  const irisL = b.addOval(
    -185,
    -35,
    66,
    78,
    { top: rgba('#172554'), right: rgba('#2563eb'), bot: rgba('#38bdf8'), left: rgba('#1d4ed8') },
    { kind: 'diffusionHarmonic' },
  );
  const pupilL = b.addOval(
    -185,
    -32,
    28,
    36,
    { top: rgba('#090d1f'), right: rgba('#0f172a'), bot: rgba('#1e293b'), left: rgba('#090d1f') },
    { kind: 'solid', color: rgba('#0b1024') },
  );
  const specL = b.addOval(
    -208,
    -60,
    20,
    16,
    { top: rgba('#ffffff'), right: rgba('#e0f2fe'), bot: rgba('#bae6fd'), left: rgba('#ffffff') },
    { kind: 'solid', color: rgba('#ffffff', 0.96) },
  );

  const scleraR = b.addCurvedLoop(
    [
      { x: 95, y: -42, rho: -180, cx: 195, cy: -145, cL: rgba('#e2e8f8') },
      { x: 285, y: -55, rho: -180, cx: 270, cy: 25, cL: rgba('#f0f4ff') },
      { x: 195, y: 42, rho: -180, cx: 120, cy: 38, cL: rgba('#ffffff') },
    ],
    { kind: 'diffusionHarmonic' },
  );
  const irisR = b.addOval(
    185,
    -35,
    66,
    78,
    { top: rgba('#172554'), right: rgba('#1d4ed8'), bot: rgba('#38bdf8'), left: rgba('#2563eb') },
    { kind: 'diffusionHarmonic' },
  );
  const pupilR = b.addOval(
    185,
    -32,
    28,
    36,
    { top: rgba('#090d1f'), right: rgba('#0f172a'), bot: rgba('#1e293b'), left: rgba('#090d1f') },
    { kind: 'solid', color: rgba('#0b1024') },
  );
  const specR = b.addOval(
    164,
    -60,
    20,
    16,
    { top: rgba('#ffffff'), right: rgba('#e0f2fe'), bot: rgba('#bae6fd'), left: rgba('#ffffff') },
    { kind: 'solid', color: rgba('#ffffff', 0.96) },
  );

  // Tapered Eyelashes, Brows, Nose & Smile (Calligraphic variable-width rho!)
  const lashL = b.addOpenStroke([
    { x: -310, y: -46, rho: -80, cx: -215, cy: -158, c: rgba('#171936') },
    { x: -165, y: -96, rho: 260, cx: -120, cy: -80, c: rgba('#111329') },
    { x: -86, y: -42, rho: -160, c: rgba('#2b305e') },
  ]);
  const lashR = b.addOpenStroke([
    { x: 86, y: -42, rho: -160, cx: 120, cy: -80, c: rgba('#2b305e') },
    { x: 165, y: -96, rho: 260, cx: 215, cy: -158, c: rgba('#111329') },
    { x: 310, y: -46, rho: -80, c: rgba('#171936') },
  ]);
  const browL = b.addOpenStroke([
    { x: -290, y: -175, rho: -140, cx: -195, cy: -225, c: rgba('#2c366b') },
    { x: -95, y: -178, rho: 40, c: rgba('#1d244d') },
  ]);
  const browR = b.addOpenStroke([
    { x: 95, y: -178, rho: 40, cx: 195, cy: -225, c: rgba('#1d244d') },
    { x: 290, y: -175, rho: -140, c: rgba('#2c366b') },
  ]);
  const noseMouth = b.addOpenStroke([
    { x: -4, y: 65, rho: -220, cx: 14, cy: 96, c: rgba('#b3746d') },
    { x: 0, y: 112, rho: -280, c: rgba('#d18f86') },
  ]);
  const smile = b.addOpenStroke([
    { x: -72, y: 205, rho: -180, cx: 0, cy: 256, c: rgba('#c76773') },
    { x: 74, y: 204, rho: -160, c: rgba('#a84d5b') },
  ]);

  // --- F. Sculpted Front Hair Bangs & Crown (Rich Bilateral Diffusion + Tapered Tips!) ---
  const frontBangs = b.addCurvedLoop(
    [
      { x: 0, y: -920, rho: 40, cx: 480, cy: -880, cL: rgba('#5d74d6') },
      { x: 540, y: -320, rho: 80, cx: 580, cy: 210, cL: rgba('#3b4a96') },
      { x: 430, y: 520, rho: -180, cx: 390, cy: 80, cL: rgba('#252d63') },
      { x: 350, y: -210, rho: 30, cx: 290, cy: -40, cL: rgba('#4a5cb5') },
      { x: 245, y: -115, rho: -200, cx: 205, cy: -310, cL: rgba('#6c84e8') },
      { x: 110, y: -395, rho: 20, cx: 65, cy: -140, cL: rgba('#7b96f5') },
      { x: 12, y: -85, rho: -220, cx: -50, cy: -280, cL: rgba('#95b2ff') },
      { x: -110, y: -400, rho: 20, cx: -195, cy: -220, cL: rgba('#6e89ed') },
      { x: -245, y: -120, rho: -200, cx: -295, cy: -310, cL: rgba('#5267c4') },
      { x: -350, y: -220, rho: 30, cx: -395, cy: 90, cL: rgba('#3e4e9e') },
      { x: -435, y: 515, rho: -180, cx: -585, cy: 200, cL: rgba('#242c61') },
      { x: -540, y: -320, rho: 80, cx: -480, cy: -880, cL: rgba('#6c85eb') },
    ],
    { kind: 'diffusionHarmonic' },
  );

  // Hair Angel-Ring Halo Highlight (Screen blend clipped inside frontBangs!)
  const hairHalo = b.addCurvedLoop(
    [
      { x: -380, y: -460, rho: -180, cx: 0, cy: -610, cL: rgba('#c7e2ff', 0.72) },
      { x: 380, y: -460, rho: -180, cx: 210, cy: -430, cL: rgba('#93c5fd', 0.45) },
      { x: 0, y: -495, rho: -180, cx: -210, cy: -430, cL: rgba('#e0f2fe', 0.85) },
    ],
    { kind: 'diffusionHarmonic' },
  );

  // Calligraphic stray ahoge & flowing ink wisps (showcases tapered variable-width brush!)
  const ahoge = b.addOpenStroke([
    { x: -8, y: -905, rho: 120, cx: 80, cy: -1120, c: rgba('#4f64c2') },
    { x: 205, y: -985, rho: -260, c: rgba('#8aa8ff') },
  ]);
  const wispL = b.addOpenStroke([
    { x: -470, y: 120, rho: 130, cx: -590, cy: 480, c: rgba('#273169') },
    { x: -495, y: 785, rho: -280, c: rgba('#5e77db') },
  ]);
  const wispR = b.addOpenStroke([
    { x: 470, y: 120, rho: 130, cx: 595, cy: 480, c: rgba('#202859') },
    { x: 505, y: 785, rho: -280, c: rgba('#495eb8') },
  ]);

  const ports: PortSpec[] = [
    { portId: 1, name: 'light.angle', domain: { kind: 'continuous' }, minVal: -1000, maxVal: 1000 },
    { portId: 2, name: 'brush.weight', domain: { kind: 'continuous' }, minVal: -450, maxVal: 550 },
    { portId: 3, name: 'cheek.softness', domain: { kind: 'continuous' }, minVal: 100, maxVal: 1000 },
    { portId: 4, name: 'style.palette', domain: { kind: 'discreteFin', count: 3 }, minVal: 0, maxVal: 2 },
  ];

  const sceneChildren: SceneNode[] = [
    {
      id: 2,
      visible: true,
      opacity: 1000,
      blend: 'normal',
      clipFace: null,
      payload: { kind: 'faces', faceIds: [backHair.faceId, fJacketL, fJacketR, fNeck] },
      children: [],
    },
    {
      id: 3,
      visible: true,
      opacity: 1000,
      blend: 'normal',
      clipFace: null,
      payload: { kind: 'faces', faceIds: [fFaceL, fFaceR] },
      children: [
        {
          id: 4,
          visible: true,
          opacity: 680,
          blend: 'multiply',
          clipFace: null,
          payload: { kind: 'faces', faceIds: [blushL.faceId, blushR.faceId] },
          children: [],
        },
      ],
    },
    {
      id: 5,
      visible: true,
      opacity: 1000,
      blend: 'normal',
      clipFace: null,
      payload: { kind: 'faces', faceIds: [scleraL.faceId] },
      children: [
        {
          id: 6,
          visible: true,
          opacity: 1000,
          blend: 'normal',
          clipFace: scleraL.faceId,
          payload: { kind: 'faces', faceIds: [irisL.faceId, pupilL.faceId] },
          children: [
            {
              id: 7,
              visible: true,
              opacity: 960,
              blend: 'add',
              clipFace: scleraL.faceId,
              payload: { kind: 'faces', faceIds: [specL.faceId] },
              children: [],
            },
          ],
        },
      ],
    },
    {
      id: 8,
      visible: true,
      opacity: 1000,
      blend: 'normal',
      clipFace: null,
      payload: { kind: 'faces', faceIds: [scleraR.faceId] },
      children: [
        {
          id: 9,
          visible: true,
          opacity: 1000,
          blend: 'normal',
          clipFace: scleraR.faceId,
          payload: { kind: 'faces', faceIds: [irisR.faceId, pupilR.faceId] },
          children: [
            {
              id: 10,
              visible: true,
              opacity: 960,
              blend: 'add',
              clipFace: scleraR.faceId,
              payload: { kind: 'faces', faceIds: [specR.faceId] },
              children: [],
            },
          ],
        },
      ],
    },
    {
      id: 11,
      visible: true,
      opacity: 1000,
      blend: 'normal',
      clipFace: null,
      payload: { kind: 'faces', faceIds: [frontBangs.faceId] },
      children: [
        {
          id: 12,
          visible: true,
          opacity: 760,
          blend: 'screen',
          clipFace: frontBangs.faceId,
          payload: { kind: 'faces', faceIds: [hairHalo.faceId] },
          children: [],
        },
      ],
    },
    {
      id: 13,
      visible: true,
      opacity: 1000,
      blend: 'normal',
      clipFace: null,
      payload: {
        kind: 'edges',
        edgeIds: [
          ...goldTrim.edgeIds,
          eFaceL1,
          eFaceL2,
          eFaceR2,
          eFaceR3,
          ...lashL.edgeIds,
          ...lashR.edgeIds,
          ...browL.edgeIds,
          ...browR.edgeIds,
          ...noseMouth.edgeIds,
          ...smile.edgeIds,
          ...ahoge.edgeIds,
          ...wispL.edgeIds,
          ...wispR.edgeIds,
        ],
      },
      children: [],
    },
  ];

  return finalizeShowcaseWorld(
    'showcase/cel_portrait',
    b.build(),
    sceneChildren,
    [
      {
        id: 1,
        kind: 'sphereRig',
        yaw: 240,
        pitch: -120,
        roll: 0,
        anchorCount: 4,
        blendMode: { kind: 'isomorphic', weights: createSimplexWeights([250, 250, 250, 250]) },
      },
    ],
    [],
    {},
    ports,
    { 1: -280, 2: 80, 3: 640, 4: 0 },
  );
}

/**
 * Showcase 02: Live2D 式实时数字人 ("Hana · 琉璃")
 * True depth-layered 2.5D head rig driven by `SphereRigMatter` + `DiscreteFin(4)` expressions
 * (`oneHotSimplex`) + `PhysicsStep` twin-tail ribbons & ear pendants.
 */
function buildLive2dAvatarWorld(): WorldStateV9 {
  const b = new ComplexBuilder();

  // Twin-tail ribbons (back layer — driven by inverse parallax + PhysicsStep inertia!)
  const tailL = b.addCurvedLoop(
    [
      { x: -460, y: -380, rho: 40, cx: -760, cy: -180, cL: rgba('#db2777') },
      { x: -790, y: 260, rho: 90, cx: -860, cy: 640, cL: rgba('#9d174d') },
      { x: -640, y: 880, rho: -180, cx: -520, cy: 480, cL: rgba('#f472b6') },
      { x: -430, y: -60, rho: 20, cx: -410, cy: -220, cL: rgba('#be185d') },
    ],
    { kind: 'diffusionHarmonic' },
  );
  const tailR = b.addCurvedLoop(
    [
      { x: 460, y: -380, rho: 40, cx: 410, cy: -220, cL: rgba('#be185d') },
      { x: 430, y: -60, rho: 20, cx: 520, cy: 480, cL: rgba('#f472b6') },
      { x: 640, y: 880, rho: -180, cx: 860, cy: 640, cL: rgba('#9d174d') },
      { x: 790, y: 260, rho: 90, cx: 760, cy: -180, cL: rgba('#db2777') },
    ],
    { kind: 'diffusionHarmonic' },
  );

  // Back hair crown
  const backHead = b.addOval(
    0,
    -180,
    540,
    570,
    { top: rgba('#ec4899'), right: rgba('#9d174d'), bot: rgba('#500724'), left: rgba('#db2777') },
    { kind: 'diffusionHarmonic' },
  );

  // Torso sailor collar & ribbon bow
  const torso = b.addCurvedLoop(
    [
      { x: -160, y: 410, rho: 20, cx: 0, cy: 490, cL: rgba('#f8fafc') },
      { x: 160, y: 410, rho: 20, cx: 480, cy: 520, cL: rgba('#e2e8f0') },
      { x: 560, y: 980, rho: 40, cx: 0, cy: 1020, cL: rgba('#1e293b') },
      { x: -560, y: 980, rho: 40, cx: -480, cy: 520, cL: rgba('#334155') },
    ],
    { kind: 'diffusionHarmonic' },
  );
  const bowL = b.addCurvedLoop(
    [
      { x: 0, y: 585, rho: -60, cx: -140, cy: 500, cL: rgba('#38bdf8') },
      { x: -210, y: 635, rho: 20, cx: -120, cy: 740, cL: rgba('#0284c7') },
      { x: -20, y: 650, rho: -60, cx: -10, cy: 610, cL: rgba('#7dd3fc') },
    ],
    { kind: 'diffusionHarmonic' },
  );
  const bowR = b.addCurvedLoop(
    [
      { x: 0, y: 585, rho: -60, cx: 10, cy: 610, cL: rgba('#7dd3fc') },
      { x: 20, y: 650, rho: -60, cx: 120, cy: 740, cL: rgba('#0284c7') },
      { x: 210, y: 635, rho: 20, cx: 140, cy: 500, cL: rgba('#38bdf8') },
    ],
    { kind: 'diffusionHarmonic' },
  );

  // Neck
  const neck = b.addCurvedLoop(
    [
      { x: -115, y: 245, rho: -80, cx: 0, cy: 265, cL: rgba('#e8aa9c') },
      { x: 115, y: 245, rho: -80, cx: 130, cy: 360, cL: rgba('#df9a8c') },
      { x: 140, y: 465, rho: -80, cx: 0, cy: 520, cL: rgba('#ffd9ca') },
      { x: -140, y: 465, rho: -80, cx: -130, cy: 360, cL: rgba('#ffe6db') },
    ],
    { kind: 'diffusionHarmonic' },
  );

  // Ears + Star Ear Pendants
  const earL = b.addOval(-395, 10, 62, 102, { top: rgba('#ffe5d9'), right: rgba('#f3baa8'), bot: rgba('#e29f90'), left: rgba('#ffd9ca') }, { kind: 'diffusionHarmonic' });
  const earR = b.addOval(395, 10, 62, 102, { top: rgba('#f6ccbc'), right: rgba('#e29f90'), bot: rgba('#d48d80'), left: rgba('#f0b6a6') }, { kind: 'diffusionHarmonic' });

  // Sculpted Face Contour (shared vertical nose-chin seam)
  const vTop = b.v(0, -515, -100);
  const vMid = b.v(0, -10, -180);
  const vBot = b.v(0, 340, -60);
  const vFL = b.v(-385, -195, -40);
  const vCL = b.v(-340, 125, 0);
  const vFR = b.v(385, -195, -40);
  const vCR = b.v(340, 125, 0);

  const eMid1 = b.e(vTop, vMid, { ctrlX: 0, ctrlY: -260, cStartL: rgba('#fff5ee'), cStartR: rgba('#fce0d5'), cEndL: rgba('#ffefe6'), cEndR: rgba('#f5cfc2'), softness: 4.0 });
  const eMid2 = b.e(vMid, vBot, { ctrlX: 0, ctrlY: 165, cStartL: rgba('#ffe6db'), cStartR: rgba('#f2c3b6'), cEndL: rgba('#fcd6c8'), cEndR: rgba('#e8afa3'), softness: 4.0 });
  const eFL1 = b.e(vBot, vCL, { ctrlX: -205, ctrlY: 315, cStartL: rgba('#fdd7ca'), cEndL: rgba('#ffd5cc') });
  const eFL2 = b.e(vCL, vFL, { ctrlX: -410, ctrlY: -40, cStartL: rgba('#ffd4cc'), cEndL: rgba('#ffece3') });
  const eFL3 = b.e(vFL, vTop, { ctrlX: -255, ctrlY: -485, cStartL: rgba('#fff0e8'), cEndL: rgba('#fff7f2') });
  const fFaceL = b.f(
    [
      { edge: eMid1, forward: true },
      { edge: eMid2, forward: true },
      { edge: eFL1, forward: true },
      { edge: eFL2, forward: true },
      { edge: eFL3, forward: true },
    ],
    { kind: 'diffusionHarmonic' },
  );

  const eFR1 = b.e(vTop, vFR, { ctrlX: 255, ctrlY: -485, cStartL: rgba('#fce2d7'), cEndL: rgba('#f0c2b6') });
  const eFR2 = b.e(vFR, vCR, { ctrlX: 410, ctrlY: -40, cStartL: rgba('#edb9ad'), cEndL: rgba('#e5aba0') });
  const eFR3 = b.e(vCR, vBot, { ctrlX: 205, ctrlY: 315, cStartL: rgba('#e3a79c'), cEndL: rgba('#e8afa3') });
  const fFaceR = b.f(
    [
      { edge: eFR1, forward: true },
      { edge: eFR2, forward: true },
      { edge: eFR3, forward: true },
      { edge: eMid2, forward: false },
      { edge: eMid1, forward: false },
    ],
    { kind: 'diffusionHarmonic' },
  );

  // Expressive Eyes with Clipped Emerald-Cyan Irises
  const sclL = b.addOval(-175, -25, 92, 74, { top: rgba('#eef2ff'), right: rgba('#ffffff'), bot: rgba('#ffffff'), left: rgba('#e2e8f0') }, { kind: 'diffusionHarmonic' });
  const irL = b.addOval(-175, -22, 62, 68, { top: rgba('#065f46'), right: rgba('#0ea5e9'), bot: rgba('#67e8f9'), left: rgba('#0d9488') }, { kind: 'diffusionHarmonic' });
  const pupL = b.addOval(-175, -20, 26, 32, { top: rgba('#052e16'), right: rgba('#052e16'), bot: rgba('#064e3b'), left: rgba('#052e16') }, { kind: 'solid', color: rgba('#071d29') });
  const hiL = b.addOval(-198, -48, 22, 18, { top: rgba('#ffffff'), right: rgba('#ffffff'), bot: rgba('#cffafe'), left: rgba('#ffffff') }, { kind: 'solid', color: rgba('#ffffff', 0.98) });

  const sclR = b.addOval(175, -25, 92, 74, { top: rgba('#eef2ff'), right: rgba('#e2e8f0'), bot: rgba('#ffffff'), left: rgba('#ffffff') }, { kind: 'diffusionHarmonic' });
  const irR = b.addOval(175, -22, 62, 68, { top: rgba('#065f46'), right: rgba('#0d9488'), bot: rgba('#67e8f9'), left: rgba('#0ea5e9') }, { kind: 'diffusionHarmonic' });
  const pupR = b.addOval(175, -20, 26, 32, { top: rgba('#052e16'), right: rgba('#052e16'), bot: rgba('#064e3b'), left: rgba('#052e16') }, { kind: 'solid', color: rgba('#071d29') });
  const hiR = b.addOval(152, -48, 22, 18, { top: rgba('#ffffff'), right: rgba('#ffffff'), bot: rgba('#cffafe'), left: rgba('#ffffff') }, { kind: 'solid', color: rgba('#ffffff', 0.98) });

  // Mouth (morphed cleanly by DiscreteFin expression!)
  const mouth = b.addCurvedLoop(
    [
      { x: -64, y: 185, rho: -220, cx: 0, cy: 196, cL: rgba('#e11d48') },
      { x: 64, y: 185, rho: -220, cx: 0, cy: 252, cL: rgba('#fb7185') },
    ],
    { kind: 'diffusionHarmonic' },
  );

  // Lashes & Brows
  const lashL = b.addOpenStroke([
    { x: -278, y: -32, rho: -60, cx: -180, cy: -125, c: rgba('#3b0764') },
    { x: -84, y: -38, rho: 200, c: rgba('#1f1235') },
  ]);
  const lashR = b.addOpenStroke([
    { x: 84, y: -38, rho: 200, cx: 180, cy: -125, c: rgba('#1f1235') },
    { x: 278, y: -32, rho: -60, c: rgba('#3b0764') },
  ]);
  const browL = b.addOpenStroke([
    { x: -255, y: -155, rho: -120, cx: -170, cy: -195, c: rgba('#9d174d') },
    { x: -90, y: -152, rho: 20, c: rgba('#831843') },
  ]);
  const browR = b.addOpenStroke([
    { x: 90, y: -152, rho: 20, cx: 170, cy: -195, c: rgba('#831843') },
    { x: 255, y: -155, rho: -120, c: rgba('#9d174d') },
  ]);

  // Front Hair Bangs (positive parallax — shifts more than face in 2.5D!)
  const bangs = b.addCurvedLoop(
    [
      { x: 0, y: -810, rho: 40, cx: 460, cy: -780, cL: rgba('#f472b6') },
      { x: 495, y: -260, rho: 80, cx: 525, cy: 180, cL: rgba('#db2777') },
      { x: 390, y: 390, rho: -180, cx: 365, cy: 30, cL: rgba('#9d174d') },
      { x: 325, y: -185, rho: 20, cx: 240, cy: -60, cL: rgba('#ec4899') },
      { x: 185, y: -135, rho: -180, cx: 145, cy: -310, cL: rgba('#f9a8d4') },
      { x: 65, y: -365, rho: 10, cx: 20, cy: -135, cL: rgba('#fbcfe8') },
      { x: -18, y: -105, rho: -200, cx: -75, cy: -310, cL: rgba('#f9a8d4') },
      { x: -165, y: -365, rho: 10, cx: -240, cy: -175, cL: rgba('#f472b6') },
      { x: -325, y: -185, rho: 20, cx: -365, cy: 30, cL: rgba('#db2777') },
      { x: -390, y: 390, rho: -180, cx: -525, cy: 180, cL: rgba('#9d174d') },
      { x: -495, y: -260, rho: 80, cx: -460, cy: -780, cL: rgba('#f472b6') },
    ],
    { kind: 'diffusionHarmonic' },
  );

  // Star Hairpin Accent
  const hairpin = b.addOpenStroke([
    { x: 255, y: -380, rho: 160, cx: 315, cy: -335, c: rgba('#fde047') },
    { x: 375, y: -300, rho: 140, c: rgba('#f59e0b') },
  ]);

  const ports: PortSpec[] = [
    { portId: 1, name: 'head.yaw', domain: { kind: 'continuous' }, minVal: -1000, maxVal: 1000 },
    { portId: 2, name: 'head.pitch', domain: { kind: 'continuous' }, minVal: -1000, maxVal: 1000 },
    { portId: 3, name: 'gaze.follow', domain: { kind: 'continuous' }, minVal: 0, maxVal: 1000 },
    { portId: 4, name: 'expr.preset', domain: { kind: 'discreteFin', count: 4 }, minVal: 0, maxVal: 3 },
    { portId: 5, name: 'hair.damping', domain: { kind: 'continuous' }, minVal: 450, maxVal: 960 },
  ];

  const sceneChildren: SceneNode[] = [
    {
      id: 2,
      visible: true,
      opacity: 1000,
      blend: 'normal',
      clipFace: null,
      payload: { kind: 'faces', faceIds: [tailL.faceId, tailR.faceId, backHead.faceId] },
      children: [],
    },
    {
      id: 3,
      visible: true,
      opacity: 1000,
      blend: 'normal',
      clipFace: null,
      payload: { kind: 'faces', faceIds: [torso.faceId, bowL.faceId, bowR.faceId, neck.faceId, earL.faceId, earR.faceId] },
      children: [],
    },
    {
      id: 4,
      visible: true,
      opacity: 1000,
      blend: 'normal',
      clipFace: null,
      payload: { kind: 'faces', faceIds: [fFaceL, fFaceR, mouth.faceId] },
      children: [],
    },
    {
      id: 5,
      visible: true,
      opacity: 1000,
      blend: 'normal',
      clipFace: null,
      payload: { kind: 'faces', faceIds: [sclL.faceId] },
      children: [
        {
          id: 6,
          visible: true,
          opacity: 1000,
          blend: 'normal',
          clipFace: sclL.faceId,
          payload: { kind: 'faces', faceIds: [irL.faceId, pupL.faceId] },
          children: [
            { id: 7, visible: true, opacity: 980, blend: 'add', clipFace: sclL.faceId, payload: { kind: 'faces', faceIds: [hiL.faceId] }, children: [] },
          ],
        },
      ],
    },
    {
      id: 8,
      visible: true,
      opacity: 1000,
      blend: 'normal',
      clipFace: null,
      payload: { kind: 'faces', faceIds: [sclR.faceId] },
      children: [
        {
          id: 9,
          visible: true,
          opacity: 1000,
          blend: 'normal',
          clipFace: sclR.faceId,
          payload: { kind: 'faces', faceIds: [irR.faceId, pupR.faceId] },
          children: [
            { id: 10, visible: true, opacity: 980, blend: 'add', clipFace: sclR.faceId, payload: { kind: 'faces', faceIds: [hiR.faceId] }, children: [] },
          ],
        },
      ],
    },
    {
      id: 11,
      visible: true,
      opacity: 1000,
      blend: 'normal',
      clipFace: null,
      payload: { kind: 'faces', faceIds: [bangs.faceId] },
      children: [],
    },
    {
      id: 12,
      visible: true,
      opacity: 1000,
      blend: 'normal',
      clipFace: null,
      payload: { kind: 'edges', edgeIds: [...lashL.edgeIds, ...lashR.edgeIds, ...browL.edgeIds, ...browR.edgeIds, ...hairpin.edgeIds] },
      children: [],
    },
  ];

  return finalizeShowcaseWorld(
    'showcase/live2d_avatar',
    b.build(),
    sceneChildren,
    [
      {
        id: 1,
        kind: 'sphereRig',
        yaw: 240,
        pitch: -90,
        roll: 0,
        anchorCount: 4,
        blendMode: { kind: 'isomorphic', weights: createSimplexWeights([250, 250, 250, 250]) },
      },
      { id: 2, kind: 'physicsStep', damping: 0.84, checkpointTick: 0 },
    ],
    [{ driver: 1, target: 2 }],
    { 1: 0, 2: 1 },
    ports,
    { 1: 260, 2: -100, 3: 850, 4: 0, 5: 840 },
  );
}

/**
 * Showcase 03: 参考跳舞视频 → 2D 矢量人物动作迁移 ("Kaito · 律动")
 * Full-body streetwear vector dancer driven by `TimelineMatter` + `SkeletonMatter` (RK4 SVF flow)
 * + `Stage3DMatter` camera choreography. Every frame is live editable vector truth!
 */
function buildDanceRetargetWorld(): WorldStateV9 {
  const b = new ComplexBuilder();

  // Flowing Rear Jacket Tail (great silhouette target to pause & hand-sculpt!)
  const coatTail = b.addCurvedLoop(
    [
      { x: -165, y: -40, rho: 30, cx: -320, cy: 190, cL: rgba('#0f172a') },
      { x: -390, y: 420, rho: 80, cx: -120, cy: 520, cL: rgba('#1e3a8a') },
      { x: 350, y: 430, rho: 80, cx: 290, cy: 180, cL: rgba('#0284c7') },
      { x: 165, y: -40, rho: 30, cx: 0, cy: -80, cL: rgba('#1e293b') },
    ],
    { kind: 'diffusionHarmonic' },
  );

  // Legs (Left & Right streetwear cargo pants + sneakers)
  const legL = b.addCurvedLoop(
    [
      { x: -145, y: 210, rho: 40, cx: -210, cy: 500, cL: rgba('#1e293b') },
      { x: -255, y: 780, rho: 70, cx: -150, cy: 840, cL: rgba('#0f172a') },
      { x: -95, y: 790, rho: 50, cx: -60, cy: 480, cL: rgba('#334155') },
      { x: -15, y: 220, rho: 30, cx: -80, cy: 190, cL: rgba('#1e293b') },
    ],
    { kind: 'diffusionHarmonic' },
  );
  const legR = b.addCurvedLoop(
    [
      { x: 15, y: 220, rho: 30, cx: 60, cy: 480, cL: rgba('#334155') },
      { x: 95, y: 790, rho: 50, cx: 150, cy: 840, cL: rgba('#0f172a') },
      { x: 255, y: 780, rho: 70, cx: 210, cy: 500, cL: rgba('#1e293b') },
      { x: 145, y: 210, rho: 40, cx: 80, cy: 190, cL: rgba('#1e293b') },
    ],
    { kind: 'diffusionHarmonic' },
  );
  const shoeL = b.addOval(-215, 830, 120, 58, { top: rgba('#f8fafc'), right: rgba('#38bdf8'), bot: rgba('#0284c7'), left: rgba('#e2e8f0') }, { kind: 'diffusionHarmonic' });
  const shoeR = b.addOval(215, 830, 120, 58, { top: rgba('#f8fafc'), right: rgba('#e2e8f0'), bot: rgba('#0284c7'), left: rgba('#38bdf8') }, { kind: 'diffusionHarmonic' });

  // Torso Techwear Hoodie (shared center zipper seam!)
  const vNeck = b.v(0, -340, 20);
  const vWaist = b.v(0, 235, 30);
  const vShL = b.v(-220, -255, 50);
  const vHipL = b.v(-175, 225, 40);
  const vShR = b.v(220, -255, 50);
  const vHipR = b.v(175, 225, 40);

  const eZip = b.e(vNeck, vWaist, { ctrlX: 0, ctrlY: -50, cStartL: rgba('#38bdf8'), cStartR: rgba('#0ea5e9'), cEndL: rgba('#f59e0b'), cEndR: rgba('#d97706'), softness: 2.2 });
  const eTL1 = b.e(vWaist, vHipL, { ctrlX: -90, ctrlY: 255, cStartL: rgba('#1e293b'), cEndL: rgba('#0f172a') });
  const eTL2 = b.e(vHipL, vShL, { ctrlX: -235, ctrlY: -10, cStartL: rgba('#1e3a8a'), cEndL: rgba('#2563eb') });
  const eTL3 = b.e(vShL, vNeck, { ctrlX: -120, ctrlY: -340, cStartL: rgba('#3b82f6'), cEndL: rgba('#60a5fa') });
  const fTorsoL = b.f(
    [
      { edge: eZip, forward: true },
      { edge: eTL1, forward: true },
      { edge: eTL2, forward: true },
      { edge: eTL3, forward: true },
    ],
    { kind: 'diffusionHarmonic' },
  );

  const eTR1 = b.e(vNeck, vShR, { ctrlX: 120, ctrlY: -340, cStartL: rgba('#38bdf8'), cEndL: rgba('#0284c7') });
  const eTR2 = b.e(vShR, vHipR, { ctrlX: 235, ctrlY: -10, cStartL: rgba('#0369a1'), cEndL: rgba('#0f172a') });
  const eTR3 = b.e(vHipR, vWaist, { ctrlX: 90, ctrlY: 255, cStartL: rgba('#0f172a'), cEndL: rgba('#1e293b') });
  const fTorsoR = b.f(
    [
      { edge: eTR1, forward: true },
      { edge: eTR2, forward: true },
      { edge: eTR3, forward: true },
      { edge: eZip, forward: false },
    ],
    { kind: 'diffusionHarmonic' },
  );

  // Arms (driven via smooth RK4 SE(2) SVF handles — zero candy-wrapper pinching!)
  const armL = b.addCurvedLoop(
    [
      { x: -200, y: -245, rho: 50, cx: -440, cy: -220, cL: rgba('#38bdf8') },
      { x: -640, y: -95, rho: 60, cx: -690, cy: -10, cL: rgba('#fbbf24') },
      { x: -575, y: 20, rho: 40, cx: -400, cy: -90, cL: rgba('#f59e0b') },
      { x: -180, y: -115, rho: 40, cx: -195, cy: -180, cL: rgba('#1d4ed8') },
    ],
    { kind: 'diffusionHarmonic' },
  );
  const armR = b.addCurvedLoop(
    [
      { x: 200, y: -245, rho: 50, cx: 195, cy: -180, cL: rgba('#1d4ed8') },
      { x: 180, y: -115, rho: 40, cx: 400, cy: -90, cL: rgba('#f59e0b') },
      { x: 575, y: 20, rho: 40, cx: 690, cy: -10, cL: rgba('#fbbf24') },
      { x: 640, y: -95, rho: 60, cx: 440, cy: -220, cL: rgba('#38bdf8') },
    ],
    { kind: 'diffusionHarmonic' },
  );

  // Stylized Head + Headphones + Visor
  const head = b.addOval(0, -540, 175, 195, { top: rgba('#ffe6d8'), right: rgba('#eab4a4'), bot: rgba('#f6cabd'), left: rgba('#fff1e8') }, { kind: 'diffusionHarmonic' });
  const hairCap = b.addCurvedLoop(
    [
      { x: -195, y: -560, rho: 40, cx: 0, cy: -860, cL: rgba('#1e293b') },
      { x: 205, y: -555, rho: 40, cx: 120, cy: -640, cL: rgba('#38bdf8') },
      { x: 20, y: -595, rho: -80, cx: -90, cy: -630, cL: rgba('#0f172a') },
    ],
    { kind: 'diffusionHarmonic' },
  );
  const visor = b.addCurvedLoop(
    [
      { x: -135, y: -555, rho: -80, cx: 0, cy: -575, cL: rgba('#38bdf8', 0.92) },
      { x: 135, y: -555, rho: -80, cx: 125, cy: -485, cL: rgba('#a855f7', 0.9) },
      { x: 0, y: -470, rho: -80, cx: -125, cy: -485, cL: rgba('#22d3ee', 0.95) },
    ],
    { kind: 'diffusionHarmonic' },
  );

  // Neon jacket accents
  const neonLines = b.addOpenStroke([
    { x: -375, y: 405, rho: 110, cx: 0, cy: 505, c: rgba('#38bdf8') },
    { x: 335, y: 415, rho: 110, c: rgba('#fbbf24') },
  ]);

  const ports: PortSpec[] = [
    { portId: 1, name: 'dance.tick', domain: { kind: 'continuous' }, minVal: 0, maxVal: 1000 },
    { portId: 2, name: 'groove.amp', domain: { kind: 'continuous' }, minVal: 200, maxVal: 1200 },
    { portId: 3, name: 'dance.clip', domain: { kind: 'discreteFin', count: 3 }, minVal: 0, maxVal: 2 },
    { portId: 4, name: 'camera.follow', domain: { kind: 'continuous' }, minVal: 0, maxVal: 1000 },
  ];

  const sceneChildren: SceneNode[] = [
    { id: 2, visible: true, opacity: 1000, blend: 'normal', clipFace: null, payload: { kind: 'faces', faceIds: [coatTail.faceId, legL.faceId, legR.faceId, shoeL.faceId, shoeR.faceId] }, children: [] },
    { id: 3, visible: true, opacity: 1000, blend: 'normal', clipFace: null, payload: { kind: 'faces', faceIds: [armL.faceId, armR.faceId, fTorsoL, fTorsoR] }, children: [] },
    { id: 4, visible: true, opacity: 1000, blend: 'normal', clipFace: null, payload: { kind: 'faces', faceIds: [head.faceId, hairCap.faceId] }, children: [] },
    { id: 5, visible: true, opacity: 920, blend: 'screen', clipFace: null, payload: { kind: 'faces', faceIds: [visor.faceId] }, children: [] },
    { id: 6, visible: true, opacity: 1000, blend: 'normal', clipFace: null, payload: { kind: 'edges', edgeIds: [eZip, ...neonLines.edgeIds] }, children: [] },
  ];

  return finalizeShowcaseWorld(
    'showcase/dance_retarget',
    b.build(),
    sceneChildren,
    [
      { id: 1, kind: 'timeline', cursorTick: 120, durationTicks: TICKS_PER_SECOND * 4, looping: true },
      {
        id: 2,
        kind: 'skeleton',
        numVariants: 3,
        activeVariant: 0,
        jointAngles: [0, 0, 0, 0],
        boneRadii: [520, 480, 520, 480],
        bendSigns: [true, true, false, false],
      },
      {
        id: 3,
        kind: 'stage3D',
        camX: 0,
        camY: 0,
        camZ: 1000,
        camYaw: 0,
        camPitch: 0,
        focusDist: 1000,
        zNear: 100,
      },
    ],
    [{ driver: 1, target: 2 }, { driver: 1, target: 3 }],
    { 1: 0, 2: 1, 3: 1 },
    ports,
    { 1: 120, 2: 850, 3: 0, 4: 650 },
  );
}

/**
 * Showcase 04: 人机往复共创闭环 ("Aegis · 机甲面甲精修")
 * Sculpted sci-fi helmet/character draft with 3 pre-locked `humanProtected` jawline/crest vertices
 * and unlocked cheek/shoulder plates ready for MVCC zero-pollution AI branch proposals.
 */
function buildCoCreateLoopWorld(): WorldStateV9 {
  const b = new ComplexBuilder();

  // Outer Armored Collar / Shoulder Plates (UNLOCKED — safe target for AI polish!)
  const shoulderL = b.addCurvedLoop(
    [
      { x: -240, y: 310, rho: 40, cx: -590, cy: 360, cL: rgba('#334155') },
      { x: -780, y: 690, rho: 90, cx: -520, cy: 910, cL: rgba('#1e293b') },
      { x: -210, y: 820, rho: 30, cx: -160, cy: 560, cL: rgba('#475569') },
    ],
    { kind: 'diffusionHarmonic' },
  );
  const shoulderR = b.addCurvedLoop(
    [
      { x: 240, y: 310, rho: 40, cx: 160, cy: 560, cL: rgba('#475569') },
      { x: 210, y: 820, rho: 30, cx: 520, cy: 910, cL: rgba('#0f172a') },
      { x: 780, y: 690, rho: 90, cx: 590, cy: 360, cL: rgba('#1e293b') },
    ],
    { kind: 'diffusionHarmonic' },
  );

  // Sculpted Mecha Helmet Crown & Jawline (Shared center ridge — vCrest, vJawL, vChin HUMAN-LOCKED!)
  const vCrest = b.v(0, -860, 80); // LOCKED #1
  const vBridge = b.v(0, -140, 20);
  const vChin = b.v(0, 520, 60); // LOCKED #2
  const vBrowL = b.v(-460, -420, 50);
  const vJawL = b.v(-390, 240, 70); // LOCKED #3
  const vBrowR = b.v(460, -420, 50);
  const vJawR = b.v(390, 240, 70);

  const eRidge1 = b.e(vCrest, vBridge, { ctrlX: 0, ctrlY: -500, cStartL: rgba('#e2e8f0'), cStartR: rgba('#94a3b8'), cEndL: rgba('#cbd5e1'), cEndR: rgba('#64748b'), softness: 2.0 });
  const eRidge2 = b.e(vBridge, vChin, { ctrlX: 0, ctrlY: 190, cStartL: rgba('#f1f5f9'), cStartR: rgba('#64748b'), cEndL: rgba('#cbd5e1'), cEndR: rgba('#475569'), softness: 2.2 });

  const eHL1 = b.e(vChin, vJawL, { ctrlX: -240, ctrlY: 470, cStartL: rgba('#cbd5e1'), cEndL: rgba('#94a3b8') });
  const eHL2 = b.e(vJawL, vBrowL, { ctrlX: -520, ctrlY: -80, cStartL: rgba('#94a3b8'), cEndL: rgba('#e2e8f0') });
  const eHL3 = b.e(vBrowL, vCrest, { ctrlX: -320, ctrlY: -780, cStartL: rgba('#f1f5f9'), cEndL: rgba('#ffffff') });
  const fHelmL = b.f(
    [
      { edge: eRidge1, forward: true },
      { edge: eRidge2, forward: true },
      { edge: eHL1, forward: true },
      { edge: eHL2, forward: true },
      { edge: eHL3, forward: true },
    ],
    { kind: 'diffusionHarmonic' },
  );

  const eHR1 = b.e(vCrest, vBrowR, { ctrlX: 320, ctrlY: -780, cStartL: rgba('#cbd5e1'), cEndL: rgba('#64748b') });
  const eHR2 = b.e(vBrowR, vJawR, { ctrlX: 520, ctrlY: -80, cStartL: rgba('#64748b'), cEndL: rgba('#475569') });
  const eHR3 = b.e(vJawR, vChin, { ctrlX: 240, ctrlY: 470, cStartL: rgba('#475569'), cEndL: rgba('#64748b') });
  const fHelmR = b.f(
    [
      { edge: eHR1, forward: true },
      { edge: eHR2, forward: true },
      { edge: eHR3, forward: true },
      { edge: eRidge2, forward: false },
      { edge: eRidge1, forward: false },
    ],
    { kind: 'diffusionHarmonic' },
  );

  // Glowing Tactical Visor
  const visor = b.addCurvedLoop(
    [
      { x: -370, y: -235, rho: 40, cx: 0, cy: -135, cL: rgba('#0284c7') },
      { x: 370, y: -235, rho: 40, cx: 310, cy: 10, cL: rgba('#38bdf8') },
      { x: 0, y: 65, rho: 20, cx: -310, cy: 10, cL: rgba('#7dd3fc') },
    ],
    { kind: 'diffusionHarmonic' },
  );

  // Antenna Fin & Cheek Vents
  const finL = b.addOpenStroke([
    { x: -460, y: -420, rho: 150, cx: -620, cy: -740, c: rgba('#38bdf8') },
    { x: -540, y: -960, rho: -240, c: rgba('#e0f2fe') },
  ]);
  const finR = b.addOpenStroke([
    { x: 460, y: -420, rho: 150, cx: 620, cy: -740, c: rgba('#0284c7') },
    { x: 540, y: -960, rho: -240, c: rgba('#7dd3fc') },
  ]);
  const vents = b.addOpenStroke([
    { x: -165, y: 295, rho: 60, cx: 0, cy: 365, c: rgba('#0f172a') },
    { x: 165, y: 295, rho: 60, c: rgba('#0f172a') },
  ]);

  const ports: PortSpec[] = [
    { portId: 1, name: 'visor.glow', domain: { kind: 'continuous' }, minVal: 200, maxVal: 1000 },
    { portId: 2, name: 'armor.shadow', domain: { kind: 'continuous' }, minVal: 100, maxVal: 1000 },
    { portId: 3, name: 'livery.theme', domain: { kind: 'discreteFin', count: 3 }, minVal: 0, maxVal: 2 },
  ];

  const sceneChildren: SceneNode[] = [
    { id: 2, visible: true, opacity: 1000, blend: 'normal', clipFace: null, payload: { kind: 'faces', faceIds: [shoulderL.faceId, shoulderR.faceId] }, children: [] },
    { id: 3, visible: true, opacity: 1000, blend: 'normal', clipFace: null, payload: { kind: 'faces', faceIds: [fHelmL, fHelmR] }, children: [] },
    { id: 4, visible: true, opacity: 960, blend: 'screen', clipFace: null, payload: { kind: 'faces', faceIds: [visor.faceId] }, children: [] },
    { id: 5, visible: true, opacity: 1000, blend: 'normal', clipFace: null, payload: { kind: 'edges', edgeIds: [eRidge1, eRidge2, eHL1, eHL2, eHL3, eHR1, eHR2, eHR3, ...finL.edgeIds, ...finR.edgeIds, ...vents.edgeIds] }, children: [] },
  ];

  return finalizeShowcaseWorld(
    'showcase/cocreate_loop',
    b.build(),
    sceneChildren,
    [],
    [],
    {},
    ports,
    { 1: 920, 2: 650, 3: 0 },
    [vCrest, vChin, vJawL], // Pre-protected human key silhouette!
  );
}

/**
 * Showcase 05: 造车 vs 开车分工 & 美术 v1 → v2 零报废升级 ("Valkyrie · 圣羽骑士")
 * Starts in `driver` mode animating smoothly. Clicking `Upgrade v2` swaps the internal
 * `CurveComplex` from clean v1 trainee tunic to ornate v2 gilded battle-armor with glowing
 * wing-crests & rune blade while ALL 4 `PublicInterface` ports & live script continue seamlessly!
 */
function buildBuilderDriverV1World(): WorldStateV9 {
  const b = new ComplexBuilder();

  // Flowing Cape (v1 simple crimson cloak)
  const cape = b.addCurvedLoop(
    [
      { x: -240, y: -180, rho: 40, cx: -610, cy: 190, cL: rgba('#991b1b') },
      { x: -540, y: 740, rho: 80, cx: 0, cy: 840, cL: rgba('#dc2626') },
      { x: 520, y: 710, rho: 70, cx: 560, cy: 190, cL: rgba('#7f1d1d') },
      { x: 240, y: -180, rho: 40, cx: 0, cy: -220, cL: rgba('#b91c1c') },
    ],
    { kind: 'diffusionHarmonic' },
  );

  // v1 Clean Tunic & Armor Chest (shared center seam)
  const vTop = b.v(0, -260, 20);
  const vBot = b.v(0, 440, 30);
  const vSL = b.v(-260, -160, 50);
  const vHL = b.v(-210, 420, 40);
  const vSR = b.v(260, -160, 50);
  const vHR = b.v(210, 420, 40);

  const eMid = b.e(vTop, vBot, { ctrlX: 0, ctrlY: 90, cStartL: rgba('#e2e8f0'), cStartR: rgba('#94a3b8'), cEndL: rgba('#cbd5e1'), cEndR: rgba('#64748b') });
  const eL1 = b.e(vBot, vHL, { ctrlX: -105, ctrlY: 470, cStartL: rgba('#94a3b8'), cEndL: rgba('#64748b') });
  const eL2 = b.e(vHL, vSL, { ctrlX: -275, ctrlY: 130, cStartL: rgba('#64748b'), cEndL: rgba('#cbd5e1') });
  const eL3 = b.e(vSL, vTop, { ctrlX: -135, ctrlY: -255, cStartL: rgba('#e2e8f0'), cEndL: rgba('#f8fafc') });
  const fBodyL = b.f(
    [
      { edge: eMid, forward: true },
      { edge: eL1, forward: true },
      { edge: eL2, forward: true },
      { edge: eL3, forward: true },
    ],
    { kind: 'diffusionHarmonic' },
  );

  const eR1 = b.e(vTop, vSR, { ctrlX: 135, ctrlY: -255, cStartL: rgba('#cbd5e1'), cEndL: rgba('#64748b') });
  const eR2 = b.e(vSR, vHR, { ctrlX: 275, ctrlY: 130, cStartL: rgba('#64748b'), cEndL: rgba('#475569') });
  const eR3 = b.e(vHR, vBot, { ctrlX: 105, ctrlY: 470, cStartL: rgba('#475569'), cEndL: rgba('#64748b') });
  const fBodyR = b.f(
    [
      { edge: eR1, forward: true },
      { edge: eR2, forward: true },
      { edge: eR3, forward: true },
      { edge: eMid, forward: false },
    ],
    { kind: 'diffusionHarmonic' },
  );

  // Head & Simple Circlet
  const head = b.addOval(0, -510, 215, 225, { top: rgba('#fff1e6'), right: rgba('#e7b2a4'), bot: rgba('#f4c4b6'), left: rgba('#fff5ed') }, { kind: 'diffusionHarmonic' });
  const hair = b.addCurvedLoop(
    [
      { x: -245, y: -550, rho: 40, cx: 0, cy: -890, cL: rgba('#eab308') },
      { x: 245, y: -550, rho: 40, cx: 145, cy: -610, cL: rgba('#ca8a04') },
      { x: 0, y: -560, rho: -100, cx: -145, cy: -610, cL: rgba('#fde047') },
    ],
    { kind: 'diffusionHarmonic' },
  );
  const eyeL = b.addOval(-85, -490, 26, 32, { top: rgba('#1d4ed8'), right: rgba('#3b82f6'), bot: rgba('#93c5fd'), left: rgba('#1e40af') }, { kind: 'diffusionHarmonic' });
  const eyeR = b.addOval(85, -490, 26, 32, { top: rgba('#1d4ed8'), right: rgba('#1e40af'), bot: rgba('#93c5fd'), left: rgba('#3b82f6') }, { kind: 'diffusionHarmonic' });

  // v1 Iron Broadsword (right hand)
  const sword = b.addCurvedLoop(
    [
      { x: 420, y: 120, rho: 20, cx: 560, cy: -220, cL: rgba('#cbd5e1') },
      { x: 640, y: -580, rho: -120, cx: 610, cy: -220, cL: rgba('#f8fafc') },
      { x: 495, y: 140, rho: 20, cx: 455, cy: 170, cL: rgba('#64748b') },
    ],
    { kind: 'diffusionHarmonic' },
  );
  const guard = b.addOpenStroke([
    { x: 355, y: 110, rho: 140, cx: 455, cy: 135, c: rgba('#f59e0b') },
    { x: 560, y: 165, rho: 140, c: rgba('#b45309') },
  ]);

  const ports: PortSpec[] = [
    { portId: 1, name: 'cape.wind', domain: { kind: 'continuous' }, minVal: -1000, maxVal: 1000 },
    { portId: 2, name: 'blade.energy', domain: { kind: 'continuous' }, minVal: 0, maxVal: 1000 },
    { portId: 3, name: 'knight.stance', domain: { kind: 'discreteFin', count: 3 }, minVal: 0, maxVal: 2 },
    { portId: 4, name: 'anim.tempo', domain: { kind: 'continuous' }, minVal: 200, maxVal: 1000 },
  ];

  const sceneChildren: SceneNode[] = [
    { id: 2, visible: true, opacity: 1000, blend: 'normal', clipFace: null, payload: { kind: 'faces', faceIds: [cape.faceId] }, children: [] },
    { id: 3, visible: true, opacity: 1000, blend: 'normal', clipFace: null, payload: { kind: 'faces', faceIds: [fBodyL, fBodyR, head.faceId, hair.faceId, eyeL.faceId, eyeR.faceId] }, children: [] },
    { id: 4, visible: true, opacity: 1000, blend: 'normal', clipFace: null, payload: { kind: 'faces', faceIds: [sword.faceId] }, children: [] },
    { id: 5, visible: true, opacity: 1000, blend: 'normal', clipFace: null, payload: { kind: 'edges', edgeIds: [eMid, ...guard.edgeIds] }, children: [] },
  ];

  return finalizeShowcaseWorld(
    'showcase/builder_driver_v2',
    b.build(),
    sceneChildren,
    [
      {
        id: 1,
        kind: 'skeleton',
        numVariants: 3,
        activeVariant: 0,
        jointAngles: [0, 0],
        boneRadii: [650, 550],
        bendSigns: [true, false],
      },
      { id: 2, kind: 'physicsStep', damping: 0.82, checkpointTick: 0 },
    ],
    [{ driver: 1, target: 2 }],
    { 1: 0, 2: 1 },
    ports,
    { 1: 380, 2: 720, 3: 0, 4: 680 },
  );
}

/** Dramatic production v1 → v2 artwork overhaul for Showcase 05 while preserving 100% of Driver ports! */
export function upgradeBuilderDriverToV2(prevWorld: WorldStateV9): WorldStateV9 {
  const b = new ComplexBuilder();

  // v2 Luminous Seraphic Wing-Mantle (replaces basic cape with multi-feathered radiant cloak!)
  const wingL = b.addCurvedLoop(
    [
      { x: -160, y: -220, rho: 40, cx: -690, cy: -540, cL: rgba('#38bdf8') },
      { x: -940, y: -120, rho: 90, cx: -760, cy: 290, cL: rgba('#818cf8') },
      { x: -580, y: 540, rho: -120, cx: -320, cy: 260, cL: rgba('#e0f2fe') },
      { x: -180, y: 40, rho: 20, cx: -170, cy: -90, cL: rgba('#6366f1') },
    ],
    { kind: 'diffusionHarmonic' },
  );
  const wingR = b.addCurvedLoop(
    [
      { x: 160, y: -220, rho: 40, cx: 170, cy: -90, cL: rgba('#6366f1') },
      { x: 180, y: 40, rho: 20, cx: 320, cy: 260, cL: rgba('#e0f2fe') },
      { x: 580, y: 540, rho: -120, cx: 760, cy: 290, cL: rgba('#818cf8') },
      { x: 940, y: -120, rho: 90, cx: 690, cy: -540, cL: rgba('#38bdf8') },
    ],
    { kind: 'diffusionHarmonic' },
  );

  // Royal Crimson & Gold Embroidered Cloak
  const cape = b.addCurvedLoop(
    [
      { x: -270, y: -195, rho: 50, cx: -680, cy: 210, cL: rgba('#7f1d1d') },
      { x: -610, y: 810, rho: 110, cx: 0, cy: 920, cL: rgba('#ef4444') },
      { x: 610, y: 780, rho: 110, cx: 640, cy: 210, cL: rgba('#991b1b') },
      { x: 270, y: -195, rho: 50, cx: 0, cy: -240, cL: rgba('#b91c1c') },
    ],
    { kind: 'diffusionHarmonic' },
  );

  // v2 Gilded Valkyrie Plate Cuirass + Ornate Pauldrons (shared center gold ridge)
  const vTop = b.v(0, -275, 40);
  const vMid = b.v(0, 80, 60);
  const vBot = b.v(0, 480, 50);
  const vSL = b.v(-315, -175, 70);
  const vWL = b.v(-225, 130, 40);
  const vHL = b.v(-260, 465, 60);
  const vSR = b.v(315, -175, 70);
  const vWR = b.v(225, 130, 40);
  const vHR = b.v(260, 465, 60);

  const eM1 = b.e(vTop, vMid, { ctrlX: 0, ctrlY: -95, cStartL: rgba('#fef08a'), cStartR: rgba('#d97706'), cEndL: rgba('#f8fafc'), cEndR: rgba('#94a3b8') });
  const eM2 = b.e(vMid, vBot, { ctrlX: 0, ctrlY: 280, cStartL: rgba('#e0f2fe'), cStartR: rgba('#38bdf8'), cEndL: rgba('#fef08a'), cEndR: rgba('#b45309') });
  const eL1 = b.e(vBot, vHL, { ctrlX: -135, ctrlY: 515, cStartL: rgba('#f59e0b'), cEndL: rgba('#3b82f6') });
  const eL2 = b.e(vHL, vWL, { ctrlX: -275, ctrlY: 295, cStartL: rgba('#1e3a8a'), cEndL: rgba('#38bdf8') });
  const eL3 = b.e(vWL, vSL, { ctrlX: -340, ctrlY: -20, cStartL: rgba('#e2e8f0'), cEndL: rgba('#ffffff') });
  const eL4 = b.e(vSL, vTop, { ctrlX: -165, ctrlY: -275, cStartL: rgba('#fde047'), cEndL: rgba('#fef9c3') });
  const fBodyL = b.f(
    [
      { edge: eM1, forward: true },
      { edge: eM2, forward: true },
      { edge: eL1, forward: true },
      { edge: eL2, forward: true },
      { edge: eL3, forward: true },
      { edge: eL4, forward: true },
    ],
    { kind: 'diffusionHarmonic' },
  );

  const eR1 = b.e(vTop, vSR, { ctrlX: 165, ctrlY: -275, cStartL: rgba('#f59e0b'), cEndL: rgba('#b45309') });
  const eR2 = b.e(vSR, vWR, { ctrlX: 340, ctrlY: -20, cStartL: rgba('#cbd5e1'), cEndL: rgba('#64748b') });
  const eR3 = b.e(vWR, vHR, { ctrlX: 275, ctrlY: 295, cStartL: rgba('#1d4ed8'), cEndL: rgba('#1e293b') });
  const eR4 = b.e(vHR, vBot, { ctrlX: 135, ctrlY: 515, cStartL: rgba('#1e3a8a'), cEndL: rgba('#d97706') });
  const fBodyR = b.f(
    [
      { edge: eR1, forward: true },
      { edge: eR2, forward: true },
      { edge: eR3, forward: true },
      { edge: eR4, forward: true },
      { edge: eM2, forward: false },
      { edge: eM1, forward: false },
    ],
    { kind: 'diffusionHarmonic' },
  );

  // Ornate Shoulder Pauldrons
  const paulL = b.addCurvedLoop(
    [
      { x: -195, y: -235, rho: 50, cx: -415, cy: -295, cL: rgba('#fde047') },
      { x: -460, y: -70, rho: 80, cx: -355, cy: 20, cL: rgba('#f59e0b') },
      { x: -245, y: -45, rho: 40, cx: -205, cy: -135, cL: rgba('#fffbeb') },
    ],
    { kind: 'diffusionHarmonic' },
  );
  const paulR = b.addCurvedLoop(
    [
      { x: 195, y: -235, rho: 50, cx: 205, cy: -135, cL: rgba('#fffbeb') },
      { x: 245, y: -45, rho: 40, cx: 355, cy: 20, cL: rgba('#f59e0b') },
      { x: 460, y: -70, rho: 80, cx: 415, cy: -295, cL: rgba('#fde047') },
    ],
    { kind: 'diffusionHarmonic' },
  );

  // Head + Winged Valkyrie Crown
  const head = b.addOval(0, -515, 215, 225, { top: rgba('#fff2e8'), right: rgba('#e8b2a4'), bot: rgba('#f4c4b6'), left: rgba('#fff7f0') }, { kind: 'diffusionHarmonic' });
  const hair = b.addCurvedLoop(
    [
      { x: -260, y: -555, rho: 50, cx: 0, cy: -925, cL: rgba('#facc15') },
      { x: 260, y: -555, rho: 50, cx: 155, cy: -610, cL: rgba('#eab308') },
      { x: 0, y: -545, rho: -100, cx: -155, cy: -610, cL: rgba('#fef08a') },
    ],
    { kind: 'diffusionHarmonic' },
  );
  const crown = b.addCurvedLoop(
    [
      { x: -275, y: -670, rho: 60, cx: -145, cy: -750, cL: rgba('#fde047') },
      { x: 0, y: -885, rho: 80, cx: 145, cy: -750, cL: rgba('#ffffff') },
      { x: 275, y: -670, rho: 60, cx: 135, cy: -610, cL: rgba('#f59e0b') },
      { x: 0, y: -665, rho: 40, cx: -135, cy: -610, cL: rgba('#fef08a') },
    ],
    { kind: 'diffusionHarmonic' },
  );
  const eyeL = b.addOval(-85, -492, 28, 34, { top: rgba('#0284c7'), right: rgba('#38bdf8'), bot: rgba('#bae6fd'), left: rgba('#0369a1') }, { kind: 'diffusionHarmonic' });
  const eyeR = b.addOval(85, -492, 28, 34, { top: rgba('#0284c7'), right: rgba('#0369a1'), bot: rgba('#bae6fd'), left: rgba('#38bdf8') }, { kind: 'diffusionHarmonic' });

  // v2 Radiant Astral Greatsword (Add energy blade aura!)
  const swordCore = b.addCurvedLoop(
    [
      { x: 405, y: 120, rho: 40, cx: 595, cy: -310, cL: rgba('#38bdf8') },
      { x: 725, y: -760, rho: -100, cx: 655, cy: -280, cL: rgba('#ffffff') },
      { x: 520, y: 155, rho: 40, cx: 460, cy: 195, cL: rgba('#0284c7') },
    ],
    { kind: 'diffusionHarmonic' },
  );
  const runes = b.addOpenStroke([
    { x: 335, y: 105, rho: 180, cx: 465, cy: 135, c: rgba('#fde047') },
    { x: 595, y: 175, rho: 180, c: rgba('#f59e0b') },
  ]);
  const chestGem = b.addOval(0, -80, 48, 66, { top: rgba('#e0f2fe'), right: rgba('#38bdf8'), bot: rgba('#0284c7'), left: rgba('#7dd3fc') }, { kind: 'diffusionHarmonic' });

  const sceneChildren: SceneNode[] = [
    { id: 2, visible: true, opacity: 880, blend: 'screen', clipFace: null, payload: { kind: 'faces', faceIds: [wingL.faceId, wingR.faceId] }, children: [] },
    { id: 3, visible: true, opacity: 1000, blend: 'normal', clipFace: null, payload: { kind: 'faces', faceIds: [cape.faceId] }, children: [] },
    { id: 4, visible: true, opacity: 1000, blend: 'normal', clipFace: null, payload: { kind: 'faces', faceIds: [fBodyL, fBodyR, paulL.faceId, paulR.faceId, head.faceId, hair.faceId, crown.faceId, eyeL.faceId, eyeR.faceId] }, children: [] },
    { id: 5, visible: true, opacity: 960, blend: 'add', clipFace: null, payload: { kind: 'faces', faceIds: [swordCore.faceId, chestGem.faceId] }, children: [] },
    { id: 6, visible: true, opacity: 1000, blend: 'normal', clipFace: null, payload: { kind: 'edges', edgeIds: [eM1, eM2, eL4, eR1, ...runes.edgeIds] }, children: [] },
  ];

  // Preserve EXACT `publicPorts` and live `portValues` (`worldUpgrade_preserves_driver_script`)!
  return finalizeShowcaseWorld(
    'showcase/builder_driver_v2',
    b.build(),
    sceneChildren,
    prevWorld.matters,
    prevWorld.warpEdges,
    prevWorld.warpRank,
    prevWorld.publicPorts,
    { ...prevWorld.portValues },
    prevWorld.humanProtected,
  );
}

/**
 * Showcase 06: 代码自定义线与线联动 ("Helix · 弦振翼")
 * Master Control Curve A (left) feeds its real geometric arc-length & curvature through an
 * acyclic `WarpDAG` pure function into Driven Kinetic Feathers B (center) & Harmonic Halo C (right).
 */
function buildCodeWarpDagWorld(): WorldStateV9 {
  const b = new ComplexBuilder();

  // Master Control Curve A (3 editable vertices on the left: v1, v2, v3!)
  const master = b.addOpenStroke([
    { x: -720, y: -560, rho: 180, cx: -460, cy: -180, c: rgba('#f59e0b') },
    { x: -580, y: 0, rho: 240, cx: -460, cy: 180, c: rgba('#fbbf24') },
    { x: -720, y: 560, rho: 180, c: rgba('#f97316') },
  ]);

  // 7 Coupled Kinetic Feather Blades (Driven Cluster B — fan angle, thickness & color driven by Curve A!)
  const featherFaceIds: FaceId[] = [];
  const featherEdgeIds: EdgeId[] = [];
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const ang = -0.85 + t * 1.7;
    const len = 620 + Math.sin(t * Math.PI) * 320;
    const ox = -180;
    const oy = 0;
    const tipX = ox + Math.cos(ang) * len;
    const tipY = oy + Math.sin(ang) * len;
    const perpX = -Math.sin(ang);
    const perpY = Math.cos(ang);
    const wMid = 88 + Math.sin(t * Math.PI) * 44;

    const cRoot = mixRgba(rgba('#0ea5e9'), rgba('#6366f1'), t);
    const cTip = mixRgba(rgba('#38bdf8'), rgba('#ec4899'), t);
    const blade = b.addCurvedLoop(
      [
        { x: ox, y: oy, rho: -80, cx: ox + Math.cos(ang) * len * 0.45 + perpX * wMid, cy: oy + Math.sin(ang) * len * 0.45 + perpY * wMid, cL: cRoot },
        { x: tipX, y: tipY, rho: -240, cx: ox + Math.cos(ang) * len * 0.45 - perpX * wMid, cy: oy + Math.sin(ang) * len * 0.45 - perpY * wMid, cL: cTip },
      ],
      { kind: 'diffusionHarmonic' },
    );
    featherFaceIds.push(blade.faceId);
    featherEdgeIds.push(...blade.edgeIds);
  }

  // Central Harmonic Core Orb (Node C)
  const core = b.addOval(
    -180,
    0,
    125,
    125,
    { top: rgba('#e0f2fe'), right: rgba('#38bdf8'), bot: rgba('#6366f1'), left: rgba('#f59e0b') },
    { kind: 'diffusionHarmonic' },
  );

  const ports: PortSpec[] = [
    { portId: 1, name: 'curveA.bend', domain: { kind: 'continuous' }, minVal: -1000, maxVal: 1000 },
    { portId: 2, name: 'dag.k_thick', domain: { kind: 'continuous' }, minVal: 0, maxVal: 1000 },
    { portId: 3, name: 'dag.k_fan', domain: { kind: 'continuous' }, minVal: 100, maxVal: 1000 },
    { portId: 4, name: 'dag.k_hue', domain: { kind: 'continuous' }, minVal: 0, maxVal: 1000 },
  ];

  const sceneChildren: SceneNode[] = [
    { id: 2, visible: true, opacity: 900, blend: 'screen', clipFace: null, payload: { kind: 'faces', faceIds: featherFaceIds }, children: [] },
    { id: 3, visible: true, opacity: 1000, blend: 'normal', clipFace: null, payload: { kind: 'faces', faceIds: [core.faceId] }, children: [] },
    { id: 4, visible: true, opacity: 1000, blend: 'normal', clipFace: null, payload: { kind: 'edges', edgeIds: [...master.edgeIds, ...featherEdgeIds] }, children: [] },
  ];

  return finalizeShowcaseWorld(
    'showcase/code_warp_dag',
    b.build(),
    sceneChildren,
    [
      {
        id: 1,
        kind: 'skeleton',
        numVariants: 1,
        activeVariant: 0,
        jointAngles: [0],
        boneRadii: [600],
        bendSigns: [true],
      },
      { id: 2, kind: 'particle', capacity: 48, rate: 400, seed: 42 },
      { id: 3, kind: 'timeline', cursorTick: 0, durationTicks: TICKS_PER_SECOND * 4, looping: true },
    ],
    [{ driver: 1, target: 2 }, { driver: 2, target: 3 }], // Strict DAG: Curve A (1) -> Feathers B (2) -> Halo C (3)
    { 1: 0, 2: 1, 3: 2 },
    ports,
    { 1: 420, 2: 720, 3: 780, 4: 600 },
  );
}

/**
 * Showcase 07: 高性能与 CPU/GPU 同构加速 ("Prism · 极光千弦")
 * High-density rational Bézier aurora wave field + faceted origami prism flock warped through
 * multi-handle 16-step RK4 SE(2) SVF flow — supports real live `packWorldForGpuV9` byte inspection
 * and CPU ↔ WGSL f32 parity probing!
 */
function buildCpuGpuIsomorphicWorld(densityTier: number): WorldStateV9 {
  const b = new ComplexBuilder();
  const ribbonCount = densityTier === 2 ? 18 : densityTier === 1 ? 12 : 7;
  const segsPerRibbon = densityTier === 2 ? 6 : densityTier === 1 ? 6 : 6;

  const shardFaces: FaceId[] = [];
  const ribbonEdges: EdgeId[] = [];

  // Faceted diffusion prism core
  for (let i = 0; i < 6; i++) {
    const a0 = (i / 6) * Math.PI * 2;
    const a1 = ((i + 1) / 6) * Math.PI * 2;
    const rOut = 420 + (i % 2) * 140;
    const cA = mixRgba(rgba('#38bdf8'), rgba('#a855f7'), i / 6);
    const cB = mixRgba(rgba('#06b6d4'), rgba('#f59e0b'), ((i + 2) % 6) / 6);
    const shard = b.addCurvedLoop(
      [
        { x: 0, y: 0, rho: -120, cx: Math.cos(a0) * rOut * 0.55, cy: Math.sin(a0) * rOut * 0.55, cL: rgba('#f0f9ff', 0.85) },
        { x: Math.cos(a0) * rOut, y: Math.sin(a0) * rOut, rho: -60, cx: Math.cos((a0 + a1) * 0.5) * (rOut + 120), cy: Math.sin((a0 + a1) * 0.5) * (rOut + 120), cL: cA },
        { x: Math.cos(a1) * rOut, y: Math.sin(a1) * rOut, rho: -60, cx: Math.cos(a1) * rOut * 0.55, cy: Math.sin(a1) * rOut * 0.55, cL: cB },
      ],
      { kind: 'diffusionHarmonic' },
    );
    shardFaces.push(shard.faceId);
  }

  // High-density sweeping rational Bézier aurora ribbons
  for (let r = 0; r < ribbonCount; r++) {
    const frac = ribbonCount > 1 ? r / (ribbonCount - 1) : 0.5;
    const yBase = -680 + frac * 1360;
    const pts: Array<{ x: number; y: number; rho: number; cx?: number; cy?: number; c: RgbaF64 }> = [];
    for (let s = 0; s <= segsPerRibbon; s++) {
      const u = s / segsPerRibbon;
      const x = -1180 + u * 2360;
      const y = yBase + Math.sin(u * Math.PI * 2 + frac * 4.2) * 165;
      const nextU = (s + 0.5) / segsPerRibbon;
      const cx = -1180 + nextU * 2360;
      const cy = yBase + Math.sin(nextU * Math.PI * 2 + frac * 4.2) * 245;
      const col = mixRgba(
        mixRgba(rgba('#38bdf8'), rgba('#818cf8'), frac),
        mixRgba(rgba('#2dd4bf'), rgba('#f472b6'), frac),
        u,
      );
      const rho = -160 + Math.sin(u * Math.PI) * 240;
      pts.push({ x, y, rho, cx, cy, c: col });
    }
    const chain = b.addOpenStroke(pts);
    ribbonEdges.push(...chain.edgeIds);
  }

  const ports: PortSpec[] = [
    { portId: 1, name: 'svf.vortex', domain: { kind: 'continuous' }, minVal: -1000, maxVal: 1000 },
    { portId: 2, name: 'wave.speed', domain: { kind: 'continuous' }, minVal: 100, maxVal: 1000 },
    { portId: 3, name: 'mesh.density', domain: { kind: 'discreteFin', count: 3 }, minVal: 0, maxVal: 2 },
  ];

  const sceneChildren: SceneNode[] = [
    { id: 2, visible: true, opacity: 820, blend: 'screen', clipFace: null, payload: { kind: 'faces', faceIds: shardFaces }, children: [] },
    { id: 3, visible: true, opacity: 960, blend: 'add', clipFace: null, payload: { kind: 'edges', edgeIds: ribbonEdges }, children: [] },
  ];

  return finalizeShowcaseWorld(
    'showcase/cpu_gpu_isomorphic',
    b.build(),
    sceneChildren,
    [
      { id: 1, kind: 'particle', capacity: 96, rate: 720, seed: 2026 },
      {
        id: 2,
        kind: 'sphereRig',
        yaw: 0,
        pitch: 0,
        roll: 240,
        anchorCount: 4,
        blendMode: { kind: 'isomorphic', weights: createSimplexWeights([250, 250, 250, 250]) },
      },
    ],
    [{ driver: 2, target: 1 }],
    { 2: 0, 1: 1 },
    ports,
    { 1: 520, 2: 640, 3: densityTier },
  );
}

/**
 * Showcase 08: 2D 实时光追全局光照 & 2.5D 立体打光 ("Nocturne · 霓虹夜廊")
 * Analytical CurveComplex scene with architectural shadow casters (columns & arch),
 * emissive neon signage edge, and a hooded character bust in the foreground — lit in real time
 * by 2 draggable 2D point lights computing analytical ray-segment soft shadows + 2.5D normal-dome
 * cel shading!
 */
function buildRaytrace2dGiWorld(): WorldStateV9 {
  const b = new ComplexBuilder();

  // Floor / Alley Backdrop Plane
  const backdrop = b.addCurvedLoop(
    [
      { x: -1350, y: -960, rho: -100, cx: 0, cy: -960, cL: rgba('#111827') },
      { x: 1350, y: -960, rho: -100, cx: 1350, cy: 0, cL: rgba('#0f172a') },
      { x: 1350, y: 960, rho: -100, cx: 0, cy: 960, cL: rgba('#1e293b') },
      { x: -1350, y: 960, rho: -100, cx: -1350, cy: 0, cL: rgba('#172033') },
    ],
    { kind: 'diffusionHarmonic' },
  );

  // Analytical Occluder Pillar Left (casts real 2D raytraced soft shadows!)
  const pillarL = b.addCurvedLoop(
    [
      { x: -820, y: -620, rho: 30, cx: -710, cy: -630, cL: rgba('#334155') },
      { x: -600, y: -620, rho: 30, cx: -595, cy: -150, cL: rgba('#1e293b') },
      { x: -600, y: 310, rho: 30, cx: -710, cy: 325, cL: rgba('#0f172a') },
      { x: -820, y: 310, rho: 30, cx: -825, cy: -150, cL: rgba('#1e293b') },
    ],
    { kind: 'diffusionHarmonic' },
  );

  // Analytical Occluder Block Right (casts real 2D raytraced soft shadows!)
  const pillarR = b.addCurvedLoop(
    [
      { x: 590, y: -420, rho: 30, cx: 705, cy: -435, cL: rgba('#334155') },
      { x: 820, y: -420, rho: 30, cx: 830, cy: 40, cL: rgba('#1e293b') },
      { x: 820, y: 500, rho: 30, cx: 705, cy: 515, cL: rgba('#0f172a') },
      { x: 590, y: 500, rho: 30, cx: 580, cy: 40, cL: rgba('#1e293b') },
    ],
    { kind: 'diffusionHarmonic' },
  );

  // Overhead Canopy Occluder Slab
  const canopy = b.addCurvedLoop(
    [
      { x: -420, y: -790, rho: 20, cx: 0, cy: -810, cL: rgba('#334155') },
      { x: 420, y: -790, rho: 20, cx: 430, cy: -700, cL: rgba('#1e293b') },
      { x: 420, y: -620, rho: 20, cx: 0, cy: -605, cL: rgba('#0f172a') },
      { x: -420, y: -620, rho: 20, cx: -430, cy: -700, cL: rgba('#1e293b') },
    ],
    { kind: 'diffusionHarmonic' },
  );

  // Center Foreground Hooded Character Bust (receives 2.5D Normal-Dome Cel-Terminator + Rim Light!)
  const cloak = b.addCurvedLoop(
    [
      { x: 0, y: -420, rho: 40, cx: 365, cy: -360, cL: rgba('#3b4c6e') },
      { x: 420, y: 120, rho: 70, cx: 485, cy: 520, cL: rgba('#27344f') },
      { x: 410, y: 820, rho: 50, cx: 0, cy: 870, cL: rgba('#1b253b') },
      { x: -410, y: 820, rho: 50, cx: -485, cy: 520, cL: rgba('#222e47') },
      { x: -420, y: 120, rho: 70, cx: -365, cy: -360, cL: rgba('#354566') },
    ],
    { kind: 'diffusionHarmonic' },
  );
  const face = b.addOval(
    0,
    -50,
    245,
    275,
    { top: rgba('#f3ccb8'), right: rgba('#dda896'), bot: rgba('#e2b19e'), left: rgba('#fbe0d0') },
    { kind: 'diffusionHarmonic' },
  );
  const hoodRim = b.addCurvedLoop(
    [
      { x: -275, y: -85, rho: 60, cx: 0, cy: -475, cL: rgba('#475569') },
      { x: 275, y: -85, rho: 60, cx: 195, cy: -280, cL: rgba('#334155') },
      { x: 0, y: -275, rho: -80, cx: -195, cy: -280, cL: rgba('#64748b') },
    ],
    { kind: 'diffusionHarmonic' },
  );
  const eyeL = b.addOval(-92, -38, 30, 26, { top: rgba('#0f172a'), right: rgba('#38bdf8'), bot: rgba('#7dd3fc'), left: rgba('#0284c7') }, { kind: 'diffusionHarmonic' });
  const eyeR = b.addOval(92, -38, 30, 26, { top: rgba('#0f172a'), right: rgba('#0284c7'), bot: rgba('#7dd3fc'), left: rgba('#38bdf8') }, { kind: 'diffusionHarmonic' });

  // Emissive Neon Sign Curve on Right Pillar
  const neonSign = b.addOpenStroke([
    { x: 565, y: -330, rho: 165, cx: 550, cy: -40, c: rgba('#22d3ee') },
    { x: 565, y: 260, rho: 165, c: rgba('#38bdf8') },
  ]);

  const ports: PortSpec[] = [
    { portId: 1, name: 'keyLight.x', domain: { kind: 'continuous' }, minVal: -1000, maxVal: 1000 },
    { portId: 2, name: 'keyLight.y', domain: { kind: 'continuous' }, minVal: -850, maxVal: 750 },
    { portId: 3, name: 'rimLight.x', domain: { kind: 'continuous' }, minVal: -1000, maxVal: 1000 },
    { portId: 4, name: 'rimLight.y', domain: { kind: 'continuous' }, minVal: -850, maxVal: 750 },
    { portId: 5, name: 'gi.mood', domain: { kind: 'discreteFin', count: 3 }, minVal: 0, maxVal: 2 },
  ];

  const sceneChildren: SceneNode[] = [
    { id: 2, visible: true, opacity: 1000, blend: 'normal', clipFace: null, payload: { kind: 'faces', faceIds: [backdrop.faceId] }, children: [] },
    { id: 3, visible: true, opacity: 1000, blend: 'normal', clipFace: null, payload: { kind: 'faces', faceIds: [pillarL.faceId, pillarR.faceId, canopy.faceId] }, children: [] },
    { id: 4, visible: true, opacity: 1000, blend: 'normal', clipFace: null, payload: { kind: 'faces', faceIds: [cloak.faceId, face.faceId, hoodRim.faceId, eyeL.faceId, eyeR.faceId] }, children: [] },
    { id: 5, visible: true, opacity: 1000, blend: 'add', clipFace: null, payload: { kind: 'edges', edgeIds: neonSign.edgeIds }, children: [] },
  ];

  return finalizeShowcaseWorld(
    'showcase/raytrace_2d_gi',
    b.build(),
    sceneChildren,
    [
      {
        id: 1,
        kind: 'stage3D',
        camX: 0,
        camY: 0,
        camZ: 1000,
        camYaw: 0,
        camPitch: 0,
        focusDist: 1000,
        zNear: 100,
      },
    ],
    [],
    {},
    ports,
    { 1: -430, 2: -360, 3: 490, 4: -140, 5: 0 },
  );
}

export function materializeShowcaseWorld(id: ShowcaseId, densityTier = 0): WorldStateV9 {
  switch (id) {
    case 'showcase/cel_portrait':
      return buildCelPortraitWorld();
    case 'showcase/live2d_avatar':
      return buildLive2dAvatarWorld();
    case 'showcase/dance_retarget':
      return buildDanceRetargetWorld();
    case 'showcase/cocreate_loop':
      return buildCoCreateLoopWorld();
    case 'showcase/builder_driver_v2':
      return buildBuilderDriverV1World();
    case 'showcase/code_warp_dag':
      return buildCodeWarpDagWorld();
    case 'showcase/cpu_gpu_isomorphic':
      return buildCpuGpuIsomorphicWorld(densityTier);
    case 'showcase/raytrace_2d_gi':
      return buildRaytrace2dGiWorld();
  }
}

/** Upgrade any showcase world v1 → v2 while preserving all `publicPorts` & `portValues`. */
export function upgradeShowcaseWorldV2(id: ShowcaseId, w: WorldStateV9): WorldStateV9 {
  if (id === 'showcase/builder_driver_v2') {
    return upgradeBuilderDriverToV2(w);
  }
  const targetEdge = findEdge(w.complex, 2) ?? w.complex.edges[0];
  if (!targetEdge) return w;
  const maxVid = w.complex.vertices.reduce((m, v) => Math.max(m, v.id), 0);
  const maxEid = w.complex.edges.reduce((m, e) => Math.max(m, e.id), 0);
  const vMidId = maxVid + 1;
  const e1Id = maxEid + 1;
  const e2Id = maxEid + 2;
  const split = computeRationalSplit(w.complex, targetEdge.id, 0.5, vMidId);
  const complex = splitComplexEdge(
    w.complex,
    targetEdge,
    split.vMid,
    e1Id,
    e2Id,
    split.ctrl1,
    split.ctrl2,
    split.w1,
    split.w2,
    split.cMid,
  );
  const scene = rewriteSceneForSplit(w.scene, targetEdge.id, e1Id, e2Id);
  const assets = w.assets.map((a) => ({
    ...a,
    name: a.name.endsWith('@v2') ? a.name : `${a.name}@v2`,
    privateComplex: complex,
  }));
  const next = syncEpochsFromComplex({ ...w, complex, scene, assets });
  validateWorldWellFormed(next);
  return next;
}

// ---------------------------------------------------------------------------
// 4. Pure Showcase Evaluator (Live Kinematics, 2.5D Parallax, WarpDAG & 2D GI)
// ---------------------------------------------------------------------------

export interface EvaluatedShowcaseExtras {
  readonly lighting2D?: LightingScene2D;
  readonly warpFormula?: WarpFormulaTelemetry;
}

export type EvaluatedShowcaseStageView = EvaluatedStageView & EvaluatedShowcaseExtras;

function tintColor(c: RgbaF64, rMul: number, gMul: number, bMul: number, addR = 0, addG = 0, addB = 0): RgbaF64 {
  return [
    Math.max(0, Math.min(1, c[0] * rMul + addR)),
    Math.max(0, Math.min(1, c[1] * gMul + addG)),
    Math.max(0, Math.min(1, c[2] * bMul + addB)),
    c[3],
  ];
}

function rotateHueRgba(c: RgbaF64, deg: number): RgbaF64 {
  if (Math.abs(deg) < 0.5) return c;
  const rad = (deg * Math.PI) / 180;
  const cosA = Math.cos(rad);
  const sinA = Math.sin(rad);
  const r = c[0];
  const g = c[1];
  const b = c[2];
  const m00 = cosA + (1 - cosA) / 3;
  const m01 = (1 - cosA) / 3 - Math.sqrt(1 / 3) * sinA;
  const m02 = (1 - cosA) / 3 + Math.sqrt(1 / 3) * sinA;
  const m10 = (1 - cosA) / 3 + Math.sqrt(1 / 3) * sinA;
  const m11 = cosA + (1 - cosA) / 3;
  const m12 = (1 - cosA) / 3 - Math.sqrt(1 / 3) * sinA;
  const m20 = (1 - cosA) / 3 - Math.sqrt(1 / 3) * sinA;
  const m21 = (1 - cosA) / 3 + Math.sqrt(1 / 3) * sinA;
  const m22 = cosA + (1 - cosA) / 3;
  return [
    Math.max(0, Math.min(1, r * m00 + g * m01 + b * m02)),
    Math.max(0, Math.min(1, r * m10 + g * m11 + b * m12)),
    Math.max(0, Math.min(1, r * m20 + g * m21 + b * m22)),
    c[3],
  ];
}

export function evaluateShowcaseWithPorts(
  world: WorldStateV9,
  id: ShowcaseId,
  animTick: number,
  upgradedV2: boolean,
): EvaluatedShowcaseStageView {
  const pv = world.portValues;
  const svfHandles: SvfHandle[] = [];
  const textures = new Map<number, BitmapTextureV9>();
  const guideLines: VisualGuideLine[] = [];
  const lensHandles: InteractiveLensHandle[] = [];
  let lighting2D: LightingScene2D | undefined;
  let warpFormula: WarpFormulaTelemetry | undefined;

  let vertices: Vertex[] = world.complex.vertices.map((v) => ({ ...v }));
  let edges: CurveEdge[] = world.complex.edges.map((e) => ({ ...e }));
  let scene: SceneNode = world.scene;

  const tSec = animTick / 60;

  switch (id) {
    case 'showcase/cel_portrait': {
      const lightAngle = (pv[1] ?? -280) / 1000;
      const rhoOffset = pv[2] ?? 80;
      const softnessScale = 0.4 + ((pv[3] ?? 640) / 1000) * 2.0;
      const palette = pv[4] ?? 0;

      // Subtle living breath + hair sway
      const breath = Math.sin(tSec * 1.9) * 12;
      const sway = Math.sin(tSec * 1.35) * 16;

      // Palette grading (0: Morning Cel, 1: Sunset Painterly, 2: Indigo Ink-Wash)
      const grade = (c: RgbaF64): RgbaF64 => {
        if (palette === 1) return tintColor(c, 1.12, 0.94, 0.84, 0.04, 0.01, -0.02);
        if (palette === 2) {
          const lum = c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15;
          return [
            Math.max(0, Math.min(1, lum * 0.88 + c[0] * 0.12)),
            Math.max(0, Math.min(1, lum * 0.96 + c[1] * 0.08)),
            Math.max(0, Math.min(1, lum * 1.06 + c[2] * 0.12)),
            c[3],
          ];
        }
        return c;
      };

      const lightShift = lightAngle * 0.16;
      vertices = vertices.map((v) => {
        const isHairTip = v.y > 350 && Math.abs(v.x) > 350;
        return {
          ...v,
          x: Math.round(v.x + (isHairTip ? sway : 0)),
          y: Math.round(v.y + (v.y > 400 ? breath * 0.5 : breath * 0.25)),
          rho: Math.round(v.rho + rhoOffset),
        };
      });
      edges = edges.map((e) => {
        const isRightSide = e.ctrlX > 20;
        const shadeDelta = isRightSide ? -lightShift : lightShift;
        const adj = (c: RgbaF64): RgbaF64 =>
          tintColor(grade(c), 1 + shadeDelta, 1 + shadeDelta * 0.9, 1 + shadeDelta * 0.75);
        return {
          ...e,
          ctrlRho: Math.round(e.ctrlRho + rhoOffset),
          colorStart: {
            left: adj(e.colorStart.left),
            right: adj(e.colorStart.right),
            softness: Math.max(0.5, e.colorStart.softness * softnessScale),
          },
          colorEnd: {
            left: adj(e.colorEnd.left),
            right: adj(e.colorEnd.right),
            softness: Math.max(0.5, e.colorEnd.softness * softnessScale),
          },
        };
      });

      const lx = Math.sin(lightAngle * 1.35) * 860;
      const ly = -760 + Math.abs(lightAngle) * 180;
      guideLines.push({
        tag: 'cel.light_ray',
        colorHex: '#fbbf24',
        pts: [[lx, ly], [0, -120]],
        closed: false,
        dashed: true,
      });
      lensHandles.push({
        id: 'cel-light',
        label: '主光方向',
        worldX: lx,
        worldY: ly,
        portX: 1,
      });
      break;
    }

    case 'showcase/live2d_avatar': {
      const yawMilli = pv[1] ?? 260;
      const pitchMilli = pv[2] ?? -100;
      const dualSel = sphereToDualSelectors(yawMilli, pitchMilli, 1000, 1000);
      // v9.1 Spherical cos(phi) latitude contraction prevents polar horizontal overshoot
      const yaw = (yawMilli / 1000) * (0.25 + 0.75 * (dualSel.weightH / 1000));
      const pitch = pitchMilli / 1000;
      const gazeFollow = (pv[3] ?? 850) / 1000;
      const expr = pv[4] ?? 0; // 0: smile, 1: surprised, 2: tsundere, 3: wink
      const damp = (pv[5] ?? 840) / 1000;

      // Exact oneHotSimplex for discrete expression reproduction
      const exprW = oneHotSimplex(4, expr);
      const idleBreath = Math.sin(tSec * 2.2) * 14;
      const autoBlink = expr === 3 ? 1 : (Math.sin(tSec * 0.85) > 0.97 ? 0.85 : 0);

      // PhysicsStep twin-tail pendulum simulation driven by yaw inertia + subtle breeze
      const windX = -yaw * 460 + Math.sin(tSec * 2.5) * 110;
      const ribL = new PhysicsRibbonState([-460, -380], 5, 290);
      const ribR = new PhysicsRibbonState([460, -380], 5, 290);
      for (let i = 0; i < 16; i++) {
        ribL.step([-460 - yaw * 110, -380 - pitch * 60], [windX - 90, 260], damp);
        ribR.step([460 - yaw * 110, -380 - pitch * 60], [windX + 90, 260], damp);
      }
      const tailShiftX = (ribL.positions[4][0] - (-460)) * 0.35;

      // Classify vertex depth layers for authentic 2.5D head rotation!
      // Face IDs: 1,2=tails, 3=backHead, 4..9=torso/bow/neck/ears, 10,11=face, 12..19=eyes, 20=mouth, 21=bangs
      const faceVerts = new Map<FaceId, Set<VertexId>>();
      for (const f of world.complex.faces) {
        const s = new Set<VertexId>();
        for (const he of f.halfEdges) {
          const e = world.complex.edges.find((item) => item.id === he.edge);
          if (e) {
            s.add(e.vStart);
            s.add(e.vEnd);
          }
        }
        faceVerts.set(f.id, s);
      }
      const inFaces = (vid: VertexId, fids: readonly number[]): boolean =>
        fids.some((fid) => faceVerts.get(fid)?.has(vid));

      const xformPt = (x: number, y: number, vid: VertexId | null): [number, number] => {
        let nx = x;
        let ny = y;
        if (vid !== null && inFaces(vid, [1, 2])) {
          // Twin tails: inverse head depth + physics spring sway!
          const weight = Math.max(0, (y + 380) / 1200);
          nx += -yaw * 130 + tailShiftX * weight;
          ny += -pitch * 75 + idleBreath * 0.4;
        } else if (vid !== null && inFaces(vid, [3])) {
          // Back head crown: negative depth parallax
          nx += -yaw * 95;
          ny += -pitch * 65 + idleBreath * 0.3;
        } else if (vid !== null && inFaces(vid, [4, 5, 6])) {
          // Torso & bow: subtle breathing & slight shoulder follow
          nx += yaw * 25;
          ny += idleBreath * 0.6;
        } else if (vid !== null && inFaces(vid, [8, 9])) {
          // Ears: opposite yaw depth
          nx += -yaw * 85;
          ny += -pitch * 40 + idleBreath * 0.35;
        } else if (vid !== null && inFaces(vid, [10, 11])) {
          // Face contour: core 2.5D rotation + slight perspective foreshortening
          nx = nx * (1 - Math.abs(yaw) * 0.08) + yaw * 115;
          ny += pitch * 95 + idleBreath * 0.35;
        } else if (vid !== null && inFaces(vid, [13, 14, 15, 17, 18, 19])) {
          // Iris, pupil & highlight: gaze tracking inside clipped sclera!
          const isRightEye = inFaces(vid, [17, 18, 19]);
          const blinkScale = isRightEye && expr === 3 ? 0.08 : 1 - autoBlink * 0.85;
          nx += yaw * (155 + gazeFollow * 48);
          ny = -22 + (ny - -22) * blinkScale + pitch * (120 + gazeFollow * 34) + idleBreath * 0.35;
        } else if (vid !== null && inFaces(vid, [12, 16])) {
          // Sclera: wink / surprised scale
          const isRightEye = inFaces(vid, [16]);
          const openY =
            isRightEye && expr === 3
              ? 0.1
              : expr === 1
                ? 1.18
                : 1 - autoBlink * 0.85;
          nx += yaw * 155;
          ny = -25 + (ny - -25) * openY + pitch * 118 + idleBreath * 0.35;
        } else if (vid !== null && inFaces(vid, [20])) {
          // Mouth morph by DiscreteFin(4) oneHotSimplex
          const mScaleX =
            (exprW.weights[0] * 1.0 + exprW.weights[1] * 0.62 + exprW.weights[2] * 0.8 + exprW.weights[3] * 1.12) / 1000;
          const mScaleY =
            (exprW.weights[0] * 1.0 + exprW.weights[1] * 2.1 + exprW.weights[2] * 0.42 + exprW.weights[3] * 1.25) / 1000;
          nx = nx * mScaleX + yaw * 165;
          ny = 195 + (ny - 195) * mScaleY + pitch * 128 + idleBreath * 0.35;
        } else if (vid !== null && inFaces(vid, [21])) {
          // Front bangs: highest positive parallax!
          nx += yaw * 175 + Math.sin(tSec * 2.2) * 8;
          ny += pitch * 135 + idleBreath * 0.4;
        } else {
          // Lashes, brows & hairpin
          nx += yaw * 165;
          ny += pitch * 125 + idleBreath * 0.35;
          if (expr === 2 && ny < -100 && ny > -220) {
            // Tsundere angled brows
            ny += Math.abs(nx) < 160 ? 28 : -16;
          }
        }
        return [Math.round(nx), Math.round(ny)];
      };

      const vPosBefore = new Map(world.complex.vertices.map((v) => [v.id, v]));
      vertices = vertices.map((v) => {
        const [nx, ny] = xformPt(v.x, v.y, v.id);
        return { ...v, x: nx, y: ny };
      });
      edges = edges.map((e) => {
        const v0 = vPosBefore.get(e.vStart);
        const [cx, cy] = xformPt(e.ctrlX, e.ctrlY, v0 ? v0.id : null);
        return { ...e, ctrlX: cx, ctrlY: cy };
      });

      // SphereRig 2D holographic reference wireframe
      const sphereR = 660;
      const ringPts: [number, number][] = [];
      const meridPts: [number, number][] = [];
      const latPts: [number, number][] = [];
      for (let i = 0; i <= 32; i++) {
        const a = (i / 32) * Math.PI * 2;
        ringPts.push([Math.cos(a) * sphereR, -100 + Math.sin(a) * sphereR]);
        meridPts.push([Math.sin(yaw * 1.1) * Math.cos(a) * sphereR, -100 + Math.sin(a) * sphereR]);
        latPts.push([Math.cos(a) * sphereR, -100 + Math.sin(pitch * 0.9) * Math.cos(a) * sphereR * 0.35 + Math.sin(pitch * 0.9) * 320]);
      }
      // v9.1 Dual FrameSelector 2D control lines (Horizontal L<->R + Vertical D<->U)
      const hX0 = -760;
      const hX1 = 760;
      const hY = 760;
      const hCursorX = hX0 + (hX1 - hX0) * (dualSel.frameH / 1000);
      const hWeightHalf = ((hX1 - hX0) * 0.5) * (dualSel.weightH / 1000);
      const vX = 830;
      const vY0 = -720;
      const vY1 = 620;
      const vCursorY = vY0 + (vY1 - vY0) * (dualSel.frameV / 1000);
      const vWeightHalf = ((vY1 - vY0) * 0.5) * (dualSel.weightV / 1000);
      const vMidY = (vY0 + vY1) * 0.5;

      guideLines.push(
        { tag: 'sphere.outer', colorHex: 'rgba(56,189,248,0.48)', pts: ringPts, closed: true, dashed: true },
        { tag: 'sphere.meridian', colorHex: 'rgba(56,189,248,0.68)', pts: meridPts, closed: false, dashed: false },
        { tag: 'sphere.latitude', colorHex: 'rgba(167,139,250,0.55)', pts: latPts, closed: false, dashed: true },
        { tag: 'physics.tailL', colorHex: 'rgba(244,114,182,0.55)', pts: ribL.positions, closed: false, dashed: true },
        { tag: 'physics.tailR', colorHex: 'rgba(244,114,182,0.55)', pts: ribR.positions, closed: false, dashed: true },
        { tag: 'frameSelector.h.rail', colorHex: '#38bdf8', pts: [[hX0, hY], [hX1, hY]], closed: false, dashed: false },
        { tag: 'frameSelector.h.weight', colorHex: '#fbbf24', pts: [[-hWeightHalf, hY - 18], [hWeightHalf, hY - 18]], closed: false, dashed: false },
        { tag: 'frameSelector.h.cursor', colorHex: '#f8fafc', pts: [[hCursorX, hY - 34], [hCursorX, hY + 34]], closed: false, dashed: false },
        { tag: 'frameSelector.v.rail', colorHex: '#a78bfa', pts: [[vX, vY0], [vX, vY1]], closed: false, dashed: false },
        { tag: 'frameSelector.v.weight', colorHex: '#34d399', pts: [[vX + 18, vMidY - vWeightHalf], [vX + 18, vMidY + vWeightHalf]], closed: false, dashed: false },
        { tag: 'frameSelector.v.cursor', colorHex: '#f8fafc', pts: [[vX - 34, vCursorY], [vX + 34, vCursorY]], closed: false, dashed: false },
      );

      lensHandles.push(
        {
          id: 'sphere-gaze',
          label: `2.5D 视线球 (wH=${dualSel.weightH} wC=${dualSel.weightCorr})`,
          worldX: (yawMilli / 1000) * 560,
          worldY: -100 + pitch * 460,
          portX: 1,
          portY: 2,
        },
        {
          id: 'selector-h',
          label: `H帧选择器 f=${dualSel.frameH} w=${dualSel.weightH}`,
          worldX: hCursorX,
          worldY: hY,
          portX: 1,
        },
      );
      break;
    }

    case 'showcase/dance_retarget': {
      const baseTick = pv[1] ?? 120;
      const amp = (pv[2] ?? 850) / 1000;
      const clip = pv[3] ?? 0;
      const camFollow = (pv[4] ?? 650) / 1000;

      // Advance phase smoothly with animTick when playing, or exact scrub via dance.tick!
      const phaseNorm = ((baseTick / 1000) + (animTick / 240)) % 1;
      const theta = phaseNorm * Math.PI * 2;
      const beat2 = theta * 2;

      // Three distinct choreographed reference dance clips!
      const hipX =
        (clip === 0 ? Math.sin(theta) * 145 : clip === 1 ? Math.sin(theta) * 210 : Math.cos(beat2) * 130) * amp;
      const bounceY = -Math.abs(Math.sin(beat2)) * 95 * amp;
      const torsoLean = (clip === 1 ? Math.sin(theta) * 0.24 : Math.sin(theta) * 0.14) * amp;
      const armLAng = (clip === 0 ? Math.sin(beat2) * 0.72 : clip === 1 ? Math.sin(theta) * 1.15 : Math.cos(beat2) * 0.95) * amp;
      const armRAng = (clip === 0 ? -Math.cos(beat2) * 0.72 : clip === 1 ? Math.sin(theta + 0.6) * 1.1 : -Math.sin(beat2) * 0.95) * amp;
      const legKick = Math.sin(theta) * 0.34 * amp;

      // Drive smooth RK4 SE(2) SVF handles — mathematically guarantees det(J) > 0, zero pinching!
      svfHandles.push(
        createSvfHandle([0, -0.05], 0.95, torsoLean, [hipX / 1000, bounceY / 1000], 1.1),
        createSvfHandle([-0.42, -0.18], 0.48, armLAng, [0, -Math.sin(beat2) * 0.16 * amp], 1.25),
        createSvfHandle([0.42, -0.18], 0.48, armRAng, [0, Math.cos(beat2) * 0.16 * amp], 1.25),
        createSvfHandle([-0.16, 0.56], 0.46, legKick, [0, 0], 0.95),
        createSvfHandle([0.16, 0.56], 0.46, -legKick, [0, 0], 0.95),
      );

      // Stage3D synced camera choreography
      const camZoom = 1 + (clip === 2 ? Math.sin(beat2) * 0.12 : Math.sin(theta) * 0.04) * camFollow;
      const camPanX = -hipX * 0.35 * camFollow;
      vertices = vertices.map((v) => ({
        ...v,
        x: Math.round(v.x * camZoom + camPanX),
        y: Math.round(v.y * camZoom),
      }));
      edges = edges.map((e) => ({
        ...e,
        ctrlX: Math.round(e.ctrlX * camZoom + camPanX),
        ctrlY: Math.round(e.ctrlY * camZoom),
      }));

      // Reference skeleton + Timeline scrub rail guides
      const sHead: [number, number] = [hipX * 0.9, -540 + bounceY];
      const sNeck: [number, number] = [hipX * 0.85, -310 + bounceY];
      const sPelvis: [number, number] = [hipX, 200 + bounceY * 0.6];
      const sHandL: [number, number] = [-540 + hipX, -120 - Math.sin(beat2) * 240 * amp + bounceY];
      const sHandR: [number, number] = [540 + hipX, -120 + Math.cos(beat2) * 240 * amp + bounceY];
      const sFootL: [number, number] = [-190 - Math.sin(theta) * 90 * amp, 820];
      const sFootR: [number, number] = [190 + Math.sin(theta) * 90 * amp, 820];

      const railY = 980;
      const px = -840 + phaseNorm * 1680;
      guideLines.push(
        { tag: 'dance.spine', colorHex: 'rgba(56,189,248,0.72)', pts: [sHead, sNeck, sPelvis], closed: false, dashed: true },
        { tag: 'dance.arms', colorHex: 'rgba(251,191,36,0.78)', pts: [sHandL, sNeck, sHandR], closed: false, dashed: false },
        { tag: 'dance.legs', colorHex: 'rgba(56,189,248,0.68)', pts: [sFootL, sPelvis, sFootR], closed: false, dashed: false },
        { tag: 'timeline.rail', colorHex: '#64748b', pts: [[-840, railY], [840, railY]], closed: false, dashed: false },
        { tag: 'timeline.playhead', colorHex: '#f59e0b', pts: [[px, railY - 64], [px, railY + 64]], closed: false, dashed: false },
      );
      lensHandles.push({
        id: 'timeline-playhead',
        label: '舞蹈时间轴',
        worldX: px,
        worldY: railY,
        portX: 1,
      });
      break;
    }

    case 'showcase/cocreate_loop': {
      const glow = (pv[1] ?? 920) / 1000;
      const shadowW = (pv[2] ?? 650) / 1000;
      const theme = pv[3] ?? 0;

      const grade = (c: RgbaF64): RgbaF64 => {
        if (theme === 1) return tintColor(c, 1.25, 0.88, 0.62); // Crimson-Gold Sentinel
        if (theme === 2) return tintColor(c, 0.58, 0.64, 0.78); // Night Stealth
        return c;
      };

      edges = edges.map((e) => {
        const isRight = e.ctrlX > 20;
        const dim = isRight ? 1 - (shadowW - 0.5) * 0.3 : 1;
        return {
          ...e,
          colorStart: {
            ...e.colorStart,
            left: tintColor(grade(e.colorStart.left), dim, dim, dim),
            right: tintColor(grade(e.colorStart.right), dim, dim, dim),
          },
          colorEnd: {
            ...e.colorEnd,
            left: tintColor(grade(e.colorEnd.left), dim, dim, dim),
            right: tintColor(grade(e.colorEnd.right), dim, dim, dim),
          },
        };
      });

      // Patch visor glow opacity cleanly on SceneTree node #4
      const patchOp = (n: SceneNode): SceneNode => ({
        ...n,
        opacity: n.id === 4 ? Math.round(glow * 1000) : n.opacity,
        children: n.children.map(patchOp),
      });
      scene = patchOp(scene);

      // Highlight locked golden contour cage guide
      const lockedPts: [number, number][] = [];
      for (const vid of world.humanProtected) {
        const v = world.complex.vertices.find((item) => item.id === vid);
        if (v) lockedPts.push([v.x, v.y]);
      }
      if (lockedPts.length >= 2) {
        guideLines.push({
          tag: 'cocreate.protected_hull',
          colorHex: 'rgba(245,158,11,0.48)',
          pts: lockedPts,
          closed: true,
          dashed: true,
        });
      }
      break;
    }

    case 'showcase/builder_driver_v2': {
      const wind = (pv[1] ?? 380) / 1000;
      const energy = (pv[2] ?? 720) / 1000;
      const stance = pv[3] ?? 0; // 0: Idle, 1: Slash, 2: Guard
      const tempo = (pv[4] ?? 680) / 1000;

      const phase = tSec * (1.2 + tempo * 2.2);
      const bob = Math.sin(phase * 2) * 28;
      const capeWave = wind * 0.42 + Math.sin(phase * 1.7) * 0.16;
      const stanceRot =
        stance === 1
          ? -0.22 + Math.sin(phase * 2.4) * 0.18
          : stance === 2
            ? 0.14
            : Math.sin(phase) * 0.06;

      svfHandles.push(
        createSvfHandle([0, -0.15], 1.15, stanceRot, [stance === 1 ? 0.14 : 0, bob / 1000], 1.0),
        createSvfHandle([0, 0.52], 0.72, capeWave * 0.45, [capeWave * 0.42, 0.04], 1.15),
        createSvfHandle([0.52, -0.2], 0.58, stance === 1 ? -0.58 : stance === 2 ? 0.45 : Math.sin(phase) * 0.12, [0, 0], 1.2),
      );

      // Modulate sword energy aura / upgraded v2 wing brightness
      const patchOp = (n: SceneNode): SceneNode => ({
        ...n,
        opacity: n.blend === 'add' || n.blend === 'screen' ? Math.round(350 + energy * 650) : n.opacity,
        children: n.children.map(patchOp),
      });
      scene = patchOp(scene);

      // Wind arrow visual guide + draggable wind handle
      const wx = -740 + wind * 320;
      guideLines.push({
        tag: 'knight.wind',
        colorHex: '#fbbf24',
        pts: [[-740, 420], [wx, 420 + Math.sin(phase * 2) * 35]],
        closed: false,
        dashed: true,
      });
      lensHandles.push({
        id: 'wind-vec',
        label: upgradedV2 ? 'v2 披风风场' : 'v1 披风风场',
        worldX: wx,
        worldY: 420,
        portX: 1,
      });
      break;
    }

    case 'showcase/code_warp_dag': {
      const bendPort = (pv[1] ?? 420) / 1000;
      const kThick = (pv[2] ?? 720) / 1000;
      const kFan = (pv[3] ?? 780) / 1000;
      const kHue = (pv[4] ?? 600) / 1000;

      // Animate subtle harmonic breathing on Master Curve A if playing
      const wave = Math.sin(tSec * 1.9) * 140;
      const bendPx = bendPort * 360 + wave;

      // 1. Deform Master Curve A center vertex (v2) cleanly
      const v1 = vertices[0];
      const v2 = vertices[1];
      const v3 = vertices[2];
      if (v1 && v2 && v3) {
        vertices[1] = { ...v2, x: Math.round(v2.x + bendPx) };
        // Update Master Curve A's 2 edges' control points to match smooth arc
        if (edges[0]) edges[0] = { ...edges[0], ctrlX: Math.round(edges[0].ctrlX + bendPx * 0.65) };
        if (edges[1]) edges[1] = { ...edges[1], ctrlX: Math.round(edges[1].ctrlX + bendPx * 0.65) };
      }

      // 2. Compute exact geometric invariants of Master Curve A (arc length & curvature!)
      const m0 = vertices[0];
      const m1 = vertices[1];
      const m2 = vertices[2];
      const len1 = m0 && m1 ? Math.hypot(m1.x - m0.x, m1.y - m0.y) : 560;
      const len2 = m1 && m2 ? Math.hypot(m2.x - m1.x, m2.y - m1.y) : 560;
      const chord = m0 && m2 ? Math.max(1, Math.hypot(m2.x - m0.x, m2.y - m0.y)) : 1120;
      const arcLen = len1 + len2;
      const curvature = Math.max(0, (arcLen / chord - 1.0) * 6.5);
      const bendSigned = m1 && m0 ? (m1.x - m0.x) / 450 : 0;

      // 3. Pure Acyclic WarpDAG transfer functions: Curve A -> Driven Feathers B -> Core Halo C
      const drivenRho = Math.round(-120 + curvature * 580 * kThick);
      const fanExpand = 0.65 + (0.35 + curvature * 0.95) * kFan;
      const hueShiftDeg = bendSigned * 120 * kHue;

      const ox = -180;
      const oy = 0;
      for (let i = 3; i < vertices.length; i++) {
        const v = vertices[i];
        const dx = v.x - ox;
        const dy = v.y - oy;
        const r = Math.hypot(dx, dy);
        if (r > 135) {
          const baseAng = Math.atan2(dy, dx);
          const newAng = baseAng * fanExpand;
          const stretch = 1 + curvature * 0.22 * kFan;
          vertices[i] = {
            ...v,
            x: Math.round(ox + Math.cos(newAng) * r * stretch),
            y: Math.round(oy + Math.sin(newAng) * r * stretch),
            rho: Math.round(v.rho + drivenRho),
          };
        }
      }
      for (let i = 2; i < edges.length; i++) {
        const e = edges[i];
        const dx = e.ctrlX - ox;
        const dy = e.ctrlY - oy;
        const r = Math.hypot(dx, dy);
        let nx = e.ctrlX;
        let ny = e.ctrlY;
        if (r > 135) {
          const newAng = Math.atan2(dy, dx) * fanExpand;
          const stretch = 1 + curvature * 0.22 * kFan;
          nx = Math.round(ox + Math.cos(newAng) * r * stretch);
          ny = Math.round(oy + Math.sin(newAng) * r * stretch);
        }
        edges[i] = {
          ...e,
          ctrlX: nx,
          ctrlY: ny,
          ctrlRho: Math.round(e.ctrlRho + drivenRho),
          colorStart: {
            ...e.colorStart,
            left: rotateHueRgba(e.colorStart.left, hueShiftDeg),
            right: rotateHueRgba(e.colorStart.right, hueShiftDeg),
          },
          colorEnd: {
            ...e.colorEnd,
            left: rotateHueRgba(e.colorEnd.left, hueShiftDeg),
            right: rotateHueRgba(e.colorEnd.right, hueShiftDeg),
          },
        };
      }

      warpFormula = {
        masterArcLength: Number((arcLen / 1000).toFixed(3)),
        masterCurvature: Number(curvature.toFixed(3)),
        masterBendRatio: Number(bendSigned.toFixed(3)),
        drivenThicknessRho: drivenRho,
        drivenFanAngleDeg: Number((fanExpand * 97).toFixed(1)),
        drivenHueShiftDeg: Number(hueShiftDeg.toFixed(1)),
        dagEdgeSummary: 'CurveA(1) → FeathersB(2) → HaloC(3) · Acyclic Rank [0 < 1 < 2]',
      };

      // Visual DAG dataflow link from Master Curve A to Coupled Cluster B
      if (vertices[1]) {
        guideLines.push({
          tag: 'dag.edge_AB',
          colorHex: '#f59e0b',
          pts: [[vertices[1].x, vertices[1].y], [ox, oy]],
          closed: false,
          dashed: true,
        });
        lensHandles.push({
          id: 'curveA-bend',
          label: '主弦 A (拖拽联动)',
          worldX: vertices[1].x,
          worldY: vertices[1].y,
          portX: 1,
        });
      }
      break;
    }

    case 'showcase/cpu_gpu_isomorphic': {
      const vortex = (pv[1] ?? 520) / 1000;
      const speed = (pv[2] ?? 640) / 1000;
      const phase = tSec * (0.5 + speed * 2.0);

      svfHandles.push(
        createSvfHandle([0, 0], 1.05, vortex * 0.65 * Math.sin(phase), [Math.cos(phase) * 0.14, Math.sin(phase) * 0.12], 1.0),
        createSvfHandle([-0.68, -0.2], 0.62, -vortex * 0.45 * Math.cos(phase), [0, Math.sin(phase * 1.4) * 0.16], 0.9),
        createSvfHandle([0.68, 0.2], 0.62, vortex * 0.45 * Math.cos(phase), [0, -Math.sin(phase * 1.4) * 0.16], 0.9),
      );

      // Seeded deterministic GPU-parity particle sparks
      const sparks = evalParticlesSeeded(
        { id: 1, kind: 'particle', capacity: 96, rate: 720, seed: 2026 },
        [0, 0],
        Math.round(Math.sin(phase) * 500),
        Math.floor(animTick / 2) + 20,
      );
      for (const s of sparks.slice(0, 28)) {
        guideLines.push({
          tag: 'prism.spark',
          colorHex: 'rgba(125,211,252,0.72)',
          pts: [[s.x, s.y], [s.x - s.vx * 0.08, s.y - s.vy * 0.08]],
          closed: false,
          dashed: false,
        });
      }
      break;
    }

    case 'showcase/raytrace_2d_gi': {
      const kx = (pv[1] ?? -430) + Math.sin(tSec * 1.1) * 35;
      const ky = (pv[2] ?? -360) + Math.cos(tSec * 0.9) * 20;
      const rx = (pv[3] ?? 490) + Math.cos(tSec * 1.3) * 24;
      const ry = (pv[4] ?? -140) + Math.sin(tSec * 1.1) * 18;
      const mood = pv[5] ?? 0; // 0: Rain Neon, 1: Amber Theater, 2: Cold Moon Rim

      const keyCol: [number, number, number] =
        mood === 1 ? [1.0, 0.72, 0.34] : mood === 2 ? [0.76, 0.88, 1.0] : [1.0, 0.68, 0.32];
      const rimCol: [number, number, number] =
        mood === 1 ? [0.96, 0.38, 0.56] : mood === 2 ? [0.48, 0.64, 1.0] : [0.16, 0.84, 0.96];
      const amb: [number, number, number] =
        mood === 1 ? [0.16, 0.12, 0.14] : mood === 2 ? [0.11, 0.14, 0.22] : [0.1, 0.14, 0.22];

      lighting2D = {
        enabled: true,
        ambient: amb,
        lights: [
          {
            id: 'key-light',
            worldX: kx,
            worldY: ky,
            color: keyCol,
            intensity: 1.25,
            radiusWorld: 1950,
            softSpread: 78,
            castsShadows: true,
          },
          {
            id: 'rim-light',
            worldX: rx,
            worldY: ry,
            color: rimCol,
            intensity: 1.08,
            radiusWorld: 1750,
            softSpread: 64,
            castsShadows: true,
          },
        ],
        occluderFaceIds: [2, 3, 4], // Left Pillar, Right Pillar, Overhead Canopy!
        characterFaceIds: [5, 6, 7], // Cloak, Face, Hood Rim!
        emissiveEdgeIds: [world.complex.edges[world.complex.edges.length - 1]?.id ?? 1],
        celTerminator: 0.42,
        rimStrength: 0.88,
        giBounceStrength: 0.38,
      };

      // Light ray guides + 2 draggable light handles directly on stage!
      guideLines.push(
        { tag: 'gi.key_ray', colorHex: 'rgba(251,191,36,0.52)', pts: [[kx, ky], [0, -50]], closed: false, dashed: true },
        { tag: 'gi.rim_ray', colorHex: 'rgba(34,211,238,0.52)', pts: [[rx, ry], [0, -50]], closed: false, dashed: true },
      );
      lensHandles.push(
        { id: 'gi-key-light', label: '暖色主光源', worldX: kx, worldY: ky, portX: 1, portY: 2 },
        { id: 'gi-rim-light', label: '青色霓虹光', worldX: rx, worldY: ry, portX: 3, portY: 4 },
      );
      break;
    }
  }

  const renderWorld: WorldStateV9 = {
    ...world,
    complex: { ...world.complex, vertices, edges },
    scene,
  };

  return {
    renderWorld,
    guideLines,
    svfHandles,
    textures,
    lensHandles,
    lighting2D,
    warpFormula,
  };
}
