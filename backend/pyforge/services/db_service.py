"""Read-only SQLite database inspection service."""

from __future__ import annotations

import asyncio
import sqlite3
from pathlib import Path

from pyforge.schemas import DbQueryResponse, DbTableInfo
from pyforge.services.fs_service import FileSystemService

_DB_EXTENSIONS = {".sqlite", ".sqlite3", ".db"}
_SKIP_DIRS = {
    ".git",
    ".venv",
    "venv",
    "node_modules",
    "__pycache__",
    ".pytest_cache",
    ".ruff_cache",
}


def _list_db_files_sync(workspace_root: Path) -> list[str]:
    root = workspace_root.resolve()
    found: list[str] = []
    for path in root.rglob("*"):
        if any(part in _SKIP_DIRS for part in path.parts):
            continue
        if path.is_file() and path.suffix.lower() in _DB_EXTENSIONS:
            found.append(path.relative_to(root).as_posix())
            if len(found) >= 100:
                break
    found.sort()
    return found


def _list_tables_sync(target: Path) -> list[DbTableInfo]:
    conn = sqlite3.connect(f"file:{target}?mode=ro", uri=True)
    try:
        cur = conn.cursor()
        cur.execute(
            "SELECT name FROM sqlite_master "
            "WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
        )
        names = [str(row[0]) for row in cur.fetchall()]
        tables: list[DbTableInfo] = []
        for name in names:
            safe_ident = name.replace('"', '""')
            cur.execute(f'PRAGMA table_info("{safe_ident}")')
            cols = [str(r[1]) for r in cur.fetchall()]
            cur.execute(f'SELECT COUNT(*) FROM "{safe_ident}"')
            count = int(cur.fetchone()[0])
            tables.append(DbTableInfo(name=name, row_count=count, columns=cols))
        return tables
    finally:
        conn.close()


def _run_readonly_query_sync(target: Path, sql: str) -> DbQueryResponse:
    stripped = sql.strip()
    upper = stripped.lstrip("(").upper()
    if not (
        upper.startswith("SELECT") or upper.startswith("PRAGMA") or upper.startswith("EXPLAIN")
    ):
        return DbQueryResponse(
            ok=False,
            error="Only read-only SELECT, PRAGMA, or EXPLAIN queries are allowed.",
        )

    conn = sqlite3.connect(f"file:{target}?mode=ro", uri=True)
    try:
        cur = conn.cursor()
        cur.execute(stripped)
        columns = [str(desc[0]) for desc in (cur.description or [])]
        raw_rows = cur.fetchmany(200)
        rows: list[list[str | int | float | bool | None]] = []
        for row in raw_rows:
            cleaned: list[str | int | float | bool | None] = []
            for cell in row:
                if isinstance(cell, bytes):
                    cleaned.append(f"<{len(cell)} bytes>")
                elif isinstance(cell, (str, int, float, bool)) or cell is None:
                    cleaned.append(cell)
                else:
                    cleaned.append(str(cell))
            rows.append(cleaned)
        return DbQueryResponse(ok=True, columns=columns, rows=rows, row_count=len(rows))
    except sqlite3.Error as exc:
        return DbQueryResponse(ok=False, error=str(exc))
    finally:
        conn.close()


class DbService:
    """Inspects workspace SQLite databases safely in read-only mode."""

    def __init__(self, fs_service: FileSystemService) -> None:
        self._fs_service = fs_service

    async def list_files(self, workspace_root: Path) -> list[str]:
        return await asyncio.to_thread(_list_db_files_sync, workspace_root)

    async def list_tables(self, workspace_root: Path, rel_path: str) -> list[DbTableInfo]:
        target = self._fs_service.resolve_safe(workspace_root, rel_path)
        if not target.exists() or not target.is_file():
            raise FileNotFoundError(f"Database file not found: {rel_path}")
        return await asyncio.to_thread(_list_tables_sync, target)

    async def query(self, workspace_root: Path, rel_path: str, sql: str) -> DbQueryResponse:
        target = self._fs_service.resolve_safe(workspace_root, rel_path)
        if not target.exists() or not target.is_file():
            raise FileNotFoundError(f"Database file not found: {rel_path}")
        return await asyncio.to_thread(_run_readonly_query_sync, target, sql)
