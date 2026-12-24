// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * mo2d v9.1 RFC-002 Single-Source WGSL Shaders, 16-Byte-Aligned GPU Buffer Packing,
 * and Complete f32 WGSL-Math Parity Simulator (cs_warp_rk4 + cs_tile_bin_16x16 + fs_diffusion_composite).
 *
 * 1:1 mirror of `crates/mo2d-gpu/src/gpu_v9.rs`:
 * - Re-exports `V9_WARP_TILE_COMPUTE_WGSL` & `V9_DIFFUSION_FRAGMENT_WGSL` generated verbatim from
 *   top-level `shaders/*.wgsl` (`scripts/sync_wgsl.mjs`).
 * - `packWorldForGpuV9`: packs `WorldStateV9` into exact 16-byte-aligned `ArrayBuffer`s
 *   (including rest-space edges for `cs_warp_rk4`, multi-word tile culling metadata, and
 *   deduplicated RGBA8 `MatterTexture` atlas pixels).
 * - `simulateWarpRk4F32`: executes `cs_warp_rk4` in `f32` (`Math.fround`) over packed rest edges.
 * - `simulateTileBin16x16F32`: executes scalable multi-word `cs_tile_bin_16x16` (no 16-item cap).
 * - `renderWorldGpuSimF32`: runs all 3 GPU stages in `f32` (including scalable tile culling and
 *   inverse-RK4 bilinear `MatterTexture` sampling) for deterministic CI parity verification.
 */

import { type EdgeId, type FaceId, type MatterId } from './curve_complex.ts';
import {
  AA_GRID,
  CULL_TILE_SIZE,
  CURVE_SUBDIV,
  MAX_DIRECT_SVF_HANDLES,
  SCALAR_UNIT,
  createImageV9,
  evaluateComplex,
  evaluateWarpDag,
  linearToU8,
  setPixelV9,
  type ImageV9,
  type RenderOptsV9,
} from './render_v9.ts';
import { type BlendMode, type SceneNode } from './scene_tree.ts';
import { V9_DIFFUSION_FRAGMENT_WGSL, V9_WARP_TILE_COMPUTE_WGSL } from './wgsl_v9_shaders.ts';
import { validateWorldWellFormed, type WorldStateV9 } from './world_machine.ts';

export { V9_DIFFUSION_FRAGMENT_WGSL, V9_WARP_TILE_COMPUTE_WGSL };

/** Exact 16-byte-aligned WGSL / `#[repr(C)]` struct byte sizes shared with `crates/mo2d-gpu/src/gpu_v9.rs`. */
export const GPU_STRUCT_BYTE_SIZES = Object.freeze({
  uniforms: 80,
  svfHandle: 32,
  curveEdge: 128,
  faceHeader: 80,
  boundarySample: 32,
  sceneCmd: 32,
});

/** Deprecated v8.0 tokens forbidden in v9.x WGSL shaders (checked by M2 gate). */
export const DEPRECATED_V8_WGSL_TOKENS = Object.freeze([
  'se2_log',
  'se2_exp_apply',
  'TensorBuffer',
  'ZOrderDelta',
  'IS_SUPERPOSITION',
  'StrokeOp::Cut',
  'parent_loop',
]);

export interface PackedGpuFrameV9 {
  readonly uniforms: ArrayBuffer;
  readonly handles: Float32Array;
  readonly edges: Float32Array;
  readonly edgesRest: Float32Array;
  readonly faces: ArrayBuffer;
  readonly boundarySamples: Float32Array;
  readonly cmds: ArrayBuffer;
  readonly cmdItems: Uint32Array;
  readonly texPixels: Uint32Array;
  readonly handleCount: number;
  readonly edgeCount: number;
  readonly faceCount: number;
  readonly cmdCount: number;
  readonly texPixelCount: number;
  readonly tilesX: number;
  readonly tilesY: number;
  readonly edgeWords: number;
  readonly faceWords: number;
  readonly useGpuRk4Warp: boolean;
}

interface RawSceneCmd {
  payloadKind: number;
  itemOffset: number;
  itemCount: number;
  blendMode: number;
  clipFaceIdx: number;
  opacity: number;
}

function blendModeToU32(b: BlendMode): number {
  switch (b) {
    case 'normal':
      return 0;
    case 'multiply':
      return 1;
    case 'screen':
      return 2;
    case 'add':
      return 3;
  }
}

function flattenSceneCmds(
  node: SceneNode,
  parentClipIdx: number,
  edgeIndex: ReadonlyMap<EdgeId, number>,
  faceIndex: ReadonlyMap<FaceId, number>,
  cmds: RawSceneCmd[],
  cmdItems: number[],
): void {
  if (!node.visible || node.opacity === 0) return;
  const clipIdx =
    node.clipFace !== null ? (faceIndex.get(node.clipFace) ?? -1) : parentClipIdx;
  const blendMode = blendModeToU32(node.blend);

  if (node.payload.kind === 'edges' && node.payload.edgeIds.length > 0) {
    const offset = cmdItems.length;
    for (const eid of node.payload.edgeIds) {
      const ei = edgeIndex.get(eid);
      if (ei !== undefined) cmdItems.push(ei);
    }
    const count = cmdItems.length - offset;
    if (count > 0) {
      cmds.push({
        payloadKind: 1,
        itemOffset: offset,
        itemCount: count,
        blendMode,
        clipFaceIdx: clipIdx,
        opacity: node.opacity / 1000.0,
      });
    }
  } else if (node.payload.kind === 'faces' && node.payload.faceIds.length > 0) {
    const offset = cmdItems.length;
    for (const fid of node.payload.faceIds) {
      const fi = faceIndex.get(fid);
      if (fi !== undefined) cmdItems.push(fi);
    }
    const count = cmdItems.length - offset;
    if (count > 0) {
      cmds.push({
        payloadKind: 2,
        itemOffset: offset,
        itemCount: count,
        blendMode,
        clipFaceIdx: clipIdx,
        opacity: node.opacity / 1000.0,
      });
    }
  }

  for (const child of node.children) {
    flattenSceneCmds(child, clipIdx, edgeIndex, faceIndex, cmds, cmdItems);
  }
}

/** Pack a validated v9.1 `WorldStateV9` into exact 16-byte-aligned WebGPU storage buffers. */
export function packWorldForGpuV9(world: WorldStateV9, opts: RenderOptsV9): PackedGpuFrameV9 {
  validateWorldWellFormed(world);
  const { field } = evaluateWarpDag(world, opts);
  const evalC = evaluateComplex(world, opts);

  const handleCount = field.handles.length;
  const handles = new Float32Array(Math.max(1, handleCount) * 8);
  for (let i = 0; i < handleCount; i++) {
    const h = field.handles[i];
    const base = i * 8;
    handles[base + 0] = h.center[0];
    handles[base + 1] = h.center[1];
    handles[base + 2] = h.sigma;
    handles[base + 3] = h.omega;
    handles[base + 4] = h.trans[0];
    handles[base + 5] = h.trans[1];
    handles[base + 6] = h.weightScale;
    handles[base + 7] = 0;
  }

  const vRest = new Map<number, [number, number]>();
  for (const v of world.complex.vertices) {
    vRest.set(v.id, [v.x / SCALAR_UNIT, v.y / SCALAR_UNIT]);
  }

  const edgeCount = evalC.edges.length;
  const edges = new Float32Array(Math.max(1, edgeCount) * 32);
  const edgesRest = new Float32Array(Math.max(1, edgeCount) * 32);
  for (let i = 0; i < edgeCount; i++) {
    const e = evalC.edges[i];
    const rawE = world.complex.edges[i];
    const r0 = vRest.get(rawE.vStart) ?? [0, 0];
    const r1: [number, number] = [rawE.ctrlX / SCALAR_UNIT, rawE.ctrlY / SCALAR_UNIT];
    const r2 = vRest.get(rawE.vEnd) ?? [0, 0];
    const b = i * 32;

    edges[b + 0] = e.p0[0];
    edges[b + 1] = e.p0[1];
    edges[b + 2] = e.p1[0];
    edges[b + 3] = e.p1[1];
    edges[b + 4] = e.p2[0];
    edges[b + 5] = e.p2[1];
    edges[b + 6] = e.w;
    edges[b + 7] = e.rho0;
    edges[b + 8] = e.rho1;
    edges[b + 9] = e.rho2;
    edges[b + 10] = e.colorStart.softness;
    edges[b + 11] = e.colorEnd.softness;
    edges[b + 12] = e.colorStart.left[0];
    edges[b + 13] = e.colorStart.left[1];
    edges[b + 14] = e.colorStart.left[2];
    edges[b + 15] = e.colorStart.left[3];
    edges[b + 16] = e.colorStart.right[0];
    edges[b + 17] = e.colorStart.right[1];
    edges[b + 18] = e.colorStart.right[2];
    edges[b + 19] = e.colorStart.right[3];
    edges[b + 20] = e.colorEnd.left[0];
    edges[b + 21] = e.colorEnd.left[1];
    edges[b + 22] = e.colorEnd.left[2];
    edges[b + 23] = e.colorEnd.left[3];
    edges[b + 24] = e.colorEnd.right[0];
    edges[b + 25] = e.colorEnd.right[1];
    edges[b + 26] = e.colorEnd.right[2];
    edges[b + 27] = e.colorEnd.right[3];
    edges[b + 28] = e.bbox.minX;
    edges[b + 29] = e.bbox.minY;
    edges[b + 30] = e.bbox.maxX;
    edges[b + 31] = e.bbox.maxY;

    edgesRest.set(edges.subarray(b, b + 32), b);
    edgesRest[b + 0] = r0[0];
    edgesRest[b + 1] = r0[1];
    edgesRest[b + 2] = r1[0];
    edgesRest[b + 3] = r1[1];
    edgesRest[b + 4] = r2[0];
    edgesRest[b + 5] = r2[1];
    edgesRest[b + 28] = 0;
    edgesRest[b + 29] = 0;
    edgesRest[b + 30] = 0;
    edgesRest[b + 31] = 0;
  }

  const totalSamples = evalC.faces.reduce((acc, f) => acc + f.boundaryPts.length, 0);
  const boundarySamples = new Float32Array(Math.max(1, totalSamples) * 8);
  const faceCount = evalC.faces.length;
  const faces = new ArrayBuffer(Math.max(1, faceCount) * GPU_STRUCT_BYTE_SIZES.faceHeader);
  const facesView = new DataView(faces);

  const rawTexPixels: number[] = [];
  const packedTexMap = new Map<MatterId, readonly [number, number, number, number]>();

  let sampleCursor = 0;
  for (let fi = 0; fi < faceCount; fi++) {
    const f = evalC.faces[fi];
    const polyOffset = sampleCursor;
    for (let si = 0; si < f.boundaryPts.length; si++) {
      const sb = sampleCursor * 8;
      boundarySamples[sb + 0] = f.boundaryPts[si][0];
      boundarySamples[sb + 1] = f.boundaryPts[si][1];
      boundarySamples[sb + 2] = f.boundarySoftness[si];
      boundarySamples[sb + 3] = 0;
      boundarySamples[sb + 4] = f.boundaryColors[si][0];
      boundarySamples[sb + 5] = f.boundaryColors[si][1];
      boundarySamples[sb + 6] = f.boundaryColors[si][2];
      boundarySamples[sb + 7] = f.boundaryColors[si][3];
      sampleCursor += 1;
    }

    const fillKind = f.fill.kind === 'solid' ? 0 : f.fill.kind === 'diffusionHarmonic' ? 1 : 2;
    const solid = f.fill.kind === 'solid' ? f.fill.color : [0, 0, 0, 0];
    let texInfo: readonly [number, number, number, number] = [0, 0, 0, 0];
    if (f.fill.kind === 'matterTexture') {
      const mid = f.fill.matterId;
      const existing = packedTexMap.get(mid);
      if (existing) {
        texInfo = existing;
      } else {
        const tex = opts.textures.get(mid);
        if (tex && tex.width > 0 && tex.height > 0 && tex.rgba.length >= tex.width * tex.height * 4) {
          const offset = rawTexPixels.length;
          const pxCount = tex.width * tex.height;
          for (let pi = 0; pi < pxCount; pi++) {
            const bi = pi * 4;
            const packed =
              ((tex.rgba[bi] & 0xff) |
                ((tex.rgba[bi + 1] & 0xff) << 8) |
                ((tex.rgba[bi + 2] & 0xff) << 16) |
                ((tex.rgba[bi + 3] & 0xff) << 24)) >>>
              0;
            rawTexPixels.push(packed);
          }
          texInfo = [offset, tex.width, tex.height, 1];
          packedTexMap.set(mid, texInfo);
        }
      }
    }

    const byteOff = fi * GPU_STRUCT_BYTE_SIZES.faceHeader;
    facesView.setUint32(byteOff + 0, polyOffset, true);
    facesView.setUint32(byteOff + 4, f.boundaryPts.length, true);
    facesView.setUint32(byteOff + 8, fillKind, true);
    facesView.setUint32(byteOff + 12, 0, true);
    facesView.setFloat32(byteOff + 16, solid[0], true);
    facesView.setFloat32(byteOff + 20, solid[1], true);
    facesView.setFloat32(byteOff + 24, solid[2], true);
    facesView.setFloat32(byteOff + 28, solid[3], true);
    facesView.setFloat32(byteOff + 32, f.screenBBox.minX, true);
    facesView.setFloat32(byteOff + 36, f.screenBBox.minY, true);
    facesView.setFloat32(byteOff + 40, f.screenBBox.maxX, true);
    facesView.setFloat32(byteOff + 44, f.screenBBox.maxY, true);
    facesView.setFloat32(byteOff + 48, f.restBBox.minX, true);
    facesView.setFloat32(byteOff + 52, f.restBBox.minY, true);
    facesView.setFloat32(byteOff + 56, f.restBBox.maxX, true);
    facesView.setFloat32(byteOff + 60, f.restBBox.maxY, true);
    facesView.setUint32(byteOff + 64, texInfo[0], true);
    facesView.setUint32(byteOff + 68, texInfo[1], true);
    facesView.setUint32(byteOff + 72, texInfo[2], true);
    facesView.setUint32(byteOff + 76, texInfo[3], true);
  }

  const texPixelCount = rawTexPixels.length;
  const texPixels = new Uint32Array(Math.max(1, texPixelCount));
  for (let i = 0; i < texPixelCount; i++) texPixels[i] = rawTexPixels[i];

  const rawCmds: RawSceneCmd[] = [];
  const rawItems: number[] = [];
  flattenSceneCmds(world.scene, -1, evalC.edgeIndex, evalC.faceIndex, rawCmds, rawItems);

  const cmdCount = rawCmds.length;
  const cmds = new ArrayBuffer(Math.max(1, cmdCount) * GPU_STRUCT_BYTE_SIZES.sceneCmd);
  const cmdsView = new DataView(cmds);
  for (let ci = 0; ci < cmdCount; ci++) {
    const c = rawCmds[ci];
    const byteOff = ci * GPU_STRUCT_BYTE_SIZES.sceneCmd;
    cmdsView.setUint32(byteOff + 0, c.payloadKind, true);
    cmdsView.setUint32(byteOff + 4, c.itemOffset, true);
    cmdsView.setUint32(byteOff + 8, c.itemCount, true);
    cmdsView.setUint32(byteOff + 12, c.blendMode, true);
    cmdsView.setInt32(byteOff + 16, c.clipFaceIdx, true);
    cmdsView.setFloat32(byteOff + 20, c.opacity, true);
    cmdsView.setUint32(byteOff + 24, 0, true);
    cmdsView.setUint32(byteOff + 28, 0, true);
  }

  const cmdItems = new Uint32Array(Math.max(1, rawItems.length));
  for (let i = 0; i < rawItems.length; i++) cmdItems[i] = rawItems[i];

  const tilesX = Math.max(1, Math.ceil(opts.width / CULL_TILE_SIZE));
  const tilesY = Math.max(1, Math.ceil(opts.height / CULL_TILE_SIZE));
  const edgeWords = Math.max(1, Math.ceil(edgeCount / 32));
  const faceWords = Math.max(1, Math.ceil(faceCount / 32));
  const useGpuRk4Warp = handleCount <= MAX_DIRECT_SVF_HANDLES;

  const uniforms = new ArrayBuffer(GPU_STRUCT_BYTE_SIZES.uniforms);
  const uView = new DataView(uniforms);
  const bgA = Math.max(0, Math.min(1, opts.background[3]));
  uView.setFloat32(0, opts.width, true);
  uView.setFloat32(4, opts.height, true);
  uView.setFloat32(8, opts.originX, true);
  uView.setFloat32(12, opts.originY, true);
  uView.setFloat32(16, opts.pxPerUnit, true);
  uView.setFloat32(20, opts.rUnitPx, true);
  uView.setFloat32(24, opts.svfBackgroundWeight, true);
  uView.setFloat32(28, tilesX, true);
  uView.setFloat32(32, opts.background[0] * bgA, true);
  uView.setFloat32(36, opts.background[1] * bgA, true);
  uView.setFloat32(40, opts.background[2] * bgA, true);
  uView.setFloat32(44, bgA, true);
  uView.setUint32(48, handleCount, true);
  uView.setUint32(52, edgeCount, true);
  uView.setUint32(56, faceCount, true);
  uView.setUint32(60, cmdCount, true);
  uView.setUint32(64, tilesX, true);
  uView.setUint32(68, tilesY, true);
  uView.setUint32(72, edgeWords, true);
  uView.setUint32(76, faceWords, true);

  return {
    uniforms,
    handles,
    edges,
    edgesRest,
    faces,
    boundarySamples,
    cmds,
    cmdItems,
    texPixels,
    handleCount,
    edgeCount,
    faceCount,
    cmdCount,
    texPixelCount,
    tilesX,
    tilesY,
    edgeWords,
    faceWords,
    useGpuRk4Warp,
  };
}

// ---------------------------------------------------------------------------
// Deterministic f32 WGSL-Math Parity Simulator over Packed GPU Buffers
// ---------------------------------------------------------------------------

const f32 = Math.fround;
const clampF32 = (v: number, lo: number, hi: number): number =>
  f32(v < lo ? lo : v > hi ? hi : v);

function evalSvfVelocityF32(
  px: number,
  py: number,
  handles: Float32Array,
  handleCount: number,
  bgWeight: number,
): [number, number] {
  if (handleCount === 0) return [0, 0];
  let sumW = f32(Math.max(bgWeight, 0));
  let vx = 0;
  let vy = 0;
  for (let i = 0; i < handleCount; i++) {
    const b = i * 8;
    const dx = f32(px - handles[b + 0]);
    const dy = f32(py - handles[b + 1]);
    const sigma = f32(Math.max(handles[b + 2], 1e-4));
    const inv2s2 = f32(1.0 / f32(2.0 * sigma * sigma));
    const w = f32(Math.max(handles[b + 6], 0) * Math.exp(f32(-f32(dx * dx + dy * dy) * inv2s2)));
    const omega = handles[b + 3];
    const rvx = f32(f32(-omega * dy) + handles[b + 4]);
    const rvy = f32(f32(omega * dx) + handles[b + 5]);
    vx = f32(vx + f32(w * rvx));
    vy = f32(vy + f32(w * rvy));
    sumW = f32(sumW + w);
  }
  const denom = f32(sumW + 1e-12);
  return [f32(vx / denom), f32(vy / denom)];
}

function se2OdeFlowRk4F32(
  p0x: number,
  p0y: number,
  handles: Float32Array,
  handleCount: number,
  bgWeight: number,
  direction: number,
): [number, number] {
  if (handleCount === 0) return [f32(p0x), f32(p0y)];
  let px = f32(p0x);
  let py = f32(p0y);
  const h = f32(direction / 16.0);
  const hOver6 = f32(h / 6.0);
  const halfH = f32(0.5 * h);
  for (let step = 0; step < 16; step++) {
    const k1 = evalSvfVelocityF32(px, py, handles, handleCount, bgWeight);
    const k2 = evalSvfVelocityF32(
      f32(px + halfH * k1[0]),
      f32(py + halfH * k1[1]),
      handles,
      handleCount,
      bgWeight,
    );
    const k3 = evalSvfVelocityF32(
      f32(px + halfH * k2[0]),
      f32(py + halfH * k2[1]),
      handles,
      handleCount,
      bgWeight,
    );
    const k4 = evalSvfVelocityF32(
      f32(px + h * k3[0]),
      f32(py + h * k3[1]),
      handles,
      handleCount,
      bgWeight,
    );
    px = f32(px + hOver6 * f32(k1[0] + f32(2.0 * k2[0]) + f32(2.0 * k3[0]) + k4[0]));
    py = f32(py + hOver6 * f32(k1[1] + f32(2.0 * k2[1]) + f32(2.0 * k3[1]) + k4[1]));
  }
  return [px, py];
}

/** Exact `f32` simulator of `cs_warp_rk4`: warps rest-space edges and computes screen bboxes. */
export function simulateWarpRk4F32(frame: PackedGpuFrameV9): Float32Array {
  const uView = new DataView(frame.uniforms);
  const originX = uView.getFloat32(8, true);
  const originY = uView.getFloat32(12, true);
  const scale = uView.getFloat32(16, true);
  const rUnit = uView.getFloat32(20, true);
  const bgWeight = uView.getFloat32(24, true);

  const out = new Float32Array(frame.edgesRest);
  for (let idx = 0; idx < frame.edgeCount; idx++) {
    const b = idx * 32;
    const w0 = se2OdeFlowRk4F32(out[b + 0], out[b + 1], frame.handles, frame.handleCount, bgWeight, 1.0);
    const w1 = se2OdeFlowRk4F32(out[b + 2], out[b + 3], frame.handles, frame.handleCount, bgWeight, 1.0);
    const w2 = se2OdeFlowRk4F32(out[b + 4], out[b + 5], frame.handles, frame.handleCount, bgWeight, 1.0);
    const sp0x = f32(f32(w0[0] - originX) * scale);
    const sp0y = f32(f32(w0[1] - originY) * scale);
    const sp1x = f32(f32(w1[0] - originX) * scale);
    const sp1y = f32(f32(w1[1] - originY) * scale);
    const sp2x = f32(f32(w2[0] - originX) * scale);
    const sp2y = f32(f32(w2[1] - originY) * scale);

    const posW = out[b + 6];
    const r0 = out[b + 7];
    const r1 = out[b + 8];
    const r2 = out[b + 9];

    let minX = 1e30;
    let minY = 1e30;
    let maxX = -1e30;
    let maxY = -1e30;
    for (let s = 0; s <= CURVE_SUBDIV; s++) {
      const t = f32(s / 16.0);
      const om = f32(1.0 - t);
      const b0 = f32(om * om);
      const b1 = f32(2.0 * om * t * posW);
      const b2 = f32(t * t);
      const denom = f32(b0 + b1 + b2);
      const px = f32(f32(b0 * sp0x + b1 * sp1x + b2 * sp2x) / denom);
      const py = f32(f32(b0 * sp0y + b1 * sp1y + b2 * sp2y) / denom);
      const rho = f32(f32(b0 * r0 + b1 * r1 + b2 * r2) / denom);
      const pad = f32(clampF32(f32(rUnit * Math.exp(rho)), 0.5, 256.0) + 2.0);
      minX = Math.min(minX, f32(px - pad));
      minY = Math.min(minY, f32(py - pad));
      maxX = Math.max(maxX, f32(px + pad));
      maxY = Math.max(maxY, f32(py + pad));
    }

    out[b + 0] = sp0x;
    out[b + 1] = sp0y;
    out[b + 2] = sp1x;
    out[b + 3] = sp1y;
    out[b + 4] = sp2x;
    out[b + 5] = sp2y;
    out[b + 28] = f32(minX);
    out[b + 29] = f32(minY);
    out[b + 30] = f32(maxX);
    out[b + 31] = f32(maxY);
  }
  return out;
}

/** Exact simulator of `cs_tile_bin_16x16`: scalable multi-word 16×16 tile bitset (no 16-item cap). */
export function simulateTileBin16x16F32(
  frame: PackedGpuFrameV9,
  edgesBuf: Float32Array = frame.edges,
): Uint32Array {
  const tilesX = Math.max(1, frame.tilesX);
  const tilesY = Math.max(1, frame.tilesY);
  const edgeWords = Math.max(1, frame.edgeWords);
  const faceWords = Math.max(1, frame.faceWords);
  const stride = edgeWords + faceWords;
  const out = new Uint32Array(tilesX * tilesY * stride);
  const facesView = new DataView(frame.faces);

  for (let ty = 0; ty < tilesY; ty++) {
    const tileMinY = f32(ty * CULL_TILE_SIZE);
    const tileMaxY = f32(tileMinY + CULL_TILE_SIZE);
    for (let tx = 0; tx < tilesX; tx++) {
      const tileMinX = f32(tx * CULL_TILE_SIZE);
      const tileMaxX = f32(tileMinX + CULL_TILE_SIZE);
      const tileBase = (ty * tilesX + tx) * stride;

      for (let ew = 0; ew < edgeWords; ew++) {
        let mask = 0;
        const baseEi = ew * 32;
        for (let bit = 0; bit < 32; bit++) {
          const ei = baseEi + bit;
          if (ei >= frame.edgeCount) break;
          const b = ei * 32;
          const minX = edgesBuf[b + 28];
          const minY = edgesBuf[b + 29];
          const maxX = edgesBuf[b + 30];
          const maxY = edgesBuf[b + 31];
          if (
            minX <= maxX &&
            minY <= maxY &&
            maxX >= tileMinX &&
            minX <= tileMaxX &&
            maxY >= tileMinY &&
            minY <= tileMaxY
          ) {
            mask = (mask | (1 << bit)) >>> 0;
          }
        }
        out[tileBase + ew] = mask;
      }

      for (let fw = 0; fw < faceWords; fw++) {
        let mask = 0;
        const baseFi = fw * 32;
        for (let bit = 0; bit < 32; bit++) {
          const fi = baseFi + bit;
          if (fi >= frame.faceCount) break;
          const off = fi * GPU_STRUCT_BYTE_SIZES.faceHeader;
          const minX = facesView.getFloat32(off + 32, true);
          const minY = facesView.getFloat32(off + 36, true);
          const maxX = facesView.getFloat32(off + 40, true);
          const maxY = facesView.getFloat32(off + 44, true);
          if (
            minX <= maxX &&
            minY <= maxY &&
            maxX >= tileMinX &&
            minX <= tileMaxX &&
            maxY >= tileMinY &&
            minY <= tileMaxY
          ) {
            mask = (mask | (1 << bit)) >>> 0;
          }
        }
        out[tileBase + edgeWords + fw] = mask;
      }
    }
  }
  return out;
}

function premulF32(c0: number, c1: number, c2: number, c3: number): [number, number, number, number] {
  const a = clampF32(c3, 0, 1);
  return [
    f32(clampF32(c0, 0, 1) * a),
    f32(clampF32(c1, 0, 1) * a),
    f32(clampF32(c2, 0, 1) * a),
    a,
  ];
}

function unpackRgba8F32(p: number): [number, number, number, number] {
  return [
    f32((p & 255) / 255.0),
    f32(((p >>> 8) & 255) / 255.0),
    f32(((p >>> 16) & 255) / 255.0),
    f32(((p >>> 24) & 255) / 255.0),
  ];
}

function blendPremulF32(
  src: readonly [number, number, number, number],
  dst: readonly [number, number, number, number],
  alpha: number,
  mode: number,
): [number, number, number, number] {
  const a = clampF32(alpha, 0, 1);
  if (a <= 0 || (src[0] === 0 && src[1] === 0 && src[2] === 0 && src[3] === 0)) {
    return [dst[0], dst[1], dst[2], dst[3]];
  }
  const sa = f32(src[3] * a);
  const da = dst[3];
  if (mode === 0) {
    const inv = f32(1 - sa);
    return [
      clampF32(f32(src[0] * a + dst[0] * inv), 0, 1),
      clampF32(f32(src[1] * a + dst[1] * inv), 0, 1),
      clampF32(f32(src[2] * a + dst[2] * inv), 0, 1),
      clampF32(f32(sa + da * inv), 0, 1),
    ];
  }
  if (mode === 1) {
    const invSa = f32(1 - sa);
    const invDa = f32(1 - da);
    return [
      clampF32(f32(f32(src[0] * dst[0]) * a + src[0] * a * invDa + dst[0] * invSa), 0, 1),
      clampF32(f32(f32(src[1] * dst[1]) * a + src[1] * a * invDa + dst[1] * invSa), 0, 1),
      clampF32(f32(f32(src[2] * dst[2]) * a + src[2] * a * invDa + dst[2] * invSa), 0, 1),
      clampF32(f32(sa + da * invSa), 0, 1),
    ];
  }
  if (mode === 2) {
    const oma = f32(1 - a);
    return [
      clampF32(f32(f32(src[0] + dst[0] - src[0] * dst[0]) * a + dst[0] * oma), 0, 1),
      clampF32(f32(f32(src[1] + dst[1] - src[1] * dst[1]) * a + dst[1] * oma), 0, 1),
      clampF32(f32(f32(src[2] + dst[2] - src[2] * dst[2]) * a + dst[2] * oma), 0, 1),
      clampF32(f32(f32(src[3] + da - src[3] * da) * a + da * oma), 0, 1),
    ];
  }
  return [
    clampF32(f32(src[0] * a + dst[0]), 0, 1),
    clampF32(f32(src[1] * a + dst[1]), 0, 1),
    clampF32(f32(src[2] * a + dst[2]), 0, 1),
    clampF32(f32(sa + da), 0, 1),
  ];
}

/**
 * Execute all 3 WGSL stages (`cs_warp_rk4` -> `cs_tile_bin_16x16` -> `fs_diffusion_composite`)
 * in exact `f32` arithmetic over binary packed `PackedGpuFrameV9` buffers, matching GPU precision.
 */
export function renderWorldGpuSimF32(world: WorldStateV9, opts: RenderOptsV9): ImageV9 {
  const frame = packWorldForGpuV9(world, opts);
  const uView = new DataView(frame.uniforms);
  const originX = uView.getFloat32(8, true);
  const originY = uView.getFloat32(12, true);
  const pxPerUnit = uView.getFloat32(16, true);
  const rUnit = uView.getFloat32(20, true);
  const svfBgWeight = uView.getFloat32(24, true);
  const bg: [number, number, number, number] = [
    uView.getFloat32(32, true),
    uView.getFloat32(36, true),
    uView.getFloat32(40, true),
    uView.getFloat32(44, true),
  ];

  // Stage 1: `cs_warp_rk4` on rest-space edges when handle count <= 16
  const edges = frame.useGpuRk4Warp ? simulateWarpRk4F32(frame) : frame.edges;
  // Stage 2A: `cs_tile_bin_16x16` scalable multi-word tile bitset
  const tileBitmasks = opts.enableTileCulling ? simulateTileBin16x16F32(frame, edges) : null;

  const tilesX = Math.max(1, frame.tilesX);
  const tilesY = Math.max(1, frame.tilesY);
  const edgeWords = Math.max(1, frame.edgeWords);
  const faceWords = Math.max(1, frame.faceWords);
  const tileStride = edgeWords + faceWords;

  const facesView = new DataView(frame.faces);
  const cmdsView = new DataView(frame.cmds);
  const bs = frame.boundarySamples;

  const tileHasEdge = (tileBase: number, ei: number): boolean => {
    if (!tileBitmasks) return true;
    const word = tileBitmasks[tileBase + (ei >>> 5)];
    return (word & (1 << (ei & 31))) !== 0;
  };

  const tileHasFace = (tileBase: number, fi: number): boolean => {
    if (!tileBitmasks) return true;
    const word = tileBitmasks[tileBase + edgeWords + (fi >>> 5)];
    return (word & (1 << (fi & 31))) !== 0;
  };

  const pointInFaceF32 = (px: number, py: number, offset: number, n: number): boolean => {
    if (n < 3) return false;
    let winding = 0;
    for (let i = 0; i < n; i++) {
      const ia = (offset + i) * 8;
      const ib = (offset + ((i + 1) % n)) * 8;
      const ax = bs[ia];
      const ay = bs[ia + 1];
      const bx = bs[ib];
      const by = bs[ib + 1];
      if (ay <= py) {
        if (by > py) {
          const cross = f32(f32(bx - ax) * f32(py - ay) - f32(px - ax) * f32(by - ay));
          if (cross > 0) winding += 1;
        }
      } else if (by <= py) {
        const cross = f32(f32(bx - ax) * f32(py - ay) - f32(px - ax) * f32(by - ay));
        if (cross <= 0) winding -= 1;
      }
    }
    return winding !== 0;
  };

  const readFace = (fi: number) => {
    const off = fi * GPU_STRUCT_BYTE_SIZES.faceHeader;
    return {
      polyOffset: facesView.getUint32(off + 0, true),
      polyLen: facesView.getUint32(off + 4, true),
      fillKind: facesView.getUint32(off + 8, true),
      solid: [
        facesView.getFloat32(off + 16, true),
        facesView.getFloat32(off + 20, true),
        facesView.getFloat32(off + 24, true),
        facesView.getFloat32(off + 28, true),
      ] as const,
      bbox: [
        facesView.getFloat32(off + 32, true),
        facesView.getFloat32(off + 36, true),
        facesView.getFloat32(off + 40, true),
        facesView.getFloat32(off + 44, true),
      ] as const,
      restBBox: [
        facesView.getFloat32(off + 48, true),
        facesView.getFloat32(off + 52, true),
        facesView.getFloat32(off + 56, true),
        facesView.getFloat32(off + 60, true),
      ] as const,
      texInfo: [
        facesView.getUint32(off + 64, true),
        facesView.getUint32(off + 68, true),
        facesView.getUint32(off + 72, true),
        facesView.getUint32(off + 76, true),
      ] as const,
    };
  };

  const evalMvcF32 = (px: number, py: number, polyOffset: number, n: number): [number, number, number, number] => {
    if (n === 0) return [0, 0, 0, 0];
    let wSum = 0;
    let a0 = 0;
    let a1 = 0;
    let a2 = 0;
    let a3 = 0;
    for (let i = 0; i < n; i++) {
      const iPrev = (polyOffset + ((i + n - 1) % n)) * 8;
      const iCurr = (polyOffset + i) * 8;
      const iNext = (polyOffset + ((i + 1) % n)) * 8;
      const dpx = f32(bs[iPrev] - px);
      const dpy = f32(bs[iPrev + 1] - py);
      const dcx = f32(bs[iCurr] - px);
      const dcy = f32(bs[iCurr + 1] - py);
      const dnx = f32(bs[iNext] - px);
      const dny = f32(bs[iNext + 1] - py);
      const rCurr = f32(Math.sqrt(f32(dcx * dcx + dcy * dcy)));
      if (rCurr < 1e-5) {
        return [bs[iCurr + 4], bs[iCurr + 5], bs[iCurr + 6], bs[iCurr + 7]];
      }
      const ang1 = f32(Math.atan2(f32(dpx * dcy - dpy * dcx), f32(dpx * dcx + dpy * dcy)));
      const ang2 = f32(Math.atan2(f32(dcx * dny - dcy * dnx), f32(dcx * dnx + dcy * dny)));
      const h1 = f32(Math.min(Math.abs(ang1) * 0.5, 1.55));
      const h2 = f32(Math.min(Math.abs(ang2) * 0.5, 1.55));
      const w = f32(f32(Math.tan(h1) + Math.tan(h2)) / rCurr);
      a0 = f32(a0 + w * bs[iCurr + 4]);
      a1 = f32(a1 + w * bs[iCurr + 5]);
      a2 = f32(a2 + w * bs[iCurr + 6]);
      a3 = f32(a3 + w * bs[iCurr + 7]);
      wSum = f32(wSum + w);
    }
    if (wSum <= 1e-12) {
      const i0 = polyOffset * 8;
      return [bs[i0 + 4], bs[i0 + 5], bs[i0 + 6], bs[i0 + 7]];
    }
    return [
      clampF32(f32(a0 / wSum), 0, 1),
      clampF32(f32(a1 / wSum), 0, 1),
      clampF32(f32(a2 / wSum), 0, 1),
      clampF32(f32(a3 / wSum), 0, 1),
    ];
  };

  const sampleMatterTextureF32 = (
    cx: number,
    cy: number,
    wf: ReturnType<typeof readFace>,
  ): [number, number, number, number] => {
    const [base, tw, th, hasTex] = wf.texInfo;
    if (hasTex === 0 || tw === 0 || th === 0) return [0, 0, 0, 0];
    const invScale = f32(Math.max(pxPerUnit, 1e-6));
    const wx = f32(f32(cx / invScale) + originX);
    const wy = f32(f32(cy / invScale) + originY);
    const restPt = se2OdeFlowRk4F32(wx, wy, frame.handles, frame.handleCount, svfBgWeight, -1.0);
    const spanX = f32(Math.max(f32(wf.restBBox[2] - wf.restBBox[0]), 1e-6));
    const spanY = f32(Math.max(f32(wf.restBBox[3] - wf.restBBox[1]), 1e-6));
    const uc = clampF32(f32(f32(restPt[0] - wf.restBBox[0]) / spanX), 0, 1);
    const vc = clampF32(f32(f32(restPt[1] - wf.restBBox[1]) / spanY), 0, 1);

    const fx = f32(uc * f32(tw - 1));
    const fy = f32(vc * f32(th - 1));
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const x1 = Math.min(x0 + 1, tw - 1);
    const y1 = Math.min(y0 + 1, th - 1);
    const tx = f32(fx - x0);
    const ty = f32(fy - y0);

    const c00 = unpackRgba8F32(frame.texPixels[base + y0 * tw + x0]);
    const c10 = unpackRgba8F32(frame.texPixels[base + y0 * tw + x1]);
    const c01 = unpackRgba8F32(frame.texPixels[base + y1 * tw + x0]);
    const c11 = unpackRgba8F32(frame.texPixels[base + y1 * tw + x1]);
    const out: [number, number, number, number] = [0, 0, 0, 0];
    for (let ch = 0; ch < 4; ch++) {
      const top = f32(c00[ch] + (c10[ch] - c00[ch]) * tx);
      const bot = f32(c01[ch] + (c11[ch] - c01[ch]) * tx);
      out[ch] = f32(top + (bot - top) * ty);
    }
    return premulF32(out[0], out[1], out[2], out[3]);
  };

  const evalEdgeStrokeF32 = (px: number, py: number, ei: number): [number, number, number, number] => {
    const b = ei * 32;
    if (px < edges[b + 28] || px > edges[b + 30] || py < edges[b + 29] || py > edges[b + 31]) {
      return [0, 0, 0, 0];
    }
    const p0x = edges[b + 0];
    const p0y = edges[b + 1];
    const p1x = edges[b + 2];
    const p1y = edges[b + 3];
    const p2x = edges[b + 4];
    const p2y = edges[b + 5];
    const w = edges[b + 6];
    const r0 = edges[b + 7];
    const r1 = edges[b + 8];
    const r2 = edges[b + 9];

    let bestD = 1e9;
    let bestU = 0;
    let bestV = 0;
    let prevX = p0x;
    let prevY = p0y;
    let prevR = clampF32(f32(rUnit * Math.exp(r0)), 0.5, 256.0);

    for (let i = 1; i <= CURVE_SUBDIV; i++) {
      const t = f32(i / 16.0);
      const om = f32(1.0 - t);
      const b0 = f32(om * om);
      const b1 = f32(2.0 * om * t * w);
      const b2 = f32(t * t);
      const denom = f32(b0 + b1 + b2);
      const curX = f32(f32(b0 * p0x + b1 * p1x + b2 * p2x) / denom);
      const curY = f32(f32(b0 * p0y + b1 * p1y + b2 * p2y) / denom);
      const rho = f32(f32(b0 * r0 + b1 * r1 + b2 * r2) / denom);
      const curR = clampF32(f32(rUnit * Math.exp(rho)), 0.5, 256.0);

      const bax = f32(curX - prevX);
      const bay = f32(curY - prevY);
      const pax = f32(px - prevX);
      const pay = f32(py - prevY);
      const lenSq = f32(bax * bax + bay * bay);
      const segLen = f32(Math.sqrt(lenSq));
      const h = lenSq > 1e-10 ? clampF32(f32(f32(pax * bax + pay * bay) / lenSq), 0, 1) : 0;
      const qx = f32(prevX + bax * h);
      const qy = f32(prevY + bay * h);
      const dvx = f32(px - qx);
      const dvy = f32(py - qy);
      const cDist = f32(Math.sqrt(f32(dvx * dvx + dvy * dvy)));
      const rInt = f32(prevR + (curR - prevR) * h);
      let dSeg = f32(cDist - rInt);
      if (segLen > 1e-5 && Math.abs(curR - prevR) >= segLen) {
        const da = f32(Math.sqrt(f32(pax * pax + pay * pay)) - prevR);
        const dbx = f32(px - curX);
        const dby = f32(py - curY);
        const db = f32(Math.sqrt(f32(dbx * dbx + dby * dby)) - curR);
        dSeg = Math.min(da, db);
      }
      if (dSeg < bestD) {
        bestD = dSeg;
        bestU = f32((i - 1 + h) / 16.0);
        const sgn = f32(bax * dvy - bay * dvx) >= 0 ? 1.0 : -1.0;
        bestV = f32(f32(sgn * cDist) / Math.max(rInt, 1e-5));
      }
      prevX = curX;
      prevY = curY;
      prevR = curR;
    }

    const cov = clampF32(f32(0.5 - bestD), 0, 1);
    if (cov <= 0) return [0, 0, 0, 0];
    const soft = Math.max(f32(edges[b + 10] + (edges[b + 11] - edges[b + 10]) * bestU), 0.5);
    const tSide = clampF32(f32(f32(bestV * 0.5) / Math.max(f32(soft / 4.0), 0.25) + 0.5), 0, 1);
    const col: [number, number, number, number] = [0, 0, 0, 0];
    for (let ch = 0; ch < 4; ch++) {
      const cLeft = f32(edges[b + 12 + ch] + (edges[b + 20 + ch] - edges[b + 12 + ch]) * bestU);
      const cRight = f32(edges[b + 16 + ch] + (edges[b + 24 + ch] - edges[b + 16 + ch]) * bestU);
      col[ch] = f32(cRight + (cLeft - cRight) * tSide);
    }
    const pm = premulF32(col[0], col[1], col[2], col[3]);
    return [f32(pm[0] * cov), f32(pm[1] * cov), f32(pm[2] * cov), f32(pm[3] * cov)];
  };

  const img = createImageV9(opts.width, opts.height);
  for (let y = 0; y < opts.height; y++) {
    const ty = Math.min(Math.floor(y / CULL_TILE_SIZE), tilesY - 1);
    for (let x = 0; x < opts.width; x++) {
      const tx = Math.min(Math.floor(x / CULL_TILE_SIZE), tilesX - 1);
      const tileBase = (ty * tilesX + tx) * tileStride;
      const cx = f32(x + 0.5);
      const cy = f32(y + 0.5);
      let dst: [number, number, number, number] = [bg[0], bg[1], bg[2], bg[3]];

      for (let ci = 0; ci < frame.cmdCount; ci++) {
        const cOff = ci * GPU_STRUCT_BYTE_SIZES.sceneCmd;
        const payloadKind = cmdsView.getUint32(cOff + 0, true);
        const itemOffset = cmdsView.getUint32(cOff + 4, true);
        const itemCount = cmdsView.getUint32(cOff + 8, true);
        const blendMode = cmdsView.getUint32(cOff + 12, true);
        const clipFaceIdx = cmdsView.getInt32(cOff + 16, true);
        const opacity = cmdsView.getFloat32(cOff + 20, true);

        let clipCov = 1.0;
        if (clipFaceIdx >= 0) {
          if (!tileHasFace(tileBase, clipFaceIdx)) {
            clipCov = 0;
          } else {
            const cf = readFace(clipFaceIdx);
            if (x + 1 < cf.bbox[0] || x > cf.bbox[2] || y + 1 < cf.bbox[1] || y > cf.bbox[3]) {
              clipCov = 0;
            } else {
              let hits = 0;
              for (let sy = 0; sy < AA_GRID; sy++) {
                const py = f32(y + (sy + 0.5) / 4.0);
                for (let sx = 0; sx < AA_GRID; sx++) {
                  const px = f32(x + (sx + 0.5) / 4.0);
                  if (pointInFaceF32(px, py, cf.polyOffset, cf.polyLen)) hits += 1;
                }
              }
              clipCov = f32(hits / 16.0);
            }
          }
        }
        const effAlpha = f32(opacity * clipCov);
        if (effAlpha <= 0) continue;

        let src: [number, number, number, number] = [0, 0, 0, 0];
        if (payloadKind === 2) {
          let anyCandidate = false;
          for (let k = 0; k < itemCount; k++) {
            const fi = frame.cmdItems[itemOffset + k];
            if (!tileHasFace(tileBase, fi)) continue;
            const f = readFace(fi);
            if (x + 1 >= f.bbox[0] && x <= f.bbox[2] && y + 1 >= f.bbox[1] && y <= f.bbox[3]) {
              anyCandidate = true;
              break;
            }
          }
          if (anyCandidate) {
            let acc0 = 0;
            let acc1 = 0;
            let acc2 = 0;
            let acc3 = 0;
            for (let sy = 0; sy < AA_GRID; sy++) {
              const py = f32(y + (sy + 0.5) / 4.0);
              for (let sx = 0; sx < AA_GRID; sx++) {
                const px = f32(x + (sx + 0.5) / 4.0);
                let winner = -1;
                for (let k = 0; k < itemCount; k++) {
                  const fi = frame.cmdItems[itemOffset + k];
                  if (!tileHasFace(tileBase, fi)) continue;
                  const f = readFace(fi);
                  if (px >= f.bbox[0] && px <= f.bbox[2] && py >= f.bbox[1] && py <= f.bbox[3]) {
                    if (pointInFaceF32(px, py, f.polyOffset, f.polyLen)) {
                      winner = fi;
                    }
                  }
                }
                if (winner >= 0) {
                  const wf = readFace(winner);
                  const pm =
                    wf.fillKind === 0
                      ? premulF32(wf.solid[0], wf.solid[1], wf.solid[2], wf.solid[3])
                      : wf.fillKind === 1
                        ? (() => {
                            const c = evalMvcF32(cx, cy, wf.polyOffset, wf.polyLen);
                            return premulF32(c[0], c[1], c[2], c[3]);
                          })()
                        : sampleMatterTextureF32(cx, cy, wf);
                  acc0 = f32(acc0 + pm[0]);
                  acc1 = f32(acc1 + pm[1]);
                  acc2 = f32(acc2 + pm[2]);
                  acc3 = f32(acc3 + pm[3]);
                }
              }
            }
            src = [f32(acc0 / 16.0), f32(acc1 / 16.0), f32(acc2 / 16.0), f32(acc3 / 16.0)];
          }
        } else if (payloadKind === 1) {
          for (let k = 0; k < itemCount; k++) {
            const ei = frame.cmdItems[itemOffset + k];
            if (!tileHasEdge(tileBase, ei)) continue;
            const scol = evalEdgeStrokeF32(cx, cy, ei);
            src = blendPremulF32(scol, src, 1.0, 0);
          }
        }
        dst = blendPremulF32(src, dst, effAlpha, blendMode);
      }
      setPixelV9(img, x, y, [
        linearToU8(dst[0]),
        linearToU8(dst[1]),
        linearToU8(dst[2]),
        linearToU8(dst[3]),
      ]);
    }
  }
  return img;
}
