// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * Browser & Node.js WebAssembly bridge for the authoritative Rust `mo2d-wasm` core.
 *
 * 100% browser-safe (zero `node:*` imports, zero external packages). Uses standard
 * `WebAssembly.instantiate` / `WebAssembly.instantiateStreaming` over the zero-dependency
 * C-ABI linear-memory exports built from `crates/mo2d-wasm`.
 */

import type { Capability } from './cocreate_caps.ts';
import type { EdgeId } from './curve_complex.ts';
import type { LoadedV9Package, UnknownFields } from './format_v9.ts';
import type { ImageV9, RenderOptsV9, SvfField, Vec2 } from './render_v9.ts';
import type {
  MultiSplitRequest,
  SceneDigestV9,
  WorldOp,
  WorldStateV9,
  WorldStepResult,
} from './world_machine.ts';
import type { CollapseMode, FrameSelectorEntry } from './matter_lens.ts';
import {
  opToWireJson,
  stepResultFromWireJson,
  worldFromWireJson,
  worldToWireJson,
} from './wire_v9.ts';

function canonicalJsonCompact(val: unknown): string {
  if (val === null || typeof val !== 'object') {
    return JSON.stringify(val);
  }
  if (Array.isArray(val)) {
    return '[' + val.map((v) => canonicalJsonCompact(v)).join(',') + ']';
  }
  const obj = val as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return '{' + keys.map((k) => `${JSON.stringify(k)}:${canonicalJsonCompact(obj[k])}`).join(',') + '}';
}

interface SavedFrameSelectorExtras {
  readonly entries?: readonly FrameSelectorEntry[];
  readonly collapseMode?: CollapseMode;
}

function collectFrameSelectorExtras(
  world: WorldStateV9,
): Map<number, SavedFrameSelectorExtras> {
  const map = new Map<number, SavedFrameSelectorExtras>();
  for (const m of world.matters) {
    if (m.kind === 'frameSelector' && ((m.entries && m.entries.length > 0) || m.collapseMode !== undefined)) {
      map.set(m.id, {
        ...(m.entries && m.entries.length > 0 ? { entries: m.entries } : {}),
        ...(m.collapseMode !== undefined ? { collapseMode: m.collapseMode } : {}),
      });
    }
  }
  return map;
}

function preserveFrameSelectorEntries(
  prevWorld: WorldStateV9,
  nextWorld: WorldStateV9,
): WorldStateV9 {
  const extrasById = collectFrameSelectorExtras(prevWorld);
  if (extrasById.size === 0) return nextWorld;
  let changed = false;
  const matters = nextWorld.matters.map((m) => {
    if (m.kind !== 'frameSelector') return m;
    const saved = extrasById.get(m.id);
    if (!saved) return m;
    const needEntries = (!m.entries || m.entries.length === 0) && saved.entries && saved.entries.length > 0;
    const needMode = m.collapseMode === undefined && saved.collapseMode !== undefined;
    if (!needEntries && !needMode) return m;
    changed = true;
    const synced = needEntries
      ? saved.entries!.map((e) =>
          e.timelineId === m.targetTimeline
            ? { ...e, frameTick: m.frameTick, weight: m.weight }
            : e,
        )
      : m.entries;
    return {
      ...m,
      ...(synced && synced.length > 0 ? { entries: synced } : {}),
      ...(needMode ? { collapseMode: saved.collapseMode } : {}),
    };
  });
  return changed ? { ...nextWorld, matters } : nextWorld;
}

function extractEntriesFromRawWorldJson(
  rawObj: Record<string, unknown>,
): Map<number, SavedFrameSelectorExtras> {
  const map = new Map<number, SavedFrameSelectorExtras>();
  const matters = rawObj.matters;
  if (!Array.isArray(matters)) return map;
  for (const item of matters) {
    if (!item || typeof item !== 'object') continue;
    const mo = item as Record<string, unknown>;
    if (mo.kind !== 'frameSelector' || typeof mo.id !== 'number') {
      continue;
    }
    const parsed: FrameSelectorEntry[] = [];
    if (Array.isArray(mo.entries)) {
      for (const ev of mo.entries) {
        if (!ev || typeof ev !== 'object') continue;
        const eo = ev as Record<string, unknown>;
        if (
          typeof eo.timelineId === 'number' &&
          typeof eo.frameTick === 'number' &&
          typeof eo.weight === 'number'
        ) {
          parsed.push({
            timelineId: eo.timelineId,
            frameTick: eo.frameTick,
            weight: eo.weight,
            ...(typeof eo.minTick === 'number' ? { minTick: eo.minTick } : {}),
            ...(typeof eo.maxTick === 'number' ? { maxTick: eo.maxTick } : {}),
          });
        }
      }
    }
    const cm = mo.collapseMode === 'additive' || mo.collapseMode === 'simplex' ? mo.collapseMode : undefined;
    if (parsed.length > 0 || cm !== undefined) {
      map.set(mo.id, {
        ...(parsed.length > 0 ? { entries: parsed } : {}),
        ...(cm !== undefined ? { collapseMode: cm } : {}),
      });
    }
  }
  return map;
}

function attachEntriesToWorld(
  world: WorldStateV9,
  extrasById: Map<number, SavedFrameSelectorExtras>,
): WorldStateV9 {
  if (extrasById.size === 0) return world;
  let changed = false;
  const matters = world.matters.map((m) => {
    if (m.kind !== 'frameSelector') return m;
    const saved = extrasById.get(m.id);
    if (!saved) return m;
    const needEntries = (!m.entries || m.entries.length === 0) && saved.entries && saved.entries.length > 0;
    const needMode = m.collapseMode === undefined && saved.collapseMode !== undefined;
    if (!needEntries && !needMode) return m;
    changed = true;
    return {
      ...m,
      ...(needEntries ? { entries: saved.entries } : {}),
      ...(needMode ? { collapseMode: saved.collapseMode } : {}),
    };
  });
  return changed ? { ...world, matters } : world;
}

function injectEntriesIntoCanonicalJson(canonicalJson: string, world: WorldStateV9): string {
  const extrasById = collectFrameSelectorExtras(world);
  if (extrasById.size === 0) return canonicalJson;
  const parsed = JSON.parse(canonicalJson) as Record<string, unknown>;
  const matters = parsed.matters;
  if (!Array.isArray(matters)) return canonicalJson;
  let patched = false;
  for (const item of matters) {
    if (!item || typeof item !== 'object') continue;
    const mo = item as Record<string, unknown>;
    if (mo.kind === 'frameSelector' && typeof mo.id === 'number') {
      const saved = extrasById.get(mo.id);
      if (saved) {
        if (!Array.isArray(mo.entries) && saved.entries && saved.entries.length > 0) {
          mo.entries = saved.entries.map((e) => ({
            timelineId: e.timelineId,
            frameTick: e.frameTick,
            weight: e.weight,
            ...(e.minTick !== undefined ? { minTick: e.minTick } : {}),
            ...(e.maxTick !== undefined ? { maxTick: e.maxTick } : {}),
          }));
          patched = true;
        }
        if (mo.collapseMode === undefined && saved.collapseMode !== undefined) {
          mo.collapseMode = saved.collapseMode;
          patched = true;
        }
      }
    }
  }
  return patched ? canonicalJsonCompact(parsed) : canonicalJson;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export interface Mo2dWasmExports extends WebAssembly.Exports {
  readonly memory: WebAssembly.Memory;
  mo2d_alloc(len: number): number;
  mo2d_dealloc(ptr: number, len: number): void;
  mo2d_result_ptr(): number;
  mo2d_result_len(): number;
  mo2d_version(): number;
  mo2d_world_validate(ptr: number, len: number): number;
  mo2d_world_canonical_json(ptr: number, len: number): number;
  mo2d_world_step(ptr: number, len: number): number;
  mo2d_world_run(ptr: number, len: number): number;
  mo2d_split_edge_multi_descending(ptr: number, len: number): number;
  mo2d_world_digest(ptr: number, len: number): number;
  mo2d_se2_ode_flow_rk4(ptr: number, len: number): number;
  mo2d_render_world_cpu(metaPtr: number, metaLen: number, texPtr: number, texLen: number): number;
  mo2d_pack_package(metaPtr: number, metaLen: number, blobsPtr: number, blobsLen: number): number;
  mo2d_unpack_package(pkgPtr: number, pkgLen: number): number;
}

export class Mo2dWasmKernel {
  private readonly exports: Mo2dWasmExports;

  constructor(instance: WebAssembly.Instance) {
    this.exports = instance.exports as Mo2dWasmExports;
  }

  private allocCopy(bytes: Uint8Array): { ptr: number; len: number } {
    const len = bytes.byteLength;
    if (len === 0) return { ptr: 0, len: 0 };
    const ptr = this.exports.mo2d_alloc(len);
    new Uint8Array(this.exports.memory.buffer, ptr, len).set(bytes);
    return { ptr, len };
  }

  private free(buf: { ptr: number; len: number }): void {
    if (buf.len > 0 && buf.ptr !== 0) {
      this.exports.mo2d_dealloc(buf.ptr, buf.len);
    }
  }

  private readResultBytes(): Uint8Array {
    const ptr = this.exports.mo2d_result_ptr();
    const len = this.exports.mo2d_result_len();
    if (len === 0) return new Uint8Array(0);
    return new Uint8Array(this.exports.memory.buffer, ptr, len).slice();
  }

  private readResultText(): string {
    return decoder.decode(this.readResultBytes());
  }

  private callBytesInBytesOut(
    input: Uint8Array,
    fn: (ptr: number, len: number) => number,
  ): Uint8Array {
    const buf = this.allocCopy(input);
    try {
      const rc = fn(buf.ptr, buf.len);
      const out = this.readResultBytes();
      if (rc !== 0) {
        throw new Error(decoder.decode(out) || `mo2d-wasm call failed (rc=${rc})`);
      }
      return out;
    } finally {
      this.free(buf);
    }
  }

  private callTwoInputsBytesOut(
    first: Uint8Array,
    second: Uint8Array,
    fn: (p1: number, l1: number, p2: number, l2: number) => number,
  ): Uint8Array {
    const b1 = this.allocCopy(first);
    const b2 = this.allocCopy(second);
    try {
      const rc = fn(b1.ptr, b1.len, b2.ptr, b2.len);
      const out = this.readResultBytes();
      if (rc !== 0) {
        throw new Error(decoder.decode(out) || `mo2d-wasm call failed (rc=${rc})`);
      }
      return out;
    } finally {
      this.free(b2);
      this.free(b1);
    }
  }

  private callJsonInJsonOut<T>(
    payload: unknown,
    fn: (ptr: number, len: number) => number,
  ): T {
    const bytes = encoder.encode(JSON.stringify(payload));
    const out = this.callBytesInBytesOut(bytes, fn);
    return JSON.parse(decoder.decode(out)) as T;
  }

  /** Authoritative WASM core version string (`"mo2d-wasm/0.9.1"`). */
  public version(): string {
    const rc = this.exports.mo2d_version();
    const text = this.readResultText();
    if (rc !== 0) throw new Error(text || 'mo2d_version failed');
    return text;
  }

  /** Validate all 4 axiom invariants (`WorldWellFormed`) inside Rust `mo2d-core`. */
  public validateWorldWellFormed(world: WorldStateV9): void {
    const req = {
      world: worldToWireJson(world),
      vertexTopoEpoch: world.vertexTopoEpoch,
      edgeTopoEpoch: world.edgeTopoEpoch,
    };
    this.callJsonInJsonOut(req, (p, l) => this.exports.mo2d_world_validate(p, l));
  }

  /** Emit byte-canonical `.mo2d/v9.0` UTF-8 JSON string via Rust `mo2d-core`. */
  public worldToJsonString(world: WorldStateV9, unknown: UnknownFields = []): string {
    const input = encoder.encode(JSON.stringify(worldToWireJson(world, unknown)));
    const out = this.callBytesInBytesOut(input, (p, l) =>
      this.exports.mo2d_world_canonical_json(p, l),
    );
    return injectEntriesIntoCanonicalJson(decoder.decode(out), world);
  }

  /** Parse & strictly validate canonical `.mo2d/v9.0` JSON text via Rust `mo2d-core`. */
  public worldFromJsonString(text: string): {
    readonly world: WorldStateV9;
    readonly unknown: UnknownFields;
  } {
    const input = encoder.encode(text);
    const canonicalBytes = this.callBytesInBytesOut(input, (p, l) =>
      this.exports.mo2d_world_canonical_json(p, l),
    );
    const parsed = JSON.parse(decoder.decode(canonicalBytes)) as Record<string, unknown>;
    const decoded = worldFromWireJson(parsed);
    if (text.includes('"entries"') || text.includes('"collapseMode"')) {
      const rawObj = JSON.parse(text) as Record<string, unknown>;
      const entriesById = extractEntriesFromRawWorldJson(rawObj);
      if (entriesById.size > 0) {
        return {
          world: attachEntriesToWorld(decoded.world, entriesById),
          unknown: decoded.unknown,
        };
      }
    }
    return decoded;
  }

  /** Execute a single `WorldOp` inside Rust `mo2d-core::world_machine::world_step`. */
  public worldStep(cap: Capability, world: WorldStateV9, op: WorldOp): WorldStepResult {
    const req = {
      cap,
      world: worldToWireJson(world),
      vertexTopoEpoch: world.vertexTopoEpoch,
      edgeTopoEpoch: world.edgeTopoEpoch,
      op: opToWireJson(op),
    };
    const out = this.callJsonInJsonOut<Record<string, unknown>>(req, (p, l) =>
      this.exports.mo2d_world_step(p, l),
    );
    const res = stepResultFromWireJson(out);
    return res.kind === 'ok'
      ? { kind: 'ok', world: preserveFrameSelectorEntries(world, res.world) }
      : res;
  }

  /** Execute a sequence of `WorldOp`s inside Rust `mo2d-core::world_machine::world_run`. */
  public worldRun(
    cap: Capability,
    world: WorldStateV9,
    ops: readonly WorldOp[],
  ): WorldStepResult {
    const req = {
      cap,
      world: worldToWireJson(world),
      vertexTopoEpoch: world.vertexTopoEpoch,
      edgeTopoEpoch: world.edgeTopoEpoch,
      ops: ops.map(opToWireJson),
    };
    const out = this.callJsonInJsonOut<Record<string, unknown>>(req, (p, l) =>
      this.exports.mo2d_world_run(p, l),
    );
    const res = stepResultFromWireJson(out);
    return res.kind === 'ok'
      ? { kind: 'ok', world: preserveFrameSelectorEntries(world, res.world) }
      : res;
  }

  /** Confluent descending multi-split inside Rust `mo2d-core`. */
  public splitEdgeMultiDescending(
    cap: Capability,
    world: WorldStateV9,
    edgeId: EdgeId,
    requests: readonly MultiSplitRequest[],
  ): WorldStepResult {
    const req = {
      cap,
      world: worldToWireJson(world),
      vertexTopoEpoch: world.vertexTopoEpoch,
      edgeTopoEpoch: world.edgeTopoEpoch,
      edgeId,
      requests: requests.map((r) => ({
        u: r.u,
        vMidId: r.vMidId,
        eLeftId: r.eLeftId,
        eRightId: r.eRightId,
      })),
    };
    const out = this.callJsonInJsonOut<Record<string, unknown>>(req, (p, l) =>
      this.exports.mo2d_split_edge_multi_descending(p, l),
    );
    const res = stepResultFromWireJson(out);
    return res.kind === 'ok'
      ? { kind: 'ok', world: preserveFrameSelectorEntries(world, res.world) }
      : res;
  }

  /** Compute RFC-004 compact `SceneDigestV9` via Rust `mo2d-core`. */
  public buildSceneDigest(world: WorldStateV9): SceneDigestV9 {
    const req = {
      world: worldToWireJson(world),
      vertexTopoEpoch: world.vertexTopoEpoch,
      edgeTopoEpoch: world.edgeTopoEpoch,
    };
    return this.callJsonInJsonOut<SceneDigestV9>(req, (p, l) =>
      this.exports.mo2d_world_digest(p, l),
    );
  }

  /** Evaluate 16-step RK4 `SE(2)` SVF ODE flow via Rust `mo2d-core`. */
  public se2OdeFlowRk4(
    p0: readonly [number, number],
    field: SvfField,
    direction = 1.0,
  ): Vec2 {
    const req = {
      p0: [p0[0], p0[1]],
      field: {
        handles: field.handles.map((h) => ({
          center: [h.center[0], h.center[1]],
          sigma: h.sigma,
          omega: h.omega,
          trans: [h.trans[0], h.trans[1]],
          weightScale: h.weightScale,
        })),
        backgroundWeight: field.backgroundWeight,
      },
      direction,
    };
    const out = this.callJsonInJsonOut<[number, number]>(req, (p, l) =>
      this.exports.mo2d_se2_ode_flow_rk4(p, l),
    );
    return [out[0], out[1]];
  }

  /** Render deterministic CPU oracle RGBA8 framebuffer directly via Rust `mo2d-core`. */
  public renderWorldCpu(world: WorldStateV9, opts: RenderOptsV9): ImageV9 {
    const texEntries: Array<{
      matterId: number;
      width: number;
      height: number;
      byteOffset: number;
      byteLength: number;
    }> = [];
    let totalTexBytes = 0;
    const sortedTex = [...opts.textures.entries()].sort((a, b) => a[0] - b[0]);
    for (const [matterId, tex] of sortedTex) {
      texEntries.push({
        matterId,
        width: tex.width,
        height: tex.height,
        byteOffset: totalTexBytes,
        byteLength: tex.rgba.byteLength,
      });
      totalTexBytes += tex.rgba.byteLength;
    }
    const flatTex = new Uint8Array(totalTexBytes);
    let offset = 0;
    for (const [, tex] of sortedTex) {
      flatTex.set(tex.rgba, offset);
      offset += tex.rgba.byteLength;
    }

    const meta = {
      world: worldToWireJson(world),
      opts: {
        width: opts.width,
        height: opts.height,
        originX: opts.originX,
        originY: opts.originY,
        pxPerUnit: opts.pxPerUnit,
        rUnitPx: opts.rUnitPx,
        background: [...opts.background],
        extraHandles: opts.extraHandles.map((h) => ({
          center: [h.center[0], h.center[1]],
          sigma: h.sigma,
          omega: h.omega,
          trans: [h.trans[0], h.trans[1]],
          weightScale: h.weightScale,
        })),
        svfBackgroundWeight: opts.svfBackgroundWeight,
        enableTileCulling: opts.enableTileCulling,
        textures: texEntries,
      },
    };
    const metaBytes = encoder.encode(JSON.stringify(meta));
    const px = this.callTwoInputsBytesOut(metaBytes, flatTex, (mp, ml, tp, tl) =>
      this.exports.mo2d_render_world_cpu(mp, ml, tp, tl),
    );
    return { width: opts.width, height: opts.height, px };
  }

  /** Pack single-file `.mo2d` package (`--BLOBS--`) via Rust `mo2d-core`. */
  public packPackageBytes(
    world: WorldStateV9,
    blobs: ReadonlyArray<readonly [string, Uint8Array]> = [],
    unknown: UnknownFields = [],
  ): Uint8Array {
    let totalBlobBytes = 0;
    const blobMeta = blobs.map(([name, data]) => {
      const entry = {
        name,
        byteOffset: totalBlobBytes,
        byteLength: data.byteLength,
      };
      totalBlobBytes += data.byteLength;
      return entry;
    });
    const flatBlobs = new Uint8Array(totalBlobBytes);
    let offset = 0;
    for (const [, data] of blobs) {
      flatBlobs.set(data, offset);
      offset += data.byteLength;
    }

    const metaBytes = encoder.encode(
      JSON.stringify({
        world: worldToWireJson(world, unknown),
        blobs: blobMeta,
      }),
    );
    return this.callTwoInputsBytesOut(metaBytes, flatBlobs, (mp, ml, bp, bl) =>
      this.exports.mo2d_pack_package(mp, ml, bp, bl),
    );
  }

  /** Unpack & strictly validate single-file `.mo2d` package via Rust `mo2d-core`. */
  public unpackPackageBytes(pkgBytes: Uint8Array): LoadedV9Package {
    const packed = this.callBytesInBytesOut(pkgBytes, (p, l) =>
      this.exports.mo2d_unpack_package(p, l),
    );
    if (packed.byteLength < 4) {
      throw new Error('mo2d-wasm: truncated unpack_package response');
    }
    const view = new DataView(packed.buffer, packed.byteOffset, packed.byteLength);
    const headerLen = view.getUint32(0, true);
    const headerJson = decoder.decode(packed.subarray(4, 4 + headerLen));
    const rawBlobs = packed.subarray(4 + headerLen);

    const parsed = JSON.parse(headerJson) as {
      world: Record<string, unknown>;
      blobs: Array<{ name: string; byteOffset: number; byteLength: number }>;
    };
    const { world, unknown } = worldFromWireJson(parsed.world);
    const blobs: Array<[string, Uint8Array]> = parsed.blobs.map((b) => [
      b.name,
      rawBlobs.slice(b.byteOffset, b.byteOffset + b.byteLength),
    ]);
    return { world, blobs, unknown };
  }
}

let activeKernel: Mo2dWasmKernel | null = null;
let pendingInit: Promise<Mo2dWasmKernel> | null = null;

/** Synchronously initialize `mo2d-wasm` from raw `.wasm` bytes (ideal for Node.js & tests). */
export function initMo2dWasmSync(bytes: BufferSource): Mo2dWasmKernel {
  const mod = new WebAssembly.Module(bytes);
  const inst = new WebAssembly.Instance(mod, {});
  activeKernel = new Mo2dWasmKernel(inst);
  return activeKernel;
}

/** Asynchronously initialize `mo2d-wasm` from raw bytes, URL/path string, or `Response`. */
export async function initMo2dWasm(
  source: BufferSource | string | URL | Response,
): Promise<Mo2dWasmKernel> {
  if (activeKernel) return activeKernel;
  if (pendingInit) return pendingInit;

  pendingInit = (async () => {
    let instance: WebAssembly.Instance;
    if (typeof source === 'string' || source instanceof URL) {
      const resp = await fetch(source);
      if (!resp.ok) {
        throw new Error(`Failed to fetch mo2d_wasm.wasm (${resp.status} ${resp.statusText})`);
      }
      if (typeof WebAssembly.instantiateStreaming === 'function') {
        try {
          const streamed = await WebAssembly.instantiateStreaming(resp.clone(), {});
          instance = streamed.instance;
        } catch {
          const buf = await resp.arrayBuffer();
          const instantiated = await WebAssembly.instantiate(buf, {});
          instance = instantiated.instance;
        }
      } else {
        const buf = await resp.arrayBuffer();
        const instantiated = await WebAssembly.instantiate(buf, {});
        instance = instantiated.instance;
      }
    } else if (typeof Response !== 'undefined' && source instanceof Response) {
      const buf = await source.arrayBuffer();
      const instantiated = await WebAssembly.instantiate(buf, {});
      instance = instantiated.instance;
    } else {
      const instantiated = await WebAssembly.instantiate(source as BufferSource, {});
      instance = 'instance' in instantiated ? instantiated.instance : instantiated;
    }
    activeKernel = new Mo2dWasmKernel(instance);
    return activeKernel;
  })();

  try {
    return await pendingInit;
  } finally {
    pendingInit = null;
  }
}

export function isMo2dWasmReady(): boolean {
  return activeKernel !== null;
}

export function getMo2dWasm(): Mo2dWasmKernel | null {
  return activeKernel;
}

export function requireMo2dWasm(): Mo2dWasmKernel {
  if (!activeKernel) {
    throw new Error(
      'mo2d-wasm core is not initialized; call initMo2dWasm() in Browser or loadMo2dWasmNodeSync() in Node.js',
    );
  }
  return activeKernel;
}

export function resetMo2dWasmForTest(): void {
  activeKernel = null;
  pendingInit = null;
}
