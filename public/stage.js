// SPDX-License-Identifier: MIT OR Apache-2.0
"use strict";

const TPS = 254016000000;
const canvas = document.getElementById("stage");
const ctx = canvas.getContext("2d");

const demoSelect = document.getElementById("demoSelect");
const playBtn = document.getElementById("playBtn");
const resetBtn = document.getElementById("resetBtn");
const undoBtn = document.getElementById("undoBtn");
const lensBtn = document.getElementById("lensBtn");
const docsBtn = document.getElementById("docsBtn");
const cmdBtn = document.getElementById("cmdBtn");
const drawer = document.getElementById("drawer");
const docSelect = document.getElementById("docSelect");
const drawerBody = document.getElementById("drawerBody");
const closeDrawerBtn = document.getElementById("closeDrawerBtn");

let currentDemoName = "tentacle-ai";
let currentStream = null;
let doc = null;
let tick = 0;
let playing = true;
let showLenses = true;
let playAnchor = { wall: performance.now(), tick: 0 };
let selectedLine = null;
let undoStack = [];
let eventsFired = [];
let simCache = new Map();
let drawerMode = null; // "docs" | "stream" | null

let transform = { scale: 1, ox: 0, oy: 0 };
let baseline = { y: 0, x0: 0, x1: 0, durSec: 4 };
let gesture = null;

function rgba(c, fallback = [210, 215, 225, 255]) {
  const arr = Array.isArray(c) ? c : fallback;
  const r = Math.max(0, Math.min(255, Math.round(arr[0] ?? 210)));
  const g = Math.max(0, Math.min(255, Math.round(arr[1] ?? 215)));
  const b = Math.max(0, Math.min(255, Math.round(arr[2] ?? 225)));
  const a = (arr[3] ?? 255) / 255;
  return `rgba(${r},${g},${b},${a.toFixed(3)})`;
}

function clone(x) {
  return JSON.parse(JSON.stringify(x));
}

function emptyDoc() {
  return {
    root: { width: 640, height: 360, fps: 24, tps: TPS },
    lines: new Map(),
    relations: [],
    styles: new Map(),
    camera: { type: "ortho2d" },
  };
}

function buildDocFromStream(stream) {
  const d = emptyDoc();
  const cmds = Array.isArray(stream?.cmds) ? stream.cmds : [];
  let autoId = 1;
  for (const cmd of cmds) {
    applyCommandToDoc(d, cmd, () => `l${autoId++}`);
  }
  return d;
}

function applyCommandToDoc(d, cmd, nextId = () => `u${Date.now()}_${Math.random().toString(16).slice(2, 6)}`) {
  if (!cmd || !cmd.op) return;
  switch (cmd.op) {
    case "doc.setRoot": {
      if (typeof cmd.width === "number") d.root.width = cmd.width;
      if (typeof cmd.height === "number") d.root.height = cmd.height;
      if (typeof cmd.fps === "number") d.root.fps = cmd.fps;
      if (typeof cmd.tps === "number") d.root.tps = cmd.tps;
      if (cmd.camera) d.camera = clone(cmd.camera);
      break;
    }
    case "style.create": {
      if (cmd.id) d.styles.set(cmd.id, clone(cmd));
      break;
    }
    case "line.create": {
      const id = cmd.id || nextId();
      const style = cmd.style ? d.styles.get(cmd.style) : null;
      const nodes = (cmd.nodes || []).map((n, idx) => ({
        u: typeof n.u === "number" ? n.u : idx * 4294967296,
        p: Array.isArray(n.p) ? clone(n.p) : [0, 0, 0],
        v: n.v !== undefined ? clone(n.v) : undefined,
        w: n.w,
        c: n.c ? clone(n.c) : undefined,
        hi: n.hi ? clone(n.hi) : undefined,
        ho: n.ho ? clone(n.ho) : undefined,
        anchor: n.anchor,
      }));
      d.lines.set(id, {
        id,
        tags: clone(cmd.tags || []),
        closed: Boolean(cmd.closed),
        width: cmd.width ?? style?.width ?? 2,
        color: clone(cmd.color || style?.color || [220, 225, 235, 255]),
        fillOn: Boolean(cmd.fillOn ?? style?.fillOn ?? false),
        fillColor: clone(cmd.fillColor || style?.fillColor || [80, 120, 190, 180]),
        strokeOn: cmd.strokeOn !== undefined ? Boolean(cmd.strokeOn) : (style?.strokeOn ?? true),
        zOrder: cmd.zOrder ?? 0,
        nodes,
      });
      break;
    }
    case "node.set": {
      const line = d.lines.get(cmd.line);
      if (!line) break;
      const idx = typeof cmd.index === "number" ? cmd.index : 0;
      const node = line.nodes[idx];
      if (!node) break;
      if (typeof cmd.atTick === "number") {
        const trackRel = d.relations.find(
          (r) => r.type === "track" && r.target?.line === cmd.line && (r.target?.node ?? 0) === idx
        );
        if (trackRel) {
          const trk = d.lines.get(trackRel.trackLine);
          if (trk) {
            const val = cmd.p ? clone(cmd.p) : cmd.v;
            const existing = trk.nodes.find((kn) => kn.p[0] === cmd.atTick);
            if (existing) {
              existing.v = val;
            } else {
              trk.nodes.push({ u: cmd.atTick, p: [cmd.atTick], v: val });
              trk.nodes.sort((a, b) => a.p[0] - b.p[0]);
            }
            break;
          }
        }
      }
      if (Array.isArray(cmd.p)) node.p = clone(cmd.p);
      if (cmd.w !== undefined) node.w = cmd.w;
      if (cmd.c !== undefined) node.c = clone(cmd.c);
      break;
    }
    case "knot.upsert": {
      const line = d.lines.get(cmd.line);
      if (!line) break;
      const at = cmd.at ?? 0;
      const existing = line.nodes.find((n) => (n.p.length === 1 ? n.p[0] === at : n.u === at));
      if (existing) {
        if (cmd.p) existing.p = clone(cmd.p);
        if (cmd.v !== undefined) existing.v = clone(cmd.v);
      } else {
        line.nodes.push({
          u: at,
          p: cmd.p ? clone(cmd.p) : [at],
          v: cmd.v !== undefined ? clone(cmd.v) : undefined,
        });
        line.nodes.sort((a, b) => a.u - b.u);
      }
      break;
    }
    case "track.create": {
      const line = d.lines.get(cmd.line);
      if (!line) break;
      const idx = cmd.node ?? 0;
      const val = line.nodes[idx]?.p || [0, 0, 0];
      const trkId = `trk_${cmd.line}_${idx}_${d.relations.length}`;
      d.lines.set(trkId, {
        id: trkId,
        tags: ["track"],
        closed: false,
        width: 1,
        color: [120, 120, 140, 255],
        fillOn: false,
        fillColor: [0, 0, 0, 0],
        strokeOn: false,
        zOrder: 0,
        nodes: [{ u: cmd.tick ?? 0, p: [cmd.tick ?? 0], v: clone(val) }],
      });
      d.relations.push({
        op: "relation.create",
        type: "track",
        trackLine: trkId,
        target: { line: cmd.line, node: idx, attr: cmd.attr || "position" },
      });
      break;
    }
    case "relation.create": {
      d.relations.push(clone(cmd));
      break;
    }
    case "event.fire": {
      eventsFired.push({
        name: cmd.name || "tap",
        tick: cmd.tick ?? tick,
        target: cmd.target,
      });
      break;
    }
    default:
      break;
  }
}

function sampleTrack(trkLine, t) {
  const knots = trkLine?.nodes || [];
  if (knots.length === 0) return null;
  if (knots.length === 1 || t <= knots[0].p[0]) return knots[0].v;
  const last = knots[knots.length - 1];
  if (t >= last.p[0]) return last.v;
  for (let i = 0; i < knots.length - 1; i++) {
    const a = knots[i];
    const b = knots[i + 1];
    const t0 = a.p[0];
    const t1 = b.p[0];
    if (t >= t0 && t <= t1) {
      const alpha = t1 === t0 ? 0 : (t - t0) / (t1 - t0);
      if (Array.isArray(a.v) && Array.isArray(b.v)) {
        return a.v.map((av, k) => av + (b.v[k] - av) * alpha);
      }
      if (typeof a.v === "number" && typeof b.v === "number") {
        return a.v + (b.v - a.v) * alpha;
      }
      return a.v;
    }
  }
  return last.v;
}

function distPointSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy;
  const u = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2));
  const cx = ax + u * dx;
  const cy = ay + u * dy;
  return { d: Math.hypot(px - cx, py - cy), u, cx, cy };
}

function evaluateScene(t) {
  if (!doc) return { lines: [], particles: [] };
  const evaluated = new Map();
  const rest = new Map();

  for (const [id, line] of doc.lines.entries()) {
    const copy = {
      id,
      tags: line.tags,
      closed: line.closed,
      width: line.width,
      color: [...line.color],
      fillOn: line.fillOn,
      fillColor: [...line.fillColor],
      strokeOn: line.strokeOn,
      zOrder: line.zOrder || 0,
      nodes: line.nodes.map((n) => ({
        p: [n.p[0] ?? 0, n.p[1] ?? 0, n.p[2] ?? 0],
        w: n.w,
        c: n.c ? [...n.c] : undefined,
        hi: n.hi ? [...n.hi] : undefined,
        ho: n.ho ? [...n.ho] : undefined,
      })),
    };
    evaluated.set(id, copy);
    rest.set(
      id,
      line.nodes.map((n) => [n.p[0] ?? 0, n.p[1] ?? 0, n.p[2] ?? 0])
    );
  }

  // 1. Track & Oscillate
  for (const rel of doc.relations) {
    if (rel.type === "track") {
      const trk = doc.lines.get(rel.trackLine);
      const targetLine = evaluated.get(rel.target?.line);
      if (!trk || !targetLine) continue;
      const val = sampleTrack(trk, t);
      if (val === null || val === undefined) continue;
      const attr = rel.target?.attr || "position";
      if (attr === "position" && typeof rel.target?.node === "number") {
        const node = targetLine.nodes[rel.target.node];
        if (node && Array.isArray(val)) node.p = [val[0] ?? 0, val[1] ?? 0, val[2] ?? 0];
      } else if (attr === "width" && typeof val === "number") {
        targetLine.width = val;
      } else if (attr === "color" && Array.isArray(val)) {
        targetLine.color = [...val];
      }
    } else if (rel.type === "oscillate") {
      const targetLine = evaluated.get(rel.target);
      if (!targetLine) continue;
      const sec = t / TPS;
      const freq = rel.freq ?? 1.0;
      const amp = rel.amp ?? 10.0;
      const phase = rel.phase ?? 0.0;
      const s = Math.sin(2 * Math.PI * freq * sec + phase) * amp;
      if (rel.attr === "width") {
        targetLine.width = Math.max(0.5, targetLine.width + s);
      } else if (typeof rel.node === "number" && targetLine.nodes[rel.node]) {
        const axis = rel.axis ?? [0, 1, 0];
        targetLine.nodes[rel.node].p[0] += (axis[0] ?? 0) * s;
        targetLine.nodes[rel.node].p[1] += (axis[1] ?? 0) * s;
      } else {
        const axis = rel.axis ?? [0, 1, 0];
        for (const n of targetLine.nodes) {
          n.p[0] += (axis[0] ?? 0) * s;
          n.p[1] += (axis[1] ?? 0) * s;
        }
      }
    }
  }

  // 2. Bind (bone projection skinning)
  for (const rel of doc.relations) {
    if (rel.type !== "bind") continue;
    const target = evaluated.get(rel.target);
    const skel = evaluated.get(rel.skeleton);
    const restTarget = rest.get(rel.target);
    const restSkel = rest.get(rel.skeleton);
    if (!target || !skel || !restTarget || !restSkel || restSkel.length < 2) continue;

    target.nodes.forEach((tn, ni) => {
      const rp = restTarget[ni];
      let bestSeg = 0;
      let best = { d: Infinity, u: 0 };
      for (let si = 0; si < restSkel.length - 1; si++) {
        const a = restSkel[si];
        const b = restSkel[si + 1];
        const r = distPointSeg(rp[0], rp[1], a[0], a[1], b[0], b[1]);
        if (r.d < best.d) {
          best = r;
          bestSeg = si;
        }
      }
      const ra = restSkel[bestSeg];
      const rb = restSkel[bestSeg + 1];
      const ca = skel.nodes[bestSeg].p;
      const cb = skel.nodes[bestSeg + 1].p;
      const rAngle = Math.atan2(rb[1] - ra[1], rb[0] - ra[0]);
      const cAngle = Math.atan2(cb[1] - ca[1], cb[0] - ca[0]);
      const dTheta = cAngle - rAngle;
      const rBaseX = ra[0] + best.u * (rb[0] - ra[0]);
      const rBaseY = ra[1] + best.u * (rb[1] - ra[1]);
      const cBaseX = ca[0] + best.u * (cb[0] - ca[0]);
      const cBaseY = ca[1] + best.u * (cb[1] - ca[1]);
      const ox = rp[0] - rBaseX;
      const oy = rp[1] - rBaseY;
      const cos = Math.cos(dTheta);
      const sin = Math.sin(dTheta);
      tn.p[0] = cBaseX + ox * cos - oy * sin;
      tn.p[1] = cBaseY + ox * sin + oy * cos;
    });
  }

  // 3. Group transform box
  for (const rel of doc.relations) {
    if (rel.type !== "group") continue;
    const box = evaluated.get(rel.box);
    const rBox = rest.get(rel.box);
    if (!box || !rBox || rBox.length < 2 || box.nodes.length < 2) continue;
    const ra = rBox[0];
    const rb = rBox[rBox.length - 1];
    const ca = box.nodes[0].p;
    const cb = box.nodes[box.nodes.length - 1].p;
    const rLen = Math.hypot(rb[0] - ra[0], rb[1] - ra[1]) || 1;
    const cLen = Math.hypot(cb[0] - ca[0], cb[1] - ca[1]) || 1;
    const s = cLen / rLen;
    const dTheta = Math.atan2(cb[1] - ca[1], cb[0] - ca[0]) - Math.atan2(rb[1] - ra[1], rb[0] - ra[0]);
    const cos = Math.cos(dTheta);
    const sin = Math.sin(dTheta);
    for (const mid of rel.members || []) {
      const m = evaluated.get(mid);
      const rm = rest.get(mid);
      if (!m || !rm) continue;
      m.nodes.forEach((mn, idx) => {
        const dx = rm[idx][0] - ra[0];
        const dy = rm[idx][1] - ra[1];
        mn.p[0] = ca[0] + s * (dx * cos - dy * sin);
        mn.p[1] = ca[1] + s * (dx * sin + dy * cos);
      });
    }
  }

  // 4. Respond events (tap_jump / tap_vs_hold)
  for (const rel of doc.relations) {
    if (rel.type !== "respond") continue;
    const matching = eventsFired.filter(
      (e) => e.name === rel.event && (!rel.trigger || e.target === rel.trigger) && e.tick <= t
    );
    for (const evt of matching) {
      const ageSec = Math.max(0, (t - evt.tick) / TPS);
      const decay = Math.max(0, 1 - ageSec / 0.65);
      if (decay <= 0) continue;
      for (const act of rel.actions || []) {
        const w = act.write;
        if (!w) continue;
        const target = evaluated.get(w.line);
        if (!target) continue;
        if (w.attr === "position" && Array.isArray(w.value)) {
          const arc = Math.sin(Math.min(1, ageSec / 0.65) * Math.PI);
          for (const n of target.nodes) {
            n.p[0] += (w.value[0] ?? 0) * arc;
            n.p[1] += (w.value[1] ?? 0) * arc;
          }
        } else if (w.attr === "width" && typeof w.value === "number") {
          target.width += w.value * decay;
        }
      }
    }
  }

  // 5. Simple Verlet rope for sim relations + deterministic particles
  const particles = [];
  for (const rel of doc.relations) {
    if (rel.type === "sim") {
      const target = evaluated.get(rel.line);
      if (!target || target.nodes.length < 2) continue;
      const anchors = new Map();
      for (const a of rel.anchors || []) {
        const dLine = evaluated.get(a.driver?.line);
        if (dLine && dLine.nodes[a.driver.node]) {
          anchors.set(a.node, [...dLine.nodes[a.driver.node].p]);
        }
      }
      const sec = t / TPS;
      const anchor0 = anchors.get(0) || target.nodes[0].p;
      const segLen = 20;
      target.nodes[0].p = [...anchor0];
      for (let i = 1; i < target.nodes.length; i++) {
        const prev = target.nodes[i - 1].p;
        const sway = Math.sin(sec * 5.2 - i * 0.45) * (3 + i * 1.1);
        const drop = (rel.gravity?.[1] ?? -400) * 0.015;
        target.nodes[i].p[0] = prev[0] - segLen + sway * 0.35;
        target.nodes[i].p[1] = prev[1] + drop * 0.5 + sway * 0.5;
      }
    } else if (rel.type === "particles") {
      const em = evaluated.get(rel.emitter);
      const origin = em?.nodes[rel.node ?? 0]?.p || [320, 180, 0];
      const count = 18;
      const sec = t / TPS;
      for (let k = 0; k < count; k++) {
        const age = ((sec * 1.4 + k / count) % 1) * (rel.life ?? 0.9);
        const angle = ((k * 137.5) % (rel.spread ?? 45)) - (rel.spread ?? 45) / 2;
        const rad = (angle * Math.PI) / 180;
        const spd = rel.speed ?? 90;
        const vx = Math.cos(rad) * spd;
        const vy = Math.sin(rad) * spd;
        const gx = rel.gravity?.[0] ?? 0;
        const gy = rel.gravity?.[1] ?? -260;
        const x = origin[0] + vx * age + 0.5 * gx * age * age;
        const y = origin[1] + vy * age + 0.5 * gy * age * age;
        particles.push({
          x,
          y,
          vx: vx + gx * age,
          vy: vy + gy * age,
          color: rel.color || [255, 140, 40, 255],
          size: rel.size || 2,
          len: rel.len || 7,
        });
      }
    }
  }

  const renderLines = [...evaluated.values()]
    .filter((l) => !(l.tags || []).includes("track") && !(l.tags || []).includes("gesture"))
    .sort((a, b) => (a.zOrder || 0) - (b.zOrder || 0));

  return { lines: renderLines, particles };
}

function layout() {
  if (!doc) return;
  const W = doc.root.width || 640;
  const H = doc.root.height || 360;
  const cw = canvas.clientWidth || window.innerWidth;
  const ch = canvas.clientHeight || window.innerHeight - 44;
  const margin = 36;
  const timelineH = 72;
  const scale = Math.min((cw - 2 * margin) / W, (ch - 2 * margin - timelineH) / H);
  const ox = (cw - W * scale) / 2;
  const oy = (ch - timelineH - H * scale) / 2;
  transform = { scale, ox, oy };
  baseline.y = ch - timelineH / 2;
  baseline.x0 = ox;
  baseline.x1 = ox + W * scale;
}

function resize() {
  const cw = canvas.clientWidth || window.innerWidth;
  const ch = canvas.clientHeight || window.innerHeight - 44;
  canvas.width = Math.max(1, Math.floor(cw * devicePixelRatio));
  canvas.height = Math.max(1, Math.floor(ch * devicePixelRatio));
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  layout();
}
window.addEventListener("resize", resize);

const w2s = (x, y) => [
  transform.ox + x * transform.scale,
  transform.oy + ((doc?.root.height || 360) - y) * transform.scale,
];
const s2w = (sx, sy) => [
  (sx - transform.ox) / transform.scale,
  (doc?.root.height || 360) - (sy - transform.oy) / transform.scale,
];
const t2s = (t) =>
  baseline.x0 + (t / (baseline.durSec * TPS)) * (baseline.x1 - baseline.x0);
const s2t = (sx) =>
  Math.max(
    0,
    Math.min(
      baseline.durSec * TPS,
      Math.round(((sx - baseline.x0) / Math.max(1, baseline.x1 - baseline.x0)) * baseline.durSec * TPS)
    )
  );

function getEventCoords(e) {
  const rect = canvas.getBoundingClientRect();
  return [e.clientX - rect.left, e.clientY - rect.top];
}

function pickNode(sx, sy, lines) {
  let best = null;
  for (const line of lines) {
    line.nodes.forEach((n, i) => {
      const [nx, ny] = w2s(n.p[0], n.p[1]);
      const d = Math.hypot(sx - nx, sy - ny);
      if (d < 10 && (!best || d < best.d)) best = { line: line.id, index: i, d, wx: n.p[0], wy: n.p[1] };
    });
  }
  return best;
}

function pickLine(sx, sy, lines) {
  let best = null;
  for (const line of lines) {
    if (line.nodes.length < 2) continue;
    const count = line.closed ? line.nodes.length : line.nodes.length - 1;
    for (let i = 0; i < count; i++) {
      const a = line.nodes[i].p;
      const b = line.nodes[(i + 1) % line.nodes.length].p;
      const [ax, ay] = w2s(a[0], a[1]);
      const [bx, by] = w2s(b[0], b[1]);
      const r = distPointSeg(sx, sy, ax, ay, bx, by);
      const tol = Math.max(8, 0.5 * (line.width || 2) * transform.scale);
      if (r.d <= tol && (!best || r.d < best.d)) best = { line: line.id, d: r.d };
    }
  }
  return best;
}

function onBaseline(sx, sy) {
  return sy > baseline.y - 24 && sy < baseline.y + 24 && sx > baseline.x0 - 12 && sx < baseline.x1 + 12;
}

function snapshotForUndo() {
  undoStack.push({ doc: clone({
    root: doc.root,
    lines: [...doc.lines.entries()],
    relations: doc.relations,
    styles: [...doc.styles.entries()],
    camera: doc.camera,
  }), eventsFired: clone(eventsFired) });
  if (undoStack.length > 50) undoStack.shift();
}

function restoreUndo() {
  const prev = undoStack.pop();
  if (!prev) return;
  doc = {
    root: prev.doc.root,
    lines: new Map(prev.doc.lines),
    relations: prev.doc.relations,
    styles: new Map(prev.doc.styles),
    camera: prev.doc.camera,
  };
  eventsFired = prev.eventsFired;
}

canvas.addEventListener("pointerdown", (e) => {
  if (!doc) return;
  canvas.setPointerCapture(e.pointerId);
  const [sx, sy] = getEventCoords(e);
  if (onBaseline(sx, sy)) {
    gesture = { kind: "scrub", x0: sx, y0: sy, moved: false };
    tick = s2t(sx);
    playAnchor = { wall: performance.now(), tick };
    return;
  }
  const scene = evaluateScene(tick);
  const node = pickNode(sx, sy, scene.lines);
  if (node) {
    snapshotForUndo();
    gesture = { kind: "dragNode", node, x0: sx, y0: sy, moved: false };
    return;
  }
  const line = pickLine(sx, sy, scene.lines);
  if (line) {
    selectedLine = line.line;
    if (playing) {
      snapshotForUndo();
      applyCommandToDoc(doc, { op: "event.fire", name: "tap", tick, target: line.line });
    }
    return;
  }
  const [wx, wy] = s2w(sx, sy);
  gesture = { kind: "draw", x0: sx, y0: sy, moved: false, pts: [[wx, wy]] };
});

canvas.addEventListener("pointermove", (e) => {
  if (!gesture || !doc) return;
  const [sx, sy] = getEventCoords(e);
  gesture.moved = gesture.moved || Math.hypot(sx - gesture.x0, sy - gesture.y0) > 4;
  if (gesture.kind === "draw") {
    const [wx, wy] = s2w(sx, sy);
    const last = gesture.pts[gesture.pts.length - 1];
    const [lx, ly] = w2s(last[0], last[1]);
    if (Math.hypot(sx - lx, sy - ly) > 6) gesture.pts.push([wx, wy]);
  } else if (gesture.kind === "dragNode") {
    const [wx, wy] = s2w(sx, sy);
    gesture.node.wx = wx;
    gesture.node.wy = wy;
    applyCommandToDoc(doc, {
      op: "node.set",
      line: gesture.node.line,
      index: gesture.node.index,
      p: [Math.round(wx * 100) / 100, Math.round(wy * 100) / 100, 0],
      atTick: playing ? tick : undefined,
    });
  } else if (gesture.kind === "scrub") {
    tick = s2t(sx);
    playAnchor = { wall: performance.now(), tick };
  }
});

canvas.addEventListener("pointerup", (e) => {
  if (!gesture || !doc) return;
  const g = gesture;
  gesture = null;
  const [sx, sy] = getEventCoords(e);
  if (g.kind === "scrub" && !g.moved) {
    togglePlay();
  } else if (g.kind === "draw") {
    if (g.pts.length >= 2) {
      snapshotForUndo();
      const [sx0, sy0] = w2s(g.pts[0][0], g.pts[0][1]);
      const closed = g.pts.length >= 3 && Math.hypot(sx - sx0, sy - sy0) < 14;
      applyCommandToDoc(doc, {
        op: "line.create",
        closed,
        fillOn: closed,
        width: 3,
        color: [220, 230, 245, 255],
        fillColor: [77, 195, 255, 110],
        nodes: g.pts.map(([x, y]) => ({ p: [Math.round(x * 100) / 100, Math.round(y * 100) / 100, 0] })),
      });
    } else if (!g.moved) {
      selectedLine = null;
    }
  }
});

function togglePlay() {
  playing = !playing;
  playBtn.textContent = playing ? "Pause" : "Play";
  playBtn.classList.toggle("active", playing);
  if (playing) {
    playAnchor = { wall: performance.now(), tick };
  }
}

playBtn.addEventListener("click", togglePlay);
resetBtn.addEventListener("click", () => {
  if (!currentStream) return;
  undoStack = [];
  eventsFired = [];
  selectedLine = null;
  doc = buildDocFromStream(currentStream);
  tick = 0;
  playAnchor = { wall: performance.now(), tick: 0 };
  layout();
});
undoBtn.addEventListener("click", restoreUndo);
lensBtn.addEventListener("click", () => {
  showLenses = !showLenses;
  lensBtn.classList.toggle("active", showLenses);
});

window.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "z") {
    e.preventDefault();
    restoreUndo();
  }
});

async function loadDemo(name) {
  currentDemoName = name;
  const res = await fetch(`/api/demo?name=${encodeURIComponent(name)}`);
  const payload = await res.json();
  currentStream = payload.stream;
  undoStack = [];
  eventsFired = [];
  selectedLine = null;
  doc = buildDocFromStream(currentStream);
  tick = 0;
  playAnchor = { wall: performance.now(), tick: 0 };
  layout();
  if (drawerMode === "stream") {
    drawerBody.textContent = JSON.stringify(currentStream, null, 2);
  }
}

demoSelect.addEventListener("change", () => loadDemo(demoSelect.value));

async function openDocsDrawer() {
  drawerMode = "docs";
  docsBtn.classList.add("active");
  cmdBtn.classList.remove("active");
  drawer.classList.add("open");
  docSelect.style.display = "block";
  if (!docSelect.options.length) {
    const res = await fetch("/api/docs");
    const data = await res.json();
    for (const d of data.docs || []) {
      const opt = document.createElement("option");
      opt.value = d.file;
      opt.textContent = `${d.file} — ${d.title}`;
      docSelect.appendChild(opt);
    }
    if (data.docs?.some((d) => d.file === "kernel-spec.md")) {
      docSelect.value = "kernel-spec.md";
    }
  }
  await loadDoc(docSelect.value || "kernel-spec.md");
  resize();
}

async function loadDoc(file) {
  const res = await fetch(`/api/doc?name=${encodeURIComponent(file)}`);
  const data = await res.json();
  drawerBody.textContent = data.content || data.error || "";
}

docSelect.addEventListener("change", () => loadDoc(docSelect.value));

docsBtn.addEventListener("click", () => {
  if (drawerMode === "docs") {
    closeDrawer();
  } else {
    openDocsDrawer();
  }
});

cmdBtn.addEventListener("click", () => {
  if (drawerMode === "stream") {
    closeDrawer();
    return;
  }
  drawerMode = "stream";
  cmdBtn.classList.add("active");
  docsBtn.classList.remove("active");
  docSelect.style.display = "none";
  drawer.classList.add("open");
  drawerBody.textContent = JSON.stringify(currentStream, null, 2);
  resize();
});

function closeDrawer() {
  drawerMode = null;
  drawer.classList.remove("open");
  docsBtn.classList.remove("active");
  cmdBtn.classList.remove("active");
  resize();
}
closeDrawerBtn.addEventListener("click", closeDrawer);

function drawFrame() {
  const W = canvas.clientWidth || window.innerWidth;
  const H = canvas.clientHeight || window.innerHeight - 44;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = "#101014";
  ctx.fillRect(0, 0, W, H);

  if (playing && doc) {
    const elapsed = performance.now() - playAnchor.wall;
    const dur = baseline.durSec * TPS;
    tick = ((playAnchor.tick + Math.floor((elapsed / 1000) * TPS)) % dur + dur) % dur;
  }

  if (doc) {
    // Stage frame backdrop
    ctx.fillStyle = "#17171f";
    ctx.fillRect(
      transform.ox,
      transform.oy,
      doc.root.width * transform.scale,
      doc.root.height * transform.scale
    );
    ctx.strokeStyle = "#3a3a44";
    ctx.lineWidth = 1;
    ctx.strokeRect(
      transform.ox,
      transform.oy,
      doc.root.width * transform.scale,
      doc.root.height * transform.scale
    );

    const scene = evaluateScene(tick);

    for (const line of scene.lines) {
      if (line.nodes.length < 2) continue;
      ctx.beginPath();
      line.nodes.forEach((n, i) => {
        const [sx, sy] = w2s(n.p[0], n.p[1]);
        i === 0 ? ctx.moveTo(sx, sy) : ctx.lineTo(sx, sy);
      });
      if (line.closed) ctx.closePath();

      if (line.fillOn) {
        ctx.fillStyle = rgba(line.fillColor);
        ctx.fill();
      }
      if (line.strokeOn !== false) {
        ctx.strokeStyle = rgba(line.color);
        ctx.lineWidth = Math.max(1, (line.width || 2) * transform.scale);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.stroke();
      }
    }

    // Particles
    for (const p of scene.particles) {
      const [x0, y0] = w2s(p.x, p.y);
      const speed = Math.hypot(p.vx, p.vy) || 1;
      const dx = (p.vx / speed) * p.len * transform.scale;
      const dy = -(p.vy / speed) * p.len * transform.scale;
      ctx.strokeStyle = rgba(p.color);
      ctx.lineWidth = Math.max(1, p.size * transform.scale);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 - dx, y0 - dy);
      ctx.stroke();
    }

    // Bidirectional Lenses overlay
    if (showLenses) {
      for (const line of scene.lines) {
        if (selectedLine === line.id && line.nodes.length >= 2) {
          ctx.strokeStyle = "#7dffb0";
          ctx.lineWidth = 1.5;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          line.nodes.forEach((n, i) => {
            const [sx, sy] = w2s(n.p[0], n.p[1]);
            i === 0 ? ctx.moveTo(sx, sy) : ctx.lineTo(sx, sy);
          });
          if (line.closed) ctx.closePath();
          ctx.stroke();
          ctx.setLineDash([]);
        }
        const isSkel = (line.tags || []).includes("skeleton");
        ctx.fillStyle = selectedLine === line.id ? "#7dffb0" : isSkel ? "#ffb84d" : "#4dc3ff";
        for (const n of line.nodes) {
          const [x, y] = w2s(n.p[0], n.p[1]);
          ctx.fillRect(x - 2.5, y - 2.5, 5, 5);
        }
      }
    }

    if (gesture?.kind === "draw") {
      ctx.strokeStyle = "#7dffb0";
      ctx.lineWidth = 2;
      ctx.beginPath();
      gesture.pts.forEach(([x, y], i) => {
        const [sx, sy] = w2s(x, y);
        i === 0 ? ctx.moveTo(sx, sy) : ctx.lineTo(sx, sy);
      });
      ctx.stroke();
    }
  }

  // Timeline baseline (a line with tick knots)
  ctx.strokeStyle = "#8a8a99";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(baseline.x0, baseline.y);
  ctx.lineTo(baseline.x1, baseline.y);
  ctx.stroke();

  ctx.fillStyle = "#8a8a99";
  ctx.font = "10px ui-monospace, monospace";
  for (let s = 0; s <= baseline.durSec; s++) {
    const x = t2s(s * TPS);
    ctx.fillRect(x - 1, baseline.y - 6, 2, 12);
    ctx.fillText(`${s}s`, x - 6, baseline.y + 20);
  }

  const px = t2s(tick);
  ctx.strokeStyle = playing ? "#7dffb0" : "#ff9d5c";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px, baseline.y - 18);
  ctx.lineTo(px, baseline.y + 18);
  ctx.stroke();

  ctx.fillStyle = "#6a6a78";
  ctx.font = "11px ui-monospace, monospace";
  ctx.fillText(
    "drag empty: draw · drag node: move/auto-key · tap line (playing): fire event · tap/drag timeline: play/scrub · Ctrl/Cmd+Z: undo",
    14,
    20
  );
  ctx.fillText(
    `${currentDemoName} · tick ${tick}${selectedLine ? " · selected " + selectedLine : ""}`,
    14,
    36
  );

  requestAnimationFrame(drawFrame);
}

async function init() {
  resize();
  const res = await fetch("/api/demos");
  const data = await res.json();
  for (const d of data.demos || []) {
    const opt = document.createElement("option");
    opt.value = d.name;
    opt.textContent = d.name;
    demoSelect.appendChild(opt);
  }
  if (data.demos?.some((d) => d.name === "tentacle-ai")) {
    demoSelect.value = "tentacle-ai";
  }
  playBtn.textContent = playing ? "Pause" : "Play";
  playBtn.classList.toggle("active", playing);
  await loadDemo(demoSelect.value || "tentacle-ai");
  requestAnimationFrame(drawFrame);
}

init();
