---
type: Design Document
title: "3D 扩展路径:调整什么与现在就做什么"
description: 3D 扩展的结论——原语全存活(3D 骨骼=线段/骨架=折线/曲面=线网),只调四条语义规则(闭合线填充推广为三角形面/曲面=线网/遮挡依 D37 统一为 `RenderNode.order` 前序 + `DepthFunc::LessEqual` 深度测试且零 `is_3d`/`depthMode` 开关与非默认 `Scope` 离屏拍平/相机视锥线框)+三个新关系(投影/瞄准/极向量);六项预防决策(Vec3 从第一天/旋转表示等)现在就做;D11 与 D37 生效:引擎保留单一 `order`+`LessEqual` 3D 渲染器/Vec3/三角形面(`Map`/`Solve` 用 Vec3,`Gen`/`Fold` 锁定 2D),永不做 3D 创作交互界面与 Phase D,mo2d 名实俱为 2D。
tags: [3d, extension, vec3, line-net, roadmap-d, d6, d11, d37, d41]
status: deprecated
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-16T06:21:21Z" }
sources:
  - id: line-model-doc
    resource: /line-model.md
    title: "本 bundle:万物皆线"
  - id: relations-doc
    resource: /relations.md
    title: "本 bundle:关系即函数"
  - id: mohoproj-format
    resource: /moho-mapping.md
    title: "本 bundle:Moho 格式事实汇总(字段名/默认值/通道码——事实不受版权保护)"
  - id: mvp-doc
    resource: /mvp.md
    title: "本 bundle:Phase A MVP 已完成归档记录(A1–A6 交付物与验收门)"
---

[English](3d-extension.md) | **简体中文**

# 3D 扩展路径

> **修订 2026-11-18(D11)**:owner 决议——"既然3d可以由2d表示和操控，那3d就不用单独支持，
> 而是转为2d支持"([decisions.md](decisions.zh-CN.md) D11)。后果:§5 的 Phase D(3D 交互深化/灯光材质/glTF)
> 撤销——永远不做 3D 创作与交互界面;原排期转为小型 2D 原生切片(生成关系 lift/view、表面盖章、
> 相机挂架即线、射线吸附操纵——见 roadmap)。§1–§4 作为扩展**数学**记录仍然有效(渲染器保持 3D
> 依 D6;Vec3/三角形面/相机不变);§4 的"AI 命令式 3D 建模"优势改经 2D 画作实现(转面→lift),
> 不经 3D 视口。§5 的改名之问作废:mo2d 名实俱为 2D。

owner 问:后续扩展到 3D 需要怎么调整。结论:**范式不换——线在 3D 活得更好**
(3D 骨骼本来就是线段,Maya/Blender 的骨就是线框;骨架=折线链;NURBS 控制网=线网)。
2D 是 3D 的特例(z≡0),不是两套引擎。要动的是四条**语义规则**,不是原语。

## 1. 不用动的(万物皆线的 3D 红利)

| 原语/机制 | 3D 中的状态 |
|---|---|
| 线、节点、三级属性 | 原样存活 |
| 关系即函数、DAG 求值 | 不动;bind/约束/传导/轨道直接升维 |
| 命令协议、校验器、MCP、Tick | 不动 |
| SoA/实例化/损伤渲染 | 红利更大(3D 三角量暴涨,同构数据更值钱) |

## 2. 四条语义规则调整(非新原语)

1. **闭合线填充的推广**:2D=闭合线+填充规则(非零/奇偶);3D 中任意闭合线不唯一确定
   曲面——推广为**3 节点闭合线=三角形面**(三点唯一共面,天然成立);n>3 闭合线
   需共面约束或三角化(填充规则加"平面性");
2. **曲面 = 线网**:2D 位图网格(经纬两组线)概念的推广——曲面=线网,
   双线性/Coons 插值,NURBS 控制网同构;法线/光照=线网的派生属性;
3. **遮挡**:依 **D37** 统一为 **`RenderNode.order` 前序提交 + 固定硬件 `DepthFunc::LessEqual` (`<=`)** 深度测试（零 `is_3d` / `depthMode` 开关、半透明关 `DepthWrite`、非默认 `Scope` 离屏拍平隔离屏障）;纯 2D（`z ≡ 0`）下 `0 <= 0` 恒真自然退化为 100% 经典画师序，2.5D 共面 `z₁ == z₂` 由 `order` 打破平局消除 Z-fighting;
4. **相机/变换框**:方框线→视锥线框/线框盒——仍是线。变换通道照 Moho 事实
   (translation/scale 本为 ⟨ch:Vec3⟩、rotation 本为 xyz 三通道[^mohoproj-format])
   ——**Moho 已验证此升级路径**。

**新关系类型(三个)**:投影(3D 线网→2D 图形的派生;Moho 3d_mode 先例[^mohoproj-format])、
瞄准 aim、极向量 pole(3D IK 补充)。

### 2.1 位置与旋转的表示决议(2026-11-11,owner 问"点用四元数还是 Vec3")

- **位置 = Vec3,无疑义**:四元数是旋转的表示,不编码位置;对偶四元数
  (旋转+平移一体)仅作蒙皮混合的**运行时中间量**(bind 实现 LBS→DQS 升级时可内部用),
  不进格式;
- **旋转:格式存欧拉 xyz,运行时转四元数/矩阵**——存储表示为 AI 可读/逐分量轨道/
  字节确定性服务(欧拉三通道,Moho rotation_x/y/z 先例[^mohoproj-format];角度写时
  归一化到 (−π,π]);运行时表示为数学服务(变换链内部用四元数/矩阵,实现细节);
  glTF 选四元数存储因其消费者是引擎,mo2d 消费者是 AI+参数模型,故与 Moho 同边;
- **万向节锁兜底**:mo2d 骨骼的朝向与长度由两端节点的笛卡尔 `Vec3` 位置**派生**(经无向 **`constraint`** 关系沿圆弧/球面保持刚性段长,零极坐标字段、零父子树)而非存储,铰链式动画天然同时躲开弦缩与大部分万向节锁问题;真出现自由翻滚需求,加**可选四元数参数值类型**
  (Vec4+单位约束+q/−q 规范化 w≥0)作为 2D 原生的参数类型扩展——D11 已排除任何独立 3D 阶段——不推翻欧拉。

### 2.2 D37 `order` 与 `z` 正交契约及 L2 算子维度锁定

在 **D37**（📋 设计已定）下，mo2d 维持**零新字段**、**零 `is_3d` / `depthMode` 模式开关**的单一 2.5D 管线：

- **单规则硬件原语（`RenderNode.order` 前序提交 + `DepthFunc::LessEqual`）**：图元恒定按 `RenderNode.order` 前序遍历序提交，并固定使用 `DepthFunc::LessEqual` (`<=`) 深度测试：
  - 纯 2D（`z ≡ 0`）：`0 <= 0` 恒真，高 `order` 覆盖低 `order`（100% 经典 2D 画师序）。
  - 2.5D 共面（`z₁ == z₂`）：`LessEqual` 由 `RenderNode.order` 打破平局，零额外排序键且根治共面 Z-fighting。
  - 真 3D（`z₁ ≠ z₂`）：更近像素写入更小深度并遮挡更远像素（100% 兼容 D6 与 `a1_scene3d_static_frozen`）。
  - 半透明与混合图元（`opacity < 1.0` 或 `blend ≠ Normal`）：关闭 `DepthWrite`、保持 `DepthTest = LessEqual`（受更近不透明 `z` 剔除），并严格按 `order` 前序混合（绝不引入非确定性 OIT 或动态拆面）。
- **`Scope` 合成隔离屏障与 `RenderNode.transform`（D37 / D41）**：每个 `RenderNode` 统一携带正交仿射 `Vec3` 坐标架 **`transform: Transform`** 幺半群（$M_{\text{world}} = M_{\text{parent}} \cdot M_{\text{local}}$，依 D41 由 `box_xform(rest_box, curr_box) -> Transform` 驱动而不改写后代 `LineCore` 节点）。默认 `Scope`（`opacity == 1.0 && blend == Normal && clip == None`）为纯逻辑分组，子节点直接参与全局 `(z, order)` 深度测试；任何非默认 `Scope`（`opacity < 1.0`、`blend ≠ Normal` 或 `clip.is_some()`）自动成为**离屏拍平隔离屏障**——子树在隔离缓冲内结算 `(z, order)` 并拍平为单个 2D 图层，再按 `Scope` 自身 `order` 合成回父级。
- **L2 算子维度锁定（守住 D11 与 D41）**：`Map`（含产出 `Transform` 的 `box_xform` 与基于 `(rest_bones, curr_bones, falloff, pos)` 的 `lbs_deform`）与 `Solve` 保持原生 `Vec3` 运算（透视卡片、无弦缩骨骼），而 `Gen`（2D 布尔/描边展开/轮廓派生）严格锁定在**应用祖先 `RenderNode.transform` 之前**的局部 2D XY 平面（输入投影至 XY、忽略 `z` 差异，零 3D CSG），`Fold`（`overlap(A, B)` 与表面命中测试）则在应用累积世界 `RenderNode.transform` 后严格投影到 2D XY 舞台表面求交（零 3D 体积碰撞）。

## 3. 预防决策(现在就做,几乎零成本,日后免迁移)

| # | 决策 | 落点 |
|---|---|---|
| 1 | **节点 position 从第一天存 Vec3**(z≡0) | [file-format.md](file-format.zh-CN.md) 信封、SoA、命令协议 |
| 2 | 填充域规则写明"3 节点闭合线=三角形面"推广路径 | [line-model.md](line-model.zh-CN.md) §1 注记 |
| 3 | **单一 `RenderNode.order` 前序 + `DepthFunc::LessEqual` (`<=`) 管线**且**零 `is_3d` / `depthMode` 开关**(纯 2D `z ≡ 0` 经 `0 <= 0` 天然走画师序;D37 下非默认 `Scope` 离屏拍平) | [architecture.md](architecture.zh-CN.md) §3 L3、[kernel-spec.md](kernel-spec.zh-CN.md) §2.4 |
| 4 | 绑定权重公式=点到线段的**投影距离**(2D/3D 同式) | A2 实现选择 |
| 5 | 相机线节点带 z(透视参数留位) | [line-model.md](line-model.zh-CN.md) §3.1 |
| 6 | **旋转:格式=欧拉 xyz 逐分量参数(写时归一化);运行时=四元数/矩阵** | 本文档 §2.1 |

## 4. 诚实的难点

- **3D 建模交互**(深度拾取/多视图)是传统重灾区——"AI 原生+命令协议"恰好是解:
  AI 在 3D 做命令式建模比拖拽占优(mo2d 范式在 3D 的意外优势);
- 光照/材质/阴影:按分工铁律拆——材质参数=参数;光照热路径留引擎;高级效果 AI 生成;
- CPU oracle 与 GPU 的**深度精度一致性**比 2D 难,奇偶校验门需更细。

## 5. 排期(v4.1 修订:基础 3D 已入 MVP)

owner 决定"成本很低就直接支持基础 3D"后,3D 分两层入图:

| 层 | 状态 |
|---|---|
| **引擎侧基础 3D** | **已入 Phase A([mvp.md](mvp.zh-CN.md) §1;[decisions.md](decisions.zh-CN.md) D6/D37)**:单一管线即 3D(z-buffer / `DepthFunc::LessEqual` + `RenderNode.order` 前序提交且零 `is_3d`/`depthMode` 开关/透视/背面剔除/平色无光照,2D 恒 `z=0` 同管线)、`Vec3` 节点、三角形面、透视/正交相机、`a1_scene3d_static_frozen` 静态场景哈希门(`LessEqual` 共面破平局与 D37 非默认 `Scope` 离屏拍平随 v2/ECS 渲染重构落地);AI 经命令流即可搭 `z≠0` 场景(headless) |
| 3D 交互与深化 | **永不建设(D11,2026-11-18)**:没有 Phase D、没有 3D 创作与交互界面——轨道导航、工作平面画线、深度拾取、灯光/材质/阴影与 glTF 等 3D 原生特性全部不做。引擎只保留 3D 渲染器/Vec3/三角形面(`Gen`/`Fold` 在 D37 下严格锁定 2D 投影平面);原清单转为小型 2D 原生切片(见 roadmap) |

> **D11 与 D37 生效**:引擎保留单一 `order`+`LessEqual` 3D 渲染器/`Vec3`/三角形面(`Map`/`Solve` 用 `Vec3`、`Gen`/`Fold` 锁定 2D),但永不做 3D 创作与交互界面、没有 Phase D——mo2d 名实俱为 2D,更名议题作废。
