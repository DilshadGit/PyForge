"""Official PyForge reference plugin: read-only SQLite database inspector."""

from __future__ import annotations

import os
import sqlite3
from pathlib import Path

from pyforge.plugin_sdk import PluginCommandResult, PluginContext, PluginItem

_IGNORED = frozenset({".git", ".venv", "venv", "node_modules", "__pycache__", "dist"})
_DB_EXTS = frozenset({".sqlite", ".sqlite3", ".db"})


def inspect_databases(ctx: PluginContext) -> PluginCommandResult:
    root = ctx.workspace_root
    db_files: list[Path] = []

    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = sorted(d for d in dirnames if d not in _IGNORED)
        for fname in sorted(filenames):
            full = Path(dirpath) / fname
            if full.suffix.lower() in _DB_EXTS:
                db_files.append(full)

    if not db_files:
        return PluginCommandResult(
            summary="No .sqlite / .sqlite3 / .db files found in workspace.",
            items=[],
        )

    items: list[PluginItem] = []
    report_lines: list[str] = []

    for db_path in db_files[:20]:
        rel = db_path.relative_to(root).as_posix()
        try:
            conn = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
            try:
                tables = [
                    row[0]
                    for row in conn.execute(
                        "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"
                    ).fetchall()
                ]
                report_lines.append(f"Database: {rel} ({len(tables)} tables)")
                for table in tables:
                    count_row = conn.execute(f'SELECT COUNT(*) FROM "{table}"').fetchone()
                    row_count = int(count_row[0]) if count_row else 0
                    cols = [
                        f"{c[1]}:{c[2] or 'ANY'}"
                        for c in conn.execute(f'PRAGMA table_info("{table}")').fetchall()
                    ]
                    items.append(
                        PluginItem(
                            title=f"{table} ({row_count} rows)",
                            subtitle=f"{rel} · {', '.join(cols[:6])}",
                        )
                    )
                    report_lines.append(f"  - {table}: {row_count} rows ({', '.join(cols)})")
            finally:
                conn.close()
        except sqlite3.Error as exc:
            items.append(PluginItem(title=f"Error reading {rel}", subtitle=str(exc)))

    return PluginCommandResult(
        summary=f"Inspected {len(db_files)} SQLite database(s), {len(items)} table(s)",
        items=items,
        output="\n".join(report_lines),
    )
