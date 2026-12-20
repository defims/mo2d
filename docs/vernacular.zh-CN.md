---
type: Reference
title: "创作者白话指南（v9.0 零术语层）"
description: 将 mo2d v9.0 五条正交公理翻译为日常画师与动画师语言——共边零缝隙填色、双侧扩散曲线、无形机芯（Matter）、单形切姿与“造车 vs 开车”。
tags: [vernacular, ux, v9.0, creator-guide, zh-CN]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-20T15:18:13Z" }
sources:
  - id: whitepaper-v9
    resource: /whitepaper-v9.zh-CN.md
    title: "本 bundle:技术白皮书 v9.0"
---

[English](vernacular.md) | **简体中文**

<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->

# 创作者白话指南（v9.0 零术语层）

mo2d 把复杂数学锁进了 Lean 4 证明里，为的就是让创作者**完全不必操心数学**[^whitepaper-v9]。以下是每个 v9.0 能力在画室里的直觉手感：

| 你想做什么 | 画室白话 | 底层机制（v9.0） |
|---|---|---|
| 给相邻色块（皮肤与阴影）上色，动起来绝不裂开白缝 | **共线分色** | 相邻封闭面 `Face` 共享同一条 `CurveEdge`（正反 `HalfEdge`） |
| 一笔画出柔边厚涂渐变，或利落赛璐璐明暗交界 | **双面色线** | `BilateralColor`（左色、右色、柔和度）扩散曲线 |
| 把眼睛裁剪在脸框内，或叠正片叠底阴影 / 发光高光 | **分组与遮罩** | 无环 `SceneTree`、`clipFace` 遮罩、四态混合（正常/正片叠底/滤色/叠加发光） |
| 让 2D 头像 360° 立体转动，或正面/侧面两套骨架无缝热切换 | **无形机芯与姿态盘** | `SphereRigMatter` / `SkeletonMatter` + `BlendSpace`（连续单形 / 离散独热） |
| 直接在画布上拖拉 3D 参考球经纬线或骨尖调姿势 | **活的参考线** | `Visualizable` 二维控制线 + 双向 `LawfulLens` |
| 手肘弯曲 180° 依然圆润饱满，不折瘪、不拧糖果纸 | **柔顺弯折** | 无环 `WarpDAG` 上的 16 步 RK4 $SE(2)$ SVF 流动变形 |
| 让 AI 打草稿、你亲手修几笔，再让 AI 顺着你的手笔继续画 | **安全往复共绘** | `Coalesce → SemanticDiff`、MVCC 隔离预览、`human_protected_safety` 防覆盖 |
| 把绑好的角色交给动画师或游戏程序，又不怕他们把绑定弄坏 | **造车 vs 开车** | `EncapsulatedAsset` + 公开仪表盘 `PublicInterface`（`Builder` vs `Driver`） |

---

## 新手六步创作循环

1. **勾线分面**：落笔画线，把端点接到已有线条上即可自然形成 T/Y 节点与零缝隙封闭色块。
2. **一线上色**：调整分割线左右两侧颜色与柔和度，瞬间切换锐利赛璐璐或柔滑厚涂扩散渐变。
3. **分组裁剪**：在层树中整理前后顺序、指定一个封闭面做裁剪框，并用“正片叠底”铺阴影、“叠加发光”点高光。
4. **装上机芯**：拖入转头参考球、骨骼、2.5D 相机或时间轴，直接在画布上推拉控制线——你亲手画的每个锚点姿态永远 100% 锐利原样复现。
5. **人机共创**：让 AI 在隔离预览分支中出方案，满意就合入；你亲手修过的线条自动上锁，AI 绝不会悄悄盖掉你的笔触。
6. **封车交付**：把做好的角色封成标准资产只露出一排干净滑杆，动画师与游戏代码放心“开车”；以后美术重绘 v2 外观，旧动画照常零报错播放。
