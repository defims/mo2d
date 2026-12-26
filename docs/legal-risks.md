---
type: Risk Register
title: "Legal Risk Register & Clean-Room Compliance"
description: Evergreen legal and clean-room risk register for mo2d — GPL isolation (BUI/Blender), trademark and "mo" naming rules, EULA/clean-room boundary, tutorial-corpus redline, format-fact compilation attribution, verified reference licenses (MIT OR Apache-2.0), unsearched patent disclosure, landed dual license + NOTICE, AI privacy, and internal maohou provenance.
tags: [legal, risk-register, license, gpl, trademark, clean-room]
status: stable
generated: { by: zcode-agent/gemini-4-neon, at: "2026-12-26T14:58:58Z" }
sources:
  - id: bui-repo
    resource: https://github.com/ppmpreetham/BUI
    title: "BUI (GPL-3.0, contains Blender GPL-2+ derivative code — design reference only)"
---

**English** | [简体中文](legal-risks.zh-CN.md)

# Legal Risk Register & Clean-Room Compliance

This register tracks mo2d's standing legal, licensing, and clean-room risks alongside their active mitigations and hard redlines. **Baseline license posture**: mo2d is dual-licensed **MIT OR Apache-2.0** (`LICENSE-MIT`, `LICENSE-APACHE`, root `NOTICE`), and its primary sibling references (`vectorcraft` and `maohou`, an AniCraft fork) carry the same **MIT OR Apache-2.0** dual license verified on disk.

> **Provenance note**: sibling-project license files and the owner-internal `maohou` naming memo cited in R2 are recorded here as repository/owner evidence rather than public `sources` entries — a document must never cite itself.

## 1. Risk Summary

| # | Risk | Level | Status |
|---|---|---|---|
| R1 | GPL contamination (BUI / Blender derivative code) | **High** (if breached) | Mitigated (hard policy in `AGENTS.md`) |
| R2 | Moho trademark & "mo" naming adjacency | Medium | Mitigated (codename only); brand required before productization |
| R3 | Moho EULA / reverse-engineering boundary (via `maohou` chain) | Low-Medium | Clean-room facts only; EULA unreviewed |
| R4 | Official tutorial corpus (84 `.moho` files) leaking out | Low (internal) | Mitigated (hard redline in `AGENTS.md` + `.gitignore`) |
| R5 | Thin compilation copyright in format fact tables | Low | Mitigated (sourced citations; same owner) |
| R6 | Misreading reference-project licenses | Eliminated | Verified `MIT OR Apache-2.0` on disk |
| R7 | Patents (rigging / skinning / deformation algorithms) | Unsearched | Honest disclosure; FTO before productization |
| R8 | mo2d repository license & attribution | Resolved | `MIT OR Apache-2.0` + root `NOTICE` + SPDX rules |
| R9 | AI-channel privacy (user documents sent to third-party models) | Long-term | Privacy policy required at productization |
| R10 | `maohou` research results cited in mo2d docs | None | Same owner's own work |

## 2. Standing Risk Analysis & Redlines

### R1 GPL Contamination (BUI / Blender) — Highest Priority

- **Fact**: BUI is GPL-3.0 and contains Blender GPL-2+ derivative code [^bui-repo]; mo2d borrows only public performance **design ideas** (damage-tile rendering, instanced GPU pipeline, parity gate; see [architecture.md](architecture.md) §2).
- **Redline**: Never copy, translate, or structurally derive from BUI, Blender, or any GPL/AGPL/LGPL code. All dependencies must stay permissively licensed (MIT/Apache-2.0/BSD/MPL), and any implementation resembling BUI/Blender triggers a provenance review before merge.
- **Enforcement**: Enforced in root `AGENTS.md` §GPL isolation.

### R2 Moho Trademark & "mo" Naming

- **Fact**: An owner-internal `maohou` naming memo fences off the `mo-` root family (`mo2d`/`homo`/`mhp`/`morph`/`morpho`) due to trademark weakness (generic "2D" word + Moho adjacency); `mo2d.com` may serve only as a neutral auxiliary domain, never as a product brand.
- **Standing rule**: `mo2d` is strictly an internal **engine codename**. Documentation references to Moho are nominative fair use (describing interoperability facts); public materials must never claim "replica of / compatible with Moho" or imply endorsement or affiliation.
- **Open action**: Run a formal trademark search in target markets (France/US/China) and select a non-`mo-` product brand prior to launch.

### R3 Moho EULA / Reverse-Engineering Boundary

- **Fact**: Format facts consumed by mo2d come from `maohou`'s clean-room archive (8 self-made fixtures + public `mohoscripting.com` docs). `maohou`'s workflow includes black-box rendering checks in a legitimately licensed Moho installation — distinct from decompilation — while Moho EULA reverse-engineering clauses have not been formally reviewed.
- **Redline**: mo2d consumes only non-copyrightable **format facts** (field names, defaults, channel codes), brings in no binary-analysis artifacts, and never runs or automates Moho.
- **Open action**: Obtain a legal opinion on Moho EULA interoperability clauses before chartering any `.moho` importer feature.

### R4 Tutorial-Corpus Redline (84 `.moho` Files)

- **Fact**: `moho user content/` contains copyrighted official Moho tutorial projects.
- **Redline**: Never commit, bundle, or distribute tutorial files with mo2d; CI and regression fixtures must always be self-made. Enforced in root `AGENTS.md` §Moho corpus redlines and `.gitignore`.

### R5 Format Fact Tables (Thin Compilation Copyright)

- Channel-code and field tables are uncopyrightable **facts**; only their selection and arrangement may carry thin compilation copyright. mo2d retains explicit attribution to `maohou` and `mohoscripting.com`, shares the same owner as `maohou` (R10), and re-arranges tables for its own architecture in [moho-mapping.md](research/moho-mapping.md).

### R6 Reference-Project Licenses — Eliminated

- Both `vectorcraft` and `maohou` carry `LICENSE-MIT` and `LICENSE-APACHE` on disk (`MIT OR Apache-2.0`), fully compatible with mo2d's dual license provided copyright notices and the root `NOTICE` file are preserved.

### R7 Patents — Unsearched (Disclosure)

- Core techniques (skeletal animation, LBS skinning, Bézier interpolation) largely date from the 1980s–90s, but **no patent search has been performed** for application-level mechanisms (smart-bone style pose spaces, specific deformation flows, PBD variants). Perform a freedom-to-operate (FTO) search at productization or fundraising.

### R8 mo2d Dual License & Attribution — Resolved

- Repository carries `LICENSE-MIT`, `LICENSE-APACHE` (copyright `defims and the mo2d contributors`), root `NOTICE` (Apache-2.0 §4.1(d)), SPDX header rules, and `.gitignore` exclusions for session/build artifacts. `NOTICE` changes require owner approval.

### R9 AI-Channel Privacy — Long-Term

- If a commercial AI integration sends user documents to third-party model providers, a privacy policy and explicit data-flow disclosure are required. Local-model/MCP execution minimizes exposure and does not block core engine work.

### R10 Embedded `maohou` Research — No Risk

- `maohou` (derived from MIT/Apache AniCraft) is owned by the same project owner; cross-project factual reuse introduces no third-party rights conflict.

## 3. Pre-Productization Checklist

| # | Open Action | Timing |
|---|---|---|
| 1 | Public wording audit: no "replica / Moho-compatible", no implied endorsement | Before first publication |
| 2 | Trademark search & final product brand selection (avoid `mo-` family roots) | Before productization |
| 3 | Legal opinion on Moho EULA interoperability clauses | When a `.moho` importer is chartered |
| 4 | Patent FTO search (application-layer deformation & pose-space mechanisms) | Productization / fundraising |
| 5 | AI-channel privacy policy & data-flow statement | At productization |
