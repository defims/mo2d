---
type: Reference
title: "RFC-001：双缓冲拓扑存储核与三相代数归约内存规范"
description: 定义双缓冲有向笔画、环膜引脚表、二元负载句柄与三相分层代数归约的精确 Rust #[repr(C)] 零拷贝 CPU-GPU-Wasm 内存布局，以及面向 AI 的高密度原型差分 S-DSL 协议。
tags: [rfc-001, spec, memory-layout, arena, xpbd, commit, dsl]
status: draft
generated: { by: zcode-agent/gemini-4-hydrogen, at: "2026-12-17T08:01:16Z" }
sources:
  - id: whitepaper-v4
    resource: ../whitepaper-v4.zh-CN.md
    title: mo2d 技术白皮书 v4.2
---

[English](01-kernel-data-layout.md) | **简体中文**

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# RFC-001：双缓冲拓扑存储核与三相代数归约内存规范
**模块归属：`mo2d-core / store` | 状态：Draft Standard | 目标：CPU-GPU-Wasm 零拷贝对齐 & AI 极简协议**

---

## 1. 核心几何与拓扑数据结构（Arena SoA 布局）

为保证 GPU Compute/Fragment 瓦片裁剪与 Wasm SIMD 线性扫描的极致缓存命中率，所有笔画与闭合环采用**世代索引（Generational Arena ID）**与 C ABI 严格对齐[^whitepaper-v4]：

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

/// 唯一物质实体：双缓冲带刚度有向笔画
#[repr(C)]
pub struct RibbonStroke {
    pub id: StrokeId,
    pub parent_loop: Option<StrokeId>, // 直接空间包含父环 (构成 T_loop 森林，None 为顶层画布)
    pub proto_source: Option<StrokeId>,// 原型血缘母本指针 pi: G' -> G

    // 双缓冲曲线段切片范围（指向全局连续 SegmentBuffer，零速度寄存器）
    pub curr_seg_range: (u32, u32),    // gamma_t：当前帧骨架与半径
    pub prev_seg_range: (u32, u32),    // gamma_{t-dt}：历史残影骨架（静止态与 curr 共享只读页）

    pub stiffness_k: f32,              // 语义刚度 k ∈ [0.0, 1.0]
    pub z_timestamp: u64,              // 生成/翻转时序偏序（决定同级叠放遮挡）
    pub flags: u32,                    // bit0: IS_CLOSED_LOOP, bit1: CLIP_CHILDREN, bit2: IS_GHOST
    pub aabb: [f32; 4],                // [min_x, min_y, max_x, max_y] 含半径 r 膨胀包围盒
}
```

---

## 2. 环膜局域引脚表与二元外部负载（Membrane & Binary Payloads）

严格执行 v4.2 环膜局域性公理（禁止跨环穿透飞线）与二元外部负载坍缩[^whitepaper-v4]：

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

/// 唯一允许的二元外部高密度只读负载（挂载于闭合环实体）
pub enum LoopPayload {
    None,
    /// D 维连续采样张量场 [0,1]^D -> R^C (D=1: PCM音频/TTF字体字节; D=2: 图像; D=3: 视频流)
    TensorBuffer {
        tensor_id: u32,
        dims: u8,                      // 1, 2, or 3
        channels: u8,                  // 1..=4
        rbf_inv_chain: Vec<RbfWarpOp>, // 用于 D=2 图像无折叠逆流形采样的历史高斯形变链
    },
    /// 无状态纯函数算子芯片 (含由 L => R 视觉规则降维编译出的字节码)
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

帧末演化算子 `commit_frame(dt_curr, dt_prev)` 严格按以下无锁三相顺序归约全场 `EffectDelta`：

1. **Phase 1：阿贝尔群连续几何相（Abelian Displacement & XPBD）**
   * 并行汇总每个控制点的协变位移 $\sum \Delta \gamma_{\text{cov}}$（同步加至 `curr` 与 `prev`）与物理力冲量 $\sum \mathbf{a}_t$。
   * 执行时间校正位置韦尔莱推进：
     $$\tilde{\mathbf{p}}_{t+\Delta t} = \mathbf{p}_t + (\mathbf{p}_t - \mathbf{p}_{t-\Delta t_{\text{prev}}})\frac{\Delta t}{\Delta t_{\text{prev}}} + \mathbf{a}_t \frac{\Delta t + \Delta t_{\text{prev}}}{2}\Delta t$$
   * 运行 4~8 次迭代的局部 XPBD 投影：满足弧长保持约束（权重正比于有效刚度 $k_{\text{eff}}(z)$）与同级胶囊 SDF 不重叠分离；最后交换双缓冲指针完成残影归档。

2. **Phase 2：连接半格单调生长相（Join-Semilattice Growth）**
   * 幂等合并所有 `Inject(Stroke)`、`Fork(ProtoId, Transform)` 与新增端点附着 `Weld(A, B)`。
   * 若 `Fork` 命中尚未解冻的宏观烘焙字体字符，触发 Copy-on-Write 转曲展开。

3. **Phase 3：偏序流形切分与零元吸收相（Ordered Split & Zero Absorption）**
   * **零元吸收**：构建本帧销毁实体哈希集 $D^-$；凡目标属于 $D^-$ 的一切局部形变、焊接或切分指令直接丢弃（$0 \otimes \delta = 0$）。
   * **逆参数序切分**：对同一笔画上的多处横截切割点 $\{u_1, \dots, u_m\}$，严格按 $1.0 > u_{(m)} > \dots > u_{(1)} > 0.0$ 从终点向起点依次执行德卡斯特里奥（De Casteljau）贝塞尔细分，保证前半段尚未切分的参数坐标绝对不发生漂移。

---

## 4. AI 一等公民读写协议（Compact Prototype-Diff DSL）

AI 无需读写海量浮点顶点，直接通过高密度差分文本流与存储核双向同步：

```lisp
;; AI 读取与输出的同构 S-DSL 示例：抄一个青蛙母本，捏胖肚子，焊接跳跃音效环
(tx (frame 1042)
  (fork $frog_01 (from @seed/amphibian_base) (at 120.0 340.0))
  (morph $frog_01/belly (mode covariant) (rbf (center 125.0 350.0) (vec 18.0 6.0) (sigma 32.0)))
  (fork $sfx_jump (from @seed/synth_boing) (into $frog_01))
  (splice (weld $frog_01/pin_ground_hit -> $sfx_jump/pin_trigger))
  ;; AI 投射的半透明幽灵建议分支（等待人类 Collapse 点选）
  (ghost $opt_wings (prob 0.84)
    (fork $w (from @seed/bat_wings) (into $frog_01))))
```
