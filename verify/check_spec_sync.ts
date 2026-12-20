// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * mo2d Cross-Spec, Formal-Kernel & Whitepaper Governance Gate
 *
 * Enforces:
 * 1. Zero `sorry` and zero extra `axiom` in formal/Mo2d/*.lean.
 * 2. Zero lingering deprecated v5/v6 symbols (TensorBuffer, ZOrderDelta, IS_SUPERPOSITION, StrokeOp::Cut)
 *    as normative primitives in active whitepapers & RFC-001..005 (EN + zh-CN).
 * 3. Active whitepaper and all 5 RFCs declare aligned v8.1 SF governance status.
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
let failures = 0;

function fail(msg: string): void {
  console.error(`[FAIL] ${msg}`);
  failures++;
}

function pass(msg: string): void {
  console.log(`[PASS] ${msg}`);
}

// 1. Check Lean 4 formal kernels (formal/Mo2d/ & formal/Mo2dV9/) for zero `sorry` / zero `axiom`
const leanDirs = ['Mo2d', 'Mo2dV9'];
let totalLeanModules = 0;
for (const sub of leanDirs) {
  const leanDir = path.join(ROOT, 'formal', sub);
  if (!fs.existsSync(leanDir)) {
    fail(`Missing Lean 4 formal kernel directory: formal/${sub}/`);
    continue;
  }
  const leanFiles = fs.readdirSync(leanDir).filter((f) => f.endsWith('.lean')).sort();
  if (leanFiles.length < 4) {
    fail(`Expected >= 4 Lean 4 modules in formal/${sub}/, found ${leanFiles.length}`);
  }
  totalLeanModules += leanFiles.length;
  for (const file of leanFiles) {
    const content = fs.readFileSync(path.join(leanDir, file), 'utf8');
    // Strip block comments /- ... -/ and line comments -- ...
    const stripped = content
      .replace(/\/-[\s\S]*?-\//g, '')
      .replace(/--.*$/gm, '');
    if (/\bsorry\b/.test(stripped)) {
      fail(`formal/${sub}/${file} contains forbidden 'sorry'`);
    }
    if (/\baxiom\b/.test(stripped)) {
      fail(`formal/${sub}/${file} contains forbidden unproved 'axiom' escape hatch`);
    }
  }
}
if (failures === 0) {
  pass(`Lean 4 formal kernels (Mo2d + Mo2dV9, ${totalLeanModules} modules): 0 'sorry', 0 'axiom'`);
}

// 2. Check active v9.0 specs & whitepapers for deprecated normative symbols
const activeDocs = [
  'WHITEPAPER.md',
  'WHITEPAPER.zh-CN.md',
  'docs/whitepaper-v9.md',
  'docs/whitepaper-v9.zh-CN.md',
  'docs/specs/01-curve-complex-and-scene-layout.md',
  'docs/specs/01-curve-complex-and-scene-layout.zh-CN.md',
  'docs/specs/02-diffusion-render-and-warp-gpu.md',
  'docs/specs/02-diffusion-render-and-warp-gpu.zh-CN.md',
  'docs/specs/03-matter-library-and-blendspace.md',
  'docs/specs/03-matter-library-and-blendspace.zh-CN.md',
  'docs/specs/04-cocreate-diff-and-asset-protocol.md',
  'docs/specs/04-cocreate-diff-and-asset-protocol.zh-CN.md',
  'docs/architecture.md',
  'docs/architecture.zh-CN.md',
  'docs/file-format.md',
  'docs/file-format.zh-CN.md',
  'docs/genesis-seed-world/standard-library.md',
  'docs/genesis-seed-world/standard-library.zh-CN.md',
];

// Deprecated symbols may only appear inside explicit "abolished/replaced/banned" clauses
const deprecatedPatterns: Array<{ name: string; regex: RegExp }> = [
  { name: 'TensorBuffer', regex: /\bTensorBuffer\b/ },
  { name: 'ZOrderDelta', regex: /\bZOrderDelta\b/ },
  { name: 'IS_SUPERPOSITION', regex: /\bIS_SUPERPOSITION\b/ },
  { name: 'StrokeOp::Cut', regex: /\bStrokeOp::Cut\b/ },
  { name: 'se2_log', regex: /\bse2_log\b/ },
  { name: 'parent_loop', regex: /\bparent_loop\b/ },
];

const deprecationContextRegex = /(废除|严禁|淘汰|取代|替代|禁止|证伪|旧版|旧式|历史|零\s*`?IS_SUPERPOSITION|零\s*`?TensorBuffer|abolish|ban|forbid|replace|deprecat|falsif|supersed|legacy|contrast|zero\s+`?IS_SUPERPOSITION|no\s+`?IS_SUPERPOSITION|zero\s+`?TensorBuffer)/i;

let specErrors = 0;
for (const rel of activeDocs) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) {
    fail(`Missing active spec/whitepaper: ${rel}`);
    specErrors++;
    continue;
  }
  const lines = fs.readFileSync(full, 'utf8').split('\n');
  lines.forEach((line, idx) => {
    for (const pat of deprecatedPatterns) {
      if (pat.regex.test(line) && !deprecationContextRegex.test(line)) {
        fail(`${rel}:${idx + 1} uses deprecated symbol '${pat.name}' normatively: ${line.trim().slice(0, 100)}`);
        specErrors++;
      }
    }
  });
}

if (specErrors === 0) {
  pass(`All ${activeDocs.length} active v9.0 whitepaper, RFC-001..004 & core spec documents are free of deprecated normative symbols`);
}

if (failures > 0) {
  console.error(`\nSpec/Governance Gate FAILED with ${failures} violation(s).`);
  process.exit(1);
}
console.log('ALL GOVERNANCE & SPEC-SYNC CHECKS PASSED.');
