[English](README.md) | **简体中文**

# mo2d — 基于“线–场架构 (SF)”的 AI 原生三元同构引擎

> **“人赋其魂，码立其骨，AI 丰其肉——三者皆以‘线’为母语，互为参考，共生演化。”**
> *(Human · Code · AI Tri-Equivalence · Projective $\mathbb{R}\mathbb{P}^3$ Stroke–Field · 120Hz $SE(2)$ Twist Field & MVCC Engine)*

**mo2d** 是为 **AI 原生游戏与动态创作** 从第一性原理构建的底层运行时。它彻底终结了传统引擎“人按离散键盘、代码跑隐藏矩阵、AI 吐静态像素”的三方割裂，将整个宇宙坍缩为极致纯粹的 **线–场架构（Stroke–Field Architecture, SF）**：

* **人（主动意识）**：手绘草图或通过挂载在顶层世界环 `World_0` 的**边界外设引脚（Root Boundary Pins）**接入方向键/摇杆，在画布上拉出有向**意图参考线**（零传统事件回调系统），掌控决策与审美拍板；
* **代码（精确物理 `FieldFn`）**：读取人的意图线，以 **120Hz** 在显卡中解算守恒的韦尔莱力学、SDF 碰撞与射影圆锥曲线，生成绝对不走样的**运动学龙骨参考线**；
* **AI（生动表象大模型）**：在静止态以零心算的无量纲 `(u, n)` 标架异步生长飘逸血肉、特效流线与叙事地形（**5~15Hz**）——动态演化由 **120Hz $SE(2)$ 李代数旋量指数场** 驱动（即便 **$160^\circ$ 剧烈弯折** 亦保证 $\det(J) > 0$，零法向焦散坍缩、零延迟零闪烁），且 AI 画出的每一根线下一帧即刻拥有真实物理碰撞！

![mo2d 触手演示](demo/out/tentacle.gif)

*触手演示：由冻结命令流确定的 48 帧画面，导出为 PNG 序列与 GIF。*

---

## v8.0 微分几何与事务完备特性一览

1. **真射影对数半径 `Stroke`（严格 `64 Bytes = 1 Cache Line`）**：分段 $C^0/C^1$ 二次有理贝塞尔样条 $s = (\Gamma_t, \Gamma_{t-\Delta t}, z, k)$，控制点栖居实射影空间 $\mathbb{R}\mathbb{P}^3$ 的 `vec4<f32>` 向量 $(w x, w y, w \rho, w)$，以无界对数半径 $\rho = \ln(r / r_{\text{unit}})$ 承载韦尔莱震荡并确保物理半径 $r = r_{\text{unit}} e^{\rho} > 0$ 全域恒正；连续深度 `z_profile` 与平面弧长解耦；全结构体仅保留 **`IS_CLOSED | IS_CLIP` 2 位纯几何标志（0 特权位）**。
2. **120Hz $SE(2)$ 李代数旋量指数场 + 只读结构化存储 SSA `FieldFn`**：闭式解析 `se2_log` / `se2_exp_apply` 彻底根治 $n > 1/\kappa$ 法向焦散自交；一元 `FieldFn` 统一图像、音频、`.ttf` 字体、`.glb` 3D 网格与物理算子，100% 零阻抗双编译至 **GPU WGSL Compute + CPU SIMD**，配合 **$O(1)$ RBF 定期场折叠**（$M_{\max}=16 \to 32 \times 32$ `RG16F` 双三次位移网格）锁死渲染耗时。
3. **正交 MVCC 时间分支层（`Committed` + `Overlay_k`）与四对严格可逆原语**：AI `?` 幽灵草稿隔离于只读 `Overlay_k` 分支（`commit_branch(k)` 原子合入），对物理碰撞、派生外包络与 `child_lineage_mask` 零污染；全栈操作闭合为 **`push / -push`**（$\Delta(t,n,z,\rho)$）、**`split / join`**（$\mathbb{R}\mathbb{P}^3$ 精确插点 vs. 无损段切片拼接）、**`draw|fork / erase`** 与 **`snap / unsnap`**（附声明式 `field` 挂载）。

---

## 快速开始与仓库结构

```bash
# WebGPU/Canvas 线–场实时验证舞台（端口 3000）
npm install
npm run dev

# Rust 确定性无头引擎与逐字节验收门
cd engine
cargo test                         # 155 项测试：单元测试 + A1–A6/B1–B7/C7/C8 门 + SVG + GPU 对拍 + 演示与吞吐
cargo run --release -- stage --doc ../demo/out/tentacle.mo2d   # 打开 http://127.0.0.1:7788
python3 ../demo/freeze.py          # 仅在有意变更输出后重新冻结验收哈希
```

* [`WHITEPAPER.zh-CN.md`](WHITEPAPER.zh-CN.md)（[OKF 知识库归档孪生](docs/whitepaper-v8.zh-CN.md)）— **正式封存版顶层架构宪法 v8.0**（六大第一性原理、射影 $\mathbb{R}\mathbb{P}^3$ 对数半径 `Stroke`、$SE(2)$ 李代数旋量场、顶层边界外设引脚、MVCC 叠层与显存常驻异构四核）
* [`docs/specs/01-stroke-arena-layout.zh-CN.md`](docs/specs/01-stroke-arena-layout.zh-CN.md) — **RFC-001 (v3.0)**：64 字节 `ProjectiveRationalSegment` 存储池、2 位纯标志、边界外设引脚、MVCC `Overlay_k` 与重整三相 `StrokeOp`
* [`docs/specs/02-field-sdf-gpu-pipeline.zh-CN.md`](docs/specs/02-field-sdf-gpu-pipeline.zh-CN.md) — **RFC-002 (v3.0)**：$16 \times 16$ 瓦片 SDF、`se2_log` / `se2_exp_apply` WGSL 核、`smin_liquid`、RBF 定期折叠、MVCC 幽灵通道与奈奎斯特降级
* [`docs/specs/03-field-wast-abi.zh-CN.md`](docs/specs/03-field-wast-abi.zh-CN.md) — **RFC-003 (v3.0)**：Read-Only Storage / Pure-SSA 校验、万物降维成线破壳继承与 WGSL/SIMD 双编译
* [`docs/specs/04-field-manifold-3d-4d.zh-CN.md`](docs/specs/04-field-manifold-3d-4d.zh-CN.md) — **RFC-004**：3D 张量消隐投影龙骨与可形变参考环自动权重场
* [`docs/specs/05-ai-stylus-protocol.zh-CN.md`](docs/specs/05-ai-stylus-protocol.zh-CN.md) — **RFC-005**：内禀空间拓扑摘要、零心算符号锚点与三元同构笔触流协议
* [`docs/genesis-seed-world/standard-library.zh-CN.md`](docs/genesis-seed-world/standard-library.zh-CN.md) — 开箱即用的 10 颗正交创世线场母本标准集
* [`src/`](src/) — TypeScript/Web Canvas + WGSL/WAST v8.0 SF 实时验证舞台（`server.ts`、`src/core/`、`src/render/`、`src/world/`、`src/ui/`）
* [`engine/`](engine/README.md) — Rust 确定性无头引擎（CPU 预言机零外部依赖；`wgpu` + `pollster` GPU 加速路径，155 项测试全绿）
* [`demo/`](demo/) — 冻结命令流、渲染产物与哈希验收门（[`demo/frozen.json`](demo/frozen.json)）

---

## 文档与 OKF 规范校验

文档采用中英双语（**English** 为主，简体中文为孪生），按 [Open Knowledge Format v0.2](https://github.com/GoogleCloudPlatform/open-knowledge-format) 组织于 [`docs/`](docs/index.zh-CN.md)。维护规范见 [docs/AGENTS.zh-CN.md](docs/AGENTS.zh-CN.md) —— 每次修改后须运行 `python3 docs/check-okf.py` 并保持 0 错误。

## 开源许可与署名

本项目采用 **MIT OR Apache-2.0** 双重许可（任选其一）—— 详见 [LICENSE-MIT](LICENSE-MIT) / [LICENSE-APACHE](LICENSE-APACHE)。
**两项许可均强制要求保留署名**：任何分发（完整、部分或修改版）均须保留版权与许可声明，Apache-2.0 §4.1(d) 另要求原样携带根目录 [NOTICE](NOTICE) 文件。
Copyright © 2026 defims and the mo2d contributors. 贡献默认按上述双重许可接受（详见 [AGENTS.zh-CN.md](AGENTS.zh-CN.md)）。
