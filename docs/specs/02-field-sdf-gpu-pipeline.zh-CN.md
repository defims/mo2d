---
type: Reference
title: "RFC-002 (v3.1 / v8.1 SF)：统一场 SDF、SE(2) 速度场 ODE 流与射影 GPU 渲染管线规范"
description: 定义 mo2d-field-gpu 在 v8.1 SF 架构下的单趟 WebGPU（WGSL）渲染与计算管线：64 字节 ProjectiveRationalSegment 对数半径/对数权重解码（r > 0, w > 0, |dr/ds| < 1 包络域）、120Hz RK4 SE(2) 速度场 ODE 流（se2_ode_flow_rk4，展开角度跨 ±π 无割线且 210° 弯折 det(J) > 0）、闭合环均值坐标（MVC）调和内部深度 z(x)、有界误差 O(1) RBF 定期场折叠、MVCC 只读 Overlay_k 幽灵通道与亚像素奈奎斯特 SDF 图集降级。
tags: [rfc-002, spec, stroke-field, v8.1, mo2d-field-gpu, wgsl, webgpu, se2-ode-flow, projective-segment, log-radius, mvcc, sdf, smin, rbf, field-folding, continuous-z, mvc-depth, nyquist, atlas, rendering]
status: draft
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-20T07:53:43Z" }
sources:
  - id: whitepaper-v8
    resource: ../whitepaper-v8.zh-CN.md
    title: "mo2d 技术白皮书 v8.1（形式化验证与数值反例门禁闭合版）"
---

[English](02-field-sdf-gpu-pipeline.md) | **简体中文**

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# RFC-002：统一场 SDF、$SE(2)$ 李代数旋量场与射影 GPU 渲染管线规范
**版本：v3.0（对齐白皮书 v8.0 SF —— `ProjectiveRationalSegment` $\mathbb{R}\mathbb{P}^3$ 对数半径解码、`se2_log`/`se2_exp_apply` 120Hz 旋量场与 MVCC 幽灵只读通道）**
**模块归属：`mo2d-field-gpu` | 状态：Draft Standard | 架构：Tile-Culled Single-Pass SDF Evaluator**

---

## 1. 两阶段瓦片裁剪与计算管线拓扑（2-Stage Compute + Fullscreen Pass）

彻底摒弃顶点着色器三角剖分（Tessellation）与多通道离屏渲染切换[^whitepaper-v8]：

1. **Stage A（16×16 屏幕瓦片裁剪与 120Hz $SE(2)$ 旋量随动 Compute Pass）**：
   * **旋量随动子通道**：在 GPU Compute 中并行执行 `se2_log` / `se2_exp_apply`，将参考线绑定的 AI 血肉控制点以 120Hz 顺滑随动，即便 $160^\circ$ 剧烈弯折亦保证 $\det(J) > 0$ 零法向焦散坍缩。
   * **瓦片裁剪子通道**：每个 Workgroup 负责屏幕 $16 \times 16$ 像素瓦片，利用 `Committed` 闭合环森林 $\mathcal{T}_{\text{loop}}$ 的天然 BVH 包围盒（膨胀融合半径 $k_b$ 与残影包围盒）自顶向下整棵子树剔除，输出紧凑的 `tile_active_strokes`（通常每瓦片仅 2~12 段曲线）。
2. **Stage B（单趟全屏统一场求值 + MVCC 只读叠层通道）**：
   对瓦片内每个像素 $\mathbf{x} \in \mathbb{R}^2$，单次循环同时解码 64 字节 `ProjectiveRationalSegment`（$r = r_{\text{unit}} e^{\rho} > 0$）、连续抬升深度 $z(u^*)$、布尔镂空填充、2.5D 液态穿插融合、$O(1)$ 折叠 RBF 贴图扭曲与 MSDF 文字，随后在正交只读的 **MVCC `Overlay_k` 幽灵通道** 上叠加 AI 候选虚线（零 `IS_SUPERPOSITION` 标志位）。

---

## 2. 核心解析数学核与 WGSL 参考实现

### 2.1 射影 $\mathbb{R}\mathbb{P}^3$ 对数半径解码、环绕数与连续深度 $z(u^*)$
每段 64 字节 `ProjectiveRationalSegment` 存储齐次控制点 $\mathbf{P}_i^{\text{hom}} = (w_i x_i,\, w_i y_i,\, w_i \rho_i,\, w_i) \in \mathbb{R}\mathbb{P}^3$ 与弧长解耦的连续深度剖面 `z_profile = (z0, z1, z2)`：

$$\Gamma(u) = (1-u)^2 \mathbf{P}_0^{\text{hom}} + 2u(1-u)\mathbf{P}_1^{\text{hom}} + u^2 \mathbf{P}_2^{\text{hom}} = \big(X(u),\, Y(u),\, R_{\log}(u),\, W(u)\big)$$
$$\mathbf{p}(u) = \frac{(X(u), Y(u))}{W(u)}, \qquad r(u) = r_{\text{unit}} \cdot \exp\!\left(\frac{R_{\log}(u)}{W(u)}\right) > 0$$
$$z(u^*) = (1 - u^*)^2 z_0 + 2u^*(1 - u^*) z_1 + (u^*)^2 z_2$$

**连续深度 $z$ 排序、包络有效域与 MVC 环内调和抬升**：
* **管状包络有效域（$|dr/ds| < 1$）**：单投影公式 $\|\mathbf{x}-\mathbf{p}(u^*)\|-r(u^*)$ 在缓变半径（$|dr/ds| < 1$）下保真；陡变半径采用多采样管面最小化求解。
* **硬边遮挡与闭合环内部深度**：开放笔画按 $z(u^*)$ 判定前后；填充闭合环 $D(l)$ 内部禁止直接取最近边界 $z(u^*)$（已在 `verify/falsify_continuous.ts` Gate 4A 证伪，会在中轴线产生深度跳变），统一采用**均值坐标（MVC）调和插值** $z_{\text{MVC}}(\mathbf{x}) \in C^\infty(D(l))$。
* **液态融合交界区（`smin_liquid`）**：在接触桥接区 $|d_A - d_B| < k_{\text{blend}}$ 内同步平滑插值显式笔画色彩（`ColorRGBA`）与连续深度 $z$。

```wgsl
// 严格 64 Bytes（1 条 CPU Cache Line / 4 个 vec4<f32>），与 RFC-001 v3.0 1:1 零拷贝对齐
struct ProjectiveRationalSegment {
    p0_hom: vec4<f32>,    // (w0*x0, w0*y0, w0*rho0, w0)
    p1_hom: vec4<f32>,    // (w1*x1, w1*y1, w1*rho1, w1)
    p2_hom: vec4<f32>,    // (w2*x2, w2*y2, w2*rho2, w2)
    z_profile: vec3<f32>, // 与平面弧长解耦的连续抬升深度 (z0, z1, z2)
    rest_arc_len: f32,    // 静止态平面欧氏弧长
};

// RP^3 齐次曲线透视除法解码 -> vec3(x, y, 恒正物理半径 r > 0)
fn eval_projective_segment(seg: ProjectiveRationalSegment, u: f32, r_unit: f32) -> vec3<f32> {
    let om = 1.0 - u;
    let hom = (om * om) * seg.p0_hom + (2.0 * om * u) * seg.p1_hom + (u * u) * seg.p2_hom;
    let inv_w = 1.0 / max(1e-6, hom.w);
    let pos = hom.xy * inv_w;
    let rho = hom.z * inv_w;
    let radius = r_unit * exp(rho); // 对任意 rho ∈ (-inf, +inf) 物理半径严格为正
    return vec3<f32>(pos, radius);
}

struct SdfHit {
    dist: f32,          // 有向胶囊距离 d_s(x) = ||x - p(u*)|| - r(u*)
    raw_dist: f32,      // 到纯骨架距离 ||x - p(u*)||
    param_u: f32,       // 最近投影参数 u* ∈ [0.0, 1.0]
    depth_z: f32,       // 连续抬升深度 z(u*) = (1-u*)^2*z0 + 2u*(1-u*)*z1 + u*^2*z2
    winding_delta: i32, // 水平射线交点环绕数贡献 (+1 / -1 / 0)
};

struct LiquidSample {
    dist: f32,
    depth_z: f32,
    color: vec4<f32>,
};

// 邻域尖角保护型 2.5D 液态平滑并集 (Sharp-Preserving Smooth Minimum)
fn smin_liquid(
    dA: f32, zA: f32, colA: vec4<f32>,
    dB: f32, zB: f32, colB: vec4<f32>,
    k_blend: f32
) -> LiquidSample {
    if (k_blend <= 1e-4 || abs(dA - dB) >= k_blend) {
        let a_wins = (dA < dB) || (abs(dA - dB) < 1e-4 && zA >= zB);
        return select(LiquidSample(dB, zB, colB), LiquidSample(dA, zA, colA), a_wins);
    }
    let h = clamp(0.5 + 0.5 * (dB - dA) / k_blend, 0.0, 1.0);
    let d_merged = mix(dB, dA, h) - k_blend * h * (1.0 - h);
    let z_merged = mix(zB, zA, h);       // 2.5D 连续深度平滑穿插融合
    let col_merged = mix(colB, colA, h); // premultiplied linear RGB 平滑色彩过渡
    return LiquidSample(d_merged, z_merged, col_merged);
}
```

### 2.2 120Hz $SE(2)$ 速度场 ODE 流（经反例门禁验证的全局微分同胚）
**v3.1 数学修正（Gate 1A/1B）**：旧版逐点 Log-Euclidean 旋量混合 $\exp(\sum_m w_m(\mathbf{x}_0)\xi_m)\mathbf{x}_0$ **不是**自治 ODE 流——权重空间梯度 $\nabla w_m(\mathbf{x}_0)$ 在 $160^\circ$ 弯折处导致 $\det(J) < 0$ 折叠自交且 $\pm\pi$ 存在分支割线撕裂。现改为在伪时间 $s \in [0, 1]$ 上对光滑**定常速度场（Polyrigid）ODE** 执行 16 步 RK4 积分（配合展开角 $\theta_m \in \mathbb{R}$）：

$$\frac{d\mathbf{x}}{ds} = \sum_m w_m\big(\mathbf{x}(s)\big)\,\big(\omega_m\,\mathbf{x}(s)^\perp + \mathbf{u}_m\big), \qquad \mathbf{x}(0) = \mathbf{x}_0, \quad \mathbf{x}_t = \mathbf{x}(1)$$

由 Picard–Lindelöf 常微分方程流唯一性定理保证全局 $\det(J) > 0$（已由 `verify/falsify_continuous.ts` Gate 1B 在 $[-210^\circ, +210^\circ]$ 范围 10,000 组弯折中验证，WGSL 实现见 `src/render/sdf_shader.wgsl.ts` 的 `se2_ode_flow_rk4`）。

### 2.3 微分同胚 RBF 场定期折叠（有界误差 $O(1)$ 逆流形采样）
单环活跃高斯 RBF 核超过 `MAX_ACTIVE_RBF_OPS = 16` 时，触发 GPU Compute 将历史逆形变链折叠进 $32 \times 32$ `RG16F` 双三次位移场网格并清空活跃核计数。**诚实边界**：该折叠属于有界误差有损近似（Gate 3B 实测 $L_\infty \approx 5\times 10^{-3}$），跨折叠边界的精确撤销依赖关键帧快照而非代数逆元 `-push`：

```wgsl
const MAX_ACTIVE_RBF_OPS: u32 = 16u;

struct FoldedDisplacementGrid {
    uv_rect: vec4<f32>,      // 初始母本包围盒
    grid_atlas_offset: u32,  // 指向 32x32 双三次位移场网格 (RG16F) 在全局图集的槽位
    active_rbf_offset: u32,  // 折叠后新产生的未归档 RBF 核起始偏移 (count <= 16)
    active_rbf_count: u32,
};

fn invert_single_rbf(y: vec2<f32>, center: vec2<f32>, v: vec2<f32>, sigma: f32) -> vec2<f32> {
    var x = y - v * exp(-dot(y - center, y - center) / (2.0 * sigma * sigma));
    let inv_2sig2 = 1.0 / (2.0 * sigma * sigma);
    for (var i = 0u; i < 2u; i = i + 1u) {
        let diff = x - center;
        x = y - v * exp(-dot(diff, diff) * inv_2sig2);
    }
    return x;
}

fn sample_folded_field_uv(world_pos: vec2<f32>, grid: FoldedDisplacementGrid) -> vec2<f32> {
    var p = world_pos;
    for (var k = grid.active_rbf_count; k > 0u; k = k - 1u) {
        let op = rbf_ops[grid.active_rbf_offset + k - 1u];
        p = invert_single_rbf(p, op.center, op.displacement, op.sigma);
    }
    let local_uv = (p - grid.uv_rect.xy) / grid.uv_rect.zw;
    let folded_offset = sample_bicubic_displacement(grid.grid_atlas_offset, local_uv);
    return local_uv + folded_offset;
}
```

### 2.4 韦尔莱残影动态模糊与 MVCC 只读 `Overlay_k` 幽灵渲染通道
* **运行态速度线 / 动态模糊**：当 $\|\mathbf{p}_t(u^*) - \mathbf{p}_{t-\Delta t}(u^*)\| > r(u^*)$（或对数半径动量 $|\rho_t - \rho_{t-\Delta t}| > \epsilon_\rho$）时，沿像素到时空扫掠四边形的距离积分输出半透明漫画速度残影；当顶层边界外设引脚 `ClockDt.x == 0` 时，将 $\Gamma_{t-\Delta t}$ 渲染为可拖拽的弹弓琥珀色虚线。
* **MVCC 只读 `Overlay_k` 幽灵通道**：由于 v8.0 彻底废除了 `Stroke.flags` 上的 `IS_SUPERPOSITION` 位，活跃的 AI 候选草稿分支（`MvccBranchOverlay`）以独立只读 Storage Buffer（`overlay_segments`）绑定，在主世界渲染完成后利用弧长高频正弦调制 $\sin(\text{arc\_len} \cdot \text{freq} - \text{time} \cdot \text{phase})$ 叠加绘制呼吸虚线，确保对 `Committed` 物理、派生光滑包络与 `child_lineage_mask` 零污染。

---

## 3. 极端密集场景帧预算兜底：奈奎斯特 SDF 图集降级（Nyquist Atlas Fallback）

当海量精细闭合环被宏观缩小并重叠挤压于同一 $16 \times 16$ 屏幕像素瓦片内（细节尺度低于屏幕像素奈奎斯特采样极限 $\rho(l, z) < \rho_{\text{nyquist}} = 8\,\text{px}$）时，Stage A 瓦片裁剪器强制执行两级硬件保护，锁死 120fps 帧率底线[^whitepaper-v8]：

1. **宏观环距离场代理（Macro-Loop SDF Proxy）**：
   对于处于宏观固化态（$k_{\text{eff}} \to 1$）且屏幕投影小于 $\rho_{\text{nyquist}}$（或内部子曲线超过 $32$ 段）的闭合环，Stage A **整棵子树短路截断**，直接采样其惰性烘焙于 `global_sdf_proxy_atlas` 的 $32 \times 32$ 双线性有向距离场瓦片（单次纹理采样耗时 $O(1)$，仍完整支持环间 `smin_liquid` 液态融合与连续深度插值）；放大视口突破 $\rho_{\text{nyquist}}$ 后无缝切回精确射影二次有理贝塞尔解析求值。
2. **瓦片容量硬熔断（Hard Tile Budget Cap）**：
   每个 $16 \times 16$ 瓦片活跃段列表设硬上限 `MAX_SEGS_PER_TILE = 64`，超出部分按连续曲线段深度 `max(z_profile.x, z_profile.y, z_profile.z)` 从前向后执行 **Early-Z 不透明度提前终止裁剪**，严格锁死最坏情况单帧 GPU 耗时。
