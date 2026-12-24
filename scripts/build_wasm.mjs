// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * Build zero-dependency `crates/mo2d-wasm` for `wasm32-unknown-unknown` and deploy
 * the compiled binary to both `packages/mo2d-ts/wasm/mo2d_wasm.wasm` (Node.js)
 * and `packages/studio-web/public/dist/mo2d_wasm.wasm` (Browser + GitHub Pages).
 */

import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_WASM = resolve(
  ROOT,
  'target/wasm32-unknown-unknown/release/mo2d_wasm.wasm',
);
const TARGETS = [
  resolve(ROOT, 'packages/mo2d-ts/wasm/mo2d_wasm.wasm'),
  resolve(ROOT, 'packages/studio-web/public/dist/mo2d_wasm.wasm'),
];

const env = {
  ...process.env,
  PATH: `/root/.cargo/bin:/root/.elan/bin:${process.env.PATH ?? ''}`,
};

const t0 = performance.now();
execFileSync(
  'cargo',
  ['build', '-p', 'mo2d-wasm', '--target', 'wasm32-unknown-unknown', '--release'],
  { cwd: ROOT, stdio: 'inherit', env },
);

for (const dest of TARGETS) {
  mkdirSync(dirname(dest), { recursive: true });
  copyFileSync(SOURCE_WASM, dest);
}

const bytes = statSync(SOURCE_WASM).size;
const elapsedSec = ((performance.now() - t0) / 1000).toFixed(2);
console.log(
  `[build:wasm] OK (${(bytes / 1024).toFixed(1)} KiB, ${elapsedSec}s) -> ${TARGETS.length} destinations`,
);
