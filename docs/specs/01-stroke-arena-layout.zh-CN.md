---
type: Reference
title: "RFC-001 (v5.1 SF)：笔画存储核布局、StrokeOp 事务枚举与显存常驻内存规范"
description: 定义线–场架构下唯一原子实体 Stroke、物理血缘平坦分桶（LineageBucketHeader 与 64 位 child_lineage_mask）、拓扑指针静默锁存、显存常驻 DirtyBufferSlice 增量同步、环膜引脚表、二元场负载句柄 FieldPayload、三相归约及直通 enum StrokeOp + TransactionEnvelope 事务模型。
tags: [rfc-001, spec, stroke-field, mo2d-stroke, stroke-op, memory-layout, arena, soa, lineage-bucket, gpu-resident, xpbd, commit, dsl]
status: draft
generated: { by: zcode-agent/gemini-4-hydrogen, at: "2026-12-18T09:26:00Z" }
sources:
  - id: whitepaper-v5
    resource: ../whitepaper-v5.zh-CN.md
    title: mo2d 技术白皮书 v5.1（线–场架构）
---

[English](01-stroke-arena-layout.md) | **简体中文**

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# RFC-001：笔画存储核布局、血缘平坦分桶与三相归约内存规范
**版本：v5.1 SF / v1.3（对齐 `enum StrokeOp` 直通三相队列与显存脏切片同步）**
**模块归属：`mo2d-stroke` | 状态：Draft Standard | 目标：CPU-GPU-Wasm 零拷贝对齐 & 零翻译直通协议**

---

## 1. 核心几何与拓扑数据结构（Arena SoA 布局）

为保证 GPU Compute/Fragment 瓦片裁剪与 Wasm SIMD 线性扫描的极致缓存命中率，所有笔画与闭合环采用**世代索引（Generational Arena ID）**与 C ABI 严格对齐[^whitepaper-v5]：

```rust
#[repr(C)]
#[derive(Copy, Clone, Debug, PartialEq, Eq, Hash)]
pub struct StrokeId {
    pub index: u32,
    pub generation: u32,
}

/// 二次有理贝塞尔曲线段 (Quadratic Rational Bézier Segment)
/// 精确表达直线、圆弧与任意圆锥曲线，GPU 求 SDF 具备三次方程解析根
#[repr(C, align(16))]
#[derive(Copy, Clone, Debug)]
pub struct RationalQuadSegment {
    pub p0: [f32; 2],   // 起点 (x, y)
    pub p1: [f32; 2],   // 控制点 (x, y)
    pub p2: [f32; 2],   // 终点 (x, y)
    pub w1: f32,        // 控制点有理权重 (w1 = 1.0 为标准抛物线; w1 = cos(theta/2) 为精确圆弧)
    pub r0: f32,        // 起点压感半径 r(0) >= 0
    pub r1: f32,        // 中点包络控制半径
    pub r2: f32,        // 终点压感半径 r(1) >= 0
    pub _pad: [f32; 2], // 16-byte SIMD / std140 对齐填充
}

/// SF 架构唯一原子物质实体：双缓冲带刚度有向笔画
#[repr(C)]
pub struct Stroke {
    pub id: StrokeId,
    pub parent_loop: Option<StrokeId>, // 直接空间包含父环 (构成 T_loop 森林，None 为顶层画布)
    pub proto_source: Option<StrokeId>,// 原型血缘母本指针 pi: G' -> G

    // 双缓冲曲线段切片范围（指向全局连续 SegmentBuffer，零速度寄存器）
    pub curr_seg_range: (u32, u32),    // gamma_t：当前帧骨架与半径
    pub prev_seg_range: (u32, u32),    // gamma_{t-dt}：历史残影骨架（静止态与 curr 共享只读页）

    pub stiffness_k: f32,              // 语义刚度 k ∈ [0.0, 1.0]
    pub z_timestamp: u64,              // 生成/翻转时序偏序（决定同级叠放遮挡）
    pub flags: u32,                    // bit0: IS_CLOSED_LOOP, bit1: CLIP_CHILDREN, bit2: IS_SUPERPOSITION
    pub aabb: [f32; 4],                // [min_x, min_y, max_x, max_y] 含半径 r 膨胀包围盒
}

/// 查改完全一体 (Homoiconic Live World)：零编辑器状态位。
/// “暂停编辑”仅是顶层时钟环步长信号线 delta_t = 0；“导出画面”仅是相机视口闭合环的空间取景框定。
pub mod stroke_flags {
    /// 首尾几何闭合约当环 (||gamma(1) - gamma(0)|| <= min(r0, r1)，由几何谓词自动维护)
    pub const IS_CLOSED_LOOP: u32   = 1 << 0;
    /// 环膜内部环绕数裁剪开关 (子笔画滑出 D(l) 边界时是否按 SDF 裁切消隐)
    pub const CLIP_CHILDREN: u32    = 1 << 1;
    /// 叠加候选幽灵态 (AI / 预测器投射的未坍缩半透明分支，不参与确定性物理求交)
    pub const IS_SUPERPOSITION: u32 = 1 << 2;
    // 注：严禁引入 IS_GUIDE / IS_EDITOR_ONLY / IS_HIDDEN_IN_EXPORT 等破坏查改一体的特权位！
}
```

---

## 2. 环膜局域引脚表与二元外部场负载（Membrane & Binary FieldPayloads）

严格执行**环膜局域性公理**（禁止跨环穿透飞线）与**二元外部负载坍缩**[^whitepaper-v5]：

```rust
/// 环壁虫洞引脚（内外笔画在父环膜同一参数 u* ∈ [0, 1] 处的双侧中继触点）
#[repr(C)]
pub struct MembranePin {
    pub host_loop: StrokeId,
    pub param_u: f32,                  // 环壁归一化弧长参数位置 u* ∈ [0.0, 1.0]
    pub inner_attached: Option<(StrokeId, Endpoint)>, // 环内子线附着端点
    pub outer_attached: Option<(StrokeId, Endpoint)>, // 环外同级线附着端点
    pub signal_val: [f32; 4],          // 跨膜瞬时信号缓存（标量 / R^2 向量 / 效应脉冲标签）
}

/// 唯一允许的二元外部高密度只读场负载（挂载于闭合环实体）
pub enum FieldPayload {
    None,
    /// D 维连续采样张量场 [0,1]^D -> R^C (D=1: PCM音频/TTF字体/3D翼边网格; D=2: 图像; D=3: 视频/3D SDF)
    TensorBuffer {
        tensor_id: u32,
        dims: u8,                      // 1, 2, or 3
        channels: u8,                  // 1..=4
        rbf_inv_chain: Vec<RbfWarpOp>, // 用于 D=2 图像无折叠逆流形采样的历史高斯形变链
    },
    /// 无状态纯函数场算子芯片 (含由 L => R 视觉规则降维编译出的字节码)
    WastFn {
        module_hash: [u8; 32],
        compiled_fn_idx: u32,
    },
}

/// 满足雅可比 det(J) > 0 微分同胚约束的单步高斯 RBF 位移核
#[repr(C)]
#[derive(Copy, Clone)]
pub struct RbfWarpOp {
    pub center: [f32; 2],
    pub displacement: [f32; 2],        // 强制约束 ||v|| < sqrt(e) * sigma
    pub sigma: f32,
    pub mode: WarpGaugeMode,           // Covariant(协变改造型) | Contravariant(逆变拉残影赋冲量)
}
```

---

## 3. 三相分层代数归约流水线（Three-Phase Stratified Commit）

帧末演化算子 `commit_frame(dt_curr, dt_prev)` 严格按以下无锁三相顺序归约全场 `TransactionEnvelope`（`StrokeOp`），正式将旧称 `Splice` 拆解为纯 Phase-2 的 `Snap` 与纯 Phase-3 的 `Cut`：

1. **Phase 1：阿贝尔群连续几何相（`StrokeOp::Push` & XPBD）**
   * 并行汇总 `StrokeOp::Push` 协变位移 $\sum \Delta \gamma_{\text{cov}}$（同步加至 `curr` 与 `prev`）与物理力冲量 $\sum \mathbf{a}_t$，以及 `prev_only = true` 对应 `.prev` 残影逆变弹弓冲量。
   * 执行时间校正位置韦尔莱推进：
     $$\tilde{\mathbf{p}}_{t+\Delta t} = \mathbf{p}_t + (\mathbf{p}_t - \mathbf{p}_{t-\Delta t_{\text{prev}}})\frac{\Delta t}{\Delta t_{\text{prev}}} + \mathbf{a}_t \frac{\Delta t + \Delta t_{\text{prev}}}{2}\Delta t$$
   * 运行 4~8 次迭代的局部 XPBD 投影：满足弧长保持约束（权重正比于有效刚度 $k_{\text{eff}}(z)$）与同级胶囊 SDF 不重叠分离；最后交换双缓冲指针完成残影归档。

2. **Phase 2：连接半格单调生长相（`Draw`、`Fork`、`Snap`）**
   * 幂等合并所有 `StrokeOp::Draw`、`StrokeOp::Fork` 与新增 `StrokeOp::Snap` 端点/虫洞引脚/父环附着。
   * 若 `Fork` 命中尚未解冻的宏观烘焙字体字符，触发 Copy-on-Write 转曲展开。

3. **Phase 3：偏序流形切分与零元吸收相（`Cut`）**
   * **零元吸收**：由 `StrokeOp::Cut { target, at_u: None }` 构建本帧销毁实体哈希集 $D^-$；凡目标属于 $D^-$ 的一切局部形变、吸附或切分指令直接丢弃（$0 \otimes \delta = 0$）。
   * **逆参数序切分**：对同一笔画上的多处 `StrokeOp::Cut { target, at_u: Some(u) }` 横截切割点 $\{u_1, \dots, u_m\}$，严格按 $1.0 > u_{(m)} > \dots > u_{(1)} > 0.0$ 从终点向起点依次执行德卡斯特里奥（De Casteljau）贝塞尔细分，保证前半段尚未切分的参数坐标绝对不发生漂移。

---

## 4. 内核事务枚举与三相队列直通规范（`StrokeOp` & `TransactionEnvelope`）

在 `mo2d-stroke` 存储核中，实现内存结构体与 AI/手势序列化文本的 1:1 零转换直通：

```rust
/// 全栈唯一原子事务原语：同时作为手势编译器输出、AI 笔触反序列化目标与三相归约核输入
#[repr(C)]
#[derive(Clone, Debug)]
pub enum StrokeOp {
    // ================= Phase 1: 阿贝尔群连续几何微扰 (GPU Compute 常驻归约) =================
    /// 场推微扰：prev_only=false 为双帧协变改造型/调半径；prev_only=true 为逆变拉残影赋韦尔莱冲量
    Push {
        target: StrokeId,
        at_u: f32,
        delta_tnr: [f32; 3], // (切向位移 dt, 法向位移 dn, 半径增量 dr)
        sigma_rad: f32,      // 强制满足 ||(dt, dn)|| < sqrt(e) * sigma 保证微分同胚无折叠
        prev_only: bool,
    },

    // ================= Phase 2: 连接半格单调生长 (ACI 幂等并集) =================
    /// 原生落线：穿过关键锚点由最小曲率能量样条自动拟合为 C^1 二次有理贝塞尔曲线段
    Draw {
        new_id: StrokeId,
        parent_loop: Option<StrokeId>,
        guide_basis: Option<StrokeId>,
        anchors: SmallVec<[IntrinsicAnchor; 4]>,
        closed: bool,
    },
    /// 原型克隆：零拷贝共享母本曲线切片 (CoW)，自动继承并更新父环 child_lineage_mask 位集
    Fork {
        proto_id: StrokeId,
        new_id: StrokeId,
        parent_loop: Option<StrokeId>,
        at_anchor: IntrinsicAnchor,
    },
    /// 磁吸锁存：建立端点附着、环壁虫洞引脚双侧中继或移入新父环作用域
    Snap {
        source: AttachmentSource,
        target: AttachmentTarget,
    },

    // ================= Phase 3: 拓扑消解与零元吸收 (确定性逆序执行) =================
    /// 横截切分与销毁：at_u = None 时进入销毁零元集 D^- 吸收一切局部修改；
    /// at_u = Some(u) 时按 1.0 > u_(m) > ... > u_(1) > 0.0 逆参数序执行德卡斯特里奥细分
    Cut {
        target: StrokeId,
        at_u: Option<f32>,
    },
}

/// 叠加态事务包装器：is_ghost = true 时对应 `?` 前缀渲染为呼吸虚线，收到 `pick` 时原子转正
pub struct TransactionEnvelope {
    pub envelope_id: u64,
    pub is_ghost: bool,      // true => ?push / ?draw / ?fork / ?snap / ?cut
    pub op: StrokeOp,
}
```

---

## 5. 高性能物理内存布局与显存增量同步规范（ECS-Parity & GPU-Resident Memory）

为确保分形闭合环拓扑 $\mathcal{T}_{\text{loop}}$ 在十万级动态实体规模下达到与顶级原生 Archetype ECS（如 Flecs / Bevy）同级的 CPU SIMD 吞吐与零 PCIe 带宽瓶颈，`mo2d-stroke` 严格执行以下物理布局契约[^whitepaper-v5]：

### 5.1 逻辑分形树，物理血缘平坦分桶（Lineage-Bucketed Flat SoA）
严禁使用堆分配指针树（`Vec<Box<Node>>`）。所有通过 `Fork` 派生自同一原型母本 `proto_source` 的笔画/子环实例，在底层物理 Arena 中自动聚簇于连续的**血缘分桶切片（Lineage Bucket Slice）**，并附带 `child_lineage_mask` 位集加速头：

```rust
#[repr(C, align(64))] // 严格对齐 CPU Cache Line (64 Bytes)
pub struct LineageBucketHeader {
    pub proto_id: StrokeId,            // Shared / 共享母本 ID
    pub instance_count: u32,           // 当前分桶活跃实例数（连续紧凑排列，Swap-Remove 销毁）
    pub shared_seg_range: (u32, u32),  // 未破壳实例共享的只读母本曲线段切片（CoW 零顶点复制）
    pub host_parents_ptr: u32,         // 连续紧凑的父环 ID 数组偏移（供批处理 SIMD 横扫）
    pub scalar_slots_ptr: u32,         // 连续紧凑的单 f32 弧长标量槽（纯逻辑徽章零几何变换开销）
}

/// 闭合环头部新增 64 位血缘位集索引（O(1) 多组件组合过滤）
#[repr(C)]
pub struct LoopAccelMeta {
    /// 直接子环（内部活体徽章组件）的母本血缘 Bloom/BitSet 掩码
    /// 查询“同时拥有 Fire + Weapon 徽章的实体”仅需单条位指令：(mask & QUERY) == QUERY
    pub child_lineage_mask: u64,
    /// 惰性烘焙的低分辨率 SDF 图集句柄（用于宏观极小尺度下的奈奎斯特渲染降级）
    pub cached_sdf_atlas_tile: u32,
    pub dirty_epoch: u32,
}
```

### 5.2 拓扑指针静默锁存铁律（Topological Latching）
严格隔离高频连续物理帧（60~240Hz）与低频离散拓扑事件：
* 在常规 Phase-1 演化帧中，内核绝对禁止通过浮点几何包含求交（Point-in-Loop）去动态判定组件归属，100% 直接信任锁存的 `parent_loop`、`child_lineage_mask` 与 `MembranePin` 整数索引（查询开销严格为 $O(1)$，且彻底免疫物理运动与浮点舍入误差导致的组件误挂载）。
* 唯有当发生 Phase-2/3 `Snap` / `Cut` 提交（或 `pick` 幽灵转正），或 GPU 窄带碰撞监听器回报命中 `(L => R)` 规则对时，才增量更新拓扑指针并翻转对应父环的 `child_lineage_mask`。

### 5.3 显存常驻与脏拓扑切片上传（GPU-Resident Arena & Dirty-Slice Sync）
* 双缓冲控制点大数组 `SegmentBuffer` $(\gamma_t, \gamma_{t-\Delta t})$ 常驻 GPU Storage Buffer，常规物理帧零 CPU $\leftrightarrow$ GPU 顶点拷贝。
* 当 CPU 端完成稀疏的 Phase-2/3 拓扑增删或切分后，仅将变更区间封装为 `DirtyBufferSlice { offset_bytes: u32, len_bytes: u32 }` 通过 Staging RingBuffer 增量写入显存（典型帧带宽 $< 4\,\text{KB}$）。
