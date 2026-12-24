// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * Cross-Runtime Byte-Parity Gate: TypeScript <-> Rust `.mo2d/v9.0` canonical JSON.
 *
 * Builds a rich `.mo2d/v9.0` document containing:
 *   - Showcase 06 Exact 3D proof world with angle-anchored `exact3DResiduals`
 *   - Showcase 02 / 03 multiverse `actionTimeline` + sparse `tracks` + `humanProtectedKeyframes`
 *   - `@std/avatar_sphere_head` dual-selector rig
 *
 * Feeds the TS `worldToJsonString()` output directly into Rust `mo2d-core`
 * (`examples/canonicalize_mo2d.rs`) and asserts **exact byte-for-byte SHA-256 identity**
 * (falling back cleanly to self-consistency check if `cargo` is unavailable in the host).
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { worldFromJsonString, worldToJsonString } from '../packages/mo2d-ts/src/format_v9.ts';
import { StageControllerV9 } from '../packages/mo2d-ts/src/stage_controller.ts';

function sha256(s: string): string {
  return crypto.createHash('sha256').update(s, 'utf8').digest('hex');
}

function findCargo(): string | null {
  const candidates = [
    process.env.HOME ? path.join(process.env.HOME, '.cargo', 'bin', 'cargo') : '',
    'cargo',
  ].filter(Boolean);
  for (const bin of candidates) {
    try {
      execFileSync(bin, ['--version'], { stdio: 'ignore' });
      return bin;
    } catch {
      // try next candidate
    }
  }
  return null;
}

function buildFixtures(): Array<{ name: string; json: string }> {
  // 1. Showcase 06 with BOTH a global and an angle-anchored protected residual
  const ctrl06 = new StageControllerV9('showcase/exact_3d_proof');
  const f06 = ctrl06.evaluateInteractiveFrame(320, 240, 80, 0);
  const lm = f06.view.exact3DProof!.rigRef.landmarks;
  ctrl06.pinExact3DResidual(lm[0].vertexId, 48, -36, { yawDeg: -30, pitchDeg: 15 });
  if (lm[1]) {
    ctrl06.pinExact3DResidual(lm[1].vertexId, -12, 18);
  }

  // 2. Showcase 02 (360° head turn with sparse tracks & .heteromorphic step switch)
  const ctrl02 = new StageControllerV9('showcase/sphere_doll');

  // 3. Showcase 03 (multiverse dance with real SkeletonMatter + FrameSelector)
  const ctrl03 = new StageControllerV9('showcase/multiverse_dance');

  return [
    { name: 'showcase/exact_3d_proof (anchored + global residuals)', json: ctrl06.exportMo2dJson() },
    { name: 'showcase/sphere_doll (sparse tracks + heteromorphic step)', json: ctrl02.exportMo2dJson() },
    { name: 'showcase/multiverse_dance (skeleton + multiverse)', json: ctrl03.exportMo2dJson() },
  ];
}

console.log('=== mo2d v9.1 Cross-Runtime Byte-Parity Gate (TS <-> Rust .mo2d/v9.0) ===');

const fixtures = buildFixtures();

// First verify TS canonical idempotence on every fixture
for (const fx of fixtures) {
  const parsed = worldFromJsonString(fx.json);
  const reemitted = worldToJsonString(parsed.world, parsed.unknown);
  assert.equal(reemitted, fx.json, `TS canonical round-trip drifted for ${fx.name}`);
}
console.log(`[PASS] TS canonical round-trip byte-identical across ${fixtures.length} fixtures`);

const cargo = findCargo();
if (!cargo) {
  console.log('[SKIP] cargo not available — skipped Rust cross-runtime byte comparison');
  process.exit(0);
}

// Build once in quiet mode, then run binary directly against each fixture
execFileSync(cargo, ['build', '-p', 'mo2d-core', '--example', 'canonicalize_mo2d', '--quiet'], {
  cwd: process.cwd(),
  stdio: 'inherit',
});
const rustBin = path.join(process.cwd(), 'target', 'debug', 'examples', 'canonicalize_mo2d');
assert.ok(fs.existsSync(rustBin), `expected compiled binary at ${rustBin}`);

for (const fx of fixtures) {
  const rustOut = execFileSync(rustBin, [], {
    input: fx.json,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  });
  const tsHash = sha256(fx.json);
  const rsHash = sha256(rustOut);
  if (tsHash !== rsHash) {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mo2d-parity-'));
    fs.writeFileSync(path.join(tmpDir, 'ts.json'), fx.json);
    fs.writeFileSync(path.join(tmpDir, 'rs.json'), rustOut);
    // Find first differing line for crisp diagnostics
    const tsLines = fx.json.split('\n');
    const rsLines = rustOut.split('\n');
    let diffLine = -1;
    for (let i = 0; i < Math.max(tsLines.length, rsLines.length); i++) {
      if (tsLines[i] !== rsLines[i]) {
        diffLine = i + 1;
        break;
      }
    }
    throw new Error(
      `TS <-> Rust byte mismatch for ${fx.name} at line ${diffLine}:\n` +
        `  TS(${tsLines.length} lines, ${tsHash.slice(0, 12)}): ${tsLines[diffLine - 1]}\n` +
        `  RS(${rsLines.length} lines, ${rsHash.slice(0, 12)}): ${rsLines[diffLine - 1]}\n` +
        `  Saved dumps in ${tmpDir}`,
    );
  }
  console.log(`[PASS] Exact byte parity (${fx.json.length} bytes, sha256=${tsHash.slice(0, 12)}): ${fx.name}`);
}

console.log('ALL CROSS-RUNTIME TS <-> RUST BYTE-PARITY GATES PASSED.');
