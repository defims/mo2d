// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * Node.js synchronous loader for `packages/mo2d-ts/wasm/mo2d_wasm.wasm`.
 *
 * Excluded from `tsconfig.web.json` (uses `node:fs` / `node:path`).
 * Browser callers should use `initMo2dWasm(url)` from `./wasm_core.ts`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getMo2dWasm, initMo2dWasmSync, type Mo2dWasmKernel } from './wasm_core.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DEFAULT_NODE_WASM_PATH = path.resolve(__dirname, '..', 'wasm', 'mo2d_wasm.wasm');

export function loadMo2dWasmNodeSync(wasmPath = DEFAULT_NODE_WASM_PATH): Mo2dWasmKernel {
  const existing = getMo2dWasm();
  if (existing) return existing;
  if (!fs.existsSync(wasmPath)) {
    throw new Error(
      `mo2d_wasm.wasm not found at ${wasmPath}. Run "npm run build:wasm" to compile crates/mo2d-wasm.`,
    );
  }
  const bytes = fs.readFileSync(wasmPath);
  return initMo2dWasmSync(bytes);
}
