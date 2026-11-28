"""Lightweight SQLite store for recent workspaces and local preferences."""

from __future__ import annotations

import sqlite3
from datetime import UTC, datetime
from pathlib import Path

from pyforge.schemas import RecentWorkspace


class StateStore:
    """Manages PyForge's local SQLite state database."""

    def __init__(self, db_path: Path) -> None:
        self._db_path = db_path
        self._db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_schema()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self._db_path)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_schema(self) -> None:
        with self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS recent_workspaces (
                    path TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    last_opened TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS workspace_prefs (
                    workspace_path TEXT PRIMARY KEY,
                    active_env TEXT
                );
                CREATE TABLE IF NOT EXISTS plugin_states (
                    plugin_id TEXT PRIMARY KEY,
                    enabled INTEGER NOT NULL
                );
                """
            )

    def record_workspace(self, path: Path) -> None:
        now = datetime.now(UTC).isoformat()
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO recent_workspaces (path, name, last_opened)
                VALUES (?, ?, ?)
                ON CONFLICT(path) DO UPDATE SET
                    name = excluded.name,
                    last_opened = excluded.last_opened
                """,
                (str(path), path.name, now),
            )

    def list_recent_workspaces(self, limit: int = 10) -> list[RecentWorkspace]:
        with self._connect() as conn:
            rows = conn.execute(
                """
                SELECT path, name, last_opened
                FROM recent_workspaces
                ORDER BY last_opened DESC
                LIMIT ?
                """,
                (limit,),
            ).fetchall()
        return [
            RecentWorkspace(
                path=row["path"],
                name=row["name"],
                last_opened=row["last_opened"],
            )
            for row in rows
        ]

    def set_active_env(self, workspace_path: Path, executable: str) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO workspace_prefs (workspace_path, active_env)
                VALUES (?, ?)
                ON CONFLICT(workspace_path) DO UPDATE SET
                    active_env = excluded.active_env
                """,
                (str(workspace_path), executable),
            )

    def get_active_env(self, workspace_path: Path) -> str | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT active_env FROM workspace_prefs WHERE workspace_path = ?",
                (str(workspace_path),),
            ).fetchone()
        return str(row["active_env"]) if row and row["active_env"] else None

    def set_plugin_enabled(self, plugin_id: str, enabled: bool) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO plugin_states (plugin_id, enabled)
                VALUES (?, ?)
                ON CONFLICT(plugin_id) DO UPDATE SET enabled = excluded.enabled
                """,
                (plugin_id, 1 if enabled else 0),
            )

    def get_plugin_states(self) -> dict[str, bool]:
        with self._connect() as conn:
            rows = conn.execute("SELECT plugin_id, enabled FROM plugin_states").fetchall()
        return {str(row["plugin_id"]): bool(row["enabled"]) for row in rows}
