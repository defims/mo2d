# mo2d 工程规范(任何会话/贡献者必读)

**mo2d 是面向人、代码与 AI 三元平权用户的二维引擎——以《技术白皮书 v9.1》五条正交公理（纯 2D `CurveComplex`、内禀无环 `SceneTree`、无形 `Matter`/`LawfulLens`/`WarpDAG`、三元 `Op`/`Capability` 与 `formal/Mo2dV9/` Lean 4 构造性机证）为唯一架构宪法：视觉一元论，本体正交论。**
**文档库在 [`docs/`](docs/index.md),按 Open Knowledge Format v0.2 组织**;改 docs/ 下任何 .md 前必读
[docs/AGENTS.md](docs/AGENTS.md),改完必须跑 `python3 docs/check-okf.py`(0 errors 才算完成)。

## 许可证与署名

- 本项目 **MIT OR Apache-2.0 双许可**(见 `LICENSE-MIT` / `LICENSE-APACHE`),
  版权署名 `defims and the mo2d contributors`;
- **两者均强制署名**:分发(全部或实质部分,含修改)必须保留版权与许可声明;
  根目录 **NOTICE** 文件依 Apache-2.0 §4.1(d) 必须被分发者原样随附——
  改动 NOTICE 需 owner 批准,贡献者不得删除/篡改署名;
- 新增源文件应在文件头携带 SPDX 标识:`SPDX-License-Identifier: MIT OR Apache-2.0`;
- 文档的生成/修订署名走 OKF 的 `generated: { by, at }` 信任戳
  (代理 `zcode-agent/<model>`、人 `human:<id>`);git 提交署名为仓库身份
  (`Long, Wei <lostaim@gmail.com>`),会话产物在 docs/log.md 留痕。

## GPL 隔离条款(硬红线)

1. **禁止复制、翻译或衍生任何 GPL 许可代码**——特别是
   [BUI](https://github.com/ppmpreetham/BUI)(GPL-3.0,含 Blender GPL-2+ 衍生)
   与 Blender 源码:BUI 仅允许参照其公开文档描述的**设计思想**
   (损伤渲染/实例化 uber-shader 等,见 [docs/architecture.md](docs/architecture.md) §2);
2. 代码评审检查项:发现与 BUI/Blender 结构同构的非常规实现,必须溯源质询,
   无合理解释即重写;
3. 依赖引入规则:第三方 crate/package 必须为 MIT/Apache-2.0/BSD/MPL 等宽松许可;
   GPL/AGPL/LGPL 依赖一律禁止(CPU oracle 与字节级确定性保持零第三方依赖;
   owner 已于 2026-11-12 批准 GPU 加速路径引入 **wgpu**(Apache-2.0 OR MIT)与
   **pollster**(Apache-2.0 OR MIT)——新增 GPU 相邻依赖仍需 owner 批准)。

## Moho 语料红线

1. `/Users/wei/moho user content/`(84 个官方教程工程)与一切 Moho 拥有版权的
   fixture:**永不进入本仓库**;CI/测试 fixture 一律自造;
2. mo2d 消费 maohou 知识库中的**格式事实**(字段名/默认值/通道码——事实不受版权),
   不引入任何 Moho 二进制分析产物;mo2d 自身不运行/不自动化 Moho;
3. 公开材料措辞:不使用"复刻/兼容 Moho",不暗示 Moho 背书
   ([docs/legal-risks.md](docs/legal-risks.md) R2/R3/R4)。

## 质量门

- `lake -d formal build`（Lean 4.14.0 `formal/Mo2dV9/`：0 错误、0 `sorry`、0 `Classical.choice`、0 自定义 `axiom`、可执行 `def` 保持可计算；含 `lake` 环境用 `#print axioms` 核验公理闭包，并辅以 `check_spec_sync.ts` 静态检查）；
- `npm run verify`（`verify/falsify_continuous.ts` 连续数值反例门禁 + `verify/check_spec_sync.ts` 跨规格治理门禁 + `verify/test_trace_parity.ts` Lean 4 ↔ Rust ↔ TS Golden Trace 与 1,000 步差分模糊测试一致性门禁）；
- `python3 docs/check-okf.py` 必须 0 errors（OKF v0.2 双语完整性）；
- `cargo test` 默认只运行零外部依赖的 `default-members`（`crates/mo2d-core`，秒级完成）；`cargo test --workspace` 保持全绿，守护现役 crate（`crates/mo2d-core`、`crates/mo2d-gpu`、`crates/mo2d-wasm`）——绝不绕过确定性门禁，直修根因。已归档的 Era 1 `crates/mo2d-legacy` 已移出默认 workspace 并保留在磁盘独立运行（`cargo test --manifest-path crates/mo2d-legacy/Cargo.toml`，冻结哈希门 [crates/mo2d-legacy/demo/frozen.json](crates/mo2d-legacy/demo/frozen.json)）。
