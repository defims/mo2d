---
type: Reference
title: "RFC-003 (v5.0 SF)：纯函数 WAST 场 ABI、张量降维成线与异构硬件双目标下沉规范"
description: 确立 mo2d-field-wast 纯函数 WastFn 沙盒契约（统一 mo2d_stroke::* 只读查询与 mo2d_field::emit_* 增量发射）、通用张量降维成线泛函、确定性特征锚点破壳手绘差分继承（CoW Soul Styling）、几何引脚绑定、(L => R) 降维编译，以及 GPU/CPU 异构双目标分流编译与同血缘批处理核提升。
tags: [rfc-003, spec, stroke-field, mo2d-field-wast, wast, wasm, wgsl, abi, dual-target, batch-lifting, tensor-to-stroke, cow-styling, effects]
status: draft
generated: { by: zcode-agent/gemini-4-hydrogen, at: "2026-12-18T07:25:00Z" }
sources:
  - id: whitepaper-v5
    resource: ../whitepaper-v5.zh-CN.md
    title: mo2d 技术白皮书 v5.0（线–场架构）
---

[English](03-field-wast-abi.md) | **简体中文**

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# RFC-003：纯函数 WAST 场 ABI、张量降维成线与异构双目标下沉规范
**版本：v5.0 SF（对齐 `mo2d-field-wast`、`mo2d_stroke::*` / `mo2d_field::emit_*` ABI 与异构双目标下沉）**
**模块归属：`mo2d-field-wast` | 状态：Draft Standard | 核心原则：零隐式副作用、万物降维成线、零沙盒调用税下沉**

---

## 1. 纯函数沙盒铁律（Pure Functional Sandbox Contract）

所有挂载于闭合环的 `WastFn` 场算子芯片在加载期必须通过静态字节码校验器（Validator）[^whitepaper-v5]：

1. **禁止可变静态全局内存**：禁止跨帧持久化线性内存写入（帧内临时栈在 `eval` 返回后清零），杜绝隐藏内部状态。
2. **环膜局域访问限制（`mo2d_stroke::*`）**：`WastFn` 只能通过 `mo2d_stroke::*` 读取宿主闭合环外壁已连接的**输入膜引脚**、绑定的只读 `TensorBuffer` 句柄及直接子笔画的当前几何测度，无权通过全局 ID 越界检索外部世界。
3. **输出唯差分与投影流（`mo2d_field::emit_*`）**：一切对世界的改变只能通过标准 `mo2d_field::emit_*` 接口向三相归约流水线发射效应脉冲或投影笔画流。

---

## 2. 高维/异构张量降维成线公理（Universal Tensor-to-Stroke Projection）

在 `mo2d` 中，现代字体、音频声波、位图轮廓乃至复杂三维模型（`.glb` 网格 / NURBS 曲面 / 3D SDF 体素场）在数学本质上完全同构，统一遵循**“张量降维成线泛函”**：

$$\Pi_{\text{wast}} : \text{TensorBuffer}\langle D, C \rangle \times \mathbf{u}_{\text{pin}} \longrightarrow \big\{ (f_k,\; \gamma_{\text{base}, k}) \big\}_{k=1}^{N}$$

其中 $\mathbf{u}_{\text{pin}}$ 为外部控制引脚输入（如排版基线弧长、音频时间窗、或三维罗盘视角参数 $(u, v, \eta)$），$f_k \in \mathbb{N}_{64}$ 为**确定性拓扑特征键（Feature Key）**：

| 外部只读 `TensorBuffer` | 降维纯函数芯片 `WastFn` | 确定性特征键 `f_k` 语义 | 投射至画布的一等公民 `Stroke` $\gamma_{\text{base}, k}$ |
| :--- | :--- | :--- | :--- |
| **字体文件** (`.ttf/.otf` `1D u8`) | `FontShaper.wast` (HarfBuzz) | `(char_index, contour_id)` | 字形内外环绕数闭合贝塞尔轮廓环 |
| **音频采样** (`PCM` `1D f32`) | `WaveEnvelope.wast` | `(channel_id, segment_window)` | 半径包络 $r(u)$ 编码振幅的声波轨线 |
| **位图/视频帧** (`2D/3D RGBA`) | `IsoContourTrace.wast` | `(color_layer, loop_hash)` | 色块等值线矢量化闭合环 |
| **3D 网格 / 3D SDF** (`.glb` / 体素) | **`Project3DLineArt.wast`** | `(mesh_edge_id / surface_uv_id)` | **消隐后的 2D 外轮廓线、折痕线与曲面经纬参考线** |

### 2.1 惰性求值与按需破壳手绘差分（Copy-on-Write Soul Styling）
由 $\Pi_{\text{wast}}$ 投射出的线条绝非“不可编辑的死板预览图”，而是支持**基线动态重算 + 手绘灵魂差分叠加**的活体笔画：

1. **未破壳惰性态**：当人类未单独推拉某根投影笔画时，其几何完全由芯片实时输出决定（$\Delta_{\text{style}}(f_k) = \mathbf{0}$）。
2. **破壳注入手绘灵魂**：当人类对特征键为 $f_k$ 的投影笔画施加 `push` 推拉变形、压感半径 $r(u)$ 粗细捏塑或手绘抖动肌理时，修改量在参数域 $[0, 1]$ 的局部 Frenet 切法向标架 $(\hat{\mathbf{t}}_k, \hat{\mathbf{n}}_k)$ 下被编码为**局部风格差分 $\Delta_{\text{style}}(f_k)$**：
   $$\gamma_{\text{final}, k}(u) = \gamma_{\text{base}, k}(u) + \delta t_k(u)\cdot \hat{\mathbf{t}}_k(u) + \delta n_k(u)\cdot \hat{\mathbf{n}}_k(u), \qquad r_{\text{final}, k}(u) = r_{\text{base}, k}(u) \oplus \delta r_k(u)$$
3. **跨视角/跨排版差分自动继承**：当外部引脚 $\mathbf{u}_{\text{pin}}$ 改变时，$\Pi_{\text{wast}}$ 重新投射出精确不走样的新透视基线 $\gamma'_{\text{base}, k}$，而特征键 $f_k$ 绑定的手绘笔触顿挫与弧度微调 $\Delta_{\text{style}}(f_k)$ **自动沿新局部标架贴合跟随**！

---

## 3. 几何线属性到 WAST 引脚的标准绑定表

| WAST 引脚参数类型 | 焊接普通开曲线时提取的几何值 | 焊接闭合环或游标轨时提取的几何值 |
| :--- | :--- | :--- |
| `f32`（标量） | 笔画当前总弧长 $L(\gamma_t)$（拉长短线即调大参数） | 游标点在轨线上的归一化弧长比例 $u \in [0.0, 1.0]$ |
| `(f32, f32)`（二维向量） | 有向笔画首尾位移向量 $\gamma_t(1) - \gamma_t(0)$ | 闭合环面积质心坐标 $\mathbf{c}_t = (c_x, c_y)$ |
| `(f32, f32, f32, f32)`（动量态） | 起点坐标 + 韦尔莱瞬时动量 $(\mathbf{x}_t - \mathbf{x}_{t-\Delta t})$ | 闭合环质心坐标 + 质心平移韦尔莱动量向量 |
| `TensorHandle (i32)` | — | 宿主环或输入环绑定的只读 `TensorBuffer<D, C>` 句柄 |

---

## 4. 视觉重写规则 $(L \Longrightarrow R)$ 降维编译与 SF 宿主 ABI

1. **视觉规则降维编译（Desugaring）**：画布上的 $(l_L \xrightarrow{s_{\Rightarrow}} l_R)$ 环对在闭合瞬间自动提取原型血缘接口 $K = L \cap R$，将左环 $l_L$ 编译为瓦片 BVH 碰撞触发输入引脚，将右环 $l_R$ 编译为发射 Phase 1/2/3 差分的标准 `WastFn` 字节码。
2. **SF 标准宿主 ABI（`mo2d_stroke` + `mo2d_field`）**：

```wast
(module $mo2d_sf_abi
  ;; 环膜局域只读笔画测度与张量采样（严禁跨膜全局读）
  (import "mo2d_stroke" "read_tensor_bytes"     (func $read_bytes       (param $h i32) (param $off i32) (param $dst i32) (param $len i32)))
  (import "mo2d_stroke" "sample_tensor_nd"      (func $sample_nd        (param $h i32) (param $u f32) (param $v f32) (param $w f32) (result v128)))
  (import "mo2d_stroke" "eval_ref_loop_sdf"     (func $ref_sdf          (param $loop_id i32) (param $x f32) (param $y f32) (result f32)))

  ;; 投射带确定性特征键 f_k 的降维基线笔画（内核自动叠加该 f_k 已有的破壳手绘差分 Δ_style）
  (import "mo2d_field"  "emit_projected_stroke" (func $emit_proj_stroke (param $feature_key i64) (param $seg_ptr i32) (param $seg_count i32) (param $k f32)))

  ;; 空间代数效应向上冒泡请求（由最近外包 Handler Loop 拦截重载或沙盒挂起）
  (import "mo2d_field"  "perform_spatial_effect"(func $perform          (param $effect_tag i32) (param $payload v128) (result v128)))
)
```

---

## 5. 异构硬件双目标下沉与批处理向量化（Dual-Target Lowering & Batch Lifting）

创作者与 AI 统一编写硬件无关的标准纯函数 `WastFn`；加载器通过静态扫描模块的导入表，将其自动分流编译至最优硬件执行单元[^whitepaper-v5]：

### 5.1 基于三相签名的 CPU / GPU 自动分流

| 芯片静态特征判定 | 自动编译目标（Lowering Target） | 典型标准库芯片示例 | 数据通路与同步开销 |
| :--- | :--- | :--- | :--- |
| **纯 Phase-1 连续算子**<br>*（仅导入 `mo2d_field::emit_covariant_offset` / `emit_weighted_delta` / `emit_verlet_impulse`，无拓扑增删与外部 IO）* | **AOT 转译为 GPU Compute Shader (`WGSL / SPIR-V`)**<br>`@compute @workgroup_size(64)` | `@seed/binder_universal_field_guide`、`ReferenceWeightField`、`env_force_streamline` | **100% 显存原地读写** `SegmentBuffer`，直通 `mo2d-field-gpu`，**0 PCIe 拷贝** |
| **含 Phase-2/3 离散拓扑或重状态机**<br>*（导入 `mo2d_field::emit_fork` / `emit_cut` / `emit_projected_stroke` / `perform_spatial_effect`）* | **JIT 编译为 CPU 原生机器码 (`Wasm SIMD 128-bit`)** | `(L => R)` 碰撞规则、`FontShaper (HarfBuzz)`、`Project3DLineArt` | 仅由输入事件或 GPU 窄带碰撞 `AtomicAppendBuffer` 按需唤醒，增量提交 `DirtyBufferSlice` |

*（注：因 RFC-003 严格禁止递归、动态堆分配与裸指针别名，`WastFn` 的结构化 S-表达式 AST 到 WGSL 计算着色器 AST 具备严格的一一映射线性转译复杂度。）*

### 5.2 同血缘批处理核提升（Batch Kernel Lifting —— 归零沙盒调用税）
严禁运行时对同一母本的 $N$ 个克隆实例发起 $N$ 次跨边界 `call_func()`。编译器在加载期自动对单实例 `eval_step(self_id)` 进行**向量化循环外提（Loop-Vectorization Lifting）**，生成一次性横扫整个 `LineageBucket` 连续内存切片的批处理内核 `eval_bucket_batch(bucket_ptr, count)`；同时，内部活体徽章子环（Active Badges）通过父环的 64 位 `child_lineage_mask` 自动按血缘槽位绑定兄弟标量槽，实现免手动拉线的声明式 ECS 组合赋能。
