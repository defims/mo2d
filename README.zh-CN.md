[English](README.md) | **简体中文**

# mo2d — 基于“线–场架构 (SF)”的人机同构二维自举引擎

> **“全宇宙只有线与场：线开为体、线连为系、线闭成环；线生场以牧万物，场推线以演时空。”**
> *(Human & AI as Co-Equal First-Class Citizens · Modeless Draw–Clone Continuum · GPU-Resident Stroke–Field Engine)*

**mo2d** 是一套从人类认知学、微分几何与范畴论第一性原理重新推导的新一代二维动态创作与计算引擎。它彻底摒弃了传统软件工程中彼此割裂的“ECS 数据表、图层树、属性面板、时间轴、骨骼权重刷与黑盒脚本”，将整个宇宙收敛为极简二元对偶的 **线–场架构（Stroke–Field Architecture, SF）**。

在这张没有空白焦虑、查改完全一体（Homoiconic Live World）的无限缩放活体画布上：
* **人类** 用统一五原语思考（`push`、`draw`、`fork`、`snap`、`cut` 附 `?`/`pick`），直接推拉线条即可调度物理场、排版基线、音频包络与 3D/4D 流形投影。
* **AI** 以完全同构的参考线内禀标架 `(u, n)` 单行流式笔触与人类共享同一份真值，并通过半透明幽灵叠加态（`?` / `IS_SUPERPOSITION`）在零污染的前提下协同共创。

![mo2d 触手演示](demo/out/tentacle.gif)

*触手演示：由冻结命令流导出的 48 帧 PNG 序列 + GIF。*

---

## 核心架构：线–场二元对偶（Stroke–Field Duality）

1. **唯一原子物质（`Stroke`）**：全宇宙唯一物质实体是双缓冲带刚度二次有理贝塞尔带状笔画 $s = (\gamma_t, \gamma_{t-\Delta t}, r, k)$，彻底废除 `IS_GUIDE` 等编辑器特权位（仅留 3 个纯拓扑与叠加位：`IS_CLOSED_LOOP | CLIP_CHILDREN | IS_SUPERPOSITION`）；位置差 $(\gamma_t - \gamma_{t-\Delta t})$ 无损编码物理动量。
2. **二元外部负载坍缩（`FieldPayload`）**：闭合约当环仅允许挂载两类外部只读高密度场原语——**`TensorBuffer<D, C>`**（字体、PCM 音频、RGBA 图像、视频流、3D 网格/SDF）与纯函数 **`WastFn`**（含 `(L => R)` 视觉重写规则）。
3. **通用场—参考线双向标架公理**：任一有向笔画依其胶囊半径包络 $r(u)$ 与 Frenet 切法向标架 $(\mathbf{T}(u), \mathbf{N}(u))$ 张成连续控制场 $\mathcal{F}_s$ ——正向驱动曲线蒙皮、弧线排版、3D 线稿投影、可形变参考权重场、曲线风力流线与声波包络；逆向支持直接推拉任意参考线实时反解高维参数增量。
4. **GPU 常驻四核 SF 拓扑**：
   - **`mo2d-stroke`**：双缓冲拓扑存储核、物理血缘平坦分桶 + 64 位 `child_lineage_mask`、Phase-1 拓扑静默锁存、`<4KB` `DirtyBufferSlice` 显存同步与三相分层代数归约（`docs/specs/01-stroke-arena-layout.zh-CN.md`）。
   - **`mo2d-field-gpu`**：$16 \times 16$ 屏幕瓦片裁剪单趟 WebGPU（WGSL）统一场着色器，覆盖有理贝塞尔胶囊 SDF、环绕数挖洞、尖角保护 `smin` 液态融合、无奇点 RBF 逆采样与亚像素奈奎斯特 SDF 图集降级（`docs/specs/02-field-sdf-gpu-pipeline.zh-CN.md`）。
   - **`mo2d-field-wast`**：纯函数 WAST 沙盒 ABI（`mo2d_stroke::*` / `mo2d_field::emit_*`）、张量降维成线与 Frenet 破壳手绘差分 $\Delta_{\text{style}}(f_k)$，以及基于导入签名的 Phase-1 WGSL Compute AOT vs Phase-2/3 CPU Wasm SIMD JIT 双目标下沉与同血缘批处理核提升（`docs/specs/03-field-wast-abi.zh-CN.md`）。
   - **`mo2d-field-audio`**：由 `TensorBuffer<1, f32>` 与波形/包络引导线直接驱动的连续弧长声波合成（`docs/genesis-seed-world/standard-library.zh-CN.md`）。

---

## 全栈唯一同构原语（Human Gesture ≡ AI Token ≡ Kernel `StrokeOp`）

全系统零工具栏按钮、零 API 翻译层。人类屏幕物理触控、AI 参考线内禀标架 `(u, n)` 虚拟笔触与 `mo2d-stroke` 三相归约队列共享**完全相同的 5 个物理动作原语 + 1 个叠加态修饰符**：

| 全栈唯一原语 | 归属归约相序 | 人类无模式物理手势（屏幕空间） | AI 流式单行笔触（参考线内禀空间） | 代数群性质 |
| :--- | :--- | :--- | :--- | :--- |
| **`push`** | **Phase 1**<br>*(连续几何相)* | 侧推实线软泥变形 / 捏粗参考线扩权重；拉拽半透明残影线弹弓赋初速 | `push $target[.prev] at($u) vec(dt, dn, dr) rad=0.3` | **阿贝尔交换群**<br>*(向量加法叠加)* |
| **`draw`** | **Phase 2**<br>*(单调生长相)* | 空白处果断落笔划出轨迹（首尾相接自动闭合成环） | `draw $id [into $loop] on $guide [(u,n,r) -> ...] [closed]` | **连接半格**<br>*(集合幂等并集)* |
| **`fork`** | **Phase 2**<br>*(单调生长相)* | 长按现成角色、音效环、3D 龙骨或芯片向外撕扯克隆 | `fork @seed_or_id as $new_id [into $loop] [at $anchor]` | **连接半格**<br>*(零拷贝血缘态射)* |
| **`snap`** | **Phase 2**<br>*(单调生长相)* | 将线头拖近环壁虫洞引脚或将徽章拖入父环松手磁吸锁存 | `snap $a[.end] -> $b[.pin_or_loop]` | **连接半格**<br>*(单调增边锁存)* |
| **`cut`** | **Phase 3**<br>*(拓扑消解相)* | 高速横截挥刀切断连线、劈裂图形或划除实体 | `cut $target [at($u)]` *(省略 `at` 为整条销毁)* | **零元吸收 & 逆参数序细分** |
| **`?` / `pick`** | **叠加态观测** | 停顿触发幽灵虚线；轻点或顺势描红任一虚线完成采纳 | 任意原语前加 `?`（如 `?push ...`）投射虚线；`pick $ghost_id` 转正 | **量子态坍缩**<br>*(去除叠加标志位)* |

*(注：向闭合环挂载无状态纯函数场的唯一造场原语全栈统一为 **`wast`**，对应 `FieldPayload::WastFn` 字节码注入。)*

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

- [`docs/whitepaper-v5.zh-CN.md`](docs/whitepaper-v5.zh-CN.md) —— **《mo2d 技术白皮书 v5.1（线–场架构定稿版）》**
- [`docs/specs/`](docs/specs/index.zh-CN.md) —— RFC-001~005 SF 工程规范集（`01-stroke-arena-layout`、`02-field-sdf-gpu-pipeline`、`03-field-wast-abi`、`04-field-manifold-3d-4d`、`05-ai-stylus-protocol`）
- [`docs/genesis-seed-world/`](docs/genesis-seed-world/index.zh-CN.md) —— [创世母本标准库（十全十美 SF 精简版 `standard-library.zh-CN.md`）](docs/genesis-seed-world/standard-library.zh-CN.md) 与象限蓝图
- [`src/`](src/) —— TypeScript/Web Canvas + WGSL/WAST v5.0 SF 验证舞台（`server.ts`、`src/core/`、`src/render/`、`src/world/`、`src/ui/`）
- [`engine/`](engine/README.md) —— Rust 无头确定性引擎（CPU 参考路径**零外部依赖**；GPU 加速路径 **`wgpu` + `pollster`**，155 项测试全绿）
- [`demo/`](demo/) —— 冻结命令流、渲染导出与哈希门（[`demo/frozen.json`](demo/frozen.json)）

---

## 文档规范与校验

文档按 [Open Knowledge Format v0.2](https://github.com/GoogleCloudPlatform/open-knowledge-format) 组织，**英语为主语言 + 简体中文孪生**，位于 [`docs/`](docs/index.zh-CN.md)。维护规程见 [docs/AGENTS.zh-CN.md](docs/AGENTS.zh-CN.md)——每次修改后必须运行 `python3 docs/check-okf.py`（0 errors 才算通过）。

## 许可证

按 **MIT OR Apache-2.0** 双许可发布，任选其一——见 [LICENSE-MIT](LICENSE-MIT) / [LICENSE-APACHE](LICENSE-APACHE)。
**两者均强制署名**：分发本软件（全部或实质部分，含修改）必须保留版权与许可声明，Apache-2.0 §4.1(d) 另要求原样随附 [NOTICE](NOTICE) 文件。
版权所有 © 2026 defims 及 mo2d 贡献者。贡献即同意按此双许可发布（工程规范见 [AGENTS.zh-CN.md](AGENTS.zh-CN.md)）。
