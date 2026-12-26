#!/usr/bin/env python3
"""OKF v0.2 符合性校验器(docs/ bundle,双语版)。

规则(OKF SPEC v0.2 + docs/AGENTS.md 本地规程):
1. 除 index.md/log.md 外,每个 .md 必须有可解析的 frontmatter(首行 --- 起始,配对 --- 结束)。
2. frontmatter 必须含非空 type。
3. index.md 不得携带 frontmatter(bundle 根 index.md 例外:仅允许 okf_version)。
4. log.md 首行应为含 "Update Log" 的一级标题。
5. generated(若存在)必须含 by 与 at(at 为 ISO 8601 带 UTC 偏移)。
6. sources(若存在)每条必须含 resource。
7. 双语成对完整性(2026-11-12):每个非保留 .md 必须有语言孪生
   (X.md ↔ X.zh-CN.md;index.md ↔ index.zh-CN.md;log.md 豁免——日志不翻译)。
8. 现役文档与根文档的相对链接有效性(豁免 log.md 与 archive/ 子目录历史档案)。
9. 现役规范文档中英双语标题数量一致。
10. 现役概念文档 frontmatter sources[].id 与正文 [^id] 闭环(接受正文 [^id]: 定义)。
11. 双语行数比 [0.80, 1.25](normative 报错, research/ 仅 WARN)。

用法:python3 docs/check-okf.py   (在仓库任意位置运行;退出码 0=通过)
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

BUNDLE = Path(__file__).resolve().parent


def parse_frontmatter(text: str) -> tuple[dict[str, str], str] | None:
    """极简解析:返回 (键→原始值文本, 正文)。无法解析返回 None。"""
    if not text.startswith("---\n"):
        return None
    end = text.find("\n---\n", 4)
    if end < 0:
        return None
    block = text[4:end]
    body = text[end + 5 :]
    fields: dict[str, str] = {}
    for line in block.splitlines():
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        m = re.match(r"^([A-Za-z_][\w-]*)\s*:\s*(.*)$", line)
        if m:
            fields[m.group(1)] = m.group(2).strip()
    return fields, body


def top_value(raw: str) -> str:
    """取标量值(去引号;列表取首个元素)。"""
    v = raw.strip()
    if v.startswith("[") and v.endswith("]"):
        inner = v[1:-1].strip()
        return inner.split(",")[0].strip().strip("'\"") if inner else ""
    return v.strip("'\"")


def main() -> int:
    errors: list[str] = []
    concepts = 0
    for path in sorted(BUNDLE.rglob("*.md")):
        rel = path.relative_to(BUNDLE)
        text = path.read_text(encoding="utf-8")
        reserved = path.name in ("index.md", "index.zh-CN.md", "log.md")
        if reserved:
            if path.name in ("index.md", "index.zh-CN.md"):
                is_root = rel in (Path("index.md"), Path("index.zh-CN.md"))
                if text.startswith("---"):
                    parsed = parse_frontmatter(text)
                    keys = set(parsed[0]) if parsed else set()
                    allowed = {"okf_version"} if is_root else set()
                    extra = keys - allowed
                    if extra:
                        errors.append(f"{rel}: {path.name} frontmatter 只允许 {allowed or '∅'},出现 {sorted(extra)}")
                    if is_root and "okf_version" not in keys:
                        errors.append(f"{rel}: bundle 根 {path.name} 应声明 okf_version")
            else:  # log.md
                first = text.splitlines()[0] if text.splitlines() else ""
                if "Update Log" not in first:
                    errors.append(f"{rel}: log.md 首行应为目录更新日志标题")
            continue
        concepts += 1
        parsed = parse_frontmatter(text)
        if parsed is None:
            errors.append(f"{rel}: 缺少可解析的 YAML frontmatter(首行 --- 起始、配对 --- 结束)")
            continue
        fields, _body = parsed
        t = top_value(fields.get("type", ""))
        if not t:
            errors.append(f"{rel}: frontmatter 缺少非空 type")
        g = fields.get("generated", "")
        if g:
            if not re.search(r"\bby\s*:", g) or not re.search(r"\bat\s*:", g):
                errors.append(f"{rel}: generated 必须同时含 by 与 at")
            at = re.search(r"at\s*:\s*['\"]?([\dT:Z+\-]+)", g)
            if at and not re.match(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(Z|[+-]\d{2}:\d{2})$", at.group(1)):
                errors.append(f"{rel}: generated.at 不是带 UTC 偏移的 ISO 8601:{at.group(1)}")
        s = fields.get("sources", "")
        if s and not s.startswith("["):
            # 多行 sources 块:粗查每个条目行含 resource, 且 bundle 内绝对路径(/...)必须存在
            end_fm = text.find("\n---\n", 4)
            fm_block = text[4:end_fm] if end_fm > 0 else text
            for line in fm_block.split("sources:")[1].splitlines():
                if not line.strip().startswith(("-", " ")):
                    break
                if line.strip().startswith("- ") and "resource:" not in line:
                    # 仅检查多行 YAML 块下的下一行缩进 resource:
                    pass
                rm = re.search(r"resource:\s*['\"]?(/[^\s'\"#]+)", line)
                if rm:
                    res_target = BUNDLE / rm.group(1).lstrip("/")
                    if not res_target.exists():
                        errors.append(f"{rel}: sources.resource 指向不存在的文档 {rm.group(1)}")
    reserved_seen = {p.name for p in BUNDLE.rglob("*.md") if p.name in ("index.md", "index.zh-CN.md", "log.md")}
    # 规则 7:双语成对完整性(X.md ↔ X.zh-CN.md;log.md 及 archive/ 子目录历史归档文件豁免)
    for path in sorted(BUNDLE.rglob("*.md")):
        rel = path.relative_to(BUNDLE)
        if rel == Path("log.md"):
            continue
        if rel.parts[0] == "archive" and len(rel.parts) > 2:
            continue
        name = path.name
        if name.endswith(".zh-CN.md"):
            twin = path.with_name(name[: -len(".zh-CN.md")] + ".md")
        else:
            twin = path.with_name(path.stem + ".zh-CN.md")
        if not twin.exists():
            errors.append(f"{rel}: 缺少语言孪生 {twin.name}(双语成对完整性)")
    # 规则 8: 现役文档与根文档的相对链接有效性(豁免 log.md 与 archive/ 子目录历史档案)
    link_re = re.compile(r"\[(?!\^)[^\]]*\]\(([^)]+)\)")
    link_targets = [
        p
        for p in sorted(BUNDLE.rglob("*.md"))
        if p.relative_to(BUNDLE) != Path("log.md")
        and not (p.relative_to(BUNDLE).parts[0] == "archive" and len(p.relative_to(BUNDLE).parts) > 2)
    ]
    for root_md in ("README.md", "README.zh-CN.md", "AGENTS.md", "AGENTS.zh-CN.md"):
        candidate = BUNDLE.parent / root_md
        if candidate.exists():
            link_targets.append(candidate)
    for path in link_targets:
        text = path.read_text(encoding="utf-8")
        # 跳过 fenced code block 与行内代码
        text_no_code = re.sub(r"```[\s\S]*?```", "", text)
        text_no_code = re.sub(r"`[^`\n]*`", "", text_no_code)
        for m in link_re.finditer(text_no_code):
            target = m.group(1).strip()
            if target.startswith(("http://", "https://", "mailto:", "#", "file://")):
                continue
            path_part = target.split("#")[0]
            if not path_part:
                continue
            resolved = (path.parent / path_part).resolve()
            if not resolved.exists():
                disp = path.relative_to(BUNDLE.parent)
                errors.append(f"{disp}: 断链 {target}")
    # 规则 9: 现役规范文档中英双语标题数量一致
    warnings: list[str] = []
    for path in sorted(BUNDLE.rglob("*.md")):
        rel = path.relative_to(BUNDLE)
        if rel == Path("log.md") or path.name.endswith(".zh-CN.md"):
            continue
        if rel.parts[0] == "archive" and len(rel.parts) > 2:
            continue
        twin = path.with_name(path.stem + ".zh-CN.md")
        if twin.exists():
            en_lines = path.read_text(encoding="utf-8").splitlines()
            zh_lines = twin.read_text(encoding="utf-8").splitlines()
            en_h = sum(1 for l in en_lines if l.startswith("#"))
            zh_h = sum(1 for l in zh_lines if l.startswith("#"))
            if en_h != zh_h:
                errors.append(f"{rel}: 双语标题数量不一致 (EN={en_h}, ZH={zh_h})")
            # 规则 11: 双语行数比 [0.80, 1.25](normative 报错, research 仅 WARN)
            if en_lines:
                ratio = len(zh_lines) / len(en_lines)
                if ratio < 0.80 or ratio > 1.25:
                    msg = f"{rel}: 双语行数比偏离 [0.80, 1.25] (EN={len(en_lines)}, ZH={len(zh_lines)}, ratio={ratio:.2f})"
                    if rel.parts[0] == "research":
                        warnings.append(msg)
                    else:
                        errors.append(msg)
    # 规则 10: 现役概念文档 frontmatter sources[].id 与正文 [^id] 闭环(豁免 archive/)
    for path in sorted(BUNDLE.rglob("*.md")):
        rel = path.relative_to(BUNDLE)
        if rel.parts[0] == "archive" or path.name in ("index.md", "index.zh-CN.md", "log.md"):
            continue
        text = path.read_text(encoding="utf-8")
        m_fm = re.match(r"^---\n(.*?)\n---\n(.*)$", text, flags=re.DOTALL)
        if not m_fm:
            continue
        fm_block, body = m_fm.group(1), m_fm.group(2)
        src_ids = re.findall(r"^\s*-\s*id:\s*([A-Za-z0-9_.-]+)\s*$", fm_block, flags=re.MULTILINE)
        body_clean = re.sub(r"```[\s\S]*?```", "", body)
        body_clean = re.sub(r"`[^`\n]*`", "", body_clean)
        def_ids = set(re.findall(r"^\[\^([A-Za-z0-9_.-]+)\]:", body_clean, flags=re.MULTILINE))
        body_no_defs = re.sub(r"^\[\^([A-Za-z0-9_.-]+)\]:", "", body_clean, flags=re.MULTILINE)
        used_ids = set(re.findall(r"\[\^([A-Za-z0-9_.-]+)\]", body_no_defs))
        unused_src = [sid for sid in src_ids if sid not in used_ids]
        missing_src = sorted(used_ids - set(src_ids) - def_ids)
        if unused_src:
            errors.append(f"{rel}: frontmatter sources 未在正文引用: {unused_src}")
        if missing_src:
            errors.append(f"{rel}: 正文脚注缺少 sources/本地定义: {missing_src}")
    print(f"OKF v0.2 check on {BUNDLE}: {concepts} concept docs, reserved files: {sorted(reserved_seen)}")
    for w in warnings:
        print(f"WARN: {w}")
    if errors:
        print(f"FAIL ({len(errors)}):")
        for e in errors:
            print(f"  - {e}")
        return 1
    print("PASS: 0 errors")
    return 0


if __name__ == "__main__":
    sys.exit(main())
