"""Read-only SQLite & PostgreSQL database inspection service."""

from __future__ import annotations

import asyncio
import importlib
import re
import shutil
import sqlite3
import subprocess
from pathlib import Path
from urllib.parse import urlparse, urlunparse

from pyforge.schemas import (
    DbConnectionInfo,
    DbPostgresTestResponse,
    DbQueryResponse,
    DbTableInfo,
)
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

    async def discover_postgres(self, workspace_root: Path) -> list[tuple[DbConnectionInfo, str]]:
        return await asyncio.to_thread(_discover_postgres_sync, workspace_root)

    async def test_postgres(self, dsn: str, ssl_mode: str = "prefer") -> DbPostgresTestResponse:
        return await asyncio.to_thread(_test_postgres_sync, dsn, ssl_mode)

    async def list_postgres_tables(self, dsn: str, ssl_mode: str = "prefer") -> list[DbTableInfo]:
        return await asyncio.to_thread(_list_postgres_tables_sync, dsn, ssl_mode)

    async def query_postgres(
        self,
        dsn: str,
        sql: str,
        ssl_mode: str = "prefer",
        allow_write: bool = False,
    ) -> DbQueryResponse:
        return await asyncio.to_thread(_query_postgres_sync, dsn, sql, ssl_mode, allow_write)


def normalize_pg_dsn(dsn: str) -> str:
    raw = dsn.strip()
    for prefix in ("postgresql+psycopg://", "postgresql+asyncpg://", "postgres://"):
        if raw.startswith(prefix):
            return "postgresql://" + raw[len(prefix) :]
    return raw


def build_pg_connection_info(
    conn_id: str,
    name: str,
    dsn: str,
    ssl_mode: str = "prefer",
    source: str = "saved",
) -> DbConnectionInfo:
    norm = normalize_pg_dsn(dsn)
    parsed = urlparse(norm)
    host = parsed.hostname or "localhost"
    port = parsed.port or 5432
    database = parsed.path.lstrip("/") or "postgres"
    username = parsed.username or "postgres"
    if parsed.password:
        netloc = f"{username}:****@{host}"
        if parsed.port:
            netloc += f":{parsed.port}"
        masked = urlunparse(parsed._replace(netloc=netloc))
    else:
        masked = norm
    return DbConnectionInfo(
        id=conn_id,
        name=name,
        dsn_masked=masked,
        host=host,
        port=port,
        database=database,
        username=username,
        ssl_mode=ssl_mode,
        source=source,  # type: ignore[arg-type]
    )


def _discover_postgres_sync(workspace_root: Path) -> list[tuple[DbConnectionInfo, str]]:
    root = workspace_root.resolve()
    discovered: list[tuple[DbConnectionInfo, str]] = []
    seen_dsns: set[str] = set()

    for env_name in (".env", ".env.local", ".env.development"):
        env_file = root / env_name
        if not env_file.is_file():
            continue
        try:
            content = env_file.read_text(encoding="utf-8", errors="ignore")
        except OSError:
            continue
        for line in content.splitlines():
            stripped = line.strip()
            if not stripped or stripped.startswith("#") or "=" not in stripped:
                continue
            key, val = stripped.split("=", 1)
            val = val.strip().strip('"').strip("'")
            if val.startswith(
                ("postgresql://", "postgres://", "postgresql+psycopg://", "postgresql+asyncpg://")
            ):
                norm = normalize_pg_dsn(val)
                if norm not in seen_dsns:
                    seen_dsns.add(norm)
                    cid = f"env:{env_name}:{key.strip()}"
                    info = build_pg_connection_info(
                        cid, f"{key.strip()} ({env_name})", norm, source="env"
                    )
                    discovered.append((info, norm))

    for compose_name in (
        "docker-compose.yml",
        "docker-compose.yaml",
        "compose.yml",
        "compose.yaml",
    ):
        compose_file = root / compose_name
        if not compose_file.is_file():
            continue
        try:
            text = compose_file.read_text(encoding="utf-8", errors="ignore")
        except OSError:
            continue
        if "postgres" not in text.lower():
            continue
        user_m = re.search(r"POSTGRES_USER\s*[:=]\s*['\"]?([^\s'\"]+)", text)
        pass_m = re.search(r"POSTGRES_PASSWORD\s*[:=]\s*['\"]?([^\s'\"]+)", text)
        db_m = re.search(r"POSTGRES_DB\s*[:=]\s*['\"]?([^\s'\"]+)", text)
        port_m = re.search(r"['\"]?(\d{4,5}):5432['\"]?", text)
        pg_user = user_m.group(1) if user_m else "postgres"
        pg_pass = pass_m.group(1) if pass_m else "postgres"
        pg_db = db_m.group(1) if db_m else "postgres"
        pg_port = port_m.group(1) if port_m else "5432"
        dsn = f"postgresql://{pg_user}:{pg_pass}@127.0.0.1:{pg_port}/{pg_db}"
        if dsn not in seen_dsns:
            seen_dsns.add(dsn)
            cid = f"compose:{compose_name}"
            info = build_pg_connection_info(
                cid, f"Compose Postgres ({compose_name})", dsn, source="compose"
            )
            discovered.append((info, dsn))

    return discovered


def _load_psycopg():
    try:
        return importlib.import_module("psycopg")
    except ImportError:
        return None


def _run_psql_command(
    dsn: str, sql: str, ssl_mode: str = "prefer"
) -> tuple[bool, list[str], list[list[str | int | float | bool | None]], str | None]:
    psql_bin = shutil.which("psql")
    if not psql_bin:
        return (
            False,
            [],
            [],
            (
                "PostgreSQL driver not found. Install 'psycopg[binary]' "
                "in your environment or install 'psql'."
            ),
        )
    norm = normalize_pg_dsn(dsn)
    sep = "\x1f"
    env = {"PGSSLMODE": ssl_mode, "PATH": "/usr/local/bin:/usr/bin:/bin"}
    proc = subprocess.run(
        [psql_bin, norm, "-X", "-A", "-F", sep, "-c", sql],
        capture_output=True,
        text=True,
        timeout=15,
        env=env,
    )
    if proc.returncode != 0:
        return False, [], [], (proc.stderr.strip() or proc.stdout.strip() or "psql command failed")
    lines = [ln for ln in proc.stdout.splitlines() if ln.strip()]
    if not lines:
        return True, [], [], None
    # Last line from psql -A is usually "(N rows)"
    if re.match(r"^\(\d+\s+rows?\)$", lines[-1]):
        lines = lines[:-1]
    if not lines:
        return True, [], [], None
    columns = lines[0].split(sep)
    rows: list[list[str | int | float | bool | None]] = [
        [None if c == "" else c for c in line.split(sep)] for line in lines[1:201]
    ]
    return True, columns, rows, None


def _test_postgres_sync(dsn: str, ssl_mode: str = "prefer") -> DbPostgresTestResponse:
    norm = normalize_pg_dsn(dsn)
    psycopg = _load_psycopg()
    if psycopg is not None:
        try:
            with (
                psycopg.connect(norm, sslmode=ssl_mode, connect_timeout=8) as conn,
                conn.cursor() as cur,
            ):
                cur.execute("SELECT version();")
                row = cur.fetchone()
                return DbPostgresTestResponse(
                    ok=True, server_version=str(row[0]) if row else "PostgreSQL"
                )
        except Exception as exc:
            return DbPostgresTestResponse(ok=False, error=str(exc))

    ok, _cols, rows, err = _run_psql_command(norm, "SELECT version();", ssl_mode)
    if ok:
        ver = str(rows[0][0]) if rows and rows[0] else "PostgreSQL"
        return DbPostgresTestResponse(ok=True, server_version=ver)
    return DbPostgresTestResponse(ok=False, error=err)


def _list_postgres_tables_sync(dsn: str, ssl_mode: str = "prefer") -> list[DbTableInfo]:
    norm = normalize_pg_dsn(dsn)
    table_sql = (
        "SELECT table_schema || '.' || table_name AS full_name, "
        "string_agg(column_name, ',') AS cols "
        "FROM information_schema.columns "
        "WHERE table_schema NOT IN ('pg_catalog', 'information_schema') "
        "GROUP BY table_schema, table_name "
        "ORDER BY table_schema, table_name;"
    )
    psycopg = _load_psycopg()
    if psycopg is not None:
        with (
            psycopg.connect(norm, sslmode=ssl_mode, connect_timeout=8) as conn,
            conn.cursor() as cur,
        ):
            cur.execute(table_sql)
            results: list[DbTableInfo] = []
            for full_name, cols_str in cur.fetchall():
                cols = [c for c in str(cols_str or "").split(",") if c]
                results.append(DbTableInfo(name=str(full_name), row_count=0, columns=cols))
            return results

    ok, _cols, rows, err = _run_psql_command(norm, table_sql, ssl_mode)
    if not ok:
        raise RuntimeError(err or "Failed to list PostgreSQL tables")
    return [
        DbTableInfo(
            name=str(r[0]),
            row_count=0,
            columns=[c for c in str(r[1] or "").split(",") if c] if len(r) > 1 else [],
        )
        for r in rows
        if r and r[0]
    ]


def _query_postgres_sync(
    dsn: str,
    sql: str,
    ssl_mode: str = "prefer",
    allow_write: bool = False,
) -> DbQueryResponse:
    stripped = sql.strip()
    upper = stripped.lstrip("(").upper()
    is_readonly = (
        upper.startswith("SELECT")
        or upper.startswith("EXPLAIN")
        or upper.startswith("SHOW")
        or upper.startswith("WITH")
    )
    if not allow_write and not is_readonly:
        return DbQueryResponse(
            ok=False,
            error=(
                "Read-only mode: only SELECT, WITH, SHOW, or EXPLAIN queries are allowed "
                "(enable 'Allow Write' to run mutations)."
            ),
        )

    norm = normalize_pg_dsn(dsn)
    psycopg = _load_psycopg()
    if psycopg is not None:
        try:
            with (
                psycopg.connect(norm, sslmode=ssl_mode, connect_timeout=10) as conn,
                conn.cursor() as cur,
            ):
                cur.execute(stripped)
                if cur.description is None:
                    conn.commit()
                    return DbQueryResponse(
                        ok=True, columns=["rowcount"], rows=[[cur.rowcount]], row_count=1
                    )
                columns = [str(desc.name) for desc in cur.description]
                raw_rows = cur.fetchmany(200)
                rows: list[list[str | int | float | bool | None]] = []
                for row in raw_rows:
                    cleaned: list[str | int | float | bool | None] = []
                    for cell in row:
                        if isinstance(cell, (bytes, bytearray)):
                            cleaned.append(f"<{len(cell)} bytes>")
                        elif isinstance(cell, (str, int, float, bool)) or cell is None:
                            cleaned.append(cell)
                        else:
                            cleaned.append(str(cell))
                    rows.append(cleaned)
                return DbQueryResponse(ok=True, columns=columns, rows=rows, row_count=len(rows))
        except Exception as exc:
            return DbQueryResponse(ok=False, error=str(exc))

    ok, columns, rows, err = _run_psql_command(norm, stripped, ssl_mode)
    if ok:
        return DbQueryResponse(ok=True, columns=columns, rows=rows, row_count=len(rows))
    return DbQueryResponse(ok=False, error=err)
