// SPDX-License-Identifier: MIT OR Apache-2.0
// Builds the self-contained static GitHub Pages bundle into `dist-pages/`.
// Includes:
// - `packages/studio-web/public/index.html`, `CNAME`, and compiled `dist/`
// - Static mirror of all Markdown files under `docs/` plus `docs-index.json`
//   so the in-stage Docs tab works identically without a Node backend
// - `.nojekyll` to disable Jekyll processing on GitHub Pages
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

const PUBLIC_DIR = path.join(REPO_ROOT, 'packages', 'studio-web', 'public');
const DOCS_DIR = path.join(REPO_ROOT, 'docs');
const OUT_DIR = path.join(REPO_ROOT, 'dist-pages');
const OUT_DOCS_DIR = path.join(OUT_DIR, 'docs');
const CUSTOM_DOMAIN = 'mo2d.com';

function ensureCleanDir(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
}

function collectMarkdownDocs(baseDir) {
  if (!fs.existsSync(baseDir)) return [];
  const results = [];
  const walk = (dir, prefix) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        walk(path.join(dir, entry.name), rel);
      } else if (entry.isFile() && entry.name.endsWith('.md')) {
        results.push(rel);
      }
    }
  };
  walk(baseDir, '');
  return results.sort().map((file) => {
    let title = file;
    try {
      const head = fs.readFileSync(path.join(baseDir, file), 'utf8').slice(0, 600);
      const match = head.match(/^title:\s*"?(.+?)"?\s*$/m) || head.match(/^#\s+(.+)$/m);
      if (match && match[1]) title = match[1].trim();
    } catch {
      // keep filename fallback
    }
    const lang = file.endsWith('.zh-CN.md') ? 'zh-CN' : 'en';
    return { path: file, file, title, lang };
  });
}

function main() {
  const compiledEntry = path.join(PUBLIC_DIR, 'dist', 'studio-web', 'src', 'app.js');
  if (!fs.existsSync(compiledEntry)) {
    throw new Error(
      `Missing compiled web bundle at ${compiledEntry}. Run "npm run build" first.`,
    );
  }

  ensureCleanDir(OUT_DIR);

  // 1. Copy public static assets (index.html, CNAME, dist/**)
  fs.cpSync(PUBLIC_DIR, OUT_DIR, { recursive: true });

  // 2. Ensure CNAME and .nojekyll are present at Pages root
  fs.writeFileSync(path.join(OUT_DIR, 'CNAME'), `${CUSTOM_DOMAIN}\n`, 'utf8');
  fs.writeFileSync(path.join(OUT_DIR, '.nojekyll'), '', 'utf8');

  // 3. Mirror docs/**/*.md and generate static docs-index.json
  const docs = collectMarkdownDocs(DOCS_DIR);
  for (const doc of docs) {
    const src = path.join(DOCS_DIR, doc.path);
    const dst = path.join(OUT_DOCS_DIR, doc.path);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
  }
  fs.writeFileSync(
    path.join(OUT_DIR, 'docs-index.json'),
    `${JSON.stringify({ docs }, null, 2)}\n`,
    'utf8',
  );

  console.log(
    `Built GitHub Pages bundle in ${path.relative(REPO_ROOT, OUT_DIR)}/ ` +
      `(domain=${CUSTOM_DOMAIN}, docs=${docs.length})`,
  );
}

main();
