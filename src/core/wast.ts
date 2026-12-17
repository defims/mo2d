// SPDX-License-Identifier: MIT OR Apache-2.0
import type { EffectDelta } from './types.ts';

export type PendingEffect = Omit<EffectDelta, 'id' | 'sourceId' | 'age'>;

export interface WastEnv {
  t: number;
  len: number;
  speed: number;
  in0: number;
  in1: number;
  in2: number;
  yaw?: number;
  pitch?: number;
  yaw2?: number;
  pitch2?: number;
  w?: number;
  fov?: number;
}

export interface WastResult {
  value: number;
  effects: PendingEffect[];
  error?: string;
}

type SExpr = string | number | SExpr[];

function tokenize(src: string): string[] {
  const tokens: string[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === ';') {
      while (i < src.length && src[i] !== '\n') i++;
      continue;
    }
    if (ch === '(' || ch === ')') {
      tokens.push(ch);
      i++;
      continue;
    }
    if (ch === '"') {
      let j = i + 1;
      let str = '';
      while (j < src.length && src[j] !== '"') {
        str += src[j++];
      }
      tokens.push(`"${str}"`);
      i = j + 1;
      continue;
    }
    let j = i;
    while (j < src.length && !/[\s()]/.test(src[j])) {
      j++;
    }
    tokens.push(src.slice(i, j));
    i = j;
  }
  return tokens;
}

function parseTokens(tokens: string[]): SExpr {
  if (tokens.length === 0) throw new Error('Empty S-expression');
  const tok = tokens.shift()!;
  if (tok === '(') {
    const list: SExpr[] = [];
    while (tokens.length > 0 && tokens[0] !== ')') {
      list.push(parseTokens(tokens));
    }
    if (tokens.length === 0) throw new Error('Unclosed "("');
    tokens.shift();
    return list;
  }
  if (tok === ')') throw new Error('Unexpected ")"');
  if (tok.startsWith("'") || tok.startsWith('"')) {
    return tok;
  }
  const num = Number(tok);
  if (!Number.isNaN(num) && tok !== '') return num;
  return tok;
}

function stripQuotes(s: string): string {
  if (s.startsWith("'")) return s.slice(1);
  if (s.startsWith('"') && s.endsWith('"')) return s.slice(1, -1);
  return s;
}

/**
 * Pure stateless WAST / S-Expression evaluator.
 * Side effects are never executed directly; they exit strictly as PendingEffect pulses.
 */
export function evaluateWast(source: string, env: WastEnv): WastResult {
  const effects: PendingEffect[] = [];
  const scope: Record<string, number> = {
    t: env.t,
    len: env.len,
    speed: env.speed,
    in0: env.in0,
    in1: env.in1,
    in2: env.in2,
    yaw: env.yaw ?? 0,
    pitch: env.pitch ?? 0,
    yaw2: env.yaw2 ?? 0,
    pitch2: env.pitch2 ?? 0,
    w: env.w ?? 0,
    fov: env.fov ?? 0.38,
    pi: Math.PI,
    tau: Math.PI * 2,
  };

  let steps = 0;
  const MAX_STEPS = 512;

  const evalNode = (node: SExpr, locals: Record<string, number>): number => {
    if (++steps > MAX_STEPS) throw new Error('Evaluation step limit exceeded');
    if (typeof node === 'number') return node;
    if (typeof node === 'string') {
      if (node in locals) return locals[node];
      if (node in scope) return scope[node];
      throw new Error(`Unknown symbol: ${node}`);
    }
    if (node.length === 0) return 0;
    const head = node[0];
    if (typeof head !== 'string') throw new Error('Expected operator symbol');

    switch (head) {
      case 'begin':
      case 'do': {
        let last = 0;
        for (let i = 1; i < node.length; i++) last = evalNode(node[i], locals);
        return last;
      }
      case 'let': {
        const bindings = node[1];
        if (!Array.isArray(bindings)) throw new Error('let expects binding list');
        const nextLocals = { ...locals };
        for (const b of bindings) {
          if (!Array.isArray(b) || b.length < 2 || typeof b[0] !== 'string') {
            throw new Error('Invalid let binding');
          }
          nextLocals[b[0]] = evalNode(b[1], nextLocals);
        }
        let res = 0;
        for (let i = 2; i < node.length; i++) res = evalNode(node[i], nextLocals);
        return res;
      }
      case 'if': {
        const cond = evalNode(node[1], locals);
        if (cond !== 0) {
          return node[2] !== undefined ? evalNode(node[2], locals) : 1;
        }
        return node[3] !== undefined ? evalNode(node[3], locals) : 0;
      }
      case '+': {
        let sum = 0;
        for (let i = 1; i < node.length; i++) sum += evalNode(node[i], locals);
        return sum;
      }
      case '-': {
        if (node.length === 2) return -evalNode(node[1], locals);
        let acc = evalNode(node[1], locals);
        for (let i = 2; i < node.length; i++) acc -= evalNode(node[i], locals);
        return acc;
      }
      case '*': {
        let prod = 1;
        for (let i = 1; i < node.length; i++) prod *= evalNode(node[i], locals);
        return prod;
      }
      case '/': {
        let acc = evalNode(node[1], locals);
        for (let i = 2; i < node.length; i++) {
          const d = evalNode(node[i], locals);
          acc = Math.abs(d) < 1e-6 ? 0 : acc / d;
        }
        return acc;
      }
      case 'sin':
        return Math.sin(evalNode(node[1], locals));
      case 'cos':
        return Math.cos(evalNode(node[1], locals));
      case 'abs':
        return Math.abs(evalNode(node[1], locals));
      case 'sqrt':
        return Math.sqrt(Math.max(0, evalNode(node[1], locals)));
      case 'min':
        return Math.min(...node.slice(1).map((n) => evalNode(n, locals)));
      case 'max':
        return Math.max(...node.slice(1).map((n) => evalNode(n, locals)));
      case 'clamp': {
        const v = evalNode(node[1], locals);
        const lo = evalNode(node[2], locals);
        const hi = evalNode(node[3], locals);
        return Math.max(lo, Math.min(hi, v));
      }
      case 'lerp':
      case 'mix': {
        const a = evalNode(node[1], locals);
        const b = evalNode(node[2], locals);
        const k = evalNode(node[3], locals);
        return a + (b - a) * k;
      }
      case '>':
        return evalNode(node[1], locals) > evalNode(node[2], locals) ? 1 : 0;
      case '<':
        return evalNode(node[1], locals) < evalNode(node[2], locals) ? 1 : 0;
      case '>=':
        return evalNode(node[1], locals) >= evalNode(node[2], locals) ? 1 : 0;
      case '<=':
        return evalNode(node[1], locals) <= evalNode(node[2], locals) ? 1 : 0;
      case 'and':
        return node.slice(1).every((n) => evalNode(n, locals) !== 0) ? 1 : 0;
      case 'or':
        return node.slice(1).some((n) => evalNode(n, locals) !== 0) ? 1 : 0;
      case 'step': {
        const edge = evalNode(node[1], locals);
        const x = evalNode(node[2], locals);
        return x >= edge ? 1 : 0;
      }
      case 'smoothstep': {
        const e0 = evalNode(node[1], locals);
        const e1 = evalNode(node[2], locals);
        const x = evalNode(node[3], locals);
        const span = Math.abs(e1 - e0) < 1e-6 ? 1 : e1 - e0;
        const u = Math.max(0, Math.min(1, (x - e0) / span));
        return u * u * (3 - 2 * u);
      }
      case 'atan2':
        return Math.atan2(evalNode(node[1], locals), evalNode(node[2], locals));
      case 'effect': {
        const rawKind = typeof node[1] === 'string' ? stripQuotes(node[1]) : 'impulse';
        const sandboxed = rawKind.endsWith('!');
        const kind = sandboxed ? rawKind.slice(0, -1) : rawKind;
        if (kind === 'sound') {
          const freq = node[2] !== undefined ? evalNode(node[2], locals) : 330;
          const dur = node[3] !== undefined ? evalNode(node[3], locals) : 0.14;
          const waveRaw = typeof node[4] === 'string' ? stripQuotes(node[4]) : 'triangle';
          const wave: OscillatorType =
            waveRaw === 'sine' || waveRaw === 'sawtooth' || waveRaw === 'square'
              ? waveRaw
              : 'triangle';
          effects.push({ kind: 'sound', freq, dur, wave, sandboxed });
          return freq;
        }
        if (kind === 'color') {
          const c = typeof node[2] === 'string' ? stripQuotes(node[2]) : '#38bdf8';
          effects.push({ kind: 'color', color: c, sandboxed });
          return 1;
        }
        const dx = node[2] !== undefined ? evalNode(node[2], locals) : 0;
        const dy = node[3] !== undefined ? evalNode(node[3], locals) : -120;
        effects.push({ kind: 'impulse', dx, dy, sandboxed });
        return Math.hypot(dx, dy);
      }
      default:
        throw new Error(`Unsupported WAST op: ${head}`);
    }
  };

  try {
    const tokens = tokenize(source);
    let last = 0;
    while (tokens.length > 0) {
      const expr = parseTokens(tokens);
      last = evalNode(expr, {});
    }
    return { value: Number.isFinite(last) ? last : 0, effects };
  } catch (err) {
    return {
      value: 0,
      effects: [],
      error: err instanceof Error ? err.message : 'WAST parse error',
    };
  }
}

export const RFC004_WAST_ABI = `;; RFC-004 Standard Manifold Guide Modules (Zero Kernel Intrusion)
;; Module 1: SphericalGuide.wast (SO(3) 4-Pole RBF + Ellipsoidal Normal + ZOrderDelta)
(module SphericalGuide
  ;; ABI Imports (read/emit over Jordan Loop Portal Pins)
  (func $read_base_point (param $loop_id i32) (result f32 f32)) ;; (u, v) in unit disk
  (func $read_rbf_delta (param $pole_id i32) (param $node_idx i32) (result f32 f32))
  (func $emit_covariant_offset (param $stroke_id i32) (param $node_idx i32) (param $dx f32) (param $dy f32))
  (func $emit_z_order_swap (param $stroke_id i32) (param $sorted_order i32))

  ;; Ellipsoidal coupling:
  ;;   z_tilde = sqrt(max(0, 1 - rho_depth * (x_tilde^2 + y_tilde^2)))
  ;;   theta = u * (pi/3), phi = v * (pi/3)
  ;;   w_x = (sin(theta) * cos(phi)) / sin(pi/3),  w_y = sin(phi) / sin(pi/3)
  ;;   Delta_persp = z_tilde * eta_persp * (R(theta, phi) * n_tilde - n_tilde)_xy
  ;;   Z(l_k | theta, phi) = -x_k*sin(theta)*cos(phi) + y_k*sin(phi) + z_k*cos(theta)*cos(phi)
)

;; Module 2: CyclicOrbit.wast (S^1 360° Cross-Topology Hermite SDF Relay)
(module CyclicOrbit
  ;; alpha(theta) = 3*tau^2 - 2*tau^3 across lateral seam cos(theta) in [-0.25, +0.25]
  ;; d_active(p) = (1 - alpha) * d_front(p) + alpha * d_back(p)
)

;; Module 3: Rotor4D.wast (SO(4) Clifford Double-Rotation + Stereographic Tesseract)
(module Rotor4D
  ;; Input: Compass A (theta_xy, theta_zw), Compass B (theta_xz, theta_yw)
  ;;   (x', y') = R(theta_xy)(x, y),   (z', w') = R(theta_zw)(z, w)
  ;;   (x'', z'') = R(theta_xz)(x', z'), (y'', w'') = R(theta_yw)(y', w')
  ;;   P_3D = (d_cam / (d_cam - w'')) * (x'', y'', z'')
  ;; Evaluates 16 vertices & 32 Hamming-distance-1 edges strictly as 2D ribbon strokes
)`;
