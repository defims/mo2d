// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * Syncs single-source WGSL shaders from `shaders/*.wgsl` into browser/Node-compatible
 * TypeScript string exports in `packages/mo2d-ts/src/wgsl_v9_shaders.ts`.
 *
 * Pass `--check` to verify 100% byte identity without writing.
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const COMPUTE_PATH = path.join(ROOT, 'shaders', 'v9_warp_tile_compute.wgsl');
const FRAGMENT_PATH = path.join(ROOT, 'shaders', 'v9_diffusion_fragment.wgsl');
const OUT_PATH = path.join(ROOT, 'packages', 'mo2d-ts', 'src', 'wgsl_v9_shaders.ts');

function readNormalized(filePath) {
  return fs.readFileSync(filePath, 'utf8').replace(/\r\n/g, '\n');
}

const computeWgsl = readNormalized(COMPUTE_PATH);
const fragmentWgsl = readNormalized(FRAGMENT_PATH);

const generated = `// SPDX-License-Identifier: MIT OR Apache-2.0
// @generated verbatim from shaders/v9_warp_tile_compute.wgsl and shaders/v9_diffusion_fragment.wgsl
// via \`node scripts/sync_wgsl.mjs\` — DO NOT EDIT DIRECTLY.

export const V9_WARP_TILE_COMPUTE_WGSL: string = ${JSON.stringify(computeWgsl)};

export const V9_DIFFUSION_FRAGMENT_WGSL: string = ${JSON.stringify(fragmentWgsl)};
`;

if (process.argv.includes('--check')) {
  if (!fs.existsSync(OUT_PATH)) {
    console.error(`[FAIL] Missing generated WGSL module: ${path.relative(ROOT, OUT_PATH)}`);
    process.exit(1);
  }
  const current = readNormalized(OUT_PATH);
  if (current !== generated) {
    console.error(
      `[FAIL] ${path.relative(ROOT, OUT_PATH)} is out of sync with shaders/*.wgsl. Run \`node scripts/sync_wgsl.mjs\`.`,
    );
    process.exit(1);
  }
  console.log('[PASS] packages/mo2d-ts/src/wgsl_v9_shaders.ts matches shaders/*.wgsl verbatim.');
} else {
  fs.writeFileSync(OUT_PATH, generated, 'utf8');
  console.log(`[SYNC] Wrote ${path.relative(ROOT, OUT_PATH)} from shaders/*.wgsl.`);
}
