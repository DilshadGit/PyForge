"""Official PyForge reference plugin: TODO / FIXME / HACK scanner."""

from __future__ import annotations

import os
import re
from pathlib import Path

from pyforge.plugin_sdk import PluginCommandResult, PluginContext, PluginItem

_IGNORED = frozenset({".git", ".venv", "venv", "node_modules", "__pycache__", "dist", ".pyforge"})
_TAG_RE = re.compile(r"\b(TODO|FIXME|HACK|XXX)\b[:\s-]*(.*)", re.IGNORECASE)


def _scan_lines(rel_path: str, text: str) -> list[PluginItem]:
    items: list[PluginItem] = []
    for line_no, line in enumerate(text.splitlines(), start=1):
        match = _TAG_RE.search(line)
        if not match:
            continue
        tag = match.group(1).upper()
        detail = match.group(2).strip() or line.strip()
        items.append(
            PluginItem(
                title=f"[{tag}] {detail[:90]}",
                subtitle=f"{rel_path}:{line_no}",
                path=rel_path,
                line=line_no,
            )
        )
    return items


def scan_workspace(ctx: PluginContext) -> PluginCommandResult:
    root = ctx.workspace_root
    items: list[PluginItem] = []
    files_scanned = 0

    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = sorted(d for d in dirnames if d not in _IGNORED and not d.startswith("."))
        for fname in sorted(filenames):
            if fname.startswith("."):
                continue
            full = Path(dirpath) / fname
            try:
                if full.stat().st_size > 512_000:
                    continue
                content = full.read_text(encoding="utf-8")
            except (OSError, UnicodeDecodeError):
                continue
            files_scanned += 1
            rel = full.relative_to(root).as_posix()
            items.extend(_scan_lines(rel, content))
            if len(items) >= 200:
                break

    return PluginCommandResult(
        summary=f"Found {len(items)} TODO/FIXME marker(s) across {files_scanned} files",
        items=items,
    )


def scan_active_file(ctx: PluginContext) -> PluginCommandResult:
    if not ctx.active_file or ctx.active_content is None:
        return PluginCommandResult(summary="No active file open to scan.")
    items = _scan_lines(ctx.active_file, ctx.active_content)
    return PluginCommandResult(
        summary=f"Found {len(items)} marker(s) in {ctx.active_file}",
        items=items,
    )
