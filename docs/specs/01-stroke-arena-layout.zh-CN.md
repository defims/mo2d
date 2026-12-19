---
type: Reference
title: "RFC-001 (v3.0 / v8.0 SF)：射影笔画存储核布局、MVCC 叠层与严格可逆 StrokeOp 规范"
description: 定义线–场架构 v8.0 下对齐 64 字节缓存行的真射影对数半径曲线段 ProjectiveRationalSegment（RP^3 齐次坐标 w*x, w*y, w*ρ, w 与平面弧长解耦的连续深度 z_profile）、极简 2 位几何标志（IS_CLOSED | IS_CLIP，零特权位）、正交 MVCC 时间分支层（Committed + Overlay_k）、顶层世界环膜边界外设引脚、分段 C^0/C^1 有理样条闭合、重整三相归约、血缘平坦分桶与显存常驻增量同步规范。
tags: [rfc-001, spec, stroke-field, v8.0, mo2d-stroke, projective-segment, log-radius, mvcc, epoch-overlay, root-boundary-pins, stroke-op, reversible, elastic-membrane, field-fn, memory-layout, arena, soa, lineage-bucket, gpu-resident, xpbd, commit]
status: draft
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-19T08:37:35Z" }
sources:
  - id: whitepaper-v8
    resource: ../whitepaper-v8.zh-CN.md
    title: "mo2d 技术白皮书 v8.0（射影几何、李代数旋量场与 MVCC 完备终极版）"
---

[English](01-stroke-arena-layout.md) | **简体中文**

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# RFC-001：射影笔画存储核布局、MVCC 叠层与严格可逆 `StrokeOp` 规范
**版本：v3.0（对齐白皮书 v8.0 SF —— 64 字节 $\mathbb{R}\mathbb{P}^3$ `ProjectiveRationalSegment`、2 位纯几何标志、MVCC 时间分支层、顶层边界外设引脚与重整三相归约）**
**模块归属：`mo2d-stroke` | 状态：Draft Standard | 目标：CPU-GPU-Wasm 64 字节缓存行零拷贝对齐 & 严格可逆代数闭合**

---

## 1. 核心射影几何与拓扑数据结构（Arena SoA 布局）

为保证 GPU Compute/Fragment 瓦片裁剪与 Wasm SIMD 线性扫描的极致缓存命中率，所有笔画与闭合环采用**世代索引（Generational Arena ID）**并严格对齐 C ABI 与 64 字节 CPU Cache Line[^whitepaper-v8]。

**v3.0 核心变更（对齐白皮书 v8.0）**：
* 将旧 `RationalQuadSegment` 升级为严格 **64 字节（`1 CPU Cache Line` = `4 × vec4<f32>`）的 `ProjectiveRationalSegment`**：控制点原生栖居实射影空间 $\mathbb{R}\mathbb{P}^3$ `(w*x, w*y, w*rho, w)`，采用无界对数半径 $\rho(u) = \ln(r(u) / r_{\text{unit}})$ 保证物理半径 $r(u) = r_{\text{unit}} e^{\rho(u)} > 0$ 恒正（彻底消除韦尔莱 $r \le 0$ 翻转奇点），并将 `z_profile: [f32; 3]` 与平面欧氏弧长 `rest_arc_len: f32` 严格解耦；
* 将 `Stroke.flags` 严锁为 **2 位纯几何布尔谓词（`IS_CLOSED | IS_CLIP`）**，彻底废除 `IS_SUPERPOSITION` 及一切编辑器特权位；
* 将 AI 幽灵草稿与预测分支剥离至正交的 **MVCC 时间分支层（`MvccBranchOverlay` / `Overlay_k`）**，通过 `commit_branch(k)` 原子合入唯一确定性 `Committed` 主世界；
* 将硬件外设形式化为挂载于顶层世界环 `World_0` 的 **边界引脚（Root Boundary Pins）**，经标准 `MembranePin` 显式接线；
* 重整无锁三相归约顺序：**Phase 1 射影度量（`Push`）→ Phase 2 分段样条节点重参数化（`Split`/`Join`）→ Phase 3A 超图生灭（`Draw`/`Fork`/`Erase`）→ Phase 3B 拓扑重连与场绑定（`Snap`/`Unsnap`/`Field`）**。

```rust
#[repr(C)]
#[derive(Copy, Clone, Debug, PartialEq, Eq, Hash)]
pub struct StrokeId {
    pub index: u32,
    pub generation: u32,
}

/// 真射影对数半径二次有理贝塞尔曲线段 (v3.0 / v8.0 SF)
/// 精确占用 64 Bytes（1 条 CPU Cache Line / 4 个 vec4<f32> SIMD 寄存器）。
/// 在 RP^3 齐次求值 P_hom(u) = (X, Y, R_log, W)，透视除法得 (X/W, Y/W, rho=R_log/W)，
/// 解码物理胶囊半径 r(u) = r_unit * exp(rho) > 0 全域严格为正。
#[repr(C, align(16))]
#[derive(Copy, Clone, Debug)]
pub struct ProjectiveRationalSegment {
    pub p0_hom: [f32; 4],    // [w0 * x0, w0 * y0, w0 * rho0, w0]
    pub p1_hom: [f32; 4],    // [w1 * x1, w1 * y1, w1 * rho1, w1]
    pub p2_hom: [f32; 4],    // [w2 * x2, w2 * y2, w2 * rho2, w2]
    pub z_profile: [f32; 3], // 连续抬升深度剖面 [z0, z1, z2]，与平面欧氏弧长严格解耦
    pub rest_arc_len: f32,   // 静止态平面欧氏弧长 L = ∫ sqrt(x'^2 + y'^2) du
}

/// 一元外部纯函数场句柄（只读结构化存储 SSA）
/// 图像、PCM 音频、.ttf 字体表与 3D 资产均作为只读常量查找表（Const LUT / GPU Texture Binding）封装于内部
#[repr(C)]
#[derive(Copy, Clone, Debug)]
pub struct FieldFnHandle {
    pub module_hash: [u8; 32],
    pub compiled_fn_idx: u32,
    pub const_lut_binding: u32, // 0 = 无常量表; >0 指向只读存储段或 GPU Texture Binding
}

/// 全宇宙唯一原子实体：分段 C^0/C^1 射影有理二次样条笔画
#[repr(C)]
pub struct Stroke {
    pub id: StrokeId,
    pub parent_loop: Option<StrokeId>,   // 弹性细胞膜父环（所见即锁存真值）
    pub proto_source: Option<StrokeId>,  // 原型血缘母本指针 π: G' -> G
    pub field_fn: Option<FieldFnHandle>, // 一元只读结构化存储 SSA 场（仅闭合环可挂载）

    pub curr_seg_range: (u32, u32),      // Γ_t：当前帧射影样条段切片
    pub prev_seg_range: (u32, u32),      // Γ_{t-Δt}：历史残影样条段切片（静止态共享只读页）

    pub stiffness_k: f32,                // 语义刚度 k ∈ [0, 1]
    pub flags: u32,                      // 严格锁定 2 位纯几何标志：IS_CLOSED | IS_CLIP（零特权位）
    pub aabb: [f32; 4],                  // [min_x, min_y, max_x, max_y]（按解码半径 r = r_unit * exp(rho) 膨胀）
}

/// 查改完全一体 (Homoiconic Live World)：严格 2 个纯几何谓词位，零编辑器与分支特权位。
/// “暂停时间” = 顶层边界引脚 Clock_dt = 0；“AI 幽灵草稿” = 正交 MVCC Overlay_k 分支。
pub mod stroke_flags {
    /// 首尾几何闭合约当环谓词 (||gamma(1) - gamma(0)|| <= min(r(0), r(1)))
    pub const IS_CLOSED: u32 = 1 << 0;
    /// 内禀环内环绕数 SDF 裁剪开关（子笔画滑出 D(l) 边界时按 SDF 裁切）
    pub const IS_CLIP: u32   = 1 << 1;
    // 严禁引入：IS_GUIDE / IS_EDITOR_ONLY / IS_HIDDEN_IN_EXPORT / IS_SUPERPOSITION！
}
```

---

## 2. 顶层世界环膜边界外设引脚、虫洞引脚表与 MVCC 时间分支层

严格执行**环膜局域性公理**（禁止跨环穿透飞线），将一切硬件外设收编为顶层世界环 `World_0` 的**边界引脚**，并将 AI 候选草稿正交隔离于只读 **MVCC 时间分支叠层**[^whitepaper-v8]：

```rust
/// 挂载于顶层世界环 (World_0) 内壁的硬件外设边界引脚。
/// 彻底消灭隐式 InputEvent 总线：任意子环仅通过标准 snap 接线读取外设信号。
#[repr(u32)]
#[derive(Copy, Clone, Debug, PartialEq, Eq)]
pub enum RootBoundaryPinKind {
    ClockDt     = 0, // [dt_curr, dt_prev, wall_time_sec, 0.0]（dt_curr == 0 即自然暂停）
    StickLeft   = 1, // [dx, dy, magnitude, 0.0]（方向键 / 左摇杆意图推力矢量）
    StylusPoint = 2, // [world_x, world_y, log_pressure_rho, button_mask]
    AudioMicRms = 3, // [rms, pitch_hz, spectral_flux, 0.0]
}

/// 环壁虫洞引脚（内外笔画在宿主环膜同一参数 u* ∈ [0, 1] 处的双侧中继触点）
#[repr(C)]
pub struct MembranePin {
    pub host_loop: StrokeId,
    pub param_u: f32,                                 // 环壁归一化弧长参数位置 u* ∈ [0.0, 1.0]
    pub inner_attached: Option<(StrokeId, Endpoint)>, // 环内子线附着端点
    pub outer_attached: Option<(StrokeId, Endpoint)>, // 环外同级线或顶层边界外设引脚中继
    pub signal_val: [f32; 4],                         // 跨膜瞬时信号缓存（标量 / R^2 向量 / 效应脉冲标签）
}

/// 满足雅可比 det(J) > 0 微分同胚约束的单步高斯 RBF 位移核
#[repr(C)]
#[derive(Copy, Clone, Debug)]
pub struct RbfWarpOp {
    pub center: [f32; 2],
    pub displacement: [f32; 2],        // 强制约束 ||v|| < sqrt(e) * sigma
    pub sigma: f32,
    pub mode: WarpGaugeMode,           // Covariant(协变改造型) | Contravariant(逆变拉残影赋冲量)
}

/// 正交 MVCC 时间分支层（Epoch Overlay）：
/// 将 AI `?` 候选建议与 Committed 物理碰撞、派生光滑外包络及 child_lineage_mask 彻底隔离。
pub struct MvccBranchOverlay {
    pub branch_id: u64,
    pub base_epoch: u64,              // 锚定的 Committed 主世界只读基准纪元
    pub pending_ops: Vec<StrokeOp>,   // 在 GPU 只读幽灵通道渲染预览；通过 commit_branch(branch_id) 原子合入主世界
}
```

---

## 3. 重整无锁三相分层代数归约与弹性细胞膜不变量（Three-Phase Commit & Elastic Membrane）

帧末 `commit_frame(dt_curr, dt_prev)` 严格按以下无锁顺序归约全部已提交的 `StrokeOp`（含本帧经 `commit_branch(k)` 原子转正的 MVCC 分支）：

1. **Phase 1：射影连续度量、韦尔莱/XPBD 与 $SE(2)$ 旋量随动相（`StrokeOp::Push`）**
   * 并行汇总 `StrokeOp::Push` 四维微扰 $\sum (\Delta t, \Delta n, \Delta z, \Delta \rho)$（`prev_only = false` 双帧协变编辑；`prev_only = true` 逆变拉残影赋冲量）。由于对数半径 $\rho \in (-\infty, +\infty)$ 无边界约束，二阶韦尔莱震荡永不触碰 $r \le 0$ 奇点，解码出的物理半径 $r(u) = r_{\text{unit}} e^{\rho(u)} > 0$ 全域恒正。
   * 对 `(x, y)` 与 `rho`（及可选深度惯性 `z`）执行时间校正位置韦尔莱推进：
     $$\tilde{\mathbf{q}}_{t+\Delta t} = \mathbf{q}_t + (\mathbf{q}_t - \mathbf{q}_{t-\Delta t_{\text{prev}}})\frac{\Delta t}{\Delta t_{\text{prev}}} + \mathbf{a}_t \frac{\Delta t + \Delta t_{\text{prev}}}{2}\Delta t$$
   * 运行 4~8 次局部 XPBD 迭代：保持与深度 `z_profile` 严格解耦的平面欧氏弧长 `rest_arc_len`、同级胶囊 SDF 不重叠分离以及下述**弹性细胞膜不变量**。
   * 对全部参考线绑定血肉并行执行 120Hz **$SE(2)$ 李代数旋量指数场随动**（`se2_log` / `se2_exp_apply`，见 RFC-002 v3.0），保证 $160^\circ$ 剧烈弯折下 $\det(J) > 0$ 零焦散自交，随后交换双缓冲指针归档残影。

   ### 弹性细胞膜不变量（Phase-1 XPBD 增补约束）
   在 Phase-1 XPBD 约束松弛中，若子笔画 $s$ 锁存了 `parent_loop = Some(l)` 且未超过逃逸阈值，求解器自动施加**细胞膜单向包含约束**：
   * 当 $d_l(\mathbf{p}_s) > 0$ 时，按父环刚度 $k_l \in [0, 1]$ 双向分配修正——刚性父环（$k_l \to 1$）将子点弹回环内，柔性父环（$k_l \to 0$）如肥皂泡膜平滑外扩包裹子点。
   * **视觉包含与内存锁存指针 `parent_loop` 100% 同构不分裂，物理帧彻底零 Point-in-Loop 重判定**；单向派生光滑外包络仅为 GPU 只读视图，永不回写拓扑。

2. **Phase 2：分段有理样条节点重参数化相（`Split` / `Join`）**
   * **逆参数序齐次 `Split`（$1 \to 2$）**：对同一笔画的多处切割点 $\{u_1, \dots, u_m\}$，严格按 $1.0 > u_{(m)} > \dots > u_{(1)} > 0.0$ 从终点向起点执行 $\mathbb{R}\mathbb{P}^3$ 齐次德卡斯特里奥细分，保证前半段参数坐标绝对不漂移。
   * **无损段切片拼接 `Join`（$2 \to 1$）**：将共端点两根笔画的底层段切片直接无缝拼接（拒绝任何有损降阶拟合），保证 `Join(Split(s, u*)) ≡ s` 达成 **0.0 弧长与曲率漂移**。

3. **Phase 3：超图生灭（`3A`）与拓扑重连（`3B`）**
   * **Phase 3A（`Draw`、`Fork`、`Erase`）**：分配新样条或血缘分桶 CoW 实例（`Fork`）；由 `Erase { target, tombstone_slot }` 构建销毁吸收集 $D^-$（销毁前快照归档至 `tombstone_slot` 支持增量时间倒带 $\mathcal{U}_t = \mathcal{U}_{t+\Delta t} \ominus \delta_t$，所有命中 $D^-$ 的操作按零元吸收律 $0 \otimes \delta = 0$ 丢弃）。
   * **Phase 3B（`Snap`、`Unsnap`、`Field`）**：幂等更新端点、`MembranePin`（含顶层边界外设引脚）、`parent_loop` 指针、64 位 `child_lineage_mask` 位集与一元 `FieldFnHandle` 挂载。

---

## 4. 严格可逆的全栈唯一原语枚举（`StrokeOp`）

人类手势、顶层边界外设矢量、AI 流式笔触协议（`RFC-005`）与三相归约队列共享 **1:1 零翻译、严格可逆的 `StrokeOp` 枚举**（四对闭合可逆原语 + 声明式 `Field` 挂载）[^whitepaper-v8]：

```rust
/// 严格可逆的全栈唯一原语（v3.0 / v8.0 SF：四对闭合伴随原语 + 声明式 Field 挂载）
#[repr(C)]
#[derive(Clone, Debug)]
pub enum StrokeOp {
    // ================= Phase 1: 阿贝尔群射影度量微扰 (逆元 = -delta_tnz_rho) =================
    Push {
        target: StrokeId,
        at_u: f32,
        delta_tnz_rho: [f32; 4], // (切向 dt, 法向 dn, 连续深度 dz, 对数半径增量 drho)
        sigma_rad: f32,          // 满足 ||(dt, dn)|| < sqrt(e) * sigma 保证微分同胚
        prev_only: bool,         // false = 双帧协变改造型; true = 逆变拉残影赋冲量
    },

    // ================= Phase 2: 分段有理样条节点重参数化 (精确逆元对) =======================
    Split {
        target: StrokeId,
        at_u: f32,
        out_second_id: StrokeId,
    }, // 逆参数序 RP^3 德卡斯特里奥插点细分 (1 变 2，Join 的严格逆元)
    Join {
        first: StrokeId,
        second: StrokeId,
        merged_id: StrokeId,
    }, // 无损段切片拼接、零降阶拟合 (2 变 1，Split 的严格逆元)

    // ================= Phase 3A: 超图生灭 (借由 tombstone_slot 构成精确逆元对) ==============
    Draw {
        new_id: StrokeId,
        parent_loop: Option<StrokeId>,
        anchors: SmallVec<[IntrinsicAnchor; 4]>,
        closed: bool,
    },
    Fork {
        proto_id: StrokeId,
        new_id: StrokeId,
        parent_loop: Option<StrokeId>,
        at_anchor: IntrinsicAnchor,
    },
    Erase {
        target: StrokeId,
        tombstone_slot: u32,
    }, // 零元吸收销毁 (Draw/Fork 的严格逆元，归档至墓碑槽供增量倒带)

    // ================= Phase 3B: 拓扑重连与一元纯函数场挂载 =================================
    Snap {
        source: AttachmentSource,
        target: AttachmentTarget,
    }, // 锁存端点、MembranePin（含顶层边界外设引脚）或父环（逆元：Unsnap）
    Unsnap {
        source: AttachmentSource,
        target: AttachmentTarget,
    }, // 解除端点、引脚或父环锁存（Snap 的严格逆元）
    Field {
        host_loop: StrokeId,
        fn_handle: Option<FieldFnHandle>,
    }, // 挂载/替换/卸载只读结构化存储 SSA 一元 FieldFnHandle
}

/// MVCC 事务包装器：branch_id == None 写入 Committed；Some(k) 写入只读 Overlay_k 分支
pub struct TransactionEnvelope {
    pub envelope_id: u64,
    pub branch_id: Option<u64>, // None = Committed 主世界; Some(k) = MVCC Overlay_k（`?` 幽灵预览，直至 commit_branch(k)）
    pub op: StrokeOp,
}
```

---

## 5. 高性能物理内存布局与显存增量同步规范（ECS-Parity & GPU-Resident Memory）

为确保在十万级动态实体规模下达到与顶级原生 Archetype ECS（如 Flecs / Bevy）同级的 CPU SIMD 吞吐与零 PCIe 带宽瓶颈，`mo2d-stroke` 严格执行以下物理布局契约[^whitepaper-v8]：

### 5.1 逻辑分形树，物理血缘平坦分桶（Lineage-Bucketed Flat SoA）
严禁使用堆分配指针树（`Vec<Box<Node>>`）。源自同一 `proto_source` 的实例自动聚簇于连续**血缘分桶切片**，并由缓存行对齐头与 64 位位集索引加速（**仅统计 `Committed` 主世界实体，绝不受 MVCC `Overlay_k` 草稿污染**）：

```rust
#[repr(C, align(64))] // 严格对齐 CPU Cache Line (64 Bytes)
pub struct LineageBucketHeader {
    pub proto_id: StrokeId,            // 共享母本 ID
    pub instance_count: u32,           // 当前分桶 Committed 活跃实例数（连续紧凑排列，Swap-Remove 销毁）
    pub shared_seg_range: (u32, u32),  // 未破壳实例共享的只读母本 ProjectiveRationalSegment 切片（CoW 零复制）
    pub host_parents_ptr: u32,         // 连续紧凑的父环 ID 数组偏移（供批处理 SIMD 横扫）
    pub scalar_slots_ptr: u32,         // 连续紧凑的单 f32 弧长标量槽（纯逻辑徽章零几何变换开销）
}

/// Committed 闭合环头部 64 位血缘位集索引（O(1) 多组件组合过滤）
#[repr(C)]
pub struct LoopAccelMeta {
    /// 直接 Committed 子环（内部活体徽章组件）的母本血缘 Bloom/BitSet 掩码
    /// 查询“同时拥有 Fire + Weapon 徽章的实体”仅需单条位指令：(mask & QUERY) == QUERY
    pub child_lineage_mask: u64,
    /// 惰性烘焙的低分辨率 SDF 图集句柄（用于宏观极小尺度下的奈奎斯特渲染降级）
    pub cached_sdf_atlas_tile: u32,
    pub dirty_epoch: u32,
}
```

### 5.2 拓扑指针静默锁存铁律（由弹性细胞膜公理闭合）
严格隔离高频连续物理帧（60~240Hz）与低频离散拓扑事件：
* 在常规 Phase-1 演化帧中，内核绝对禁止通过浮点几何 Point-in-Loop 重判定组件归属，100% 直接信任锁存的 `parent_loop`、`child_lineage_mask` 与 `MembranePin` 整数索引（$O(1)$ 查询），同时由**弹性细胞膜不变量**确保视觉边界与 `parent_loop` 严格同构。
* 唯有当发生 Phase-3 `Draw`/`Fork`/`Erase`/`Snap`/`Unsnap` 提交、MVCC `commit_branch(k)` 原子合入，或 GPU 窄带碰撞监听器回报命中 `(L => R)` 规则对时，才增量更新拓扑指针与对应父环的 `child_lineage_mask`。

### 5.3 显存常驻与脏拓扑切片上传（GPU-Resident Arena & Dirty-Slice Sync）
* 双缓冲 64 字节 `ProjectiveRationalSegment` 大数组 $(\Gamma_t, \Gamma_{t-\Delta t})$ 常驻 GPU Storage Buffer，常规物理帧零 CPU $\leftrightarrow$ GPU 顶点拷贝。
* 当 CPU 端完成稀疏的 Phase-2/3 拓扑修改或 MVCC 分支合入后，仅将变更字节区间封装为 `DirtyBufferSlice { offset_bytes: u32, len_bytes: u32 }` 通过 Staging RingBuffer 增量写入显存（典型帧带宽 $< 4\,\text{KB}$）。
