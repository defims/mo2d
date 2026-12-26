---
type: Reference
title: "mo2d 历史架构归档目录（docs/archive/）"
description: 收录已被白皮书 v9.0 替代的历代白皮书（v3–v8）、第一代自举 ECS（D1–D46）架构文档与第二代线–场 SF 废弃规格书（仅保留权威英文原稿以降低维护开销），仅供溯源与审计对照，非 v9.0 生效规范。
tags: [index, archive, deprecated, zh-CN]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-21T06:55:50Z" }
---

[English](index.md) | **简体中文**

# mo2d 历史架构归档目录（`docs/archive/`）

本目录封存已被《技术白皮书 v9.0》替代的旧代架构设计与草稿，仅供历史溯源、形式化反例审计对照及 Rust v1 原型参考（为避免历史档案的双语重复维护，子目录仅保留权威英文原稿；旧中文孪生可于 Git 历史查阅）。**以下文档均非 mo2d v9.0 生效规范**——当前唯一顶层宪法为 [`docs/whitepaper-v9.zh-CN.md`](../whitepaper-v9.zh-CN.md)（机证内核见 `formal/Mo2dV9/`）。

## 已替代的旧版白皮书（`whitepapers/`）

* [whitepaper-v8.md](whitepapers/whitepaper-v8.md) - 技术白皮书 v8.1（线–场 SF 版；经 Lean 4 历史 `WhitepaperAudit.lean` 审计检出 9 个结构性反例并催生 v9.0 五公理重构，旧代 Lean 审计代码留存于 Git 历史）
* [whitepaper-v7.md](whitepapers/whitepaper-v7.md) - 技术白皮书 v7.0（AI 原生三元共生与 SF 公理不动点版）
* [whitepaper-v6.md](whitepapers/whitepaper-v6.md) - 技术白皮书 v6.0（零冗余 SF 终极公理版）
* [whitepaper-v5.md](whitepapers/whitepaper-v5.md) - 技术白皮书 v5.1（线–场架构 SF 定稿版）
* [whitepaper-v4.md](whitepapers/whitepaper-v4.md) - 技术白皮书 v4.4（通用场参考线与 GPU 常驻异构四核版）
* [whitepaper-v3.md](whitepapers/whitepaper-v3.md) - 技术白皮书 v3.0（多尺度嵌套笔画超图）

## Era 1 —— 自举 ECS 与 D1–D46 架构档案（`ecs-v1/`）

第一代 flecs 式自举 ECS、`LineCore`/`RenderNode`/`Paint` 及四算子架构档案（对应 [`crates/mo2d-legacy/`](../../crates/mo2d-legacy/README.md) 中已归档的 Rust v1 原型实现）：

* [kernel-spec.md](ecs-v1/kernel-spec.md) - Era 1 一页纸内核规范（D1–D46、三组件、四算子 `Map`/`Gen`/`Solve`/`Fold`）
* [decisions.md](ecs-v1/decisions.md) - Era 1 架构决策登记表（D1–D46）
* [line-model.md](ecs-v1/line-model.md) - Era 1 `Manifold<Domain, T>` 与 `Vec3` 一维流形模型
* [line-projection.md](ecs-v1/line-projection.md) - Era 1 一维流形、`lens_mask` 与双向投影镜
* [relations.md](ecs-v1/relations.md) - Era 1 `RenderNode`、`Paint` 与 `Map`/`Gen`/`Solve`/`Fold` 算子
* [3d-extension.md](ecs-v1/3d-extension.md) - Era 1 原生 `Vec3` 与 3D 深度缓冲扩展（已被 v9.0 纯 2D `CurveComplex` + `Stage3DMatter` 替代）
* [lines.md](ecs-v1/lines.md) - Era 1 `fold` 与 `slice` 时间流算子专题研究
* [reference-derive.md](ecs-v1/reference-derive.md) - Era 1 `DerivedPaths` 与参考派生链
* [mvp.md](ecs-v1/mvp.md) - Rust v1 原型引擎 Phase A（MVP）已完成里程碑归档

## Era 2 —— 已废弃的线–场 SF 规格书与重复母本（`sf-legacy/`）

* [03-field-wast-abi.md](sf-legacy/03-field-wast-abi.md) - 已废弃 RFC-003（WAST `FieldFn`、`(L => R)` 规则重写与空间代数效应；已被 v9.0 标准 `Matter` 库与“不包含通用脚本”非目标替代）
* [core-physics-loops.md](sf-legacy/core-physics-loops.md) - 已废弃 v5.0 SF 创世花园 Part 1 母本集（与 RFC-003 标准预置库重复且绑定旧 `Stroke`/`WastFn`）
* [spatial-compass-loops.md](sf-legacy/spatial-compass-loops.md) - 已废弃 v5.0 SF 空间观测台 Part 2 母本集（与 RFC-003/004 重复且含旧 `TensorBuffer`/`ZOrderDelta`）

## 历史变更日志（`history/`）

* [log-2026-11-12.md](history/log-2026-11-12.md) - 自 `docs/log.md` 切分归档的早期日志（`2026-11-11` – `2026-12-19`，原文保留）
