// SPDX-License-Identifier: MIT OR Apache-2.0
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const PUBLIC_DIR = path.join(__dirname, 'public');
const WEB_ENTRY_JS = path.join(PUBLIC_DIR, 'dist', 'studio-web', 'src', 'app.js');

const WEB_WASM_DEST = path.join(PUBLIC_DIR, 'dist', 'mo2d_wasm.wasm');
const NODE_WASM_SRC = path.join(REPO_ROOT, 'packages', 'mo2d-ts', 'wasm', 'mo2d_wasm.wasm');

function ensureWebBundleBuilt(): void {
  if (!fs.existsSync(WEB_ENTRY_JS)) {
    const tscBin = path.join(REPO_ROOT, 'node_modules', '.bin', 'tsc');
    if (fs.existsSync(tscBin)) {
      try {
        console.log('mo2d dev server: compiling web bundle (tsconfig.web.json)...');
        execFileSync(tscBin, ['-p', path.join(REPO_ROOT, 'tsconfig.web.json')], {
          cwd: REPO_ROOT,
          stdio: 'inherit',
        });
      } catch (err) {
        console.error('mo2d dev server: failed to build web bundle:', err);
      }
    }
  }
  if (!fs.existsSync(WEB_WASM_DEST) && fs.existsSync(NODE_WASM_SRC)) {
    fs.mkdirSync(path.dirname(WEB_WASM_DEST), { recursive: true });
    fs.copyFileSync(NODE_WASM_SRC, WEB_WASM_DEST);
  }
}
const DEMO_DIR = path.join(REPO_ROOT, 'crates', 'mo2d-legacy', 'demo');
const DEMO_CMD_DIR = path.join(DEMO_DIR, 'cmd');
const DEMO_ASSETS_DIR = path.join(DEMO_DIR, 'assets');
const FROZEN_PATH = path.join(DEMO_DIR, 'frozen.json');
const DOCS_DIR = path.join(REPO_ROOT, 'docs');

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.md': 'text/markdown; charset=utf-8',
};

function sendJson(res: http.ServerResponse, status: number, data: unknown): void {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function sendError(res: http.ServerResponse, status: number, message: string): void {
  sendJson(res, status, { ok: false, error: message });
}

function safeResolve(baseDir: string, relName: string): string | null {
  const clean = path.basename(relName);
  if (!clean || clean !== relName || clean.includes('..')) {
    return null;
  }
  const full = path.resolve(baseDir, clean);
  if (!full.startsWith(path.resolve(baseDir) + path.sep)) {
    return null;
  }
  return full;
}

function readFrozen(): Record<string, unknown> {
  try {
    return JSON.parse(fs.readFileSync(FROZEN_PATH, 'utf8')) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function listDemos(): Array<{ name: string; file: string; bytes: number }> {
  if (!fs.existsSync(DEMO_CMD_DIR)) return [];
  return fs
    .readdirSync(DEMO_CMD_DIR)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((file) => {
      const stat = fs.statSync(path.join(DEMO_CMD_DIR, file));
      return {
        name: file.replace(/\.json$/, ''),
        file,
        bytes: stat.size,
      };
    });
}

function listDocs(): Array<{ path: string; file: string; title: string; lang: string }> {
  if (!fs.existsSync(DOCS_DIR)) return [];
  const results: string[] = [];
  const walk = (dir: string, prefix: string): void => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        walk(path.join(dir, entry.name), rel);
      } else if (entry.isFile() && entry.name.endsWith('.md')) {
        results.push(rel);
      }
    }
  };
  walk(DOCS_DIR, '');
  return results.sort().map((file) => {
    let title = file;
    try {
      const head = fs.readFileSync(path.join(DOCS_DIR, file), 'utf8').slice(0, 600);
      const match = head.match(/^title:\s*"?(.+?)"?\s*$/m) || head.match(/^#\s+(.+)$/m);
      if (match?.[1]) title = match[1].trim();
    } catch {
      // ignore read error
    }
    const lang = file.endsWith('.zh-CN.md') ? 'zh-CN' : 'en';
    return { path: file, file, title, lang };
  });
}

function serveFile(res: http.ServerResponse, filePath: string, headOnly = false): void {
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(headOnly ? undefined : 'Not found');
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const data = fs.readFileSync(filePath);
  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': data.length,
    'Cache-Control': 'no-store',
  });
  res.end(headOnly ? undefined : data);
}

function safeResolveSubpath(baseDir: string, relPath: string): string | null {
  const normalized = path.posix.normalize('/' + relPath.replace(/\\/g, '/')).slice(1);
  if (!normalized || normalized.startsWith('..')) {
    return null;
  }
  const full = path.resolve(baseDir, normalized);
  if (!full.startsWith(path.resolve(baseDir) + path.sep)) {
    return null;
  }
  return full;
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;
  const isRead = req.method === 'GET' || req.method === 'HEAD';
  const headOnly = req.method === 'HEAD';

  if (isRead && pathname === '/api/health') {
    if (headOnly) {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end();
      return;
    }
    sendJson(res, 200, { ok: true, engine: 'mo2d-v9.1', port: PORT });
    return;
  }

  if (req.method === 'GET' && pathname === '/api/demos') {
    sendJson(res, 200, {
      demos: listDemos(),
      frozen: readFrozen(),
    });
    return;
  }

  if (req.method === 'GET' && pathname === '/api/demo') {
    const rawName = url.searchParams.get('name') || 'tentacle-ai';
    const file = rawName.endsWith('.json') ? rawName : `${rawName}.json`;
    const full = safeResolve(DEMO_CMD_DIR, file);
    if (!full || !fs.existsSync(full)) {
      sendError(res, 404, `Demo not found: ${rawName}`);
      return;
    }
    try {
      const stream = JSON.parse(fs.readFileSync(full, 'utf8'));
      sendJson(res, 200, { name: file.replace(/\.json$/, ''), stream });
    } catch (err) {
      sendError(res, 500, err instanceof Error ? err.message : 'Failed to parse demo');
    }
    return;
  }

  if (req.method === 'GET' && pathname === '/api/docs') {
    sendJson(res, 200, { docs: listDocs() });
    return;
  }

  if (req.method === 'GET' && pathname === '/api/doc') {
    const file = url.searchParams.get('path') || url.searchParams.get('name') || 'whitepaper-v9.md';
    const full = safeResolveSubpath(DOCS_DIR, file);
    if (!full || !full.endsWith('.md') || !fs.existsSync(full) || !fs.statSync(full).isFile()) {
      sendError(res, 404, `Doc not found: ${file}`);
      return;
    }
    const content = fs.readFileSync(full, 'utf8');
    sendJson(res, 200, { path: file, file, content });
    return;
  }

  if (isRead && pathname.startsWith('/assets/')) {
    const assetName = pathname.slice('/assets/'.length);
    const full = safeResolve(DEMO_ASSETS_DIR, assetName);
    if (!full) {
      res.writeHead(404);
      res.end(headOnly ? undefined : 'Not found');
      return;
    }
    serveFile(res, full, headOnly);
    return;
  }

  if (isRead && (pathname === '/' || pathname === '/index.html')) {
    serveFile(res, path.join(PUBLIC_DIR, 'index.html'), headOnly);
    return;
  }

  if (isRead) {
    const rel = pathname.replace(/^\/+/, '');
    const full = safeResolveSubpath(PUBLIC_DIR, rel);
    if (full) {
      serveFile(res, full, headOnly);
      return;
    }
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(headOnly ? undefined : 'Not found');
});

ensureWebBundleBuilt();

server.listen(PORT, HOST, () => {
  console.log(`mo2d dev server listening on http://${HOST}:${PORT}`);
});
