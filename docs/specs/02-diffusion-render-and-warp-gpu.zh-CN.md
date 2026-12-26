---
type: Design Document
title: "RFC-002：双边扩散曲线渲染、SceneTree 合成与 16 步 RK4 SE(2) SVF WarpDAG GPU 管线"
description: mo2d 的 GPU 与 CPU 预言机渲染规范——单遍渐变笔刷、共边半边面零缝隙填色与双边扩散曲线、正交 clipFace 与四态 BlendMode 合成，以及无环 WarpDAG 上的 16 步 RK4 SE(2) SVF 速度场 ODE 流。
tags: [rfc-002, v9.1, gpu, wgsl, diffusion-curves, sdf, blend-mode, clip-face, rk4, se2-ode-flow, warp-dag, zh-CN]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-26T14:58:58Z" }
sources:
  - id: whitepaper-v9
    resource: /whitepaper-v9.zh-CN.md
    title: "本 bundle:技术白皮书 v9.1"
  - id: rfc-001
    resource: /specs/01-curve-complex-and-scene-layout.zh-CN.md
    title: "本 bundle:RFC-001"
---

[English](02-diffusion-render-and-warp-gpu.md) | **简体中文**

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# RFC-002：双边扩散曲线渲染、`SceneTree` 合成与 16 步 RK4 $SE(2)$ SVF `WarpDAG` GPU 管线

**状态：** 生效规范 | **连续数值门禁：** `verify/falsify_continuous.ts`[^whitepaper-v9][^rfc-001]

---

## 1. 端到端单帧渲染管线

每一帧按**三个确定性阶段**执行，并由 CPU 参考预言机与 GPU 路径保持像素一致性门禁：

1. **阶段 1 —— `WarpDAG` 变形求值（Compute）**：按拓扑序遍历无环 `WarpDAG`，将各 `Matter` 驱动体（`SphereRig`、`Skeleton`、`Stage3D`、`Timeline`、`Bitmap`）求值为速度场控制源，并经 **16 步 RK4 $SE(2)$ SVF 速度场 ODE 流**积分输出变形后的 `CurveComplex` 顶点与控制点。
2. **阶段 2 —— `CurveComplex` 瓦片裁剪几何与扩散求值（Compute/Fragment）**：将活跃 `CurveEdge` 与封闭 `Face` 分桶至 $16 \times 16$ 屏幕瓦片，以共享边零缝隙方式栅格化 `Face` 填充（`Solid`、`DiffusionHarmonic` 或 `MatterTexture`），并单遍求值平滑渐变笔刷（`left == right`）或双边扩散边界（`left != right`）。
3. **阶段 3 —— `SceneTree` 前序合成**：结构遍历归纳 `SceneNode`，应用正交 `clipFace` 遮罩（仅限封闭 `FaceId` 覆盖率）与四态 `BlendMode`（`Normal | Multiply | Screen | Add`）及 `opacity`。重型后期滤镜（辉光、高斯模糊、色散）严格位于本核心管线之外，作为可选下游渲染扩展存在。

### 1.1 单一真值 WGSL 缓冲 ABI（`shaders/*.wgsl` / `crates/mo2d-gpu`）

`crates/mo2d-gpu/src/gpu_v9.rs` 中的 `#[repr(C)]` 紧凑缓冲与 `shaders/{v9_warp_tile_compute,v9_diffusion_fragment}.wgsl` 严格一致（CPU 专用 `topo_epoch` **永不**上传 GPU）：

| WGSL / Rust 结构体 | 大小 | 职责 |
|---|---|---|
| `Uniforms` / `GpuUniformsV9` | 80 B | `viewport`、`params`、`bg`、`counts`、`tile_meta` |
| `SvfHandle` / `GpuSvfHandle` | 32 B | `center_sigma_omega`、`trans_weight_pad` |
| `CurveEdgeGpu` / `GpuCurveEdge` | 128 B | 内联 `p0_p1`、`p2_w_r0`、`r1_r2_pad`、双端 `left/right` RGBA 与屏幕 `bbox` |
| `FaceHeaderGpu` / `GpuFaceHeader` | 80 B | `poly_offset/len`、`fill_kind`、`solid_color`、`bbox`、`rest_bbox`、`tex_info` |
| `BoundarySampleGpu` / `GpuBoundarySample` | 32 B | 拍平的 `pos_soft_pad` 与内侧 `color`（绕向与 MVC 扩散） |
| `SceneCmdGpu` / `GpuSceneCmd` | 32 B | 前序 `payload_kind`、`item_offset/count`、`blend_mode`、`clip_face_idx`、`opacity` |

计算着色器 `cs_tile_bin_16x16` 生成可扩展多字 `tile_bitmasks`（无 16 项上限）；片元阶段严格只绑定 8 个只读存储缓冲以满足 WebGPU 默认上限。

---

## 2. 单一连续变形算子：16 步 RK4 $SE(2)$ SVF ODE 流

旧版 v8.0 采用的逐点 $SE(2)$ 旋量指数混合（`se2_log` / `se2_exp_apply`）已在 `verify/falsify_continuous.ts` 中被数值证伪（$160^\circ$ 弯折处 $\det(J) = -2.0946 < 0$ 发生翻折且存在 $\pm\pi$ 分支跳变）。mo2d 将骨骼、参考球与位图变形统一收敛至**单一连续变形算子**：

- 每个控制骨骼/控制柄贡献平滑空间权重 $w_i(\mathbf{x})$ 与去卷绕的角速度/线速度 $\mathbf{v}_i(\mathbf{x}) = \omega_i (\mathbf{x} - \mathbf{c}_i)^\perp + \mathbf{t}_i$。
- 对自治定常速度场 $\dot{\mathbf{x}} = \sum_i \hat{w}_i(\mathbf{x})\mathbf{v}_i(\mathbf{x})$ 在 $\tau \in [0, 1]$ 上执行 **16 步经典 RK4**（`h = 1/16`）积分，在 $[-210^\circ, +210^\circ]$ 10,000 组大角度弯折扫频中实证全局 $\min \det(J) > 0$（零糖果纸坍缩，见 `verify/falsify_continuous.ts`）。

```wgsl
fn se2_ode_flow_rk4(p0: vec2<f32>, handle_count: u32) -> vec2<f32> {
    if (handle_count == 0u) {
        return p0;
    }
    var p = p0;
    let h = 1.0 / 16.0;
    for (var step: u32 = 0u; step < RK4_STEPS; step = step + 1u) {
        let k1 = eval_svf_velocity(p, handle_count);
        let k2 = eval_svf_velocity(p + 0.5 * h * k1, handle_count);
        let k3 = eval_svf_velocity(p + 0.5 * h * k2, handle_count);
        let k4 = eval_svf_velocity(p + h * k3, handle_count);
        p = p + (h / 6.0) * (k1 + 2.0 * k2 + 2.0 * k3 + k4);
    }
    return p;
}
```

片元着色器（`shaders/v9_diffusion_fragment.wgsl`）配套逆向积分器 `se2_ode_flow_rk4_inv`（`h = -1.0 / 16.0`），用于 `MatterTexture` 的逆流纹理采样。

### 有界误差 GPU 位移缓存诚实声明
当单瓦片内活跃局部变形核超过 16 个时，GPU 可将累积变形场烘焙为 $32 \times 32$ `RG16F` 双三次 UV 位移网格。遵循公理五，该缓存**明确归类为有界误差的运行时加速层**（`L_∞` 误差由 `verify/falsify_continuous.ts` 量化监控），而非比特精确可逆的真值变更。

---

## 3. 二次有理贝塞尔求值与管状包络有效域

对于端点 $\mathbf{P}_0, \mathbf{P}_2$、控制点 $\mathbf{P}_1$ 与静态正权 `pos_weight` $w > 0$ 的 `CurveEdgeGpu`：

$$\mathbf{B}(u) = \frac{(1-u)^2 \mathbf{P}_0 + 2u(1-u) w \mathbf{P}_1 + u^2 \mathbf{P}_2}{(1-u)^2 + 2u(1-u) w + u^2}$$

- 因 $w > 0$ 静态恒正（`PosWeight.always_pos`），分母在 $[0, 1]$ 上严格为正，且在 `Stage3DMatter` 近平面透视单应变换下严格闭合（`projectPositiveWeight_exact`）。
- **管状包络有效域**：变宽胶囊笔画物理半径为 $r(u) = r_{\text{unit}} e^{\rho(u)}$，当 $|dr/ds| < 1$ 时包络无退化奇点（由 `verify/falsify_continuous.ts` 监控）；在 $|dr/ds| \ge 1$ 区间平滑退化为端点圆盘凸包，避免尖点伪影。

---

## 4. 共边面填色、双边扩散曲线与单遍渐变笔刷

1. **共边零缝隙覆盖**：相邻 `Face` 针对同一变形后的有理贝塞尔边 `edge_id` 以相反绕向符号（`forward` 与 `!forward`）求值覆盖率，边界像素覆盖和精确等于 $1.0$，杜绝底色渗漏白缝。
2. **单遍渐变笔刷（`left_rgba == right_rgba`）**：单次片元遍历同时求最近曲线参数 $u^* \in [0, 1]$ 与有向横向归一化坐标 $v = d / r(u^*) \in [-1, 1]$，实现纵向与横向连续色彩/不透明度调制，彻底消除离散笔刷贴图叠加产生的重混脏边。
3. **双边扩散曲线（`left_rgba != right_rgba`）**：标记为 `FillStyle::DiffusionHarmonic` 的封闭面在半边轮廓内求解拉普拉斯边值问题 $\Delta C = 0$（简单轮廓采用均值坐标 MVC，复杂场景采用屏幕空间多重网格 Poisson/Jacobi 松弛），按 `softness` 将左右侧色彩平滑扩散至面内。
4. **位图变形填充（`FillStyle::MatterTexture`）**：将只读 `BitmapMatter` 纹理坐标锚定于 `CurveComplex` 静息位，随同一套 `WarpDAG` SVF 流平滑变形。

---

## 5. `SceneTree` 合成、正交 `clipFace` 与四态 `BlendMode`

- **`clipFace : Option FaceId`**：仅消费目标封闭 `Face` 的内部覆盖遮罩（不接受开放边，绝不与物理碰撞体混用）。
- **极简四态 `BlendMode`**（线性预乘 RGBA，源色 $S$，目标色 $D$，节点不透明度 $\alpha \in [0, 1]$）：
  - `Normal`：$S\alpha + D(1 - S_a \alpha)$
  - `Multiply`：$(S \cdot D)\alpha + S\alpha(1 - D_a) + D(1 - S_a\alpha)$
  - `Screen`：$(S + D - S \cdot D)\alpha + D(1 - \alpha)$
  - `Add`：$\min(1,\, S\alpha + D)$
- **增量脏区渲染**：吸收净室损伤瓦片思想（见 `docs/architecture.zh-CN.md`），通过 $64 \times 32$ 瓦片脏区追踪 `Op` 差分包围盒，静态空闲帧保持 0% GPU 占用，局部编辑仅重绘受影响瓦片且与全量渲染字节一致。
