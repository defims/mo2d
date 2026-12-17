---
type: Reference
title: "RFC-002：统一场、液态融合与 RBF 逆流形 GPU 渲染管线规范"
description: 定义基于 16×16 像素瓦片裁剪加速的单趟 WebGPU（WGSL）统一渲染管线，覆盖二次有理贝塞尔精确胶囊 SDF、环绕数挖洞、尖角保护型 Smooth-Min 液态融合、RBF 微分同胚逆流形纹理采样、韦尔莱残影动态模糊与 AI 幽灵虚线。
tags: [rfc-002, spec, wgsl, webgpu, sdf, smin, rbf, rendering]
status: draft
generated: { by: zcode-agent/gemini-4-hydrogen, at: "2026-12-17T08:01:16Z" }
sources:
  - id: whitepaper-v4
    resource: ../whitepaper-v4.zh-CN.md
    title: mo2d 技术白皮书 v4.2
---

[English](02-unified-sdf-shader.md) | **简体中文**

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# RFC-002：统一场、液态融合与 RBF 逆流形 GPU 渲染管线规范
**模块归属：`mo2d-render / wgsl` | 状态：Draft Standard | 架构：Tile-Culled Single-Pass SDF Evaluator**

---

## 1. 两阶段瓦片裁剪管线拓扑（2-Stage Compute + Fullscreen Pass）

彻底摒弃顶点着色器三角剖分（Tessellation）与多通道离屏渲染切换[^whitepaper-v4]：

1. **Stage A（16×16 屏幕瓦片裁剪 Compute Shader）**：
   每个 Workgroup 负责屏幕上一个 $16 \times 16$ 像素瓦片。利用闭合环森林 $\mathcal{T}_{\text{loop}}$ 的天然 BVH 包围盒（膨胀融合半径 $k_b$ 与残影包围盒）自顶向下快速剔除：若外包固化环未与当前瓦片相交，其内部上千根子曲线整棵子树一步跳过，最终为每个瓦片输出紧凑的局部活跃曲线索引列表 `tile_active_strokes`（通常每瓦片仅 2~12 段曲线）。
2. **Stage B（单趟全屏统一场求值着色器）**：
   对瓦片内每个像素坐标 $\mathbf{x} \in \mathbb{R}^2$，在单次循环内同时解算描边、布尔镂空填充、液态平滑融合、RBF 贴图扭曲、MSDF 文字与幽灵虚线。

---

## 2. 核心解析数学核与 WGSL 参考实现

### 2.1 二次贝塞尔胶囊距离场与环绕数同步求值
对每一段曲线 $\gamma(u) = \frac{(1-u)^2 \mathbf{p}_0 + 2u(1-u)w_1 \mathbf{p}_1 + u^2 \mathbf{p}_2}{(1-u)^2 + 2u(1-u)w_1 + u^2}$，求点 $\mathbf{x}$ 到骨架的最短距离投影参数 $u^* \in [0, 1]$（标准有理二次降维卡尔丹公式三次求根），同时累加用于内部填充的整数环绕数 `winding`：

```wgsl
struct SdfHit {
    dist: f32,          // 有向胶囊距离 d_s(x) = ||x - γ(u*)|| - r(u*)
    raw_dist: f32,      // 到纯骨架距离 ||x - γ(u*)||
    param_u: f32,       // 最近投影参数 u* ∈ [0.0, 1.0]
    winding_delta: i32, // 水平射线交点环绕数贡献 (+1 / -1 / 0)
};

// 邻域尖角保护型液态平滑并集 (Sharp-Preserving Smooth Minimum)
// 仅在 |dA - dB| < k_blend 的接触桥接区激活液态拉丝与色彩渐变，完美保留远端几何锋利尖角
fn smin_liquid(dA: f32, colA: vec4<f32>, dB: f32, colB: vec4<f32>, k_blend: f32) -> LiquidSample {
    if (k_blend <= 1e-4 || abs(dA - dB) >= k_blend) {
        return select(LiquidSample(dB, colB), LiquidSample(dA, colA), dA < dB);
    }
    let h = clamp(0.5 + 0.5 * (dB - dA) / k_blend, 0.0, 1.0);
    let d_merged = mix(dB, dA, h) - k_blend * h * (1.0 - h);
    let col_merged = mix(colB, colA, h); // premultiplied linear RGB 平滑色彩过渡
    return LiquidSample(d_merged, col_merged);
}
```

### 2.2 RBF 微分同胚逆流形纹理采样（取代病态均值坐标 MVC）
当像素落入绑定了 `TensorBuffer<2, RGBA>` 的闭合环内部（环绕数 `total_winding > 0`）时，无需三角网格 UV 插值，直接逆序迭代该环挂载的高斯微分同胚历史链（2~3 次定点迭代即达机器精度收敛，因满足 $\|\mathbf{v}_j\| < \sqrt{e}\,\sigma_j$，逆映射全局唯一无折叠）：

```wgsl
// 求解 y = x + v * exp(-||x - c||^2 / (2 * sigma^2)) 的精确逆映射 x = W^{-1}(y)
fn invert_single_rbf(y: vec2<f32>, center: vec2<f32>, v: vec2<f32>, sigma: f32) -> vec2<f32> {
    var x = y - v * exp(-dot(y - center, y - center) / (2.0 * sigma * sigma));
    let inv_2sig2 = 1.0 / (2.0 * sigma * sigma);
    // 2 步不动点收缩映射迭代（误差 < 1e-5 像素）
    for (var i = 0u; i < 2u; i = i + 1u) {
        let diff = x - center;
        x = y - v * exp(-dot(diff, diff) * inv_2sig2);
    }
    return x;
}

fn sample_warped_tensor2d(world_pos: vec2<f32>, warp_offset: u32, warp_count: u32, uv_rect: vec4<f32>) -> vec4<f32> {
    var p = world_pos;
    // 严格逆时间序回退所有 Morph 形变场：W_1^{-1} ∘ ... ∘ W_m^{-1}(world_pos)
    for (var k = warp_count; k > 0u; k = k - 1u) {
        let op = rbf_ops[warp_offset + k - 1u];
        p = invert_single_rbf(p, op.center, op.displacement, op.sigma);
    }
    let uv = (p - uv_rect.xy) / uv_rect.zw;
    return textureSampleLevel(global_tensor2d_atlas, linear_sampler, uv, 0.0);
}
```

### 2.3 韦尔莱残影动态模糊与 AI 幽灵虚线渲染
* **运行态速度线 / 动态模糊**：当 $\|\gamma_t(u^*) - \gamma_{t-\Delta t}(u^*)\| > r(u^*)$ 时，沿像素到时空扫掠四边形的距离积分输出半透明漫画速度残影尾迹；暂停编辑态下，将 $\gamma_{t-\Delta t}$ 渲染为可拖拽的弹弓琥珀色虚线。
* **AI 幽灵场（Ghost Strokes）**：凡携带 `IS_GHOST` 标志的候选曲线，利用弧长参数高频正弦调制 $\sin(\text{arc\_len} \cdot \text{freq} - \text{time} \cdot \text{phase})$ 绘制流动呼吸虚线，零额外图层开销。
