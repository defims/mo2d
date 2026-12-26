---
type: Design Document
title: "RFC-001 (v9.0)：CurveComplex 内存布局、归纳 SceneTree、WorldMachine 与三元 Op"
description: mo2d v9.0 公理一、二、四的底层工程规范——纯二维共边半边 CurveComplex、静态正权 PosWeight > 0、双边色 BilateralColor、内禀无环 SceneTree、WorldMachine 不变量及三元平权 Op（Deform / Edit / Branch）。
tags: [rfc-001, v9.1, v9.0, curve-complex, half-edge, scene-tree, world-machine, op, mvcc, arena, sparse-track, zh-CN]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-25T15:11:37Z" }
sources:
  - id: whitepaper-v9
    resource: /whitepaper-v9.zh-CN.md
    title: "本 bundle:技术白皮书 v9.0"
---

[English](01-curve-complex-and-scene-layout.md) | **简体中文**

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# RFC-001 (v9.0)：`CurveComplex` 内存布局、归纳 `SceneTree`、`WorldMachine` 与三元 `Op`

**状态：** 生效规范（`v9.0`） | **形式化镜像：** `formal/Mo2dV9/{CurveComplex,SceneTree,CoCreateAndCaps,WorldMachine}.lean`[^whitepaper-v9]

---

## 1. 正交 `WorldState` 分区

规范世界真值严格切分为互不耦合的正交存储（MVCC 候选分支保存在包裹 `WorldState` 的 `MvccWorld` 中）：

```rust
pub struct WorldState {
    pub complex: CurveComplex,                         // 公理一：纯二维几何真值 (V, E, F)
    pub scene: SceneNode,                              // 公理二：内禀无环归纳合成树
    pub matters: Vec<Matter>,                          // 公理三：无形高维驱动体
    pub warp_edges: Vec<WarpEdge>,                     // 公理三：无环 WarpDAG 边
    pub warp_rank: BTreeMap<MatterId, u32>,            // 公理三：拓扑秩缓存
    pub assets: Vec<EncapsulatedAsset>,                // 公理四：封装资产（Builder/Driver）
    pub public_ports: Vec<PortSpec>,                   // 公理四：顶层公开端口声明
    pub port_values: BTreeMap<PortId, Scalar>,         // 公理四：当前端口值
    pub vertex_topo_epoch: BTreeMap<VertexId, Epoch>,  // 公理四：逐顶点拓扑纪元
    pub edge_topo_epoch: BTreeMap<EdgeId, Epoch>,      // 公理四：逐边拓扑纪元
    pub human_protected: BTreeSet<VertexId>,           // 公理四：人类保护顶点集合
    pub human_protected_keyframes: BTreeSet<KeyframeAddress>, // 公理四：人类保护关键帧集合
    pub exact_3d_residuals: BTreeMap<VertexId, ProtectedResidual>,
    pub op_log: Vec<WorldOp>,
}
```

任何几何结构体均**不携带**图层父指针、裁剪标志位或编辑器特权位。

---

## 2. 公理一 —— `CurveComplex` SoA / 内存池布局

> **实现说明（CPU 预言机 vs. GPU 打包）：** 下方 `#[repr(C)]` `f32` 结构体描述的是**目标 GPU 紧凑缓冲布局**（`mo2d-gpu`）。确定性 CPU 预言机（`crates/mo2d-core/src/{curve_complex,world_machine}.rs`）1:1 镜像 `formal/Mo2dV9/`，采用精确整数毫单位（`Scalar = i64`）、内联 `BilateralColor`（`[f64; 4]`），并将 MVCC 分支叠层管理在包裹 `WorldState` 的 `MvccWorld` 中。

### 2.1 双缓冲顶点 `Vertex`（`32 字节`，32 字节对齐）
边通过引用 `VertexId` 共享端点，原生支持 T 型与 Y 型节点而无须复制顶点：

```rust
#[repr(C, align(32))]
pub struct VertexRecord {
    pub x: f32, pub y: f32, pub rho: f32,                // 当前状态（位置 + 无界对数半径）
    pub prev_x: f32, pub prev_y: f32, pub prev_rho: f32, // 快照/拉格朗日历史状态
    pub topo_epoch: u32,                                  // 逐顶点单调递增拓扑纪元
    pub flags: u32,                                       // 保留位（0；零特权位）
}
```

物理半宽通过 $r = r_{\text{unit}} e^{\rho} > 0$ 解码，任意加性拖拽或物理冲量都不会产生负半径或零半径奇点。

### 2.2 带静态正权 `PosWeight > 0` 与双边色 `BilateralColor` 的 `CurveEdge`（`64 字节 = 1 缓存行`）
每条边是带**静态严格正有理权**（$w > 0$，彻底移除 $w$ 上的冗余二阶动力学）与双端双侧颜色纤维的二次有理贝塞尔曲线：

```rust
#[repr(C, align(64))]
pub struct CurveEdgeRecord {
    pub v_start: u32,
    pub v_end: u32,
    pub ctrl_x: f32, pub ctrl_y: f32, pub ctrl_rho: f32,
    pub pos_weight: f32,            // 严格 > 0.0（构造与透视投影均保正闭合）
    pub topo_epoch: u32,            // 每次切分/合并/重连递增
    pub color_start_idx: u32,       // u = 0 处 BilateralColor 索引
    pub color_end_idx: u32,         // u = 1 处 BilateralColor 索引
    pub stroke_softness: f32,       // 横向柔边 / 扩散宽度
    pub _pad: [u32; 6],
}

#[repr(C)]
pub struct BilateralColor {
    pub left_rgba: [f32; 4],        // 有向边左侧线性预乘 RGBA
    pub right_rgba: [f32; 4],       // 有向边右侧线性预乘 RGBA（== left 时即单遍渐变笔刷）
    pub softness: f32,              // 扩散核宽度（0 = 赛璐璐锐利边界）
    pub _pad: [f32; 3],
}
```

### 2.3 有向半边 `HalfEdge` 与封闭面 `Face`（共边零缝隙填色）
每个封闭面 `Face` 持有连续一段严格闭合的有向半边环（`StrictFaceClosed`）：

```rust
#[repr(C)]
pub struct HalfEdgeRef {
    pub edge_id: u32,
    pub forward: u32,               // 1 = v_start -> v_end，0 = v_end -> v_start
}

pub struct FaceRecord {
    pub face_id: u32,
    pub boundary_offset: u32,       // HalfEdgeRef 池偏移
    pub boundary_len: u32,          // 恒 >= 1
    pub fill_style: FillStyle,      // Solid | DiffusionHarmonic | MatterTexture(BitmapMatterId)
    pub topo_epoch: u32,
}
```

相邻区域（如皮肤与腮红、发束、赛璐璐阴影块）以相反方向（`he` 与 `he.flip`）共享同一条 `CurveEdgeRecord`。任意顶点或控制点形变都会同步带动两侧边界，**永不产生白缝或半透明重混接缝**（`shared_edge_deform_zero_gap`）。

### 2.4 共享边原子切分（`splitEdge_preserves_shared_seam`）
在参数 $u \in (0, 1)$ 处执行精确有理 de Casteljau 切分时：
1. 分配一个切点 `Vertex` 与两条子边（`e_left`、`e_right`），严格保持 `PosWeight > 0`。
2. 原子重写**所有**引用 `(edge_id, true)` 的面边界为 `[(e_left, true), (e_right, true)]`，引用 `(edge_id, false)` 的面边界为 `[(e_right, false), (e_left, false)]`。
3. 同步更新 `SceneTree` 边引用并递增 `topo_epoch`。
4. 同一条边上的并发多切按切分参数**严格降序执行**（`descending_multi_split_exact`），确保切分结果绝对合流、零索引漂移。

---

## 3. 公理二 —— 内禀无环 `SceneTree`

通过归纳代数树结构在类型层面根除父子环（前序序列化/反序列化，严禁无约束平坦父指针表）：

```rust
pub enum BlendMode { Normal, Multiply, Screen, Add }

pub enum DrawPayload {
    Empty,
    Edges(Vec<u32>),
    Faces(Vec<u32>),
    MatterVisual(u32),              // 无形 Matter 通过 Visualizable 投射出的二维辅助线
}

pub struct SceneNode {
    pub id: u32,
    pub visible: bool,
    pub opacity: u16,               // 定点数 0..=1000
    pub blend: BlendMode,
    pub clip_face: Option<u32>,     // 仅允许引用已存在的封闭 FaceId
    pub payload: DrawPayload,
    pub children: Vec<SceneNode>,   // 严格归纳无环
    pub asset_ref: Option<u32>,     // 可选 EncapsulatedAsset id
    pub asset_kind: Option<AssetKind>, // 显式 Owned | External（None 时回退 children.is_empty()）
    pub sealed: bool,               // 旧版 .mo2d/v9.0 序列化兼容位
}
```

可见性、混合模式与裁剪面三者修改严格正交（`setVisible_preserves_clip_blend`、`setBlend_preserves_clip`、`invisible_node_emits_empty`）。`asset_ref` / `asset_kind` 的归属与下钻作用域协议统一见 [RFC-004 §4](04-cocreate-diff-and-asset-protocol.zh-CN.md)；旧版 `sealed` 字段仅作 `.mo2d/v9.0` 线格式向后兼容保留。

**零空间变换不变量：** `SceneNode` 有意不携带任何局部 `transform`/`offset` 字段。同一 `CurveComplex` 内的相邻 `SceneNode` 通过反向半边共享同一条 `CurveEdge`，节点级局部变换会直接破坏 `shared_edge_deform_zero_gap` 并令调整遮挡层级引发坐标跳变。跨独立 `EncapsulatedAsset` 实例（持有隔离 `private_complex`）所需的相对摆放标架，严格归口于 **`WarpDAG` 空间挂载锚点（Socket）**，而不绑死在 `SceneTree` 父子边上。

---

## 4. 公理四 —— 三元平权 `Op` 与 `WorldMachine` 步进

来自人、代码与 AI 的全部修改均归约为三类正交 `Op` 经 `WorldMachine` 统一演进：

1. **`Op::Deform`** —— 相对快照标架的阿贝尔顶点增量（`DeformVertex`、`DrivePort`）与 `LawfulLens` 写入，满足单位元、可逆、交换律与无损合并（`deform_coalesce`）。
2. **`Op::Edit`** —— 离散结构变更（`SplitEdge`、`SetNodeVisible`、`SetNodeBlend`、`SetNodeClip`、`AddWarpEdge`、`ProtectVertex`、`UnprotectVertex`、`SetTrackKeyframe`、`RemoveTrackKeyframe`、`ProtectKeyframe` 及旧版兼容 `SetNodeSealed`），强制校验 `expected_epoch`、`WarpDagAcyclic`、`.heteromorphic => Step` 域约束、当前结构作用域与 `human_protected_safety`。
3. **`Op::Branch`** —— 由 `MvccWorld` 管理的 MVCC 隔离候选分支（`ForkBranch`、`StepBranch`、`CheckMergeBranch`、`DiscardBranch`），保障零污染（`worldBranch_zero_pollution`）与全局良构（`worldBranch_merge_preserves_wf`）。
