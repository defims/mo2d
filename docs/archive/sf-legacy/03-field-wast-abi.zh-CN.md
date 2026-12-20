---
type: Reference
title: "RFC-003 (v3.1 / v8.1 SF)：一元 FieldFn ABI、只读结构化存储 SSA WAST 与异构硬件双目标下沉规范"
description: 确立 mo2d-field-wast v3.1（对齐 v8.1 SF）只读结构化存储 SSA（Read-Only Storage SSA）静态校验铁律——原生支持强类型 u32 下标只读数组（read_const_vec4）与连续 uvw 采样（sample_const_lut），实现 WGSL/SIMD 零阻抗转译与自动 CPU 回退，统一 $mo2d_field_fn_v4 ABI、特征键 CoW 灵魂差分、(L => R) 降维编译及同血缘批处理核提升。
tags: [rfc-003, spec, stroke-field, v8.1, mo2d-field-wast, field-fn, read-only-storage-ssa, wast, wasm, wgsl, abi, dual-target, batch-lifting, cow-styling, effects]
status: deprecated
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-20T07:53:43Z" }
sources:
  - id: whitepaper-v8
    resource: ../whitepaper-v8.zh-CN.md
    title: "mo2d 技术白皮书 v8.1（形式化验证与数值反例门禁闭合版）"
---

[English](03-field-wast-abi.md) | **简体中文**

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# RFC-003：一元 `FieldFn` ABI、无内存纯值 SSA WAST 与异构硬件双目标下沉规范
**版本：v3.0（对齐白皮书 v6.0 SF —— Memoryless Pure-SSA 静态校验铁律与统一一元 `FieldFn` ABI）**
**模块归属：`mo2d-field-wast` | 状态：Draft Standard | 核心原则：零隐式副作用、纯值 SSA 零阻抗下沉、万物降维成线**

---

## 1. Memoryless Pure-SSA WAST 校验规则（Phase-1 GPU 下沉铁律）

任何申请自动下沉至 GPU Compute Shader（`WGSL`）显存常驻执行的 Phase-1 `FieldFn` 模块，在加载期必须通过**只读结构化存储 SSA 校验器（Read-Only Storage SSA Validator）**[^whitepaper-v8]：

1. **严禁可变线性内存写入**：字节码中禁止出现任何 `memory.size`、`memory.grow`、`*.store` 与裸字节指针双关。
2. **双通道只读结构化存储**：允许纯值寄存器、结构化无递归控制流、`f32 / i32 / v128` 向量算术，以及内置的**强类型 `u32` 下标只读向量数组** `mo2d_field::read_const_vec4`（承载 `.ttf` 字体表与 `.glb` 翼边拓扑网格）和**连续浮点 `uvw` 采样场** `mo2d_field::sample_const_lut`（承载位图、PCM 声波与视频体素流）。
3. **自动回退机制**：凡包含动态堆/可变线性内存操作（如 HarfBuzz 复杂连字状态机）或 Phase-2/3 拓扑手术（`emit_fork / emit_split / emit_erase / emit_projected_stroke`）的 `FieldFn`，校验器自动将其路由至 **CPU Wasm SIMD** 队列执行，零报错、零人工干预。
4. **环膜局域访问隔离**：无论落入 GPU 还是 CPU 目标，`FieldFn` 均只能通过 `mo2d_stroke::*` 读取当前直接父环膜引脚与局部几何测度，严禁跨膜全局 ID 检索与跨帧可变全局状态。

---

## 2. 一元 `FieldFn` 统一导入 ABI（`$mo2d_field_fn_v4`）

将外部资产统一封装于 `FieldFnHandle` 内部的只读结构化存储段，经 `read_const_vec4`（离散索引）与 `sample_const_lut`（连续插值）双通道读取：

```wast
(module $mo2d_field_fn_v4
  ;; 1A. 强类型 u32 下标随机读取只读向量数组（.ttf 字体表、.glb 三维翼边拓扑网格）
  (import "mo2d_field"  "read_const_vec4"       (func $read_vec4  (param $idx i32) (result v128)))

  ;; 1B. 连续浮点 uvw 采样只读场（RGBA 位图、PCM 音频波形、3D 视频/SDF 体素流）
  (import "mo2d_field"  "sample_const_lut"      (func $sample_lut (param $u f32) (param $v f32) (param $w f32) (result v128)))

  ;; 2. 读取当前直接父环膜引脚与局部几何（严禁越界）
  (import "mo2d_stroke" "read_pin_vec4"         (func $read_pin   (param $pin_idx i32) (result v128)))

  ;; 3. 发射 Phase-1 连续微扰（含连续深度 dz 与对数半径 drho，可直接下沉至 GPU WGSL）
  (import "mo2d_field"  "emit_push_tnzr"        (func $emit_push  (param $stroke_id i32) (param $u f32) (param $tnzr v128) (param $sigma f32)))

  ;; 4. 发射 Phase-2/3 离散拓扑与降维投影流（自动路由至 CPU Wasm SIMD）
  (import "mo2d_field"  "emit_projected_stroke" (func $emit_proj  (param $feature_key i64) (param $seg_ptr i32) (param $seg_cnt i32)))

  ;; 5. 空间代数效应向上冒泡请求（采用 tail-resumptive 同步单次恢复语义，由最近外包 Handler Loop 拦截或沙盒挂起）
  (import "mo2d_field"  "perform_spatial_effect"(func $perform    (param $effect_tag i32) (param $payload v128) (result v128)))
)
```

---

## 3. 常量查找表降维成线与特征键破壳手绘差分（CoW Soul Styling）

在 `mo2d` 中，现代字体、音频声波、位图轮廓乃至复杂三维模型（`.glb` 网格 / NURBS 曲面 / 3D SDF 体素场）均封装为一元 `FieldFn` 内部的只读 `ConstLUT`，统一遵循**降维成线泛函**：

$$\Pi_{\text{field}} : \text{FieldFn}\langle \text{ConstLUT} \rangle \times \mathbf{u}_{\text{pin}} \longrightarrow \big\{ (f_k,\; \gamma_{\text{base}, k}) \big\}_{k=1}^{N}$$

其中 $\mathbf{u}_{\text{pin}}$ 为外部控制引脚输入（排版基线弧长、音频时间窗或三维罗盘视角 $(u, v, \eta)$），$f_k \in \mathbb{N}_{64}$ 为**确定性拓扑特征键（Feature Key）**：

| 封装只读 `ConstLUT` | 一元 `FieldFn` 模块 | 确定性特征键 `f_k` 语义 | 投射至画布的一等公民 `Stroke` $\gamma_{\text{base}, k}$ |
| :--- | :--- | :--- | :--- |
| **字体文件** (`.ttf/.otf` `1D u8`) | `FontShaper.wast` (HarfBuzz) | `(char_index, contour_id)` | 字形内外环绕数闭合贝塞尔轮廓环 |
| **音频采样** (`PCM` `1D f32`) | `WaveEnvelope.wast` | `(channel_id, segment_window)` | 半径包络 $r(u)$ 编码振幅的声波轨线 |
| **位图/视频帧** (`2D/3D RGBA`) | `IsoContourTrace.wast` | `(color_layer, loop_hash)` | 色块等值线矢量化闭合环 |
| **3D 网格 / 3D SDF** (`.glb` / 体素) | **`Project3DLineArt.wast`** | `(mesh_edge_id / surface_uv_id)` | **消隐后的 2D 外轮廓线、折痕线与曲面经纬参考线** |

### 3.1 惰性求值与按需破壳手绘差分（Copy-on-Write Soul Styling）
1. **未破壳惰性态**：当人类未单独推拉某根投影笔画时，其几何完全由 `FieldFn` 实时输出决定（$\Delta_{\text{style}}(f_k) = \mathbf{0}$）。
2. **破壳注入手绘灵魂**：当人类对特征键为 $f_k$ 的投影笔画施加四维 `push`（$(dt, dn, dz, dr)$）微扰或手绘抖动肌理时，修改量在参数域 $[0, 1]$ 的局部 Frenet 标架 $(\hat{\mathbf{t}}_k, \hat{\mathbf{n}}_k)$ 下编码为**局部风格差分 $\Delta_{\text{style}}(f_k)$**：
   $$\gamma_{\text{final}, k}(u) = \gamma_{\text{base}, k}(u) + \delta t_k(u)\cdot \hat{\mathbf{t}}_k(u) + \delta n_k(u)\cdot \hat{\mathbf{n}}_k(u), \qquad z_{\text{final}, k}(u) = z_{\text{base}, k}(u) + \delta z_k(u), \qquad r_{\text{final}, k}(u) = r_{\text{base}, k}(u) \oplus \delta r_k(u)$$
3. **跨视角/跨排版差分自动继承**：当外部引脚 $\mathbf{u}_{\text{pin}}$ 改变时，$\Pi_{\text{field}}$ 重新投射无畸变基线 $\gamma'_{\text{base}, k}$，特征键 $f_k$ 绑定的手绘顿挫与深度差分 $\Delta_{\text{style}}(f_k)$ 自动沿新局部标架贴合跟随。

---

## 4. 几何线属性到 `FieldFn` 引脚绑定与 $(L \Longrightarrow R)$ 降维编译

| `FieldFn` 引脚参数类型 | 焊接普通开曲线时提取的几何值 | 焊接闭合环或游标轨时提取的几何值 |
| :--- | :--- | :--- |
| `f32`（标量） | 笔画当前总弧长 $L(\gamma_t)$（拉长短线即调大参数） | 游标点在轨线上的归一化弧长比例 $u \in [0.0, 1.0]$ |
| `(f32, f32)`（二维向量） | 有向笔画首尾位移向量 $\gamma_t(1) - \gamma_t(0)$ | 闭合环面积质心坐标 $\mathbf{c}_t = (c_x, c_y)$ |
| `v128`（`read_pin_vec4`） | 起点坐标 + 韦尔莱瞬时动量 $(\mathbf{x}_t - \mathbf{x}_{t-\Delta t})$ | 闭合环质心坐标 + 质心平移韦尔莱动量向量 |
| `ConstLUT`（`sample_const_lut`） | — | 封装于 `FieldFnHandle` 内部的只读常量查找表 / GPU Texture |

**视觉重写规则 $(L \Longrightarrow R)$ 降维编译（Desugaring）**：画布上的 $(l_L \xrightarrow{s_{\Rightarrow}} l_R)$ 环对在闭合瞬间提取原型血缘接口 $K = L \cap R$，将左环 $l_L$ 编译为瓦片 BVH 碰撞触发输入引脚，将右环 $l_R$ 编译为发射 Phase 1/2/3 严格可逆 `StrokeOp` 差分的标准 `FieldFn` 字节码。

---

## 5. 异构硬件双目标下沉与批处理向量化（Dual-Target Lowering & Batch Lifting）

创作者与 AI 统一编写硬件无关的一元纯函数 `FieldFn`；加载器运行 **Read-Only Storage SSA 静态校验器** 并按以下规则自动分流编译至最优硬件执行单元[^whitepaper-v8]：

### 5.1 基于 Pure-SSA 校验结果的 CPU / GPU 自动分流

| 静态校验判定结果 | 自动编译目标（Lowering Target） | 典型标准库芯片示例 | 数据通路与同步开销 |
| :--- | :--- | :--- | :--- |
| **无内存纯值 SSA Phase-1 算子**<br>*（零 `memory.*`/`*.load`/`*.store`、无递归；仅导入 `sample_const_lut`、`read_pin_vec4`、`emit_push_tnzr`）* | **AOT 转译为 GPU Compute Shader (`WGSL / SPIR-V`)**<br>`@compute @workgroup_size(64)` | `@seed/binder_universal_field_guide`、`ReferenceWeightField`、`env_force_streamline` | **100% 显存原地读写** `SegmentBuffer`，直通 `mo2d-field-gpu`，**0 PCIe 拷贝** |
| **含线性内存或 Phase-2/3 离散拓扑**<br>*（含线性内存访问或导入 `emit_fork` / `emit_split` / `emit_erase` / `emit_projected_stroke` / `perform_spatial_effect`）* | **JIT 编译为 CPU 原生机器码 (`Wasm SIMD 128-bit`)** | `(L => R)` 碰撞规则、`FontShaper (HarfBuzz)`、`Project3DLineArt` | 仅由输入事件或 GPU 窄带碰撞 `AtomicAppendBuffer` 按需唤醒，增量提交 `DirtyBufferSlice` |

### 5.2 同血缘批处理核提升（Batch Kernel Lifting —— 归零沙盒调用税）
严禁运行时对同一母本的 $N$ 个克隆实例发起 $N$ 次跨边界 `call_func()`。编译器在加载期自动对单实例 `eval_step(self_id)` 进行**向量化循环外提（Loop-Vectorization Lifting）**，生成一次性横扫整个 `LineageBucket` 连续内存切片的批处理内核 `eval_bucket_batch(bucket_ptr, count)`；同时，内部活体徽章子环通过父环的 64 位 `child_lineage_mask` 自动按血缘槽位绑定兄弟标量槽，实现免手动拉线的声明式 ECS 组合赋能。
