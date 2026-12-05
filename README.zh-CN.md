[English](README.md) | **简体中文**

# mo2d

**人和 AI 同为一等用户的 2D 引擎（自举 ECS 真值，2D 线可视化）。**

动画与游戏在 AI 时代合流:时间轴、骨骼、物理、碰撞、事件与状态机,都是 2D 引擎的原生能力,不是绘图工具外挂的功能。mo2d 让人和 AI 同为一等用户、共用一份真值——底层是 flecs 式自举 ECS,面向人投影为 2D 线,查改一体,任一属性都能直接连线联动。运行时字节级确定性执行、永不调用 AI:AI 把意图编译成版本化命令,引擎离线重放,以冻结哈希过门。

![mo2d 触手演示](demo/out/tentacle.gif)

*触手演示:由冻结命令流导出的 48 帧 PNG 序列 + GIF。*

## 核心理念

1. **一切皆实体,实体皆可线化**——真值层是 flecs 式自举 ECS(实体 + 组件 + 关系);面向人投影为 2D 线(几何线 / 控制线 / 投影线),空间与非空间属性共享同一查改一体界面、可直接连线联动;
2. **关系即纯函数**——没有刚性图层树;结构关系承载拓扑与引用,求值关系声明读写组件集、按 DAG 确定性执行(运行时永不调 AI);
3. **双一等用户,舞台即界面**——人类在零控件 2D 舞台直接操纵,AI 经版本化命令协议与一等只读查询通道(MCP)读写同一份真值,双通道完全同构;
4. **渲染层同构契合 GPU**——存储与求值按 ECS 组件分表(SoA),几何 / 控制 / 投影图元拍平为统一实例化管线。依赖无关的 CPU oracle 保字节确定性,`wgpu` 作像素奇偶校验加速器。

## 快速开始

```bash
cd engine
cargo test                         # 155 项测试:单测 + 门 A1–A6、B1–B7、C7/C8 + SVG + 回归 + GPU 奇偶 + 演示物 + 吞吐
cargo run --release -- stage --doc ../demo/out/tentacle.mo2d   # 打开 http://127.0.0.1:7788
python3 ../demo/freeze.py          # 重新冻结验收哈希(仅在有意改动后)
```

冻结命令流在 [`demo/cmd/`](demo/cmd/);输出(48 帧 PNG 序列、GIF、3D 场景渲染、各演示物)在 [`demo/out/`](demo/out/);哈希门为 [`demo/frozen.json`](demo/frozen.json)。

## 当前进度与仓库布局

- [`engine/`](engine/README.md) —— Rust 无头引擎。**CPU 确定性参考路径零外部依赖**;GPU 加速路径为 **`wgpu` + `pollster`**(Apache-2.0 OR MIT,owner 批准)。**155 项测试全绿**,冻结哈希零漂移。
  - **Phase A(已落地)**:3D 就绪的线内核、骨架绑定、轨道 / Tick 播放、命令协议 v1 + 校验器 + 确定性门、`.mo2d` 格式 + PNG 导出、A6 最小舞台(五操作,零控件)。
  - **Phase B(已落地)**:反向依赖失效、64×32 瓦片损伤渲染、`wgpu` 实例化渲染 + CPU/GPU 像素奇偶门、笔刷样式、渐变、变换框群组、位图网格、240Hz 种子重放物理与粒子碰撞、单文件 `.mo2d` 包 + JSON Schema + 迁移链。
  - **Phase C 切片(已落地)**:SVG 导入、事件驱动 `respond` & `oscillate`(C7)、手势时间线(C8)。
- [`demo/`](demo/) —— 触手 + z≠0 3D 场景命令流、48 帧导出 + GIF、冻结哈希([demo/frozen.json](demo/frozen.json))。
- [`docs/`](docs/index.zh-CN.md) —— 双语(英语为主 + 简体中文)OKF v0.2 知识库,用 `check-okf.py` 校验。

## 文档导航

文档按 [Open Knowledge Format v0.2](https://github.com/GoogleCloudPlatform/open-knowledge-format)
组织,**英语为主语言 + 简体中文孪生**,位于 [`docs/`](docs/index.zh-CN.md)。
维护规程见 [docs/AGENTS.md](docs/AGENTS.zh-CN.md)——改完必须跑
`python3 docs/check-okf.py`(0 errors 才算完成)。
变更历史见 [docs/log.md](docs/log.md)(按原书写语言保留,不翻译)。

建议阅读顺序:[愿景](docs/vision.zh-CN.md) → [万物皆线](docs/line-model.zh-CN.md) →
[三类线](docs/line-projection.zh-CN.md) → [关系即函数](docs/relations.zh-CN.md) →
[AI 原生交互](docs/ai-interaction.zh-CN.md) → [架构草案](docs/architecture.zh-CN.md) →
[文件格式](docs/file-format.zh-CN.md) → [路线图](docs/roadmap.zh-CN.md) → [术语表](docs/glossary.zh-CN.md)

## 许可证

按 **MIT OR Apache-2.0** 双许可发布,任选其一——见
[LICENSE-MIT](LICENSE-MIT) / [LICENSE-APACHE](LICENSE-APACHE)。
**两者均强制署名**:分发本软件(全部或实质部分,含修改)必须保留版权与许可声明,
Apache-2.0 §4.1(d) 另要求原样随附 [NOTICE](NOTICE) 文件。
版权所有 © 2026 defims 及 mo2d 贡献者。
贡献即同意按此双许可发布(工程规范见 [AGENTS.md](AGENTS.zh-CN.md))。
