[English](README.md) | **简体中文**

# mo2d — 基于“线–场架构 (SF)”的人机同构二维自举引擎

> **“全宇宙只有线与场：线开为体、线连为系、线闭成环；线生场以牧万物，场推线以演时空。”**
> *(Human & AI as Co-Equal First-Class Citizens · Modeless Draw–Clone Continuum · GPU-Resident Stroke–Field Engine)*

**mo2d** 是一套从人类认知学、微分几何与范畴论第一性原理重新推导的新一代二维动态创作与计算引擎。它彻底摒弃了传统软件工程中彼此割裂的“ECS 数据表、图层树、属性面板、时间轴、骨骼权重刷与黑盒脚本”，将整个宇宙收敛为极简二元对偶的 **线–场架构（Stroke–Field Architecture, SF）**。

在这张没有空白焦虑、查改完全一体（Homoiconic Live World）的无限缩放活体画布上：
* **人类** 用严格可逆的物理原语思考（`push`/`-push`、`draw`/`fork`/`erase`、`snap`/`unsnap`、`split`/`join` 附 `?`/`pick`），直接推拉线条即可调度物理场、排版基线、音频包络与 3D/4D 流形投影。
* **AI** 以完全同构的参考线内禀标架 `(u, n)` 单行流式笔触与人类共享同一份真值，并通过半透明幽灵叠加态（`?` / `IS_SUPERPOSITION`）在零污染的前提下协同共创。

![mo2d 触手演示](demo/out/tentacle.gif)

*触手演示：由冻结命令流导出的 48 帧 PNG 序列 + GIF。*

---

## 核心架构：线–场二元对偶（v6.0 SF 终极公理版）

1. **唯一有形物质（`Stroke`）**：全宇宙唯一物质实体是**带连续抬升深度分量的双缓冲有向笔画** $s = (\gamma_t, \gamma_{t-\Delta t}, z, r, k)$，零编辑器特权位（仅留 `IS_CLOSED_LOOP | CLIP_CHILDREN | IS_SUPERPOSITION`）。位置差 $(\gamma_t - \gamma_{t-\Delta t})$ 无损编码动量；连续深度 $z$ 以 Phase-1 `push(dz)` 彻底消除离散 Z-Order 死锁；闭合环遵守**弹性细胞膜公理（Elastic Membrane Invariant）**，确保锁存父环拓扑与视觉空间包含 100% 等价且常规物理帧零几何求交。
2. **一元外部负载场（`FieldFn`）与 $O(1)$ 场折叠**：废除 `TensorBuffer` 与 `WastFn` 二元分裂——位图、PCM 音频、`.ttf` 字体表与 3D 网格/SDF 统一坍缩为封装在无状态纯函数场 `FieldFn` 只读数据段中的常量查找表；图像扭曲在活跃 RBF 核超过 $M_{\max}=16$ 时通过 GPU Compute 自动折叠烘焙为 **$32 \times 32$ 双三次 UV 位移网格**，锁死 $O(1)$ 恒定渲染耗时。
3. **通用场—参考线双向标架公理**：任一有向笔画依其胶囊半径包络 $r(u)$ 与 Frenet 切法向标架 $(\mathbf{T}(u), \mathbf{N}(u))$ 张成连续控制场 $\mathcal{F}_s$ ——正向驱动曲线蒙皮、弧线排版、3D 线稿投影、可形变参考权重场、曲线风力流线与声波包络；逆向支持直接推拉任意参考线实时反解高维参数增量。
4. **无阻抗异构四核 SF 拓扑**：
   - **`mo2d-stroke`**：血缘平坦分桶双缓冲曲线池 $(\gamma_t, \gamma_{t-\Delta t}, z, r, k)$、64 位 `child_lineage_mask`、弹性细胞膜锁存引脚表、严格可逆原型差分 DAG 与 AI 零心算笔触接口（`docs/specs/01-stroke-arena-layout.zh-CN.md`）。
   - **`mo2d-field-gpu`**：显存常驻 Phase-1 Memoryless Pure-SSA 场/物理 Compute、定期 RBF 微分同胚场折叠器（$M_{\max}=16 \to 32\times 32$ 双三次 UV 网格）与 $16 \times 16$ 瓦片裁剪（含奈奎斯特图集降级）单趟统一 SDF / 液态融合 / 连续深度渲染管线（`docs/specs/02-field-sdf-gpu-pipeline.zh-CN.md`）。
   - **`mo2d-field-wast`**：`(L => R)` 视觉语法糖编译器、Memoryless Pure-SSA WAST $\to$ WGSL AOT / CPU Wasm SIMD 双目标分流器、空间代数效应路由器与三相分层原子提交器（`docs/specs/03-field-wast-abi.zh-CN.md`）。
   - **`mo2d-field-audio`**：独立无锁一维游标声场线程，调用一元 `FieldFn` 执行弧长导数重采样或曲率包络原生合成（`docs/genesis-seed-world/standard-library.zh-CN.md`）。

---

## 全栈唯一严格可逆原语（Human Gesture ≡ AI Token ≡ Kernel `StrokeOp`）

全系统零工具栏按钮、零 API 翻译层。每项正向原语均具备严格闭合的**伴随逆元 $\text{op}^{-1}$**，支持无需全量快照的增量式时间倒带（$\mathcal{U}_t = \mathcal{U}_{t+\Delta t} \ominus \delta_t$）：

| 归属代数相序 | 正向原语（Forward Op） | 伴随逆元（Adjoint Inverse） | 物理与几何定义（人类手势 / AI `(u, n)` 内禀笔触） |
| :--- | :--- | :--- | :--- |
| **Phase 1**<br>*(阿贝尔群)* | **`push`** `(dt, dn, dz, dr)` | **`-push`** `(-dt, -dn, -dz, -dr)` | 推实线为双帧协变改形/调深度 `dz`/调半径 `dr`；推 `.prev` 残影为逆变弹弓赋初速 |
| **Phase 2 / 3**<br>*(生灭对偶)* | **`draw` / `fork`** | **`erase`** *(归档至历史墓碑槽)* | 原生落线（最小曲率样条拟合，闭合自动成环）或零拷贝原型克隆；逆元为 Phase-3 零元吸收移除 |
| **Phase 2 / 3**<br>*(图附着对偶)* | **`snap`** | **`unsnap`** | 磁吸锁存端点附着、环壁虫洞引脚双侧中继或变更父环归属；逆元为解绑连接 |
| **Phase 3 / 2**<br>*(流形手术对偶)* | **`split`** *(1 变 2)* | **`join`** *(2 变 1)* | 按逆参数序执行德卡斯特里奥细分；逆元为将共端点相邻曲线段无损缝合为单一连续流形 |
| **叠加态观测** | **`?` 前缀** *(投射幽灵)* | **`pick`** *(坍缩转正)* | 任意原语前加 `?` 置位 `IS_SUPERPOSITION` 渲染为呼吸虚线；`pick` 去除叠加位原子归约 |

*(注：向闭合环挂载一元纯函数场 `FieldFn` 的唯一造场原语为 **`field`**。)*

---

## 快速开始与仓库结构

```bash
# WebGPU/Canvas SF 实时交互舞台（端口 3000）
npm install
npm run dev

# Rust 确定性无头引擎与像素奇偶门
cd engine
cargo test                         # 155 项测试：单测 + 门 A1–A6、B1–B7、C7/C8 + SVG + 回归 + GPU 奇偶 + 演示物 + 吞吐
cargo run --release -- stage --doc ../demo/out/tentacle.mo2d   # 打开 http://127.0.0.1:7788
python3 ../demo/freeze.py          # 重新冻结验收哈希（仅在有意改动后）
```

- [`docs/whitepaper-v6.zh-CN.md`](docs/whitepaper-v6.zh-CN.md) —— **《mo2d 技术白皮书 v6.0（零冗余公理与异构硬件终极定稿）》**
- [`docs/specs/`](docs/specs/index.zh-CN.md) —— RFC-001~005 SF 工程规范集（`01-stroke-arena-layout`、`02-field-sdf-gpu-pipeline`、`03-field-wast-abi`、`04-field-manifold-3d-4d`、`05-ai-stylus-protocol`）
- [`docs/genesis-seed-world/`](docs/genesis-seed-world/index.zh-CN.md) —— [创世母本标准库（十全十美 SF 精简版 `standard-library.zh-CN.md`）](docs/genesis-seed-world/standard-library.zh-CN.md) 与象限蓝图
- [`src/`](src/) —— TypeScript/Web Canvas + WGSL/WAST v6.0 SF 验证舞台（`server.ts`、`src/core/`、`src/render/`、`src/world/`、`src/ui/`）
- [`engine/`](engine/README.md) —— Rust 无头确定性引擎（CPU 参考路径**零外部依赖**；GPU 加速路径 **`wgpu` + `pollster`**，155 项测试全绿）
- [`demo/`](demo/) —— 冻结命令流、渲染导出与哈希门（[`demo/frozen.json`](demo/frozen.json)）

---

## 文档规范与校验

文档按 [Open Knowledge Format v0.2](https://github.com/GoogleCloudPlatform/open-knowledge-format) 组织，**英语为主语言 + 简体中文孪生**，位于 [`docs/`](docs/index.zh-CN.md)。维护规程见 [docs/AGENTS.zh-CN.md](docs/AGENTS.zh-CN.md)——每次修改后必须运行 `python3 docs/check-okf.py`（0 errors 才算通过）。

## 许可证

按 **MIT OR Apache-2.0** 双许可发布，任选其一——见 [LICENSE-MIT](LICENSE-MIT) / [LICENSE-APACHE](LICENSE-APACHE)。
**两者均强制署名**：分发本软件（全部或实质部分，含修改）必须保留版权与许可声明，Apache-2.0 §4.1(d) 另要求原样随附 [NOTICE](NOTICE) 文件。
版权所有 © 2026 defims 及 mo2d 贡献者。贡献即同意按此双许可发布（工程规范见 [AGENTS.zh-CN.md](AGENTS.zh-CN.md)）。
