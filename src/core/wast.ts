// SPDX-License-Identifier: MIT OR Apache-2.0
import type { EffectDelta, WastLoweringTarget } from './types.ts';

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
  q0?: number;
  q1?: number;
  q2?: number;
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
    q0: env.q0 ?? 0,
    q1: env.q1 ?? 0,
    q2: env.q2 ?? 0,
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

export interface PureSsaValidationResult {
  pureSsaEligible: boolean;
  violations: string[];
}

/**
 * RFC-003 v3.0 Memoryless Pure-SSA WAST Validator:
 * Forbids linear memory instructions (memory.size, memory.grow, *.load, *.store) and recursion
 * for Phase-1 GPU WGSL AOT lowering; non-eligible modules fall back silently to CPU Wasm SIMD.
 */
export function validatePureSsaWast(source: string): PureSsaValidationResult {
  const violations: string[] = [];
  const linearMemRe =
    /\b(memory\.size|memory\.grow|[if](?:32|64)\.load(?:[813264_su]*)?|[if](?:32|64)\.store(?:[813264]*)?|v128\.load|v128\.store)\b/gi;
  for (const m of source.matchAll(linearMemRe)) {
    violations.push(`linear-memory op '${m[0]}'`);
  }
  if (/\bcall_indirect\b/i.test(source)) {
    violations.push("indirect call 'call_indirect'");
  }
  return {
    pureSsaEligible: violations.length === 0,
    violations,
  };
}

export function classifyWastLoweringTarget(source: string): {
  target: WastLoweringTarget;
  workgroupSize: number;
  reason: string;
} {
  const ssa = validatePureSsaWast(source);
  if (!ssa.pureSsaEligible) {
    return {
      target: 'cpu-wasm-simd-jit',
      workgroupSize: 1,
      reason: `Memoryless Pure-SSA fallback (${ssa.violations.join(', ')}) -> CPU Wasm SIMD 128-bit JIT`,
    };
  }
  const discreteTokens =
    /\b(emit_fork|emit_cut|emit_split|emit_erase|emit_join|emit_snap|emit_unsnap|emit_proj_stroke|emit_projected_stroke|perform_spatial_effect|fork|splice|sound|spawn|project_3d_lineart|font_shaper)\b/i;
  const hasDiscrete =
    discreteTokens.test(source) || /'(?:sound|impulse!)(?=\s|$|\))/i.test(source);
  if (hasDiscrete) {
    return {
      target: 'cpu-wasm-simd-jit',
      workgroupSize: 1,
      reason: 'Phase-2/3 discrete topology or spatial effect -> CPU Wasm SIMD 128-bit JIT (DirtyBufferSlice sync)',
    };
  }
  return {
    target: 'wgsl-compute-aot',
    workgroupSize: 64,
    reason: 'Memoryless Pure-SSA Phase-1 FieldFn -> AOT WGSL @compute @workgroup_size(64) in-VRAM',
  };
}

export const RFC004_WAST_ABI = `;; RFC-003 v3.0 (v6.0 SF): Unary FieldFn ABI & Memoryless Pure-SSA WAST
;; Dual-Target Dispatch (mo2d-field-wast):
;;   - Memoryless Pure-SSA Phase-1 -> AOT WGSL @compute @workgroup_size(64) (0 PCIe copy, in-VRAM SegmentBuffer)
;;   - Linear-Memory / Phase-2/3   -> CPU Wasm SIMD 128-bit JIT + DirtyBufferSlice (<4KB) upload
;;   - Batch Kernel Lifting        -> eval_bucket_batch(bucket_ptr, count) sweeps LineageBucket SoA
(module $mo2d_field_fn_v3
  ;; 1. Read-only Const LUT encapsulated in FieldFn (unifies RGBA images, PCM waveforms, fonts, 3D meshes)
  (import "mo2d_field"  "sample_const_lut"      (func $sample_lut (param $u f32) (param $v f32) (param $w f32) (result v128)))
  ;; 2. Direct host-loop membrane portal pins & local geometry (strictly membrane-local)
  (import "mo2d_stroke" "read_pin_vec4"         (func $read_pin   (param $pin_idx i32) (result v128)))
  ;; 3. Emit Phase-1 continuous perturbation incl. continuous depth dz (directly AOT-lowered to GPU WGSL)
  (import "mo2d_field"  "emit_push_tnzr"        (func $emit_push  (param $stroke_id i32) (param $u f32) (param $tnzr v128) (param $sigma f32)))
  ;; 4. Emit Phase-2/3 discrete topology & projected strokes (auto-routed to CPU Wasm SIMD)
  (import "mo2d_field"  "emit_projected_stroke" (func $emit_proj  (param $feature_key i64) (param $seg_ptr i32) (param $seg_cnt i32)))
)

;; Module 1: ReferenceWeightField.wast (Boundary-SDF Dome + Geodesic Shepard-Voronoi + PSD + Continuous Depth dz)
(module $mo2d_reference_weight_field
  (import "mo2d_stroke" "eval_ref_loop_sdf"  (func $ref_sdf        (param $ref_loop_id i32) (param $x f32) (param $y f32) (result f32)))
  (import "mo2d_stroke" "read_anchor_meta"   (func $anchor_meta    (param $ref_loop_id i32) (param $idx i32) (result f32 f32 f32)))
  (import "mo2d_stroke" "eval_psd_residual"  (func $eval_psd       (param $pose_ptr i32) (param $stroke_id i32) (param $sample_idx i32) (result f32 f32 f32)))

  (import "mo2d_field"  "emit_push_tnzr"     (func $emit_push      (param $stroke_id i32) (param $u f32) (param $tnzr v128) (param $sigma f32)))
  (import "mo2d_field"  "emit_radius_scale"  (func $emit_r_scale   (param $stroke_id i32) (param $scale f32)))

  (func (export "eval_reference_weights")
    (param $ref_loop_id i32) (param $cursor_x f32) (param $cursor_y f32)
    (param $gamma_profile f32) (param $anchor_count i32)
    ;; 1. Boundary-SDF dome recovery: S_M(x) = (x_tilde, y_tilde, (delta(x)/delta_max)^gamma_profile)
    ;;    s_hat(x) = S_M(x) / ||S_M(x)||_2   (circle -> SO(3), tall-ellipse -> fast yaw, squircle -> snap turn)
    ;; 2. Geodesic Shepard-Voronoi cone weights: phi_i(u) = max(0, <s_hat(u), s_hat(a_i)> - cos(theta_i))^2
    ;;    W_i(u) = phi_i(u) / (phi_0(u) + sum_{k=1..M} phi_k(u))  =>  sum_{i=1..M} W_i <= 1 strictly
    ;; 3. Local-before-manifold composite + scattered PSD RBF residual + continuous push(dz) lift
  )
)

;; Module 2: CyclicOrbit.wast (S^1 360° Vitruvian Cross-Topology Hermite SDF Relay)
(module $mo2d_cyclic_orbit
  ;; alpha(theta) = 3*tau^2 - 2*tau^3 across lateral seam cos(theta) in [-0.25, +0.25]
  ;; d_active(p) = (1 - alpha) * d_front(p) + alpha * d_back(p)
)

;; Module 3: Rotor4D.wast (SO(4) Clifford Double-Rotation + Stereographic Tesseract)
(module $mo2d_rotor_4d
  ;; Input: Compass A (theta_xy, theta_zw), Compass B (theta_xz, theta_yw)
  ;;   (x', y') = R(theta_xy)(x, y),   (z', w') = R(theta_zw)(z, w)
  ;;   (x'', z'') = R(theta_xz)(x', z'), (y'', w'') = R(theta_yw)(y', w')
  ;;   P_3D = (d_cam / (d_cam - w'')) * (x'', y'', z'')
)

;; Module 4: AnalyticConicProjector.wast (Zero-Flag Quadratic Rational Bezier 3D Sphere & Perspective Rays)
(module $mo2d_analytic_conic_projector
  ;; Projects 3D sphere meridians, hairline/brow/nose latitude arcs, and +/-0.86R temporal cuts
  ;; into ordinary Strokes with exact rational arc weights w1 = cos(delta_phi / 2).
)

;; Module 5: Project3DLineArt.wast (RFC-003 v5.0 SF + RFC-004 v5.0 SF Tensor-to-Stroke & CoW Soul Styling)
(module $mo2d_project_3d_lineart
  (import "mo2d_stroke" "read_tensor_bytes"     (func $read_bytes       (param $h i32) (param $off i32) (param $dst i32) (param $len i32)))
  (import "mo2d_field"  "emit_projected_stroke" (func $emit_proj_stroke (param $feature_key i64) (param $seg_ptr i32) (param $seg_count i32) (param $k f32)))

  (func (export "project_3d_lineart")
    (param $ref_loop_id i32) (param $tensor_handle i32)
    (param $guide_radius_scale f32) (param $xray_back_scale f32)
    ;; 1. Filter silhouette edges ((n_a . v)(n_b . v) <= 0) & structural creases from Winged-Edge tensor
    ;; 2. Analytic hidden-line visibility culling (or faded xray lines when xray_back_scale > 0)
    ;; 3. Emit keyed baseline gamma_base,k; runtime composites CoW Delta_style(f_k) along Frenet (t_hat, n_hat)
  )
)

;; Module 6: CurveSkinning.wast (@seed/chip_curve_skinning — Brushless SDF Capsule + Frenet Skinning)
(module $mo2d_curve_skinning
  (import "mo2d_stroke" "eval_bone_capsule_sdf" (func $bone_sdf  (param $bone_id i32) (param $x f32) (param $y f32) (result f32 f32 f32)))
  (import "mo2d_stroke" "eval_frenet_frame"     (func $frenet    (param $bone_id i32) (param $u f32) (result f32 f32 f32 f32)))
  (import "mo2d_field"  "emit_skinned_node"     (func $emit_skin (param $stroke_id i32) (param $idx i32) (param $x f32) (param $y f32)))

  (func (export "eval_curve_skinning")
    (param $skin_loop_id i32) (param $s_smooth f32) (param $bone_count i32)
    ;; 1. Brushless SDF Capsule Weight: w_j(x0) from bone pressure radius r_b(u) & s_smooth
    ;; 2. Frenet Curve Frame Transport: x'(x0) = w_rest*x0 + sum_j w_j*(gamma'_j(u0) + dt*t'_j + dn*n'_j)
    ;; 3. Curvature-indexed CoW Delta_style(f_k) adds silhouette bulge/fold on bent poses without baking G_0
  )
)`;
